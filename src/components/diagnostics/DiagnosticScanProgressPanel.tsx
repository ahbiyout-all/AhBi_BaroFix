import React from 'react';
import { CheckCircle2, Clock, Loader2 } from 'lucide-react';
import {
  SCAN_DOMAINS_META,
  type DomainScanResult,
  type ScanDomainId,
  type ScanProgressPayload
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
    return (
      <div
        role="status"
        aria-live="polite"
        className={`p-4 rounded-xl border space-y-2.5 ${
          isLight
            ? 'bg-indigo-50/70 border-indigo-300 text-indigo-950'
            : 'bg-indigo-950/35 border-indigo-500/35 text-indigo-100'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-2 min-w-0">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0" />
            <span className="truncate">
              {isKo ? `해결 적용 중: ${applyProgress.currentTitle}` : `Applying fix: ${applyProgress.currentTitle}`}
            </span>
          </span>
          <span className="font-mono tabular-nums shrink-0">
            {applyProgress.currentIndex}/{applyProgress.totalCount}
          </span>
        </div>
        <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-indigo-200' : 'bg-white/10'}`}>
          <div
            className="h-full bg-indigo-500 transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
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

  return (
    <div
      role="status"
      aria-live="polite"
      className={`p-4 rounded-xl border space-y-3 ${
        isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
      }`}
    >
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
          <span className="font-bold">
            {scanProgress.percent}% ({scanProgress.completedCount}/{scanProgress.totalCount})
          </span>
        </div>
      </div>

      <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
        <div
          className="h-full bg-emerald-500 transition-all duration-150"
          style={{ width: `${Math.max(8, scanProgress.percent)}%` }}
        />
      </div>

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
                  ? isKo
                    ? '점검 중'
                    : 'Running'
                  : isKo
                  ? '대기'
                  : 'Queued'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
