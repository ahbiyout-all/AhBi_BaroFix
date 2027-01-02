import React, { useEffect, useRef, useState } from 'react';
import { ThemeConfig } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { systemApi } from '@/services/systemApi';
import { WinpeDialog } from '@/lib/winpeDialog';
import { SYSTEM_ICONS } from '@/components/Icons';

interface FooterProps {
  theme: ThemeConfig;
}

const Footer: React.FC<FooterProps> = ({ theme }) => {
  const { lang, isAdmin, isRamAccelerated, isWinPE: storeIsWinPE } = useAppStore();
  const [isRamCopying, setIsRamCopying] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current !== null) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
    };
  }, []);

  const isNative = typeof window !== 'undefined' && (!!(window as any).electron || !!(window as any).__TAURI_INTERNALS__);
  const isWinPE = Boolean(storeIsWinPE) || (typeof window !== 'undefined' && ((window as any).__IS_WINPE__ === true || (window as any).isWinPE === true));

  const handleRamCopy = async () => {
    if (isRamCopying || countdown !== null) return;
    
    const isOk = await WinpeDialog.confirm(
      lang === 'KO'
       ? "임시 메모리(RAM) 또는 내장 디스크로 앱을 복사하여 즉시 재실행합니다.\nRAM 앱 실행 후 5초 뒤에 현재 원본 앱이 자동으로 종료되며, 이후에는 USB 원본 드라이브를 안전하게 분리하실 수 있습니다.\n진행하시겠습니까?"
       : "Copy the app to RAM/Temp and launch?\nThe original app will automatically close after 5 seconds, allowing you to safely unplug the USB drive.\nProceed?"
    );
    
    if (!isOk) return;
    setIsRamCopying(true);

    let sourceExe = '';
    try {
      const portablePath = await systemApi.getPath('portable-file');
      const exePath = await systemApi.getPath('exe');
      sourceExe = (portablePath && portablePath.length > 3) ? portablePath : exePath;
    } catch (e) {
      console.error("Failed to get exe path", e);
    }

    if (!sourceExe || sourceExe.length < 5) {
      setIsRamCopying(false);
      await WinpeDialog.alert(lang === 'KO' ? "실행 파일을 찾을 수 없습니다. (권한 부족 또는 환경 미지원)" : "Executable path not found or unsupported environment.");
      return;
    }

    const isSetupFile = sourceExe.toLowerCase().includes('setup');
    if (isSetupFile) {
      setIsRamCopying(false);
      await WinpeDialog.alert(
        lang === 'KO'
        ? "컴퓨터 설치용 파일(Setup)은 RAM 가속 실행을 지원하지 않습니다."
        : "RAM Acceleration is not supported for setup/installation files."
      );
      return;
    }

    const script = `
      $ErrorActionPreference = "Stop"
      try {
        $parentExe = @'
${sourceExe}
'@.Trim()
        
        $tempDir = if ("${isWinPE}" -eq "true") { "X:\\Temp\\AhBiYout_RAM" } else { "$env:TEMP\\AhBiYout_RAM" }
        if (!(Test-Path $tempDir)) { New-Item -ItemType Directory -Path $tempDir -Force | Out-Null }
        
        if ($parentExe -match "AhBiYout_RAM") {
           Write-Output "::ERROR::이미 RAM 모드(복사본)로 실행 중입니다. (USB 분리 가능 상태)"
           exit 0
         }
        
        $parentDir = Split-Path -Parent $parentExe
        $leaf = [System.IO.Path]::GetFileName($parentExe)
        $uid = Get-Random -Maximum 9999
        $destDir = Join-Path $tempDir "$($uid)_AhBiYout_RAM"
        if (!(Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
        
        # Copy parent directory contents while skipping nested AhBiYout_RAM artifacts
        Get-ChildItem -LiteralPath $parentDir -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -notmatch 'AhBiYout_RAM' } | Copy-Item -Destination $destDir -Recurse -Force -ErrorAction SilentlyContinue
        
        $dest = Join-Path $destDir $leaf
        if (!(Test-Path $dest)) {
          Write-Output "::ERROR::파일 복사에 실패했습니다 ($dest)"
          exit 0
        }

        # Launch the RAM-accelerated instance (WinPE lacks LUA/RunAs verb)
        if ("${isWinPE}" -eq "true") {
          Start-Process -FilePath $dest -WorkingDirectory $destDir
        } else {
          try {
            Start-Process -FilePath $dest -WorkingDirectory $destDir -Verb RunAs -ErrorAction Stop
          } catch {
            Start-Process -FilePath $dest -WorkingDirectory $destDir
          }
        }

        # Spawn a background fallback killer that closes only the original non-RAM instance if it hasn't exited cleanly
        $killerTemplate = @'
Start-Sleep -Seconds 6
$targetExe = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('__B64_TARGET__'))
try {
  Get-Process | Where-Object { $_.Path -and ($_.Path -ieq $targetExe) -and ($_.Path -notmatch 'AhBiYout_RAM') } | Stop-Process -Force -ErrorAction SilentlyContinue
} catch {}
'@
        $targetB64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($parentExe))
        $killerScript = $killerTemplate.Replace('__B64_TARGET__', $targetB64)
        $killerEncoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($killerScript))
        $psExe = (Get-Process -Id $PID -ErrorAction SilentlyContinue).Path
        if (-not $psExe) { $psExe = "powershell.exe" }
        Start-Process -FilePath $psExe -ArgumentList @("-NoProfile", "-WindowStyle", "Hidden", "-EncodedCommand", $killerEncoded) -WindowStyle Hidden

        Write-Output "SUCCESS"
      } catch {
        Write-Output "::ERROR::$($_.Exception.Message)"
      }
    `;

    const res = await systemApi.runPowerShell(script);
    setIsRamCopying(false);
    
    if (res.success && res.output?.includes("SUCCESS")) {
       // Start 5-second countdown to automatically close original app
       let remaining = 5;
       setCountdown(remaining);
       
       if (countdownTimerRef.current !== null) {
         clearInterval(countdownTimerRef.current);
       }
       countdownTimerRef.current = setInterval(async () => {
         remaining -= 1;
         if (remaining > 0) {
           setCountdown(remaining);
         } else {
           if (countdownTimerRef.current !== null) {
             clearInterval(countdownTimerRef.current);
             countdownTimerRef.current = null;
           }
           setCountdown(0);
           // Terminate the original application process cleanly and safely via multi-tier quit
           try {
             await systemApi.quitApp();
           } catch (e) {
             console.error("quitApp error", e);
           }

           // Native Electron close fallback if not already exiting
           try {
             if (typeof window !== 'undefined' && (window as any).electron && typeof (window as any).electron.quitApp === 'function') {
               (window as any).electron.quitApp();
             }
           } catch (e) {}
         }
       }, 1000);
    } else {
       const errLines = res.output?.split("::ERROR::");
       const err = errLines && errLines.length > 1 ? errLines[1].trim() : res.error || (lang === 'KO' ? "알 수 없는 오류" : "Unknown error");
       await WinpeDialog.alert(lang === 'KO' ? `RAM 복사 및 재실행 실패:\n${err}` : `Run from RAM failed:\n${err}`);
    }
  };

  return (
    <footer className={`min-h-11 py-1.5 ${theme.isLight ? 'bg-white' : 'bg-black'} border-t ${theme.border} px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 font-mono tracking-wider uppercase font-black relative z-40`}>
      {/* Left: Version and Title */}
      <div className="flex gap-3 items-center shrink-0">
        <span className={`${theme.isLight ? 'text-slate-800' : 'text-white'} font-black italic tracking-tighter text-xs`}>
          AhBi_BaroFix v0.72.12
        </span>
        <span className="hidden xl:inline text-slate-500 text-[10px]">
          © AhBiYout · <span className={theme.isLight ? 'text-indigo-600' : 'text-indigo-400'}>(주)청운정보시스템</span>
        </span>
      </div>

      {/* Center: Administrator Privilege Check & RAM Accelerator */}
      <div className="flex items-center justify-center gap-2 sm:gap-3 mx-2">
        {/* Administrator Privilege Status Badge */}
        {isAdmin === true ? (
          <div 
            data-tooltip-title={lang === 'KO' ? '관리자 권한 실행 확인됨 (ADMIN)' : 'Administrator Privileges Confirmed'}
            data-tooltip-desc={lang === 'KO' ? '시스템 관리자(Administrator) 권한으로 안전하게 실행 중입니다. 레지스트리 수정, 서비스 제어, 디스크 및 부팅 복구 도구를 제한 없이 사용할 수 있습니다.' : 'Running with full Administrator privileges. All system optimization and repair tools are unrestricted.'}
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border transition-all cursor-default select-none shadow-sm ${
              theme.isLight
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}
          >
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-sm shadow-emerald-500/50" />
            <SYSTEM_ICONS.Shield className="w-3 h-3 text-emerald-500" />
            <span className="font-black tracking-tight">{lang === 'KO' ? '관리자 권한' : 'ADMIN'}</span>
          </div>
        ) : isAdmin === false ? (
          <button 
            onClick={async () => {
              const ok = await WinpeDialog.confirm(
                lang === 'KO'
                  ? "시스템 최적화, 레지스트리 수정 및 복구 작업을 수행하려면 관리자 권한이 필요합니다.\n관리자 권한(UAC)으로 프로그램을 재실행하시겠습니까?"
                  : "Administrator privileges are required for system modifications.\nRestart with Administrator privileges (UAC)?"
              );
              if (ok) {
                const elevated = await systemApi.restartAsAdmin();
                if (!elevated) {
                  await WinpeDialog.alert(
                    lang === 'KO'
                      ? '관리자 권한 요청에 실패했거나 취소되었습니다. 실행 파일을 마우스 우클릭한 뒤 [관리자 권한으로 실행]을 선택해 주세요.'
                      : 'Failed to elevate privileges or UAC was canceled. Please right-click the executable and choose [Run as Administrator].'
                  );
                }
              }
            }}
            data-tooltip-title={lang === 'KO' ? '일반 권한 실행 중 (클릭하여 승격)' : 'Standard User (Click to Elevate)'}
            data-tooltip-desc={lang === 'KO' ? '현재 일반 사용자 권한으로 실행 중입니다. 클릭하면 UAC 관리자 권한으로 프로그램을 즉시 재실행합니다.' : 'Running with standard user permissions. Click to restart with Administrator privileges.'}
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border transition-all cursor-pointer shadow-sm hover:scale-105 active:scale-95 ${
              theme.isLight
                ? 'bg-rose-50 border-rose-300 text-rose-800 animate-pulse hover:bg-rose-100'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300 animate-pulse hover:bg-rose-500/25'
            }`}
          >
            <SYSTEM_ICONS.Warning className="w-3 h-3 text-rose-500" />
            <span className="font-black tracking-tight">{lang === 'KO' ? '일반 권한 (승격)' : 'USER (Elevate)'}</span>
          </button>
        ) : (
          <div 
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border transition-all ${
              theme.isLight
                ? 'bg-slate-100 border-slate-300 text-slate-600'
                : 'bg-slate-800/40 border-white/5 text-slate-400'
            }`}
          >
            <SYSTEM_ICONS.Refresh className="w-3 h-3 text-slate-400 animate-spin" />
            <span className="font-semibold tracking-tight">{lang === 'KO' ? '권한 확인 중...' : 'Verifying...'}</span>
          </div>
        )}

        {/* RAM Acceleration State or Action Button */}
        {countdown !== null ? (
          <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold animate-pulse shadow-sm shadow-rose-500/20">
            <SYSTEM_ICONS.Refresh className="w-3 h-3 text-rose-400 animate-spin" />
            <span className="text-[9px] tracking-wider uppercase font-black">
              {lang === 'KO' ? `RAM 실행됨 • ${countdown}초 후 원본 앱 종료` : `RAM Active • Closing in ${countdown}s`}
            </span>
          </div>
        ) : isRamAccelerated ? (
          <div className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-black animate-pulse-subtle shadow-sm transition-all border
            ${theme.isLight 
              ? 'bg-amber-500/15 border-amber-500/35 text-amber-800 shadow-amber-500/5' 
              : 'bg-amber-500/10 border-amber-500/20 text-amber-400 shadow-amber-950/20'
            }`}
          >
            <SYSTEM_ICONS.Bolt className={`w-3 h-3 ${theme.isLight ? 'text-amber-600' : 'text-amber-400'} animate-pulse-subtle`} />
            <span className="text-[9px] tracking-wider uppercase font-extrabold">
              {lang === 'KO' ? 'RAM 가속 활성' : 'RAM ACCELERATED'}
            </span>
          </div>
        ) : isNative ? (
          <button 
            onClick={handleRamCopy}
            disabled={isRamCopying || countdown !== null}
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${
              isRamCopying 
                ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20 opacity-50' 
                : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30 hover:bg-indigo-500/20 hover:border-indigo-500/50 hover:scale-105 active:scale-95'
            }`}
            title={lang === 'KO' ? '임시 메모리(RAM)로 복사하여 실행 후 5초 뒤 원본 앱 자동 종료 (USB 분리 가능)' : 'Run from RAM memory and auto-close original app in 5s'}
          >
            <div className={`p-0.5 rounded-md ${isRamCopying ? 'animate-spin' : ''}`}>
              {isRamCopying ? <SYSTEM_ICONS.Refresh className="w-2.5 h-2.5" /> : <SYSTEM_ICONS.Bolt className="w-2.5 h-2.5 text-indigo-400" />}
            </div>
            <span>{lang === 'KO' ? 'RAM 가속 복사' : 'RAM ACCELERATE'}</span>
          </button>
        ) : null}
      </div>

      {/* Right: External links and developer badge */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0 justify-end">
        {/* Company Website Link */}
        <a 
          href="https://www.cisnet.co.kr" 
          target="_blank" 
          rel="noopener noreferrer" 
          className={`px-2 py-0.5 rounded border transition-all text-[10px] font-bold flex items-center gap-1 no-drag ${
            theme.isLight 
              ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200' 
              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
          }`}
          title={lang === 'KO' ? '(주)청운정보시스템 (https://www.cisnet.co.kr)' : 'CISNET (https://www.cisnet.co.kr)'}
        >
          <span>CISNET</span>
          <span className="text-[9px] opacity-60 hidden sm:inline">(주)청운정보시스템</span>
        </a>

        {/* Google Blog Link */}
        <a 
          href="https://ahbiyoutvibe.blogspot.com/" 
          target="_blank" 
          rel="noopener noreferrer" 
          className={`px-2 py-0.5 rounded border transition-all text-[10px] font-bold flex items-center gap-1 no-drag ${
            theme.isLight 
              ? 'bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100' 
              : 'bg-orange-500/10 border-orange-500/20 text-orange-400 hover:bg-orange-500/20'
          }`}
          title={lang === 'KO' ? '공식 구글 블로그 (AhBiYout)' : 'Official Google Blog (AhBiYout)'}
        >
          <span>Blog</span>
          <span className="text-[9px] opacity-60 hidden sm:inline">블로그</span>
        </a>

        {/* GitHub Repository Link */}
        <a 
          href="https://github.com/AhBiYout-all/AhBi_BaroFix" 
          target="_blank" 
          rel="noopener noreferrer" 
          className={`px-2 py-0.5 rounded border transition-all text-[10px] font-bold flex items-center gap-1 no-drag ${
            theme.isLight 
              ? 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200' 
              : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-300 hover:bg-indigo-500/20 hover:text-white'
          }`}
          title="GitHub: AhBiYout-all/AhBi_BaroFix"
        >
          <span>GitHub</span>
          <span className="text-[9px] opacity-60 hidden sm:inline">저장소</span>
        </a>

        {/* Developer Badge */}
        <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[10px] font-extrabold">
          <span className="text-[9px] text-slate-400">{lang === 'KO' ? '개발자:' : 'Dev:'}</span>
          <span>AhBiYout</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;

