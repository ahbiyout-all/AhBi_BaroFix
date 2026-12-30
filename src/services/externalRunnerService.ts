export type ExternalRunnerTool = 'sfc' | 'dism';

export interface ExternalToolCommandSpec {
  tool: ExternalRunnerTool;
  mode: 'online' | 'offline';
  targetDrive?: string;
  windowTitle: string;
  displayCommand: string;
  cmdArgumentString: string;
  powershellScript: string;
}

const DRIVE_LETTER_REGEX = /^([A-Za-z]):?\\?$/;

export const normalizeOfflineDrive = (rawDrive?: string | null): string | undefined => {
  const trimmed = String(rawDrive || '').trim();
  if (!trimmed) return undefined;
  const match = trimmed.match(DRIVE_LETTER_REGEX);
  if (!match) return undefined;
  return `${match[1].toUpperCase()}:`;
};

const escapePsSingleQuote = (value: string): string => value.replace(/'/g, "''");

/**
 * Builds an OS-ready external CMD launcher specification for SFC or DISM.
 * Automatically resolves Sysnative\cmd.exe -> System32\cmd.exe so 64-bit sfc.exe / dism.exe
 * run reliably in a dedicated interactive CMD window without blocking the app.
 */
export const buildExternalToolLaunchSpec = (
  tool: ExternalRunnerTool,
  options?: { offlineDrive?: string | null }
): ExternalToolCommandSpec => {
  const cleanDrv = normalizeOfflineDrive(options?.offlineDrive);
  const mode: 'online' | 'offline' = cleanDrv ? 'offline' : 'online';

  const displayCommand =
    tool === 'sfc'
      ? cleanDrv
        ? `sfc /SCANNOW /OFFBOOTDIR=${cleanDrv}\\ /OFFWINDIR=${cleanDrv}\\Windows`
        : 'sfc /scannow'
      : cleanDrv
      ? `dism /Image:${cleanDrv}\\ /ScratchDir:${cleanDrv}\\Windows\\Temp /Cleanup-Image /RestoreHealth`
      : 'dism /Online /Cleanup-Image /RestoreHealth';

  const windowTitle =
    tool === 'sfc'
      ? cleanDrv
        ? `AhBi_BaroFix - SFC Offline (${cleanDrv})`
        : 'AhBi_BaroFix - SFC /scannow'
      : cleanDrv
      ? `AhBi_BaroFix - DISM Offline (${cleanDrv})`
      : 'AhBi_BaroFix - DISM RestoreHealth';

  const bannerHeader =
    tool === 'sfc'
      ? `[AhBi_BaroFix] External SFC Runner (${cleanDrv ? `Offline ${cleanDrv}` : 'Online'})`
      : `[AhBi_BaroFix] External DISM Runner (${cleanDrv ? `Offline ${cleanDrv}` : 'Online'})`;

  const cmdArgumentString = `/k title ${windowTitle} & echo ================================================== & echo ${bannerHeader} & echo Command: ${displayCommand} & echo ================================================== & echo. & ${displayCommand}`;

  const offlineGuardPs = cleanDrv
    ? `if (-not (Test-Path '${cleanDrv}\\Windows')) { throw 'Offline Windows folder not found on ${cleanDrv}.' }\n` +
      (tool === 'dism'
        ? `$scratchDir = '${cleanDrv}\\Windows\\Temp'\nif (-not (Test-Path $scratchDir)) { New-Item -ItemType Directory -Path $scratchDir -Force | Out-Null }\n`
        : '')
    : '';

  const psArgLiteral = escapePsSingleQuote(cmdArgumentString);
  const psDisplayLiteral = escapePsSingleQuote(displayCommand);

  const powershellScript = `${offlineGuardPs}$cmdExe = @((Join-Path $env:SystemRoot 'Sysnative\\cmd.exe'), (Join-Path $env:SystemRoot 'System32\\cmd.exe')) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $cmdExe) { $cmdExe = (Get-Command 'cmd.exe' -ErrorAction SilentlyContinue).Source }
if (-not $cmdExe) { throw 'cmd.exe was not found in Sysnative, System32, or PATH.' }
$argStr = '${psArgLiteral}'
$isElevated = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ($isElevated) {
  $proc = Start-Process -FilePath $cmdExe -ArgumentList $argStr -PassThru -ErrorAction Stop
} else {
  $proc = Start-Process -FilePath $cmdExe -ArgumentList $argStr -Verb RunAs -PassThru -ErrorAction Stop
}
Write-Output ('LAUNCHED_EXTERNAL:' + $proc.Id + ' | ' + '${psDisplayLiteral}')`.trim();

  return {
    tool,
    mode,
    targetDrive: cleanDrv,
    windowTitle,
    displayCommand,
    cmdArgumentString,
    powershellScript
  };
};
