/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 16: AhBiGpuOpt.h
 * 
 * Direct DXGI 1.6, GPU Power State & Hardware GPU Scheduling Priority Engine:
 * - WMI-Free Direct DXGI 1.6 (IDXGIFactory1 / IDXGIAdapter1) Adapter & Dedicated VRAM Enumeration
 * - Hardware-Accelerated GPU Scheduling (HAGS / HwSchMode = 2) Direct Query & Toggle
 * - Display Adapter Power State Optimization (PCIe ASPM, TdrDelay, D3D Power Policy)
 * - Multimedia SystemProfile GPU Scheduling Priority Configuration (Games Task GPU Priority = 8/18)
 * - DirectX D3D / NVIDIA / AMD Shader Cache Purge
 * - Per-Application High-Performance GPU Binding (UserGpuPreferences)
 */

#ifndef AHBI_GPU_OPT_H
#define AHBI_GPU_OPT_H

#include <windows.h>

#ifdef __cplusplus
extern "C" {
#endif

// GPU Adapter Information Structure
typedef struct _AhBiGpuAdapterInfo {
    int adapterIndex;
    char description[256];
    UINT64 dedicatedVideoMemoryBytes;
    UINT64 dedicatedSystemMemoryBytes;
    UINT64 sharedSystemMemoryBytes;
    DWORD vendorId;
    DWORD deviceId;
    DWORD subSysId;
    DWORD revision;
    bool isSoftware;
    bool isHardwareHagsSupported;
} AhBiGpuAdapterInfo;

// 1. Queries all physical GPU adapters via Direct DXGI as JSON
__declspec(dllexport) const char* AhBiGpu_QueryAdaptersJson();

// 2. Queries Hardware-Accelerated GPU Scheduling (HAGS) status as JSON
__declspec(dllexport) const char* AhBiGpu_GetHagsStatusJson();

// 3. Sets HAGS mode (2 = Enabled / Hardware Schedule, 1 = Disabled / Legacy WDDM)
__declspec(dllexport) bool AhBiGpu_SetHagsMode(DWORD mode, wchar_t* outErrorMessage, DWORD maxErrorChars);

// 4. Optimizes Display Adapter Power States (PCIe ASPM, TdrDelay, GPU Power Throttle Bypass)
__declspec(dllexport) bool AhBiGpu_OptimizeDisplayAdapterPowerState(bool preferMaxPerformance, wchar_t* outErrorMessage, DWORD maxErrorChars);

// 5. Configures GPU Scheduling Priority in Windows Multimedia System Profile (e.g. Games Task GPU Priority = 8 or 18)
__declspec(dllexport) bool AhBiGpu_SetGpuSchedulingPriority(DWORD priorityLevel, wchar_t* outErrorMessage, DWORD maxErrorChars);

// 6. Clears DirectX / D3D / NVIDIA / AMD shader cache files safely to prevent frame drops
__declspec(dllexport) bool AhBiGpu_ClearShaderCache(int* outFilesRemovedCount, INT64* outBytesFreed, wchar_t* outErrorMessage, DWORD maxErrorChars);

// 7. Configures High-Performance GPU Preference for a specified application path (e.g. GpuPreference=2)
__declspec(dllexport) bool AhBiGpu_SetAppGpuPreference(const wchar_t* appExecutablePath, DWORD preferenceLevel, wchar_t* outErrorMessage, DWORD maxErrorChars);

// 8. Queries comprehensive GPU Optimization & Scheduling Status as JSON
__declspec(dllexport) const char* AhBiGpu_GetOptimizationStatusJson();

#ifdef __cplusplus
}
#endif

#endif // AHBI_GPU_OPT_H
