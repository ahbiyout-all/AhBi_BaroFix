/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Implementation: AhBiTimerOpt.cpp
 * Ultra-Precision 0.500ms Kernel Timer & MMCSS Latency Optimization Engine
 */

#include "AhBiTimerOpt.h"
#include <windows.h>
#include <mmsystem.h>
#include <avrt.h>
#include <sstream>
#include <iomanip>
#include <mutex>

#pragma comment(lib, "winmm.lib")
#pragma comment(lib, "avrt.lib")

static pfnNtSetTimerResolution g_pNtSetTimerResolution = nullptr;
static pfnNtQueryTimerResolution g_pNtQueryTimerResolution = nullptr;
static HANDLE g_hMmcssTask = nullptr;
static bool g_isTimerLocked = false;
static ULONG g_currentSetResolution = 156250; // default Windows 15.625ms
static std::string g_statusJsonCache = "{}";
static std::mutex g_timerMutex;

static void EnsureNtFunctions() {
    if (!g_pNtSetTimerResolution) {
        HMODULE hNtdll = GetModuleHandleW(L"ntdll.dll");
        if (hNtdll) {
            g_pNtSetTimerResolution = (pfnNtSetTimerResolution)GetProcAddress(hNtdll, "NtSetTimerResolution");
            g_pNtQueryTimerResolution = (pfnNtQueryTimerResolution)GetProcAddress(hNtdll, "NtQueryTimerResolution");
        }
    }
}

AHBI_API bool AhBiTimer_Initialize() {
    std::lock_guard<std::mutex> lock(g_timerMutex);
    EnsureNtFunctions();
    return (g_pNtSetTimerResolution != nullptr && g_pNtQueryTimerResolution != nullptr);
}

AHBI_API bool AhBiTimer_SetResolution(ULONG requested100ns) {
    std::lock_guard<std::mutex> lock(g_timerMutex);
    EnsureNtFunctions();
    
    // Fallback WinMM timeBeginPeriod if requested is ~1ms
    if (requested100ns >= 10000) {
        timeBeginPeriod(1);
    }

    if (g_pNtSetTimerResolution) {
        ULONG actual = 0;
        NTSTATUS status = g_pNtSetTimerResolution(requested100ns, TRUE, &actual);
        if (status == 0) { // STATUS_SUCCESS
            g_isTimerLocked = true;
            g_currentSetResolution = actual;
            return true;
        }
    }
    
    // If NtSetTimerResolution failed, try timeBeginPeriod(1) as reliable fallback
    MMRESULT mmRes = timeBeginPeriod(1);
    if (mmRes == TIMERR_NOERROR) {
        g_isTimerLocked = true;
        g_currentSetResolution = 10000;
        return true;
    }

    return false;
}

AHBI_API bool AhBiTimer_RestoreResolution() {
    std::lock_guard<std::mutex> lock(g_timerMutex);
    EnsureNtFunctions();
    if (g_isTimerLocked) {
        if (g_pNtSetTimerResolution) {
            ULONG actual = 0;
            g_pNtSetTimerResolution(g_currentSetResolution, FALSE, &actual);
        }
        timeEndPeriod(1);
        g_isTimerLocked = false;
    }
    return true;
}

AHBI_API bool AhBiTimer_EnableMmcss(const wchar_t* taskName) {
    std::lock_guard<std::mutex> lock(g_timerMutex);
    if (g_hMmcssTask) {
        AvRevertMmThreadCharacteristics(g_hMmcssTask);
        g_hMmcssTask = nullptr;
    }

    DWORD taskIndex = 0;
    const wchar_t* targetTask = (taskName && wcslen(taskName) > 0) ? taskName : L"Games";
    g_hMmcssTask = AvSetMmThreadCharacteristicsW(targetTask, &taskIndex);
    
    if (g_hMmcssTask) {
        AvSetMmThreadPriority(g_hMmcssTask, AVRT_PRIORITY_CRITICAL);
        return true;
    }
    return false;
}

AHBI_API bool AhBiTimer_DisableMmcss() {
    std::lock_guard<std::mutex> lock(g_timerMutex);
    if (g_hMmcssTask) {
        BOOL res = AvRevertMmThreadCharacteristics(g_hMmcssTask);
        g_hMmcssTask = nullptr;
        return (res != FALSE);
    }
    return true;
}

AHBI_API bool AhBiTimer_QueryResolution(ULONG* min100ns, ULONG* max100ns, ULONG* cur100ns) {
    std::lock_guard<std::mutex> lock(g_timerMutex);
    EnsureNtFunctions();
    if (g_pNtQueryTimerResolution) {
        ULONG minR = 0, maxR = 0, curR = 0;
        NTSTATUS status = g_pNtQueryTimerResolution(&minR, &maxR, &curR);
        if (status == 0) {
            if (min100ns) *min100ns = minR;
            if (max100ns) *max100ns = maxR;
            if (cur100ns) *cur100ns = curR;
            return true;
        }
    }

    // Default fallback values (0.5ms min, 15.6ms max)
    if (min100ns) *min100ns = 5000;
    if (max100ns) *max100ns = 156250;
    if (cur100ns) *cur100ns = g_currentSetResolution;
    return true;
}

AHBI_API const char* AhBiTimer_GetStatusJson() {
    std::lock_guard<std::mutex> lock(g_timerMutex);
    ULONG minR = 5000, maxR = 156250, curR = 156250;
    AhBiTimer_QueryResolution(&minR, &maxR, &curR);

    double minMs = (double)minR / 10000.0;
    double maxMs = (double)maxR / 10000.0;
    double curMs = (double)curR / 10000.0;

    std::ostringstream ss;
    ss << "{"
       << "\"isLocked\":" << (g_isTimerLocked ? "true" : "false") << ","
       << "\"mmcssEnabled\":" << (g_hMmcssTask != nullptr ? "true" : "false") << ","
       << "\"currentMs\":" << std::fixed << std::setprecision(4) << curMs << ","
       << "\"minMs\":" << std::fixed << std::setprecision(4) << minMs << ","
       << "\"maxMs\":" << std::fixed << std::setprecision(4) << maxMs
       << "}";

    g_statusJsonCache = ss.str();
    return g_statusJsonCache.c_str();
}
