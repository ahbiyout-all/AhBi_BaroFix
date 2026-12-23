import React, { useState } from 'react';
import { RotateCcw, AlertTriangle, X, Loader2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useModalStore } from '@/store/useModalStore';
import {
  createRebootResumeSession,
  isDesktopWindowsBridge,
  persistResumeSessionToDisk,
  registerPostRebootAutoLaunch,
  triggerSystemOsReboot,
  unregisterPostRebootAutoLaunch
} from '@/services/rebootResumeService';

interface RebootToastProps {
  t: any;
  runSystemAction: (action: string, payload?: any, description?: string, silence?: boolean, isHighRisk?: boolean) => Promise<{ success: boolean; output?: string; error?: string }>;
  setShowRebootToast: (show: boolean) => void;
}

const RebootToast: React.FC<RebootToastProps> = ({ t, runSystemAction, setShowRebootToast }) => {
  const {
    lang,
    isWinPE,
    pendingRebootNotice,
    setPendingRebootNotice,
    setSimulatedRebootOverlay,
    targetDrive
  } = useAppStore();
  const openModal = useModalStore((s) => s.openModal);
  const [isRebooting, setIsRebooting] = useState(false);
  const [rebootStepText, setRebootStepText] = useState<string | null>(null);
  const isKo = lang === 'KO';

  const resolveSession = () =>
    pendingRebootNotice ||
    createRebootResumeSession({
      source: 'manual',
      featureTab: 'auto_scan',
      targetDrive,
      completedFixes: [],
      shouldVerifyRescan: false
    });

  const handleOpenGuidance = (initialError?: string) => {
    const session = resolveSession();
    setPendingRebootNotice(session);
    openModal('REBOOT_GUIDANCE', {
      session,
      initialError: initialError || null,
      onCancelReboot: () => setShowRebootToast(false)
    });
  };

  const handleImmediateReboot = async () => {
    if (isRebooting) return;
    setIsRebooting(true);
    setRebootStepText(isKo ? '[1/3] 재부팅 복귀 세션 저장 중...' : '[1/3] Saving resume session...');
    const baseSession = resolveSession();
    const session = {
      ...baseSession,
      autoLaunchEnabled: !isWinPE,
      status: 'rebooting' as const
    };
    try {
      await persistResumeSessionToDisk(session);

      if (session.autoLaunchEnabled) {
        setRebootStepText(isKo ? '[2/3] 자동 재실행 다중 훅 등록 중...' : '[2/3] Registering auto-launch hooks...');
        const regRes = await registerPostRebootAutoLaunch();
        if (!regRes.success && isDesktopWindowsBridge()) {
          const reverted = { ...baseSession, status: 'pending_reboot' as const };
          await persistResumeSessionToDisk(reverted);
          setPendingRebootNotice(reverted);
          setRebootStepText(null);
          handleOpenGuidance(
            isKo
              ? `재부팅 후 자동 실행 등록에 실패했습니다: ${regRes.error || '권한 확인 필요'}`
              : `Failed to register post-reboot auto-launch: ${regRes.error || 'Elevation required'}`
          );
          return;
        }
      }

      if (!isDesktopWindowsBridge()) {
        setPendingRebootNotice(null);
        setShowRebootToast(false);
        setSimulatedRebootOverlay({ active: true, session });
        return;
      }

      setRebootStepText(isKo ? '[3/3] 3초 후 시스템 재부팅 예약 중...' : '[3/3] Scheduling OS reboot (3s)...');
      let rebootRes = await triggerSystemOsReboot(3);
      if (!rebootRes.success) {
        rebootRes = await runSystemAction('system-reboot', { delaySec: 3 }, 'SYSTEM_REBOOT');
      }
      if (rebootRes.success) {
        setRebootStepText(isKo ? '예약 완료 · 잠시 후 다시 시작됩니다' : 'Reboot scheduled...');
        setPendingRebootNotice(null);
        await new Promise((r) => window.setTimeout(r, 1100));
        setShowRebootToast(false);
      } else {
        await unregisterPostRebootAutoLaunch();
        const reverted = { ...baseSession, status: 'pending_reboot' as const };
        await persistResumeSessionToDisk(reverted);
        setPendingRebootNotice(reverted);
        setRebootStepText(null);
        handleOpenGuidance(
          isKo
            ? `시스템 재부팅 명령 실행 실패: ${rebootRes.error || 'shutdown /r 권한 오류'}`
            : `Failed to execute OS reboot: ${rebootRes.error || 'shutdown /r failed'}`
        );
      }
    } finally {
      setIsRebooting(false);
      setRebootStepText(null);
    }
  };

  return (
    <div
      role="region"
      aria-label={isKo ? '시스템 재부팅 안내' : 'System Reboot Notice'}
      className="bg-amber-600 border-b border-amber-500/60 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-white z-[110]"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {isRebooting ? (
          <Loader2 className="w-4 h-4 shrink-0 text-white animate-spin" />
        ) : (
          <AlertTriangle className="w-4 h-4 shrink-0 text-white" />
        )}
        <div className="text-xs sm:text-sm font-bold truncate" data-testid="reboot-toast-step-status">
          {rebootStepText
            ? rebootStepText
            : pendingRebootNotice && Array.isArray(pendingRebootNotice.remainingIssues) && pendingRebootNotice.remainingIssues.length > 0
            ? isKo
              ? `재부팅 필요 · 대기 중인 후속 복구 ${pendingRebootNotice.remainingIssues.length}건 및 재검증이 재부팅 후 자동 이어집니다`
              : `Reboot required · ${pendingRebootNotice.remainingIssues.length} queued fix(es) and verification will auto-resume`
            : t.rebootRequired}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => handleOpenGuidance()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[32px] bg-white text-amber-800 hover:bg-amber-50 text-xs font-bold rounded-lg cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isKo ? '재부팅 안내 · 자동 실행' : 'Guided Reboot'}</span>
        </button>

        <button
          type="button"
          disabled={isRebooting}
          onClick={() => void handleImmediateReboot()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[32px] bg-amber-900/45 hover:bg-amber-900/65 border border-white/25 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors disabled:opacity-50"
        >
          {isRebooting && <Loader2 className="w-3 h-3 animate-spin" />}
          <span>{t.rebootNow}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowRebootToast(false)}
          aria-label={t.later}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] border border-white/30 hover:bg-white/10 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
        >
          <X className="w-3.5 h-3.5" />
          <span>{t.later}</span>
        </button>
      </div>
    </div>
  );
};

export default RebootToast;
