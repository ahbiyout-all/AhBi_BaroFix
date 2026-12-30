import React, { useMemo } from 'react';
import { Printer, Search, Trash2, X } from 'lucide-react';
import type { DeliveryInspectionRecord } from '@/services/deliveryInspectionService';
import { filterDeliveryHistory } from '@/services/deliveryHistorySearch';

interface DeliveryHistoryPanelProps {
  isKo: boolean;
  isLight: boolean;
  mutedText: string;
  history: DeliveryInspectionRecord[];
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  confirmClearHistory: boolean;
  onConfirmClearChange: (confirm: boolean) => void;
  onClearHistory: () => void;
  onReprintRecord: (rec: DeliveryInspectionRecord) => void;
  onLoadRecord: (rec: DeliveryInspectionRecord) => void;
  onDeleteRecord: (id: string) => void;
}

export const DeliveryHistoryPanel: React.FC<DeliveryHistoryPanelProps> = ({
  isKo,
  isLight,
  mutedText,
  history,
  searchQuery,
  onSearchQueryChange,
  confirmClearHistory,
  onConfirmClearChange,
  onClearHistory,
  onReprintRecord,
  onLoadRecord,
  onDeleteRecord
}) => {
  const filteredHistory = useMemo(
    () => filterDeliveryHistory(history, searchQuery),
    [history, searchQuery]
  );

  return (
    <div
      className={`p-3 rounded-xl border space-y-2 ${
        isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-bold">
          {isKo ? '저장된 출고 검수 발급 이력' : 'Issued Delivery Certificates'}
        </div>
        {history.length > 0 && (
          <div className="flex items-center gap-1.5">
            {confirmClearHistory ? (
              <>
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  {isKo ? '전체 삭제 확인' : 'Confirm Clear'}
                </button>
                <button
                  type="button"
                  onClick={() => onConfirmClearChange(false)}
                  className="px-2 py-1 rounded border border-slate-400/40 text-[11px] cursor-pointer"
                >
                  {isKo ? '취소' : 'Cancel'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onConfirmClearChange(true)}
                className={`text-[11px] font-semibold cursor-pointer ${
                  isLight ? 'text-rose-700 hover:underline' : 'text-rose-300 hover:underline'
                }`}
              >
                {isKo ? '이력 전체 비우기' : 'Clear All'}
              </button>
            )}
          </div>
        )}
      </div>

      {history.length === 0 ? (
        <p className={`text-xs ${mutedText}`}>
          {isKo ? '저장된 출고 검수 이력이 없습니다.' : 'No saved delivery certificates yet.'}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${mutedText}`} />
              <input
                type="text"
                data-testid="delivery-history-search-input"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder={
                  isKo
                    ? '고객명, 연락처(하이픈 제외 가능), 문서번호, 모델/시리얼 검색...'
                    : 'Search customer, phone, cert no, model/serial...'
                }
                className={`w-full pl-8 pr-7 py-1.5 rounded-lg border text-xs ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                    : 'bg-slate-900 border-white/15 text-white placeholder:text-slate-500'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchQueryChange('')}
                  aria-label={isKo ? '검색어 지우기' : 'Clear search'}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-slate-500/20 cursor-pointer ${mutedText}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
              {isKo ? `${filteredHistory.length}/${history.length}건` : `${filteredHistory.length}/${history.length}`}
            </span>
          </div>

          {filteredHistory.length === 0 ? (
            <p className={`text-xs py-2 ${mutedText}`}>
              {isKo
                ? `'${searchQuery.trim()}' 검색 결과가 없습니다.`
                : `No matching records for '${searchQuery.trim()}'.`}
            </p>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {filteredHistory.map((rec) => {
                const hardwareLabel = rec.specs?.boardModel || rec.specs?.cpuModel || '';
                return (
                  <div
                    key={rec.id}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs ${
                      isLight ? 'bg-white border-slate-200' : 'bg-slate-900/70 border-white/10'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2">
                        <span className="font-mono font-bold">{rec.order.certificateNo}</span>
                        <span className="font-semibold">
                          {rec.order.customerName || (isKo ? '고객명 미입력' : 'Walk-in')}
                        </span>
                        {rec.order.customerPhone && (
                          <span className={`font-mono tabular-nums ${mutedText}`}>
                            {rec.order.customerPhone}
                          </span>
                        )}
                      </div>
                      <div className={`flex flex-wrap items-center gap-x-2 text-[11px] ${mutedText}`}>
                        <span className="font-mono tabular-nums">{rec.order.inspectionDate}</span>
                        {rec.order.orderNo && <span>{rec.order.orderNo}</span>}
                        {rec.order.serialOrTag && <span>{rec.order.serialOrTag}</span>}
                        {hardwareLabel && <span className="truncate max-w-[220px]">{hardwareLabel}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="delivery-history-reprint-btn"
                        onClick={() => onReprintRecord(rec)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        <Printer className="w-3 h-3" />
                        <span>{isKo ? '재인쇄' : 'Reprint'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onLoadRecord(rec)}
                        className="px-2 py-1 rounded border border-indigo-500/40 text-indigo-500 hover:bg-indigo-500/10 text-[11px] font-bold cursor-pointer"
                      >
                        {isKo ? '불러오기' : 'Load'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        aria-label={isKo ? '이력 삭제' : 'Delete record'}
                        className="p-1 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
