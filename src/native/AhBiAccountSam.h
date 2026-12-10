/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 7: AhBiAccountSam.h (Direct Offline SAM Binary Patcher & Instant Password Bypass)
 * 
 * Bypasses reg.exe and registry mounting completely:
 * - Directly opens D:\Windows\System32\config\SAM binary hive file.
 * - Patches RID 0x1F4 (Built-in Administrator) F-value block in memory buffer.
 * - Resets Account Disabled flag (byte 56 & ~0x0001) and unlocks password flags in <10ms.
 * - Atomic write-back guarantees zero risk of corrupted hive locks in WinPE.
 */

#ifndef AHBI_ACCOUNT_SAM_H
#define AHBI_ACCOUNT_SAM_H

#include <windows.h>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

struct AhBiSamPatchResult {
    bool success;
    int patchedBytes;
    unsigned int adminRid;
    char details[256];
};

AHBI_API bool AhBiSam_UnlockOfflineAdministrator(const wchar_t* samFilePath, AhBiSamPatchResult* result);
AHBI_API bool AhBiSam_VerifySamHiveIntegrity(const wchar_t* samFilePath);

#endif // AHBI_ACCOUNT_SAM_H
