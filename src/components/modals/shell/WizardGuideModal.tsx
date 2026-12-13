import React, { useState, useEffect } from 'react';
import { WizardIssueRecord, WIZARD_KB_URLS } from '@/services/wizardKnowledgeService';
import { HELP_DATA, HELP_DATA_EN, HelpItem } from '@/constants/helpData';
import { THEMES } from '@/constants';
import { useAppStore } from '@/store/useAppStore';
import { Language } from '@/types';
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Wrench,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

interface WizardGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  issue?: WizardIssueRecord | null;
  relatedIssues?: WizardIssueRecord[];
  onExecuteBuiltinFix?: (fixKey: string) => Promise<boolean> | boolean | void;
}

const EMPTY_WIZARD_ISSUES: WizardIssueRecord[] = [];

const WizardGuideModal: React.FC<WizardGuideModalProps> = ({
  isOpen,
  onClose,
  lang,
  issue,
  relatedIssues = EMPTY_WIZARD_ISSUES,
  onExecuteBuiltinFix
}) => {
  const { themeId, fixStatusMap } = useAppStore();
  const isLight = Boolean(THEMES[themeId]?.isLight);
  const isKo = lang === 'KO';

  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(issue?.id || relatedIssues[0]?.id || null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const relatedIdsKey = relatedIssues.map((item) => item.id).join(',');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIssueId(issue?.id || relatedIssues[0]?.id || null);
    setCopiedScript(false);
  }, [isOpen, issue?.id, relatedIdsKey]);

  if (!isOpen) return null;

  const activeIssue: WizardIssueRecord | null =
    (relatedIssues.length > 0 && relatedIssues.find((item) => item.id === selectedIssueId)) ||
    issue ||
    relatedIssues[0] ||
    null;

  if (!activeIssue) return null;

  const helpMap: Record<string, HelpItem> = isKo ? HELP_DATA : HELP_DATA_EN;
  const title = isKo ? activeIssue.title : activeIssue.titleEn;
  const symptoms = isKo ? activeIssue.symptoms : activeIssue.symptomsEn;
  const steps = isKo
    ? (activeIssue.manualSteps.length > 0 ? activeIssue.manualSteps : activeIssue.manualStepsEn)
    : (activeIssue.manualStepsEn.length > 0 ? activeIssue.manualStepsEn : activeIssue.manualSteps);

  const validMappedKeys = activeIssue.mappedFixKeys.filter((k) => Boolean(helpMap[k]));

  const handleCopyScript = async () => {
    if (!activeIssue.script) return;
    try {
      await navigator.clipboard.writeText(activeIssue.script);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // Fallback ignored if clipboard unavailable
    }
  };

  const handleRunSafeFix = async (fixKey: string) => {
    setRunningKey(fixKey);
    try {
      if (onExecuteBuiltinFix) {
        await onExecuteBuiltinFix(fixKey);
      } else {
        window.dispatchEvent(new CustomEvent('ahbi-run-builtin-fix', { detail: { fixKey } }));
      }
    } finally {
      setRunningKey(null);
    }
  };

  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const surfaceBg = isLight ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100';
  const panelBg = isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10';
  const dividerClass = isLight ? 'border-slate-200' : 'border-white/10';

  const switcherList =
    relatedIssues.length > 1
      ? relatedIssues
      : issue && relatedIssues.length === 1 && relatedIssues[0].id !== issue.id
      ? [issue, ...relatedIssues]
      : [];

  return (
    <div className={`flex flex-col h-full max-h-[85vh] overflow-hidden ${surfaceBg}`}>
      {/* Header */}
      <div className={`px-6 py-4 border-b flex items-start justify-between gap-4 shrink-0 ${dividerClass}`}>
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
              isLight ? 'bg-indigo-600 text-white' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
            }`}
          >
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums ${mutedText}`}>
              <span>{activeIssue.category}</span>
              {activeIssue.code && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={isLight ? 'text-indigo-700 font-semibold' : 'text-indigo-300 font-semibold'}>
                    {activeIssue.code}
                  </span>
                </>
              )}
              {activeIssue.windowsVersions.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeIssue.windowsVersions.join(' / ')}</span>
                </>
              )}
            </div>
            <h3 className={`text-base font-bold leading-snug mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {title}
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={isKo ? '닫기' : 'Close'}
          className={`p-2 min-w-[36px] min-h-[36px] rounded-lg border transition-colors cursor-pointer shrink-0 ${
            isLight
              ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
              : 'border-white/10 text-slate-400 hover:bg-white/10 hover:text-white'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Optional Multi-Match Switcher */}
      {switcherList.length > 1 && (
        <div className={`px-6 py-2.5 border-b flex items-center gap-2 overflow-x-auto shrink-0 ${dividerClass}`}>
          <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${mutedText}`}>
            {isKo ? `연관 가이드 ${switcherList.length}건:` : `Matched guides (${switcherList.length}):`}
          </span>
          {switcherList.map((entry) => {
            const isActive = entry.id === activeIssue.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => {
                  setSelectedIssueId(entry.id);
                  setCopiedScript(false);
                }}
                className={`px-2.5 py-1 min-h-[32px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-indigo-600 text-white'
                    : isLight
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {entry.code || (isKo ? entry.title : entry.titleEn)}
              </button>
            );
          })}
        </div>
      )}

      {/* Body */}
      <div className="p-6 space-y-6 overflow-y-auto flex-1 min-h-0 custom-scrollbar">
        {/* Symptoms Summary */}
        {symptoms && (
          <div className="space-y-1.5">
            <h4 className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              {isKo ? '주요 증상 및 원인' : 'Symptoms & Root Cause'}
            </h4>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
              {symptoms}
            </p>
          </div>
        )}

        {/* Section 1: Verified Built-in AhBi_BaroFix Safe Fixes */}
        {validMappedKeys.length > 0 && (
          <div className={`p-4 rounded-xl border space-y-3 ${panelBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className={`w-4 h-4 shrink-0 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                <h4 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {isKo ? 'AhBi_BaroFix 검증된 내장 원클릭 복구 연결' : 'Verified Built-in One-Click Repairs'}
                </h4>
              </div>
              <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                {isKo ? `${validMappedKeys.length}개 안전 도구 매핑됨` : `${validMappedKeys.length} mapped`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {validMappedKeys.map((fixKey) => {
                const helpItem = helpMap[fixKey];
                const fixState = fixStatusMap[fixKey];
                const isRunning = runningKey === fixKey || fixState?.status === 'running';
                const isSuccess = fixState?.status === 'success';
                const isError = fixState?.status === 'error';

                return (
                  <div
                    key={fixKey}
                    className={`p-3 rounded-lg border flex flex-col justify-between gap-2.5 ${
                      isLight ? 'bg-white border-slate-200' : 'bg-slate-900/80 border-white/10'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold leading-snug">{helpItem.title}</span>
                        <Wrench className={`w-3.5 h-3.5 shrink-0 ${mutedText}`} />
                      </div>
                      <p className={`text-[11px] leading-relaxed line-clamp-2 ${mutedText}`}>
                        {helpItem.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="text-[11px] tabular-nums min-w-0">
                        {isSuccess && (
                          <span className={`inline-flex items-center gap-1 font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isKo ? '완료' : 'Done'}</span>
                          </span>
                        )}
                        {isError && (
                          <span className={`inline-flex items-center gap-1 font-semibold ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>{isKo ? '오류' : 'Failed'}</span>
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => handleRunSafeFix(fixKey)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50"
                      >
                        {isRunning ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                        <span>{isRunning ? (isKo ? '실행 중' : 'Running') : (isKo ? '안전 복구 실행' : 'Run Fix')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Section 2: Step-by-Step Manual Instructions */}
        {steps.length > 0 && (
          <div className="space-y-2.5">
            <h4 className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              {isKo ? `단계별 수동 해결 절차 (${steps.length}단계)` : `Step-by-Step Resolution Guide (${steps.length} steps)`}
            </h4>
            <ol className="space-y-2">
              {steps.map((stepText, idx) => (
                <li
                  key={idx}
                  className={`p-3 rounded-xl border flex items-start gap-3 text-xs leading-relaxed ${panelBg}`}
                >
                  <span
                    className={`font-mono font-bold tabular-nums shrink-0 ${
                      isLight ? 'text-indigo-700' : 'text-indigo-300'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className={isLight ? 'text-slate-800' : 'text-slate-200'}>{stepText}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Section 3: Read-Only PowerShell Reference Preview & Copy */}
        {activeIssue.script && (
          <div className={`p-4 rounded-xl border space-y-3 ${panelBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className={`w-4 h-4 shrink-0 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
                <h4 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {isKo ? '참고 명령 스크립트 미리보기 (읽기 전용)' : 'Reference PowerShell Script Preview (Read-Only)'}
                </h4>
              </div>
              <button
                type="button"
                onClick={handleCopyScript}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  copiedScript
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : isLight
                    ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedScript ? (isKo ? '명령어 복사됨' : 'Copied') : (isKo ? '명령어 복사' : 'Copy Script')}</span>
              </button>
            </div>

            <div className={`flex items-start gap-2 text-[11px] ${isLight ? 'text-amber-800' : 'text-amber-300/90'}`}>
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                {activeIssue.scriptSafetyWarning ||
                  (isKo
                    ? '보안 정책에 따라 외부에서 수집된 스크립트는 자동 실행되지 않습니다. 내용을 직접 검토한 뒤 복사하여 관리자 터미널에서 사용하세요.'
                    : 'For safety, remote reference scripts are read-only and never auto-executed. Review commands carefully before copying to an elevated terminal.')}
              </span>
            </div>

            <pre
              className={`p-3.5 rounded-lg border text-[11px] font-mono leading-relaxed overflow-x-auto max-h-60 custom-scrollbar ${
                isLight ? 'bg-slate-900 text-slate-100 border-slate-800' : 'bg-black/60 text-slate-200 border-white/10'
              }`}
            >
              <code>{activeIssue.script}</code>
            </pre>
          </div>
        )}

        {/* Section 4: Official Source References */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              {isKo ? '공식 참고 문서 및 출처' : 'Official References & Source'}
            </h4>
            {activeIssue.hasBrokenLinks && (
              <span className={`text-[11px] ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
                {isKo ? '일부 만료된 외부 링크가 제외되었습니다' : 'Expired external links filtered out'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeIssue.sourceUrls.map((url, idx) => (
              <a
                key={`${url}-${idx}`}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-medium transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-indigo-700 hover:bg-indigo-50'
                    : 'bg-white/5 border-white/15 text-indigo-300 hover:bg-white/10'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[280px]">{url}</span>
              </a>
            ))}
            <a
              href={WIZARD_KB_URLS.siteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-medium transition-colors ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>{isKo ? 'Windows Fix Wizard 웹 허브' : 'Windows Fix Wizard Hub'}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className={`px-6 py-3.5 border-t flex items-center justify-between gap-3 shrink-0 ${dividerClass}`}>
        <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
          {activeIssue.updatedAt
            ? `${isKo ? '갱신' : 'Updated'}: ${activeIssue.updatedAt.slice(0, 10)}`
            : (activeIssue.source || 'Windows Fix Wizard')}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 min-h-[38px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
        >
          {isKo ? '닫기' : 'Close'}
        </button>
      </div>
    </div>
  );
};

export default WizardGuideModal;
