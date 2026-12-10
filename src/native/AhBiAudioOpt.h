/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 14: AhBiAudioOpt.h (Direct WASAPI & MMCSS Low-Latency Pro Audio Engine)
 * 
 * Configures real-time low-latency audio scheduling via MMCSS "Pro Audio" / "Audio",
 * queries default audio endpoint latency, and disables audio enhancement DSP overhead.
 */

#ifndef AHBI_AUDIO_OPT_H
#define AHBI_AUDIO_OPT_H

#include <windows.h>
#include <string>

#ifdef __cplusplus
extern "C" {
#endif

// Binds the caller thread to MMCSS "Pro Audio" task for zero-jitter DAC streaming
__declspec(dllexport) bool AhBiAudio_EnableProAudioMmcss();

// Reverts MMCSS "Pro Audio" characteristics safely
__declspec(dllexport) bool AhBiAudio_DisableProAudioMmcss();

// Optimizes registry audio engine parameters (APO DSP bypass, low latency buffer)
__declspec(dllexport) bool AhBiAudio_OptimizeRegistryAudio();

// Queries audio engine status and latency parameters as JSON
__declspec(dllexport) const char* AhBiAudio_GetAudioStatusJson();

#ifdef __cplusplus
}
#endif

#endif // AHBI_AUDIO_OPT_H
