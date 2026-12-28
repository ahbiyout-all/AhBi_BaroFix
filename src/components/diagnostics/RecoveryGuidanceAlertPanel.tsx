import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  HelpCircle,
  Play,
  Shield,
  Terminal,
  Wrench
} from 'lucide-react';
import { OneClickRecoveryGuide } from '@/services/fixFailureDiagnosisService';

interface RecoveryGuidanceAlertPanelProps {
  isLight: boolean;
  isKo: boolean;
  guide: OneClickRecoveryGuide;
  statusTitle: string;
  statusMessage: string;
  elevating: boolean;
  elevateNotice: string | null;
  copiedCmd: string | null;
  copyError?: string | null;
  onElevate: () => void;
  onExecuteAlternative: (fixKey: string) => void;
  onCopyCommand: (cmd: string) => void;
  onOpenHelpDetail?: () => void;
  onCollapse: () => void;
}

export const RecoveryGuidanceAlertPanel: React.FC<RecoveryGuidanceAlertPanelProps> = ({
  isLight,
  isKo,
  guide,
  statusTitle,
  statusMessage,
  elevating,
  elevateNotice,
  copiedCmd,
  copyError,
  onElevate,
  onExecuteAlternative,
  onCopyCommand,
  onOpenHelpDetail,
  onCollapse
}) => {
  const { diagnosis, alternatives, manualSteps, isPermissionError, isDismOrWmiTask } = guide;
  const primaryAlt = alternatives[0] || null;

  const surfaceCls = isLight
    ? 'bg-white border-t border-slate-300 text-slate-900'
    : 'bg-slate-950/95 border-t border-white/15 text-slate-100';

  const cardCls = isLight
    ? 'bg-slate-50 border border-slate-200'
    : 'bg-white/[0.04] border border-white/10';

  const dividerCls = isLight ? 'border-slate-200' : 'border-white/10';
  const mutedCls = isLight ? 'text-slate-600' : 'text-slate-300';

  const categoryToneCls = isPermissionError
    ? isLight
      ? 'bg-amber-100 border-amber-300 text-amber-900'
      : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
    : isDismOrWmiTask
    ? isLight
      ? 'bg-indigo-100 border-indigo-300 text-indigo-900'
      : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200'
    : isLight
    ? 'bg-rose-100 border-rose-300 text-rose-900'
    : 'bg-rose-500/15 border-rose-500/40 text-rose-200';

  const HeaderIcon = isPermissionError ? Shield : isDismOrWmiTask ? Wrench : AlertTriangle;

  return (
    <section
      data-testid="recovery-guidance-alert-panel"
      aria-label={isKo ? '실패 원인 분석 및 원클릭 대체 복구 가이드' : 'Failure diagnosis and one-click recovery guide'}
      className={`${surfaceCls} px-4 sm:px-6 py-4 max-h-[44vh] overflow-y-auto custom-scrollbar z-40 shadow-2xl`}
    >
      <div className="max-w-7xl mx-auto space-y-3.5">
        {/* Header Row */}
        <div className={`flex flex-wrap items-start justify-between gap-3 pb-3 border-b ${dividerCls}`}>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-bold whitespace-nowrap ${categoryToneCls}`}
              >
                <HeaderIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{isKo ? guide.categoryLabelKo : guide.categoryLabelEn}</span>
              </span>
              <span className="font-bold text-sm truncate">{statusTitle}</span>
              {diagnosis.matchedCode && (
                <>
                  <span aria-hidden="true" className="opacity-40">·</span>
                  <code
                    data-testid="recovery-alert-error-code"
                    className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md border whitespace-nowrap ${
                      isLight
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                    }`}
                  >
                    {diagnosis.matchedCode}
                  </code>
                </>
              )}
              {diagnosis.attemptCount > 1 && (
                <>
                  <span aria-hidden="true" className="opacity-40">·</span>
                  <span className={`font-mono tabular-nums text-[11px] whitespace-nowrap ${mutedCls}`}>
                    {isKo ? `${diagnosis.attemptCount}회 실패` : `${diagnosis.attemptCount} failures`}
                  </span>
                </>
              )}
            </div>
            <p className={`text-xs leading-relaxed ${mutedCls}`}>
              {isKo ? guide.summaryKo : guide.summaryEn}
            </p>
            {statusMessage && (
              <p className={`text-[11.5px] font-mono break-words opacity-85 ${mutedCls}`}>
                {statusMessage}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isPermissionError && (
              <button
                type="button"
                data-testid="recovery-alert-elevate-btn"
                disabled={elevating}
                onClick={onElevate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {elevating
                    ? (isKo ? '권한 승격 요청 중...' : 'Requesting Admin...')
                    : (isKo ? '관리자 권한으로 즉시 재실행' : 'Restart as Admin')}
                </span>
              </button>
            )}

            {primaryAlt && (
              <button
                type="button"
                data-testid="recovery-alert-primary-alt-btn"
                onClick={() => onExecuteAlternative(primaryAlt.fixKey)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Play className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isKo
                    ? `1순위 대체 복구: ${primaryAlt.labelKo}`
                    : `Run #1 Alt: ${primaryAlt.labelEn}`}
                </span>
              </button>
            )}

            {onOpenHelpDetail && (
              <button
                type="button"
                data-testid="recovery-alert-help-btn"
                onClick={onOpenHelpDetail}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-100 hover:bg-white/10'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{isKo ? '항목 상세 가이드' : 'Item Guide'}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="recovery-alert-collapse-btn"
              onClick={onCollapse}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isLight
                  ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              <span>{isKo ? '접기' : 'Collapse'}</span>
            </button>
          </div>
        </div>

        {elevateNotice && (
          <div
            data-testid="recovery-alert-elevate-notice"
            className={`px-3 py-2 rounded-lg border text-xs ${
              isLight
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-amber-500/15 border-amber-500/35 text-amber-100'
            }`}
          >
            {elevateNotice}
          </div>
        )}

        {/* Two-column recovery guide grid */}
        <div
          data-testid="recovery-alert-steps"
          className="grid grid-cols-1 lg:grid-cols-2 gap-3"
        >
          {/* Left: Ranked One-Click Alternative Remediation */}
          <div className={`${cardCls} rounded-xl p-3 space-y-2.5`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold flex items-center gap-1.5">
                <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span>
                  {isKo ? '원클릭 추천 대체 복구 순서' : 'Ranked One-Click Alternative Fixes'}
                </span>
              </h3>
              <span className={`text-[11px] font-mono tabular-nums whitespace-nowrap ${mutedCls}`}>
                {isKo ? `${alternatives.length}건` : `${alternatives.length} options`}
              </span>
            </div>

            {alternatives.length > 0 ? (
              <div className="space-y-2">
                {alternatives.map((alt) => (
                  <div
                    key={alt.fixKey}
                    className={`flex items-start justify-between gap-3 p-2.5 rounded-lg border ${
                      isLight
                        ? 'bg-white border-slate-200'
                        : 'bg-black/25 border-white/10'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                        <span className="font-mono tabular-nums text-indigo-500">
                          #{alt.priority}
                        </span>
                        <span>{isKo ? alt.labelKo : alt.labelEn}</span>
                        {alt.offlineSupported && (
                          <span className={`text-[10.5px] font-mono ${mutedCls}`}>
                            · WinPE
                          </span>
                        )}
                      </div>
                      <p className={`text-[11.5px] leading-snug ${mutedCls}`}>
                        {isKo ? alt.reasonKo : alt.reasonEn}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid={`recovery-alert-alt-btn-${alt.fixKey}`}
                      onClick={() => onExecuteAlternative(alt.fixKey)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        alt.priority === 1
                          ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          : isLight
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
                          : 'bg-white/10 hover:bg-white/15 text-slate-100 border border-white/15'
                      }`}
                    >
                      <Play className="w-3 h-3 shrink-0" />
                      <span>{isKo ? '즉시 실행' : 'Run Now'}</span>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className={`text-xs ${mutedCls}`}>
                {isKo
                  ? '자동 대체 항목이 없어 오른쪽 수동 CLI 복구 절차를 안내합니다.'
                  : 'No automatic catalog alternative matched; follow the CLI steps on the right.'}
              </p>
            )}
          </div>

          {/* Right: Manual DISM / WMI / Permission Troubleshooting Steps */}
          <div className={`${cardCls} rounded-xl p-3 space-y-2.5`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>
                  {isKo
                    ? '상황별 수동 · 관리자 터미널 복구 가이드'
                    : 'Contextual Admin CLI Recovery Steps'}
                </span>
              </h3>
              <span className={`text-[11px] font-mono tabular-nums whitespace-nowrap ${mutedCls}`}>
                {isKo ? `${manualSteps.length}단계` : `${manualSteps.length} steps`}
              </span>
            </div>

            {copyError && (
              <div
                role="alert"
                data-testid="recovery-alert-copy-error"
                className={`px-2.5 py-1.5 rounded-lg border text-[11.5px] ${
                  isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                }`}
              >
                {copyError}
              </div>
            )}

            <div className="space-y-2">
              {manualSteps.map((step, idx) => {
                const isCopied = Boolean(step.command && copiedCmd === step.command);
                return (
                  <div
                    key={`${step.titleKo}-${idx}`}
                    className={`p-2.5 rounded-lg border space-y-1.5 ${
                      isLight
                        ? 'bg-white border-slate-200'
                        : 'bg-black/25 border-white/10'
                    }`}
                  >
                    <div className="text-xs font-bold">
                      {isKo ? step.titleKo : step.titleEn}
                    </div>
                    <p className={`text-[11.5px] leading-snug ${mutedCls}`}>
                      {isKo ? step.noteKo : step.noteEn}
                    </p>
                    {step.command && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <code
                          className={`flex-1 min-w-0 font-mono text-[11px] px-2 py-1 rounded-md border overflow-x-auto whitespace-nowrap ${
                            isLight
                              ? 'bg-slate-100 border-slate-200 text-slate-900'
                              : 'bg-black/50 border-white/10 text-emerald-200'
                          }`}
                        >
                          {step.command}
                        </code>
                        <button
                          type="button"
                          data-testid="recovery-alert-copy-cmd-btn"
                          onClick={() => onCopyCommand(step.command!)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            isLight
                              ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                              : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/15'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                              <span>{isKo ? '복사됨' : 'Copied'}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 shrink-0" />
                              <span>{isKo ? '명령 복사' : 'Copy'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default RecoveryGuidanceAlertPanel;
