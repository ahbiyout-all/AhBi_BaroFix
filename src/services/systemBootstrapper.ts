import { systemApi } from '@/services/systemApi';

export interface WinpeDriveInfo {
  drive: string;
  name: string;
  version: string;
  volumeLabel?: string;
  busType?: string;
  freeGb?: number;
  totalGb?: number;
  hiveReady?: boolean;
  isBooted?: boolean;
}

export interface SystemBootstrapData {
  hasPowerShell: boolean;
  isWinPE: boolean;
  targetDrive: string;
  bootDrive?: string;
  editionId: string;
  isWindowsHome?: boolean;
  displayVersion: string;
  caption: string;
  user: string;
  isAdmin: boolean;
  basePath: string;
  winDrives?: WinpeDriveInfo[];
}

export const isWindowsHomeEditionId = (editionId?: string | null): boolean => {
  const normalized = String(editionId || '').trim();
  if (!normalized) return false;
  return /^(?:Core|CoreN|CoreSingleLanguage|CoreCountrySpecific|CoreConnected|CoreConnectedN|CoreConnectedSingleLanguage|Home|HomeN|HomeSingleLanguage)$/i.test(
    normalized
  );
};

export const isWindowsHomeFromCaption = (caption?: string | null): boolean => {
  const normalized = String(caption || '').trim();
  if (!normalized) return false;
  return /\bWindows\s+(?:10|11|8\.1|8|7)\s+Home\b/i.test(normalized);
};

const DETECT_WIN_DRIVES_PS_BLOCK = `
  $target = "C:"
  $drivesList = @()
  $curSysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2).ToUpper() } else { "C:" }
  $isWinPeEnv = (Test-Path "HKLM:\\System\\CurrentControlSet\\Control\\MiniNT") -or (Test-Path "X:\\Windows\\System32\\winpe.bmp")
  try {
    $allDrives = [System.IO.DriveInfo]::GetDrives() | Where-Object {
      ($_.DriveType -eq 'Fixed' -or $_.DriveType -eq 'Removable') -and $_.IsReady -and $_.Name -ne 'X:\\'
    }
    foreach ($disk in $allDrives) {
      $dl = $disk.Name.Substring(0, 2)
      if (Test-Path "$dl\\Windows\\System32") {
        $driveLetter = $dl.Substring(0, 1).ToUpper()
        $osName = "Windows"
        $osVer = ""
        $detectedBuild = 0
        $isBootedDrv = (-not $isWinPeEnv) -and ($dl.ToUpper() -eq $curSysDrv)
        $sysHivePath = "$dl\\Windows\\System32\\config\\SYSTEM"
        $swHivePath = "$dl\\Windows\\System32\\config\\SOFTWARE"
        $hiveReady = (Test-Path $sysHivePath) -and (Test-Path $swHivePath)
        $volLabel = ""
        try { $volLabel = ([string]$disk.VolumeLabel).Replace('|', ' ').Replace(';', ' ').Trim() } catch {}
        $busType = [string]$disk.DriveType
        $freeGb = 0
        $totalGb = 0
        try {
          $totalGb = [math]::Round($disk.TotalSize / 1GB, 1)
          $freeGb = [math]::Round($disk.AvailableFreeSpace / 1GB, 1)
        } catch {}

        if ($isBootedDrv) {
          try {
            $cv = Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue
            if ($cv) {
              if ($cv.ProductName) { $osName = [string]$cv.ProductName }
              if ($cv.DisplayVersion) { $osVer = [string]$cv.DisplayVersion } elseif ($cv.ReleaseId) { $osVer = [string]$cv.ReleaseId }
              $regBuild = if ($cv.CurrentBuild) { $cv.CurrentBuild } else { $cv.CurrentBuildNumber }
              $parsedBuild = 0
              if ($regBuild -and [int]::TryParse([string]$regBuild, [ref]$parsedBuild)) { $detectedBuild = $parsedBuild }
            }
          } catch {}
        } elseif (Test-Path $swHivePath) {
          $tempMount = "TempOffline_\${driveLetter}_$(Get-Random -Minimum 1000 -Maximum 9999)"
          try {
            $loadRes = & reg.exe load "HKLM\\$tempMount" "$swHivePath" 2>&1
            if ($LASTEXITCODE -eq 0) {
              try {
                $cv = Get-ItemProperty "HKLM:\\$tempMount\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue
                if ($cv) {
                  $prodName = $cv.ProductName
                  $dispVer = $cv.DisplayVersion
                  $regBuild = if ($cv.CurrentBuild) { $cv.CurrentBuild } else { $cv.CurrentBuildNumber }
                  $parsedBuild = 0
                  if ($regBuild -and [int]::TryParse([string]$regBuild, [ref]$parsedBuild)) { $detectedBuild = $parsedBuild }
                  if (!$dispVer) { $dispVer = $cv.ReleaseId }
                  if ($prodName) { $osName = [string]$prodName }
                  if ($dispVer) { $osVer = [string]$dispVer }
                }
              } finally {
                [gc]::Collect()
                [gc]::WaitForPendingFinalizers()
                & reg.exe unload "HKLM\\$tempMount" 2>&1 | Out-Null
              }
            }
          } catch {}
        }

        try {
          $kernelPath = "$dl\\Windows\\System32\\ntoskrnl.exe"
          if (Test-Path $kernelPath) {
            $vInfo = (Get-Item $kernelPath).VersionInfo
            $prodVer = $vInfo.ProductVersion
            $kBuild = $vInfo.ProductBuildPart
            if (!$kBuild) { $kBuild = $vInfo.FileBuildPart }
            if (!$kBuild -and $prodVer -match '10\\.0\\.(\\d+)') {
              $kBuild = [int]$matches[1]
            }
            if ($kBuild -gt 0) {
              $detectedBuild = [int]$kBuild
            }
            if (!$osVer) {
              $osVer = $prodVer
            }
          }
        } catch {}

        if ($detectedBuild -ge 22000) {
          if ($osName -eq "Windows" -or $osName -match "Windows 10/11") {
            $osName = "Windows 11"
          } elseif ($osName -match "Windows 10") {
            $osName = $osName -replace "Windows 10", "Windows 11"
          }
        } elseif ($detectedBuild -ge 10240) {
          if ($osName -eq "Windows" -or $osName -match "Windows 10/11") {
            $osName = "Windows 10"
          }
        } elseif ($detectedBuild -ge 9600) {
          if ($osName -eq "Windows") { $osName = "Windows 8.1" }
        } elseif ($detectedBuild -ge 7600) {
          if ($osName -eq "Windows") { $osName = "Windows 7" }
        } else {
          if ($osVer -match '10\\.0\\.(\\d+)') {
            $b = [int]$matches[1]
            if ($b -ge 22000) {
              if ($osName -eq "Windows" -or $osName -match "Windows 10/11") {
                $osName = "Windows 11"
              } elseif ($osName -match "Windows 10") {
                $osName = $osName -replace "Windows 10", "Windows 11"
              }
            } elseif ($b -ge 10240) {
              if ($osName -eq "Windows") { $osName = "Windows 10" }
            }
          }
        }

        $safeName = ($osName -replace '[|;]', ' ').Trim()
        $safeVer = ($osVer -replace '[|;]', ' ').Trim()
        $hiveFlag = if ($hiveReady) { "1" } else { "0" }
        $bootFlag = if ($isBootedDrv) { "1" } else { "0" }
        $drivesList += "$driveLetter|$safeName|$safeVer|$volLabel|$busType|$freeGb|$totalGb|$hiveFlag|$bootFlag"
      }
    }
  } catch {}
`;

const parseWinDrivesString = (drStr: string): WinpeDriveInfo[] => {
  if (!drStr) return [];
  const parts = drStr.split(';');
  const drivesList: WinpeDriveInfo[] = [];
  for (const part of parts) {
    if (!part) continue;
    const cols = part.split('|');
    const [drive, name, version, volumeLabel, busType, freeGbRaw, totalGbRaw, hiveFlag, bootFlag] = cols;
    if (drive) {
      let resolvedName = name || 'Windows';
      const verStr = version || 'Active';

      const match = verStr.match(/10\.0\.(\d+)/) || verStr.match(/(\d{5})/);
      if (match) {
        const bNum = parseInt(match[1], 10);
        if (bNum >= 22000) {
          if (resolvedName.includes('Windows 10')) {
            resolvedName = resolvedName.replace(/Windows 10/g, 'Windows 11');
          } else if (resolvedName === 'Windows' || resolvedName === 'Windows 10/11') {
            resolvedName = 'Windows 11';
          }
        }
      }

      const parsedFree = freeGbRaw !== undefined && freeGbRaw !== '' ? Number(freeGbRaw) : undefined;
      const parsedTotal = totalGbRaw !== undefined && totalGbRaw !== '' ? Number(totalGbRaw) : undefined;

      drivesList.push({
        drive: drive.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C',
        name: resolvedName,
        version: verStr,
        volumeLabel: volumeLabel ? volumeLabel.trim() : undefined,
        busType: busType ? busType.trim() : undefined,
        freeGb: parsedFree !== undefined && !Number.isNaN(parsedFree) ? parsedFree : undefined,
        totalGb: parsedTotal !== undefined && !Number.isNaN(parsedTotal) ? parsedTotal : undefined,
        hiveReady: hiveFlag !== undefined ? hiveFlag === '1' : undefined,
        isBooted: bootFlag !== undefined ? bootFlag === '1' : undefined
      });
    }
  }
  return drivesList;
};

let cachedBootstrap: SystemBootstrapData | null = null;
let bootstrapPromise: Promise<SystemBootstrapData> | null = null;

export const getCachedBootstrapData = (): SystemBootstrapData | null => cachedBootstrap;
export const clearCachedBootstrapData = (): void => {
  cachedBootstrap = null;
  bootstrapPromise = null;
};

const detectWinDrivesViaCmd = async (isWinPeHint: boolean = true): Promise<WinpeDriveInfo[]> => {
  const letters = 'CDEFGHIJKLMNOPQRSTUVWYZ'.split('');
  const probeChunks = letters
    .map(
      (l) =>
        `if exist ${l}:\\Windows\\System32\\ (if exist ${l}:\\Windows\\System32\\config\\SYSTEM (if exist ${l}:\\Windows\\System32\\config\\SOFTWARE (echo WINDRV=${l}^|1) else (echo WINDRV=${l}^|0)) else (echo WINDRV=${l}^|0))`
    )
    .join(' & ');
  const cmd = `@echo off & setlocal enabledelayedexpansion & ${probeChunks}`;
  try {
    const res = await systemApi.runCmd(cmd);
    const out = String(res?.output || '');
    const parsed: WinpeDriveInfo[] = [];
    for (const rawLine of out.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line.startsWith('WINDRV=')) continue;
      const payload = line.slice('WINDRV='.length);
      const [drvRaw, hiveFlag] = payload.split('|');
      const drv = String(drvRaw || '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 1);
      if (!drv) continue;
      const hiveReady = hiveFlag === '1';
      let name = 'Windows (Offline)';
      let version = 'Active';
      if (hiveReady && isWinPeHint) {
        const tmpKey = `AhBiBoot_${drv}_${Math.floor(100 + Math.random() * 899)}`;
        const qCmd = `reg load HKLM\\${tmpKey} "${drv}:\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (reg query "HKLM\\${tmpKey}\\Microsoft\\Windows NT\\CurrentVersion" /v ProductName 2>nul & reg query "HKLM\\${tmpKey}\\Microsoft\\Windows NT\\CurrentVersion" /v DisplayVersion 2>nul & reg query "HKLM\\${tmpKey}\\Microsoft\\Windows NT\\CurrentVersion" /v CurrentBuild 2>nul & reg unload HKLM\\${tmpKey} >nul 2>&1)`;
        const qRes = await systemApi.runCmd(qCmd).catch(() => null);
        const qOut = String(qRes?.output || '');
        const pnMatch = qOut.match(/ProductName\s+REG_SZ\s+(.+)/i);
        const dvMatch = qOut.match(/DisplayVersion\s+REG_SZ\s+(.+)/i);
        const cbMatch = qOut.match(/CurrentBuild\s+REG_SZ\s+(\d+)/i);
        if (pnMatch && pnMatch[1]) name = pnMatch[1].trim();
        if (dvMatch && dvMatch[1]) version = dvMatch[1].trim();
        else if (cbMatch && cbMatch[1]) version = cbMatch[1].trim();
        if (cbMatch && parseInt(cbMatch[1], 10) >= 22000 && name.includes('Windows 10')) {
          name = name.replace(/Windows 10/g, 'Windows 11');
        }
      }
      parsed.push({
        drive: drv,
        name,
        version,
        busType: 'Fixed',
        hiveReady,
        isBooted: !isWinPeHint && drv === 'C'
      });
    }
    parsed.sort((a, b) => Number(Boolean(b.hiveReady)) - Number(Boolean(a.hiveReady)));
    return parsed;
  } catch {
    return [];
  }
};

export const refreshDetectedWindowsDrives = async (): Promise<WinpeDriveInfo[]> => {
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    ${DETECT_WIN_DRIVES_PS_BLOCK}
    $drStr = $drivesList -join ";"
    if (!$drStr) { $drStr = "C|Windows 10/11|Active" }
    Write-Output "WIN_DRIVES=$drStr"
  `.trim();

  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 10000));
    const res = await Promise.race([systemApi.runPowerShell(script, 'RefreshWinDrives').catch(() => null), timeout]);
    const output = (res as any)?.output;
    if ((res as any)?.success && typeof output === 'string' && output.includes('WIN_DRIVES=')) {
      const line = output
        .split(/\r?\n/)
        .map((l: string) => l.trim())
        .find((l: string) => l.startsWith('WIN_DRIVES='));
      if (line) {
        const parsed = parseWinDrivesString(line.split('=').slice(1).join('='));
        if (parsed.length > 0) {
          if (cachedBootstrap) {
            cachedBootstrap.winDrives = parsed;
          }
          return parsed;
        }
      }
    }
  } catch {
    // Fallback below
  }

  const cmdDrives = await detectWinDrivesViaCmd(Boolean(cachedBootstrap?.isWinPE ?? true));
  if (cmdDrives.length > 0) {
    if (cachedBootstrap) {
      cachedBootstrap.winDrives = cmdDrives;
    }
    return cmdDrives;
  }

  return cachedBootstrap?.winDrives && cachedBootstrap.winDrives.length > 0
    ? cachedBootstrap.winDrives
    : [{ drive: 'C', name: 'Windows 10/11', version: 'Active' }];
};

export interface ManualDriveProbeResult {
  found: boolean;
  hasWindowsDir: boolean;
  hiveReady: boolean;
  driveInfo: WinpeDriveInfo | null;
  reason?: string;
}

export const probeManualWindowsDrive = async (
  rawDriveLetter: string
): Promise<ManualDriveProbeResult> => {
  const letter = String(rawDriveLetter || '').trim().replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 1);
  if (!letter || letter === 'X') {
    return {
      found: false,
      hasWindowsDir: false,
      hiveReady: false,
      driveInfo: null,
      reason: letter === 'X' ? 'X: WinPE RAM volume cannot be selected as target OS.' : 'Invalid drive letter.'
    };
  }

  const isLive = typeof window !== 'undefined' && Boolean((window as any).__TAURI_INTERNALS__ || window.electron);
  if (!isLive) {
    return {
      found: true,
      hasWindowsDir: true,
      hiveReady: true,
      driveInfo: {
        drive: letter,
        name: 'Windows 11 Pro (Offline Preview)',
        version: '24H2',
        volumeLabel: `OS_${letter}`,
        busType: 'Fixed',
        freeGb: 84.2,
        totalGb: 238.5,
        hiveReady: true,
        isBooted: letter === 'C'
      }
    };
  }

  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    $dl = "${letter}:"
    if (-not (Test-Path "$dl\\")) {
      Write-Output "PROBE_ERR=Drive $dl not accessible"
      exit 0
    }
    $hasWin = Test-Path "$dl\\Windows\\System32"
    $sysHive = "$dl\\Windows\\System32\\config\\SYSTEM"
    $swHive = "$dl\\Windows\\System32\\config\\SOFTWARE"
    $hiveOk = (Test-Path $sysHive) -and (Test-Path $swHive)
    $dInfo = [System.IO.DriveInfo]::GetDrives() | Where-Object { $_.Name -eq "$dl\\" } | Select-Object -First 1
    $vol = if ($dInfo) { ([string]$dInfo.VolumeLabel).Replace('|', ' ').Replace(';', ' ').Trim() } else { "" }
    $bus = if ($dInfo) { [string]$dInfo.DriveType } else { "Fixed" }
    $freeGb = if ($dInfo -and $dInfo.IsReady) { [math]::Round($dInfo.AvailableFreeSpace / 1GB, 1) } else { 0 }
    $totalGb = if ($dInfo -and $dInfo.IsReady) { [math]::Round($dInfo.TotalSize / 1GB, 1) } else { 0 }
    $curSys = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2).ToUpper() } else { "C:" }
    $isPe = (Test-Path "HKLM:\\System\\CurrentControlSet\\Control\\MiniNT") -or (Test-Path "X:\\Windows\\System32\\winpe.bmp")
    $isBoot = (-not $isPe) -and ($dl -eq $curSys)
    $osName = "Windows"
    $osVer = ""
    if ($isBoot) {
      $cv = Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue
      if ($cv) {
        if ($cv.ProductName) { $osName = [string]$cv.ProductName }
        if ($cv.DisplayVersion) { $osVer = [string]$cv.DisplayVersion } elseif ($cv.ReleaseId) { $osVer = [string]$cv.ReleaseId }
      }
    } elseif (Test-Path $swHive) {
      $tmpKey = "TempManual_${letter}_$(Get-Random -Minimum 1000 -Maximum 9999)"
      $null = & reg.exe load "HKLM\\$tmpKey" "$swHive" 2>&1
      if ($LASTEXITCODE -eq 0) {
        try {
          $cv = Get-ItemProperty "HKLM:\\$tmpKey\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue
          if ($cv) {
            if ($cv.ProductName) { $osName = [string]$cv.ProductName }
            if ($cv.DisplayVersion) { $osVer = [string]$cv.DisplayVersion } elseif ($cv.ReleaseId) { $osVer = [string]$cv.ReleaseId }
          }
        } finally {
          [gc]::Collect()
          [gc]::WaitForPendingFinalizers()
          & reg.exe unload "HKLM\\$tmpKey" 2>&1 | Out-Null
        }
      }
    }
    $hiveFlag = if ($hiveOk) { "1" } else { "0" }
    $bootFlag = if ($isBoot) { "1" } else { "0" }
    $safeName = ($osName -replace '[|;]', ' ').Trim()
    $safeVer = ($osVer -replace '[|;]', ' ').Trim()
    Write-Output "PROBE_WIN=$(if ($hasWin) { '1' } else { '0' })"
    Write-Output "PROBE_HIVE=$hiveFlag"
    Write-Output "PROBE_INFO=${letter}|$safeName|$safeVer|$vol|$bus|$freeGb|$totalGb|$hiveFlag|$bootFlag"
  `.trim();

  try {
    const res = await systemApi.runPowerShell(script, 'ProbeManualWinDrive');
    const out = String(res?.output || '');
    const errLine = out.split(/\r?\n/).find((l) => l.trim().startsWith('PROBE_ERR='));
    if (errLine) {
      return {
        found: false,
        hasWindowsDir: false,
        hiveReady: false,
        driveInfo: null,
        reason: errLine.split('=').slice(1).join('=').trim()
      };
    }
    const hasWin = out.includes('PROBE_WIN=1');
    const hiveReady = out.includes('PROBE_HIVE=1');
    const infoLine = out.split(/\r?\n/).find((l) => l.trim().startsWith('PROBE_INFO='));
    if (infoLine) {
      const parsed = parseWinDrivesString(infoLine.split('=').slice(1).join('=').trim());
      if (parsed[0]) {
        if (cachedBootstrap && hasWin) {
          const existing = cachedBootstrap.winDrives || [];
          cachedBootstrap.winDrives = [parsed[0], ...existing.filter((d) => d.drive !== parsed[0].drive)];
        }
        return {
          found: true,
          hasWindowsDir: hasWin,
          hiveReady,
          driveInfo: parsed[0]
        };
      }
    }
    const cmdProbe = await systemApi
      .runCmd(
        `if not exist ${letter}:\\ (echo PROBE_ERR=Drive ${letter}: not accessible) else (if exist ${letter}:\\Windows\\System32 (echo PROBE_WIN=1) else (echo PROBE_WIN=0) & if exist ${letter}:\\Windows\\System32\\config\\SYSTEM (if exist ${letter}:\\Windows\\System32\\config\\SOFTWARE (echo PROBE_HIVE=1) else (echo PROBE_HIVE=0)) else (echo PROBE_HIVE=0))`
      )
      .catch(() => null);
    const cmdOut = String(cmdProbe?.output || '');
    if (cmdOut.includes('PROBE_WIN=1')) {
      const hiveOk = cmdOut.includes('PROBE_HIVE=1');
      const info: WinpeDriveInfo = {
        drive: letter,
        name: 'Windows',
        version: 'Active',
        busType: 'Fixed',
        hiveReady: hiveOk,
        isBooted: !cachedBootstrap?.isWinPE && `${letter}:` === (cachedBootstrap?.bootDrive || 'C:')
      };
      if (cachedBootstrap) {
        const existing = cachedBootstrap.winDrives || [];
        cachedBootstrap.winDrives = [info, ...existing.filter((d) => d.drive !== info.drive)];
      }
      return {
        found: true,
        hasWindowsDir: true,
        hiveReady: hiveOk,
        driveInfo: info
      };
    }

    return {
      found: false,
      hasWindowsDir: false,
      hiveReady: false,
      driveInfo: null,
      reason: res?.error || 'Could not inspect target drive.'
    };
  } catch (e: any) {
    return {
      found: false,
      hasWindowsDir: false,
      hiveReady: false,
      driveInfo: null,
      reason: e?.message || 'Drive inspection failed.'
    };
  }
};

export const bootstrapSystemEnv = async (): Promise<SystemBootstrapData> => {
  if (cachedBootstrap) return cachedBootstrap;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    // Default fallback in case things fail
    const data: SystemBootstrapData = {
      hasPowerShell: false,
      isWinPE: false,
      targetDrive: 'C:',
      bootDrive: 'C:',
      editionId: 'Professional',
      displayVersion: '22H2',
      caption: 'Windows 10/11',
      user: 'User',
      isAdmin: true,
      basePath: 'C:\\AhBiYout_Helper'
    };

    try {
      // Determine if PowerShell works and run the unified check script.
      const psScript = `
        $ErrorActionPreference = "SilentlyContinue"
        $out = @{}
        
        # 1. WinPE Detection
        $miniNt = Test-Path "HKLM:\\System\\CurrentControlSet\\Control\\MiniNT"
        $peBmp = Test-Path "X:\\Windows\\System32\\winpe.bmp"
        $osCaption = ""
        try {
          $osObj = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
          if ($osObj -and $osObj.Caption) { $osCaption = $osObj.Caption }
        } catch {
          try { 
            $wmiObj = Get-WmiObject Win32_OperatingSystem -ErrorAction SilentlyContinue
            if ($wmiObj -and $wmiObj.Caption) { $osCaption = $wmiObj.Caption }
          } catch {}
        }
        if (!$osCaption) {
          try {
            $osCaption = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).ProductName
          } catch {}
        }
        try {
          $curBuild = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).CurrentBuild
          if (!$curBuild) { $curBuild = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).CurrentBuildNumber }
          $curBuildNum = 0
          if ($curBuild -and [int]::TryParse([string]$curBuild, [ref]$curBuildNum) -and $curBuildNum -ge 22000) {
            if ($osCaption -match "Windows 10") {
              $osCaption = $osCaption -replace "Windows 10", "Windows 11"
            }
          }
        } catch {}
        
        $isPE = ($miniNt -or $peBmp -or ($osCaption -match "PE"))
        $out.IsPE = if ($isPE) { "YES" } else { "NO" }

        # 2. Target Disk & Offline Kernel Identification (.NET DriveInfo is super fast and avoids WMI hangs)
        ${DETECT_WIN_DRIVES_PS_BLOCK}
        
        $drStr = $drivesList -join ";"
        $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2).ToUpper() } else { "C:" }
        $bootDrv = if ($isPE) { "X:" } else { $sysDrv }
        if (!$drStr) {
          $drStr = "C|Windows 10/11|Active"
          $target = if ($isPE) { "C:" } else { $sysDrv }
        } else {
          $firstDrv = "$($drivesList[0].Split('|')[0]):"
          if (!$isPE -and ($drivesList | Where-Object { $_.Split('|')[0].ToUpper() -eq $sysDrv.Substring(0, 1) })) {
            $target = $sysDrv
          } else {
            $target = $firstDrv
          }
        }
        $out.TargetDrive = $target
        $out.BootDrive = $bootDrv
        $out.WinDrives = $drStr

        # 3. Identity & OS Version
        $reg = Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue
        $out.EditionID = if ($reg.EditionID) { $reg.EditionID } else { "Professional" }
        $out.DisplayVersion = if ($reg.DisplayVersion) { $reg.DisplayVersion } elseif ($reg.ReleaseId) { $reg.ReleaseId } else { "Unknown" }
        $out.Caption = if ($osCaption) { $osCaption } else { "Windows 10/11" }
        $out.User = $env:USERNAME

        # 4. Admin Check
        $isAdmin = "NO"
        if ($isPE) {
          $isAdmin = "YES"
        } else {
          try {
            $isPrincipalAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
            if ($isPrincipalAdmin) {
              $isAdmin = "YES"
            } else {
              $testKeyPath = "HKLM:\\SOFTWARE\\__AdminCheckTest"
              $testReg = New-Item -Path $testKeyPath -ErrorAction SilentlyContinue
              if ($testReg) {
                $isAdmin = "YES"
                Remove-Item -Path $testKeyPath -Force -ErrorAction SilentlyContinue
              }
            }
          } catch {}
        }
        
        $out.IsAdmin = $isAdmin

        # 5. Paths & Directories
        $docPath = [Environment]::GetFolderPath('MyDocuments')
        if (!$docPath) { $docPath = "$env:USERPROFILE\\Documents" }
        
        $safeDrive = if ($out.TargetDrive) { $out.TargetDrive } else { "C:" }
        $base = if ($out.IsPE -eq "YES") { "$safeDrive\\AhBiYout_Data" } else { "$docPath\\AhBiYout_Helper" }
        $out.BasePath = $base

        # 6. Output Results
        Write-Output "===BOOTSTRAP_DATA==="
        Write-Output "IS_PE=$($out.IsPE)"
        Write-Output "TARGET_DRIVE=$safeDrive"
        Write-Output "BOOT_DRIVE=$($out.BootDrive)"
        Write-Output "EDITION=$($out.EditionID)"
        Write-Output "VERSION=$($out.DisplayVersion)"
        Write-Output "CAPTION=$($out.Caption)"
        Write-Output "USER=$($out.User)"
        Write-Output "IS_ADMIN=$($out.IsAdmin)"
        Write-Output "BASE_DIR=$($out.BasePath)"
        Write-Output "WIN_DRIVES=$($out.WinDrives)"

        $dirs = @("$base", "$base\\Logs", "$base\\Backups\\Registry", "$base\\Backups\\WiFi", "$base\\Temp", "$base\\Storage")
        foreach ($d in $dirs) {
          try {
            if (!(Test-Path $d)) { 
               New-Item -ItemType Directory -Path $d -Force -ErrorAction SilentlyContinue | Out-Null 
            }
          } catch {}
        }
      `.trim();

      const bootstrapTimeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 15000));
      const result = await Promise.race([systemApi.runPowerShell(psScript).catch(() => null), bootstrapTimeout]);
      
      if (result && (result as any).success && (result as any).output && (result as any).output.includes("===BOOTSTRAP_DATA===")) {
        data.hasPowerShell = true;
        const lines = (result as any).output.split(/\r?\n/);
        for (const line of lines) {
          const t = line.trim();
          if (t.startsWith('IS_PE=')) data.isWinPE = t.split('=')[1] === 'YES';
          if (t.startsWith('TARGET_DRIVE=')) data.targetDrive = t.split('=')[1] || 'C:';
          if (t.startsWith('BOOT_DRIVE=')) data.bootDrive = t.split('=')[1] || data.targetDrive;
          if (t.startsWith('EDITION=')) data.editionId = t.split('=')[1] || 'Professional';
          if (t.startsWith('VERSION=')) data.displayVersion = t.split('=')[1] || 'Unknown';
          if (t.startsWith('CAPTION=')) {
            let cap = t.split('=')[1] || 'Windows 10/11';
            if (data.displayVersion?.includes('24H') || data.displayVersion?.includes('23H') || data.displayVersion?.includes('22H') || data.displayVersion?.includes('21H')) {
              if (cap.includes('Windows 10')) {
                cap = cap.replace(/Windows 10/g, 'Windows 11');
              }
            }
            data.caption = cap;
          }
          if (t.startsWith('USER=')) data.user = t.split('=')[1] || 'User';
          if (t.startsWith('IS_ADMIN=')) data.isAdmin = t.split('=')[1] === 'YES';
          if (t.startsWith('BASE_DIR=')) data.basePath = t.split('=').slice(1).join('=');
          if (t.startsWith('WIN_DRIVES=')) {
            const drStr = t.split('=')[1] || '';
            const drivesList = parseWinDrivesString(drStr);
            if (drivesList.length > 0) {
              data.winDrives = drivesList;
            }
          }
        }
        if (!data.winDrives || data.winDrives.length === 0) {
          data.winDrives = [{ drive: 'C', name: 'Windows 10/11', version: 'Active' }];
        }
        systemApi.runCmd(`echo "WebClient" > "${data.basePath}\\Temp\\query"`).catch(() => {});
      } else {
        const cmdScript = `(if exist X:\\Windows\\System32\\winpe.bmp (echo IS_PE=YES) else (reg query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\MiniNT" >nul 2>&1 && echo IS_PE=YES || echo IS_PE=NO)) & reg query "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" /v EditionID & echo USER=%USERNAME% & (net session >nul 2>&1 && echo IS_ADMIN=YES || echo IS_ADMIN=NO)`;
        const cmdResult = await systemApi.runCmd(cmdScript).catch(() => ({ success: false, output: '' }));

        if (cmdResult.output) {
          const out = cmdResult.output;
          if (out.includes('IS_PE=YES')) {
            data.isWinPE = true;
            data.bootDrive = 'X:';
          } else if (out.includes('IS_PE=NO')) {
            data.isWinPE = false;
          }
          const edMatch = out.match(/EditionID\s+REG_SZ\s+(\w+)/);
          if (edMatch) data.editionId = edMatch[1];
          const userMatch = out.match(/USER=(.+)/);
          if (userMatch) data.user = userMatch[1].trim();
          if (data.isWinPE || out.includes('IS_ADMIN=YES')) data.isAdmin = true;
          else if (out.includes('IS_ADMIN=NO')) data.isAdmin = false;
        }

        const cmdDrives = await detectWinDrivesViaCmd(data.isWinPE);
        if (cmdDrives.length > 0) {
          data.winDrives = cmdDrives;
          data.targetDrive = `${cmdDrives[0].drive}:`;
        } else {
          data.winDrives = [{ drive: 'C', name: 'Windows 10/11', version: 'Active' }];
        }
        data.basePath = data.isWinPE ? `${data.targetDrive}\\AhBiYout_Data` : data.basePath;
      }
    } catch (e) {
      console.error("Bootstrap critical failure:", e);
    }

    if (data.isWinPE) {
      data.isAdmin = true;
    } else {
      try {
        const nativeAdmin = await systemApi.checkIsAdmin();
        if (typeof nativeAdmin === 'boolean') {
          data.isAdmin = nativeAdmin;
        }
      } catch {}
    }

    data.isWindowsHome =
      isWindowsHomeEditionId(data.editionId) || isWindowsHomeFromCaption(data.caption);

    cachedBootstrap = data;
    return data;
  })();

  return bootstrapPromise;
};
