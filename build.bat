@echo off
chcp 65001 >nul
:: AhBi_BaroFix - Windows Master Build Launcher
:: Linear Goto Pattern to prevent Windows CMD parsing issues.

setlocal enabledelayedexpansion
cd /d "%~dp0"

title AhBi_BaroFix - Automated Build Suite (v0.6.10)
color 0B

echo =======================================================================
echo               AHBI_BAROFIX - WINDOWS MASTER BUILD SUITE
echo =======================================================================
echo [*] Initializing build launcher...
echo [*] Local Time: %date% %time%
echo.

:: Auto-detect latest SemVer version from docs/PATCH_NOTES.md
set "PATCH_VERSION="
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 goto FALLBACK_VERSION

for /f "tokens=*" %%V in ('node -e "try { const fs=require('fs'); const txt=fs.readFileSync('docs/PATCH_NOTES.md','utf8'); const m=txt.match(/v\d+\.\d+\.\d+/i); console.log(m ? m[0] : 'v0.6.10'); } catch(e) { console.log('v0.6.10'); }"') do set "PATCH_VERSION=%%V"
goto VERSION_DETECTED

:FALLBACK_VERSION
set "PATCH_VERSION=v0.6.10"

:VERSION_DETECTED
if not defined PATCH_VERSION set "PATCH_VERSION=v0.6.10"
set "CLEAN_VERSION=!PATCH_VERSION!"
if "!CLEAN_VERSION:~0,1!"=="v" set "CLEAN_VERSION=!CLEAN_VERSION:~1!"

echo [*] Detected Patch Version: !PATCH_VERSION! (Numeric: !CLEAN_VERSION!)
where node >nul 2>&1
if %ERRORLEVEL% EQU 0 (
  call node scripts/sync_version.js !CLEAN_VERSION! >nul
  echo [OK] SSoT Version synchronized across workspace files.
)
echo =======================================================================

:MENU
echo.
echo =======================================================================
echo              AHBI_BAROFIX - BUILD TARGET SELECTOR
echo =======================================================================
echo  [1] Build All Release Installers ^& Portables (build_release.bat)
echo      - Electron Setup/Portable ^& Tauri v2 Setup/Portable (!PATCH_VERSION!)
echo.
echo  [2] Build Tauri v2 Desktop Setup ^& Portable EXE (build_tauri.bat)
echo      - AhBi_BaroFix-Tauri-Setup-!PATCH_VERSION!.exe ^& Portable
echo.
echo  [3] Build C++ Native Engine Sidecar (ahbiyout_core.exe)
echo      - High-privilege native backend -> bin\ ^& src-tauri\bin\
echo.
echo  [4] Build React / Vite Frontend Assets (build_web.bat)
echo      - Production bundle -> dist\
echo.
echo  [5] Run Verification Checks (Lint, Build, Version Sync, Clean Core)
echo      - Runs tsc --noEmit, Vite build, and PII audit
echo.
echo  [6] Exit Build Suite
echo =======================================================================
set "TARGET_CHOICE="
set /p TARGET_CHOICE="Enter selection [1-6]: "

if "!TARGET_CHOICE!"=="1" goto BUILD_RELEASE_ALL
if "!TARGET_CHOICE!"=="2" goto BUILD_TAURI_ONLY
if "!TARGET_CHOICE!"=="3" goto BUILD_CPP_SIDECAR
if "!TARGET_CHOICE!"=="4" goto BUILD_WEB_ONLY
if "!TARGET_CHOICE!"=="5" goto RUN_VERIFY_CHECKS
if "!TARGET_CHOICE!"=="6" goto END
echo [INVALID] Please select 1, 2, 3, 4, 5, or 6.
goto MENU


:BUILD_RELEASE_ALL
echo.
echo =======================================================================
echo     [1] RUNNING FULL RELEASE BUILDER (build_release.bat /AUTO)
echo =======================================================================
set "BUILD_CALLER=MASTER"
call build_release.bat /AUTO
set "EXIT_CODE=!ERRORLEVEL!"
set "BUILD_CALLER="
if !EXIT_CODE! NEQ 0 echo [ERROR] Release pipeline returned exit code !EXIT_CODE!.
echo.
echo Press any key to return to the Main Menu...
pause
goto MENU


:BUILD_TAURI_ONLY
echo.
echo =======================================================================
echo     [2] BUILDING TAURI v2 DESKTOP & NSIS (build_tauri.bat /AUTO)
echo =======================================================================
set "BUILD_CALLER=MASTER"
call build_tauri.bat /AUTO
set "EXIT_CODE=!ERRORLEVEL!"
set "BUILD_CALLER="
if !EXIT_CODE! NEQ 0 echo [ERROR] Tauri build returned exit code !EXIT_CODE!.
echo.
echo Press any key to return to the Main Menu...
pause
goto MENU


:BUILD_CPP_SIDECAR
echo.
echo =======================================================================
echo     [3] COMPILING C++ NATIVE ENGINE SIDECAR (ahbiyout_core.exe)
echo =======================================================================
set "COMPILER_FOUND=0"
set "BUILD_CMD="

where cl >nul 2>&1
if %ERRORLEVEL% EQU 0 goto USE_MSVC
if defined VCINSTALLDIR goto USE_MSVC

where g++ >nul 2>&1
if %ERRORLEVEL% EQU 0 goto USE_GCC

where clang++ >nul 2>&1
if %ERRORLEVEL% EQU 0 goto USE_CLANG

echo [WARNING] No native C++ compiler (MSVC cl.exe, MinGW g++, or Clang) found in PATH.
echo           Run from Developer Command Prompt for VS or install MinGW/Clang.
goto CPP_DONE

:USE_MSVC
echo [STATUS] MSVC compiler (cl.exe) detected.
set "COMPILER_FOUND=1"
if exist "src\services\ahbiyout_core.rc" rc.exe /nologo /fo ahbiyout_core.res src\services\ahbiyout_core.rc >nul 2>&1
set "RES_PARAM="
if exist "ahbiyout_core.res" set "RES_PARAM=ahbiyout_core.res"
set "BUILD_CMD=cl.exe /O2 /EHsc src/services/ahbiyout-core.cpp src/native/AhBiTimerOpt.cpp src/native/AhBiShareAcl.cpp src/native/AhBiHiveMount.cpp src/native/AhBiDiskRaw.cpp src/native/AhBiVssLite.cpp src/native/AhBiNetFast.cpp src/native/AhBiAccountSam.cpp src/native/AhBiBcdBoot.cpp src/native/AhBiMemPurge.cpp src/native/AhBiFileUnlock.cpp src/native/AhBiCpuTopology.cpp src/native/AhBiScmOpt.cpp src/native/AhBiEvtClean.cpp src/native/AhBiAudioOpt.cpp src/native/AhBiSysRestore.cpp src/native/AhBiGpuOpt.cpp src/native/AhBiAutoRun.cpp !RES_PARAM! /link /out:ahbiyout_core.exe Advapi32.lib Netapi32.lib User32.lib Shell32.lib Winmm.lib Avrt.lib Ole32.lib Ws2_32.lib Iphlpapi.lib Shlwapi.lib Psapi.lib Powrprof.lib Dxgi.lib Version.lib"
goto RUN_CPP_CMD

:USE_GCC
echo [STATUS] MinGW GNU C++ compiler (g++) detected.
set "COMPILER_FOUND=1"
if exist "src\services\ahbiyout_core.rc" windres src\services\ahbiyout_core.rc -O coff -o ahbiyout_core.res >nul 2>&1
set "RES_PARAM="
if exist "ahbiyout_core.res" set "RES_PARAM=ahbiyout_core.res"
set "BUILD_CMD=g++ -O2 -static -std=c++17 src/services/ahbiyout-core.cpp src/native/AhBiTimerOpt.cpp src/native/AhBiShareAcl.cpp src/native/AhBiHiveMount.cpp src/native/AhBiDiskRaw.cpp src/native/AhBiVssLite.cpp src/native/AhBiNetFast.cpp src/native/AhBiAccountSam.cpp src/native/AhBiBcdBoot.cpp src/native/AhBiMemPurge.cpp src/native/AhBiFileUnlock.cpp src/native/AhBiCpuTopology.cpp src/native/AhBiScmOpt.cpp src/native/AhBiEvtClean.cpp src/native/AhBiAudioOpt.cpp src/native/AhBiSysRestore.cpp src/native/AhBiGpuOpt.cpp src/native/AhBiAutoRun.cpp !RES_PARAM! -o ahbiyout_core.exe -ladvapi32 -lnetapi32 -luser32 -lshell32 -luuid -lwinmm -lavrt -lole32 -lws2_32 -liphlpapi -lshlwapi -lpsapi -lpowrprof -ldxgi -lversion"
goto RUN_CPP_CMD

:USE_CLANG
echo [STATUS] Clang compiler (clang++) detected.
set "COMPILER_FOUND=1"
if exist "src\services\ahbiyout_core.rc" (
  llvm-rc src\services\ahbiyout_core.rc /fo ahbiyout_core.res >nul 2>&1 || windres src\services\ahbiyout_core.rc -O coff -o ahbiyout_core.res >nul 2>&1
)
set "RES_PARAM="
if exist "ahbiyout_core.res" set "RES_PARAM=ahbiyout_core.res"
set "BUILD_CMD=clang++ -O2 -std=c++17 src/services/ahbiyout-core.cpp src/native/AhBiTimerOpt.cpp src/native/AhBiShareAcl.cpp src/native/AhBiHiveMount.cpp src/native/AhBiDiskRaw.cpp src/native/AhBiVssLite.cpp src/native/AhBiNetFast.cpp src/native/AhBiAccountSam.cpp src/native/AhBiBcdBoot.cpp src/native/AhBiMemPurge.cpp src/native/AhBiFileUnlock.cpp src/native/AhBiCpuTopology.cpp src/native/AhBiScmOpt.cpp src/native/AhBiEvtClean.cpp src/native/AhBiAudioOpt.cpp src/native/AhBiSysRestore.cpp src/native/AhBiGpuOpt.cpp src/native/AhBiAutoRun.cpp !RES_PARAM! -o ahbiyout_core.exe -ladvapi32 -lnetapi32 -luser32 -lshell32 -luuid -lwinmm -lavrt -lole32 -lws2_32 -liphlpapi -lshlwapi -lpsapi -lpowrprof -ldxgi -lversion"
goto RUN_CPP_CMD

:RUN_CPP_CMD
echo [RUNNING] !BUILD_CMD!
cmd /c !BUILD_CMD!
if %ERRORLEVEL% EQU 0 (
  echo [SUCCESS] Built ahbiyout_core.exe
  if not exist "bin" mkdir "bin"
  copy /Y "ahbiyout_core.exe" "bin\ahbiyout_core.exe" >nul
  if exist "src-tauri" (
    if not exist "src-tauri\bin" mkdir "src-tauri\bin"
    copy /Y "ahbiyout_core.exe" "src-tauri\bin\ahbiyout_core.exe" >nul
    echo [INFO] Copied to bin\ahbiyout_core.exe and src-tauri\bin\ahbiyout_core.exe
  )
) else (
  echo [ERROR] C++ Native compilation failed.
)
if exist "ahbiyout_core.res" del /F /Q "ahbiyout_core.res" >nul 2>&1

:CPP_DONE
echo.
echo Press any key to return to the Main Menu...
pause
goto MENU


:BUILD_WEB_ONLY
echo.
echo =======================================================================
echo     [4] BUILDING FRONTEND BUNDLE (build_web.bat /AUTO)
echo =======================================================================
set "BUILD_CALLER=MASTER"
call build_web.bat /AUTO
set "EXIT_CODE=!ERRORLEVEL!"
set "BUILD_CALLER="
if !EXIT_CODE! NEQ 0 echo [ERROR] Frontend build failed with code !EXIT_CODE!.
echo.
echo Press any key to return to the Main Menu...
pause
goto MENU


:RUN_VERIFY_CHECKS
echo.
echo =======================================================================
echo     [5] VERIFYING LINT, BUILD, VERSION SYNC ^& CLEAN CORE EXPORT
echo =======================================================================
where npm >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] npm is not available in PATH.
  goto VERIFY_DONE
)
call node scripts/sync_version.js
if %ERRORLEVEL% NEQ 0 goto VERIFY_DONE
call npm run lint
if %ERRORLEVEL% NEQ 0 goto VERIFY_DONE
if not defined VITE_PORT set "VITE_PORT=28080"
call npm run build
if %ERRORLEVEL% NEQ 0 goto VERIFY_DONE
if exist "scripts\export_github_core.js" (
  call node scripts/export_github_core.js
  if exist "github_core" rd /S /Q "github_core" >nul 2>&1
)
echo [SUCCESS] All local verification checks passed!

:VERIFY_DONE
echo.
echo Press any key to return to the Main Menu...
pause
goto MENU


:END
echo.
echo =======================================================================
echo [FINISH] Build Suite exited cleanly.
echo =======================================================================
exit /b 0
