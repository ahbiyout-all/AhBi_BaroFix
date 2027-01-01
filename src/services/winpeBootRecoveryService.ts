import { systemApi } from '@/services/systemApi';
import { isLiveWindowsRuntime } from '@/services/windowsAutoScanner';
import { PathManager } from '@/utils/pathManager';
import { escapePsString } from '@/services/powerShellCommands';
import { safeStorage } from '@/utils/safeStorage';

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
  backupPath?: string;
  backupSuccess?: boolean;
}

export interface DriverBackupResult {
  success: boolean;
  publishedName: string;
  backupPath?: string;
  message: string;
  outputLog?: string;
}

export interface BatchDriverRemovalResult {
  total: number;
  removed: number;
  failed: number;
  backupCount: number;
  results: DriverRemovalResult[];
}

export interface DriverBackupRecord {
  id: string;
  publishedName: string;
  originalFileName?: string;
  provider?: string;
  className?: string;
  version?: string;
  targetDrive: string;
  isOfflineTarget: boolean;
  backupPath: string;
  createdAt: string;
  restoredAt?: string;
  lastRestoreFailed?: boolean;
}

export interface DriverRestoreResult {
  success: boolean;
  backupId: string;
  publishedName: string;
  message: string;
  outputLog?: string;
}

export const DRIVER_BACKUPS_STORAGE_KEY = 'ahbi_driver_backups_v1';
const MAX_DRIVER_BACKUP_RECORDS = 50;

export const sanitizeBackupDirPath = (rawPath: string): string | null => {
  const trimmed = String(rawPath || '').trim();
  if (!trimmed || trimmed.length > 260) return null;
  if (!/^[A-Za-z]:\\/.test(trimmed)) return null;
  if (/(^|[\\/])\.\.([\\/]|$)/.test(trimmed)) return null;
  if (/["'`;|&$<>!%\r\n]/.test(trimmed)) return null;
  return trimmed;
};

export const listDriverBackups = (): DriverBackupRecord[] => {
  try {
    const raw = safeStorage.getItem(DRIVER_BACKUPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is DriverBackupRecord =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.publishedName === 'string' &&
          typeof item.backupPath === 'string'
      )
      .slice(0, MAX_DRIVER_BACKUP_RECORDS);
  } catch {
    return [];
  }
};

const writeDriverBackups = (records: DriverBackupRecord[]): void => {
  try {
    safeStorage.setItem(
      DRIVER_BACKUPS_STORAGE_KEY,
      JSON.stringify(records.slice(0, MAX_DRIVER_BACKUP_RECORDS))
    );
  } catch {
    // Ignore storage quota errors
  }
};

const saveDriverBackupRecord = (record: DriverBackupRecord): void => {
  const current = listDriverBackups();
  const next = [record, ...current.filter((r) => r.id !== record.id)].slice(
    0,
    MAX_DRIVER_BACKUP_RECORDS
  );
  writeDriverBackups(next);
};

export const deleteDriverBackup = (id: string): DriverBackupRecord[] => {
  const next = listDriverBackups().filter((r) => r.id !== id);
  writeDriverBackups(next);
  return next;
};

export const clearDriverBackups = (): void => {
  writeDriverBackups([]);
};

export interface DriverSuspectMatch {
  publishedName: string;
  severity: 'high' | 'medium';
  reasonKo: string;
  reasonEn: string;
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

const DRIVER_SIGNATURE_RULES: Array<{
  trigger: RegExp;
  driverPattern: RegExp;
  reasonKo: string;
  reasonEn: string;
  severity: 'high' | 'medium';
}> = [
  {
    trigger: /(nvlddmkm|nvidia|0x00000116|0x00000119|0x00000117|video_tdr|video_scheduler)/i,
    driverPattern: /(nv_disp|nvidia|nvlddmkm|display)/i,
    reasonKo: '그래픽(TDR/BSOD) 오류와 연관된 디스플레이 드라이버 의심',
    reasonEn: 'Suspected display driver linked to GPU/TDR BSOD events',
    severity: 'high'
  },
  {
    trigger: /(amdkmd|atikmdag|radeon|0x00000116|0x00000119|video_tdr)/i,
    driverPattern: /(amd|ati|radeon|u0\d+\.inf)/i,
    reasonKo: 'AMD 그래픽 크래시와 연관된 드라이버 의심',
    reasonEn: 'Suspected AMD display driver linked to GPU crash',
    severity: 'high'
  },
  {
    trigger: /(igdkmd|igfx|intel.*graphics|0x00000116)/i,
    driverPattern: /(iigd|igdlh|intel.*display)/i,
    reasonKo: 'Intel 내장 그래픽 크래시와 연관된 드라이버 의심',
    reasonEn: 'Suspected Intel graphics driver linked to GPU crash',
    severity: 'high'
  },
  {
    trigger: /(vgk|vanguard|easyanticheat|battleye|anticheat|xigncode|nprotect)/i,
    driverPattern: /(vgk|vanguard|anticheat|riot|battleye|npk|xign)/i,
    reasonKo: '커널 안티치트 · 필터 드라이버 충돌 의심',
    reasonEn: 'Suspected kernel anti-cheat / filter driver conflict',
    severity: 'high'
  },
  {
    trigger: /(rt640|rtwlane|rtwlan|realtek|0x000000d1|driver_irql_not_less)/i,
    driverPattern: /(realtek|rt640|rtw|net)/i,
    reasonKo: 'IRQL/네트워크 BSOD와 연관된 드라이버 의심',
    reasonEn: 'Suspected network driver linked to IRQL/NDIS BSOD',
    severity: 'medium'
  },
  {
    trigger: /(0x0000007b|inaccessible_boot_device|storahci|stornvme|iaStor)/i,
    driverPattern: /(iastor|storahci|stornvme|nvme|ahci|raid|scsi)/i,
    reasonKo: '부팅 저장소 컨트롤러(0x7B) 연관 드라이버 의심',
    reasonEn: 'Suspected storage controller driver linked to 0x7B boot failure',
    severity: 'high'
  },
  {
    trigger: /(0x0000009f|driver_power_state_failure)/i,
    driverPattern: /(bluetooth|wlan|wifi|net|display|audio|thunderbolt)/i,
    reasonKo: '전원 상태 전환(0x9F) 지연 연관 가능 드라이버',
    reasonEn: 'Possible driver tied to power state failure (0x9F)',
    severity: 'medium'
  }
];

export const extractBsodSuspectKeywords = (
  bsodEvents: Array<{ code?: string; symbol?: string; source?: string; parameters?: string; dumpFile?: string }> = [],
  issues: Array<{ id?: string; titleKo?: string; titleEn?: string; evidenceKo?: string; evidenceEn?: string }> = []
): string[] => {
  const tokens = new Set<string>();
  for (const ev of bsodEvents) {
    if (ev.code) tokens.add(String(ev.code));
    if (ev.symbol) tokens.add(String(ev.symbol));
    if (ev.source) tokens.add(String(ev.source));
    if (ev.parameters) tokens.add(String(ev.parameters));
    if (ev.dumpFile) tokens.add(String(ev.dumpFile));
  }
  for (const iss of issues) {
    const id = String(iss.id || '');
    if (/(bsod|whea|gpu|tdr|minifilter|driver|pnp|0x0000|lke)/i.test(id)) {
      if (iss.titleKo) tokens.add(iss.titleKo);
      if (iss.titleEn) tokens.add(iss.titleEn);
      if (iss.evidenceKo) tokens.add(iss.evidenceKo);
      if (iss.evidenceEn) tokens.add(iss.evidenceEn);
    }
  }
  return Array.from(tokens).filter(Boolean);
};

export const matchSuspectDrivers = (
  drivers: ThirdPartyDriverEntry[],
  suspectHints: string[]
): Record<string, DriverSuspectMatch> => {
  const result: Record<string, DriverSuspectMatch> = {};
  const joinedHints = suspectHints.join(' ').trim();
  if (!joinedHints) return result;

  // Direct *.sys / *.inf mention matching
  const sysMatches = Array.from(
    new Set(
      (joinedHints.match(/\b([a-z0-9_\-]{3,})\.(?:sys|inf)\b/gi) || []).map((m) =>
        m.replace(/\.(?:sys|inf)$/i, '').toLowerCase()
      )
    )
  ).filter((stem) => !/^(ntoskrnl|hal|win32k|acpi|pci|disk|fltmgr|ntfs|tcpip|ndis)$/.test(stem));

  for (const drv of drivers) {
    const haystack = [drv.originalFileName || '', drv.provider || '', drv.className || '']
      .join(' ')
      .toLowerCase();

    const directHit = sysMatches.find((stem) => haystack.includes(stem));
    if (directHit) {
      result[drv.publishedName] = {
        publishedName: drv.publishedName,
        severity: 'high',
        reasonKo: `크래시 로그 직접 일치 (${directHit})`,
        reasonEn: `Direct crash log match (${directHit})`
      };
      continue;
    }

    for (const rule of DRIVER_SIGNATURE_RULES) {
      if (rule.trigger.test(joinedHints) && rule.driverPattern.test(haystack)) {
        result[drv.publishedName] = {
          publishedName: drv.publishedName,
          severity: rule.severity,
          reasonKo: rule.reasonKo,
          reasonEn: rule.reasonEn
        };
        break;
      }
    }
  }

  return result;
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
$winExists = Test-Path "$($drv):\\Windows\\System32\\ntoskrnl.exe"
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
  $targetPartObj = Get-Partition -DriveLetter $drv -ErrorAction SilentlyContinue
  $allEspParts = @(Get-Partition -ErrorAction SilentlyContinue | Where-Object { $_.GptType -eq "{c12a7328-f81f-11d2-ba4b-00a0c93bc93b}" })
  if ($targetPartObj) {
    $espPartObj = $allEspParts | Where-Object { $_.DiskNumber -eq $targetPartObj.DiskNumber } | Select-Object -First 1
  }
  if (-not $espPartObj -and $allEspParts.Count -gt 0) {
    $espPartObj = $allEspParts | Select-Object -First 1
  }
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
  if ($espLetter) { $candidates += "$($espLetter):\\EFI\\Microsoft\\Boot\\BCD" }
  $candidates += "$($drv):\\Boot\\BCD"
  foreach ($c in $candidates) {
    if (Test-Path $c) {
      $bcdPresent = $true
      $bcdPath = $c
      break
    }
  }

  if ($bcdPresent -and $bcdPath) {
    $bcdOut = (& bcdedit.exe /store "$bcdPath" /enum ALL 2>&1) -join "\`n"
    $bootEntries = ([regex]::Matches($bcdOut, '(?im)^(?:identifier|식별자)\\s+')).Count
    if ($bcdOut -match '(?im)recoveryenabled\\s+(?:No|아니요)') { $recoveryEnabled = $false }
    if ($bcdOut -match '(?im)testsigning\\s+(?:Yes|예)') { $testSigning = $true }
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
    String(backupDir || `${PathManager.getConfig().backups}\\Boot` || 'C:\\AhBiYout_Helper\\Backups\\Boot').replace(/[<>|"?*\r\n]/g, '')
  );

  return `
$ErrorActionPreference = "Continue"
$drv = "${drv}"
$mode = "${mode}"
$winPath = "$($drv):\\Windows"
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
  $targetPartObj = Get-Partition -DriveLetter $drv -ErrorAction SilentlyContinue
  $allEspParts = @(Get-Partition -ErrorAction SilentlyContinue | Where-Object { $_.GptType -eq "{c12a7328-f81f-11d2-ba4b-00a0c93bc93b}" })
  if ($targetPartObj) {
    $espPartObj = $allEspParts | Where-Object { $_.DiskNumber -eq $targetPartObj.DiskNumber } | Select-Object -First 1
  }
  if (-not $espPartObj -and $allEspParts.Count -gt 0) {
    $espPartObj = $allEspParts | Select-Object -First 1
  }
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

  $targetDiskStyle = ""
  if ($targetPartObj) {
    try {
      $td = Get-Disk -Number $targetPartObj.DiskNumber -ErrorAction SilentlyContinue
      if ($td -and $td.PartitionStyle) { $targetDiskStyle = [string]$td.PartitionStyle }
    } catch {}
  }

  $existingBcd = if ($espLetter -and (Test-Path "$($espLetter):\\EFI\\Microsoft\\Boot\\BCD")) {
    "$($espLetter):\\EFI\\Microsoft\\Boot\\BCD"
  } elseif (Test-Path "$($drv):\\Boot\\BCD") {
    "$($drv):\\Boot\\BCD"
  } else {
    ""
  }
  if ($existingBcd) {
    $backupPath = Join-Path $bakRoot "BCD_Backup_$stamp.bak"
    & bcdedit.exe /store "$existingBcd" /export "$backupPath" 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0 -and (Test-Path $backupPath)) {
      $logs += "BCD backed up to $backupPath"
    } else {
      $logs += "BCD backup failed (exit=$LASTEXITCODE)"
      $backupPath = ""
    }
  }

  $bcdExit = 1
  if ($mode -eq "UEFI" -and -not $espLetter) {
    [PSCustomObject]@{
      success = $false
      backupPath = $backupPath
      message = "EFI System Partition (ESP) not found for drive $($drv):"
      outputLog = ($logs -join " | ")
    } | ConvertTo-Json -Compress
    return
  } elseif (($mode -eq "UEFI" -or $mode -eq "ALL") -and $espLetter) {
    $bcdOut = (& bcdboot.exe "$winPath" /s "$($espLetter):" /f $mode 2>&1) -join " "
    $bcdExit = $LASTEXITCODE
    $logs += "bcdboot(UEFI): $bcdOut (exit=$bcdExit)"
    if (Test-Path "$($espLetter):\\EFI\\Microsoft\\Boot\\BCD") {
      & bcdedit.exe /store "$($espLetter):\\EFI\\Microsoft\\Boot\\BCD" /set "{default}" recoveryenabled Yes 2>&1 | Out-Null
    }
  } else {
    $bcdOut = (& bcdboot.exe "$winPath" /s "$($drv):" /f $mode 2>&1) -join " "
    $bcdExit = $LASTEXITCODE
    $logs += "bcdboot($mode): $bcdOut (exit=$bcdExit)"
  }

  $bsExit = 0
  if ($mode -eq "BIOS" -or ($mode -eq "ALL" -and $targetDiskStyle -ne "GPT")) {
    $bsOut = (& bootsect.exe /nt60 "$($drv):" /mbr 2>&1) -join " "
    $bsExit = $LASTEXITCODE
    $logs += "bootsect: $bsOut (exit=$bsExit)"
  } elseif ($mode -eq "ALL" -and $targetDiskStyle -eq "GPT") {
    $logs += "bootsect skipped (GPT disk)"
  }

  $ok = if ($mode -eq "BIOS") { ($bcdExit -eq 0 -and $bsExit -eq 0) } else { ($bcdExit -eq 0) }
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

export const buildBackupDriverScript = (
  infName: string,
  targetDrive: string,
  isOfflineTarget: boolean,
  backupRoot?: string
): string | null => {
  const cleanInf = sanitizeDriverInfName(infName);
  if (!cleanInf) return null;
  const drv = sanitizeDriveLetter(targetDrive);
  const safeRoot = escapePsString(
    (backupRoot && backupRoot.trim()) ||
      (isOfflineTarget ? `${drv}:\\AhBiYout_Helper\\Backups\\Drivers` : 'C:\\AhBiYout_Helper\\Backups\\Drivers')
  );
  const infStem = cleanInf.replace(/\.inf$/i, '');

  if (isOfflineTarget) {
    return `
$ErrorActionPreference = "Continue"
$drv = "${drv}"
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$dest = Join-Path "${safeRoot}" "${infStem}_$stamp"
New-Item -ItemType Directory -Path $dest -Force -ErrorAction SilentlyContinue | Out-Null
$infFile = "$($drv):\\Windows\\INF\\${cleanInf}"
$copied = 0
if (Test-Path $infFile) {
  Copy-Item -Path $infFile -Destination $dest -Force -ErrorAction SilentlyContinue
  if (Test-Path (Join-Path $dest "${cleanInf}")) { $copied++ }
}
$drvInfo = (& dism.exe /Image:$($drv):\\ /Get-DriverInfo /Driver:${cleanInf} 2>&1) -join "\`n"
if ($drvInfo -match 'Original File Name\\s*:\\s*([^\\r\\n]+)|원래 파일 이름\\s*:\\s*([^\\r\\n]+)') {
  $orig = if ($Matches[1]) { $Matches[1].Trim() } else { $Matches[2].Trim() }
  $origBase = [System.IO.Path]::GetFileNameWithoutExtension($orig)
  if ($origBase) {
    $repoDir = "$($drv):\\Windows\\System32\\DriverStore\\FileRepository"
    $pkgDirs = @(Get-ChildItem -Path $repoDir -Directory -Filter "$origBase.inf_*" -ErrorAction SilentlyContinue)
    foreach ($pd in $pkgDirs) {
      Copy-Item -Path $pd.FullName -Destination $dest -Recurse -Force -ErrorAction SilentlyContinue
      $copied++
    }
  }
}
$ok = ($copied -gt 0)
[PSCustomObject]@{ success = $ok; backupPath = $dest; copied = $copied; outputLog = "Offline driver backup items=$copied -> $dest" } | ConvertTo-Json -Compress
    `.trim();
  }

  return `
$ErrorActionPreference = "Continue"
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$dest = Join-Path "${safeRoot}" "${infStem}_$stamp"
New-Item -ItemType Directory -Path $dest -Force -ErrorAction SilentlyContinue | Out-Null
$out = (& pnputil.exe /export-driver ${cleanInf} "$dest" 2>&1) -join " "
$exportedCount = @(Get-ChildItem -Path $dest -Recurse -File -ErrorAction SilentlyContinue).Count
$ok = ($LASTEXITCODE -eq 0 -and $exportedCount -gt 0)
[PSCustomObject]@{ success = $ok; backupPath = $dest; outputLog = $out } | ConvertTo-Json -Compress
  `.trim();
};

export const buildRestoreDriverScript = (
  backupPath: string,
  targetDrive: string,
  isOfflineTarget: boolean
): string | null => {
  const cleanDir = sanitizeBackupDirPath(backupPath);
  if (!cleanDir) return null;
  const safeDir = escapePsString(cleanDir);
  const drv = sanitizeDriveLetter(targetDrive);

  if (isOfflineTarget) {
    return `
$ErrorActionPreference = "Continue"
$drv = "${drv}"
$src = "${safeDir}"
if (-not (Test-Path -LiteralPath $src)) {
  [PSCustomObject]@{ success = $false; outputLog = "Backup folder not found: $src" } | ConvertTo-Json -Compress
  exit 1
}
$out = (& dism.exe /Image:$($drv):\\ /Add-Driver /Driver:"$src" /Recurse 2>&1) -join " "
[PSCustomObject]@{ success = ($LASTEXITCODE -eq 0); outputLog = $out } | ConvertTo-Json -Compress
    `.trim();
  }

  return `
$ErrorActionPreference = "Continue"
$src = "${safeDir}"
if (-not (Test-Path -LiteralPath $src)) {
  [PSCustomObject]@{ success = $false; outputLog = "Backup folder not found: $src" } | ConvertTo-Json -Compress
  exit 1
}
$infPattern = Join-Path $src "*.inf"
$out = (& pnputil.exe /add-driver "$infPattern" /subdirs /install 2>&1) -join " "
[PSCustomObject]@{ success = ($LASTEXITCODE -eq 0); outputLog = $out } | ConvertTo-Json -Compress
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
    const simulatedBackup = `${PathManager.getConfig().backups}\\Boot\\BCD_Backup_preview.bak`;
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
        parsed?.outputLog ||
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
  if (!res.success && !output.trim()) {
    throw new Error(res.error || 'Driver enumeration failed');
  }
  return isOfflineTarget ? parseDismDriversOutput(output) : parsePnpUtilDriversOutput(output);
};

export const backupThirdPartyDriver = async (
  infName: string,
  targetDrive: string,
  isOfflineTarget: boolean,
  isKo = true,
  meta?: Pick<ThirdPartyDriverEntry, 'originalFileName' | 'provider' | 'className' | 'version'>
): Promise<DriverBackupResult> => {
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

  const drv = sanitizeDriveLetter(targetDrive);
  const backupRoot = isOfflineTarget
    ? `${drv}:\\AhBiYout_Helper\\Backups\\Drivers`
    : `${PathManager.getConfig().logs.replace(/\\logs?$/i, '')}\\Backups\\Drivers`;

  const makeRecord = (pathStr: string): DriverBackupRecord => ({
    id: `drvbak_${Date.now()}_${cleanInf.replace(/\W+/g, '')}_${Math.random().toString(36).slice(2, 6)}`,
    publishedName: cleanInf,
    originalFileName: meta?.originalFileName,
    provider: meta?.provider,
    className: meta?.className,
    version: meta?.version,
    targetDrive: drv,
    isOfflineTarget,
    backupPath: pathStr,
    createdAt: new Date().toISOString()
  });

  if (!isLiveWindowsRuntime()) {
    const simPath = `${backupRoot}\\${cleanInf.replace(/\.inf$/i, '')}_preview_${Date.now()}`;
    saveDriverBackupRecord(makeRecord(simPath));
    return {
      success: true,
      publishedName: cleanInf,
      backupPath: simPath,
      message: isKo
        ? `시뮬레이션 백업 완료: ${cleanInf} → ${simPath}`
        : `Simulated backup for ${cleanInf} → ${simPath}`,
      outputLog: `export-driver ${cleanInf} -> ${simPath} (Preview)`
    };
  }

  const script = buildBackupDriverScript(cleanInf, drv, isOfflineTarget, backupRoot);
  if (!script) {
    return {
      success: false,
      publishedName: cleanInf,
      message: isKo ? '유효한 백업 스크립트를 생성할 수 없습니다.' : 'Failed to build backup script.'
    };
  }

  const res = await systemApi.runPowerShell(
    script,
    isOfflineTarget ? 'WinPE:BackupOfflineDriver' : 'Live:BackupDriver'
  );
  const parsed = extractJsonBlock(res.output || '');
  const success = Boolean(res.success && parsed?.success);
  const savedPath = parsed?.backupPath ? String(parsed.backupPath) : undefined;
  if (success && savedPath) {
    saveDriverBackupRecord(makeRecord(savedPath));
  }
  return {
    success,
    publishedName: cleanInf,
    backupPath: savedPath,
    message: success
      ? isKo
        ? `드라이버(${cleanInf}) 백업 완료: ${savedPath || backupRoot}`
        : `Backed up ${cleanInf} to ${savedPath || backupRoot}`
      : parsed?.outputLog ||
        res.error ||
        (isKo ? `${cleanInf} 백업에 실패했습니다.` : `Failed to back up ${cleanInf}.`),
    outputLog: parsed?.outputLog || res.output
  };
};

export const restoreDriverBackup = async (
  backupId: string,
  targetDriveOverride?: string,
  isOfflineOverride?: boolean,
  isKo = true
): Promise<DriverRestoreResult> => {
  const records = listDriverBackups();
  const target = records.find((r) => r.id === backupId);
  if (!target) {
    return {
      success: false,
      backupId,
      publishedName: '',
      message: isKo
        ? '선택한 드라이버 백업 이력을 찾을 수 없습니다.'
        : 'Selected driver backup record was not found.'
    };
  }

  const drv = sanitizeDriveLetter(targetDriveOverride || target.targetDrive);
  const offline = isOfflineOverride !== undefined ? isOfflineOverride : target.isOfflineTarget;
  const cleanDir = sanitizeBackupDirPath(target.backupPath);
  if (!cleanDir) {
    return {
      success: false,
      backupId: target.id,
      publishedName: target.publishedName,
      message: isKo
        ? `보안 검증 거부: 유효하지 않은 백업 폴더 경로입니다 (${target.backupPath}).`
        : `Validation rejected: Invalid backup folder path (${target.backupPath}).`
    };
  }

  if (!isLiveWindowsRuntime()) {
    previewRemovedInfs.delete(target.publishedName);
    const updated = records.map((r) =>
      r.id === target.id
        ? { ...r, restoredAt: new Date().toISOString(), lastRestoreFailed: false }
        : r
    );
    writeDriverBackups(updated);
    return {
      success: true,
      backupId: target.id,
      publishedName: target.publishedName,
      message: isKo
        ? `시뮬레이션 복원 완료: ${target.originalFileName || target.publishedName} 패키지를 재설치했습니다.`
        : `Simulated restore of ${target.originalFileName || target.publishedName}.`,
      outputLog: offline
        ? `dism /Image:${drv}:\\ /Add-Driver /Driver:"${cleanDir}" /Recurse -> Success (Preview)`
        : `pnputil /add-driver "${cleanDir}\\*.inf" /subdirs /install -> Success (Preview)`
    };
  }

  const script = buildRestoreDriverScript(cleanDir, drv, offline);
  if (!script) {
    return {
      success: false,
      backupId: target.id,
      publishedName: target.publishedName,
      message: isKo ? '복원 스크립트를 생성할 수 없습니다.' : 'Failed to build restore script.'
    };
  }

  const res = await systemApi.runPowerShell(
    script,
    offline ? 'WinPE:RestoreOfflineDriver' : 'Live:RestoreDriver'
  );
  const parsed = extractJsonBlock(res.output || '');
  const success = Boolean(res.success && parsed?.success);

  const updated = records.map((r) =>
    r.id === target.id
      ? {
          ...r,
          restoredAt: success ? new Date().toISOString() : r.restoredAt,
          lastRestoreFailed: !success
        }
      : r
  );
  writeDriverBackups(updated);

  return {
    success,
    backupId: target.id,
    publishedName: target.publishedName,
    message: success
      ? isKo
        ? `드라이버(${target.originalFileName || target.publishedName}) 복원 완료.`
        : `Restored driver package ${target.originalFileName || target.publishedName}.`
      : parsed?.outputLog ||
        res.error ||
        (isKo
          ? `${target.publishedName} 드라이버 복원에 실패했습니다.`
          : `Failed to restore driver ${target.publishedName}.`),
    outputLog: parsed?.outputLog || res.output
  };
};

export const removeThirdPartyDriver = async (
  infName: string,
  targetDrive: string,
  isOfflineTarget: boolean,
  isKo = true,
  options?: {
    backupBeforeRemove?: boolean;
    meta?: Pick<ThirdPartyDriverEntry, 'originalFileName' | 'provider' | 'className' | 'version'>;
  }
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

  let backupPath: string | undefined;
  let backupSuccess: boolean | undefined;

  if (options?.backupBeforeRemove) {
    const bak = await backupThirdPartyDriver(
      cleanInf,
      targetDrive,
      isOfflineTarget,
      isKo,
      options.meta
    );
    backupPath = bak.backupPath;
    backupSuccess = bak.success;
    if (!bak.success) {
      return {
        success: false,
        publishedName: cleanInf,
        backupPath,
        backupSuccess: false,
        message: isKo
          ? `백업 실패로 ${cleanInf} 제거를 중단했습니다 (${bak.message})`
          : `Aborted removing ${cleanInf} because backup failed (${bak.message})`,
        outputLog: bak.outputLog
      };
    }
  }

  if (!isLiveWindowsRuntime()) {
    previewRemovedInfs.add(cleanInf);
    return {
      success: true,
      publishedName: cleanInf,
      backupPath,
      backupSuccess,
      message: isKo
        ? `시뮬레이션 완료: 문제 드라이버(${cleanInf})가 제거되었습니다${backupPath ? ` (백업: ${backupPath})` : ''}.`
        : `Simulated removal of driver package ${cleanInf}${backupPath ? ` (backup: ${backupPath})` : ''}.`,
      outputLog: `${isOfflineTarget ? `dism /Image:${sanitizeDriveLetter(targetDrive)}:\\ /Remove-Driver /Driver:${cleanInf}` : `pnputil /delete-driver ${cleanInf} /uninstall /force`} -> Success (Preview)`
    };
  }

  const script = buildRemoveDriverScript(cleanInf, targetDrive, isOfflineTarget);
  if (!script) {
    return {
      success: false,
      publishedName: cleanInf,
      backupPath,
      backupSuccess,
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
    backupPath,
    backupSuccess,
    message: success
      ? isKo
        ? `타사 드라이버(${cleanInf}) 제거 완료${backupPath ? ` (백업: ${backupPath})` : ''}.`
        : `Removed third-party driver ${cleanInf}${backupPath ? ` (backup: ${backupPath})` : ''}.`
      : parsed?.outputLog ||
        res.error ||
        (isKo
          ? `${cleanInf} 드라이버 제거에 실패했습니다.`
          : `Failed to remove driver ${cleanInf}.`),
    outputLog: parsed?.outputLog || res.output
  };
};

export const removeThirdPartyDriversBatch = async (
  infNames: string[],
  targetDrive: string,
  isOfflineTarget: boolean,
  isKo = true,
  options?: {
    backupBeforeRemove?: boolean;
    metaByInf?: Record<
      string,
      Pick<ThirdPartyDriverEntry, 'originalFileName' | 'provider' | 'className' | 'version'>
    >;
    onProgress?: (current: number, total: number, inf: string) => void;
  }
): Promise<BatchDriverRemovalResult> => {
  const uniqueInfs = Array.from(
    new Set(infNames.map((n) => String(n || '').trim().toLowerCase()).filter(Boolean))
  );
  const results: DriverRemovalResult[] = [];
  let removed = 0;
  let failed = 0;
  let backupCount = 0;

  for (let i = 0; i < uniqueInfs.length; i++) {
    const inf = uniqueInfs[i];
    options?.onProgress?.(i + 1, uniqueInfs.length, inf);
    const res = await removeThirdPartyDriver(inf, targetDrive, isOfflineTarget, isKo, {
      backupBeforeRemove: options?.backupBeforeRemove,
      meta: options?.metaByInf?.[inf]
    });
    results.push(res);
    if (res.backupSuccess) backupCount += 1;
    if (res.success) removed += 1;
    else failed += 1;
  }

  return {
    total: uniqueInfs.length,
    removed,
    failed,
    backupCount,
    results
  };
};
