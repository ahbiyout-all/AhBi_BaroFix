import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Language } from '@/types';
import { THEMES } from '@/constants';
import { useAppStore } from '@/store/useAppStore';
import {
  RebootResumeSession,
  clearDiskResumeSession,
  createRebootResumeSession,
  isDesktopWindowsBridge,
  normalizeRebootResumeSession,
  persistResumeSessionToDisk,
  registerPostRebootAutoLaunch,
  triggerSystemOsReboot,
  unregisterPostRebootAutoLaunch
} from '@/services/rebootResumeService';
import {
  RotateCcw,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  AlertTriangle,
  X,
  Loader2,
  ListChecks
} from 'lucide-react';

interface RebootGuidanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  session: RebootResumeSession | null;
  onCancelReboot?: () => void;
}

const DEFAULT_COUNTDOWN_SEC = 15;

export const RebootGuidanceModal: React.FC<RebootGuidanceModalProps> = ({
  isOpen,
  onClose,
  lang,
  session,
  onCancelReboot
}) => {
  const isKo = lang === 'KO';
  const {
    themeId,
    isWinPE,
    targetDrive,
    setStatusBanner,
    pendingRebootNotice,
    setPendingRebootNotice,
    setSimulatedRebootOverlay
  } = useAppStore();
  const isLight = Boolean(THEMES[themeId]?.isLight);

  const effectiveSession = useMemo<RebootResumeSession>(
    () =>
      normalizeRebootResumeSession(
        session ||
          pendingRebootNotice ||
          createRebootResumeSession({
            source: 'manual',
            featureTab: 'auto_scan',
            targetDrive,
            completedFixes: [],
            shouldVerifyRescan: false
          }),
        targetDrive
      ),
    [session, pendingRebootNotice, targetDrive]
  );

  const [autoLaunchEnabled, setAutoLaunchEnabled] = useState<boolean>(
    () => effectiveSession.autoLaunchEnabled && !isWinPE
  );
  const [autoRebootCountdownEnabled, setAutoRebootCountdownEnabled] = useState<boolean>(
    () => !isWinPE
  );
  const [countdownPaused, setCountdownPaused] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(
    () => effectiveSession.autoRebootDelaySec || DEFAULT_COUNTDOWN_SEC
  );
  const [isInitiatingReboot, setIsInitiatingReboot] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasTriggeredRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    hasTriggeredRef.current = false;
    setAutoLaunchEnabled(effectiveSession.autoLaunchEnabled && !isWinPE);
    setAutoRebootCountdownEnabled(!isWinPE);
    setCountdownPaused(false);
    setSecondsLeft(effectiveSession.autoRebootDelaySec || DEFAULT_COUNTDOWN_SEC);
    setIsInitiatingReboot(false);
    setErrorMessage(null);
  }, [isOpen, effectiveSession.sessionId, isWinPE]);

  const executeRebootSequence = async () => {
    if (hasTriggeredRef.current || isInitiatingReboot) return;
    hasTriggeredRef.current = true;
    setIsInitiatingReboot(true);
    setErrorMessage(null);

    const updatedSession: RebootResumeSession = {
      ...effectiveSession,
      autoLaunchEnabled: autoLaunchEnabled && !isWinPE,
      status: 'rebooting'
    };

    try {
      if (updatedSession.autoLaunchEnabled) {
        const regRes = await registerPostRebootAutoLaunch();
        if (!regRes.success && isDesktopWindowsBridge()) {
          hasTriggeredRef.current = false;
          setIsInitiatingReboot(false);
          setCountdownPaused(true);
          setErrorMessage(
            isKo
              ? `재부팅 후 자동 실행 등록에 실패했습니다: ${regRes.error || '권한 확인 필요'}`
              : `Failed to register post-reboot auto-launch: ${regRes.error || 'Elevation required'}`
          );
          return;
        }
      } else {
        await unregisterPostRebootAutoLaunch();
      }

      await persistResumeSessionToDisk(updatedSession);

      if (!isDesktopWindowsBridge()) {
        // Web Preview mode: render clean simulated reboot transition and reload cleanly
        setPendingRebootNotice(null);
        onClose();
        setSimulatedRebootOverlay({ active: true, session: updatedSession });
        return;
      }

      const rebootRes = await triggerSystemOsReboot(2);
      if (!rebootRes.success) {
        const revertedSession: RebootResumeSession = {
          ...effectiveSession,
          autoLaunchEnabled: updatedSession.autoLaunchEnabled,
          status: 'pending_reboot'
        };
        await persistResumeSessionToDisk(revertedSession);
        setPendingRebootNotice(revertedSession);
        hasTriggeredRef.current = false;
        setIsInitiatingReboot(false);
        setCountdownPaused(true);
        setErrorMessage(
          isKo
            ? `시스템 재부팅 명령 실행 실패: ${rebootRes.error || 'shutdown /r 권한 오류'}`
            : `Failed to execute OS reboot: ${rebootRes.error || 'shutdown /r failed'}`
        );
        return;
      }

      setPendingRebootNotice(null);

      setStatusBanner({
        id: `reboot-initiated-${Date.now()}`,
        title: isKo ? '시스템 재부팅이 곧 시작됩니다' : 'System Reboot Initiated',
        message: updatedSession.autoLaunchEnabled
          ? (isKo
              ? '재부팅 완료 후 앱이 자동으로 다시 열리며 남은 작업 및 검증을 이어서 진행합니다.'
              : 'App will auto-launch after reboot and resume remaining tasks.')
          : (isKo
              ? 'Windows 재부팅이 예약되었습니다.'
              : 'Windows reboot has been scheduled.'),
        type: 'warning',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        needsReboot: true
      });
      onClose();
    } catch (err) {
      hasTriggeredRef.current = false;
      setIsInitiatingReboot(false);
      setCountdownPaused(true);
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const executeRebootSequenceRef = useRef(executeRebootSequence);
  executeRebootSequenceRef.current = executeRebootSequence;

  useEffect(() => {
    if (!isOpen || !autoRebootCountdownEnabled || countdownPaused || isInitiatingReboot) {
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isOpen, autoRebootCountdownEnabled, countdownPaused, isInitiatingReboot]);

  useEffect(() => {
    if (!isOpen || !autoRebootCountdownEnabled || countdownPaused || isInitiatingReboot) {
      return;
    }
    if (secondsLeft <= 0) {
      void executeRebootSequenceRef.current();
    }
  }, [isOpen, autoRebootCountdownEnabled, countdownPaused, isInitiatingReboot, secondsLeft]);

  const handleDeferReboot = async () => {
    if (isInitiatingReboot) return;
    const deferred: RebootResumeSession = {
      ...effectiveSession,
      autoLaunchEnabled: autoLaunchEnabled && !isWinPE,
      status: 'pending_reboot'
    };
    await persistResumeSessionToDisk(deferred);
    setPendingRebootNotice(deferred);
    setStatusBanner({
      id: `reboot-deferred-${Date.now()}`,
      title: isKo ? '재부팅이 보류되었습니다' : 'Reboot Deferred',
      message: isKo
        ? '상단 재부팅 안내 바에서 언제든 자동 재부팅 및 이어서 작업을 시작할 수 있습니다.'
        : 'You can start the guided reboot & resume anytime from the top reboot bar.',
      type: 'info',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      needsReboot: true
    });
    onClose();
  };

  const handleDiscardResume = async () => {
    if (isInitiatingReboot) return;
    await unregisterPostRebootAutoLaunch();
    await clearDiskResumeSession();
    setPendingRebootNotice(null);
    if (onCancelReboot) onCancelReboot();
    onClose();
  };

  if (!isOpen) return null;

  const totalDelay = Math.max(DEFAULT_COUNTDOWN_SEC, effectiveSession.autoRebootDelaySec || DEFAULT_COUNTDOWN_SEC, secondsLeft);
  const progressPercent = Math.max(0, Math.min(100, Math.round(((totalDelay - secondsLeft) / totalDelay) * 100)));
  const appliedFixCount = effectiveSession.completedFixes.filter((f) => f.succeeded).length;
  const rebootFixes = effectiveSession.completedFixes.filter((f) => f.succeeded && f.needsReboot);
  const previewMode = !isDesktopWindowsBridge();

  return (
    <div
      className={`flex flex-col w-full max-h-[85vh] overflow-hidden ${
        isLight ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'
      }`}
    >
      {/* Header */}
      <div
        className={`px-6 py-4 border-b flex items-start justify-between gap-4 ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
        }`}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
              isLight
                ? 'bg-amber-50 border-amber-300 text-amber-700'
                : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
            }`}
          >
            <RotateCcw className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className={`text-xs font-mono tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {isKo ? '재부팅 후 자동 복귀 및 이어서 작업' : 'Guided Reboot & Post-Reboot Auto-Resume'}
              <span aria-hidden="true"> · </span>
              <span>{`${effectiveSession.targetDrive}:`}</span>
              {previewMode && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{isKo ? '웹 미리보기 전환' : 'Preview Simulation'}</span>
                </>
              )}
            </div>
            <h2 className={`text-base font-bold tracking-tight mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {isKo
                ? '적용한 오류 해결을 완료하려면 시스템 재부팅이 필요합니다'
                : 'System reboot required to finalize applied fixes'}
            </h2>
          </div>
        </div>

        <button
          type="button"
          disabled={isInitiatingReboot}
          onClick={() => void handleDeferReboot()}
          aria-label={isKo ? '닫기' : 'Close'}
          className={`p-2 rounded-lg border transition-colors cursor-pointer disabled:opacity-40 ${
            isLight
              ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
              : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10 hover:text-white'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar flex-1">
        {/* Completed Pre-Reboot Fixes */}
        <div
          className={`p-4 rounded-xl border space-y-2.5 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                {isKo
                  ? `재부팅 전 적용 완료 (${appliedFixCount}건)`
                  : `Applied Before Reboot (${appliedFixCount})`}
              </span>
            </div>
            <span className={`text-[11px] font-mono tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {isKo ? `재부팅 필요 항목 ${rebootFixes.length}건` : `${rebootFixes.length} require reboot`}
            </span>
          </div>

          <ul className="space-y-1.5 text-xs">
            {effectiveSession.completedFixes.slice(0, 6).map((fix, idx) => (
              <li
                key={`${fix.fixKey}-${idx}`}
                className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border ${
                  isLight ? 'bg-white border-slate-200' : 'bg-slate-900/70 border-white/10'
                }`}
              >
                <span className="truncate font-semibold">
                  {isKo ? fix.titleKo : fix.titleEn}
                </span>
                <span
                  className={`font-mono tabular-nums text-[11px] shrink-0 ${
                    fix.needsReboot
                      ? isLight
                        ? 'text-amber-700 font-semibold'
                        : 'text-amber-300 font-semibold'
                      : isLight
                      ? 'text-emerald-700'
                      : 'text-emerald-400'
                  }`}
                >
                  {fix.needsReboot ? (isKo ? '재부팅 적용 대기' : 'Pending reboot') : (isKo ? '완료' : 'Done')}
                </span>
              </li>
            ))}
            {effectiveSession.completedFixes.length > 6 && (
              <li className={`text-[11px] font-mono px-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {isKo
                  ? `외 ${effectiveSession.completedFixes.length - 6}건 더 적용됨`
                  : `+${effectiveSession.completedFixes.length - 6} more fix(es) applied`}
              </li>
            )}
          </ul>
        </div>

        {/* Post-Reboot Continuation Queue & Verification Preview */}
        <div
          className={`p-4 rounded-xl border space-y-2.5 ${
            isLight ? 'bg-indigo-50/70 border-indigo-200' : 'bg-indigo-950/25 border-indigo-500/30'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            <ListChecks className={`w-4 h-4 shrink-0 ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`} />
            <span>
              {isKo ? '재부팅 후 이어서 진행할 작업 계획' : 'Post-Reboot Continuation Plan'}
            </span>
          </div>

          {effectiveSession.remainingIssues.length > 0 ? (
            <div className="space-y-1.5">
              <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                {isKo
                  ? `재부팅 잠금이 해제된 직후 보류된 후속 복구 ${effectiveSession.remainingIssues.length}건을 자동으로 이어서 실행합니다:`
                  : `After reboot clears servicing locks, ${effectiveSession.remainingIssues.length} queued fix(es) will run automatically:`}
              </p>
              <ul className="space-y-1 text-xs">
                {effectiveSession.remainingIssues.map((iss, idx) => (
                  <li
                    key={`${iss.id}-${idx}`}
                    className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border ${
                      isLight ? 'bg-white border-indigo-200' : 'bg-slate-900/70 border-indigo-500/20'
                    }`}
                  >
                    <span className="truncate font-medium">
                      {`${idx + 1}. ${isKo ? iss.titleKo : iss.titleEn}`}
                    </span>
                    <span className={`font-mono text-[11px] tabular-nums shrink-0 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {`~${iss.estimatedSec}s`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : effectiveSession.shouldVerifyRescan ? (
            <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              {isKo
                ? `재부팅 후 앱이 자동 복귀하여 ${effectiveSession.selectedDomains.length}개 영역 자동 재검증 스캔(해결 전 ${effectiveSession.beforeCount}건 · 건강도 ${effectiveSession.beforeScore}점 대비 변화 측정)을 즉시 완료합니다.`
                : `After reboot, the app auto-resumes and verifies fixes across ${effectiveSession.selectedDomains.length} scan domains against baseline (${effectiveSession.beforeCount} issue(s), score ${effectiveSession.beforeScore}).`}
            </p>
          ) : (
            <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              {isKo
                ? '재부팅 완료 후 앱이 자동 실행되어 직전 작업 탭을 복원하고 적용 완료 상태를 확인해 드립니다.'
                : 'After reboot, the app relaunches cleanly on your last workspace tab and confirms completion.'}
            </p>
          )}
        </div>

        {/* WinPE or Auto-Launch Configuration */}
        {isWinPE ? (
          <div
            className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
              isLight ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-amber-950/30 border-amber-500/35 text-amber-200'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5 leading-relaxed">
              <div className="font-bold">
                {isKo ? 'WinPE 복구 환경 안내' : 'WinPE Recovery Notice'}
              </div>
              <p>
                {isKo
                  ? 'WinPE RAM 디스크는 재부팅 시 초기화되므로 자동 실행 예약이 동작하지 않습니다. 정상 Windows로 부팅한 뒤 앱을 다시 열어 상태를 확인하세요.'
                  : 'WinPE RAM sessions reset on reboot; boot into normal Windows and relaunch the tool to verify.'}
              </p>
            </div>
          </div>
        ) : (
          <label
            className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
              autoLaunchEnabled
                ? isLight
                  ? 'bg-emerald-50/70 border-emerald-300 text-slate-900'
                  : 'bg-emerald-950/25 border-emerald-500/35 text-slate-100'
                : isLight
                ? 'bg-slate-50 border-slate-200 text-slate-700'
                : 'bg-slate-950/50 border-white/10 text-slate-300'
            }`}
          >
            <input
              type="checkbox"
              checked={autoLaunchEnabled}
              disabled={isInitiatingReboot}
              onChange={(e) => setAutoLaunchEnabled(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
            />
            <div className="space-y-0.5 text-xs">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {isKo
                    ? '재부팅 후 앱 자동 실행 및 이어서 작업 진행 (1회성 등록)'
                    : 'Auto-launch app & continue workflow after reboot (one-shot)'}
                </span>
              </div>
              <p className={isLight ? 'text-slate-600' : 'text-slate-400'}>
                {isKo
                  ? 'Windows 로그인 직후 1회만 자동 실행되며 복귀 즉시 시작 작업 등록이 자동 정리됩니다.'
                  : 'Registers a one-time post-login resume trigger and cleans itself up right after launch.'}
              </p>
            </div>
          </label>
        )}

        {/* Countdown Panel */}
        {!isWinPE && (
          <div
            className={`p-4 rounded-xl border space-y-3 ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRebootCountdownEnabled}
                  disabled={isInitiatingReboot}
                  onChange={(e) => setAutoRebootCountdownEnabled(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                />
                <span>{isKo ? '자동 재부팅 카운트다운 활성화' : 'Enable Auto-Reboot Countdown'}</span>
              </label>

              {autoRebootCountdownEnabled && (
                <div className="inline-flex items-center gap-2 text-xs font-mono tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  <span className="font-bold text-sm">
                    {isInitiatingReboot
                      ? (isKo ? '재부팅 진행 중...' : 'Rebooting...')
                      : isKo
                      ? `${secondsLeft}초 후 재부팅`
                      : `Rebooting in ${secondsLeft}s`}
                  </span>
                </div>
              )}
            </div>

            {autoRebootCountdownEnabled && (
              <>
                <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
                  <div
                    className="h-full bg-amber-500 transition-all duration-300"
                    style={{ width: `${Math.max(4, progressPercent)}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
                    {countdownPaused
                      ? (isKo ? '카운트다운 일시정지됨 · 열려 있는 문서를 저장하세요.' : 'Countdown paused · save any open work.')
                      : (isKo ? '열려 있는 문서가 있다면 일시정지하거나 시간을 연장하세요.' : 'Pause or extend if you need to save open documents.')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isInitiatingReboot}
                      onClick={() => setCountdownPaused((p) => !p)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {countdownPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                      <span>{countdownPaused ? (isKo ? '재개' : 'Resume') : (isKo ? '일시정지' : 'Pause')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isInitiatingReboot}
                      onClick={() => setSecondsLeft((prev) => Math.min(300, prev + 15))}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isKo ? '15초 연장' : '+15s'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
              isLight ? 'bg-rose-50 border-rose-300 text-rose-800' : 'bg-rose-950/40 border-rose-500/35 text-rose-300'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div
        className={`px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
        }`}
      >
        <button
          type="button"
          disabled={isInitiatingReboot}
          onClick={() => void handleDiscardResume()}
          className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 ${
            isLight ? 'text-slate-500 hover:text-slate-800' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {isKo ? '예약 취소 (재부팅 안 함)' : 'Discard Resume Plan'}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isInitiatingReboot}
            onClick={() => void handleDeferReboot()}
            className={`px-4 py-2 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 ${
              isLight
                ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            {isKo ? '나중에 재부팅' : 'Reboot Later'}
          </button>

          <button
            type="button"
            disabled={isInitiatingReboot}
            onClick={() => void executeRebootSequence()}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
          >
            {isInitiatingReboot ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RotateCcw className="w-4 h-4" />
            )}
            <span>
              {isInitiatingReboot
                ? (isKo ? '재부팅 준비 중...' : 'Preparing Reboot...')
                : previewMode
                ? (isKo ? '지금 재부팅 및 이어서 시뮬레이션' : 'Reboot & Resume Now')
                : (isKo ? '지금 바로 재부팅' : 'Reboot Now')}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default RebootGuidanceModal;
