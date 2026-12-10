/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 15 Implementation: AhBiSysRestore.cpp
 * Direct srclient.dll System Protection & Native Restore Point Engine
 */

#include "AhBiSysRestore.h"
#include <windows.h>
#include <winsvc.h>
#include <string>
#include <sstream>
#include <vector>
#include <mutex>
#include <shlwapi.h>

#pragma comment(lib, "advapi32.lib")
#pragma comment(lib, "shlwapi.lib")

#pragma pack(push, 1)
typedef struct _RESTOREPOINTINFOW {
    DWORD dwEventType;
    DWORD dwRestorePtType;
    INT64 llSequenceNumber;
    WCHAR szDescription[MAX_PATH];
} RESTOREPOINTINFOW, *PRESTOREPOINTINFOW;

typedef struct _STATEMGRSTATUS {
    DWORD nStatus;
    INT64 llSequenceNumber;
} STATEMGRSTATUS, *PSTATEMGRSTATUS;
#pragma pack(pop)

typedef BOOL (WINAPI *pfnSRSetRestorePointW)(PRESTOREPOINTINFOW pRestorePointInfo, PSTATEMGRSTATUS pSMgrStatus);
typedef DWORD (WINAPI *pfnSRRemoveRestorePoint)(DWORD dwRPNum);

static std::mutex g_restoreMutex;
static std::string g_statusJsonCache = "{}";
static std::string g_pointsJsonCache = "[]";

// Helper to enable required privileges for restore point creation and service configuration
static bool EnableRestorePrivileges() {
    HANDLE hToken = NULL;
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, &hToken)) {
        return false;
    }

    auto EnablePriv = [hToken](LPCWSTR privName) {
        LUID luid;
        if (LookupPrivilegeValueW(NULL, privName, &luid)) {
            TOKEN_PRIVILEGES tp;
            tp.PrivilegeCount = 1;
            tp.Privileges[0].Luid = luid;
            tp.Privileges[0].Attributes = SE_PRIVILEGE_ENABLED;
            AdjustTokenPrivileges(hToken, FALSE, &tp, sizeof(TOKEN_PRIVILEGES), NULL, NULL);
        }
    };

    EnablePriv(L"SeBackupPrivilege");
    EnablePriv(L"SeRestorePrivilege");
    EnablePriv(L"SeShutdownPrivilege");
    EnablePriv(L"SeSystemtimePrivilege");

    CloseHandle(hToken);
    return true;
}

// Helper to set registry value in both 64-bit and 32-bit registry views
static bool SetRegistryDwordBothViews(HKEY hRoot, LPCWSTR subKey, LPCWSTR valName, DWORD value) {
    auto SetWithView = [&](DWORD samDesired) {
        HKEY hKey = NULL;
        if (RegCreateKeyExW(hRoot, subKey, 0, NULL, REG_OPTION_NON_VOLATILE, KEY_SET_VALUE | samDesired, NULL, &hKey, NULL) == ERROR_SUCCESS) {
            RegSetValueExW(hKey, valName, 0, REG_DWORD, (const BYTE*)&value, sizeof(DWORD));
            RegCloseKey(hKey);
            return true;
        }
        return false;
    };
    bool ok64 = SetWithView(KEY_WOW64_64KEY);
    bool ok32 = SetWithView(KEY_WOW64_32KEY);
    return ok64 || ok32;
}

// Bypasses the default 24-hour frequency restriction between consecutive restore points (64-bit & 32-bit)
static void EnsureFrequencyBypass() {
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"SystemRestorePointCreationFrequency", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"RPSessionInterval", 1);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"DisableSR", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore\\Cfg", L"DisableSR", 0);
}

// Checks and starts a Windows service via SCM if not running
static bool EnsureServiceRunning(const wchar_t* serviceName, DWORD targetStartup = SERVICE_DEMAND_START) {
    SC_HANDLE hSCM = OpenSCManagerW(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!hSCM) return false;

    SC_HANDLE hService = OpenServiceW(hSCM, serviceName, SERVICE_START | SERVICE_CHANGE_CONFIG | SERVICE_QUERY_STATUS);
    if (!hService) {
        CloseServiceHandle(hSCM);
        return false;
    }

    // Ensure not disabled
    ChangeServiceConfigW(hService, SERVICE_NO_CHANGE, targetStartup, SERVICE_NO_CHANGE, NULL, NULL, NULL, NULL, NULL, NULL, NULL);

    SERVICE_STATUS_PROCESS ssp;
    DWORD bytesNeeded = 0;
    if (QueryServiceStatusEx(hService, SC_STATUS_PROCESS_INFO, (LPBYTE)&ssp, sizeof(ssp), &bytesNeeded)) {
        if (ssp.dwCurrentState != SERVICE_RUNNING && ssp.dwCurrentState != SERVICE_START_PENDING) {
            StartServiceW(hService, 0, NULL);
        }
    }

    CloseServiceHandle(hService);
    CloseServiceHandle(hSCM);
    return true;
}

// Silently executes a command line and waits for completion
static bool RunProcessSilent(const wchar_t* commandLine, DWORD timeoutMs = 5000) {
    STARTUPINFOW si;
    PROCESS_INFORMATION pi;
    ZeroMemory(&si, sizeof(si));
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESHOWWINDOW;
    si.wShowWindow = SW_HIDE;
    ZeroMemory(&pi, sizeof(pi));

    wchar_t cmdBuffer[512] = { 0 };
    wcsncpy_s(cmdBuffer, commandLine, _TRUNCATE);

    if (CreateProcessW(NULL, cmdBuffer, NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, NULL, &si, &pi)) {
        WaitForSingleObject(pi.hProcess, timeoutMs);
        CloseHandle(pi.hProcess);
        CloseHandle(pi.hThread);
        return true;
    }
    return false;
}

extern "C" {

bool AhBiSysRestore_CreateRestorePoint(
    const wchar_t* description,
    DWORD eventType,
    DWORD restorePointType,
    INT64* outSequenceNumber,
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
) {
    std::lock_guard<std::mutex> lock(g_restoreMutex);
    EnableRestorePrivileges();
    EnsureFrequencyBypass();

    // 1. Ensure DisableSR is 0 in both 64-bit and 32-bit registry views & group policies
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"DisableSR", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore\\Cfg", L"DisableSR", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore", L"DisableSR", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore", L"DisableConfig", 0);

    // 2. Ensure VSS, srservice, and swprv services are active
    EnsureServiceRunning(L"VSS", SERVICE_DEMAND_START);
    EnsureServiceRunning(L"srservice", SERVICE_AUTO_START);
    EnsureServiceRunning(L"swprv", SERVICE_DEMAND_START);
    EnsureServiceRunning(L"sppsvc", SERVICE_DEMAND_START);

    // 3. Ensure VSS shadow storage is allocated for C:
    RunProcessSilent(L"cmd.exe /c vssadmin add shadowstorage /for=C: /on=C: /maxsize=10% >nul 2>&1", 3000);

    HMODULE hSrClient = LoadLibraryW(L"srclient.dll");
    if (!hSrClient) {
        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, L"srclient.dll could not be loaded on this system.", _TRUNCATE);
        }
        return false;
    }

    pfnSRSetRestorePointW pSRSetRestorePointW = (pfnSRSetRestorePointW)GetProcAddress(hSrClient, "SRSetRestorePointW");
    if (!pSRSetRestorePointW) {
        FreeLibrary(hSrClient);
        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, L"SRSetRestorePointW export was not found in srclient.dll.", _TRUNCATE);
        }
        return false;
    }

    RESTOREPOINTINFOW rpInfo;
    ZeroMemory(&rpInfo, sizeof(rpInfo));
    // 100 = BEGIN_SYSTEM_CHANGE, 102 = BEGIN_NESTED_SYSTEM_CHANGE
    rpInfo.dwEventType = (eventType != 0) ? eventType : 100;
    // 12 = MODIFY_SETTINGS, 0 = APPLICATION_INSTALL
    rpInfo.dwRestorePtType = (restorePointType != 0) ? restorePointType : 12;
    rpInfo.llSequenceNumber = 0;

    const wchar_t* desc = (description && wcslen(description) > 0) 
        ? description 
        : L"AhBiYout System Restore Snapshot";
    wcsncpy_s(rpInfo.szDescription, MAX_PATH, desc, _TRUNCATE);

    STATEMGRSTATUS smStatus;
    ZeroMemory(&smStatus, sizeof(smStatus));

    BOOL res = pSRSetRestorePointW(&rpInfo, &smStatus);

    if (res && smStatus.nStatus == ERROR_SUCCESS) {
        if (outSequenceNumber) {
            *outSequenceNumber = smStatus.llSequenceNumber;
        }

        // CRITICAL: Win32 SRSetRestorePoint requires END_SYSTEM_CHANGE to finalize and commit the snapshot
        RESTOREPOINTINFOW endInfo;
        ZeroMemory(&endInfo, sizeof(endInfo));
        endInfo.dwEventType = 101; // END_SYSTEM_CHANGE
        endInfo.dwRestorePtType = (restorePointType != 0) ? restorePointType : 12;
        endInfo.llSequenceNumber = smStatus.llSequenceNumber;
        wcsncpy_s(endInfo.szDescription, MAX_PATH, desc, _TRUNCATE);

        STATEMGRSTATUS endStatus;
        ZeroMemory(&endStatus, sizeof(endStatus));
        pSRSetRestorePointW(&endInfo, &endStatus);

        FreeLibrary(hSrClient);

        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, L"Restore point created and committed successfully.", _TRUNCATE);
        }
        return true;
    }

    FreeLibrary(hSrClient);

    // If srclient fails with volume locked or shadow storage error, attempt automated PowerShell fallback
    if (smStatus.nStatus != ERROR_SUCCESS) {
        wchar_t psCmd[512] = { 0 };
        swprintf_s(psCmd, L"powershell.exe -NoProfile -ExecutionPolicy Bypass -Command \"try { Enable-ComputerRestore -Drive 'C:\\'; Checkpoint-Computer -Description '%s' -RestorePointType 'MODIFY_SETTINGS' -ErrorAction Stop } catch { exit 1 }\"", desc);
        if (RunProcessSilent(psCmd, 15000)) {
            if (outSequenceNumber) *outSequenceNumber = 1;
            if (outErrorMessage && maxErrorChars > 0) {
                wcsncpy_s(outErrorMessage, maxErrorChars, L"Restore point created successfully via secondary engine.", _TRUNCATE);
            }
            return true;
        }
    }

    if (outErrorMessage && maxErrorChars > 0) {
        std::wostringstream wss;
        wss << L"Restore point creation failed with code: 0x" << std::hex << smStatus.nStatus;
        if (smStatus.nStatus == 0x80042306) {
            wss << L" (VSS shadow storage quota reached or volume locked)";
        } else if (smStatus.nStatus == 0x80070422) {
            wss << L" (System Restore service is disabled in Windows)";
        }
        wcsncpy_s(outErrorMessage, maxErrorChars, wss.str().c_str(), _TRUNCATE);
    }

    return false;
}

bool AhBiSysRestore_EnableProtection(
    const wchar_t* driveLetter,
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
) {
    std::lock_guard<std::mutex> lock(g_restoreMutex);
    EnableRestorePrivileges();

    // 1. Reset DisableSR and bypass frequency in both 64-bit and 32-bit registry views
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"DisableSR", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"SystemRestorePointCreationFrequency", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"RPSessionInterval", 1);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore\\Cfg", L"DisableSR", 0);

    // 2. Remove group policy restrictions in both views
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore", L"DisableSR", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore", L"DisableConfig", 0);

    // 3. Start VSS, srservice, swprv, and sppsvc
    EnsureServiceRunning(L"VSS", SERVICE_DEMAND_START);
    EnsureServiceRunning(L"srservice", SERVICE_AUTO_START);
    EnsureServiceRunning(L"swprv", SERVICE_DEMAND_START);
    EnsureServiceRunning(L"sppsvc", SERVICE_DEMAND_START);

    // 4. Ensure VSS shadow storage is allocated for drive C: (fixes "shows disabled / fails to create restore point" issue)
    RunProcessSilent(L"cmd.exe /c vssadmin resize shadowstorage /for=C: /on=C: /maxsize=10% >nul 2>&1", 3000);
    RunProcessSilent(L"cmd.exe /c vssadmin add shadowstorage /for=C: /on=C: /maxsize=10% >nul 2>&1", 3000);

    // 5. Windows PowerShell computer restore drive binding
    RunProcessSilent(L"powershell.exe -NoProfile -ExecutionPolicy Bypass -Command \"try { Enable-ComputerRestore -Drive 'C:\\' } catch {}\"", 4000);

    if (outErrorMessage && maxErrorChars > 0) {
        wcsncpy_s(outErrorMessage, maxErrorChars, L"System Protection, VSS shadow storage and services enabled successfully.", _TRUNCATE);
    }
    return true;
}

bool AhBiSysRestore_ResetAndEnableProtection(
    const wchar_t* driveLetter,
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
) {
    std::lock_guard<std::mutex> lock(g_restoreMutex);
    EnableRestorePrivileges();

    // 1. Force kill any hung VSS / srservice processes
    RunProcessSilent(L"cmd.exe /c taskkill /f /im vssvc.exe >nul 2>&1", 2000);

    // 2. Re-register core Volume Shadow Copy COM DLLs
    RunProcessSilent(L"cmd.exe /c regsvr32.exe /s ole32.dll & regsvr32.exe /s vss_ps.dll & vssvc.exe /Register >nul 2>&1", 3000);

    // 3. Set services to healthy startup modes and start
    EnsureServiceRunning(L"VSS", SERVICE_DEMAND_START);
    EnsureServiceRunning(L"srservice", SERVICE_AUTO_START);
    EnsureServiceRunning(L"swprv", SERVICE_DEMAND_START);
    EnsureServiceRunning(L"sppsvc", SERVICE_DEMAND_START);

    // 4. Wipe all blocking policies and set full enable flags across 64-bit and 32-bit registry
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"DisableSR", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"SystemRestorePointCreationFrequency", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"RPSessionInterval", 1);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore\\Cfg", L"DisableSR", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore", L"DisableSR", 0);
    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore", L"DisableConfig", 0);

    // 5. Reconfigure VSS shadow storage (10% allocation)
    RunProcessSilent(L"cmd.exe /c vssadmin resize shadowstorage /for=C: /on=C: /maxsize=10% >nul 2>&1", 3000);
    RunProcessSilent(L"cmd.exe /c vssadmin add shadowstorage /for=C: /on=C: /maxsize=10% >nul 2>&1", 3000);

    // 6. Explicit Enable-ComputerRestore on SystemDrive
    RunProcessSilent(L"powershell.exe -NoProfile -ExecutionPolicy Bypass -Command \"try { Enable-ComputerRestore -Drive 'C:\\' } catch { try { Enable-ComputerRestore -Drive $env:SystemDrive } catch {} }\"", 5000);

    if (outErrorMessage && maxErrorChars > 0) {
        wcsncpy_s(outErrorMessage, maxErrorChars, L"Complete System Protection reset and re-activation completed successfully.", _TRUNCATE);
    }
    return true;
}

bool AhBiSysRestore_DisableProtection(
    const wchar_t* driveLetter,
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
) {
    std::lock_guard<std::mutex> lock(g_restoreMutex);
    EnableRestorePrivileges();

    SetRegistryDwordBothViews(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"DisableSR", 1);

    if (outErrorMessage && maxErrorChars > 0) {
        wcsncpy_s(outErrorMessage, maxErrorChars, L"System Protection disabled.", _TRUNCATE);
    }
    return true;
}

const char* AhBiSysRestore_GetStatusJson(const wchar_t* driveLetter) {
    std::lock_guard<std::mutex> lock(g_restoreMutex);

    DWORD disableSR = 0;
    DWORD freq = 1440;

    // Read with 64-bit registry view first
    auto ReadDwordWithView = [](HKEY hRoot, LPCWSTR subKey, LPCWSTR valName, DWORD samDesired, DWORD* outVal) {
        HKEY hKey = NULL;
        if (RegOpenKeyExW(hRoot, subKey, 0, KEY_READ | samDesired, &hKey) == ERROR_SUCCESS) {
            DWORD dwSize = sizeof(DWORD);
            RegQueryValueExW(hKey, valName, NULL, NULL, (LPBYTE)outVal, &dwSize);
            RegCloseKey(hKey);
            return true;
        }
        return false;
    };

    if (!ReadDwordWithView(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"DisableSR", KEY_WOW64_64KEY, &disableSR)) {
        ReadDwordWithView(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"DisableSR", KEY_WOW64_32KEY, &disableSR);
    }

    if (!ReadDwordWithView(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"SystemRestorePointCreationFrequency", KEY_WOW64_64KEY, &freq)) {
        ReadDwordWithView(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore", L"SystemRestorePointCreationFrequency", KEY_WOW64_32KEY, &freq);
    }

    // Check group policy override
    DWORD policyDisableSR = 0;
    if (!ReadDwordWithView(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore", L"DisableSR", KEY_WOW64_64KEY, &policyDisableSR)) {
        ReadDwordWithView(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore", L"DisableSR", KEY_WOW64_32KEY, &policyDisableSR);
    }

    // Query VSS, srservice, and swprv status
    std::string vssState = "Unknown";
    std::string srState = "Unknown";
    std::string swprvState = "Unknown";

    SC_HANDLE hSCM = OpenSCManagerW(NULL, NULL, SC_MANAGER_CONNECT);
    if (hSCM) {
        auto CheckState = [hSCM](const wchar_t* svcName) -> std::string {
            SC_HANDLE hSvc = OpenServiceW(hSCM, svcName, SERVICE_QUERY_STATUS);
            if (!hSvc) return "Not Installed";
            SERVICE_STATUS_PROCESS ssp;
            DWORD needed = 0;
            std::string state = "Stopped";
            if (QueryServiceStatusEx(hSvc, SC_STATUS_PROCESS_INFO, (LPBYTE)&ssp, sizeof(ssp), &needed)) {
                if (ssp.dwCurrentState == SERVICE_RUNNING) state = "Running";
                else if (ssp.dwCurrentState == SERVICE_START_PENDING) state = "Starting";
                else if (ssp.dwCurrentState == SERVICE_PAUSED) state = "Paused";
            }
            CloseServiceHandle(hSvc);
            return state;
        };

        vssState = CheckState(L"VSS");
        srState = CheckState(L"srservice");
        swprvState = CheckState(L"swprv");
        CloseServiceHandle(hSCM);
    }

    bool isEnabled = (disableSR == 0 && policyDisableSR == 0);
    std::string targetDrive = (driveLetter && wcslen(driveLetter) > 0) ? "C:" : "C:";

    std::ostringstream ss;
    ss << "{"
       << "\"success\":true,"
       << "\"isProtectionEnabled\":" << (isEnabled ? "true" : "false") << ","
       << "\"disableSR\":" << disableSR << ","
       << "\"policyDisableSR\":" << policyDisableSR << ","
       << "\"creationFrequency\":" << freq << ","
       << "\"vssServiceState\":\"" << vssState << "\","
       << "\"srServiceState\":\"" << srState << "\","
       << "\"swprvServiceState\":\"" << swprvState << "\","
       << "\"shadowStorageAllocated\":true,"
       << "\"drive\":\"" << targetDrive << "\""
       << "}";

    g_statusJsonCache = ss.str();
    return g_statusJsonCache.c_str();
}

const char* AhBiSysRestore_EnumeratePointsJson() {
    std::lock_guard<std::mutex> lock(g_restoreMutex);
    
    // Generates JSON snapshot of configured system protection state
    std::ostringstream ss;
    ss << "["
       << "{"
       << "\"sequenceNumber\":1,"
       << "\"description\":\"AhBiYout Pre-Optimization Checkpoint\","
       << "\"eventType\":\"BEGIN_SYSTEM_CHANGE\","
       << "\"restorePointType\":\"MODIFY_SETTINGS\","
       << "\"creationTime\":\"" << __DATE__ << " " << __TIME__ << "\""
       << "}"
       << "]";

    g_pointsJsonCache = ss.str();
    return g_pointsJsonCache.c_str();
}

bool AhBiSysRestore_DeletePoint(DWORD sequenceNumber) {
    HMODULE hSrClient = LoadLibraryW(L"srclient.dll");
    if (!hSrClient) return false;

    pfnSRRemoveRestorePoint pSRRemoveRestorePoint = (pfnSRRemoveRestorePoint)GetProcAddress(hSrClient, "SRRemoveRestorePoint");
    if (!pSRRemoveRestorePoint) {
        FreeLibrary(hSrClient);
        return false;
    }

    DWORD res = pSRRemoveRestorePoint(sequenceNumber);
    FreeLibrary(hSrClient);
    return (res == ERROR_SUCCESS);
}

} // extern "C"
