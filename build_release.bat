@echo off
chcp 65001 >nul
:: AhBi_BaroFix - Automated One-Click Windows Release Builder
:: Outputs Electron & Tauri v2 Unpacked Multi-File NSIS Setup Installers and Single-File Portable EXEs

setlocal enabledelayedexpansion
cd /d "%~dp0"

set "AUTO_MODE=0"
if /i "%~1"=="/AUTO" set "AUTO_MODE=1"
if /i "%BUILD_CALLER%"=="MASTER" set "AUTO_MODE=1"

title AhBi_BaroFix - Automated Release Builder (v0.72.12)
color 0A

echo =======================================================================
echo         AhBi_BaroFix - AUTOMATED INSTALLER ^& PORTABLE BUILDER
echo =======================================================================
echo [*] Initializing release pipeline...
echo [*] Local Time: %date% %time%
echo =======================================================================

where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Node.js is required to run the release pipeline.
  if "!AUTO_MODE!"=="0" pause
  exit /b 1
)

for /f "tokens=*" %%V in ('node -e "try { const fs=require('fs'); const txt=fs.readFileSync('docs/PATCH_NOTES.md','utf8'); const m=txt.match(/v\d+\.\d+\.\d+/i); console.log(m ? m[0] : 'v0.72.12'); } catch(e) { console.log('v0.72.12'); }"') do set "PATCH_VERSION=%%V"
if not defined PATCH_VERSION set "PATCH_VERSION=v0.72.12"

echo [*] Detected Patch Version: !PATCH_VERSION!
node scripts/sync_version.js !PATCH_VERSION!
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Version synchronization failed.
  if "!AUTO_MODE!"=="0" pause
  exit /b 1
)

echo.
echo [*] Checking C++ compiler for native sidecar (ahbiyout_core.exe)...
if not exist "bin" mkdir "bin"
where cl >nul 2>&1
if %ERRORLEVEL% EQU 0 (
  cl.exe /O2 /EHsc /Fe:bin\ahbiyout_core.exe src/services/ahbiyout-core.cpp src/native/AhBiTimerOpt.cpp src/native/AhBiShareAcl.cpp src/native/AhBiHiveMount.cpp src/native/AhBiDiskRaw.cpp src/native/AhBiVssLite.cpp src/native/AhBiNetFast.cpp src/native/AhBiAccountSam.cpp src/native/AhBiBcdBoot.cpp src/native/AhBiMemPurge.cpp src/native/AhBiFileUnlock.cpp src/native/AhBiCpuTopology.cpp src/native/AhBiScmOpt.cpp src/native/AhBiEvtClean.cpp src/native/AhBiAudioOpt.cpp src/native/AhBiSysRestore.cpp src/native/AhBiGpuOpt.cpp src/native/AhBiAutoRun.cpp Advapi32.lib Netapi32.lib User32.lib Shell32.lib Winmm.lib Avrt.lib Ole32.lib Ws2_32.lib Iphlpapi.lib Shlwapi.lib Psapi.lib Powrprof.lib Dxgi.lib Version.lib
) else (
  where g++ >nul 2>&1
  if %ERRORLEVEL% EQU 0 (
    g++ -O2 -static -std=c++17 src/services/ahbiyout-core.cpp src/native/AhBiTimerOpt.cpp src/native/AhBiShareAcl.cpp src/native/AhBiHiveMount.cpp src/native/AhBiDiskRaw.cpp src/native/AhBiVssLite.cpp src/native/AhBiNetFast.cpp src/native/AhBiAccountSam.cpp src/native/AhBiBcdBoot.cpp src/native/AhBiMemPurge.cpp src/native/AhBiFileUnlock.cpp src/native/AhBiCpuTopology.cpp src/native/AhBiScmOpt.cpp src/native/AhBiEvtClean.cpp src/native/AhBiAudioOpt.cpp src/native/AhBiSysRestore.cpp src/native/AhBiGpuOpt.cpp src/native/AhBiAutoRun.cpp -o bin\ahbiyout_core.exe -ladvapi32 -lnetapi32 -luser32 -lshell32 -luuid -lwinmm -lavrt -lole32 -lws2_32 -liphlpapi -lshlwapi -lpsapi -lpowrprof -ldxgi -lversion
  ) else (
    echo [INFO] No C++ compiler in PATH. Continuing with existing bin\ahbiyout_core.exe if present.
  )
)

echo.
echo [*] Installing Node dependencies and building frontend (npm run build)...
call npm install
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] npm install failed.
  if "!AUTO_MODE!"=="0" pause
  exit /b 1
)
if not defined VITE_PORT set "VITE_PORT=28080"
call npm run build
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Frontend build failed.
  if "!AUTO_MODE!"=="0" pause
  exit /b 1
)

echo.
echo [*] Packaging Unpacked Multi-File NSIS Installer and Portable EXE...
call npx electron-builder --win nsis portable
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] electron-builder failed.
  if "!AUTO_MODE!"=="0" pause
  exit /b 1
)

if not exist "release\installer" mkdir "release\installer"
if not exist "release\portable" mkdir "release\portable"
for %%F in (release\AhBi_BaroFix-Setup*.exe) do (
  move /Y "%%F" "release\installer\AhBi_BaroFix-Setup-!PATCH_VERSION!.exe" >nul
)
for %%F in (release\AhBi_BaroFix-Portable*.exe) do (
  move /Y "%%F" "release\portable\AhBi_BaroFix-Portable-!PATCH_VERSION!.exe" >nul
)

if exist "%USERPROFILE%\.cargo\bin\cargo.exe" set "PATH=%USERPROFILE%\.cargo\bin;!PATH!"
where cargo >nul 2>&1
if %ERRORLEVEL% EQU 0 (
  echo.
  echo [*] Rust/Cargo detected. Building Tauri v2 Setup ^& Portable EXE...
  call build_tauri.bat /AUTO
  if !ERRORLEVEL! NEQ 0 (
    echo [WARNING] Tauri v2 build failed with exit code !ERRORLEVEL!.
  ) else (
    if exist "release\AhBi_BaroFix-Tauri-Setup-!PATCH_VERSION!.exe" (
      move /Y "release\AhBi_BaroFix-Tauri-Setup-!PATCH_VERSION!.exe" "release\installer\AhBi_BaroFix-Tauri-Setup-!PATCH_VERSION!.exe" >nul
    )
    if exist "release\AhBi_BaroFix-Tauri-Portable-!PATCH_VERSION!.exe" (
      move /Y "release\AhBi_BaroFix-Tauri-Portable-!PATCH_VERSION!.exe" "release\portable\AhBi_BaroFix-Tauri-Portable-!PATCH_VERSION!.exe" >nul
    )
  )
) else (
  echo [INFO] Rust/Cargo not detected locally; skipped Tauri build.
)

echo.
echo =======================================================================
echo  [SUCCESS] Release Artifacts Ready:
echo   - release\installer\AhBi_BaroFix-Setup-!PATCH_VERSION!.exe
echo   - release\portable\AhBi_BaroFix-Portable-!PATCH_VERSION!.exe
if exist "release\installer\AhBi_BaroFix-Tauri-Setup-!PATCH_VERSION!.exe" echo   - release\installer\AhBi_BaroFix-Tauri-Setup-!PATCH_VERSION!.exe
if exist "release\portable\AhBi_BaroFix-Tauri-Portable-!PATCH_VERSION!.exe" echo   - release\portable\AhBi_BaroFix-Tauri-Portable-!PATCH_VERSION!.exe
echo =======================================================================
if "!AUTO_MODE!"=="0" pause
exit /b 0
