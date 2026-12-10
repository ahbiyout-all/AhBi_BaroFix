@echo off
setlocal enabledelayedexpansion
title AhBiYout Helper - GitHub One-Click Auto Commit ^& Sync Engine (v0.3.0)

echo =======================================================================
echo     AhBiYout Helper - GitHub One-Click Auto Commit ^& Push Engine
echo =======================================================================
echo.

:: Step 1: Detect Version ^& Sync SSoT Across All Files
echo [*] Step 1/4: Synchronizing SSoT SemVer 2.0.0 Version Across All Files...
where node >nul 2>&1
if %ERRORLEVEL% EQU 0 (
  node scripts/sync_version.js
) else (
  echo [!] Node.js not detected in PATH.
)

:: Extract current version tag
for /f "tokens=*" %%V in ('node -e "try { const fs=require('fs'); const txt=fs.readFileSync('package.json','utf8'); const p=JSON.parse(txt); console.log('v' + p.version); } catch(e) { console.log('v0.3.0'); }"') do set "VER_TAG=%%V"
if not defined VER_TAG set "VER_TAG=v0.3.0"

echo.
echo [*] Target Version Tag Detected: !VER_TAG!
echo.

:: Step 2: Clean Core Staging
echo [*] Step 2/4: Exporting Clean Core Staging Assets to github_core/...
call prepare_github_core.bat

:: Step 3: Git Staging & Forced Inclusion
echo.
echo [*] Step 3/4: Staging Git Files and Forcing Modules Staging...
git status >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo [!] Warning: Not a Git repository or Git is not installed in current directory.
  echo [!] Initializing Git repository...
  git init
  git remote add origin https://github.com/AhBiYout-all/AhBiYout-Helper.git >nul 2>&1
)

git add .
git add -f src/modules >nul 2>&1
git add -f public/module-manifest.json >nul 2>&1

:: Step 4: Commit & Push to Remote Origin & Release Tag
echo.
echo [*] Step 4/4: Committing Changes and Pushing to GitHub...
set /p COMMIT_MSG="[?] Enter commit message (Default: AhBiYout Helper !VER_TAG! Update): "
if "!COMMIT_MSG!"=="" set "COMMIT_MSG=AhBiYout Helper !VER_TAG! Update"

git commit -m "!COMMIT_MSG!"
git branch -M main >nul 2>&1
git push -u origin main

echo.
echo [*] Creating and Pushing Git Release Tag (!VER_TAG!)...
git tag -a "!VER_TAG!" -m "AhBiYout Helper Release !VER_TAG!" >nul 2>&1
git push origin "!VER_TAG!" >nul 2>&1

echo.
echo =======================================================================
echo  [SUCCESS] GitHub Sync & Release Tag (!VER_TAG!) Push Completed!
echo =======================================================================
pause
