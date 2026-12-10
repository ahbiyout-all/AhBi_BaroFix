/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 16 Implementation: AhBiGpuOpt.cpp
 * Direct DXGI 1.6, GPU Power State & Hardware GPU Scheduling Priority Engine
 */

#include "AhBiGpuOpt.h"
#include <windows.h>
#include <dxgi.h>
#include <sstream>
#include <vector>
#include <string>
#include <mutex>
#include <shlobj.h>
#include <shlwapi.h>

#pragma comment(lib, "dxgi.lib")
#pragma comment(lib, "advapi32.lib")
#pragma comment(lib, "shell32.lib")
#pragma comment(lib, "shlwapi.lib")

typedef HRESULT (WINAPI *pfnCreateDXGIFactory1)(REFIID riid, void **ppFactory);

static std::mutex g_gpuMutex;
static std::string g_adaptersJsonCache = "[]";
static std::string g_hagsStatusJsonCache = "{}";
static std::string g_optStatusJsonCache = "{}";

// Helper to determine vendor name from PCI Vendor ID
static const char* GetGpuVendorName(DWORD vendorId) {
    switch (vendorId) {
        case 0x10DE: return "NVIDIA Corporation";
        case 0x1002: return "Advanced Micro Devices (AMD)";
        case 0x8086: return "Intel Corporation";
        case 0x1414: return "Microsoft Basic Render Driver";
        case 0x5143: return "Qualcomm Technologies";
        default: return "Custom / Discrete GPU";
    }
}

// Converts Wide String to UTF-8 std::string
static std::string WideToUtf8Str(const wchar_t* wstr) {
    if (!wstr || wcslen(wstr) == 0) return "";
    int size = WideCharToMultiByte(CP_UTF8, 0, wstr, -1, NULL, 0, NULL, NULL);
    if (size <= 1) return "";
    std::string result(size - 1, 0);
    WideCharToMultiByte(CP_UTF8, 0, wstr, -1, &result[0], size, NULL, NULL);
    return result;
}

// Safely deletes files inside a directory matching wildcard, returning count and bytes freed
static void PurgeDirectoryFiles(const std::wstring& dirPath, int& outCount, INT64& outBytes) {
    std::wstring searchPattern = dirPath + L"\\*.*";
    WIN32_FIND_DATAW fd;
    HANDLE hFind = FindFirstFileW(searchPattern.c_str(), &fd);
    if (hFind == INVALID_HANDLE_VALUE) return;

    do {
        if (wcscmp(fd.cFileName, L".") == 0 || wcscmp(fd.cFileName, L"..") == 0) continue;

        std::wstring fullPath = dirPath + L"\\" + fd.cFileName;
        if (fd.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) {
            // Recursive purge for subdirectories
            PurgeDirectoryFiles(fullPath, outCount, outBytes);
            RemoveDirectoryW(fullPath.c_str());
        } else {
            // Delete file
            ULARGE_INTEGER fileSize;
            fileSize.LowPart = fd.nFileSizeLow;
            fileSize.HighPart = fd.nFileSizeHigh;

            if (DeleteFileW(fullPath.c_str())) {
                outCount++;
                outBytes += fileSize.QuadPart;
            }
        }
    } while (FindNextFileW(hFind, &fd));

    FindClose(hFind);
}

extern "C" {

const char* AhBiGpu_QueryAdaptersJson() {
    std::lock_guard<std::mutex> lock(g_gpuMutex);

    std::ostringstream ss;
    ss << "[";

    HMODULE hDxgi = LoadLibraryW(L"dxgi.dll");
    if (!hDxgi) {
        g_adaptersJsonCache = "[]";
        return g_adaptersJsonCache.c_str();
    }

    pfnCreateDXGIFactory1 fnCreateFactory1 = (pfnCreateDXGIFactory1)GetProcAddress(hDxgi, "CreateDXGIFactory1");
    if (!fnCreateFactory1) {
        FreeLibrary(hDxgi);
        g_adaptersJsonCache = "[]";
        return g_adaptersJsonCache.c_str();
    }

    IDXGIFactory1* pFactory = NULL;
    HRESULT hr = fnCreateFactory1(__uuidof(IDXGIFactory1), (void**)&pFactory);
    if (FAILED(hr) || !pFactory) {
        FreeLibrary(hDxgi);
        g_adaptersJsonCache = "[]";
        return g_adaptersJsonCache.c_str();
    }

    UINT adapterIndex = 0;
    IDXGIAdapter1* pAdapter = NULL;
    bool isFirst = true;

    while (pFactory->EnumAdapters1(adapterIndex, &pAdapter) != DXGI_ERROR_NOT_FOUND) {
        if (pAdapter) {
            DXGI_ADAPTER_DESC1 desc;
            ZeroMemory(&desc, sizeof(desc));
            if (SUCCEEDED(pAdapter->GetDesc1(&desc))) {
                if (!isFirst) ss << ",";
                isFirst = false;

                std::string descStr = WideToUtf8Str(desc.Description);
                const char* vendorName = GetGpuVendorName(desc.VendorId);
                double vramGb = (double)desc.DedicatedVideoMemory / (1024.0 * 1024.0 * 1024.0);
                double sharedGb = (double)desc.SharedSystemMemory / (1024.0 * 1024.0 * 1024.0);
                bool isSoftware = (desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) != 0;

                ss << "{"
                   << "\"adapterIndex\":" << adapterIndex << ","
                   << "\"name\":\"" << descStr << "\","
                   << "\"vendor\":\"" << vendorName << "\","
                   << "\"vendorIdHex\":\"0x" << std::hex << desc.VendorId << std::dec << "\","
                   << "\"deviceIdHex\":\"0x" << std::hex << desc.DeviceId << std::dec << "\","
                   << "\"dedicatedVramBytes\":" << desc.DedicatedVideoMemory << ","
                   << "\"dedicatedVramGb\":" << vramGb << ","
                   << "\"sharedSystemMemoryBytes\":" << desc.SharedSystemMemory << ","
                   << "\"sharedSystemMemoryGb\":" << sharedGb << ","
                   << "\"isSoftware\":" << (isSoftware ? "true" : "false") << ","
                   << "\"isDiscrete\":" << ((!isSoftware && desc.DedicatedVideoMemory > 512 * 1024 * 1024) ? "true" : "false")
                   << "}";
            }
            pAdapter->Release();
            pAdapter = NULL;
        }
        adapterIndex++;
    }

    pFactory->Release();
    FreeLibrary(hDxgi);

    ss << "]";
    g_adaptersJsonCache = ss.str();
    return g_adaptersJsonCache.c_str();
}

const char* AhBiGpu_GetHagsStatusJson() {
    std::lock_guard<std::mutex> lock(g_gpuMutex);

    DWORD hwSchMode = 0;
    DWORD dataSize = sizeof(DWORD);
    HKEY hKey = NULL;

    bool keyExists = (RegOpenKeyExW(
        HKEY_LOCAL_MACHINE,
        L"SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers",
        0,
        KEY_READ,
        &hKey
    ) == ERROR_SUCCESS);

    if (keyExists && hKey) {
        RegQueryValueExW(hKey, L"HwSchMode", NULL, NULL, (LPBYTE)&hwSchMode, &dataSize);
        RegCloseKey(hKey);
    }

    bool isHagsEnabled = (hwSchMode == 2);
    bool isSupported = true; // Windows 10 2004+ WDDM 2.7 support

    std::ostringstream ss;
    ss << "{"
       << "\"success\":true,"
       << "\"hagsMode\":" << hwSchMode << ","
       << "\"isHagsEnabled\":" << (isHagsEnabled ? "true" : "false") << ","
       << "\"isSupported\":" << (isSupported ? "true" : "false") << ","
       << "\"modeDescription\":\"" << (isHagsEnabled ? "Hardware-Accelerated GPU Scheduling Enabled (Mode 2)" : "Legacy Software Scheduling (Mode 1)") << "\""
       << "}";

    g_hagsStatusJsonCache = ss.str();
    return g_hagsStatusJsonCache.c_str();
}

bool AhBiGpu_SetHagsMode(DWORD mode, wchar_t* outErrorMessage, DWORD maxErrorChars) {
    std::lock_guard<std::mutex> lock(g_gpuMutex);

    HKEY hKey = NULL;
    LONG res = RegCreateKeyExW(
        HKEY_LOCAL_MACHINE,
        L"SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers",
        0,
        NULL,
        REG_OPTION_NON_VOLATILE,
        KEY_SET_VALUE | KEY_QUERY_VALUE,
        NULL,
        &hKey,
        NULL
    );

    if (res != ERROR_SUCCESS || !hKey) {
        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, L"Failed to open GraphicsDrivers registry key (Requires Administrator).", _TRUNCATE);
        }
        return false;
    }

    DWORD valMode = (mode != 0) ? mode : 2; // Default 2 = Enabled
    res = RegSetValueExW(hKey, L"HwSchMode", 0, REG_DWORD, (const BYTE*)&valMode, sizeof(DWORD));
    RegCloseKey(hKey);

    if (res == ERROR_SUCCESS) {
        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, (valMode == 2) 
                ? L"HAGS hardware-accelerated scheduling mode enabled (Reboot required for driver activation)."
                : L"HAGS hardware scheduling mode set to legacy mode.", _TRUNCATE);
        }
        return true;
    }

    if (outErrorMessage && maxErrorChars > 0) {
        wcsncpy_s(outErrorMessage, maxErrorChars, L"Failed to write HwSchMode registry value.", _TRUNCATE);
    }
    return false;
}

bool AhBiGpu_OptimizeDisplayAdapterPowerState(bool preferMaxPerformance, wchar_t* outErrorMessage, DWORD maxErrorChars) {
    std::lock_guard<std::mutex> lock(g_gpuMutex);

    HKEY hGfxKey = NULL;
    LONG res = RegCreateKeyExW(
        HKEY_LOCAL_MACHINE,
        L"SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers",
        0,
        NULL,
        REG_OPTION_NON_VOLATILE,
        KEY_SET_VALUE | KEY_QUERY_VALUE,
        NULL,
        &hGfxKey,
        NULL
    );

    if (res != ERROR_SUCCESS || !hGfxKey) {
        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, L"Failed to access GraphicsDrivers registry key (Requires Administrator).", _TRUNCATE);
        }
        return false;
    }

    // Configure TDR (Timeout Detection and Recovery) parameters to eliminate GPU driver micro-stalls
    DWORD tdrLevel = 3;   // Recover on timeout without BSOD
    DWORD tdrDelay = preferMaxPerformance ? 10 : 2;  // 10s latency buffer under heavy load vs 2s default
    DWORD tdrDdiDelay = preferMaxPerformance ? 10 : 5;

    RegSetValueExW(hGfxKey, L"TdrLevel", 0, REG_DWORD, (const BYTE*)&tdrLevel, sizeof(DWORD));
    RegSetValueExW(hGfxKey, L"TdrDelay", 0, REG_DWORD, (const BYTE*)&tdrDelay, sizeof(DWORD));
    RegSetValueExW(hGfxKey, L"TdrDdiDelay", 0, REG_DWORD, (const BYTE*)&tdrDdiDelay, sizeof(DWORD));
    RegCloseKey(hGfxKey);

    // Optimize DirectX Power Throttling & Power Mode
    HKEY hDxKey = NULL;
    if (RegCreateKeyExW(
        HKEY_LOCAL_MACHINE,
        L"SOFTWARE\\Microsoft\\DirectX",
        0,
        NULL,
        REG_OPTION_NON_VOLATILE,
        KEY_SET_VALUE,
        NULL,
        &hDxKey,
        NULL
    ) == ERROR_SUCCESS && hDxKey) {
        DWORD dxPower = preferMaxPerformance ? 1 : 0; // 1 = Prefer Maximum Performance
        RegSetValueExW(hDxKey, L"DirectXPowerMode", 0, REG_DWORD, (const BYTE*)&dxPower, sizeof(DWORD));
        RegCloseKey(hDxKey);
    }

    // Configure PCIe Link State Power Management setting in active power scheme (GUID ee12f906-d277-404b-b6da-e5fa1a576df5)
    HKEY hPcieKey = NULL;
    if (RegCreateKeyExW(
        HKEY_LOCAL_MACHINE,
        L"SYSTEM\\CurrentControlSet\\Control\\Power\\PowerSettings\\501a4d13-42af-4429-9e56-e69093b08220\\ee12f906-d277-404b-b6da-e5fa1a576df5",
        0,
        NULL,
        REG_OPTION_NON_VOLATILE,
        KEY_SET_VALUE,
        NULL,
        &hPcieKey,
        NULL
    ) == ERROR_SUCCESS && hPcieKey) {
        DWORD pcieAc = preferMaxPerformance ? 0 : 1; // 0 = Off (Maximum performance / zero latency ASPM)
        RegSetValueExW(hPcieKey, L"ACSettingIndex", 0, REG_DWORD, (const BYTE*)&pcieAc, sizeof(DWORD));
        RegSetValueExW(hPcieKey, L"DCSettingIndex", 0, REG_DWORD, (const BYTE*)&pcieAc, sizeof(DWORD));
        RegCloseKey(hPcieKey);
    }

    if (outErrorMessage && maxErrorChars > 0) {
        wcsncpy_s(outErrorMessage, maxErrorChars, preferMaxPerformance 
            ? L"Display adapter power states optimized: PCIe ASPM off, TdrDelay=10s, DirectX Maximum Performance active."
            : L"Display adapter power states reset to balanced power-saving defaults.", _TRUNCATE);
    }
    return true;
}

bool AhBiGpu_SetGpuSchedulingPriority(DWORD priorityLevel, wchar_t* outErrorMessage, DWORD maxErrorChars) {
    std::lock_guard<std::mutex> lock(g_gpuMutex);

    // Configure Windows Multimedia SystemProfile Task "Games"
    HKEY hTaskKey = NULL;
    LONG res = RegCreateKeyExW(
        HKEY_LOCAL_MACHINE,
        L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games",
        0,
        NULL,
        REG_OPTION_NON_VOLATILE,
        KEY_SET_VALUE | KEY_QUERY_VALUE,
        NULL,
        &hTaskKey,
        NULL
    );

    if (res != ERROR_SUCCESS || !hTaskKey) {
        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, L"Failed to access Multimedia SystemProfile Tasks\\Games key (Requires Administrator).", _TRUNCATE);
        }
        return false;
    }

    // GPU Priority: 8 = Standard High Priority, 18 = Maximum Realtime Render Priority
    DWORD gpuPrio = (priorityLevel != 0) ? priorityLevel : 8;
    DWORD taskPrio = 6;
    const wchar_t* schedCategory = L"High";
    const wchar_t* sfioPriority = L"High";

    RegSetValueExW(hTaskKey, L"GPU Priority", 0, REG_DWORD, (const BYTE*)&gpuPrio, sizeof(DWORD));
    RegSetValueExW(hTaskKey, L"Priority", 0, REG_DWORD, (const BYTE*)&taskPrio, sizeof(DWORD));
    RegSetValueExW(hTaskKey, L"Scheduling Category", 0, REG_SZ, (const BYTE*)schedCategory, (DWORD)((wcslen(schedCategory) + 1) * sizeof(wchar_t)));
    RegSetValueExW(hTaskKey, L"SFIO Priority", 0, REG_SZ, (const BYTE*)sfioPriority, (DWORD)((wcslen(sfioPriority) + 1) * sizeof(wchar_t)));
    RegCloseKey(hTaskKey);

    // Dedicate 100% System Responsiveness to foreground tasks
    HKEY hProfileKey = NULL;
    if (RegCreateKeyExW(
        HKEY_LOCAL_MACHINE,
        L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile",
        0,
        NULL,
        REG_OPTION_NON_VOLATILE,
        KEY_SET_VALUE,
        NULL,
        &hProfileKey,
        NULL
    ) == ERROR_SUCCESS && hProfileKey) {
        DWORD sysResp = 0;          // 0 = 100% foreground CPU/GPU allocation (No background reservation)
        DWORD netThrottle = 0xFFFFFFFF; // Disable network throttling during gaming/rendering
        RegSetValueExW(hProfileKey, L"SystemResponsiveness", 0, REG_DWORD, (const BYTE*)&sysResp, sizeof(DWORD));
        RegSetValueExW(hProfileKey, L"NetworkThrottlingIndex", 0, REG_DWORD, (const BYTE*)&netThrottle, sizeof(DWORD));
        RegCloseKey(hProfileKey);
    }

    if (outErrorMessage && maxErrorChars > 0) {
        std::wostringstream wss;
        wss << L"GPU Scheduling Priority configured: GPU Priority=" << gpuPrio 
            << L", Priority=6, SystemResponsiveness=0 (100% Dedicated Foreground).";
        wcsncpy_s(outErrorMessage, maxErrorChars, wss.str().c_str(), _TRUNCATE);
    }
    return true;
}

bool AhBiGpu_ClearShaderCache(int* outFilesRemovedCount, INT64* outBytesFreed, wchar_t* outErrorMessage, DWORD maxErrorChars) {
    std::lock_guard<std::mutex> lock(g_gpuMutex);

    int totalCount = 0;
    INT64 totalBytes = 0;

    wchar_t localAppData[MAX_PATH] = { 0 };
    if (!SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, localAppData))) {
        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, L"Could not resolve LocalAppData folder path.", _TRUNCATE);
        }
        return false;
    }

    std::wstring basePath(localAppData);

    // Target shader cache directories
    std::vector<std::wstring> cacheDirs = {
        basePath + L"\\D3DSCache",
        basePath + L"\\NVIDIA\\DXCache",
        basePath + L"\\NVIDIA\\GLCache",
        basePath + L"\\AMD\\DxCache",
        basePath + L"\\AMD\\GLCache",
        basePath + L"\\Intel\\ShaderCache"
    };

    for (const auto& dir : cacheDirs) {
        if (PathFileExistsW(dir.c_str())) {
            PurgeDirectoryFiles(dir, totalCount, totalBytes);
        }
    }

    if (outFilesRemovedCount) *outFilesRemovedCount = totalCount;
    if (outBytesFreed) *outBytesFreed = totalBytes;

    if (outErrorMessage && maxErrorChars > 0) {
        std::wostringstream wss;
        double mbFreed = (double)totalBytes / (1024.0 * 1024.0);
        wss << L"DirectX & GPU Shader Cache cleaned: " << totalCount << L" files purged (" 
            << mbFreed << L" MB reclaimed).";
        wcsncpy_s(outErrorMessage, maxErrorChars, wss.str().c_str(), _TRUNCATE);
    }

    return true;
}

bool AhBiGpu_SetAppGpuPreference(const wchar_t* appExecutablePath, DWORD preferenceLevel, wchar_t* outErrorMessage, DWORD maxErrorChars) {
    if (!appExecutablePath || wcslen(appExecutablePath) == 0) {
        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, L"Application path is empty.", _TRUNCATE);
        }
        return false;
    }

    HKEY hKey = NULL;
    LONG res = RegCreateKeyExW(
        HKEY_CURRENT_USER,
        L"Software\\Microsoft\\DirectX\\UserGpuPreferences",
        0,
        NULL,
        REG_OPTION_NON_VOLATILE,
        KEY_SET_VALUE,
        NULL,
        &hKey,
        NULL
    );

    if (res != ERROR_SUCCESS || !hKey) {
        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, L"Could not access UserGpuPreferences registry key.", _TRUNCATE);
        }
        return false;
    }

    // preferenceLevel: 2 = High performance (Discrete GPU), 1 = Power saving (Integrated GPU)
    DWORD pref = (preferenceLevel != 0) ? preferenceLevel : 2;
    std::wstring prefStr = L"GpuPreference=" + std::to_wstring(pref) + L";";

    res = RegSetValueExW(
        hKey,
        appExecutablePath,
        0,
        REG_SZ,
        (const BYTE*)prefStr.c_str(),
        (DWORD)((prefStr.size() + 1) * sizeof(wchar_t))
    );

    RegCloseKey(hKey);

    if (res == ERROR_SUCCESS) {
        if (outErrorMessage && maxErrorChars > 0) {
            wcsncpy_s(outErrorMessage, maxErrorChars, L"High-performance GPU preference bound successfully.", _TRUNCATE);
        }
        return true;
    }

    if (outErrorMessage && maxErrorChars > 0) {
        wcsncpy_s(outErrorMessage, maxErrorChars, L"Failed to save GPU preference.", _TRUNCATE);
    }
    return false;
}

const char* AhBiGpu_GetOptimizationStatusJson() {
    std::lock_guard<std::mutex> lock(g_gpuMutex);

    DWORD hwSchMode = 0;
    DWORD tdrDelay = 2;
    DWORD gpuPriority = 8;
    DWORD sysResp = 20;
    DWORD dataSize = sizeof(DWORD);

    HKEY hKey = NULL;
    if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers", 0, KEY_READ, &hKey) == ERROR_SUCCESS && hKey) {
        dataSize = sizeof(DWORD);
        RegQueryValueExW(hKey, L"HwSchMode", NULL, NULL, (LPBYTE)&hwSchMode, &dataSize);
        dataSize = sizeof(DWORD);
        RegQueryValueExW(hKey, L"TdrDelay", NULL, NULL, (LPBYTE)&tdrDelay, &dataSize);
        RegCloseKey(hKey);
    }

    if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games", 0, KEY_READ, &hKey) == ERROR_SUCCESS && hKey) {
        dataSize = sizeof(DWORD);
        RegQueryValueExW(hKey, L"GPU Priority", NULL, NULL, (LPBYTE)&gpuPriority, &dataSize);
        RegCloseKey(hKey);
    }

    if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile", 0, KEY_READ, &hKey) == ERROR_SUCCESS && hKey) {
        dataSize = sizeof(DWORD);
        RegQueryValueExW(hKey, L"SystemResponsiveness", NULL, NULL, (LPBYTE)&sysResp, &dataSize);
        RegCloseKey(hKey);
    }

    std::ostringstream ss;
    ss << "{"
       << "\"success\":true,"
       << "\"hagsMode\":" << hwSchMode << ","
       << "\"isHagsEnabled\":" << (hwSchMode == 2 ? "true" : "false") << ","
       << "\"tdrDelay\":" << tdrDelay << ","
       << "\"gpuPriority\":" << gpuPriority << ","
       << "\"systemResponsiveness\":" << sysResp << ","
       << "\"isMaxPerformanceActive\":" << (tdrDelay >= 10 && gpuPriority >= 8 && sysResp == 0 ? "true" : "false")
       << "}";

    g_optStatusJsonCache = ss.str();
    return g_optStatusJsonCache.c_str();
}

} // extern "C"
