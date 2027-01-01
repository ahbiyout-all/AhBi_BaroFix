import { safeStorage } from '@/utils/safeStorage';
import { isFixSupportedOffline } from '@/services/fixCommandCatalog';

export type LongTaskPhase = 'idle' | 'running' | 'completed' | 'cancelled' | 'error';

export interface LongTaskProgressState {
  jobId: string;
  fixKey: string;
  title: string;
  phase: LongTaskPhase;
  percent: number | null;
  stepLabel: string;
  startedAt: number;
  elapsedMs: number;
  timeoutMs: number;
  logs: string[];
  lastOutputAt?: number;
  isOfflineTarget?: boolean;
  targetDrive?: string;
  exitCode?: number | null;
  errorMessage?: string;
  sleepGuardActive?: boolean;
}

export const AUTO_RESCAN_AFTER_LONG_TASK_KEY = 'ahbi_barofix_auto_rescan_after_long_task_v1';

export const loadAutoRescanPreference = (): boolean => {
  try {
    return safeStorage.getItem(AUTO_RESCAN_AFTER_LONG_TASK_KEY) === '1';
  } catch {
    return false;
  }
};

export const saveAutoRescanPreference = (enabled: boolean): void => {
  try {
    safeStorage.setItem(AUTO_RESCAN_AFTER_LONG_TASK_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors silently
  }
};

export interface LongPsStreamEvent {
  jobId: string;
  type: 'stdout' | 'stderr' | 'done';
  chunk?: string;
  success?: boolean;
  output?: string;
  error?: string;
  exitCode?: number;
  cancelled?: boolean;
}

export const LONG_STREAMING_FIX_KEYS = new Set<string>(['sfc', 'dism', 'masterRepair']);

export const MAX_LIVE_LOG_LINES = 250;

export const isLongStreamingFixKey = (fixKey: string): boolean =>
  LONG_STREAMING_FIX_KEYS.has(fixKey);

/**
 * Formats milliseconds into mm:ss (or hh:mm:ss once >= 1 hour).
 */
export const formatElapsedDuration = (ms: number): string => {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
};

/**
 * Extracts a 0..100 progress percentage from DISM/SFC output lines (English & Korean).
 * Handles:
 *  - DISM bar: `[=====      42.3%       ]`
 *  - SFC English: `Verification 56% complete.`
 *  - SFC Korean: `확인 56% 완료.` / `56% 완료`
 *  - Step markers emitted by masterRepair (`[STEP 1/2]` / `[STEP 2/2]` scale combined progress)
 */
export const extractProgressPercent = (
  line: string,
  options?: { isMasterRepair?: boolean; currentStep?: 1 | 2 }
): number | null => {
  if (!line) return null;
  const cleaned = line.replace(/\0/g, '').trim();
  if (!cleaned) return null;

  let raw: number | null = null;
  const dismBar = cleaned.match(/\[[=\s]*([0-9]+(?:\.[0-9]+)?)\s*%[=\s]*\]/);
  if (dismBar) {
    raw = Number.parseFloat(dismBar[1]);
  } else {
    const sfcPct = cleaned.match(
      /(?:Verification|확인|진행|검증|복구|완료|complete|completed)[^\d%]{0,20}([0-9]+(?:\.[0-9]+)?)\s*%/i
    );
    if (sfcPct) {
      raw = Number.parseFloat(sfcPct[1]);
    } else {
      const trailingPct = cleaned.match(/\b([0-9]{1,3}(?:\.[0-9]+)?)\s*%\s*(?:complete|완료|\.?$)/i);
      if (trailingPct) {
        raw = Number.parseFloat(trailingPct[1]);
      }
    }
  }

  if (raw === null || Number.isNaN(raw)) return null;
  const clamped = Math.max(0, Math.min(100, raw));

  if (options?.isMasterRepair) {
    const step = options.currentStep || 1;
    // DISM takes the bulk of master repair (0%..65%), SFC runs 65%..100%.
    return step === 1
      ? Math.round(clamped * 0.65 * 10) / 10
      : Math.round((65 + clamped * 0.35) * 10) / 10;
  }
  return Math.round(clamped * 10) / 10;
};

/**
 * Detects master repair step markers emitted by buildStreamingMasterRepairScript.
 */
export const detectStepMarker = (
  line: string,
  isKo: boolean
): { step: 1 | 2; label: string } | null => {
  if (!line) return null;
  if (/\[STEP\s*1\s*\/\s*2\]/i.test(line)) {
    return {
      step: 1,
      label: isKo ? '1/2단계 · DISM 이미지 복구' : 'Step 1/2 · DISM RestoreHealth'
    };
  }
  if (/\[STEP\s*2\s*\/\s*2\]/i.test(line)) {
    return {
      step: 2,
      label: isKo ? '2/2단계 · SFC 시스템 파일 복구' : 'Step 2/2 · SFC /scannow'
    };
  }
  return null;
};

const isProgressBarNoiseLine = (line: string): boolean =>
  /^\[[=\s]*[0-9]+(?:\.[0-9]+)?\s*%[=\s]*\]$/.test(line) ||
  /^(?:Verification|확인)\s+[0-9]+(?:\.[0-9]+)?%\s*(?:complete\.?|완료\.?)$/i.test(line);

/**
 * Appends streamed lines to a bounded live log buffer while collapsing consecutive
 * progress-only updates so users see smooth ticking without log spam.
 */
export const appendLiveLogLines = (
  existing: string[],
  chunk: string,
  maxLines: number = MAX_LIVE_LOG_LINES
): string[] => {
  if (!chunk) return existing;
  const incoming = chunk
    .replace(/\0/g, '')
    .split(/\r?\n|\r/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (incoming.length === 0) return existing;

  const next = [...existing];
  for (const line of incoming) {
    const prev = next.length > 0 ? next[next.length - 1] : '';
    if (prev === line) continue;
    if (isProgressBarNoiseLine(line) && isProgressBarNoiseLine(prev)) {
      next[next.length - 1] = line;
    } else {
      next.push(line);
    }
  }
  return next.length > maxLines ? next.slice(next.length - maxLines) : next;
};

const buildResolveSysExe = (exeName: string, varName: string): string =>
  `$${varName} = @((Join-Path $env:SystemRoot "Sysnative\\${exeName}"), (Join-Path $env:SystemRoot "System32\\${exeName}")) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $${varName}) { $${varName} = (Get-Command "${exeName}" -ErrorAction SilentlyContinue).Source }
if (-not $${varName}) { throw "${exeName} was not found in Sysnative, System32, or PATH." }`;

/**
 * Emits a real-time polling PowerShell wrapper around Start-Process + FileShare.ReadWrite
 * so UTF-16LE `\r`-terminated output from SFC/DISM streams live without pipe deadlock.
 */
const buildPollingRunnerPs = (params: {
  exeVar: string;
  argsExpr: string;
  prefix: string;
  failPrefix: string;
  extraCheckPs?: string;
}): string => {
  const { exeVar, argsExpr, prefix, failPrefix, extraCheckPs = '' } = params;
  return `$${prefix}Out = [System.IO.Path]::GetTempFileName()
$${prefix}Err = [System.IO.Path]::GetTempFileName()
$${prefix}BytePos = 0L
$${prefix}IsUtf16 = $null
$${prefix}Seen = ""
try {
  $${prefix}Proc = Start-Process -FilePath $${exeVar} -ArgumentList ${argsExpr} -NoNewWindow -PassThru -RedirectStandardOutput $${prefix}Out -RedirectStandardError $${prefix}Err
  $null = $${prefix}Proc.Handle
  function Read-FullShared($filePath) {
    if (-not (Test-Path $filePath)) { return "" }
    try {
      $fs = [System.IO.File]::Open($filePath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
      try {
        $len = [int]$fs.Length
        if ($len -le 0) { return "" }
        $buf = New-Object byte[] $len
        $read = $fs.Read($buf, 0, $len)
        if ($read -le 0) { return "" }
        if ($buf -contains 0) {
          $evenLen = $read -band (-bnot 1)
          if ($evenLen -le 0) { return "" }
          return [System.Text.Encoding]::Unicode.GetString($buf, 0, $evenLen)
        }
        try {
          $strictUtf8 = New-Object System.Text.UTF8Encoding($false, $true)
          return $strictUtf8.GetString($buf, 0, $read)
        } catch {
          return [System.Text.Encoding]::Default.GetString($buf, 0, $read)
        }
      } finally { $fs.Dispose() }
    } catch { return "" }
  }
  function Read-IncrementalChunk($filePath, [ref]$offsetRef, [ref]$utf16Ref) {
    if (-not (Test-Path $filePath)) { return "" }
    try {
      $fs = [System.IO.File]::Open($filePath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
      try {
        $len = $fs.Length
        if ($len -le $offsetRef.Value) { return "" }
        $toRead = [int]($len - $offsetRef.Value)
        if ($toRead -le 0) { return "" }
        $null = $fs.Seek($offsetRef.Value, [System.IO.SeekOrigin]::Begin)
        $buf = New-Object byte[] $toRead
        $read = $fs.Read($buf, 0, $toRead)
        if ($read -le 0) { return "" }
        if ($null -eq $utf16Ref.Value) {
          $utf16Ref.Value = ($buf -contains 0)
        }
        if ($utf16Ref.Value) {
          $evenLen = $read -band (-bnot 1)
          if ($evenLen -le 0) { return "" }
          $offsetRef.Value += $evenLen
          return [System.Text.Encoding]::Unicode.GetString($buf, 0, $evenLen)
        }
        $offsetRef.Value += $read
        try {
          $strictUtf8 = New-Object System.Text.UTF8Encoding($false, $true)
          return $strictUtf8.GetString($buf, 0, $read)
        } catch {
          return [System.Text.Encoding]::Default.GetString($buf, 0, $read)
        }
      } finally { $fs.Dispose() }
    } catch { return "" }
  }
  while (-not $${prefix}Proc.HasExited) {
    Start-Sleep -Milliseconds 450
    $delta = (Read-IncrementalChunk $${prefix}Out ([ref]$${prefix}BytePos) ([ref]$${prefix}IsUtf16)).Replace("\`0", "")
    if ($delta.Length -gt 0) {
      $dLines = @($delta -split "\\r?\\n|\\r" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
      foreach ($dl in $dLines) {
        if ($dl -ne $${prefix}Seen) {
          $${prefix}Seen = $dl
          Write-Output $dl
        }
      }
      [Console]::Out.Flush()
    }
  }
  $${prefix}Proc.WaitForExit()
  $${prefix}Code = [int]$${prefix}Proc.ExitCode
  $tailDelta = (Read-IncrementalChunk $${prefix}Out ([ref]$${prefix}BytePos) ([ref]$${prefix}IsUtf16)).Replace("\`0", "")
  if ($tailDelta.Length -gt 0) {
    $tLines = @($tailDelta -split "\\r?\\n|\\r" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
    foreach ($tl in $tLines) {
      if ($tl -ne $${prefix}Seen) {
        $${prefix}Seen = $tl
        Write-Output $tl
      }
    }
  }
  $${prefix}OutText = (Read-FullShared $${prefix}Out).Replace("\`0", "")
  $${prefix}ErrText = (Read-FullShared $${prefix}Err).Replace("\`0", "")
} finally {
  Remove-Item $${prefix}Out, $${prefix}Err -Force -ErrorAction SilentlyContinue
}
$${prefix}Merged = ($${prefix}OutText + "\`n" + $${prefix}ErrText).Replace("\`0", "")
$${prefix}Lines = @($${prefix}Merged -split "\\r?\\n|\\r" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
${extraCheckPs}
if ($${prefix}Code -ne 0 -and $${prefix}Code -ne 3010) {
  $${prefix}Summary = ($${prefix}Lines | Select-Object -Last 5) -join " "
  throw "${failPrefix} with exit code $${prefix}Code. $${prefix}Summary".Trim()
}`;
};

export const buildStreamingSfcScript = (options?: { offlineDrive?: string }): string => {
  const drv = (options?.offlineDrive || '').trim().toUpperCase();
  const isOffline = Boolean(drv);
  const cleanDrv = isOffline ? (drv.endsWith(':') ? drv : `${drv[0]}:`) : '';
  const guard = isOffline
    ? `if (-not (Test-Path "${cleanDrv}\\Windows")) { throw "Offline Windows folder not found on ${cleanDrv}." }\n`
    : '';
  const argsExpr = isOffline
    ? `@("/SCANNOW", "/OFFBOOTDIR=${cleanDrv}\\", "/OFFWINDIR=${cleanDrv}\\Windows")`
    : `@("/scannow")`;
  const cbsRoot = isOffline ? `${cleanDrv}\\Windows` : '$env:SystemRoot';
  const extraCheckPs = `$sfcUnrepaired = $sfcMerged -match "unable to fix some of them|일부를 복구할 수 없습니다"
$sfcBlocked = $sfcMerged -match "could not perform the requested operation|요청된 작업을 수행할 수 없습니다|must be an administrator|콘솔 세션을 실행하는 관리자"
if ($sfcBlocked -or $sfcUnrepaired) {
  $sfcHint = if ($sfcUnrepaired) { " Run DISM RestoreHealth first and inspect ${cbsRoot}\\Logs\\CBS\\CBS.log." } else { "" }
  $sfcSummary = ($sfcLines | Select-Object -Last 4) -join " "
  throw "${isOffline ? 'Offline SFC execution failed' : 'SFC system file scan failed'} with exit code $sfcCode.$sfcHint $sfcSummary".Trim()
}`;

  return `${guard}${buildResolveSysExe('sfc.exe', 'sfcExe')}
Write-Output "[SFC] Starting system file verification..."
[Console]::Out.Flush()
${buildPollingRunnerPs({
    exeVar: 'sfcExe',
    argsExpr,
    prefix: 'sfc',
    failPrefix: isOffline ? 'Offline SFC execution failed' : 'SFC system file scan failed',
    extraCheckPs
  })}`;
};

export const buildStreamingDismScript = (options?: { offlineDrive?: string }): string => {
  const drv = (options?.offlineDrive || '').trim().toUpperCase();
  const isOffline = Boolean(drv);
  const cleanDrv = isOffline ? (drv.endsWith(':') ? drv : `${drv[0]}:`) : '';
  const guard = isOffline
    ? `if (-not (Test-Path "${cleanDrv}\\Windows")) { throw "Offline Windows folder not found on ${cleanDrv}." }\n$scratch = "${cleanDrv}\\Windows\\Temp"\nif (-not (Test-Path $scratch)) { New-Item -ItemType Directory -Path $scratch -Force | Out-Null }\n`
    : '';
  const argsExpr = isOffline
    ? `@("/Image:${cleanDrv}\\", "/ScratchDir:$scratch", "/Cleanup-Image", "/RestoreHealth")`
    : `@("/online", "/cleanup-image", "/restorehealth")`;

  return `${guard}${buildResolveSysExe('dism.exe', 'dismExe')}
Write-Output "[DISM] Starting component store health repair..."
[Console]::Out.Flush()
${buildPollingRunnerPs({
    exeVar: 'dismExe',
    argsExpr,
    prefix: 'dism',
    failPrefix: isOffline ? 'Offline DISM failed' : 'DISM RestoreHealth failed'
  })}`;
};

export const buildStreamingMasterRepairScript = (options?: { offlineDrive?: string }): string => {
  return `Write-Output "[STEP 1/2] DISM RestoreHealth"
[Console]::Out.Flush()
${buildStreamingDismScript(options)}
Write-Output "[STEP 2/2] SFC /scannow"
[Console]::Out.Flush()
${buildStreamingSfcScript(options)}`;
};

export const buildStreamingScriptForFix = (
  fixKey: string,
  options?: { offlineDrive?: string }
): string | null => {
  switch (fixKey) {
    case 'sfc':
      return buildStreamingSfcScript(options);
    case 'dism':
      return buildStreamingDismScript(options);
    case 'masterRepair':
      return buildStreamingMasterRepairScript(options);
    default:
      return null;
  }
};

export type LongTaskFailureCategory =
  | 'timeout'
  | 'offline_target_missing'
  | 'offline_source_missing'
  | 'pending_reboot_lock'
  | 'permission_denied'
  | 'sfc_unrepaired_run_dism'
  | 'cancelled_midway'
  | 'generic_error';

export interface LongTaskFailureGuidance {
  category: LongTaskFailureCategory;
  categoryLabelKo: string;
  categoryLabelEn: string;
  headlineKo: string;
  headlineEn: string;
  guidanceKo: string;
  guidanceEn: string;
  suggestedFixKey: string | null;
  suggestedLabelKo: string | null;
  suggestedLabelEn: string | null;
  retryRecommended: boolean;
  cbsLogPathHint: string;
}

export const analyzeLongTaskFailure = (input: {
  fixKey: string;
  phase: LongTaskPhase;
  errorMessage?: string;
  logs?: string[];
  exitCode?: number | null;
  isOfflineTarget?: boolean;
  targetDrive?: string;
  elapsedMs?: number;
  timeoutMs?: number;
}): LongTaskFailureGuidance => {
  const drive = (input.targetDrive || 'C').replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
  const isOffline = Boolean(input.isOfflineTarget);
  const cbsLogPathHint = isOffline ? `${drive}:\\Windows\\Logs\\CBS\\CBS.log` : '%SystemRoot%\\Logs\\CBS\\CBS.log';
  const combined = `${input.errorMessage || ''}\n${(input.logs || []).slice(-40).join('\n')}`;

  const pickSafeSuggestion = (candidates: Array<{ key: string; ko: string; en: string }>) => {
    for (const c of candidates) {
      if (isOffline && !isFixSupportedOffline(c.key)) continue;
      return c;
    }
    return null;
  };

  if (input.phase === 'cancelled') {
    return {
      category: 'cancelled_midway',
      categoryLabelKo: '사용자 작업 중단',
      categoryLabelEn: 'Stopped by User',
      headlineKo: '장기 복구 작업이 중간에 안전 중단되었습니다.',
      headlineEn: 'Long-running repair was safely interrupted before completion.',
      guidanceKo: isOffline
        ? `${drive}: 오프라인 대상 시스템 파일에 미완료 변경이 남았을 수 있습니다. 필요 시 동일 작업을 다시 실행해 검증을 완료하세요.`
        : '프로세스 및 절전 방지 잠금이 안전하게 해제되었습니다. 시스템이 안정 상태일 때 언제든 다시 실행할 수 있습니다.',
      guidanceEn: isOffline
        ? `Process and sleep guard were released cleanly. Re-run against offline target ${drive}: when ready.`
        : 'Process and sleep lock were released cleanly. You can retry the repair whenever ready.',
      suggestedFixKey: null,
      suggestedLabelKo: null,
      suggestedLabelEn: null,
      retryRecommended: true,
      cbsLogPathHint
    };
  }

  if (
    /timed out|timeout|시간 초과/i.test(combined) ||
    (typeof input.elapsedMs === 'number' && typeof input.timeoutMs === 'number' && input.timeoutMs > 0 && input.elapsedMs >= input.timeoutMs)
  ) {
    const sug = pickSafeSuggestion([
      { key: 'deletePendingXml', ko: 'pending.xml 보류 잠금 해제', en: 'Clear pending.xml Lock' },
      { key: 'clearWUDataStore', ko: '업데이트 저장소 초기화', en: 'Reset WU DataStore' }
    ]);
    return {
      category: 'timeout',
      categoryLabelKo: '제한 시간 초과',
      categoryLabelEn: 'Execution Timeout',
      headlineKo: '저장소 응답 지연 또는 잠금으로 제한 시간을 초과했습니다.',
      headlineEn: 'Timed out waiting for component store or disk verification.',
      guidanceKo: isOffline
        ? `${drive}: 오프라인 볼륨의 ScratchDir(${drive}:\\Windows\\Temp) 여유 공간과 디스크 상태를 확인한 뒤 DISM 단독 실행 또는 pending.xml 정리를 시도하세요.`
        : '백그라운드 Windows Update 잠금이나 디스크 과부하로 응답이 지연되었습니다. 보류 잠금/업데이트 캐시 정리 후 재시도를 권장합니다.',
      guidanceEn: isOffline
        ? `Verify free space on ${drive}:\\Windows\\Temp (ScratchDir) and disk health, then clear pending.xml or retry DISM separately.`
        : 'Background Windows Update locks or disk I/O contention delayed completion. Clear update locks/cache and retry.',
      suggestedFixKey: sug?.key || null,
      suggestedLabelKo: sug?.ko || null,
      suggestedLabelEn: sug?.en || null,
      retryRecommended: true,
      cbsLogPathHint
    };
  }

  if (
    isOffline &&
    /offline windows folder not found|지정된 경로를 찾을 수 없|cannot find the path|\b(?:error|오류):\s*(?:2|3)\b/i.test(combined)
  ) {
    return {
      category: 'offline_target_missing',
      categoryLabelKo: '오프라인 대상 경로 오류',
      categoryLabelEn: 'Offline Target Missing',
      headlineKo: `${drive}: 드라이브에서 오프라인 Windows 폴더(${drive}:\\Windows)에 접근하지 못했습니다.`,
      headlineEn: `Offline Windows folder not reachable on drive ${drive}:.`,
      guidanceKo: `현재 선택한 대상 드라이브(${drive}:)가 WinPE 볼륨 문자와 일치하는지 '드라이브 새로고침'으로 확인하고, BitLocker 잠금 해제 여부를 점검해 주세요.`,
      guidanceEn: `Refresh detected drives to confirm the WinPE letter for ${drive}:\\Windows and verify BitLocker unlock status.`,
      suggestedFixKey: null,
      suggestedLabelKo: null,
      suggestedLabelEn: null,
      retryRecommended: true,
      cbsLogPathHint
    };
  }

  if (/0x800f081f|0x800f0906|0x800f0907|0x800f0900|source files could not be found|원본 파일을 찾을 수 없/i.test(combined)) {
    const sug = pickSafeSuggestion(
      isOffline
        ? [{ key: 'sfc', ko: 'SFC 오프라인 시스템 파일 검증 실행', en: 'Run Offline SFC Verification' }]
        : [
            { key: 'clearWUDataStore', ko: '업데이트 저장소 초기화', en: 'Reset WU DataStore' },
            { key: 'fixWindowsUpdate', ko: 'Windows Update 서비스 복구', en: 'Repair Windows Update Services' },
            { key: 'sfc', ko: 'SFC 로컬 파일 검증 실행', en: 'Run SFC Verification' }
          ]
    );
    return {
      category: 'offline_source_missing',
      categoryLabelKo: '원본 이미지 소스 누락 (0x800f081f)',
      categoryLabelEn: 'Missing Repair Source (0x800f081f)',
      headlineKo: '복구용 정상 시스템 파일(WinSxS/Windows Update) 원본에 접근하지 못했습니다.',
      headlineEn: 'DISM could not locate repair source files (0x800f081f).',
      guidanceKo: isOffline
        ? `WinPE 오프라인 환경에서는 인터넷 업데이트 서버에 연결할 수 없습니다. 정상 Windows 설치 USB의 install.wim / install.esd를 /Source로 지정하거나 SFC로 전환하세요.`
        : 'Windows Update 연결 또는 로컬 WinSxS 저장소 손상이 원인입니다. 업데이트 저장소 초기화 후 재시도하거나 로컬 ISO install.wim 소스를 지정하세요.',
      guidanceEn: isOffline
        ? `Offline WinPE cannot reach Windows Update servers. Specify install.wim/esd via /Source or run SFC verification.`
        : 'Windows Update source unreachable or damaged. Reset WU DataStore first or supply a local install.wim source.',
      suggestedFixKey: sug?.key || null,
      suggestedLabelKo: sug?.ko || null,
      suggestedLabelEn: sug?.en || null,
      retryRecommended: false,
      cbsLogPathHint
    };
  }

  if (/0x800f0922|pending\.xml|pending reboot|reboot required|다시 시작해야/i.test(combined)) {
    const sug = pickSafeSuggestion([
      { key: 'deletePendingXml', ko: 'pending.xml 보류 잠금 삭제', en: 'Delete pending.xml Lock' }
    ]);
    return {
      category: 'pending_reboot_lock',
      categoryLabelKo: '업데이트 보류 잠금 충돌',
      categoryLabelEn: 'Pending Reboot / Servicing Lock',
      headlineKo: '보류 중인 업데이트 트랜잭션(pending.xml)이 복구를 차단하고 있습니다.',
      headlineEn: 'A pending update transaction (pending.xml) blocked servicing.',
      guidanceKo: '재부팅 대기 상태이거나 손상된 pending.xml이 WinSxS 잠금을 점유 중입니다. 잠금 해제 후 재실행하면 즉시 복구를 진행할 수 있습니다.',
      guidanceEn: 'Pending reboot or corrupted pending.xml holds the servicing lock. Clear pending.xml or reboot and retry.',
      suggestedFixKey: sug?.key || null,
      suggestedLabelKo: sug?.ko || null,
      suggestedLabelEn: sug?.en || null,
      retryRecommended: true,
      cbsLogPathHint
    };
  }

  if (/access is denied|액세스가 거부|must be an administrator|관리자 권한|콘솔 세션을 실행하는 관리자|\b(?:error|오류):\s*740\b/i.test(combined)) {
    return {
      category: 'permission_denied',
      categoryLabelKo: '관리자 · 시스템 권한 차단',
      categoryLabelEn: 'Elevation / Permission Blocked',
      headlineKo: '관리자 권한 부족 또는 TrustedInstaller 잠금으로 실행이 거부되었습니다.',
      headlineEn: 'Blocked by missing Administrator elevation or TrustedInstaller lock.',
      guidanceKo: isOffline
        ? `WinPE 환경에서 대상 드라이브(${drive}:) 파일이 읽기 전용이거나 하이브가 잠겨 있는지 확인하세요.`
        : '앱을 관리자 권한으로 다시 실행하거나, 보안 솔루션의 시스템 파일 쓰기 차단을 일시 중지한 뒤 다시 시도하세요.',
      guidanceEn: isOffline
        ? `Verify target volume ${drive}: is not read-only or locked in WinPE.`
        : 'Restart the app as Administrator or temporarily pause endpoint tamper protection.',
      suggestedFixKey: null,
      suggestedLabelKo: null,
      suggestedLabelEn: null,
      retryRecommended: true,
      cbsLogPathHint
    };
  }

  if (
    input.fixKey === 'sfc' &&
    /unable to fix some of them|일부를 복구할 수 없|run dism restorehealth first/i.test(combined)
  ) {
    const sug = pickSafeSuggestion([
      { key: 'dism', ko: 'DISM 저장소 복구 선행 실행', en: 'Run DISM RestoreHealth First' }
    ]);
    return {
      category: 'sfc_unrepaired_run_dism',
      categoryLabelKo: 'SFC 단독 복구 한계 (DISM 선행 필요)',
      categoryLabelEn: 'SFC Requires DISM Component Repair',
      headlineKo: '로컬 구성 요소 저장소(WinSxS) 손상으로 SFC가 일부 파일을 고치지 못했습니다.',
      headlineEn: 'SFC found corrupted files that require DISM RestoreHealth first.',
      guidanceKo: '먼저 DISM 구성 요소 저장소 복구로 원본 캐시를 복원한 뒤 SFC를 다시 실행해야 손상 파일이 정상 복구됩니다.',
      guidanceEn: 'Repair the local WinSxS component store with DISM first, then re-run SFC verification.',
      suggestedFixKey: sug?.key || null,
      suggestedLabelKo: sug?.ko || null,
      suggestedLabelEn: sug?.en || null,
      retryRecommended: false,
      cbsLogPathHint
    };
  }

  const fallbackSug = pickSafeSuggestion(
    input.fixKey === 'sfc'
      ? [{ key: 'dism', ko: 'DISM 저장소 복구 실행', en: 'Run DISM Repair' }]
      : input.fixKey === 'dism'
      ? [{ key: 'deletePendingXml', ko: '보류 잠금(pending.xml) 정리', en: 'Clear pending.xml Lock' }]
      : [{ key: 'fixWinRE', ko: 'WinRE 복구 환경 점검', en: 'Repair WinRE Environment' }]
  );

  return {
    category: 'generic_error',
    categoryLabelKo: '복구 실행 오류',
    categoryLabelEn: 'Repair Execution Error',
    headlineKo: `${isOffline ? `${drive}: 오프라인 ` : ''}복구 명령이 종료 코드 ${input.exitCode ?? '오류'}로 중단되었습니다.`,
    headlineEn: `${isOffline ? `Offline (${drive}:) ` : ''}repair exited with code ${input.exitCode ?? 'error'}.`,
    guidanceKo: `자세한 원인은 아래 실시간 로그 및 ${cbsLogPathHint} 기록을 확인하고, 권장 대안 복구를 실행하거나 다시 시도하세요.`,
    guidanceEn: `Inspect the captured log output and ${cbsLogPathHint}, then run the recommended alternative or retry.`,
    suggestedFixKey: fallbackSug?.key || null,
    suggestedLabelKo: fallbackSug?.ko || null,
    suggestedLabelEn: fallbackSug?.en || null,
    retryRecommended: true,
    cbsLogPathHint
  };
};

