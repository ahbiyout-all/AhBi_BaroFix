import React from 'react';
import { CheckCircle2, Loader2, RotateCcw, ScanSearch, X } from 'lucide-react';
import type { RebootResumeSession } from '@/services/rebootResumeService';
import type { Language } from '@/types';

interface PostRebootResumeBannerProps {
  lang: Language;
  isLight: boolean;
  session: RebootResumeSession;
  hasActiveCollection: boolean;
  onShowCollection: () => void;
  onDismiss: () => void;
}

export const PostRebootResumeBanner: React.FC<PostRebootResumeBannerProps> = ({
  lang,
  isLight,
  session,
  hasActiveCollection,
  onShowCollection,
  onDismiss
}) => {
  const isKo = lang === 'KO';
  const isResumed = session.status === 'resumed';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`px-4 py-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
        isResumed
          ? isLight
            ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
            : 'bg-indigo-950/35 border-indigo-500/35 text-indigo-100'
          : isLight
          ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
          : 'bg-emerald-950/35 border-emerald-500/35 text-emerald-100'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        {isResumed ? (
          <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0 mt-0.5" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isResumed
                  ? isKo
                    ? '재부팅 후 자동 복귀 · 이어서 작업 진행 중'
                    : 'Resumed After Reboot · Continuing Workflow'
                  : isKo
                  ? '재부팅 후 이어서 작업 및 검증 완료'
                  : 'Post-Reboot Continuation Complete'}
              </span>
            </span>
            <span className={`font-mono tabular-nums font-normal ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
              ·{' '}
              {isKo
                ? `사전 적용 ${session.appliedBeforeRebootCount}건${
                    (session.resumedAppliedCount || 0) > 0
                      ? ` + 후속 적용 ${session.resumedAppliedCount}건`
                      : ''
                  }`
                : `Pre-reboot ${session.appliedBeforeRebootCount}${
                    (session.resumedAppliedCount || 0) > 0
                      ? ` + Resumed ${session.resumedAppliedCount}`
                      : ''
                  }`}
            </span>
          </div>
          {session.completedFixes.length > 0 && (
            <p className={`text-[11px] truncate ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              {isKo ? '재부팅 전 반영 항목: ' : 'Finalized fixes: '}
              {session.completedFixes.map((f) => (isKo ? f.titleKo : f.titleEn)).join(', ')}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {hasActiveCollection && (
          <button
            type="button"
            onClick={onShowCollection}
            className={`inline-flex items-center gap-1.5 px-3 py-1 min-h-[30px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
              isLight
                ? 'bg-white border-indigo-300 text-indigo-800 hover:bg-indigo-50'
                : 'bg-indigo-500/15 border-indigo-400/40 text-indigo-200 hover:bg-indigo-500/25'
            }`}
          >
            <ScanSearch className="w-3.5 h-3.5" />
            <span>{isKo ? '오류 수집 현황 창 보기' : 'Show Collection Window'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label={isKo ? '안내 닫기' : 'Dismiss'}
          className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
            isLight
              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
          }`}
        >
          <X className="w-3.5 h-3.5" />
          <span>{isKo ? '닫기' : 'Dismiss'}</span>
        </button>
      </div>
    </div>
  );
};
