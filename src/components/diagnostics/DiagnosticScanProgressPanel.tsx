import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Loader2, XCircle, Zap } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import {
  SCAN_DOMAINS_META,
  estimateHeavyCheckTimeImpact,
  estimateScanDurationRange,
  getRuntimeScanContext,
  type DomainScanResult,
  type ScanDomainId,
  type ScanProgressPayload,
  type ScanSeverity
} from '@/services/windowsAutoScanner';

interface DiagnosticScanProgressPanelProps {
  isLight: boolean;
  isKo: boolean;
  mutedText: string;
  phase: 'scanning' | 'verifying' | 'applying';
  scanProgress: ScanProgressPayload;
  scanElapsedMs: number;
  scanningDomainsOrder: ScanDomainId[];
  selectedDomains: ScanDomainId[];
  streamingDomains: DomainScanResult[];
  formatElapsedTimer: (ms: number) => string;
  applyProgress?: {
    currentIndex: number;
    totalCount: number;
    currentTitle: string;
  } | null;
}

export const DiagnosticScanProgressPanel: React.FC<DiagnosticScanProgressPanelProps> = ({
  isLight,
  isKo,
  mutedText,
  phase,
  scanProgress,
  scanElapsedMs,
  scanningDomainsOrder,
  selectedDomains,
  streamingDomains,
  formatElapsedTimer,
  applyProgress
}) => {
  if (phase === 'applying') {
    if (!applyProgress) return null;
    const pct = Math.round((applyProgress.currentIndex / Math.max(1, applyProgress.totalCount)) * 100);
    const applySteps = [
      {
        id: 'backup',
        num: '01',
        label: isKo ? '사전 복원 백업' : 'Pre-Fix Backup',
        done: applyProgress.currentIndex >= 1,
        active: applyProgress.currentIndex === 0
      },
      {
        id: 'apply',
        num: '02',
        label: isKo
          ? `순차 복구 적용 (${applyProgress.currentIndex}/${applyProgress.totalCount})`
          : `Applying (${applyProgress.currentIndex}/${applyProgress.totalCount})`,
        done: applyProgress.currentIndex >= applyProgress.totalCount,
        active: applyProgress.currentIndex >= 1 && applyProgress.currentIndex < applyProgress.totalCount
      },
      {
        id: 'finalize',
        num: '03',
        label: isKo ? '반영 · 검증 준비' : 'Finalize & Verify',
        done: false,
        active: applyProgress.currentIndex >= applyProgress.totalCount
      }
    ];
    return (
      <div
        role="status"
        aria-live="polite"
        className={`p-4 rounded-xl border space-y-3 ${
          isLight
            ? 'bg-indigo-50/70 border-indigo-300 text-indigo-950'
            : 'bg-indigo-950/35 border-indigo-500/35 text-indigo-100'
        }`}
      >
        <div data-testid="diagnostic-step-progress-rail" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {applySteps.map((st) => (
            <div
              key={st.id}
              className={`px-3 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${
                st.active
                  ? isLight
                    ? 'bg-white border-indigo-400 text-indigo-950 font-bold'
                    : 'bg-indigo-950/60 border-indigo-400/50 text-white font-bold'
                  : st.done
                  ? isLight
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                    : 'bg-emerald-950/40 border-emerald-500/35 text-emerald-200 font-semibold'
                  : isLight
                  ? 'bg-white/60 border-slate-200 text-slate-500'
                  : 'bg-slate-900/50 border-white/10 text-slate-400'
              }`}
            >
              <span className="truncate">{`${st.num}. ${st.label}`}</span>
              {st.active ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500 shrink-0" />
              ) : st.done ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              ) : (
                <Clock className="w-3.5 h-3.5 opacity-55 shrink-0" />
              )}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-2 min-w-0">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0" />
            <span className="truncate">
              {isKo ? `해결 적용 중: ${applyProgress.currentTitle}` : `Applying fix: ${applyProgress.currentTitle}`}
            </span>
          </span>
          <span className="font-mono tabular-nums shrink-0">
            {`${pct}% · ${applyProgress.currentIndex}/${applyProgress.totalCount}`}
          </span>
        </div>
        <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-indigo-200' : 'bg-white/10'}`}>
          <div
            className="h-full bg-indigo-500 transition-all duration-150"
            style={{ width: `${Math.max(6, pct)}%` }}
          />
        </div>
        <p className={`text-[11px] ${mutedText}`}>
          {isKo
            ? '선택된 복구 명령을 순서대로 실행하고 있습니다. 완료 전까지 창을 닫거나 전원을 끄지 마세요.'
            : 'Applying selected fixes sequentially. Keep this window open until completion.'}
        </p>
      </div>
    );
  }

  const activeList =
    scanProgress.activeDomains.length > 0
      ? scanProgress.activeDomains
      : scanProgress.currentDomain
      ? [scanProgress.currentDomain]
      : [];
  const activeNames = activeList
    .map((id) => {
      const m = SCAN_DOMAINS_META.find((d) => d.id === id);
      return m ? (isKo ? m.titleKo.split('·')[0].trim() : m.titleEn.split(',')[0].trim()) : id;
    })
    .join(', ');
  const orderedTargets = scanningDomainsOrder.length > 0 ? scanningDomainsOrder : selectedDomains;
  const completedByDomain = new Map(streamingDomains.map((sd) => [sd.domain, sd]));

  const allDomainsCompleted =
    scanProgress.totalCount > 0 && scanProgress.completedCount >= scanProgress.totalCount;
  const hasDomainProgress = streamingDomains.length > 0 || scanProgress.percent >= 12;

  const scanSteps =
    phase === 'verifying'
      ? [
          {
            id: 'baseline',
            num: '01',
            label: isKo ? '기준선 · 서비스 준비' : 'Load Baseline',
            done: hasDomainProgress,
            active: !hasDomainProgress
          },
          {
            id: 'rescan',
            num: '02',
            label: isKo
              ? `영역 재검증 (${scanProgress.completedCount}/${scanProgress.totalCount})`
              : `Rescan (${scanProgress.completedCount}/${scanProgress.totalCount})`,
            done: allDomainsCompleted,
            active: hasDomainProgress && !allDomainsCompleted
          },
          {
            id: 'compare',
            num: '03',
            label: isKo ? '전후 비교 확정' : 'Compare & Finalize',
            done: false,
            active: allDomainsCompleted
          }
        ]
      : [
          {
            id: 'probe',
            num: '01',
            label: isKo ? '환경 · OS 프로브' : 'OS & Env Probe',
            done: hasDomainProgress,
            active: !hasDomainProgress
          },
          {
            id: 'domains',
            num: '02',
            label: isKo
              ? `영역 병렬 스캔 (${scanProgress.completedCount}/${scanProgress.totalCount})`
              : `Scan (${scanProgress.completedCount}/${scanProgress.totalCount})`,
            done: allDomainsCompleted,
            active: hasDomainProgress && !allDomainsCompleted
          },
          {
            id: 'cluster',
            num: '03',
            label: isKo ? '관계 · 보고서 집계' : 'Analyze & Report',
            done: false,
            active: allDomainsCompleted
          }
        ];

  const targetDrive = useAppStore((state) => state.targetDrive);
  const isSkipHeavy = Boolean(scanProgress.skipHeavyChecks);
  const currentDepth = scanProgress.scanDepth || (isSkipHeavy ? 'deep' : 'quick');
  const runtimeCtx = getRuntimeScanContext(targetDrive);
  const fallbackEstimate = estimateScanDurationRange(
    orderedTargets,
    currentDepth,
    runtimeCtx.isLive,
    runtimeCtx.isOfflineTarget,
    isSkipHeavy
  );
  const estMinSec =
    typeof scanProgress.estimatedMinSec === 'number' && scanProgress.estimatedMinSec > 0
      ? scanProgress.estimatedMinSec
      : fallbackEstimate.minSec;
  const estMaxSec =
    typeof scanProgress.estimatedMaxSec === 'number' && scanProgress.estimatedMaxSec > 0
      ? scanProgress.estimatedMaxSec
      : fallbackEstimate.maxSec;
  const heavyImpact = estimateHeavyCheckTimeImpact(
    orderedTargets,
    runtimeCtx.isLive,
    runtimeCtx.isOfflineTarget
  );
  const elapsedSec = scanElapsedMs / 1000;
  const remainingMaxSec = Math.max(0, Math.ceil(estMaxSec - elapsedSec));
  const integrityRunning =
    (scanProgress.domainStates['integrity_disk'] === 'running' ||
      activeList.includes('integrity_disk')) &&
    !completedByDomain.has('integrity_disk');

  const scanStageHint = !hasDomainProgress
    ? isKo
      ? 'OS 빌드, 대상 드라이브, 타사 보안 제품 및 재부팅 대기 상태를 확인하고 있습니다.'
      : 'Probing OS build, target drive, security suite, and pending reboot flags.'
    : !allDomainsCompleted
    ? isKo
      ? `현재 ${activeNames || '선택 영역'} 점검을 진행 중이며, 완료된 영역은 아래 카드에 실시간으로 표시됩니다.`
      : `Scanning ${activeNames || 'selected domains'}; completed areas stream below in real time.`
    : isKo
    ? '영역별 교차 관계·근본 원인 클러스터링 및 최종 진단 보고서를 생성하고 있습니다.'
    : 'Correlating environment relationships and assembling the diagnostic report.';

  const etaSummaryLabel = allDomainsCompleted
    ? isKo
      ? '마무리 집계 중'
      : 'Finalizing'
    : remainingMaxSec > 0
    ? isKo
      ? `약 ${remainingMaxSec}초 남음`
      : `~${remainingMaxSec}s left`
    : isKo
    ? '곧 완료'
    : 'Almost done';

  const totalRangeLabel =
    estMinSec === estMaxSec
      ? isKo
        ? `약 ${estMinSec}초`
        : `~${estMinSec}s`
      : isKo
      ? `약 ${estMinSec}~${estMaxSec}초`
      : `~${estMinSec}–${estMaxSec}s`;

  const severityOrder: Record<ScanSeverity, number> = { critical: 0, warning: 1, info: 2 };
  const liveTotalChecks = streamingDomains.reduce((sum, sd) => sum + sd.totalChecks, 0);
  const livePassedChecks = streamingDomains.reduce((sum, sd) => sum + sd.healthyCount, 0);
  const liveAbnormalChecks = streamingDomains.reduce(
    (sum, sd) =>
      sum + (sd.checks || []).filter((c) => c.status === 'failed' || c.status === 'warning').length,
    0
  );
  const liveIssues = streamingDomains
    .flatMap((sd) => sd.issues || [])
    .sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
  const liveCriticalCount = liveIssues.filter((i) => i.severity === 'critical').length;
  const liveFailedProbes = streamingDomains.flatMap((sd) => {
    const meta = SCAN_DOMAINS_META.find((m) => m.id === sd.domain);
    const domainTitle = meta
      ? (isKo ? meta.titleKo.split('·')[0].trim() : meta.titleEn.split(',')[0].trim())
      : sd.domain;
    return (sd.checks || [])
      .filter((c) => c.status === 'failed')
      .map((c) => ({ domain: sd.domain, domainTitle, check: c }));
  });

  return (
    <div
      role="status"
      aria-live="polite"
      className={`p-4 rounded-xl border space-y-3 ${
        isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
      }`}
    >
      <div data-testid="diagnostic-step-progress-rail" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {scanSteps.map((st) => (
          <div
            key={st.id}
            className={`px-3 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${
              st.active
                ? isLight
                  ? 'bg-white border-emerald-400 text-slate-950 font-bold'
                  : 'bg-emerald-950/40 border-emerald-400/50 text-white font-bold'
                : st.done
                ? isLight
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                  : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200 font-semibold'
                : isLight
                ? 'bg-white/70 border-slate-200 text-slate-500'
                : 'bg-slate-900/50 border-white/10 text-slate-400'
            }`}
          >
            <span className="truncate">{`${st.num}. ${st.label}`}</span>
            {st.active ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500 shrink-0" />
            ) : st.done ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            ) : (
              <Clock className="w-3.5 h-3.5 opacity-55 shrink-0" />
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-2 font-semibold min-w-0">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-500 shrink-0" />
          <span className="truncate">
            {phase === 'verifying'
              ? isKo
                ? '해결 후 병렬 재검증 중'
                : 'Verification rescan'
              : isKo
              ? '병렬 점검 진행 중'
              : 'Parallel scan running'}
            {activeNames ? `: ${activeNames}` : ''}
          </span>
        </span>
        <div className="inline-flex items-center gap-2.5 font-mono tabular-nums shrink-0">
          <span className={`text-[11px] ${mutedText}`}>
            {isKo ? `경과 ${formatElapsedTimer(scanElapsedMs)}` : `Elapsed ${formatElapsedTimer(scanElapsedMs)}`}
          </span>
          <span aria-hidden="true" className={mutedText}>·</span>
          <span data-testid="scan-eta-indicator" className={`text-[11px] font-semibold ${isLight ? 'text-teal-700' : 'text-teal-300'}`}>
            {etaSummaryLabel}
          </span>
          <span aria-hidden="true" className={mutedText}>·</span>
          <span className="font-bold">
            {scanProgress.percent}% ({scanProgress.completedCount}/{scanProgress.totalCount})
          </span>
        </div>
      </div>

      {/* Real-Time DISM/WMI Mode & Estimated Duration Status Bar */}
      {(isSkipHeavy || currentDepth === 'deep') && (
        <div
          data-testid="scan-heavy-mode-banner"
          className={`px-3 py-2 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
            isSkipHeavy
              ? isLight
                ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                : 'bg-amber-950/25 border-amber-500/35 text-amber-100'
              : integrityRunning
              ? isLight
                ? 'bg-indigo-50/80 border-indigo-200 text-indigo-950'
                : 'bg-indigo-950/30 border-indigo-500/35 text-indigo-100'
              : isLight
              ? 'bg-white/80 border-slate-200 text-slate-700'
              : 'bg-slate-900/60 border-white/10 text-slate-300'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            {isSkipHeavy ? (
              <Zap className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
            ) : (
              <Clock className={`w-3.5 h-3.5 shrink-0 ${integrityRunning ? 'text-indigo-500' : mutedText}`} />
            )}
            <span>
              {isSkipHeavy
                ? isKo
                  ? `DISM·WMI 고속 제외 진행 중 — 저장소/WMI 무결성 ${heavyImpact.skippedProbeCount}개 항목 건너뜀`
                  : `DISM/WMI Fast Skip active — skipping ${heavyImpact.skippedProbeCount} heavy check(s)`
                : integrityRunning
                ? isKo
                  ? 'DISM 저장소 · WMI 일관성 정밀 검사 진행 중 — PC 사양에 따라 시간이 다소 걸릴 수 있습니다.'
                  : 'Running heavy DISM store & WMI consistency checks — duration depends on disk/CPU speed.'
                : isKo
                ? 'DISM·WMI 정밀 검사 포함 모드 — 무결성·디스크 영역 진행 시 추가 시간이 소요됩니다.'
                : 'Full deep scan includes DISM/WMI checks on the Integrity & Disk domain.'}
            </span>
          </span>
          <span className="font-mono tabular-nums font-semibold shrink-0">
            {isKo ? `예상 총 ${totalRangeLabel}` : `Est. ${totalRangeLabel}`}
            {isSkipHeavy && heavyImpact.savedMaxSec > 0
              ? isKo
                ? ` · 최대 ${heavyImpact.savedMaxSec}초 단축`
                : ` · saves up to ${heavyImpact.savedMaxSec}s`
              : ''}
          </span>
        </div>
      )}

      <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
        <div
          className="h-full bg-emerald-500 transition-all duration-150"
          style={{ width: `${Math.max(8, scanProgress.percent)}%` }}
        />
      </div>

      <p className={`text-[11px] ${mutedText}`}>{scanStageHint}</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
        {orderedTargets.map((domId) => {
          const meta = SCAN_DOMAINS_META.find((m) => m.id === domId);
          const shortTitle = meta
            ? isKo
              ? meta.titleKo.split('·')[0].trim()
              : meta.titleEn.split(',')[0].trim()
            : domId;
          const completed = completedByDomain.get(domId);
          const state = completed ? 'done' : scanProgress.domainStates[domId] || 'pending';

          return (
            <div
              key={domId}
              className={`px-3 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 transition-colors ${
                state === 'done'
                  ? isLight
                    ? 'bg-white border-emerald-300 text-slate-900'
                    : 'bg-slate-900 border-emerald-500/35 text-slate-100'
                  : state === 'running'
                  ? isLight
                    ? 'bg-indigo-50/70 border-indigo-300 text-indigo-950'
                    : 'bg-indigo-950/35 border-indigo-500/40 text-indigo-100'
                  : isLight
                  ? 'bg-white/70 border-slate-200 text-slate-500'
                  : 'bg-slate-900/50 border-white/10 text-slate-400'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                {state === 'done' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : state === 'running' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500 shrink-0" />
                ) : (
                  <Clock className="w-3.5 h-3.5 opacity-55 shrink-0" />
                )}
                <span className="truncate font-semibold">{shortTitle}</span>
              </span>
              <span
                className={`font-mono tabular-nums shrink-0 font-bold ${
                  completed
                    ? completed.issues.length > 0
                      ? isLight
                        ? 'text-amber-700'
                        : 'text-amber-300'
                      : isLight
                      ? 'text-emerald-700'
                      : 'text-emerald-400'
                    : ''
                }`}
              >
                {completed
                  ? `${completed.healthyCount}/${completed.totalChecks}${completed.issues.length > 0 ? ` · ${completed.issues.length}!` : ''}`
                  : state === 'running'
                  ? domId === 'integrity_disk' && currentDepth === 'deep'
                    ? isSkipHeavy
                      ? isKo
                        ? '고속 점검 중'
                        : 'Fast scan'
                      : isKo
                      ? 'DISM·WMI 점검'
                      : 'DISM/WMI'
                    : isKo
                    ? '점검 중'
                    : 'Running'
                  : domId === 'integrity_disk' && isSkipHeavy
                  ? isKo
                    ? '대기(제외)'
                    : 'Queued(skip)'
                  : isKo
                  ? '대기'
                  : 'Queued'}
              </span>
            </div>
          );
        })}
      </div>

      {/* Real-Time Streaming Telemetry & Live Error Feed */}
      <div
        data-testid="scan-live-metrics-strip"
        className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${
          isLight ? 'border-slate-200 text-slate-700' : 'border-white/10 text-slate-300'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            {isKo ? `완료 항목 ${liveTotalChecks}` : `Probes ${liveTotalChecks}`}
          </span>
          <span aria-hidden="true" className={mutedText}>·</span>
          <span className={isLight ? 'text-emerald-700 font-semibold' : 'text-emerald-400 font-semibold'}>
            {isKo ? `정상 ${livePassedChecks}` : `Passed ${livePassedChecks}`}
          </span>
          <span aria-hidden="true" className={mutedText}>·</span>
          <span
            className={
              liveAbnormalChecks > 0
                ? isLight
                  ? 'text-amber-700 font-semibold'
                  : 'text-amber-300 font-semibold'
                : mutedText
            }
          >
            {isKo ? `이상/경고 ${liveAbnormalChecks}` : `Alerts ${liveAbnormalChecks}`}
          </span>
          <span aria-hidden="true" className={mutedText}>·</span>
          <span
            className={
              liveIssues.length > 0
                ? isLight
                  ? 'text-rose-700 font-bold'
                  : 'text-rose-400 font-bold'
                : mutedText
            }
          >
            {isKo ? `발견 오류 ${liveIssues.length}건` : `Issues ${liveIssues.length}`}
            {liveCriticalCount > 0
              ? isKo
                ? ` (심각 ${liveCriticalCount})`
                : ` (${liveCriticalCount} critical)`
              : ''}
          </span>
        </div>
        <span className={`text-[10.5px] ${mutedText}`}>
          {isKo
            ? `영역 ${streamingDomains.length}/${orderedTargets.length} 완료`
            : `${streamingDomains.length}/${orderedTargets.length} domains completed`}
        </span>
      </div>

      {streamingDomains.length > 0 && (
        <div
          data-testid="live-diagnostic-findings-feed"
          className={`rounded-lg border overflow-hidden ${
            isLight ? 'bg-white border-slate-200' : 'bg-slate-900/70 border-white/10'
          }`}
        >
          <div
            className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[11px] font-semibold ${
              isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-950/60 border-white/10 text-slate-200'
            }`}
          >
            <span>
              {isKo ? '실시간 감지 오류 및 프로브 피드' : 'Real-Time Findings & Error Stream'}
            </span>
            <span className={`font-mono tabular-nums text-[10.5px] ${mutedText}`}>
              {liveIssues.length > 0
                ? isKo
                  ? `${liveIssues.length}건 표시`
                  : `${liveIssues.length} item(s)`
                : liveFailedProbes.length > 0
                ? isKo
                  ? `실패 프로브 ${liveFailedProbes.length}건`
                  : `${liveFailedProbes.length} failed probe(s)`
                : isKo
                ? '현재까지 오류 없음'
                : 'No errors so far'}
            </span>
          </div>

          {liveIssues.length === 0 && liveFailedProbes.length === 0 ? (
            <div className={`px-3 py-2 text-[11px] flex items-center gap-2 ${mutedText}`}>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>
                {isKo
                  ? '완료된 영역에서 아직 이상 오류가 감지되지 않았습니다. 남은 영역 스캔이 계속 진행됩니다.'
                  : 'Completed domains passed without active errors so far; remaining domains are scanning.'}
              </span>
            </div>
          ) : (
            <div className={`max-h-44 overflow-y-auto custom-scrollbar divide-y ${isLight ? 'divide-slate-100' : 'divide-white/5'}`}>
              {liveIssues.map((iss) => {
                const meta = SCAN_DOMAINS_META.find((m) => m.id === iss.domain);
                const domTitle = meta
                  ? isKo
                    ? meta.titleKo.split('·')[0].trim()
                    : meta.titleEn.split(',')[0].trim()
                  : iss.domain;
                const isCrit = iss.severity === 'critical';
                const isWarn = iss.severity === 'warning';
                return (
                  <div key={`${iss.domain}-${iss.id}`} className="px-3 py-2 text-[11px] space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 min-w-0 font-semibold">
                        {isCrit ? (
                          <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        ) : (
                          <AlertTriangle
                            className={`w-3.5 h-3.5 shrink-0 ${isWarn ? 'text-amber-500' : 'text-sky-500'}`}
                          />
                        )}
                        <span
                          className={`font-mono text-[10px] font-bold shrink-0 ${
                            isCrit
                              ? isLight
                                ? 'text-rose-700'
                                : 'text-rose-400'
                              : isWarn
                              ? isLight
                                ? 'text-amber-700'
                                : 'text-amber-300'
                              : isLight
                              ? 'text-sky-700'
                              : 'text-sky-300'
                          }`}
                        >
                          {iss.severity.toUpperCase()}
                        </span>
                        <span className="truncate">{isKo ? iss.titleKo : iss.titleEn}</span>
                      </span>
                      <span className={`font-mono text-[10px] shrink-0 ${mutedText}`}>
                        {domTitle} · {iss.recommendedFixKey}
                      </span>
                    </div>
                    <p className={`text-[10.5px] truncate pl-5 ${mutedText}`}>
                      {isKo ? iss.evidenceKo : iss.evidenceEn}
                    </p>
                  </div>
                );
              })}

              {liveIssues.length === 0 &&
                liveFailedProbes.map(({ domain, domainTitle, check }) => (
                  <div key={`${domain}-${check.id}`} className="px-3 py-2 text-[11px] space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 min-w-0 font-semibold">
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span className={`font-mono text-[10px] font-bold shrink-0 ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
                          FAILED
                        </span>
                        <span className="truncate">{isKo ? check.labelKo : check.labelEn}</span>
                      </span>
                      <span className={`font-mono text-[10px] shrink-0 ${mutedText}`}>{domainTitle}</span>
                    </div>
                    <p className={`text-[10.5px] truncate pl-5 ${mutedText}`}>
                      {isKo ? check.measuredKo : check.measuredEn}
                    </p>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
