/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 9: AhBiMemPurge.h (Ultra-Fast NT Kernel Memory Purge & Working Set Trimmer Engine)
 * 
 * Directly calls undocumented Windows NT kernel system calls:
 * - NtSetSystemInformation(SystemMemoryListInformation, MemoryPurgeStandbyList)
 * - NtSetSystemInformation(SystemMemoryListInformation, MemoryEmptyWorkingSets)
 * - GlobalMemoryStatusEx for real-time nanosecond memory telemetry
 * 
 * Solves:
 * - Windows 10/11 Standby Memory Stutter in competitive gaming (CS2, Valorant, Apex, PUBG).
 * - WinPE low-RAM exhaustion and memory pressure during imaging/recovery.
 * - Zero external dependencies (No RAMMap, no ISLC, pure Win32/NTAPI).
 */

#ifndef AHBI_MEM_PURGE_H
#define AHBI_MEM_PURGE_H

#include <windows.h>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

struct AhBiMemoryTelemetry {
    DWORD memoryLoadPercent;
    unsigned __int64 totalPhysBytes;
    unsigned __int64 availPhysBytes;
    unsigned __int64 totalPageFileBytes;
    unsigned __int64 availPageFileBytes;
    unsigned __int64 totalVirtualBytes;
    unsigned __int64 availVirtualBytes;
};

AHBI_API bool AhBiMem_EnableMemoryPrivilege();
AHBI_API bool AhBiMem_PurgeStandbyList();
AHBI_API bool AhBiMem_EmptyWorkingSets();
AHBI_API bool AhBiMem_FlushModifiedList();
AHBI_API bool AhBiMem_OptimizeAllMemory();
AHBI_API const char* AhBiMem_GetMemoryStatusJson();

#endif // AHBI_MEM_PURGE_H
