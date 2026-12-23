import React from 'react';
import {
  AlertTriangle,
  ArrowRightCircle,
  Bug,
  HelpCircle,
  Play,
  ShieldAlert
} from 'lucide-react';
import {
  FixFailureDiagnosis,
  getFixFailureVerdictMeta
} from '@/services/fixFailureDiagnosisService';
import { FIX_COMMAND_CATALOG } from '@/services/fixCommandCatalog';

interface FixFailureDiagnosisCardProps {
  diagnosis: FixFailureDiagnosis;
  isLight: boolean;
  isKo: boolean;
  onApplyAlternative?: (fixKey: string) => void;
}

export const FixFailureDiagnosisCard: React.FC<FixFailureDiagnosisCardProps> = ({
  diagnosis,
  isLight,
  isKo,
  onApplyAlternative
}) => {
  const meta = getFixFailureVerdictMeta(diagnosis.verdict);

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
        </div>
      </div>

      {/* Headline & rationale */}
      <div className="space-y-0.5">
        <div className="font-bold">{isKo ? diagnosis.headlineKo : diagnosis.headlineEn}</div>
        <p className="text-[11.5px] leading-relaxed opacity-90">
          {isKo ? diagnosis.reasonKo : diagnosis.reasonEn}
        </p>
      </div>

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
      {diagnosis.alternativeFixKeys.length > 0 && (
        <div className="pt-1 space-y-1.5">
          <div className="text-[10.5px] font-bold opacity-80">
            {isKo ? '추천 대체 / 선행 해결 방법' : 'Recommended Alternative Fixes'}
          </div>
          <div className="flex flex-col gap-1.5">
            {diagnosis.alternativeFixKeys.map((alt) => {
              const spec = FIX_COMMAND_CATALOG[alt.fixKey];
              const label = spec
                ? isKo
                  ? spec.loadingKo.replace(/\.\.\.$/, '')
                  : spec.loadingEn.replace(/\.\.\.$/, '')
                : alt.fixKey;
              return (
                <div
                  key={alt.fixKey}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border ${
                    isLight ? 'bg-white/85 border-black/10' : 'bg-slate-950/55 border-white/10'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[11px] font-mono">
                      {alt.fixKey} <span className="font-sans font-normal opacity-80">· {label}</span>
                    </div>
                    <div className="text-[10.5px] opacity-80">
                      {isKo ? alt.reasonKo : alt.reasonEn}
                    </div>
                  </div>
                  {onApplyAlternative && (
                    <button
                      type="button"
                      onClick={() => onApplyAlternative(alt.fixKey)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[10.5px] font-bold cursor-pointer shrink-0"
                    >
                      <Play className="w-3 h-3" />
                      <span>{isKo ? '대체 적용' : 'Apply'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default FixFailureDiagnosisCard;
