/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 2: AhBiShareAcl (Language-Independent Well-Known SID Network Share & ACL Engine)
 * 
 * Replaces unreliable localized strings ("모든 사람" vs "Everyone") with immutable
 * Well-Known Security Identifiers (S-1-1-0 for Everyone, S-1-5-7 for Anonymous, S-1-5-32-544 for Admins).
 * Directly interfaces with Netapi32 NetShareAdd/Del and Advapi32 SetNamedSecurityInfo.
 */

#ifndef AHBI_SHARE_ACL_H
#define AHBI_SHARE_ACL_H

#include <windows.h>
#include <lm.h>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

enum AhBiSharePermission {
    AHBI_PERM_READ = 1,
    AHBI_PERM_CHANGE = 2,
    AHBI_PERM_FULL = 3
};

struct AhBiShareInfo {
    wchar_t shareName[128];
    wchar_t localPath[MAX_PATH];
    wchar_t remark[256];
    DWORD shareType;
    DWORD maxUsers;
};

AHBI_API bool AhBiShare_CreateShareWithSidAcl(
    const wchar_t* shareName,
    const wchar_t* localFolderPath,
    const wchar_t* remark = L"Shared via AhBiYout Helper Native Engine",
    AhBiSharePermission permission = AHBI_PERM_FULL
);

AHBI_API bool AhBiShare_DeleteShare(const wchar_t* shareName);
AHBI_API bool AhBiShare_CheckShareExists(const wchar_t* shareName);

AHBI_API bool AhBiShare_GrantFolderAclWellKnown(
    const wchar_t* folderPath,
    bool grantEveryone = true,
    bool grantAnonymous = true,
    bool fullControl = true
);

AHBI_API const char* AhBiShare_EnumerateSharesJson();

#endif // AHBI_SHARE_ACL_H
