import { systemApi } from '@/services/systemApi';
import { useAppStore } from '@/store/useAppStore';
import { doesFixRequireReboot } from '@/services/rebootResumeService';
import { getEffectiveDomainEventCutoff } from '@/services/remediationBaselineService';
import { normalizeBugCheckCode, resolveBsodCatalogEntry } from '@/services/bsodStopCodeCatalog';
import {
  buildExtendedLogOfflineCmdParts,
  parseExtendedLogOfflineCmdBundle
} from '@/services/windowsLogDiagnosticsService';
import type { ExtractedDiagnosticEvent } from '@/services/scanIntelligence';
import {
  psDateFilterPrelude,
  normalizeTargetDrive,
  computeDomainHealthPercent,
  extractJson,
  isRealCmdResult,
  extractCmdSections,
  parseDirSummaryStats,
  parseRegStartDisabled,
  resolveCmdControlSet
} from './windowsScannerUtils';
import type {
  ScanDomainId,
  ScanDepth,
  ScanCheckDetail,
  ScanIssue,
  SystemTelemetrySnapshot,
  BsodEventRecord,
  DomainScanResult
} from './windowsAutoScanner';

export const fetchSystemTelemetryOfflineWinPECmd = async (
  safeDrive: string,
  isWinPE: boolean
): Promise<SystemTelemetrySnapshot> => {
  const swKey = `AhBiCMDTEL_${Math.floor(1000 + Math.random() * 8999)}`;
  const cmd = [
    `@echo off`,
    `echo ==WIN_EXISTS==`,
    `if exist "${safeDrive}\\Windows\\System32" (echo YES) else (echo NO)`,
    `echo ==PENDING==`,
    `if exist "${safeDrive}\\Windows\\WinSxS\\pending.xml" (echo YES) else (echo NO)`,
    `echo ==DISKFREE==`,
    `fsutil volume diskfree ${safeDrive} 2>nul`,
    `echo ==SW_REG==`,
    `reg load HKLM\\${swKey} "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion" /v ProductName 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion" /v DisplayVersion 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion" /v CurrentBuild 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion" /v UBR 2>nul & reg unload HKLM\\${swKey} >nul 2>&1)`,
    `echo ==BITLOCKER==`,
    `manage-bde -status ${safeDrive} 2>nul`,
    `echo ==MEM==`,
    `wmic ComputerSystem get TotalPhysicalMemory /value 2>nul`
  ].join(' & ');

  const res = await systemApi.runCmd(cmd).catch(() => null);
  const sec = isRealCmdResult(res) ? extractCmdSections(String(res?.output || '')) : {};
  const swReg = sec.SW_REG || '';
  const pn = swReg.match(/ProductName\s+REG_SZ\s+(.+)/i)?.[1]?.trim() || '';
  const dv = swReg.match(/DisplayVersion\s+REG_SZ\s+(.+)/i)?.[1]?.trim();
  const cb = swReg.match(/CurrentBuild\s+REG_SZ\s+(\d+)/i)?.[1]?.trim();
  const ubrHex = swReg.match(/UBR\s+REG_DWORD\s+0x([0-9a-fA-F]+)/i)?.[1];
  const ubr = ubrHex ? String(parseInt(ubrHex, 16)) : undefined;

  let cTotalGb = 0;
  let cFreeGb = 0;
  const df = sec.DISKFREE || '';
  const freeMatches = df.match(/(\d[\d,]*)\s*\(/g);
  const nums = Array.from(df.matchAll(/:\s*(\d[\d,]*)/g)).map((m) => Number(m[1].replace(/,/g, '')));
  if (nums.length >= 2) {
    cFreeGb = Math.round((nums[0] / 1024 ** 3) * 10) / 10;
    cTotalGb = Math.round((nums[1] / 1024 ** 3) * 10) / 10;
  } else if (freeMatches && freeMatches.length >= 2) {
    cFreeGb = Math.round((Number(freeMatches[0].replace(/[^0-9]/g, '')) / 1024 ** 3) * 10) / 10;
    cTotalGb = Math.round((Number(freeMatches[1].replace(/[^0-9]/g, '')) / 1024 ** 3) * 10) / 10;
  }
  const cFreePercent = cTotalGb > 0 ? Math.round((cFreeGb / cTotalGb) * 100) : 0;

  let ramTotalGb = 0;
  const memM = (sec.MEM || '').match(/TotalPhysicalMemory=(\d+)/i);
  if (memM && memM[1]) {
    ramTotalGb = Math.round((Number(memM[1]) / 1024 ** 3) * 10) / 10;
  }

  let bitLockerStatus: string | undefined;
  const bl = sec.BITLOCKER || '';
  if (/(?:Lock Status|잠금 상태):\s*(?:Locked|잠김)/i.test(bl)) bitLockerStatus = 'Locked';
  else if (/(?:Protection Status|보호 상태):\s*(?:Protection On|보호 켜짐|보호 설정)/i.test(bl)) bitLockerStatus = 'Protected';
  else if (/(?:Fully Decrypted|완전히?\s*(?:암호\s*)?해독됨)/i.test(bl)) bitLockerStatus = 'Off';

  let resolvedCaption = pn;
  if (cb && parseInt(cb, 10) >= 22000 && resolvedCaption.includes('Windows 10')) {
    resolvedCaption = resolvedCaption.replace(/Windows 10/g, 'Windows 11');
  }

  return {
    osCaption: resolvedCaption
      ? `${resolvedCaption} (${safeDrive} · ${isWinPE ? 'WinPE CMD' : 'Offline CMD'})`
      : isWinPE
      ? `Windows Offline OS (${safeDrive} · WinPE CMD)`
      : `Windows Offline OS (${safeDrive} · Multi-Boot CMD)`,
    osBuild: cb || 'Offline',
    osDisplayVersion: dv,
    osUbr: ubr,
    uptimeHours: 0,
    ramTotalGb,
    ramUsedPercent: 0,
    cFreeGb,
    cTotalGb,
    cFreePercent,
    pendingReboot: (sec.PENDING || '').includes('YES'),
    bitLockerStatus
  };
};

export const fetchSystemTelemetryOfflineWinPE = async (
  targetDrive: string,
  isWinPE: boolean = true
): Promise<SystemTelemetrySnapshot> => {
  const safeDrive = normalizeTargetDrive(targetDrive);
  if (useAppStore.getState().hasPowerShell === false) {
    return fetchSystemTelemetryOfflineWinPECmd(safeDrive, isWinPE);
  }
  const telRand = `${Date.now().toString(36).slice(-4)}_${Math.floor(1000 + Math.random() * 8999)}`;
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    $drv = "${safeDrive}"
    $dInfo = [System.IO.DriveInfo]::GetDrives() | Where-Object { $_.Name -eq "$drv\\" } | Select-Object -First 1
    $cTotal = if ($dInfo -and $dInfo.TotalSize) { [math]::Round($dInfo.TotalSize / 1GB, 1) } else { 0 }
    $cFree = if ($dInfo -and $dInfo.AvailableFreeSpace) { [math]::Round($dInfo.AvailableFreeSpace / 1GB, 1) } else { 0 }
    $cFreePct = if ($cTotal -gt 0) { [math]::Round(($cFree / $cTotal) * 100, 0) } else { 0 }
    $cs = Get-CimInstance Win32_ComputerSystem
    $ramTotal = if ($cs -and $cs.TotalPhysicalMemory) { [math]::Round($cs.TotalPhysicalMemory / 1GB, 1) } else { 0 }
    $build = "Offline"
    $kPath = "$drv\\Windows\\System32\\ntoskrnl.exe"
    if (Test-Path $kPath) {
      $vi = (Get-Item $kPath).VersionInfo
      if ($vi.ProductBuildPart) { $build = [string]$vi.ProductBuildPart }
    }
    $pending = Test-Path "$drv\\Windows\\WinSxS\\pending.xml"

    $boardModel = ""
    $biosVer = ""
    $biosDate = ""
    $ramSummary = ""
    $cpuModel = ""
    $gpuSummary = ""
    try {
      $bb = Get-CimInstance Win32_BaseBoard | Select-Object -First 1
      if ($bb) { $boardModel = ("$($bb.Manufacturer) $($bb.Product)").Trim() }
      $bios = Get-CimInstance Win32_BIOS | Select-Object -First 1
      if ($bios) {
        $biosVer = ([string]$bios.SMBIOSBIOSVersion).Trim()
        if ($bios.ReleaseDate) { $biosDate = ([datetime]$bios.ReleaseDate).ToString('yyyy-MM') }
      }
      $dimms = @(Get-CimInstance Win32_PhysicalMemory)
      if ($dimms.Count -gt 0) {
        $spd = ($dimms | Where-Object { $_.Speed -gt 0 } | Select-Object -First 1).Speed
        $ramSummary = if ($spd) { "$($dimms.Count) DIMM · $($spd)MT/s" } else { "$($dimms.Count) DIMM" }
      }
      $cpuObj = Get-CimInstance Win32_Processor | Select-Object -First 1
      if ($cpuObj -and $cpuObj.Name) { $cpuModel = ([string]$cpuObj.Name -replace '\\s+', ' ').Trim() }
      $gpuObj = Get-CimInstance Win32_VideoController | Select-Object -First 1
      if ($gpuObj -and $gpuObj.Name) { $gpuSummary = ([string]$gpuObj.Name).Trim() }
    } catch {}

    $osProductName = ""
    $osDisplayVer = ""
    $osUbr = ""
    $swTelKey = "AhBiTEL_SW_${telRand}"
    $swTelLoaded = $false
    try {
      $swHivePath = "$drv\\Windows\\System32\\config\\SOFTWARE"
      if (Test-Path $swHivePath) {
        $null = & reg.exe load "HKLM\\$swTelKey" "$swHivePath" 2>&1
        if ($LASTEXITCODE -eq 0) {
          $swTelLoaded = $true
          $rk = $null
          try {
            $rk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey("$swTelKey\\Microsoft\\Windows NT\\CurrentVersion", $false)
            if ($null -ne $rk) {
              $pn = $rk.GetValue("ProductName", $null)
              $dv = $rk.GetValue("DisplayVersion", $null)
              $cb = $rk.GetValue("CurrentBuild", $null)
              $ub = $rk.GetValue("UBR", $null)
              if ($pn) { $osProductName = [string]$pn }
              if ($dv) { $osDisplayVer = [string]$dv }
              if ($cb -and $build -eq "Offline") { $build = [string]$cb }
              if ($null -ne $ub) { $osUbr = [string]$ub }
            }
          } finally { if ($null -ne $rk) { $rk.Dispose() } }
        }
      }
    } catch {} finally {
      [gc]::Collect(); [gc]::WaitForPendingFinalizers()
      if ($swTelLoaded) { & reg.exe unload "HKLM\\$swTelKey" 2>&1 | Out-Null }
    }

    $secBoot = "Unknown"
    try {
      if (Get-Command Confirm-SecureBootUEFI -ErrorAction SilentlyContinue) {
        $sbVal = Confirm-SecureBootUEFI
        $secBoot = if ($sbVal) { "Enabled" } else { "Disabled" }
      }
    } catch { $secBoot = "Unsupported" }

    $tpmSum = ""
    try {
      $tpm = Get-Tpm
      if ($tpm -and $tpm.TpmPresent) {
        $tpmSum = if ($tpm.TpmReady) { "TPM Ready" } else { "TPM Present" }
      } elseif ($tpm) {
        $tpmSum = "No TPM"
      }
    } catch {}

    $blState = "Unknown"
    try {
      $blOut = (manage-bde -status $drv 2>&1 | Out-String)
      if ($blOut -match "(?:Lock Status|잠금 상태):\\s*(?:Locked|잠김)") {
        $blState = "Locked"
      } elseif ($blOut -match "(?:Conversion Status|변환 상태):\\s*(.+)") {
        $conv = $Matches[1].Trim()
        if ($blOut -match "(?:Protection Status|보호 상태):\\s*(?:Protection On|보호 켜짐|보호 설정)") { $blState = "Protected ($conv)" }
        elseif ($conv -match "(?:Fully Decrypted|완전히?\\s*(?:암호\\s*)?해독됨)") { $blState = "Off" }
        else { $blState = $conv }
      }
    } catch {}

    @{
      osBuild = $build
      osProductName = $osProductName
      osDisplayVersion = $osDisplayVer
      osUbr = $osUbr
      cpuModel = $cpuModel
      gpuSummary = $gpuSummary
      ramTotalGb = $ramTotal
      cFreeGb = $cFree
      cTotalGb = $cTotal
      cFreePercent = $cFreePct
      pendingReboot = [bool]$pending
      boardModel = $boardModel
      biosVersion = $biosVer
      biosDate = $biosDate
      ramSummary = $ramSummary
      secureBoot = $secBoot
      tpmSummary = $tpmSum
      bitLockerStatus = $blState
    } | ConvertTo-Json -Depth 2 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:WinPETelemetry');
  const data = extractJson(res.output);
  if (!res.success || !data) {
    return fetchSystemTelemetryOfflineWinPECmd(safeDrive, isWinPE);
  }
  const offName = data?.osProductName ? String(data.osProductName).trim() : '';
  return {
    osCaption: offName
      ? `${offName} (${safeDrive} · ${isWinPE ? 'WinPE' : 'Offline'})`
      : isWinPE
      ? `Windows Offline OS (${safeDrive} · WinPE)`
      : `Windows Offline OS (${safeDrive} · Multi-Boot)`,
    osBuild: data?.osBuild || 'Offline',
    osDisplayVersion: data?.osDisplayVersion ? String(data.osDisplayVersion) : undefined,
    osUbr: data?.osUbr ? String(data.osUbr) : undefined,
    cpuModel: data?.cpuModel ? String(data.cpuModel) : undefined,
    gpuSummary: data?.gpuSummary ? String(data.gpuSummary) : undefined,
    uptimeHours: 0,
    ramTotalGb: Number(data?.ramTotalGb || 0),
    ramUsedPercent: 0,
    cFreeGb: Number(data?.cFreeGb || 0),
    cTotalGb: Number(data?.cTotalGb || 0),
    cFreePercent: Number(data?.cFreePercent || 0),
    pendingReboot: Boolean(data?.pendingReboot),
    boardModel: data?.boardModel ? String(data.boardModel) : undefined,
    biosVersion: data?.biosVersion ? String(data.biosVersion) : undefined,
    biosDate: data?.biosDate ? String(data.biosDate) : undefined,
    ramSummary: data?.ramSummary ? String(data.ramSummary) : undefined,
    secureBoot: data?.secureBoot ? String(data.secureBoot) : undefined,
    tpmSummary: data?.tpmSummary ? String(data.tpmSummary) : undefined,
    bitLockerStatus: data?.bitLockerStatus ? String(data.bitLockerStatus) : undefined
  };
};

export const scanDomainOfflineWinPECmd = async (
  domain: ScanDomainId,
  depth: ScanDepth,
  safeDrive: string,
  skipHeavyChecks: boolean = false,
  psFailureReason?: string
): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const checks: ScanCheckDetail[] = [];
  const issues: ScanIssue[] = [];
  const bsodEvents: BsodEventRecord[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];
  const randKey = `${Date.now().toString(36).slice(-3)}_${Math.floor(100 + Math.random() * 899)}`;
  const sysKey = `AhBiCMD_SYS_${randKey}`;
  const swKey = `AhBiCMD_SW_${randKey}`;

  const labelMap: Record<ScanDomainId, { ko: string; en: string }> = {
    update_store: { ko: 'Windows Update', en: 'Windows Update' },
    network_dns: { ko: '네트워크 · DNS', en: 'Network & DNS' },
    bsod_driver: { ko: 'BSOD · 드라이버', en: 'BSOD & Driver' },
    apps_runtime: { ko: '앱 · 런타임', en: 'Apps & Runtime' },
    integrity_disk: { ko: '무결성 · 디스크', en: 'OS Integrity & Disk' },
    perf_power: { ko: '성능 · 전원', en: 'Perf & Power' },
    peripherals_audio: { ko: '주변장치 · 오디오', en: 'Peripherals & Audio' },
    security_shell: { ko: '보안 · 셸', en: 'Security & Shell' }
  };

  let cmdParts: string[] = [
    `@echo off`,
    `echo ==WIN_EXISTS==`,
    `if exist "${safeDrive}\\Windows\\System32" (echo YES) else (echo NO)`
  ];

  if (domain === 'update_store') {
    cmdParts.push(
      `echo ==PENDING==`,
      `if exist "${safeDrive}\\Windows\\WinSxS\\pending.xml" (echo YES) else (echo NO)`,
      `echo ==CATROOT==`,
      `if exist "${safeDrive}\\Windows\\System32\\catroot2" (echo YES) else (echo NO)`,
      `echo ==WUDIR==`,
      `if exist "${safeDrive}\\Windows\\SoftwareDistribution\\Download" (dir /-c /s "${safeDrive}\\Windows\\SoftwareDistribution\\Download" 2>nul)`,
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\wuauserv" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\BITS" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\CryptSvc" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\TrustedInstaller" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\wuauserv" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\BITS" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\CryptSvc" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\TrustedInstaller" /v Start 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`,
      `echo ==SW_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" (reg load HKLM\\${swKey} "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (echo LOADED=1 & (reg query "HKLM\\${swKey}\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending" >nul 2>&1 && echo CBS_PENDING=1) & (reg query "HKLM\\${swKey}\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootInProgress" >nul 2>&1 && echo CBS_PENDING=1) & reg query "HKLM\\${swKey}\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU" /v NoAutoUpdate 2>nul & reg query "HKLM\\${swKey}\\Policies\\Microsoft\\Windows\\WindowsUpdate" /v DisableWindowsUpdateAccess 2>nul & reg unload HKLM\\${swKey} >nul 2>&1))`
    );
    if (depth === 'deep') {
      cmdParts.push(
        `echo ==CBS_ERRS==`,
        `if exist "${safeDrive}\\Windows\\Logs\\CBS\\CBS.log" (findstr /i /c:", Error " /c:"0x800" "${safeDrive}\\Windows\\Logs\\CBS\\CBS.log" 2>nul | find /c /v "") else (echo 0)`,
        `echo ==PANTHER_ERRS==`,
        `if exist "${safeDrive}\\Windows\\Panther\\setuperr.log" (findstr /r "." "${safeDrive}\\Windows\\Panther\\setuperr.log" 2>nul | find /c /v "") else (if exist "${safeDrive}\\$WINDOWS.~BT\\Sources\\Panther\\setuperr.log" (findstr /r "." "${safeDrive}\\$WINDOWS.~BT\\Sources\\Panther\\setuperr.log" 2>nul | find /c /v "") else (echo 0))`
      );
    }
  } else if (domain === 'network_dns') {
    cmdParts.push(
      `echo ==HOSTS_CNT==`,
      `if exist "${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts" (findstr /r /v "^# ^[ ]*$ ^$" "${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts" 2>nul | find /c /v "") else (echo 0)`,
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\Dhcp" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\Dnscache" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\NlaSvc" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\Dhcp" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\Dnscache" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\NlaSvc" /v Start 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`
    );
  } else if (domain === 'bsod_driver') {
    cmdParts.push(
      `echo ==MINIDUMP_DIR==`,
      `if exist "${safeDrive}\\Windows\\Minidump" (dir /-c /a-d "${safeDrive}\\Windows\\Minidump\\*.dmp" 2>nul)`,
      `echo ==MEMDMP==`,
      `if exist "${safeDrive}\\Windows\\MEMORY.DMP" (dir /-c "${safeDrive}\\Windows\\MEMORY.DMP" 2>nul)`,
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Control\\CrashControl" /v CrashDumpEnabled 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\storahci" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\stornvme" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Control\\CrashControl" /v CrashDumpEnabled 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\storahci" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\stornvme" /v Start 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`,
      `echo ==WEVT_BSOD==`,
      `if exist "${safeDrive}\\Windows\\System32\\winevt\\Logs\\System.evtx" (wevtutil qe "${safeDrive}\\Windows\\System32\\winevt\\Logs\\System.evtx" /lf:true /q:"*[System[(EventID=1001 or EventID=41)]]" /c:12 /rd:true /f:text 2>nul)`
    );
    if (depth === 'deep') {
      cmdParts.push(
        `echo ==LKD_DIR==`,
        `if exist "${safeDrive}\\Windows\\LiveKernelReports" (dir /-c /s "${safeDrive}\\Windows\\LiveKernelReports\\*.dmp" 2>nul)`,
        `echo ==SETUPAPI_ERRS==`,
        `if exist "${safeDrive}\\Windows\\INF\\setupapi.dev.log" (findstr /i /c:"!!!  Error" /c:"Exit status: FAILURE" "${safeDrive}\\Windows\\INF\\setupapi.dev.log" 2>nul | find /c /v "") else (echo 0)`
      );
    }
  } else if (domain === 'integrity_disk') {
    cmdParts.push(
      `echo ==PENDING==`,
      `if exist "${safeDrive}\\Windows\\WinSxS\\pending.xml" (echo YES) else (echo NO)`,
      `echo ==DISKFREE==`,
      `fsutil volume diskfree ${safeDrive} 2>nul`,
      `echo ==BITLOCKER==`,
      `manage-bde -status ${safeDrive} 2>nul`,
      `echo ==RECYCLE==`,
      `if exist "${safeDrive}\\$Recycle.Bin" (dir /-c /s /a "${safeDrive}\\$Recycle.Bin" 2>nul)`,
      `echo ==WINRE==`,
      `if exist "${safeDrive}\\Windows\\System32\\Recovery\\Winre.wim" (echo YES) else (echo NO)`,
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Control\\SafeBoot\\Option" /v OptionValue 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Control\\SafeBoot\\Option" /v OptionValue 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`,
      `echo ==SW_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" (reg load HKLM\\${swKey} "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (echo LOADED=1 & reg unload HKLM\\${swKey} >nul 2>&1))`
    );
    if (depth === 'deep') {
      if (!skipHeavyChecks) {
        cmdParts.push(
          `echo ==DISM==`,
          `if exist "${safeDrive}\\Windows" (if not exist "${safeDrive}\\Windows\\Temp" mkdir "${safeDrive}\\Windows\\Temp" >nul 2>&1 & dism.exe /Image:${safeDrive}\\ /ScratchDir:"${safeDrive}\\Windows\\Temp" /Cleanup-Image /CheckHealth 2>&1 && echo DISM_EXIT=0 || echo DISM_EXIT=FAIL)`
        );
      }
      cmdParts.push(
        `echo ==BCD==`,
        `if exist "${safeDrive}\\Boot\\BCD" (bcdedit.exe /store "${safeDrive}\\Boot\\BCD" /enum 2>nul)`
      );
    }
  } else if (domain === 'perf_power') {
    cmdParts.push(
      `echo ==TEMP_DIR==`,
      `if exist "${safeDrive}\\Windows\\Temp" (dir /-c /s "${safeDrive}\\Windows\\Temp" 2>nul)`
    );
  } else if (domain === 'peripherals_audio') {
    cmdParts.push(
      `echo ==SPOOL_DIR==`,
      `if exist "${safeDrive}\\Windows\\System32\\spool\\PRINTERS" (dir /-c /a-d "${safeDrive}\\Windows\\System32\\spool\\PRINTERS" 2>nul)`,
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\Audiosrv" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\Spooler" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\Audiosrv" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\Spooler" /v Start 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`
    );
  } else if (domain === 'apps_runtime') {
    cmdParts.push(
      `echo ==WER_DIR==`,
      `if exist "${safeDrive}\\ProgramData\\Microsoft\\Windows\\WER" (dir /-c /s "${safeDrive}\\ProgramData\\Microsoft\\Windows\\WER" 2>nul)`
    );
    if (depth === 'deep') {
      cmdParts.push(
        `echo ==SW_HIVE==`,
        `if exist "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" (reg load HKLM\\${swKey} "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion\\ProfileList" 2>nul & reg unload HKLM\\${swKey} >nul 2>&1))`
      );
    }
  } else if (domain === 'security_shell') {
    cmdParts.push(
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\WinDefend" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\WinDefend" /v Start 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`,
      `echo ==SW_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" (reg load HKLM\\${swKey} "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${swKey}\\Policies\\Microsoft\\Windows Defender" /v DisableAntiSpyware 2>nul & reg query "HKLM\\${swKey}\\Policies\\Microsoft\\Windows Defender\\Real-Time Protection" /v DisableRealtimeMonitoring 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" /v EnableLUA 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" /v Shell 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows Defender\\Exclusions\\Paths" 2>nul & reg unload HKLM\\${swKey} >nul 2>&1))`
    );
  }

  if (depth === 'deep') {
    cmdParts.push(...buildExtendedLogOfflineCmdParts(domain, safeDrive));
  }

  const res = await systemApi.runCmd(cmdParts.join(' & ')).catch(() => null);
  const rawOut = String(res?.output || '');

  if (!isRealCmdResult(res) || !rawOut.includes('==WIN_EXISTS==')) {
    const errReason = psFailureReason || res?.error || 'WinPE 오프라인 CMD/PowerShell 프로브 실행에 실패했습니다.';
    checks.push({
      id: 'chk_winpe_probe_status',
      labelKo: `${labelMap[domain].ko} (WinPE 오프라인 프로브 ${safeDrive})`,
      labelEn: `${labelMap[domain].en} (WinPE Offline Probe ${safeDrive})`,
      measuredKo: errReason,
      measuredEn: res?.error || psFailureReason || 'WinPE offline probe failed',
      status: 'warning'
    });
    return {
      domain,
      totalChecks: checks.length,
      healthyCount: 0,
      healthPercent: computeDomainHealthPercent(checks),
      checks,
      issues,
      durationMs: Date.now() - startedAt
    };
  }

  const sec = extractCmdSections(rawOut);
  if ((sec.WIN_EXISTS || '').trim().toUpperCase().startsWith('NO')) {
    checks.push({
      id: 'chk_winpe_target_missing',
      labelKo: `대상 OS 경로 확인 (${safeDrive}\\Windows\\System32)`,
      labelEn: `Target OS Folder (${safeDrive}\\Windows\\System32)`,
      measuredKo: `${safeDrive}에 Windows 설치 폴더가 없습니다`,
      measuredEn: `No Windows folder found on ${safeDrive}`,
      status: 'failed'
    });
    issues.push({
      id: `winpe_no_os_on_drive_${domain}`,
      domain,
      severity: 'critical',
      titleKo: `선택된 드라이브(${safeDrive})에서 오프라인 Windows 설치를 찾을 수 없습니다`,
      titleEn: `No offline Windows installation found on drive ${safeDrive}`,
      evidenceKo: `${safeDrive}\\Windows\\System32 미검출 (잘못된 파티션/드라이브 문자 선택됨)`,
      evidenceEn: `${safeDrive}\\Windows\\System32 does not exist`,
      impactKo: 'WinPE에서 드라이브 문자가 재할당되었을 수 있습니다. 상단 "대상 OS" 목록 또는 "볼륨 재탐색"에서 실제 Windows 드라이브를 선택하세요.',
      impactEn: 'WinPE may have assigned a different drive letter. Click Refresh Drives and pick the volume holding Windows.',
      recommendedFixKey: 'dism',
      needsReboot: false,
      safeToBatch: false,
      estimatedSec: 10
    });
    return {
      domain,
      totalChecks: checks.length,
      healthyCount: 0,
      healthPercent: computeDomainHealthPercent(checks),
      checks,
      issues,
      durationMs: Date.now() - startedAt
    };
  }

  const sysText = sec.SYS_HIVE || '';
  const swText = sec.SW_HIVE || '';
  const cs = resolveCmdControlSet(sysText);
  const sysLoaded = /LOADED=1/i.test(sysText);
  const swLoaded = /LOADED=1/i.test(swText);

  if (domain === 'update_store') {
    const pendingXml = (sec.PENDING || '').includes('YES');
    const catExists = (sec.CATROOT || '').includes('YES');
    const wuMb = parseDirSummaryStats(sec.WUDIR || '').totalMb;
    const wuDisabled = parseRegStartDisabled(sysText, cs, ['wuauserv', 'BITS', 'CryptSvc', 'TrustedInstaller']).length > 0;
    const cbsPending = /CBS_PENDING=1/i.test(swText);
    const wuPolicyBlocked =
      /NoAutoUpdate\s+REG_DWORD\s+0x0*1\b/i.test(swText) ||
      /DisableWindowsUpdateAccess\s+REG_DWORD\s+0x0*1\b/i.test(swText);
    const hiveChecked = sysLoaded || swLoaded;

    checks.push(
      {
        id: 'chk_wu_svc',
        labelKo: `오프라인 ${safeDrive} 업데이트 서비스 시작 유형 (CMD 하이브)`,
        labelEn: `Offline ${safeDrive} Update Services Start Type (CMD Hive)`,
        measuredKo: !hiveChecked
          ? '하이브 마운트 생략'
          : wuDisabled
          ? '비활성(Start=4) 서비스 감지됨'
          : '정상 (wuauserv/BITS/CryptSvc 활성)',
        measuredEn: !hiveChecked ? 'Hive skipped' : wuDisabled ? 'Disabled (Start=4)' : 'Healthy in SYSTEM hive',
        status: wuDisabled ? 'failed' : 'passed'
      },
      {
        id: 'chk_wu_cache',
        labelKo: `${safeDrive}\\Windows\\SoftwareDistribution\\Download`,
        labelEn: `${safeDrive} WU Download Cache`,
        measuredKo: `${wuMb} MB`,
        measuredEn: `${wuMb} MB`,
        status: wuMb > 1536 ? 'warning' : 'passed'
      },
      {
        id: 'chk_crypt_svc',
        labelKo: `${safeDrive} Catroot2 서명 캐시 · CBS 대기열`,
        labelEn: `${safeDrive} Catroot2 & CBS Servicing Queue`,
        measuredKo: `${catExists ? 'Catroot2 확인' : 'Catroot2 없음'}${cbsPending ? ' · CBS 보류' : ''}`,
        measuredEn: `${catExists ? 'Catroot2 OK' : 'Missing'}${cbsPending ? ' · CBS Pending' : ''}`,
        status: cbsPending ? 'warning' : 'passed'
      }
    );
    if (wuPolicyBlocked) {
      checks.push({
        id: 'chk_wu_policy_hive',
        labelKo: `오프라인 SOFTWARE 하이브 업데이트 차단 정책`,
        labelEn: `Offline SOFTWARE Hive WU Policies`,
        measuredKo: 'NoAutoUpdate/DisableAccess 차단 감지',
        measuredEn: 'Blocking policy detected',
        status: 'warning'
      });
      issues.push({
        id: 'svc_wu_policy_offline',
        domain: 'update_store',
        severity: 'warning',
        titleKo: `${safeDrive} 오프라인 SOFTWARE 하이브에 Windows 업데이트 차단 정책이 설정되어 있습니다`,
        titleEn: `Windows Update policy block detected in offline SOFTWARE hive on ${safeDrive}`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SOFTWARE -> Policies\\WindowsUpdate`,
        evidenceEn: `Mounted SOFTWARE hive on ${safeDrive} showed blocking WU policies`,
        impactKo: '부팅 후 Windows Update 자동 확인 및 설치가 차단됩니다.',
        impactEn: 'Blocks Windows Update checks after OS boot.',
        recommendedFixKey: 'fixWUPolicies',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }
    if (wuDisabled) {
      issues.push({
        id: 'svc_wu_disabled_offline',
        domain: 'update_store',
        severity: 'critical',
        titleKo: `${safeDrive} 오프라인 SYSTEM 하이브에서 업데이트 핵심 서비스가 비활성(Start=4) 상태입니다`,
        titleEn: `Update services disabled (Start=4) in offline SYSTEM hive on ${safeDrive}`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> Services\\{wuauserv,BITS,CryptSvc,TrustedInstaller}`,
        evidenceEn: `Mounted SYSTEM hive on ${safeDrive} flagged Start=4`,
        impactKo: '정상 부팅 후에도 Windows Update 및 보안 패치가 동작하지 않습니다.',
        impactEn: 'Prevents Windows Update services from starting.',
        recommendedFixKey: 'fixWindowsUpdate',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }
    if (pendingXml) {
      checks.push({
        id: 'chk_wu_policy',
        labelKo: '오프라인 WinSxS pending.xml 부팅 잠금',
        labelEn: 'Offline WinSxS pending.xml Boot Lock',
        measuredKo: '잠금 파일 존재 (복구 필요)',
        measuredEn: 'Lock Present',
        status: 'failed'
      });
      issues.push({
        id: 'svc_wu_pending_winpe',
        domain: 'update_store',
        severity: 'critical',
        titleKo: `${safeDrive} 대상 OS에 업데이트 구성 실패 잠금(pending.xml)이 존재합니다`,
        titleEn: `Stale pending.xml update lock on offline OS (${safeDrive})`,
        evidenceKo: `${safeDrive}\\Windows\\WinSxS\\pending.xml 검출`,
        evidenceEn: `Detected at ${safeDrive}\\Windows\\WinSxS\\pending.xml`,
        impactKo: '정상 OS 부팅 시 "업데이트 구성 취소 중" 무한 루프의 직접적인 원인입니다.',
        impactEn: 'Directly triggers boot-time update rollback loops.',
        recommendedFixKey: 'deletePendingXml',
        needsReboot: true,
        safeToBatch: false,
        estimatedSec: 4
      });
    }
    if (wuMb > 1536) {
      issues.push({
        id: 'svc_wu_cache_bloat',
        domain: 'update_store',
        severity: 'info',
        titleKo: `${safeDrive} 업데이트 다운로드 캐시가 과도하게 누적됨 (${wuMb} MB)`,
        titleEn: `Bloated offline WU cache on ${safeDrive} (${wuMb} MB)`,
        evidenceKo: `${safeDrive}\\Windows\\SoftwareDistribution\\Download: ${wuMb} MB`,
        evidenceEn: `${safeDrive}\\Windows\\SoftwareDistribution\\Download: ${wuMb} MB`,
        impactKo: '손상된 업데이트 임시 파일을 비워 여유 공간과 패치 안정성을 회복합니다.',
        impactEn: 'Reclaims space and clears corrupt offline patch downloads.',
        recommendedFixKey: 'clearWUCache',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }
    if (depth === 'deep') {
      const cbsErrCnt = parseInt((sec.CBS_ERRS || '0').trim().split(/\s+/).pop() || '0', 10) || 0;
      const pantherCnt = parseInt((sec.PANTHER_ERRS || '0').trim().split(/\s+/).pop() || '0', 10) || 0;
      const totalLogErrs = cbsErrCnt + pantherCnt;
      checks.push({
        id: 'chk_cbs_panther_logs',
        labelKo: `오프라인 ${safeDrive} CBS · Panther 업그레이드 오류 로그 (심층)`,
        labelEn: `Offline ${safeDrive} CBS.log & Panther Logs (Deep)`,
        measuredKo: totalLogErrs > 0 ? `CBS ${cbsErrCnt}건 · Panther ${pantherCnt}건` : '오류 기록 없음',
        measuredEn: totalLogErrs > 0 ? `CBS ${cbsErrCnt} · Panther ${pantherCnt}` : 'No servicing errors',
        status: cbsErrCnt >= 6 || pantherCnt > 0 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (cbsErrCnt >= 6 || pantherCnt > 0) {
        issues.push({
          id: 'wu_cbs_panther_errors',
          domain: 'update_store',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 CBS 또는 Panther 업그레이드 로그에 최근 오류(${totalLogErrs}건)가 기록되었습니다`,
          titleEn: `Offline ${safeDrive} CBS / Panther logs contain ${totalLogErrs} servicing error(s)`,
          evidenceKo: `CBS 오류 ${cbsErrCnt}건 · Panther 오류 ${pantherCnt}건`,
          evidenceEn: `CBS ${cbsErrCnt} · Panther ${pantherCnt} error(s)`,
          impactKo: '부팅 전 업데이트 롤백 또는 구성 요소 저장소(WinSxS) 손상의 단서입니다.',
          impactEn: 'Indicates offline component store mismatch or feature upgrade rollback.',
          recommendedFixKey: 'dism',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 90
        });
      }
    }
  } else if (domain === 'network_dns') {
    const hostsLines = parseInt((sec.HOSTS_CNT || '0').trim().split(/\s+/).pop() || '0', 10) || 0;
    const netDisabled = parseRegStartDisabled(sysText, cs, ['Dhcp', 'Dnscache', 'NlaSvc']);
    checks.push(
      {
        id: 'chk_nlasvc',
        labelKo: `오프라인 ${safeDrive} 네트워크 서비스 시작 유형 (CMD 하이브)`,
        labelEn: `Offline ${safeDrive} Network Services Start Type (CMD Hive)`,
        measuredKo: netDisabled.length > 0 ? `비활성(Start=4): ${netDisabled.join(', ')}` : '정상 (SYSTEM 하이브)',
        measuredEn: netDisabled.length > 0 ? `Disabled: ${netDisabled.join(', ')}` : 'Healthy (SYSTEM hive)',
        status: netDisabled.length > 0 ? 'failed' : 'passed'
      },
      {
        id: 'chk_hosts_file',
        labelKo: `${safeDrive} 오프라인 Hosts 파일 변조 점검`,
        labelEn: `${safeDrive} Offline Hosts File Check`,
        measuredKo: `사용자 매핑 ${hostsLines}줄`,
        measuredEn: `${hostsLines} active host rule(s)`,
        status: hostsLines > 25 ? 'warning' : 'passed',
        deepOnly: depth === 'deep'
      }
    );
    if (netDisabled.length > 0) {
      issues.push({
        id: 'net_svc_disabled_offline',
        domain: 'network_dns',
        severity: 'critical',
        titleKo: `${safeDrive} 오프라인 SYSTEM 하이브에서 네트워크 서비스(${netDisabled.join(', ')})가 비활성화됨`,
        titleEn: `Network service(s) disabled in offline SYSTEM hive on ${safeDrive}: ${netDisabled.join(', ')}`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> Services\\{${netDisabled.join(',')}}\\Start = 4`,
        evidenceEn: `Mounted SYSTEM hive flagged Start=4 for ${netDisabled.join(', ')}`,
        impactKo: '부팅 후 인터넷 연결·IP 할당·DNS 해석이 실패합니다.',
        impactEn: 'Breaks IP assignment and DNS resolution after OS boot.',
        recommendedFixKey: 'repairServices',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }
    if (hostsLines > 25) {
      issues.push({
        id: 'net_hosts_bloat',
        domain: 'network_dns',
        severity: 'warning',
        titleKo: `${safeDrive} 오프라인 Hosts 파일에 과도한 사용자 정의 항목(${hostsLines}줄) 감지`,
        titleEn: `Offline Hosts file on ${safeDrive} contains ${hostsLines} overrides`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts 유효 라인 ${hostsLines}개`,
        evidenceEn: `${hostsLines} active lines in ${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts`,
        impactKo: '변조된 호스트 매핑이 업데이트·보안 서버 접속을 차단할 수 있습니다.',
        impactEn: 'May block OS update or security endpoints.',
        recommendedFixKey: 'resetHosts',
        needsReboot: false,
        safeToBatch: false,
        estimatedSec: 3
      });
    }
  } else if (domain === 'bsod_driver') {
    const miniStats = parseDirSummaryStats(sec.MINIDUMP_DIR || '');
    const memStats = parseDirSummaryStats(sec.MEMDMP || '');
    const dumpCount = miniStats.fileCount + memStats.fileCount;
    const dumpMb = Math.round((miniStats.totalMb + memStats.totalMb) * 10) / 10;
    const crashDumpMatch = sysText.match(/CrashDumpEnabled\s+REG_DWORD\s+0x([0-9a-fA-F]+)/i);
    const crashDumpEnabled = crashDumpMatch ? parseInt(crashDumpMatch[1], 16) : null;
    const bootDrvDisabled = parseRegStartDisabled(sysText, cs, ['storahci', 'stornvme']);

    const wevtText = sec.WEVT_BSOD || '';
    const hexCodes = Array.from(wevtText.matchAll(/(0x[0-9a-fA-F]{1,8})/g))
      .map((m) => normalizeBugCheckCode(m[1]))
      .filter((c) => c !== '0x00000000');
    const uniqueCodes = Array.from(new Set(hexCodes)).slice(0, 6);
    for (const code of uniqueCodes) {
      const cat = resolveBsodCatalogEntry(code);
      bsodEvents.push({
        code,
        symbol: cat.symbol,
        timestamp: 'Offline System.evtx',
        source: 'Offline System.evtx (wevtutil)',
        causeKo: cat.causeKo,
        causeEn: cat.causeEn,
        actionKo: cat.actionKo,
        actionEn: cat.actionEn,
        recommendedFixKey: cat.recommendedFixKey,
        severity: cat.severity
      });
    }

    checks.push(
      {
        id: 'chk_bsod_stop_codes',
        labelKo: `오프라인 ${safeDrive} System.evtx BSOD 스톱 코드 분석 (CMD)`,
        labelEn: `Offline ${safeDrive} System.evtx BSOD Stop Codes (CMD)`,
        measuredKo:
          bsodEvents.length > 0
            ? `${bsodEvents[0].code} (${bsodEvents[0].symbol})${bsodEvents.length > 1 ? ` 외 ${bsodEvents.length - 1}건` : ''}`
            : '감지된 코드 없음',
        measuredEn:
          bsodEvents.length > 0
            ? `${bsodEvents[0].code} (${bsodEvents[0].symbol})${bsodEvents.length > 1 ? ` +${bsodEvents.length - 1}` : ''}`
            : 'Clean',
        status: bsodEvents.length > 0 ? 'failed' : 'passed'
      },
      {
        id: 'chk_crash_dumps',
        labelKo: `오프라인 ${safeDrive} 크래시 메모리 덤프`,
        labelEn: `Offline ${safeDrive} Crash Dumps`,
        measuredKo: `${dumpMb} MB (${dumpCount}개)`,
        measuredEn: `${dumpMb} MB (${dumpCount} file(s))`,
        status: dumpMb > 0 ? 'warning' : 'passed'
      },
      {
        id: 'chk_crash_dump_cfg',
        labelKo: `오프라인 ${safeDrive} SYSTEM 하이브 CrashControl 덤프 설정`,
        labelEn: `Offline ${safeDrive} CrashControl Dump Config (Hive Mount)`,
        measuredKo: !sysLoaded
          ? '하이브 마운트 불가'
          : crashDumpEnabled === 0 || crashDumpEnabled === null
          ? '비활성(0)'
          : `활성 (모드 ${crashDumpEnabled})`,
        measuredEn: !sysLoaded ? 'Hive unavailable' : crashDumpEnabled === 0 || crashDumpEnabled === null ? 'Disabled' : `Enabled (${crashDumpEnabled})`,
        status: crashDumpEnabled === 0 || crashDumpEnabled === null ? 'warning' : 'passed'
      }
    );
    if (sysLoaded) {
      checks.push({
        id: 'chk_boot_storage_drivers',
        labelKo: `오프라인 ${safeDrive} 부팅 저장소 드라이버 (storahci · stornvme)`,
        labelEn: `Offline ${safeDrive} Boot Storage Drivers (Hive Mount)`,
        measuredKo: bootDrvDisabled.length > 0 ? `비활성(4): ${bootDrvDisabled.join(', ')}` : '정상 (Start != 4)',
        measuredEn: bootDrvDisabled.length > 0 ? `Disabled: ${bootDrvDisabled.join(', ')}` : 'Healthy',
        status: bootDrvDisabled.length > 0 ? 'failed' : 'passed'
      });
    }
    if (sysLoaded && (crashDumpEnabled === 0 || crashDumpEnabled === null)) {
      issues.push({
        id: 'bsod_minidump_disabled_offline',
        domain: 'bsod_driver',
        severity: 'info',
        titleKo: `${safeDrive} 오프라인 SYSTEM 하이브의 BSOD 미니덤프 기록이 꺼져 있습니다`,
        titleEn: `BSOD minidump logging disabled in offline SYSTEM hive on ${safeDrive}`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> CrashDumpEnabled = ${crashDumpEnabled ?? 'Unset'}`,
        evidenceEn: `Mounted SYSTEM hive showed CrashDumpEnabled=${crashDumpEnabled ?? 'Unset'}`,
        impactKo: '블루스크린 발생 시 .dmp 덤프가 기록되지 않아 원인 추적이 어렵습니다.',
        impactEn: 'No .dmp crash files will be written during BSODs.',
        recommendedFixKey: 'enableMinidump',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }
    for (const first of bsodEvents) {
      issues.push({
        id: `bsod_code_${first.code.toLowerCase()}`,
        domain: 'bsod_driver',
        severity: first.severity,
        titleKo: `오프라인 OS(${safeDrive})에서 BSOD 코드 감지: ${first.code} (${first.symbol})`,
        titleEn: `Offline OS (${safeDrive}) BSOD code: ${first.code} (${first.symbol})`,
        evidenceKo: first.source,
        evidenceEn: first.source,
        impactKo: `${first.causeKo}. ${first.actionKo}`,
        impactEn: `${first.causeEn}. ${first.actionEn}`,
        recommendedFixKey: first.recommendedFixKey,
        needsReboot: doesFixRequireReboot(first.recommendedFixKey),
        safeToBatch: first.recommendedFixKey !== 'dism' && first.recommendedFixKey !== 'clearPagefileOnShutdown',
        estimatedSec: first.recommendedFixKey === 'sfc' ? 45 : first.recommendedFixKey === 'dism' ? 90 : 15
      });
    }
    if (depth === 'deep') {
      const lkdStats = parseDirSummaryStats(sec.LKD_DIR || '');
      const saFails = parseInt((sec.SETUPAPI_ERRS || '0').trim().split(/\s+/).pop() || '0', 10) || 0;
      checks.push(
        {
          id: 'chk_livekernel_dumps',
          labelKo: `오프라인 ${safeDrive} LiveKernelReports 덤프 아카이브 (심층)`,
          labelEn: `Offline ${safeDrive} LiveKernelReports Watchdog Dumps (Deep)`,
          measuredKo: lkdStats.fileCount > 0 ? `${lkdStats.fileCount}개 (${lkdStats.totalMb} MB)` : '0개 (안정)',
          measuredEn: lkdStats.fileCount > 0 ? `${lkdStats.fileCount} dump(s) (${lkdStats.totalMb} MB)` : 'Clean',
          status: lkdStats.totalMb > 40 || lkdStats.fileCount >= 5 ? 'warning' : 'passed',
          deepOnly: true
        },
        {
          id: 'chk_setupapi_log',
          labelKo: `오프라인 ${safeDrive} setupapi.dev.log 드라이버 설치 오류 (심층)`,
          labelEn: `Offline ${safeDrive} setupapi.dev.log Install Failures (Deep)`,
          measuredKo: saFails > 0 ? `실패 로그 ${saFails}건` : '실패 기록 없음',
          measuredEn: saFails > 0 ? `${saFails} failure(s)` : 'Clean',
          status: saFails >= 2 ? 'warning' : 'passed',
          deepOnly: true
        }
      );
      if (saFails >= 2) {
        issues.push({
          id: 'drv_setupapi_failures',
          domain: 'bsod_driver',
          severity: 'warning',
          titleKo: `${safeDrive} setupapi.dev.log에 최근 장치 드라이버 설치 실패(${saFails}건)가 기록되었습니다`,
          titleEn: `${saFails} driver install failure(s) recorded in offline ${safeDrive} setupapi.dev.log`,
          evidenceKo: `${safeDrive}\\Windows\\INF\\setupapi.dev.log 최근 실패 기록 ${saFails}건`,
          evidenceEn: `${saFails} failure entries in setupapi.dev.log`,
          impactKo: '손상되었거나 호환되지 않는 드라이버 INF 설치 시도가 부팅/장치 인식 오류를 일으킬 수 있습니다.',
          impactEn: 'Failed PnP driver installations can cause device errors after boot.',
          recommendedFixKey: 'fixPnP',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
    }
  } else if (domain === 'integrity_disk') {
    const pendingXml = (sec.PENDING || '').includes('YES');
    const winreExists = (sec.WINRE || '').includes('YES');
    const bitLockerLocked = /(?:Lock Status|잠금 상태):\s*(?:Locked|잠김)/i.test(sec.BITLOCKER || '');
    const hiveOk = sysLoaded && swLoaded;
    const safeBootLocked = /OptionValue\s+REG_DWORD\s+0x0*[1-9]/i.test(sysText);
    const recycleMb = parseDirSummaryStats(sec.RECYCLE || '').totalMb;
    const dfNums = Array.from((sec.DISKFREE || '').matchAll(/:\s*(\d[\d,]*)/g)).map((m) => Number(m[1].replace(/,/g, '')));
    const cFreeGb = dfNums.length >= 1 ? Math.round((dfNums[0] / 1024 ** 3) * 10) / 10 : 999;

    checks.push(
      {
        id: 'chk_bitlocker_offline_lock',
        labelKo: `오프라인 ${safeDrive} BitLocker 잠금 상태`,
        labelEn: `Offline ${safeDrive} BitLocker Lock State`,
        measuredKo: bitLockerLocked ? '잠금 상태 (복구 키 해제 필요)' : '잠금 없음 (접근 가능)',
        measuredEn: bitLockerLocked ? 'Locked (Unlock required)' : 'Unlocked / Accessible',
        status: bitLockerLocked ? 'failed' : 'passed'
      },
      {
        id: 'chk_offline_hive_integrity',
        labelKo: `오프라인 ${safeDrive} 레지스트리 하이브(SYSTEM·SOFTWARE) 마운트`,
        labelEn: `Offline ${safeDrive} Registry Hives (SYSTEM·SOFTWARE)`,
        measuredKo: hiveOk
          ? safeBootLocked
            ? '마운트 정상 (단, SafeBoot 잠금 감지)'
            : '마운트·언로드 정상'
          : '일부 하이브 마운트 실패',
        measuredEn: hiveOk ? (safeBootLocked ? 'Mounted OK (SafeBoot lock)' : 'Mount/Unload Clean') : 'Hive mount issue',
        status: !hiveOk ? 'failed' : safeBootLocked ? 'warning' : 'passed'
      },
      {
        id: 'chk_pending_xml',
        labelKo: `오프라인 ${safeDrive} WinSxS\\pending.xml 잠금`,
        labelEn: `Offline ${safeDrive} WinSxS pending.xml`,
        measuredKo: pendingXml ? '잠금 존재 (복구 필요)' : '없음 (정상)',
        measuredEn: pendingXml ? 'Lock present' : 'Clean',
        status: pendingXml ? 'failed' : 'passed'
      },
      {
        id: 'chk_c_freespace',
        labelKo: `대상 드라이브(${safeDrive}) 여유 공간`,
        labelEn: `Target Drive (${safeDrive}) Free Space`,
        measuredKo: cFreeGb === 999 ? '확인 완료' : `${cFreeGb} GB 여유`,
        measuredEn: cFreeGb === 999 ? 'Checked' : `${cFreeGb} GB free`,
        status: cFreeGb < 10 ? 'failed' : cFreeGb < 20 ? 'warning' : 'passed'
      },
      {
        id: 'chk_recycle_bin',
        labelKo: `${safeDrive} 오프라인 휴지통 점유 용량`,
        labelEn: `${safeDrive} Offline Recycle Bin`,
        measuredKo: `${recycleMb} MB`,
        measuredEn: `${recycleMb} MB`,
        status: recycleMb > 4096 ? 'warning' : 'passed'
      }
    );

    if (depth === 'deep') {
      if (!skipHeavyChecks && sec.DISM !== undefined) {
        const dismText = sec.DISM || '';
        const dismCorrupt = /repairable|복구 가능|corrupted|손상/i.test(dismText);
        const dismFailedFlag = /DISM_EXIT=FAIL\b/i.test(dismText);
        const dismExitM = dismText.match(/DISM_EXIT=(\d+)/);
        const dismExit = dismExitM ? parseInt(dismExitM[1], 10) : (dismFailedFlag ? -1 : 0);
        checks.push({
          id: 'chk_dism_health',
          labelKo: `오프라인 DISM /Image:${safeDrive} 무결성 (CMD 심층)`,
          labelEn: `Offline DISM /Image:${safeDrive} CheckHealth (CMD Deep)`,
          measuredKo: dismCorrupt
            ? '복구 가능 손상 감지'
            : dismFailedFlag
              ? 'DISM 검사 경고 (비정상 종료)'
              : dismExit !== 0
                ? `DISM 검사 경고 (코드 ${dismExit})`
                : '정상 (Healthy)',
          measuredEn: dismCorrupt
            ? 'Repairable corruption'
            : dismFailedFlag
              ? 'DISM warning (non-zero exit)'
              : dismExit !== 0
                ? `DISM warning (${dismExit})`
                : 'Healthy',
          status: dismCorrupt ? 'failed' : dismExit !== 0 ? 'warning' : 'passed',
          deepOnly: true
        });
        if (dismCorrupt) {
          issues.push({
            id: 'int_dism_repairable',
            domain: 'integrity_disk',
            severity: 'critical',
            titleKo: `오프라인 OS(${safeDrive}) 구성 요소 저장소(DISM) 손상이 감지되었습니다`,
            titleEn: `Offline OS (${safeDrive}) DISM component store corruption flagged`,
            evidenceKo: `DISM /Image:${safeDrive}\\ /CheckHealth 손상 플래그`,
            evidenceEn: `DISM /Image:${safeDrive}\\ /CheckHealth flagged corruption`,
            impactKo: '부팅 실패 또는 시스템 파일 손상의 핵심 원인입니다.',
            impactEn: 'Critical OS corruption causing boot/system instability.',
            recommendedFixKey: 'dism',
            needsReboot: true,
            safeToBatch: false,
            estimatedSec: 90
          });
        }
      }
      checks.push({
        id: 'chk_winre_status',
        labelKo: `${safeDrive} WinRE 복구 이미지(Winre.wim) 존재 여부`,
        labelEn: `${safeDrive} WinRE Recovery Image`,
        measuredKo: winreExists ? '확인됨' : '복구 이미지 미검출',
        measuredEn: winreExists ? 'Present' : 'Missing Winre.wim',
        status: winreExists ? 'passed' : 'warning',
        deepOnly: true
      });
      const bcdText = sec.BCD || '';
      if (bcdText) {
        const bcdTest = /testsigning\s+(?:Yes|예)/i.test(bcdText);
        const bcdNoInt = /nointegritychecks\s+(?:Yes|예)/i.test(bcdText);
        const bcdRecOff = /recoveryenabled\s+(?:No|아니요)/i.test(bcdText);
        const flags: string[] = [];
        if (bcdTest) flags.push('testsigning=Yes');
        if (bcdNoInt) flags.push('nointegritychecks=Yes');
        if (bcdRecOff) flags.push('recoveryenabled=No');
        checks.push({
          id: 'chk_bcd_boot_config',
          labelKo: `오프라인 ${safeDrive} BCD 부트 스토어 플래그 (심층)`,
          labelEn: `Offline ${safeDrive} BCD Boot Flags (Deep)`,
          measuredKo: flags.length > 0 ? flags.join(', ') : '정상 (표준 부팅 플래그)',
          measuredEn: flags.length > 0 ? flags.join(', ') : 'Standard Boot Flags',
          status: flags.length > 0 ? 'warning' : 'passed',
          deepOnly: true
        });
      }
    }

    if (bitLockerLocked) {
      issues.push({
        id: 'int_bitlocker_locked_winpe',
        domain: 'integrity_disk',
        severity: 'critical',
        titleKo: `${safeDrive} 드라이브가 BitLocker로 잠겨 있어 오프라인 레지스트리·DISM 복구가 제한됩니다`,
        titleEn: `Drive ${safeDrive} is locked by BitLocker — offline hive and DISM repairs blocked`,
        evidenceKo: `manage-bde -status ${safeDrive} -> Lock Status: Locked`,
        evidenceEn: `manage-bde -status ${safeDrive} reported Locked`,
        impactKo: `WinPE 명령 프롬프트에서 "manage-bde -unlock ${safeDrive} -RecoveryPassword <키>"로 먼저 잠금을 해제해야 합니다.`,
        impactEn: `Run "manage-bde -unlock ${safeDrive} -RecoveryPassword <key>" in WinPE first.`,
        recommendedFixKey: 'dism',
        needsReboot: false,
        safeToBatch: false,
        estimatedSec: 10
      });
    }
    if (pendingXml) {
      issues.push({
        id: 'int_pending_xml',
        domain: 'integrity_disk',
        severity: 'critical',
        titleKo: `${safeDrive} 오프라인 WinSxS\\pending.xml 잠금 파일 제거 권장`,
        titleEn: `Remove offline WinSxS\\pending.xml on ${safeDrive}`,
        evidenceKo: `${safeDrive}\\Windows\\WinSxS\\pending.xml 파일 존재`,
        evidenceEn: `Found ${safeDrive}\\Windows\\WinSxS\\pending.xml`,
        impactKo: '부팅 롤백 루프를 끊고 정상 부팅을 복원할 수 있습니다.',
        impactEn: 'Breaks update rollback loops preventing OS boot.',
        recommendedFixKey: 'deletePendingXml',
        needsReboot: true,
        safeToBatch: false,
        estimatedSec: 4
      });
    }
  } else if (domain === 'perf_power') {
    const tempMb = parseDirSummaryStats(sec.TEMP_DIR || '').totalMb;
    checks.push({
      id: 'chk_temp_mb',
      labelKo: `오프라인 ${safeDrive}\\Windows\\Temp 누적 용량 (CMD)`,
      labelEn: `Offline ${safeDrive} Windows\\Temp Size (CMD)`,
      measuredKo: `${tempMb} MB`,
      measuredEn: `${tempMb} MB`,
      status: tempMb > 512 ? 'warning' : 'passed'
    });
  } else if (domain === 'peripherals_audio') {
    const jobs = parseDirSummaryStats(sec.SPOOL_DIR || '').fileCount;
    const disabledPeriph = parseRegStartDisabled(sysText, cs, ['Audiosrv', 'Spooler']);
    checks.push(
      {
        id: 'chk_spooler',
        labelKo: `오프라인 ${safeDrive} 인쇄 스풀러 대기열 (CMD)`,
        labelEn: `Offline ${safeDrive} Print Spooler Queue (CMD)`,
        measuredKo: `${jobs}개 파일`,
        measuredEn: `${jobs} file(s)`,
        status: jobs > 4 ? 'warning' : 'passed'
      },
      {
        id: 'chk_periph_hive_svc',
        labelKo: `오프라인 ${safeDrive} 오디오·스풀러 서비스 (CMD 하이브)`,
        labelEn: `Offline ${safeDrive} Audio & Spooler Start Type (CMD Hive)`,
        measuredKo: disabledPeriph.length > 0 ? `비활성(4): ${disabledPeriph.join(', ')}` : '정상 (SYSTEM 하이브)',
        measuredEn: disabledPeriph.length > 0 ? `Disabled: ${disabledPeriph.join(', ')}` : 'Healthy',
        status: disabledPeriph.length > 0 ? 'failed' : 'passed'
      }
    );
  } else if (domain === 'apps_runtime') {
    const werMb = parseDirSummaryStats(sec.WER_DIR || '').totalMb;
    checks.push({
      id: 'chk_wer_logs',
      labelKo: `오프라인 ${safeDrive} WER 오류 아카이브 (CMD)`,
      labelEn: `Offline ${safeDrive} WER Archive (CMD)`,
      measuredKo: `${werMb} MB`,
      measuredEn: `${werMb} MB`,
      status: werMb > 50 ? 'warning' : 'passed'
    });
    if (depth === 'deep') {
      const bakMatches = swText.match(/ProfileList\\[^\\\r\n]+\.bak\b/gi) || [];
      const offBakCnt = bakMatches.length;
      checks.push({
        id: 'chk_profile_list_bak',
        labelKo: `오프라인 ${safeDrive} 사용자 프로필(.bak) 하이브 점검 (CMD 심층)`,
        labelEn: `Offline ${safeDrive} User Profile (.bak) Hive Check (CMD Deep)`,
        measuredKo: offBakCnt > 0 ? `.bak 키 ${offBakCnt}개 감지` : '정상 (임시 프로필 없음)',
        measuredEn: offBakCnt > 0 ? `${offBakCnt} .bak key(s)` : 'Clean',
        status: offBakCnt > 0 ? 'failed' : 'passed',
        deepOnly: true
      });
      if (offBakCnt > 0) {
        issues.push({
          id: 'app_temp_profile_bak',
          domain: 'apps_runtime',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 SOFTWARE 하이브에서 손상된 사용자 프로필(.bak ${offBakCnt}개)이 감지되었습니다`,
          titleEn: `${offBakCnt} .bak user profile key(s) detected in offline SOFTWARE hive on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SOFTWARE -> ProfileList\\*.bak (${offBakCnt}개)`,
          evidenceEn: `Mounted offline SOFTWARE hive ProfileList\\*.bak count=${offBakCnt}`,
          impactKo: '부팅 후 임시 계정으로 로그인되어 바탕화면·문서가 사라진 것처럼 보일 수 있습니다.',
          impactEn: 'Will boot into a temporary Windows profile hiding user desktop and settings.',
          recommendedFixKey: 'repairServices',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 8
        });
      }
    }
  } else if (domain === 'security_shell') {
    const defServiceOff = parseRegStartDisabled(sysText, cs, ['WinDefend']).length > 0;
    const defPolicyOff =
      /DisableAntiSpyware\s+REG_DWORD\s+0x0*1\b/i.test(swText) ||
      /DisableRealtimeMonitoring\s+REG_DWORD\s+0x0*1\b/i.test(swText);
    const defDisabled = defServiceOff || defPolicyOff;
    const uacOff = /EnableLUA\s+REG_DWORD\s+0x0*0\b/i.test(swText);
    const shellMatch = swText.match(/Shell\s+REG_SZ\s+(.+)/i);
    const shellBad = Boolean(swLoaded && (!shellMatch || !shellMatch[1].toLowerCase().includes('explorer.exe')));

    checks.push(
      {
        id: 'chk_defender_offline_hive',
        labelKo: `오프라인 ${safeDrive} Defender · UAC 하이브 정책 (CMD 마운트)`,
        labelEn: `Offline ${safeDrive} Defender & UAC Policy (CMD Hive)`,
        measuredKo: defDisabled ? 'Defender 비활성/차단 감지' : uacOff ? 'UAC(EnableLUA=0) 비활성' : '정상 (SYSTEM·SOFTWARE 하이브)',
        measuredEn: defDisabled ? 'Defender disabled/blocked' : uacOff ? 'UAC disabled' : 'Healthy',
        status: defDisabled ? 'failed' : uacOff ? 'warning' : 'passed'
      },
      {
        id: 'chk_winlogon_shell_offline',
        labelKo: `오프라인 ${safeDrive} Winlogon 셸 무결성`,
        labelEn: `Offline ${safeDrive} Winlogon Shell Integrity`,
        measuredKo: shellBad ? '비정상 셸 경로 감지' : '정상 (explorer.exe)',
        measuredEn: shellBad ? 'Abnormal Shell path' : 'Valid (explorer.exe)',
        status: shellBad ? 'failed' : 'passed'
      }
    );
    if (defDisabled) {
      issues.push({
        id: 'sec_defender_offline',
        domain: 'security_shell',
        severity: 'warning',
        titleKo: `${safeDrive} 오프라인 하이브에서 Microsoft Defender 보호가 비활성화되어 있습니다`,
        titleEn: `Microsoft Defender disabled in offline registry hives on ${safeDrive}`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\config\\{SYSTEM,SOFTWARE}`,
        evidenceEn: `Mounted offline registry hives on ${safeDrive}`,
        impactKo: '정상 부팅 시 실시간 바이러스 방어가 동작하지 않을 수 있습니다.',
        impactEn: 'OS may boot without real-time malware protection.',
        recommendedFixKey: 'fixDefender',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }
  }

  if (depth === 'deep') {
    const extBundle = parseExtendedLogOfflineCmdBundle(domain, sec, safeDrive);
    if (extBundle.checks.length > 0) {
      checks.push(...extBundle.checks);
      issues.push(...extBundle.issues);
      diagnosticEvents.push(...extBundle.diagnosticEvents);
    }
  }

  return {
    domain,
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    bsodEvents: bsodEvents.length > 0 ? bsodEvents : undefined,
    diagnosticEvents: diagnosticEvents.length > 0 ? diagnosticEvents : undefined,
    durationMs: Date.now() - startedAt
  };
};

export const scanDomainOfflineWinPE = async (
  domain: ScanDomainId,
  depth: ScanDepth,
  targetDrive: string,
  skipHeavyChecks: boolean = false
): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const safeDrive = normalizeTargetDrive(targetDrive);
  if (useAppStore.getState().hasPowerShell === false) {
    return scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, 'PowerShell 미설치 (CMD 폴백 엔진 사용)');
  }
  const checks: ScanCheckDetail[] = [];
  const issues: ScanIssue[] = [];
  const bsodEvents: BsodEventRecord[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];
  const hiveHelpers = `
    function Get-OffRegVal {
      param([string]$SubPath, [string]$ValName)
      $rk = $null
      try {
        $rk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($SubPath, $false)
        if ($null -ne $rk) { return $rk.GetValue($ValName, $null) }
      } catch {} finally { if ($null -ne $rk) { $rk.Dispose() } }
      return $null
    }
    function Test-OffRegPath {
      param([string]$SubPath)
      $rk = $null
      try {
        $rk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($SubPath, $false)
        return ($null -ne $rk)
      } catch { return $false } finally { if ($null -ne $rk) { $rk.Dispose() } }
    }
    function Resolve-OffControlSet {
      param([string]$SysMountKey)
      $cur = Get-OffRegVal "$SysMountKey\\Select" "Current"
      if ($null -ne $cur) {
        $csN = [int]$cur
        if ($csN -ge 1 -and $csN -le 99) {
          $cand = ("ControlSet{0:D3}" -f $csN)
          if (Test-OffRegPath "$SysMountKey\\$cand") { return $cand }
        }
      }
      return "ControlSet001"
    }
  `.trim();
  const randId = `${Date.now().toString(36).slice(-4)}_${Math.floor(1000 + Math.random() * 8999)}`;

  if (domain === 'update_store') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      ${hiveHelpers}
      $pendingXml = Test-Path "$drv\\Windows\\WinSxS\\pending.xml"
      $wuMb = 0
      if (Test-Path "$drv\\Windows\\SoftwareDistribution\\Download") {
        $wuMb = [math]::Round(((Get-ChildItem "$drv\\Windows\\SoftwareDistribution\\Download" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $catExists = Test-Path "$drv\\Windows\\System32\\catroot2"
      $wuDisabled = $false; $wuPolicyBlocked = $false; $cbsPending = $false; $hiveChecked = $false
      $sysKey = "AhBiWU_SYS_${randId}"; $swKey = "AhBiWU_SW_${randId}"
      $sysLoaded = $false; $swLoaded = $false
      try {
        if (Test-Path "$drv\\Windows\\System32\\config\\SYSTEM") {
          $null = & reg.exe load "HKLM\\$sysKey" "$drv\\Windows\\System32\\config\\SYSTEM" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $sysLoaded = $true; $hiveChecked = $true
            $cs = Resolve-OffControlSet $sysKey
            foreach ($sn in @('wuauserv','BITS','CryptSvc','TrustedInstaller')) {
              $st = Get-OffRegVal "$sysKey\\$cs\\Services\\$sn" "Start"
              if ($null -ne $st -and [int]$st -eq 4) { $wuDisabled = $true }
            }
          }
        }
        if (Test-Path "$drv\\Windows\\System32\\config\\SOFTWARE") {
          $null = & reg.exe load "HKLM\\$swKey" "$drv\\Windows\\System32\\config\\SOFTWARE" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $swLoaded = $true; $hiveChecked = $true
            $cbsPending = (Test-OffRegPath "$swKey\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending") -or (Test-OffRegPath "$swKey\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootInProgress")
            $noAu = Get-OffRegVal "$swKey\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU" "NoAutoUpdate"
            $disWu = Get-OffRegVal "$swKey\\Policies\\Microsoft\\Windows\\WindowsUpdate" "DisableWindowsUpdateAccess"
            if (([int]($noAu)) -eq 1 -or ([int]($disWu)) -eq 1) { $wuPolicyBlocked = $true }
          }
        }
      } finally {
        [gc]::Collect(); [gc]::WaitForPendingFinalizers()
        if ($sysLoaded) { & reg.exe unload "HKLM\\$sysKey" 2>&1 | Out-Null }
        if ($swLoaded) { & reg.exe unload "HKLM\\$swKey" 2>&1 | Out-Null }
      }
      $cbsErrCnt = 0; $pantherErrCnt = 0; $cbsSample = ""; $pantherSample = ""
      if ("${depth}" -eq "deep") {
        try {
          $cbsPath = "$drv\\Windows\\Logs\\CBS\\CBS.log"
          if (Test-Path $cbsPath) {
            $cbsLines = @(Get-Content $cbsPath -Tail 220 -ErrorAction SilentlyContinue | Where-Object { $_ -match ",\\s*Error\\s+" -or $_ -match "HRESULT\\s*=\\s*0x800[0-9a-fA-F]{5}" })
            $cbsErrCnt = $cbsLines.Count
            if ($cbsErrCnt -gt 0) {
              $lastCbs = [string]($cbsLines | Select-Object -Last 1)
              $cbsSample = if ($lastCbs.Length -gt 140) { $lastCbs.Substring(0, 140) } else { $lastCbs }
            }
          }
          foreach ($pLog in @((Join-Path $drv '$WINDOWS.~BT\\Sources\\Panther\\setuperr.log'), "$drv\\Windows\\Panther\\setuperr.log")) {
            if (Test-Path $pLog) {
              $pLines = @(Get-Content $pLog -Tail 80 -ErrorAction SilentlyContinue | Where-Object { $_.Trim().Length -gt 8 })
              $pantherErrCnt += $pLines.Count
              if (-not $pantherSample -and $pLines.Count -gt 0) {
                $lastP = [string]($pLines | Select-Object -Last 1)
                $pantherSample = if ($lastP.Length -gt 140) { $lastP.Substring(0, 140) } else { $lastP }
              }
            }
          }
        } catch {}
      }
      @{
        pendingXml = [bool]$pendingXml
        wuMb = $wuMb
        catExists = [bool]$catExists
        wuDisabled = [bool]$wuDisabled
        wuPolicyBlocked = [bool]$wuPolicyBlocked
        cbsPending = [bool]$cbsPending
        hiveChecked = [bool]$hiveChecked
        cbsLogErrCount = $cbsErrCnt
        pantherErrCount = $pantherErrCnt
        cbsLogSample = $cbsSample
        pantherSample = $pantherSample
      } | ConvertTo-Json -Depth 2 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:UpdateStore');
    const parsed = extractJson(res.output);
    if (!res.success || !parsed) {
      return await scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, res.error);
    } else {
      const pendingXml = Boolean(parsed.pendingXml);
      const wuMb = Number(parsed.wuMb || 0);
      const wuDisabled = Boolean(parsed.wuDisabled);
      const wuPolicyBlocked = Boolean(parsed.wuPolicyBlocked);
      const cbsPending = Boolean(parsed.cbsPending);
      const hiveChecked = Boolean(parsed.hiveChecked);
      checks.push(
        {
          id: 'chk_wu_svc',
          labelKo: `오프라인 ${safeDrive} 업데이트 서비스 시작 유형 (하이브 마운트)`,
          labelEn: `Offline ${safeDrive} Update Services Start Type (Hive Mount)`,
          measuredKo: !hiveChecked
            ? '하이브 마운트 생략 (이미지 경로)'
            : wuDisabled
            ? '비활성(Start=4) 서비스 감지됨'
            : '정상 (wuauserv/BITS/CryptSvc 활성)',
          measuredEn: !hiveChecked
            ? 'Hive mount skipped'
            : wuDisabled
            ? 'Disabled (Start=4) detected'
            : 'Healthy in SYSTEM hive',
          status: wuDisabled ? 'failed' : 'passed'
        },
        {
          id: 'chk_wu_cache',
          labelKo: `${safeDrive}\\Windows\\SoftwareDistribution\\Download`,
          labelEn: `${safeDrive} WU Download Cache`,
          measuredKo: `${wuMb} MB`,
          measuredEn: `${wuMb} MB`,
          status: wuMb > 1536 ? 'warning' : 'passed'
        },
        {
          id: 'chk_crypt_svc',
          labelKo: `${safeDrive} Catroot2 서명 캐시 · CBS 대기열`,
          labelEn: `${safeDrive} Catroot2 & CBS Servicing Queue`,
          measuredKo: `${parsed.catExists ? 'Catroot2 확인' : 'Catroot2 없음'}${cbsPending ? ' · CBS 보류' : ''}`,
          measuredEn: `${parsed.catExists ? 'Catroot2 OK' : 'Missing'}${cbsPending ? ' · CBS Pending' : ''}`,
          status: cbsPending ? 'warning' : 'passed'
        }
      );
      if (wuPolicyBlocked) {
        checks.push({
          id: 'chk_wu_policy_hive',
          labelKo: `오프라인 SOFTWARE 하이브 업데이트 차단 정책`,
          labelEn: `Offline SOFTWARE Hive WU Policies`,
          measuredKo: 'NoAutoUpdate/DisableAccess 차단 감지',
          measuredEn: 'Blocking policy detected',
          status: 'warning'
        });
        issues.push({
          id: 'svc_wu_policy_offline',
          domain: 'update_store',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 SOFTWARE 하이브에 Windows 업데이트 차단 정책이 설정되어 있습니다`,
          titleEn: `Windows Update policy block detected in offline SOFTWARE hive on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SOFTWARE -> Policies\\WindowsUpdate`,
          evidenceEn: `Mounted SOFTWARE hive on ${safeDrive} showed blocking WU policies`,
          impactKo: '부팅 후 Windows Update 자동 확인 및 설치가 차단됩니다.',
          impactEn: 'Blocks Windows Update checks after OS boot.',
          recommendedFixKey: 'fixWUPolicies',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }
      if (wuDisabled) {
        issues.push({
          id: 'svc_wu_disabled_offline',
          domain: 'update_store',
          severity: 'critical',
          titleKo: `${safeDrive} 오프라인 SYSTEM 하이브에서 업데이트 핵심 서비스가 비활성(Start=4) 상태입니다`,
          titleEn: `Update services disabled (Start=4) in offline SYSTEM hive on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> Services\\{wuauserv,BITS,CryptSvc,TrustedInstaller}`,
          evidenceEn: `Mounted SYSTEM hive on ${safeDrive} flagged Start=4`,
          impactKo: '정상 부팅 후에도 Windows Update 및 보안 패치가 동작하지 않습니다.',
          impactEn: 'Prevents Windows Update services from starting.',
          recommendedFixKey: 'fixWindowsUpdate',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
      if (pendingXml) {
        checks.push({
          id: 'chk_wu_policy',
          labelKo: '오프라인 WinSxS pending.xml 부팅 잠금',
          labelEn: 'Offline WinSxS pending.xml Boot Lock',
          measuredKo: '잠금 파일 존재 (복구 필요)',
          measuredEn: 'Lock Present',
          status: 'failed'
        });
        issues.push({
          id: 'svc_wu_pending_winpe',
          domain: 'update_store',
          severity: 'critical',
          titleKo: `${safeDrive} 대상 OS에 업데이트 구성 실패 잠금(pending.xml)이 존재합니다`,
          titleEn: `Stale pending.xml update lock on offline OS (${safeDrive})`,
          evidenceKo: `${safeDrive}\\Windows\\WinSxS\\pending.xml 검출`,
          evidenceEn: `Detected at ${safeDrive}\\Windows\\WinSxS\\pending.xml`,
          impactKo: '정상 OS 부팅 시 "업데이트 구성 취소 중" 무한 루프의 직접적인 원인입니다.',
          impactEn: 'Directly triggers boot-time update rollback loops.',
          recommendedFixKey: 'deletePendingXml',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 4
        });
      }
      if (wuMb > 1536) {
        issues.push({
          id: 'svc_wu_cache_bloat',
          domain: 'update_store',
          severity: 'info',
          titleKo: `${safeDrive} 업데이트 다운로드 캐시가 과도하게 누적됨 (${wuMb} MB)`,
          titleEn: `Bloated offline WU cache on ${safeDrive} (${wuMb} MB)`,
          evidenceKo: `${safeDrive}\\Windows\\SoftwareDistribution\\Download: ${wuMb} MB`,
          evidenceEn: `${safeDrive}\\Windows\\SoftwareDistribution\\Download: ${wuMb} MB`,
          impactKo: '손상된 업데이트 임시 파일을 비워 여유 공간과 패치 안정성을 회복합니다.',
          impactEn: 'Reclaims space and clears corrupt offline patch downloads.',
          recommendedFixKey: 'clearWUCache',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
      if (depth === 'deep') {
        const cbsErrCnt = Number(parsed.cbsLogErrCount || 0);
        const pantherCnt = Number(parsed.pantherErrCount || 0);
        const totalLogErrs = cbsErrCnt + pantherCnt;
        checks.push({
          id: 'chk_cbs_panther_logs',
          labelKo: `오프라인 ${safeDrive} CBS · Panther 업그레이드 오류 로그 (심층)`,
          labelEn: `Offline ${safeDrive} CBS.log & Panther Logs (Deep)`,
          measuredKo: totalLogErrs > 0 ? `CBS ${cbsErrCnt}건 · Panther ${pantherCnt}건` : '오류 기록 없음',
          measuredEn: totalLogErrs > 0 ? `CBS ${cbsErrCnt} · Panther ${pantherCnt}` : 'No servicing errors',
          status: cbsErrCnt >= 6 || pantherCnt > 0 ? 'warning' : 'passed',
          deepOnly: true
        });
        if (cbsErrCnt >= 6 || pantherCnt > 0) {
          issues.push({
            id: 'wu_cbs_panther_errors',
            domain: 'update_store',
            severity: 'warning',
            titleKo: `${safeDrive} 오프라인 CBS 또는 Panther 업그레이드 로그에 최근 오류(${totalLogErrs}건)가 기록되었습니다`,
            titleEn: `Offline ${safeDrive} CBS / Panther logs contain ${totalLogErrs} servicing error(s)`,
            evidenceKo: parsed.pantherSample
              ? `Panther setuperr.log: ${parsed.pantherSample}`
              : `CBS.log 최근 오류: ${parsed.cbsLogSample || `${cbsErrCnt}건`}`,
            evidenceEn: parsed.pantherSample
              ? `Panther: ${parsed.pantherSample}`
              : `CBS.log: ${parsed.cbsLogSample || `${cbsErrCnt} error lines`}`,
            impactKo: '부팅 전 업데이트 롤백 또는 구성 요소 저장소(WinSxS) 손상의 단서입니다.',
            impactEn: 'Indicates offline component store mismatch or feature upgrade rollback.',
            recommendedFixKey: 'dism',
            needsReboot: true,
            safeToBatch: false,
            estimatedSec: 90
          });
        }
      }
    }
  } else if (domain === 'network_dns') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      ${hiveHelpers}
      $hostsLines = 0
      if (Test-Path "$drv\\Windows\\System32\\drivers\\etc\\hosts") {
        $hostsLines = @(Get-Content "$drv\\Windows\\System32\\drivers\\etc\\hosts" | Where-Object { $_.Trim() -and -not $_.Trim().StartsWith("#") }).Count
      }
      $netSvcDisabled = @()
      $sysKey = "AhBiNET_SYS_${randId}"
      $sysLoaded = $false
      try {
        if (Test-Path "$drv\\Windows\\System32\\config\\SYSTEM") {
          $null = & reg.exe load "HKLM\\$sysKey" "$drv\\Windows\\System32\\config\\SYSTEM" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $sysLoaded = $true
            $cs = Resolve-OffControlSet $sysKey
            foreach ($sn in @('Dhcp','Dnscache','NlaSvc')) {
              $st = Get-OffRegVal "$sysKey\\$cs\\Services\\$sn" "Start"
              if ($null -ne $st -and [int]$st -eq 4) { $netSvcDisabled += $sn }
            }
          }
        }
      } finally {
        [gc]::Collect(); [gc]::WaitForPendingFinalizers()
        if ($sysLoaded) { & reg.exe unload "HKLM\\$sysKey" 2>&1 | Out-Null }
      }
      @{ hostsCustomLines = $hostsLines; netSvcDisabled = @($netSvcDisabled) } | ConvertTo-Json -Depth 2 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:NetworkDns');
    const d = extractJson(res.output);
    if (!res.success || !d) {
      return await scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, res.error);
    } else {
      const hostsLines = Number(d.hostsCustomLines || 0);
      const netDisabled: string[] = Array.isArray(d.netSvcDisabled) ? d.netSvcDisabled : [];
      checks.push(
        {
          id: 'chk_nlasvc',
          labelKo: `오프라인 ${safeDrive} 네트워크 서비스 시작 유형 (Dhcp · Dnscache · NlaSvc)`,
          labelEn: `Offline ${safeDrive} Network Services Start Type (Hive Mount)`,
          measuredKo: netDisabled.length > 0 ? `비활성(Start=4): ${netDisabled.join(', ')}` : '정상 (SYSTEM 하이브)',
          measuredEn: netDisabled.length > 0 ? `Disabled: ${netDisabled.join(', ')}` : 'Healthy (SYSTEM hive)',
          status: netDisabled.length > 0 ? 'failed' : 'passed'
        },
        {
          id: 'chk_hosts_file',
          labelKo: `${safeDrive} 오프라인 Hosts 파일 변조 점검`,
          labelEn: `${safeDrive} Offline Hosts File Check`,
          measuredKo: `사용자 매핑 ${hostsLines}줄`,
          measuredEn: `${hostsLines} active host rule(s)`,
          status: hostsLines > 25 ? 'warning' : 'passed',
          deepOnly: depth === 'deep'
        }
      );
      if (netDisabled.length > 0) {
        issues.push({
          id: 'net_svc_disabled_offline',
          domain: 'network_dns',
          severity: 'critical',
          titleKo: `${safeDrive} 오프라인 SYSTEM 하이브에서 네트워크 서비스(${netDisabled.join(', ')})가 비활성화됨`,
          titleEn: `Network service(s) disabled in offline SYSTEM hive on ${safeDrive}: ${netDisabled.join(', ')}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> Services\\{${netDisabled.join(',')}}\\Start = 4`,
          evidenceEn: `Mounted SYSTEM hive flagged Start=4 for ${netDisabled.join(', ')}`,
          impactKo: '부팅 후 인터넷 연결·IP 할당·DNS 해석이 실패합니다.',
          impactEn: 'Breaks IP assignment and DNS resolution after OS boot.',
          recommendedFixKey: 'repairServices',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
      if (hostsLines > 25) {
        issues.push({
          id: 'net_hosts_bloat',
          domain: 'network_dns',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 Hosts 파일에 과도한 사용자 정의 항목(${hostsLines}줄) 감지`,
          titleEn: `Offline Hosts file on ${safeDrive} contains ${hostsLines} overrides`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts 유효 라인 ${hostsLines}개`,
          evidenceEn: `${hostsLines} active lines in ${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts`,
          impactKo: '변조된 호스트 매핑이 업데이트·보안 서버 접속을 차단할 수 있습니다.',
          impactEn: 'May block OS update or security endpoints.',
          recommendedFixKey: 'resetHosts',
          needsReboot: false,
          safeToBatch: false,
          estimatedSec: 3
        });
      }
    }
  } else if (domain === 'bsod_driver') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      ${hiveHelpers}
      $dumpCount = 0; $dumpMb = 0
      $dmps = @()
      if (Test-Path "$drv\\Windows\\Minidump") {
        $dmps = @(Get-ChildItem "$drv\\Windows\\Minidump\\*.dmp" -File)
        $dumpCount = $dmps.Count
        $dumpMb += [math]::Round((($dmps | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      if (Test-Path "$drv\\Windows\\MEMORY.DMP") {
        $dumpCount += 1
        $dumpMb += [math]::Round(((Get-Item "$drv\\Windows\\MEMORY.DMP").Length) / 1MB, 1)
      }
      $crashDumpEnabled = $null
      $bootDrvDisabled = @()
      $hiveMounted = $false
      $sysKey = "AhBiBSOD_SYS_${randId}"
      $sysLoaded = $false
      try {
        if (Test-Path "$drv\\Windows\\System32\\config\\SYSTEM") {
          $null = & reg.exe load "HKLM\\$sysKey" "$drv\\Windows\\System32\\config\\SYSTEM" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $sysLoaded = $true; $hiveMounted = $true
            $cs = Resolve-OffControlSet $sysKey
            $crashDumpEnabled = Get-OffRegVal "$sysKey\\$cs\\Control\\CrashControl" "CrashDumpEnabled"
            foreach ($bd in @('storahci','stornvme')) {
              $st = Get-OffRegVal "$sysKey\\$cs\\Services\\$bd" "Start"
              if ($null -ne $st -and [int]$st -eq 4) { $bootDrvDisabled += $bd }
            }
          }
        }
      } finally {
        [gc]::Collect(); [gc]::WaitForPendingFinalizers()
        if ($sysLoaded) { & reg.exe unload "HKLM\\$sysKey" 2>&1 | Out-Null }
      }
      $evtxPath = "$drv\\Windows\\System32\\winevt\\Logs\\System.evtx"
      $bsodRecords = New-Object System.Collections.ArrayList
      ${psDateFilterPrelude('$winpeBsodCutoff', getEffectiveDomainEventCutoff('bsod_driver').bsodCutoffIso)}
      $winpeBsodExcluded = 0
      if (Test-Path $evtxPath) {
        $evtsAll = @(Get-WinEvent -Path $evtxPath -MaxEvents 300 | Where-Object { ($_.Id -eq 1001 -and $_.ProviderName -match "BugCheck|WER-SystemErrorReporting") -or ($_.Id -eq 41 -and $_.ProviderName -match "Kernel-Power") })
        if ($winpeBsodCutoff -ne $null) {
          $winpeBsodExcluded = @($evtsAll | Where-Object { $_.TimeCreated -le $winpeBsodCutoff }).Count
          $evts = @($evtsAll | Where-Object { $_.TimeCreated -gt $winpeBsodCutoff } | Select-Object -First 15)
        } else {
          $evts = @($evtsAll | Select-Object -First 15)
        }
        foreach ($e in $evts) {
          if ($e.Id -eq 1001) {
            $eMsg = [string]$e.Message
            $normCode = ''
            $params = ''
            $dumpFile = ''
            if ($eMsg -match '(0x[0-9a-fA-F]{1,8})\\s*\\(([^)]*)\\)') {
              $normCode = ('0x' + $Matches[1].Substring(2).ToUpper().PadLeft(8, '0'))
              $params = $Matches[2].Trim()
            } elseif ($eMsg -match '(0x[0-9a-fA-F]{1,8})') {
              $normCode = ('0x' + $Matches[1].Substring(2).ToUpper().PadLeft(8, '0'))
            } else {
              try {
                $x = [xml]$e.ToXml()
                $p1 = ($x.Event.EventData.Data | Select-Object -First 1).'#text'
                if ($p1 -match '0x([0-9a-fA-F]{1,8})') {
                  $normCode = ('0x' + $Matches[1].ToUpper().PadLeft(8, '0'))
                }
              } catch {}
            }
            if ($normCode -and $normCode -ne '0x00000000') {
              if ($eMsg -match '([A-Za-z]:\\\\[^\\r\\n]+?\\.dmp)') { $dumpFile = $Matches[1].Trim() }
              [void]$bsodRecords.Add(@{
                code = $normCode
                timestamp = $e.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
                source = 'Offline System.evtx (BugCheck 1001)'
                parameters = $params
                dumpFile = $dumpFile
              })
            }
          } elseif ($e.Id -eq 41) {
            try {
              $xml = [xml]$e.ToXml()
              $dataNodes = $xml.Event.EventData.Data
              $bcNode = $dataNodes | Where-Object { $_.Name -eq 'BugcheckCode' } | Select-Object -First 1
              if ($bcNode -and [int64]$bcNode.'#text' -ne 0) {
                $bcInt = [uint32]([int64]$bcNode.'#text')
                $normCode = ('0x{0:X8}' -f $bcInt)
                $p1 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter1' } | Select-Object -First 1).'#text'
                $p2 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter2' } | Select-Object -First 1).'#text'
                $p3 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter3' } | Select-Object -First 1).'#text'
                $p4 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter4' } | Select-Object -First 1).'#text'
                $params = (@($p1, $p2, $p3, $p4) | Where-Object { $_ }) -join ', '
                $ts = $e.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
                $already = $bsodRecords | Where-Object { $_.code -eq $normCode -and $_.timestamp.Length -ge 13 -and $ts.Length -ge 13 -and $_.timestamp.Substring(0, 13) -eq $ts.Substring(0, 13) }
                if (-not $already) {
                  [void]$bsodRecords.Add(@{
                    code = $normCode
                    timestamp = $ts
                    source = 'Offline System.evtx (Kernel-Power 41)'
                    parameters = $params
                    dumpFile = ''
                  })
                }
              }
            } catch {}
          }
        }
      }
      if ($dmps.Count -gt 0) {
        $filteredDmps = $dmps
        if ($winpeBsodCutoff -ne $null) {
          $winpeBsodExcluded += @($dmps | Where-Object { $_.LastWriteTime -le $winpeBsodCutoff }).Count
          $filteredDmps = @($dmps | Where-Object { $_.LastWriteTime -gt $winpeBsodCutoff })
        }
        foreach ($df in ($filteredDmps | Sort-Object LastWriteTime -Descending | Select-Object -First 6)) {
          try {
            $fs = [System.IO.File]::OpenRead($df.FullName)
            try {
              $buf = New-Object byte[] 96
              $readLen = $fs.Read($buf, 0, 96)
              if ($readLen -ge 64) {
                $sig = [System.Text.Encoding]::ASCII.GetString($buf, 0, 8)
                if ($sig -eq 'PAGEDU64' -or $sig -eq 'PAGEDUMP') {
                  $bcVal = [BitConverter]::ToUInt32($buf, 0x38)
                  if ($bcVal -ne 0) {
                    $normCode = ('0x{0:X8}' -f $bcVal)
                    $dmpParams = ''
                    if ($sig -eq 'PAGEDU64' -and $readLen -ge 96) {
                      $dp1 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x40))
                      $dp2 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x48))
                      $dp3 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x50))
                      $dp4 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x58))
                      $dmpParams = "$dp1, $dp2, $dp3, $dp4"
                    } elseif ($sig -eq 'PAGEDUMP' -and $readLen -ge 76) {
                      $dp1 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x3C))
                      $dp2 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x40))
                      $dp3 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x44))
                      $dp4 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x48))
                      $dmpParams = "$dp1, $dp2, $dp3, $dp4"
                    }
                    $dts = $df.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
                    $alreadyDmp = $bsodRecords | Where-Object { $_.code -eq $normCode -and $_.timestamp.Length -ge 13 -and $dts.Length -ge 13 -and $_.timestamp.Substring(0, 13) -eq $dts.Substring(0, 13) }
                    if (-not $alreadyDmp) {
                      [void]$bsodRecords.Add(@{
                        code = $normCode
                        timestamp = $dts
                        source = 'Offline Minidump (.dmp Header)'
                        parameters = $dmpParams
                        dumpFile = $df.FullName
                      })
                    }
                  }
                }
              }
            } finally {
              $fs.Close()
            }
          } catch {}
        }
      }
      $lkdCount = 0; $lkdMb = 0; $setupApiFails = 0
      if ("${depth}" -eq "deep") {
        try {
          if (Test-Path "$drv\\Windows\\LiveKernelReports") {
            $lkdFiles = @(Get-ChildItem "$drv\\Windows\\LiveKernelReports" -Recurse -File -Filter "*.dmp" -ErrorAction SilentlyContinue)
            $lkdCount = $lkdFiles.Count
            $lkdMb = [math]::Round((($lkdFiles | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
          }
          $saPath = "$drv\\Windows\\INF\\setupapi.dev.log"
          if (Test-Path $saPath) {
            $saLines = @(Get-Content $saPath -Tail 250 -ErrorAction SilentlyContinue | Where-Object { $_ -match "!!!\\s+Error" -or $_ -match "Exit status:\\s+FAILURE" })
            $setupApiFails = $saLines.Count
          }
        } catch {}
      }
      @{
        dumpCount = $dumpCount
        dumpMb = $dumpMb
        bsodRecords = @($bsodRecords.ToArray())
        bsodExcludedCount = $winpeBsodExcluded
        crashDumpEnabled = $crashDumpEnabled
        bootDrvDisabled = @($bootDrvDisabled)
        hiveMounted = [bool]$hiveMounted
        lkdCount = $lkdCount
        lkdMb = $lkdMb
        setupApiFails = $setupApiFails
      } | ConvertTo-Json -Depth 4 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:BsodDriver');
    const d = extractJson(res.output);
    if (!res.success || !d) {
      return await scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, res.error);
    } else {
      const rawBsod = Array.isArray(d.bsodRecords) ? d.bsodRecords : d.bsodRecords ? [d.bsodRecords] : [];
      const winpeBsodExcluded = Number(d.bsodExcludedCount || 0);
      const crashDumpEnabled = d.crashDumpEnabled !== null && d.crashDumpEnabled !== undefined ? Number(d.crashDumpEnabled) : null;
      const bootDrvDisabled: string[] = Array.isArray(d.bootDrvDisabled) ? d.bootDrvDisabled : [];
      for (const rec of rawBsod) {
        if (!rec || !rec.code) continue;
        const code = normalizeBugCheckCode(rec.code);
        const cat = resolveBsodCatalogEntry(code);
        bsodEvents.push({
          code,
          symbol: cat.symbol,
          timestamp: String(rec.timestamp || ''),
          source: String(rec.source || 'Offline System.evtx'),
          parameters: rec.parameters ? String(rec.parameters) : undefined,
          dumpFile: rec.dumpFile ? String(rec.dumpFile) : undefined,
          causeKo: cat.causeKo,
          causeEn: cat.causeEn,
          actionKo: cat.actionKo,
          actionEn: cat.actionEn,
          recommendedFixKey: cat.recommendedFixKey,
          severity: cat.severity
        });
      }
      const groupedOfflineBsod = new Map<string, BsodEventRecord[]>();
      for (const ev of bsodEvents) {
        const list = groupedOfflineBsod.get(ev.code) || [];
        list.push(ev);
        groupedOfflineBsod.set(ev.code, list);
      }
      checks.push(
        {
          id: 'chk_bsod_stop_codes',
          labelKo: `오프라인 ${safeDrive} System.evtx · Minidump BSOD 스톱 코드 분석`,
          labelEn: `Offline ${safeDrive} System.evtx & Minidump BSOD Stop Codes`,
          measuredKo:
            bsodEvents.length > 0
              ? `${bsodEvents[0].code} (${bsodEvents[0].symbol})${bsodEvents.length > 1 ? ` 외 ${bsodEvents.length - 1}건` : ''}`
              : winpeBsodExcluded > 0
              ? `신규 0건 (이전 이력 ${winpeBsodExcluded}건 제외)`
              : '감지된 코드 없음',
          measuredEn:
            bsodEvents.length > 0
              ? `${bsodEvents[0].code} (${bsodEvents[0].symbol})${bsodEvents.length > 1 ? ` +${bsodEvents.length - 1}` : ''}`
              : winpeBsodExcluded > 0
              ? `0 new (${winpeBsodExcluded} pre-fix excluded)`
              : 'Clean',
          status: bsodEvents.length > 0 ? 'failed' : 'passed',
          historicalExcludedCount: winpeBsodExcluded > 0 ? winpeBsodExcluded : undefined
        },
        {
          id: 'chk_crash_dumps',
          labelKo: `오프라인 ${safeDrive} 크래시 메모리 덤프`,
          labelEn: `Offline ${safeDrive} Crash Dumps`,
          measuredKo: `${Number(d.dumpMb || 0)} MB (${Number(d.dumpCount || 0)}개)`,
          measuredEn: `${Number(d.dumpMb || 0)} MB (${Number(d.dumpCount || 0)} file(s))`,
          status: Number(d.dumpMb || 0) > 0 ? 'warning' : 'passed'
        },
        {
          id: 'chk_crash_dump_cfg',
          labelKo: `오프라인 ${safeDrive} SYSTEM 하이브 CrashControl 덤프 설정`,
          labelEn: `Offline ${safeDrive} CrashControl Dump Config (Hive Mount)`,
          measuredKo: !d.hiveMounted
            ? '하이브 마운트 불가'
            : crashDumpEnabled === 0 || crashDumpEnabled === null
            ? '비활성(0)'
            : `활성 (모드 ${crashDumpEnabled})`,
          measuredEn: !d.hiveMounted
            ? 'Hive unavailable'
            : crashDumpEnabled === 0 || crashDumpEnabled === null
            ? 'Disabled'
            : `Enabled (${crashDumpEnabled})`,
          status: crashDumpEnabled === 0 || crashDumpEnabled === null ? 'warning' : 'passed'
        }
      );
      if (d.hiveMounted) {
        checks.push({
          id: 'chk_boot_storage_drivers',
          labelKo: `오프라인 ${safeDrive} 부팅 저장소 드라이버 (storahci · stornvme)`,
          labelEn: `Offline ${safeDrive} Boot Storage Drivers (Hive Mount)`,
          measuredKo: bootDrvDisabled.length > 0 ? `비활성(4): ${bootDrvDisabled.join(', ')}` : '정상 (Start != 4)',
          measuredEn: bootDrvDisabled.length > 0 ? `Disabled: ${bootDrvDisabled.join(', ')}` : 'Healthy',
          status: bootDrvDisabled.length > 0 ? 'failed' : 'passed'
        });
      }
      if (d.hiveMounted && (crashDumpEnabled === 0 || crashDumpEnabled === null)) {
        issues.push({
          id: 'bsod_minidump_disabled_offline',
          domain: 'bsod_driver',
          severity: 'info',
          titleKo: `${safeDrive} 오프라인 SYSTEM 하이브의 BSOD 미니덤프 기록이 꺼져 있습니다`,
          titleEn: `BSOD minidump logging disabled in offline SYSTEM hive on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> CrashDumpEnabled = ${crashDumpEnabled ?? 'Unset'}`,
          evidenceEn: `Mounted SYSTEM hive showed CrashDumpEnabled=${crashDumpEnabled ?? 'Unset'}`,
          impactKo: '블루스크린 발생 시 .dmp 덤프가 기록되지 않아 원인 추적이 어렵습니다.',
          impactEn: 'No .dmp crash files will be written during BSODs.',
          recommendedFixKey: 'enableMinidump',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }
      groupedOfflineBsod.forEach((events, code) => {
        const first = events[0];
        issues.push({
          id: `bsod_code_${code.toLowerCase()}`,
          domain: 'bsod_driver',
          severity: first.severity,
          titleKo: `오프라인 OS(${safeDrive})에서 BSOD 코드 감지: ${code} (${first.symbol})${events.length > 1 ? ` · ${events.length}회` : ''}`,
          titleEn: `Offline OS (${safeDrive}) BSOD code: ${code} (${first.symbol})${events.length > 1 ? ` (${events.length}x)` : ''}`,
          evidenceKo: `${first.source} (${first.timestamp})${first.parameters ? ` · 인수: ${first.parameters}` : ''}${first.dumpFile ? ` · 덤프: ${first.dumpFile}` : ''}`,
          evidenceEn: `${first.source} (${first.timestamp})${first.parameters ? ` · Params: ${first.parameters}` : ''}${first.dumpFile ? ` · Dump: ${first.dumpFile}` : ''}`,
          impactKo: `${first.causeKo}. ${first.actionKo}`,
          impactEn: `${first.causeEn}. ${first.actionEn}`,
          recommendedFixKey: first.recommendedFixKey,
          needsReboot: doesFixRequireReboot(first.recommendedFixKey),
          safeToBatch: first.recommendedFixKey !== 'dism' && first.recommendedFixKey !== 'clearPagefileOnShutdown',
          estimatedSec: first.recommendedFixKey === 'sfc' ? 45 : first.recommendedFixKey === 'dism' ? 90 : 15
        });
      });
      if (depth === 'deep') {
        const lkdCount = Number(d.lkdCount || 0);
        const lkdMb = Number(d.lkdMb || 0);
        const saFails = Number(d.setupApiFails || 0);
        checks.push(
          {
            id: 'chk_livekernel_dumps',
            labelKo: `오프라인 ${safeDrive} LiveKernelReports 덤프 아카이브 (심층)`,
            labelEn: `Offline ${safeDrive} LiveKernelReports Watchdog Dumps (Deep)`,
            measuredKo: lkdCount > 0 ? `${lkdCount}개 (${lkdMb} MB)` : '0개 (안정)',
            measuredEn: lkdCount > 0 ? `${lkdCount} dump(s) (${lkdMb} MB)` : 'Clean',
            status: lkdMb > 40 || lkdCount >= 5 ? 'warning' : 'passed',
            deepOnly: true
          },
          {
            id: 'chk_setupapi_log',
            labelKo: `오프라인 ${safeDrive} setupapi.dev.log 드라이버 설치 오류 (심층)`,
            labelEn: `Offline ${safeDrive} setupapi.dev.log Install Failures (Deep)`,
            measuredKo: saFails > 0 ? `실패 로그 ${saFails}건` : '실패 기록 없음',
            measuredEn: saFails > 0 ? `${saFails} failure(s)` : 'Clean',
            status: saFails >= 2 ? 'warning' : 'passed',
            deepOnly: true
          }
        );
        if (lkdMb > 40 || lkdCount >= 5) {
          issues.push({
            id: 'bsod_livekernel_reports',
            domain: 'bsod_driver',
            severity: 'info',
            titleKo: `${safeDrive} 오프라인 OS에 LiveKernelReports 오류 덤프(${lkdCount}개 · ${lkdMb} MB)가 누적되었습니다`,
            titleEn: `${lkdCount} LiveKernelReports dumps (${lkdMb} MB) on offline ${safeDrive}`,
            evidenceKo: `${safeDrive}\\Windows\\LiveKernelReports\\*.dmp (${lkdCount}개 / ${lkdMb} MB)`,
            evidenceEn: `${lkdCount} LiveKernelReports dumps (${lkdMb} MB)`,
            impactKo: 'GPU TDR·USB·네트워크 드라이버 일시 복구 덤프로 디스크 공간을 점유합니다.',
            impactEn: 'Transient kernel driver dumps consuming offline OS drive space.',
            recommendedFixKey: 'clearCrashDumps',
            needsReboot: false,
            safeToBatch: true,
            estimatedSec: 4
          });
        }
        if (saFails >= 2) {
          issues.push({
            id: 'drv_setupapi_failures',
            domain: 'bsod_driver',
            severity: 'warning',
            titleKo: `${safeDrive} setupapi.dev.log에 최근 장치 드라이버 설치 실패(${saFails}건)가 기록되었습니다`,
            titleEn: `${saFails} driver install failure(s) recorded in offline ${safeDrive} setupapi.dev.log`,
            evidenceKo: `${safeDrive}\\Windows\\INF\\setupapi.dev.log 최근 실패 기록 ${saFails}건`,
            evidenceEn: `${saFails} failure entries in setupapi.dev.log`,
            impactKo: '손상되었거나 호환되지 않는 드라이버 INF 설치 시도가 부팅/장치 인식 오류를 일으킬 수 있습니다.',
            impactEn: 'Failed PnP driver installations can cause device errors after boot.',
            recommendedFixKey: 'fixPnP',
            needsReboot: false,
            safeToBatch: true,
            estimatedSec: 5
          });
        }
      }
    }
  } else if (domain === 'integrity_disk') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      ${hiveHelpers}
      $pendingXml = Test-Path "$drv\\Windows\\WinSxS\\pending.xml"
      $physDisks = @(Get-PhysicalDisk -ErrorAction SilentlyContinue)
      if ($physDisks.Count -gt 0) {
        $smartBad = @($physDisks | Where-Object { $_.HealthStatus -ne "Healthy" }).Count
      } else {
        $smartBad = @(Get-CimInstance Win32_DiskDrive -ErrorAction SilentlyContinue | Where-Object { $_.Status -and $_.Status -ne "OK" }).Count
      }
      $dInfo = [System.IO.DriveInfo]::GetDrives() | Where-Object { $_.Name -eq "$drv\\" } | Select-Object -First 1
      $cFreeGb = if ($dInfo -and $dInfo.AvailableFreeSpace) { [math]::Round($dInfo.AvailableFreeSpace / 1GB, 1) } else { 999 }
      $winOldGb = 0
      if (Test-Path "$drv\\Windows.old") {
        $winOldGb = [math]::Round(((Get-ChildItem "$drv\\Windows.old" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1GB, 2)
      }
      $recycleMb = 0
      if (Test-Path "$drv\\\`$Recycle.Bin") {
        $recycleMb = [math]::Round(((Get-ChildItem "$drv\\\`$Recycle.Bin" -Force -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $hiveSysOk = $false; $hiveSwOk = $false; $safeBootLocked = $false
      $sysKey = "AhBiINT_SYS_${randId}"; $swKey = "AhBiINT_SW_${randId}"
      $sysLoaded = $false; $swLoaded = $false
      try {
        if (Test-Path "$drv\\Windows\\System32\\config\\SYSTEM") {
          $null = & reg.exe load "HKLM\\$sysKey" "$drv\\Windows\\System32\\config\\SYSTEM" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $sysLoaded = $true; $hiveSysOk = $true
            $cs = Resolve-OffControlSet $sysKey
            $sbOpt = Get-OffRegVal "$sysKey\\$cs\\Control\\SafeBoot\\Option" "OptionValue"
            if ($null -ne $sbOpt -and [int]$sbOpt -gt 0) { $safeBootLocked = $true }
          }
        }
        if (Test-Path "$drv\\Windows\\System32\\config\\SOFTWARE") {
          $null = & reg.exe load "HKLM\\$swKey" "$drv\\Windows\\System32\\config\\SOFTWARE" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $swLoaded = $true; $hiveSwOk = $true
          }
        }
      } finally {
        [gc]::Collect(); [gc]::WaitForPendingFinalizers()
        if ($sysLoaded) { & reg.exe unload "HKLM\\$sysKey" 2>&1 | Out-Null }
        if ($swLoaded) { & reg.exe unload "HKLM\\$swKey" 2>&1 | Out-Null }
      }
      $bitLockerLocked = $false
      try {
        $blOut = (manage-bde -status $drv 2>&1 | Out-String)
        if ($blOut -match "(?:Lock Status|잠금 상태):\\s*(?:Locked|잠김)") { $bitLockerLocked = $true }
      } catch {}
      $dismCorrupt = $false
      $dismChecked = $false
      $dismExit = 0
      $ntfsFaultCount = 0
      $espFreeMb = -1
      $bcdChecked = $false
      $bcdTestSigning = $false
      $bcdNoIntegrity = $false
      $bcdRecoveryOff = $false
      $winreImgExists = Test-Path "$drv\\Windows\\System32\\Recovery\\Winre.wim"
      if ("${depth}" -eq "deep" -and (Test-Path "$drv\\Windows")) {
        if ("${skipHeavyChecks ? '1' : '0'}" -ne "1") {
          $scratch = "$drv\\Windows\\Temp"
          if (-not (Test-Path $scratch)) { New-Item -ItemType Directory -Path $scratch -Force | Out-Null }
          $dismOut = (dism.exe /Image:$drv\\ /ScratchDir:"$scratch" /Cleanup-Image /CheckHealth 2>&1 | Out-String)
          $dismExit = $LASTEXITCODE
          $dismChecked = $true
          $dismCorrupt = ($dismOut -match "repairable" -or $dismOut -match "복구 가능" -or $dismOut -match "corrupted" -or $dismOut -match "손상")
        }
        try {
          $sysEvtx = "$drv\\Windows\\System32\\winevt\\Logs\\System.evtx"
          if (Test-Path $sysEvtx) {
            $ntfsEvts = @(Get-WinEvent -Path $sysEvtx -MaxEvents 250 -ErrorAction SilentlyContinue | Where-Object {
              ($_.ProviderName -match "Ntfs" -and $_.Id -in @(55, 98)) -or
              ($_.ProviderName -match "^disk$" -and $_.Id -in @(7, 11, 15)) -or
              ($_.ProviderName -match "stornvme|storahci" -and $_.Id -in @(129, 153))
            })
            $ntfsFaultCount = $ntfsEvts.Count
          }
        } catch {}
        $espVolObj = $null
        try {
          $espPart = Get-Partition -ErrorAction SilentlyContinue | Where-Object { $_.GptType -match 'c12a7328-f81f-11d2-ba4b-00a0c93ec93b' } | Select-Object -First 1
          if ($espPart) {
            $espVolObj = Get-CimInstance Win32_Volume -ErrorAction SilentlyContinue | Where-Object {
              ($_.DeviceID -and $espPart.AccessPaths -contains $_.DeviceID) -or ($_.SystemVolume -eq $true -and $_.FileSystem -eq "FAT32")
            } | Select-Object -First 1
            if ($espVolObj -and $null -ne $espVolObj.FreeSpace) {
              $espFreeMb = [math]::Round([double]$espVolObj.FreeSpace / 1MB, 1)
            }
          }
        } catch {}
        try {
          $bcdPath = "$drv\\Boot\\BCD"
          if (-not (Test-Path $bcdPath) -and $espVolObj -and $espVolObj.DeviceID) {
            $candBcd = "$($espVolObj.DeviceID.TrimEnd('\\'))\\EFI\\Microsoft\\Boot\\BCD"
            if ([System.IO.File]::Exists($candBcd) -or (Test-Path $candBcd)) { $bcdPath = $candBcd }
          }
          if ([System.IO.File]::Exists($bcdPath) -or (Test-Path $bcdPath)) {
            $bcdOut = (bcdedit.exe /store "$bcdPath" /enum "{current}" 2>&1 | Out-String)
            if ($LASTEXITCODE -ne 0) { $bcdOut = (bcdedit.exe /store "$bcdPath" /enum 2>&1 | Out-String) }
            if ($bcdOut) {
              $bcdChecked = $true
              if ($bcdOut -match "(?im)testsigning\\s+(?:Yes|예)") { $bcdTestSigning = $true }
              if ($bcdOut -match "(?im)nointegritychecks\\s+(?:Yes|예)") { $bcdNoIntegrity = $true }
              if ($bcdOut -match "(?im)recoveryenabled\\s+(?:No|아니요)") { $bcdRecoveryOff = $true }
            }
          }
        } catch {}
      }
      @{
        pendingXml = [bool]$pendingXml
        smartBad = $smartBad
        cFreeGb = $cFreeGb
        winOldGb = $winOldGb
        recycleMb = $recycleMb
        dismCorrupt = $dismCorrupt
        dismChecked = $dismChecked
        dismExit = $dismExit
        winreImgExists = [bool]$winreImgExists
        hiveSysOk = [bool]$hiveSysOk
        hiveSwOk = [bool]$hiveSwOk
        safeBootLocked = [bool]$safeBootLocked
        bitLockerLocked = [bool]$bitLockerLocked
        ntfsFaultCount = $ntfsFaultCount
        espFreeMb = $espFreeMb
        bcdChecked = $bcdChecked
        bcdTestSigning = $bcdTestSigning
        bcdNoIntegrity = $bcdNoIntegrity
        bcdRecoveryOff = $bcdRecoveryOff
      } | ConvertTo-Json -Depth 3 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:IntegrityDisk');
    const d = extractJson(res.output);
    if (!res.success || !d) {
      return await scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, res.error);
    } else {
      const pendingXml = Boolean(d.pendingXml);
      const smartBad = Number(d.smartBad || 0);
      const cFreeGb = Number(d.cFreeGb ?? 999);
      const dismCorrupt = Boolean(d.dismCorrupt);
      const dismChecked = Boolean(d.dismChecked);
      const dismExit = Number(d.dismExit || 0);
      const hiveOk = Boolean(d.hiveSysOk && d.hiveSwOk);
      const safeBootLocked = Boolean(d.safeBootLocked);
      const bitLockerLocked = Boolean(d.bitLockerLocked);
      const ntfsFaultCount = Number(d.ntfsFaultCount || 0);
      checks.push(
        {
          id: 'chk_bitlocker_offline_lock',
          labelKo: `오프라인 ${safeDrive} BitLocker 잠금 상태`,
          labelEn: `Offline ${safeDrive} BitLocker Lock State`,
          measuredKo: bitLockerLocked ? '잠금 상태 (복구 키 해제 필요)' : '잠금 없음 (접근 가능)',
          measuredEn: bitLockerLocked ? 'Locked (Unlock required)' : 'Unlocked / Accessible',
          status: bitLockerLocked ? 'failed' : 'passed'
        },
        {
          id: 'chk_offline_hive_integrity',
          labelKo: `오프라인 ${safeDrive} 레지스트리 하이브(SYSTEM·SOFTWARE) 마운트`,
          labelEn: `Offline ${safeDrive} Registry Hives (SYSTEM·SOFTWARE)`,
          measuredKo: hiveOk
            ? safeBootLocked
              ? '마운트 정상 (단, SafeBoot 잠금 감지)'
              : '마운트·언로드 정상'
            : '일부 하이브 마운트 실패',
          measuredEn: hiveOk
            ? safeBootLocked
              ? 'Mounted OK (SafeBoot lock active)'
              : 'Mount/Unload Clean'
            : 'Hive mount issue',
          status: !hiveOk ? 'failed' : safeBootLocked ? 'warning' : 'passed'
        },
        {
          id: 'chk_pending_xml',
          labelKo: `오프라인 ${safeDrive} WinSxS\\pending.xml 잠금`,
          labelEn: `Offline ${safeDrive} WinSxS pending.xml`,
          measuredKo: pendingXml ? '잠금 존재 (복구 필요)' : '없음 (정상)',
          measuredEn: pendingXml ? 'Lock present' : 'Clean',
          status: pendingXml ? 'failed' : 'passed'
        },
        {
          id: 'chk_smart_disk',
          labelKo: '물리 디스크 SMART 하드웨어 상태',
          labelEn: 'Physical Disk SMART Health',
          measuredKo: smartBad > 0 ? `경고 ${smartBad}개` : '정상',
          measuredEn: smartBad > 0 ? `${smartBad} warning` : 'Healthy',
          status: smartBad > 0 ? 'failed' : 'passed'
        },
        {
          id: 'chk_c_freespace',
          labelKo: `대상 드라이브(${safeDrive}) 여유 공간`,
          labelEn: `Target Drive (${safeDrive}) Free Space`,
          measuredKo: `${cFreeGb} GB 여유`,
          measuredEn: `${cFreeGb} GB free`,
          status: cFreeGb < 10 ? 'failed' : cFreeGb < 20 ? 'warning' : 'passed'
        },
        {
          id: 'chk_recycle_bin',
          labelKo: `${safeDrive} 오프라인 휴지통 점유 용량`,
          labelEn: `${safeDrive} Offline Recycle Bin`,
          measuredKo: `${Number(d.recycleMb || 0)} MB`,
          measuredEn: `${Number(d.recycleMb || 0)} MB`,
          status: Number(d.recycleMb || 0) > 4096 ? 'warning' : 'passed'
        }
      );
      if (depth === 'deep') {
        if (!skipHeavyChecks) {
          const dismStatus = dismCorrupt ? 'failed' : !dismChecked || dismExit !== 0 ? 'warning' : 'passed';
          checks.push({
            id: 'chk_dism_health',
            labelKo: `오프라인 DISM /Image:${safeDrive} 무결성 (심층)`,
            labelEn: `Offline DISM /Image:${safeDrive} CheckHealth (Deep)`,
            measuredKo: dismCorrupt
              ? '복구 가능 손상 감지'
              : !dismChecked
              ? '대상 Windows 폴더 없음'
              : dismExit !== 0
              ? `DISM 검사 경고 (코드 ${dismExit})`
              : '정상 (Healthy)',
            measuredEn: dismCorrupt
              ? 'Repairable corruption'
              : !dismChecked
              ? 'Windows folder missing'
              : dismExit !== 0
              ? `DISM check warning (code ${dismExit})`
              : 'Healthy',
            status: dismStatus,
            deepOnly: true
          });
        }
        checks.push(
          {
            id: 'chk_winre_status',
            labelKo: `${safeDrive} WinRE 복구 이미지(Winre.wim) 존재 여부`,
            labelEn: `${safeDrive} WinRE Recovery Image`,
            measuredKo: d.winreImgExists === false ? '복구 이미지 미검출' : '확인됨',
            measuredEn: d.winreImgExists === false ? 'Missing Winre.wim' : 'Present',
            status: d.winreImgExists === false ? 'warning' : 'passed',
            deepOnly: true
          },
          {
            id: 'chk_ntfs_controller_evts',
            labelKo: `오프라인 ${safeDrive} NTFS · Disk · NVMe 오류 이벤트 (심층)`,
            labelEn: `Offline ${safeDrive} NTFS / Disk / NVMe Faults (Deep)`,
            measuredKo: ntfsFaultCount > 0 ? `저장소 오류 ${ntfsFaultCount}건` : '오류 기록 없음',
            measuredEn: ntfsFaultCount > 0 ? `${ntfsFaultCount} storage fault(s)` : '0 faults',
            status: ntfsFaultCount >= 2 ? 'warning' : 'passed',
            deepOnly: true
          }
        );
        const espFreeMb = Number(d.espFreeMb ?? -1);
        if (espFreeMb >= 0) {
          checks.push({
            id: 'chk_efi_esp_space',
            labelKo: '오프라인 EFI 시스템 파티션(ESP) 여유 공간 (심층)',
            labelEn: 'Offline EFI System Partition Free Space (Deep)',
            measuredKo: `${espFreeMb} MB 여유`,
            measuredEn: `${espFreeMb} MB free`,
            status: espFreeMb < 15 ? 'warning' : 'passed',
            deepOnly: true
          });
          if (espFreeMb < 15) {
            issues.push({
              id: 'wu_efi_esp_low_space',
              domain: 'integrity_disk',
              severity: 'warning',
              titleKo: `EFI 시스템 파티션(ESP) 여유 공간이 ${espFreeMb} MB로 부족합니다`,
              titleEn: `Low EFI System Partition space (${espFreeMb} MB)`,
              evidenceKo: `EFI ESP 남은 용량: ${espFreeMb} MB (권장 15 MB 이상)`,
              evidenceEn: `EFI ESP free space: ${espFreeMb} MB`,
              impactKo: '부트 로더 갱신 또는 누적 업데이트 설치 시 0x800f0922 오류가 발생할 수 있습니다.',
              impactEn: 'Insufficient EFI partition space risks bootloader or update failures.',
              recommendedFixKey: 'dism',
              needsReboot: true,
              safeToBatch: false,
              estimatedSec: 45
            });
          }
        }
        if (d.bcdChecked) {
          const offBcdFlags: string[] = [];
          if (d.bcdTestSigning) offBcdFlags.push('testsigning=Yes');
          if (d.bcdNoIntegrity) offBcdFlags.push('nointegritychecks=Yes');
          if (d.bcdRecoveryOff) offBcdFlags.push('recoveryenabled=No');
          checks.push({
            id: 'chk_bcd_boot_config',
            labelKo: `오프라인 ${safeDrive} BCD 부트 스토어 플래그 (심층)`,
            labelEn: `Offline ${safeDrive} BCD Boot Flags (Deep)`,
            measuredKo: offBcdFlags.length > 0 ? offBcdFlags.join(', ') : '정상 (표준 부팅 플래그)',
            measuredEn: offBcdFlags.length > 0 ? offBcdFlags.join(', ') : 'Standard Boot Flags',
            status: offBcdFlags.length > 0 ? 'warning' : 'passed',
            deepOnly: true
          });
          if (d.bcdRecoveryOff) {
            issues.push({
              id: 'int_bcd_recovery_disabled',
              domain: 'integrity_disk',
              severity: 'warning',
              titleKo: `오프라인 BCD 스토어에서 시동 자동 복구(recoveryenabled=No)가 꺼져 있습니다`,
              titleEn: `Offline BCD store has recoveryenabled=No`,
              evidenceKo: `bcdedit /store BCD -> recoveryenabled=No`,
              evidenceEn: `Offline BCD recoveryenabled=No`,
              impactKo: '부팅 오류 시 자동 복구 화면으로 진입하지 못합니다.',
              impactEn: 'Disables automatic Windows Recovery Environment fallback on boot error.',
              recommendedFixKey: 'fixWinRE',
              needsReboot: false,
              safeToBatch: true,
              estimatedSec: 5
            });
          } else if (d.bcdTestSigning || d.bcdNoIntegrity) {
            issues.push({
              id: 'int_bcd_security_relaxed',
              domain: 'integrity_disk',
              severity: 'warning',
              titleKo: `오프라인 BCD 커널 서명/무결성 플래그(${offBcdFlags.join(', ')})가 완화되어 있습니다`,
              titleEn: `Offline BCD flags relaxed (${offBcdFlags.join(', ')})`,
              evidenceKo: `오프라인 BCD 스토어: ${offBcdFlags.join(', ')}`,
              evidenceEn: `Offline BCD: ${offBcdFlags.join(', ')}`,
              impactKo: '미서명 드라이버가 로드되어 부팅 충돌이나 보안 차단이 발생할 수 있습니다.',
              impactEn: 'Allows unsigned drivers to load during OS boot.',
              recommendedFixKey: 'sfc',
              needsReboot: true,
              safeToBatch: false,
              estimatedSec: 45
            });
          }
        }
      }
      if (bitLockerLocked) {
        issues.push({
          id: 'int_bitlocker_locked_winpe',
          domain: 'integrity_disk',
          severity: 'critical',
          titleKo: `${safeDrive} 드라이브가 BitLocker로 잠겨 있어 오프라인 레지스트리·DISM 복구가 제한됩니다`,
          titleEn: `Drive ${safeDrive} is locked by BitLocker — offline hive and DISM repairs blocked`,
          evidenceKo: `manage-bde -status ${safeDrive} -> Lock Status: Locked`,
          evidenceEn: `manage-bde -status ${safeDrive} reported Locked`,
          impactKo: 'WinPE 명령 프롬프트에서 "manage-bde -unlock ' + safeDrive + ' -RecoveryPassword <키>"로 먼저 잠금을 해제해야 파일/하이브 복구가 가능합니다.',
          impactEn: `Run "manage-bde -unlock ${safeDrive} -RecoveryPassword <key>" in WinPE before repairing offline hives or system files.`,
          recommendedFixKey: 'dism',
          needsReboot: false,
          safeToBatch: false,
          estimatedSec: 10
        });
      }
      if (pendingXml) {
        issues.push({
          id: 'int_pending_xml',
          domain: 'integrity_disk',
          severity: 'critical',
          titleKo: `${safeDrive} 오프라인 WinSxS\\pending.xml 잠금 파일 제거 권장`,
          titleEn: `Remove offline WinSxS\\pending.xml on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\WinSxS\\pending.xml 파일 존재`,
          evidenceEn: `Found ${safeDrive}\\Windows\\WinSxS\\pending.xml`,
          impactKo: '부팅 롤백 루프를 끊고 정상 부팅을 복원할 수 있습니다.',
          impactEn: 'Breaks update rollback loops preventing OS boot.',
          recommendedFixKey: 'deletePendingXml',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 4
        });
      }
      if (dismCorrupt) {
        issues.push({
          id: 'int_dism_repairable',
          domain: 'integrity_disk',
          severity: 'critical',
          titleKo: `오프라인 OS(${safeDrive}) 구성 요소 저장소(DISM) 손상이 감지되었습니다`,
          titleEn: `Offline OS (${safeDrive}) DISM component store corruption flagged`,
          evidenceKo: `DISM /Image:${safeDrive}\\ /CheckHealth 손상 플래그`,
          evidenceEn: `DISM /Image:${safeDrive}\\ /CheckHealth flagged corruption`,
          impactKo: '부팅 실패 또는 시스템 파일 손상의 핵심 원인입니다.',
          impactEn: 'Critical OS corruption causing boot/system instability.',
          recommendedFixKey: 'dism',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 90
        });
      }
      if (depth === 'deep' && ntfsFaultCount >= 2) {
        issues.push({
          id: 'int_ntfs_controller_faults',
          domain: 'integrity_disk',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 System.evtx에 NTFS/디스크/컨트롤러 I/O 오류(${ntfsFaultCount}건)가 기록되었습니다`,
          titleEn: `${ntfsFaultCount} NTFS/disk/controller I/O fault(s) in offline ${safeDrive} System.evtx`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\winevt\\Logs\\System.evtx -> Ntfs(55/98)·disk·stornvme/storahci 오류 ${ntfsFaultCount}건`,
          evidenceEn: `${ntfsFaultCount} Ntfs/disk/storage controller error events`,
          impactKo: 'SSD/NVMe 케이블·컨트롤러 타임아웃 또는 파일시스템 손상으로 부팅 실패가 발생했을 수 있습니다.',
          impactEn: 'Storage controller resets or NTFS metadata errors may have triggered boot/OS failure.',
          recommendedFixKey: 'sfc',
          needsReboot: false,
          safeToBatch: false,
          estimatedSec: 45
        });
      }
    }
  } else {
    const labelMap: Record<ScanDomainId, string> = {
      update_store: 'Windows Update',
      network_dns: 'Network',
      bsod_driver: 'BSOD / Driver',
      apps_runtime: 'Apps / Runtime',
      integrity_disk: 'OS Integrity',
      perf_power: 'Perf / Power',
      peripherals_audio: 'Peripherals / Audio',
      security_shell: 'Security / Shell'
    };
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      ${hiveHelpers}
      $winTemp = 0
      if (Test-Path "$drv\\Windows\\Temp") {
        $winTemp = [math]::Round(((Get-ChildItem "$drv\\Windows\\Temp" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $spoolJobs = 0
      if (Test-Path "$drv\\Windows\\System32\\spool\\PRINTERS") {
        $spoolJobs = @(Get-ChildItem "$drv\\Windows\\System32\\spool\\PRINTERS" -File).Count
      }
      $werMb = 0
      if (Test-Path "$drv\\ProgramData\\Microsoft\\Windows\\WER") {
        $werMb = [math]::Round(((Get-ChildItem "$drv\\ProgramData\\Microsoft\\Windows\\WER" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $defDisabled = $false; $uacOff = $false; $shellBad = $false; $audioSpoolDisabled = @()
      $profileBakCount = 0; $riskyExclusions = @(); $suspiciousRunCount = 0
      $sysKey = "AhBiOTH_SYS_${randId}"; $swKey = "AhBiOTH_SW_${randId}"
      $sysLoaded = $false; $swLoaded = $false
      try {
        if ("${domain}" -eq "security_shell" -or "${domain}" -eq "peripherals_audio") {
          if (Test-Path "$drv\\Windows\\System32\\config\\SYSTEM") {
            $null = & reg.exe load "HKLM\\$sysKey" "$drv\\Windows\\System32\\config\\SYSTEM" 2>&1
            if ($LASTEXITCODE -eq 0) {
              $sysLoaded = $true
              $cs = Resolve-OffControlSet $sysKey
              if ("${domain}" -eq "security_shell") {
                $wd = Get-OffRegVal "$sysKey\\$cs\\Services\\WinDefend" "Start"
                if ($null -ne $wd -and [int]$wd -eq 4) { $defDisabled = $true }
              } elseif ("${domain}" -eq "peripherals_audio") {
                foreach ($sn in @('Audiosrv','Spooler')) {
                  $st = Get-OffRegVal "$sysKey\\$cs\\Services\\$sn" "Start"
                  if ($null -ne $st -and [int]$st -eq 4) { $audioSpoolDisabled += $sn }
                }
              }
            }
          }
        }
        if (("${domain}" -eq "security_shell" -or ("${domain}" -eq "apps_runtime" -and "${depth}" -eq "deep")) -and (Test-Path "$drv\\Windows\\System32\\config\\SOFTWARE")) {
          $null = & reg.exe load "HKLM\\$swKey" "$drv\\Windows\\System32\\config\\SOFTWARE" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $swLoaded = $true
            if ("${domain}" -eq "apps_runtime") {
              $plRk = $null
              try {
                $plRk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey("$swKey\\Microsoft\\Windows NT\\CurrentVersion\\ProfileList", $false)
                if ($null -ne $plRk) {
                  foreach ($sk in @($plRk.GetSubKeyNames())) {
                    if ($sk -like "*.bak") { $profileBakCount += 1 }
                  }
                }
              } finally { if ($null -ne $plRk) { $plRk.Dispose() } }
            } else {
              $disAs = Get-OffRegVal "$swKey\\Policies\\Microsoft\\Windows Defender" "DisableAntiSpyware"
              $disRt = Get-OffRegVal "$swKey\\Policies\\Microsoft\\Windows Defender\\Real-Time Protection" "DisableRealtimeMonitoring"
              if (([int]$disAs) -eq 1 -or ([int]$disRt) -eq 1) { $defDisabled = $true }
              $lua = Get-OffRegVal "$swKey\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" "EnableLUA"
              if ($null -ne $lua -and [int]$lua -eq 0) { $uacOff = $true }
              $sh = Get-OffRegVal "$swKey\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" "Shell"
              if (-not $sh -or -not ([string]$sh).ToLower().Contains("explorer.exe")) { $shellBad = $true }
              if ("${depth}" -eq "deep") {
                $exRk = $null
                try {
                  $exRk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey("$swKey\\Microsoft\\Windows Defender\\Exclusions\\Paths", $false)
                  if ($null -ne $exRk) {
                    foreach ($vn in @($exRk.GetValueNames())) {
                      $s = ([string]$vn).Trim()
                      if ($s -match '(?i)^([a-z]:\\\\?$|[a-z]:\\\\users\\\\?$|[a-z]:\\\\windows\\\\temp|\\\\appdata\\\\|\\\\temp\\\\?)') {
                        $riskyExclusions += $s
                      }
                    }
                  }
                } finally { if ($null -ne $exRk) { $exRk.Dispose() } }
                foreach ($runSub in @(
                  "$swKey\\Microsoft\\Windows\\CurrentVersion\\Run",
                  "$swKey\\Microsoft\\Windows\\CurrentVersion\\RunOnce",
                  "$swKey\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run"
                )) {
                  $rRk = $null
                  try {
                    $rRk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($runSub, $false)
                    if ($null -ne $rRk) {
                      foreach ($rvn in @($rRk.GetValueNames())) {
                        $cmd = [string]$rRk.GetValue($rvn, "")
                        if (($cmd -match "(?i)(powershell|pwsh|wscript|cscript|mshta)") -and ($cmd -match "(?i)(\\\\Temp\\\\|\\\\AppData\\\\|-enc|-EncodedCommand)")) {
                          $suspiciousRunCount += 1
                        }
                      }
                    }
                  } finally { if ($null -ne $rRk) { $rRk.Dispose() } }
                }
              }
            }
          }
        }
      } finally {
        [gc]::Collect(); [gc]::WaitForPendingFinalizers()
        if ($sysLoaded) { & reg.exe unload "HKLM\\$sysKey" 2>&1 | Out-Null }
        if ($swLoaded) { & reg.exe unload "HKLM\\$swKey" 2>&1 | Out-Null }
      }
      $suspiciousTaskCount = 0
      if ("${domain}" -eq "security_shell" -and "${depth}" -eq "deep") {
        try {
          $tasksDir = "$drv\\Windows\\System32\\Tasks"
          if (Test-Path $tasksDir) {
            $tFiles = @(Get-ChildItem $tasksDir -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch "\\\\Microsoft\\\\" } | Select-Object -First 80)
            foreach ($tf in $tFiles) {
              $raw = Get-Content $tf.FullName -Raw -ErrorAction SilentlyContinue
              if ($raw -and ($raw -match "(?i)(powershell|pwsh|wscript|cscript|mshta)") -and ($raw -match "(?i)(\\\\Temp\\\\|\\\\AppData\\\\|-enc|-EncodedCommand|DownloadString)")) {
                $suspiciousTaskCount += 1
              }
            }
          }
        } catch {}
      }
      @{
        winTemp = $winTemp
        spoolJobs = $spoolJobs
        werMb = $werMb
        defDisabled = [bool]$defDisabled
        uacOff = [bool]$uacOff
        shellBad = [bool]$shellBad
        audioSpoolDisabled = @($audioSpoolDisabled)
        profileBakCount = $profileBakCount
        riskyExclusions = @($riskyExclusions | Select-Object -Unique)
        suspiciousTaskCount = $suspiciousTaskCount
        suspiciousRunCount = $suspiciousRunCount
      } | ConvertTo-Json -Depth 2 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, `AutoScan:WinPE:${domain}`);
    const d = extractJson(res.output);
    if (!res.success || !d) {
      return await scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, res.error);
    } else if (domain === 'perf_power') {
      const tempMb = Number(d.winTemp || 0);
      checks.push({
        id: 'chk_temp_mb',
        labelKo: `오프라인 ${safeDrive}\\Windows\\Temp 누적 용량`,
        labelEn: `Offline ${safeDrive} Windows\\Temp Size`,
        measuredKo: `${tempMb} MB`,
        measuredEn: `${tempMb} MB`,
        status: tempMb > 512 ? 'warning' : 'passed'
      });
    } else if (domain === 'peripherals_audio') {
      const jobs = Number(d.spoolJobs || 0);
      const disabledPeriph: string[] = Array.isArray(d.audioSpoolDisabled) ? d.audioSpoolDisabled : [];
      checks.push(
        {
          id: 'chk_spooler',
          labelKo: `오프라인 ${safeDrive} 인쇄 스풀러 대기열`,
          labelEn: `Offline ${safeDrive} Print Spooler Queue`,
          measuredKo: `${jobs}개 파일`,
          measuredEn: `${jobs} file(s)`,
          status: jobs > 4 ? 'warning' : 'passed'
        },
        {
          id: 'chk_periph_hive_svc',
          labelKo: `오프라인 ${safeDrive} 오디오·스풀러 서비스 (하이브 마운트)`,
          labelEn: `Offline ${safeDrive} Audio & Spooler Start Type (Hive Mount)`,
          measuredKo: disabledPeriph.length > 0 ? `비활성(4): ${disabledPeriph.join(', ')}` : '정상 (SYSTEM 하이브)',
          measuredEn: disabledPeriph.length > 0 ? `Disabled: ${disabledPeriph.join(', ')}` : 'Healthy',
          status: disabledPeriph.length > 0 ? 'failed' : 'passed'
        }
      );
    } else if (domain === 'apps_runtime') {
      const werMb = Number(d.werMb || 0);
      checks.push({
        id: 'chk_wer_logs',
        labelKo: `오프라인 ${safeDrive} WER 오류 아카이브`,
        labelEn: `Offline ${safeDrive} WER Archive`,
        measuredKo: `${werMb} MB`,
        measuredEn: `${werMb} MB`,
        status: werMb > 50 ? 'warning' : 'passed'
      });
      if (depth === 'deep') {
        const offBakCnt = Number(d.profileBakCount || 0);
        checks.push({
          id: 'chk_profile_list_bak',
          labelKo: `오프라인 ${safeDrive} 사용자 프로필(.bak) 하이브 점검 (심층)`,
          labelEn: `Offline ${safeDrive} User Profile (.bak) Hive Check (Deep)`,
          measuredKo: offBakCnt > 0 ? `.bak 키 ${offBakCnt}개 감지` : '정상 (임시 프로필 없음)',
          measuredEn: offBakCnt > 0 ? `${offBakCnt} .bak key(s)` : 'Clean',
          status: offBakCnt > 0 ? 'failed' : 'passed',
          deepOnly: true
        });
        if (offBakCnt > 0) {
          issues.push({
            id: 'app_temp_profile_bak',
            domain: 'apps_runtime',
            severity: 'warning',
            titleKo: `${safeDrive} 오프라인 SOFTWARE 하이브에서 손상된 사용자 프로필(.bak ${offBakCnt}개)이 감지되었습니다`,
            titleEn: `${offBakCnt} .bak user profile key(s) detected in offline SOFTWARE hive on ${safeDrive}`,
            evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SOFTWARE -> ProfileList\\*.bak (${offBakCnt}개)`,
            evidenceEn: `Mounted offline SOFTWARE hive ProfileList\\*.bak count=${offBakCnt}`,
            impactKo: '부팅 후 임시 계정으로 로그인되어 바탕화면·문서가 사라진 것처럼 보일 수 있습니다.',
            impactEn: 'Will boot into a temporary Windows profile hiding user desktop and settings.',
            recommendedFixKey: 'repairServices',
            needsReboot: true,
            safeToBatch: false,
            estimatedSec: 8
          });
        }
      }
    } else if (domain === 'security_shell') {
      const defDisabled = Boolean(d.defDisabled);
      const uacOff = Boolean(d.uacOff);
      const shellBad = Boolean(d.shellBad);
      checks.push(
        {
          id: 'chk_defender_offline_hive',
          labelKo: `오프라인 ${safeDrive} Defender · UAC 하이브 정책 (마운트 점검)`,
          labelEn: `Offline ${safeDrive} Defender & UAC Policy (Hive Mount)`,
          measuredKo: defDisabled
            ? 'Defender 비활성/차단 감지'
            : uacOff
            ? 'UAC(EnableLUA=0) 비활성'
            : '정상 (SYSTEM·SOFTWARE 하이브)',
          measuredEn: defDisabled
            ? 'Defender disabled/blocked'
            : uacOff
            ? 'UAC disabled'
            : 'Healthy',
          status: defDisabled ? 'failed' : uacOff ? 'warning' : 'passed'
        },
        {
          id: 'chk_winlogon_shell_offline',
          labelKo: `오프라인 ${safeDrive} Winlogon 셸 무결성`,
          labelEn: `Offline ${safeDrive} Winlogon Shell Integrity`,
          measuredKo: shellBad ? '비정상 셸 경로 감지' : '정상 (explorer.exe)',
          measuredEn: shellBad ? 'Abnormal Shell path' : 'Valid (explorer.exe)',
          status: shellBad ? 'failed' : 'passed'
        }
      );
      if (defDisabled) {
        issues.push({
          id: 'sec_defender_offline',
          domain: 'security_shell',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 하이브에서 Microsoft Defender 보호가 비활성화되어 있습니다`,
          titleEn: `Microsoft Defender disabled in offline registry hives on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\{SYSTEM,SOFTWARE}`,
          evidenceEn: `Mounted offline registry hives on ${safeDrive}`,
          impactKo: '정상 부팅 시 실시간 바이러스 방어가 동작하지 않을 수 있습니다.',
          impactEn: 'OS may boot without real-time malware protection.',
          recommendedFixKey: 'fixDefender',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
      if (depth === 'deep') {
        const suspTaskCnt = Number(d.suspiciousTaskCount || 0) + Number(d.suspiciousRunCount || 0);
        checks.push({
          id: 'chk_scheduled_tasks',
          labelKo: `오프라인 ${safeDrive} 비표준 스크립트 예약 작업 · Run 시작 항목 (심층)`,
          labelEn: `Offline ${safeDrive} Suspicious Tasks & Run Entries (Deep)`,
          measuredKo: suspTaskCnt > 0 ? `주의 대상 ${suspTaskCnt}건` : '이상 없음',
          measuredEn: suspTaskCnt > 0 ? `${suspTaskCnt} suspicious entry(s)` : 'Clean',
          status: suspTaskCnt > 0 ? 'warning' : 'passed',
          deepOnly: true
        });
        if (suspTaskCnt > 0) {
          issues.push({
            id: 'sec_suspicious_scheduled_tasks',
            domain: 'security_shell',
            severity: 'warning',
            titleKo: `${safeDrive} 오프라인 Tasks·Run 시작 항목에 Temp/AppData 스크립트 ${suspTaskCnt}건이 감지되었습니다`,
            titleEn: `${suspTaskCnt} suspicious script task/Run entry(s) on offline ${safeDrive}`,
            evidenceKo: `Tasks/Run 하이브 비표준 스크립트 호출 ${suspTaskCnt}건`,
            evidenceEn: `${suspTaskCnt} offline Tasks/Run script entries`,
            impactKo: '부팅 후 원치 않는 백그라운드 스크립트나 애드웨어가 자동 실행될 수 있습니다.',
            impactEn: 'May auto-run unwanted background scripts or adware after OS boot.',
            recommendedFixKey: 'defenderScan',
            needsReboot: false,
            safeToBatch: false,
            estimatedSec: 25
          });
        }

        const offRiskyExcl: string[] = Array.isArray(d.riskyExclusions)
          ? d.riskyExclusions.map((v: unknown) => String(v))
          : d.riskyExclusions
          ? [String(d.riskyExclusions)]
          : [];
        checks.push({
          id: 'chk_defender_exclusions_firewall',
          labelKo: `오프라인 ${safeDrive} Defender 위험 예외 경로 (하이브, 심층)`,
          labelEn: `Offline ${safeDrive} Defender Broad Exclusions (Deep)`,
          measuredKo: offRiskyExcl.length > 0 ? `위험 예외 ${offRiskyExcl.length}건` : '위험 예외 없음',
          measuredEn: offRiskyExcl.length > 0 ? `${offRiskyExcl.length} broad exclusion(s)` : 'Clean',
          status: offRiskyExcl.length > 0 ? 'warning' : 'passed',
          deepOnly: true
        });
        if (offRiskyExcl.length > 0) {
          issues.push({
            id: 'sec_defender_risky_exclusions',
            domain: 'security_shell',
            severity: 'warning',
            titleKo: `${safeDrive} 오프라인 Defender 예외에 광범위 위험 경로(${offRiskyExcl.slice(0, 2).join(', ')})가 등록되어 있습니다`,
            titleEn: `Broad Defender exclusions in offline ${safeDrive} hive (${offRiskyExcl.slice(0, 2).join(', ')})`,
            evidenceKo: `SOFTWARE\\Microsoft\\Windows Defender\\Exclusions\\Paths: ${offRiskyExcl.join(', ')}`,
            evidenceEn: `Offline Exclusions\\Paths: ${offRiskyExcl.join(', ')}`,
            impactKo: '루트·Users·AppData·Temp 예외는 부팅 후 악성코드 검사 우회 통로가 될 수 있습니다.',
            impactEn: 'Broad folder exclusions create a malware scan blind spot.',
            recommendedFixKey: 'defenderScan',
            needsReboot: false,
            safeToBatch: false,
            estimatedSec: 25
          });
        }
      }
    } else {
      checks.push({
        id: `chk_winpe_${domain}`,
        labelKo: `${labelMap[domain]} (WinPE 오프라인 ${safeDrive})`,
        labelEn: `${labelMap[domain]} (WinPE Offline ${safeDrive})`,
        measuredKo: '오프라인 점검 완료',
        measuredEn: 'Offline inspection clean',
        status: 'passed'
      });
    }
  }

  return {
    domain,
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    bsodEvents: bsodEvents.length > 0 ? bsodEvents : undefined,
    diagnosticEvents: diagnosticEvents.length > 0 ? diagnosticEvents : undefined,
    durationMs: Date.now() - startedAt
  };
};
