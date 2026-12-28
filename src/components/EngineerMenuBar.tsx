import React, { useEffect, useRef, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { useModalStore } from '@/store/useModalStore';
import { systemApi } from '@/services/systemApi';
import { getRuntimeScanContext } from '@/services/windowsAutoScanner';
import { gitHubUpdaterService, UpdateBadgeSnapshot } from '@/services/gitHubUpdaterService';
import { THEMES } from '@/constants';
import {
  Sun,
  Moon,
  ZoomIn,
  ZoomOut,
  Minus,
  Square,
  Copy,
  X,
  Download,
  Sparkles,
  SlidersHorizontal,
  Settings,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

interface EngineerMenuBarProps {
  lang: 'KO' | 'EN';
  runSystemAction?: any;
  addLog?: (msg: string, type?: 'info' | 'error' | 'success' | 'warning' | 'command') => void;
  createRestorePoint?: (silent?: boolean) => Promise<boolean>;
  onQuit?: () => void;
}

export const EngineerMenuBar: React.FC<EngineerMenuBarProps> = ({
  lang,
  addLog,
  createRestorePoint,
  onQuit
}) => {
  const {
    themeId,
    setThemeId,
    uiScale,
    setUiScale,
    uiMode,
    setUiMode,
    targetDrive,
    activeTaskLock,
    setActiveTaskLock,
    setStatusBanner
  } = useAppStore();
  const { openModal } = useModalStore();
  const isActionLocked = Boolean(activeTaskLock);

  const isElectron = typeof window !== 'undefined' && Boolean(window.electron);
  const [isWindowMaximized, setIsWindowMaximized] = useState(false);
  const [updateSnapshot, setUpdateSnapshot] = useState<UpdateBadgeSnapshot>(() =>
    gitHubUpdaterService.getUpdateSnapshot()
  );
  const [restoreState, setRestoreState] = useState<'idle' | 'creating' | 'success' | 'error'>('idle');
  const restoreBusyRef = useRef(false);
  const mountedRef = useRef(true);
  const restoreResetTimerRef = useRef<number | null>(null);

  const runtimeCtx = getRuntimeScanContext(targetDrive);
  const isRestoreUnavailable = runtimeCtx.isWinPE || runtimeCtx.isOfflineTarget;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (restoreResetTimerRef.current !== null) {
        window.clearTimeout(restoreResetTimerRef.current);
        restoreResetTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const unsubscribe = gitHubUpdaterService.subscribeUpdateState(setUpdateSnapshot);
    return unsubscribe;
  }, []);

  const scheduleRestoreReset = () => {
    if (restoreResetTimerRef.current !== null) {
      window.clearTimeout(restoreResetTimerRef.current);
    }
    restoreResetTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setRestoreState('idle');
      restoreResetTimerRef.current = null;
    }, 4500);
  };

  const handleCreateRestorePoint = async () => {
    if (restoreBusyRef.current || isActionLocked || isRestoreUnavailable || !createRestorePoint) {
      return;
    }
    restoreBusyRef.current = true;
    if (mountedRef.current) setRestoreState('creating');
    const isKoMode = lang === 'KO';
    setActiveTaskLock({
      source: 'system',
      labelKo: 'Windows 시스템 복원 지점 생성 중...',
      labelEn: 'Creating Windows Restore Point...',
      detailKo: '레지스트리 수정·DISM 복구 전 안전한 롤백 기준점을 생성합니다.',
      detailEn: 'Creating a rollback point before registry edits or DISM repairs.',
      cancellable: false
    });
    setStatusBanner({
      id: `restore-point-${Date.now()}`,
      fixKey: 'createRestorePoint',
      title: isKoMode ? '시스템 복원 지점 생성 중' : 'Creating Restore Point',
      message: isKoMode
        ? '주요 레지스트리 수정 및 DISM 복구 전 롤백용 복원 지점을 만들고 있습니다...'
        : 'Creating a Windows restore point for safe rollback...',
      type: 'running',
      timestamp: new Date().toLocaleTimeString()
    });

    try {
      const ok = await createRestorePoint(false);
      if (ok) {
        if (mountedRef.current) setRestoreState('success');
        setStatusBanner({
          id: `restore-point-ok-${Date.now()}`,
          fixKey: 'createRestorePoint',
          title: isKoMode ? '시스템 복원 지점 생성 완료' : 'Restore Point Created',
          message: isKoMode
            ? '안전한 롤백 기준점이 생성되었습니다. 이제 레지스트리 수정이나 DISM 복구를 안심하고 진행하세요.'
            : 'Rollback point saved. You can safely proceed with registry edits or DISM repairs.',
          type: 'success',
          timestamp: new Date().toLocaleTimeString()
        });
      } else {
        if (mountedRef.current) setRestoreState('error');
        setStatusBanner({
          id: `autoscan-restore-point-fail-${Date.now()}`,
          fixKey: 'createRestorePoint',
          title: isKoMode ? '시스템 복원 지점 생성 실패' : 'Restore Point Failed',
          message: isKoMode
            ? '관리자 권한 부족, 시스템 보호 비활성화(VSS) 또는 그룹 정책 제한으로 복원 지점을 만들지 못했습니다.'
            : 'Failed due to missing admin rights, disabled System Protection (VSS), or Group Policy.',
          type: 'error',
          timestamp: new Date().toLocaleTimeString()
        });
      }
      scheduleRestoreReset();
    } catch (err) {
      const errText = err instanceof Error ? err.message : String(err || '');
      addLog?.(
        isKoMode
          ? `시스템 복원 지점 생성 중 오류: ${errText || '알 수 없는 오류'}`
          : `Error creating restore point: ${errText || 'Unknown error'}`,
        'error'
      );
      if (mountedRef.current) setRestoreState('error');
      setStatusBanner({
        id: `autoscan-restore-point-err-${Date.now()}`,
        fixKey: 'createRestorePoint',
        title: isKoMode ? '시스템 복원 지점 생성 오류' : 'Restore Point Error',
        message: errText || (isKoMode ? '알 수 없는 오류로 복원 지점을 만들지 못했습니다.' : 'Unexpected error while creating restore point.'),
        type: 'error',
        timestamp: new Date().toLocaleTimeString()
      });
      scheduleRestoreReset();
    } finally {
      restoreBusyRef.current = false;
      setActiveTaskLock(null);
    }
  };

  useEffect(() => {
    if (!isElectron) return;
    let mounted = true;
    window.electron?.isMaximized?.().then((val) => {
      if (mounted) setIsWindowMaximized(Boolean(val));
    }).catch(() => {});

    const unsubscribe = window.electron?.onMaximizedChange?.((val) => {
      if (mounted) setIsWindowMaximized(Boolean(val));
    });

    return () => {
      mounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [isElectron]);

  const handleCloseWindow = () => {
    if (onQuit) {
      onQuit();
    } else {
      void systemApi.quitApp();
    }
  };

  const isLight = Boolean(THEMES[themeId]?.isLight);
  const isKo = lang === 'KO';
  const menuControlClass = isLight
    ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
    : 'border-slate-700 bg-slate-900/80 text-slate-200 hover:bg-slate-800';

  const windowBtnClass = isLight
    ? 'text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
    : 'text-slate-300 hover:bg-white/10 hover:text-white';

  return (
    <header
      onDoubleClick={(e) => {
        if (isElectron && e.target === e.currentTarget) {
          void systemApi.maximizeApp();
        }
      }}
      className={`w-full border-b pl-4 ${isElectron ? 'pr-2 drag' : 'pr-4'} py-1.5 flex items-center justify-between gap-4 text-xs shrink-0 select-none z-[195] transition-colors ${
        isLight
          ? 'bg-slate-50/95 border-slate-200 text-slate-800'
          : 'bg-slate-950/95 border-slate-800/80 text-slate-200'
      }`}
    >
      {/* Left: Clean Brand Wordmark */}
      <span
        className={`text-sm font-bold tracking-tight whitespace-nowrap shrink-0 ${
          isLight ? 'text-slate-900' : 'text-white'
        }`}
      >
        AhBi_BaroFix
      </span>

      {/* Right: Mode Switch, View Controls & Electron Caption Buttons */}
      <div className="flex items-center gap-2 shrink-0 no-drag">
        {/* Simple / Expert Mode Toggle */}
        <div
          className={`flex items-center p-0.5 border rounded-lg ${
            isLight ? 'border-slate-300 bg-white' : 'border-slate-700/80 bg-slate-900/70'
          }`}
          role="group"
          aria-label={isKo ? '사용 모드 전환' : 'Interface Mode'}
        >
          <button
            type="button"
            onClick={() => setUiMode('simple')}
            aria-pressed={uiMode === 'simple'}
            title={
              isKo
                ? '간단 모드: 핵심 자동 스캔과 필수 복구 기능만 깔끔하게 표시'
                : 'Simple Mode: Show essential auto-scan and one-click fixes only'
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              uiMode === 'simple'
                ? 'bg-emerald-600 text-white'
                : isLight
                ? 'text-slate-700 hover:bg-slate-100'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>{isKo ? '간단' : 'Simple'}</span>
          </button>
          <button
            type="button"
            onClick={() => setUiMode('expert')}
            aria-pressed={uiMode === 'expert'}
            title={
              isKo
                ? '전문가 모드: 8대 영역 선택·하이브 진단·WinPE·리포트 내보내기·터미널 전체 표시'
                : 'Expert Mode: Show all 8-domain scope, hive audit, WinPE, exports & terminal'
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              uiMode === 'expert'
                ? 'bg-indigo-600 text-white'
                : isLight
                ? 'text-slate-700 hover:bg-slate-100'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3 shrink-0" />
            <span>{isKo ? '전문가' : 'Expert'}</span>
          </button>
        </div>

        {/* UI Scale / Text Zoom Controls */}
        <div
          className={`hidden sm:flex items-center border rounded-lg overflow-hidden ${
            isLight ? 'border-slate-300 bg-white' : 'border-slate-700/80 bg-slate-900/70'
          }`}
          role="group"
          aria-label={isKo ? '화면 글자 크기 조절' : 'UI Zoom'}
        >
          <button
            type="button"
            onClick={() => setUiScale(uiScale - 5)}
            aria-label={isKo ? '화면 축소' : 'Zoom out'}
            title={isKo ? '화면/글자 축소' : 'Zoom out'}
            className={`px-2 py-1 cursor-pointer transition-colors ${
              isLight ? 'text-slate-700 hover:bg-slate-100' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setUiScale(100)}
            title={isKo ? '기본 배율(100%)로 복원' : 'Reset zoom to 100%'}
            className={`px-2 py-1 text-[11px] font-mono tabular-nums font-semibold cursor-pointer whitespace-nowrap ${
              isLight ? 'text-slate-800 hover:bg-slate-100' : 'text-slate-200 hover:bg-slate-800'
            }`}
          >
            {uiScale}%
          </button>
          <button
            type="button"
            onClick={() => setUiScale(uiScale + 5)}
            aria-label={isKo ? '화면 확대' : 'Zoom in'}
            title={isKo ? '화면/글자 크게 보기' : 'Zoom in'}
            className={`px-2 py-1 cursor-pointer transition-colors ${
              isLight ? 'text-slate-700 hover:bg-slate-100' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Windows System Restore Point Quick Create Button */}
        <button
          type="button"
          onClick={() => void handleCreateRestorePoint()}
          disabled={isActionLocked || restoreState === 'creating' || isRestoreUnavailable || !createRestorePoint}
          data-testid="header-create-restore-point-btn"
          aria-busy={restoreState === 'creating'}
          aria-label={
            isKo
              ? '윈도우 시스템 복원 지점 즉시 생성'
              : 'Create Windows System Restore Point'
          }
          title={
            isRestoreUnavailable
              ? isKo
                ? 'WinPE·오프라인 대상 환경에서는 실시간 시스템 복원 지점을 생성할 수 없습니다'
                : 'System Restore Points are unavailable in WinPE or offline mode'
              : isActionLocked && restoreState !== 'creating'
              ? isKo
                ? '다른 시스템 작업이 끝난 뒤 복원 지점을 생성할 수 있습니다'
                : 'Wait for the current task to finish'
              : isKo
              ? '주요 레지스트리 수정 및 DISM 복구 작업 전 안전한 롤백용 Windows 시스템 복원 지점을 생성합니다'
              : 'Create a Windows System Restore Point before registry edits or DISM repairs'
          }
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
            restoreState === 'success'
              ? isLight
                ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              : restoreState === 'error'
              ? isLight
                ? 'border-rose-400 bg-rose-50 text-rose-800'
                : 'border-rose-500/50 bg-rose-500/15 text-rose-300'
              : restoreState === 'creating'
              ? isLight
                ? 'border-indigo-400 bg-indigo-50 text-indigo-800'
                : 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
              : menuControlClass
          }`}
        >
          {restoreState === 'creating' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400 shrink-0" />
          ) : restoreState === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          ) : restoreState === 'error' ? (
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          )}
          <span className="hidden md:inline">
            {restoreState === 'creating'
              ? isKo
                ? '생성 중...'
                : 'Saving...'
              : restoreState === 'success'
              ? isKo
                ? '복원 지점 저장됨'
                : 'Saved'
              : restoreState === 'error'
              ? isKo
                ? '생성 실패'
                : 'Failed'
              : isKo
              ? '복원 지점'
              : 'Restore Point'}
          </span>
        </button>

        {/* GitHub Update Check Button (Blinking when un-dismissed update is available) */}
        {(() => {
          const shouldBlink = updateSnapshot.hasUpdate && !updateSnapshot.isDismissed;
          return (
            <button
              type="button"
              disabled={isActionLocked}
              onClick={() => openModal('GITHUB_UPDATE')}
              aria-label={isKo ? '새 버전 업데이트 확인' : 'Check for Updates'}
              title={
                isActionLocked
                  ? (isKo ? '작업 진행 중에는 업데이트 창을 열 수 없습니다' : 'Blocked while task is running')
                  : updateSnapshot.hasUpdate
                  ? (isKo
                      ? `새 버전 v${updateSnapshot.latestVersion} 사용 가능 (클릭하여 팝업 열기)`
                      : `New release v${updateSnapshot.latestVersion} available (Click to open popup)`)
                  : (isKo ? 'GitHub Releases 업데이트 확인' : 'Check for Updates')
              }
              className={`relative px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border whitespace-nowrap shrink-0 transition-all disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
                shouldBlink
                  ? isLight
                    ? 'border-emerald-500 bg-emerald-100/90 text-emerald-900 shadow-[0_0_15px_rgba(16,185,129,0.4)] animate-pulse'
                    : 'border-emerald-400 bg-emerald-500/25 text-emerald-200 shadow-[0_0_20px_rgba(52,211,153,0.5)] animate-pulse'
                  : updateSnapshot.hasUpdate
                  ? isLight
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : menuControlClass
              }`}
            >
              {shouldBlink && (
                <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
              )}
              <Download className={`w-3.5 h-3.5 ${shouldBlink ? 'text-emerald-500 animate-bounce' : updateSnapshot.hasUpdate ? 'text-emerald-400' : 'text-indigo-400'}`} />
              <span className="hidden md:inline">
                {updateSnapshot.hasUpdate
                  ? `v${updateSnapshot.latestVersion}`
                  : (isKo ? '업데이트' : 'Updates')}
              </span>
            </button>
          );
        })()}

        {/* Light / Dark Quick Switch */}
        <button
          type="button"
          onClick={() => setThemeId(isLight ? 'black' : 'frost')}
          aria-label={isKo ? '라이트/다크 테마 전환' : 'Toggle light/dark theme'}
          title={isKo ? '라이트 / 다크 화면 전환' : 'Toggle Light / Dark'}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${menuControlClass}`}
        >
          {isLight ? (
            <Sun className="w-3.5 h-3.5 text-amber-500" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-sky-400" />
          )}
          <span className="hidden md:inline">
            {isLight ? (isKo ? '라이트' : 'Light') : (isKo ? '다크' : 'Dark')}
          </span>
        </button>

        {/* Settings / Shop Stamp & Signature Modal Trigger */}
        <button
          type="button"
          onClick={() => openModal('SETTINGS', { initialTab: 'shop' })}
          disabled={isActionLocked}
          data-testid="open-settings-modal-btn"
          aria-label={isKo ? '환경 설정 및 매장 도장/사인 관리' : 'Open Settings'}
          title={isKo ? '환경 설정 · 매장 도장/사인 관리' : 'Settings & Shop Stamp/Signature'}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${menuControlClass}`}
        >
          <Settings className="w-3.5 h-3.5 text-indigo-400" />
          <span className="hidden md:inline">{isKo ? '설정' : 'Settings'}</span>
        </button>

        {/* Electron Native Window Controls (Minimize / Maximize / Close) */}
        {isElectron && (
          <div
            className={`flex items-center gap-0.5 pl-2 ml-1 border-l ${
              isLight ? 'border-slate-300' : 'border-slate-800'
            }`}
            role="group"
            aria-label={isKo ? '창 제어' : 'Window Controls'}
          >
            <button
              type="button"
              onClick={() => void systemApi.minimizeApp()}
              aria-label={isKo ? '최소화' : 'Minimize'}
              title={isKo ? '최소화' : 'Minimize'}
              className={`w-8 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${windowBtnClass}`}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => void systemApi.maximizeApp()}
              aria-label={isWindowMaximized ? (isKo ? '이전 크기로 복원' : 'Restore') : (isKo ? '최대화' : 'Maximize')}
              title={isWindowMaximized ? (isKo ? '이전 크기로 복원' : 'Restore') : (isKo ? '최대화' : 'Maximize')}
              className={`w-8 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${windowBtnClass}`}
            >
              {isWindowMaximized ? (
                <Copy className="w-3 h-3" />
              ) : (
                <Square className="w-3 h-3" />
              )}
            </button>

            <button
              type="button"
              onClick={handleCloseWindow}
              aria-label={isKo ? '앱 닫기' : 'Close'}
              title={isKo ? '닫기' : 'Close'}
              className={`w-8 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                isLight
                  ? 'text-slate-700 hover:bg-rose-600 hover:text-white'
                  : 'text-slate-300 hover:bg-rose-600 hover:text-white'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

export default EngineerMenuBar;
