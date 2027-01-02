@echo off
chcp 65001 >nul
:: AhBi_BaroFix - Unpacked Multi-File Windows Installer Script (v0.72.12)
:: Supports interactive Delete/Overwrite prompt, silent unattended install (/S),
:: and silent Windows Firewall registration (base name + versioned app name).

cd /d "%~dp0"
setlocal enabledelayedexpansion
title AhBi_BaroFix v0.72.12 - System Installer

set "SILENT_MODE=0"
for %%A in (%*) do (
    if /I "%%~A"=="/S" set "SILENT_MODE=1"
    if /I "%%~A"=="--silent" set "SILENT_MODE=1"
    if /I "%%~A"=="-Silent" set "SILENT_MODE=1"
)

set "APP_NAME=AhBi_BaroFix"
set "APP_VERSION=0.72.12"
set "APP_VERSIONED_NAME=AhBi_BaroFix v0.72.12"
set "TARGET_PATH=C:\Program Files\AhBi_BaroFix"
set "INSTALL_ACTION=OVERWRITE"

:: Existing installation check
if exist "%TARGET_PATH%\AhBi_BaroFix.exe" (
    if "!SILENT_MODE!"=="1" (
        set "INSTALL_ACTION=OVERWRITE"
    ) else (
        echo =======================================================================
        echo [!] Existing installation detected at: "%TARGET_PATH%"
        echo =======================================================================
        echo  [D] Delete existing installation first and install fresh
        echo  [O] Overwrite existing files (Default)
        echo  [C] Cancel installation
        set /p USER_ACTION="Select option [D/O/C]: "
        if /I "!USER_ACTION!"=="C" exit /b 0
        if /I "!USER_ACTION!"=="D" set "INSTALL_ACTION=CLEAN"
    )
)

if "!SILENT_MODE!"=="0" (
    echo =======================================================================
    echo          %APP_VERSIONED_NAME% - UNPACKED SYSTEM INSTALLER
    echo =======================================================================
    echo [*] Target Directory : "%TARGET_PATH%"
    echo [*] Install Mode     : Unpacked Multi-File (No portable / extra docs)
    echo [*] Firewall Rules   : "%APP_NAME%" ^& "%APP_VERSIONED_NAME%"
    echo.
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "& {
    $ErrorActionPreference = 'Stop'
    $installPath = '%TARGET_PATH%'
    $sourceDir = '%~dp0'
    $appName = '%APP_NAME%'
    $appVersion = '%APP_VERSION%'
    $versionedName = '%APP_VERSIONED_NAME%'
    $action = '%INSTALL_ACTION%'
    $silent = ('%SILENT_MODE%' -eq '1')
    $registryPath = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AhBi_BaroFix'

    if ($action -eq 'CLEAN' -and (Test-Path $installPath)) {
        if (-not $silent) { Write-Host '[*] Removing previous installation...' -ForegroundColor Yellow }
        Remove-Item -Path $installPath -Recurse -Force -ErrorAction SilentlyContinue
    }

    $binDir = Join-Path $installPath 'bin'
    $logsDir = Join-Path $installPath 'Logs'
    $backupsDir = Join-Path $installPath 'Backups'
    foreach ($d in @($installPath, $binDir, $logsDir, $backupsDir)) {
        if (!(Test-Path $d)) { New-Item -ItemType Directory -Path $d -Force | Out-Null }
    }

    $unpackedSources = @(
        (Join-Path $sourceDir 'release\win-unpacked'),
        (Join-Path $sourceDir 'win-unpacked')
    )
    $unpackedDir = $unpackedSources | Where-Object { Test-Path (Join-Path $_ 'AhBi_BaroFix.exe') } | Select-Object -First 1

    if ($unpackedDir) {
        Get-ChildItem -Path $unpackedDir | Where-Object { $_.Name -notin @('README.md', 'docs', 'modules') } | ForEach-Object {
            Copy-Item -Path $_.FullName -Destination (Join-Path $installPath $_.Name) -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $mainExe = Join-Path $installPath 'AhBi_BaroFix.exe'
    $possibleSources = @(
        (Join-Path $sourceDir 'AhBi_BaroFix.exe'),
        (Join-Path $sourceDir 'release\win-unpacked\AhBi_BaroFix.exe'),
        (Join-Path $sourceDir 'release\AhBi_BaroFix.exe')
    )
    $sourceExe = $possibleSources | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($sourceExe -and (-not $unpackedDir) -and ($sourceExe -ne $mainExe)) {
        Copy-Item -Path $sourceExe -Destination $mainExe -Force
    }

    $coreDest = Join-Path $binDir 'ahbiyout_core.exe'
    $coreSrc = @(
        (Join-Path $sourceDir 'bin\ahbiyout_core.exe'),
        (Join-Path $sourceDir 'ahbiyout_core.exe')
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($coreSrc) {
        Copy-Item -Path $coreSrc -Destination $coreDest -Force
    }

    # Silent Windows Firewall Rule Registration (Base Name + Versioned Name + Core)
    if (Test-Path $mainExe) {
        foreach ($ruleName in @($appName, $versionedName)) {
            & netsh.exe advfirewall firewall delete rule "name=$ruleName" *> $null
            & netsh.exe advfirewall firewall add rule "name=$ruleName" dir=in action=allow "program=$mainExe" enable=yes profile=any *> $null
            & netsh.exe advfirewall firewall add rule "name=$ruleName" dir=out action=allow "program=$mainExe" enable=yes profile=any *> $null
        }
    }
    if (Test-Path $coreDest) {
        $coreRule = "$appName Core"
        & netsh.exe advfirewall firewall delete rule "name=$coreRule" *> $null
        & netsh.exe advfirewall firewall add rule "name=$coreRule" dir=out action=allow "program=$coreDest" enable=yes profile=any *> $null
    }

    # Desktop Shortcut
    try {
        $WshShell = New-Object -ComObject WScript.Shell
        $DesktopPath = [System.Environment]::GetFolderPath('Desktop')
        $Shortcut = $WshShell.CreateShortcut((Join-Path $DesktopPath ($appName + '.lnk')))
        $Shortcut.TargetPath = $mainExe
        $Shortcut.WorkingDirectory = $installPath
        $Shortcut.Description = $versionedName
        $Shortcut.Save()
    } catch {}

    # Uninstall Registry
    if (!(Test-Path $registryPath)) { New-Item -Path $registryPath -Force | Out-Null }
    Set-ItemProperty -Path $registryPath -Name 'DisplayName' -Value $appName -Force
    Set-ItemProperty -Path $registryPath -Name 'DisplayVersion' -Value $appVersion -Force
    Set-ItemProperty -Path $registryPath -Name 'Publisher' -Value 'AhBiYout ((주)청운정보시스템)' -Force
    Set-ItemProperty -Path $registryPath -Name 'InstallLocation' -Value $installPath -Force

    if (-not $silent) {
        Write-Host '[SUCCESS] Unpacked installation and firewall registration completed.' -ForegroundColor Green
    }
}"

if "!SILENT_MODE!"=="0" (
    echo.
    echo [*] Installation completed.
    pause
)
exit /b 0
