@echo off
chcp 65001 >nul
:: AhBi_BaroFix - React / Vite Frontend Production Bundler
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "AUTO_MODE=0"
if /i "%~1"=="/AUTO" set "AUTO_MODE=1"
if /i "%BUILD_CALLER%"=="MASTER" set "AUTO_MODE=1"

title AhBi_BaroFix - Frontend Web Bundler
color 0B

echo =======================================================================
echo            REACT / VITE PRODUCTION ASSET BUILD PIPELINE
echo =======================================================================
echo [*] Working Directory: %CD%
echo =======================================================================

where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Node.js is not installed or not present in system PATH.
  goto WEB_ERROR_EXIT
)

where npm >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] npm is not installed or not present in system PATH.
  goto WEB_ERROR_EXIT
)

if not exist "node_modules" (
  echo [*] Installing npm dependencies...
  call npm install
  if !ERRORLEVEL! NEQ 0 goto WEB_ERROR_EXIT
)

if not defined VITE_PORT set "VITE_PORT=28080"
echo [*] Bundling React frontend assets via Vite (VITE_PORT=!VITE_PORT!)...
call npm run build
if %ERRORLEVEL% NEQ 0 goto WEB_ERROR_EXIT

if not exist "dist\index.html" (
  echo [ERROR] dist\index.html was not generated after build.
  goto WEB_ERROR_EXIT
)

echo.
echo [OK] Production assets compiled cleanly to dist\:
echo      ├── dist\index.html
echo      └── dist\assets\
echo =======================================================================
if "!AUTO_MODE!"=="0" pause
exit /b 0

:WEB_ERROR_EXIT
echo.
echo =======================================================================
echo [ERROR] Web Frontend build failed.
echo =======================================================================
if "!AUTO_MODE!"=="0" pause
exit /b 1
