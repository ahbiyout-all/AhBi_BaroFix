
import React, { useState, useRef, useEffect } from 'react';
import { safeStorage } from '@/utils/safeStorage';
import { WinpeDialog } from '@/lib/winpeDialog';
import { THEMES, I18N, ThemeId, SYSTEM_ICONS } from '@/constants';
import { Language } from '@/types';
import TooltipManager from '@/components/TooltipManager';
import { useSystem } from '@/hooks/useSystem';
import { useAppStore } from '@/store/useAppStore';

// Decomposed Components
import Footer from '@/components/Footer';
import RebootToast from '@/components/RebootToast';
import ModalRenderer from '@/components/modals/ModalRenderer';
import { useModalStore } from '@/store/useModalStore';
import { PathManager } from '@/utils/pathManager';
import { systemApi } from '@/services/systemApi';
import LazyFallback from '@/components/LazyFallback';
import { MicroAppErrorBoundary } from '@/components/MicroAppErrorBoundary';
import { kernelBus } from '@/services/kernelBus';
import { gitHubUpdaterService } from '@/services/gitHubUpdaterService';
import { EngineerMenuBar } from '@/components/EngineerMenuBar';
import AccessibleStatusBanner from '@/components/AccessibleStatusBanner';
import {
  RebootResumeSession,
  createFallbackPostRebootResumeSession,
  detectAndConsumeRebootResumeSession,
  getStartupPostRebootCandidate
} from '@/services/rebootResumeService';
import { hydrateRemediationBaselineFromDisk } from '@/services/remediationBaselineService';
import { ALL_SCAN_DOMAIN_IDS } from '@/services/windowsAutoScanner';
import { RotateCcw, Loader2 } from 'lucide-react';

// Lazy Loaded One-Click Misc Fixes Module
const ExtraTab = React.lazy(() => import('@/tabs/ExtraTab'));

const App: React.FC = () => {
  const {
    lang,
    activeTab,
    themeId,
    highContrast,
    isTooltipEnabled,
    isHelpMode, setIsHelpMode,
    setTargetDrive,
    setBootDrive,
    setIsWinPE,
    setHasPowerShell: setStoreHasPowerShell,
    setIsBootstrapReady,
    setDetectedDrives,
    uiScale, setUiScale,
    isStandalone,
    isAdmin, setIsAdmin,
    setIsRamAccelerated,
    setStatusBanner,
    setActiveResumeSession,
    pendingRebootNotice,
    setPendingRebootNotice,
    setPostRebootContinueRequest,
    setPostRebootCollection,
    simulatedRebootOverlay,
    activeTaskLock
  } = useAppStore();

  const { 
    openModal, 
    closeModal
  } = useModalStore();
  
  const {
    executionLogs,
    editionId,
    showRebootToast,
    setShowRebootToast,
    runOnSystem,
    runSystemAction,
    addLog,
    createRestorePoint,
    isExecuting,
    hasPowerShell,
    loadTodayLogs
  } = useSystem(lang);

  const isActionLocked = isExecuting || Boolean(activeTaskLock);
  const mainRef = useRef<HTMLElement>(null);
  const footerContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const toggleInert = (el: HTMLElement | null) => {
      if (!el) return;
      (el as unknown as { inert: boolean }).inert = isActionLocked;
    };
    toggleInert(mainRef.current);
    toggleInert(footerContainerRef.current);
  }, [isActionLocked]);

  const theme = THEMES[themeId] || THEMES.black;
  const t = I18N[lang] || I18N.KO;
  const [isAdminDismissed, setIsAdminDismissed] = useState(false);
  const [dismissedToastSessionId, setDismissedToastSessionId] = useState<string | null>(null);

  useEffect(() => {
    if (pendingRebootNotice?.sessionId && pendingRebootNotice.sessionId !== dismissedToastSessionId) {
      setShowRebootToast(true);
    }
  }, [pendingRebootNotice?.sessionId, dismissedToastSessionId, setShowRebootToast]);

  // Ctrl + Mouse Wheel Zoom implementation
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -5 : 5;
        const newScale = Math.min(125, Math.max(80, uiScale + delta));
        setUiScale(newScale);
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => window.removeEventListener('wheel', handleWheel);
  }, [uiScale, setUiScale]);

  // Global click handler for external web links across Tauri / Electron / Web
  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const targetEl = e.target instanceof Element ? e.target : null;
      const anchor = targetEl?.closest('a');
      if (anchor && anchor.href) {
        const href = anchor.getAttribute('href');
        if (href && (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:'))) {
          e.preventDefault();
          systemApi.openExternalUrl(href);
        }
      }
    };
    document.addEventListener('click', handleGlobalClick);
    return () => document.removeEventListener('click', handleGlobalClick);
  }, []);

  useEffect(() => {
    const mainScroll = document.getElementById('main-scroll-container');
    if (mainScroll) {
      mainScroll.scrollTop = 0;
    }

    // Broadcast tab transition on Kernel Bus
    kernelBus.dispatch({
      sourceModuleId: 'HOST_SHELL',
      eventType: 'TAB_TRANSITION',
      payload: { activeTab },
      timestamp: Date.now(),
    });
  }, [activeTab]);

  const hasInitPaths = useRef(false);
  useEffect(() => {
    const buildInitialCollectionState = (
      session: RebootResumeSession | null,
      fallbackDrive: string
    ) => {
      const domains =
        session?.selectedDomains && session.selectedDomains.length > 0
          ? [...session.selectedDomains]
          : [...ALL_SCAN_DOMAIN_IDS];
      return {
        active: true,
        sessionId: session?.sessionId || `boot_resume_${Date.now()}`,
        stage: 'initializing' as const,
        targetDrive: (session?.targetDrive || fallbackDrive || 'C').replace(/[^A-Za-z]/g, '').toUpperCase() || 'C',
        startedAt: new Date().toISOString(),
        appliedBeforeRebootCount: session?.appliedBeforeRebootCount ?? 0,
        queuedFixTotal: session?.remainingIssues?.length ?? 0,
        queuedFixIndex: 0,
        resumedAppliedCount: 0,
        resumedFailedCount: 0,
        selectedDomains: domains,
        scanPercent: 0,
        completedDomains: 0,
        totalDomains: domains.length,
        activeDomainTitles: [],
        collectedIssueCount: 0,
        domainStatuses: Object.fromEntries(domains.map((d) => [d, 'pending' as const])),
        beforeCount: session?.beforeCount ?? 0,
        beforeScore: session?.beforeScore ?? 100
      };
    };

    const initPaths = async () => {
      if (hasInitPaths.current) return;
      hasInitPaths.current = true;
      const bootCandidate = getStartupPostRebootCandidate();
      if (bootCandidate.shouldShowPopupOnBoot) {
        setPostRebootCollection(
          buildInitialCollectionState(bootCandidate.localSession, useAppStore.getState().targetDrive)
        );
        openModal('POST_REBOOT_COLLECTION');
      }

      try {
        const { bootstrapSystemEnv } = await import('@/services/systemBootstrapper');
        const envData = await bootstrapSystemEnv();

        // 1. Initialize PathManager (which now just reads from bootstrap under the hood)
        await PathManager.initialize();

        // Initialize Modular Loader Configuration (config.json)
        const { moduleLoader } = await import('@/utils/moduleLoader');
        const suiteConfig = await moduleLoader.initialize();
        addLog(lang === 'KO'
          ? `[모듈화 아키텍처] config.json 로드 완료: ${suiteConfig.appName} v${suiteConfig.version} (기본 모듈: ${suiteConfig.defaultApp})`
          : `[MODULAR ARCHITECTURE] Loaded config.json: ${suiteConfig.appName} v${suiteConfig.version} (Default: ${suiteConfig.defaultApp})`,
          'info'
        );

        // Populate auto-discovered WinPE / Offline drives list
        if (envData.winDrives) {
          setDetectedDrives(envData.winDrives);
          
          // Print detected drives to logging console for administrator awareness
          envData.winDrives.forEach((d) => {
            let displayName = d.name;
            const match = d.version?.match(/10\.0\.(\d+)/) || d.version?.match(/(\d{5})/);
            if (match && parseInt(match[1], 10) >= 22000) {
              if (displayName.includes('Windows 10')) {
                displayName = displayName.replace(/Windows 10/g, 'Windows 11');
              } else if (displayName === 'Windows' || displayName === 'Windows 10/11') {
                displayName = 'Windows 11';
              }
            }
            addLog(lang === 'KO' 
              ? `[자동감지] OS 드라이브 발견: ${d.drive}: (${displayName} ${d.version})` 
              : `[AUTO-DETECT] OS Drive Found: ${d.drive}: (${displayName} ${d.version})`, 
              'info'
            );
          });
        }

        setIsWinPE(envData.isWinPE);
        setStoreHasPowerShell(envData.hasPowerShell);
        if (envData.bootDrive || envData.targetDrive) {
          const bootLetter = (envData.bootDrive || envData.targetDrive).replace(/:$/, '').toUpperCase();
          setBootDrive(bootLetter || 'C');
        }

        // Set the default target drive if found
        if (envData.targetDrive) {
          let driveLetter = envData.targetDrive;
          if (driveLetter.endsWith(':')) {
            driveLetter = driveLetter.substring(0, driveLetter.length - 1);
          }
          setTargetDrive(driveLetter);
          addLog(lang === 'KO' 
            ? `[자동감지] 주 오프라인 커널 대상이 설정되었습니다: ${driveLetter}:\\` 
            : `[AUTO-DETECT] Main offline kernel target set to: ${driveLetter}:\\`, 
            'success'
          );
        }

        // 1b. Load existing logs of the day
        await loadTodayLogs();

        // Detect if running from RAM
        let isRunningFromRam = false;
        try {
          const portablePath = await systemApi.getPath('portable-file');
          const defaultExePath = await systemApi.getPath('exe');
          const exePath = (portablePath && portablePath.length > 3) ? portablePath : defaultExePath;
          if (exePath && exePath.includes('AhBiYout_RAM')) {
            isRunningFromRam = true;
          }
        } catch (e) {
          console.error("Failed to check RAM path:", e);
        }
        setIsRamAccelerated(isRunningFromRam);
        if (isRunningFromRam) {
          addLog(lang === 'KO'
            ? '[RAM 가속] 메모리 가속 환경(AhBiYout_RAM)에서 앱이 로드되었습니다. 최적화 성능이 극대화됩니다.'
            : '[RAM ACCELERATED] App loaded from high-speed RAM environment. Performance is fully maximized.',
            'success'
          );
        }

        setIsAdmin(envData.isAdmin);

        // 3. Admin Check Warning (Fallback screen handles actual elevation trigger)
        if (!envData.isAdmin) {
          addLog(lang === 'KO' 
            ? '[관리자 권한 필수] 모든 최적화 및 복구 작업을 수행하기 위해 관리자 권한 실행이 요구됩니다.' 
            : '[REQUIRED ADMIN] This program strictly requires administrator privileges for all optimization and recovery tasks.', 
            'error'
          );
        }

        addLog(PathManager.getLocalizedPathDesc(lang), 'info');

        // Initialize Windows Fix Wizard Knowledge Base (offline cache + background sync)
        import('@/store/useKnowledgeStore')
          .then(({ useKnowledgeStore }) => useKnowledgeStore.getState().initializeKnowledge())
          .catch(() => {});

        // Hydrate remediation baseline cutoffs from disk before post-reboot verification
        await hydrateRemediationBaselineFromDisk().catch(() => {});

        // Detect and consume one-shot post-reboot resume state
        const rawResumedSession = await detectAndConsumeRebootResumeSession();
        const resumedSession =
          rawResumedSession ||
          (bootCandidate.launchedWithResumeArg
            ? createFallbackPostRebootResumeSession(envData.targetDrive || useAppStore.getState().targetDrive)
            : null);

        if (typeof window !== 'undefined' && window.location.search.includes('resumeReboot=1')) {
          try {
            const urlObj = new URL(window.location.href);
            urlObj.searchParams.delete('resumeReboot');
            window.history.replaceState({}, '', urlObj.toString());
          } catch {
            // ignore URL cleanup error
          }
        }

        if (resumedSession) {
          const existingCollection = useAppStore.getState().postRebootCollection;
          if (!existingCollection) {
            setPostRebootCollection(
              buildInitialCollectionState(resumedSession, envData.targetDrive || useAppStore.getState().targetDrive)
            );
            openModal('POST_REBOOT_COLLECTION');
          } else {
            const domains =
              resumedSession.selectedDomains && resumedSession.selectedDomains.length > 0
                ? [...resumedSession.selectedDomains]
                : [...ALL_SCAN_DOMAIN_IDS];
            useAppStore.getState().patchPostRebootCollection({
              sessionId: resumedSession.sessionId,
              targetDrive: resumedSession.targetDrive || existingCollection.targetDrive,
              appliedBeforeRebootCount: resumedSession.appliedBeforeRebootCount,
              queuedFixTotal: resumedSession.remainingIssues.length,
              selectedDomains: domains,
              totalDomains: domains.length,
              beforeCount: resumedSession.beforeCount,
              beforeScore: resumedSession.beforeScore
            });
          }

          setActiveResumeSession(resumedSession);
          setPostRebootContinueRequest(resumedSession);
          setPendingRebootNotice(null);
          setShowRebootToast(false);
          addLog(
            lang === 'KO'
              ? `[재부팅 복귀] 중단된 작업 세션을 복원했습니다 (사전 적용 ${resumedSession.completedFixes.length}건 · 대기 작업 ${resumedSession.remainingIssues.length}건)`
              : `[POST-REBOOT RESUME] Restored session (Completed ${resumedSession.completedFixes.length} · Queued ${resumedSession.remainingIssues.length})`,
            'success'
          );
          setStatusBanner({
            id: `post-reboot-resume-${Date.now()}`,
            title: lang === 'KO' ? '재부팅 후 자동 복귀됨' : 'Resumed Automatically After Reboot',
            message: resumedSession.remainingIssues.length > 0
              ? (lang === 'KO'
                  ? `대기 중이던 후속 복구 ${resumedSession.remainingIssues.length}건과 자동 검증 스캔을 이어서 실행합니다.`
                  : `Continuing ${resumedSession.remainingIssues.length} queued fix(es) and verification rescan...`)
              : resumedSession.shouldVerifyRescan
              ? (lang === 'KO'
                  ? '적용한 수정 사항을 확인하기 위해 자동 검증 스캔을 시작합니다.'
                  : 'Starting post-reboot verification scan...')
              : (lang === 'KO'
                  ? '재부팅 전 작업 상태가 정상 복원되었습니다.'
                  : 'Pre-reboot session restored cleanly.'),
            type: 'running',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
          });
        }
      } catch (err) {
        console.error("Failed to initialize paths:", err);
        addLog(lang === 'KO' ? `경로 초기화 실패: ${err instanceof Error ? err.message : String(err)}` : `Path initialization failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
        if (useAppStore.getState().postRebootCollection) {
          useAppStore.getState().patchPostRebootCollection({
            stage: 'error',
            errorMessage: err instanceof Error ? err.message : String(err)
          });
        }
      } finally {
        setIsBootstrapReady(true);
      }
    };
    initPaths();
  }, [lang, addLog]);

  // Web Preview simulated reboot transition -> reloads page with ?resumeReboot=1 to verify full resume cycle
  useEffect(() => {
    if (!simulatedRebootOverlay.active) return;
    const timer = window.setTimeout(() => {
      try {
        const urlObj = new URL(window.location.href);
        urlObj.searchParams.set('resumeReboot', '1');
        window.location.href = urlObj.toString();
      } catch {
        window.location.reload();
      }
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [simulatedRebootOverlay.active]);

  // UI Scale Style
  const scaleFactor = (uiScale || 100) / 100;
  const uiStyle: React.CSSProperties = {
    zoom: scaleFactor,
    ['--ui-scale' as any]: scaleFactor,
    // When zoomed in/out, we adjust the container size so 100% height always fits the visible window
    width: scaleFactor > 0 ? `${100 / scaleFactor}vw` : '100vw',
    height: scaleFactor > 0 ? `${100 / scaleFactor}vh` : '100vh',
  };

  // GitHub Releases Live Auto-Updater - Silent Background Check (Manual Blinking Header Trigger)
  const langRef = useRef(lang);
  langRef.current = lang;

  useEffect(() => {
    const performAutoUpdateCheck = async () => {
      if (!gitHubUpdaterService.isAutoCheckEnabled()) return;
      try {
        await gitHubUpdaterService.checkForUpdates(false);
      } catch {
        // Silent background handle
      }
    };

    const handleOnlineCheck = () => {
      if (!gitHubUpdaterService.getUpdateSnapshot().checkedAt) {
        void performAutoUpdateCheck();
      }
    };

    // Initial check 2.5s after launch
    const initialTimer = setTimeout(performAutoUpdateCheck, 2500);

    // Periodic check every 30 minutes
    const intervalTimer = setInterval(performAutoUpdateCheck, 30 * 60 * 1000);

    window.addEventListener('online', handleOnlineCheck);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
      window.removeEventListener('online', handleOnlineCheck);
    };
  }, []);

  // Windows Fix Wizard Knowledge Base: log offline deferred standby and automatic recovery sync once
  const loggedKbOfflineRef = useRef<boolean>(false);
  const lastLoggedKbSyncAtRef = useRef<string | null>(null);

  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    let active = true;

    import('@/store/useKnowledgeStore')
      .then(({ useKnowledgeStore }) => {
        if (!active) return;
        const evaluateState = (state: ReturnType<typeof useKnowledgeStore.getState>) => {
          if (state.lastSyncAttemptId && state.lastSyncAttemptId !== lastLoggedKbSyncAtRef.current) {
            lastLoggedKbSyncAtRef.current = state.lastSyncAttemptId;
            const latestEntry = state.syncHistory.find((entry) => entry.id === state.lastSyncAttemptId);
            const originKo =
              state.lastSyncOrigin === 'manual'
                ? '수동'
                : state.lastSyncOrigin === 'deferred'
                ? '자동 재시도'
                : '앱 실행';
            const originEn =
              state.lastSyncOrigin === 'manual'
                ? 'manual'
                : state.lastSyncOrigin === 'deferred'
                ? 'auto-retry'
                : 'startup';

            if (latestEntry?.status === 'success') {
              loggedKbOfflineRef.current = false;
              const mirrorKo = latestEntry.mirrorUsed === 'pages_mirror' ? 'Pages 미러' : 'GitHub 원본';
              const mirrorEn = latestEntry.mirrorUsed === 'pages_mirror' ? 'Pages mirror' : 'GitHub raw';
              const feedSuffixKo = latestEntry.feedCollectedAt ? ` · 원본 갱신 ${latestEntry.feedCollectedAt}` : '';
              const feedSuffixEn = latestEntry.feedCollectedAt ? ` · feed ${latestEntry.feedCollectedAt}` : '';
              addLog(
                langRef.current === 'KO'
                  ? `[지식베이스·${originKo}] Windows Fix Wizard ${latestEntry.totalIssues}건 수집 완료 (${mirrorKo} · 신규 +${latestEntry.addedCount} · 갱신 ${latestEntry.updatedCount}${feedSuffixKo})`
                  : `[KNOWLEDGE BASE·${originEn}] Synced ${latestEntry.totalIssues} Windows Fix Wizard guide(s) (${mirrorEn} · +${latestEntry.addedCount} new · ${latestEntry.updatedCount} updated${feedSuffixEn}).`,
                'success'
              );
            } else if (latestEntry?.status === 'error' && latestEntry.origin !== 'deferred') {
              if (latestEntry.origin === 'startup') {
                loggedKbOfflineRef.current = true;
              }
              addLog(
                langRef.current === 'KO'
                  ? `[지식베이스·${originKo}] Windows Fix Wizard 수집 실패: ${latestEntry.errorMessage || '네트워크 오류'} (로컬 ${latestEntry.totalIssues}건 유지 · 연결 복구 시 자동 재시도)`
                  : `[KNOWLEDGE BASE·${originEn}] Sync failed: ${latestEntry.errorMessage || 'network error'} (using ${latestEntry.totalIssues} local guide(s) · auto-retry queued).`,
                'error'
              );
            }
          } else if (
            state.pendingDeferredSync &&
            state.status !== 'syncing' &&
            !state.lastSyncAttemptId &&
            !loggedKbOfflineRef.current
          ) {
            loggedKbOfflineRef.current = true;
            addLog(
              langRef.current === 'KO'
                ? `[지식베이스] 초기 인터넷 미연결/지연으로 로컬 가이드(${state.issues.length}건)를 우선 로드했으며, 연결 복구 시 자동 재동기화합니다.`
                : `[KNOWLEDGE BASE] Initial sync deferred while offline; loaded ${state.issues.length} local guide(s) and queued auto-sync on recovery.`,
              'info'
            );
          }
        };

        evaluateState(useKnowledgeStore.getState());
        unsubscribe = useKnowledgeStore.subscribe(evaluateState);
      })
      .catch(() => {});

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, [addLog]);

  // Keyboard shortcuts with lock & modal close protection
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const isEditable =
        targetEl &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(targetEl.tagName) || targetEl.isContentEditable);

      // Toggle help mode with '?' key (blocked during active system lock or while typing)
      if (e.key === '?' && !isEditable) {
        if (useAppStore.getState().activeTaskLock) return;
        e.preventDefault();
        setIsHelpMode(prev => !prev);
      }

      // Reset zoom with Ctrl + 0
      if (e.key === '0' && e.ctrlKey) {
        e.preventDefault();
        setUiScale(100);
      }

      // ESC key to close dismissible modals or exit help mode
      if (e.key === 'Escape') {
        const modalState = useModalStore.getState();
        if (modalState.activeModal) {
          if (modalState.modalCloseLocked || modalState.activeModal === 'REBOOT_GUIDANCE') {
            return;
          }
          modalState.closeModal();
          return;
        }
        setIsHelpMode(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleShowHelp = (key: string | null, overrideTitle?: string, overrideDesc?: string) => {
    if (key) {
      openModal('HELP_DETAIL', { helpKey: key, overrideTitle, overrideDesc });
    } else {
      closeModal();
    }
  };

  const handleQuitApp = async () => {
    try {
      let isRunningFromRam = false;
      let exePath = '';
      try {
        const portablePath = await systemApi.getPath('portable-file');
        const defaultExePath = await systemApi.getPath('exe');
        exePath = (portablePath && portablePath.length > 3) ? portablePath : defaultExePath;
        if (exePath && exePath.includes('AhBiYout_RAM')) {
          isRunningFromRam = true;
        }
      } catch (e) {
        console.error("Failed to check RAM path during quit:", e);
      }

      if (isRunningFromRam && exePath) {
        const cleanupScript = `
          $exe = @'
${exePath}
'@.Trim()
          $folder = Split-Path $exe
          $cmd = "ping 127.0.0.1 -n 3 > nul & rmdir /s /q ""$folder"""
          Start-Process cmd -ArgumentList "/c", $cmd -WindowStyle Hidden
        `;
        // Await detached cleanup spawn briefly before process.exit(0) tears down IPC
        await Promise.race([
          systemApi.runPowerShell(cleanupScript).catch(err => {
            console.error("Failed to execute RAM cleanup script:", err);
          }),
          new Promise<void>(resolve => setTimeout(resolve, 800))
        ]);
      }
    } catch (err) {
      console.error("Error during quit cleanup check:", err);
    }

    await systemApi.quitApp();
  };

  return (
    <div 
      data-theme={themeId}
      data-high-contrast={highContrast ? 'true' : 'false'}
      className={`flex flex-col ${theme.bgTo} ${theme.text} overflow-hidden text-[13px] font-sans selection:bg-blue-500/30 transition-colors duration-500 relative`}
      style={uiStyle}
    >
      {isAdmin === false && !isAdminDismissed && (
        <div className="fixed inset-0 z-[9999] bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center select-none">
          <div className="max-w-md w-full bg-slate-900/80 border border-rose-500/30 p-8 rounded-[32px] shadow-2xl shadow-rose-950/20 space-y-6 animate-in zoom-in-95 duration-500">
            <div className="w-16 h-16 mx-auto bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-full flex items-center justify-center animate-bounce-subtle">
              <SYSTEM_ICONS.Shield className="w-8 h-8" />
            </div>
            
            <div className="space-y-2">
              <h2 className="text-[20px] font-black tracking-tight text-white uppercase">
                {lang === 'KO' ? '관리자 권한 실행 요구됨' : 'ADMINISTRATOR PRIVILEGES REQUIRED'}
              </h2>
              <p className="text-[13px] text-slate-400 font-medium leading-relaxed">
                {lang === 'KO' 
                  ? '시스템 레지스트리 수정, 디스크 관리, 백업 및 정밀 복구 등 핵심 커널 접근을 위해 관리자 권한이 반드시 필요합니다.'
                  : 'Administrator privileges are strictly required to access system registries, manage disks, backup, and perform precision system recovery.'}
              </p>
            </div>

            <div className="space-y-3">
              <button
                onClick={async () => {
                  const success = await systemApi.restartAsAdmin();
                  if (!success) {
                    await WinpeDialog.alert(
                      lang === 'KO' 
                        ? '관리자 권한 요청에 실패했습니다. 마우스 우클릭 -> [관리자 권한으로 실행]을 선택해 주세요.' 
                        : 'Failed to request elevation. Please right-click the app and choose [Run as Administrator].'
                    );
                  }
                }}
                className="w-full py-3.5 bg-rose-600 hover:bg-rose-500 active:scale-95 border border-rose-500/30 text-white rounded-2xl font-black text-[12px] uppercase tracking-widest shadow-lg shadow-rose-950/40 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <SYSTEM_ICONS.Refresh className="w-4 h-4 animate-spin-slow" />
                {lang === 'KO' ? '관리자 권한으로 다시 실행' : 'RESTART WITH ADMIN PRIVILEGES'}
              </button>
              
              <button
                onClick={() => setIsAdminDismissed(true)}
                className="w-full py-2.5 text-slate-500 hover:text-slate-400 text-[10.5px] uppercase tracking-wider transition-colors cursor-pointer"
              >
                {lang === 'KO' ? '체험(제한) 모드로 무시하고 계속하기' : 'IGNORE AND CONTINUE IN TRIAL MODE'}
              </button>
            </div>
          </div>
        </div>
      )}

      {(showRebootToast ||
        (Boolean(pendingRebootNotice) && pendingRebootNotice?.sessionId !== dismissedToastSessionId)) && (
        <RebootToast
          t={t}
          runSystemAction={runSystemAction}
          setShowRebootToast={(show) => {
            setShowRebootToast(show);
            if (!show && pendingRebootNotice?.sessionId) {
              setDismissedToastSessionId(pendingRebootNotice.sessionId);
            }
          }}
        />
      )}

      <EngineerMenuBar 
        lang={lang} 
        runSystemAction={runSystemAction} 
        addLog={addLog} 
        createRestorePoint={createRestorePoint} 
        onQuit={handleQuitApp} 
      />

      {isHelpMode && (
        <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-6 py-2 flex items-center justify-between animate-in slide-in-from-top duration-300">
          <div className="flex items-center gap-3">
            <SYSTEM_ICONS.Question className="w-4 h-4 text-emerald-400 animate-pulse" />
            <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">
              {lang === 'KO' ? '기술 가이드 모드 활성화됨' : 'TECHNICAL GUIDE MODE ACTIVE'}
            </span>
          </div>
          <button 
            onClick={() => setIsHelpMode(false)}
            className="text-[9px] font-black text-emerald-400/60 hover:text-emerald-400 uppercase tracking-tighter"
          >
            {lang === 'KO' ? '[닫기]' : '[CLOSE]'}
          </button>
        </div>
      )}

      <main ref={mainRef} className={`flex-1 flex flex-col overflow-hidden relative ${isStandalone ? 'standalone-main' : ''}`}>
        <div id="main-scroll-container" className={`flex-1 overflow-y-auto ${isStandalone ? 'p-2 lg:p-3' : 'p-3 sm:p-4 lg:p-6'} custom-scrollbar bg-gradient-to-b ${theme.bgFrom} to-transparent relative overflow-x-hidden`}>
          {/* Subtle Grid Background for Content */}
          <div className="absolute inset-0 opacity-[0.02] pointer-events-none bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:40px_40px]" />

          <div className={`${isStandalone ? 'max-w-full' : 'max-w-6xl'} mx-auto space-y-6 pb-8 relative z-10`}>
            <div className="min-h-[400px] relative">
              {isActionLocked && (
                <>
                  {/* Global action lock backdrop overlay preventing concurrent user actions while preserving top window controls */}
                  <div
                    aria-hidden="true"
                    className="fixed inset-0 z-[185] bg-slate-950/35 backdrop-blur-[1.5px] cursor-wait pointer-events-auto transition-opacity duration-300"
                  />

                  {/* Enhanced Task Progress Floating Indicator with multi-ring orbital spinner, shimmer & live task bar */}
                  <div
                    role="status"
                    aria-live="polite"
                    className="fixed top-14 right-6 z-[200] w-[min(360px,calc(100vw-2rem))] rounded-2xl bg-gradient-to-br from-blue-600/95 via-indigo-600/95 to-purple-700/95 backdrop-blur-2xl text-white shadow-[0_20px_50px_rgba(37,99,235,0.55)] border border-white/25 px-4 py-3 overflow-hidden before:pointer-events-none before:absolute before:inset-0 before:bg-[linear-gradient(100deg,transparent,rgba(255,255,255,0.22),transparent)] before:animate-[shimmer_2.2s_infinite]"
                  >
                    <div className="relative z-10 flex items-center gap-3.5">
                      <div className="relative flex items-center justify-center shrink-0 w-9 h-9">
                        <div className="absolute inset-0 rounded-full border-2 border-white/30 animate-ping" />
                        <div className="w-8 h-8 border-2 border-white/25 rounded-full" />
                        <div className="absolute w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <div className="absolute w-5 h-5 border-2 border-cyan-200/80 border-b-transparent rounded-full animate-[spin_1.2s_linear_infinite_reverse]" />
                        <div className="w-2 h-2 bg-white rounded-full animate-pulse shadow-[0_0_10px_#ffffff]" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-black tracking-wide text-white truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">
                            {activeTaskLock
                              ? (lang === 'KO' ? activeTaskLock.labelKo : activeTaskLock.labelEn)
                              : (lang === 'KO' ? '시스템 작업 실행 중 (잠금)' : 'EXECUTING SYSTEM TASK (LOCKED)')}
                          </span>
                          {typeof activeTaskLock?.progress === 'number' && (
                            <span className="text-[10px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded bg-white/15 text-white shrink-0">
                              {Math.min(100, Math.max(0, Math.round(activeTaskLock.progress)))}%
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10px] font-semibold text-indigo-100/90 truncate">
                          {activeTaskLock
                            ? (lang === 'KO'
                                ? (activeTaskLock.detailKo || '다른 작업이 제한됩니다 · 완료 시 자동 해제')
                                : (activeTaskLock.detailEn || 'Other actions blocked · Unlocks automatically'))
                            : (lang === 'KO' ? '다른 작업이 제한됩니다 · 진행 중...' : 'OTHER ACTIONS BLOCKED · PROCESSING...')}
                        </p>
                      </div>

                      {activeTaskLock?.cancellable && (
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('ahbi-cancel-active-scan'))}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-rose-500/80 border border-white/25 text-[10px] font-bold text-white transition-colors cursor-pointer"
                        >
                          {lang === 'KO' ? '중지' : 'Stop'}
                        </button>
                      )}
                    </div>

                    {/* Progress bar track */}
                    <div className="relative z-10 mt-2.5 h-1.5 w-full rounded-full bg-slate-950/35 overflow-hidden">
                      {typeof activeTaskLock?.progress === 'number' ? (
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-300 via-white to-emerald-300 transition-[width] duration-300 ease-out"
                          style={{ width: `${Math.min(100, Math.max(4, activeTaskLock.progress))}%` }}
                        />
                      ) : (
                        <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-cyan-300 via-white to-indigo-200 animate-loading-bar" />
                      )}
                    </div>
                  </div>
                </>
              )}
              <React.Suspense fallback={<LazyFallback message={lang === 'KO' ? '기타 오류 해결 (원클릭) 모듈 로딩 중...' : 'Loading One-Click Misc Fixes Module...'} />}>
                <MicroAppErrorBoundary moduleId="extra" moduleName="ExtraFixesModule">
                  <ExtraTab
                    lang={lang}
                    runSystemAction={runSystemAction}
                    createRestorePoint={createRestorePoint}
                    onRebootRequired={() => setShowRebootToast(true)}
                    isExecuting={isExecuting}
                    isHelpMode={isHelpMode}
                    onShowHelp={handleShowHelp}
                  />
                </MicroAppErrorBoundary>
              </React.Suspense>
            </div>
          </div>
        </div>
      </main>

      <AccessibleStatusBanner />
      <div ref={footerContainerRef}>
        {!isStandalone && <Footer theme={theme} />}
      </div>

      <style>{`
        .drag { -webkit-app-region: drag; }
        .no-drag { -webkit-app-region: no-drag; }
        input:focus { outline: none; }
        .custom-scrollbar::-webkit-scrollbar { width: 8px !important; height: 16px !important; }
        .custom-scrollbar::-webkit-scrollbar-track { background: rgba(0,0,0,0.1) !important; border-radius: 10px !important; }
        .custom-scrollbar::-webkit-scrollbar-thumb { 
          background: var(--scrollbar-thumb, rgba(255,255,255,0.4)) !important; 
          border-radius: 10px !important; 
          border: 3px solid transparent !important; 
          background-clip: content-box !important; 
          transition: all 0.3s !important; 
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { 
          background: var(--scrollbar-thumb-hover, rgba(255,255,255,0.7)) !important; 
          background-clip: content-box !important; 
        }
        
        [data-theme='beige'] .custom-scrollbar {
          --scrollbar-thumb: rgba(0,0,0,0.3);
          --scrollbar-thumb-hover: rgba(0,0,0,0.5);
        }
        
        /* Modern Scrollbar for Main Content */
        .custom-scrollbar { scrollbar-width: auto; }
        
        .tab-transition-enter { opacity: 0; transform: translateY(10px); }
        .tab-transition-enter-active { opacity: 1; transform: translateY(0); transition: all 300ms ease-out; }
      `}</style>
      
      <TooltipManager isEnabled={isTooltipEnabled} />
      
      {simulatedRebootOverlay.active && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed inset-0 z-[10000] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-6 text-center"
        >
          <div className="max-w-md w-full bg-slate-900 border border-amber-500/35 rounded-2xl p-8 space-y-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center mx-auto">
              <RotateCcw className="w-6 h-6 animate-spin" />
            </div>
            <h2 className="text-base font-bold text-white">
              {lang === 'KO' ? '시스템 재부팅 및 자동 복귀 시뮬레이션 중...' : 'Simulating OS Reboot & Auto-Resume...'}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {lang === 'KO'
                ? '잠시 후 앱이 자동으로 다시 로드되며 예약된 후속 복구 및 재검증 작업을 이어서 실행합니다.'
                : 'Reloading app shortly to execute queued fixes and verification rescan.'}
            </p>
            <div className="inline-flex items-center gap-2 text-xs font-mono text-amber-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{lang === 'KO' ? '세션 복원 준비 중...' : 'Preparing resume session...'}</span>
            </div>
          </div>
        </div>
      )}

      <ModalRenderer 
        runSystemAction={runSystemAction} 
        runOnSystem={runOnSystem}
        addLog={addLog}
        logs={executionLogs} 
        editionId={editionId} 
        hasPowerShell={hasPowerShell} 
      />
    </div>
  );
};

export default App;
