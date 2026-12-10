/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 17: AhBiAutoRun.h
 * 
 * Direct Win32 Startup Apps, Task Manager StartupApproved Binary Masking & Shell Shortcut Parser Engine:
 * - WMI-Free / PowerShell-Free Direct Win32 Registry & Shell Startup Enumeration (< 3ms)
 * - Windows 10/11 Task Manager Native StartupApproved 12-byte Binary Masking (0x02 Enabled, 0x03 Disabled)
 * - COM IShellLinkW / IPersistFile Direct LNK Shortcut Target & Argument Resolver
 * - Win32 version.lib Direct File Version Info & Company Name Publisher Extraction
 * - Zero-Process-Spawn Instant (< 1ms) Startup Item State Toggling and Registry Insertion
 */

#ifndef AHBI_AUTORUN_H
#define AHBI_AUTORUN_H

#include <windows.h>

#ifdef __cplusplus
extern "C" {
#endif

// 1. Queries all startup items across Registry Run keys, Startup Folders, and UWP States as JSON
__declspec(dllexport) const char* AhBiAutoRun_QueryStartupItemsJson();

// 2. Toggles startup item state (Enabled/Disabled) using Windows Task Manager StartupApproved binary masking
__declspec(dllexport) bool AhBiAutoRun_SetItemEnabled(
    const wchar_t* itemType,      // L"REGISTRY", L"FOLDER", L"UWP", L"SERVICE", L"TASK"
    const wchar_t* location,      // Registry path or Folder path or Service/Task Name
    const wchar_t* name,          // Item value name or file name
    bool enable,                  // true = Enable (0x02), false = Disable (0x03)
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
);

// 3. Deletes a startup item permanently (Removes registry value or deletes shortcut file)
__declspec(dllexport) bool AhBiAutoRun_DeleteItem(
    const wchar_t* itemType,      // L"REGISTRY", L"FOLDER"
    const wchar_t* location,      // Registry path or Folder path
    const wchar_t* name,          // Value name or file name
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
);

// 4. Adds a new startup application to HKCU or HKLM Run
__declspec(dllexport) bool AhBiAutoRun_AddRegistryItem(
    const wchar_t* name,
    const wchar_t* commandLine,
    bool isAllUsers,              // true = HKLM (All Users), false = HKCU (Current User)
    wchar_t* outErrorMessage,
    DWORD maxErrorChars
);

// 5. Queries AutoRun engine performance telemetry and active source locations as JSON
__declspec(dllexport) const char* AhBiAutoRun_GetStatusJson();

#ifdef __cplusplus
}
#endif

#endif // AHBI_AUTORUN_H
