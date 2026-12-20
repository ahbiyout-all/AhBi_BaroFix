import React from 'react';
import { HelpCircle, Play, Search, ShieldAlert, X } from 'lucide-react';
import { BsodCatalogSearchItem } from '@/services/windowsAutoScanner';

interface FixHelpItem {
  title: string;
  description: string;
}

interface BsodLookupDrawerProps {
  isLight: boolean;
  isKo: boolean;
  mutedText: string;
  isBusy: boolean;
  isExecuting: boolean;
  bsodCatalogCount: number;
  bsodLookupQuery: string;
  bsodLookupResults: BsodCatalogSearchItem[];
  helpMap: Record<string, FixHelpItem>;
  onQueryChange: (q: string) => void;
  onClose: () => void;
  onShowHelp?: (fixKey: string, title: string, description: string) => void;
  onExecuteFix: (fixKey: string) => Promise<boolean>;
}

export const BsodLookupDrawer: React.FC<BsodLookupDrawerProps> = ({
  isLight,
  isKo,
  mutedText,
  isBusy,
  isExecuting,
  bsodCatalogCount,
  bsodLookupQuery,
  bsodLookupResults,
  helpMap,
  onQueryChange,
  onClose,
  onShowHelp,
  onExecuteFix
}) => {
  return (
    <div
      aria-label={isKo ? '블루스크린 스톱 코드 직접 조회' : 'BSOD Stop Code Lookup'}
      className={`p-4 rounded-xl border space-y-3 ${
        isLight ? 'bg-rose-50/40 border-rose-200' : 'bg-slate-950/65 border-rose-500/30'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldAlert className={`w-4 h-4 shrink-0 ${isLight ? 'text-rose-700' : 'text-rose-400'}`} />
          <h3 className="text-xs font-bold">
            {isKo
              ? `블루스크린(BSOD) 스톱 코드 직접 조회 · 원인 & 복구 매핑 (${bsodCatalogCount}종 수록)`
              : `BSOD Stop Code Lookup & Quick Fix Mapper (${bsodCatalogCount} codes)`}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`p-1 rounded-lg border text-xs cursor-pointer ${
            isLight ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
          }`}
          aria-label={isKo ? '블루스크린 코드 조회 닫기' : 'Close BSOD lookup'}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={bsodLookupQuery}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={
            isKo
              ? '스톱 코드 또는 심볼 검색 (예: 0x00000116, 124, CRITICAL_PROCESS_DIED, MEMORY, 0xC000021A)...'
              : 'Search BSOD hex code or symbol (e.g. 0x00000116, 124, CRITICAL_PROCESS_DIED)...'
          }
          aria-label={isKo ? '블루스크린 스톱 코드 검색어' : 'BSOD Stop Code search query'}
          className={`w-full pl-8 pr-8 py-2 min-h-[36px] rounded-lg border text-xs outline-none ${
            isLight
              ? 'bg-white border-rose-200 text-slate-900 placeholder:text-slate-400 focus:border-rose-400'
              : 'bg-slate-900 border-white/15 text-slate-100 placeholder:text-slate-500 focus:border-rose-400'
          }`}
        />
        {bsodLookupQuery && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label={isKo ? '검색어 지우기' : 'Clear query'}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
        {bsodLookupResults.length === 0 ? (
          <div className={`text-xs py-4 text-center ${mutedText}`}>
            {isKo ? '일치하는 블루스크린 스톱 코드가 없습니다.' : 'No matching BSOD stop code found.'}
          </div>
        ) : (
          bsodLookupResults.slice(0, bsodLookupQuery.trim() ? 20 : 8).map((entry) => {
            const mappedFix = helpMap[entry.recommendedFixKey];
            return (
              <div
                key={entry.code}
                className={`p-3 rounded-lg border flex flex-col md:flex-row md:items-center justify-between gap-2.5 ${
                  isLight ? 'bg-white border-slate-200' : 'bg-slate-900/80 border-white/10'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className={`font-mono font-bold tabular-nums ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                      {entry.code}
                    </span>
                    <span className="font-mono font-semibold">{entry.symbol}</span>
                  </div>
                  <p className={`text-xs ${mutedText}`}>
                    {isKo ? `${entry.causeKo} — ${entry.actionKo}` : `${entry.causeEn} — ${entry.actionEn}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {onShowHelp && mappedFix && (
                    <button
                      type="button"
                      onClick={() => onShowHelp(entry.recommendedFixKey, mappedFix.title, mappedFix.description)}
                      aria-label={isKo ? `${mappedFix.title} 가이드 보기` : `Guide for ${mappedFix.title}`}
                      className={`p-1.5 min-w-[32px] min-h-[32px] rounded-lg border flex items-center justify-center cursor-pointer ${
                        isLight
                          ? 'bg-slate-50 border-slate-300 text-slate-600 hover:text-indigo-700'
                          : 'bg-white/5 border-white/15 text-slate-300 hover:text-indigo-300'
                      }`}
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy || isExecuting}
                    onClick={() => void onExecuteFix(entry.recommendedFixKey)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[32px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                      isLight
                        ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                        : 'bg-rose-500/20 border-rose-500/40 text-rose-200 hover:bg-rose-500/30'
                    }`}
                  >
                    <Play className="w-3 h-3" />
                    <span>{mappedFix ? mappedFix.title : entry.recommendedFixKey}</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
