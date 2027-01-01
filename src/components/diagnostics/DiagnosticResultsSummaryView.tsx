import React from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  GitCompare,
  Layers,
  ListChecks,
  RefreshCw,
  ShieldCheck,
  XCircle,
  AlertTriangle,
  History,
  Home,
  SlidersHorizontal
} from 'lucide-react';
import {
  FullScanReport,
  SCAN_DOMAINS_META,
  ScanHistoryEntry,
  ScanIssue
} from '@/services/windowsAutoScanner';
import { buildDetailedErrorSummaryText } from '@/services/diagnosticReportFormatter';
import { buildCustomerRepairSummary } from '@/services/repairComparisonSummary';
import { ScanComparisonDiff } from '@/services/scanIntelligence';
import {
  HOME_OFFICE_EXCLUSION_CATALOG,
  HomeOfficeExclusionPrefs,
  HomeOfficeExclusionProfile,
  autoRegisterFalsePositiveExceptions,
  classifyIssuesForHomeOffice,
  loadHomeOfficeExclusionPrefs,
  recordFilteredExclusionStats,
  setHomeOfficeProfile,
  subscribeHomeOfficeExclusionChange
} from '@/services/homeOfficeExclusionService';
import { HomeOfficeExclusionDrawer } from '@/components/diagnostics/HomeOfficeExclusionDrawer';
import { FalsePositiveExceptionManagerModal } from '@/components/diagnostics/FalsePositiveExceptionManagerModal';
import { copyTextWithFallback } from '@/utils/clipboard';

interface FixHelpItem {
  title: string;
  description: string;
}

interface ProbeSummaryInfo {
  allProbesFailed: boolean;
  anyProbeFailed: boolean;
  failedDomainCount: number;
  firstErrorKo: string;
  firstErrorEn: string;
}

interface DiagnosticResultsSummaryViewProps {
  isLight: boolean;
  isKo: boolean;
  mutedText: string;
  isBusy: boolean;
  isExecuting: boolean;
  report: FullScanReport;
  activeReportIssues: ScanIssue[];
  ignoredReportIssues: ScanIssue[];
  selectedIssues: ScanIssue[];
  helpMap: Record<string, FixHelpItem>;
  issueDeltaFromPrevious: number | null;
  activeComparisonDiff: ScanComparisonDiff | null;
  baselineCandidates: ScanHistoryEntry[];
  activeBaselineEntry: ScanHistoryEntry | null;
  showResolvedDiff: boolean;
  reportProbeSummary: ProbeSummaryInfo | null;
  rollbackCount: number;
  recurringCount?: number;
  onSelectBaseline: (baselineId: string) => void;
  onToggleResolvedDiff: () => void;
  onApplyAndVerify: (issuesToApply: ScanIssue[]) => Promise<void>;
  onSwitchToDetails: () => void;
  onSwitchToIgnored: () => void;
  onOpenRollbackModal: () => void;
}

export const DiagnosticResultsSummaryView: React.FC<DiagnosticResultsSummaryViewProps> = ({
  isLight,
  isKo,
  mutedText,
  isBusy,
  isExecuting,
  report,
  activeReportIssues,
  ignoredReportIssues,
  selectedIssues,
  helpMap,
  issueDeltaFromPrevious,
  activeComparisonDiff,
  baselineCandidates,
  activeBaselineEntry,
  showResolvedDiff,
  reportProbeSummary,
  rollbackCount,
  recurringCount = 0,
  onSelectBaseline,
  onToggleResolvedDiff,
  onApplyAndVerify,
  onSwitchToDetails,
  onSwitchToIgnored,
  onOpenRollbackModal
}) => {
  const env = report.environmentContext;
  const [homeOfficePrefs, setHomeOfficePrefs] = React.useState<HomeOfficeExclusionPrefs>(() =>
    loadHomeOfficeExclusionPrefs()
  );
  const [showExclusionDrawer, setShowExclusionDrawer] = React.useState(false);
  const [showExceptionManager, setShowExceptionManager] = React.useState(false);
  const [copyErrorReportState, setCopyErrorReportState] = React.useState<'idle' | 'copied' | 'error'>('idle');
  const [copyCustomerSummaryState, setCopyCustomerSummaryState] = React.useState<'idle' | 'copied' | 'error'>('idle');
  const mountedRef = React.useRef(true);
  const copyTimerRef = React.useRef<number | null>(null);
  const customerCopyTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (customerCopyTimerRef.current !== null) {
        window.clearTimeout(customerCopyTimerRef.current);
        customerCopyTimerRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => subscribeHomeOfficeExclusionChange(setHomeOfficePrefs), []);

  React.useEffect(() => {
    if (homeOfficePrefs.profile === 'off' || homeOfficePrefs.autoRegisterHighFp === false) return;
    if (activeReportIssues.length === 0) return;
    autoRegisterFalsePositiveExceptions(activeReportIssues, homeOfficePrefs);
  }, [activeReportIssues, homeOfficePrefs]);

  React.useEffect(() => {
    if (!report?.id || activeReportIssues.length === 0) return;
    recordFilteredExclusionStats(report.id, activeReportIssues, homeOfficePrefs, report.timestamp);
  }, [report?.id, report?.timestamp, activeReportIssues, homeOfficePrefs]);

  const homeOfficeResult = React.useMemo(
    () => classifyIssuesForHomeOffice(activeReportIssues, homeOfficePrefs),
    [activeReportIssues, homeOfficePrefs]
  );
  const homeOfficeExcludedIdSet = React.useMemo(
    () => new Set(homeOfficeResult.excluded.map((i) => i.id)),
    [homeOfficeResult.excluded]
  );
  const isHomeOfficeActive =
    homeOfficePrefs.profile !== 'off' || homeOfficeResult.excluded.length > 0;
  const effectiveSelectedIssues = React.useMemo(
    () =>
      isHomeOfficeActive
        ? selectedIssues.filter((i) => !homeOfficeExcludedIdSet.has(i.id))
        : selectedIssues,
    [isHomeOfficeActive, selectedIssues, homeOfficeExcludedIdSet]
  );
  const safeBatchIssues = homeOfficeResult.actionable.filter((i) => i.safeToBatch);
  const displayedIssueCount = isHomeOfficeActive
    ? homeOfficeResult.actionable.length
    : activeReportIssues.length;

  const criticalIssueCount = activeReportIssues.filter((i) => i.severity === 'critical').length;
  const warningIssueCount = activeReportIssues.filter((i) => i.severity === 'warning').length;
  const infoIssueCount = activeReportIssues.filter((i) => i.severity === 'info').length;
  const failedProbeCount = React.useMemo(
    () =>
      report.domainSummaries.reduce(
        (sum, dom) => sum + (dom.checks || []).filter((c) => c.status === 'failed').length,
        0
      ),
    [report.domainSummaries]
  );

  const handleCopyDetailedErrorReport = async () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    const text = buildDetailedErrorSummaryText(report, activeReportIssues, isKo);
    const ok = await copyTextWithFallback(text);
    if (mountedRef.current) setCopyErrorReportState(ok ? 'copied' : 'error');
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setCopyErrorReportState('idle');
      copyTimerRef.current = null;
    }, 3000);
  };

  return (
    <div className="space-y-4">
      {/* Telemetry Unboxed Line */}
      <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono tabular-nums ${mutedText}`}>
        <span>
          {report.telemetry.osCaption}
          {report.telemetry.osDisplayVersion ? ` ${report.telemetry.osDisplayVersion}` : ''} (Build{' '}
          {report.telemetry.osBuild}
          {report.telemetry.osUbr ? `.${report.telemetry.osUbr}` : ''})
        </span>
        <span aria-hidden="true">·</span>
        <span>{isKo ? `가동 ${report.telemetry.uptimeHours}시간` : `Uptime ${report.telemetry.uptimeHours}h`}</span>
        <span aria-hidden="true">·</span>
        <span>{`RAM ${report.telemetry.ramUsedPercent}% (${report.telemetry.ramTotalGb}GB)`}</span>
        <span aria-hidden="true">·</span>
        <span>
          {isKo
            ? `${
                report.isWinPE
                  ? `WinPE 대상 ${report.targetDrive || 'C:'}`
                  : report.isOfflineTarget
                  ? `오프라인 ${report.targetDrive || 'C:'}`
                  : report.targetDrive || 'C:'
              } 여유 ${report.telemetry.cFreeGb}GB (${report.telemetry.cFreePercent}%)`
            : `${
                report.isWinPE
                  ? `WinPE ${report.targetDrive || 'C:'}`
                  : report.isOfflineTarget
                  ? `Offline ${report.targetDrive || 'C:'}`
                  : report.targetDrive || 'C:'
              } Free ${report.telemetry.cFreeGb}GB (${report.telemetry.cFreePercent}%)`}
        </span>
        {report.telemetry.pendingReboot && (
          <>
            <span aria-hidden="true">·</span>
            <span className={isLight ? 'text-amber-700 font-semibold' : 'text-amber-400 font-semibold'}>
              {isKo ? '재부팅 대기 감지됨' : 'Pending reboot detected'}
            </span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>{(report.durationMs / 1000).toFixed(1)}s</span>
        {issueDeltaFromPrevious !== null && (
          <>
            <span aria-hidden="true">·</span>
            <span
              className={
                issueDeltaFromPrevious <= 0
                  ? isLight
                    ? 'text-emerald-700 font-semibold'
                    : 'text-emerald-400 font-semibold'
                  : ''
              }
            >
              {issueDeltaFromPrevious === 0
                ? isKo
                  ? '직전 스캔과 동일'
                  : 'Same as previous scan'
                : issueDeltaFromPrevious < 0
                ? isKo
                  ? `직전 대비 ${Math.abs(issueDeltaFromPrevious)}건 감소`
                  : `${Math.abs(issueDeltaFromPrevious)} fewer vs last`
                : isKo
                ? `직전 대비 +${issueDeltaFromPrevious}건 증가`
                : `+${issueDeltaFromPrevious} vs last`}
            </span>
          </>
        )}
      </div>

      {/* Hardware & Security Posture */}
      {(() => {
        const t = report.telemetry;
        const items: Array<{ text: string; toneClass?: string }> = [];
        if (t.cpuModel) items.push({ text: t.cpuModel });
        if (t.gpuSummary) items.push({ text: t.gpuSummary });
        if (t.boardModel) items.push({ text: t.boardModel });
        if (t.biosVersion) {
          items.push({
            text: `BIOS ${t.biosVersion}${t.biosDate ? ` (${t.biosDate})` : ''}`
          });
        }
        if (t.ramSummary) items.push({ text: t.ramSummary });
        if (t.recentHotfixes && t.recentHotfixes.length > 0) {
          items.push({ text: `KB ${t.recentHotfixes[0]}` });
        }
        if (t.shadowCopyCount !== null && t.shadowCopyCount !== undefined) {
          items.push({
            text: isKo ? `복원 지점 ${t.shadowCopyCount}개` : `Restore ${t.shadowCopyCount}`,
            toneClass:
              t.shadowCopyCount === 0
                ? isLight
                  ? 'text-amber-700 font-semibold'
                  : 'text-amber-400 font-semibold'
                : undefined
          });
        }
        if (t.secureBoot && t.secureBoot !== 'Unknown') {
          items.push({
            text: `SecureBoot ${t.secureBoot}`,
            toneClass:
              t.secureBoot === 'Disabled'
                ? isLight
                  ? 'text-amber-700 font-semibold'
                  : 'text-amber-400 font-semibold'
                : undefined
          });
        }
        if (t.tpmSummary) items.push({ text: t.tpmSummary });
        if (t.bitLockerStatus && t.bitLockerStatus !== 'Unknown') {
          items.push({
            text: `BitLocker ${t.bitLockerStatus}`,
            toneClass: t.bitLockerStatus.toLowerCase().includes('locked')
              ? isLight
                ? 'text-rose-700 font-semibold'
                : 'text-rose-400 font-semibold'
              : undefined
          });
        }
        if (t.vbsStatus) items.push({ text: `VBS ${t.vbsStatus}` });
        if (t.reliabilityScore !== null && t.reliabilityScore !== undefined) {
          items.push({
            text: isKo ? `안정성 ${t.reliabilityScore}/10` : `Reliability ${t.reliabilityScore}/10`,
            toneClass:
              t.reliabilityScore < 5
                ? isLight
                  ? 'text-amber-700 font-semibold'
                  : 'text-amber-400 font-semibold'
                : undefined
          });
        }
        if (t.batteryHealthPct !== null && t.batteryHealthPct !== undefined) {
          items.push({
            text: isKo ? `배터리 수명 ${t.batteryHealthPct}%` : `Battery ${t.batteryHealthPct}%`,
            toneClass:
              t.batteryHealthPct < 60
                ? isLight
                  ? 'text-amber-700 font-semibold'
                  : 'text-amber-400 font-semibold'
                : undefined
          });
        }
        if (items.length === 0) return null;
        return (
          <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums ${mutedText}`}>
            {items.map((item, idx) => (
              <React.Fragment key={`${idx}-${item.text}`}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span className={item.toneClass}>{item.text}</span>
              </React.Fragment>
            ))}
          </div>
        );
      })()}

      {/* 5-Metric Tabular Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className={`p-3 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
          <div className={`text-[11px] ${mutedText}`}>{isKo ? '시스템 건강도' : 'Health Score'}</div>
          <div
            className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
              report.overallHealthScore >= 90
                ? isLight
                  ? 'text-emerald-700'
                  : 'text-emerald-400'
                : report.overallHealthScore >= 70
                ? isLight
                  ? 'text-amber-700'
                  : 'text-amber-400'
                : isLight
                ? 'text-rose-700'
                : 'text-rose-400'
            }`}
          >
            {report.overallHealthScore}/100
          </div>
        </div>
        <div className={`p-3 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
          <div className={`text-[11px] ${mutedText}`}>{isKo ? '총 점검 항목' : 'Total Probes'}</div>
          <div className="text-lg font-bold font-mono tabular-nums mt-0.5">{report.totalChecks}</div>
        </div>
        <div className={`p-3 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
          <div className={`text-[11px] ${mutedText}`}>{isKo ? '정상 통과' : 'Passed'}</div>
          <div className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
            {report.totalHealthy}
          </div>
        </div>
        <div className={`p-3 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
          <div className={`text-[11px] ${mutedText}`}>
            {isKo
              ? isHomeOfficeActive && homeOfficeResult.excluded.length > 0
                ? '실사용 영향 오류'
                : '발견된 오류'
              : isHomeOfficeActive && homeOfficeResult.excluded.length > 0
              ? 'Actionable Issues'
              : 'Active Issues'}
          </div>
          <div
            className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
              displayedIssueCount === 0
                ? isLight
                  ? 'text-emerald-700'
                  : 'text-emerald-400'
                : isLight
                ? 'text-rose-700'
                : 'text-rose-400'
            }`}
          >
            {displayedIssueCount}
          </div>
          {isHomeOfficeActive && homeOfficeResult.excluded.length > 0 && (
            <div className={`text-[10px] font-mono tabular-nums ${mutedText}`}>
              {isKo
                ? `전체 ${activeReportIssues.length} · 제외 ${homeOfficeResult.excluded.length}`
                : `${activeReportIssues.length} total · ${homeOfficeResult.excluded.length} excl.`}
            </div>
          )}
        </div>
        <div className={`p-3 rounded-xl border col-span-2 sm:col-span-1 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
          <div className={`text-[11px] ${mutedText}`}>{isKo ? '적용 선택됨' : 'Selected'}</div>
          <div className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`}>
            {effectiveSelectedIssues.length}
          </div>
        </div>
      </div>

      {/* Environment-Aware Context Filtering Card */}
      {env && (
        <div
          aria-label={isKo ? 'PC 환경 맞춤 진단 요약' : 'Environment-Aware Diagnostics Context'}
          className={`p-3.5 rounded-xl border space-y-2 ${
            isLight ? 'bg-emerald-50/45 border-emerald-200' : 'bg-emerald-950/20 border-emerald-500/25'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <ShieldCheck className={`w-4 h-4 shrink-0 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
              <span className="font-bold">
                {isKo ? 'PC 환경 맞춤 판정 적용됨' : 'Environment-Aware Context Applied'}
              </span>
              {env.environmentRiskLevel && (
                <span
                  data-testid="environment-risk-level-badge"
                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                    env.environmentRiskLevel === 'attention'
                      ? isLight
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-amber-950/45 border-amber-500/35 text-amber-300'
                      : env.environmentRiskLevel === 'managed'
                      ? isLight
                        ? 'bg-sky-50 border-sky-200 text-sky-800'
                        : 'bg-sky-950/45 border-sky-500/35 text-sky-300'
                      : isLight
                      ? 'bg-emerald-100/70 border-emerald-200 text-emerald-800'
                      : 'bg-emerald-950/60 border-emerald-500/30 text-emerald-300'
                  }`}
                >
                  {env.environmentRiskLevel === 'attention'
                    ? isKo
                      ? '주의 관계 감지'
                      : 'Attention'
                    : env.environmentRiskLevel === 'managed'
                    ? isKo
                      ? '정책 관리'
                      : 'Managed'
                    : isKo
                    ? '안정'
                    : 'Normal'}
                </span>
              )}
              <span aria-hidden="true" className={mutedText}>·</span>
              <span className={`font-mono text-[11px] ${mutedText}`}>
                {env.deviceFormFactor === 'laptop'
                  ? isKo
                    ? '노트북(배터리)'
                    : 'Laptop'
                  : env.deviceFormFactor === 'vm'
                  ? isKo
                    ? '가상 머신(VM)'
                    : 'Virtual Machine'
                  : env.deviceFormFactor === 'desktop'
                  ? isKo
                    ? '데스크톱 PC'
                    : 'Desktop PC'
                  : 'PC'}
                {env.thirdPartyAvNames.length > 0 && ` · ${isKo ? '타사 백신' : 'AV'}: ${env.thirdPartyAvNames.join(', ')}`}
                {env.thirdPartyFwNames.length > 0 && ` · ${isKo ? '타사 방화벽' : 'FW'}: ${env.thirdPartyFwNames.join(', ')}`}
                {env.virtualOrVpnAdapters.length > 0 &&
                  (isKo
                    ? ` · VPN/가상 어댑터 ${env.virtualOrVpnAdapters.length}개`
                    : ` · ${env.virtualOrVpnAdapters.length} VPN/virtual adapter(s)`)}
                {env.isDomainOrMdmManaged && ` · ${isKo ? '도메인 관리' : 'Domain Managed'}${env.domainOrTenantName ? ` (${env.domainOrTenantName})` : ''}`}
              </span>
            </div>
          </div>

          {env.relationships && env.relationships.length > 0 && (
            <div
              data-testid="environment-relationships-list"
              className={`pt-2 border-t space-y-1.5 text-xs ${
                isLight ? 'border-emerald-200/70' : 'border-emerald-500/20'
              }`}
            >
              <div className={`text-[11px] font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                {isKo
                  ? `교차 환경 관계 판정 (${env.relationships.length}건)`
                  : `Cross-Domain Environment Relationships (${env.relationships.length})`}
              </div>
              <div className="space-y-1.5">
                {env.relationships.map((rel) => {
                  const sevClass =
                    rel.severity === 'advisory'
                      ? isLight
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-amber-950/45 border-amber-500/35 text-amber-300'
                      : rel.severity === 'protected'
                      ? isLight
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-emerald-950/45 border-emerald-500/35 text-emerald-300'
                      : isLight
                      ? 'bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-800/70 border-white/10 text-slate-300';
                  const sevLabel =
                    rel.severity === 'advisory'
                      ? isKo
                        ? '주의'
                        : 'Advisory'
                      : rel.severity === 'protected'
                      ? isKo
                        ? '보호'
                        : 'Protected'
                      : isKo
                      ? '참고'
                      : 'Info';
                  return (
                    <div
                      key={rel.id}
                      className={`p-2 rounded-lg border space-y-0.5 ${
                        isLight ? 'bg-white/75 border-emerald-200/60' : 'bg-slate-950/40 border-white/10'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${sevClass}`}>
                          {sevLabel}
                        </span>
                        <span className={`font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                          {isKo ? rel.causeKo : rel.causeEn}
                        </span>
                        <span aria-hidden="true" className={mutedText}>→</span>
                        <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>
                          {isKo ? rel.effectKo : rel.effectEn}
                        </span>
                      </div>
                      <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] ${mutedText}`}>
                        <span>{isKo ? rel.guidanceKo : rel.guidanceEn}</span>
                        {rel.domains.length > 0 && (
                          <span className="font-mono text-[10px] opacity-80">
                            {rel.domains
                              .map((domId) => {
                                const meta = SCAN_DOMAINS_META.find((d) => d.id === domId);
                                return meta ? (isKo ? meta.titleKo : meta.titleEn) : domId;
                              })
                              .join(' · ')}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {env.suppressedNotes.length > 0 && (
            <div className={`pt-1.5 border-t space-y-1.5 text-xs ${isLight ? 'border-emerald-200/70' : 'border-emerald-500/20'}`}>
              {env.suppressedNotes.map((note) => (
                <div key={note.id} className="space-y-0.5">
                  <div className={`font-semibold ${isLight ? 'text-emerald-900' : 'text-emerald-200'}`}>
                    {isKo ? note.titleKo : note.titleEn}
                  </div>
                  <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                    {isKo ? note.detailKo : note.detailEn}
                  </p>
                </div>
              ))}
            </div>
          )}

          {(env.isDomainOrMdmManaged || activeReportIssues.some((i) => i.policyLocked)) && (
            <div
              data-testid="managed-policy-summary-badge"
              className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                isLight ? 'border-emerald-200/70' : 'border-emerald-500/20'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold text-[11px] border ${
                    isLight
                      ? 'bg-sky-50 border-sky-200 text-sky-900'
                      : 'bg-sky-950/45 border-sky-500/35 text-sky-200'
                  }`}
                >
                  {isKo
                    ? `조직 정책 관리 (${env.domainOrTenantName || 'Intune / MDM · GPO'})`
                    : `Managed Policy (${env.domainOrTenantName || 'Intune / MDM · GPO'})`}
                </span>
                <span
                  className={`font-semibold ${
                    activeReportIssues.some((i) => i.policyLocked)
                      ? isLight
                        ? 'text-amber-800'
                        : 'text-amber-300'
                      : isLight
                      ? 'text-sky-900'
                      : 'text-sky-200'
                  }`}
                >
                  {activeReportIssues.some((i) => i.policyLocked)
                    ? isKo
                      ? `정책 잠금 ${activeReportIssues.filter((i) => i.policyLocked).length}건 일괄 복구 자동 제외됨`
                      : `${activeReportIssues.filter((i) => i.policyLocked).length} policy-locked issue(s) auto-excluded from batch repair`
                    : isKo
                    ? '관리 환경 정책이 감지되었습니다 (현재 잠금 충돌 없음).'
                    : 'Managed environment detected (no policy-lock conflicts).'}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Home & Office Benign Exclusion Quick-Switch Strip */}
      <div
        data-testid="home-office-exclusion-strip"
        className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2.5 ${
          isHomeOfficeActive
            ? isLight
              ? 'bg-teal-50/55 border-teal-200'
              : 'bg-teal-950/25 border-teal-500/30'
            : isLight
            ? 'bg-slate-50 border-slate-200'
            : 'bg-slate-950/45 border-white/10'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
          <Home className={`w-4 h-4 shrink-0 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
          <span className="font-bold">
            {isKo ? '가정 · 사무용 무영향 오류 분류' : 'Home & Office Benign Filter'}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[11px] font-bold font-mono tabular-nums ${
              homeOfficeResult.excluded.length > 0
                ? isLight
                  ? 'bg-teal-100 text-teal-800'
                  : 'bg-teal-900/60 text-teal-300'
                : homeOfficeResult.candidatesInReport.length > 0
                ? isLight
                  ? 'bg-indigo-100 text-indigo-800'
                  : 'bg-indigo-900/50 text-indigo-300'
                : isLight
                ? 'bg-slate-200 text-slate-700'
                : 'bg-white/10 text-slate-300'
            }`}
          >
            {isHomeOfficeActive
              ? isKo
                ? `무영향 제외 ${homeOfficeResult.excluded.length}건 · 실사용 영향 ${homeOfficeResult.actionable.length}건${
                    homeOfficeResult.guarded.length > 0
                      ? ` (연관 오류 보호 ${homeOfficeResult.guarded.length}건)`
                      : ''
                  }`
                : `${homeOfficeResult.excluded.length} benign · ${homeOfficeResult.actionable.length} actionable${
                    homeOfficeResult.guarded.length > 0
                      ? ` (${homeOfficeResult.guarded.length} guarded)`
                      : ''
                  }`
              : homeOfficeResult.candidatesInReport.length > 0
              ? isKo
                ? `제외 후보 ${homeOfficeResult.candidatesInReport.length}건 감지됨`
                : `${homeOfficeResult.candidatesInReport.length} candidate(s) detected`
              : isKo
              ? `엄선 ${HOME_OFFICE_EXCLUSION_CATALOG.length}종`
              : `${HOME_OFFICE_EXCLUSION_CATALOG.length} curated rules`}
          </span>
          {(homeOfficePrefs.autoRegisteredIds?.length || 0) > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold font-mono tabular-nums ${
                isLight
                  ? 'bg-violet-100 text-violet-800'
                  : 'bg-violet-900/50 text-violet-200'
              }`}
            >
              {isKo
                ? `자동 등록 ${homeOfficePrefs.autoRegisteredIds!.length}종`
                : `${homeOfficePrefs.autoRegisteredIds!.length} auto`}
            </span>
          )}
          {(homeOfficePrefs.customEntries?.length || 0) > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold font-mono tabular-nums ${
                isLight
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-amber-900/50 text-amber-200'
              }`}
            >
              {isKo
                ? `사용자 예외 ${homeOfficePrefs.customEntries!.length}종`
                : `${homeOfficePrefs.customEntries!.length} manual`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'off', labelKo: '전체 보기', labelEn: 'All' },
              { id: 'home_office', labelKo: '가정·사무용 권장', labelEn: 'Home & Office' },
              { id: 'home', labelKo: '가정용 전용', labelEn: 'Home PC' }
            ] as Array<{ id: HomeOfficeExclusionProfile; labelKo: string; labelEn: string }>
          ).map((opt) => {
            const active = homeOfficePrefs.profile === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                data-testid={`summary-ho-profile-${opt.id}`}
                onClick={() => setHomeOfficeProfile(opt.id)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-teal-600 border-teal-600 text-white'
                    : isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                }`}
              >
                {isKo ? opt.labelKo : opt.labelEn}
              </button>
            );
          })}
          <button
            type="button"
            data-testid="open-home-office-drawer-btn"
            onClick={() => setShowExclusionDrawer(true)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
              isLight
                ? 'bg-white border-teal-300 text-teal-800 hover:bg-teal-50'
                : 'bg-teal-950/40 border-teal-500/35 text-teal-200 hover:bg-teal-900/40'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{isKo ? '제외 항목 관리' : 'Manage'}</span>
          </button>
          <button
            type="button"
            data-testid="open-fp-manager-modal-btn"
            onClick={() => setShowExceptionManager(true)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
              isLight
                ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <span>{isKo ? '예외 목록 추가 · 삭제' : 'Manual Exceptions'}</span>
          </button>
        </div>
      </div>

      {/* Before/After Scan Comparison Diff Strip */}
      {activeComparisonDiff && (
        <div
          className={`p-3.5 rounded-xl border space-y-2.5 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/55 border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <GitCompare className={`w-4 h-4 shrink-0 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
              <span className="font-bold">
                {isKo ? '이전 스캔 대비 상태 변화' : 'Scan Comparison Diff'}
              </span>
              <span aria-hidden="true" className={mutedText}>·</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  activeComparisonDiff.scoreDelta > 0
                    ? isLight
                      ? 'text-emerald-700'
                      : 'text-emerald-400'
                    : activeComparisonDiff.scoreDelta < 0
                    ? isLight
                      ? 'text-rose-700'
                      : 'text-rose-400'
                    : mutedText
                }`}
              >
                {isKo ? '건강도 ' : 'Score '}
                {activeComparisonDiff.scoreDelta >= 0
                  ? `+${activeComparisonDiff.scoreDelta}`
                  : activeComparisonDiff.scoreDelta}
                {isKo ? '점' : 'pt'}
              </span>
              {activeComparisonDiff.hasDetailedBaseline && (
                <>
                  <span aria-hidden="true" className={mutedText}>·</span>
                  <span className={`font-mono tabular-nums font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                    {isKo
                      ? `해소 ${activeComparisonDiff.resolvedIssues.length}건`
                      : `${activeComparisonDiff.resolvedIssues.length} resolved`}
                  </span>
                  <span aria-hidden="true" className={mutedText}>·</span>
                  <span className={`font-mono tabular-nums font-semibold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
                    {isKo
                      ? `신규 ${activeComparisonDiff.newIssueIds.length}건`
                      : `${activeComparisonDiff.newIssueIds.length} new`}
                  </span>
                  <span aria-hidden="true" className={mutedText}>·</span>
                  <span className={`font-mono tabular-nums ${mutedText}`}>
                    {isKo
                      ? `지속/재발 ${activeComparisonDiff.recurringIssueIds.length}건`
                      : `${activeComparisonDiff.recurringIssueIds.length} recurring`}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {baselineCandidates.length > 0 && (
                <label className="inline-flex items-center gap-1.5 text-xs">
                  <span className={mutedText}>{isKo ? '비교 기준:' : 'Baseline:'}</span>
                  <select
                    value={activeBaselineEntry?.id || ''}
                    onChange={(e) => onSelectBaseline(e.target.value)}
                    className={`px-2 py-1 rounded-lg border text-xs font-mono tabular-nums outline-none cursor-pointer ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-800'
                        : 'bg-slate-900 border-white/15 text-slate-200'
                    }`}
                  >
                    {baselineCandidates.map((cand) => (
                      <option key={cand.id} value={cand.id}>
                        {cand.timestamp} ({cand.overallHealthScore}/100 ·{' '}
                        {isKo ? `${cand.issueCount}건` : `${cand.issueCount} issue(s)`})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {activeComparisonDiff.resolvedIssues.length > 0 && (
                <button
                  type="button"
                  onClick={onToggleResolvedDiff}
                  aria-expanded={showResolvedDiff}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isLight
                      ? 'bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                      : 'bg-white/5 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
                  }`}
                >
                  <span>
                    {showResolvedDiff
                      ? isKo
                        ? '해소 목록 닫기'
                        : 'Hide Resolved'
                      : isKo
                      ? `해소됨 ${activeComparisonDiff.resolvedIssues.length}건 보기`
                      : `View ${activeComparisonDiff.resolvedIssues.length} Resolved`}
                  </span>
                  <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${showResolvedDiff ? 'rotate-180' : ''}`} />
                </button>
              )}
            </div>
          </div>

          {showResolvedDiff && activeComparisonDiff.resolvedIssues.length > 0 && (
            <div className={`pt-2 border-t space-y-1 text-xs ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
              {activeComparisonDiff.resolvedIssues.map((resIss) => (
                <div key={resIss.id} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate">{isKo ? resIss.titleKo : resIss.titleEn}</span>
                  </span>
                  <span className={`font-mono text-[11px] shrink-0 ${mutedText}`}>{resIss.recommendedFixKey}</span>
                </div>
              ))}
            </div>
          )}

          {(() => {
            const customerSummary = buildCustomerRepairSummary(report, activeComparisonDiff, isKo, {
              remainingCountOverride: displayedIssueCount,
              recurringCount
            });
            const handleCopyCustomerSummary = async () => {
              const ok = await copyTextWithFallback(customerSummary.plainText);
              if (!mountedRef.current) return;
              setCopyCustomerSummaryState(ok ? 'copied' : 'error');
              if (customerCopyTimerRef.current !== null) window.clearTimeout(customerCopyTimerRef.current);
              customerCopyTimerRef.current = window.setTimeout(() => {
                if (mountedRef.current) setCopyCustomerSummaryState('idle');
              }, 1800);
            };
            return (
              <div
                data-testid="customer-repair-summary-card"
                className={`mt-2 pt-2.5 border-t flex flex-wrap items-start justify-between gap-2 text-xs ${
                  isLight ? 'border-slate-200 text-slate-700' : 'border-white/10 text-slate-200'
                }`}
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="font-bold">
                    {isKo ? '고객 안내용 수리 전후 요약' : 'Customer Repair Summary'}
                    <span className={`ml-2 font-normal ${mutedText}`}>{customerSummary.headline}</span>
                  </div>
                  <div className={`font-mono text-[11px] tabular-nums ${mutedText}`}>
                    {customerSummary.scoreLine}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="copy-customer-repair-summary-btn"
                  onClick={handleCopyCustomerSummary}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer shrink-0 transition-colors ${
                    copyCustomerSummaryState === 'copied'
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : copyCustomerSummaryState === 'error'
                      ? 'bg-rose-600 border-rose-500 text-white'
                      : isLight
                      ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                      : 'bg-white/5 border-white/15 text-slate-100 hover:bg-white/10'
                  }`}
                >
                  {copyCustomerSummaryState === 'copied' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : copyCustomerSummaryState === 'error' ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isKo
                      ? copyCustomerSummaryState === 'copied'
                        ? '복사 완료'
                        : copyCustomerSummaryState === 'error'
                        ? '복사 실패'
                        : '고객 안내 문구 복사'
                      : copyCustomerSummaryState === 'copied'
                      ? 'Copied'
                      : copyCustomerSummaryState === 'error'
                      ? 'Copy Failed'
                      : 'Copy Customer Summary'}
                  </span>
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {/* Healthy Banner OR Actionable Summary Callout */}
      {activeReportIssues.length === 0 ? (
        <div
          className={`p-6 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
            reportProbeSummary?.allProbesFailed
              ? isLight
                ? 'bg-rose-50/80 border-rose-200 text-rose-900'
                : 'bg-rose-950/30 border-rose-500/35 text-rose-100'
              : reportProbeSummary?.anyProbeFailed
              ? isLight
                ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                : 'bg-amber-950/30 border-amber-500/35 text-amber-100'
              : isLight
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              : 'bg-emerald-950/25 border-emerald-500/30 text-emerald-100'
          }`}
        >
          <div className="flex items-center gap-3">
            {reportProbeSummary?.allProbesFailed ? (
              <XCircle className="w-6 h-6 text-rose-500 shrink-0" />
            ) : reportProbeSummary?.anyProbeFailed ? (
              <AlertTriangle className="w-6 h-6 text-amber-500 shrink-0" />
            ) : (
              <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
            )}
            <div>
              <div className="text-sm font-bold">
                {reportProbeSummary?.allProbesFailed
                  ? isKo
                    ? '진단 프로브 실행에 실패하여 Windows 상태를 판정할 수 없습니다'
                    : 'Diagnostic probes failed — unable to verify Windows health'
                  : reportProbeSummary?.anyProbeFailed
                  ? isKo
                    ? `${reportProbeSummary.failedDomainCount}개 영역의 프로브 실행이 제한되어 일부만 점검되었습니다`
                    : `${reportProbeSummary.failedDomainCount} domain probe(s) were restricted — partial scan only`
                  : isKo
                  ? '선택한 모든 Windows 영역이 정상 상태입니다'
                  : 'All checked Windows areas look healthy'}
              </div>
              <p
                className={`text-xs mt-0.5 ${
                  reportProbeSummary?.allProbesFailed
                    ? isLight
                      ? 'text-rose-800'
                      : 'text-rose-200/85'
                    : reportProbeSummary?.anyProbeFailed
                    ? isLight
                      ? 'text-amber-800'
                      : 'text-amber-200/85'
                    : isLight
                    ? 'text-emerald-800'
                    : 'text-emerald-200/80'
                }`}
              >
                {reportProbeSummary?.allProbesFailed || reportProbeSummary?.anyProbeFailed
                  ? isKo
                    ? `원인: ${reportProbeSummary.firstErrorKo} · 상단에서 올바른 대상 Windows 드라이브(${report.targetDrive}) 선택, CMD/PowerShell 실행 환경 및 관리자 권한을 확인하세요.`
                    : `Reason: ${reportProbeSummary.firstErrorEn} — verify target OS drive (${report.targetDrive}), CMD/PowerShell access, and Admin privileges.`
                  : isKo
                  ? `${report.totalChecks}개 세부 점검(${report.timestamp})에서 즉시 수리가 필요한 이상이 발견되지 않았습니다.`
                  : `${report.totalChecks} probes (${report.timestamp}) completed with zero active errors detected.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {ignoredReportIssues.length > 0 && (
              <button
                type="button"
                onClick={onSwitchToIgnored}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  isLight ? 'bg-white border-emerald-300 text-emerald-900' : 'bg-white/10 border-white/15 text-white'
                }`}
              >
                {isKo ? `무시한 항목 ${ignoredReportIssues.length}건 보기` : `View ${ignoredReportIssues.length} ignored`}
              </button>
            )}
            <button
              type="button"
              data-testid="summary-copy-error-report-btn"
              onClick={() => void handleCopyDetailedErrorReport()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                copyErrorReportState === 'copied'
                  ? isLight
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                  : copyErrorReportState === 'error'
                  ? isLight
                    ? 'bg-rose-50 border-rose-300 text-rose-800'
                    : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                  : isLight
                  ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/15'
              }`}
            >
              {copyErrorReportState === 'copied' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>
                {copyErrorReportState === 'copied'
                  ? isKo
                    ? '오류 리포트 복사됨'
                    : 'Report Copied'
                  : copyErrorReportState === 'error'
                  ? isKo
                    ? '복사 실패'
                    : 'Copy Failed'
                  : isKo
                  ? '진단 상세 리포트 복사'
                  : 'Copy Diagnostic Report'}
              </span>
            </button>
            <button
              type="button"
              onClick={onSwitchToDetails}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                isLight ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100' : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/15'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>{isKo ? '8대 영역 세부 프로브 보기' : 'View 8-Domain Probe Audit'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className={`p-4 rounded-xl border space-y-3 ${isLight ? 'bg-indigo-50/45 border-indigo-200' : 'bg-indigo-950/20 border-indigo-500/25'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Layers className={`w-4 h-4 shrink-0 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
                <h3 className="text-xs font-bold">
                  {isKo
                    ? isHomeOfficeActive && homeOfficeResult.excluded.length > 0
                      ? `우선 요약: 실사용 영향 ${homeOfficeResult.actionable.length}건 · 가정·사무용 무영향 제외 ${homeOfficeResult.excluded.length}건 (자동 안전 복구 가능 ${safeBatchIssues.length}건)`
                      : `우선 요약: 감지된 문제 ${activeReportIssues.length}건 (자동 안전 복구 가능 ${safeBatchIssues.length}건)`
                    : isHomeOfficeActive && homeOfficeResult.excluded.length > 0
                    ? `Executive Summary: ${homeOfficeResult.actionable.length} Actionable · ${homeOfficeResult.excluded.length} Benign Excluded (${safeBatchIssues.length} Safe to Batch)`
                    : `Executive Summary: ${activeReportIssues.length} Active Issue(s) (${safeBatchIssues.length} Safe to Batch)`}
                </h3>
              </div>
              <div
                data-testid="summary-severity-breakdown"
                className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums ${mutedText}`}
              >
                <span className={criticalIssueCount > 0 ? (isLight ? 'text-rose-700 font-bold' : 'text-rose-400 font-bold') : ''}>
                  {isKo ? `심각 ${criticalIssueCount}` : `Critical ${criticalIssueCount}`}
                </span>
                <span aria-hidden="true">·</span>
                <span className={warningIssueCount > 0 ? (isLight ? 'text-amber-700 font-semibold' : 'text-amber-300 font-semibold') : ''}>
                  {isKo ? `주의 ${warningIssueCount}` : `Warning ${warningIssueCount}`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{isKo ? `참고 ${infoIssueCount}` : `Info ${infoIssueCount}`}</span>
                <span aria-hidden="true">·</span>
                <span className={failedProbeCount > 0 ? (isLight ? 'text-rose-700 font-semibold' : 'text-rose-400 font-semibold') : ''}>
                  {isKo ? `실패 프로브 ${failedProbeCount}` : `Failed Probes ${failedProbeCount}`}
                </span>
              </div>
              <p className={`text-xs ${mutedText}`}>
                {isKo
                  ? '일괄 복구 실행 전 변경 대상 레지스트리(.reg)와 서비스 상태를 자동 백업하여 언제든 원클릭으로 되돌릴 수 있습니다.'
                  : 'Pre-batch registry (.reg) exports and service snapshots are automatically captured before any batch remediation.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {rollbackCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenRollbackModal}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <History className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{isKo ? `롤백 백업 (${rollbackCount})` : `Rollback (${rollbackCount})`}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="summary-copy-error-report-btn"
                onClick={() => void handleCopyDetailedErrorReport()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  copyErrorReportState === 'copied'
                    ? isLight
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                    : copyErrorReportState === 'error'
                    ? isLight
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                    : isLight
                    ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                {copyErrorReportState === 'copied' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>
                  {copyErrorReportState === 'copied'
                    ? isKo
                      ? '오류 리포트 복사됨'
                      : 'Copied Report'
                    : copyErrorReportState === 'error'
                    ? isKo
                      ? '복사 실패'
                      : 'Copy Failed'
                    : isKo
                    ? '상세 오류 리포트 복사'
                    : 'Copy Error Report'}
                </span>
              </button>
              <button
                type="button"
                onClick={onSwitchToDetails}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  isLight ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" />
                <span>{isKo ? '상세 문제 · 8대 영역 전체 보기' : 'Inspect All Details'}</span>
              </button>
              {effectiveSelectedIssues.length > 0 && (
                <button
                  type="button"
                  disabled={isBusy || isExecuting}
                  onClick={() => onApplyAndVerify(effectiveSelectedIssues)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {isKo
                      ? `안전 백업 후 선택 ${effectiveSelectedIssues.length}개 복구`
                      : `Backup & Apply ${effectiveSelectedIssues.length} Fix(es)`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Root Cause Clusters Preview */}
          {report.rootCauseClusters.length > 0 && (
            <div className="space-y-2 pt-1">
              {report.rootCauseClusters.map((cluster) => {
                const clusterBatchIssues = activeReportIssues
                  .filter(
                    (iss) =>
                      cluster.safeBatchIssueIds.includes(iss.id) &&
                      (!isHomeOfficeActive || !homeOfficeExcludedIdSet.has(iss.id))
                  )
                  .sort((a, b) => cluster.safeBatchIssueIds.indexOf(a.id) - cluster.safeBatchIssueIds.indexOf(b.id));

                return (
                  <div
                    key={cluster.id}
                    className={`p-3 rounded-lg border space-y-2 ${
                      isLight ? 'bg-white border-slate-200' : 'bg-slate-900/80 border-white/10'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs">
                          <span
                            className={`font-bold ${
                              cluster.severity === 'critical'
                                ? isLight
                                  ? 'text-rose-700'
                                  : 'text-rose-400'
                                : cluster.severity === 'warning'
                                ? isLight
                                  ? 'text-amber-700'
                                  : 'text-amber-400'
                                : isLight
                                ? 'text-sky-700'
                                : 'text-sky-400'
                            }`}
                          >
                            {cluster.severity === 'critical'
                              ? isKo
                                ? '즉시 조치 그룹'
                                : 'Critical Group'
                              : cluster.severity === 'warning'
                              ? isKo
                                ? '권장 복구 그룹'
                                : 'Warning Group'
                              : isKo
                              ? '최적화 그룹'
                              : 'Optimization Group'}
                          </span>
                          <span aria-hidden="true" className={mutedText}>·</span>
                          <span className={`font-mono tabular-nums text-[11px] ${mutedText}`}>
                            {isKo ? `연관 ${cluster.issueIds.length}건` : `${cluster.issueIds.length} issue(s)`} · ~{cluster.totalEstimatedSec}s
                          </span>
                        </div>
                        <h4 className="text-xs font-bold">{isKo ? cluster.titleKo : cluster.titleEn}</h4>
                        <p className={`text-[11px] ${mutedText}`}>{isKo ? cluster.reasonKo : cluster.reasonEn}</p>
                      </div>
                      {clusterBatchIssues.length > 0 && (
                        <button
                          type="button"
                          disabled={isBusy || isExecuting}
                          onClick={() => onApplyAndVerify(clusterBatchIssues)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>
                            {isKo
                              ? `순서대로 복구 (${clusterBatchIssues.length}건)`
                              : `Fix Cluster (${clusterBatchIssues.length})`}
                          </span>
                        </button>
                      )}
                    </div>
                    {cluster.orderedFixSteps.length > 0 && (
                      <div className={`pt-1.5 border-t flex flex-wrap gap-x-3 gap-y-1 text-[11px] ${isLight ? 'border-slate-100' : 'border-white/5'} ${mutedText}`}>
                        {cluster.orderedFixSteps.map((step) => (
                          <span key={`${cluster.id}-${step.order}-${step.fixKey}`} className="font-mono tabular-nums">
                            {step.order}. {helpMap[step.fixKey]?.title || (isKo ? step.labelKo : step.labelEn)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Compact Domain Health Grid Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {report.domainSummaries.map((domSum) => {
              const meta = SCAN_DOMAINS_META.find((m) => m.id === domSum.domain);
              const domIssues = domSum.issues.length;
              return (
                <button
                  key={domSum.domain}
                  type="button"
                  onClick={onSwitchToDetails}
                  className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                    isLight ? 'bg-white border-slate-200 hover:border-indigo-300' : 'bg-slate-900/70 border-white/10 hover:border-indigo-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <span className="font-semibold truncate">
                      {meta ? (isKo ? meta.titleKo.split('·')[0].trim() : meta.titleEn.split(',')[0]) : domSum.domain}
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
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
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${mutedText}`}>
                    {domSum.healthyCount}/{domSum.totalChecks}
                    {domIssues > 0 ? (isKo ? ` · 문제 ${domIssues}건` : ` · ${domIssues} issue`) : ''}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <HomeOfficeExclusionDrawer
        isOpen={showExclusionDrawer}
        onClose={() => setShowExclusionDrawer(false)}
        isLight={isLight}
        isKo={isKo}
        prefs={homeOfficePrefs}
        reportIssues={activeReportIssues}
        reportScanId={report.id}
        onOpenExceptionManager={() => {
          setShowExclusionDrawer(false);
          setShowExceptionManager(true);
        }}
      />

      <FalsePositiveExceptionManagerModal
        isOpen={showExceptionManager}
        onClose={() => setShowExceptionManager(false)}
        isLight={isLight}
        isKo={isKo}
        prefs={homeOfficePrefs}
        reportIssues={activeReportIssues}
        reportScanId={report.id}
      />
    </div>
  );
};
