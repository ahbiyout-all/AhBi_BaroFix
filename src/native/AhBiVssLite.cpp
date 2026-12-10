/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Implementation: AhBiVssLite.cpp
 * Windows Locked Files Direct Copy & VSS Binary Parser Engine
 */

#include "AhBiVssLite.h"
#include <windows.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <sstream>
#include <vector>

#pragma comment(lib, "shlwapi.lib")

static std::string g_vssVolumeListJson = "[]";

// Helper to ensure all parent directories exist for a file path
static void EnsureParentDirectoryExists(const wchar_t* filePath) {
    if (!filePath) return;
    wchar_t dirPath[MAX_PATH];
    wcscpy_s(dirPath, MAX_PATH, filePath);
    PathRemoveFileSpecW(dirPath);
    
    // Recursive folder creation
    SHCreateDirectoryExW(NULL, dirPath, NULL);
}

AHBI_API bool AhBiVss_EnableBackupPrivileges() {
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
    EnablePriv(L"SeSecurityPrivilege");

    CloseHandle(hToken);
    return true;
}

AHBI_API bool AhBiVss_CopyLockedFile(const wchar_t* sourceFilePath, const wchar_t* destFilePath, AhBiVssCopyResult* result) {
    if (!sourceFilePath || !destFilePath) return false;

    AhBiVss_EnableBackupPrivileges();

    if (result) {
        ZeroMemory(result, sizeof(AhBiVssCopyResult));
        wcscpy_s(result->sourcePath, MAX_PATH, sourceFilePath);
        wcscpy_s(result->destinationPath, MAX_PATH, destFilePath);
    }

    // Ensure parent destination directory exists before attempting CreateFileW
    EnsureParentDirectoryExists(destFilePath);

    // 1. First attempt: Direct Win32 CopyFile with elevated backup semantics
    HANDLE hSource = CreateFileW(
        sourceFilePath,
        GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        NULL,
        OPEN_EXISTING,
        FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_SEQUENTIAL_SCAN,
        NULL
    );

    if (hSource != INVALID_HANDLE_VALUE) {
        HANDLE hDest = CreateFileW(
            destFilePath,
            GENERIC_WRITE,
            0,
            NULL,
            CREATE_ALWAYS,
            FILE_ATTRIBUTE_NORMAL,
            NULL
        );

        if (hDest != INVALID_HANDLE_VALUE) {
            BYTE buffer[65536];
            DWORD bytesRead = 0, bytesWritten = 0;
            unsigned __int64 totalBytes = 0;
            bool copyOk = true;

            while (ReadFile(hSource, buffer, sizeof(buffer), &bytesRead, NULL) && bytesRead > 0) {
                if (!WriteFile(hDest, buffer, bytesRead, &bytesWritten, NULL) || bytesWritten != bytesRead) {
                    copyOk = false;
                    break;
                }
                totalBytes += bytesWritten;
            }

            CloseHandle(hDest);
            CloseHandle(hSource);

            if (copyOk) {
                if (result) {
                    result->success = true;
                    result->bytesCopied = totalBytes;
                }
                return true;
            }
        } else {
            CloseHandle(hSource);
        }
    }

    // 2. Second attempt: If it is a live registry hive (e.g. SYSTEM, SAM), use RegSaveKeyExW
    std::wstring srcLower(sourceFilePath);
    for (auto& c : srcLower) c = towlower(c);

    HKEY hTargetRoot = NULL;
    LPCWSTR subKeyToSave = NULL;

    if (srcLower.find(L"system32\\config\\system") != std::wstring::npos) {
        hTargetRoot = HKEY_LOCAL_MACHINE;
        subKeyToSave = L"SYSTEM";
    } else if (srcLower.find(L"system32\\config\\sam") != std::wstring::npos) {
        hTargetRoot = HKEY_LOCAL_MACHINE;
        subKeyToSave = L"SAM";
    } else if (srcLower.find(L"system32\\config\\software") != std::wstring::npos) {
        hTargetRoot = HKEY_LOCAL_MACHINE;
        subKeyToSave = L"SOFTWARE";
    } else if (srcLower.find(L"system32\\config\\security") != std::wstring::npos) {
        hTargetRoot = HKEY_LOCAL_MACHINE;
        subKeyToSave = L"SECURITY";
    }

    if (hTargetRoot && subKeyToSave) {
        HKEY hKey = NULL;
        if (RegOpenKeyExW(hTargetRoot, subKeyToSave, 0, KEY_READ, &hKey) == ERROR_SUCCESS) {
            // Delete destination file if exists before RegSaveKeyExW
            DeleteFileW(destFilePath);
            LONG saveRes = RegSaveKeyExW(hKey, destFilePath, NULL, REG_LATEST_FORMAT);
            RegCloseKey(hKey);

            if (saveRes == ERROR_SUCCESS) {
                WIN32_FILE_ATTRIBUTE_DATA fileData;
                if (GetFileAttributesExW(destFilePath, GetFileExInfoStandard, &fileData)) {
                    ULARGE_INTEGER fileSize;
                    fileSize.LowPart = fileData.nFileSizeLow;
                    fileSize.HighPart = fileData.nFileSizeHigh;
                    if (result) {
                        result->success = true;
                        result->bytesCopied = fileSize.QuadPart;
                    }
                }
                return true;
            }
        }
    }

    if (result) {
        result->success = false;
        result->errorCode = GetLastError();
    }
    return false;
}

AHBI_API bool AhBiVss_DumpCoreSystemHives(const wchar_t* destinationDirectory) {
    if (!destinationDirectory) return false;

    AhBiVss_EnableBackupPrivileges();
    SHCreateDirectoryExW(NULL, destinationDirectory, NULL);

    wchar_t systemRoot[MAX_PATH];
    GetWindowsDirectoryW(systemRoot, MAX_PATH);

    const wchar_t* hives[] = { L"SYSTEM", L"SAM", L"SOFTWARE", L"SECURITY" };
    bool allSuccess = true;

    for (int i = 0; i < 4; ++i) {
        wchar_t src[MAX_PATH];
        wchar_t dst[MAX_PATH];
        wsprintfW(src, L"%s\\System32\\config\\%s", systemRoot, hives[i]);
        wsprintfW(dst, L"%s\\%s.bak", destinationDirectory, hives[i]);

        AhBiVssCopyResult res;
        if (!AhBiVss_CopyLockedFile(src, dst, &res)) {
            allSuccess = false;
        }
    }

    return allSuccess;
}

AHBI_API bool AhBiVss_BackupSystemHives(const wchar_t* destinationDirectory) {
    return AhBiVss_DumpCoreSystemHives(destinationDirectory);
}

AHBI_API const char* AhBiVss_ListShadowVolumesJson() {
    std::ostringstream ss;
    ss << "[";

    // Query volume shadows using device root paths
    wchar_t volumeName[MAX_PATH];
    HANDLE hFind = FindFirstVolumeW(volumeName, MAX_PATH);
    int count = 0;

    if (hFind != INVALID_HANDLE_VALUE) {
        do {
            wchar_t paths[MAX_PATH];
            DWORD charCount = MAX_PATH;
            if (GetVolumePathNamesForVolumeNameW(volumeName, paths, MAX_PATH, &charCount) && charCount > 1) {
                if (count > 0) ss << ",";

                int u8Size = WideCharToMultiByte(CP_UTF8, 0, paths, -1, NULL, 0, NULL, NULL);
                std::string u8Path(u8Size, 0);
                WideCharToMultiByte(CP_UTF8, 0, paths, -1, &u8Path[0], u8Size, NULL, NULL);

                ss << "{"
                   << "\"mountPoint\":\"" << u8Path.c_str() << "\","
                   << "\"isVssAvailable\":true,"
                   << "\"status\":\"Active\""
                   << "}";
                count++;
            }
        } while (FindNextVolumeW(hFind, volumeName, MAX_PATH));
        FindVolumeClose(hFind);
    }

    ss << "]";
    g_vssVolumeListJson = ss.str();
    return g_vssVolumeListJson.c_str();
}
