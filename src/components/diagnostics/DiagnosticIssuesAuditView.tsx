import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  EyeOff,
  HelpCircle,
  Home,
  Info,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldPlus,
  SlidersHorizontal,
  Terminal,
  Unlock,
  X
} from 'lucide-react';
import {
  FullScanReport,
  SCAN_DOMAINS_META,
  ScanDomainId,
  ScanIssue,
  ScanSeverity
} from '@/services/windowsAutoScanner';
import { ScanComparisonDiff } from '@/services/scanIntelligence';
import {
  extractRegistryKeysFromCommand,
  FixRuntimeContext,
  getContextualFixCommandSpec
} from '@/services/fixCommandCatalog';
import {
  matchWizardIssuesForBsod,
  matchWizardIssuesForDiagnosticEvent,
  matchWizardIssuesForScanIssue,
  WizardIssueRecord
} from '@/services/wizardKnowledgeService';
import type { HelpItem } from '@/constants/helpData';
import {
  diagnoseFixFailure,
  getFixExecutionFailure
} from '@/services/fixFailureDiagnosisService';
import FixFailureDiagnosisCard from '@/components/diagnostics/FixFailureDiagnosisCard';
import type { PolicyLockOverrideEntry } from '@/services/environmentContextService';
import {
  HomeOfficeExclusionPrefs,
  evaluateHomeOfficeIssueExclusion,
  getEffectiveHomeOfficeExcludedIds,
  getHomeOfficeExclusionDisplayMeta,
  isProtectedCriticalIssueId,
  loadHomeOfficeExclusionPrefs,
  registerDetectedIssueAsManualException,
  subscribeHomeOfficeExclusionChange
} from '@/services/homeOfficeExclusionService';
import { HomeOfficeExclusionDrawer } from '@/components/diagnostics/HomeOfficeExclusionDrawer';

export type IssueApplyState = 'pending' | 'applying' | 'applied' | 'failed';
export type WizardIssueMatch = WizardIssueRecord;

interface DiagnosticIssuesAuditViewProps {
  isLight: boolean;
  isKo: boolean;
  mutedText: string;
  phase: 'idle' | 'scanning' | 'diagnosed' | 'applying' | 'verifying' | 'verified';
  isBusy: boolean;
  isExecuting: boolean;
  report: FullScanReport;
  activeSpecCtx: FixRuntimeContext;
  activeReportIssues: ScanIssue[];
  ignoredReportIssues: ScanIssue[];
  ignoredIssueIds: string[];
  selectedIssueIds: string[];
  selectedIssues: ScanIssue[];
  visiblePool: ScanIssue[];
  filteredIssues: ScanIssue[];
  issueSearch: string;
  severityFilter: 'all' | ScanSeverity;
  domainFilter: 'all' | ScanDomainId;
  showIgnored: boolean;
  auditAbnormalOnly: boolean;
  expandedAuditDomains: Partial<Record<ScanDomainId, boolean>>;
  expandedTechIds: Record<string, boolean>;
  rescanningDomainId: ScanDomainId | null;
  issueStates: Record<string, IssueApplyState>;
  failedReasons: Record<string, string>;
  copiedCmdKey: string | null;
  createRestoreBeforeApply: boolean;
  restorePointState: 'idle' | 'creating' | 'created' | 'failed' | 'skipped';
  totalEstimatedSec: number;
  activeComparisonDiff: ScanComparisonDiff | null;
  issueClusterTitleMap: Map<string, string>;
  wizardIssues: WizardIssueMatch[];
  helpMap: Record<string, HelpItem>;
  isIssueRebootRequired: (issue: ScanIssue) => boolean;
  getFailureGuidanceReason: (ctx: FixRuntimeContext) => string;
  onOpenBsodLookup: () => void;
  onOpenWizardModal: (payload: { issue: WizardIssueMatch; relatedIssues: WizardIssueMatch[] }) => void;
  onShowHelp?: (fixKey: string, title: string, description: string) => void;
  onExecuteBuiltinFix: (fixKey: string) => Promise<boolean>;
  onMarkResolvedPreviewKey: (fixKey: string) => void;
  onApplySingleIssue: (issue: ScanIssue) => Promise<void>;
  onApplyAndVerify: (issuesToApply: ScanIssue[]) => Promise<void>;
  onCreateRestoreChange: (checked: boolean) => void;
  onSelectAllIssues: () => void;
  onSelectSafeIssues: () => void;
  onClearIssueSelection: () => void;
  onIssueSearchChange: (q: string) => void;
  onSeverityFilterChange: (sev: 'all' | ScanSeverity) => void;
  onDomainFilterChange: (dom: 'all' | ScanDomainId) => void;
  onToggleShowIgnored: () => void;
  onClearIgnored: () => void;
  onToggleIssueSelection: (id: string) => void;
  onToggleTechDetail: (id: string) => void;
  onToggleIgnore: (id: string) => void;
  onCopyCommand: (key: string, cmd: string) => void;
  onOpenPreviewModal: (issues: ScanIssue[]) => void;
  onAuditAbnormalOnlyChange: (checked: boolean) => void;
  onSetAllAuditsExpanded: (expanded: boolean) => void;
  onToggleAuditDomain: (dom: ScanDomainId) => void;
  onRescanSingleDomain: (dom: ScanDomainId) => void;
  unlockedPolicyIssueIds?: string[];
  policyOverrides?: PolicyLockOverrideEntry[];
  onUnlockPolicyIssue?: (id: string, reasonNote?: string) => void;
  onRelockPolicyIssue?: (id: string) => void;
}

export const DiagnosticIssuesAuditView: React.FC<DiagnosticIssuesAuditViewProps> = ({
  isLight,
  isKo,
  mutedText,
  phase,
  isBusy,
  isExecuting,
  report,
  activeSpecCtx,
  activeReportIssues,
  ignoredReportIssues,
  ignoredIssueIds,
  selectedIssueIds,
  selectedIssues,
  visiblePool,
  filteredIssues,
  issueSearch,
  severityFilter,
  domainFilter,
  showIgnored,
  auditAbnormalOnly,
  expandedAuditDomains,
  expandedTechIds,
  rescanningDomainId,
  issueStates,
  failedReasons,
  copiedCmdKey,
  createRestoreBeforeApply,
  restorePointState,
  totalEstimatedSec,
  activeComparisonDiff,
  issueClusterTitleMap,
  wizardIssues,
  helpMap,
  isIssueRebootRequired,
  getFailureGuidanceReason,
  onOpenBsodLookup,
  onOpenWizardModal,
  onShowHelp,
  onExecuteBuiltinFix,
  onMarkResolvedPreviewKey,
  onApplySingleIssue,
  onApplyAndVerify,
  onCreateRestoreChange,
  onSelectAllIssues,
  onSelectSafeIssues,
  onClearIssueSelection,
  onIssueSearchChange,
  onSeverityFilterChange,
  onDomainFilterChange,
  onToggleShowIgnored,
  onClearIgnored,
  onToggleIssueSelection,
  onToggleTechDetail,
  onToggleIgnore,
  onCopyCommand,
  onOpenPreviewModal,
  onAuditAbnormalOnlyChange,
  onSetAllAuditsExpanded,
  onToggleAuditDomain,
  onRescanSingleDomain,
  unlockedPolicyIssueIds = [],
  policyOverrides = [],
  onUnlockPolicyIssue,
  onRelockPolicyIssue
}) => {
  const [confirmUnlockIssueId, setConfirmUnlockIssueId] = React.useState<string | null>(null);
  const [unlockReasonNote, setUnlockReasonNote] = React.useState<string>('');
  const [homeOfficePrefs, setHomeOfficePrefs] = React.useState<HomeOfficeExclusionPrefs>(() =>
    loadHomeOfficeExclusionPrefs()
  );
  const [homeOfficeFilter, setHomeOfficeFilter] = React.useState<'all' | 'actionable' | 'benign'>('all');
  const [showExclusionDrawer, setShowExclusionDrawer] = React.useState(false);
  const [fpNotice, setFpNotice] = React.useState<string | null>(null);
  const fpNoticeTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (fpNoticeTimerRef.current !== null) {
        window.clearTimeout(fpNoticeTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => subscribeHomeOfficeExclusionChange(setHomeOfficePrefs), []);

  const handleQuickRegisterException = (issue: ScanIssue) => {
    const res = registerDetectedIssueAsManualException(issue, { isKo });
    if (!res.ok) return;
    const label = isKo ? issue.titleKo : issue.titleEn;
    const msg =
      res.mode === 'enabled_builtin'
        ? isKo
          ? `'${label}' 기본 오탐지 제외 규칙을 활성화했습니다.`
          : `Enabled built-in exclusion rule for '${label}'.`
        : isKo
        ? `'${label}' 오류를 오탐지 예외 목록에 수동 등록했습니다.`
        : `Registered '${label}' in false-positive exceptions.`;
    setFpNotice(msg);
    if (fpNoticeTimerRef.current !== null) {
      window.clearTimeout(fpNoticeTimerRef.current);
    }
    fpNoticeTimerRef.current = window.setTimeout(() => {
      setFpNotice((cur) => (cur === msg ? null : cur));
      fpNoticeTimerRef.current = null;
    }, 3200);
  };

  const homeOfficeExcludedIds = React.useMemo(
    () => getEffectiveHomeOfficeExcludedIds(homeOfficePrefs),
    [homeOfficePrefs]
  );
  const isHomeOfficeActive =
    homeOfficePrefs.profile !== 'off' ||
    homeOfficePrefs.enabledIds.length > 0 ||
    (homeOfficePrefs.customEntries?.length || 0) > 0;

  const benignPoolCount = React.useMemo(
    () =>
      visiblePool.filter((i) =>
        isHomeOfficeActive
          ? evaluateHomeOfficeIssueExclusion(i, activeReportIssues, homeOfficePrefs, homeOfficeExcludedIds).excluded
          : !i.policyLocked && Boolean(getHomeOfficeExclusionDisplayMeta(i.id, homeOfficePrefs))
      ).length,
    [visiblePool, activeReportIssues, isHomeOfficeActive, homeOfficePrefs, homeOfficeExcludedIds]
  );

  const actionablePoolCount = React.useMemo(
    () =>
      visiblePool.filter((i) =>
        isHomeOfficeActive
          ? !evaluateHomeOfficeIssueExclusion(i, activeReportIssues, homeOfficePrefs, homeOfficeExcludedIds).excluded
          : true
      ).length,
    [visiblePool, activeReportIssues, isHomeOfficeActive, homeOfficePrefs, homeOfficeExcludedIds]
  );

  const unignoredBenignIds = React.useMemo(() => {
    const ignoredSet = new Set(ignoredIssueIds);
    return activeReportIssues
      .filter(
        (i) =>
          !ignoredSet.has(i.id) &&
          evaluateHomeOfficeIssueExclusion(i, activeReportIssues, homeOfficePrefs, homeOfficeExcludedIds).excluded
      )
      .map((i) => i.id);
  }, [activeReportIssues, homeOfficePrefs, homeOfficeExcludedIds, ignoredIssueIds]);

  const displayIssues = React.useMemo(() => {
    if (homeOfficeFilter === 'all') return filteredIssues;
    if (homeOfficeFilter === 'benign') {
      return filteredIssues.filter((i) =>
        isHomeOfficeActive
          ? evaluateHomeOfficeIssueExclusion(i, activeReportIssues, homeOfficePrefs, homeOfficeExcludedIds).excluded
          : !i.policyLocked && Boolean(getHomeOfficeExclusionDisplayMeta(i.id, homeOfficePrefs))
      );
    }
    return filteredIssues.filter((i) =>
      isHomeOfficeActive
        ? !evaluateHomeOfficeIssueExclusion(i, activeReportIssues, homeOfficePrefs, homeOfficeExcludedIds).excluded
        : true
    );
  }, [filteredIssues, activeReportIssues, homeOfficeFilter, isHomeOfficeActive, homeOfficePrefs, homeOfficeExcludedIds]);

  const handleApplyToIgnored = React.useCallback(
    (issueIds: string[]) => {
      const ignoredSet = new Set(ignoredIssueIds);
      for (const id of issueIds) {
        if (!ignoredSet.has(id)) {
          onToggleIgnore(id);
        }
      }
    },
    [ignoredIssueIds, onToggleIgnore]
  );

  return (
    <div className="space-y-4">
      {/* BSOD BugCheck Stop Codes & Extracted Event Error Codes Panel */}
      {(report.selectedDomains.includes('bsod_driver') ||
        report.selectedDomains.includes('update_store') ||
        report.selectedDomains.includes('network_dns') ||
        report.selectedDomains.includes('apps_runtime') ||
        report.bsodEvents.length > 0 ||
        report.diagnosticEvents.length > 0) && (
        <div
          className={`p-3.5 rounded-xl border space-y-3 ${
            report.bsodEvents.length > 0
              ? isLight
                ? 'bg-rose-50/70 border-rose-200'
                : 'bg-rose-950/20 border-rose-500/30'
              : isLight
              ? 'bg-slate-50/70 border-slate-200'
              : 'bg-slate-950/45 border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {report.bsodEvents.length > 0 ? (
                <AlertTriangle className={`w-4 h-4 shrink-0 ${isLight ? 'text-rose-700' : 'text-rose-400'}`} />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              )}
              <span className="text-xs font-bold">
                {isKo
                  ? '블루스크린(BSOD) 스톱 코드 · 업데이트 · 앱 · 드라이버 오류 코드 분석'
                  : 'BSOD Stop Codes & Extracted Event Fault Analysis'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                {report.bsodEvents.length > 0 || report.diagnosticEvents.length > 0
                  ? isKo
                    ? `BSOD 코드 ${report.bsodEvents.length}건 · 이벤트 코드 ${report.diagnosticEvents.length}건`
                    : `${report.bsodEvents.length} BSOD · ${report.diagnosticEvents.length} event code(s)`
                  : isKo
                  ? 'BugCheck·Kernel-Power 41·.dmp 헤더·WHEA 점검 완료 (이상 없음)'
                  : 'BugCheck, KP41, .dmp header & WHEA clean'}
              </span>
              <button
                type="button"
                onClick={onOpenBsodLookup}
                className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                {isKo ? '코드 직접 조회' : 'Lookup Code'}
              </button>
            </div>
          </div>

          {report.bsodEvents.length > 0 && (
            <div className="space-y-2">
              {report.bsodEvents.map((ev, idx) => {
                const bsodFix = helpMap[ev.recommendedFixKey];
                const matchedBsodGuides = matchWizardIssuesForBsod(wizardIssues, ev, 3);
                return (
                  <div
                    key={`${ev.code}-${ev.timestamp}-${idx}`}
                    className={`p-3 rounded-lg border flex flex-col md:flex-row md:items-center justify-between gap-2.5 ${
                      isLight ? 'bg-white border-rose-200/80' : 'bg-slate-900/80 border-white/10'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={`font-mono font-bold tabular-nums ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                          {ev.code}
                        </span>
                        <span className="font-mono font-semibold">{ev.symbol}</span>
                        <span aria-hidden="true" className={mutedText}>·</span>
                        <span className={`font-mono tabular-nums ${mutedText}`}>{ev.source}</span>
                        {ev.timestamp && (
                          <>
                            <span aria-hidden="true" className={mutedText}>·</span>
                            <span className={`font-mono tabular-nums ${mutedText}`}>{ev.timestamp}</span>
                          </>
                        )}
                      </div>
                      <p className={`text-xs ${mutedText}`}>
                        {isKo ? `원인: ${ev.causeKo} — ${ev.actionKo}` : `Cause: ${ev.causeEn} — ${ev.actionEn}`}
                      </p>
                      {(ev.parameters || ev.dumpFile) && (
                        <p className={`text-[11px] font-mono tabular-nums truncate ${mutedText}`}>
                          {ev.parameters ? `${isKo ? '인수' : 'Params'}: ${ev.parameters}` : ''}
                          {ev.parameters && ev.dumpFile ? ' · ' : ''}
                          {ev.dumpFile ? `${isKo ? '덤프' : 'Dump'}: ${ev.dumpFile}` : ''}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {matchedBsodGuides.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenWizardModal({
                              issue: matchedBsodGuides[0],
                              relatedIssues: matchedBsodGuides
                            })
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            isLight
                              ? 'bg-slate-50 border-slate-300 text-indigo-700 hover:bg-indigo-50'
                              : 'bg-white/5 border-white/15 text-indigo-300 hover:bg-white/10'
                          }`}
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>
                            {isKo ? `수집 가이드 (${matchedBsodGuides.length})` : `Guides (${matchedBsodGuides.length})`}
                          </span>
                        </button>
                      )}
                      {onShowHelp && bsodFix && (
                        <button
                          type="button"
                          onClick={() => onShowHelp(ev.recommendedFixKey, bsodFix.title, bsodFix.description)}
                          aria-label={isKo ? `${bsodFix.title} 가이드 보기` : `Guide for ${bsodFix.title}`}
                          className={`p-2 min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                            isLight
                              ? 'bg-slate-50 border-slate-300 text-slate-600 hover:text-indigo-700'
                              : 'bg-white/5 border-white/15 text-slate-300 hover:text-indigo-300'
                          }`}
                        >
                          <HelpCircle className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy || isExecuting}
                        onClick={async () => {
                          const matchingIssue = activeReportIssues.find(
                            (i) => i.recommendedFixKey === ev.recommendedFixKey
                          );
                          if (matchingIssue) {
                            await onApplySingleIssue(matchingIssue);
                          } else {
                            const ok = await onExecuteBuiltinFix(ev.recommendedFixKey);
                            if (ok) {
                              onMarkResolvedPreviewKey(ev.recommendedFixKey);
                            }
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                          isLight
                            ? 'bg-rose-600 border-rose-600 text-white hover:bg-rose-500'
                            : 'bg-rose-600/80 border-rose-500 text-white hover:bg-rose-500'
                        }`}
                      >
                        <Play className="w-3 h-3" />
                        <span>{bsodFix ? bsodFix.title : isKo ? '원인 해결 적용' : 'Apply Fix'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {report.diagnosticEvents.length > 0 && (
            <div className={`pt-2.5 border-t space-y-2 ${isLight ? 'border-slate-200/90' : 'border-white/10'}`}>
              <div className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo
                  ? '이벤트 로그에서 추출된 세부 오류 코드 (업데이트 · 앱 충돌 · 드라이버)'
                  : 'Extracted Event Log Codes (Update, App Crash & Drivers)'}
              </div>
              <div className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-white/10'}`}>
                {report.diagnosticEvents.map((ev) => {
                  const evtFix = helpMap[ev.recommendedFixKey];
                  const matchedEvtGuides = matchWizardIssuesForDiagnosticEvent(wizardIssues, ev, 3);
                  const kindLabel =
                    ev.kind === 'update_error'
                      ? isKo
                        ? '업데이트 오류'
                        : 'Update Fault'
                      : ev.kind === 'app_crash'
                      ? isKo
                        ? '앱 충돌'
                        : 'App Crash'
                      : isKo
                      ? '드라이버 오류'
                      : 'Driver Fault';
                  return (
                    <div
                      key={ev.id}
                      className={`py-2.5 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-2 ${
                        isLight ? 'border-slate-200' : 'border-white/10'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span
                            className={`font-semibold ${
                              ev.kind === 'update_error'
                                ? isLight
                                  ? 'text-amber-700'
                                  : 'text-amber-300'
                                : ev.kind === 'driver_fault'
                                ? isLight
                                  ? 'text-rose-700'
                                  : 'text-rose-300'
                                : isLight
                                ? 'text-sky-700'
                                : 'text-sky-300'
                            }`}
                          >
                            {kindLabel}
                          </span>
                          <span aria-hidden="true" className={mutedText}>·</span>
                          <span className="font-mono font-bold tabular-nums">{ev.code}</span>
                          <span aria-hidden="true" className={mutedText}>·</span>
                          <span className="font-mono text-[11px]">{ev.source}</span>
                          <span aria-hidden="true" className={mutedText}>·</span>
                          <span className={`font-mono tabular-nums text-[11px] ${mutedText}`}>
                            {ev.occurrenceCount}x · {ev.timestamp}
                          </span>
                        </div>
                        <p className={`text-xs ${mutedText}`}>{isKo ? ev.detailKo : ev.detailEn}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {matchedEvtGuides.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenWizardModal({
                                issue: matchedEvtGuides[0],
                                relatedIssues: matchedEvtGuides
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[34px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                              isLight
                                ? 'bg-white border-slate-300 text-indigo-700 hover:bg-indigo-50'
                                : 'bg-white/5 border-white/15 text-indigo-300 hover:bg-white/10'
                            }`}
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>{isKo ? `수집 가이드 (${matchedEvtGuides.length})` : `Guides (${matchedEvtGuides.length})`}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy || isExecuting}
                          onClick={async () => {
                            const ok = await onExecuteBuiltinFix(ev.recommendedFixKey);
                            if (ok) {
                              onMarkResolvedPreviewKey(ev.recommendedFixKey);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[34px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-800 hover:bg-indigo-50 hover:border-indigo-400'
                              : 'bg-white/5 border-white/15 text-slate-100 hover:bg-indigo-600/30 hover:border-indigo-400'
                          }`}
                        >
                          <Play className="w-3 h-3" />
                          <span>{evtFix ? evtFix.title : ev.recommendedFixKey}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Batch Action & Search + Detected Issues List */}
      {(activeReportIssues.length > 0 || showIgnored) && (
        <>
          {!showIgnored && activeReportIssues.length > 0 && (
            <div
              className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <label
                  className={`inline-flex items-center gap-2 text-xs font-semibold ${
                    activeSpecCtx.isOfflineTarget ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={createRestoreBeforeApply && !activeSpecCtx.isOfflineTarget}
                    disabled={isBusy || activeSpecCtx.isOfflineTarget}
                    onChange={(e) => onCreateRestoreChange(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600 rounded cursor-pointer disabled:cursor-not-allowed"
                  />
                  <ShieldCheck className={`w-4 h-4 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                  <span>
                    {activeSpecCtx.isOfflineTarget
                      ? isKo
                        ? `오프라인 대상(${activeSpecCtx.targetDrive}) 복원 지점 자동 생략`
                        : `Restore point skipped for offline target (${activeSpecCtx.targetDrive})`
                      : isKo
                      ? '적용 전 시스템 복원 지점 및 자동 롤백 백업 생성 (권장)'
                      : 'Create system restore point & rollback snapshot before applying'}
                  </span>
                </label>
                {restorePointState === 'creating' && (
                  <span className="text-xs text-indigo-400 inline-flex items-center gap-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isKo ? '복원 지점 생성 중...' : 'Creating restore point...'}</span>
                  </span>
                )}
                {restorePointState === 'created' && (
                  <span className="text-xs text-emerald-400 font-semibold">
                    {isKo ? '복원 지점 생성 완료' : 'Restore point saved'}
                  </span>
                )}
                {restorePointState === 'failed' && (
                  <span className="text-xs text-amber-400 font-semibold">
                    {isKo ? '복원 지점 건너뜀 (시스템 보호 미활성)' : 'Restore point skipped (Protection disabled)'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onSelectAllIssues}
                  className={`px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {isKo ? '전체 선택' : 'Select All'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onSelectSafeIssues}
                  className={`px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {isKo ? '안전 항목만' : 'Safe Only'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onClearIssueSelection}
                  className={`px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {isKo ? '선택 해제' : 'Clear'}
                </button>

                <button
                  type="button"
                  disabled={selectedIssues.length === 0 || isBusy || isExecuting}
                  onClick={() => onApplyAndVerify(selectedIssues)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {phase === 'applying' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {phase === 'applying'
                      ? isKo
                        ? '선택 해결 적용 중...'
                        : 'Applying fixes...'
                      : isKo
                      ? `선택 ${selectedIssues.length}개 적용 + 자동 재스캔 (~${totalEstimatedSec}s)`
                      : `Apply ${selectedIssues.length} & Verify (~${totalEstimatedSec}s)`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Search + Filters */}
          <div className="space-y-2.5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={issueSearch}
                  onChange={(e) => onIssueSearchChange(e.target.value)}
                  placeholder={isKo ? '감지된 오류 제목 · 근거 · 키 검색...' : 'Filter issues by keyword, evidence or key...'}
                  aria-label={isKo ? '감지된 오류 검색' : 'Filter detected issues'}
                  className={`w-full pl-8 pr-8 py-1.5 min-h-[36px] rounded-lg border text-xs outline-none transition-colors ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500 focus:bg-white focus:border-indigo-500'
                      : 'bg-slate-950/60 border-white/15 text-slate-100 placeholder:text-slate-400 focus:border-indigo-400'
                  }`}
                />
                {issueSearch && (
                  <button
                    type="button"
                    onClick={() => onIssueSearchChange('')}
                    aria-label={isKo ? '검색어 지우기' : 'Clear search'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {ignoredReportIssues.length > 0 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-pressed={showIgnored}
                    onClick={onToggleShowIgnored}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      showIgnored
                        ? 'bg-amber-600 border-amber-500 text-white'
                        : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>
                      {showIgnored
                        ? isKo
                          ? '활성 문제 목록으로 돌아가기'
                          : 'Back to Active Issues'
                        : isKo
                        ? `무시됨 (${ignoredReportIssues.length})`
                        : `Ignored (${ignoredReportIssues.length})`}
                    </span>
                  </button>
                  {showIgnored && (
                    <button
                      type="button"
                      onClick={onClearIgnored}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isKo ? '전체 복원' : 'Restore All'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isKo ? '심각도 필터' : 'Severity Filter'}>
                {(
                  [
                    { id: 'all', labelKo: '전체', labelEn: 'All', count: visiblePool.length },
                    {
                      id: 'critical',
                      labelKo: '즉시 조치',
                      labelEn: 'Critical',
                      count: visiblePool.filter((i) => i.severity === 'critical').length
                    },
                    {
                      id: 'warning',
                      labelKo: '권장 조치',
                      labelEn: 'Warning',
                      count: visiblePool.filter((i) => i.severity === 'warning').length
                    },
                    {
                      id: 'info',
                      labelKo: '최적화',
                      labelEn: 'Recommended',
                      count: visiblePool.filter((i) => i.severity === 'info').length
                    }
                  ] as const
                ).map((f) => {
                  if (f.id !== 'all' && f.count === 0) return null;
                  const active = severityFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSeverityFilterChange(f.id)}
                      className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : isLight
                          ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span>{isKo ? f.labelKo : f.labelEn}</span>
                      <span className="ml-1.5 text-[11px] opacity-75 font-mono tabular-nums">{f.count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isKo ? '영역 필터' : 'Domain Filter'}>
                <button
                  type="button"
                  aria-pressed={domainFilter === 'all'}
                  onClick={() => onDomainFilterChange('all')}
                  className={`px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    domainFilter === 'all'
                      ? 'bg-emerald-600 text-white'
                      : isLight
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {isKo ? '모든 영역' : 'All Domains'}
                </button>
                {SCAN_DOMAINS_META.map((dom) => {
                  const cnt = visiblePool.filter((i) => i.domain === dom.id).length;
                  if (cnt === 0) return null;
                  const active = domainFilter === dom.id;
                  return (
                    <button
                      key={dom.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onDomainFilterChange(dom.id)}
                      className={`px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : isLight
                          ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span>{isKo ? dom.titleKo.split('·')[0].trim() : dom.titleEn.split(',')[0]}</span>
                      <span className="ml-1 text-[11px] opacity-75 font-mono tabular-nums">{cnt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div
              data-testid="home-office-audit-filter"
              className="flex flex-wrap items-center justify-between gap-2 pt-1"
            >
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isKo ? '가정·사무용 무영향 분류 필터' : 'Home/Office Benign Filter'}>
                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold mr-1 ${mutedText}`}>
                  <Home className="w-3.5 h-3.5 text-teal-500" />
                  <span>{isKo ? '가정·사무용 분류' : 'Home/Office'}</span>
                </span>
                {(
                  [
                    { id: 'all', labelKo: '전체', labelEn: 'All', count: visiblePool.length },
                    { id: 'actionable', labelKo: '실사용 영향', labelEn: 'Actionable', count: actionablePoolCount },
                    {
                      id: 'benign',
                      labelKo: isHomeOfficeActive ? '무영향 제외됨' : '무영향 후보',
                      labelEn: isHomeOfficeActive ? 'Benign Excluded' : 'Benign Candidates',
                      count: benignPoolCount
                    }
                  ] as const
                ).map((item) => {
                  const active = homeOfficeFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setHomeOfficeFilter(item.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : isLight
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span>{isKo ? item.labelKo : item.labelEn}</span>
                      <span className="ml-1 opacity-75 font-mono tabular-nums">{item.count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!showIgnored && unignoredBenignIds.length > 0 && (
                  <button
                    type="button"
                    data-testid="audit-move-benign-ignored-btn"
                    onClick={() => handleApplyToIgnored(unignoredBenignIds)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      isLight
                        ? 'bg-teal-50 border-teal-300 text-teal-800 hover:bg-teal-100'
                        : 'bg-teal-950/45 border-teal-500/35 text-teal-200 hover:bg-teal-900/50'
                    }`}
                  >
                    <EyeOff className="w-3 h-3" />
                    <span>
                      {isKo
                        ? `무영향 ${unignoredBenignIds.length}건 무시로 이동`
                        : `Ignore ${unignoredBenignIds.length} benign`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowExclusionDrawer(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{isKo ? '제외 항목 관리' : 'Manage'}</span>
                </button>
              </div>
            </div>
          </div>

          {fpNotice && (
            <div
              role="status"
              data-testid="audit-fp-quick-notice"
              className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 ${
                isLight
                  ? 'bg-teal-50 border-teal-200 text-teal-800'
                  : 'bg-teal-950/35 border-teal-500/35 text-teal-200'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{fpNotice}</span>
            </div>
          )}

          {/* Detected Issues List */}
          <div className="space-y-2.5">
            {displayIssues.length === 0 ? (
              <div
                className={`p-6 rounded-xl border text-center text-xs ${
                  isLight ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-950/40 border-white/10 text-slate-400'
                }`}
              >
                {isKo ? '현재 필터 조건에 해당하는 항목이 없습니다.' : 'No issues match the current filters.'}
              </div>
            ) : (
              displayIssues.map((issue) => {
                const isIgnored = ignoredIssueIds.includes(issue.id);
                const isChecked = !isIgnored && selectedIssueIds.includes(issue.id);
                const benignMeta = !issue.policyLocked
                  ? getHomeOfficeExclusionDisplayMeta(issue.id, homeOfficePrefs)
                  : null;
                const benignDecision = evaluateHomeOfficeIssueExclusion(
                  issue,
                  activeReportIssues,
                  homeOfficePrefs,
                  homeOfficeExcludedIds
                );
                const isBenignExcluded = benignDecision.excluded;
                const isPolicyUnlocked = Boolean(
                  issue.policyLocked && unlockedPolicyIssueIds.includes(issue.id)
                );
                const latestPolicyOverride = policyOverrides.find(
                  (o) => o.issueId === issue.id && o.action === 'unlocked'
                );
                const isEffectivelyLocked = Boolean(issue.policyLocked && !isPolicyUnlocked);
                const isConfirmingUnlock = confirmUnlockIssueId === issue.id;
                const fixInfo = helpMap[issue.recommendedFixKey];
                const domainMeta = SCAN_DOMAINS_META.find((d) => d.id === issue.domain);
                const itemState = issueStates[issue.id] || 'pending';
                const isTechExpanded = Boolean(expandedTechIds[issue.id]);
                const matchedGuides = matchWizardIssuesForScanIssue(wizardIssues, issue, 3);
                const isNewVsBaseline = Boolean(
                  activeComparisonDiff?.hasDetailedBaseline && activeComparisonDiff.newIssueIds.includes(issue.id)
                );
                const isRecurringVsBaseline = Boolean(
                  activeComparisonDiff?.hasDetailedBaseline && activeComparisonDiff.recurringIssueIds.includes(issue.id)
                );
                const clusterTitle = issueClusterTitleMap.get(issue.id);

                const severityNode =
                  issue.severity === 'critical' ? (
                    <span className={`inline-flex items-center gap-1 text-xs font-bold ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{isKo ? '즉시 조치 필요' : 'Critical'}</span>
                    </span>
                  ) : issue.severity === 'warning' ? (
                    <span className={`inline-flex items-center gap-1 text-xs font-bold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{isKo ? '권장 조치' : 'Warning'}</span>
                    </span>
                  ) : (
                    <span className={`inline-flex items-center gap-1 text-xs font-bold ${isLight ? 'text-sky-700' : 'text-sky-400'}`}>
                      <Info className="w-3.5 h-3.5" />
                      <span>{isKo ? '최적화 권장' : 'Recommended'}</span>
                    </span>
                  );

                return (
                  <div
                    key={issue.id}
                    className={`p-4 rounded-xl border flex flex-col gap-3 transition-colors ${
                      isChecked
                        ? isLight
                          ? 'bg-indigo-50/40 border-indigo-300'
                          : 'bg-indigo-950/20 border-indigo-500/35'
                        : isLight
                        ? 'bg-slate-50/60 border-slate-200'
                        : 'bg-slate-950/55 border-white/10'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {!isIgnored && (
                          <input
                            type="checkbox"
                            checked={isChecked && !isEffectivelyLocked}
                            disabled={isBusy || isEffectivelyLocked}
                            onChange={() => onToggleIssueSelection(issue.id)}
                            title={
                              isEffectivelyLocked
                                ? isKo
                                  ? issue.policyLockReasonKo || '조직 정책으로 잠겨 일괄 복구에서 제외됩니다.'
                                  : issue.policyLockReasonEn || 'Locked by organization policy and excluded from batch repair.'
                                : undefined
                            }
                            aria-label={isKo ? issue.titleKo : issue.titleEn}
                            className="mt-1 w-4 h-4 accent-indigo-600 rounded cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            {severityNode}
                            {isNewVsBaseline && (
                              <>
                                <span aria-hidden="true" className={mutedText}>·</span>
                                <span className={`font-bold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                                  {isKo ? '신규 발생' : 'New'}
                                </span>
                              </>
                            )}
                            {isRecurringVsBaseline && (
                              <>
                                <span aria-hidden="true" className={mutedText}>·</span>
                                <span className={`font-semibold ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
                                  {isKo ? '지속/재발' : 'Recurring'}
                                </span>
                              </>
                            )}
                            {issue.policyLocked && !isPolicyUnlocked && (
                              <>
                                <span aria-hidden="true" className={mutedText}>·</span>
                                <span className={`inline-flex items-center gap-1 font-bold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                                  <Lock className="w-3 h-3" />
                                  <span>{isKo ? '정책 잠금 (자동 제외)' : 'Policy Locked (Auto-Excluded)'}</span>
                                </span>
                                {latestPolicyOverride && (
                                  <>
                                    <span aria-hidden="true" className={mutedText}>·</span>
                                    <span className={`inline-flex items-center gap-1 font-semibold ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
                                      <Unlock className="w-3 h-3" />
                                      <span>
                                        {isKo ? '이전/리포트 해제 이력' : 'Override Logged'}{' '}
                                        ({latestPolicyOverride.unlockedAt.slice(11, 16)})
                                      </span>
                                    </span>
                                  </>
                                )}
                              </>
                            )}
                            {issue.policyLocked && isPolicyUnlocked && (
                              <>
                                <span aria-hidden="true" className={mutedText}>·</span>
                                <span className={`inline-flex items-center gap-1 font-bold ${isLight ? 'text-sky-700' : 'text-sky-300'}`}>
                                  <Unlock className="w-3 h-3" />
                                  <span>
                                    {isKo ? '정책 수동 해제됨' : 'Policy Unlocked'}
                                    {latestPolicyOverride
                                      ? ` (${latestPolicyOverride.unlockedAt.slice(11, 16)})`
                                      : ''}
                                  </span>
                                </span>
                              </>
                            )}
                            {benignMeta && isBenignExcluded && (
                              <>
                                <span aria-hidden="true" className={mutedText}>·</span>
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                    benignMeta.scope === 'home'
                                      ? isLight
                                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                                        : 'bg-amber-950/40 border-amber-500/35 text-amber-300'
                                      : isLight
                                      ? 'bg-teal-50 border-teal-200 text-teal-800'
                                      : 'bg-teal-950/40 border-teal-500/35 text-teal-300'
                                  }`}
                                >
                                  <Home className="w-2.5 h-2.5" />
                                  <span>
                                    {benignMeta.scope === 'home'
                                      ? isKo
                                        ? '가정용 무영향'
                                        : 'Home Benign'
                                      : isKo
                                      ? '가정·사무용 무영향'
                                      : 'Home/Office Benign'}
                                  </span>
                                </span>
                              </>
                            )}
                            <span aria-hidden="true" className={mutedText}>·</span>
                            <span className={mutedText}>
                              {domainMeta ? (isKo ? domainMeta.titleKo : domainMeta.titleEn) : issue.domain}
                            </span>
                            {clusterTitle && (
                              <>
                                <span aria-hidden="true" className={mutedText}>·</span>
                                <span className={`truncate max-w-[260px] ${mutedText}`}>{clusterTitle}</span>
                              </>
                            )}
                            <span aria-hidden="true" className={mutedText}>·</span>
                            <span className={mutedText}>
                              {isIssueRebootRequired(issue)
                                ? isKo
                                  ? '재부팅 권장'
                                  : 'Reboot recommended'
                                : isKo
                                ? '재부팅 없이 즉시 적용'
                                : 'No reboot needed'}
                            </span>
                            {issue.estimatedSec && (
                              <>
                                <span aria-hidden="true" className={mutedText}>·</span>
                                <span className={`font-mono tabular-nums ${mutedText}`}>{`~${issue.estimatedSec}s`}</span>
                              </>
                            )}
                          </div>

                          <h4 className={`text-sm font-bold leading-snug ${isLight ? 'text-slate-900' : 'text-white'}`}>
                            {isKo ? issue.titleKo : issue.titleEn}
                          </h4>

                          <p className={`text-xs leading-relaxed ${mutedText}`}>
                            {isKo ? `감지 근거: ${issue.evidenceKo}` : `Evidence: ${issue.evidenceEn}`}
                          </p>

                          <p className={`text-xs leading-relaxed ${mutedText}`}>
                            {isKo ? `영향 분석: ${issue.impactKo}` : `Impact: ${issue.impactEn}`}
                          </p>

                          {benignMeta && isBenignExcluded && (
                            <p className={`text-xs font-medium ${isLight ? 'text-teal-800' : 'text-teal-300'}`}>
                              {isKo
                                ? `무영향 제외 사유: ${benignMeta.reasonKo}`
                                : `Benign exclusion: ${benignMeta.reasonEn}`}
                            </p>
                          )}

                          {benignDecision.blockedByGuard && (
                            <p className={`text-xs font-medium ${isLight ? 'text-sky-800' : 'text-sky-300'}`}>
                              {isKo
                                ? `오탐 자동 보호: ${benignDecision.guardReasonKo}`
                                : `Auto-guard active: ${benignDecision.guardReasonEn}`}
                            </p>
                          )}

                          {fixInfo && (
                            <p className={`text-xs font-medium ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
                              {isKo ? `연결된 해결 방법: ${fixInfo.title}` : `Matched fix: ${fixInfo.title}`}
                            </p>
                          )}

                          {issue.policyLocked && (issue.policyLockReasonKo || issue.policyLockReasonEn || onUnlockPolicyIssue || onRelockPolicyIssue) && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {(issue.policyLockReasonKo || issue.policyLockReasonEn) && (
                                <p className={`text-xs font-medium ${isPolicyUnlocked ? (isLight ? 'text-sky-800' : 'text-sky-300') : (isLight ? 'text-amber-800' : 'text-amber-300')}`}>
                                  {isKo ? issue.policyLockReasonKo : issue.policyLockReasonEn}
                                </p>
                              )}
                              {!isIgnored && !isPolicyUnlocked && onUnlockPolicyIssue && (
                                !isConfirmingUnlock ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setConfirmUnlockIssueId(issue.id);
                                      setUnlockReasonNote('');
                                    }}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 min-h-[24px] rounded-md border text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                                      isLight
                                        ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                                        : 'bg-amber-950/40 border-amber-500/40 text-amber-200 hover:bg-amber-900/40'
                                    }`}
                                  >
                                    <Unlock className="w-3 h-3" />
                                    <span>{isKo ? '잠금 해제' : 'Unlock'}</span>
                                  </button>
                                ) : (
                                  <div className="inline-flex flex-wrap items-center gap-1.5">
                                    <input
                                      type="text"
                                      maxLength={200}
                                      value={unlockReasonNote}
                                      onChange={(e) => setUnlockReasonNote(e.target.value)}
                                      placeholder={isKo ? '사유 메모 (선택)' : 'Reason note (optional)'}
                                      aria-label={isKo ? '정책 잠금 수동 해제 사유 메모' : 'Policy override reason note'}
                                      className={`px-2 py-0.5 min-h-[24px] w-44 rounded-md border text-[11px] outline-none ${
                                        isLight
                                          ? 'bg-white border-amber-300 text-slate-900'
                                          : 'bg-slate-950 border-amber-500/40 text-slate-100'
                                      }`}
                                    />
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => {
                                        onUnlockPolicyIssue(issue.id, unlockReasonNote.trim() || undefined);
                                        setConfirmUnlockIssueId(null);
                                        setUnlockReasonNote('');
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 min-h-[24px] rounded-md bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      <Unlock className="w-3 h-3" />
                                      <span>{isKo ? '현장 수동 해제 확인' : 'Confirm Override'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmUnlockIssueId(null);
                                        setUnlockReasonNote('');
                                      }}
                                      className={`px-2 py-0.5 min-h-[24px] rounded-md border text-[11px] font-semibold cursor-pointer ${
                                        isLight ? 'bg-white border-slate-300 text-slate-600' : 'bg-white/5 border-white/15 text-slate-300'
                                      }`}
                                    >
                                      {isKo ? '취소' : 'Cancel'}
                                    </button>
                                  </div>
                                )
                              )}
                              {!isIgnored && isPolicyUnlocked && onRelockPolicyIssue && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => onRelockPolicyIssue(issue.id)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 min-h-[24px] rounded-md border text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                                    isLight
                                      ? 'bg-sky-50 border-sky-300 text-sky-800 hover:bg-sky-100'
                                      : 'bg-sky-950/40 border-sky-500/40 text-sky-200 hover:bg-sky-900/40'
                                  }`}
                                >
                                  <Lock className="w-3 h-3" />
                                  <span>{isKo ? '다시 잠금' : 'Re-lock'}</span>
                                </button>
                              )}
                            </div>
                          )}

                          {matchedGuides.length > 0 && (
                            <p className={`text-xs ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                              {isKo
                                ? `수집 가이드 매칭: ${matchedGuides[0].title}${matchedGuides.length > 1 ? ` 외 ${matchedGuides.length - 1}건` : ''}`
                                : `Knowledge guide: ${matchedGuides[0].titleEn}${matchedGuides.length > 1 ? ` (+${matchedGuides.length - 1})` : ''}`}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-7 md:pl-0">
                        {itemState === 'applying' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 mr-1">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{isKo ? '적용 중' : 'Applying'}</span>
                          </span>
                        )}
                        {itemState === 'applied' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 mr-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isKo ? '적용 완료' : 'Applied'}</span>
                          </span>
                        )}
                        {itemState === 'failed' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 mr-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>{isKo ? '실패' : 'Failed'}</span>
                          </span>
                        )}

                        {matchedGuides.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenWizardModal({
                                issue: matchedGuides[0],
                                relatedIssues: matchedGuides
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                              isLight
                                ? 'bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                                : 'bg-white/5 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
                            }`}
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>{isKo ? `수집 가이드 (${matchedGuides.length})` : `Guides (${matchedGuides.length})`}</span>
                          </button>
                        )}

                        {fixInfo && (
                          <button
                            type="button"
                            onClick={() => onToggleTechDetail(issue.id)}
                            aria-expanded={isTechExpanded}
                            title={isKo ? '기술 세부 및 실행 명령 확인' : 'View technical details'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                              isTechExpanded
                                ? 'bg-indigo-600 border-indigo-500 text-white'
                                : isLight
                                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            <Terminal className="w-3.5 h-3.5" />
                            <span>{isKo ? '명령·세부' : 'Cmd / Spec'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onToggleIgnore(issue.id)}
                          title={isIgnored ? (isKo ? '이 문제 다시 포함' : 'Restore issue') : isKo ? '이 문제 무시하기' : 'Ignore this issue'}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                              : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {isIgnored ? <RotateCcw className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          <span>{isIgnored ? (isKo ? '복원' : 'Restore') : isKo ? '무시' : 'Ignore'}</span>
                        </button>

                        {!isIgnored &&
                          !issue.policyLocked &&
                          issue.severity !== 'critical' &&
                          !isProtectedCriticalIssueId(issue.id) &&
                          !isBenignExcluded && (
                            <button
                              type="button"
                              data-testid={`audit-fp-register-${issue.id}`}
                              onClick={() => handleQuickRegisterException(issue)}
                              title={
                                isKo
                                  ? '오탐지 제외 예외 목록에 원클릭 수동등록'
                                  : 'One-click register in false-positive exceptions'
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                isLight
                                  ? 'bg-teal-50 border-teal-300 text-teal-800 hover:bg-teal-100'
                                  : 'bg-teal-950/35 border-teal-500/35 text-teal-200 hover:bg-teal-900/50'
                              }`}
                            >
                              <ShieldPlus className="w-3.5 h-3.5" />
                              <span>{isKo ? '예외 등록' : 'Exclude'}</span>
                            </button>
                          )}

                        {onShowHelp && fixInfo && (
                          <button
                            type="button"
                            onClick={() => onShowHelp(issue.recommendedFixKey, fixInfo.title, fixInfo.description)}
                            aria-label={isKo ? `${fixInfo.title} 가이드 보기` : `Guide for ${fixInfo.title}`}
                            className={`p-2 min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                              isLight
                                ? 'bg-white border-slate-300 text-slate-600 hover:text-indigo-700'
                                : 'bg-white/5 border-white/15 text-slate-300 hover:text-indigo-300'
                            }`}
                          >
                            <HelpCircle className="w-4 h-4" />
                          </button>
                        )}

                        {!isIgnored && (
                          <button
                            type="button"
                            disabled={isBusy || isExecuting || itemState === 'applying'}
                            onClick={() => onApplySingleIssue(issue)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                              isLight
                                ? 'bg-white border-slate-300 text-slate-800 hover:bg-indigo-50 hover:border-indigo-400'
                                : 'bg-white/5 border-white/15 text-slate-100 hover:bg-indigo-600/30 hover:border-indigo-400'
                            }`}
                          >
                            <Play className="w-3 h-3" />
                            <span>{isKo ? '단독 적용' : 'Apply One'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Failure Action Guidance */}
                    {itemState === 'failed' &&
                      (() => {
                        const cmdSpec = getContextualFixCommandSpec(issue.recommendedFixKey, activeSpecCtx);
                        const lastRec = getFixExecutionFailure(issue.recommendedFixKey);
                        const diagnosis = diagnoseFixFailure({
                          fixKey: issue.recommendedFixKey,
                          outcome: 'failed',
                          error: lastRec?.error,
                          output: lastRec?.output,
                          exitCode: lastRec?.exitCode,
                          commandText: lastRec?.commandText || cmdSpec?.cmd,
                          shell: lastRec?.shell,
                          isAdmin: lastRec?.isAdmin,
                          isWinPE: activeSpecCtx.isWinPE,
                          isOfflineTarget: activeSpecCtx.isOfflineTarget,
                          targetDrive: activeSpecCtx.targetDrive,
                          attemptCount: lastRec?.attemptCount,
                          fallbackReason: failedReasons[issue.id] || getFailureGuidanceReason(activeSpecCtx)
                        });
                        return (
                          <div
                            role="alert"
                            className={`p-3 rounded-lg border text-xs space-y-2.5 ${
                              isLight
                                ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                                : 'bg-rose-950/25 border-rose-500/35 text-rose-100'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                              <div className="space-y-0.5 flex-1 min-w-0">
                                <div className="font-bold">
                                  {isKo ? '자동 복구 실패 진단 및 권장 조치' : 'Remediation Failed — Root-Cause Diagnosis'}
                                </div>
                                <p className={`text-[11px] ${isLight ? 'text-rose-900' : 'text-rose-200/90'}`}>
                                  {failedReasons[issue.id] || getFailureGuidanceReason(activeSpecCtx)}
                                </p>
                              </div>
                            </div>
                            <FixFailureDiagnosisCard
                              diagnosis={diagnosis}
                              isLight={isLight}
                              isKo={isKo}
                              onApplyAlternative={(altFixKey) => {
                                void onExecuteBuiltinFix(altFixKey);
                              }}
                            />
                            <div className="flex flex-wrap items-center gap-1.5 pl-6">
                              {matchedGuides.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenWizardModal({
                                      issue: matchedGuides[0],
                                      relatedIssues: matchedGuides
                                    })
                                  }
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-lg border text-xs font-semibold cursor-pointer ${
                                    isLight
                                      ? 'bg-white border-rose-300 text-indigo-700 hover:bg-indigo-50'
                                      : 'bg-white/10 border-white/15 text-indigo-300 hover:bg-white/15'
                                  }`}
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                  <span>{isKo ? '관련 가이드 마법사 열기' : 'Open Troubleshooting Guide'}</span>
                                </button>
                              )}
                              {cmdSpec?.cmd && (
                                <button
                                  type="button"
                                  onClick={() => onCopyCommand(`fail-${issue.id}`, cmdSpec.cmd)}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-lg border text-xs font-semibold cursor-pointer ${
                                    isLight
                                      ? 'bg-white border-rose-300 text-slate-800 hover:bg-slate-50'
                                      : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/15'
                                  }`}
                                >
                                  {copiedCmdKey === `fail-${issue.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {copiedCmdKey === `fail-${issue.id}`
                                      ? isKo
                                        ? 'PowerShell 명령 복사됨'
                                        : 'Script Copied'
                                      : isKo
                                      ? 'PowerShell 명령 복사'
                                      : 'Copy PowerShell Script'}
                                  </span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenPreviewModal([issue])}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-lg border text-xs font-semibold cursor-pointer ${
                                  isLight
                                    ? 'bg-white border-rose-300 text-slate-800 hover:bg-slate-50'
                                    : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/15'
                                }`}
                              >
                                <Terminal className="w-3.5 h-3.5" />
                                <span>{isKo ? '명령어 자세히 보기' : 'Inspect Script'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })()}

                    {/* Technical Spec & PowerShell Preview */}
                    {isTechExpanded &&
                      fixInfo &&
                      (() => {
                        const cmdSpec = getContextualFixCommandSpec(issue.recommendedFixKey, activeSpecCtx);
                        const regKeys =
                          cmdSpec?.cmd && !activeSpecCtx.isOfflineTarget
                            ? extractRegistryKeysFromCommand(cmdSpec.cmd)
                            : [];
                        return (
                          <div
                            className={`p-3 rounded-lg border text-xs space-y-2 ${
                              isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-900/90 border-white/10 text-slate-300'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
                                <span>{isKo ? `해결 키: ${issue.recommendedFixKey}` : `Handler: ${issue.recommendedFixKey}`}</span>
                                <span aria-hidden="true">·</span>
                                <span>{isKo ? `위험 등급: ${fixInfo.riskLevel}` : `Risk: ${fixInfo.riskLevel}`}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {isKo
                                    ? `배치 안전성: ${issue.safeToBatch ? '안전' : '수동/주의 권장'}`
                                    : `Batch Safe: ${issue.safeToBatch ? 'Yes' : 'Caution'}`}
                                </span>
                              </div>
                              {cmdSpec?.cmd && (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onCopyCommand(`spec-${issue.id}`, cmdSpec.cmd)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                                      isLight ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                                    }`}
                                  >
                                    {copiedCmdKey === `spec-${issue.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                                    <span>{copiedCmdKey === `spec-${issue.id}` ? (isKo ? '복사됨' : 'Copied') : isKo ? '명령 복사' : 'Copy Cmd'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onOpenPreviewModal([issue])}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                                      isLight ? 'bg-slate-50 border-slate-300 text-indigo-700 hover:bg-indigo-50' : 'bg-white/5 border-white/15 text-indigo-300 hover:bg-white/10'
                                    }`}
                                  >
                                    <Terminal className="w-3 h-3" />
                                    <span>{isKo ? '실행 전 미리보기' : 'Preview Modal'}</span>
                                  </button>
                                </div>
                              )}
                            </div>
                            <p className={`leading-relaxed ${mutedText}`}>{fixInfo.technicalDetail}</p>
                            {regKeys.length > 0 && (
                              <div className={`text-[11px] font-mono ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                                {isKo ? `관련 레지스트리 백업 대상 (${regKeys.length}개): ` : `Registry backup targets (${regKeys.length}): `}
                                {regKeys.join(' | ')}
                              </div>
                            )}
                            {cmdSpec?.cmd && (
                              <pre
                                className={`p-2.5 rounded-lg border font-mono text-[11px] overflow-x-auto leading-relaxed ${
                                  isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-slate-950 border-white/10 text-emerald-300'
                                }`}
                              >
                                {cmdSpec.cmd}
                              </pre>
                            )}
                          </div>
                        );
                      })()}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* Audit Header Actions */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t ${
          isLight ? 'border-slate-200/70' : 'border-white/10'
        }`}
      >
        <span className={`text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
          {isKo ? '영역별 진단 결과 및 세부 점검 내역' : 'Per-Domain Health & Probe Audit'}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer mr-2">
            <input
              type="checkbox"
              checked={auditAbnormalOnly}
              onChange={(e) => onAuditAbnormalOnlyChange(e.target.checked)}
              className="w-3.5 h-3.5 accent-indigo-600 rounded cursor-pointer"
            />
            <span className={mutedText}>{isKo ? '이상 항목만 보기' : 'Abnormal checks only'}</span>
          </label>
          <button
            type="button"
            onClick={() => onSetAllAuditsExpanded(true)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
              isLight ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
          >
            {isKo ? '모두 펼치기' : 'Expand All'}
          </button>
          <button
            type="button"
            onClick={() => onSetAllAuditsExpanded(false)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
              isLight ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
          >
            {isKo ? '모두 접기' : 'Collapse All'}
          </button>
        </div>
      </div>

      {/* Domain Breakdown & Expandable Probe Audit Logs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {report.domainSummaries.map((domSum) => {
          const domMeta = SCAN_DOMAINS_META.find((d) => d.id === domSum.domain);
          const isAuditExpanded = Boolean(expandedAuditDomains[domSum.domain]);
          const visibleChecks = auditAbnormalOnly
            ? domSum.checks.filter((c) => c.status !== 'passed')
            : domSum.checks;
          const domainActiveIssueCount = domSum.issues.filter((i) => !ignoredIssueIds.includes(i.id)).length;
          const isRescanningThis = rescanningDomainId === domSum.domain;

          return (
            <div
              key={domSum.domain}
              className={`p-3.5 rounded-xl border space-y-2.5 ${
                isLight ? 'bg-slate-50/70 border-slate-200' : 'bg-slate-950/45 border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">
                    {domMeta ? (isKo ? domMeta.titleKo : domMeta.titleEn) : domSum.domain}
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${mutedText}`}>
                    {domSum.healthyCount}/{domSum.totalChecks} {isKo ? '통과' : 'passed'} · {domSum.durationMs}ms
                    {domainActiveIssueCount > 0 && (
                      <span className={`ml-1.5 font-semibold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
                        · {isKo ? `문제 ${domainActiveIssueCount}건` : `${domainActiveIssueCount} issue`}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-xs font-mono font-bold tabular-nums mr-1 ${
                      domSum.healthPercent >= 90
                        ? isLight
                          ? 'text-emerald-700'
                          : 'text-emerald-400'
                        : domSum.healthPercent >= 70
                        ? isLight
                          ? 'text-amber-700'
                          : 'text-amber-400'
                        : isLight
                        ? 'text-rose-700'
                        : 'text-rose-400'
                    }`}
                  >
                    {domSum.healthPercent}%
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRescanSingleDomain(domSum.domain)}
                    aria-label={isKo ? `${domMeta?.titleKo || domSum.domain} 단독 재스캔` : `Re-scan ${domSum.domain}`}
                    title={isKo ? '이 영역만 재스캔' : 'Re-scan this domain'}
                    className={`p-1.5 rounded-lg border cursor-pointer transition-colors disabled:opacity-50 ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRescanningThis ? 'animate-spin text-emerald-500' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleAuditDomain(domSum.domain)}
                    aria-expanded={isAuditExpanded}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span>{isKo ? '세부 점검' : 'Audit'}</span>
                    <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${isAuditExpanded ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>

              {isAuditExpanded && (
                <div className={`pt-2 border-t space-y-1.5 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                  {visibleChecks.length === 0 ? (
                    <div className={`text-[11px] py-1 ${mutedText}`}>
                      {isKo ? '이 영역에서 감지된 이상 점검 항목이 없습니다.' : 'No abnormal checks in this domain.'}
                    </div>
                  ) : (
                    visibleChecks.map((chk) => (
                      <div key={chk.id} className="flex items-start justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {chk.status === 'passed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          ) : chk.status === 'warning' ? (
                            <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          )}
                          <span className="truncate">{isKo ? chk.labelKo : chk.labelEn}</span>
                        </div>
                        <span className={`font-mono tabular-nums text-right shrink-0 ${mutedText}`}>
                          {isKo ? chk.measuredKo : chk.measuredEn}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <HomeOfficeExclusionDrawer
        isOpen={showExclusionDrawer}
        onClose={() => setShowExclusionDrawer(false)}
        isLight={isLight}
        isKo={isKo}
        prefs={homeOfficePrefs}
        reportIssues={activeReportIssues}
        onApplyToIgnored={handleApplyToIgnored}
      />
    </div>
  );
};
