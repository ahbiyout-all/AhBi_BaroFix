/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 8 Implementation: AhBiBcdBoot.cpp
 * Pure Win32 EFI Bootloader, ESP Mount & BCD Repair Engine
 */

#include "AhBiBcdBoot.h"
#include <windows.h>
#include <winioctl.h>
#include <sstream>
#include <vector>

AHBI_API bool AhBiBcd_QuerySystemBootMode(AhBiBcdInfo* outInfo) {
    if (!outInfo) return false;
    ZeroMemory(outInfo, sizeof(AhBiBcdInfo));

    // 1. Detect UEFI vs Legacy BIOS via GetFirmwareType API
    typedef BOOL (WINAPI *pfnGetFirmwareType)(PFIRMWARE_TYPE FirmwareType);
    FIRMWARE_TYPE fwType = FirmwareTypeUnknown;
    HMODULE hKernel = GetModuleHandleW(L"kernel32.dll");
    pfnGetFirmwareType pGetFirmwareType = hKernel ? (pfnGetFirmwareType)GetProcAddress(hKernel, "GetFirmwareType") : NULL;

    if (pGetFirmwareType && pGetFirmwareType(&fwType)) {
        outInfo->isUefiMode = (fwType == FirmwareTypeUefi);
    } else {
        // Fallback: check PE environment variable or GetFirmwareEnvironmentVariableW
        DWORD dummy = 0;
        GetFirmwareEnvironmentVariableW(L"", L"{00000000-0000-0000-0000-000000000000}", &dummy, sizeof(dummy));
        if (GetLastError() != ERROR_INVALID_FUNCTION) {
            outInfo->isUefiMode = true;
        }
    }

    // 2. Scan volumes for EFI System Partition (ESP)
    wchar_t volumeName[MAX_PATH];
    HANDLE hFind = FindFirstVolumeW(volumeName, MAX_PATH);

    if (hFind != INVALID_HANDLE_VALUE) {
        do {
            wchar_t paths[MAX_PATH];
            DWORD charCount = MAX_PATH;
            bool hasMountPath = GetVolumePathNamesForVolumeNameW(volumeName, paths, MAX_PATH, &charCount) && charCount > 1;

            // Check if this volume has EFI\Microsoft\Boot\BCD
            wchar_t bcdTestPath[MAX_PATH];
            wsprintfW(bcdTestPath, L"%sEFI\\Microsoft\\Boot\\BCD", volumeName);

            DWORD attr = GetFileAttributesW(bcdTestPath);
            if (attr != INVALID_FILE_ATTRIBUTES && !(attr & FILE_ATTRIBUTE_DIRECTORY)) {
                outInfo->hasEspPartition = true;
                outInfo->isBcdStoreValid = true;
                wcscpy_s(outInfo->espVolumeGuid, MAX_PATH, volumeName);
                if (hasMountPath) {
                    wcsncpy_s(outInfo->currentMountedLetter, 8, paths, 2);
                }
                break;
            }
        } while (FindNextVolumeW(hFind, volumeName, MAX_PATH));
        FindVolumeClose(hFind);
    }

    return true;
}

// Find an available drive letter from S, T, U, V, Q, P, Z, Y, X, W
static wchar_t FindAvailableDriveLetter() {
    const wchar_t candidates[] = L"STUVQPZYXW";
    DWORD drives = GetLogicalDrives();
    for (int i = 0; candidates[i] != L'\0'; ++i) {
        int bit = candidates[i] - L'A';
        if ((drives & (1 << bit)) == 0) {
            return candidates[i];
        }
    }
    return L'\0';
}

AHBI_API bool AhBiBcd_MountEspPartition(wchar_t* outMountedLetter) {
    if (!outMountedLetter) return false;

    AhBiBcdInfo info;
    if (!AhBiBcd_QuerySystemBootMode(&info) || !info.hasEspPartition) {
        return false;
    }

    // If already mounted, return existing letter
    if (wcslen(info.currentMountedLetter) > 0) {
        wcscpy_s(outMountedLetter, 8, info.currentMountedLetter);
        return true;
    }

    // Find free drive letter
    wchar_t freeLetter = FindAvailableDriveLetter();
    if (freeLetter == L'\0') return false;

    wchar_t mountPoint[8];
    wsprintfW(mountPoint, L"%c:\\", freeLetter);

    // Mount ESP volume to drive letter
    if (SetVolumeMountPointW(mountPoint, info.espVolumeGuid)) {
        wcsncpy_s(outMountedLetter, 8, mountPoint, 2);
        return true;
    }

    return false;
}

AHBI_API bool AhBiBcd_UnmountEspPartition(const wchar_t* mountedLetter) {
    if (!mountedLetter || wcslen(mountedLetter) == 0) return false;

    wchar_t mountPoint[8];
    wsprintfW(mountPoint, L"%c:\\", mountedLetter[0]);

    return (DeleteVolumeMountPointW(mountPoint) != FALSE);
}

AHBI_API bool AhBiBcd_RepairBcdStore(const wchar_t* windowsDir, wchar_t* outLog, int maxLogLen) {
    if (!windowsDir) return false;

    wchar_t mountedLetter[8] = { 0 };
    bool mountedByUs = false;

    AhBiBcdInfo info;
    AhBiBcd_QuerySystemBootMode(&info);

    if (wcslen(info.currentMountedLetter) > 0) {
        wcscpy_s(mountedLetter, 8, info.currentMountedLetter);
    } else {
        if (AhBiBcd_MountEspPartition(mountedLetter)) {
            mountedByUs = true;
        }
    }

    if (wcslen(mountedLetter) == 0) {
        if (outLog) wsprintfW(outLog, L"Failed to detect or mount EFI System Partition (ESP).");
        return false;
    }

    // Resolve absolute path to bcdboot.exe in System32
    wchar_t sysDir[MAX_PATH];
    if (GetSystemDirectoryW(sysDir, MAX_PATH) == 0) {
        wcscpy_s(sysDir, MAX_PATH, L"C:\\Windows\\System32");
    }

    // Detect system default UI locale name (e.g. ko-KR, en-US)
    wchar_t localeName[LOCALE_NAME_MAX_LENGTH] = L"ko-KR";
    if (GetUserDefaultLocaleName(localeName, LOCALE_NAME_MAX_LENGTH) == 0) {
        wcscpy_s(localeName, LOCALE_NAME_MAX_LENGTH, L"ko-KR");
    }

    // Execute bcdboot natively to rebuild BCD in mounted ESP
    wchar_t cmd[MAX_PATH * 2];
    wsprintfW(cmd, L"\"%s\\bcdboot.exe\" %s /s %c: /f UEFI /l %s", sysDir, windowsDir, mountedLetter[0], localeName);

    STARTUPINFOW si;
    PROCESS_INFORMATION pi;
    ZeroMemory(&si, sizeof(si));
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESHOWWINDOW;
    si.wShowWindow = SW_HIDE;
    ZeroMemory(&pi, sizeof(pi));

    bool success = false;
    if (CreateProcessW(NULL, cmd, NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, NULL, &si, &pi)) {
        WaitForSingleObject(pi.hProcess, 10000); // 10s timeout
        DWORD exitCode = 0;
        GetExitCodeProcess(pi.hProcess, &exitCode);
        CloseHandle(pi.hProcess);
        CloseHandle(pi.hThread);

        success = (exitCode == 0);
        if (outLog) {
            wsprintfW(outLog, success ? L"BCD boot files successfully created on %c:\\." : L"bcdboot returned non-zero exit code: %lu", mountedLetter[0], exitCode);
        }
    }

    // Cleanup ephemeral drive letter if mounted by us
    if (mountedByUs) {
        AhBiBcd_UnmountEspPartition(mountedLetter);
    }

    return success;
}
