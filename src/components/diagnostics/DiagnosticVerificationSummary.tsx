import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Check, CheckCircle2, Clock, Copy, FileClock, Play, Shield, Unlock } from 'lucide-react';
import type { ScanDomainId } from '@/services/windowsAutoScanner';
import {
  pickNextUntriedAlternativeFixKey,
  type PostRebootRecurrenceEntry,
  type VerificationAuditOutcome
} from '@/services/remediationBaselineService';
import {
  diagnoseFixFailure,
  getAlternativeFixPlan,
  getFixExecutionFailure,
  getFixFailureVerdictMeta
} from '@/services/fixFailureDiagnosisService';
import { buildPostRebootRecurrenceReportText } from '@/services/repairComparisonSummary';
import { systemApi } from '@/services/systemApi';

export interface VerificationFixAuditItem {
  id: string;
  fixKey: string;
  titleKo: string;
  titleEn: string;
  domain: ScanDomainId;
  outcome: VerificationAuditOutcome;
  historicalExcludedCount: number;
  detailKo: string;
  detailEn: string;
  persistedAfterReboot?: boolean;
  recurrenceCount?: number;
  triedFixKeys?: string[];
}

export interface DiagnosticVerifySummaryData {
  beforeCount: number;
  afterCount: number;
  beforeScore: number;
  afterScore: number;
  appliedCount: number;
  failedCount: number;
  resolvedCount: number;
  historicalExcludedCount: number;
  baselineReconciledCount?: number;
  baselineCutoffIso?: string;
  isPostReboot?: boolean;
  escalatedToAdvanced?: boolean;
  itemAudits: VerificationFixAuditItem[];
}

interface DiagnosticVerificationSummaryProps {
  isLight: boolean;
  isKo: boolean;
  verifySummary: DiagnosticVerifySummaryData;
  recurrences?: PostRebootRecurrenceEntry[];
  targetDrive?: string;
  osSummary?: string;
  onApplyAlternative?: (fixKey: string) => void;
  onApplyAlternativeForAudit?: (fixKey: string, issueId: string) => void;
  onUnlockRecurrence?: (issueId: string) => void;
  onRestartAsAdmin?: () => void;
  onOpenAdvancedAnalysis?: () => void;
}

export const DiagnosticVerificationSummary: React.FC<DiagnosticVerificationSummaryProps> = ({
  isLight,
  isKo,
  verifySummary,
  recurrences,
  targetDrive,
  osSummary,
  onApplyAlternative,
  onApplyAlternativeForAudit,
  onUnlockRecurrence,
  onRestartAsAdmin,
  onOpenAdvancedAnalysis
}) => {
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{ mode: 'customer' | 'engineer'; ok: boolean; text: string } | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);
  const resolvedAuditCount = verifySummary.itemAudits.filter((a) => a.outcome === 'resolved').length;
  const rebootPendingCount = verifySummary.itemAudits.filter((a) => a.outcome === 'pending_reboot').length;
  const historicalLogCount = verifySummary.itemAudits.filter((a) => a.outcome === 'historical_log_only').length;
  const stillDetectedCount = verifySummary.itemAudits.filter((a) => a.outcome === 'still_detected').length;
  const persistedAfterRebootCount = verifySummary.itemAudits.filter(
    (a) => a.outcome === 'still_detected' && (a.persistedAfterReboot || verifySummary.isPostReboot)
  ).length;
  const failedAuditCount = verifySummary.itemAudits.filter((a) => a.outcome === 'failed').length;
  const allClean =
    verifySummary.afterCount === 0 &&
    verifySummary.itemAudits.every((a) => a.outcome === 'resolved');
  const scoreDelta = verifySummary.afterScore - verifySummary.beforeScore;

  const handleElevateClick = async () => {
    if (onRestartAsAdmin) {
      onRestartAsAdmin();
      return;
    }
    try {
      await systemApi.restartAsAdmin();
      setAdminNotice(
        isKo
          ? '관리자 권한 재실행을 요청했습니다. UAC 창을 허용해 주세요.'
          : 'Requested Administrator restart. Approve the UAC prompt.'
      );
    } catch {
      setAdminNotice(
        isKo
          ? '현재 환경에서 자동 승격이 불가합니다. 앱을 관리자 권한으로 실행해 주세요.'
          : 'Auto-elevation unavailable. Please run the app as Administrator.'
      );
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`p-4 rounded-xl border space-y-3 ${
        allClean
          ? isLight
            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
            : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-100'
          : isLight
          ? 'bg-amber-50 border-amber-300 text-amber-950'
          : 'bg-amber-950/40 border-amber-500/40 text-amber-100'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {allClean ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 min-w-0">
            <div className="text-sm font-bold">
              {verifySummary.isPostReboot
                ? isKo
                  ? '재부팅 후 작업 결과 및 해결 여부 확인 리포트'
                  : 'Post-Reboot Verification & Resolution Audit'
                : isKo
                ? '적용 및 자동 재검증 결과 리포트'
                : 'Auto-Fix & Verification Rescan Summary'}
            </div>
            <p className="text-xs font-mono tabular-nums">
              {isKo
                ? `오류: ${verifySummary.beforeCount}건 → ${verifySummary.afterCount}건 (${verifySummary.resolvedCount}건 해소) · 건강도: ${verifySummary.beforeScore}/100 → ${verifySummary.afterScore}/100 (${scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta}점) · 성공 ${verifySummary.appliedCount}건${verifySummary.failedCount > 0 ? `, 실패 ${verifySummary.failedCount}건` : ''}`
                : `Issues: ${verifySummary.beforeCount} → ${verifySummary.afterCount} (${verifySummary.resolvedCount} resolved) · Health: ${verifySummary.beforeScore} → ${verifySummary.afterScore} · Applied ${verifySummary.appliedCount}${verifySummary.failedCount > 0 ? `, Failed ${verifySummary.failedCount}` : ''}`}
            </p>
            {(verifySummary.historicalExcludedCount > 0 ||
              (verifySummary.baselineReconciledCount || 0) > 0 ||
              verifySummary.baselineCutoffIso) && (
              <p
                data-testid="verify-baseline-protection-note"
                className={`text-[11px] font-medium ${isLight ? 'text-sky-800' : 'text-sky-300'}`}
              >
                {verifySummary.historicalExcludedCount > 0
                  ? isKo
                    ? `과거 이벤트/로그 오진 방지 적용: 수정 적용 시각 이전 기록 ${verifySummary.historicalExcludedCount}건을 제외하고 최신 상태만 판정했습니다.`
                    : `False-positive protection: excluded ${verifySummary.historicalExcludedCount} pre-fix historical record(s); evaluated post-fix state only.`
                  : verifySummary.baselineCutoffIso
                  ? isKo
                    ? `과거 이벤트 오진 방지 기준선 적용됨 (${new Date(verifySummary.baselineCutoffIso).toLocaleString()} 이후 발생분만 점검)`
                    : `Baseline cutoff applied (evaluating events after ${new Date(verifySummary.baselineCutoffIso).toLocaleString()})`
                  : ''}
                {(verifySummary.baselineReconciledCount || 0) > 0
                  ? isKo
                    ? `${verifySummary.historicalExcludedCount > 0 || verifySummary.baselineCutoffIso ? ' · ' : ''}레지스트리·파일 상태 캐시 대조로 중복 ${verifySummary.baselineReconciledCount}건 제외됨`
                    : `${verifySummary.historicalExcludedCount > 0 || verifySummary.baselineCutoffIso ? ' · ' : ''}${verifySummary.baselineReconciledCount} duplicate(s) reconciled via registry/filesystem state cache`
                  : ''}
              </p>
            )}
            {adminNotice && (
              <p className="text-[11px] font-semibold">{adminNotice}</p>
            )}
            {(persistedAfterRebootCount > 0 || verifySummary.escalatedToAdvanced) && (
              <div
                data-testid="verify-post-reboot-recurrence-note"
                className={`p-2.5 rounded-lg border space-y-2 text-[11px] ${
                  isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-rose-950/35 border-rose-500/35 text-rose-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="font-bold flex flex-wrap items-center gap-1.5">
                      <span data-testid="verify-advanced-mode-badge" className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">
                        {isKo ? '고급 진단 분석 모드 전환됨' : 'Advanced Analysis Mode'}
                      </span>
                      <span>
                        {isKo
                          ? `재부팅 후 동일 오류 재발 ${persistedAfterRebootCount}건 감지 (무한 루프 차단)`
                          : `${persistedAfterRebootCount} issue(s) recurred after reboot (loop blocked)`}
                      </span>
                    </div>
                    <p className="font-medium leading-snug opacity-90">
                      {isKo
                        ? '동일 명령 반복·재부팅 루프를 막기 위해 자동 선택에서 제외하고 전문가 모드·정밀 스캔·상세 근거 화면으로 전환했습니다. 아래 미시도 대안 복구를 실행하거나 상세 로그를 분석하세요.'
                        : 'Excluded from auto-selection to break reboot loops and switched to Expert Mode, Deep Scan, and Detailed Evidence view. Try an untried alternative below or inspect raw logs.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid="verify-copy-customer-btn"
                      onClick={async () => {
                        const txt = buildPostRebootRecurrenceReportText({
                          mode: 'customer',
                          isKo,
                          recurrences: recurrences || [],
                          audits: verifySummary.itemAudits,
                          osSummary,
                          targetDrive
                        });
                        let ok = false;
                        try {
                          if (navigator.clipboard?.writeText) {
                            await navigator.clipboard.writeText(txt);
                            ok = true;
                          }
                        } catch {
                          ok = false;
                        }
                        if (!ok && typeof document !== 'undefined') {
                          try {
                            const ta = document.createElement('textarea');
                            ta.value = txt;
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
                          mode: 'customer',
                          ok,
                          text: ok
                            ? isKo
                              ? '고객용 재발 안내 요약을 복사했습니다.'
                              : 'Customer recurrence summary copied.'
                            : isKo
                            ? '클립보드 복사에 실패했습니다.'
                            : 'Copy failed.'
                        });
                        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
                        copyTimerRef.current = setTimeout(() => setCopyFeedback(null), 2400);
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[10px] font-bold whitespace-nowrap cursor-pointer ${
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
                      <span>{isKo ? '고객용 요약 복사' : 'Customer Summary'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="verify-copy-engineer-btn"
                      onClick={async () => {
                        const txt = buildPostRebootRecurrenceReportText({
                          mode: 'engineer',
                          isKo,
                          recurrences: recurrences || [],
                          audits: verifySummary.itemAudits,
                          osSummary,
                          targetDrive
                        });
                        let ok = false;
                        try {
                          if (navigator.clipboard?.writeText) {
                            await navigator.clipboard.writeText(txt);
                            ok = true;
                          }
                        } catch {
                          ok = false;
                        }
                        if (!ok && typeof document !== 'undefined') {
                          try {
                            const ta = document.createElement('textarea');
                            ta.value = txt;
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
                          mode: 'engineer',
                          ok,
                          text: ok
                            ? isKo
                              ? '엔지니어용 재발 분석 리포트를 복사했습니다.'
                              : 'Engineer recurrence report copied.'
                            : isKo
                            ? '클립보드 복사에 실패했습니다.'
                            : 'Copy failed.'
                        });
                        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
                        copyTimerRef.current = setTimeout(() => setCopyFeedback(null), 2400);
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[10px] font-bold whitespace-nowrap cursor-pointer ${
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
                      <span>{isKo ? '엔지니어 분석 복사' : 'Engineer Report'}</span>
                    </button>
                    {onOpenAdvancedAnalysis && (
                      <button
                        type="button"
                        data-testid="verify-open-advanced-btn"
                        onClick={onOpenAdvancedAnalysis}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold whitespace-nowrap cursor-pointer"
                      >
                        {isKo ? '상세 근거 분석 보기' : 'Open Deep Analysis'}
                      </button>
                    )}
                  </div>
                </div>
                {copyFeedback && (
                  <p className="text-[10px] font-semibold opacity-95">{copyFeedback.text}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {verifySummary.itemAudits.length > 0 && (
        <div
          className={`pt-2.5 border-t space-y-1.5 ${
            isLight ? 'border-black/10' : 'border-white/10'
          }`}
        >
          <div
            data-testid="verify-audit-breakdown"
            className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-bold opacity-85 font-mono tabular-nums"
          >
            <span>
              {isKo
                ? `항목별 검증 (${resolvedAuditCount}/${verifySummary.itemAudits.length}건 해결)`
                : `Per-Item Audit (${resolvedAuditCount}/${verifySummary.itemAudits.length} Resolved)`}
            </span>
            {rebootPendingCount > 0 && (
              <span className={isLight ? 'text-sky-700' : 'text-sky-300'}>
                {isKo ? `재부팅 대기 ${rebootPendingCount}` : `Reboot Pending ${rebootPendingCount}`}
              </span>
            )}
            {historicalLogCount > 0 && (
              <span className={isLight ? 'text-cyan-700' : 'text-cyan-300'}>
                {isKo ? `과거 로그 잔존 ${historicalLogCount}` : `Historical Log ${historicalLogCount}`}
              </span>
            )}
            {stillDetectedCount > 0 && (
              <span className={isLight ? 'text-amber-700' : 'text-amber-300'}>
                {isKo ? `실제 미해결 ${stillDetectedCount}` : `Still Detected ${stillDetectedCount}`}
              </span>
            )}
            {failedAuditCount > 0 && (
              <span className={isLight ? 'text-rose-700' : 'text-rose-300'}>
                {isKo ? `적용 실패 ${failedAuditCount}` : `Failed ${failedAuditCount}`}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {verifySummary.itemAudits.map((audit) => {
              const isResolved = audit.outcome === 'resolved';
              const isRebootPending = audit.outcome === 'pending_reboot';
              const isHistoricalLog = audit.outcome === 'historical_log_only';
              const isFailed = audit.outcome === 'failed';
              const isPostRebootRecurrence =
                audit.outcome === 'still_detected' &&
                Boolean(audit.persistedAfterReboot || verifySummary.isPostReboot);
              const needsDiagnosis = isFailed || audit.outcome === 'still_detected';
              const diagnosis = needsDiagnosis
                ? (() => {
                    const lastRec = getFixExecutionFailure(audit.fixKey);
                    const effectiveAttemptCount = isPostRebootRecurrence
                      ? Math.max(lastRec?.attemptCount || 0, (audit.recurrenceCount || 1) + 1)
                      : lastRec?.attemptCount;
                    return diagnoseFixFailure({
                      fixKey: audit.fixKey,
                      outcome: isFailed ? 'failed' : 'still_detected',
                      error: lastRec?.error,
                      output: lastRec?.output,
                      exitCode: lastRec?.exitCode,
                      commandText: lastRec?.commandText,
                      shell: lastRec?.shell,
                      isAdmin: lastRec?.isAdmin,
                      isWinPE: lastRec?.isWinPE,
                      isOfflineTarget: lastRec?.isOfflineTarget,
                      targetDrive: lastRec?.targetDrive,
                      attemptCount: effectiveAttemptCount
                    });
                  })()
                : null;
              const verdictMeta = diagnosis ? getFixFailureVerdictMeta(diagnosis.verdict) : null;
              const liveRecurrence = recurrences?.find((r) => r.issueId === audit.id);
              const isStillLockedInBaseline = recurrences === undefined ? true : Boolean(liveRecurrence);
              const liveTriedKeys = Array.from(
                new Set([...(audit.triedFixKeys || []), ...(liveRecurrence?.triedFixKeys || [])])
              );
              const altCandidates = needsDiagnosis ? getAlternativeFixPlan(audit.fixKey) : [];
              const nextAltKey = diagnosis
                ? pickNextUntriedAlternativeFixKey(
                    diagnosis.recommendedNextFixKey,
                    altCandidates.map((s) => s.fixKey),
                    liveTriedKeys
                  )
                : null;
              const altStep = nextAltKey
                ? altCandidates.find((s) => s.fixKey === nextAltKey) || null
                : null;
              const allAlternativesTried =
                isPostRebootRecurrence &&
                altCandidates.length > 0 &&
                !altStep;
              return (
                <div
                  key={`${audit.id}-${audit.fixKey}`}
                  data-testid={`verify-item-outcome-${audit.outcome}`}
                  className={`p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                    isResolved
                      ? isLight
                        ? 'bg-white/85 border-emerald-200 text-slate-900'
                        : 'bg-slate-950/60 border-emerald-500/30 text-slate-100'
                      : isRebootPending
                      ? isLight
                        ? 'bg-sky-50/80 border-sky-200 text-sky-950'
                        : 'bg-sky-950/35 border-sky-500/35 text-sky-100'
                      : isHistoricalLog
                      ? isLight
                        ? 'bg-cyan-50/70 border-cyan-200 text-cyan-950'
                        : 'bg-cyan-950/30 border-cyan-500/30 text-cyan-100'
                      : isFailed
                      ? isLight
                        ? 'bg-rose-50 border-rose-200 text-rose-950'
                        : 'bg-rose-950/35 border-rose-500/35 text-rose-100'
                      : isLight
                      ? 'bg-white/85 border-amber-200 text-amber-950'
                      : 'bg-slate-950/60 border-amber-500/30 text-amber-100'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {isResolved ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    ) : isRebootPending ? (
                      <Clock className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                    ) : isHistoricalLog ? (
                      <FileClock className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                    ) : isFailed ? (
                      <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="font-bold truncate">
                        {isKo ? audit.titleKo : audit.titleEn}
                      </div>
                      <div className={`text-[11px] leading-snug ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        {isKo ? audit.detailKo : audit.detailEn}
                      </div>
                      {diagnosis && verdictMeta && (
                        <div className="space-y-1.5 pt-0.5">
                          <div className="flex flex-wrap items-center gap-1 text-[10px]">
                            <span
                              data-testid="verify-item-diagnosis-badge"
                              className={`px-1.5 py-0.5 rounded font-bold border ${
                                verdictMeta.tone === 'rose'
                                  ? 'bg-rose-500/15 border-rose-500/35 text-rose-600 dark:text-rose-300'
                                  : verdictMeta.tone === 'amber'
                                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-700 dark:text-amber-300'
                                  : verdictMeta.tone === 'indigo'
                                  ? 'bg-indigo-500/15 border-indigo-500/35 text-indigo-700 dark:text-indigo-300'
                                  : 'bg-slate-500/15 border-slate-500/30 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {isKo ? verdictMeta.labelKo : verdictMeta.labelEn}
                            </span>
                            {isPostRebootRecurrence && (
                              <span
                                data-testid="verify-item-post-reboot-recurrence-badge"
                                className="px-1.5 py-0.5 rounded font-bold border bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-300"
                              >
                                {isKo
                                  ? `재부팅 후 재발 (${audit.recurrenceCount || 1}회)`
                                  : `Recurred #${audit.recurrenceCount || 1}`}
                              </span>
                            )}
                            {diagnosis.matchedCode && (
                              <span className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono font-semibold">
                                {diagnosis.matchedCode}
                              </span>
                            )}
                            <span className={`font-medium ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                              {isKo ? diagnosis.nextActionKo : diagnosis.nextActionEn}
                            </span>
                          </div>
                          {(diagnosis.elevationRecommended || (altStep && (onApplyAlternativeForAudit || onApplyAlternative)) || allAlternativesTried || (isPostRebootRecurrence && onUnlockRecurrence)) && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {diagnosis.elevationRecommended && (
                                <button
                                  type="button"
                                  data-testid="verify-item-elevate-btn"
                                  onClick={() => void handleElevateClick()}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  <Shield className="w-3 h-3" />
                                  <span>{isKo ? '관리자 권한 재실행' : 'Restart Admin'}</span>
                                </button>
                              )}
                              {altStep && (onApplyAlternativeForAudit || onApplyAlternative) && (
                                <button
                                  type="button"
                                  data-testid="verify-item-alt-btn"
                                  onClick={() =>
                                    onApplyAlternativeForAudit
                                      ? onApplyAlternativeForAudit(altStep.fixKey, audit.id)
                                      : onApplyAlternative?.(altStep.fixKey)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  <Play className="w-3 h-3" />
                                  <span>
                                    {isKo
                                      ? `대안 실행: ${altStep.labelKo}`
                                      : `Run: ${altStep.labelEn}`}
                                  </span>
                                </button>
                              )}
                              {isPostRebootRecurrence && onUnlockRecurrence && (
                                isStillLockedInBaseline ? (
                                  <button
                                    type="button"
                                    data-testid={`verify-item-unlock-btn-${audit.id}`}
                                    onClick={() => onUnlockRecurrence(audit.id)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                                      isLight
                                        ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                                        : 'bg-amber-500/20 border-amber-400/40 text-amber-200 hover:bg-amber-500/30'
                                    }`}
                                  >
                                    <Unlock className="w-3 h-3" />
                                    <span>{isKo ? '루프 차단 해제' : 'Unlock Loop'}</span>
                                  </button>
                                ) : (
                                  <span
                                    data-testid={`verify-item-unlocked-badge-${audit.id}`}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-bold whitespace-nowrap ${
                                      isLight
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                        : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                    }`}
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>{isKo ? '루프 차단 해제됨' : 'Loop Unlocked'}</span>
                                  </span>
                                )
                              )}
                              {allAlternativesTried && (
                                <span
                                  data-testid="verify-item-alternatives-exhausted"
                                  className={`text-[10px] font-semibold ${isLight ? 'text-rose-700' : 'text-rose-300'}`}
                                >
                                  {isKo
                                    ? '등록된 자동 대안 복구를 모두 시도했습니다. WinRE 오프라인 복구 또는 수동 점검을 권장합니다.'
                                    : 'All automatic alternatives have been tried. Try WinRE offline repair or manual inspection.'}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap shrink-0 ${
                      isResolved
                        ? isLight
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-emerald-500/20 text-emerald-300'
                        : isRebootPending
                        ? isLight
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-sky-500/20 text-sky-300'
                        : isHistoricalLog
                        ? isLight
                          ? 'bg-cyan-100 text-cyan-800'
                          : 'bg-cyan-500/20 text-cyan-300'
                        : isFailed
                        ? isLight
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-rose-500/20 text-rose-300'
                        : isLight
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {isResolved
                      ? isKo
                        ? '해결 확인'
                        : 'Resolved'
                      : isRebootPending
                      ? isKo
                        ? '재부팅 대기'
                        : 'Reboot Pending'
                      : isHistoricalLog
                      ? isKo
                        ? '과거 로그 잔존'
                        : 'Historical Log'
                      : isFailed
                      ? isKo
                        ? '적용 실패'
                        : 'Failed'
                      : isKo
                      ? '실제 미해결'
                      : 'Still Detected'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
