/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 11: AhBiCpuTopology.h (Hybrid P/E Core Topology & CPU Scheduling Engine)
 * 
 * Hardware-Aware Native Processor Optimization:
 * - Queries CPU core layout via GetLogicalProcessorInformationEx(RelationProcessorCore, ...)
 * - Detects Performance Cores (P-Cores) vs Efficient Cores (E-Cores) on Intel 12/13/14th/Ultra & AMD CCDs
 * - Disables Windows Core Parking via low-level PowrProf API
 * - Enforces P-core exclusive process affinity (SetProcessAffinityMask) for stutter-free gaming
 * - Controls Process Power Throttling & EcoQoS (SetProcessInformation)
 * 
 * Zero dependencies (Pure Win32 C++17, kernel32, powrprof).
 */

#ifndef AHBI_CPU_TOPOLOGY_H
#define AHBI_CPU_TOPOLOGY_H

#include <windows.h>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

struct AhBiCpuTopologySummary {
    DWORD totalLogicalProcessors;
    DWORD totalPhysicalCores;
    DWORD performanceCoresCount;
    DWORD efficientCoresCount;
    DWORD_PTR performanceCoreAffinityMask;
    DWORD_PTR efficientCoreAffinityMask;
    DWORD l3CacheSizeKb;
    bool isHybridArchitecture;
    bool isCoreParkingDisabled;
};

AHBI_API bool AhBiCpu_QueryTopology(AhBiCpuTopologySummary* outSummary);
AHBI_API const char* AhBiCpu_GetTopologyJson();
AHBI_API bool AhBiCpu_DisableCoreParking();
AHBI_API bool AhBiCpu_EnableCoreParking();
AHBI_API bool AhBiCpu_SetProcessPerformanceOnly(DWORD processId);
AHBI_API bool AhBiCpu_ResetProcessAffinity(DWORD processId);
AHBI_API bool AhBiCpu_SetProcessEcoMode(DWORD processId, bool enableEco);

#endif // AHBI_CPU_TOPOLOGY_H
