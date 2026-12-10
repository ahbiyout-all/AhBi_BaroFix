/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Implementation: AhBiShareAcl.cpp
 * Language-Agnostic Binary Well-Known SID Share & ACL Engine
 */

#include "AhBiShareAcl.h"
#include <windows.h>
#include <lm.h>
#include <aclapi.h>
#include <sddl.h>
#include <sstream>
#include <vector>

#ifndef STYPE_MASK
#define STYPE_MASK 0x000000FF
#endif

#ifndef STYPE_DISKTREE
#define STYPE_DISKTREE 0
#endif

#pragma comment(lib, "netapi32.lib")
#pragma comment(lib, "advapi32.lib")

static std::string g_shareListJson = "[]";

// Helper to convert UTF-8 string to UTF-16
static std::wstring Utf8ToWide(const std::string& str) {
    if (str.empty()) return L"";
    int size = MultiByteToWideChar(CP_UTF8, 0, str.c_str(), (int)str.size(), NULL, 0);
    if (size <= 0) return L"";
    std::wstring wstr(size, 0);
    MultiByteToWideChar(CP_UTF8, 0, str.c_str(), (int)str.size(), &wstr[0], size);
    return wstr;
}

// Helper to convert UTF-16 string to UTF-8
static std::string WideToUtf8(const std::wstring& wstr) {
    if (wstr.empty()) return "";
    int size = WideCharToMultiByte(CP_UTF8, 0, wstr.c_str(), (int)wstr.size(), NULL, 0, NULL, NULL);
    if (size <= 0) return "";
    std::string str(size, 0);
    WideCharToMultiByte(CP_UTF8, 0, wstr.c_str(), (int)wstr.size(), &str[0], size, NULL, NULL);
    return str;
}

// Check if share name is a protected system admin share (e.g. C$, ADMIN$, IPC$)
static bool IsProtectedAdminShare(const wchar_t* shareName) {
    if (!shareName) return false;
    size_t len = wcslen(shareName);
    if (len > 0 && shareName[len - 1] == L'$') {
        if (_wcsicmp(shareName, L"IPC$") == 0 || _wcsicmp(shareName, L"ADMIN$") == 0 ||
            (len == 2 && iswalpha(shareName[0]))) {
            return true; // e.g. C$, D$, ADMIN$, IPC$
        }
    }
    return false;
}

// Build Security Descriptor using Well-Known SIDs
// S-1-1-0 = World (Everyone)
// S-1-5-7 = Anonymous Logon
// S-1-5-32-544 = Administrators
static PSECURITY_DESCRIPTOR CreateWellKnownSecurityDescriptor(AhBiSharePermission permission) {
    // SDDL format: D: = DACL, (A;OICI;GA;;;WD) = Allow, Object & Container Inherit, Generic All, World
    const wchar_t* sddl = L"D:(A;OICI;GA;;;WD)(A;OICI;GA;;;AN)(A;OICI;GA;;;BA)";
    
    if (permission == AHBI_PERM_READ) {
        sddl = L"D:(A;OICI;GRGX;;;WD)(A;OICI;GRGX;;;AN)(A;OICI;GA;;;BA)";
    } else if (permission == AHBI_PERM_CHANGE) {
        sddl = L"D:(A;OICI;GWGRGX;;;WD)(A;OICI;GWGRGX;;;AN)(A;OICI;GA;;;BA)";
    }

    PSECURITY_DESCRIPTOR pSD = NULL;
    if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl, SDDL_REVISION_1, &pSD, NULL)) {
        return NULL;
    }
    return pSD;
}

AHBI_API bool AhBiShare_CreateShareWithSidAcl(
    const wchar_t* shareName,
    const wchar_t* localFolderPath,
    const wchar_t* remark,
    AhBiSharePermission permission
) {
    if (!shareName || !localFolderPath) return false;
    if (IsProtectedAdminShare(shareName)) return false; // Protect Windows system administrative shares

    // 1. First ensure the NTFS file system folder has Everyone/Anonymous ACL granted
    AhBiShare_GrantFolderAclWellKnown(localFolderPath, true, true, permission == AHBI_PERM_FULL);

    // 2. Prepare SMB Share Info
    SHARE_INFO_502 si;
    ZeroMemory(&si, sizeof(SHARE_INFO_502));

    si.shi502_netname = (LPWSTR)shareName;
    si.shi502_type = STYPE_DISKTREE;
    si.shi502_remark = (LPWSTR)(remark ? remark : L"Shared by AhBiYout Helper Native Engine");
    si.shi502_permissions = ACCESS_ALL;
    si.shi502_max_uses = (DWORD)-1; // Unlimited
    si.shi502_current_uses = 0;
    si.shi502_path = (LPWSTR)localFolderPath;
    si.shi502_passwd = NULL;
    si.shi502_reserved = 0;

    PSECURITY_DESCRIPTOR pSD = CreateWellKnownSecurityDescriptor(permission);
    si.shi502_security_descriptor = pSD;

    DWORD dwParamErr = 0;
    NET_API_STATUS status = NetShareAdd(NULL, 502, (LPBYTE)&si, &dwParamErr);

    if (pSD) {
        LocalFree(pSD);
    }

    if (status == NERR_Success) {
        return true;
    }

    // If share already exists, update it with level 2
    if (status == NERR_DuplicateShare) {
        SHARE_INFO_2 si2;
        ZeroMemory(&si2, sizeof(SHARE_INFO_2));
        si2.shi2_netname = (LPWSTR)shareName;
        si2.shi2_type = STYPE_DISKTREE;
        si2.shi2_remark = (LPWSTR)(remark ? remark : L"Shared by AhBiYout Helper Native Engine");
        si2.shi2_permissions = ACCESS_ALL;
        si2.shi2_max_uses = (DWORD)-1;
        si2.shi2_path = (LPWSTR)localFolderPath;
        
        status = NetShareSetInfo(NULL, (LPWSTR)shareName, 2, (LPBYTE)&si2, &dwParamErr);
        return (status == NERR_Success);
    }

    return false;
}

AHBI_API bool AhBiShare_DeleteShare(const wchar_t* shareName) {
    if (!shareName) return false;
    if (IsProtectedAdminShare(shareName)) return false; // Prevent deleting C$ or ADMIN$

    NET_API_STATUS status = NetShareDel(NULL, (LPWSTR)shareName, 0);
    return (status == NERR_Success);
}

AHBI_API bool AhBiShare_RemoveShare(const wchar_t* shareName) {
    return AhBiShare_DeleteShare(shareName);
}

AHBI_API bool AhBiShare_CheckShareExists(const wchar_t* shareName) {
    if (!shareName) return false;
    PSHARE_INFO_0 pInfo = NULL;
    NET_API_STATUS status = NetShareGetInfo(NULL, (LPWSTR)shareName, 0, (LPBYTE*)&pInfo);
    if (status == NERR_Success) {
        NetApiBufferFree(pInfo);
        return true;
    }
    return false;
}

AHBI_API bool AhBiShare_GrantFolderAclWellKnown(
    const wchar_t* folderPath,
    bool grantEveryone,
    bool grantAnonymous,
    bool fullControl
) {
    if (!folderPath) return false;

    // Allocate Well-Known SIDs
    PSID pSidWorld = NULL;     // S-1-1-0 (Everyone)
    PSID pSidAnonymous = NULL; // S-1-5-7 (Anonymous Logon)

    SID_IDENTIFIER_AUTHORITY worldAuth = SECURITY_WORLD_SID_AUTHORITY;
    AllocateAndInitializeSid(&worldAuth, 1, SECURITY_WORLD_RID, 0, 0, 0, 0, 0, 0, 0, &pSidWorld);

    SID_IDENTIFIER_AUTHORITY ntAuth = SECURITY_NT_AUTHORITY;
    AllocateAndInitializeSid(&ntAuth, 1, SECURITY_ANONYMOUS_LOGON_RID, 0, 0, 0, 0, 0, 0, 0, &pSidAnonymous);

    // Build Explicit Access Array
    std::vector<EXPLICIT_ACCESS_W> eaList;
    DWORD accessMask = fullControl ? GENERIC_ALL : (GENERIC_READ | GENERIC_WRITE | GENERIC_EXECUTE);

    if (grantEveryone && pSidWorld) {
        EXPLICIT_ACCESS_W ea;
        ZeroMemory(&ea, sizeof(ea));
        ea.grfAccessPermissions = accessMask;
        ea.grfAccessMode = SET_ACCESS;
        ea.grfInheritance = OBJECT_INHERIT_ACE | CONTAINER_INHERIT_ACE;
        ea.Trustee.TrusteeForm = TRUSTEE_IS_SID;
        ea.Trustee.TrusteeType = TRUSTEE_IS_WELL_KNOWN_GROUP;
        ea.Trustee.ptstrName = (LPWSTR)pSidWorld;
        eaList.push_back(ea);
    }

    if (grantAnonymous && pSidAnonymous) {
        EXPLICIT_ACCESS_W ea;
        ZeroMemory(&ea, sizeof(ea));
        ea.grfAccessPermissions = accessMask;
        ea.grfAccessMode = SET_ACCESS;
        ea.grfInheritance = OBJECT_INHERIT_ACE | CONTAINER_INHERIT_ACE;
        ea.Trustee.TrusteeForm = TRUSTEE_IS_SID;
        ea.Trustee.TrusteeType = TRUSTEE_IS_WELL_KNOWN_GROUP;
        ea.Trustee.ptstrName = (LPWSTR)pSidAnonymous;
        eaList.push_back(ea);
    }

    if (eaList.empty()) {
        if (pSidWorld) FreeSid(pSidWorld);
        if (pSidAnonymous) FreeSid(pSidAnonymous);
        return false;
    }

    // Get current DACL of the folder
    PACL pOldDacl = NULL;
    PSECURITY_DESCRIPTOR pSD = NULL;
    GetNamedSecurityInfoW(
        folderPath,
        SE_FILE_OBJECT,
        DACL_SECURITY_INFORMATION,
        NULL,
        NULL,
        &pOldDacl,
        NULL,
        &pSD
    );

    // Create New DACL merging explicit access
    PACL pNewDacl = NULL;
    DWORD res = SetEntriesInAclW((ULONG)eaList.size(), eaList.data(), pOldDacl, &pNewDacl);

    bool success = false;
    if (res == ERROR_SUCCESS && pNewDacl) {
        DWORD setRes = SetNamedSecurityInfoW(
            (LPWSTR)folderPath,
            SE_FILE_OBJECT,
            DACL_SECURITY_INFORMATION,
            NULL,
            NULL,
            pNewDacl,
            NULL
        );
        success = (setRes == ERROR_SUCCESS);
        LocalFree(pNewDacl);
    }

    if (pSD) LocalFree(pSD);
    if (pSidWorld) FreeSid(pSidWorld);
    if (pSidAnonymous) FreeSid(pSidAnonymous);

    return success;
}

AHBI_API const char* AhBiShare_EnumerateSharesJson() {
    PSHARE_INFO_502 pBuf = NULL;
    DWORD entriesRead = 0;
    DWORD totalEntries = 0;
    DWORD resumeHandle = 0;

    NET_API_STATUS res = NetShareEnum(
        NULL,
        502,
        (LPBYTE*)&pBuf,
        MAX_PREFERRED_LENGTH,
        &entriesRead,
        &totalEntries,
        &resumeHandle
    );

    std::ostringstream ss;
    ss << "[";

    if (res == NERR_Success && pBuf) {
        bool isFirst = true;
        for (DWORD i = 0; i < entriesRead; ++i) {
            // Filter only disk shares
            if ((pBuf[i].shi502_type & STYPE_MASK) == STYPE_DISKTREE) {
                if (!isFirst) ss << ",";
                isFirst = false;

                std::string netName = WideToUtf8(pBuf[i].shi502_netname ? pBuf[i].shi502_netname : L"");
                std::string path = WideToUtf8(pBuf[i].shi502_path ? pBuf[i].shi502_path : L"");
                std::string remark = WideToUtf8(pBuf[i].shi502_remark ? pBuf[i].shi502_remark : L"");

                ss << "{"
                   << "\"name\":\"" << netName << "\","
                   << "\"path\":\"" << path << "\","
                   << "\"remark\":\"" << remark << "\","
                   << "\"type\":\"Disk\","
                   << "\"currentUses\":" << pBuf[i].shi502_current_uses
                   << "}";
            }
        }
        NetApiBufferFree(pBuf);
    }

    ss << "]";
    g_shareListJson = ss.str();
    return g_shareListJson.c_str();
}

AHBI_API const char* AhBiShare_EnumSharesJson() {
    return AhBiShare_EnumerateSharesJson();
}
