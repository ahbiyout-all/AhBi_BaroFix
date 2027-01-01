import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRightCircle,
  Bug,
  Check,
  Copy,
  HelpCircle,
  Play,
  Shield,
  ShieldAlert
} from 'lucide-react';
import {
  FixFailureDiagnosis,
  getAlternativeFixPlan,
  getFixFailureVerdictMeta
} from '@/services/fixFailureDiagnosisService';
import { systemApi } from '@/services/systemApi';
import { copyTextWithFallback } from '@/utils/clipboard';

interface FixFailureDiagnosisCardProps {
  diagnosis: FixFailureDiagnosis;
  isLight: boolean;
  isKo: boolean;
  onApplyAlternative?: (fixKey: string) => void;
  onRestartAsAdmin?: () => void;
}

export const FixFailureDiagnosisCard: React.FC<FixFailureDiagnosisCardProps> = ({
  diagnosis,
  isLight,
  isKo,
  onApplyAlternative,
  onRestartAsAdmin
}) => {
  const meta = getFixFailureVerdictMeta(diagnosis.verdict);
  const [copiedEvidence, setCopiedEvidence] = useState(false);
  const [elevating, setElevating] = useState(false);
  const [elevateNotice, setElevateNotice] = useState<string | null>(null);
  const [showAllAlternatives, setShowAllAlternatives] = useState(false);

  const plan = getAlternativeFixPlan(diagnosis.fixKey);
  const matchedPlan = diagnosis.alternativeFixKeys.length > 0
    ? plan.filter((p) => diagnosis.alternativeFixKeys.some((a) => a.fixKey === p.fixKey))
    : [];
  const primaryAlt = matchedPlan[0] || null;
  const visibleAlternatives = showAllAlternatives ? matchedPlan : matchedPlan.slice(0, 2);

  const containerStyle =
    meta.tone === 'rose'
      ? isLight
        ? 'bg-rose-50/90 border-rose-300 text-rose-950'
        : 'bg-rose-950/35 border-rose-500/40 text-rose-100'
      : meta.tone === 'amber'
      ? isLight
        ? 'bg-amber-50/90 border-amber-300 text-amber-950'
        : 'bg-amber-950/35 border-amber-500/40 text-amber-100'
      : meta.tone === 'indigo'
      ? isLight
        ? 'bg-indigo-50/90 border-indigo-300 text-indigo-950'
        : 'bg-indigo-950/35 border-indigo-500/40 text-indigo-100'
      : isLight
      ? 'bg-slate-100 border-slate-300 text-slate-900'
      : 'bg-slate-900/60 border-white/15 text-slate-100';

  const badgeStyle =
    meta.tone === 'rose'
      ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300'
      : meta.tone === 'amber'
      ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
      : meta.tone === 'indigo'
      ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
      : 'bg-slate-500/15 border-slate-500/35 text-slate-600 dark:text-slate-300';

  const Icon =
    diagnosis.verdict === 'command_defect'
      ? Bug
      : diagnosis.verdict === 'environment_blocked'
      ? ShieldAlert
      : diagnosis.verdict === 'try_alternative'
      ? ArrowRightCircle
      : HelpCircle;

  const points = isKo ? diagnosis.evidencePointsKo : diagnosis.evidencePointsEn;
  const cmdFaultText =
    diagnosis.commandFaultLikelihood === 'high'
      ? isKo
        ? '명령어 오류 가능성: 높음'
        : 'Cmd Defect Risk: High'
      : diagnosis.commandFaultLikelihood === 'low'
      ? isKo
        ? '명령어 오류 가능성: 낮음'
        : 'Cmd Defect Risk: Low'
      : isKo
      ? '명령어 오류 가능성: 확인 필요'
      : 'Cmd Defect Risk: Unknown';

  const altText = diagnosis.alternativeRecommended
    ? isKo
      ? '다른 해결 방법: 권장'
      : 'Alternative Fix: Recommended'
    : isKo
    ? '다른 해결 방법: 동일 재시도 우선'
    : 'Alternative Fix: Retry Same First';

  const handleElevate = async () => {
    if (onRestartAsAdmin) {
      onRestartAsAdmin();
      return;
    }
    setElevating(true);
    setElevateNotice(null);
    try {
      await systemApi.restartAsAdmin();
      setElevateNotice(
        isKo
          ? '관리자 권한 재실행을 요청했습니다. UAC 창이 뜨면 허용해 주세요.'
          : 'Requested restart as Administrator. Approve the UAC prompt if shown.'
      );
    } catch {
      setElevateNotice(
        isKo
          ? '현재 환경에서는 자동 권한 승격을 실행할 수 없습니다. 앱을 우클릭해 관리자 권한으로 실행해 주세요.'
          : 'Automatic elevation is unavailable here. Right-click the app and run as Administrator.'
      );
    } finally {
      setElevating(false);
    }
  };

  const handleCopyEvidence = async () => {
    const lines = [
      `[AhBi_BaroFix Failure Diagnosis]`,
      `FixKey: ${diagnosis.fixKey}`,
      `Verdict: ${meta.labelKo} (${diagnosis.verdict})`,
      diagnosis.matchedCode ? `Code: ${diagnosis.matchedCode}` : '',
      `Attempts: ${diagnosis.attemptCount}`,
      `Summary: ${diagnosis.headlineKo}`,
      ...diagnosis.evidencePointsKo.map((p) => `- ${p}`),
      diagnosis.rawEvidenceSnippet ? `Raw: ${diagnosis.rawEvidenceSnippet}` : ''
    ]
      .filter(Boolean)
      .join('\n');
    const ok = await copyTextWithFallback(lines);
    if (ok) {
      setCopiedEvidence(true);
      window.setTimeout(() => setCopiedEvidence(false), 2000);
    }
  };

  return (
    <div
      data-testid="fix-failure-diagnosis-card"
      data-verdict={diagnosis.verdict}
      className={`p-3 rounded-xl border text-xs space-y-2.5 ${containerStyle}`}
    >
      {/* Top verdict badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <Icon className="w-4 h-4 shrink-0" />
          <span className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${badgeStyle}`}>
            {isKo ? meta.labelKo : meta.labelEn}
          </span>
          {diagnosis.matchedCode && (
            <span className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[10px] font-bold">
              {diagnosis.matchedCode}
            </span>
          )}
          <span className="text-[10px] opacity-75 font-semibold">
            {isKo
              ? `신뢰도: ${diagnosis.confidence === 'high' ? '높음' : diagnosis.confidence === 'medium' ? '보통' : '낮음'}`
              : `Confidence: ${diagnosis.confidence}`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
          <span className={`px-2 py-0.5 rounded border ${isLight ? 'bg-white/80 border-black/10' : 'bg-slate-950/50 border-white/10'}`}>
            {cmdFaultText}
          </span>
          <span className={`px-2 py-0.5 rounded border ${isLight ? 'bg-white/80 border-black/10' : 'bg-slate-950/50 border-white/10'}`}>
            {altText}
          </span>
          <button
            type="button"
            data-testid="fix-failure-copy-evidence-btn"
            onClick={() => void handleCopyEvidence()}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer transition-colors ${
              isLight
                ? 'bg-white/90 border-black/15 text-slate-700 hover:bg-white'
                : 'bg-slate-950/60 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            {copiedEvidence ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            <span>{copiedEvidence ? (isKo ? '복사됨' : 'Copied') : isKo ? '근거 복사' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* Headline & rationale */}
      <div className="space-y-0.5">
        <div className="font-bold">{isKo ? diagnosis.headlineKo : diagnosis.headlineEn}</div>
        <p className="text-[11.5px] leading-relaxed opacity-90">
          {isKo ? diagnosis.reasonKo : diagnosis.reasonEn}
        </p>
      </div>

      {/* One-Click Guided Recovery Action Strip */}
      {(diagnosis.elevationRecommended || (primaryAlt && diagnosis.alternativeRecommended && onApplyAlternative)) && (
        <div
          data-testid="fix-failure-quick-actions"
          className={`flex flex-wrap items-center gap-2 p-2.5 rounded-lg border ${
            isLight ? 'bg-white/90 border-black/10' : 'bg-slate-950/55 border-white/10'
          }`}
        >
          {diagnosis.elevationRecommended && (
            <button
              type="button"
              data-testid="fix-failure-elevate-btn"
              disabled={elevating}
              onClick={() => void handleElevate()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>
                {isKo ? '관리자 권한으로 앱 재실행' : 'Restart as Administrator'}
              </span>
            </button>
          )}
          {primaryAlt && diagnosis.alternativeRecommended && onApplyAlternative && (
            <button
              type="button"
              data-testid="fix-failure-primary-alt-btn"
              onClick={() => onApplyAlternative(primaryAlt.fixKey)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {isKo
                  ? `1순위 대안 바로 실행: ${primaryAlt.labelKo}`
                  : `Run #1 Alternative: ${primaryAlt.labelEn}`}
              </span>
            </button>
          )}
          {elevateNotice && (
            <span className="text-[11px] font-medium opacity-85">{elevateNotice}</span>
          )}
        </div>
      )}

      {/* Evidence checklist */}
      {points.length > 0 && (
        <div
          className={`p-2 rounded-lg border space-y-1 ${
            isLight ? 'bg-white/75 border-black/10' : 'bg-slate-950/45 border-white/10'
          }`}
        >
          <div className="text-[10.5px] font-bold opacity-80 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            <span>{isKo ? '판단 근거' : 'Evidence'}</span>
          </div>
          <ul className="list-disc pl-4 space-y-0.5 text-[11px] opacity-90">
            {points.map((pt, idx) => (
              <li key={idx}>{pt}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Raw snippet */}
      {diagnosis.rawEvidenceSnippet && (
        <div
          className={`px-2.5 py-1.5 rounded-lg border font-mono text-[10.5px] break-all ${
            isLight ? 'bg-white/90 border-black/10 text-slate-800' : 'bg-slate-950/70 border-white/10 text-slate-200'
          }`}
        >
          {diagnosis.rawEvidenceSnippet}
        </div>
      )}

      {/* Next step */}
      <div className="text-[11px] font-semibold">
        {isKo ? '권장 조치: ' : 'Next step: '}
        <span className="font-normal">{isKo ? diagnosis.nextActionKo : diagnosis.nextActionEn}</span>
      </div>

      {/* Recommended alternative fixes */}
      {matchedPlan.length > 0 && (
        <div className="pt-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[10.5px] font-bold opacity-80">
              {isKo ? '단계별 추천 대체 / 선행 해결 방법' : 'Step-by-Step Alternative Fixes'}
            </div>
            {matchedPlan.length > 2 && (
              <button
                type="button"
                onClick={() => setShowAllAlternatives((prev) => !prev)}
                className="text-[10.5px] font-semibold underline cursor-pointer opacity-80 hover:opacity-100"
              >
                {showAllAlternatives
                  ? isKo
                    ? '간단히 보기'
                    : 'Show less'
                  : isKo
                  ? `전체 ${matchedPlan.length}개 보기`
                  : `Show all ${matchedPlan.length}`}
              </button>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            {visibleAlternatives.map((alt) => (
              <div
                key={alt.fixKey}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border ${
                  isLight ? 'bg-white/85 border-black/10' : 'bg-slate-950/55 border-white/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                      #{alt.priority}
                    </span>
                    <span className="font-bold text-[11px] font-mono">{alt.fixKey}</span>
                    <span className="text-[11px] opacity-80">· {isKo ? alt.labelKo : alt.labelEn}</span>
                    {alt.offlineSupported && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-semibold">
                        {isKo ? '오프라인 지원' : 'Offline OK'}
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] opacity-80 mt-0.5">
                    {isKo ? alt.reasonKo : alt.reasonEn}
                  </div>
                </div>
                {onApplyAlternative && (
                  <button
                    type="button"
                    data-testid={`fix-failure-alt-btn-${alt.fixKey}`}
                    onClick={() => onApplyAlternative(alt.fixKey)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[10.5px] font-bold cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" />
                    <span>{isKo ? '대체 적용' : 'Apply'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default FixFailureDiagnosisCard;
