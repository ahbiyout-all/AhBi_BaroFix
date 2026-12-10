@echo off
chcp 65001 >nul
:: AHBIYOUT HELPER - AUTOMATED ONE-CLICK RELEASE BUILD SCRIPT
:: Language: English / Korean
:: Description: Crash-proof, linear execution one-click release builder preventing window closure.

setlocal enabledelayedexpansion

:: Ensure script operates in its containing directory
cd /d "%~dp0"

title AhBiYout Helper - Automated Release Builder
color 0A

echo =======================================================================
echo         AHBIYOUT HELPER - AUTOMATED ONE-CLICK RELEASE BUILDER
echo =======================================================================
echo [*] Initializing automated build release pipeline...
echo [*] Local Time: %date% %time%
echo =======================================================================

:: 1. AUTO-EXTRACT VERSION FROM PATCH NOTES (Linear pattern)
set "PATCH_VERSION="
where node >nul 2>&1
if %ERRORLEVEL% EQU 0 goto NODE_RELEASE_OK
echo [ERROR] Node.js is required to run the automated build pipeline.
goto RELEASE_ERROR_PAUSE

:NODE_RELEASE_OK

for /f "tokens=*" %%V in ('node -e "try { const fs=require('fs'); const txt=fs.readFileSync('docs/PATCH_NOTES.md','utf8'); const m=txt.match(/v\d+\.\d+\.\d+/i); if(m && m.length>0) { console.log(m[0]); } else { console.log('v0.3.1'); } } catch(e) { console.log('v0.3.1'); }"') do set "PATCH_VERSION=%%V"

if not defined PATCH_VERSION set "PATCH_VERSION=v0.3.1"

set "CLEAN_VERSION=!PATCH_VERSION!"
if "!CLEAN_VERSION:~0,1!"=="v" set "CLEAN_VERSION=!CLEAN_VERSION:~1!"

echo [*] Extracted Version from docs/PATCH_NOTES.md: !PATCH_VERSION!
echo [*] Synchronizing package.json version to !CLEAN_VERSION!...
set "TARGET_PKG_VER=!CLEAN_VERSION!"
node -e "try { const fs=require('fs'); const ver=process.env.TARGET_PKG_VER; if(ver) { const pkg=JSON.parse(fs.readFileSync('package.json','utf8')); pkg.version=ver; fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2)); console.log('[OK] Synced package.json version to ' + ver); } } catch(e) { console.error(e); }"

:: 2. SCAN & COMPILE C++ NATIVE SIDECAR
echo.
echo [*] Scanning C++ compiler environment...
set BUILD_CMD=
where cl >nul 2>&1
if %ERRORLEVEL% EQU 0 goto FOUND_CL
where g++ >nul 2>&1
if %ERRORLEVEL% EQU 0 goto FOUND_GPP
goto NO_CPP_RELEASE

:FOUND_CL
set "BUILD_CMD=cl.exe /O2 /EHsc src/services/ahbiyout-core.cpp src/native/AhBiTimerOpt.cpp src/native/AhBiShareAcl.cpp src/native/AhBiHiveMount.cpp src/native/AhBiDiskRaw.cpp src/native/AhBiVssLite.cpp src/native/AhBiNetFast.cpp src/native/AhBiAccountSam.cpp src/native/AhBiBcdBoot.cpp src/native/AhBiMemPurge.cpp src/native/AhBiFileUnlock.cpp src/native/AhBiCpuTopology.cpp src/native/AhBiScmOpt.cpp src/native/AhBiEvtClean.cpp src/native/AhBiAudioOpt.cpp src/native/AhBiSysRestore.cpp src/native/AhBiGpuOpt.cpp src/native/AhBiAutoRun.cpp /link /out:ahbiyout_core.exe Advapi32.lib Netapi32.lib User32.lib Shell32.lib Winmm.lib Avrt.lib Ole32.lib Ws2_32.lib Iphlpapi.lib Shlwapi.lib Psapi.lib Powrprof.lib Dxgi.lib Version.lib"
goto DO_CPP_RELEASE

:FOUND_GPP
set "BUILD_CMD=g++ -O2 -static -std=c++17 src/services/ahbiyout-core.cpp src/native/AhBiTimerOpt.cpp src/native/AhBiShareAcl.cpp src/native/AhBiHiveMount.cpp src/native/AhBiDiskRaw.cpp src/native/AhBiVssLite.cpp src/native/AhBiNetFast.cpp src/native/AhBiAccountSam.cpp src/native/AhBiBcdBoot.cpp src/native/AhBiMemPurge.cpp src/native/AhBiFileUnlock.cpp src/native/AhBiCpuTopology.cpp src/native/AhBiScmOpt.cpp src/native/AhBiEvtClean.cpp src/native/AhBiAudioOpt.cpp src/native/AhBiSysRestore.cpp src/native/AhBiGpuOpt.cpp src/native/AhBiAutoRun.cpp -o ahbiyout_core.exe -ladvapi32 -lnetapi32 -luser32 -lshell32 -luuid -lwinmm -lavrt -lole32 -lws2_32 -liphlpapi -lshlwapi -lpsapi -lpowrprof -ldxgi -lversion"
goto DO_CPP_RELEASE

:DO_CPP_RELEASE
echo [*] Compiling C++ Sidecar binary...
echo [RUNNING] !BUILD_CMD!
cmd /c !BUILD_CMD!
if not exist "bin" mkdir bin
if exist "ahbiyout_core.exe" copy /Y ahbiyout_core.exe bin\ahbiyout_core.exe >nul
if exist "ahbiyout_core.exe" echo [OK] Native C++ sidecar compiled and placed in bin\ahbiyout_core.exe
goto CPP_RELEASE_DONE

:NO_CPP_RELEASE
echo [INFO] No primary C++ compiler detected. Invoking build_cpp.bat fallback engine...
set "BUILD_CALLER=MASTER"
call build_cpp.bat
set "BUILD_CALLER="
goto CPP_RELEASE_DONE

:CPP_RELEASE_DONE

:: 3. NPM INSTALL ^& VITE PRODUCTION BUILD
echo.
echo [*] Resolving frontend dependencies and compiling React production assets...
call npm install
if %ERRORLEVEL% NEQ 0 echo [WARNING] npm install reported non-zero code. Attempting to build...

if not defined VITE_PORT set "VITE_PORT=28080"
echo [*] Building production bundle with target Port: !VITE_PORT!...
call npm run build
if %ERRORLEVEL% EQU 0 goto VITE_RELEASE_OK
echo [ERROR] Vite production build failed.
goto RELEASE_ERROR_PAUSE

:VITE_RELEASE_OK

:: 4. PREPARE SEPARATED MICRO-APP MODULES & NATIVE SIDECAR FOR EMBEDDING
echo.
echo [*] Preparing separated micro-app modules in root modules\ and bin\...
if not exist "modules" mkdir "modules"
if not exist "bin" mkdir "bin"

:: Copy sidecar binary to root bin\
if exist "ahbiyout_core.exe" copy /Y "ahbiyout_core.exe" "bin\ahbiyout_core.exe" >nul

:: 4. BUILD ULTRA-LIGHTWEIGHT STANDALONE SUITE (AhBiYout_AllInOne.exe)
echo.
echo [*] Compiling ultra-lightweight standalone AhBiYout_AllInOne.exe...
set "BUILD_CALLER=MASTER"
call build_tauri_modules.bat
set "BUILD_CALLER="
if exist "release\AhBiYout_AllInOne.exe" goto TAURI_RELEASE_OK

echo [INFO] Tauri builder not available or failed. Falling back to electron builder...
call build_modules.bat

:TAURI_RELEASE_OK

:: 5. ELECTRON INSTALLER / STANDALONE PACKAGING
echo.
echo [*] Packaging installer and standalone artifacts with electron-builder...
call npm run electron:build
if %ERRORLEVEL% NEQ 0 echo [WARNING] electron-builder returned non-zero exit code. Checking available outputs...

:: 6. STRICT SINGLE-FILE PLACEMENT (ZERO DUPLICATES ACROSS RELEASE SUBFOLDERS)
echo.
echo [*] Placing unique artifacts into dedicated subfolders (release\)...
if not exist "release\installer" mkdir "release\installer"
if not exist "release\modules" mkdir "release\modules"
if not exist "release\bin" mkdir "release\bin"
if not exist "release\web" mkdir "release\web"

:: 6-1. Setup Installer (Single Canonical File in release\installer\)
if exist "release\AhBiYout-Helper-Setup.exe" (
    move /Y "release\AhBiYout-Helper-Setup.exe" "release\installer\AhBiYout-Helper-Setup-!PATCH_VERSION!.exe" >nul
) else if exist "release\AhBiYout-Helper-Setup-!CLEAN_VERSION!.exe" (
    move /Y "release\AhBiYout-Helper-Setup-!CLEAN_VERSION!.exe" "release\installer\AhBiYout-Helper-Setup-!PATCH_VERSION!.exe" >nul
)
if exist "release\installer\AhBiYout-Helper-Setup.exe" del /F /Q "release\installer\AhBiYout-Helper-Setup.exe" >nul 2>&1

:: 6-2. Portable Launcher (Single Canonical File in release\installer\)
if exist "release\AhBiYout-Helper-Portable.exe" (
    move /Y "release\AhBiYout-Helper-Portable.exe" "release\installer\AhBiYout-Helper-Portable-!PATCH_VERSION!.exe" >nul
) else if exist "release\AhBiYout-Helper-Portable-!CLEAN_VERSION!.exe" (
    move /Y "release\AhBiYout-Helper-Portable-!CLEAN_VERSION!.exe" "release\installer\AhBiYout-Helper-Portable-!PATCH_VERSION!.exe" >nul
)
if exist "release\installer\AhBiYout-Helper-Portable.exe" del /F /Q "release\installer\AhBiYout-Helper-Portable.exe" >nul 2>&1
if exist "release\installer\AhBiYout-Helper.exe" del /F /Q "release\installer\AhBiYout-Helper.exe" >nul 2>&1
if exist "release\installer\AhBiYoutHelper.exe" del /F /Q "release\installer\AhBiYoutHelper.exe" >nul 2>&1
if exist "release\installer\AhBiYoutHelper-!PATCH_VERSION!.exe" del /F /Q "release\installer\AhBiYoutHelper-!PATCH_VERSION!.exe" >nul 2>&1
if exist "release\installer\AhBiYout-Helper-!PATCH_VERSION!.exe" del /F /Q "release\installer\AhBiYout-Helper-!PATCH_VERSION!.exe" >nul 2>&1

:: 6-3. Standalone All-in-One Suite (Single Canonical File in release\modules\)
if not exist "release\modules\AhBiYout_AllInOne.exe" (
    if exist "modules\AhBiYout_AllInOne.exe" copy /Y "modules\AhBiYout_AllInOne.exe" "release\modules\AhBiYout_AllInOne.exe" >nul
    if exist "release\AhBiYout_AllInOne.exe" move /Y "release\AhBiYout_AllInOne.exe" "release\modules\AhBiYout_AllInOne.exe" >nul
)

:: 6-4. Native Sidecar (Single Canonical File in release\bin\)
if not exist "release\bin\ahbiyout_core.exe" (
    if exist "bin\ahbiyout_core.exe" copy /Y "bin\ahbiyout_core.exe" "release\bin\ahbiyout_core.exe" >nul
    if exist "release\ahbiyout_core.exe" move /Y "release\ahbiyout_core.exe" "release\bin\ahbiyout_core.exe" >nul
)

:: 6-5. Web Frontend Assets (release\web\)
if exist "dist" xcopy /E /I /Y "dist" "release\web" >nul 2>&1

:: 6-6. Cleanup any loose binaries in release\ root (Zero Duplicates Policy)
for %%F in (release\*.exe) do (
    del /F /Q "%%F" >nul 2>&1
)
if exist "release\win-unpacked" rd /S /Q "release\win-unpacked" >nul 2>&1
if exist "release\modules\allinone" rd /S /Q "release\modules\allinone" >nul 2>&1

echo.
echo =======================================================================
echo         [ARTIFACTS IN DEDICATED SUBFOLDERS: %CD%\release\]
echo =======================================================================
echo [*] Organized Directory Architecture:
echo     📁 release\
echo     ├── 📁 installer\ (Windows Setup and Portable Installers)
echo     ├── 📁 modules\   (AhBiYout_AllInOne.exe Master Suite)
echo     ├── 📁 bin\       (Native C++ Core and Dependencies)
echo     └── 📁 web\       (Production Frontend Bundle Assets)
echo =======================================================================
echo [BUILD COMPLETE] Release packaging finished!
echo [*] Target Version Tag: !PATCH_VERSION!
echo [*] Single Unified Output Directory: release\
echo =======================================================================
echo.
echo [*] Opening release folder in Windows File Explorer...
start "" explorer.exe release
echo.
echo Press any key to exit this window...
pause
exit /b 0

:RELEASE_ERROR_PAUSE
echo.
echo =======================================================================
echo [CRITICAL ERROR] The release build pipeline encountered an issue.
echo =======================================================================
echo Window Keep-Alive: Window will not close automatically.
echo Please review the error messages above.
echo Press any key to exit...
pause
exit /b 1
