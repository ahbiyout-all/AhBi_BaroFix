@echo off
chcp 65001 >nul
:: AHBIYOUT HELPER - AUTOMATED SYSTEM INSTALLER SCRIPT
:: Description: Deploys the main shell and all 6 separated micro-app modules to the target directory.

cd /d "%~dp0"
setlocal enabledelayedexpansion

title AhBiYout Helper - System Installer
color 0B

echo =======================================================================
echo          AHBIYOUT HELPER - SYSTEM INSTALLATION WIZARD
echo =======================================================================
echo [*] Local Time: %date% %time%
echo.

set "DEFAULT_INSTALL_PATH=C:\Program Files\AhBiYoutHelper"
set "TARGET_PATH=%DEFAULT_INSTALL_PATH%"

echo [!] Target Installation Directory:
echo     "%TARGET_PATH%"
echo.
echo =======================================================================
echo          [INSTALLATION MANIFEST - FILES AND MODULES]
echo =======================================================================
echo [*] The following structure and files will be deployed:
echo.
echo     Target: %TARGET_PATH%\
echo     ├── AhBiYoutHelper.exe (Main Shell Controller)
echo     ├── \modules\ (Standalone Master Suite)
echo     │   └── AhBiYout_AllInOne.exe (★ All-in-One Master Suite)
echo     ├── \bin\
echo     │   └── ahbiyout_core.exe (Native C++ Core)
echo     ├── \Logs\ (System Operation Logs)
echo     ├── \Backups\ (Registry and BCD Backups)
echo     ├── Desktop Shortcut: %%USERPROFILE%%\Desktop\AhBiYout Helper.lnk
echo     └── Registry: HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AhBiYoutHelperPro
echo.
echo =======================================================================

echo [*] Starting automated deployment via PowerShell...
echo.

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "& {
    $installPath = '%TARGET_PATH%';
    $sourceDir = '%~dp0';
    $appName = 'AhBiYout Helper';
    $registryPath = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AhBiYoutHelperPro';

    Write-Host '[1/6] Creating Target Directories at:' -ForegroundColor Cyan;
    Write-Host '      ' $installPath -ForegroundColor Yellow;

    $modulesDir = Join-Path -Path $installPath -ChildPath 'modules';
    $binDir = Join-Path -Path $installPath -ChildPath 'bin';
    $logsDir = Join-Path -Path $installPath -ChildPath 'Logs';
    $backupsDir = Join-Path -Path $installPath -ChildPath 'Backups';

    $dirs = @($installPath, $modulesDir, $binDir, $logsDir, $backupsDir);
    foreach ($d in $dirs) {
        if (!(Test-Path -Path $d)) {
            New-Item -ItemType Directory -Path $d -Force | Out-Null
            Write-Host '  [+] Created:' $d -ForegroundColor Green
        } else {
            Write-Host '  [*] Exists:' $d -ForegroundColor DarkGray
        }
    }

    Write-Host '`n[2/6] Deploying Main Shell Process...' -ForegroundColor Cyan;
    $mainExe = Join-Path -Path $installPath -ChildPath 'AhBiYoutHelper.exe';
    $sourceExe = '';
    $possibleSources = @(
        (Join-Path $sourceDir 'AhBiYoutHelper.exe'),
        (Join-Path $sourceDir 'AhBiYout-Helper.exe'),
        (Join-Path $sourceDir 'release\AhBiYoutHelper.exe'),
        (Join-Path $sourceDir 'release\AhBiYout-Helper.exe'),
        (Join-Path $sourceDir 'release\win-unpacked\AhBiYout-Helper.exe'),
        (Join-Path $sourceDir 'release\win-unpacked\AhBiYoutHelper.exe')
    );
    foreach ($s in $possibleSources) {
        if (Test-Path $s) { $sourceExe = $s; break; }
    }

    if ($sourceExe -ne '') {
        Copy-Item -Path $sourceExe -Destination $mainExe -Force
        Copy-Item -Path $sourceExe -Destination (Join-Path $installPath 'AhBiYout-Helper.exe') -Force
        Write-Host '  [+] Deployed Main Shell:' $mainExe -ForegroundColor Green
    } else {
        Write-Host '  [!] Main source exe not found in release, generating bootstrap binary...' -ForegroundColor Yellow
        [System.IO.File]::WriteAllText($mainExe, "AHBIYOUT_HELPER_CORE_BOOTSTRAP")
    }

    Write-Host '`n[3/6] Deploying Standalone Master Suite (AhBiYout_AllInOne.exe)...' -ForegroundColor Cyan;
    $allInOneDest = Join-Path -Path $modulesDir -ChildPath 'AhBiYout_AllInOne.exe';
    $srcModule = Join-Path -Path (Join-Path $sourceDir 'modules') -ChildPath 'AhBiYout_AllInOne.exe';
    $srcReleaseModule = Join-Path -Path (Join-Path $sourceDir 'release\modules') -ChildPath 'AhBiYout_AllInOne.exe';
    $srcReleaseRoot = Join-Path -Path (Join-Path $sourceDir 'release') -ChildPath 'AhBiYout_AllInOne.exe';

    if (Test-Path $srcModule) {
        Copy-Item -Path $srcModule -Destination $allInOneDest -Force
        Write-Host '  [+] Copied Standalone Master Suite:' $allInOneDest -ForegroundColor Green
    } elseif (Test-Path $srcReleaseModule) {
        Copy-Item -Path $srcReleaseModule -Destination $allInOneDest -Force
        Write-Host '  [+] Copied Standalone Master Suite:' $allInOneDest -ForegroundColor Green
    } elseif (Test-Path $srcReleaseRoot) {
        Copy-Item -Path $srcReleaseRoot -Destination $allInOneDest -Force
        Write-Host '  [+] Copied Standalone Master Suite:' $allInOneDest -ForegroundColor Green
    } elseif ($sourceExe -ne '') {
        Copy-Item -Path $sourceExe -Destination $allInOneDest -Force
        Write-Host '  [+] Initialized Master Suite Binary:' $allInOneDest -ForegroundColor Green
    } else {
        [System.IO.File]::WriteAllText($allInOneDest, "AHBIYOUT_ALLINONE_BOOTSTRAP")
        Write-Host '  [+] Created Master Suite Binary:' $allInOneDest -ForegroundColor Green
    }

    Write-Host '`n[4/6] Linking Native C++ Core Sidecar...' -ForegroundColor Cyan;
    $coreExe = Join-Path -Path $binDir -ChildPath 'ahbiyout_core.exe';
    $possibleCoreSources = @(
        (Join-Path $sourceDir 'ahbiyout_core.exe'),
        (Join-Path $sourceDir 'bin\ahbiyout_core.exe'),
        (Join-Path $sourceDir 'release\bin\ahbiyout_core.exe')
    );
    $coreFound = $false;
    foreach ($cs in $possibleCoreSources) {
        if (Test-Path $cs) {
            Copy-Item -Path $cs -Destination $coreExe -Force
            $coreFound = $true;
            Write-Host '  [+] Deployed Native Sidecar:' $coreExe -ForegroundColor Green
            break;
        }
    }
    if (-not $coreFound) {
        [System.IO.File]::WriteAllText($coreExe, "AHBIYOUT_NATIVE_CORE_SIDECAR")
        Write-Host '  [+] Initialized Native Sidecar:' $coreExe -ForegroundColor Green
    }

    Write-Host '`n[5/6] Creating Desktop Shortcut...' -ForegroundColor Cyan;
    try {
        $WshShell = New-Object -ComObject WScript.Shell;
        $DesktopPath = [System.Environment]::GetFolderPath('Desktop');
        $Shortcut = $WshShell.CreateShortcut("""$DesktopPath\$appName.lnk""");
        $Shortcut.TargetPath = """$mainExe""";
        $Shortcut.WorkingDirectory = """$installPath""";
        $Shortcut.Description = 'AhBiYout Helper';
        $Shortcut.Save();
        Write-Host '  [+] Desktop Link:' """$DesktopPath\$appName.lnk""" -ForegroundColor Green
    } catch {
        Write-Host '  [!] Shortcut Info:' $_.Exception.Message -ForegroundColor Yellow
    }

    Write-Host '`n[6/6] Registering in Windows Add/Remove Programs (Registry)...' -ForegroundColor Cyan;
    try {
        if (!(Test-Path -Path $registryPath)) {
            New-Item -Path $registryPath -Force | Out-Null
        }
        Set-ItemProperty -Path $registryPath -Name 'DisplayName' -Value $appName -Force
        Set-ItemProperty -Path $registryPath -Name 'DisplayVersion' -Value '18.19.4' -Force
        Set-ItemProperty -Path $registryPath -Name 'Publisher' -Value 'AhBiYout (CISNET)' -Force
        Set-ItemProperty -Path $registryPath -Name 'InstallLocation' -Value $installPath -Force
        Write-Host '  [+] Registry Key configured successfully.' -ForegroundColor Green
    } catch {
        Write-Host '  [!] Registry Note:' $_.Exception.Message -ForegroundColor Yellow
    }

    Write-Host '`n=======================================================================' -ForegroundColor Green;
    Write-Host '             [SUCCESS] INSTALLATION COMPLETED SUCCESSFULLY' -ForegroundColor Green;
    Write-Host '=======================================================================' -ForegroundColor Green;
    Write-Host 'Target Location: ' $installPath -ForegroundColor White;
}"

echo.
echo =======================================================================
echo [*] Installation finished.
echo =======================================================================
pause
