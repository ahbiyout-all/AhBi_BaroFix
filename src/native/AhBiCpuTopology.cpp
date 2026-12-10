/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 11 Implementation: AhBiCpuTopology.cpp
 * Hybrid P/E Core Topology & CPU Scheduling Engine
 */

#include "AhBiCpuTopology.h"
#include <windows.h>
#include <powrprof.h>
#include <sstream>
#include <string>
#include <vector>
#include <mutex>

#pragma comment(lib, "kernel32.lib")
#pragma comment(lib, "powrprof.lib")
#pragma comment(lib, "advapi32.lib")

static std::mutex g_cpuMutex;
static std::string g_cpuJsonCache = "{}";

// GUID for Processor Power Management
static const GUID AHBI_GUID_PROCESSOR_SETTINGS_SUBGROUP = 
    { 0x54533251, 0x82be, 0x4824, { 0x96, 0xc1, 0x47, 0xb6, 0x0b, 0x74, 0x0d, 0x00 } };
// Core Parking Max Cores (CPMAXCORES)
static const GUID AHBI_GUID_PROCESSOR_CORE_PARKING_MAX = 
    { 0xea062031, 0x0e34, 0x4ff1, { 0x9b, 0x6d, 0xeb, 0x10, 0x59, 0x33, 0x40, 0x28 } };
// Core Parking Min Cores (CPMINCORES)
static const GUID AHBI_GUID_PROCESSOR_CORE_PARKING_MIN = 
    { 0x0cc5b647, 0xc777, 0x45db, { 0x8e, 0x06, 0x14, 0x21, 0x4e, 0x77, 0x46, 0x50 } };

AHBI_API bool AhBiCpu_QueryTopology(AhBiCpuTopologySummary* outSummary) {
    if (!outSummary) return false;
    memset(outSummary, 0, sizeof(AhBiCpuTopologySummary));

    SYSTEM_INFO sysInfo;
    GetSystemInfo(&sysInfo);
    outSummary->totalLogicalProcessors = sysInfo.dwNumberOfProcessors;

    DWORD bufferSize = 0;
    GetLogicalProcessorInformationEx(RelationProcessorCore, NULL, &bufferSize);
    if (bufferSize == 0) {
        outSummary->performanceCoreAffinityMask = (DWORD_PTR)((1ULL << sysInfo.dwNumberOfProcessors) - 1ULL);
        outSummary->totalPhysicalCores = sysInfo.dwNumberOfProcessors;
        outSummary->performanceCoresCount = sysInfo.dwNumberOfProcessors;
        return true;
    }

    std::vector<BYTE> buffer(bufferSize);
    if (GetLogicalProcessorInformationEx(RelationProcessorCore, (PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)buffer.data(), &bufferSize)) {
        DWORD offset = 0;
        DWORD physicalCores = 0;
        DWORD pCores = 0;
        DWORD eCores = 0;
        DWORD_PTR pMask = 0;
        DWORD_PTR eMask = 0;

        while (offset < bufferSize) {
            PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX info = 
                (PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)(buffer.data() + offset);

            if (info->Relationship == RelationProcessorCore) {
                physicalCores++;
                DWORD_PTR coreMask = info->Processor.GroupMask[0].Mask;
                BYTE efficiency = info->Processor.EfficiencyClass;

                if (efficiency > 0) {
                    pCores++;
                    pMask |= coreMask;
                } else {
                    eCores++;
                    eMask |= coreMask;
                }
            }
            offset += info->Size;
        }

        outSummary->totalPhysicalCores = physicalCores;
        if (pCores > 0 && eCores > 0) {
            outSummary->isHybridArchitecture = true;
            outSummary->performanceCoresCount = pCores;
            outSummary->efficientCoresCount = eCores;
            outSummary->performanceCoreAffinityMask = pMask;
            outSummary->efficientCoreAffinityMask = eMask;
        } else {
            outSummary->isHybridArchitecture = false;
            outSummary->performanceCoresCount = physicalCores;
            outSummary->efficientCoresCount = 0;
            outSummary->performanceCoreAffinityMask = (DWORD_PTR)((1ULL << sysInfo.dwNumberOfProcessors) - 1ULL);
            outSummary->efficientCoreAffinityMask = 0;
        }
    }

    // Cache Size Query
    DWORD cacheBufferSize = 0;
    GetLogicalProcessorInformationEx(RelationCache, NULL, &cacheBufferSize);
    if (cacheBufferSize > 0) {
        std::vector<BYTE> cBuffer(cacheBufferSize);
        if (GetLogicalProcessorInformationEx(RelationCache, (PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)cBuffer.data(), &cacheBufferSize)) {
            DWORD offset = 0;
            DWORD l3Total = 0;
            while (offset < cacheBufferSize) {
                PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX cInfo = 
                    (PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)(cBuffer.data() + offset);
                if (cInfo->Relationship == RelationCache && cInfo->Cache.Level == 3) {
                    l3Total += (cInfo->Cache.CacheSize / 1024);
                }
                offset += cInfo->Size;
            }
            outSummary->l3CacheSizeKb = l3Total;
        }
    }

    // Query Core Parking
    GUID* activeScheme = NULL;
    if (PowerGetActiveScheme(NULL, &activeScheme) == ERROR_SUCCESS && activeScheme) {
        DWORD minVal = 0;
        DWORD minSize = sizeof(minVal);
        if (PowerReadACValueIndex(NULL, activeScheme, &AHBI_GUID_PROCESSOR_SETTINGS_SUBGROUP, &AHBI_GUID_PROCESSOR_CORE_PARKING_MIN, &minVal) == ERROR_SUCCESS) {
            outSummary->isCoreParkingDisabled = (minVal == 100);
        }
        LocalFree(activeScheme);
    }

    return true;
}

AHBI_API const char* AhBiCpu_GetTopologyJson() {
    std::lock_guard<std::mutex> lock(g_cpuMutex);
    AhBiCpuTopologySummary summary;
    if (!AhBiCpu_QueryTopology(&summary)) {
        g_cpuJsonCache = "{\"success\":false,\"error\":\"Failed to query CPU topology\"}";
        return g_cpuJsonCache.c_str();
    }

    std::ostringstream ss;
    ss << "{"
       << "\"success\":true,"
       << "\"totalLogicalProcessors\":" << summary.totalLogicalProcessors << ","
       << "\"totalPhysicalCores\":" << summary.totalPhysicalCores << ","
       << "\"performanceCoresCount\":" << summary.performanceCoresCount << ","
       << "\"efficientCoresCount\":" << summary.efficientCoresCount << ","
       << "\"performanceMaskHex\":\"0x" << std::hex << summary.performanceCoreAffinityMask << std::dec << "\","
       << "\"efficientMaskHex\":\"0x" << std::hex << summary.efficientCoreAffinityMask << std::dec << "\","
       << "\"l3CacheSizeKb\":" << summary.l3CacheSizeKb << ","
       << "\"isHybridArchitecture\":" << (summary.isHybridArchitecture ? "true" : "false") << ","
       << "\"isCoreParkingDisabled\":" << (summary.isCoreParkingDisabled ? "true" : "false")
       << "}";

    g_cpuJsonCache = ss.str();
    return g_cpuJsonCache.c_str();
}

AHBI_API bool AhBiCpu_DisableCoreParking() {
    GUID* activeScheme = NULL;
    if (PowerGetActiveScheme(NULL, &activeScheme) != ERROR_SUCCESS || !activeScheme) {
        return false;
    }

    // Set Min and Max parked cores to 100% (100% active = 0% parked)
    PowerWriteACValueIndex(NULL, activeScheme, &AHBI_GUID_PROCESSOR_SETTINGS_SUBGROUP, &AHBI_GUID_PROCESSOR_CORE_PARKING_MIN, 100);
    PowerWriteDCValueIndex(NULL, activeScheme, &AHBI_GUID_PROCESSOR_SETTINGS_SUBGROUP, &AHBI_GUID_PROCESSOR_CORE_PARKING_MIN, 100);
    PowerWriteACValueIndex(NULL, activeScheme, &AHBI_GUID_PROCESSOR_SETTINGS_SUBGROUP, &AHBI_GUID_PROCESSOR_CORE_PARKING_MAX, 100);
    PowerWriteDCValueIndex(NULL, activeScheme, &AHBI_GUID_PROCESSOR_SETTINGS_SUBGROUP, &AHBI_GUID_PROCESSOR_CORE_PARKING_MAX, 100);

    PowerSetActiveScheme(NULL, activeScheme);
    LocalFree(activeScheme);
    return true;
}

AHBI_API bool AhBiCpu_EnableCoreParking() {
    GUID* activeScheme = NULL;
    if (PowerGetActiveScheme(NULL, &activeScheme) != ERROR_SUCCESS || !activeScheme) {
        return false;
    }

    PowerWriteACValueIndex(NULL, activeScheme, &AHBI_GUID_PROCESSOR_SETTINGS_SUBGROUP, &AHBI_GUID_PROCESSOR_CORE_PARKING_MIN, 10);
    PowerWriteDCValueIndex(NULL, activeScheme, &AHBI_GUID_PROCESSOR_SETTINGS_SUBGROUP, &AHBI_GUID_PROCESSOR_CORE_PARKING_MIN, 10);
    PowerSetActiveScheme(NULL, activeScheme);
    LocalFree(activeScheme);
    return true;
}

AHBI_API bool AhBiCpu_SetProcessPerformanceOnly(DWORD processId) {
    AhBiCpuTopologySummary summary;
    if (!AhBiCpu_QueryTopology(&summary)) return false;

    HANDLE hProc = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_INFORMATION, FALSE, processId);
    if (!hProc) return false;

    DWORD_PTR targetMask = summary.performanceCoreAffinityMask;
    if (targetMask == 0) targetMask = (DWORD_PTR)((1ULL << summary.totalLogicalProcessors) - 1ULL);

    BOOL ok = SetProcessAffinityMask(hProc, targetMask);
    SetPriorityClass(hProc, HIGH_PRIORITY_CLASS);
    CloseHandle(hProc);
    return ok != FALSE;
}

AHBI_API bool AhBiCpu_ResetProcessAffinity(DWORD processId) {
    SYSTEM_INFO sysInfo;
    GetSystemInfo(&sysInfo);
    DWORD_PTR allMask = (DWORD_PTR)((1ULL << sysInfo.dwNumberOfProcessors) - 1ULL);

    HANDLE hProc = OpenProcess(PROCESS_SET_INFORMATION, FALSE, processId);
    if (!hProc) return false;

    BOOL ok = SetProcessAffinityMask(hProc, allMask);
    SetPriorityClass(hProc, NORMAL_PRIORITY_CLASS);
    CloseHandle(hProc);
    return ok != FALSE;
}

typedef BOOL (WINAPI *pfnSetProcessInformation)(
    HANDLE hProcess,
    DWORD ProcessInformationClass,
    LPVOID ProcessInformation,
    DWORD ProcessInformationSize
);

AHBI_API bool AhBiCpu_SetProcessEcoMode(DWORD processId, bool enableEco) {
    HANDLE hProc = OpenProcess(PROCESS_SET_INFORMATION, FALSE, processId);
    if (!hProc) return false;

    struct {
        ULONG Version;
        ULONG ControlMask;
        ULONG StateMask;
    } state;
    RtlZeroMemory(&state, sizeof(state));
    state.Version = 1;
    state.ControlMask = 0x1;
    state.StateMask = enableEco ? 0x1 : 0;

    HMODULE hKernel = GetModuleHandleW(L"kernel32.dll");
    pfnSetProcessInformation pSetProcessInformation = hKernel ? (pfnSetProcessInformation)GetProcAddress(hKernel, "SetProcessInformation") : NULL;

    BOOL ok = FALSE;
    if (pSetProcessInformation) {
        ok = pSetProcessInformation(hProc, 4, &state, sizeof(state));
    }
    CloseHandle(hProc);
    return ok != FALSE;
}
