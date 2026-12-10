/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 10: AhBiFileUnlock.h (NT Kernel Handle Scanner & Zero-Downtime File Unlock Engine)
 * 
 * Directly queries NT Kernel System Call:
 * - NtQuerySystemInformation(SystemExtendedHandleInformation / SystemHandleInformation)
 * - Resolves device kernel object names to Win32 file paths via GetFinalPathNameByHandleW
 * - Performs zero-downtime remote handle closing via DuplicateHandle(..., DUPLICATE_CLOSE_SOURCE)
 * 
 * Solves:
 * - "The action can't be completed because the file is open in another program" (Sharing Violation).
 * - Locked log files, persistent malware/stale handles, and stubborn Windows.old files in Active OS & WinPE.
 * - Zero dependencies (Pure Win32 C++17, ntdll, kernel32).
 */

#ifndef AHBI_FILE_UNLOCK_H
#define AHBI_FILE_UNLOCK_H

#include <windows.h>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

struct AhBiLockingProcessInfo {
    DWORD processId;
    char processName[128];
    wchar_t handleValue[32];
    wchar_t lockedPath[MAX_PATH];
};

AHBI_API bool AhBiFile_EnableDebugPrivilege();
AHBI_API const char* AhBiFile_GetLockingProcessesJson(const wchar_t* targetFilePath);
AHBI_API bool AhBiFile_UnlockPath(const wchar_t* targetFilePath, int* outClosedHandlesCount = nullptr);
AHBI_API bool AhBiFile_ForceKillLockingProcesses(const wchar_t* targetFilePath, int* outKilledProcessesCount = nullptr);

#endif // AHBI_FILE_UNLOCK_H
