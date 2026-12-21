import { systemApi } from '@/services/systemApi';
import { getRuntimeScanContext, CheckStatus, ScanSeverity } from '@/services/windowsAutoScanner';
import { safeStorage } from '@/utils/safeStorage';

export type HiveAuditMode = 'offline_mount' | 'live_direct' | 'preview';

export interface HiveFileAuditInfo {
  name: 'SYSTEM' | 'SOFTWARE' | 'SAM' | 'SECURITY' | 'DEFAULT';
  exists: boolean;
  sizeMb: number;
  hasDirtyLogs: boolean;
  regBackExists: boolean;
  mountStatus: 'mounted_ok' | 'live_locked' | 'exists_unmounted' | 'mount_failed' | 'missing';
}

export interface HiveCheckResult {
  id: string;
  hive: 'SYSTEM' | 'SOFTWARE' | 'SAM' | 'ALL';
  labelKo: string;
  labelEn: string;
  keyPath: string;
  measuredKo: string;
  measuredEn: string;
  status: CheckStatus;
}

export interface HiveFinding {
  id: string;
  hive: 'SYSTEM' | 'SOFTWARE' | 'SAM';
  severity: ScanSeverity;
  titleKo: string;
  titleEn: string;
  evidenceKo: string;
  evidenceEn: string;
  impactKo: string;
  impactEn: string;
  repairActionId:
    | 'fixBootStorageDrivers'
    | 'fixSafeBootLock'
    | 'fixWinlogonShell'
    | 'enableMinidump'
    | 'fixWUPolicies'
    | 'fixDefender'
    | 'enableOfflineUac'
    | 'enableDisabledCoreServices'
    | 'deletePendingXml'
    | 'setOfflineTdrDelay'
    | 'repairSystemSelect'
    | 'repairBootExecute'
    | 'repairExeAssoc'
    | 'clearIfeoHijacks'
    | 'clearAppInitDlls'
    | 'restoreHiveFromRegBack';
  repairLabelKo: string;
  repairLabelEn: string;
  offlineRepairable: boolean;
}

export interface OfflineHiveAuditReport {
  targetDrive: string;
  bootDrive: string;
  mode: HiveAuditMode;
  isWinPE: boolean;
  timestamp: string;
  durationMs: number;
  osInfo: {
    productName: string;
    displayVersion: string;
    currentBuild: string;
    ubr: string;
    editionId: string;
    activeControlSet: string;
  };
  mountSummary: {
    systemMounted: boolean;
    softwareMounted: boolean;
    samProbed: boolean;
    unloadVerified: boolean;
    mountError?: string;
  };
  hiveFiles: HiveFileAuditInfo[];
  checks: HiveCheckResult[];
  findings: HiveFinding[];
  policyContext?: {
    isMdmOrPolicyManaged: boolean;
    managementLabel?: string;
    wuManaged: boolean;
    defenderManaged: boolean;
    telemetryRestricted: boolean;
  };
}

const normalizeDrive = (raw?: string): string => {
  const letter = String(raw || 'C').trim().replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 1);
  return letter ? `${letter}:` : 'C:';
};

const extractJsonBlock = (raw?: string): any | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  const s = trimmed.indexOf('{');
  const e = trimmed.lastIndexOf('}');
  if (s === -1 || e === -1 || e < s) return null;
  try {
    return JSON.parse(trimmed.slice(s, e + 1));
  } catch {
    return null;
  }
};

export const OFFLINE_HIVE_READER_PS_HELPERS = `
function Get-RegValueSafe {
  param([string]$RootSubPath, [string]$ValueName)
  $k = $null
  try {
    $k = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($RootSubPath, $false)
    if ($null -ne $k) {
      return $k.GetValue($ValueName, $null)
    }
  } catch {} finally {
    if ($null -ne $k) { $k.Dispose() }
  }
  return $null
}

function Test-RegPathSafe {
  param([string]$RootSubPath)
  $k = $null
  try {
    $k = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($RootSubPath, $false)
    return ($null -ne $k)
  } catch {
    return $false
  } finally {
    if ($null -ne $k) { $k.Dispose() }
  }
}

function Invoke-OrphanHiveCleanup {
  try {
    $names = [Microsoft.Win32.Registry]::LocalMachine.GetSubKeyNames()
    foreach ($n in $names) {
      if ($n -like 'AhBiDiag_*' -or $n -like 'AhBiFix_*') {
        & reg.exe unload "HKLM\\$n" 2>&1 | Out-Null
      }
    }
  } catch {}
}

function Invoke-VerifiedHiveUnload {
  param([string]$MountKey)
  for ($attempt = 0; $attempt -lt 3; $attempt++) {
    [gc]::Collect()
    [gc]::WaitForPendingFinalizers()
    if ($attempt -gt 0) { Start-Sleep -Milliseconds 160 }
    & reg.exe unload "HKLM\\$MountKey" 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0 -or -not (Test-RegPathSafe $MountKey)) {
      return $true
    }
  }
  return (-not (Test-RegPathSafe $MountKey))
}
`.trim();

const buildPreviewHiveReport = (targetDrive: string, bootDrive: string, isWinPE: boolean): OfflineHiveAuditReport => {
  const drv = normalizeDrive(targetDrive);
  const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const isOffline = isWinPE || drv !== bootDrive;

  return {
    targetDrive: drv,
    bootDrive,
    mode: 'preview',
    isWinPE,
    timestamp: nowStr,
    durationMs: 420,
    osInfo: {
      productName: 'Windows 11 Pro (Preview Simulation)',
      displayVersion: '24H2',
      currentBuild: '26100',
      ubr: '2605',
      editionId: 'Professional',
      activeControlSet: 'ControlSet001'
    },
    mountSummary: {
      systemMounted: true,
      softwareMounted: true,
      samProbed: true,
      unloadVerified: true
    },
    hiveFiles: [
      { name: 'SYSTEM', exists: true, sizeMb: 18.4, hasDirtyLogs: true, regBackExists: false, mountStatus: 'mounted_ok' },
      { name: 'SOFTWARE', exists: true, sizeMb: 94.2, hasDirtyLogs: true, regBackExists: false, mountStatus: 'mounted_ok' },
      { name: 'SAM', exists: true, sizeMb: 0.3, hasDirtyLogs: true, regBackExists: false, mountStatus: 'mounted_ok' },
      { name: 'SECURITY', exists: true, sizeMb: 0.2, hasDirtyLogs: true, regBackExists: false, mountStatus: 'exists_unmounted' },
      { name: 'DEFAULT', exists: true, sizeMb: 0.6, hasDirtyLogs: true, regBackExists: false, mountStatus: 'exists_unmounted' }
    ],
    checks: [
      {
        id: 'hive_mount_status',
        hive: 'ALL',
        labelKo: `${drv} 오프라인 하이브 임시 마운트 · 언로드 검증`,
        labelEn: `${drv} Offline Hive Mount & Unload Integrity`,
        keyPath: `${drv}\\Windows\\System32\\config\\{SYSTEM,SOFTWARE}`,
        measuredKo: isOffline ? 'SYSTEM · SOFTWARE 마운트 및 안전 언로드 완료 (시뮬레이션)' : '실시간 OS 직접 점검 (시뮬레이션)',
        measuredEn: isOffline ? 'SYSTEM & SOFTWARE mounted and cleanly unloaded (Preview)' : 'Live direct inspection (Preview)',
        status: 'passed'
      },
      {
        id: 'hive_select_controlset',
        hive: 'SYSTEM',
        labelKo: 'SYSTEM\\Select 포인터 · 활성 ControlSet 구조 무결성',
        labelEn: 'SYSTEM\\Select & Active ControlSet Integrity',
        keyPath: 'SYSTEM\\Select\\Current -> ControlSet001',
        measuredKo: '정상 (Current=1 -> ControlSet001)',
        measuredEn: 'Valid (Current=1 -> ControlSet001)',
        status: 'passed'
      },
      {
        id: 'hive_boot_storage',
        hive: 'SYSTEM',
        labelKo: '부팅 저장소 드라이버 (storahci · stornvme · vmd)',
        labelEn: 'Boot Storage Controllers (storahci · stornvme)',
        keyPath: 'ControlSet001\\Services\\{storahci,stornvme}\\Start',
        measuredKo: 'storahci=0(Boot), stornvme=0(Boot)',
        measuredEn: 'storahci=0(Boot), stornvme=0(Boot)',
        status: 'passed'
      },
      {
        id: 'hive_crashcontrol',
        hive: 'SYSTEM',
        labelKo: 'BSOD CrashControl 미니덤프 기록 정책',
        labelEn: 'BSOD CrashControl Minidump Policy',
        keyPath: 'ControlSet001\\Control\\CrashControl\\CrashDumpEnabled',
        measuredKo: '비활성 (CrashDumpEnabled=0)',
        measuredEn: 'Disabled (CrashDumpEnabled=0)',
        status: 'warning'
      },
      {
        id: 'hive_safeboot',
        hive: 'SYSTEM',
        labelKo: '안전 모드(SafeBoot) 강제 부팅 잠금 여부',
        labelEn: 'Forced SafeBoot Boot Flag',
        keyPath: 'ControlSet001\\Control\\SafeBoot\\Option',
        measuredKo: '없음 (정상 부팅)',
        measuredEn: 'None (Normal boot)',
        status: 'passed'
      },
      {
        id: 'hive_disabled_services',
        hive: 'SYSTEM',
        labelKo: '핵심 Windows 서비스 비활성(Start=4) 점검',
        labelEn: 'Disabled Core Services (Start=4)',
        keyPath: 'ControlSet001\\Services\\{wuauserv,BITS,WinDefend,...}',
        measuredKo: '비활성 서비스 1건 (wuauserv=4)',
        measuredEn: '1 disabled service (wuauserv=4)',
        status: 'failed'
      },
      {
        id: 'hive_winlogon_shell',
        hive: 'SOFTWARE',
        labelKo: 'Winlogon 셸 · Userinit 무결성',
        labelEn: 'Winlogon Shell & Userinit Integrity',
        keyPath: 'Microsoft\\Windows NT\\CurrentVersion\\Winlogon',
        measuredKo: 'Shell=explorer.exe · Userinit 정상',
        measuredEn: 'Shell=explorer.exe · Userinit valid',
        status: 'passed'
      },
      {
        id: 'hive_exe_assoc',
        hive: 'SOFTWARE',
        labelKo: '실행 파일(.exe) 레지스트리 연결 · IFEO 디버거 변조',
        labelEn: '.exe Class Association & IFEO Debugger Hijacks',
        keyPath: 'Classes\\.exe & Image File Execution Options',
        measuredKo: '.exe 연결 정상 · IFEO 변조 없음',
        measuredEn: '.exe assoc valid · No IFEO hijacks',
        status: 'passed'
      },
      {
        id: 'hive_policies',
        hive: 'SOFTWARE',
        labelKo: '업데이트 · Defender · UAC 레지스트리 정책',
        labelEn: 'WU / Defender / UAC Policies',
        keyPath: 'Policies\\Microsoft\\Windows\\{WindowsUpdate,Defender,System}',
        measuredKo: '정상 (차단 정책 없음)',
        measuredEn: 'Clean (No blocking policy)',
        status: 'passed'
      }
    ],
    findings: [
      {
        id: 'hive_disabled_core_svc',
        hive: 'SYSTEM',
        severity: 'critical',
        titleKo: `${drv} 오프라인 SYSTEM 하이브에서 Windows 업데이트 서비스(wuauserv)가 비활성(Start=4) 상태입니다`,
        titleEn: `Core service wuauserv disabled (Start=4) in offline SYSTEM hive on ${drv}`,
        evidenceKo: 'ControlSet001\\Services\\wuauserv\\Start = 4 (Disabled)',
        evidenceEn: 'ControlSet001\\Services\\wuauserv\\Start = 4 (Disabled)',
        impactKo: '부팅 후 Windows Update 및 Store 패치 서비스가 시작되지 않습니다.',
        impactEn: 'Prevents Windows Update from starting after OS boot.',
        repairActionId: 'enableDisabledCoreServices',
        repairLabelKo: '비활성 핵심 서비스 오프라인 복구',
        repairLabelEn: 'Re-enable Core Services Offline',
        offlineRepairable: true
      },
      {
        id: 'hive_crashcontrol_disabled',
        hive: 'SYSTEM',
        severity: 'warning',
        titleKo: `${drv} 오프라인 SYSTEM 하이브의 BSOD 미니덤프 기록이 꺼져 있습니다`,
        titleEn: `BSOD minidump logging disabled in offline SYSTEM hive on ${drv}`,
        evidenceKo: 'ControlSet001\\Control\\CrashControl\\CrashDumpEnabled = 0',
        evidenceEn: 'ControlSet001\\Control\\CrashControl\\CrashDumpEnabled = 0',
        impactKo: '블루스크린 발생 시 .dmp 파일이 생성되지 않아 원인 분석이 어렵습니다.',
        impactEn: 'Prevents .dmp crash dump creation during BSOD.',
        repairActionId: 'enableMinidump',
        repairLabelKo: '오프라인 미니덤프 활성화',
        repairLabelEn: 'Enable Minidump Offline',
        offlineRepairable: true
      }
    ]
  };
};

export const runOfflineHiveMountDiagnostics = async (
  overrideTargetDrive?: string
): Promise<OfflineHiveAuditReport> => {
  const startedAt = Date.now();
  const ctx = getRuntimeScanContext(overrideTargetDrive);
  const safeDrive = normalizeDrive(ctx.targetDrive);
  const safeBoot = normalizeDrive(ctx.bootDrive);

  if (!ctx.isLive) {
    return buildPreviewHiveReport(safeDrive, safeBoot, ctx.isWinPE);
  }

  const isOfflineDrive = ctx.isWinPE || safeDrive !== safeBoot;
  const randSuffix = `${Date.now().toString(36).slice(-4)}_${Math.floor(1000 + Math.random() * 8999)}`;

  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    $drv = "${safeDrive}"
    $isOffline = ${isOfflineDrive ? '$true' : '$false'}
    $cfgDir = "$drv\\Windows\\System32\\config"
    $regBackDir = "$cfgDir\\RegBack"

    ${OFFLINE_HIVE_READER_PS_HELPERS}
    Invoke-OrphanHiveCleanup

    $hiveNames = @('SYSTEM', 'SOFTWARE', 'SAM', 'SECURITY', 'DEFAULT')
    $hiveFiles = New-Object System.Collections.ArrayList
    foreach ($hn in $hiveNames) {
      $hp = Join-Path $cfgDir $hn
      $exists = Test-Path $hp
      $sz = 0
      if ($exists) {
        try { $sz = [math]::Round(((Get-Item $hp).Length) / 1MB, 2) } catch {}
      }
      $dirty = (Test-Path "$hp.LOG1") -or (Test-Path "$hp.LOG2")
      $rbPath = Join-Path $regBackDir $hn
      $rb = (Test-Path $rbPath) -and ((Get-Item $rbPath).Length -gt 65536)
      [void]$hiveFiles.Add(@{
        name = $hn
        exists = [bool]$exists
        sizeMb = $sz
        hasDirtyLogs = [bool]$dirty
        regBackExists = [bool]$rb
        mountStatus = if (-not $exists) { 'missing' } elseif (-not $isOffline) { 'live_locked' } else { 'exists_unmounted' }
      })
    }

    $sysMountKey = "AhBiDiag_SYS_${randSuffix}"
    $swMountKey = "AhBiDiag_SW_${randSuffix}"
    $samMountKey = "AhBiDiag_SAM_${randSuffix}"
    $sysMounted = $false
    $swMounted = $false
    $samProbed = $false
    $unloadVerified = $true
    $mountErrList = New-Object System.Collections.ArrayList

    $sysSubRoot = "SYSTEM"
    $swSubRoot = "SOFTWARE"

    try {
      if ($isOffline) {
        $sysPath = Join-Path $cfgDir "SYSTEM"
        $swPath = Join-Path $cfgDir "SOFTWARE"
        $samPath = Join-Path $cfgDir "SAM"

        if (Test-Path $sysPath) {
          $outSys = (& reg.exe load "HKLM\\$sysMountKey" "$sysPath" 2>&1 | Out-String).Trim()
          $sysEntry = $hiveFiles | Where-Object { $_.name -eq 'SYSTEM' } | Select-Object -First 1
          if ($LASTEXITCODE -eq 0) {
            $sysMounted = $true
            $sysSubRoot = $sysMountKey
            if ($sysEntry) { $sysEntry['mountStatus'] = 'mounted_ok' }
          } else {
            if ($sysEntry) { $sysEntry['mountStatus'] = 'mount_failed' }
            [void]$mountErrList.Add("SYSTEM: $outSys")
          }
        }

        if (Test-Path $swPath) {
          $outSw = (& reg.exe load "HKLM\\$swMountKey" "$swPath" 2>&1 | Out-String).Trim()
          $swEntry = $hiveFiles | Where-Object { $_.name -eq 'SOFTWARE' } | Select-Object -First 1
          if ($LASTEXITCODE -eq 0) {
            $swMounted = $true
            $swSubRoot = $swMountKey
            if ($swEntry) { $swEntry['mountStatus'] = 'mounted_ok' }
          } else {
            if ($swEntry) { $swEntry['mountStatus'] = 'mount_failed' }
            [void]$mountErrList.Add("SOFTWARE: $outSw")
          }
        }

        if (Test-Path $samPath) {
          $outSam = (& reg.exe load "HKLM\\$samMountKey" "$samPath" 2>&1 | Out-String).Trim()
          $samEntry = $hiveFiles | Where-Object { $_.name -eq 'SAM' } | Select-Object -First 1
          if ($LASTEXITCODE -eq 0) {
            $samProbed = $true
            if ($samEntry) { $samEntry['mountStatus'] = 'mounted_ok' }
            [void](Invoke-VerifiedHiveUnload $samMountKey)
          } else {
            if ($samEntry) { $samEntry['mountStatus'] = 'mount_failed' }
          }
        }
      } else {
        $sysMounted = $true
        $swMounted = $true
        $samProbed = $true
      }

      # Resolve Active ControlSet & Detect SYSTEM\Select Corruption
      $activeCs = "ControlSet001"
      $selectValid = $true
      $selectCurrent = $null
      $validControlSetCandidate = ""
      if ($sysMounted) {
        foreach ($candCs in @('ControlSet001', 'ControlSet002', 'ControlSet003')) {
          if ((Test-RegPathSafe "$sysSubRoot\\$candCs\\Control") -and (Test-RegPathSafe "$sysSubRoot\\$candCs\\Services")) {
            $validControlSetCandidate = $candCs
            break
          }
        }
        if (-not $isOffline) {
          $activeCs = "CurrentControlSet"
          $curVal = Get-RegValueSafe "$sysSubRoot\\Select" "Current"
          $selectCurrent = $curVal
          if ($null -eq $curVal) { $selectValid = $false }
        } else {
          $curVal = Get-RegValueSafe "$sysSubRoot\\Select" "Current"
          $selectCurrent = $curVal
          if ($null -eq $curVal) {
            $selectValid = $false
            if ($validControlSetCandidate) { $activeCs = $validControlSetCandidate }
          } else {
            $csInt = [int]$curVal
            if ($csInt -ge 1 -and $csInt -le 99) {
              $cand = ("ControlSet{0:D3}" -f $csInt)
              if ((Test-RegPathSafe "$sysSubRoot\\$cand\\Control") -and (Test-RegPathSafe "$sysSubRoot\\$cand\\Services")) {
                $activeCs = $cand
              } else {
                $selectValid = $false
                if ($validControlSetCandidate) { $activeCs = $validControlSetCandidate }
              }
            } else {
              $selectValid = $false
              if ($validControlSetCandidate) { $activeCs = $validControlSetCandidate }
            }
          }
        }
      }

      # OS Info from SOFTWARE
      $prodName = "Windows"
      $dispVer = ""
      $curBuild = ""
      $ubr = ""
      $editionId = ""
      if ($swMounted) {
        $cvPath = "$swSubRoot\\Microsoft\\Windows NT\\CurrentVersion"
        $pVal = Get-RegValueSafe $cvPath "ProductName"
        if ($pVal) { $prodName = [string]$pVal }
        $dvVal = Get-RegValueSafe $cvPath "DisplayVersion"
        if (-not $dvVal) { $dvVal = Get-RegValueSafe $cvPath "ReleaseId" }
        if ($dvVal) { $dispVer = [string]$dvVal }
        $cbVal = Get-RegValueSafe $cvPath "CurrentBuild"
        if (-not $cbVal) { $cbVal = Get-RegValueSafe $cvPath "CurrentBuildNumber" }
        if ($cbVal) { $curBuild = [string]$cbVal }
        $ubrVal = Get-RegValueSafe $cvPath "UBR"
        if ($null -ne $ubrVal) { $ubr = [string]$ubrVal }
        $edVal = Get-RegValueSafe $cvPath "EditionID"
        if ($edVal) { $editionId = [string]$edVal }
      }

      $buildNum = 0
      if ($curBuild -and [int]::TryParse($curBuild, [ref]$buildNum) -and $buildNum -ge 22000) {
        if ($prodName -match "Windows 10") { $prodName = $prodName -replace "Windows 10", "Windows 11" }
      }

      # Boot Storage Drivers
      $storahciStart = $null; $stornvmeStart = $null; $vmdStart = $null
      $disabledBootDrivers = New-Object System.Collections.ArrayList
      if ($sysMounted) {
        $storahciStart = Get-RegValueSafe "$sysSubRoot\\$activeCs\\Services\\storahci" "Start"
        $stornvmeStart = Get-RegValueSafe "$sysSubRoot\\$activeCs\\Services\\stornvme" "Start"
        $vmdStart = Get-RegValueSafe "$sysSubRoot\\$activeCs\\Services\\iaStorAVC" "Start"
        if ($null -eq $vmdStart) { $vmdStart = Get-RegValueSafe "$sysSubRoot\\$activeCs\\Services\\vmd" "Start" }
        if ($null -ne $storahciStart -and [int]$storahciStart -eq 4) { [void]$disabledBootDrivers.Add("storahci(4)") }
        if ($null -ne $stornvmeStart -and [int]$stornvmeStart -eq 4) { [void]$disabledBootDrivers.Add("stornvme(4)") }
      }

      # CrashControl
      $crashDumpEnabled = $null
      $tdrDelay = $null
      $safeBootOpt = $null
      $pendingRenameCount = 0
      $disabledServices = New-Object System.Collections.ArrayList
      if ($sysMounted) {
        $crashDumpEnabled = Get-RegValueSafe "$sysSubRoot\\$activeCs\\Control\\CrashControl" "CrashDumpEnabled"
        $tdrDelay = Get-RegValueSafe "$sysSubRoot\\$activeCs\\Control\\GraphicsDrivers" "TdrDelay"
        $safeBootOpt = Get-RegValueSafe "$sysSubRoot\\$activeCs\\Control\\SafeBoot\\Option" "OptionValue"
        $pfro = Get-RegValueSafe "$sysSubRoot\\$activeCs\\Control\\Session Manager" "PendingFileRenameOperations"
        if ($pfro -is [array]) { $pendingRenameCount = $pfro.Count } elseif ($pfro) { $pendingRenameCount = 1 }

        $coreSvcs = @('wuauserv', 'BITS', 'CryptSvc', 'TrustedInstaller', 'EventLog', 'WinDefend', 'mpssvc', 'Dhcp', 'Dnscache', 'NlaSvc', 'Audiosrv', 'Spooler', 'WSearch')
        foreach ($sn in $coreSvcs) {
          $st = Get-RegValueSafe "$sysSubRoot\\$activeCs\\Services\\$sn" "Start"
          if ($null -ne $st -and [int]$st -eq 4) {
            [void]$disabledServices.Add($sn)
          }
        }
      }

      # BootExecute, KnownDlls, Critical RPC/Network Keys (SYSTEM)
      $bootExecuteStr = ""
      $bootExecuteValid = $true
      $knownDllsValid = $true
      if ($sysMounted) {
        $beVal = Get-RegValueSafe "$sysSubRoot\\$activeCs\\Control\\Session Manager" "BootExecute"
        if ($beVal -is [array]) { $bootExecuteStr = ($beVal -join ", ").Trim() } elseif ($null -ne $beVal) { $bootExecuteStr = ([string]$beVal).Trim() }
        if (-not $bootExecuteStr -or ($bootExecuteStr -notmatch 'autocheck')) {
          $bootExecuteValid = $false
        }
        $knownDllsValid = Test-RegPathSafe "$sysSubRoot\\$activeCs\\Control\\Session Manager\\KnownDlls"
      }

      # SOFTWARE Checks: CBS Pending, Policies, Defender, UAC, Winlogon, .exe Assoc, IFEO, AppInit
      $cbsRebootPending = $false
      $cbsInProgress = $false
      $wuNoAutoUpdate = $null
      $wuDisableAccess = $null
      $defDisableAS = $null
      $defDisableRT = $null
      $enableLua = $null
      $winlogonShell = ""
      $winlogonUserinit = ""
      $exeAssocVal = ""
      $exeOpenCmd = ""
      $ifeoHijacks = New-Object System.Collections.ArrayList
      $loadAppInit = $null
      $appInitDlls = ""
      if ($swMounted) {
        $cbsRebootPending = Test-RegPathSafe "$swSubRoot\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending"
        $cbsInProgress = Test-RegPathSafe "$swSubRoot\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootInProgress"
        $wuNoAutoUpdate = Get-RegValueSafe "$swSubRoot\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU" "NoAutoUpdate"
        $wuDisableAccess = Get-RegValueSafe "$swSubRoot\\Policies\\Microsoft\\Windows\\WindowsUpdate" "DisableWindowsUpdateAccess"
        $wuServerPol = Get-RegValueSafe "$swSubRoot\\Policies\\Microsoft\\Windows\\WindowsUpdate" "WUServer"
        $allowTelemetryPol = Get-RegValueSafe "$swSubRoot\\Policies\\Microsoft\\Windows\\DataCollection" "AllowTelemetry"
        $defDisableAS = Get-RegValueSafe "$swSubRoot\\Policies\\Microsoft\\Windows Defender" "DisableAntiSpyware"
        $defDisableRT = Get-RegValueSafe "$swSubRoot\\Policies\\Microsoft\\Windows Defender\\Real-Time Protection" "DisableRealtimeMonitoring"
        $mdmEnrolled = $false
        $mdmLabel = ""
        try {
          $enrPath = "$swSubRoot\\Microsoft\\Enrollments"
          if (Test-Path $enrPath) {
            foreach ($ek in @(Get-ChildItem -Path $enrPath -ErrorAction SilentlyContinue)) {
              $pv = Get-RegValueSafe $ek.PSPath "ProviderID"
              $upn = Get-RegValueSafe $ek.PSPath "UPN"
              $disc = Get-RegValueSafe $ek.PSPath "DiscoveryServiceFullURL"
              if ($pv -or $disc) {
                $mdmEnrolled = $true
                if ($upn -and "$upn" -match '@(.+)$') {
                  $mdmLabel = $Matches[1]
                } elseif ($pv -and "$pv" -notmatch '^MS DM Server$') {
                  $mdmLabel = [string]$pv
                } else {
                  $mdmLabel = "Intune/MDM"
                }
                break
              }
            }
          }
        } catch {}
        $enableLua = Get-RegValueSafe "$swSubRoot\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" "EnableLUA"
        $shVal = Get-RegValueSafe "$swSubRoot\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" "Shell"
        if ($shVal) { $winlogonShell = [string]$shVal }
        $uiVal = Get-RegValueSafe "$swSubRoot\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" "Userinit"
        if ($uiVal) { $winlogonUserinit = [string]$uiVal }

        $exVal = Get-RegValueSafe "$swSubRoot\\Classes\\.exe" ""
        if ($exVal) { $exeAssocVal = [string]$exVal }
        $exCmdVal = Get-RegValueSafe "$swSubRoot\\Classes\\exefile\\shell\\open\\command" ""
        if ($exCmdVal) { $exeOpenCmd = [string]$exCmdVal }

        $ifeoRoot = "$swSubRoot\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options"
        foreach ($bin in @('explorer.exe','taskmgr.exe','cmd.exe','regedit.exe','svchost.exe','userinit.exe','winlogon.exe','sethc.exe','utilman.exe','powershell.exe')) {
          $dbg = Get-RegValueSafe "$ifeoRoot\\$bin" "Debugger"
          if ($dbg -and ([string]$dbg).Trim().Length -gt 0) {
            [void]$ifeoHijacks.Add("$bin=$([string]$dbg)")
          }
        }

        $loadAppInit = Get-RegValueSafe "$swSubRoot\\Microsoft\\Windows NT\\CurrentVersion\\Windows" "LoadAppInit_DLLs"
        $aiVal = Get-RegValueSafe "$swSubRoot\\Microsoft\\Windows NT\\CurrentVersion\\Windows" "AppInit_DLLs"
        if ($aiVal) { $appInitDlls = ([string]$aiVal).Trim() }
      }

      $pendingXml = Test-Path "$drv\\Windows\\WinSxS\\pending.xml"

      @{
        sysMounted = [bool]$sysMounted
        swMounted = [bool]$swMounted
        samProbed = [bool]$samProbed
        mountError = ($mountErrList -join "; ")
        hiveFiles = @($hiveFiles.ToArray())
        osInfo = @{
          productName = $prodName
          displayVersion = $dispVer
          currentBuild = $curBuild
          ubr = $ubr
          editionId = $editionId
          activeControlSet = $activeCs
        }
        selectValid = [bool]$selectValid
        selectCurrent = $selectCurrent
        validControlSetCandidate = $validControlSetCandidate
        bootExecuteValid = [bool]$bootExecuteValid
        bootExecuteStr = $bootExecuteStr
        knownDllsValid = [bool]$knownDllsValid
        storahciStart = $storahciStart
        stornvmeStart = $stornvmeStart
        disabledBootDrivers = @($disabledBootDrivers.ToArray())
        crashDumpEnabled = $crashDumpEnabled
        tdrDelay = $tdrDelay
        safeBootOpt = $safeBootOpt
        pendingRenameCount = $pendingRenameCount
        disabledServices = @($disabledServices.ToArray())
        cbsRebootPending = [bool]$cbsRebootPending
        cbsInProgress = [bool]$cbsInProgress
        pendingXml = [bool]$pendingXml
        wuNoAutoUpdate = $wuNoAutoUpdate
        wuDisableAccess = $wuDisableAccess
        wuServer = if ($wuServerPol) { [string]$wuServerPol } else { "" }
        allowTelemetry = $allowTelemetryPol
        mdmEnrolled = [bool]$mdmEnrolled
        mdmLabel = $mdmLabel
        defDisableAS = $defDisableAS
        defDisableRT = $defDisableRT
        enableLua = $enableLua
        winlogonShell = $winlogonShell
        winlogonUserinit = $winlogonUserinit
        exeAssocVal = $exeAssocVal
        exeOpenCmd = $exeOpenCmd
        ifeoHijacks = @($ifeoHijacks.ToArray())
        loadAppInit = $loadAppInit
        appInitDlls = $appInitDlls
        unloadVerified = [bool]$unloadVerified
      } | ConvertTo-Json -Depth 4 -Compress
    } finally {
      if ($isOffline) {
        if ($sysMounted) {
          if (-not (Invoke-VerifiedHiveUnload $sysMountKey)) { $unloadVerified = $false }
        }
        if ($swMounted) {
          if (-not (Invoke-VerifiedHiveUnload $swMountKey)) { $unloadVerified = $false }
        }
        if (Test-RegPathSafe $samMountKey) {
          [void](Invoke-VerifiedHiveUnload $samMountKey)
        }
      }
    }
  `.trim();

  const res = await systemApi.runPowerShell(script, `OfflineHiveAudit:${safeDrive}`);
  const parsed = extractJsonBlock(res.output);

  if (!res.success || !parsed) {
    return {
      targetDrive: safeDrive,
      bootDrive: safeBoot,
      mode: isOfflineDrive ? 'offline_mount' : 'live_direct',
      isWinPE: ctx.isWinPE,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      durationMs: Date.now() - startedAt,
      osInfo: {
        productName: 'Windows',
        displayVersion: '',
        currentBuild: '',
        ubr: '',
        editionId: '',
        activeControlSet: 'ControlSet001'
      },
      mountSummary: {
        systemMounted: false,
        softwareMounted: false,
        samProbed: false,
        unloadVerified: true,
        mountError: res.error || '오프라인 하이브 마운트 프로브 응답 파싱 실패'
      },
      hiveFiles: [],
      checks: [
        {
          id: 'hive_mount_status',
          hive: 'ALL',
          labelKo: `${safeDrive} 레지스트리 하이브 마운트 진단 실패`,
          labelEn: `${safeDrive} Registry Hive Mount Failed`,
          keyPath: `${safeDrive}\\Windows\\System32\\config`,
          measuredKo: res.error || '프로브 응답을 읽을 수 없습니다 (관리자 권한 확인 필요)',
          measuredEn: res.error || 'Failed to parse hive audit response (Admin required)',
          status: 'failed'
        }
      ],
      findings: []
    };
  }

  const hiveFiles: HiveFileAuditInfo[] = Array.isArray(parsed.hiveFiles) ? parsed.hiveFiles : [];
  const osInfo = {
    productName: String(parsed.osInfo?.productName || 'Windows'),
    displayVersion: String(parsed.osInfo?.displayVersion || ''),
    currentBuild: String(parsed.osInfo?.currentBuild || ''),
    ubr: String(parsed.osInfo?.ubr || ''),
    editionId: String(parsed.osInfo?.editionId || ''),
    activeControlSet: String(parsed.osInfo?.activeControlSet || 'ControlSet001')
  };
  const sysMounted = Boolean(parsed.sysMounted);
  const swMounted = Boolean(parsed.swMounted);
  const samProbed = Boolean(parsed.samProbed);
  const mountError = parsed.mountError ? String(parsed.mountError).trim() : undefined;

  const checks: HiveCheckResult[] = [];
  const findings: HiveFinding[] = [];

  // 1. Mount Integrity Check & RegBack Fallback
  checks.push({
    id: 'hive_mount_status',
    hive: 'ALL',
    labelKo: isOfflineDrive ? `${safeDrive} 오프라인 하이브 마운트 · 언로드` : `${safeDrive} 실시간 OS 하이브 상태`,
    labelEn: isOfflineDrive ? `${safeDrive} Offline Hive Mount & Unload` : `${safeDrive} Live OS Registry Access`,
    keyPath: `${safeDrive}\\Windows\\System32\\config\\{SYSTEM,SOFTWARE}`,
    measuredKo: isOfflineDrive
      ? sysMounted && swMounted
        ? `SYSTEM · SOFTWARE 임시 마운트 및 안전 언로드 완료`
        : `일부 하이브 마운트 실패 (${mountError || '손상 또는 잠금 확인'})`
      : '실행 중 OS 잠금으로 HKLM 직접 조회 완료',
    measuredEn: isOfflineDrive
      ? sysMounted && swMounted
        ? 'SYSTEM & SOFTWARE mounted and cleanly unloaded'
        : `Partial mount failure (${mountError || 'check corruption/locks'})`
      : 'Live OS running: inspected HKLM directly',
    status: sysMounted && swMounted ? 'passed' : 'failed'
  });

  if (isOfflineDrive && (!sysMounted || !swMounted)) {
    const sysHiveInfo = hiveFiles.find((h) => h.name === 'SYSTEM');
    const swHiveInfo = hiveFiles.find((h) => h.name === 'SOFTWARE');
    const hasRegBackCandidate = Boolean(
      (!sysMounted && sysHiveInfo?.regBackExists) || (!swMounted && swHiveInfo?.regBackExists)
    );
    const failedHiveLabel = [!sysMounted ? 'SYSTEM' : '', !swMounted ? 'SOFTWARE' : ''].filter(Boolean).join(', ');
    findings.push({
      id: 'hive_corrupt_mount_failed',
      hive: !sysMounted ? 'SYSTEM' : 'SOFTWARE',
      severity: 'critical',
      titleKo: `${safeDrive} 오프라인 하이브(${failedHiveLabel}) 마운트에 실패했습니다 (파일 손상 또는 잠금 의심)`,
      titleEn: `Failed to mount offline ${failedHiveLabel} hive on ${safeDrive} (possible hive corruption)`,
      evidenceKo: mountError || `${safeDrive}\\Windows\\System32\\config\\${failedHiveLabel}`,
      evidenceEn: mountError || `${safeDrive}\\Windows\\System32\\config\\${failedHiveLabel}`,
      impactKo: '레지스트리 하이브 본체가 손상되면 Windows 부팅 및 핵심 키 복구가 불가능합니다.',
      impactEn: 'Corrupted hive files prevent OS boot and offline registry loading.',
      repairActionId: 'restoreHiveFromRegBack',
      repairLabelKo: hasRegBackCandidate ? 'RegBack 백업 하이브로 안전 복원' : 'RegBack 백업 하이브 확인 불가',
      repairLabelEn: hasRegBackCandidate ? 'Restore Hive from RegBack' : 'RegBack Not Available',
      offlineRepairable: hasRegBackCandidate
    });
  }

  // 1b. SYSTEM\Select & ControlSet Integrity
  const selectValid = Boolean(parsed.selectValid ?? true);
  if (sysMounted) {
    checks.push({
      id: 'hive_select_controlset',
      hive: 'SYSTEM',
      labelKo: 'SYSTEM\\Select 포인터 · 활성 ControlSet 구조 무결성',
      labelEn: 'SYSTEM\\Select & Active ControlSet Integrity',
      keyPath: `SYSTEM\\Select\\Current -> ${osInfo.activeControlSet}`,
      measuredKo: selectValid
        ? `정상 (Current=${parsed.selectCurrent ?? osInfo.activeControlSet})`
        : `Select 키 손상/불일치 (${parsed.selectCurrent ?? '누락'} -> ${osInfo.activeControlSet} 대체)`,
      measuredEn: selectValid
        ? `Valid (Current=${parsed.selectCurrent ?? osInfo.activeControlSet})`
        : `Select pointer damaged (${parsed.selectCurrent ?? 'Missing'})`,
      status: selectValid ? 'passed' : 'failed'
    });
    if (!selectValid) {
      findings.push({
        id: 'hive_select_corrupted',
        hive: 'SYSTEM',
        severity: 'critical',
        titleKo: `${safeDrive} SYSTEM\\Select 부팅 ControlSet 포인터 키가 손상되었습니다`,
        titleEn: `SYSTEM\\Select ControlSet pointer damaged in ${safeDrive} SYSTEM hive`,
        evidenceKo: `Select\\Current=${parsed.selectCurrent ?? 'Missing'}, 유효 후보=${parsed.validControlSetCandidate || 'ControlSet001'}`,
        evidenceEn: `Select\\Current=${parsed.selectCurrent ?? 'Missing'}, candidate=${parsed.validControlSetCandidate || 'ControlSet001'}`,
        impactKo: '부팅 시 로드할 드라이버·서비스 ControlSet을 찾지 못해 BAD_SYSTEM_CONFIG_INFO 블루스크린이 발생할 수 있습니다.',
        impactEn: 'Broken Select pointer causes BAD_SYSTEM_CONFIG_INFO (0x74) boot failures.',
        repairActionId: 'repairSystemSelect',
        repairLabelKo: 'SYSTEM\\Select 포인터 키 복구',
        repairLabelEn: 'Repair SYSTEM\\Select Pointer',
        offlineRepairable: true
      });
    }

    // 1c. Session Manager BootExecute & KnownDlls
    const bootExecOk = Boolean(parsed.bootExecuteValid ?? true);
    const knownDllsOk = Boolean(parsed.knownDllsValid ?? true);
    checks.push({
      id: 'hive_session_manager',
      hive: 'SYSTEM',
      labelKo: 'Session Manager BootExecute · KnownDlls 무결성',
      labelEn: 'Session Manager BootExecute & KnownDlls',
      keyPath: `${osInfo.activeControlSet}\\Control\\Session Manager`,
      measuredKo:
        bootExecOk && knownDllsOk
          ? 'BootExecute · KnownDlls 정상'
          : !bootExecOk
          ? `BootExecute 누락/변조 (${parsed.bootExecuteStr || '비어 있음'})`
          : 'KnownDlls 서브키 누락',
      measuredEn:
        bootExecOk && knownDllsOk
          ? 'BootExecute & KnownDlls valid'
          : !bootExecOk
          ? `BootExecute missing/invalid`
          : 'KnownDlls subkey missing',
      status: bootExecOk && knownDllsOk ? 'passed' : 'warning'
    });
    if (!bootExecOk) {
      findings.push({
        id: 'hive_bootexecute_corrupt',
        hive: 'SYSTEM',
        severity: 'warning',
        titleKo: `${safeDrive} Session Manager\\BootExecute 값이 손상되었거나 비어 있습니다`,
        titleEn: `Session Manager\\BootExecute value missing or corrupted on ${safeDrive}`,
        evidenceKo: `BootExecute="${parsed.bootExecuteStr || '(Empty)'}"`,
        evidenceEn: `BootExecute="${parsed.bootExecuteStr || '(Empty)'}"`,
        impactKo: '부팅 초기 파일 시스템 자동 무결성 검사(autocheck autochk *)가 건너뛰어집니다.',
        impactEn: 'Skips early boot filesystem integrity verification (autocheck).',
        repairActionId: 'repairBootExecute',
        repairLabelKo: 'BootExecute 기본값 복원',
        repairLabelEn: 'Restore Default BootExecute',
        offlineRepairable: true
      });
    }
  }

  // 2. Boot Storage Drivers
  const disabledBootDrivers: string[] = Array.isArray(parsed.disabledBootDrivers) ? parsed.disabledBootDrivers : [];
  const ahciStr = parsed.storahciStart !== null && parsed.storahciStart !== undefined ? String(parsed.storahciStart) : 'N/A';
  const nvmeStr = parsed.stornvmeStart !== null && parsed.stornvmeStart !== undefined ? String(parsed.stornvmeStart) : 'N/A';
  checks.push({
    id: 'hive_boot_storage',
    hive: 'SYSTEM',
    labelKo: '부팅 저장소 드라이버 Start 값 (storahci · stornvme)',
    labelEn: 'Boot Storage Drivers (storahci · stornvme)',
    keyPath: `${osInfo.activeControlSet}\\Services\\{storahci,stornvme}\\Start`,
    measuredKo:
      disabledBootDrivers.length > 0
        ? `비활성(Start=4) 감지: ${disabledBootDrivers.join(', ')}`
        : `storahci=${ahciStr}, stornvme=${nvmeStr}`,
    measuredEn:
      disabledBootDrivers.length > 0
        ? `Disabled(4): ${disabledBootDrivers.join(', ')}`
        : `storahci=${ahciStr}, stornvme=${nvmeStr}`,
    status: disabledBootDrivers.length > 0 ? 'failed' : 'passed'
  });
  if (disabledBootDrivers.length > 0) {
    findings.push({
      id: 'hive_boot_storage_disabled',
      hive: 'SYSTEM',
      severity: 'critical',
      titleKo: `${safeDrive} 부팅 저장소 드라이버(${disabledBootDrivers.join(', ')})가 비활성화되어 부팅 불능(0x0000007B) 위험이 있습니다`,
      titleEn: `Boot storage controller (${disabledBootDrivers.join(', ')}) disabled on ${safeDrive} (0x7B risk)`,
      evidenceKo: `${osInfo.activeControlSet}\\Services\\${disabledBootDrivers.join(', ')}`,
      evidenceEn: `${osInfo.activeControlSet}\\Services\\${disabledBootDrivers.join(', ')}`,
      impactKo: 'AHCI/NVMe 부팅 드라이버 Start 값이 4(Disabled)이면 Windows가 시동 볼륨을 찾지 못해 블루스크린이 발생합니다.',
      impactEn: 'Disabled boot storage controllers trigger INACCESSIBLE_BOOT_DEVICE (0x0000007B) BSODs.',
      repairActionId: 'fixBootStorageDrivers',
      repairLabelKo: '부팅 저장소 드라이버 Start=0 복구',
      repairLabelEn: 'Restore Boot Storage Drivers (Start=0)',
      offlineRepairable: true
    });
  }

  // 3. CrashControl Minidump
  const crashVal = parsed.crashDumpEnabled !== null && parsed.crashDumpEnabled !== undefined ? Number(parsed.crashDumpEnabled) : null;
  checks.push({
    id: 'hive_crashcontrol',
    hive: 'SYSTEM',
    labelKo: 'BSOD CrashControl 미니덤프 기록 정책',
    labelEn: 'BSOD CrashControl Minidump Policy',
    keyPath: `${osInfo.activeControlSet}\\Control\\CrashControl\\CrashDumpEnabled`,
    measuredKo: crashVal === null ? '설정 없음 (미구성)' : crashVal === 0 ? '비활성 (0)' : `활성 (모드 ${crashVal})`,
    measuredEn: crashVal === null ? 'Not configured' : crashVal === 0 ? 'Disabled (0)' : `Enabled (mode ${crashVal})`,
    status: crashVal === 0 || crashVal === null ? 'warning' : 'passed'
  });
  if (crashVal === 0 || crashVal === null) {
    findings.push({
      id: 'hive_crashcontrol_disabled',
      hive: 'SYSTEM',
      severity: 'warning',
      titleKo: `${safeDrive} SYSTEM 하이브의 BSOD 미니덤프 기록이 꺼져 있습니다`,
      titleEn: `BSOD minidump logging disabled in SYSTEM hive on ${safeDrive}`,
      evidenceKo: `${osInfo.activeControlSet}\\Control\\CrashControl\\CrashDumpEnabled = ${crashVal ?? 'Unset'}`,
      evidenceEn: `${osInfo.activeControlSet}\\Control\\CrashControl\\CrashDumpEnabled = ${crashVal ?? 'Unset'}`,
      impactKo: '블루스크린 발생 시 원인 분석용 .dmp 파일이 기록되지 않습니다.',
      impactEn: 'Crash .dmp dumps will not be created on BSOD.',
      repairActionId: 'enableMinidump',
      repairLabelKo: '미니덤프 기록(CrashDumpEnabled=3) 활성화',
      repairLabelEn: 'Enable Minidump Logging',
      offlineRepairable: true
    });
  }

  // 4. SafeBoot Lock
  const safeBootForced = parsed.safeBootOpt !== null && parsed.safeBootOpt !== undefined && Number(parsed.safeBootOpt) > 0;
  checks.push({
    id: 'hive_safeboot',
    hive: 'SYSTEM',
    labelKo: '안전 모드(SafeBoot) 강제 부팅 잠금',
    labelEn: 'Forced SafeBoot Boot Lock',
    keyPath: `${osInfo.activeControlSet}\\Control\\SafeBoot\\Option`,
    measuredKo: safeBootForced ? `강제 활성화됨 (OptionValue=${parsed.safeBootOpt})` : '없음 (정상 부팅)',
    measuredEn: safeBootForced ? `Locked (${parsed.safeBootOpt})` : 'None (Normal boot)',
    status: safeBootForced ? 'failed' : 'passed'
  });
  if (safeBootForced) {
    findings.push({
      id: 'hive_safeboot_locked',
      hive: 'SYSTEM',
      severity: 'critical',
      titleKo: `${safeDrive} SYSTEM 하이브에 안전 모드(SafeBoot) 강제 부팅 키가 남아 있습니다`,
      titleEn: `Stale SafeBoot forced boot key in SYSTEM hive on ${safeDrive}`,
      evidenceKo: `${osInfo.activeControlSet}\\Control\\SafeBoot\\Option\\OptionValue = ${parsed.safeBootOpt}`,
      evidenceEn: `${osInfo.activeControlSet}\\Control\\SafeBoot\\Option\\OptionValue = ${parsed.safeBootOpt}`,
      impactKo: '정상 Windows로 부팅되지 않고 매번 안전 모드로만 진입합니다.',
      impactEn: 'Forces OS to keep booting into Safe Mode instead of normal Windows.',
      repairActionId: 'fixSafeBootLock',
      repairLabelKo: 'SafeBoot 강제 키 해제',
      repairLabelEn: 'Clear SafeBoot Lock',
      offlineRepairable: true
    });
  }

  // 5. Disabled Core OS Services (Start = 4)
  const disabledSvcs: string[] = Array.isArray(parsed.disabledServices) ? parsed.disabledServices : [];
  checks.push({
    id: 'hive_disabled_services',
    hive: 'SYSTEM',
    labelKo: '핵심 OS 서비스 13종 비활성(Start=4) 여부',
    labelEn: 'Core OS Services Start Type (13 services)',
    keyPath: `${osInfo.activeControlSet}\\Services\\{wuauserv,BITS,WinDefend,...}`,
    measuredKo: disabledSvcs.length > 0 ? `${disabledSvcs.length}개 비활성: ${disabledSvcs.join(', ')}` : '13종 모두 정상 시작 유형',
    measuredEn: disabledSvcs.length > 0 ? `${disabledSvcs.length} disabled: ${disabledSvcs.join(', ')}` : 'All 13 enabled',
    status: disabledSvcs.length > 0 ? 'failed' : 'passed'
  });
  if (disabledSvcs.length > 0) {
    findings.push({
      id: 'hive_disabled_core_svc',
      hive: 'SYSTEM',
      severity: 'critical',
      titleKo: `${safeDrive} 핵심 Windows 서비스(${disabledSvcs.join(', ')})가 Start=4(비활성)로 잠겨 있습니다`,
      titleEn: `Core Windows services disabled (Start=4) on ${safeDrive}: ${disabledSvcs.join(', ')}`,
      evidenceKo: `${osInfo.activeControlSet}\\Services\\{${disabledSvcs.join(',')}}\\Start = 4`,
      evidenceEn: `${osInfo.activeControlSet}\\Services\\{${disabledSvcs.join(',')}}\\Start = 4`,
      impactKo: '업데이트·네트워크·보안·오디오 등 필수 시스템 기능이 부팅 후에도 동작하지 않습니다.',
      impactEn: 'Essential Windows subsystems remain dead after OS boot.',
      repairActionId: 'enableDisabledCoreServices',
      repairLabelKo: '비활성 핵심 서비스 시작 유형 복원',
      repairLabelEn: 'Restore Core Services Start Type',
      offlineRepairable: true
    });
  }

  // 6. Pending Servicing / pending.xml
  const pendingXml = Boolean(parsed.pendingXml);
  const cbsPending = Boolean(parsed.cbsRebootPending || parsed.cbsInProgress);
  const pfroCount = Number(parsed.pendingRenameCount || 0);
  checks.push({
    id: 'hive_cbs_pending',
    hive: 'SOFTWARE',
    labelKo: 'CBS 업데이트 보류 · pending.xml · 파일 이름 변경 대기열',
    labelEn: 'CBS RebootPending · pending.xml · SessionManager',
    keyPath: 'Component Based Servicing\\RebootPending & WinSxS\\pending.xml',
    measuredKo: pendingXml
      ? 'pending.xml 잠금 + CBS 보류'
      : cbsPending
      ? `CBS 재부팅 대기 (파일 대기 ${pfroCount}건)`
      : pfroCount > 0
      ? `파일 이름 변경 대기 ${pfroCount}건`
      : '보류 잠금 없음',
    measuredEn: pendingXml
      ? 'pending.xml lock + CBS pending'
      : cbsPending
      ? `CBS RebootPending (${pfroCount} rename ops)`
      : pfroCount > 0
      ? `${pfroCount} pending file rename ops`
      : 'No servicing lock',
    status: pendingXml ? 'failed' : cbsPending ? 'warning' : 'passed'
  });
  if (pendingXml) {
    findings.push({
      id: 'hive_pending_xml_lock',
      hive: 'SOFTWARE',
      severity: 'critical',
      titleKo: `${safeDrive} WinSxS\\pending.xml 업데이트 잠금이 부팅을 방해하고 있습니다`,
      titleEn: `WinSxS\\pending.xml update lock present on ${safeDrive}`,
      evidenceKo: `${safeDrive}\\Windows\\WinSxS\\pending.xml + CBS RebootPending=${cbsPending}`,
      evidenceEn: `${safeDrive}\\Windows\\WinSxS\\pending.xml + CBS RebootPending=${cbsPending}`,
      impactKo: '업데이트 구성 실패 롤백 루프의 주요 원인입니다.',
      impactEn: 'Causes infinite boot rollback loops during Windows Update servicing.',
      repairActionId: 'deletePendingXml',
      repairLabelKo: 'pending.xml 잠금 파일 제거',
      repairLabelEn: 'Remove pending.xml Lock',
      offlineRepairable: true
    });
  }

  // 7. Winlogon Shell & Userinit Integrity (catches both hijacked AND missing/deleted keys)
  const rawShell = String(parsed.winlogonShell || '').trim();
  const rawUserinit = String(parsed.winlogonUserinit || '').trim();
  const shellBad = swMounted && (!rawShell || !rawShell.toLowerCase().includes('explorer.exe'));
  const userinitBad = swMounted && (!rawUserinit || !rawUserinit.toLowerCase().includes('userinit.exe'));
  checks.push({
    id: 'hive_winlogon_shell',
    hive: 'SOFTWARE',
    labelKo: 'Winlogon 셸 · Userinit 로그온 무결성',
    labelEn: 'Winlogon Shell & Userinit Integrity',
    keyPath: 'Microsoft\\Windows NT\\CurrentVersion\\Winlogon',
    measuredKo: !swMounted
      ? 'SOFTWARE 하이브 미마운트 (점검 불가)'
      : shellBad || userinitBad
      ? `변조/누락 감지 (Shell=${rawShell || '누락'}, Userinit=${rawUserinit || '누락'})`
      : `정상 (${rawShell})`,
    measuredEn: !swMounted
      ? 'SOFTWARE hive not mounted'
      : shellBad || userinitBad
      ? `Corrupted/Missing (Shell=${rawShell || 'Missing'})`
      : `Valid (${rawShell})`,
    status: !swMounted ? 'warning' : shellBad || userinitBad ? 'failed' : 'passed'
  });
  if (shellBad || userinitBad) {
    findings.push({
      id: 'hive_winlogon_hijack',
      hive: 'SOFTWARE',
      severity: 'critical',
      titleKo: `${safeDrive} Winlogon 셸/Userinit 키가 손상되었거나 기본값에서 변조되었습니다`,
      titleEn: `Winlogon Shell/Userinit missing or tampered in SOFTWARE hive on ${safeDrive}`,
      evidenceKo: `Shell="${rawShell || 'Missing'}", Userinit="${rawUserinit || 'Missing'}"`,
      evidenceEn: `Shell="${rawShell || 'Missing'}", Userinit="${rawUserinit || 'Missing'}"`,
      impactKo: '로그인 직후 바탕화면이 뜨지 않는 검은 화면(블랙스크린)의 원인입니다.',
      impactEn: 'Causes black screen after Windows logon with no Explorer desktop.',
      repairActionId: 'fixWinlogonShell',
      repairLabelKo: 'Winlogon 기본값(explorer.exe) 복원',
      repairLabelEn: 'Restore Default Winlogon Shell',
      offlineRepairable: true
    });
  }

  // 7b. .exe Class Association & IFEO Debugger Hijacks & AppInit_DLLs
  if (swMounted) {
    const exeAssocVal = String(parsed.exeAssocVal || '').trim();
    const exeOpenCmd = String(parsed.exeOpenCmd || '').trim();
    const exeAssocBad =
      exeAssocVal.toLowerCase() !== 'exefile' || !exeOpenCmd.includes('%1');
    const ifeoHijacks: string[] = Array.isArray(parsed.ifeoHijacks) ? parsed.ifeoHijacks : [];

    checks.push({
      id: 'hive_exe_assoc',
      hive: 'SOFTWARE',
      labelKo: '실행 파일(.exe) 레지스트리 연결 · IFEO 디버거 변조',
      labelEn: '.exe Class Association & IFEO Debugger Hijacks',
      keyPath: 'Classes\\.exe & Image File Execution Options',
      measuredKo:
        exeAssocBad || ifeoHijacks.length > 0
          ? [
              exeAssocBad ? `.exe 연결 손상(${exeAssocVal || '누락'})` : '',
              ifeoHijacks.length > 0 ? `IFEO 하이재킹 ${ifeoHijacks.length}건` : ''
            ]
              .filter(Boolean)
              .join(' · ')
          : '.exe 연결 정상 · IFEO 변조 없음',
      measuredEn:
        exeAssocBad || ifeoHijacks.length > 0
          ? [
              exeAssocBad ? `.exe assoc broken (${exeAssocVal || 'missing'})` : '',
              ifeoHijacks.length > 0 ? `${ifeoHijacks.length} IFEO hijack(s)` : ''
            ]
              .filter(Boolean)
              .join(' · ')
          : '.exe assoc valid · No IFEO hijacks',
      status: exeAssocBad || ifeoHijacks.length > 0 ? 'failed' : 'passed'
    });

    if (exeAssocBad) {
      findings.push({
        id: 'hive_exe_assoc_broken',
        hive: 'SOFTWARE',
        severity: 'critical',
        titleKo: `${safeDrive} .exe 실행 파일 연결 레지스트리 키가 손상되었습니다`,
        titleEn: `Corrupted .exe executable file association key in SOFTWARE hive on ${safeDrive}`,
        evidenceKo: `Classes\\.exe="${exeAssocVal || 'Missing'}", exefile\\open\\command="${exeOpenCmd || 'Missing'}"`,
        evidenceEn: `Classes\\.exe="${exeAssocVal || 'Missing'}", command="${exeOpenCmd || 'Missing'}"`,
        impactKo: '부팅 후 모든 .exe 프로그램과 제어판 도구를 실행할 수 없게 됩니다.',
        impactEn: 'Prevents launching any .exe programs inside Windows.',
        repairActionId: 'repairExeAssoc',
        repairLabelKo: '.exe 실행 연결 키 복구',
        repairLabelEn: 'Repair .exe Association Key',
        offlineRepairable: true
      });
    }

    if (ifeoHijacks.length > 0) {
      findings.push({
        id: 'hive_ifeo_debugger_hijack',
        hive: 'SOFTWARE',
        severity: 'critical',
        titleKo: `${safeDrive} Image File Execution Options(IFEO) 디버거 하이재킹이 감지되었습니다`,
        titleEn: `IFEO Debugger hijack detected on system binaries in ${safeDrive}`,
        evidenceKo: ifeoHijacks.join(', '),
        evidenceEn: ifeoHijacks.join(', '),
        impactKo: 'explorer.exe·cmd.exe·taskmgr.exe 등 핵심 시스템 실행 파일이 차단되거나 변조 실행됩니다.',
        impactEn: 'Redirects or blocks critical OS binaries via IFEO Debugger entries.',
        repairActionId: 'clearIfeoHijacks',
        repairLabelKo: 'IFEO 디버거 하이재킹 키 제거',
        repairLabelEn: 'Remove IFEO Hijack Keys',
        offlineRepairable: true
      });
    }

    const appInitActive = Number(parsed.loadAppInit || 0) === 1 || String(parsed.appInitDlls || '').trim().length > 0;
    if (appInitActive) {
      findings.push({
        id: 'hive_appinit_dlls_active',
        hive: 'SOFTWARE',
        severity: 'warning',
        titleKo: `${safeDrive} AppInit_DLLs 전역 DLL 주입 키가 활성화되어 있습니다`,
        titleEn: `AppInit_DLLs injection key enabled in SOFTWARE hive on ${safeDrive}`,
        evidenceKo: `LoadAppInit_DLLs=${parsed.loadAppInit ?? 0}, AppInit_DLLs="${parsed.appInitDlls || ''}"`,
        evidenceEn: `LoadAppInit_DLLs=${parsed.loadAppInit ?? 0}, AppInit_DLLs="${parsed.appInitDlls || ''}"`,
        impactKo: '손상되었거나 호환되지 않는 DLL이 모든 프로세스에 주입되어 로그인 직후 크래시를 유발할 수 있습니다.',
        impactEn: 'Injects configured DLLs into every Windows GUI process, causing crashes.',
        repairActionId: 'clearAppInitDlls',
        repairLabelKo: 'AppInit_DLLs 주입 키 초기화',
        repairLabelEn: 'Clear AppInit_DLLs Keys',
        offlineRepairable: true
      });
    }
  }

  // 8. WU, Defender, UAC Policies
  const wuBlocked =
    Number(parsed.wuNoAutoUpdate || 0) === 1 ||
    Number(parsed.wuDisableAccess || 0) === 1 ||
    Boolean(parsed.wuServer && String(parsed.wuServer).trim());
  const defBlocked = Number(parsed.defDisableAS || 0) === 1 || Number(parsed.defDisableRT || 0) === 1;
  const telemetryRestricted =
    parsed.allowTelemetry !== null && parsed.allowTelemetry !== undefined && Number(parsed.allowTelemetry) === 0;
  const isMdmOrPolicyManaged = Boolean(parsed.mdmEnrolled || (parsed.wuServer && String(parsed.wuServer).trim()));
  const managementLabel = parsed.mdmLabel
    ? String(parsed.mdmLabel)
    : parsed.wuServer
    ? `WSUS (${String(parsed.wuServer).trim()})`
    : undefined;
  const uacDisabled = parsed.enableLua !== null && parsed.enableLua !== undefined && Number(parsed.enableLua) === 0;
  checks.push({
    id: 'hive_policies',
    hive: 'SOFTWARE',
    labelKo: 'Windows Update · Defender · UAC 정책 잠금',
    labelEn: 'WU · Defender · UAC Registry Policies',
    keyPath: 'Policies\\Microsoft\\Windows\\{WindowsUpdate,Defender,System}',
    measuredKo:
      wuBlocked || defBlocked || uacDisabled || isMdmOrPolicyManaged
        ? [
            isMdmOrPolicyManaged ? `조직 관리(${managementLabel || 'MDM'})` : '',
            wuBlocked ? 'WU 차단' : '',
            defBlocked ? 'Defender 비활성' : '',
            uacDisabled ? 'UAC(EnableLUA=0)' : ''
          ]
            .filter(Boolean)
            .join(' · ')
        : '정상 (차단 정책 없음)',
    measuredEn:
      wuBlocked || defBlocked || uacDisabled || isMdmOrPolicyManaged
        ? [
            isMdmOrPolicyManaged ? `Managed(${managementLabel || 'MDM'})` : '',
            wuBlocked ? 'WU Blocked' : '',
            defBlocked ? 'Defender Off' : '',
            uacDisabled ? 'UAC Off' : ''
          ]
            .filter(Boolean)
            .join(' · ')
        : 'Clean (No policy blocks)',
    status: wuBlocked || defBlocked || uacDisabled ? 'warning' : 'passed'
  });
  if (wuBlocked) {
    findings.push({
      id: 'hive_wu_policy_block',
      hive: 'SOFTWARE',
      severity: isMdmOrPolicyManaged ? 'info' : 'warning',
      titleKo: isMdmOrPolicyManaged
        ? `${safeDrive} 조직 정책(${managementLabel || 'MDM/WSUS'})에 의해 Windows 업데이트가 관리 중입니다`
        : `${safeDrive} 레지스트리에 Windows 업데이트 차단 정책이 설정되어 있습니다`,
      titleEn: isMdmOrPolicyManaged
        ? `Windows Update managed by org policy (${managementLabel || 'MDM/WSUS'}) on ${safeDrive}`
        : `Windows Update policy block detected in SOFTWARE hive on ${safeDrive}`,
      evidenceKo: `NoAutoUpdate=${parsed.wuNoAutoUpdate ?? 0}, DisableWindowsUpdateAccess=${parsed.wuDisableAccess ?? 0}${parsed.wuServer ? `, WUServer=${parsed.wuServer}` : ''}`,
      evidenceEn: `NoAutoUpdate=${parsed.wuNoAutoUpdate ?? 0}, DisableWindowsUpdateAccess=${parsed.wuDisableAccess ?? 0}${parsed.wuServer ? `, WUServer=${parsed.wuServer}` : ''}`,
      impactKo: isMdmOrPolicyManaged
        ? '기업/학교 Intune 또는 WSUS 중앙 관리 설정일 수 있으므로 임의 삭제 전 관리 정책 여부를 확인하세요.'
        : '자동 업데이트 및 기능 패치 수신이 차단됩니다.',
      impactEn: isMdmOrPolicyManaged
        ? 'May be intentionally controlled by Intune/WSUS; verify before clearing.'
        : 'Blocks Windows Update checks and security updates.',
      repairActionId: 'fixWUPolicies',
      repairLabelKo: '업데이트 차단 정책 제거',
      repairLabelEn: 'Clear WU Policy Blocks',
      offlineRepairable: true
    });
  }
  if (defBlocked) {
    findings.push({
      id: 'hive_defender_policy_block',
      hive: 'SOFTWARE',
      severity: isMdmOrPolicyManaged ? 'info' : 'warning',
      titleKo: isMdmOrPolicyManaged
        ? `${safeDrive} 조직 정책(${managementLabel || 'MDM'}) 환경에서 Defender 정책 비활성이 감지되었습니다`
        : `${safeDrive} Microsoft Defender 실시간 보호가 레지스트리 정책으로 꺼져 있습니다`,
      titleEn: isMdmOrPolicyManaged
        ? `Defender policy override detected on managed OS (${managementLabel || 'MDM'}) on ${safeDrive}`
        : `Microsoft Defender disabled via SOFTWARE hive policy on ${safeDrive}`,
      evidenceKo: `DisableAntiSpyware=${parsed.defDisableAS ?? 0}, DisableRealtimeMonitoring=${parsed.defDisableRT ?? 0}`,
      evidenceEn: `DisableAntiSpyware=${parsed.defDisableAS ?? 0}, DisableRealtimeMonitoring=${parsed.defDisableRT ?? 0}`,
      impactKo: isMdmOrPolicyManaged
        ? '타사 기업 백신(EDR) 또는 MDM 보안 정책과 연동 중일 수 있으므로 변경 전 확인하세요.'
        : '실시간 악성코드 방어가 중단된 상태입니다.',
      impactEn: isMdmOrPolicyManaged
        ? 'May be managed alongside enterprise AV/EDR; verify before overriding.'
        : 'Leaves offline Windows OS unprotected against malware on boot.',
      repairActionId: 'fixDefender',
      repairLabelKo: 'Defender 비활성 정책 복구',
      repairLabelEn: 'Restore Defender Policy',
      offlineRepairable: true
    });
  }
  if (uacDisabled) {
    findings.push({
      id: 'hive_uac_disabled',
      hive: 'SOFTWARE',
      severity: 'warning',
      titleKo: `${safeDrive} 사용자 계정 컨트롤(EnableLUA=0)이 비활성화되어 있습니다`,
      titleEn: `UAC (EnableLUA=0) disabled in SOFTWARE hive on ${safeDrive}`,
      evidenceKo: 'Policies\\System\\EnableLUA = 0',
      evidenceEn: 'Policies\\System\\EnableLUA = 0',
      impactKo: 'UWP 앱 및 시스템 보안 권한 승격이 오동작할 수 있습니다.',
      impactEn: 'Breaks UWP apps and Windows privilege elevation boundaries.',
      repairActionId: 'enableOfflineUac',
      repairLabelKo: 'UAC(EnableLUA=1) 복원',
      repairLabelEn: 'Re-enable UAC (EnableLUA=1)',
      offlineRepairable: true
    });
  }

  // 9. TdrDelay
  const tdrVal = parsed.tdrDelay !== null && parsed.tdrDelay !== undefined ? Number(parsed.tdrDelay) : null;
  checks.push({
    id: 'hive_tdr_delay',
    hive: 'SYSTEM',
    labelKo: 'GPU 드라이버 응답 타임아웃 (TdrDelay)',
    labelEn: 'GPU Display Driver TdrDelay',
    keyPath: `${osInfo.activeControlSet}\\Control\\GraphicsDrivers\\TdrDelay`,
    measuredKo: tdrVal !== null ? `${tdrVal}초 설정됨` : '기본값 (2초)',
    measuredEn: tdrVal !== null ? `${tdrVal}s configured` : 'Default (2s)',
    status: 'passed'
  });

  return {
    targetDrive: safeDrive,
    bootDrive: safeBoot,
    mode: isOfflineDrive ? 'offline_mount' : 'live_direct',
    isWinPE: ctx.isWinPE,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    durationMs: Date.now() - startedAt,
    osInfo,
    mountSummary: {
      systemMounted: sysMounted,
      softwareMounted: swMounted,
      samProbed,
      unloadVerified: Boolean(parsed.unloadVerified ?? true),
      mountError
    },
    hiveFiles,
    checks,
    findings,
    policyContext: {
      isMdmOrPolicyManaged,
      managementLabel,
      wuManaged: wuBlocked && isMdmOrPolicyManaged,
      defenderManaged: defBlocked && isMdmOrPolicyManaged,
      telemetryRestricted
    }
  };
};

export interface OfflineHiveRepairScriptSpec {
  actionId: string;
  titleKo: string;
  titleEn: string;
  cmd: string;
}

const wrapOfflineHiveMountPS = (
  hiveFile: 'SYSTEM' | 'SOFTWARE',
  targetDrive: string,
  mountVar: string,
  innerBody: string
): string => {
  const drv = normalizeDrive(targetDrive);
  const randKey = `AhBiFix_${hiveFile}_${Math.floor(1000 + Math.random() * 8999)}`;
  return `
$ErrorActionPreference = "SilentlyContinue"
$drv = "${drv}"
$hivePath = "$drv\\Windows\\System32\\config\\${hiveFile}"
if (-not (Test-Path $hivePath)) { throw "Offline ${hiveFile} hive not found at $hivePath" }
${OFFLINE_HIVE_READER_PS_HELPERS}
Invoke-OrphanHiveCleanup
$${mountVar} = "${randKey}"
$loaded = $false
try {
  $loadOut = (& reg.exe load "HKLM\\$${mountVar}" "$hivePath" 2>&1 | Out-String).Trim()
  if ($LASTEXITCODE -ne 0) { throw "Failed to load ${hiveFile} hive ($drv): $loadOut" }
  $loaded = $true
${innerBody}
} finally {
  if ($loaded) {
    [void](Invoke-VerifiedHiveUnload $${mountVar})
  }
}
`.trim();
};

export interface HiveBackupResult {
  ok: boolean;
  backupPath?: string;
  messageKo: string;
  messageEn: string;
}

export const backupOfflineHives = async (
  targetDrive: string,
  isOfflineDrive: boolean,
  isLiveRuntime: boolean
): Promise<HiveBackupResult> => {
  const drv = normalizeDrive(targetDrive);
  if (!isLiveRuntime) {
    const simDir = `${drv}\\Windows\\System32\\config\\AhBiBackup_Preview`;
    return {
      ok: true,
      backupPath: simDir,
      messageKo: `미리보기: ${simDir} 경로에 SYSTEM · SOFTWARE 하이브 스냅샷 백업을 생성했습니다.`,
      messageEn: `Preview: Simulated SYSTEM & SOFTWARE hive backup at ${simDir}.`
    };
  }

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const backupDir = `${drv}\\Windows\\System32\\config\\AhBiBackup_${stamp}`;
  const script = isOfflineDrive
    ? `
$ErrorActionPreference = "Stop"
$cfgDir = "${drv}\\Windows\\System32\\config"
$bakDir = "${backupDir}"
if (-not (Test-Path $cfgDir)) { throw "Config directory not found: $cfgDir" }
New-Item -Path $bakDir -ItemType Directory -Force | Out-Null
$copied = 0
foreach ($f in @('SYSTEM','SYSTEM.LOG1','SYSTEM.LOG2','SOFTWARE','SOFTWARE.LOG1','SOFTWARE.LOG2','SAM')) {
  $src = Join-Path $cfgDir $f
  if (Test-Path $src) {
    Copy-Item -Path $src -Destination (Join-Path $bakDir $f) -Force
    $copied++
  }
}
if ($copied -eq 0) { throw "No hive files copied from $cfgDir" }
Write-Output "BACKUP_OK=$bakDir ($copied files)"
`.trim()
    : `
$ErrorActionPreference = "Stop"
$bakDir = "${backupDir}"
New-Item -Path $bakDir -ItemType Directory -Force | Out-Null
& reg.exe save "HKLM\\SYSTEM" (Join-Path $bakDir "SYSTEM") /y 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Failed to save live HKLM\\SYSTEM" }
& reg.exe save "HKLM\\SOFTWARE" (Join-Path $bakDir "SOFTWARE") /y 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Failed to save live HKLM\\SOFTWARE" }
Write-Output "BACKUP_OK=$bakDir"
`.trim();

  const res = await systemApi.runPowerShell(script, `BackupHives:${drv}`);
  if (res.success && (res.output || '').includes('BACKUP_OK=')) {
    return {
      ok: true,
      backupPath: backupDir,
      messageKo: `안전 백업 생성 완료: ${backupDir}`,
      messageEn: `Hive safety backup created: ${backupDir}`
    };
  }
  return {
    ok: false,
    messageKo: res.error || '하이브 안전 백업 생성 실패 (관리자 권한 확인)',
    messageEn: res.error || 'Failed to create hive safety backup (check Admin)'
  };
};

export const buildOfflineHiveRepairSpec = (
  actionId: HiveFinding['repairActionId'],
  targetDrive: string,
  isOfflineDrive: boolean
): OfflineHiveRepairScriptSpec => {
  const drv = normalizeDrive(targetDrive);

  if (actionId === 'fixBootStorageDrivers') {
    const inner = `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current
  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }
  foreach ($s in @('storahci','stornvme')) {
    $sp = "HKLM:\\$mKey\\$cs\\Services\\$s"
    if (Test-Path $sp) { Set-ItemProperty -Path $sp -Name "Start" -Value 0 -Type DWord -Force }
  }
  Write-Output "Restored storahci/stornvme Start=0 in $cs on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} 부팅 저장소 드라이버 Start=0 복구`,
      titleEn: `Restore Boot Storage Drivers on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SYSTEM', drv, 'mKey', inner)
        : `reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\storahci" /v "Start" /t REG_DWORD /d 0 /f\nreg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\stornvme" /v "Start" /t REG_DWORD /d 0 /f`
    };
  }

  if (actionId === 'fixSafeBootLock') {
    const inner = `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current
  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }
  $sb = "HKLM:\\$mKey\\$cs\\Control\\SafeBoot\\Option"
  if (Test-Path $sb) { Remove-Item -Path $sb -Recurse -Force }
  Write-Output "Cleared forced SafeBoot option in $cs on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} SafeBoot 강제 부팅 잠금 해제`,
      titleEn: `Clear Forced SafeBoot on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SYSTEM', drv, 'mKey', inner)
        : `bcdedit /deletevalue {current} safeboot 2>$null | Out-Null\nRemove-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\SafeBoot\\Option" -Recurse -Force -ErrorAction SilentlyContinue`
    };
  }

  if (actionId === 'enableDisabledCoreServices') {
    const inner = `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current
  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }
  $manualSvcs = @('wuauserv','BITS','TrustedInstaller')
  $autoSvcs = @('CryptSvc','EventLog','WinDefend','mpssvc','Dhcp','Dnscache','NlaSvc','Audiosrv','Spooler','WSearch')
  foreach ($s in $manualSvcs) {
    $sp = "HKLM:\\$mKey\\$cs\\Services\\$s"
    if (Test-Path $sp) {
      $curStart = (Get-ItemProperty $sp -Name Start -ErrorAction SilentlyContinue).Start
      if ($curStart -eq 4) { Set-ItemProperty -Path $sp -Name "Start" -Value 3 -Type DWord -Force }
    }
  }
  foreach ($s in $autoSvcs) {
    $sp = "HKLM:\\$mKey\\$cs\\Services\\$s"
    if (Test-Path $sp) {
      $curStart = (Get-ItemProperty $sp -Name Start -ErrorAction SilentlyContinue).Start
      if ($curStart -eq 4) { Set-ItemProperty -Path $sp -Name "Start" -Value 2 -Type DWord -Force }
    }
  }
  Write-Output "Restored disabled core Windows services in $cs on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} 비활성(Start=4) 핵심 서비스 복원`,
      titleEn: `Restore Disabled Core Services on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SYSTEM', drv, 'mKey', inner)
        : `foreach ($s in @('wuauserv','BITS','TrustedInstaller')) { Set-Service -Name $s -StartupType Manual -ErrorAction SilentlyContinue }\nforeach ($s in @('CryptSvc','EventLog','WinDefend','mpssvc','Dhcp','Dnscache','NlaSvc','Audiosrv','Spooler','WSearch')) { Set-Service -Name $s -StartupType Automatic -ErrorAction SilentlyContinue }`
    };
  }

  if (actionId === 'fixWinlogonShell') {
    const inner = `  $wl = "HKLM:\\$mKey\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon"
  if (-not (Test-Path $wl)) { New-Item -Path $wl -Force | Out-Null }
  Set-ItemProperty -Path $wl -Name "Shell" -Value "explorer.exe" -Type String -Force
  Set-ItemProperty -Path $wl -Name "Userinit" -Value "C:\\Windows\\system32\\userinit.exe," -Type String -Force
  Write-Output "Restored Winlogon Shell & Userinit on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} Winlogon 셸(explorer.exe) 복원`,
      titleEn: `Restore Winlogon Shell on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SOFTWARE', drv, 'mKey', inner)
        : `reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" /v "Shell" /t REG_SZ /d "explorer.exe" /f\nreg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" /v "Userinit" /t REG_SZ /d "C:\\Windows\\system32\\userinit.exe," /f`
    };
  }

  if (actionId === 'repairSystemSelect') {
    const inner = `  $csNum = 1
  foreach ($n in @(1,2,3)) {
    $cand = ("ControlSet{0:D3}" -f $n)
    if ((Test-Path "HKLM:\\$mKey\\$cand\\Control") -and (Test-Path "HKLM:\\$mKey\\$cand\\Services")) {
      $csNum = $n
      break
    }
  }
  $sel = "HKLM:\\$mKey\\Select"
  if (-not (Test-Path $sel)) { New-Item -Path $sel -Force | Out-Null }
  Set-ItemProperty -Path $sel -Name "Current" -Value $csNum -Type DWord -Force
  Set-ItemProperty -Path $sel -Name "Default" -Value $csNum -Type DWord -Force
  Set-ItemProperty -Path $sel -Name "LastKnownGood" -Value $csNum -Type DWord -Force
  Set-ItemProperty -Path $sel -Name "Failed" -Value 0 -Type DWord -Force
  Write-Output ("Repaired SYSTEM\\Select pointers -> ControlSet{0:D3} on ${drv}." -f $csNum)`;
    return {
      actionId,
      titleKo: `${drv} SYSTEM\\Select ControlSet 포인터 복구`,
      titleEn: `Repair SYSTEM\\Select Pointer on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SYSTEM', drv, 'mKey', inner)
        : `$csNum = 1\nforeach ($n in @(1,2,3)) {\n  $cand = ("ControlSet{0:D3}" -f $n)\n  if ((Test-Path "HKLM:\\SYSTEM\\$cand\\Control") -and (Test-Path "HKLM:\\SYSTEM\\$cand\\Services")) { $csNum = $n; break }\n}\nreg add "HKLM\\SYSTEM\\Select" /v "Current" /t REG_DWORD /d $csNum /f\nreg add "HKLM\\SYSTEM\\Select" /v "Default" /t REG_DWORD /d $csNum /f`
    };
  }

  if (actionId === 'repairBootExecute') {
    const inner = `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current
  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }
  $sm = "HKLM:\\$mKey\\$cs\\Control\\Session Manager"
  if (-not (Test-Path $sm)) { New-Item -Path $sm -Force | Out-Null }
  Set-ItemProperty -Path $sm -Name "BootExecute" -Value ([string[]]@("autocheck autochk *")) -Type MultiString -Force
  Write-Output "Restored BootExecute=autocheck autochk * in $cs on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} Session Manager\\BootExecute 복원`,
      titleEn: `Restore BootExecute on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SYSTEM', drv, 'mKey', inner)
        : `reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager" /v "BootExecute" /t REG_MULTI_SZ /d "autocheck autochk *" /f`
    };
  }

  if (actionId === 'repairExeAssoc') {
    const inner = `  $clsExe = "HKLM:\\$mKey\\Classes\\.exe"
  if (-not (Test-Path $clsExe)) { New-Item -Path $clsExe -Force | Out-Null }
  Set-ItemProperty -Path $clsExe -Name "(Default)" -Value "exefile" -Type String -Force
  $exeCmd = "HKLM:\\$mKey\\Classes\\exefile\\shell\\open\\command"
  if (-not (Test-Path $exeCmd)) { New-Item -Path $exeCmd -Force | Out-Null }
  Set-ItemProperty -Path $exeCmd -Name "(Default)" -Value '"%1" %*' -Type String -Force
  Write-Output "Restored .exe class association & exefile command on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} .exe 실행 파일 레지스트리 연결 복구`,
      titleEn: `Repair .exe Class Association on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SOFTWARE', drv, 'mKey', inner)
        : `reg add "HKLM\\SOFTWARE\\Classes\\.exe" /ve /t REG_SZ /d "exefile" /f\nreg add "HKLM\\SOFTWARE\\Classes\\exefile\\shell\\open\\command" /ve /t REG_SZ /d "\\"%1\\" %*" /f`
    };
  }

  if (actionId === 'clearIfeoHijacks') {
    const inner = `  $ifeoRoot = "HKLM:\\$mKey\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options"
  $cleared = 0
  foreach ($bin in @('explorer.exe','taskmgr.exe','cmd.exe','regedit.exe','svchost.exe','userinit.exe','winlogon.exe','sethc.exe','utilman.exe','powershell.exe')) {
    $kp = Join-Path $ifeoRoot $bin
    if (Test-Path $kp) {
      $dbg = (Get-ItemProperty -Path $kp -Name "Debugger" -ErrorAction SilentlyContinue).Debugger
      if ($null -ne $dbg) {
        Remove-ItemProperty -Path $kp -Name "Debugger" -Force -ErrorAction SilentlyContinue
        $cleared++
      }
    }
  }
  Write-Output "Cleared $cleared IFEO Debugger hijack(s) on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} IFEO 디버거 하이재킹 키 제거`,
      titleEn: `Clear IFEO Debugger Hijacks on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SOFTWARE', drv, 'mKey', inner)
        : `foreach ($bin in @('explorer.exe','taskmgr.exe','cmd.exe','regedit.exe','svchost.exe','userinit.exe','winlogon.exe','sethc.exe','utilman.exe','powershell.exe')) { Remove-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options\\$bin" -Name "Debugger" -Force -ErrorAction SilentlyContinue }`
    };
  }

  if (actionId === 'clearAppInitDlls') {
    const inner = `  $winKey = "HKLM:\\$mKey\\Microsoft\\Windows NT\\CurrentVersion\\Windows"
  if (Test-Path $winKey) {
    Set-ItemProperty -Path $winKey -Name "LoadAppInit_DLLs" -Value 0 -Type DWord -Force
    Set-ItemProperty -Path $winKey -Name "AppInit_DLLs" -Value "" -Type String -Force
  }
  Write-Output "Cleared AppInit_DLLs injection keys on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} AppInit_DLLs 주입 키 초기화`,
      titleEn: `Clear AppInit_DLLs on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SOFTWARE', drv, 'mKey', inner)
        : `reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Windows" /v "LoadAppInit_DLLs" /t REG_DWORD /d 0 /f\nreg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Windows" /v "AppInit_DLLs" /t REG_SZ /d "" /f`
    };
  }

  if (actionId === 'restoreHiveFromRegBack') {
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    return {
      actionId,
      titleKo: `${drv} RegBack 백업 하이브로 손상 하이브 복원`,
      titleEn: `Restore Corrupted Hives from RegBack on ${drv}`,
      cmd: `
$ErrorActionPreference = "Stop"
$cfgDir = "${drv}\\Windows\\System32\\config"
$rbDir = "$cfgDir\\RegBack"
$bakDir = "$cfgDir\\AhBiBackup_Corrupt_${stamp}"
if (-not (Test-Path $rbDir)) { throw "RegBack directory not found on ${drv}" }
New-Item -Path $bakDir -ItemType Directory -Force | Out-Null
$restored = 0
foreach ($h in @('SYSTEM','SOFTWARE')) {
  $rbFile = Join-Path $rbDir $h
  $curFile = Join-Path $cfgDir $h
  if ((Test-Path $rbFile) -and ((Get-Item $rbFile).Length -gt 65536)) {
    if (Test-Path $curFile) { Copy-Item -Path $curFile -Destination (Join-Path $bakDir $h) -Force }
    foreach ($ext in @('.LOG1','.LOG2')) {
      $lf = "$curFile$ext"
      if (Test-Path $lf) {
        Move-Item -Path $lf -Destination (Join-Path $bakDir "$h$ext") -Force
      }
    }
    Copy-Item -Path $rbFile -Destination $curFile -Force
    $restored++
  }
}
if ($restored -eq 0) { throw "No valid RegBack hive files (>64KB) found to restore." }
Write-Output "Restored $restored hive(s) from RegBack (corrupted originals saved to $bakDir)."
`.trim()
    };
  }

  if (actionId === 'enableOfflineUac') {
    const inner = `  $pol = "HKLM:\\$mKey\\Microsoft\\Windows\\CurrentVersion\\Policies\\System"
  if (-not (Test-Path $pol)) { New-Item -Path $pol -Force | Out-Null }
  Set-ItemProperty -Path $pol -Name "EnableLUA" -Value 1 -Type DWord -Force
  Write-Output "Enabled UAC (EnableLUA=1) on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} UAC(EnableLUA=1) 복원`,
      titleEn: `Enable UAC (EnableLUA=1) on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SOFTWARE', drv, 'mKey', inner)
        : `reg add "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" /v "EnableLUA" /t REG_DWORD /d 1 /f`
    };
  }

  if (actionId === 'enableMinidump') {
    const inner = `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current
  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }
  $cc = "HKLM:\\$mKey\\$cs\\Control\\CrashControl"
  if (-not (Test-Path $cc)) { New-Item -Path $cc -Force | Out-Null }
  Set-ItemProperty -Path $cc -Name "CrashDumpEnabled" -Value 3 -Type DWord -Force
  Set-ItemProperty -Path $cc -Name "LogEvent" -Value 1 -Type DWord -Force
  Write-Output "Enabled CrashControl minidump (3) in $cs on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} BSOD 미니덤프 활성화`,
      titleEn: `Enable Minidump on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SYSTEM', drv, 'mKey', inner)
        : `reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\CrashControl" /v "CrashDumpEnabled" /t REG_DWORD /d 3 /f\nreg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\CrashControl" /v "LogEvent" /t REG_DWORD /d 1 /f`
    };
  }

  if (actionId === 'fixWUPolicies') {
    const inner = `  $wuPol = "HKLM:\\$mKey\\Policies\\Microsoft\\Windows\\WindowsUpdate"
  if (Test-Path $wuPol) { Remove-Item -Path $wuPol -Recurse -Force }
  Write-Output "Cleared offline Windows Update policies on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} Windows 업데이트 차단 정책 제거`,
      titleEn: `Clear WU Policies on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SOFTWARE', drv, 'mKey', inner)
        : `Remove-Item -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate" -Recurse -Force -ErrorAction SilentlyContinue\nRestart-Service -Name wuauserv -Force -ErrorAction SilentlyContinue`
    };
  }

  if (actionId === 'fixDefender') {
    const inner = `  $defPol = "HKLM:\\$mKey\\Policies\\Microsoft\\Windows Defender"
  if (Test-Path $defPol) {
    Remove-ItemProperty -Path $defPol -Name "DisableAntiSpyware" -Force -ErrorAction SilentlyContinue
    Remove-ItemProperty -Path "$defPol\\Real-Time Protection" -Name "DisableRealtimeMonitoring" -Force -ErrorAction SilentlyContinue
  }
  Write-Output "Cleared offline Defender disable policies on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} Defender 차단 정책 복구`,
      titleEn: `Restore Defender Policy on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SOFTWARE', drv, 'mKey', inner)
        : `Remove-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows Defender" -Name "DisableAntiSpyware" -Force -ErrorAction SilentlyContinue\nSet-MpPreference -DisableRealtimeMonitoring $false -ErrorAction SilentlyContinue`
    };
  }

  if (actionId === 'setOfflineTdrDelay') {
    const inner = `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current
  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }
  $gd = "HKLM:\\$mKey\\$cs\\Control\\GraphicsDrivers"
  if (-not (Test-Path $gd)) { New-Item -Path $gd -Force | Out-Null }
  Set-ItemProperty -Path $gd -Name "TdrDelay" -Value 8 -Type DWord -Force
  Write-Output "Set TdrDelay=8 in $cs on ${drv}."`;
    return {
      actionId,
      titleKo: `${drv} GPU TdrDelay=8 설정`,
      titleEn: `Set GPU TdrDelay=8 on ${drv}`,
      cmd: isOfflineDrive
        ? wrapOfflineHiveMountPS('SYSTEM', drv, 'mKey', inner)
        : `reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" /v "TdrDelay" /t REG_DWORD /d 8 /f`
    };
  }

  // deletePendingXml
  return {
    actionId: 'deletePendingXml',
    titleKo: `${drv} WinSxS\\pending.xml 잠금 제거`,
    titleEn: `Remove pending.xml on ${drv}`,
    cmd: `$pXml = "${drv}\\Windows\\WinSxS\\pending.xml"\nif (Test-Path $pXml) {\n  takeown /f $pXml /a 2>$null | Out-Null\n  icacls $pXml /grant "*S-1-5-32-544:F" /q 2>$null | Out-Null\n  Remove-Item -Path $pXml -Force\n  Write-Output "Removed $pXml"\n}`
  };
};

// ---------------------------------------------------------------------------
// Offline Hive Audit History, Comparison Diff & Markdown/JSON Export (v0.19.0)
// ---------------------------------------------------------------------------

export const HIVE_AUDIT_HISTORY_STORAGE_KEY = 'ahbi_offline_hive_history_v1';
const MAX_HIVE_AUDIT_HISTORY = 20;

export interface OfflineHiveHistoryEntry {
  id: string;
  targetDrive: string;
  mode: HiveAuditMode;
  timestamp: string;
  recordedAt: string;
  osLabel: string;
  activeControlSet: string;
  unloadVerified: boolean;
  totalChecks: number;
  failedChecks: number;
  warningChecks: number;
  findingIds: string[];
  findingTitlesKo: Record<string, string>;
  findingTitlesEn: Record<string, string>;
  policyManaged: boolean;
  managementLabel?: string;
}

export interface OfflineHiveComparisonDiff {
  baselineId: string;
  baselineTimestamp: string;
  baselineDrive: string;
  findingsDelta: number;
  resolvedIds: string[];
  newIds: string[];
  recurringIds: string[];
}

const buildHiveHistoryId = (report: OfflineHiveAuditReport): string => {
  const safeDrv = normalizeDrive(report.targetDrive).replace(':', '');
  return `hive-${safeDrv}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
};

export const listHiveAuditHistory = (): OfflineHiveHistoryEntry[] => {
  try {
    const raw = safeStorage.getItem(HIVE_AUDIT_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineHiveHistoryEntry =>
        Boolean(item && typeof item.id === 'string' && typeof item.targetDrive === 'string' && Array.isArray(item.findingIds))
    );
  } catch {
    return [];
  }
};

export const recordHiveAuditHistory = (report: OfflineHiveAuditReport): OfflineHiveHistoryEntry => {
  const existing = listHiveAuditHistory();
  const findingTitlesKo: Record<string, string> = {};
  const findingTitlesEn: Record<string, string> = {};
  for (const f of report.findings) {
    findingTitlesKo[f.id] = f.titleKo;
    findingTitlesEn[f.id] = f.titleEn;
  }

  const osParts = [
    report.osInfo.productName,
    report.osInfo.displayVersion,
    report.osInfo.currentBuild
      ? `Build ${report.osInfo.currentBuild}${report.osInfo.ubr ? `.${report.osInfo.ubr}` : ''}`
      : ''
  ].filter(Boolean);

  const entry: OfflineHiveHistoryEntry = {
    id: buildHiveHistoryId(report),
    targetDrive: normalizeDrive(report.targetDrive),
    mode: report.mode,
    timestamp: report.timestamp,
    recordedAt: new Date().toISOString(),
    osLabel: osParts.join(' '),
    activeControlSet: report.osInfo.activeControlSet,
    unloadVerified: report.mountSummary.unloadVerified,
    totalChecks: report.checks.length,
    failedChecks: report.checks.filter((c) => c.status === 'failed').length,
    warningChecks: report.checks.filter((c) => c.status === 'warning').length,
    findingIds: report.findings.map((f) => f.id),
    findingTitlesKo,
    findingTitlesEn,
    policyManaged: Boolean(report.policyContext?.isMdmOrPolicyManaged),
    managementLabel: report.policyContext?.managementLabel
  };

  // Deduplicate exact same drive+timestamp snapshots to avoid double recording on re-mount.
  const filtered = existing.filter(
    (e) => !(e.targetDrive === entry.targetDrive && e.timestamp === entry.timestamp)
  );
  const next = [entry, ...filtered].slice(0, MAX_HIVE_AUDIT_HISTORY);
  safeStorage.setItem(HIVE_AUDIT_HISTORY_STORAGE_KEY, JSON.stringify(next));
  return entry;
};

export const deleteHiveAuditHistoryEntry = (entryId: string): OfflineHiveHistoryEntry[] => {
  const existing = listHiveAuditHistory();
  const next = existing.filter((e) => e.id !== entryId);
  safeStorage.setItem(HIVE_AUDIT_HISTORY_STORAGE_KEY, JSON.stringify(next));
  return next;
};

export const clearHiveAuditHistory = (): void => {
  safeStorage.removeItem(HIVE_AUDIT_HISTORY_STORAGE_KEY);
};

export const computeHiveAuditDiff = (
  current: OfflineHiveAuditReport,
  baseline: OfflineHiveHistoryEntry
): OfflineHiveComparisonDiff => {
  const currentSet = new Set(current.findings.map((f) => f.id));
  const baselineSet = new Set(baseline.findingIds);

  const resolvedIds = baseline.findingIds.filter((id) => !currentSet.has(id));
  const newIds = current.findings.map((f) => f.id).filter((id) => !baselineSet.has(id));
  const recurringIds = current.findings.map((f) => f.id).filter((id) => baselineSet.has(id));

  return {
    baselineId: baseline.id,
    baselineTimestamp: baseline.timestamp,
    baselineDrive: baseline.targetDrive,
    findingsDelta: current.findings.length - baseline.findingIds.length,
    resolvedIds,
    newIds,
    recurringIds
  };
};

export const formatHiveAuditReportMarkdown = (
  report: OfflineHiveAuditReport,
  isKo: boolean,
  diff?: OfflineHiveComparisonDiff | null
): string => {
  const lines: string[] = [];
  const osSummary = [
    report.osInfo.productName,
    report.osInfo.displayVersion,
    report.osInfo.currentBuild
      ? `(Build ${report.osInfo.currentBuild}${report.osInfo.ubr ? `.${report.osInfo.ubr}` : ''})`
      : ''
  ]
    .filter(Boolean)
    .join(' ');

  lines.push(
    isKo
      ? `# 오프라인 레지스트리 하이브 진단 리포트 (${report.targetDrive})`
      : `# Offline Registry Hive Audit Report (${report.targetDrive})`
  );
  lines.push('');
  lines.push(`- **${isKo ? '진단 일시' : 'Timestamp'}**: ${report.timestamp}`);
  lines.push(`- **${isKo ? '대상 볼륨 / 부팅 볼륨' : 'Target / Boot Drive'}**: ${report.targetDrive} / ${report.bootDrive}`);
  lines.push(`- **${isKo ? '운영체제' : 'OS'}**: ${osSummary}`);
  lines.push(`- **${isKo ? '활성 ControlSet' : 'Active ControlSet'}**: ${report.osInfo.activeControlSet}`);
  lines.push(
    `- **${isKo ? '점검 모드' : 'Mode'}**: ${report.mode} (${
      report.mountSummary.unloadVerified
        ? isKo
          ? 'reg unload 검증 완료'
          : 'reg unload verified'
        : isKo
        ? '언로드 경고'
        : 'unload warning'
    })`
  );
  lines.push(`- **${isKo ? '소요 시간' : 'Duration'}**: ${(report.durationMs / 1000).toFixed(2)}s`);

  if (report.policyContext?.isMdmOrPolicyManaged) {
    lines.push(
      `- **${isKo ? '관리 환경' : 'Managed Environment'}**: ${
        report.policyContext.managementLabel || 'Intune/MDM · GPO'
      } (WU=${report.policyContext.wuManaged ? 'ON' : 'OFF'}, Defender=${
        report.policyContext.defenderManaged ? 'ON' : 'OFF'
      }, Telemetry=${report.policyContext.telemetryRestricted ? 'RESTRICTED' : 'DEFAULT'})`
    );
  }

  if (diff) {
    lines.push('');
    lines.push(isKo ? '## 이전 점검 대비 변화' : '## Comparison vs Baseline');
    lines.push(
      `- **${isKo ? '기준 시점' : 'Baseline'}**: ${diff.baselineDrive} · ${diff.baselineTimestamp}`
    );
    const deltaPrefix = diff.findingsDelta > 0 ? `+${diff.findingsDelta}` : `${diff.findingsDelta}`;
    lines.push(
      `- **${isKo ? '이상 항목 증감' : 'Findings Delta'}**: ${deltaPrefix} (${
        isKo
          ? `해결 ${diff.resolvedIds.length} · 신규 ${diff.newIds.length} · 지속 ${diff.recurringIds.length}`
          : `Resolved ${diff.resolvedIds.length} · New ${diff.newIds.length} · Recurring ${diff.recurringIds.length}`
      })`
    );
  }

  if (report.hiveFiles.length > 0) {
    lines.push('');
    lines.push(isKo ? '## 하이브 파일 상태' : '## Hive Files');
    lines.push(
      isKo
        ? '| 하이브 | 존재 | 크기(MB) | 상태 | LOG1/2 | RegBack |'
        : '| Hive | Exists | Size (MB) | Status | LOG1/2 | RegBack |'
    );
    lines.push('| :--- | :---: | ---: | :--- | :---: | :---: |');
    for (const hf of report.hiveFiles) {
      lines.push(
        `| ${hf.name} | ${hf.exists ? 'Y' : 'N'} | ${hf.exists ? hf.sizeMb : '-'} | ${hf.mountStatus} | ${
          hf.hasDirtyLogs ? 'Y' : 'N'
        } | ${hf.regBackExists ? 'Y' : 'N'} |`
      );
    }
  }

  lines.push('');
  lines.push(isKo ? '## 세부 점검 항목' : '## Audit Checks');
  lines.push(
    isKo
      ? '| 하이브 | 점검 항목 | 상태 | 측정값 | 레지스트리 경로 |'
      : '| Hive | Check | Status | Measured | Key Path |'
  );
  lines.push('| :--- | :--- | :---: | :--- | :--- |');
  for (const chk of report.checks) {
    const label = isKo ? chk.labelKo : chk.labelEn;
    const measured = isKo ? chk.measuredKo : chk.measuredEn;
    lines.push(`| ${chk.hive} | ${label} | ${chk.status} | ${measured} | \`${chk.keyPath}\` |`);
  }

  lines.push('');
  lines.push(
    isKo
      ? `## 감지된 손상 · 이상 키 (${report.findings.length}건)`
      : `## Detected Findings (${report.findings.length})`
  );
  if (report.findings.length === 0) {
    lines.push(isKo ? '- 감지된 이상 레지스트리 키가 없습니다.' : '- No abnormal registry keys detected.');
  } else {
    for (const f of report.findings) {
      lines.push(`### [${f.hive} · ${f.severity.toUpperCase()}] ${isKo ? f.titleKo : f.titleEn}`);
      lines.push(`- **${isKo ? '근거' : 'Evidence'}**: ${isKo ? f.evidenceKo : f.evidenceEn}`);
      lines.push(`- **${isKo ? '영향' : 'Impact'}**: ${isKo ? f.impactKo : f.impactEn}`);
      lines.push(
        `- **${isKo ? '오프라인 복구' : 'Offline Repair'}**: ${
          f.offlineRepairable ? (isKo ? f.repairLabelKo : f.repairLabelEn) : isKo ? '수동 점검 필요' : 'Manual review'
        }`
      );
      lines.push('');
    }
  }

  return lines.join('\n').trimEnd() + '\n';
};

export const HIVE_AUDIT_SCHEMA = 'ahbi-offline-hive-audit-v1';
const MAX_HIVE_JSON_BYTES = 10 * 1024 * 1024;

export interface ParsedHiveAuditBundleResult {
  ok: boolean;
  report?: OfflineHiveAuditReport;
  exportedAt?: string;
  comparisonDiff?: OfflineHiveComparisonDiff | null;
  isLegacyFormat?: boolean;
  errorKo?: string;
  errorEn?: string;
}

export const hiveReportToHistoryEntry = (
  report: OfflineHiveAuditReport,
  sourceLabel?: string
): OfflineHiveHistoryEntry => {
  const findingTitlesKo: Record<string, string> = {};
  const findingTitlesEn: Record<string, string> = {};
  for (const f of report.findings) {
    findingTitlesKo[f.id] = f.titleKo;
    findingTitlesEn[f.id] = f.titleEn;
  }

  const osParts = [
    report.osInfo.productName,
    report.osInfo.displayVersion,
    report.osInfo.currentBuild
      ? `Build ${report.osInfo.currentBuild}${report.osInfo.ubr ? `.${report.osInfo.ubr}` : ''}`
      : ''
  ].filter(Boolean);

  const safeDrv = normalizeDrive(report.targetDrive).replace(':', '');
  const prefix = sourceLabel ? `imported-${safeDrv}` : `hive-${safeDrv}`;

  return {
    id: `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    targetDrive: normalizeDrive(report.targetDrive),
    mode: report.mode,
    timestamp: sourceLabel ? `${sourceLabel} (${report.timestamp})` : report.timestamp,
    recordedAt: new Date().toISOString(),
    osLabel: osParts.join(' '),
    activeControlSet: report.osInfo.activeControlSet,
    unloadVerified: report.mountSummary.unloadVerified,
    totalChecks: report.checks.length,
    failedChecks: report.checks.filter((c) => c.status === 'failed').length,
    warningChecks: report.checks.filter((c) => c.status === 'warning').length,
    findingIds: report.findings.map((f) => f.id),
    findingTitlesKo,
    findingTitlesEn,
    policyManaged: Boolean(report.policyContext?.isMdmOrPolicyManaged),
    managementLabel: report.policyContext?.managementLabel
  };
};

const isValidHiveAuditReportShape = (value: unknown): value is OfflineHiveAuditReport => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const r = value as Record<string, unknown>;
  if (typeof r.targetDrive !== 'string' || typeof r.timestamp !== 'string') return false;
  if (!r.osInfo || typeof r.osInfo !== 'object' || Array.isArray(r.osInfo)) return false;
  if (!r.mountSummary || typeof r.mountSummary !== 'object' || Array.isArray(r.mountSummary)) return false;
  if (!Array.isArray(r.hiveFiles) || !Array.isArray(r.checks) || !Array.isArray(r.findings)) return false;
  const validModes: HiveAuditMode[] = ['offline_mount', 'live_direct', 'preview'];
  if (!validModes.includes(r.mode as HiveAuditMode)) return false;
  return true;
};

export const parseHiveAuditReportJson = (rawText: string): ParsedHiveAuditBundleResult => {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return {
      ok: false,
      errorKo: '빈 파일이거나 유효한 JSON 텍스트가 아닙니다.',
      errorEn: 'File is empty or does not contain valid JSON text.'
    };
  }
  if (rawText.length > MAX_HIVE_JSON_BYTES) {
    return {
      ok: false,
      errorKo: '하이브 진단 JSON 파일이 최대 허용 크기(10MB)를 초과했습니다.',
      errorEn: 'Hive audit JSON exceeds the 10 MB safety limit.'
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      errorKo: 'JSON 구문 오류로 하이브 진단 리포트를 읽을 수 없습니다.',
      errorEn: 'Invalid JSON syntax; unable to import hive audit report.'
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errorKo: '지원되지 않는 JSON 형식입니다.',
      errorEn: 'Unsupported JSON structure.'
    };
  }

  const obj = parsed as Record<string, unknown>;

  if (obj.schema !== undefined) {
    if (obj.schema !== HIVE_AUDIT_SCHEMA) {
      return {
        ok: false,
        errorKo: `지원되지 않는 스키마(${String(obj.schema)})입니다. 오프라인 하이브 진단 JSON 파일을 선택하세요.`,
        errorEn: `Unsupported schema (${String(obj.schema)}). Please select an offline hive audit JSON file.`
      };
    }
    if (!isValidHiveAuditReportShape(obj.report)) {
      return {
        ok: false,
        errorKo: '하이브 진단 리포트 본문 데이터가 손상되었거나 누락되었습니다.',
        errorEn: 'Hive audit report payload is missing or corrupted.'
      };
    }
    return {
      ok: true,
      report: obj.report,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
      comparisonDiff:
        obj.comparisonDiff && typeof obj.comparisonDiff === 'object'
          ? (obj.comparisonDiff as OfflineHiveComparisonDiff)
          : null,
      isLegacyFormat: false
    };
  }

  if (isValidHiveAuditReportShape(obj)) {
    return {
      ok: true,
      report: obj,
      isLegacyFormat: true
    };
  }

  return {
    ok: false,
    errorKo: '오프라인 하이브 진단 리포트 형식이 아닙니다.',
    errorEn: 'JSON file is not a valid offline hive audit report.'
  };
};

export const formatHiveAuditReportJson = (
  report: OfflineHiveAuditReport,
  diff?: OfflineHiveComparisonDiff | null
): string => {
  return JSON.stringify(
    {
      schema: HIVE_AUDIT_SCHEMA,
      exportedAt: new Date().toISOString(),
      report,
      comparisonDiff: diff ?? null
    },
    null,
    2
  );
};

const escapeHiveCsvCell = (value: unknown): string => {
  let str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

const escapeHiveHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const formatHiveAuditReportCsv = (
  report: OfflineHiveAuditReport,
  isKo: boolean,
  diff?: OfflineHiveComparisonDiff | null
): string => {
  const headers = isKo
    ? ['구분', '하이브', '상태/심각도', '항목', '측정값/근거', '경로/영향', '복구 가능', '비교 변화']
    : ['Type', 'Hive', 'Status/Severity', 'Item', 'Measured/Evidence', 'Path/Impact', 'Repairable', 'Baseline Diff'];
  const rows: string[][] = [headers];

  const diffTagForFinding = (id: string): string => {
    if (!diff) return '';
    if (diff.newIds.includes(id)) return isKo ? '신규' : 'NEW';
    if (diff.recurringIds.includes(id)) return isKo ? '지속' : 'RECURRING';
    return '';
  };

  for (const hf of report.hiveFiles) {
    rows.push([
      isKo ? '하이브파일' : 'HIVE_FILE',
      hf.name,
      hf.mountStatus,
      hf.exists ? `${hf.sizeMb}MB` : isKo ? '없음' : 'Missing',
      hf.hasDirtyLogs ? 'LOG1/2' : isKo ? '클린' : 'Clean',
      hf.regBackExists ? 'RegBack' : '',
      '',
      ''
    ]);
  }

  for (const chk of report.checks) {
    rows.push([
      isKo ? '점검항목' : 'CHECK',
      chk.hive,
      chk.status.toUpperCase(),
      isKo ? chk.labelKo : chk.labelEn,
      isKo ? chk.measuredKo : chk.measuredEn,
      chk.keyPath,
      '',
      ''
    ]);
  }

  for (const f of report.findings) {
    rows.push([
      isKo ? '이상키' : 'FINDING',
      f.hive,
      f.severity.toUpperCase(),
      isKo ? f.titleKo : f.titleEn,
      isKo ? f.evidenceKo : f.evidenceEn,
      isKo ? f.impactKo : f.impactEn,
      f.offlineRepairable ? (isKo ? 'Y' : 'YES') : isKo ? 'N' : 'NO',
      diffTagForFinding(f.id)
    ]);
  }

  if (diff) {
    for (const resolvedId of diff.resolvedIds) {
      rows.push([
        isKo ? '비교결과' : 'DIFF',
        '',
        isKo ? '해결됨' : 'RESOLVED',
        resolvedId,
        `${diff.baselineDrive} (${diff.baselineTimestamp})`,
        '',
        '',
        isKo ? '해결' : 'RESOLVED'
      ]);
    }
  }

  const csvBody = rows.map((row) => row.map(escapeHiveCsvCell).join(',')).join('\r\n');
  return `\uFEFF${csvBody}\r\n`;
};

export const formatHiveAuditReportHtml = (
  report: OfflineHiveAuditReport,
  isKo: boolean,
  diff?: OfflineHiveComparisonDiff | null
): string => {
  const osSummary = [
    report.osInfo.productName,
    report.osInfo.displayVersion,
    report.osInfo.currentBuild
      ? `(Build ${report.osInfo.currentBuild}${report.osInfo.ubr ? `.${report.osInfo.ubr}` : ''})`
      : ''
  ]
    .filter(Boolean)
    .join(' ');

  const title = isKo
    ? `오프라인 레지스트리 하이브 진단 리포트 (${report.targetDrive})`
    : `Offline Registry Hive Audit Report (${report.targetDrive})`;

  const hiveRowsHtml = report.hiveFiles
    .map(
      (hf) => `<tr>
        <td class="mono"><strong>${escapeHiveHtml(hf.name)}</strong></td>
        <td>${hf.exists ? 'Y' : 'N'}</td>
        <td class="num">${hf.exists ? escapeHiveHtml(hf.sizeMb) : '-'}</td>
        <td>${escapeHiveHtml(hf.mountStatus)}</td>
        <td>${hf.hasDirtyLogs ? 'LOG1/2' : isKo ? '클린' : 'Clean'}</td>
        <td>${hf.regBackExists ? 'Y' : 'N'}</td>
      </tr>`
    )
    .join('');

  const checkRowsHtml = report.checks
    .map((chk) => {
      const cls =
        chk.status === 'failed' ? 'badge-fail' : chk.status === 'warning' ? 'badge-warn' : 'badge-pass';
      return `<tr>
        <td class="mono">${escapeHiveHtml(chk.hive)}</td>
        <td>${escapeHiveHtml(isKo ? chk.labelKo : chk.labelEn)}</td>
        <td><span class="badge ${cls}">${escapeHiveHtml(chk.status.toUpperCase())}</span></td>
        <td class="mono">${escapeHiveHtml(isKo ? chk.measuredKo : chk.measuredEn)}</td>
        <td class="mono muted">${escapeHiveHtml(chk.keyPath)}</td>
      </tr>`;
    })
    .join('');

  const findingsHtml =
    report.findings.length === 0
      ? `<p class="muted">${isKo ? '감지된 이상 레지스트리 키가 없습니다.' : 'No abnormal registry keys detected.'}</p>`
      : report.findings
          .map((f) => {
            const sevCls = f.severity === 'critical' ? 'badge-fail' : 'badge-warn';
            const repairText = f.offlineRepairable
              ? isKo
                ? f.repairLabelKo
                : f.repairLabelEn
              : isKo
              ? '수동 점검 필요'
              : 'Manual review';
            return `<div class="finding">
              <div class="finding-head">
                <span class="badge ${sevCls}">${escapeHiveHtml(f.hive)} · ${escapeHiveHtml(f.severity.toUpperCase())}</span>
                <strong>${escapeHiveHtml(isKo ? f.titleKo : f.titleEn)}</strong>
              </div>
              <div class="mono small">${escapeHiveHtml(isKo ? f.evidenceKo : f.evidenceEn)}</div>
              <div class="small muted">${escapeHiveHtml(isKo ? f.impactKo : f.impactEn)}</div>
              <div class="small"><strong>${isKo ? '복구:' : 'Repair:'}</strong> ${escapeHiveHtml(repairText)}</div>
            </div>`;
          })
          .join('');

  const diffHtml = diff
    ? `<section class="card">
        <h2>${isKo ? '이전 점검 대비 변화' : 'Comparison vs Baseline'}</h2>
        <p>${escapeHiveHtml(diff.baselineDrive)} · ${escapeHiveHtml(diff.baselineTimestamp)} —
          <strong>${diff.findingsDelta > 0 ? `+${diff.findingsDelta}` : diff.findingsDelta}</strong>
          (${isKo
            ? `해결 ${diff.resolvedIds.length} · 신규 ${diff.newIds.length} · 지속 ${diff.recurringIds.length}`
            : `Resolved ${diff.resolvedIds.length} · New ${diff.newIds.length} · Recurring ${diff.recurringIds.length}`})
        </p>
      </section>`
    : '';

  const policyHtml = report.policyContext?.isMdmOrPolicyManaged
    ? `<section class="card policy">
        <strong>${isKo ? '관리 환경 감지:' : 'Managed Environment:'}</strong>
        ${escapeHiveHtml(report.policyContext.managementLabel || 'Intune/MDM · GPO')}
        (WU=${report.policyContext.wuManaged ? 'ON' : 'OFF'}, Defender=${report.policyContext.defenderManaged ? 'ON' : 'OFF'}, Telemetry=${report.policyContext.telemetryRestricted ? 'RESTRICTED' : 'DEFAULT'})
      </section>`
    : '';

  return `<!DOCTYPE html>
<html lang="${isKo ? 'ko' : 'en'}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHiveHtml(title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; line-height: 1.5; }
  .wrap { max-width: 1080px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
  h1 { font-size: 20px; margin: 0 0 8px; }
  h2 { font-size: 15px; margin: 20px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 16px; }
  .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin: 12px 0; background: #f8fafc; font-size: 13px; }
  .card.policy { background: #f0f9ff; border-color: #bae6fd; color: #0c4a6e; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 600; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .muted { color: #64748b; }
  .small { font-size: 12px; margin-top: 4px; }
  .badge { display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; }
  .badge-pass { background: #dcfce7; color: #166534; }
  .badge-warn { background: #fef3c7; color: #92400e; }
  .badge-fail { background: #fee2e2; color: #991b1b; }
  .finding { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; }
  .finding-head { display: flex; gap: 8px; align-items: center; font-size: 13px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>${escapeHiveHtml(title)}</h1>
  <div class="meta">
    ${isKo ? '진단 일시' : 'Timestamp'}: ${escapeHiveHtml(report.timestamp)} ·
    ${isKo ? '대상/부팅 볼륨' : 'Target/Boot'}: ${escapeHiveHtml(report.targetDrive)} / ${escapeHiveHtml(report.bootDrive)} ·
    OS: ${escapeHiveHtml(osSummary)} ·
    ${escapeHiveHtml(report.osInfo.activeControlSet)} ·
    ${(report.durationMs / 1000).toFixed(2)}s
  </div>
  ${policyHtml}
  ${diffHtml}
  ${report.hiveFiles.length > 0 ? `<h2>${isKo ? '하이브 파일 상태' : 'Hive Files'}</h2>
  <table><thead><tr>
    <th>${isKo ? '하이브' : 'Hive'}</th><th>${isKo ? '존재' : 'Exists'}</th><th>MB</th><th>${isKo ? '상태' : 'Status'}</th><th>LOG1/2</th><th>RegBack</th>
  </tr></thead><tbody>${hiveRowsHtml}</tbody></table>` : ''}
  <h2>${isKo ? '세부 점검 항목' : 'Audit Checks'}</h2>
  <table><thead><tr>
    <th>${isKo ? '하이브' : 'Hive'}</th><th>${isKo ? '점검 항목' : 'Check'}</th><th>${isKo ? '상태' : 'Status'}</th><th>${isKo ? '측정값' : 'Measured'}</th><th>${isKo ? '레지스트리 경로' : 'Key Path'}</th>
  </tr></thead><tbody>${checkRowsHtml}</tbody></table>
  <h2>${isKo ? `감지된 손상 · 이상 키 (${report.findings.length}건)` : `Detected Findings (${report.findings.length})`}</h2>
  ${findingsHtml}
</div>
</body>
</html>
`;
};
