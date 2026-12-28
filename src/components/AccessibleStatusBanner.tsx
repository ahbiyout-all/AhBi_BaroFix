import React from 'react';
import { useAppStore } from '@/store/useAppStore';
import { useModalStore } from '@/store/useModalStore';
import { THEMES } from '@/constants';
import { createRebootResumeSession, getFixDisplayTitles } from '@/services/rebootResumeService';
import {
  buildOneClickRecoveryGuide,
  getFixExecutionFailure,
  getLatestFixExecutionFailure
} from '@/services/fixFailureDiagnosisService';
import { systemApi } from '@/services/systemApi';
import { getRuntimeScanContext } from '@/services/windowsAutoScanner';
import { RecoveryGuidanceAlertPanel } from '@/components/diagnostics/RecoveryGuidanceAlertPanel';
import {
  CheckCircle2,
  AlertTriangle,
  Info,
  Loader2,
  HelpCircle,
  RotateCcw,
  Shield,
  Play,
  Wrench,
  ChevronUp,
  ChevronDown,
  X
} from 'lucide-react';

export const AccessibleStatusBanner: React.FC = () => {
  const {
    lang,
    themeId,
    highContrast,
    statusBanner,
    dismissStatusBanner,
    pendingRebootNotice,
    targetDrive,
    isAdmin,
    isWinPE
  } = useAppStore();
  const { openModal } = useModalStore();

  const [showGuide, setShowGuide] = React.useState(false);
  const [elevating, setElevating] = React.useState(false);
  const [elevateNotice, setElevateNotice] = React.useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = React.useState<string | null>(null);
  const [copyError, setCopyError] = React.useState<string | null>(null);
  const copyTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);
  const elevateSeqRef = React.useRef(0);

  const isKo = lang === 'KO';
  const isLight = Boolean(THEMES[themeId]?.isLight);

  const isAutoRepairContext = React.useMemo(() => {
    if (!statusBanner || statusBanner.type !== 'error') return false;
    const bannerCtxText = `${statusBanner.id} ${statusBanner.title} ${statusBanner.message}`;
    return (
      statusBanner.id.startsWith('autoscan-') ||
      /(일괄|자동 복구|auto.?repair|dism|wmi|winmgmt|sfc|최적화|권한|access is denied|0x80070005|error\s*740)/i.test(
        bannerCtxText
      )
    );
  }, [statusBanner]);

  const recoveryGuide = React.useMemo(() => {
    if (!statusBanner || statusBanner.type !== 'error') return null;
    const runtimeCtx = getRuntimeScanContext(targetDrive);
    const matchedRecord = statusBanner.fixKey
      ? getFixExecutionFailure(statusBanner.fixKey)
      : isAutoRepairContext
      ? getLatestFixExecutionFailure(10 * 60 * 1000)
      : null;

    return buildOneClickRecoveryGuide({
      fixKey: statusBanner.fixKey || matchedRecord?.fixKey,
      title: statusBanner.title,
      message: statusBanner.message,
      error: matchedRecord?.error,
      output: matchedRecord?.output,
      exitCode: matchedRecord?.exitCode,
      isAdmin,
      isWinPE: runtimeCtx.isWinPE,
      isOfflineTarget: runtimeCtx.isOfflineTarget,
      targetDrive: runtimeCtx.targetDrive,
      record: matchedRecord
    });
  }, [statusBanner, isAdmin, isWinPE, targetDrive, isAutoRepairContext]);

  const hasActionableGuide = Boolean(
    recoveryGuide &&
      (recoveryGuide.isPermissionError ||
        recoveryGuide.isDismOrWmiTask ||
        Boolean(statusBanner?.fixKey) ||
        isAutoRepairContext ||
        recoveryGuide.alternatives.length > 0)
  );

  React.useEffect(() => {
    elevateSeqRef.current += 1;
    setElevating(false);
    setElevateNotice(null);
    setCopyError(null);
    if (statusBanner?.type === 'error' && hasActionableGuide) {
      setShowGuide(true);
    } else {
      setShowGuide(false);
    }
  }, [statusBanner?.id, statusBanner?.type, hasActionableGuide]);

  React.useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  if (!statusBanner) return null;

  const toneStyles: Record<string, string> = {
    running: isLight
      ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
      : 'bg-indigo-950/90 border-indigo-500/40 text-indigo-100',
    success: isLight
      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
      : 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100',
    error: isLight
      ? 'bg-rose-50 border-rose-300 text-rose-950'
      : 'bg-rose-950/90 border-rose-500/40 text-rose-100',
    warning: isLight
      ? 'bg-amber-50 border-amber-300 text-amber-950'
      : 'bg-amber-950/90 border-amber-500/40 text-amber-100',
    info: isLight
      ? 'bg-slate-100 border-slate-300 text-slate-900'
      : 'bg-slate-900/95 border-slate-700 text-slate-100'
  };

  const iconMap: Record<string, React.ReactNode> = {
    running: <Loader2 className="w-4 h-4 animate-spin shrink-0 text-indigo-500" />,
    success: <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />,
    error: <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />,
    warning: <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />,
    info: <Info className="w-4 h-4 shrink-0 text-sky-500" />
  };

  const statusLabelMap: Record<string, string> = isKo
    ? {
        running: '진행 중',
        success: '완료됨',
        error: '실패',
        warning: '주의 필요',
        info: '안내'
      }
    : {
        running: 'Running',
        success: 'Completed',
        error: 'Error',
        warning: 'Notice',
        info: 'Info'
      };

  const handleElevate = async () => {
    const reqSeq = elevateSeqRef.current + 1;
    elevateSeqRef.current = reqSeq;
    setElevating(true);
    setElevateNotice(null);
    try {
      const ok = await systemApi.restartAsAdmin();
      if (!mountedRef.current || elevateSeqRef.current !== reqSeq) return;
      setElevateNotice(
        ok
          ? (isKo
              ? '관리자 권한 재실행을 요청했습니다. UAC 창이 뜨면 [예]를 눌러 승인해 주세요.'
              : 'Administrator elevation requested. Approve the UAC prompt if displayed.')
          : (isKo
              ? 'UAC 승인이 취소되었거나 관리자 재실행에 실패했습니다. 앱 아이콘을 우클릭하여 [관리자 권한으로 실행]해 주세요.'
              : 'UAC elevation was canceled or failed. Right-click the app and select Run as administrator.')
      );
    } catch {
      if (!mountedRef.current || elevateSeqRef.current !== reqSeq) return;
      setElevateNotice(
        isKo
          ? '관리자 재실행 요청 중 오류가 발생했습니다. 앱을 닫고 [관리자 권한으로 실행]해 주세요.'
          : 'Error requesting elevation. Right-click the app and choose Run as administrator.'
      );
    } finally {
      if (mountedRef.current && elevateSeqRef.current === reqSeq) {
        setElevating(false);
      }
    }
  };

  const handleExecuteAlternative = (fixKey: string) => {
    if (!fixKey) return;
    window.dispatchEvent(new CustomEvent('ahbi-run-builtin-fix', { detail: { fixKey } }));
  };

  const handleCopyCommand = async (cmd: string) => {
    try {
      if (!navigator?.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(cmd);
      if (!mountedRef.current) return;
      setCopyError(null);
      setCopiedCmd(cmd);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setCopiedCmd(null);
        }
      }, 2200);
    } catch {
      if (!mountedRef.current) return;
      setCopiedCmd(null);
      setCopyError(
        isKo
          ? '클립보드에 복사하지 못했습니다. 위 명령어를 직접 선택하여 복사해 주세요.'
          : 'Could not copy to clipboard. Please select and copy the command manually.'
      );
    }
  };

  const primaryAlt = recoveryGuide?.alternatives[0] || null;
  const resolvedHelpKey = statusBanner.fixKey || recoveryGuide?.fixKey;

  return (
    <div className="relative z-40">
      {showGuide && recoveryGuide && statusBanner.type === 'error' && (
        <RecoveryGuidanceAlertPanel
          isLight={isLight}
          isKo={isKo}
          guide={recoveryGuide}
          statusTitle={statusBanner.title}
          statusMessage={statusBanner.message}
          elevating={elevating}
          elevateNotice={elevateNotice}
          copiedCmd={copiedCmd}
          copyError={copyError}
          onElevate={handleElevate}
          onExecuteAlternative={handleExecuteAlternative}
          onCopyCommand={handleCopyCommand}
          onOpenHelpDetail={
            resolvedHelpKey && resolvedHelpKey !== 'auto_repair'
              ? () => openModal('HELP_DETAIL', { helpKey: resolvedHelpKey, overrideTitle: statusBanner.title })
              : undefined
          }
          onCollapse={() => setShowGuide(false)}
        />
      )}

      <div
        data-testid="accessible-status-banner"
        role="status"
        aria-live={statusBanner.type === 'error' ? 'assertive' : 'polite'}
        aria-atomic="true"
        className={`border-t px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs transition-colors ${
          toneStyles[statusBanner.type] || toneStyles.info
        } ${highContrast ? 'border-t-2' : ''}`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {iconMap[statusBanner.type] || iconMap.info}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-bold whitespace-nowrap">
                {statusLabelMap[statusBanner.type]}
              </span>
              {recoveryGuide?.diagnosis.matchedCode && statusBanner.type === 'error' && (
                <>
                  <span aria-hidden="true" className="opacity-50">·</span>
                  <span className="font-mono text-[11px] font-bold tabular-nums whitespace-nowrap">
                    {recoveryGuide.diagnosis.matchedCode}
                  </span>
                </>
              )}
              <span aria-hidden="true" className="opacity-50">·</span>
              <span className="font-semibold truncate">{statusBanner.title}</span>
              <span aria-hidden="true" className="opacity-50">·</span>
              <span className="font-mono text-[11px] opacity-75 tabular-nums whitespace-nowrap">
                {statusBanner.timestamp}
              </span>
            </div>
            <p className="text-[11.5px] opacity-85 truncate mt-0.5">
              {statusBanner.message}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {statusBanner.type === 'error' && recoveryGuide?.isPermissionError && (
            <button
              type="button"
              data-testid="status-banner-elevate-btn"
              disabled={elevating}
              onClick={handleElevate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>{isKo ? '관리자 재실행' : 'Run as Admin'}</span>
            </button>
          )}

          {statusBanner.type === 'error' && primaryAlt && (
            <button
              type="button"
              data-testid="status-banner-primary-alt-btn"
              onClick={() => handleExecuteAlternative(primaryAlt.fixKey)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5 shrink-0" />
              <span>{isKo ? '1순위 대안 실행' : 'Run #1 Alt'}</span>
            </button>
          )}

          {statusBanner.type === 'error' && hasActionableGuide && (
            <button
              type="button"
              data-testid="status-banner-guide-toggle-btn"
              aria-expanded={showGuide}
              onClick={() => setShowGuide((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                showGuide
                  ? isLight
                    ? 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800'
                    : 'bg-white text-slate-900 border-white hover:bg-slate-200'
                  : isLight
                  ? 'bg-white border-rose-300 text-rose-900 hover:bg-rose-50'
                  : 'bg-rose-500/20 border-rose-400/40 text-rose-100 hover:bg-rose-500/30'
              }`}
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span>{isKo ? '대체 복구 가이드' : 'Recovery Guide'}</span>
              {showGuide ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          )}

          {(statusBanner.needsReboot || Boolean(pendingRebootNotice)) && (
            <button
              type="button"
              onClick={() => {
                const fixKey = statusBanner.fixKey;
                const titles = fixKey ? getFixDisplayTitles(fixKey) : null;
                const session =
                  pendingRebootNotice ||
                  createRebootResumeSession({
                    source: 'manual',
                    featureTab: 'auto_scan',
                    targetDrive,
                    completedFixes:
                      fixKey && titles
                        ? [
                            {
                              fixKey,
                              titleKo: titles.titleKo,
                              titleEn: titles.titleEn,
                              succeeded: true,
                              needsReboot: true,
                              finishedAt: new Date().toISOString()
                            }
                          ]
                        : [],
                    shouldVerifyRescan: false
                  });
                openModal('REBOOT_GUIDANCE', { session });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>{isKo ? '재부팅 안내 · 자동 재부팅' : 'Reboot Guidance'}</span>
            </button>
          )}

          {statusBanner.fixKey && (
            <button
              type="button"
              onClick={() =>
                openModal('HELP_DETAIL', {
                  helpKey: statusBanner.fixKey,
                  overrideTitle: statusBanner.title
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                  : 'bg-black/30 border-white/15 text-white hover:bg-white/10'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{isKo ? '상세 가이드' : 'View Guide'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={dismissStatusBanner}
            aria-label={isKo ? '알림 닫기' : 'Dismiss notification'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              isLight
                ? 'border-slate-300 text-slate-700 hover:bg-white'
                : 'border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>{isKo ? '닫기' : 'Dismiss'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default AccessibleStatusBanner;
