/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 1: AhBiTimerOpt (Ultra-Precision Timer & Input Lag Optimization Engine)
 * 
 * Provides sub-millisecond timer resolution (0.5ms = 5000 * 100ns units),
 * MMCSS (Multimedia Class Scheduler Service) thread characteristics,
 * and high-priority CPU affinity scheduling.
 */

#ifndef AHBI_TIMER_OPT_H
#define AHBI_TIMER_OPT_H

#include <windows.h>
#include <string>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

// Undocumented NTAPI definition for kernel timer resolution
typedef NTSTATUS(NTAPI* pfnNtSetTimerResolution)(ULONG RequestedResolution, BOOLEAN Set, PULONG ActualResolution);
typedef NTSTATUS(NTAPI* pfnNtQueryTimerResolution)(PULONG MinimumResolution, PULONG MaximumResolution, PULONG CurrentResolution);

struct AhBiTimerStatus {
    ULONG minResolution;     // in 100ns units (e.g. 156250 = 15.625ms)
    ULONG maxResolution;     // in 100ns units (e.g. 5000 = 0.5ms)
    ULONG currentResolution; // in 100ns units
    bool isMmcssActive;
    bool isTimerLocked;
    DWORD cpuAffinityMask;
    double currentResolutionMs;
};

AHBI_API bool AhBiTimer_Initialize();
AHBI_API bool AhBiTimer_SetResolution(ULONG requested100ns); // 5000 for 0.5ms, 10000 for 1.0ms
AHBI_API bool AhBiTimer_RestoreResolution();
AHBI_API bool AhBiTimer_EnableMmcss(const wchar_t* taskName = L"Games");
AHBI_API bool AhBiTimer_DisableMmcss();
AHBI_API bool AhBiTimer_SetProcessHighPriority(DWORD_PTR affinityMask = 0);
AHBI_API bool AhBiTimer_GetStatus(AhBiTimerStatus* status);
AHBI_API const char* AhBiTimer_GetStatusJson();

#endif // AHBI_TIMER_OPT_H
