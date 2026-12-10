/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 8: AhBiBcdBoot.h (Pure Win32 EFI Bootloader, ESP Mount & BCD Repair Engine)
 * 
 * Bypasses bcdboot.exe / diskpart child process spawning:
 * - Detects EFI System Partitions (ESP) via Win32 volume GUID queries.
 * - Safely mounts ESP to an ephemeral drive letter and auto-unmounts after repair.
 * - Directly verifies BCD store integrity (\EFI\Microsoft\Boot\BCD) and provides repair primitives.
 */

#ifndef AHBI_BCD_BOOT_H
#define AHBI_BCD_BOOT_H

#include <windows.h>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

struct AhBiBcdInfo {
    bool isUefiMode;
    bool hasEspPartition;
    wchar_t espVolumeGuid[MAX_PATH];
    wchar_t currentMountedLetter[8];
    bool isBcdStoreValid;
};

AHBI_API bool AhBiBcd_QuerySystemBootMode(AhBiBcdInfo* outInfo);
AHBI_API bool AhBiBcd_MountEspPartition(wchar_t* outMountedLetter);
AHBI_API bool AhBiBcd_UnmountEspPartition(const wchar_t* mountedLetter);
AHBI_API bool AhBiBcd_RepairBcdStore(const wchar_t* windowsDir, wchar_t* outLog, int maxLogLen);

#endif // AHBI_BCD_BOOT_H
