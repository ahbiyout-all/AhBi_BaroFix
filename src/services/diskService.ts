
/**
 * Disk Information Service (AhBiYout Helper Library)
 * A robust library for fetching and managing disk information using combined approaches.
 * Supports Modern Storage API, WMI, and Native fallbacks.
 */

import { systemApi } from './systemApi';

export interface VolumeInfo {
  DriveLetter: string | null;
  FileSystemLabel: string;
  FileSystem: string;
  Size: number;
  SizeRemaining: number;
  UsagePercent: number;
  IsReadOnly: boolean;
}

export interface PartitionInfo {
  DiskNumber: number;
  PartitionNumber: number;
  DriveLetter: string | null;
  Size: number;
  Type: string;
  Offset: number;
  IsBoot: boolean;
  IsSystem: boolean;
  IsActive?: boolean;
  IsReadOnly: boolean;
  volume?: VolumeInfo;
}

export interface DiskInfo {
  Number: number;
  FriendlyName: string;
  BusType: string;
  MediaType: string;
  SerialNumber: string | null;
  Size: number;
  PartitionStyle: 'GPT' | 'MBR' | 'RAW' | 'UNKNOWN';
  HealthStatus: 'Healthy' | 'Warning' | 'Unhealthy' | 'Unknown';
  OperationalStatus: string; // Join the array for UI compatibility
  IsReadOnly: boolean;
  IsSystemDisk: boolean;
  partitions: PartitionInfo[];
  temp?: number;
  smart?: string;
}

export interface DiskDataResponse {
  disks: DiskInfo[];
  timestamp: string;
  source: 'StorageAPI' | 'WMI' | 'Native' | 'Mock';
}

class DiskService {
  private static instance: DiskService;
  
  private constructor() {}

  public static getInstance(): DiskService {
    if (!DiskService.instance) {
      DiskService.instance = new DiskService();
    }
    return DiskService.instance;
  }

  /**
   * Fetches comprehensive disk information using a tiered approach.
   */
  public async getDiskDetails(): Promise<DiskDataResponse> {
    const isElectron = typeof window !== 'undefined' && !!(window as any).electron;
    const isTauri = typeof window !== 'undefined' && (window as any).__TAURI_INTERNALS__ !== undefined;
    
    if (!isElectron && !isTauri) {
      // Development Mock Fallback
      return { 
        disks: this.getMockDisks(), 
        timestamp: new Date().toISOString(), 
        source: 'Mock' 
      };
    }

    try {
      const storageApiResult = await this.fetchViaStorageApi();
      if (storageApiResult && storageApiResult.disks.length > 0) return storageApiResult;

      const wmiResult = await this.fetchViaWmi();
      if (wmiResult && wmiResult.disks.length > 0) return wmiResult;

      const nativeResult = await this.fetchViaNative();
      if (nativeResult && nativeResult.disks.length > 0) return nativeResult;

      // Final fallback to mock if everything else truly failed in real env
      return { disks: this.getMockDisks(), timestamp: new Date().toISOString(), source: 'Mock' };
    } catch (error) {
      console.error("[DiskService] Fetch error:", error);
      return { disks: this.getMockDisks(), timestamp: new Date().toISOString(), source: 'Mock' };
    }
  }

  private getMockDisks(): DiskInfo[] {
    return [
      {
        Number: 0,
        FriendlyName: "Samsung SSD 980 PRO 1TB",
        BusType: "NVMe",
        MediaType: "SSD",
        SerialNumber: "S69ENF0R123456",
        Size: 1000204886016,
        PartitionStyle: "GPT",
        HealthStatus: "Healthy",
        OperationalStatus: "Online",
        IsReadOnly: false,
        IsSystemDisk: true,
        temp: 34,
        smart: "Healthy",
        partitions: [
          {
            DiskNumber: 0,
            PartitionNumber: 1,
            DriveLetter: null,
            Size: 104857600,
            Type: "EFI System",
            Offset: 1048576,
            IsBoot: true,
            IsSystem: true,
            IsActive: false,
            IsReadOnly: false
          },
          {
            DiskNumber: 0,
            PartitionNumber: 2,
            DriveLetter: "C",
            Size: 999000000000,
            Type: "Basic",
            Offset: 105906176,
            IsBoot: false,
            IsSystem: true,
            IsActive: false,
            IsReadOnly: false,
            volume: {
              DriveLetter: "C",
              FileSystemLabel: "Windows OS",
              FileSystem: "NTFS",
              Size: 999000000000,
              SizeRemaining: 450000000000,
              UsagePercent: 54.95,
              IsReadOnly: false
            }
          }
        ]
      },
      {
        Number: 1,
        FriendlyName: "Crucial MX500 500GB SSD",
        BusType: "SATA",
        MediaType: "SSD",
        SerialNumber: "CT500MX500SSD1",
        Size: 500107862016,
        PartitionStyle: "GPT",
        HealthStatus: "Healthy",
        OperationalStatus: "Online",
        IsReadOnly: false,
        IsSystemDisk: false,
        temp: 39,
        smart: "Healthy",
        partitions: [
          {
            DiskNumber: 1,
            PartitionNumber: 1,
            DriveLetter: "D",
            Size: 300000000000,
            Type: "Basic",
            Offset: 1048576,
            IsBoot: false,
            IsSystem: false,
            IsActive: false,
            IsReadOnly: false,
            volume: {
              DriveLetter: "D",
              FileSystemLabel: "DATA",
              FileSystem: "NTFS",
              Size: 300000000000,
              SizeRemaining: 210000000000,
              UsagePercent: 30.0,
              IsReadOnly: false
            }
          },
          {
            DiskNumber: 1,
            PartitionNumber: 2,
            DriveLetter: "E",
            Size: 198000000000,
            Type: "Basic",
            Offset: 300001048576,
            IsBoot: false,
            IsSystem: false,
            IsActive: false,
            IsReadOnly: false,
            volume: {
              DriveLetter: "E",
              FileSystemLabel: "DIRTY_RECOVERY",
              FileSystem: "NTFS",
              Size: 198000000000,
              SizeRemaining: 9800000000, // < 5% free space + DIRTY label triggers Repair Needed flag
              UsagePercent: 95.05,
              IsReadOnly: false
            }
          }
        ]
      }
    ];
  }

  private async fetchViaStorageApi(): Promise<DiskDataResponse | null> {
    const script = `
$ErrorActionPreference = "SilentlyContinue"
$OutputEncoding = [System.Text.Encoding]::UTF8

function Get-SafeDisk {
    try {
        $disks = Get-Disk -ErrorAction Stop
        $parts = Get-Partition -ErrorAction SilentlyContinue
        $vols = Get-Volume -ErrorAction SilentlyContinue

        $resultDisks = @()

        foreach ($d in $disks) {
            $temp = 0
            $smart = "OK"
            try {
                $pd = Get-PhysicalDisk -DeviceNumber $d.Number -ErrorAction SilentlyContinue
                if ($pd) {
                    $smart = $pd.HealthStatus.ToString()
                    $storage = Get-StorageReliabilityCounter -PhysicalDisk $pd -ErrorAction SilentlyContinue
                    if ($storage -and $storage.Temperature) { $temp = $storage.Temperature }
                }
            } catch {}

            $diskObj = @{
                Number = $d.Number
                FriendlyName = $d.FriendlyName
                BusType = if ($d.BusType) { $d.BusType.ToString() } else { "Unknown" }
                MediaType = if ($d.MediaType) { $d.MediaType.ToString() } else { "Unspecified" }
                SerialNumber = if ($d.SerialNumber) { $d.SerialNumber.Trim() } else { "N/A" }
                Size = $d.Size
                PartitionStyle = if ($d.PartitionStyle) { $d.PartitionStyle.ToString() } else { "RAW" }
                HealthStatus = if ($d.HealthStatus) { $d.HealthStatus.ToString() } else { "Unknown" }
                OperationalStatus = if ($d.OperationalStatus) { ($d.OperationalStatus -join ", ") } else { "Unknown" }
                IsReadOnly = $d.IsReadOnly
                IsSystemDisk = $d.IsSystem
                temp = $temp
                smart = $smart
                partitions = @()
            }

            $diskParts = $parts | Where-Object { $_.DiskNumber -eq $d.Number }
            foreach ($p in $diskParts) {
                $volObj = $null
                if ($p.DriveLetter) {
                    $v = $vols | Where-Object { $_.DriveLetter -eq $p.DriveLetter }
                    if ($v) {
                        $volObj = @{
                            DriveLetter = $v.DriveLetter.ToString()
                            FileSystemLabel = if ($v.FileSystemLabel) { $v.FileSystemLabel } else { "" }
                            FileSystem = if ($v.FileSystem) { $v.FileSystem } else { "Unknown" }
                            Size = $v.Size
                            SizeRemaining = $v.SizeRemaining
                            UsagePercent = if ($v.Size -gt 0) { [math]::Round((($v.Size - $v.SizeRemaining) / $v.Size) * 100, 2) } else { 0 }
                            IsReadOnly = $v.IsReadOnly
                        }
                    }
                }

                $diskObj.partitions += @{
                    DiskNumber = $p.DiskNumber
                    PartitionNumber = $p.PartitionNumber
                    DriveLetter = if ($p.DriveLetter) { $p.DriveLetter.ToString() } else { $null }
                    Size = $p.Size
                    Type = $p.Type
                    Offset = $p.Offset
                    IsBoot = $p.IsBoot
                    IsSystem = $p.IsSystem
                    IsActive = if ($p.IsActive -ne $null) { $p.IsActive } else { $false }
                    IsReadOnly = $p.IsReadOnly
                    volume = $volObj
                }
            }
            $resultDisks += $diskObj
        }
        return @{ disks=$resultDisks; source="StorageAPI"; timestamp=(Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ") } | ConvertTo-Json -Depth 10 -Compress
    } catch {
        return $null
    }
}
Get-SafeDisk
    `.trim();

    const res = await systemApi.runPowerShell(script);
    if (res.success && res.output) {
      try {
        const jsonMatch = res.output.match(/\{[\s\S]*\}/);
        if (!jsonMatch) return null;
        const data = JSON.parse(jsonMatch[0]);
        if (data.disks && Array.isArray(data.disks)) return data;
        return null;
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  private async fetchViaWmi(): Promise<DiskDataResponse | null> {
    const script = `
$ErrorActionPreference = "SilentlyContinue"
try {
    $disks = Get-CimInstance Win32_DiskDrive
    $diskList = @()
    foreach ($d in $disks) {
        $partitions = Get-CimInstance -Query "Associators of {Win32_DiskDrive.DeviceID='$($d.DeviceID.Replace('\\','\\\\'))'} where AssocClass=Win32_DiskDriveToDiskPartition"
        $partList = @()
        $style = "MBR"
        foreach ($p in $partitions) {
            if ($p.Type -match "GPT") { $style = "GPT" }
            $logical = Get-CimInstance -Query "Associators of {Win32_DiskPartition.DeviceID='$($p.DeviceID)'} where AssocClass=Win32_LogicalDiskToPartition"
            $volObj = $null
            if ($logical) {
                $l = $logical[0]
                $lSize = if ($l.Size) { [uint64]$l.Size } else { 0 }
                $lFree = if ($l.FreeSpace) { [uint64]$l.FreeSpace } else { 0 }
                $volObj = @{
                    DriveLetter = $l.DeviceID.Replace(':', '')
                    FileSystemLabel = if ($l.VolumeName) { $l.VolumeName } else { "" }
                    FileSystem = if ($l.FileSystem) { $l.FileSystem } else { "Unknown" }
                    Size = $lSize
                    SizeRemaining = $lFree
                    UsagePercent = if ($lSize -gt 0) { [math]::Round(($lSize - $lFree) / $lSize * 100, 2) } else { 0 }
                    IsReadOnly = $false
                }
            }

            $partList += @{
                DiskNumber = $d.Index
                PartitionNumber = if ($p.Index -ne $null) { $p.Index + 1 } else { 0 }
                DriveLetter = if ($logical) { $logical[0].DeviceID.Replace(':', '') } else { $null }
                Size = if ($p.Size) { [uint64]$p.Size } else { 0 }
                Type = if ($p.Type) { $p.Type } else { "Unknown" }
                Offset = if ($p.StartingOffset -ne $null) { [uint64]$p.StartingOffset } else { 0 }
                IsBoot = if ($p.BootPartition) { $p.BootPartition } else { $false }
                IsSystem = if ($p.PrimaryPartition) { $p.PrimaryPartition } else { $false }
                IsActive = if ($p.BootPartition) { $p.BootPartition } else { $false }
                IsReadOnly = $false
                volume = $volObj
            }
        }

        $diskList += @{
            Number = $d.Index
            FriendlyName = $d.Model
            BusType = if ($d.InterfaceType) { $d.InterfaceType } else { "Unknown" }
            MediaType = if ($d.MediaType) { $d.MediaType } else { "Disk" }
            SerialNumber = if ($d.SerialNumber) { $d.SerialNumber.Trim() } else { "N/A" }
            Size = if ($d.Size) { [uint64]$d.Size } else { 0 }
            PartitionStyle = $style
            HealthStatus = if ($d.Status -eq "OK") { "Healthy" } else { "Warning" }
            OperationalStatus = if ($d.Status) { $d.Status } else { "Unknown" }
            IsReadOnly = $false
            IsSystemDisk = $false
            partitions = $partList
        }
    }
    return @{ disks=$diskList; source="WMI"; timestamp=(Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ") } | ConvertTo-Json -Depth 10 -Compress
} catch {
    return $null
}
    `.trim();

    const res = await systemApi.runPowerShell(script);
    if (res.success && res.output) {
      try {
        const jsonMatch = res.output.match(/\{[\s\S]*\}/);
        return JSON.parse(jsonMatch ? jsonMatch[0] : res.output);
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  private async fetchViaNative(): Promise<DiskDataResponse | null> {
    const res = await systemApi.getNativeDiskInfo();
    if (res.success && res.data) {
      return {
        disks: res.data.disks.map((d: any) => ({
             Number: d.Number,
             FriendlyName: d.FriendlyName,
             BusType: 'Unknown',
             MediaType: 'Unknown',
             SerialNumber: d.SerialNumber || 'N/A',
             Size: d.Size,
             PartitionStyle: d.PartitionStyle,
             HealthStatus: 'Healthy',
             OperationalStatus: d.OperationalStatus,
             IsReadOnly: false,
             IsSystemDisk: false,
             partitions: (res.data.partitions || []).filter((p:any) => p.DiskNumber === d.Number).map((p:any) => ({
                 DiskNumber: p.DiskNumber,
                 PartitionNumber: p.PartitionNumber,
                 DriveLetter: p.DriveLetter,
                 Size: p.Size,
                 Type: p.Type,
                 Offset: p.Offset,
                 IsBoot: false,
                 IsSystem: false,
                 IsActive: p.IsActive || false,
                 IsReadOnly: false,
                 volume: (res.data.volumes || []).find((v:any) => v.DriveLetter === p.DriveLetter)
             }))
        })),
        timestamp: new Date().toISOString(),
        source: 'Native'
      };
    }
    return null;
  }
}


export const diskService = DiskService.getInstance();
