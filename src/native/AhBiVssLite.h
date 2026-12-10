/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 5: AhBiVssLite (Windows Locked Files Direct Copy & VSS Binary Engine)
 * 
 * Extracts and copies locked OS files (SYSTEM, SAM, SECURITY, NTUSER.DAT)
 * using kernel backup semantics (FILE_FLAG_BACKUP_SEMANTICS) and VSS shadow copy
 * device volume paths without shell parsing or external script overhead.
 */

#ifndef AHBI_VSS_LITE_H
#define AHBI_VSS_LITE_H

#include <windows.h>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

struct AhBiVssCopyResult {
    bool success;
    wchar_t sourcePath[MAX_PATH];
    wchar_t destinationPath[MAX_PATH];
    unsigned __int64 bytesCopied;
    DWORD errorCode;
};

AHBI_API bool AhBiVss_EnableBackupPrivileges();
AHBI_API bool AhBiVss_CopyLockedFile(const wchar_t* sourceFilePath, const wchar_t* destFilePath, AhBiVssCopyResult* result = nullptr);
AHBI_API bool AhBiVss_DumpCoreSystemHives(const wchar_t* targetDirectory);
AHBI_API const char* AhBiVss_ListShadowVolumesJson();

#endif // AHBI_VSS_LITE_H
