@echo off
chcp 65001 >nul
:: AhBi_BaroFix - Tauri v2 Desktop & NSIS Installer Builder
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "AUTO_MODE=0"
if /i "%~1"=="/AUTO" set "AUTO_MODE=1"
if /i "%BUILD_CALLER%"=="MASTER" set "AUTO_MODE=1"

title AhBi_BaroFix - Tauri v2 Builder (v0.72.11)
color 0B

echo =======================================================================
echo         AhBi_BaroFix - TAURI v2 DESKTOP & NSIS BUILDER
echo =======================================================================

for /f "tokens=*" %%V in ('node -e "try { const fs=require('fs'); const txt=fs.readFileSync('docs/PATCH_NOTES.md','utf8'); const m=txt.match(/v\d+\.\d+\.\d+/i); console.log(m ? m[0] : 'v0.72.11'); } catch(e) { console.log('v0.72.11'); }"') do set "PATCH_VERSION=%%V"
if not defined PATCH_VERSION set "PATCH_VERSION=v0.72.11"
echo [*] Target Version: !PATCH_VERSION!

:: Ensure Cargo is on PATH
if exist "%USERPROFILE%\.cargo\bin\cargo.exe" set "PATH=%USERPROFILE%\.cargo\bin;!PATH!"
if defined CARGO_HOME if exist "%CARGO_HOME%\bin\cargo.exe" set "PATH=%CARGO_HOME%\bin;!PATH!"
if exist "%LOCALAPPDATA%\Programs\Rust\bin\cargo.exe" set "PATH=%LOCALAPPDATA%\Programs\Rust\bin;!PATH!"

where cargo >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Rust/Cargo was not found in PATH.
  echo         Install Rust via https://rustup.rs/ and retry.
  if "!AUTO_MODE!"=="0" pause
  exit /b 1
)

:: Sync C++ native sidecar binary into src-tauri\bin\ahbiyout_core.exe
if not exist "bin" mkdir "bin"
if not exist "src-tauri\bin" mkdir "src-tauri\bin"

if not exist "bin\ahbiyout_core.exe" (
  where cl >nul 2>&1
  if !ERRORLEVEL! EQU 0 (
    echo [*] Compiling C++ native sidecar with MSVC...
    cl.exe /O2 /EHsc /Fe:bin\ahbiyout_core.exe src/services/ahbiyout-core.cpp src/native/AhBiTimerOpt.cpp src/native/AhBiShareAcl.cpp src/native/AhBiHiveMount.cpp src/native/AhBiDiskRaw.cpp src/native/AhBiVssLite.cpp src/native/AhBiNetFast.cpp src/native/AhBiAccountSam.cpp src/native/AhBiBcdBoot.cpp src/native/AhBiMemPurge.cpp src/native/AhBiFileUnlock.cpp src/native/AhBiCpuTopology.cpp src/native/AhBiScmOpt.cpp src/native/AhBiEvtClean.cpp src/native/AhBiAudioOpt.cpp src/native/AhBiSysRestore.cpp src/native/AhBiGpuOpt.cpp src/native/AhBiAutoRun.cpp Advapi32.lib Netapi32.lib User32.lib Shell32.lib Winmm.lib Avrt.lib Ole32.lib Ws2_32.lib Iphlpapi.lib Shlwapi.lib Psapi.lib Powrprof.lib Dxgi.lib Version.lib
  ) else (
    where g++ >nul 2>&1
    if !ERRORLEVEL! EQU 0 (
      echo [*] Compiling C++ native sidecar with MinGW g++...
      g++ -O2 -static -std=c++17 src/services/ahbiyout-core.cpp src/native/AhBiTimerOpt.cpp src/native/AhBiShareAcl.cpp src/native/AhBiHiveMount.cpp src/native/AhBiDiskRaw.cpp src/native/AhBiVssLite.cpp src/native/AhBiNetFast.cpp src/native/AhBiAccountSam.cpp src/native/AhBiBcdBoot.cpp src/native/AhBiMemPurge.cpp src/native/AhBiFileUnlock.cpp src/native/AhBiCpuTopology.cpp src/native/AhBiScmOpt.cpp src/native/AhBiEvtClean.cpp src/native/AhBiAudioOpt.cpp src/native/AhBiSysRestore.cpp src/native/AhBiGpuOpt.cpp src/native/AhBiAutoRun.cpp -o bin\ahbiyout_core.exe -ladvapi32 -lnetapi32 -luser32 -lshell32 -luuid -lwinmm -lavrt -lole32 -lws2_32 -liphlpapi -lshlwapi -lpsapi -lpowrprof -ldxgi -lversion
    )
  )
)

if exist "bin\ahbiyout_core.exe" (
  copy /Y "bin\ahbiyout_core.exe" "src-tauri\bin\ahbiyout_core.exe" >nul
  echo [OK] Synced bin\ahbiyout_core.exe -> src-tauri\bin\ahbiyout_core.exe
)

echo.
echo [*] Building Tauri v2 desktop binary and Windows NSIS installer...
call npx tauri build --bundles nsis
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Tauri build failed.
  if "!AUTO_MODE!"=="0" pause
  exit /b 1
)

if not exist "release" mkdir "release"
set "TAURI_SETUP_FOUND="
for %%F in ("src-tauri\target\release\bundle\nsis\*setup*.exe") do (
  set "TAURI_SETUP_FOUND=%%~fF"
)

if exist "src-tauri\target\release\AhBi_BaroFix.exe" (
  copy /Y "src-tauri\target\release\AhBi_BaroFix.exe" "release\AhBi_BaroFix-Tauri-Portable-!PATCH_VERSION!.exe" >nul
  echo [SUCCESS] Tauri Portable Ready: release\AhBi_BaroFix-Tauri-Portable-!PATCH_VERSION!.exe
) else (
  echo [WARNING] Single-file Tauri portable binary was not found in src-tauri\target\release\.
)

if defined TAURI_SETUP_FOUND (
  copy /Y "!TAURI_SETUP_FOUND!" "release\AhBi_BaroFix-Tauri-Setup-!PATCH_VERSION!.exe" >nul
  echo [SUCCESS] Tauri NSIS Setup Ready: release\AhBi_BaroFix-Tauri-Setup-!PATCH_VERSION!.exe
) else (
  echo [WARNING] Tauri binary built, but NSIS setup executable was not found in src-tauri\target\release\bundle\nsis\.
)

if "!AUTO_MODE!"=="0" pause
exit /b 0
