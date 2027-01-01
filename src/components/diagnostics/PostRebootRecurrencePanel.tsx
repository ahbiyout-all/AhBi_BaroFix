import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  History,
  Play,
  ShieldAlert,
  Unlock
} from 'lucide-react';
import type { PostRebootRecurrenceEntry } from '@/services/remediationBaselineService';
import { pickNextUntriedAlternativeFixKey } from '@/services/remediationBaselineService';
import {
  diagnoseFixFailure,
  getAlternativeFixPlan,
  getFixExecutionFailure,
  getFixFailureVerdictMeta
} from '@/services/fixFailureDiagnosisService';
import {
  buildPostRebootRecurrenceReportText,
  type PostRebootRecurrenceReportAuditInput
} from '@/services/repairComparisonSummary';
import { SCAN_DOMAINS_META } from '@/services/windowsAutoScanner';
import { HELP_DATA, HELP_DATA_EN } from '@/constants/helpData';

interface PostRebootRecurrencePanelProps {
  isLight: boolean;
  isKo: boolean;
  recurrences: PostRebootRecurrenceEntry[];
  audits?: PostRebootRecurrenceReportAuditInput[];
  targetDrive?: string;
  osSummary?: string;
  isBusy?: boolean;
  onUnlockEntry: (issueId: string) => void | Promise<void>;
  onUnlockAll: () => void | Promise<void>;
  onApplyAlternative?: (fixKey: string, issueId?: string) => void;
}

const formatShortDateTime = (iso: string): string => {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString([], {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const PostRebootRecurrencePanel: React.FC<PostRebootRecurrencePanelProps> = ({
  isLight,
  isKo,
  recurrences,
  audits = [],
  targetDrive,
  osSummary,
  isBusy = false,
  onUnlockEntry,
  onUnlockAll,
  onApplyAlternative
}) => {
  const [expanded, setExpanded] = useState<boolean>(true);
  const [copyFeedback, setCopyFeedback] = useState<{
    mode: 'customer' | 'engineer';
    ok: boolean;
    message: string;
  } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (recurrences.length === 0) return null;

  const helpMap = isKo ? HELP_DATA : HELP_DATA_EN;
  const resolveFixLabel = (fixKey: string): string =>
    helpMap[fixKey]?.title || HELP_DATA[fixKey]?.title || fixKey;

  const handleCopyReport = async (mode: 'customer' | 'engineer') => {
    const text = buildPostRebootRecurrenceReportText({
      mode,
      isKo,
      recurrences,
      audits,
      osSummary,
      targetDrive
    });
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    setCopyFeedback({
      mode,
      ok,
      message: ok
        ? mode === 'customer'
          ? isKo
            ? '고객용 재발 안내 요약을 클립보드에 복사했습니다.'
            : 'Copied customer recurrence summary to clipboard.'
          : isKo
          ? '엔지니어용 재발 기술 리포트를 클립보드에 복사했습니다.'
          : 'Copied engineer recurrence report to clipboard.'
        : isKo
        ? '클립보드 복사에 실패했습니다. 브라우저/앱 권한을 확인해 주세요.'
        : 'Copy failed. Check clipboard permissions.'
    });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopyFeedback(null), 2600);
  };

  return (
    <div
      data-testid="post-reboot-recurrence-panel"
      className={`rounded-xl border p-3.5 space-y-3 ${
        isLight
          ? 'bg-rose-50/75 border-rose-200 text-rose-950'
          : 'bg-rose-950/25 border-rose-500/35 text-rose-100'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-2 text-left cursor-pointer min-w-0"
        >
          <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
          <span className="text-xs font-bold">
            {isKo
              ? `재부팅 후 재발 차단 누적 이력 (${recurrences.length}건)`
              : `Post-Reboot Recurrence Lock History (${recurrences.length})`}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
              isLight ? 'bg-rose-100 text-rose-800' : 'bg-rose-500/20 text-rose-200'
            }`}
          >
            <History className="w-3 h-3 inline mr-0.5 -mt-0.5" />
            {isKo ? '자동 재실행 잠금' : 'Loop Guard'}
          </span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5 opacity-70" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          )}
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="recurrence-copy-customer-btn"
            onClick={() => void handleCopyReport('customer')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
              isLight
                ? 'bg-white border-rose-300 text-rose-900 hover:bg-rose-100/70'
                : 'bg-white/5 border-rose-400/35 text-rose-100 hover:bg-white/10'
            }`}
          >
            {copyFeedback?.ok && copyFeedback.mode === 'customer' ? (
              <Check className="w-3 h-3 text-emerald-500" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>{isKo ? '고객용 요약 복사' : 'Copy Customer Summary'}</span>
          </button>

          <button
            type="button"
            data-testid="recurrence-copy-engineer-btn"
            onClick={() => void handleCopyReport('engineer')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
              isLight
                ? 'bg-white border-indigo-300 text-indigo-900 hover:bg-indigo-50'
                : 'bg-indigo-500/15 border-indigo-400/35 text-indigo-200 hover:bg-indigo-500/25'
            }`}
          >
            {copyFeedback?.ok && copyFeedback.mode === 'engineer' ? (
              <Check className="w-3 h-3 text-emerald-500" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>{isKo ? '엔지니어 분석 복사' : 'Copy Engineer Report'}</span>
          </button>

          <button
            type="button"
            data-testid="recurrence-unlock-all-btn"
            disabled={isBusy}
            onClick={() => void onUnlockAll()}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-50 ${
              isLight
                ? 'bg-amber-600 border-amber-700 text-white hover:bg-amber-500'
                : 'bg-amber-500/25 border-amber-400/45 text-amber-100 hover:bg-amber-500/35'
            }`}
          >
            <Unlock className="w-3 h-3" />
            <span>{isKo ? '전체 차단 해제' : 'Unlock All'}</span>
          </button>
        </div>
      </div>

      {copyFeedback && (
        <div
          role="status"
          data-testid="recurrence-copy-feedback"
          className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
            copyFeedback.ok
              ? isLight
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
              : isLight
              ? 'bg-rose-100 border-rose-300 text-rose-900'
              : 'bg-rose-500/25 border-rose-400/40 text-rose-100'
          }`}
        >
          {copyFeedback.message}
        </div>
      )}

      {expanded && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          {recurrences.map((entry) => {
            const domainMeta = SCAN_DOMAINS_META.find((d) => d.id === entry.domain);
            const lastRec = getFixExecutionFailure(entry.fixKey);
            const diagnosis = diagnoseFixFailure({
              fixKey: entry.fixKey,
              outcome: 'still_detected',
              error: lastRec?.error,
              output: lastRec?.output,
              exitCode: lastRec?.exitCode,
              commandText: lastRec?.commandText,
              shell: lastRec?.shell,
              isAdmin: lastRec?.isAdmin,
              isWinPE: lastRec?.isWinPE,
              isOfflineTarget: lastRec?.isOfflineTarget,
              targetDrive: lastRec?.targetDrive || targetDrive,
              attemptCount: Math.max(lastRec?.attemptCount || 0, entry.count + 1)
            });
            const verdictMeta = getFixFailureVerdictMeta(diagnosis.verdict);
            const altCandidates = getAlternativeFixPlan(entry.fixKey);
            const nextAltKey = pickNextUntriedAlternativeFixKey(
              diagnosis.recommendedNextFixKey,
              altCandidates.map((c) => c.fixKey),
              entry.triedFixKeys
            );
            const altStep = nextAltKey ? altCandidates.find((c) => c.fixKey === nextAltKey) || null : null;
            const entryTitle = isKo
              ? entry.titleKo || resolveFixLabel(entry.fixKey)
              : entry.titleEn || resolveFixLabel(entry.fixKey);

            return (
              <div
                key={entry.issueId}
                data-testid={`recurrence-entry-${entry.issueId}`}
                className={`p-2.5 rounded-lg border text-xs space-y-1.5 ${
                  isLight ? 'bg-white border-rose-200 text-slate-900' : 'bg-slate-950/60 border-rose-500/30 text-slate-100'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold truncate">{entryTitle}</div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                      <span className="px-1.5 py-0.5 rounded font-bold bg-rose-500/15 border border-rose-500/35 text-rose-600 dark:text-rose-300">
                        {isKo ? `재발 ${entry.count}회` : `Recurred ×${entry.count}`}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border ${isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-white/5 border-white/10 text-slate-300'}`}>
                        {isKo ? domainMeta?.titleKo || entry.domain : domainMeta?.titleEn || entry.domain}
                      </span>
                      <span className="px-1.5 py-0.5 rounded font-semibold border border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                        {isKo ? verdictMeta.labelKo : verdictMeta.labelEn}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid={`recurrence-unlock-btn-${entry.issueId}`}
                    disabled={isBusy}
                    onClick={() => void onUnlockEntry(entry.issueId)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-bold shrink-0 cursor-pointer disabled:opacity-50 ${
                      isLight
                        ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                        : 'bg-amber-500/20 border-amber-400/40 text-amber-200 hover:bg-amber-500/30'
                    }`}
                  >
                    <Unlock className="w-3 h-3" />
                    <span>{isKo ? '루프 차단 해제' : 'Unlock Loop'}</span>
                  </button>
                </div>

                <div className={`text-[10px] font-mono tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {isKo ? '최초' : 'First'}: {formatShortDateTime(entry.firstOccurredAt)} ·{' '}
                  {isKo ? '최근' : 'Last'}: {formatShortDateTime(entry.lastOccurredAt)} · ID: {entry.issueId}
                </div>

                <div className="flex flex-wrap items-center gap-1 text-[10px]">
                  <span className="font-semibold opacity-80">
                    {isKo ? '시도 이력:' : 'Tried:'}
                  </span>
                  {entry.triedFixKeys.map((fk) => (
                    <span
                      key={fk}
                      className={`px-1.5 py-0.5 rounded font-mono ${
                        isLight ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {resolveFixLabel(fk)} ({fk})
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span className={`text-[11px] font-medium ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    {isKo ? diagnosis.nextActionKo : diagnosis.nextActionEn}
                  </span>
                  {altStep && onApplyAlternative && (
                    <button
                      type="button"
                      data-testid={`recurrence-alt-btn-${entry.issueId}`}
                      disabled={isBusy}
                      onClick={() => onApplyAlternative(altStep.fixKey, entry.issueId)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Play className="w-3 h-3" />
                      <span>{isKo ? `대안 실행: ${altStep.labelKo}` : `Run: ${altStep.labelEn}`}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
