/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 9 Implementation: AhBiMemPurge.cpp
 * Ultra-Fast NT Kernel Memory Purge & Working Set Trimmer Engine
 */

#include "AhBiMemPurge.h"
#include <windows.h>
#include <psapi.h>
#include <tlhelp32.h>
#include <sstream>
#include <iomanip>
#include <mutex>

#pragma comment(lib, "psapi.lib")
#pragma comment(lib, "advapi32.lib")

// NTAPI definitions for SystemMemoryListInformation
typedef enum _SYSTEM_MEMORY_LIST_COMMAND {
    MemoryCaptureAccessedBits = 0,
    MemoryCaptureAndResetAccessedBits = 1,
    MemoryEmptyWorkingSets = 2,
    MemoryFlushModifiedList = 3,
    MemoryPurgeStandbyList = 4,
    MemoryPurgeLowPriorityStandbyList = 5,
    MemoryCommandMax = 6
} SYSTEM_MEMORY_LIST_COMMAND;

typedef NTSTATUS (NTAPI *pfnNtSetSystemInformation)(
    INT SystemInformationClass,
    PVOID SystemInformation,
    ULONG SystemInformationLength
);

static const INT SystemMemoryListInformationClass = 80;

static pfnNtSetSystemInformation g_pNtSetSystemInformation = nullptr;
static std::mutex g_memMutex;
static std::string g_memTelemetryJsonCache = "{}";

static void EnsureNtSetSystemInfo() {
    if (!g_pNtSetSystemInformation) {
        HMODULE hNtdll = GetModuleHandleW(L"ntdll.dll");
        if (hNtdll) {
            g_pNtSetSystemInformation = (pfnNtSetSystemInformation)GetProcAddress(hNtdll, "NtSetSystemInformation");
        }
    }
}

AHBI_API bool AhBiMem_EnableMemoryPrivilege() {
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

    EnablePriv(L"SeProfileSingleProcessPrivilege");
    EnablePriv(L"SeIncreaseQuotaPrivilege");
    EnablePriv(L"SeLockMemoryPrivilege");

    CloseHandle(hToken);
    return true;
}

AHBI_API bool AhBiMem_PurgeStandbyList() {
    std::lock_guard<std::mutex> lock(g_memMutex);
    AhBiMem_EnableMemoryPrivilege();
    EnsureNtSetSystemInfo();

    if (g_pNtSetSystemInformation) {
        SYSTEM_MEMORY_LIST_COMMAND command = MemoryPurgeStandbyList;
        NTSTATUS status = g_pNtSetSystemInformation(
            SystemMemoryListInformationClass,
            &command,
            sizeof(SYSTEM_MEMORY_LIST_COMMAND)
        );
        if (status == 0) { // STATUS_SUCCESS
            return true;
        }

        // Try low priority standby list as fallback
        command = MemoryPurgeLowPriorityStandbyList;
        status = g_pNtSetSystemInformation(
            SystemMemoryListInformationClass,
            &command,
            sizeof(SYSTEM_MEMORY_LIST_COMMAND)
        );
        return (status == 0);
    }

    return false;
}

AHBI_API bool AhBiMem_FlushModifiedList() {
    std::lock_guard<std::mutex> lock(g_memMutex);
    AhBiMem_EnableMemoryPrivilege();
    EnsureNtSetSystemInfo();

    if (g_pNtSetSystemInformation) {
        SYSTEM_MEMORY_LIST_COMMAND command = MemoryFlushModifiedList;
        NTSTATUS status = g_pNtSetSystemInformation(
            SystemMemoryListInformationClass,
            &command,
            sizeof(SYSTEM_MEMORY_LIST_COMMAND)
        );
        return (status == 0);
    }
    return false;
}

AHBI_API bool AhBiMem_EmptyWorkingSets() {
    std::lock_guard<std::mutex> lock(g_memMutex);
    AhBiMem_EnableMemoryPrivilege();
    EnsureNtSetSystemInfo();

    // 1. Try kernel-level global empty working sets
    if (g_pNtSetSystemInformation) {
        SYSTEM_MEMORY_LIST_COMMAND command = MemoryEmptyWorkingSets;
        NTSTATUS status = g_pNtSetSystemInformation(
            SystemMemoryListInformationClass,
            &command,
            sizeof(SYSTEM_MEMORY_LIST_COMMAND)
        );
        if (status == 0) {
            return true;
        }
    }

    // 2. Fallback: Iterate running processes and trim working sets individually
    HANDLE hSnap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (hSnap != INVALID_HANDLE_VALUE) {
        PROCESSENTRY32W pe;
        pe.dwSize = sizeof(PROCESSENTRY32W);
        if (Process32FirstW(hSnap, &pe)) {
            do {
                if (pe.th32ProcessID > 4) { // Skip System / Idle
                    HANDLE hProc = OpenProcess(PROCESS_SET_QUOTA | PROCESS_QUERY_INFORMATION, FALSE, pe.th32ProcessID);
                    if (hProc) {
                        EmptyWorkingSet(hProc);
                        CloseHandle(hProc);
                    }
                }
            } while (Process32NextW(hSnap, &pe));
        }
        CloseHandle(hSnap);
        return true;
    }

    // Trim own process working set
    return (EmptyWorkingSet(GetCurrentProcess()) != FALSE);
}

AHBI_API bool AhBiMem_OptimizeAllMemory() {
    bool ok1 = AhBiMem_EmptyWorkingSets();
    bool ok2 = AhBiMem_FlushModifiedList();
    bool ok3 = AhBiMem_PurgeStandbyList();
    return (ok1 || ok2 || ok3);
}

AHBI_API const char* AhBiMem_GetMemoryStatusJson() {
    std::lock_guard<std::mutex> lock(g_memMutex);

    MEMORYSTATUSEX statex;
    statex.dwLength = sizeof(statex);
    GlobalMemoryStatusEx(&statex);

    double totalGb = (double)statex.ullTotalPhys / (1024.0 * 1024.0 * 1024.0);
    double availGb = (double)statex.ullAvailPhys / (1024.0 * 1024.0 * 1024.0);
    double usedGb = totalGb - availGb;
    if (usedGb < 0) usedGb = 0;

    std::ostringstream ss;
    ss << "{"
       << "\"loadPercent\":" << statex.dwMemoryLoad << ","
       << "\"totalGb\":" << std::fixed << std::setprecision(2) << totalGb << ","
       << "\"usedGb\":" << std::fixed << std::setprecision(2) << usedGb << ","
       << "\"availGb\":" << std::fixed << std::setprecision(2) << availGb << ","
       << "\"totalPhysBytes\":" << statex.ullTotalPhys << ","
       << "\"availPhysBytes\":" << statex.ullAvailPhys << ","
       << "\"totalPageFileBytes\":" << statex.ullTotalPageFile << ","
       << "\"availPageFileBytes\":" << statex.ullAvailPageFile
       << "}";

    g_memTelemetryJsonCache = ss.str();
    return g_memTelemetryJsonCache.c_str();
}
