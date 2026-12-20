import { systemApi } from '@/services/systemApi';
import { isLiveWindowsRuntime } from '@/services/windowsAutoScanner';
import { PathManager } from '@/utils/pathManager';
import { escapePsString } from '@/services/powerShellCommands';

export type BootFirmwareMode = 'UEFI' | 'BIOS' | 'ALL';

export interface EfiBcdAuditReport {
  firmwareType: 'UEFI' | 'LegacyBIOS' | 'Unknown';
  targetDrive: string;
  windowsDirExists: boolean;
  espDetected: boolean;
  espLetter?: string;
  espSizeMb?: number;
  bcdPresent: boolean;
  bcdPath?: string;
  bootEntriesCount: number;
  recoveryEnabled?: boolean;
  testSigning?: boolean;
  issues: string[];
  rawSummary: string;
}

export interface EfiBcdRebuildResult {
  success: boolean;
  firmwareMode: BootFirmwareMode;
  targetDrive: string;
  backupPath?: string;
  message: string;
  outputLog?: string;
}

export interface ThirdPartyDriverEntry {
  publishedName: string;
  originalFileName?: string;
  provider?: string;
  className?: string;
  date?: string;
  version?: string;
}

export interface DriverRemovalResult {
  success: boolean;
  publishedName: string;
  message: string;
  outputLog?: string;
}

const VALID_OEM_INF_REGEX = /^oem\d+\.inf$/i;

export const sanitizeDriveLetter = (drive?: string): string => {
  const m = String(drive || 'C')
    .trim()
    .toUpperCase()
    .match(/[A-Z]/);
  return m ? m[0] : 'C';
};

export const sanitizeDriverInfName = (infName: string): string | null => {
  const trimmed = String(infName || '').trim().toLowerCase();
  if (!VALID_OEM_INF_REGEX.test(trimmed)) return null;
  return trimmed;
};

export const sanitizeBootFirmwareMode = (mode?: string): BootFirmwareMode => {
  const upper = String(mode || 'UEFI').trim().toUpperCase();
  if (upper === 'BIOS' || upper === 'ALL' || upper === 'UEFI') return upper;
  return 'UEFI';
};

const extractJsonBlock = (output: string): any | null => {
  if (!output) return null;
  const lines = output.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const t = lines[i].trim();
    if (t.startsWith('{') && t.endsWith('}')) {
      try {
        return JSON.parse(t);
      } catch {
        // continue
      }
    }
  }
  const m = output.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
  return null;
};

export const parseDismDriversOutput = (rawOutput: string): ThirdPartyDriverEntry[] => {
  if (!rawOutput) return [];
  const entries: ThirdPartyDriverEntry[] = [];
  const seen = new Set<string>();
  const lines = rawOutput.split(/\r?\n/);
  let current: Partial<ThirdPartyDriverEntry> = {};

  const flushCurrent = () => {
    const clean = current.publishedName ? sanitizeDriverInfName(current.publishedName) : null;
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      entries.push({
        publishedName: clean,
        originalFileName: current.originalFileName,
        provider: current.provider,
        className: current.className,
        date: current.date,
        version: current.version
      });
    }
    current = {};
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (current.publishedName) flushCurrent();
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (/^(published name|게시된 이름|oem.*\.inf)/.test(key)) {
      if (current.publishedName) flushCurrent();
      current.publishedName = val;
    } else if (/^(original file name|원래 파일 이름|inf 이름|driver package)/.test(key)) {
      current.originalFileName = val;
    } else if (/^(provider name|공급자 이름|공급자)/.test(key)) {
      current.provider = val;
    } else if (/^(class name|클래스 이름|클래스)/.test(key)) {
      current.className = val;
    } else if (/^(date|날짜|드라이버 날짜)/.test(key)) {
      current.date = val;
    } else if (/^(version|버전|드라이버 버전)/.test(key)) {
      current.version = val;
    }
  }
  if (current.publishedName) flushCurrent();
  return entries;
};

export const parsePnpUtilDriversOutput = (rawOutput: string): ThirdPartyDriverEntry[] => {
  if (!rawOutput) return [];
  const entries: ThirdPartyDriverEntry[] = [];
  const seen = new Set<string>();
  const lines = rawOutput.split(/\r?\n/);
  let current: Partial<ThirdPartyDriverEntry> = {};

  const flushCurrent = () => {
    const clean = current.publishedName ? sanitizeDriverInfName(current.publishedName) : null;
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      entries.push({
        publishedName: clean,
        originalFileName: current.originalFileName,
        provider: current.provider,
        className: current.className,
        date: current.date,
        version: current.version
      });
    }
    current = {};
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (current.publishedName) flushCurrent();
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (/^(published name|게시된 이름)/.test(key)) {
      if (current.publishedName) flushCurrent();
      current.publishedName = val;
    } else if (/^(original name|원래 이름)/.test(key)) {
      current.originalFileName = val;
    } else if (/^(provider name|공급자 이름)/.test(key)) {
      current.provider = val;
    } else if (/^(class name|클래스 이름)/.test(key)) {
      current.className = val;
    } else if (/^(driver version|드라이버 버전)/.test(key)) {
      const parts = val.split(/\s+/);
      if (parts.length >= 2 && /\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2}/.test(parts[0])) {
        current.date = parts[0];
        current.version = parts[1];
      } else {
        current.version = val;
      }
    }
  }
  if (current.publishedName) flushCurrent();
  return entries;
};

export const buildEfiBcdAuditScript = (targetDrive: string): string => {
  const drv = sanitizeDriveLetter(targetDrive);
  return `
$ErrorActionPreference = "SilentlyContinue"
$drv = "${drv}"
$winExists = Test-Path "$drv:\\Windows\\System32\\ntoskrnl.exe"
$firmware = "Unknown"
try {
  $fwVal = (Get-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control" -Name PEFirmwareType -ErrorAction SilentlyContinue).PEFirmwareType
  if ($fwVal -eq 2) { $firmware = "UEFI" } elseif ($fwVal -eq 1) { $firmware = "LegacyBIOS" }
} catch {}
if ($firmware -eq "Unknown") {
  $espCheck = @(Get-Partition -ErrorAction SilentlyContinue | Where-Object { $_.GptType -eq "{c12a7328-f81f-11d2-ba4b-00a0c93bc93b}" })
  if ($espCheck.Count -gt 0) { $firmware = "UEFI" } else { $firmware = "LegacyBIOS" }
}

$espDetected = $false
$espLetter = ""
$espSizeMb = 0
$bcdPresent = $false
$bcdPath = ""
$bootEntries = 0
$recoveryEnabled = $true
$testSigning = $false
$tempMountedPath = $null
$espPartObj = $null

try {
  $espPartObj = Get-Partition -ErrorAction SilentlyContinue | Where-Object { $_.GptType -eq "{c12a7328-f81f-11d2-ba4b-00a0c93bc93b}" } | Select-Object -First 1
  if ($espPartObj) {
    $espDetected = $true
    $espSizeMb = [math]::Round(($espPartObj.Size / 1MB), 0)
    if ($espPartObj.DriveLetter -and $espPartObj.DriveLetter -ne [char]0) {
      $espLetter = [string]$espPartObj.DriveLetter
    } else {
      $used = @([System.IO.DriveInfo]::GetDrives() | ForEach-Object { $_.Name.Substring(0,1).ToUpper() })
      foreach ($cand in @('Z','Y','X','W','V','U','T','S','R')) {
        if ($used -notcontains $cand -and $cand -ne $drv) {
          Add-PartitionAccessPath -DiskNumber $espPartObj.DiskNumber -PartitionNumber $espPartObj.PartitionNumber -AccessPath "$($cand):" -ErrorAction SilentlyContinue
          if (Test-Path "$($cand):\\") {
            $espLetter = $cand
            $tempMountedPath = "$($cand):"
            break
          }
        }
      }
    }
  }

  $candidates = @()
  if ($espLetter) { $candidates += "$espLetter:\\EFI\\Microsoft\\Boot\\BCD" }
  $candidates += "$drv:\\Boot\\BCD"
  foreach ($c in $candidates) {
    if (Test-Path $c) {
      $bcdPresent = $true
      $bcdPath = $c
      break
    }
  }

  if ($bcdPresent -and $bcdPath) {
    $bcdOut = (& bcdedit.exe /store "$bcdPath" /enum ALL 2>&1) -join "\`n"
    $bootEntries = ([regex]::Matches($bcdOut, '(?im)^identifier\\s+')).Count
    if ($bcdOut -match '(?im)recoveryenabled\\s+No') { $recoveryEnabled = $false }
    if ($bcdOut -match '(?im)testsigning\\s+Yes') { $testSigning = $true }
  }
} finally {
  if ($tempMountedPath -and $espPartObj) {
    Remove-PartitionAccessPath -DiskNumber $espPartObj.DiskNumber -PartitionNumber $espPartObj.PartitionNumber -AccessPath $tempMountedPath -ErrorAction SilentlyContinue
  }
}

[PSCustomObject]@{
  firmwareType = $firmware
  targetDrive = $drv
  windowsDirExists = [bool]$winExists
  espDetected = [bool]$espDetected
  espLetter = $espLetter
  espSizeMb = $espSizeMb
  bcdPresent = [bool]$bcdPresent
  bcdPath = $bcdPath
  bootEntriesCount = $bootEntries
  recoveryEnabled = [bool]$recoveryEnabled
  testSigning = [bool]$testSigning
} | ConvertTo-Json -Compress
  `.trim();
};

export const buildEfiBcdRebuildScript = (
  targetDrive: string,
  firmwareMode: BootFirmwareMode,
  backupDir?: string
): string => {
  const drv = sanitizeDriveLetter(targetDrive);
  const mode = sanitizeBootFirmwareMode(firmwareMode);
  const cleanBackupDir = escapePsString(
    String(backupDir || PathManager.getConfig().logs || 'C:\\AhBiYout_Helper\\Backups\\Boot').replace(/[<>|"?*\r\n]/g, '')
  );

  return `
$ErrorActionPreference = "Continue"
$drv = "${drv}"
$mode = "${mode}"
$winPath = "$drv:\\Windows"
if (-not (Test-Path $winPath)) {
  [PSCustomObject]@{ success = $false; message = "Windows directory not found at $winPath"; backupPath = "" } | ConvertTo-Json -Compress
  return
}

$bakRoot = "${cleanBackupDir}"
if (-not (Test-Path $bakRoot)) { New-Item -ItemType Directory -Path $bakRoot -Force -ErrorAction SilentlyContinue | Out-Null }
$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$backupPath = ""
$tempMountedPath = $null
$espPartObj = $null
$espLetter = ""
$logs = @()

try {
  $espPartObj = Get-Partition -ErrorAction SilentlyContinue | Where-Object { $_.GptType -eq "{c12a7328-f81f-11d2-ba4b-00a0c93bc93b}" } | Select-Object -First 1
  if ($espPartObj) {
    if ($espPartObj.DriveLetter -and $espPartObj.DriveLetter -ne [char]0) {
      $espLetter = [string]$espPartObj.DriveLetter
    } else {
      $used = @([System.IO.DriveInfo]::GetDrives() | ForEach-Object { $_.Name.Substring(0,1).ToUpper() })
      foreach ($cand in @('Z','Y','X','W','V','U','T','S','R')) {
        if ($used -notcontains $cand -and $cand -ne $drv) {
          Add-PartitionAccessPath -DiskNumber $espPartObj.DiskNumber -PartitionNumber $espPartObj.PartitionNumber -AccessPath "$($cand):" -ErrorAction SilentlyContinue
          if (Test-Path "$($cand):\\") {
            $espLetter = $cand
            $tempMountedPath = "$($cand):"
            break
          }
        }
      }
    }
  }

  $existingBcd = if ($espLetter -and (Test-Path "$espLetter:\\EFI\\Microsoft\\Boot\\BCD")) {
    "$espLetter:\\EFI\\Microsoft\\Boot\\BCD"
  } elseif (Test-Path "$drv:\\Boot\\BCD") {
    "$drv:\\Boot\\BCD"
  } else {
    ""
  }
  if ($existingBcd) {
    $backupPath = Join-Path $bakRoot "BCD_Backup_$stamp.bak"
    & bcdedit.exe /export "$backupPath" /store "$existingBcd" 2>&1 | Out-Null
    $logs += "BCD backed up to $backupPath"
  }

  if (($mode -eq "UEFI" -or $mode -eq "ALL") -and $espLetter) {
    $bcdOut = (& bcdboot.exe "$winPath" /s "$($espLetter):" /f $mode 2>&1) -join " "
    $logs += "bcdboot(UEFI): $bcdOut (exit=$LASTEXITCODE)"
    if (Test-Path "$($espLetter):\\EFI\\Microsoft\\Boot\\BCD") {
      & bcdedit.exe /store "$($espLetter):\\EFI\\Microsoft\\Boot\\BCD" /set "{default}" recoveryenabled Yes 2>&1 | Out-Null
    }
  } else {
    $bcdOut = (& bcdboot.exe "$winPath" /f $mode 2>&1) -join " "
    $logs += "bcdboot($mode): $bcdOut (exit=$LASTEXITCODE)"
  }

  if ($mode -eq "BIOS" -or $mode -eq "ALL") {
    $bsOut = (& bootsect.exe /nt60 "$($drv):" /mbr 2>&1) -join " "
    $logs += "bootsect: $bsOut"
  }

  $ok = ($LASTEXITCODE -eq 0)
  [PSCustomObject]@{
    success = $ok
    backupPath = $backupPath
    outputLog = ($logs -join " | ")
  } | ConvertTo-Json -Compress
} finally {
  if ($tempMountedPath -and $espPartObj) {
    Remove-PartitionAccessPath -DiskNumber $espPartObj.DiskNumber -PartitionNumber $espPartObj.PartitionNumber -AccessPath $tempMountedPath -ErrorAction SilentlyContinue
  }
}
  `.trim();
};

export const buildDriverEnumScript = (targetDrive: string, isOfflineTarget: boolean): string => {
  const drv = sanitizeDriveLetter(targetDrive);
  if (isOfflineTarget) {
    return `
$ErrorActionPreference = "SilentlyContinue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
& dism.exe /Image:${drv}:\\ /Get-Drivers 2>&1
    `.trim();
  }
  return `
$ErrorActionPreference = "SilentlyContinue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
& pnputil.exe /enum-drivers 2>&1
  `.trim();
};

export const buildRemoveDriverScript = (
  infName: string,
  targetDrive: string,
  isOfflineTarget: boolean
): string | null => {
  const cleanInf = sanitizeDriverInfName(infName);
  if (!cleanInf) return null;
  const drv = sanitizeDriveLetter(targetDrive);
  if (isOfflineTarget) {
    return `
$ErrorActionPreference = "Continue"
$out = (& dism.exe /Image:${drv}:\\ /Remove-Driver /Driver:${cleanInf} 2>&1) -join " "
[PSCustomObject]@{ success = ($LASTEXITCODE -eq 0); outputLog = $out } | ConvertTo-Json -Compress
    `.trim();
  }
  return `
$ErrorActionPreference = "Continue"
$out = (& pnputil.exe /delete-driver ${cleanInf} /uninstall /force 2>&1) -join " "
[PSCustomObject]@{ success = ($LASTEXITCODE -eq 0); outputLog = $out } | ConvertTo-Json -Compress
  `.trim();
};

const PREVIEW_MOCK_DRIVERS: ThirdPartyDriverEntry[] = [
  {
    publishedName: 'oem12.inf',
    originalFileName: 'nv_dispi.inf',
    provider: 'NVIDIA',
    className: 'Display',
    date: '2026-09-14',
    version: '32.0.15.6590'
  },
  {
    publishedName: 'oem19.inf',
    originalFileName: 'rt640x64.inf',
    provider: 'Realtek',
    className: 'Net',
    date: '2026-05-20',
    version: '10.71.312.2026'
  },
  {
    publishedName: 'oem27.inf',
    originalFileName: 'vgkbootstatus.inf',
    provider: 'Third-Party Kernel Anticheat / Filter',
    className: 'System',
    date: '2026-02-01',
    version: '1.14.0.2'
  }
];

let previewRemovedInfs = new Set<string>();

export const resetPreviewDriverState = () => {
  previewRemovedInfs = new Set<string>();
};

export const auditEfiAndBcd = async (
  targetDrive: string,
  isOfflineTarget: boolean
): Promise<EfiBcdAuditReport> => {
  const drv = sanitizeDriveLetter(targetDrive);
  if (!isLiveWindowsRuntime()) {
    return {
      firmwareType: 'UEFI',
      targetDrive: drv,
      windowsDirExists: true,
      espDetected: true,
      espLetter: 'S',
      espSizeMb: 100,
      bcdPresent: true,
      bcdPath: `${drv}:\\EFI\\Microsoft\\Boot\\BCD (Preview ESP)`,
      bootEntriesCount: 2,
      recoveryEnabled: true,
      testSigning: false,
      issues: [],
      rawSummary: `Preview ${isOfflineTarget ? 'WinPE/Offline' : 'Live'} UEFI GPT ESP (100 MB) · BCD Healthy (2 entries)`
    };
  }

  const res = await systemApi.runPowerShell(buildEfiBcdAuditScript(drv), 'WinPE:AuditEfiBcd');
  const parsed = extractJsonBlock(res.output || '');
  if (!parsed) {
    return {
      firmwareType: 'Unknown',
      targetDrive: drv,
      windowsDirExists: false,
      espDetected: false,
      bcdPresent: false,
      bootEntriesCount: 0,
      issues: ['EFI/BCD 점검 응답을 파싱할 수 없습니다 (관리자/WinPE 권한 확인 필요).'],
      rawSummary: res.error || res.output || 'Audit failed'
    };
  }

  const issues: string[] = [];
  if (!parsed.windowsDirExists) issues.push(`${drv}:\\Windows 폴더가 감지되지 않았습니다.`);
  if (parsed.firmwareType === 'UEFI' && !parsed.espDetected) issues.push('GPT EFI 시스템 파티션(ESP)이 감지되지 않았습니다.');
  if (!parsed.bcdPresent) issues.push('BCD 부트 구성 저장소가 누락되었거나 접근할 수 없습니다.');
  if (parsed.recoveryEnabled === false) issues.push('BCD recoveryenabled=No 상태로 WinRE 자동 복구가 꺼져 있습니다.');
  if (parsed.testSigning === true) issues.push('BCD testsigning=Yes 상태로 서명 정책이 완화되어 있습니다.');

  return {
    firmwareType: parsed.firmwareType === 'UEFI' || parsed.firmwareType === 'LegacyBIOS' ? parsed.firmwareType : 'Unknown',
    targetDrive: drv,
    windowsDirExists: Boolean(parsed.windowsDirExists),
    espDetected: Boolean(parsed.espDetected),
    espLetter: parsed.espLetter ? String(parsed.espLetter) : undefined,
    espSizeMb: parsed.espSizeMb ? Number(parsed.espSizeMb) : undefined,
    bcdPresent: Boolean(parsed.bcdPresent),
    bcdPath: parsed.bcdPath ? String(parsed.bcdPath) : undefined,
    bootEntriesCount: Number(parsed.bootEntriesCount || 0),
    recoveryEnabled: parsed.recoveryEnabled !== false,
    testSigning: Boolean(parsed.testSigning),
    issues,
    rawSummary: `${parsed.firmwareType} · ESP=${parsed.espDetected ? `${parsed.espSizeMb || 0}MB` : 'Missing'} · BCD=${parsed.bcdPresent ? `${parsed.bootEntriesCount} entries` : 'Missing'}`
  };
};

export const rebuildEfiAndBcd = async (
  targetDrive: string,
  firmwareMode: BootFirmwareMode,
  isKo = true
): Promise<EfiBcdRebuildResult> => {
  const drv = sanitizeDriveLetter(targetDrive);
  const mode = sanitizeBootFirmwareMode(firmwareMode);
  if (!isLiveWindowsRuntime()) {
    const simulatedBackup = `${PathManager.getConfig().logs}\\BCD_Backup_preview.bak`;
    return {
      success: true,
      firmwareMode: mode,
      targetDrive: drv,
      backupPath: simulatedBackup,
      message: isKo
        ? `시뮬레이션 완료: ${drv}:\\Windows 기준 ${mode} EFI/BCD 부트로더가 재구축되었습니다.`
        : `Simulated ${mode} EFI/BCD bootloader rebuild completed for ${drv}:\\Windows.`,
      outputLog: `bcdboot ${drv}:\\Windows /f ${mode} -> Boot files successfully created (Preview)`
    };
  }

  const res = await systemApi.runPowerShell(
    buildEfiBcdRebuildScript(drv, mode),
    'WinPE:RebuildEfiBcd'
  );
  const parsed = extractJsonBlock(res.output || '');
  const success = Boolean(res.success && parsed?.success);
  return {
    success,
    firmwareMode: mode,
    targetDrive: drv,
    backupPath: parsed?.backupPath ? String(parsed.backupPath) : undefined,
    message: success
      ? isKo
        ? `${drv}: 드라이브 ${mode} EFI/BCD 부트로더 재구축을 완료했습니다.`
        : `Rebuilt ${mode} EFI/BCD bootloader for ${drv}:\\Windows.`
      : parsed?.message ||
        res.error ||
        (isKo
          ? 'EFI/BCD 재구축에 실패했습니다. WinPE 관리자 권한 또는 디스크 파티션을 확인하세요.'
          : 'Failed to rebuild EFI/BCD bootloader.'),
    outputLog: parsed?.outputLog || res.output
  };
};

export const enumerateThirdPartyDrivers = async (
  targetDrive: string,
  isOfflineTarget: boolean
): Promise<ThirdPartyDriverEntry[]> => {
  if (!isLiveWindowsRuntime()) {
    return PREVIEW_MOCK_DRIVERS.filter((d) => !previewRemovedInfs.has(d.publishedName));
  }
  const drv = sanitizeDriveLetter(targetDrive);
  const res = await systemApi.runPowerShell(
    buildDriverEnumScript(drv, isOfflineTarget),
    isOfflineTarget ? 'WinPE:EnumOfflineDrivers' : 'Live:EnumThirdPartyDrivers'
  );
  const output = res.output || '';
  return isOfflineTarget ? parseDismDriversOutput(output) : parsePnpUtilDriversOutput(output);
};

export const removeThirdPartyDriver = async (
  infName: string,
  targetDrive: string,
  isOfflineTarget: boolean,
  isKo = true
): Promise<DriverRemovalResult> => {
  const cleanInf = sanitizeDriverInfName(infName);
  if (!cleanInf) {
    return {
      success: false,
      publishedName: infName,
      message: isKo
        ? `보안 검증 거부: 올바른 타사 드라이버 이름(oem*.inf)이 아닙니다 (${infName}).`
        : `Validation rejected: Invalid oem*.inf driver package name (${infName}).`
    };
  }

  if (!isLiveWindowsRuntime()) {
    previewRemovedInfs.add(cleanInf);
    return {
      success: true,
      publishedName: cleanInf,
      message: isKo
        ? `시뮬레이션 완료: 문제 드라이버(${cleanInf})가 드라이버 저장소에서 제거되었습니다.`
        : `Simulated removal of driver package ${cleanInf}.`,
      outputLog: `${isOfflineTarget ? `dism /Image:${sanitizeDriveLetter(targetDrive)}:\\ /Remove-Driver /Driver:${cleanInf}` : `pnputil /delete-driver ${cleanInf} /uninstall /force`} -> Success (Preview)`
    };
  }

  const script = buildRemoveDriverScript(cleanInf, targetDrive, isOfflineTarget);
  if (!script) {
    return {
      success: false,
      publishedName: cleanInf,
      message: isKo ? '유효한 제거 스크립트를 생성할 수 없습니다.' : 'Failed to build removal script.'
    };
  }

  const res = await systemApi.runPowerShell(
    script,
    isOfflineTarget ? 'WinPE:RemoveOfflineDriver' : 'Live:RemoveDriver'
  );
  const parsed = extractJsonBlock(res.output || '');
  const success = Boolean(res.success && parsed?.success);
  return {
    success,
    publishedName: cleanInf,
    message: success
      ? isKo
        ? `타사 드라이버(${cleanInf}) 제거가 완료되었습니다.`
        : `Removed third-party driver ${cleanInf}.`
      : res.error ||
        (isKo
          ? `${cleanInf} 드라이버 제거에 실패했습니다.`
          : `Failed to remove driver ${cleanInf}.`),
    outputLog: parsed?.outputLog || res.output
  };
};
