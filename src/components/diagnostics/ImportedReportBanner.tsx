import React from 'react';
import { GitCompare, FileJson, X } from 'lucide-react';

interface ImportedReportBannerProps {
  isLight: boolean;
  isKo: boolean;
  fileName: string;
  importedTimestamp: string;
  importedScore: number;
  mode: 'compare' | 'view';
  hasLiveReport: boolean;
  onSwitchMode: (mode: 'compare' | 'view') => void;
  onClear: () => void;
}

export const ImportedReportBanner: React.FC<ImportedReportBannerProps> = ({
  isLight,
  isKo,
  fileName,
  importedTimestamp,
  importedScore,
  mode,
  hasLiveReport,
  onSwitchMode,
  onClear
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`px-3.5 py-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
        isLight
          ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
          : 'bg-indigo-950/35 border-indigo-500/35 text-indigo-100'
      }`}
    >
      <div className="flex items-start sm:items-center gap-2 min-w-0">
        {mode === 'compare' ? (
          <GitCompare className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
        ) : (
          <FileJson className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
        )}
        <div className="min-w-0">
          <span className="font-bold">
            {mode === 'compare'
              ? isKo
                ? '불러온 리포트와 현재 상태 비교 중'
                : 'Comparing current scan against imported report'
              : isKo
              ? '불러온 리포트 단독 보기 중'
              : 'Viewing imported report'}
          </span>
          <span className={`ml-2 font-mono tabular-nums break-all ${isLight ? 'text-indigo-800' : 'text-indigo-300'}`}>
            {fileName} · {importedScore}/100 · {importedTimestamp}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {hasLiveReport && (
          <button
            type="button"
            onClick={() => onSwitchMode(mode === 'compare' ? 'view' : 'compare')}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
              isLight
                ? 'bg-white border-indigo-300 text-indigo-700 hover:bg-indigo-100/70'
                : 'bg-white/10 border-indigo-400/35 text-indigo-200 hover:bg-white/15'
            }`}
          >
            {mode === 'compare'
              ? isKo
                ? '불러온 리포트만 보기'
                : 'View Imported Only'
              : isKo
              ? '현재 상태와 비교'
              : 'Compare With Current'}
          </button>
        )}
        <button
          type="button"
          onClick={onClear}
          aria-label={isKo ? '불러온 리포트 닫기' : 'Close imported report'}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
            isLight
              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
          }`}
        >
          <X className="w-3.5 h-3.5" />
          <span>{isKo ? '닫기' : 'Clear'}</span>
        </button>
      </div>
    </div>
  );
};
