/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Implementation: AhBiHiveMount.cpp
 * WinPE Offline Registry RAII Safe Mount & Transaction Guard Engine
 */

#include "AhBiHiveMount.h"
#include <windows.h>
#include <vector>
#include <string>
#include <sstream>
#include <mutex>

static std::vector<std::wstring> g_mountedKeys;
static std::mutex g_hiveMutex;
static std::string g_mountedHivesJson = "[]";

// Helper to enable required privileges for registry loading
AHBI_API bool AhBiHive_EnablePrivileges() {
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

    CloseHandle(hToken);
    return true;
}

// Force unmount with retry backoff to handle locked handles
static bool ForceUnloadKeyWithRetry(HKEY hRoot, const wchar_t* subKey) {
    for (int retry = 0; retry < 3; ++retry) {
        HKEY hKey = NULL;
        if (RegOpenKeyExW(hRoot, subKey, 0, KEY_READ, &hKey) == ERROR_SUCCESS) {
            RegFlushKey(hKey);
            RegCloseKey(hKey);
        }

        LONG res = RegUnLoadKeyW(hRoot, subKey);
        if (res == ERROR_SUCCESS || res == ERROR_FILE_NOT_FOUND || res == ERROR_BADKEY) {
            return true;
        }

        // Sleep 50ms before retrying in case antivirus / explorer held temporary handle
        Sleep(50);
    }
    return false;
}

AHBI_API bool AhBiHive_Mount(const wchar_t* targetSubKey, const wchar_t* hiveFilePath) {
    if (!targetSubKey || !hiveFilePath) return false;

    AhBiHive_EnablePrivileges();

    // Normalize full path
    wchar_t normalizedPath[MAX_PATH];
    if (GetFullPathNameW(hiveFilePath, MAX_PATH, normalizedPath, NULL) == 0) {
        wcscpy_s(normalizedPath, MAX_PATH, hiveFilePath);
    }

    // Verify file exists
    DWORD attr = GetFileAttributesW(normalizedPath);
    if (attr == INVALID_FILE_ATTRIBUTES || (attr & FILE_ATTRIBUTE_DIRECTORY)) {
        return false;
    }

    std::lock_guard<std::mutex> lock(g_hiveMutex);

    // Try force-unmounting first if it was already loaded from a previous run or crashed session
    ForceUnloadKeyWithRetry(HKEY_LOCAL_MACHINE, targetSubKey);

    LONG res = RegLoadKeyW(HKEY_LOCAL_MACHINE, targetSubKey, normalizedPath);
    if (res == ERROR_SUCCESS) {
        g_mountedKeys.push_back(targetSubKey);
        return true;
    }

    return false;
}

AHBI_API bool AhBiHive_Unmount(const wchar_t* targetSubKey) {
    if (!targetSubKey) return false;

    AhBiHive_EnablePrivileges();
    std::lock_guard<std::mutex> lock(g_hiveMutex);

    bool success = ForceUnloadKeyWithRetry(HKEY_LOCAL_MACHINE, targetSubKey);
    
    // Remove from tracked list
    for (auto it = g_mountedKeys.begin(); it != g_mountedKeys.end(); ++it) {
        if (*it == targetSubKey) {
            g_mountedKeys.erase(it);
            break;
        }
    }

    return success;
}

AHBI_API bool AhBiHive_Flush(const wchar_t* targetSubKey) {
    if (!targetSubKey) return false;
    HKEY hKey = NULL;
    if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, targetSubKey, 0, KEY_WRITE, &hKey) == ERROR_SUCCESS) {
        LONG res = RegFlushKey(hKey);
        RegCloseKey(hKey);
        return (res == ERROR_SUCCESS);
    }
    return false;
}

AHBI_API bool AhBiHive_ForceCleanAllMountedHives() {
    AhBiHive_EnablePrivileges();
    std::lock_guard<std::mutex> lock(g_hiveMutex);

    bool allOk = true;
    for (const auto& key : g_mountedKeys) {
        if (!ForceUnloadKeyWithRetry(HKEY_LOCAL_MACHINE, key.c_str())) {
            allOk = false;
        }
    }
    g_mountedKeys.clear();
    return allOk;
}

AHBI_API void AhBiHive_UnmountAll() {
    AhBiHive_ForceCleanAllMountedHives();
}

AHBI_API const char* AhBiHive_GetMountedHivesJson() {
    std::lock_guard<std::mutex> lock(g_hiveMutex);
    std::ostringstream ss;
    ss << "[";
    for (size_t i = 0; i < g_mountedKeys.size(); ++i) {
        if (i > 0) ss << ",";
        
        // Convert wchar to utf8
        int size = WideCharToMultiByte(CP_UTF8, 0, g_mountedKeys[i].c_str(), (int)g_mountedKeys[i].size(), NULL, 0, NULL, NULL);
        std::string u8Key(size, 0);
        WideCharToMultiByte(CP_UTF8, 0, g_mountedKeys[i].c_str(), (int)g_mountedKeys[i].size(), &u8Key[0], size, NULL, NULL);

        ss << "\"" << u8Key << "\"";
    }
    ss << "]";
    g_mountedHivesJson = ss.str();
    return g_mountedHivesJson.c_str();
}
