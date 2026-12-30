import React from 'react';
import { Layers, ListChecks, RotateCcw, Wrench } from 'lucide-react';
import type { RebootResumeSession } from '@/services/rebootResumeService';

interface DiagnosticRebootGuidanceBannerProps {
  isLight: boolean;
  isKo: boolean;
  pendingRebootNotice: RebootResumeSession | null;
  onOpenRebootGuidance: () => void;
}

export const DiagnosticRebootGuidanceBanner: React.FC<DiagnosticRebootGuidanceBannerProps> = ({
  isLight,
  isKo,
  pendingRebootNotice,
  onOpenRebootGuidance
}) => (
  <div
    role="region"
    aria-label={isKo ? '재부팅 안내 및 이어서 작업' : 'Reboot Guidance & Continuation'}
    className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
      isLight
        ? 'bg-amber-50 border-amber-300 text-amber-950'
        : 'bg-amber-950/35 border-amber-500/40 text-amber-100'
    }`}
  >
    <div className="flex items-start gap-2.5 min-w-0 flex-1">
      <RotateCcw className={`w-5 h-5 shrink-0 mt-0.5 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
      <div className="space-y-0.5 min-w-0">
        <div className="text-sm font-bold">
          {pendingRebootNotice
            ? isKo
              ? '재부팅 안내 · 변경 반영 및 자동 이어서 작업 대기 중'
              : 'Reboot Guidance · Changes & Continuation Pending'
            : isKo
            ? 'Windows OS 재부팅 대기 플래그 감지됨'
            : 'Windows Pending Reboot Detected'}
        </div>
        <p className={`text-xs ${isLight ? 'text-amber-900/90' : 'text-amber-200/85'}`}>
          {pendingRebootNotice
            ? pendingRebootNotice.remainingIssues.length > 0
              ? isKo
                ? `적용 완료 ${pendingRebootNotice.completedFixes.filter((f) => f.succeeded).length}건 · 재부팅 후 남은 복구 ${pendingRebootNotice.remainingIssues.length}건 및 재검증이 자동 이어집니다.`
                : `${pendingRebootNotice.completedFixes.filter((f) => f.succeeded).length} applied · ${pendingRebootNotice.remainingIssues.length} queued fix(es) and rescan will auto-resume after reboot.`
              : isKo
              ? `적용 완료 ${pendingRebootNotice.completedFixes.filter((f) => f.succeeded).length}건 · 재부팅 후 자동 복귀 및 검증을 완료합니다.`
              : `${pendingRebootNotice.completedFixes.filter((f) => f.succeeded).length} applied · Reboot to finalize changes and auto-verify.`
            : isKo
            ? '시스템 업데이트 또는 드라이버 변경으로 인해 Windows가 재부팅을 기다리고 있습니다. 자동 재부팅 및 이어서 점검을 시작할 수 있습니다.'
            : 'Windows has a pending system reboot flag. Start guided reboot to finalize pending OS updates and verify health.'}
        </p>
      </div>
    </div>

    <button
      type="button"
      onClick={onOpenRebootGuidance}
      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
    >
      <RotateCcw className="w-3.5 h-3.5" />
      <span>{isKo ? '재부팅 안내 · 자동 재부팅' : 'Open Reboot Guidance'}</span>
    </button>
  </div>
);

interface DiagnosticResultsTabSwitcherProps {
  isLight: boolean;
  isKo: boolean;
  isExpertMode: boolean;
  mutedText: string;
  resultsViewTab: 'summary' | 'details' | 'recovery';
  activeIssuesCount: number;
  overallHealthScore: number;
  totalHealthy: number;
  totalChecks: number;
  onSelectTab: (tab: 'summary' | 'details' | 'recovery') => void;
}

export const DiagnosticResultsTabSwitcher: React.FC<DiagnosticResultsTabSwitcherProps> = ({
  isLight,
  isKo,
  isExpertMode,
  mutedText,
  resultsViewTab,
  activeIssuesCount,
  overallHealthScore,
  totalHealthy,
  totalChecks,
  onSelectTab
}) => (
  <div
    role="tablist"
    aria-label={isKo ? '진단 결과 보기 전환' : 'Diagnostic Results View'}
    className={`flex flex-wrap items-center justify-between gap-2 p-1 rounded-xl border ${
      isLight ? 'bg-slate-100/80 border-slate-200' : 'bg-slate-950/70 border-white/10'
    }`}
  >
    <div className="flex flex-wrap items-center gap-1">
      <button
        type="button"
        role="tab"
        aria-selected={resultsViewTab === 'summary'}
        onClick={() => onSelectTab('summary')}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
          resultsViewTab === 'summary'
            ? isLight
              ? 'bg-white text-slate-900 shadow-xs'
              : 'bg-indigo-600 text-white'
            : isLight
            ? 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
        }`}
      >
        <Layers className="w-3.5 h-3.5" />
        <span>{isKo ? '요약 (기본)' : 'Summary'}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={resultsViewTab === 'details'}
        onClick={() => onSelectTab('details')}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
          resultsViewTab === 'details'
            ? isLight
              ? 'bg-white text-slate-900 shadow-xs'
              : 'bg-indigo-600 text-white'
            : isLight
            ? 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
        }`}
      >
        <ListChecks className="w-3.5 h-3.5" />
        <span>
          {isKo
            ? `상세 문제 · 8대 영역 (${activeIssuesCount})`
            : `Details & Audit (${activeIssuesCount})`}
        </span>
      </button>
      {isExpertMode && (
        <button
          type="button"
          role="tab"
          aria-selected={resultsViewTab === 'recovery'}
          onClick={() => onSelectTab('recovery')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
            resultsViewTab === 'recovery'
              ? isLight
                ? 'bg-white text-slate-900 shadow-xs'
                : 'bg-indigo-600 text-white'
              : isLight
              ? 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
          }`}
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>{isKo ? '백업 롤백 · WinPE 복구' : 'Rollback & WinPE Boot'}</span>
        </button>
      )}
    </div>
    <span className={`px-2 text-[11px] font-mono tabular-nums ${mutedText}`}>
      {overallHealthScore}/100 · {totalHealthy}/{totalChecks}
    </span>
  </div>
);
