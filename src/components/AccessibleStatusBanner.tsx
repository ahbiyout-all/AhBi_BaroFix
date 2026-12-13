import React from 'react';
import { useAppStore } from '@/store/useAppStore';
import { useModalStore } from '@/store/useModalStore';
import { THEMES } from '@/constants';
import { createRebootResumeSession, getFixDisplayTitles } from '@/services/rebootResumeService';
import { CheckCircle2, AlertTriangle, Info, Loader2, HelpCircle, RotateCcw, X } from 'lucide-react';

export const AccessibleStatusBanner: React.FC = () => {
  const { lang, themeId, highContrast, statusBanner, dismissStatusBanner, pendingRebootNotice, targetDrive } = useAppStore();
  const { openModal } = useModalStore();

  if (!statusBanner) return null;

  const isKo = lang === 'KO';
  const isLight = Boolean(THEMES[themeId]?.isLight);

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

  return (
    <div
      role="status"
      aria-live={statusBanner.type === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
      className={`border-t px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs transition-colors z-40 ${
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

      <div className="flex items-center gap-2 shrink-0">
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
                  completedFixes: fixKey && titles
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isKo ? '재부팅 안내 · 자동 재부팅' : 'Reboot Guidance'}</span>
          </button>
        )}
        {statusBanner.fixKey && (
          <button
            type="button"
            onClick={() => openModal('HELP_DETAIL', { helpKey: statusBanner.fixKey, overrideTitle: statusBanner.title })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              isLight
                ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                : 'bg-black/30 border-white/15 text-white hover:bg-white/10'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{isKo ? '상세 가이드' : 'View Guide'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={dismissStatusBanner}
          aria-label={isKo ? '알림 닫기' : 'Dismiss notification'}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
            isLight
              ? 'border-slate-300 text-slate-700 hover:bg-white'
              : 'border-white/15 text-slate-200 hover:bg-white/10'
          }`}
        >
          <X className="w-3.5 h-3.5" />
          <span>{isKo ? '닫기' : 'Dismiss'}</span>
        </button>
      </div>
    </div>
  );
};

export default AccessibleStatusBanner;
