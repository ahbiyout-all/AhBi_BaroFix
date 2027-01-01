export interface FixCommandSpec {
  actionId: string;
  cmd: string;
  loadingKo: string;
  loadingEn: string;
}

const buildResolveSysExePs = (exeName: string, varName: string): string =>
  `$${varName} = @((Join-Path $env:SystemRoot "Sysnative\\${exeName}"), (Join-Path $env:SystemRoot "System32\\${exeName}")) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $${varName}) { $${varName} = (Get-Command "${exeName}" -ErrorAction SilentlyContinue).Source }
if (-not $${varName}) { throw "${exeName} was not found in Sysnative, System32, or PATH." }`;

const buildEnsureRegKeySetDwordPs = (
  items: Array<{ path: string; name: string; value: number; optional?: boolean }>
): string =>
  items
    .map(({ path, name, value, optional }) => {
      const errAction = optional ? 'SilentlyContinue' : 'Stop';
      return `if (-not (Test-Path "${path}")) { New-Item -Path "${path}" -Force -ErrorAction ${errAction} | Out-Null }
Set-ItemProperty -Path "${path}" -Name "${name}" -Value ${value} -Type DWord -Force -ErrorAction ${errAction}`;
    })
    .join('\n');

const buildSafeRestartServicesPs = (
  services: Array<{ name: string; optional?: boolean; startup?: 'Automatic' | 'Manual' }>
): string =>
  services
    .map(({ name, optional, startup = 'Automatic' }) => {
      const isWildcard = name.includes('*');
      const errAction = optional ? 'SilentlyContinue' : 'Stop';
      const missingGuard = optional
        ? ''
        : `\nif (-not $_svcs -or $_svcs.Count -eq 0) { throw "Required Windows service '${name}' was not found on this system." }`;
      return `$_svcs = @(Get-Service -Name "${name}" -ErrorAction SilentlyContinue)${missingGuard}
foreach ($_s in $_svcs) {
  if ($_s.StartType -eq 'Disabled') {
    ${isWildcard ? 'try { ' : ''}Set-Service -Name $_s.Name -StartupType ${startup} -ErrorAction ${errAction}${isWildcard ? ' } catch {}' : ''}
  }
  Restart-Service -Name $_s.Name -Force -ErrorAction ${errAction}
}`;
    })
    .join('\n');

const buildSafeResetAppxPs = (spec: {
  patterns: string[];
  killProcesses?: string[];
  postService?: { name: string; optional?: boolean; startup?: 'Automatic' | 'Manual' };
  label: string;
}): string => {
  const kills =
    spec.killProcesses && spec.killProcesses.length > 0
      ? `foreach ($_pn in @(${spec.killProcesses.map((p) => `'${p}'`).join(',')})) { Stop-Process -Name $_pn -Force -ErrorAction SilentlyContinue }\n`
      : '';
  const patList = spec.patterns.map((p) => `'${p}'`).join(',');
  const postSvc = spec.postService ? `\n${buildSafeRestartServicesPs([spec.postService])}` : '';
  return `${kills}$_pkgs = @()
foreach ($_pat in @(${patList})) {
  $_found = @(Get-AppxPackage -Name $_pat -ErrorAction SilentlyContinue)
  if (-not $_found -or $_found.Count -eq 0) { $_found = @(Get-AppxPackage -Name $_pat -AllUsers -ErrorAction SilentlyContinue) }
  if ($_found) { $_pkgs += $_found }
}
$_pkgs = @($_pkgs | Sort-Object PackageFullName -Unique)
if ($_pkgs.Count -eq 0) { throw "${spec.label} Appx package was not found on this Windows installation." }
$_regCount = 0
foreach ($_pkg in $_pkgs) {
  if ($env:LOCALAPPDATA -and $_pkg.PackageFamilyName) {
    $_pkgRoot = Join-Path $env:LOCALAPPDATA ("Packages\\" + $_pkg.PackageFamilyName)
    foreach ($_sub in @('LocalCache', 'TempState', 'AC\\Temp')) {
      $_tp = Join-Path $_pkgRoot $_sub
      if (Test-Path $_tp) { Remove-Item -Path "$_tp\\*" -Recurse -Force -ErrorAction SilentlyContinue }
    }
  }
  if ($_pkg.InstallLocation) {
    $_manifest = Join-Path $_pkg.InstallLocation "AppxManifest.xml"
    if (Test-Path $_manifest) {
      Add-AppxPackage -DisableDevelopmentMode -Register $_manifest -ErrorAction SilentlyContinue
      $_regCount++
    }
  }
}${postSvc}
Write-Output "${spec.label} state reset and manifest re-registered ($_regCount/$($_pkgs.Count) package(s))."`;
};

export const buildHardenedSfcScript = (options?: { offlineDrive?: string }): string => {
  const drv = (options?.offlineDrive || '').trim().toUpperCase();
  const isOffline = Boolean(drv);
  const cleanDrv = isOffline ? (drv.endsWith(':') ? drv : `${drv[0]}:`) : '';
  const guard = isOffline
    ? `if (-not (Test-Path "${cleanDrv}\\Windows")) { throw "Offline Windows folder not found on ${cleanDrv}." }\n`
    : '';
  const argsExpr = isOffline
    ? `@("/SCANNOW", "/OFFBOOTDIR=${cleanDrv}\\", "/OFFWINDIR=${cleanDrv}\\Windows")`
    : `@("/scannow")`;
  const failPrefix = isOffline ? 'Offline SFC execution failed' : 'SFC system file scan failed';
  const cbsRoot = isOffline ? `${cleanDrv}\\Windows` : '$env:SystemRoot';
  return `${guard}${buildResolveSysExePs('sfc.exe', 'sfcExe')}
$sfcOutFile = [System.IO.Path]::GetTempFileName()
$sfcErrFile = [System.IO.Path]::GetTempFileName()
try {
  $sfcProc = Start-Process -FilePath $sfcExe -ArgumentList ${argsExpr} -NoNewWindow -PassThru -RedirectStandardOutput $sfcOutFile -RedirectStandardError $sfcErrFile
  $null = $sfcProc.Handle
  $sfcProc.WaitForExit()
  $sfcCode = [int]$sfcProc.ExitCode
  $sfcRawBytes = if (Test-Path $sfcOutFile) { [System.IO.File]::ReadAllBytes($sfcOutFile) } else { @() }
  $sfcErrBytes = if (Test-Path $sfcErrFile) { [System.IO.File]::ReadAllBytes($sfcErrFile) } else { @() }
  $sfcOutText = if ($sfcRawBytes -contains 0) { [System.Text.Encoding]::Unicode.GetString($sfcRawBytes) } elseif ($sfcRawBytes.Length -gt 0) { [System.Text.Encoding]::UTF8.GetString($sfcRawBytes) } else { "" }
  $sfcErrText = if ($sfcErrBytes -contains 0) { [System.Text.Encoding]::Unicode.GetString($sfcErrBytes) } elseif ($sfcErrBytes.Length -gt 0) { [System.Text.Encoding]::UTF8.GetString($sfcErrBytes) } else { "" }
} finally {
  Remove-Item $sfcOutFile, $sfcErrFile -Force -ErrorAction SilentlyContinue
}
$sfcMerged = ($sfcOutText + "\`n" + $sfcErrText).Replace("\`0", "")
$sfcLines = @($sfcMerged -split "\\r?\\n|\\r" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
if ($sfcLines.Count -gt 0) {
  $sfcTail = if ($sfcLines.Count -gt 12) { $sfcLines | Select-Object -Last 12 } else { $sfcLines }
  Write-Output ($sfcTail -join "\`n")
}
$sfcUnrepaired = $sfcMerged -match "unable to fix some of them|일부를 복구할 수 없습니다"
$sfcBlocked = $sfcMerged -match "could not perform the requested operation|요청된 작업을 수행할 수 없습니다|must be an administrator|콘솔 세션을 실행하는 관리자"
if ($sfcBlocked -or $sfcUnrepaired -or ($sfcCode -ne 0 -and $sfcCode -ne 3010)) {
  $sfcHint = if ($sfcUnrepaired) { " Run DISM RestoreHealth first and inspect ${cbsRoot}\\Logs\\CBS\\CBS.log." } else { "" }
  $sfcSummary = ($sfcLines | Select-Object -Last 4) -join " "
  throw "${failPrefix} with exit code $sfcCode.$sfcHint $sfcSummary".Trim()
}`;
};

export const buildHardenedDismScript = (options?: { offlineDrive?: string }): string => {
  const drv = (options?.offlineDrive || '').trim().toUpperCase();
  const isOffline = Boolean(drv);
  const cleanDrv = isOffline ? (drv.endsWith(':') ? drv : `${drv[0]}:`) : '';
  const guard = isOffline
    ? `if (-not (Test-Path "${cleanDrv}\\Windows")) { throw "Offline Windows folder not found on ${cleanDrv}." }\n$scratch = "${cleanDrv}\\Windows\\Temp"\nif (-not (Test-Path $scratch)) { New-Item -ItemType Directory -Path $scratch -Force | Out-Null }\n`
    : '';
  const argsExpr = isOffline
    ? `@("/Image:${cleanDrv}\\", "/ScratchDir:$scratch", "/Cleanup-Image", "/RestoreHealth")`
    : `@("/online", "/cleanup-image", "/restorehealth")`;
  const failPrefix = isOffline ? 'Offline DISM failed' : 'DISM RestoreHealth failed';
  return `${guard}${buildResolveSysExePs('dism.exe', 'dismExe')}
$dismOutFile = [System.IO.Path]::GetTempFileName()
$dismErrFile = [System.IO.Path]::GetTempFileName()
try {
  $dismProc = Start-Process -FilePath $dismExe -ArgumentList ${argsExpr} -NoNewWindow -PassThru -RedirectStandardOutput $dismOutFile -RedirectStandardError $dismErrFile
  $null = $dismProc.Handle
  $dismProc.WaitForExit()
  $dismCode = [int]$dismProc.ExitCode
  $dismRawBytes = if (Test-Path $dismOutFile) { [System.IO.File]::ReadAllBytes($dismOutFile) } else { @() }
  $dismErrBytes = if (Test-Path $dismErrFile) { [System.IO.File]::ReadAllBytes($dismErrFile) } else { @() }
  $dismOutText = if ($dismRawBytes -contains 0) { [System.Text.Encoding]::Unicode.GetString($dismRawBytes) } elseif ($dismRawBytes.Length -gt 0) { [System.Text.Encoding]::UTF8.GetString($dismRawBytes) } else { "" }
  $dismErrText = if ($dismErrBytes -contains 0) { [System.Text.Encoding]::Unicode.GetString($dismErrBytes) } elseif ($dismErrBytes.Length -gt 0) { [System.Text.Encoding]::UTF8.GetString($dismErrBytes) } else { "" }
} finally {
  Remove-Item $dismOutFile, $dismErrFile -Force -ErrorAction SilentlyContinue
}
$dismMerged = ($dismOutText + "\`n" + $dismErrText).Replace("\`0", "")
$dismLines = @($dismMerged -split "\\r?\\n|\\r" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" -and $_ -notmatch "^\\[=+\\s*[0-9.]+%.*\\]$" })
if ($dismLines.Count -gt 0) {
  $dismTail = if ($dismLines.Count -gt 15) { $dismLines | Select-Object -Last 15 } else { $dismLines }
  Write-Output ($dismTail -join "\`n")
}
if ($dismCode -ne 0 -and $dismCode -ne 3010) {
  $dismSummary = ($dismLines | Select-Object -Last 5) -join " "
  throw "${failPrefix} with exit code $dismCode. $dismSummary".Trim()
}`;
};

export const FIX_COMMAND_CATALOG: Record<string, FixCommandSpec> = {
  fixPrintSpooler: {
    actionId: 'fix-print-spooler',
    cmd: `Stop-Service -Name Spooler -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:windir\\System32\\spool\\PRINTERS\\*.*" -Force -Recurse -ErrorAction SilentlyContinue
$spSvc = Get-Service -Name Spooler -ErrorAction SilentlyContinue
if (-not $spSvc) { throw "Spooler service not found." }
if ($spSvc.StartType -eq 'Disabled') { Set-Service -Name Spooler -StartupType Automatic -ErrorAction Stop }
Start-Service -Name Spooler -ErrorAction Stop`,
    loadingKo: '프린터 스풀러 초기화 중...',
    loadingEn: 'Resetting Print Spooler...'
  },
  fixWindowsUpdate: {
    actionId: 'fix-windows-update',
    cmd: `$ts = Get-Date -Format 'yyyyMMdd_HHmmss'
foreach ($svc in @('wuauserv','cryptSvc','bits','msiserver')) { Stop-Service -Name $svc -Force -ErrorAction SilentlyContinue }
if (Test-Path "$env:windir\\SoftwareDistribution") {
  try { Rename-Item -Path "$env:windir\\SoftwareDistribution" -NewName "SoftwareDistribution.old_$ts" -Force -ErrorAction Stop }
  catch { Remove-Item -Path "$env:windir\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue }
}
if (Test-Path "$env:windir\\System32\\catroot2") {
  try { Rename-Item -Path "$env:windir\\System32\\catroot2" -NewName "catroot2.old_$ts" -Force -ErrorAction Stop }
  catch { Remove-Item -Path "$env:windir\\System32\\catroot2\\*" -Recurse -Force -ErrorAction SilentlyContinue }
}
foreach ($svc in @('cryptSvc','bits','wuauserv','msiserver')) {
  $sObj = Get-Service -Name $svc -ErrorAction SilentlyContinue
  if ($sObj -and $sObj.StartType -eq 'Disabled') { Set-Service -Name $svc -StartupType Manual -ErrorAction SilentlyContinue }
}
Start-Service -Name cryptSvc -ErrorAction SilentlyContinue
Start-Service -Name bits -ErrorAction SilentlyContinue
Start-Service -Name wuauserv -ErrorAction Stop
Start-Service -Name msiserver -ErrorAction SilentlyContinue`,
    loadingKo: '업데이트 폴더 초기화 중...',
    loadingEn: 'Resetting Windows Update...'
  },
  fixIconCache: {
    actionId: 'fix-icon-cache',
    cmd: `ie4uinit.exe -show
taskkill /IM explorer.exe /F
Remove-Item -Path "$env:localappdata\\IconCache.db" -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:localappdata\\Microsoft\\Windows\\Explorer\\iconcache*" -Force -ErrorAction SilentlyContinue
Start-Process explorer.exe`,
    loadingKo: '아이콘 캐시 초기화 중...',
    loadingEn: 'Resetting Icon Cache...'
  },
  fixNetworkIcon: {
    actionId: 'fix-network-icon',
    cmd: buildSafeRestartServicesPs([
      { name: 'NlaSvc', startup: 'Automatic' },
      { name: 'netprofm', startup: 'Manual', optional: true }
    ]),
    loadingKo: '네트워크 아이콘 복구 중...',
    loadingEn: 'Fixing Network Icon...'
  },
  resetStore: {
    actionId: 'reset-store',
    cmd: `$storePkg = @(Get-AppxPackage -Name "Microsoft.WindowsStore" -ErrorAction SilentlyContinue)
if (-not $storePkg -or $storePkg.Count -eq 0) { $storePkg = @(Get-AppxPackage -Name "Microsoft.WindowsStore" -AllUsers -ErrorAction SilentlyContinue) }
if (-not $storePkg -or $storePkg.Count -eq 0) { throw "Microsoft Store package is not installed on this system (e.g., LTSC/stripped edition)." }
if ($env:LOCALAPPDATA) {
  Remove-Item -Path "$env:LOCALAPPDATA\\Packages\\Microsoft.WindowsStore_8wekyb3d8bbwe\\LocalCache\\*" -Recurse -Force -ErrorAction SilentlyContinue
}
foreach ($sp in $storePkg) {
  if ($sp.InstallLocation -and (Test-Path (Join-Path $sp.InstallLocation "AppxManifest.xml"))) {
    Add-AppxPackage -DisableDevelopmentMode -Register (Join-Path $sp.InstallLocation "AppxManifest.xml") -ErrorAction SilentlyContinue
  }
}
$wsExe = @((Join-Path $env:SystemRoot "Sysnative\\wsreset.exe"), (Join-Path $env:SystemRoot "System32\\wsreset.exe")) | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($wsExe) {
  $wsProc = Start-Process -FilePath $wsExe -ArgumentList "-i" -WindowStyle Hidden -PassThru -ErrorAction SilentlyContinue
  if ($wsProc) { $null = $wsProc.WaitForExit(4000) }
}
Write-Output "Microsoft Store cache cleared and package re-registered."`,
    loadingKo: '스토어 초기화 중...',
    loadingEn: 'Resetting Windows Store...'
  },
  flushDNS: {
    actionId: 'flush-dns',
    cmd: `ipconfig /flushdns
if ($LASTEXITCODE -ne 0) { throw "ipconfig /flushdns failed (exit $LASTEXITCODE)" }
ipconfig /registerdns 2>&1 | Out-Null
ipconfig /release 2>&1 | Out-Null
ipconfig /renew 2>&1 | Out-Null
Write-Output "DNS resolver cache flushed and DHCP lease refresh requested."`,
    loadingKo: 'DNS 캐시 초기화 중...',
    loadingEn: 'Flushing DNS Cache...'
  },
  restartAudio: {
    actionId: 'restart-audio',
    cmd: buildSafeRestartServicesPs([
      { name: 'AudioEndpointBuilder', startup: 'Automatic' },
      { name: 'Audiosrv', startup: 'Automatic' }
    ]),
    loadingKo: '오디오 서비스 재시작 중...',
    loadingEn: 'Restarting Audio Services...'
  },
  fixStartMenu: {
    actionId: 'fix-start-menu',
    cmd: `Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Stop-Process -Name StartMenuExperienceHost -Force -ErrorAction SilentlyContinue
Stop-Process -Name SearchHost -Force -ErrorAction SilentlyContinue
Start-Process explorer.exe`,
    loadingKo: '시작 메뉴/작업표시줄 복구 중...',
    loadingEn: 'Fixing Start Menu/Taskbar...'
  },
  clearTemp: {
    actionId: 'clear-temp',
    cmd: `Remove-Item -Path "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:WINDIR\\Temp\\*" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:WINDIR\\Prefetch\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '임시 파일 정리 중...',
    loadingEn: 'Clearing Temp Files...'
  },
  restartBluetooth: {
    actionId: 'restart-bluetooth',
    cmd: buildSafeRestartServicesPs([{ name: 'bthserv', startup: 'Manual' }]),
    loadingKo: '블루투스 서비스 재시작 중...',
    loadingEn: 'Restarting Bluetooth Service...'
  },
  resetNetwork: {
    actionId: 'reset-network',
    cmd: `netsh winsock reset
if ($LASTEXITCODE -ne 0) { throw "netsh winsock reset failed (exit $LASTEXITCODE)" }
$ipResetOut = (netsh int ip reset 2>&1 | Out-String)
if ($LASTEXITCODE -ne 0 -and -not ($ipResetOut -match "Resetting|재설정")) {
  throw "netsh int ip reset failed (exit $LASTEXITCODE): $ipResetOut"
}
Write-Output "TCP/IP and Winsock catalog reset completed (reboot recommended)."`,
    loadingKo: 'TCP/IP 및 Winsock 초기화 중...',
    loadingEn: 'Resetting TCP/IP & Winsock...'
  },
  clearThumbnails: {
    actionId: 'clear-thumbnails',
    cmd: `Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:localappdata\\Microsoft\\Windows\\Explorer\\thumbcache_*.db" -Force -ErrorAction SilentlyContinue
Start-Process explorer.exe`,
    loadingKo: '미리보기 썸네일 캐시 초기화 중...',
    loadingEn: 'Clearing Thumbnail Cache...'
  },
  fixTimeSync: {
    actionId: 'fix-time-sync',
    cmd: `${buildResolveSysExePs('w32tm.exe', 'w32tmExe')}
$w32Svc = Get-Service -Name w32time -ErrorAction SilentlyContinue
if (-not $w32Svc) { throw "Windows Time service (w32time) not found." }
Stop-Service -Name w32time -Force -ErrorAction SilentlyContinue
& $w32tmExe /unregister 2>&1 | Out-Null
& $w32tmExe /register
if ($LASTEXITCODE -ne 0) { throw "w32tm /register failed (exit $LASTEXITCODE)" }
if ((Get-Service -Name w32time).StartType -eq 'Disabled') { Set-Service -Name w32time -StartupType Manual -ErrorAction Stop }
Start-Service -Name w32time -ErrorAction Stop
$syncOut = (& $w32tmExe /resync /force 2>&1 | Out-String).Trim()
if ($LASTEXITCODE -ne 0) { Write-Output "w32time restarted; resync warning (network/NTP reachability): $syncOut" } else { Write-Output "Windows Time resynced: $syncOut" }`,
    loadingKo: '시간 동기화 복구 중...',
    loadingEn: 'Fixing Time Sync...'
  },
  resetClipboard: {
    actionId: 'reset-clipboard',
    cmd: `${buildSafeRestartServicesPs([{ name: 'cbdhsvc*', optional: true, startup: 'Manual' }])}
cmd.exe /c "echo off | clip"
if ($LASTEXITCODE -ne 0) { throw "clip reset failed (exit $LASTEXITCODE)" }
Write-Output "Clipboard service refreshed and buffer cleared."`,
    loadingKo: '클립보드 초기화 중...',
    loadingEn: 'Resetting Clipboard...'
  },
  fixIME: {
    actionId: 'fix-ime',
    cmd: `Stop-Process -Name ctfmon -Force -ErrorAction SilentlyContinue
${buildResolveSysExePs('ctfmon.exe', 'ctfmonExe')}
Start-Process -FilePath $ctfmonExe -ErrorAction Stop`,
    loadingKo: '한영 전환 복구 중...',
    loadingEn: 'Fixing IME...'
  },
  fixSearch: {
    actionId: 'fix-search',
    cmd: `Stop-Process -Name SearchHost -Force -ErrorAction SilentlyContinue
Stop-Process -Name SearchUI -Force -ErrorAction SilentlyContinue
${buildSafeRestartServicesPs([{ name: 'WSearch', startup: 'Automatic' }])}`,
    loadingKo: '윈도우 검색 복구 중...',
    loadingEn: 'Fixing Windows Search...'
  },
  fixDefender: {
    actionId: 'fix-defender',
    cmd: `${buildSafeResetAppxPs({
      patterns: ['Microsoft.SecHealthUI*'],
      killProcesses: ['SecHealthUI'],
      postService: { name: 'WinDefend', optional: true, startup: 'Automatic' },
      label: 'Windows Security (SecHealthUI)'
    })}`,
    loadingKo: '윈도우 보안 앱 초기화 중...',
    loadingEn: 'Resetting Windows Security...'
  },
  fixDisplayCache: {
    actionId: 'fix-display-cache',
    cmd: `Remove-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers\\Configuration" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers\\Connectivity" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers\\ScaleFactors" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '디스플레이 캐시 초기화 중...',
    loadingEn: 'Clearing Display Cache...'
  },
  fixInstaller: {
    actionId: 'fix-installer',
    cmd: `Stop-Service -Name msiserver -Force -ErrorAction SilentlyContinue
${buildResolveSysExePs('msiexec.exe', 'msiExe')}
$unregProc = Start-Process -FilePath $msiExe -ArgumentList "/unregister" -Wait -NoNewWindow -PassThru -ErrorAction Stop
if ($unregProc.ExitCode -ne 0) { throw "msiexec /unregister failed (exit $($unregProc.ExitCode))" }
$regProc = Start-Process -FilePath $msiExe -ArgumentList "/regserver" -Wait -NoNewWindow -PassThru -ErrorAction Stop
if ($regProc.ExitCode -ne 0) { throw "msiexec /regserver failed (exit $($regProc.ExitCode))" }
${buildSafeRestartServicesPs([{ name: 'msiserver', startup: 'Manual' }])}
Write-Output "Windows Installer service re-registered successfully."`,
    loadingKo: 'Windows Installer 복구 중...',
    loadingEn: 'Fixing Windows Installer...'
  },
  fixNightLight: {
    actionId: 'fix-night-light',
    cmd: `Remove-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CloudStore\\Store\\DefaultAccount\\Current\\default$windows.data.bluelightreduction.bluelightreductionstate' -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CloudStore\\Store\\DefaultAccount\\Current\\default$windows.data.bluelightreduction.settings' -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '야간 모드 복구 중...',
    loadingEn: 'Fixing Night Light...'
  },
  fixNotifications: {
    actionId: 'fix-notifications',
    cmd: `Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:localappdata\\Microsoft\\Windows\\Notifications\\wpndatabase.db" -Force -ErrorAction SilentlyContinue
Start-Process explorer.exe`,
    loadingKo: '알림 센터 초기화 중...',
    loadingEn: 'Resetting Notifications...'
  },
  fixCamera: {
    actionId: 'fix-camera',
    cmd: buildSafeRestartServicesPs([
      { name: 'FrameServer', startup: 'Manual' },
      { name: 'FrameServerMonitor', startup: 'Manual', optional: true }
    ]),
    loadingKo: '카메라 서비스 재시작 중...',
    loadingEn: 'Restarting Camera Service...'
  },
  fixSysMain: {
    actionId: 'fix-sysmain',
    cmd: buildSafeRestartServicesPs([{ name: 'SysMain', startup: 'Automatic' }]),
    loadingKo: 'SysMain 서비스 재시작 중...',
    loadingEn: 'Restarting SysMain...'
  },
  fixFontCache: {
    actionId: 'fix-font-cache',
    cmd: `Stop-Service -Name FontCache -Force -ErrorAction SilentlyContinue
Stop-Service -Name FontCache3.0.0.0 -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:windir\\ServiceProfiles\\LocalService\\AppData\\Local\\FontCache\\*.*" -Force -Recurse -ErrorAction SilentlyContinue
${buildSafeRestartServicesPs([{ name: 'FontCache', startup: 'Automatic' }])}`,
    loadingKo: '폰트 캐시 초기화 중...',
    loadingEn: 'Clearing Font Cache...'
  },
  fixBiometrics: {
    actionId: 'fix-biometrics',
    cmd: buildSafeRestartServicesPs([{ name: 'WbioSrvc', startup: 'Manual' }]),
    loadingKo: '생체 인식 서비스 재시작 중...',
    loadingEn: 'Restarting Biometric Service...'
  },
  fixTaskManager: {
    actionId: 'fix-task-manager',
    cmd: `Remove-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "DisableTaskMgr" -ErrorAction SilentlyContinue
Remove-ItemProperty -Path "HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "DisableTaskMgr" -ErrorAction SilentlyContinue`,
    loadingKo: '작업 관리자 잠금 해제 중...',
    loadingEn: 'Unlocking Task Manager...'
  },
  fixDeliveryOpt: {
    actionId: 'fix-delivery-opt',
    cmd: `$doSvc = Get-Service -Name DoSvc -ErrorAction SilentlyContinue
Stop-Service -Name DoSvc -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:windir\\SoftwareDistribution\\DeliveryOptimization\\*" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:ProgramData\\Microsoft\\Windows\\DeliveryOptimization\\Cache\\*" -Recurse -Force -ErrorAction SilentlyContinue
if (-not $doSvc) { throw "Delivery Optimization service (DoSvc) not found." }
Start-Service -Name DoSvc -ErrorAction Stop`,
    loadingKo: '전송 최적화 캐시 초기화 중...',
    loadingEn: 'Clearing Delivery Optimization Cache...'
  },
  fixQuickAccess: {
    actionId: 'fix-quick-access',
    cmd: `Remove-Item -Path "$env:APPDATA\\Microsoft\\Windows\\Recent\\*" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:APPDATA\\Microsoft\\Windows\\Recent\\AutomaticDestinations\\*" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:APPDATA\\Microsoft\\Windows\\Recent\\CustomDestinations\\*" -Recurse -Force -ErrorAction SilentlyContinue
Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Start-Process explorer.exe`,
    loadingKo: '바로 가기/최근 항목 초기화 중...',
    loadingEn: 'Clearing Quick Access Cache...'
  },
  fixActivation: {
    actionId: 'fix-activation',
    cmd: buildSafeRestartServicesPs([{ name: 'sppsvc', startup: 'Automatic' }]),
    loadingKo: '정품 인증 서비스 재시작 중...',
    loadingEn: 'Restarting Software Protection Service...'
  },
  fixGameBar: {
    actionId: 'fix-game-bar',
    cmd: buildSafeResetAppxPs({
      patterns: ['Microsoft.XboxGamingOverlay*'],
      killProcesses: ['GameBar', 'GameBarFTServer'],
      label: 'Xbox Game Bar'
    }),
    loadingKo: 'Xbox Game Bar 초기화 중...',
    loadingEn: 'Resetting Xbox Game Bar...'
  },
  fixHyperV: {
    actionId: 'fix-hyper-v',
    cmd: `$edId = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).EditionID
$vmSvc = Get-Service -Name vmcompute -ErrorAction SilentlyContinue
if (-not $vmSvc) {
  if ($edId -match '^(Core|Home)') {
    throw "Hyper-V (vmcompute) is not included in Windows Home ($edId). Upgrade to Pro/Enterprise or use WSL2/VirtualBox."
  }
  throw "Hyper-V Host Compute Service (vmcompute) is not installed or enabled on this system."
}
Restart-Service -Name vmcompute -Force -ErrorAction Stop
Write-Output "Hyper-V Host Compute Service (vmcompute) restarted."`,
    loadingKo: '가상화 서비스 재시작 중...',
    loadingEn: 'Restarting Hyper-V Service...'
  },
  fixLocation: {
    actionId: 'fix-location',
    cmd: buildSafeRestartServicesPs([{ name: 'lfsvc', startup: 'Manual' }]),
    loadingKo: '위치 서비스 재시작 중...',
    loadingEn: 'Restarting Location Service...'
  },
  fixTouchpad: {
    actionId: 'fix-touchpad',
    cmd: `$touchCandidates = @('TextInputManagementService', 'TabletInputService', 'hidserv')
$restarted = @()
foreach ($tn in $touchCandidates) {
  $ts = Get-Service -Name $tn -ErrorAction SilentlyContinue
  if (-not $ts) { continue }
  if ($ts.StartType -eq 'Disabled') {
    $targetType = if ($tn -eq 'TextInputManagementService') { 'Automatic' } else { 'Manual' }
    Set-Service -Name $tn -StartupType $targetType -ErrorAction SilentlyContinue
  }
  Restart-Service -Name $tn -Force -ErrorAction SilentlyContinue
  $restarted += $tn
}
if ($restarted.Count -eq 0) { throw "Touch/Input service (TextInputManagementService / TabletInputService / hidserv) was not found." }
Write-Output ("Touch & Precision Input services restarted: " + ($restarted -join ', '))`,
    loadingKo: '터치/펜 서비스 재시작 중...',
    loadingEn: 'Restarting Touch/Pen Service...'
  },
  fixFirewall: {
    actionId: 'fix-firewall',
    cmd: `netsh advfirewall reset
if ($LASTEXITCODE -ne 0) { throw "netsh advfirewall reset failed (exit $LASTEXITCODE)" }`,
    loadingKo: '방화벽 설정 초기화 중...',
    loadingEn: 'Resetting Windows Firewall...'
  },
  clearEventLogs: {
    actionId: 'clear-event-logs',
    cmd: `wevtutil el | ForEach-Object { wevtutil cl "$_" 2>$null }`,
    loadingKo: '이벤트 로그 초기화 중...',
    loadingEn: 'Clearing Event Logs...'
  },
  resetPowerPlans: {
    actionId: 'reset-power-plans',
    cmd: `powercfg -restoredefaultschemes
if ($LASTEXITCODE -ne 0) { throw "powercfg -restoredefaultschemes failed (exit $LASTEXITCODE)" }`,
    loadingKo: '전원 관리 옵션 초기화 중...',
    loadingEn: 'Resetting Power Plans...'
  },
  fixSpotlight: {
    actionId: 'fix-spotlight',
    cmd: `if ($env:localappdata) {
  Remove-Item -Path "$env:localappdata\\Packages\\Microsoft.Windows.ContentDeliveryManager_cw5n1h2txyewy\\LocalState\\Assets\\*" -Force -ErrorAction SilentlyContinue
  Remove-Item -Path "$env:localappdata\\Packages\\Microsoft.Windows.ContentDeliveryManager_cw5n1h2txyewy\\Settings\\*" -Force -ErrorAction SilentlyContinue
}
$cdmManifest = "$env:windir\\SystemApps\\Microsoft.Windows.ContentDeliveryManager_cw5n1h2txyewy\\AppxManifest.xml"
if (Test-Path $cdmManifest) { Add-AppxPackage -Register $cdmManifest -DisableDevelopmentMode -ErrorAction SilentlyContinue }`,
    loadingKo: '잠금화면 배경 복구 중...',
    loadingEn: 'Fixing Windows Spotlight...'
  },
  resetWMI: {
    actionId: 'reset-wmi',
    cmd: `${buildResolveSysExePs('winmgmt.exe', 'winmgmtExe')}
Stop-Service -Name winmgmt -Force -ErrorAction SilentlyContinue
$wmiSvc = Get-Service -Name winmgmt -ErrorAction SilentlyContinue
if (-not $wmiSvc) { throw "WMI service (winmgmt) not found." }
if ($wmiSvc.StartType -eq 'Disabled') { Set-Service -Name winmgmt -StartupType Automatic -ErrorAction Stop }
& $winmgmtExe /resetrepository
if ($LASTEXITCODE -ne 0) { throw "winmgmt /resetrepository failed (exit $LASTEXITCODE)" }
Start-Service -Name winmgmt -ErrorAction Stop`,
    loadingKo: 'WMI 저장소 초기화 중...',
    loadingEn: 'Resetting WMI Repository...'
  },
  clearARP: {
    actionId: 'clear-arp',
    cmd: `netsh interface ip delete arpcache
if ($LASTEXITCODE -ne 0) {
  arp -d *
  if ($LASTEXITCODE -ne 0) { throw "ARP cache clear failed (exit $LASTEXITCODE)" }
}`,
    loadingKo: 'ARP 캐시 초기화 중...',
    loadingEn: 'Clearing ARP Cache...'
  },
  resetGPO: {
    actionId: 'reset-gpo',
    cmd: `$edId = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).EditionID
$isHomeEd = $edId -match '^(Core|Home)'
Remove-Item -Path "$env:windir\\System32\\GroupPolicyUsers" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:windir\\System32\\GroupPolicy" -Recurse -Force -ErrorAction SilentlyContinue
$applyGpoRegFallback = {
  $wuAuKey = "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU"
  if (Test-Path $wuAuKey) {
    Remove-ItemProperty -Path $wuAuKey -Name "NoAutoUpdate" -Force -ErrorAction SilentlyContinue
    Remove-ItemProperty -Path $wuAuKey -Name "AUOptions" -Force -ErrorAction SilentlyContinue
  }
  $hkcuSysPol = "HKCU:\\Software\\Policies\\Microsoft\\Windows\\System"
  if (Test-Path $hkcuSysPol) {
    Remove-ItemProperty -Path $hkcuSysPol -Name "DisableCMD" -Force -ErrorAction SilentlyContinue
  }
  foreach ($polSys in @("HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System", "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System")) {
    if (Test-Path $polSys) {
      Remove-ItemProperty -Path $polSys -Name "DisableTaskMgr" -Force -ErrorAction SilentlyContinue
      Remove-ItemProperty -Path $polSys -Name "DisableRegistryTools" -Force -ErrorAction SilentlyContinue
    }
  }
  $hklmUac = "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System"
  if (-not (Test-Path $hklmUac)) { New-Item -Path $hklmUac -Force | Out-Null }
  Set-ItemProperty -Path $hklmUac -Name "EnableLUA" -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue
}
$gpCmd = Get-Command gpupdate.exe -ErrorAction SilentlyContinue
$gpPath = if ($gpCmd) { $gpCmd.Source } else { @((Join-Path $env:SystemRoot "Sysnative\\gpupdate.exe"), (Join-Path $env:SystemRoot "System32\\gpupdate.exe")) | Where-Object { Test-Path $_ } | Select-Object -First 1 }
if (-not $isHomeEd -and $gpPath) {
  & $gpPath /force
  if ($LASTEXITCODE -ne 0) {
    & $applyGpoRegFallback
    Write-Output "[HOME_REG_FALLBACK] gpupdate /force failed (code $LASTEXITCODE); stale policy registry locks cleared directly."
  } else {
    Write-Output "Group Policy cache cleared and refreshed via gpupdate."
  }
} else {
  & $applyGpoRegFallback
  Write-Output "[HOME_REG_FALLBACK] Windows Home/missing gpupdate.exe ($edId): GroupPolicy cache cleaned and stale policy registry locks bypassed directly."
}`,
    loadingKo: '그룹 정책 초기화 중...',
    loadingEn: 'Resetting Group Policy...'
  },
  clearWER: {
    actionId: 'clear-wer',
    cmd: `Remove-Item -Path "$env:ProgramData\\Microsoft\\Windows\\WER\\ReportArchive\\*" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:ProgramData\\Microsoft\\Windows\\WER\\ReportQueue\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '오류 보고 파일 정리 중...',
    loadingEn: 'Clearing WER Archive...'
  },
  restartDWM: {
    actionId: 'restart-dwm',
    cmd: `Stop-Process -Name dwm -Force -ErrorAction SilentlyContinue`,
    loadingKo: '데스크톱 창 관리자 재시작 중...',
    loadingEn: 'Restarting DWM...'
  },
  resetHosts: {
    actionId: 'reset-hosts',
    cmd: `$hostsPath = "$env:windir\\System32\\drivers\\etc\\hosts"
$hostsDir = Split-Path -Parent $hostsPath
if (!(Test-Path $hostsDir)) { New-Item -ItemType Directory -Path $hostsDir -Force | Out-Null }
$defaultHosts = "# Copyright (c) 1993-2009 Microsoft Corp.\`r\`n#\`r\`n# This is a sample HOSTS file used by Microsoft TCP/IP for Windows.\`r\`n#\`r\`n127.0.0.1 localhost\`r\`n::1 localhost\`r\`n"
[System.IO.File]::WriteAllText($hostsPath, $defaultHosts, [System.Text.Encoding]::ASCII)`,
    loadingKo: 'Hosts 파일 초기화 중...',
    loadingEn: 'Resetting Hosts File...'
  },
  fixShellExp: {
    actionId: 'fix-shell-exp',
    cmd: `Stop-Process -Name ShellExperienceHost -Force -ErrorAction SilentlyContinue
Stop-Process -Name StartMenuExperienceHost -Force -ErrorAction SilentlyContinue`,
    loadingKo: '팝업 UI 프로세스 재시작 중...',
    loadingEn: 'Restarting Shell Experience Host...'
  },
  reRegisterApps: {
    actionId: 're-register-apps',
    cmd: `$appPkgs = @(Get-AppxPackage -AllUsers -ErrorAction SilentlyContinue | Where-Object { $_.InstallLocation -and (Test-Path "$($_.InstallLocation)\\AppXManifest.xml") })
if ($appPkgs.Count -eq 0) { throw "No Appx packages with valid AppXManifest.xml were found." }
$okCount = 0
foreach ($pkg in $appPkgs) {
  try {
    Add-AppxPackage -DisableDevelopmentMode -Register "$($pkg.InstallLocation)\\AppXManifest.xml" -ErrorAction Stop
    $okCount++
  } catch {}
}
if ($okCount -eq 0) { throw "Failed to re-register any Appx package manifest (check AppXSvc / elevation)." }
Write-Output ("Re-registered " + $okCount + "/" + $appPkgs.Count + " Windows app packages.")`,
    loadingKo: '기본 앱 재등록 중...',
    loadingEn: 'Re-registering Apps...'
  },
  clearDefenderHistory: {
    actionId: 'clear-defender-history',
    cmd: `Remove-Item -Path "$env:ProgramData\\Microsoft\\Windows Defender\\Scans\\History\\Service\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '디펜더 기록 삭제 중...',
    loadingEn: 'Clearing Defender History...'
  },
  resetFolderViews: {
    actionId: 'reset-folder-views',
    cmd: `Remove-Item -Path "HKCU:\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\BagMRU" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "HKCU:\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\Bags" -Recurse -Force -ErrorAction SilentlyContinue
Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Start-Process explorer.exe`,
    loadingKo: '폴더 보기 설정 초기화 중...',
    loadingEn: 'Resetting Folder Views...'
  },
  fixRecycleBin: {
    actionId: 'fix-recycle-bin',
    cmd: `Remove-Item -Path "$env:SystemDrive\\\`$Recycle.bin" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '휴지통 복구 중...',
    loadingEn: 'Fixing Recycle Bin...'
  },
  fixAutoTuning: {
    actionId: 'fix-auto-tuning',
    cmd: `netsh int tcp set global autotuninglevel=normal
if ($LASTEXITCODE -ne 0) { throw "netsh autotuninglevel failed (exit $LASTEXITCODE)" }`,
    loadingKo: 'TCP 자동 튜닝 복구 중...',
    loadingEn: 'Fixing TCP Auto-Tuning...'
  },
  clearBitsQueue: {
    actionId: 'clear-bits-queue',
    cmd: `bitsadmin /reset /allusers
if ($LASTEXITCODE -ne 0) { throw "bitsadmin /reset failed (exit $LASTEXITCODE)" }`,
    loadingKo: 'BITS 대기열 초기화 중...',
    loadingEn: 'Clearing BITS Queue...'
  },
  resetNgc: {
    actionId: 'reset-ngc',
    cmd: `$ngcPath = "$env:windir\\ServiceProfiles\\LocalService\\AppData\\Local\\Microsoft\\Ngc"
if (Test-Path $ngcPath) {
  takeown /f $ngcPath /r /d y 2>$null | Out-Null
  icacls $ngcPath /grant "*S-1-5-32-544:F" /t /c /q 2>$null | Out-Null
  Remove-Item -Path "$ngcPath\\*" -Recurse -Force -ErrorAction SilentlyContinue
}`,
    loadingKo: 'PIN 데이터 초기화 중...',
    loadingEn: 'Resetting PIN Data...'
  },
  restartVSS: {
    actionId: 'restart-vss',
    cmd: buildSafeRestartServicesPs([{ name: 'vss', startup: 'Manual' }]),
    loadingKo: 'VSS 서비스 재시작 중...',
    loadingEn: 'Restarting VSS...'
  },
  clearRDPHistory: {
    actionId: 'clear-rdp-history',
    cmd: `Remove-Item -Path "HKCU:\\Software\\Microsoft\\Terminal Server Client\\Default" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "HKCU:\\Software\\Microsoft\\Terminal Server Client\\Servers" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:USERPROFILE\\Documents\\Default.rdp" -Force -ErrorAction SilentlyContinue`,
    loadingKo: 'RDP 기록 삭제 중...',
    loadingEn: 'Clearing RDP History...'
  },
  setNetworkPrivate: {
    actionId: 'set-network-private',
    cmd: `$profiles = @(Get-NetConnectionProfile -ErrorAction Stop)
if ($profiles.Count -eq 0) { throw "No active network connection profile found." }
$profiles | Set-NetConnectionProfile -NetworkCategory Private -ErrorAction Stop
Write-Output ("Network profile(s) set to Private (" + $profiles.Count + ").")`,
    loadingKo: '네트워크 프로필 변경 중...',
    loadingEn: 'Setting Network to Private...'
  },
  fixWUPolicies: {
    actionId: 'fix-wu-policies',
    cmd: `Remove-Item -Path "HKLM:\\Software\\Policies\\Microsoft\\Windows\\WindowsUpdate" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\WindowsUpdate" -Recurse -Force -ErrorAction SilentlyContinue
${buildSafeRestartServicesPs([{ name: 'wuauserv', startup: 'Manual' }])}`,
    loadingKo: '업데이트 정책 초기화 중...',
    loadingEn: 'Resetting Update Policies...'
  },
  fixAudioMixer: {
    actionId: 'fix-audio-mixer',
    cmd: `Remove-Item -Path "HKCU:\\Software\\Microsoft\\Internet Explorer\\LowRegistry\\Audio\\PolicyConfig\\PropertyStore" -Recurse -Force -ErrorAction SilentlyContinue
${buildSafeRestartServicesPs([{ name: 'Audiosrv', startup: 'Automatic' }])}`,
    loadingKo: '볼륨 믹서 초기화 중...',
    loadingEn: 'Resetting Audio Mixer...'
  },
  fixTrayIcons: {
    actionId: 'fix-tray-icons',
    cmd: `Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Remove-ItemProperty -Path "HKCU:\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\TrayNotify" -Name "IconStreams" -ErrorAction SilentlyContinue
Remove-ItemProperty -Path "HKCU:\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\TrayNotify" -Name "PastIconsStream" -ErrorAction SilentlyContinue
Start-Process explorer.exe`,
    loadingKo: '트레이 아이콘 초기화 중...',
    loadingEn: 'Resetting Tray Icons...'
  },
  clearActivityHistory: {
    actionId: 'clear-activity-history',
    cmd: `Remove-Item -Path "$env:localappdata\\ConnectedDevicesPlatform\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '활동 기록 삭제 중...',
    loadingEn: 'Clearing Activity History...'
  },
  clearRDPCache: {
    actionId: 'clear-rdp-cache',
    cmd: `Remove-Item -Path "$env:localappdata\\Microsoft\\Terminal Server Client\\Cache\\*" -Force -ErrorAction SilentlyContinue`,
    loadingKo: 'RDP 캐시 삭제 중...',
    loadingEn: 'Clearing RDP Cache...'
  },
  restartNetAdapters: {
    actionId: 'restart-net-adapters',
    cmd: `$adapters = @(Get-NetAdapter -Physical -ErrorAction SilentlyContinue)
if ($adapters.Count -eq 0) { $adapters = @(Get-NetAdapter -ErrorAction SilentlyContinue | Where-Object { $_.Status -ne 'Not Present' }) }
if ($adapters.Count -eq 0) { throw "No network adapters found to restart." }
$okCnt = 0
foreach ($ad in $adapters) {
  try {
    Restart-NetAdapter -Name $ad.Name -Confirm:$false -ErrorAction Stop
    $okCnt++
  } catch {}
}
if ($okCnt -eq 0) { throw "Failed to restart any network adapter (check administrator permissions)." }
Write-Output ("Restarted " + $okCnt + "/" + $adapters.Count + " network adapter(s).")`,
    loadingKo: '네트워크 어댑터 재시작 중...',
    loadingEn: 'Restarting Network Adapters...'
  },
  clearRunHistory: {
    actionId: 'clear-run-history',
    cmd: `Remove-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '실행 기록 삭제 중...',
    loadingEn: 'Clearing Run History...'
  },
  clearExplorerSearch: {
    actionId: 'clear-explorer-search',
    cmd: `Remove-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\WordWheelQuery" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '탐색기 검색 기록 삭제 중...',
    loadingEn: 'Clearing Explorer Search...'
  },
  resetPerfCounters: {
    actionId: 'reset-perf-counters',
    cmd: `${buildResolveSysExePs('lodctr.exe', 'lodctrExe')}
& $lodctrExe /r
if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 2) { throw "lodctr /r failed (exit $LASTEXITCODE)" }`,
    loadingKo: '성능 카운터 초기화 중...',
    loadingEn: 'Resetting Performance Counters...'
  },
  resetWinHTTPProxy: {
    actionId: 'reset-winhttp-proxy',
    cmd: `netsh winhttp reset proxy
if ($LASTEXITCODE -ne 0) { throw "netsh winhttp reset proxy failed (exit $LASTEXITCODE)" }`,
    loadingKo: 'WinHTTP 프록시 초기화 중...',
    loadingEn: 'Resetting WinHTTP Proxy...'
  },
  clearWUCache: {
    actionId: 'clear-wu-cache',
    cmd: `Stop-Service -Name wuauserv -Force -ErrorAction SilentlyContinue
Stop-Service -Name bits -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:windir\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue
${buildSafeRestartServicesPs([
      { name: 'wuauserv', startup: 'Manual' },
      { name: 'bits', startup: 'Manual', optional: true }
    ])}`,
    loadingKo: '윈도우 업데이트 캐시 삭제 중...',
    loadingEn: 'Clearing Windows Update Cache...'
  },
  resetNetworkProfiles: {
    actionId: 'reset-network-profiles',
    cmd: `Remove-Item -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\NetworkList\\Profiles\\*" -Recurse -Force -ErrorAction SilentlyContinue
${buildSafeRestartServicesPs([
      { name: 'NlaSvc', startup: 'Automatic' },
      { name: 'netprofm', startup: 'Manual', optional: true }
    ])}`,
    loadingKo: '네트워크 프로필 초기화 중...',
    loadingEn: 'Resetting Network Profiles...'
  },
  killMsiExec: {
    actionId: 'kill-msiexec',
    cmd: `Stop-Process -Name msiexec -Force -ErrorAction SilentlyContinue`,
    loadingKo: '설치 프로세스 강제 종료 중...',
    loadingEn: 'Killing Installer Processes...'
  },
  resetDefenderSigs: {
    actionId: 'reset-defender-sigs',
    cmd: `$mpCmd = Get-ChildItem "$env:ProgramData\\Microsoft\\Windows Defender\\Platform\\*\\MpCmdRun.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
if (-not $mpCmd -and (Test-Path "$env:ProgramFiles\\Windows Defender\\MpCmdRun.exe")) { $mpCmd = "$env:ProgramFiles\\Windows Defender\\MpCmdRun.exe" }
if (-not $mpCmd) { throw "MpCmdRun.exe not found on this system." }
& $mpCmd -RemoveDefinitions -All
if ($LASTEXITCODE -ne 0) { throw "MpCmdRun -RemoveDefinitions failed (exit $LASTEXITCODE)" }
& $mpCmd -SignatureUpdate
if ($LASTEXITCODE -ne 0) { throw "MpCmdRun -SignatureUpdate failed (exit $LASTEXITCODE)" }`,
    loadingKo: '디펜더 엔진/시그니처 초기화 중...',
    loadingEn: 'Resetting Defender Signatures...'
  },
  restartVaultSvc: {
    actionId: 'restart-vaultsvc',
    cmd: buildSafeRestartServicesPs([{ name: 'VaultSvc', startup: 'Manual' }]),
    loadingKo: '자격 증명 관리자 재시작 중...',
    loadingEn: 'Restarting Credential Manager...'
  },
  restartAudioEndpoint: {
    actionId: 'restart-audio-endpoint',
    cmd: buildSafeRestartServicesPs([{ name: 'AudioEndpointBuilder', startup: 'Automatic' }]),
    loadingKo: '오디오 엔드포인트 재시작 중...',
    loadingEn: 'Restarting Audio Endpoint Builder...'
  },
  clearPrefetch: {
    actionId: 'clear-prefetch',
    cmd: `Remove-Item -Path "$env:windir\\Prefetch\\*" -Force -ErrorAction SilentlyContinue`,
    loadingKo: 'Prefetch 캐시 삭제 중...',
    loadingEn: 'Clearing Prefetch Cache...'
  },
  deletePendingXml: {
    actionId: 'delete-pending-xml',
    cmd: `$pendingXmlPath = "$env:windir\\WinSxS\\pending.xml"
if (Test-Path $pendingXmlPath) {
  takeown /f $pendingXmlPath /a 2>$null | Out-Null
  icacls $pendingXmlPath /grant "*S-1-5-32-544:F" /c /q 2>$null | Out-Null
  Remove-Item -Path $pendingXmlPath -Force -ErrorAction SilentlyContinue
}`,
    loadingKo: '보류 중인 업데이트 파일 삭제 중...',
    loadingEn: 'Deleting Pending Update XML...'
  },
  clearStoreCache: {
    actionId: 'clear-store-cache',
    cmd: `Remove-Item -Path "$env:localappdata\\Packages\\Microsoft.WindowsStore_8wekyb3d8bbwe\\LocalCache\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '스토어 로컬 캐시 삭제 중...',
    loadingEn: 'Clearing Store Local Cache...'
  },
  rebuildSearchIndex: {
    actionId: 'rebuild-search-index',
    cmd: `Stop-Service -Name WSearch -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:ProgramData\\Microsoft\\Search\\Data\\Applications\\Windows\\*" -Recurse -Force -ErrorAction SilentlyContinue
$ws = Get-Service -Name WSearch -ErrorAction SilentlyContinue
if (-not $ws) { throw "WSearch service not found." }
if ($ws.StartType -eq 'Disabled') { Set-Service -Name WSearch -StartupType Automatic -ErrorAction Stop }
Start-Service -Name WSearch -ErrorAction Stop`,
    loadingKo: '검색 인덱스 재구축 중...',
    loadingEn: 'Rebuilding Search Index...'
  },
  fixOneDrive: {
    actionId: 'fix-onedrive',
    cmd: `$onedrive = @("$env:localappdata\\Microsoft\\OneDrive\\onedrive.exe", "$env:ProgramFiles\\Microsoft OneDrive\\onedrive.exe", "\${env:ProgramFiles(x86)}\\Microsoft OneDrive\\onedrive.exe") | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $onedrive) { throw "OneDrive executable (onedrive.exe) was not found on this system." }
Start-Process -FilePath $onedrive -ArgumentList "/reset" -Wait -NoNewWindow -ErrorAction Stop
Start-Process -FilePath $onedrive -ErrorAction SilentlyContinue
Write-Output "OneDrive reset and restarted: $onedrive"`,
    loadingKo: 'OneDrive 초기화 중...',
    loadingEn: 'Resetting OneDrive...'
  },
  clearCrashDumps: {
    actionId: 'clear-crash-dumps',
    cmd: `Remove-Item -Path "$env:windir\\Minidump\\*" -Force -Recurse -ErrorAction SilentlyContinue
Remove-Item -Path "$env:windir\\MEMORY.DMP" -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:localappdata\\CrashDumps\\*" -Force -Recurse -ErrorAction SilentlyContinue`,
    loadingKo: '크래시 덤프 삭제 중...',
    loadingEn: 'Clearing Crash Dumps...'
  },
  clearDirectXCache: {
    actionId: 'clear-directx-cache',
    cmd: `Remove-Item -Path "$env:localappdata\\D3DSCache\\*" -Force -Recurse -ErrorAction SilentlyContinue
Remove-Item -Path "$env:localappdata\\NVIDIA\\GLCache\\*" -Force -Recurse -ErrorAction SilentlyContinue
Remove-Item -Path "$env:localappdata\\AMD\\DxCache\\*" -Force -Recurse -ErrorAction SilentlyContinue`,
    loadingKo: 'DirectX 캐시 삭제 중...',
    loadingEn: 'Clearing DirectX Cache...'
  },
  fixAppReadiness: {
    actionId: 'fix-app-readiness',
    cmd: buildSafeRestartServicesPs([{ name: 'AppReadiness', startup: 'Manual' }]),
    loadingKo: 'App Readiness 재시작 중...',
    loadingEn: 'Restarting App Readiness...'
  },
  clearRecentDocs: {
    actionId: 'clear-recent-docs',
    cmd: `Remove-Item -Path "$env:appdata\\Microsoft\\Windows\\Recent\\*" -Force -Recurse -ErrorAction SilentlyContinue
Remove-Item -Path "$env:appdata\\Microsoft\\Windows\\Recent\\AutomaticDestinations\\*" -Force -Recurse -ErrorAction SilentlyContinue
Remove-Item -Path "$env:appdata\\Microsoft\\Windows\\Recent\\CustomDestinations\\*" -Force -Recurse -ErrorAction SilentlyContinue`,
    loadingKo: '최근 문서 기록 삭제 중...',
    loadingEn: 'Clearing Recent Docs...'
  },
  fixWLANAutoConfig: {
    actionId: 'fix-wlan-autoconfig',
    cmd: buildSafeRestartServicesPs([{ name: 'WlanSvc', startup: 'Automatic' }]),
    loadingKo: 'WLAN AutoConfig 재시작 중...',
    loadingEn: 'Restarting WLAN AutoConfig...'
  },
  clearCatroot2: {
    actionId: 'clear-catroot2',
    cmd: `Stop-Service -Name cryptsvc -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:windir\\System32\\catroot2\\*" -Force -Recurse -ErrorAction SilentlyContinue
${buildSafeRestartServicesPs([{ name: 'cryptsvc', startup: 'Automatic' }])}`,
    loadingKo: 'Catroot2 초기화 중...',
    loadingEn: 'Clearing Catroot2...'
  },
  fixXboxLive: {
    actionId: 'fix-xbox-live',
    cmd: `$xSvcs = @('XblAuthManager', 'XblGameSave', 'XboxNetApiSvc')
$found = 0
foreach ($xn in $xSvcs) {
  $xs = Get-Service -Name $xn -ErrorAction SilentlyContinue
  if (-not $xs) { continue }
  $found++
  if ($xs.StartType -eq 'Disabled') { Set-Service -Name $xn -StartupType Manual -ErrorAction SilentlyContinue }
  Restart-Service -Name $xn -Force -ErrorAction Stop
}
if ($found -eq 0) { throw "Xbox Live services (XblAuthManager / XblGameSave / XboxNetApiSvc) were not found." }
Write-Output ("Restarted " + $found + " Xbox Live service(s).")`,
    loadingKo: 'Xbox 서비스 재시작 중...',
    loadingEn: 'Restarting Xbox Services...'
  },
  clearSystemRestore: {
    actionId: 'clear-system-restore',
    cmd: `${buildResolveSysExePs('vssadmin.exe', 'vssExe')}
$vssOut = (& $vssExe delete shadows /all /quiet 2>&1 | Out-String).Trim()
$vssCode = $LASTEXITCODE
if ($vssCode -ne 0 -and -not ($vssOut -match "No items found|쿼리를 만족하는 항목이 없습니다")) {
  throw "vssadmin delete shadows failed (exit $vssCode): $vssOut"
}
Write-Output ($(if ($vssOut) { $vssOut } else { "All System Restore shadow copies deleted." }))`,
    loadingKo: '시스템 복원 지점 삭제 중...',
    loadingEn: 'Deleting System Restore Points...'
  },
  fixPrintQueue: {
    actionId: 'fix-print-queue',
    cmd: `Stop-Service -Name Spooler -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:windir\\System32\\spool\\PRINTERS\\*" -Force -Recurse -ErrorAction SilentlyContinue
$spSvc = Get-Service -Name Spooler -ErrorAction SilentlyContinue
if (-not $spSvc) { throw "Spooler service not found." }
if ($spSvc.StartType -eq 'Disabled') { Set-Service -Name Spooler -StartupType Automatic -ErrorAction Stop }
Start-Service -Name Spooler -ErrorAction Stop`,
    loadingKo: '인쇄 대기열 삭제 중...',
    loadingEn: 'Clearing Print Queue...'
  },
  resetTCPGlobal: {
    actionId: 'reset-tcp-global',
    cmd: `netsh int tcp reset
if ($LASTEXITCODE -ne 0) { throw "netsh int tcp reset failed (exit $LASTEXITCODE)" }`,
    loadingKo: 'TCP 글로벌 파라미터 초기화 중...',
    loadingEn: 'Resetting TCP Global Parameters...'
  },
  fixWWANAutoConfig: {
    actionId: 'fix-wwan-autoconfig',
    cmd: buildSafeRestartServicesPs([{ name: 'WwanSvc', startup: 'Manual' }]),
    loadingKo: 'WWAN AutoConfig 재시작 중...',
    loadingEn: 'Restarting WWAN AutoConfig...'
  },
  clearWindowsOld: {
    actionId: 'clear-windows-old',
    cmd: `if (Test-Path "$env:SystemDrive\\Windows.old") {
  takeown /F "$env:SystemDrive\\Windows.old" /A /R /D Y 2>$null | Out-Null
  icacls "$env:SystemDrive\\Windows.old" /grant "*S-1-5-32-544:F" /T /C /Q 2>$null | Out-Null
  Remove-Item -Path "$env:SystemDrive\\Windows.old" -Recurse -Force -ErrorAction SilentlyContinue
  Write-Output "Windows.old folder cleaned successfully."
} else {
  Write-Output "Windows.old folder does not exist."
}`,
    loadingKo: 'Windows.old 폴더 권한 획득 및 삭제 중...',
    loadingEn: 'Acquiring Ownership and Deleting Windows.old...'
  },
  resetWinsat: {
    actionId: 'reset-winsat',
    cmd: `Remove-Item -Path "$env:windir\\Performance\\WinSAT\\DataStore\\*" -Force -Recurse -ErrorAction SilentlyContinue`,
    loadingKo: 'WinSAT 데이터 삭제 중...',
    loadingEn: 'Clearing WinSAT Data...'
  },
  fixPnP: {
    actionId: 'fix-pnp',
    cmd: buildSafeRestartServicesPs([{ name: 'PlugPlay', startup: 'Automatic' }]),
    loadingKo: '플러그 앤 플레이 재시작 중...',
    loadingEn: 'Restarting Plug and Play...'
  },
  clearBranchCache: {
    actionId: 'clear-branchcache',
    cmd: `$bcCmd = Get-Command Clear-BCCache -ErrorAction SilentlyContinue
if ($bcCmd) {
  Clear-BCCache -Force -ErrorAction SilentlyContinue
  Write-Output "BranchCache cleared via Clear-BCCache."
} else {
  $edId = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).EditionID
  $doCache = Join-Path $env:ProgramData "Microsoft\\Windows\\DeliveryOptimization\\Cache"
  if (Test-Path $doCache) {
    Remove-Item -Path "$doCache\\*" -Recurse -Force -ErrorAction SilentlyContinue
  }
  $doPolKey = "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization"
  if (Test-Path $doPolKey) {
    $modeVal = (Get-ItemProperty -Path $doPolKey -Name "DODownloadMode" -ErrorAction SilentlyContinue).DODownloadMode
    if ($null -eq $modeVal) {
      Set-ItemProperty -Path $doPolKey -Name "DODownloadMode" -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue
    }
  }
  Write-Output "[HOME_REG_FALLBACK] Clear-BCCache is unavailable ($edId); Delivery Optimization cache cleaned as fallback."
}`,
    loadingKo: 'BranchCache 초기화 중...',
    loadingEn: 'Clearing BranchCache...'
  },
  resetWinRM: {
    actionId: 'reset-winrm',
    cmd: `$edId = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).EditionID
$isHomeEd = $edId -match '^(Core|Home)'
$wsmanRegFallback = {
  $wsmanKey = "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WSMAN\\Service"
  if (-not (Test-Path $wsmanKey)) { New-Item -Path $wsmanKey -Force -ErrorAction SilentlyContinue | Out-Null }
  Set-ItemProperty -Path $wsmanKey -Name "AllowAutoConfig" -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue
  $rmSvc = Get-Service -Name WinRM -ErrorAction SilentlyContinue
  if ($rmSvc) {
    Set-Service -Name WinRM -StartupType Manual -ErrorAction SilentlyContinue
    Restart-Service -Name WinRM -Force -ErrorAction SilentlyContinue
  }
}
$winrmCmd = Get-Command winrm.cmd -ErrorAction SilentlyContinue
if (-not $winrmCmd) { $winrmCmd = Get-Command winrm -ErrorAction SilentlyContinue }
if ($isHomeEd -or -not $winrmCmd) {
  & $wsmanRegFallback
  Write-Output "[HOME_REG_FALLBACK] Windows Home/missing winrm ($edId): applied WSMAN AllowAutoConfig=1 registry fallback and set WinRM startup to Manual."
} else {
  $qcOut = (& $winrmCmd.Source quickconfig -q 2>&1 | Out-String).Trim()
  if ($LASTEXITCODE -ne 0) {
    & $wsmanRegFallback
    Write-Output "[HOME_REG_FALLBACK] winrm quickconfig failed ($LASTEXITCODE); applied WSMAN registry fallback. Note: Public network profiles block WinRM quickconfig."
  } else {
    Restart-Service -Name WinRM -Force -ErrorAction SilentlyContinue
    Write-Output "WinRM reset and quickconfig completed."
  }
}`,
    loadingKo: 'WinRM 초기화 중...',
    loadingEn: 'Resetting WinRM...'
  },
  clearSteamCache: {
    actionId: 'clear-steam-cache',
    cmd: `$steamPath = (Get-ItemProperty -Path "HKCU:\\Software\\Valve\\Steam" -Name "SteamPath" -ErrorAction SilentlyContinue).SteamPath
if ($steamPath) {
  $steamPath = $steamPath -replace '/', '\\'
  Remove-Item -Path "$steamPath\\appcache\\*" -Force -Recurse -ErrorAction SilentlyContinue
  Remove-Item -Path "$steamPath\\depotcache\\*" -Force -Recurse -ErrorAction SilentlyContinue
}`,
    loadingKo: 'Steam 캐시 삭제 중...',
    loadingEn: 'Clearing Steam Cache...'
  },
  repairEdge: {
    actionId: 'repair-edge',
    cmd: `$edgeExe = @("\${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe", "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe") | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
$edgeAppx = @(Get-AppxPackage -AllUsers -Name "*MicrosoftEdge*" -ErrorAction SilentlyContinue | Where-Object { $_.InstallLocation -and (Test-Path "$($_.InstallLocation)\\AppXManifest.xml") })
foreach ($ep in $edgeAppx) {
  Add-AppxPackage -DisableDevelopmentMode -Register "$($ep.InstallLocation)\\AppXManifest.xml" -ErrorAction SilentlyContinue
}
$evSvc = Get-Service -Name edgeupdate -ErrorAction SilentlyContinue
if ($evSvc) { Start-Service -Name edgeupdate -ErrorAction SilentlyContinue }
if (-not $edgeExe -and $edgeAppx.Count -eq 0) { throw "Microsoft Edge installation was not found on this system." }
Write-Output "Microsoft Edge packages/updater verified ($($edgeAppx.Count) Appx package(s))."`,
    loadingKo: 'Edge 브라우저 복구 중...',
    loadingEn: 'Repairing Microsoft Edge...'
  },
  disableHibernation: {
    actionId: 'disable-hibernation',
    cmd: `powercfg /h off
if ($LASTEXITCODE -ne 0) { throw "powercfg /h off failed (exit $LASTEXITCODE)" }`,
    loadingKo: '최대 절전 모드 끄기 중...',
    loadingEn: 'Disabling Hibernation...'
  },
  fixMsiExecReg: {
    actionId: 'fix-msiexec-reg',
    cmd: `Stop-Service -Name msiserver -Force -ErrorAction SilentlyContinue
${buildResolveSysExePs('msiexec.exe', 'msiExe')}
$unregProc = Start-Process -FilePath $msiExe -ArgumentList "/unregister" -Wait -NoNewWindow -PassThru -ErrorAction Stop
if ($unregProc.ExitCode -ne 0) { throw "msiexec /unregister failed (exit $($unregProc.ExitCode))" }
$regProc = Start-Process -FilePath $msiExe -ArgumentList "/regserver" -Wait -NoNewWindow -PassThru -ErrorAction Stop
if ($regProc.ExitCode -ne 0) { throw "msiexec /regserver failed (exit $($regProc.ExitCode))" }
${buildSafeRestartServicesPs([{ name: 'msiserver', startup: 'Manual' }])}
Write-Output "Windows Installer service re-registered successfully."`,
    loadingKo: 'Windows Installer 재등록 중...',
    loadingEn: 'Re-registering Windows Installer...'
  },
  clearWUDataStore: {
    actionId: 'clear-wu-datastore',
    cmd: `Stop-Service -Name wuauserv -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:windir\\SoftwareDistribution\\DataStore\\*" -Recurse -Force -ErrorAction SilentlyContinue
${buildSafeRestartServicesPs([{ name: 'wuauserv', startup: 'Manual' }])}`,
    loadingKo: '업데이트 기록(DataStore) 삭제 중...',
    loadingEn: 'Clearing Update DataStore...'
  },
  clearDefenderQuarantine: {
    actionId: 'clear-defender-quarantine',
    cmd: `Remove-Item -Path "$env:ProgramData\\Microsoft\\Windows Defender\\Quarantine\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '디펜더 격리소 비우기 중...',
    loadingEn: 'Clearing Defender Quarantine...'
  },
  clearTelemetryLogs: {
    actionId: 'clear-telemetry-logs',
    cmd: `$dtSvc = Get-Service -Name DiagTrack -ErrorAction SilentlyContinue
$wasRunning = ($dtSvc -and $dtSvc.Status -eq 'Running')
if ($wasRunning) { Stop-Service -Name DiagTrack -Force -ErrorAction SilentlyContinue }
Remove-Item -Path "$env:ProgramData\\Microsoft\\Diagnosis\\ETLLogs\\*" -Recurse -Force -ErrorAction SilentlyContinue
if ($wasRunning) { Start-Service -Name DiagTrack -ErrorAction Stop }
Write-Output "Telemetry ETL logs cleared."`,
    loadingKo: '원격 분석(Telemetry) 로그 삭제 중...',
    loadingEn: 'Clearing Telemetry Logs...'
  },
  restartTaskScheduler: {
    actionId: 'restart-task-scheduler',
    cmd: buildSafeRestartServicesPs([{ name: 'Schedule', startup: 'Automatic' }]),
    loadingKo: '작업 스케줄러 재시작 중...',
    loadingEn: 'Restarting Task Scheduler...'
  },
  clearSetupLogs: {
    actionId: 'clear-setup-logs',
    cmd: `Remove-Item -Path "$env:windir\\Panther\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: 'Windows 설치 로그 삭제 중...',
    loadingEn: 'Clearing Setup Logs...'
  },
  clearWULogs: {
    actionId: 'clear-wu-logs',
    cmd: `Remove-Item -Path "$env:windir\\Logs\\WindowsUpdate\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '업데이트 로그 삭제 중...',
    loadingEn: 'Clearing Update Logs...'
  },
  clearDWriteCache: {
    actionId: 'clear-dwrite-cache',
    cmd: `Remove-Item -Path "$env:localappdata\\Microsoft\\Windows\\DWrite\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: 'DirectWrite 폰트 캐시 삭제 중...',
    loadingEn: 'Clearing DirectWrite Cache...'
  },
  restartWscsvc: {
    actionId: 'restart-wscsvc',
    cmd: buildSafeRestartServicesPs([{ name: 'wscsvc', startup: 'Automatic' }]),
    loadingKo: '보안 센터 서비스 재시작 중...',
    loadingEn: 'Restarting Security Center...'
  },
  clearDiagCache: {
    actionId: 'clear-diag-cache',
    cmd: `Remove-Item -Path "$env:localappdata\\Diagnostics\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '문제 해결사 캐시 삭제 중...',
    loadingEn: 'Clearing Diagnostics Cache...'
  },
  resetTaskbarToolbars: {
    actionId: 'reset-taskbar-toolbars',
    cmd: `Remove-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Streams\\Desktop" -Force -ErrorAction SilentlyContinue
Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Start-Process explorer.exe`,
    loadingKo: '작업표시줄 도구 모음 초기화 중...',
    loadingEn: 'Resetting Taskbar Toolbars...'
  },
  clearWMPCache: {
    actionId: 'clear-wmp-cache',
    cmd: `Remove-Item -Path "$env:localappdata\\Microsoft\\Media Player\\*" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '미디어 플레이어 캐시 삭제 중...',
    loadingEn: 'Clearing Media Player Cache...'
  },
  resetSearchApp: {
    actionId: 'reset-search-app',
    cmd: buildSafeResetAppxPs({
      patterns: ['MicrosoftWindows.Client.CBS*', 'Microsoft.Windows.Search*'],
      killProcesses: ['SearchHost', 'SearchUI'],
      postService: { name: 'WSearch', optional: true, startup: 'Automatic' },
      label: 'Windows Search App'
    }),
    loadingKo: 'Windows Search 앱 초기화 중...',
    loadingEn: 'Resetting Windows Search App...'
  },
  clearDeliveryOptCache: {
    actionId: 'clear-delivery-opt-cache',
    cmd: `$doSvc = Get-Service -Name DoSvc -ErrorAction SilentlyContinue
$wasRunning = ($doSvc -and $doSvc.Status -eq 'Running')
if ($wasRunning) { Stop-Service -Name DoSvc -Force -ErrorAction SilentlyContinue }
Remove-Item -Path "$env:windir\\SoftwareDistribution\\DeliveryOptimization\\*" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:ProgramData\\Microsoft\\Windows\\DeliveryOptimization\\Cache\\*" -Recurse -Force -ErrorAction SilentlyContinue
if ($wasRunning) { Start-Service -Name DoSvc -ErrorAction Stop }
Write-Output "Delivery Optimization cache cleared."`,
    loadingKo: '전송 최적화 캐시 삭제 중...',
    loadingEn: 'Clearing Delivery Optimization Cache...'
  },
  enableGameMode: {
    actionId: 'enable-game-mode',
    cmd: buildEnsureRegKeySetDwordPs([
      { path: 'HKCU:\\Software\\Microsoft\\GameBar', name: 'AutoGameModeEnabled', value: 1 }
    ]),
    loadingKo: '게임 모드 강제 활성화 중...',
    loadingEn: 'Enabling Game Mode...'
  },
  resetPhotosApp: {
    actionId: 'reset-photos-app',
    cmd: buildSafeResetAppxPs({
      patterns: ['Microsoft.Windows.Photos*'],
      killProcesses: ['PhotosApp', 'Microsoft.Photos'],
      label: 'Windows Photos App'
    }),
    loadingKo: '사진 앱 초기화 중...',
    loadingEn: 'Resetting Photos App...'
  },
  resetSnippingTool: {
    actionId: 'reset-snipping-tool',
    cmd: buildSafeResetAppxPs({
      patterns: ['Microsoft.ScreenSketch*'],
      killProcesses: ['SnippingTool', 'ScreenSketch'],
      label: 'Snipping Tool'
    }),
    loadingKo: '캡처 도구 초기화 중...',
    loadingEn: 'Resetting Snipping Tool...'
  },
  resetCalculator: {
    actionId: 'reset-calculator',
    cmd: buildSafeResetAppxPs({
      patterns: ['Microsoft.WindowsCalculator*'],
      killProcesses: ['CalculatorApp', 'Calculator'],
      label: 'Windows Calculator App'
    }),
    loadingKo: '계산기 앱 초기화 중...',
    loadingEn: 'Resetting Calculator App...'
  },
  resetStickyNotes: {
    actionId: 'reset-sticky-notes',
    cmd: buildSafeResetAppxPs({
      patterns: ['Microsoft.MicrosoftStickyNotes*'],
      killProcesses: ['Microsoft.Notes'],
      label: 'Microsoft Sticky Notes'
    }),
    loadingKo: '스티커 메모 초기화 중...',
    loadingEn: 'Resetting Sticky Notes...'
  },
  resetTerminal: {
    actionId: 'reset-terminal',
    cmd: `Remove-Item -Path "$env:localappdata\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalState\\settings.json" -Force -ErrorAction SilentlyContinue`,
    loadingKo: 'Windows Terminal 설정 초기화 중...',
    loadingEn: 'Resetting Windows Terminal...'
  },
  enableUltimatePerformance: {
    actionId: 'enable-ultimate-performance',
    cmd: `powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61
if ($LASTEXITCODE -ne 0) { throw "powercfg -duplicatescheme failed (exit $LASTEXITCODE)" }`,
    loadingKo: '최고의 성능 전원 옵션 활성화 중...',
    loadingEn: 'Enabling Ultimate Performance Plan...'
  },
  disableUsbSelectiveSuspend: {
    actionId: 'disable-usb-selective-suspend',
    cmd: `powercfg /setacvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 0
if ($LASTEXITCODE -ne 0) { throw "powercfg AC USB selective suspend failed (exit $LASTEXITCODE)" }
powercfg /setdcvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 0
powercfg /setactive SCHEME_CURRENT`,
    loadingKo: 'USB 선택적 절전 모드 끄는 중...',
    loadingEn: 'Disabling USB Selective Suspend...'
  },
  disablePcieLspm: {
    actionId: 'disable-pcie-lspm',
    cmd: `powercfg /setacvalueindex SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0
if ($LASTEXITCODE -ne 0) { throw "powercfg AC PCIe LSPM failed (exit $LASTEXITCODE)" }
powercfg /setdcvalueindex SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0
powercfg /setactive SCHEME_CURRENT`,
    loadingKo: 'PCIe 링크 상태 전원 관리 끄는 중...',
    loadingEn: 'Disabling PCIe Link State Power Management...'
  },
  generateBatteryReport: {
    actionId: 'generate-battery-report',
    cmd: `$sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2) } else { "C:" }
$reportPath = "$sysDrv\\battery-report.html"
powercfg /batteryreport /output $reportPath
if ($LASTEXITCODE -ne 0 -and -not (Test-Path $reportPath)) {
  $hasBat = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue
  if (-not $hasBat) { throw "No system battery detected (desktop PC); battery-report was not generated." }
  throw "powercfg /batteryreport failed (exit $LASTEXITCODE)"
}
if (Test-Path $reportPath) {
  Start-Process -FilePath $reportPath -ErrorAction SilentlyContinue
  Write-Output "Battery report generated: $reportPath"
}`,
    loadingKo: '배터리 보고서 생성 중...',
    loadingEn: 'Generating Battery Report...'
  },
  clearPagefileOnShutdown: {
    actionId: 'clear-pagefile-on-shutdown',
    cmd: buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management',
        name: 'ClearPageFileAtShutdown',
        value: 1
      }
    ]),
    loadingKo: '종료 시 Pagefile 초기화 설정 중...',
    loadingEn: 'Setting Clear Pagefile on Shutdown...'
  },
  rebuildPerfCounters: {
    actionId: 'rebuild-perf-counters',
    cmd: `${buildResolveSysExePs('lodctr.exe', 'lodctrExe')}
& $lodctrExe /R
if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 2) { throw "lodctr /R failed (exit $LASTEXITCODE)" }`,
    loadingKo: '성능 카운터 재구축 중...',
    loadingEn: 'Rebuilding Performance Counters...'
  },
  disableVbs: {
    actionId: 'disable-vbs',
    cmd: buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\System\\CurrentControlSet\\Control\\DeviceGuard',
        name: 'EnableVirtualizationBasedSecurity',
        value: 0
      }
    ]),
    loadingKo: 'VBS 비활성화 중...',
    loadingEn: 'Disabling VBS...'
  },
  disableWebSearch: {
    actionId: 'disable-web-search',
    cmd: buildEnsureRegKeySetDwordPs([
      {
        path: 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer',
        name: 'DisableSearchBoxSuggestions',
        value: 1
      }
    ]),
    loadingKo: '웹 검색 차단 중...',
    loadingEn: 'Disabling Web Search...'
  },
  resetSecPol: {
    actionId: 'reset-secpol',
    cmd: `$edId = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).EditionID
$isHomeEd = $edId -match '^(Core|Home)'
$uacKey = "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System"
$restoreUacReg = {
  if (-not (Test-Path $uacKey)) { New-Item -Path $uacKey -Force | Out-Null }
  Set-ItemProperty -Path $uacKey -Name "EnableLUA" -Value 1 -Type DWord -Force -ErrorAction Stop
  Set-ItemProperty -Path $uacKey -Name "ConsentPromptBehaviorAdmin" -Value 5 -Type DWord -Force -ErrorAction SilentlyContinue
  Set-ItemProperty -Path $uacKey -Name "PromptOnSecureDesktop" -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue
  Set-ItemProperty -Path $uacKey -Name "DisableTaskMgr" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
  Set-ItemProperty -Path $uacKey -Name "DisableRegistryTools" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
  $hkcuPol = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System"
  if (Test-Path $hkcuPol) {
    Remove-ItemProperty -Path $hkcuPol -Name "DisableTaskMgr" -Force -ErrorAction SilentlyContinue
    Remove-ItemProperty -Path $hkcuPol -Name "DisableRegistryTools" -Force -ErrorAction SilentlyContinue
  }
  $lsaKey = "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Lsa"
  if (Test-Path $lsaKey) {
    Set-ItemProperty -Path $lsaKey -Name "LimitBlankPasswordUse" -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue
    Set-ItemProperty -Path $lsaKey -Name "EveryoneIncludesAnonymous" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
  }
}
$secCfg = Join-Path $env:windir "inf\\defltbase.inf"
$secExe = @((Join-Path $env:SystemRoot "Sysnative\\secedit.exe"), (Join-Path $env:SystemRoot "System32\\secedit.exe")) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $secExe) { $secExe = (Get-Command secedit.exe -ErrorAction SilentlyContinue).Source }
if ($isHomeEd -or -not $secExe -or -not (Test-Path $secCfg)) {
  & $restoreUacReg
  Write-Output "[HOME_REG_FALLBACK] Windows Home fallback applied: UAC/LSA/policy registry defaults (EnableLUA=1) restored directly."
} else {
  $secDb = Join-Path $env:TEMP "ahbi_defltbase.sdb"
  & $secExe /configure /cfg $secCfg /db $secDb /verbose
  $secExit = $LASTEXITCODE
  Remove-Item -Path $secDb -Force -ErrorAction SilentlyContinue
  if ($secExit -ne 0) {
    & $restoreUacReg
    Write-Output "[HOME_REG_FALLBACK] secedit returned code $secExit; applied direct UAC/LSA registry restoration (EnableLUA=1)."
  } else {
    & $restoreUacReg
    Write-Output "Security Policy reset completed and UAC verified (EnableLUA=1)."
  }
}`,
    loadingKo: '보안 정책 초기화 중...',
    loadingEn: 'Resetting Security Policy...'
  },
  disableBackgroundApps: {
    actionId: 'disable-background-apps',
    cmd: `New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications" -Force -ErrorAction SilentlyContinue
Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications" -Name "GlobalUserDisabled" -Value 1 -Type DWord -Force
New-Item -Path "HKLM:\\Software\\Policies\\Microsoft\\Windows\\AppPrivacy" -Force -ErrorAction SilentlyContinue
Set-ItemProperty -Path "HKLM:\\Software\\Policies\\Microsoft\\Windows\\AppPrivacy" -Name "LetAppsRunInBackground" -Value 2 -Type DWord -Force`,
    loadingKo: '백그라운드 앱 차단 중...',
    loadingEn: 'Disabling Background Apps...'
  },
  disableTelemetry: {
    actionId: 'disable-telemetry',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection',
        name: 'AllowTelemetry',
        value: 0
      }
    ])}
Stop-Service -Name DiagTrack -Force -ErrorAction SilentlyContinue
Set-Service -Name DiagTrack -StartupType Disabled -ErrorAction SilentlyContinue
Stop-Service -Name dmwappushservice -Force -ErrorAction SilentlyContinue
Set-Service -Name dmwappushservice -StartupType Disabled -ErrorAction SilentlyContinue`,
    loadingKo: '윈도우 원격 분석 차단 중...',
    loadingEn: 'Blocking Windows Telemetry...'
  },
  enableVerboseStatus: {
    actionId: 'enable-verbose-status',
    cmd: buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
        name: 'verbosestatus',
        value: 1
      }
    ]),
    loadingKo: '상세 상태 표시 설정 중...',
    loadingEn: 'Enabling Verbose Status...'
  },
  disableUac: {
    actionId: 'disable-uac',
    cmd: buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
        name: 'EnableLUA',
        value: 0
      },
      {
        path: 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
        name: 'ConsentPromptBehaviorAdmin',
        value: 0
      }
    ]),
    loadingKo: 'UAC 비활성화 중...',
    loadingEn: 'Disabling UAC...'
  },
  takeOwnership: {
    actionId: 'take-ownership',
    cmd: `$path = "HKLM:\\SOFTWARE\\Classes\\*\\shell\\runas"
New-Item -Path $path -Force | Out-Null
Set-ItemProperty -Path $path -Name "(default)" -Value "Take Ownership"
Set-ItemProperty -Path $path -Name "NoWorkingDirectory" -Value ""
Set-ItemProperty -Path $path -Name "Position" -Value "middle"
$cmdPath = "$path\\command"
New-Item -Path $cmdPath -Force | Out-Null
Set-ItemProperty -Path $cmdPath -Name "(default)" -Value 'cmd.exe /c takeown /f "%1" && icacls "%1" /grant "*S-1-5-32-544:F" /c /l & pause'
Set-ItemProperty -Path "$path" -Name "IsolatedCommand" -Value 'cmd.exe /c takeown /f "%1" && icacls "%1" /grant "*S-1-5-32-544:F" /c /l & pause'

$pathDir = "HKLM:\\SOFTWARE\\Classes\\Directory\\shell\\runas"
New-Item -Path $pathDir -Force | Out-Null
Set-ItemProperty -Path $pathDir -Name "(default)" -Value "Take Ownership"
Set-ItemProperty -Path $pathDir -Name "NoWorkingDirectory" -Value ""
Set-ItemProperty -Path $pathDir -Name "Position" -Value "middle"
$cmdDir = "$pathDir\\command"
New-Item -Path $cmdDir -Force | Out-Null
Set-ItemProperty -Path $cmdDir -Name "(default)" -Value 'cmd.exe /c takeown /f "%1" /r /d y && icacls "%1" /grant "*S-1-5-32-544:F" /t /c /l /q & pause'
Set-ItemProperty -Path "$pathDir" -Name "IsolatedCommand" -Value 'cmd.exe /c takeown /f "%1" /r /d y && icacls "%1" /grant "*S-1-5-32-544:F" /t /c /l /q & pause'`,
    loadingKo: '소유권 가져오기 메뉴 추가 중...',
    loadingEn: 'Adding Take Ownership Menu...'
  },
  removeTakeOwnership: {
    actionId: 'remove-take-ownership',
    cmd: `Remove-Item -Path "HKLM:\\SOFTWARE\\Classes\\*\\shell\\runas" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "HKLM:\\SOFTWARE\\Classes\\Directory\\shell\\runas" -Recurse -Force -ErrorAction SilentlyContinue`,
    loadingKo: '소유권 가져오기 메뉴 제거 중...',
    loadingEn: 'Removing Take Ownership Menu...'
  },
  createRestorePoint: {
    actionId: 'create-restore-point',
    cmd: `if ((Test-Path "X:\\Windows\\System32\\winpe.bmp") -or (Test-Path "HKLM:\\System\\CurrentControlSet\\Control\\MiniNT")) { throw "WinPE offline environment does not support live System Restore checkpoints." }
$sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2) } else { "C:" }
try { Enable-ComputerRestore -Drive "$sysDrv\\" -ErrorAction SilentlyContinue } catch {}
Checkpoint-Computer -Description "AhBiYoutHelper_Manual_$(Get-Date -Format 'yyyyMMdd_HHmm')" -RestorePointType "MODIFY_SETTINGS" -ErrorAction Stop`,
    loadingKo: '복원 지점 생성 중...',
    loadingEn: 'Creating Restore Point...'
  },
  netReset: {
    actionId: 'net-reset',
    cmd: `netsh winsock reset
if ($LASTEXITCODE -ne 0) { throw "netsh winsock reset failed (exit $LASTEXITCODE)" }
netsh int ip reset
ipconfig /release
ipconfig /renew
ipconfig /flushdns`,
    loadingKo: '네트워크 스택 초기화 중...',
    loadingEn: 'Resetting Network Stack...'
  },
  masterRepair: {
    actionId: 'master-repair',
    cmd: `${buildHardenedDismScript()}\n${buildHardenedSfcScript()}`,
    loadingKo: '마스터 시스템 복구 중...',
    loadingEn: 'Running Master System Repair...'
  },
  ultimatePower: {
    actionId: 'ultimate-power',
    cmd: `powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61
if ($LASTEXITCODE -ne 0) { throw "powercfg -duplicatescheme failed (exit $LASTEXITCODE)" }`,
    loadingKo: '최고의 성능 전원 옵션 추가 중...',
    loadingEn: 'Enabling Ultimate Performance...'
  },
  wifiExport: {
    actionId: 'wifi-export',
    cmd: `$destDir = Join-Path ([Environment]::GetFolderPath("Desktop")) "WiFi_Backups"
if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
$wlOut = (netsh wlan export profile folder="$destDir" key=clear 2>&1 | Out-String).Trim()
if ($LASTEXITCODE -ne 0) { throw "netsh wlan export failed (exit $LASTEXITCODE): $wlOut" }
Write-Output "Wi-Fi profiles exported to: $destDir"`,
    loadingKo: 'WiFi 프로필 바탕화면에 내보내는 중...',
    loadingEn: 'Exporting WiFi Profiles to Desktop...'
  },
  driverUpdate: {
    actionId: 'driver-update',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate',
        name: 'ExcludeWUDriversInQualityUpdate',
        value: 1
      }
    ])}
Write-Output "Windows Update automatic driver updates blocked (ExcludeWUDriversInQualityUpdate=1)."`,
    loadingKo: 'Windows Update 자동 드라이버 차단 정책 적용 중...',
    loadingEn: 'Blocking Automatic Driver Updates via Policy...'
  },
  pauseUpdate: {
    actionId: 'pause-update',
    cmd: `$targetDate = (Get-Date).AddDays(35).ToString("yyyy-MM-ddTHH:mm:ssZ")
$currentDate = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssZ")
if (!(Test-Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings")) {
  New-Item -Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Force | Out-Null
}
Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Name "PauseFeatureUpdatesStartTime" -Value $currentDate -Force -ErrorAction Stop
Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Name "PauseQualityUpdatesStartTime" -Value $currentDate -Force -ErrorAction Stop
Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Name "PauseUpdatesExpiryTime" -Value $targetDate -Force -ErrorAction Stop
Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Name "PauseFeatureUpdatesEndTime" -Value $targetDate -Force -ErrorAction Stop
Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Name "PauseQualityUpdatesEndTime" -Value $targetDate -Force -ErrorAction Stop
Write-Output "Windows Update paused for 35 days until $targetDate"`,
    loadingKo: '업데이트 35일간 일시 중지 설정 중...',
    loadingEn: 'Pausing Windows Updates for 35 Days...'
  },
  deliveryOptimization: {
    actionId: 'delivery-optimization',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization',
        name: 'DODownloadMode',
        value: 0
      }
    ])}
Stop-Service -Name DoSvc -Force -ErrorAction SilentlyContinue
Set-Service -Name DoSvc -StartupType Manual -ErrorAction SilentlyContinue
Write-Output "Delivery Optimization P2P sharing disabled (DODownloadMode=0)."`,
    loadingKo: '배달 최적화 비활성화 중...',
    loadingEn: 'Disabling Delivery Optimization...'
  },
  updateReset: {
    actionId: 'update-reset',
    cmd: `$ts = Get-Date -Format 'yyyyMMdd_HHmmss'
foreach ($svc in @('wuauserv','bits','cryptsvc','msiserver')) { Stop-Service -Name $svc -Force -ErrorAction SilentlyContinue }
if (Test-Path "$env:windir\\SoftwareDistribution") {
  try { Rename-Item -Path "$env:windir\\SoftwareDistribution" -NewName "SoftwareDistribution.old_$ts" -Force -ErrorAction Stop }
  catch { Remove-Item -Path "$env:windir\\SoftwareDistribution\\*" -Recurse -Force -ErrorAction SilentlyContinue }
}
if (Test-Path "$env:windir\\System32\\catroot2") {
  try { Rename-Item -Path "$env:windir\\System32\\catroot2" -NewName "catroot2.old_$ts" -Force -ErrorAction Stop }
  catch { Remove-Item -Path "$env:windir\\System32\\catroot2\\*" -Recurse -Force -ErrorAction SilentlyContinue }
}
${buildSafeRestartServicesPs([
      { name: 'cryptsvc', startup: 'Automatic' },
      { name: 'bits', startup: 'Manual', optional: true },
      { name: 'wuauserv', startup: 'Manual' }
    ])}
Write-Output "Windows Update and cache reset completed."`,
    loadingKo: '윈도우 업데이트 및 캐시 완전 초기화 중...',
    loadingEn: 'Completely Resetting Windows Update & Cache...'
  },
  darkMode: {
    actionId: 'dark-mode',
    cmd: buildEnsureRegKeySetDwordPs([
      {
        path: 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize',
        name: 'AppsUseLightTheme',
        value: 0
      },
      {
        path: 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize',
        name: 'SystemUsesLightTheme',
        value: 0
      }
    ]),
    loadingKo: '시스템 다크 모드 적용 중...',
    loadingEn: 'Applying Dark Mode...'
  },
  classicMenu: {
    actionId: 'classic-menu',
    cmd: `New-Item -Path "HKCU:\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32" -Force | Out-Null
Set-ItemProperty -Path "HKCU:\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32" -Name "(default)" -Value "" -Force
Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500
Start-Process explorer.exe`,
    loadingKo: '윈도우 11 클래식 우클릭 메뉴 적용 중...',
    loadingEn: 'Applying Windows 11 Classic Context Menu...'
  },
  tcpPing: {
    actionId: 'tcp-ping',
    cmd: `$ifRoot = "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces"
$keys = @(Get-ChildItem $ifRoot -ErrorAction Stop)
if ($keys.Count -eq 0) { throw "No TCP/IP interface keys found." }
$applied = 0
foreach ($k in $keys) {
  Set-ItemProperty -Path $k.PSPath -Name "TcpAckFrequency" -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue
  Set-ItemProperty -Path $k.PSPath -Name "TCPNoDelay" -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue
  $applied++
}
Write-Output ("TCP Nagle optimization (TcpAckFrequency=1, TCPNoDelay=1) applied to " + $applied + " interface(s).")`,
    loadingKo: 'TCP Nagle 지연 최적화 적용 중...',
    loadingEn: 'Applying TCP Ping Optimization (Nagle Off)...'
  },
  winPurify: {
    actionId: 'win-purify',
    cmd: `$targets = @(
  "$env:TEMP",
  "$env:windir\\Temp",
  "$env:windir\\Prefetch",
  "$env:ProgramData\\Microsoft\\Windows\\WER\\ReportArchive",
  "$env:ProgramData\\Microsoft\\Windows\\WER\\ReportQueue",
  "$env:ProgramData\\Microsoft\\Windows\\DeliveryOptimization\\Cache",
  "$env:localappdata\\D3DSCache",
  "$env:localappdata\\CrashDumps",
  "$env:windir\\Logs\\WindowsUpdate"
)
$beforeBytes = 0L
$afterBytes = 0L
foreach ($tp in $targets) {
  if (Test-Path $tp) {
    $szBefore = (Get-ChildItem -Path $tp -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    if ($szBefore) { $beforeBytes += [int64]$szBefore }
    Remove-Item -Path "$tp\\*" -Recurse -Force -ErrorAction SilentlyContinue
    $szAfter = (Get-ChildItem -Path $tp -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    if ($szAfter) { $afterBytes += [int64]$szAfter }
  }
}
try { Clear-RecycleBin -Force -ErrorAction SilentlyContinue } catch {}
$freedMb = [math]::Round([math]::Max(0, $beforeBytes - $afterBytes) / 1MB, 2)
Write-Output ("WinPurify deep cleanup completed (" + $freedMb + " MB freed across temp, logs, shader, WER & DO caches).")`,
    loadingKo: 'WinPurify 시스템 정밀 용량 확보 중...',
    loadingEn: 'Running WinPurify Deep Space Cleanup...'
  },
  uwpPurge: {
    actionId: 'uwp-purge',
    cmd: `if (-not $env:LOCALAPPDATA) { throw "LOCALAPPDATA environment variable is unavailable." }
$pkgRoot = Join-Path $env:LOCALAPPDATA "Packages"
if (-not (Test-Path $pkgRoot)) { throw "UWP Packages folder was not found at $pkgRoot." }
$pkgDirs = @(Get-ChildItem -Path $pkgRoot -Directory -ErrorAction Stop)
$cleared = 0
$beforeBytes = 0L
$afterBytes = 0L
foreach ($pd in $pkgDirs) {
  foreach ($sub in @('LocalCache', 'TempState', 'AC\\Temp')) {
    $tp = Join-Path $pd.FullName $sub
    if (Test-Path $tp) {
      $b = (Get-ChildItem -Path $tp -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
      if ($b) { $beforeBytes += [int64]$b }
      Remove-Item -Path "$tp\\*" -Recurse -Force -ErrorAction SilentlyContinue
      $a = (Get-ChildItem -Path $tp -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
      if ($a) { $afterBytes += [int64]$a }
      $cleared++
    }
  }
}
$freedMb = [math]::Round([math]::Max(0, $beforeBytes - $afterBytes) / 1MB, 2)
Write-Output ("UWP app cache purge finished across " + $pkgDirs.Count + " packages (" + $cleared + " cache locations, " + $freedMb + " MB freed).")`,
    loadingKo: 'UWP 앱 캐시 및 임시 데이터 정리 중...',
    loadingEn: 'Purging UWP App Caches...'
  },
  appRepair: {
    actionId: 'app-repair',
    cmd: `$corePatterns = @('*WindowsStore*','*WindowsCalculator*','*Windows.Photos*','*ScreenSketch*','*SecHealthUI*','*WindowsNotepad*','*Paint*','*XboxGamingOverlay*')
$manifests = New-Object System.Collections.Generic.List[string]
foreach ($pat in $corePatterns) {
  $pkgs = @(Get-AppxPackage -Name $pat -ErrorAction SilentlyContinue)
  if ($pkgs.Count -eq 0) { $pkgs = @(Get-AppxPackage -AllUsers -Name $pat -ErrorAction SilentlyContinue) }
  foreach ($p in $pkgs) {
    if ($p.InstallLocation) {
      $m = Join-Path $p.InstallLocation "AppxManifest.xml"
      if ((Test-Path $m) -and -not $manifests.Contains($m)) { $manifests.Add($m) }
    }
  }
}
if ($manifests.Count -eq 0) { throw "No built-in Windows app manifests were found to repair." }
$repaired = 0
foreach ($m in $manifests) {
  try {
    Add-AppxPackage -DisableDevelopmentMode -Register $m -ErrorAction Stop
    $repaired++
  } catch {}
}
if ($repaired -eq 0) { throw "Failed to re-register any inbox Windows app manifests." }
Write-Output ("Repaired and re-registered " + $repaired + "/" + $manifests.Count + " core Windows app manifests.")`,
    loadingKo: '기본 앱 매니페스트 재등록 복구 중...',
    loadingEn: 'Repairing Default Windows App Manifests...'
  },
  sfc: {
    actionId: 'sfc',
    cmd: buildHardenedSfcScript(),
    loadingKo: 'SFC 시스템 파일 무결성 검사 중...',
    loadingEn: 'Running SFC System File Scan...'
  },
  dism: {
    actionId: 'dism',
    cmd: buildHardenedDismScript(),
    loadingKo: 'DISM 이미지 복구 중...',
    loadingEn: 'Running DISM Component Restore...'
  },
  gpedit: {
    actionId: 'gpedit',
    cmd: `$edId = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).EditionID
$isHomeEd = $edId -match '^(Core|Home)'
$applyGpeditRegFallback = {
  $roots = @(
    "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows",
    "HKCU:\\Software\\Policies\\Microsoft\\Windows",
    "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System"
  )
  foreach ($rk in $roots) {
    if (-not (Test-Path $rk)) { New-Item -Path $rk -Force -ErrorAction SilentlyContinue | Out-Null }
  }
  $uacKey = "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System"
  if ($null -eq (Get-ItemProperty -Path $uacKey -Name "EnableLUA" -ErrorAction SilentlyContinue).EnableLUA) {
    Set-ItemProperty -Path $uacKey -Name "EnableLUA" -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue
  }
  Write-Output "[HOME_REG_FALLBACK] gpedit.msc package missing on Windows Home ($edId); verified direct policy registry roots (HKLM/HKCU Policies\\Microsoft\\Windows) as bypass."
}
$gpeditMsc = @((Join-Path $env:SystemRoot "Sysnative\\gpedit.msc"), (Join-Path $env:SystemRoot "System32\\gpedit.msc")) | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($gpeditMsc) {
  Write-Output "Local Group Policy Editor (gpedit.msc) is already available at $gpeditMsc."
  return
}
$packages = @(Get-ChildItem "$env:SystemRoot\\servicing\\Packages\\Microsoft-Windows-GroupPolicy-ClientExtensions-Package~3*.mum", "$env:SystemRoot\\servicing\\Packages\\Microsoft-Windows-GroupPolicy-ClientTools-Package~3*.mum" -ErrorAction SilentlyContinue)
if ($packages.Count -eq 0) {
  if ($isHomeEd) {
    & $applyGpeditRegFallback
    return
  }
  throw "Local Group Policy (.mum) packages were not found in this Windows servicing store. Some Windows Home images omit these packages."
}
$dismExe = @((Join-Path $env:SystemRoot "Sysnative\\dism.exe"), (Join-Path $env:SystemRoot "System32\\dism.exe")) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $dismExe) { $dismExe = (Get-Command "dism.exe" -ErrorAction SilentlyContinue).Source }
if (-not $dismExe) {
  if ($isHomeEd) {
    & $applyGpeditRegFallback
    return
  }
  throw "dism.exe was not found to install gpedit.msc packages."
}
foreach ($pkg in $packages) {
  & $dismExe /online /norestart /add-package:"$($pkg.FullName)"
  if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 3010) {
    if ($isHomeEd) {
      & $applyGpeditRegFallback
      return
    }
    throw "DISM failed adding $($pkg.Name) (exit code $LASTEXITCODE)."
  }
}
Write-Output ("Group Policy Editor packages installed (" + $packages.Count + ").")`,
    loadingKo: '로컬 그룹 정책 편집기(gpedit.msc) 설치/레지스트리 우회 중...',
    loadingEn: 'Installing gpedit.msc / Applying Registry Bypass...'
  },
  advancedSharing: {
    actionId: 'advanced-sharing',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced',
        name: 'SharingWizardOn',
        value: 0
      }
    ])}
Get-NetFirewallRule -Group '@FirewallAPI.dll,-28502' -ErrorAction SilentlyContinue | Enable-NetFirewallRule -ErrorAction SilentlyContinue
netsh advfirewall firewall set rule group="@FirewallAPI.dll,-28502" new enable=Yes 2>&1 | Out-Null
Write-Output "Classic Advanced Sharing (SharingWizardOn=0) and File & Printer Sharing firewall rules enabled."`,
    loadingKo: '고급 공유 설정 및 방화벽 허용 중...',
    loadingEn: 'Enabling Advanced Sharing & Firewall Rules...'
  },
  pathProtection: {
    actionId: 'path-protection',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters',
        name: 'NoPathDisclosure',
        value: 1
      }
    ])}
Write-Output "SMB share path disclosure protection enabled (NoPathDisclosure=1)."`,
    loadingKo: '공유 경로 노출 보호(NoPathDisclosure) 설정 중...',
    loadingEn: 'Enabling Share Path Disclosure Protection...'
  },
  passwordSharing: {
    actionId: 'password-sharing',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Lsa',
        name: 'everyoneincludesanonymous',
        value: 0
      },
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Lsa',
        name: 'limitblankpassworduse',
        value: 1
      }
    ])}
Write-Output "Password protected sharing configured."`,
    loadingKo: '암호 보호 공유 제어 중...',
    loadingEn: 'Configuring Password Protected Sharing...'
  },
  repairServices: {
    actionId: 'repair-services',
    cmd: `$repaired = @()
foreach ($svcName in @('wuauserv','LanmanServer','LanmanWorkstation')) {
  $svc = Get-Service -Name $svcName -ErrorAction SilentlyContinue
  if (-not $svc) { continue }
  if ($svc.StartType -eq 'Disabled') {
    $targetStartup = if ($svcName -eq 'wuauserv') { 'Manual' } else { 'Automatic' }
    Set-Service -Name $svcName -StartupType $targetStartup -ErrorAction Stop
  }
  if ($svc.Status -ne 'Running') {
    Start-Service -Name $svcName -ErrorAction Stop
    $repaired += $svcName
  }
}
Write-Output ("Core services verified/started: " + $(if ($repaired.Count -gt 0) { $repaired -join ', ' } else { 'all already running' }))`,
    loadingKo: '필수 서비스 재정비 중...',
    loadingEn: 'Repairing Core System Services...'
  },
  accountPreset: {
    actionId: 'account-preset',
    cmd: `$acctName = "Guest_Share"
$acctPass = "1234"
$existing = Get-LocalUser -Name $acctName -ErrorAction SilentlyContinue
$secPass = ConvertTo-SecureString $acctPass -AsPlainText -Force
if (-not $existing) {
  try {
    New-LocalUser -Name $acctName -Password $secPass -Description "AhBi_BaroFix Share Preset" -PasswordNeverExpires -ErrorAction Stop | Out-Null
  } catch {
    net user $acctName $acctPass /add
    if ($LASTEXITCODE -ne 0) { throw "Failed to create Guest_Share user (exit $LASTEXITCODE)" }
  }
} else {
  try {
    Set-LocalUser -Name $acctName -Password $secPass -PasswordNeverExpires $true -ErrorAction Stop
    Enable-LocalUser -Name $acctName -ErrorAction SilentlyContinue
  } catch {
    net user $acctName $acctPass /active:yes
    if ($LASTEXITCODE -ne 0) { throw "Failed to update Guest_Share user (exit $LASTEXITCODE)" }
  }
}
try {
  $usersGrp = ([System.Security.Principal.SecurityIdentifier]"S-1-5-32-545").Translate([System.Security.Principal.NTAccount]).Value.Split('\\')[-1]
  Add-LocalGroupMember -Group $usersGrp -Member $acctName -ErrorAction SilentlyContinue
} catch {}
Write-Output "Guest_Share account ready in Users group."`,
    loadingKo: '공유 전용 Guest_Share 계정 생성 중...',
    loadingEn: 'Creating Guest_Share Preset Account...'
  },
  logonFix: {
    actionId: 'logon-fix',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanWorkstation\\Parameters',
        name: 'AllowInsecureGuestAuth',
        value: 1
      }
    ])}
${buildSafeRestartServicesPs([{ name: 'VaultSvc', optional: true, startup: 'Manual' }])}
cmd.exe /c "net use * /delete /y >nul 2>&1"
Write-Output "Logon guest SMB auth enabled and stale network sessions cleared."`,
    loadingKo: '안전하지 않은 게스트 로그온 수정 중...',
    loadingEn: 'Enabling Insecure Guest Logon...'
  },
  msaClean: {
    actionId: 'msa-clean',
    cmd: `if ($env:LOCALAPPDATA) {
  Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\TokenBroker\\Cache\\*" -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\IdentityCache\\*" -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Output "MSA TokenBroker & Identity cache cleaned."`,
    loadingKo: 'MSA 계정 인증 토큰 캐시 정리 중...',
    loadingEn: 'Cleaning MSA Authentication Cache...'
  },
  adminAccount: {
    actionId: 'admin-account',
    cmd: `$adminUser = Get-LocalUser -ErrorAction SilentlyContinue | Where-Object { $_.SID.Value -match '-500$' } | Select-Object -First 1
$adminName = if ($adminUser) { $adminUser.Name } else { "Administrator" }
if ($adminUser) {
  Enable-LocalUser -Name $adminName -ErrorAction Stop
} else {
  net user "$adminName" /active:yes
  if ($LASTEXITCODE -ne 0) { throw "Failed to activate $adminName account (exit $LASTEXITCODE)" }
}
Write-Output "Built-in administrator account ($adminName) activated."`,
    loadingKo: '기본 관리자 계정 활성화 중...',
    loadingEn: 'Activating Administrator Account...'
  },
  energyRec: {
    actionId: 'energy-rec',
    cmd: `try {
  Start-Process "ms-settings:energyrecommendations" -ErrorAction Stop
  Write-Output "Opened Windows Energy Recommendations settings."
} catch {
  Start-Process "ms-settings:powersleep" -ErrorAction Stop
  Write-Output "Opened Windows Power & Sleep settings (Win10 fallback)."
}`,
    loadingKo: '에너지 효율 권장 사항 설정 여는 중...',
    loadingEn: 'Opening Energy Recommendations Settings...'
  },
  godMode: {
    actionId: 'god-mode',
    cmd: `$path = Join-Path ([Environment]::GetFolderPath("Desktop")) "GodMode.{ED7BA470-8E54-465E-825C-99712043E01C}"
if (!(Test-Path $path)) { New-Item -ItemType Directory -Path $path -Force }`,
    loadingKo: '바탕화면에 갓모드 생성 중...',
    loadingEn: 'Creating GodMode on Desktop...'
  },
  smartAppControl: {
    actionId: 'smart-app-control',
    cmd: `$ciKey = "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\CI\\Policy"
if (-not (Test-Path $ciKey)) { New-Item -Path $ciKey -Force -ErrorAction Stop | Out-Null }
$curSac = (Get-ItemProperty -Path $ciKey -Name "VerifiedAndReputablePolicyState" -ErrorAction SilentlyContinue).VerifiedAndReputablePolicyState
if ($curSac -eq 0) {
  throw "Smart App Control is currently Off (0); Windows blocks re-enabling VerifiedAndReputablePolicyState=1 without an OS reset."
}
try {
  Set-ItemProperty -Path $ciKey -Name "VerifiedAndReputablePolicyState" -Value 1 -Type DWord -Force -ErrorAction Stop
  Write-Output "Smart App Control policy enabled (VerifiedAndReputablePolicyState=1)."
} catch {
  Set-ItemProperty -Path $ciKey -Name "VerifiedAndReputablePolicyState" -Value 2 -Type DWord -Force -ErrorAction Stop
  Write-Output "Smart App Control set to Evaluation mode (VerifiedAndReputablePolicyState=2)."
}`,
    loadingKo: '스마트 앱 컨트롤 정책 설정 중...',
    loadingEn: 'Configuring Smart App Control Policy...'
  },
  notificationsGlobal: {
    actionId: 'notifications-global',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\PushNotifications',
        name: 'ToastEnabled',
        value: 1
      },
      {
        path: 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\CurrentVersion\\PushNotifications',
        name: 'NoToastApplicationNotification',
        value: 0,
        optional: true
      }
    ])}
Write-Output "Global toast notifications enabled."`,
    loadingKo: '전역 알림 활성화 설정 중...',
    loadingEn: 'Enabling Global Toast Notifications...'
  },
  hiddenNotificationTray: {
    actionId: 'hidden-notification-tray',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer',
        name: 'EnableAutoTray',
        value: 0
      }
    ])}
Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500
Start-Process explorer.exe
Write-Output "All notification tray icons set to always visible."`,
    loadingKo: '숨겨진 트레이 아이콘 항상 표시 설정 중...',
    loadingEn: 'Setting All Tray Icons Always Visible...'
  },
  lockScreenNotifications: {
    actionId: 'lock-screen-notifications',
    cmd: `if (!(Test-Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings")) {
  New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings" -Force | Out-Null
}
Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings" -Name "NOC_GLOBAL_SETTING_ALLOW_TOASTS_ABOVE_LOCK" -Value 1 -Force -ErrorAction SilentlyContinue
Write-Host "Lock screen notifications configured."`,
    loadingKo: '잠금 화면 알림 표시 허용 중...',
    loadingEn: 'Configuring Lock Screen Notifications...'
  },
  notificationSound: {
    actionId: 'notification-sound',
    cmd: `if (!(Test-Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings")) {
  New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings" -Force | Out-Null
}
Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings" -Name "NOC_GLOBAL_SETTING_ALLOW_CRITICAL_TOASTS_WITH_SOUND" -Value 1 -Force -ErrorAction SilentlyContinue
Write-Host "Notification sound enabled."`,
    loadingKo: '알림 사운드 재생 활성화 중...',
    loadingEn: 'Enabling Notification Sound...'
  },
  windowsTipNotifications: {
    actionId: 'windows-tip-notifications',
    cmd: `if (!(Test-Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager")) {
  New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager" -Force | Out-Null
}
Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager" -Name "SubscribedContent-338389Enabled" -Value 0 -Force -ErrorAction SilentlyContinue
Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager" -Name "SoftLandingEnabled" -Value 0 -Force -ErrorAction SilentlyContinue
Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager" -Name "SubscribedContent-310093Enabled" -Value 0 -Force -ErrorAction SilentlyContinue
Write-Host "Windows tips and promotional notifications blocked."`,
    loadingKo: '윈도우 팁 및 맞춤 프로모션 알림 차단 중...',
    loadingEn: 'Blocking Windows Tips & Promotional Notifications...'
  },
  actionCenter: {
    actionId: 'action-center',
    cmd: `if (!(Test-Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer")) {
  New-Item -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer" -Force | Out-Null
}
Set-ItemProperty -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer" -Name "DisableNotificationCenter" -Value 0 -Force -ErrorAction SilentlyContinue
Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500
Start-Process explorer.exe
Write-Host "Action Center enabled."`,
    loadingKo: '알림 센터 UI 활성화 중...',
    loadingEn: 'Enabling Action Center UI...'
  },
  focusAssist: {
    actionId: 'focus-assist',
    cmd: `$path = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings"
if (!(Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
Set-ItemProperty -Path $path -Name "NOC_GLOBAL_SETTING_ALLOW_NOTIFICATION_IN_FOCUS_ASSIST" -Value 1 -Force -ErrorAction SilentlyContinue
Write-Host "Focus Assist policy configured."`,
    loadingKo: '방해 금지 모드(집중 지원) 제어 중...',
    loadingEn: 'Configuring Focus Assist...'
  },
  guestAccount: {
    actionId: 'guest-account',
    cmd: `$guestUser = Get-LocalUser -ErrorAction SilentlyContinue | Where-Object { $_.SID.Value -match '-501$' } | Select-Object -First 1
$guestName = if ($guestUser) { $guestUser.Name } else { "Guest" }
if ($guestUser) {
  Enable-LocalUser -Name $guestName -ErrorAction Stop
} else {
  net user "$guestName" /active:yes
  if ($LASTEXITCODE -ne 0) { throw "Failed to enable $guestName account (exit $LASTEXITCODE)" }
}
Write-Output "Built-in Guest account ($guestName) enabled."`,
    loadingKo: '게스트 계정 활성화 중...',
    loadingEn: 'Enabling Guest Account...'
  },
  pingIpScan: {
    actionId: 'ping-ip-scan',
    cmd: `$targets = New-Object System.Collections.Generic.List[string]
$gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object RouteMetric | Select-Object -First 1).NextHop
if ($gw -and $gw -ne '0.0.0.0') { $targets.Add($gw) }
foreach ($n in @(Get-NetNeighbor -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.State -in @('Reachable','Stale','Permanent') -and $_.IPAddress -notmatch '^(127\\.|169\\.254\\.|224\\.|239\\.|255\\.)' })) {
  if (-not $targets.Contains($n.IPAddress)) { $targets.Add($n.IPAddress) }
}
if ($targets.Count -eq 0) {
  arp -a | ForEach-Object { if ($_ -match '(\\d+\\.\\d+\\.\\d+\\.\\d+)\\s+([0-9a-f-]+)\\s+(dynamic|static|동적|정적)') { if (-not $targets.Contains($matches[1]) -and $matches[1] -notmatch '^(224\\.|239\\.|255\\.)') { $targets.Add($matches[1]) } } }
}
$probeList = @($targets | Select-Object -First 12)
if ($probeList.Count -eq 0) { throw "No active IPv4 LAN hosts detected." }
foreach ($ip in $probeList) {
  $pingOk = Test-Connection -ComputerName $ip -Count 1 -Quiet -ErrorAction SilentlyContinue
  $smbOk = $false
  try {
    $tc = New-Object System.Net.Sockets.TcpClient
    $ar = $tc.BeginConnect($ip, 445, $null, $null)
    if ($ar.AsyncWaitHandle.WaitOne(250, $false)) { $tc.EndConnect($ar); $smbOk = $tc.Connected }
    $tc.Close()
  } catch {}
  Write-Output ("$ip | Ping=" + $(if ($pingOk) { "OK" } else { "NO" }) + " | SMB(445)=" + $(if ($smbOk) { "OPEN" } else { "CLOSED" }))
}`,
    loadingKo: '로컬 IP Ping 및 SMB(445) 포트 스캔 중...',
    loadingEn: 'Scanning LAN IPs (Ping & SMB Port 445)...'
  },
  disableFirstLogonAnimation: {
    actionId: 'disable-first-logon-animation',
    cmd: buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
        name: 'EnableFirstLogonAnimation',
        value: 0
      }
    ]),
    loadingKo: '최초 로그인 애니메이션 비활성화 중...',
    loadingEn: 'Disabling First Logon Animation...'
  },
  captureWim: {
    actionId: 'capture-wim',
    cmd: `$vols = @(Get-Volume -ErrorAction SilentlyContinue | Where-Object { $_.DriveLetter })
if ($vols.Count -eq 0) {
  $vols = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" -ErrorAction Stop | ForEach-Object {
    [PSCustomObject]@{ DriveLetter = ($_.DeviceID -replace ':',''); FileSystemLabel = $_.VolumeName; FileSystem = $_.FileSystem; SizeRemaining = $_.FreeSpace; Size = $_.Size }
  })
}
if ($vols.Count -eq 0) { throw "No mounted volume drive letters detected." }
$vols | Select-Object DriveLetter, FileSystemLabel, FileSystem, @{N='FreeGB';E={[math]::Round($_.SizeRemaining/1GB,2)}}, @{N='TotalGB';E={[math]::Round($_.Size/1GB,2)}} | Format-Table -AutoSize | Out-String | Write-Output
Write-Output "[Disk Tab Ready] Select source drive and destination .wim path safely inside the Disk & WIM Tab before running DISM /Capture-Image."`,
    loadingKo: 'WIM 캡처용 드라이브 볼륨 현황 점검 중...',
    loadingEn: 'Checking Drive Volumes for WIM Capture...'
  },
  applyWim: {
    actionId: 'apply-wim',
    cmd: `$disks = @(Get-Disk -ErrorAction SilentlyContinue)
if ($disks.Count -eq 0) {
  $disks = @(Get-CimInstance Win32_DiskDrive -ErrorAction Stop | ForEach-Object {
    [PSCustomObject]@{ Number = $_.Index; FriendlyName = $_.Model; OperationalStatus = $_.Status; PartitionStyle = 'Unknown'; Size = $_.Size }
  })
}
if ($disks.Count -eq 0) { throw "No physical disks detected." }
$disks | Select-Object Number, FriendlyName, OperationalStatus, PartitionStyle, @{N='SizeGB';E={[math]::Round($_.Size/1GB,2)}} | Format-Table -AutoSize | Out-String | Write-Output
Write-Output "[Disk Tab Ready] Choose target drive and WIM index carefully inside the Disk & WIM Tab before running DISM /Apply-Image."`,
    loadingKo: 'WIM 복구 대상 디스크 점검 중...',
    loadingEn: 'Checking Target Disks for WIM Apply...'
  },
  formatPartition: {
    actionId: 'format-partition',
    cmd: `$parts = @(Get-Partition -ErrorAction SilentlyContinue)
if ($parts.Count -eq 0) {
  $parts = @(Get-CimInstance Win32_DiskPartition -ErrorAction Stop | ForEach-Object {
    [PSCustomObject]@{ DiskNumber = $_.DiskIndex; PartitionNumber = $_.Index; DriveLetter = $null; Type = $_.Type; Size = $_.Size }
  })
}
if ($parts.Count -eq 0) { throw "No disk partitions detected." }
$parts | Select-Object DiskNumber, PartitionNumber, DriveLetter, Type, @{N='SizeGB';E={[math]::Round($_.Size/1GB,2)}} | Format-Table -AutoSize | Out-String | Write-Output
Write-Output "[Disk Tab Ready] Confirm exact target partition inside the Disk & WIM Tab before destructive Quick Format."`,
    loadingKo: '포맷 안전 검증용 파티션 레이아웃 점검 중...',
    loadingEn: 'Checking Partition Layout Safely...'
  },
  defenderScan: {
    actionId: 'defender-scan',
    cmd: `$wdSvc = Get-Service -Name WinDefend -ErrorAction SilentlyContinue
if (-not $wdSvc) { throw "Windows Defender service (WinDefend) was not found." }
if ($wdSvc.Status -ne 'Running') { Start-Service -Name WinDefend -ErrorAction SilentlyContinue }
Start-MpScan -ScanType QuickScan -ErrorAction Stop
Write-Output "Windows Defender QuickScan completed."`,
    loadingKo: '디펜더 빠른 검사 실행 중...',
    loadingEn: 'Running Windows Defender Quick Scan...'
  },
  fastStartup: {
    actionId: 'fast-startup',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power',
        name: 'HiberbootEnabled',
        value: 0
      }
    ])}
Write-Output "Fast Startup (HiberbootEnabled=0) disabled cleanly."`,
    loadingKo: '빠른 시작(Hiberboot) 비활성화 중...',
    loadingEn: 'Disabling Fast Startup (Hiberboot)...'
  },
  disableFastStartup: {
    actionId: 'disable-fast-startup',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power',
        name: 'HiberbootEnabled',
        value: 0
      }
    ])}
Write-Output "Fast Startup (HiberbootEnabled=0) disabled cleanly."`,
    loadingKo: '빠른 시작(Hiberboot) 비활성화 중...',
    loadingEn: 'Disabling Fast Startup (Hiberboot)...'
  },
  fixWinRE: {
    actionId: 'fix-winre',
    cmd: `${buildResolveSysExePs('reagentc.exe', 'reagentExe')}
& $reagentExe /enable
$reCode = $LASTEXITCODE
if ($reCode -ne 0) { throw "reagentc /enable failed (exit $reCode)" }
& $reagentExe /info`,
    loadingKo: 'Windows 복구 환경(WinRE) 활성화 중...',
    loadingEn: 'Enabling Windows Recovery Environment (WinRE)...'
  },
  storeUpdateBlock: {
    actionId: 'store-update-block',
    cmd: buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\WindowsStore',
        name: 'AutoDownload',
        value: 2
      }
    ]),
    loadingKo: '스토어 앱 자동 업데이트 비활성화 중...',
    loadingEn: 'Blocking Store Auto-Updates...'
  },
  visualEffects: {
    actionId: 'visual-effects',
    cmd: buildEnsureRegKeySetDwordPs([
      {
        path: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects',
        name: 'VisualFXSetting',
        value: 2
      }
    ]),
    loadingKo: '시각 효과 성능 최적화 중...',
    loadingEn: 'Optimizing Visual Effects for Performance...'
  },
  disableSmb1: {
    actionId: 'disable-smb1',
    cmd: `Disable-WindowsOptionalFeature -Online -FeatureName "SMB1Protocol" -NoRestart -ErrorAction Stop`,
    loadingKo: 'SMBv1 구버전 프로토콜 비활성화 중...',
    loadingEn: 'Disabling SMBv1 Protocol...'
  },
  skipLockScreen: {
    actionId: 'skip-lock-screen',
    cmd: buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Personalization',
        name: 'NoLockScreen',
        value: 1
      }
    ]),
    loadingKo: '잠금 화면 건너뛰기 등록 중...',
    loadingEn: 'Configuring Lock Screen Bypass...'
  },
  disableIndexer: {
    actionId: 'disable-indexer',
    cmd: `$ws = Get-Service -Name WSearch -ErrorAction SilentlyContinue
if (-not $ws) { throw "Windows Search service (WSearch) not found." }
Stop-Service -Name WSearch -Force -ErrorAction SilentlyContinue
Set-Service -Name WSearch -StartupType Disabled -ErrorAction Stop
Write-Output "Windows Search Indexer (WSearch) stopped and disabled."`,
    loadingKo: '인덱서(검색 서비스) 비활성화 중...',
    loadingEn: 'Disabling Windows Search Indexer...'
  },
  fixSleepWakeBug: {
    actionId: 'fix-sleep-wake-bug',
    cmd: `powercfg /h off
powercfg /setacvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 0
powercfg /setdcvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 0
powercfg /setacvalueindex SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0
powercfg /setdcvalueindex SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0
${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers',
        name: 'TdrDelay',
        value: 8
      }
    ])}
powercfg /setactive SCHEME_CURRENT
if ($LASTEXITCODE -ne 0) { throw "powercfg /setactive SCHEME_CURRENT failed (exit $LASTEXITCODE)" }
Write-Output "Sleep wake & GPU TDR black screen mitigations applied."`,
    loadingKo: '절전 모드 깨어남/블랙스크린 오류 해결 중...',
    loadingEn: 'Fixing Sleep Wake & Black Screen Issues...'
  },
  enableMinidump: {
    actionId: 'enable-minidump',
    cmd: `${buildEnsureRegKeySetDwordPs([
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\CrashControl',
        name: 'CrashDumpEnabled',
        value: 3
      },
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\CrashControl',
        name: 'LogEvent',
        value: 1
      }
    ])}
Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\CrashControl" -Name "MinidumpDir" -Value "%SystemRoot%\\Minidump" -Type ExpandString -Force -ErrorAction Stop`,
    loadingKo: '블루스크린(BSOD) 소형 메모리 덤프 및 로그 기록 활성화 중...',
    loadingEn: 'Enabling BSOD Minidump & System Event Logging...'
  }
};

export interface FixRuntimeContext {
  isLive?: boolean;
  isWinPE?: boolean;
  targetDrive?: string;
  isOfflineTarget?: boolean;
  editionId?: string;
  isWindowsHome?: boolean;
}

export interface ContextualFixCommandSpec extends FixCommandSpec {
  offlineSupported: boolean;
  isOfflineAdapted: boolean;
  targetDrive: string;
}

const normalizeDriveLetter = (raw?: string): string => {
  const cleaned = String(raw || 'C:').trim().toUpperCase().replace(/[^A-Z]/g, '');
  return cleaned ? `${cleaned[0]}:` : 'C:';
};

export const OFFLINE_SUPPORTED_FIX_KEYS = new Set<string>([
  'deletePendingXml',
  'dism',
  'sfc',
  'clearWUCache',
  'clearCatroot2',
  'resetHosts',
  'clearCrashDumps',
  'clearTemp',
  'clearWER',
  'clearPrefetch',
  'clearWindowsOld',
  'fixRecycleBin',
  'fixPrintSpooler',
  'fixPrintQueue',
  'clearDeliveryOptCache',
  'fixDeliveryOpt',
  'clearWUDataStore',
  'clearWULogs',
  'clearSetupLogs',
  'enableMinidump',
  'fixWUPolicies',
  'fixDefender',
  'defenderScan',
  'fixWindowsUpdate',
  'repairServices',
  'fixWinRE',
  'fixPnP'
]);

export const isFixSupportedOffline = (fixKey: string): boolean => {
  return OFFLINE_SUPPORTED_FIX_KEYS.has(fixKey);
};

export const getFixCommandSpec = (fixKey: string): FixCommandSpec | null => {
  return FIX_COMMAND_CATALOG[fixKey] || null;
};

const wrapOfflineHiveMountCommand = (
  hiveName: 'SYSTEM' | 'SOFTWARE',
  drv: string,
  innerBody: string
): string => {
  const randKey = `AhBiCat_${hiveName}_${Math.floor(1000 + Math.random() * 8999)}`;
  return `$ErrorActionPreference = "SilentlyContinue"\n$hivePath = "${drv}\\Windows\\System32\\config\\${hiveName}"\nif (-not (Test-Path $hivePath)) { throw "Offline ${hiveName} hive not found on ${drv}." }\n$mKey = "${randKey}"\n$loaded = $false\ntry {\n  $loadOut = (& reg.exe load "HKLM\\$mKey" "$hivePath" 2>&1 | Out-String).Trim()\n  if ($LASTEXITCODE -ne 0) { throw "Failed to mount ${hiveName} hive on ${drv}: $loadOut" }\n  $loaded = $true\n${innerBody}\n} finally {\n  if ($loaded) {\n    [gc]::Collect()\n    [gc]::WaitForPendingFinalizers()\n    & reg.exe unload "HKLM\\$mKey" 2>&1 | Out-Null\n  }\n}`;
};

export const getContextualFixCommandSpec = (
  fixKey: string,
  ctx?: FixRuntimeContext
): ContextualFixCommandSpec | null => {
  const base = FIX_COMMAND_CATALOG[fixKey];
  if (!base) return null;
  const drv = normalizeDriveLetter(ctx?.targetDrive);
  if (!ctx?.isOfflineTarget) {
    return {
      ...base,
      offlineSupported: true,
      isOfflineAdapted: false,
      targetDrive: drv
    };
  }

  let offlineCmd: string | null = null;
  switch (fixKey) {
    case 'deletePendingXml':
      offlineCmd = `$pXml = "${drv}\\Windows\\WinSxS\\pending.xml"\nif (Test-Path $pXml) {\n  takeown /f $pXml /a 2>$null | Out-Null\n  icacls $pXml /grant "*S-1-5-32-544:F" /q 2>$null | Out-Null\n  Remove-Item -Path $pXml -Force -ErrorAction SilentlyContinue\n  Write-Output "Offline pending.xml removed from ${drv}."\n} else {\n  Write-Output "No pending.xml found on ${drv}."\n}`;
      break;
    case 'dism':
      offlineCmd = buildHardenedDismScript({ offlineDrive: drv });
      break;
    case 'sfc':
      offlineCmd = buildHardenedSfcScript({ offlineDrive: drv });
      break;
    case 'clearWUCache':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue`;
      break;
    case 'clearCatroot2':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\System32\\catroot2\\*" -Recurse -Force -ErrorAction SilentlyContinue`;
      break;
    case 'resetHosts':
      offlineCmd = `if (-not (Test-Path "${drv}\\Windows")) { throw "Offline Windows folder not found on ${drv}." }\n$etcDir = "${drv}\\Windows\\System32\\drivers\\etc"\nif (-not (Test-Path $etcDir)) { New-Item -ItemType Directory -Path $etcDir -Force | Out-Null }\n$hostsPath = Join-Path $etcDir "hosts"\n$defaultHosts = "# Copyright (c) 1993-2009 Microsoft Corp.\`r\`n#\`r\`n# This is a sample HOSTS file used by Microsoft TCP/IP for Windows.\`r\`n#\`r\`n127.0.0.1 localhost\`r\`n::1 localhost\`r\`n"\n[System.IO.File]::WriteAllText($hostsPath, $defaultHosts, [System.Text.Encoding]::ASCII)`;
      break;
    case 'clearCrashDumps':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\Minidump\\*" -Force -Recurse -ErrorAction SilentlyContinue\nRemove-Item -Path "${drv}\\Windows\\MEMORY.DMP" -Force -ErrorAction SilentlyContinue\nRemove-Item -Path "${drv}\\Users\\*\\AppData\\Local\\CrashDumps\\*" -Force -Recurse -ErrorAction SilentlyContinue`;
      break;
    case 'clearTemp':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\Temp\\*" -Recurse -Force -ErrorAction SilentlyContinue\nRemove-Item -Path "${drv}\\Windows\\Prefetch\\*" -Recurse -Force -ErrorAction SilentlyContinue\nRemove-Item -Path "${drv}\\Users\\*\\AppData\\Local\\Temp\\*" -Recurse -Force -ErrorAction SilentlyContinue`;
      break;
    case 'clearWER':
      offlineCmd = `Remove-Item -Path "${drv}\\ProgramData\\Microsoft\\Windows\\WER\\ReportArchive\\*" -Recurse -Force -ErrorAction SilentlyContinue\nRemove-Item -Path "${drv}\\ProgramData\\Microsoft\\Windows\\WER\\ReportQueue\\*" -Recurse -Force -ErrorAction SilentlyContinue`;
      break;
    case 'clearPrefetch':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\Prefetch\\*" -Force -ErrorAction SilentlyContinue`;
      break;
    case 'clearWindowsOld':
      offlineCmd = `if (Test-Path "${drv}\\Windows.old") {\n  takeown /F "${drv}\\Windows.old" /A /R /D Y 2>$null | Out-Null\n  icacls "${drv}\\Windows.old" /grant "*S-1-5-32-544:F" /T /C /Q 2>$null | Out-Null\n  Remove-Item -Path "${drv}\\Windows.old" -Recurse -Force -ErrorAction SilentlyContinue\n  Write-Output "Windows.old on ${drv} cleaned successfully."\n} else {\n  Write-Output "Windows.old on ${drv} does not exist."\n}`;
      break;
    case 'fixRecycleBin':
      offlineCmd = `Remove-Item -Path "${drv}\\\`$Recycle.bin" -Recurse -Force -ErrorAction SilentlyContinue`;
      break;
    case 'fixPrintSpooler':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\System32\\spool\\PRINTERS\\*.*" -Force -Recurse -ErrorAction SilentlyContinue`;
      break;
    case 'fixPrintQueue':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\System32\\spool\\PRINTERS\\*" -Force -Recurse -ErrorAction SilentlyContinue`;
      break;
    case 'clearDeliveryOptCache':
    case 'fixDeliveryOpt':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\SoftwareDistribution\\DeliveryOptimization\\*" -Recurse -Force -ErrorAction SilentlyContinue`;
      break;
    case 'clearWUDataStore':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\SoftwareDistribution\\DataStore\\*" -Recurse -Force -ErrorAction SilentlyContinue`;
      break;
    case 'clearWULogs':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\Logs\\WindowsUpdate\\*" -Recurse -Force -ErrorAction SilentlyContinue`;
      break;
    case 'clearSetupLogs':
      offlineCmd = `Remove-Item -Path "${drv}\\Windows\\Panther\\*" -Recurse -Force -ErrorAction SilentlyContinue`;
      break;
    case 'enableMinidump':
      offlineCmd = wrapOfflineHiveMountCommand(
        'SYSTEM',
        drv,
        `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current\n  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }\n  $cc = "HKLM:\\$mKey\\$cs\\Control\\CrashControl"\n  if (-not (Test-Path $cc)) { New-Item -Path $cc -Force | Out-Null }\n  Set-ItemProperty -Path $cc -Name "CrashDumpEnabled" -Value 3 -Type DWord -Force\n  Set-ItemProperty -Path $cc -Name "LogEvent" -Value 1 -Type DWord -Force\n  Write-Output "Offline CrashControl minidump enabled on ${drv} ($cs)."`
      );
      break;
    case 'fixWUPolicies':
      offlineCmd = wrapOfflineHiveMountCommand(
        'SOFTWARE',
        drv,
        `  $wuPol = "HKLM:\\$mKey\\Policies\\Microsoft\\Windows\\WindowsUpdate"\n  if (Test-Path $wuPol) { Remove-Item -Path $wuPol -Recurse -Force }\n  Write-Output "Offline Windows Update policy locks cleared on ${drv}."`
      );
      break;
    case 'fixDefender':
      offlineCmd = `${wrapOfflineHiveMountCommand(
        'SOFTWARE',
        drv,
        `  $defPol = "HKLM:\\$mKey\\Policies\\Microsoft\\Windows Defender"\n  if (Test-Path $defPol) {\n    Remove-ItemProperty -Path $defPol -Name "DisableAntiSpyware" -Force -ErrorAction SilentlyContinue\n    Remove-ItemProperty -Path "$defPol\\Real-Time Protection" -Name "DisableRealtimeMonitoring" -Force -ErrorAction SilentlyContinue\n  }`
      )}\n${wrapOfflineHiveMountCommand(
        'SYSTEM',
        drv,
        `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current\n  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }\n  $wd = "HKLM:\\$mKey\\$cs\\Services\\WinDefend"\n  if (Test-Path $wd) {\n    $curStart = (Get-ItemProperty $wd -Name Start -ErrorAction SilentlyContinue).Start\n    if ($curStart -eq 4) { Set-ItemProperty -Path $wd -Name "Start" -Value 2 -Type DWord -Force }\n  }\n  Write-Output "Offline Defender hive policy & service restored on ${drv}."`
      )}`;
      break;
    case 'fixWindowsUpdate':
      offlineCmd = `${wrapOfflineHiveMountCommand(
        'SYSTEM',
        drv,
        `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current\n  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }\n  foreach ($sn in @('wuauserv','BITS','TrustedInstaller')) {\n    $sp = "HKLM:\\$mKey\\$cs\\Services\\$sn"\n    if (Test-Path $sp) { Set-ItemProperty -Path $sp -Name "Start" -Value 3 -Type DWord -Force }\n  }\n  $csPath = "HKLM:\\$mKey\\$cs\\Services\\CryptSvc"\n  if (Test-Path $csPath) { Set-ItemProperty -Path $csPath -Name "Start" -Value 2 -Type DWord -Force }`
      )}\nRemove-Item -Path "${drv}\\Windows\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue\nWrite-Output "Offline Windows Update services & cache repaired on ${drv}."`;
      break;
    case 'repairServices':
      offlineCmd = wrapOfflineHiveMountCommand(
        'SYSTEM',
        drv,
        `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current\n  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }\n  foreach ($sn in @('Dhcp','Dnscache','NlaSvc','EventLog','LanmanServer','LanmanWorkstation','Audiosrv','Spooler')) {\n    $sp = "HKLM:\\$mKey\\$cs\\Services\\$sn"\n    if (Test-Path $sp) {\n      $curStart = (Get-ItemProperty $sp -Name Start -ErrorAction SilentlyContinue).Start\n      if ($curStart -eq 4) { Set-ItemProperty -Path $sp -Name "Start" -Value 2 -Type DWord -Force }\n    }\n  }\n  Write-Output "Offline core services restored in $cs on ${drv}."`
      );
      break;
    case 'fixWinRE':
      offlineCmd = `$ErrorActionPreference = "SilentlyContinue"\n$bcdPath = "${drv}\\Boot\\BCD"\nif (-not (Test-Path $bcdPath)) {\n  $espVol = Get-CimInstance Win32_Volume -ErrorAction SilentlyContinue | Where-Object { $_.SystemVolume -eq $true -and $_.FileSystem -eq "FAT32" } | Select-Object -First 1\n  if ($espVol -and $espVol.DeviceID) {\n    $cand = "$($espVol.DeviceID.TrimEnd('\\\\'))\\EFI\\Microsoft\\Boot\\BCD"\n    if ([System.IO.File]::Exists($cand)) { $bcdPath = $cand }\n  }\n}\nif ([System.IO.File]::Exists($bcdPath) -or (Test-Path $bcdPath)) {\n  $reSetOk = $false\n  & bcdedit.exe /store "$bcdPath" /set "{default}" recoveryenabled Yes 2>&1 | Out-Null\n  if ($LASTEXITCODE -eq 0) {\n    $reSetOk = $true\n  } else {\n    & bcdedit.exe /store "$bcdPath" /set "{current}" recoveryenabled Yes 2>&1 | Out-Null\n    if ($LASTEXITCODE -eq 0) { $reSetOk = $true }\n  }\n  if ($reSetOk) {\n    Write-Output "Offline BCD recoveryenabled=Yes applied ($bcdPath)."\n  } else {\n    throw "Failed to set recoveryenabled=Yes in offline BCD store ($bcdPath)."\n  }\n} else {\n  Write-Output "Offline BCD store not found on ${drv} (checked Boot\\BCD and EFI ESP)."\n}`;
      break;
    case 'fixPnP':
      offlineCmd = `${wrapOfflineHiveMountCommand(
        'SYSTEM',
        drv,
        `  $cur = (Get-ItemProperty "HKLM:\\$mKey\\Select" -Name Current -ErrorAction SilentlyContinue).Current\n  $cs = if ($cur) { ("ControlSet{0:D3}" -f [int]$cur) } else { "ControlSet001" }\n  $pnpSvc = "HKLM:\\$mKey\\$cs\\Services\\PlugPlay"\n  if (Test-Path $pnpSvc) {\n    $curStart = (Get-ItemProperty $pnpSvc -Name Start -ErrorAction SilentlyContinue).Start\n    if ($curStart -eq 4) { Set-ItemProperty -Path $pnpSvc -Name "Start" -Value 2 -Type DWord -Force }\n  }`
      )}\n$infCache = "${drv}\\Windows\\INF\\INFCACHE.1"\nif (Test-Path $infCache) { Remove-Item -Path $infCache -Force -ErrorAction SilentlyContinue }\nWrite-Output "Offline PnP driver cache & PlugPlay service restored on ${drv}."`;
      break;
    case 'defenderScan':
      offlineCmd = `${wrapOfflineHiveMountCommand(
        'SOFTWARE',
        drv,
        `  $removed = 0\n  $exPath = "HKLM:\\$mKey\\Microsoft\\Windows Defender\\Exclusions\\Paths"\n  if (Test-Path $exPath) {\n    $rkEx = Get-Item -Path $exPath -ErrorAction SilentlyContinue\n    if ($rkEx) {\n      foreach ($vn in @($rkEx.GetValueNames())) {\n        $s = ([string]$vn).Trim()\n        if ($s -match '(?i)^([a-z]:\\\\?$|[a-z]:\\\\users\\\\?$|[a-z]:\\\\windows\\\\temp|\\\\appdata\\\\|\\\\temp\\\\?)') {\n          Remove-ItemProperty -Path $exPath -Name $vn -Force -ErrorAction SilentlyContinue\n          $removed++\n        }\n      }\n    }\n  }\n  $defPol = "HKLM:\\$mKey\\Policies\\Microsoft\\Windows Defender"\n  if (Test-Path $defPol) {\n    Remove-ItemProperty -Path $defPol -Name "DisableAntiSpyware" -Force -ErrorAction SilentlyContinue\n    Remove-ItemProperty -Path "$defPol\\Real-Time Protection" -Name "DisableRealtimeMonitoring" -Force -ErrorAction SilentlyContinue\n  }\n  Write-Output "Offline Defender risky exclusions removed ($removed) & policies restored on ${drv}."`
      )}\n$mpCmd = Get-ChildItem "$env:ProgramData\\Microsoft\\Windows Defender\\Platform\\*\\MpCmdRun.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1\nif ($mpCmd) { & $mpCmd.FullName -Scan -ScanType 3 -File "${drv}\\" 2>&1 | Out-Null }`;
      break;
    default:
      offlineCmd = null;
  }

  if (offlineCmd !== null) {
    return {
      ...base,
      cmd: offlineCmd,
      offlineSupported: true,
      isOfflineAdapted: true,
      targetDrive: drv
    };
  }

  return {
    ...base,
    offlineSupported: false,
    isOfflineAdapted: false,
    targetDrive: drv
  };
};

/**
 * Extracts unique registry paths referenced by PowerShell Set-ItemProperty / Remove-Item / reg add commands
 * normalized into native `reg export` format (e.g., `HKLM\SYSTEM\...`).
 */
export const extractRegistryKeysFromCommand = (cmd: string): string[] => {
  if (!cmd) return [];
  const results: string[] = [];
  const seen = new Set<string>();

  const regex = /(["'])(HK(?:LM|CU|CR|U|CC):?\\[^"']+)\1/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cmd)) !== null) {
    const quote = match[1];
    const rawMatched = match[2];
    if (quote === '"' && rawMatched.includes('$')) continue;
    let keyPath = rawMatched.replace(/^(HK(?:LM|CU|CR|U|CC)):\\/i, '$1\\');
    keyPath = keyPath.replace(/\\\*+$/, '').replace(/\\+$/, '');
    if (!keyPath || keyPath.includes('*')) continue;
    const normUpper = keyPath.toUpperCase();
    if (!seen.has(normUpper)) {
      seen.add(normUpper);
      results.push(keyPath);
    }
  }
  return results;
};

export const buildRegistryBackupScript = (
  registryKeys: string[],
  backupDir = 'C:\\AhBiYout_Helper\\Backups\\Registry'
): string => {
  if (registryKeys.length === 0) return '';
  const escapedDir = backupDir.replace(/'/g, "''");
  const lines = [
    `$ErrorActionPreference = "SilentlyContinue"`,
    `$backupRoot = '${escapedDir}'`,
    `if (!(Test-Path $backupRoot)) { New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null }`,
    `$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'`
  ];
  registryKeys.forEach((rawKey, idx) => {
    const psDriveKey = rawKey.replace(/^(HKLM|HKCU|HKCR|HKU|HKCC)\\/i, '$1:\\');
    const escapedPsKey = psDriveKey.replace(/'/g, "''");
    const escapedRawKey = rawKey.replace(/'/g, "''");
    const safeSlug = rawKey
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(-36);
    const outFile = `$backupRoot\\AutoBackup_${safeSlug}_${idx}_$stamp.reg`;
    lines.push(
      `if (Test-Path '${escapedPsKey}') { reg export '${escapedRawKey}' "${outFile}" /y 2>$null | Out-Null }`
    );
  });
  return lines.join('\n');
};

export type FixPreflightReasonCode =
  | 'unknown_fix'
  | 'offline_unsupported'
  | 'winpe_restore_point_unsupported'
  | 'home_edition_unsupported';

export interface FixPreflightResult {
  ok: boolean;
  spec: FixCommandSpec | null;
  reasonCode?: FixPreflightReasonCode;
  messageKo?: string;
  messageEn?: string;
  warningKo?: string;
  warningEn?: string;
}

const isHomeEditionContext = (ctx?: FixRuntimeContext | null): boolean => {
  if (!ctx) return false;
  if (typeof ctx.isWindowsHome === 'boolean') return ctx.isWindowsHome;
  const ed = String(ctx.editionId || '').trim();
  if (!ed) return false;
  return /^(?:Core|CoreN|CoreSingleLanguage|CoreCountrySpecific|CoreConnected|CoreConnectedN|CoreConnectedSingleLanguage|Home|HomeN|HomeSingleLanguage)$/i.test(
    ed
  );
};

export interface HomeToolFallbackSpec {
  fixKey: string;
  missingTool: string;
  strategy: 'registry_bypass' | 'unsupported_block';
  registryKeys: string[];
  warningKo: string;
  warningEn: string;
}

export const HOME_TOOL_FALLBACK_CATALOG: Record<string, HomeToolFallbackSpec> = {
  resetSecPol: {
    fixKey: 'resetSecPol',
    missingTool: 'secedit.exe',
    strategy: 'registry_bypass',
    registryKeys: [
      'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
      'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa'
    ],
    warningKo: 'Windows Home 감지: secedit 대신 UAC·LSA·정책 레지스트리(EnableLUA=1) 직접 복원 스크립트로 우회 적용합니다.',
    warningEn: 'Windows Home detected: bypasses secedit with direct UAC/LSA/policy registry restoration (EnableLUA=1).'
  },
  resetGPO: {
    fixKey: 'resetGPO',
    missingTool: 'gpupdate.exe',
    strategy: 'registry_bypass',
    registryKeys: [
      'HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU',
      'HKCU\\Software\\Policies\\Microsoft\\Windows\\System',
      'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System'
    ],
    warningKo: 'Windows Home 감지: gpupdate.exe 누락 시 GroupPolicy 캐시와 잔여 정책 잠금 레지스트리를 직접 정리합니다.',
    warningEn: 'Windows Home detected: cleans GroupPolicy cache and bypasses missing gpupdate.exe by clearing stale policy registry locks.'
  },
  gpedit: {
    fixKey: 'gpedit',
    missingTool: 'gpedit.msc',
    strategy: 'registry_bypass',
    registryKeys: [
      'HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows',
      'HKCU\\Software\\Policies\\Microsoft\\Windows',
      'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System'
    ],
    warningKo: 'Windows Home 감지: .mum 패키지 존재 시 gpedit.msc를 설치하고, 누락·실패 시 대체 정책 레지스트리 루트를 구성해 우회합니다.',
    warningEn: 'Windows Home detected: installs gpedit.msc if .mum packages exist, otherwise initializes direct policy registry roots as bypass.'
  },
  clearBranchCache: {
    fixKey: 'clearBranchCache',
    missingTool: 'Clear-BCCache',
    strategy: 'registry_bypass',
    registryKeys: [
      'HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization'
    ],
    warningKo: 'Windows Home 감지: Clear-BCCache 미지원 시 배달 최적화 캐시 정리 및 정책 레지스트리 점검으로 우회합니다.',
    warningEn: 'Windows Home detected: falls back to Delivery Optimization cache cleanup when Clear-BCCache is unavailable.'
  },
  resetWinRM: {
    fixKey: 'resetWinRM',
    missingTool: 'winrm',
    strategy: 'registry_bypass',
    registryKeys: [
      'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WSMAN\\Service'
    ],
    warningKo: 'Windows Home 감지: winrm quickconfig 제한/실패 시 WSMAN AllowAutoConfig=1 레지스트리 및 서비스 수동 모드로 우회합니다.',
    warningEn: 'Windows Home detected: bypasses restricted winrm quickconfig using WSMAN AllowAutoConfig=1 registry fallback.'
  },
  fixHyperV: {
    fixKey: 'fixHyperV',
    missingTool: 'vmcompute',
    strategy: 'unsupported_block',
    registryKeys: [],
    warningKo: 'Windows Home 에디션에서는 Hyper-V(vmcompute)가 기본 미지원되어 차단됩니다.',
    warningEn: 'Hyper-V (vmcompute) is not included in Windows Home and is blocked.'
  }
};

export const detectHomeToolFallback = (
  fixKey: string,
  ctx?: FixRuntimeContext | null
): HomeToolFallbackSpec | null => {
  if (!isHomeEditionContext(ctx)) return null;
  return HOME_TOOL_FALLBACK_CATALOG[fixKey] || null;
};

const HOME_UNSUPPORTED_FIX_KEYS = new Set<string>(
  Object.values(HOME_TOOL_FALLBACK_CATALOG)
    .filter((item) => item.strategy === 'unsupported_block')
    .map((item) => item.fixKey)
);

const HOME_ADAPTED_WARNINGS: Record<string, { ko: string; en: string }> = Object.fromEntries(
  Object.values(HOME_TOOL_FALLBACK_CATALOG)
    .filter((item) => item.strategy === 'registry_bypass')
    .map((item) => [item.fixKey, { ko: item.warningKo, en: item.warningEn }])
);

export const evaluateFixPreflight = (
  fixKey: string,
  ctx?: FixRuntimeContext | null,
  options?: { titleKo?: string; titleEn?: string }
): FixPreflightResult => {
  const contextualSpec = getContextualFixCommandSpec(fixKey, ctx);
  if (!contextualSpec) {
    return {
      ok: false,
      spec: null,
      reasonCode: 'unknown_fix',
      messageKo: `등록되지 않은 복구 명령입니다. (${fixKey})`,
      messageEn: `Unknown fix command key: ${fixKey}`
    };
  }

  const labelKo = options?.titleKo || fixKey;
  const labelEn = options?.titleEn || fixKey;

  if (ctx?.isLive && ctx?.isWinPE && fixKey === 'createRestorePoint') {
    return {
      ok: false,
      spec: contextualSpec,
      reasonCode: 'winpe_restore_point_unsupported',
      messageKo:
        'WinPE 오프라인 환경에서는 라이브 시스템 복원 지점을 생성할 수 없습니다. 대상 Windows로 부팅한 뒤 실행해 주세요.',
      messageEn:
        'Live System Restore checkpoints are not supported inside WinPE. Boot into the target Windows OS first.'
    };
  }

  if (ctx?.isLive && ctx?.isOfflineTarget && !contextualSpec.offlineSupported) {
    const driveLabel = ctx.targetDrive || 'Target';
    return {
      ok: false,
      spec: contextualSpec,
      reasonCode: 'offline_unsupported',
      messageKo: `${driveLabel} 오프라인/WinPE 대상에서는 실행 중인 서비스·레지스트리·시스템 정책 변경('${labelKo}')이 제한됩니다. 해당 Windows(${driveLabel})로 부팅한 뒤 실행해 주세요.`,
      messageEn: `'${labelEn}' requires a booted Windows OS and is blocked on offline target ${driveLabel} (WinPE/Multi-Boot) to protect the active host.`
    };
  }

  const isHome = Boolean(ctx?.isLive && !ctx?.isOfflineTarget && isHomeEditionContext(ctx));
  if (isHome && HOME_UNSUPPORTED_FIX_KEYS.has(fixKey)) {
    const edLabel = ctx?.editionId || 'Home';
    return {
      ok: false,
      spec: contextualSpec,
      reasonCode: 'home_edition_unsupported',
      messageKo: `Windows Home(${edLabel}) 에디션에서는 '${labelKo}' 기능(Hyper-V)을 기본 지원하지 않습니다. Pro/Enterprise 업그레이드 또는 WSL2·VirtualBox 등 대안을 사용해 주세요.`,
      messageEn: `'${labelEn}' (Hyper-V) is not included in Windows Home (${edLabel}). Use Pro/Enterprise or alternatives such as WSL2/VirtualBox.`
    };
  }

  const homeWarn = isHome ? HOME_ADAPTED_WARNINGS[fixKey] : undefined;
  return {
    ok: true,
    spec: contextualSpec,
    ...(homeWarn ? { warningKo: homeWarn.ko, warningEn: homeWarn.en } : {})
  };
};

