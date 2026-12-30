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
  exitCode?: number | null;
  errorMessage?: string;
}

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
$${prefix}LastPos = 0
$${prefix}Seen = ""
try {
  $${prefix}Proc = Start-Process -FilePath $${exeVar} -ArgumentList ${argsExpr} -NoNewWindow -PassThru -RedirectStandardOutput $${prefix}Out -RedirectStandardError $${prefix}Err
  $null = $${prefix}Proc.Handle
  function Read-SharedChunk($filePath) {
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
  while (-not $${prefix}Proc.HasExited) {
    Start-Sleep -Milliseconds 450
    $curText = (Read-SharedChunk $${prefix}Out).Replace("\`0", "")
    if ($curText.Length -gt $${prefix}LastPos) {
      $delta = $curText.Substring($${prefix}LastPos)
      $${prefix}LastPos = $curText.Length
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
  $${prefix}OutText = (Read-SharedChunk $${prefix}Out).Replace("\`0", "")
  $${prefix}ErrText = (Read-SharedChunk $${prefix}Err).Replace("\`0", "")
  if ($${prefix}OutText.Length -gt $${prefix}LastPos) {
    $tailDelta = $${prefix}OutText.Substring($${prefix}LastPos)
    $tLines = @($tailDelta -split "\\r?\\n|\\r" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
    foreach ($tl in $tLines) {
      if ($tl -ne $${prefix}Seen) {
        $${prefix}Seen = $tl
        Write-Output $tl
      }
    }
  }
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
