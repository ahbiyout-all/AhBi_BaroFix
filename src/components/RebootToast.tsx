import React, { useState } from 'react';
import { RotateCcw, AlertTriangle, X, Loader2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useModalStore } from '@/store/useModalStore';
import {
  createRebootResumeSession,
  isDesktopWindowsBridge,
  persistResumeSessionToDisk,
  registerPostRebootAutoLaunch,
  triggerSystemOsReboot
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

  const handleOpenGuidance = () => {
    const session = resolveSession();
    setPendingRebootNotice(session);
    openModal('REBOOT_GUIDANCE', {
      session,
      onCancelReboot: () => setShowRebootToast(false)
    });
  };

  const handleImmediateReboot = async () => {
    if (isRebooting) return;
    setIsRebooting(true);
    const session = {
      ...resolveSession(),
      autoLaunchEnabled: !isWinPE,
      status: 'rebooting' as const
    };
    try {
      if (session.autoLaunchEnabled) {
        const regRes = await registerPostRebootAutoLaunch();
        if (!regRes.success && isDesktopWindowsBridge()) {
          handleOpenGuidance();
          return;
        }
      }
      await persistResumeSessionToDisk(session);

      if (!isDesktopWindowsBridge()) {
        setPendingRebootNotice(null);
        setShowRebootToast(false);
        setSimulatedRebootOverlay({ active: true, session });
        return;
      }

      let rebootRes = await triggerSystemOsReboot(2);
      if (!rebootRes.success) {
        rebootRes = await runSystemAction('system-reboot', { delaySec: 2 }, 'SYSTEM_REBOOT');
      }
      if (rebootRes.success) {
        setPendingRebootNotice(null);
        setShowRebootToast(false);
      } else {
        const reverted = { ...session, status: 'pending_reboot' as const };
        await persistResumeSessionToDisk(reverted);
        setPendingRebootNotice(reverted);
        handleOpenGuidance();
      }
    } finally {
      setIsRebooting(false);
    }
  };

  return (
    <div
      role="region"
      aria-label={isKo ? '시스템 재부팅 안내' : 'System Reboot Notice'}
      className="bg-amber-600 border-b border-amber-500/60 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-white z-[110]"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertTriangle className="w-4 h-4 shrink-0 text-white" />
        <div className="text-xs sm:text-sm font-bold truncate">
          {pendingRebootNotice && Array.isArray(pendingRebootNotice.remainingIssues) && pendingRebootNotice.remainingIssues.length > 0
            ? isKo
              ? `재부팅 필요 · 대기 중인 후속 복구 ${pendingRebootNotice.remainingIssues.length}건 및 재검증이 재부팅 후 자동 이어집니다`
              : `Reboot required · ${pendingRebootNotice.remainingIssues.length} queued fix(es) and verification will auto-resume`
            : t.rebootRequired}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleOpenGuidance}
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
