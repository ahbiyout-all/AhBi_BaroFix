import React from 'react';
import { Trash2 } from 'lucide-react';
import { ScanHistoryEntry } from '@/services/windowsAutoScanner';

interface ScanHistoryDrawerProps {
  isLight: boolean;
  isKo: boolean;
  mutedText: string;
  scanHistory: ScanHistoryEntry[];
  currentReportId?: string | null;
  activeBaselineId?: string | null;
  hasReport: boolean;
  onSelectBaseline: (baselineId: string) => void;
  onClearHistory: () => void;
}

export const ScanHistoryDrawer: React.FC<ScanHistoryDrawerProps> = ({
  isLight,
  isKo,
  mutedText,
  scanHistory,
  currentReportId,
  activeBaselineId,
  hasReport,
  onSelectBaseline,
  onClearHistory
}) => {
  if (scanHistory.length === 0) return null;

  return (
    <div
      className={`p-4 rounded-xl border space-y-3 ${
        isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold">
          {isKo ? '최근 윈도우 자동 스캔 이력' : 'Recent Auto-Scan History'}
        </h3>
        <button
          type="button"
          onClick={onClearHistory}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
            isLight
              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
          }`}
        >
          <Trash2 className="w-3 h-3" />
          <span>{isKo ? '기록 비우기' : 'Clear History'}</span>
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className={`border-b ${isLight ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
              <th className="py-1.5 pr-4 font-semibold">{isKo ? '시각' : 'Timestamp'}</th>
              <th className="py-1.5 pr-4 font-semibold">{isKo ? '모드' : 'Depth'}</th>
              <th className="py-1.5 pr-4 font-semibold">{isKo ? '건강도' : 'Health'}</th>
              <th className="py-1.5 pr-4 font-semibold">{isKo ? '점검 수' : 'Probes'}</th>
              <th className="py-1.5 pr-4 font-semibold">{isKo ? '발견(심각)' : 'Issues (Crit)'}</th>
              <th className="py-1.5 pr-3 text-right font-semibold">{isKo ? '소요' : 'Duration'}</th>
              {hasReport && <th className="py-1.5 text-right font-semibold">{isKo ? '비교' : 'Compare'}</th>}
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {scanHistory.map((h) => {
              const isCurrent = currentReportId === h.id;
              const isSelectedBaseline = activeBaselineId === h.id;
              return (
                <tr
                  key={h.id}
                  className={`border-b last:border-b-0 ${isLight ? 'border-slate-200/70' : 'border-white/5'}`}
                >
                  <td className="py-1.5 pr-4">{h.timestamp}</td>
                  <td className="py-1.5 pr-4">
                    {h.scanDepth === 'deep' ? (isKo ? '심층' : 'Deep') : isKo ? '빠름' : 'Quick'}
                  </td>
                  <td
                    className={`py-1.5 pr-4 font-bold ${
                      h.overallHealthScore >= 90
                        ? isLight
                          ? 'text-emerald-700'
                          : 'text-emerald-400'
                        : h.overallHealthScore >= 70
                        ? isLight
                          ? 'text-amber-700'
                          : 'text-amber-400'
                        : isLight
                        ? 'text-rose-700'
                        : 'text-rose-400'
                    }`}
                  >
                    {h.overallHealthScore}/100
                  </td>
                  <td className="py-1.5 pr-4">{h.totalChecks}</td>
                  <td className="py-1.5 pr-4">
                    {h.issueCount} ({h.criticalCount})
                  </td>
                  <td className="py-1.5 pr-3 text-right">{(h.durationMs / 1000).toFixed(1)}s</td>
                  {hasReport && (
                    <td className="py-1.5 text-right">
                      {isCurrent ? (
                        <span className={`font-sans text-[11px] font-semibold ${mutedText}`}>
                          {isKo ? '현재' : 'Current'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectBaseline(h.id)}
                          className={`font-sans px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${
                            isSelectedBaseline
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : isLight
                              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                              : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {isSelectedBaseline ? (isKo ? '비교 중' : 'Comparing') : isKo ? '대조' : 'Diff'}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
