/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 15: AhBiSysRestore.h
 * 
 * Direct srclient.dll System Protection & Native Restore Point Engine:
 * - Direct C++ srclient.dll invocation via SRSetRestorePointW (Latency <0.05s vs 10s PowerShell)
 * - Automatic registry frequency bypass (SystemRestorePointCreationFrequency = 0)
 * - Windows System Protection activation, DisableSR=0 registry unlocking
 * - SCM Direct VSS & srservice service controller
 * - Complete restore point status & history enumeration as JSON
 */

#ifndef AHBI_SYS_RESTORE_H
#define AHBI_SYS_RESTORE_H

#include <windows.h>

#ifdef __cplusplus
extern "C" {
#endif

// Creates a Windows System Restore point natively via srclient.dll in <0.05s
__declspec(dllexport) bool AhBiSysRestore_CreateRestorePoint(
    const wchar_t* description,
    DWORD eventType,
    DWORD restorePointType,
    INT64* outSequenceNumber,
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
);

// Enables System Protection on specified drive (e.g. L"C:\\"), starts VSS & srservice, resets DisableSR
__declspec(dllexport) bool AhBiSysRestore_EnableProtection(
    const wchar_t* driveLetter,
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
);

// Disables System Protection on specified drive or system-wide
__declspec(dllexport) bool AhBiSysRestore_DisableProtection(
    const wchar_t* driveLetter,
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
);

// Queries complete System Protection & Restore status in high-speed JSON format
__declspec(dllexport) const char* AhBiSysRestore_GetStatusJson(const wchar_t* driveLetter);

// Enumerates all existing system restore points as JSON array
__declspec(dllexport) const char* AhBiSysRestore_EnumeratePointsJson();

// Removes a restore point by sequence number using srclient.dll
__declspec(dllexport) bool AhBiSysRestore_DeletePoint(DWORD sequenceNumber);

// Completely resets System Protection configuration, repairs VSS, unblocks registry, and forces activation
__declspec(dllexport) bool AhBiSysRestore_ResetAndEnableProtection(
    const wchar_t* driveLetter,
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
);

#ifdef __cplusplus
}
#endif

#endif // AHBI_SYS_RESTORE_H
