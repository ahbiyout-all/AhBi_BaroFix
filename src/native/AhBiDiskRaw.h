/**
 * AhBiYout Helper - Pure Native Win32 Creative DLL Suite
 * Module 4: AhBiDiskRaw (WMI-Free Direct IOCTL Disk SMART & NVMe Health Diagnostic Engine)
 * 
 * Directly queries physical drives via Kernel IOCTLs (IOCTL_STORAGE_QUERY_PROPERTY,
 * SMART_RCV_DRIVE_DATA, and NVMe Protocol Specific Data).
 * Bypasses WMI completely, enabling zero-latency diagnosis even in minimal WinPE
 * and locked-down offline environments.
 */

#ifndef AHBI_DISK_RAW_H
#define AHBI_DISK_RAW_H

#include <windows.h>

#ifdef AHBI_EXPORTS
#define AHBI_API extern "C" __declspec(dllexport)
#else
#define AHBI_API extern "C"
#endif

struct AhBiDiskRawInfo {
    int driveIndex;
    char model[128];
    char serial[64];
    char revision[32];
    char busType[32]; // NVMe, SATA, USB, RAID
    unsigned __int64 totalSizeBytes;
    int temperatureCelsius;
    int healthPercent;       // 100% = Perfect, 0% = Dying
    unsigned int reallocatedSectors;
    unsigned int pendingSectors;
    unsigned __int64 totalBytesWrittenTBW;
    bool isNvme;
    bool isSsd;
    bool isSmartHealthy;
};

AHBI_API bool AhBiDisk_QueryDrive(int driveIndex, AhBiDiskRawInfo* outInfo);
AHBI_API const char* AhBiDisk_ScanAllDrivesJson();

#endif // AHBI_DISK_RAW_H
