@echo off
chcp 65001 >nul
:: AHBIYOUT HELPER - MODULAR WEB FRONTEND BUNDLE PIPELINE
:: Language: English / Korean
:: Module: Part 2 - React / Vite Production Assets

setlocal enabledelayedexpansion
cd /d "%~dp0"

title AhBiYout Helper - Frontend Web Bundler
color 0B

echo =======================================================================
echo          [PART 2] REACT / VITE PRODUCTION ASSET BUILD PIPELINE
echo =======================================================================
echo [*] Initializing frontend bundle...
echo [*] Working Directory: %CD%
echo =======================================================================

where node >nul 2>&1
if %ERRORLEVEL% EQU 0 goto NODE_DETECTED
echo [ERROR] Node.js is not installed or not present in system PATH.
goto WEB_ERROR_EXIT

:NODE_DETECTED
where npm >nul 2>&1
if %ERRORLEVEL% EQU 0 goto NPM_DETECTED
echo [ERROR] npm is not installed or not present in system PATH.
goto WEB_ERROR_EXIT

:NPM_DETECTED

if not exist "node_modules" goto RUN_NPM_INSTALL
goto RUN_VITE_BUILD

:RUN_NPM_INSTALL
echo [*] Restoring npm dependencies...
call npm install
if %ERRORLEVEL% NEQ 0 echo [WARNING] npm install reported non-zero return code. Continuing...

:RUN_VITE_BUILD
echo.
if not defined VITE_PORT set "VITE_PORT=28080"
echo [*] Bundling React frontend assets via Vite (npm run build) on Port: !VITE_PORT!...
call npm run build
if %ERRORLEVEL% NEQ 0 goto VITE_FAILED

if not exist "dist\index.html" goto DIST_VERIFY_FAILED

if not exist "release" mkdir "release"
if not exist "release\web" mkdir "release\web"
xcopy /E /I /Y "dist" "release\web" >nul 2>&1

echo.
echo [OK] Production assets compiled to dist\ and staged to release\web\:
echo      ├── release\web\index.html
echo      └── release\web\assets\
echo.
echo =======================================================================
echo [SUCCESS] [PART 2] Web Frontend Production Assets Ready!
echo =======================================================================
if "%BUILD_CALLER%"=="MASTER" exit /b 0
echo Press any key to exit...
pause
exit /b 0

:DIST_VERIFY_FAILED
echo [ERROR] dist\index.html was not generated after build.
goto WEB_ERROR_EXIT

:VITE_FAILED
echo [ERROR] Vite build stage (npm run build) returned an error code.
goto WEB_ERROR_EXIT

:WEB_ERROR_EXIT
echo.
echo =======================================================================
echo [ERROR] [PART 2] Web Frontend build failed.
echo =======================================================================
if "%BUILD_CALLER%"=="MASTER" exit /b 1
echo Press any key to return...
pause
exit /b 1
