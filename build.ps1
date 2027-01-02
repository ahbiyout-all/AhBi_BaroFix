# AhBi_BaroFix - PowerShell Interactive Build & Launch Suite
# Synchronizes version dynamically from package.json and routes only to valid build targets.

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

function Get-AppVersion {
    try {
        if (Test-Path "package.json") {
            $pkg = Get-Content "package.json" -Raw | ConvertFrom-Json
            if ($pkg.version) { return [string]$pkg.version }
        }
    } catch {}
    return "0.72.12"
}

function Invoke-CppSidecarBuild {
    Write-Host ""
    Write-Host "[1] Scanning for C++ compilers..." -ForegroundColor Yellow
    Write-Host "-----------------------------------------------------------------------" -ForegroundColor Gray

    $srcFiles = "src/services/ahbiyout-core.cpp src/native/AhBiTimerOpt.cpp src/native/AhBiShareAcl.cpp src/native/AhBiHiveMount.cpp src/native/AhBiDiskRaw.cpp src/native/AhBiVssLite.cpp src/native/AhBiNetFast.cpp src/native/AhBiAccountSam.cpp src/native/AhBiBcdBoot.cpp src/native/AhBiMemPurge.cpp src/native/AhBiFileUnlock.cpp src/native/AhBiCpuTopology.cpp src/native/AhBiScmOpt.cpp src/native/AhBiEvtClean.cpp src/native/AhBiAudioOpt.cpp src/native/AhBiSysRestore.cpp src/native/AhBiGpuOpt.cpp src/native/AhBiAutoRun.cpp"
    $buildCommand = $null

    if (Get-Command cl -ErrorAction SilentlyContinue) {
        Write-Host "[FOUND] MSVC Compiler (cl.exe) detected." -ForegroundColor Green
        $buildCommand = "cl.exe /O2 /EHsc /Fe:ahbiyout_core.exe $srcFiles Advapi32.lib Netapi32.lib User32.lib Shell32.lib Winmm.lib Avrt.lib Ole32.lib Ws2_32.lib Iphlpapi.lib Shlwapi.lib Psapi.lib Powrprof.lib Dxgi.lib Version.lib"
    } elseif (Get-Command g++ -ErrorAction SilentlyContinue) {
        Write-Host "[FOUND] MinGW g++ compiler detected." -ForegroundColor Green
        $buildCommand = "g++ -O2 -static -std=c++17 $srcFiles -o ahbiyout_core.exe -ladvapi32 -lnetapi32 -luser32 -lshell32 -luuid -lwinmm -lavrt -lole32 -lws2_32 -liphlpapi -lshlwapi -lpsapi -lpowrprof -ldxgi -lversion"
    } elseif (Get-Command clang++ -ErrorAction SilentlyContinue) {
        Write-Host "[FOUND] Clang++ compiler detected." -ForegroundColor Green
        $buildCommand = "clang++ -O2 -std=c++17 $srcFiles -o ahbiyout_core.exe -ladvapi32 -lnetapi32 -luser32 -lshell32 -luuid -lwinmm -lavrt -lole32 -lws2_32 -liphlpapi -lshlwapi -lpsapi -lpowrprof -ldxgi -lversion"
    }

    if (-not $buildCommand) {
        Write-Host "[WARNING] No native C++ compiler (cl.exe, g++, clang++) found in PATH." -ForegroundColor Yellow
        return
    }

    Write-Host "[RUNNING] $buildCommand" -ForegroundColor Blue
    cmd /c $buildCommand
    if ($LASTEXITCODE -ne 0 -or !(Test-Path "ahbiyout_core.exe")) {
        throw "C++ sidecar compilation failed with exit code $LASTEXITCODE."
    }

    if (!(Test-Path "bin")) { New-Item -ItemType Directory -Path "bin" | Out-Null }
    Copy-Item -Path "ahbiyout_core.exe" -Destination "bin\ahbiyout_core.exe" -Force

    if (Test-Path "src-tauri") {
        if (!(Test-Path "src-tauri\bin")) { New-Item -ItemType Directory -Path "src-tauri\bin" | Out-Null }
        Copy-Item -Path "ahbiyout_core.exe" -Destination "src-tauri\bin\ahbiyout_core.exe" -Force
    }
    Write-Host "[SUCCESS] Distributed ahbiyout_core.exe to bin\ and src-tauri\bin\" -ForegroundColor Green
}

function Ensure-FrontendBuilt {
    param([string]$PortVal = "28080")
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        throw "npm command was not found in PATH."
    }
    if (!(Test-Path "node_modules")) {
        Write-Host "[*] Installing npm dependencies..." -ForegroundColor White
        npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
    }
    $env:VITE_PORT = $PortVal
    Write-Host "[*] Building React / Vite frontend (VITE_PORT=$PortVal)..." -ForegroundColor White
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build failed." }
}

$appVersion = Get-AppVersion
Clear-Host
Write-Host "=======================================================================" -ForegroundColor Cyan
Write-Host "           AHBI_BAROFIX v$appVersion - POWERSHELL BUILD SUITE          " -ForegroundColor Cyan
Write-Host "=======================================================================" -ForegroundColor Cyan
Write-Host "[*] Local Time: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor White

try {
    if (Get-Command node -ErrorAction SilentlyContinue) {
        node scripts/sync_version.js | Out-Host
    }

    while ($true) {
        $appVersion = Get-AppVersion
        Write-Host ""
        Write-Host "=======================================================================" -ForegroundColor Cyan
        Write-Host "                CHOOSE BUILD / LAUNCH TARGET (v$appVersion)" -ForegroundColor Cyan
        Write-Host "=======================================================================" -ForegroundColor Cyan
        Write-Host "  [1] Launch Local Vite Dev Server (Custom Port, Default 28080)" -ForegroundColor Gray
        Write-Host "  [2] Launch Electron Desktop App (npm run start)" -ForegroundColor Gray
        Write-Host "  [3] Launch Tauri v2 Desktop Dev Mode (npm run tauri dev)" -ForegroundColor Gray
        Write-Host "  [4] Build Electron Setup & Portable EXE (npm run electron:all)" -ForegroundColor Gray
        Write-Host "  [5] Build Tauri v2 Setup & Portable EXE (build_tauri.bat /AUTO)" -ForegroundColor Gray
        Write-Host "  [6] Build All Release Artifacts (build_release.bat /AUTO)" -ForegroundColor Gray
        Write-Host "  [7] Compile C++ Native Sidecar Only (ahbiyout_core.exe)" -ForegroundColor Gray
        Write-Host "  [8] Exit Build Suite" -ForegroundColor Gray
        Write-Host "=======================================================================" -ForegroundColor Cyan

        $selection = Read-Host "Enter selection [1-8]"

        switch ($selection) {
            "1" {
                $portVal = Read-Host "Enter Vite server port [Default: 28080]"
                if ([string]::IsNullOrWhiteSpace($portVal)) { $portVal = "28080" }
                $env:VITE_PORT = $portVal
                npm run dev -- --port $portVal
            }
            "2" {
                Ensure-FrontendBuilt
                npm run start
            }
            "3" {
                Invoke-CppSidecarBuild
                npm run tauri dev
            }
            "4" {
                Invoke-CppSidecarBuild
                Ensure-FrontendBuilt
                npm run electron:all
                if ($LASTEXITCODE -ne 0) { throw "electron-builder failed." }
                Write-Host "[SUCCESS] Setup: release\AhBi_BaroFix-Setup-v$appVersion.exe" -ForegroundColor Green
                Write-Host "[SUCCESS] Portable: release\AhBi_BaroFix-Portable-v$appVersion.exe" -ForegroundColor Green
                Read-Host "Press Enter to return to menu..."
            }
            "5" {
                cmd /c "build_tauri.bat /AUTO"
                if ($LASTEXITCODE -ne 0) { Write-Host "[ERROR] build_tauri.bat failed with code $LASTEXITCODE" -ForegroundColor Red }
                Read-Host "Press Enter to return to menu..."
            }
            "6" {
                cmd /c "build_release.bat /AUTO"
                if ($LASTEXITCODE -ne 0) { Write-Host "[ERROR] build_release.bat failed with code $LASTEXITCODE" -ForegroundColor Red }
                Read-Host "Press Enter to return to menu..."
            }
            "7" {
                Invoke-CppSidecarBuild
                Read-Host "Press Enter to return to menu..."
            }
            "8" {
                Write-Host "[*] Exiting launcher smoothly." -ForegroundColor Green
                return
            }
            Default {
                Write-Host "[INVALID] Please choose a number between 1 and 8." -ForegroundColor Yellow
            }
        }
    }
} catch {
    Write-Host ""
    Write-Host "=======================================================================" -ForegroundColor Red
    Write-Host " [CRITICAL ERROR] Build pipeline error: $_" -ForegroundColor Red
    Write-Host "=======================================================================" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}
