import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Play, Shield } from 'lucide-react';
import type { ScanDomainId } from '@/services/windowsAutoScanner';
import {
  diagnoseFixFailure,
  getAlternativeFixPlan,
  getFixExecutionFailure,
  getFixFailureVerdictMeta
} from '@/services/fixFailureDiagnosisService';
import { systemApi } from '@/services/systemApi';

export interface VerificationFixAuditItem {
  id: string;
  fixKey: string;
  titleKo: string;
  titleEn: string;
  domain: ScanDomainId;
  outcome: 'resolved' | 'still_detected' | 'failed';
  historicalExcludedCount: number;
  detailKo: string;
  detailEn: string;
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
  baselineCutoffIso?: string;
  isPostReboot?: boolean;
  itemAudits: VerificationFixAuditItem[];
}

interface DiagnosticVerificationSummaryProps {
  isLight: boolean;
  isKo: boolean;
  verifySummary: DiagnosticVerifySummaryData;
  onApplyAlternative?: (fixKey: string) => void;
  onRestartAsAdmin?: () => void;
}

export const DiagnosticVerificationSummary: React.FC<DiagnosticVerificationSummaryProps> = ({
  isLight,
  isKo,
  verifySummary,
  onApplyAlternative,
  onRestartAsAdmin
}) => {
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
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
            {(verifySummary.historicalExcludedCount > 0 || verifySummary.baselineCutoffIso) && (
              <p className={`text-[11px] font-medium ${isLight ? 'text-sky-800' : 'text-sky-300'}`}>
                {verifySummary.historicalExcludedCount > 0
                  ? isKo
                    ? `과거 이벤트 오진 방지 적용: 수정 적용 시각 이전의 기존 오류 로그 ${verifySummary.historicalExcludedCount}건을 제외하고 재부팅 이후 상태만 판정했습니다.`
                    : `False-positive protection: excluded ${verifySummary.historicalExcludedCount} pre-fix historical event(s); evaluated post-fix/post-reboot state only.`
                  : isKo
                  ? `과거 이벤트 오진 방지 기준선 적용됨 (${new Date(verifySummary.baselineCutoffIso!).toLocaleString()} 이후 발생분만 점검)`
                  : `Baseline cutoff applied (evaluating events after ${new Date(verifySummary.baselineCutoffIso!).toLocaleString()})`}
              </p>
            )}
            {adminNotice && (
              <p className="text-[11px] font-semibold">{adminNotice}</p>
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
          <div className="text-[11px] font-bold opacity-80">
            {isKo
              ? `항목별 해결 검증 내역 (${verifySummary.itemAudits.filter((a) => a.outcome === 'resolved').length}/${verifySummary.itemAudits.length}건 해결 확인)`
              : `Per-Item Resolution Audit (${verifySummary.itemAudits.filter((a) => a.outcome === 'resolved').length}/${verifySummary.itemAudits.length} Confirmed Resolved)`}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {verifySummary.itemAudits.map((audit) => {
              const isResolved = audit.outcome === 'resolved';
              const isFailed = audit.outcome === 'failed';
              const diagnosis = !isResolved
                ? (() => {
                    const lastRec = getFixExecutionFailure(audit.fixKey);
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
                      attemptCount: lastRec?.attemptCount
                    });
                  })()
                : null;
              const verdictMeta = diagnosis ? getFixFailureVerdictMeta(diagnosis.verdict) : null;
              const altStep = diagnosis?.recommendedNextFixKey
                ? getAlternativeFixPlan(audit.fixKey).find(
                    (s) => s.fixKey === diagnosis.recommendedNextFixKey
                  ) || null
                : null;
              return (
                <div
                  key={`${audit.id}-${audit.fixKey}`}
                  className={`p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                    isResolved
                      ? isLight
                        ? 'bg-white/85 border-emerald-200 text-slate-900'
                        : 'bg-slate-950/60 border-emerald-500/30 text-slate-100'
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
                            {diagnosis.matchedCode && (
                              <span className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono font-semibold">
                                {diagnosis.matchedCode}
                              </span>
                            )}
                            <span className={`font-medium ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                              {isKo ? diagnosis.nextActionKo : diagnosis.nextActionEn}
                            </span>
                          </div>
                          {(diagnosis.elevationRecommended || (altStep && onApplyAlternative)) && (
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
                              {altStep && onApplyAlternative && (
                                <button
                                  type="button"
                                  data-testid="verify-item-alt-btn"
                                  onClick={() => onApplyAlternative(altStep.fixKey)}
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
                      : isFailed
                      ? isKo
                        ? '적용 실패'
                        : 'Failed'
                      : isKo
                      ? '추가 점검 필요'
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
