@echo off
setlocal enabledelayedexpansion
title AhBiYout Helper - GitHub Full Release ^& Build Deployment Pipeline (v0.6.0)

echo =======================================================================
echo     AhBiYout Helper - Full Automated Release ^& Build Pipeline
echo =======================================================================
echo.

:: Step 1: Run Full Production Build
echo [*] Step 1/3: Running Production Build Pipeline (npm run build)...
call npm run build
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Build failed! Aborting release pipeline.
  pause
  exit /b 1
)

:: Step 2: Run GitHub Sync Pipeline
echo.
echo [*] Step 2/3: Executing GitHub Sync & Version Tagging...
call github_sync.bat

echo.
echo =======================================================================
echo  [SUCCESS] Full Release & Build Deployment Pipeline Finished!
echo =======================================================================
pause
