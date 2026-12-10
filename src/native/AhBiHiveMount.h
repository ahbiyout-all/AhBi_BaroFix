/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 3: AhBiHiveMount (WinPE Offline Registry Safe Mount & RAII Transaction Engine)
 * 
 * Safely mounts and unmounts offline registry hive files (SYSTEM, SOFTWARE, SAM, NTUSER.DAT).
 * Uses C++ RAII to ensure hives are automatically unmounted on process exit or error,
 * completely preventing hive lock corruption in WinPE and recovery environments.
 */

#ifndef AHBI_HIVE_MOUNT_H
#define AHBI_HIVE_MOUNT_H

#include <windows.h>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

struct AhBiHiveStatus {
    wchar_t subKeyName[128];
    wchar_t hiveFilePath[MAX_PATH];
    bool isLoaded;
    DWORD lastErrorCode;
};

AHBI_API bool AhBiHive_EnablePrivileges();
AHBI_API bool AhBiHive_Mount(const wchar_t* targetSubKey, const wchar_t* hiveFilePath);
AHBI_API bool AhBiHive_Unmount(const wchar_t* targetSubKey);
AHBI_API bool AhBiHive_Flush(const wchar_t* targetSubKey);
AHBI_API bool AhBiHive_ForceCleanAllMountedHives();
AHBI_API const char* AhBiHive_GetMountedHivesJson();

#endif // AHBI_HIVE_MOUNT_H
