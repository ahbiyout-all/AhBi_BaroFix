import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, RefreshCw, Trash2, CheckCircle2, AlertCircle, History, Globe, Download, Search, Copy, Check } from 'lucide-react';
import {
  WIZARD_SYNC_HISTORY_STORAGE_KEY,
  filterWizardSyncHistory,
  exportWizardSyncHistoryCsv,
  exportWizardSyncHistoryJson,
  type WizardSyncHistoryEntry
} from '@/services/wizardKnowledgeService';

interface WizardSyncHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: 'KO' | 'EN';
  isLight: boolean;
  history: WizardSyncHistoryEntry[];
  isSyncing: boolean;
  onSyncNow: () => void;
  onClearHistory: () => void;
}

const formatOriginLabel = (origin: WizardSyncHistoryEntry['origin'], isKo: boolean): string => {
  if (origin === 'startup') return isKo ? '앱 실행' : 'Startup';
  if (origin === 'deferred') return isKo ? '자동 재시도' : 'Auto Retry';
  return isKo ? '수동 동기화' : 'Manual';
};

const formatMirrorLabel = (mirror: WizardSyncHistoryEntry['mirrorUsed'], isKo: boolean): string => {
  if (mirror === 'primary') return isKo ? 'GitHub 원본' : 'GitHub Raw';
  if (mirror === 'pages_mirror') return isKo ? 'Pages 미러' : 'Pages Mirror';
  return isKo ? '미연결' : 'N/A';
};

const triggerTextDownload = (filename: string, content: string, mimeType: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const WizardSyncHistoryModal: React.FC<WizardSyncHistoryModalProps> = ({
  isOpen,
  onClose,
  lang,
  isLight,
  history,
  isSyncing,
  onSyncNow,
  onClearHistory
}) => {
  const isKo = lang === 'KO';
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error'>('all');
  const [originFilter, setOriginFilter] = useState<'all' | WizardSyncHistoryEntry['origin']>('all');
  const [query, setQuery] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      setCopyState('idle');
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredHistory = useMemo(
    () => filterWizardSyncHistory(history, { status: statusFilter, origin: originFilter, query }),
    [history, statusFilter, originFilter, query]
  );

  if (!isOpen) return null;

  const successCount = history.filter((entry) => entry.status === 'success').length;
  const errorCount = history.length - successCount;

  const handleExportJson = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerTextDownload(`wizard-sync-history-${stamp}.json`, exportWizardSyncHistoryJson(filteredHistory), 'application/json;charset=utf-8');
  };

  const handleExportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerTextDownload(`wizard-sync-history-${stamp}.csv`, exportWizardSyncHistoryCsv(filteredHistory), 'text/csv;charset=utf-8');
  };

  const copyTextWithFallback = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'true');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopySummary = async () => {
    const latest = filteredHistory[0];
    const filteredSuccessCount = filteredHistory.filter((entry) => entry.status === 'success').length;
    const filteredErrorCount = filteredHistory.length - filteredSuccessCount;
    const text = isKo
      ? `Windows Fix Wizard 수집 이력 요약: 총 ${filteredHistory.length}건 (성공 ${filteredSuccessCount}, 실패 ${filteredErrorCount})${latest ? ` · 최근: ${latest.syncedAt} (${latest.status})` : ''}`
      : `Windows Fix Wizard Sync Summary: ${filteredHistory.length} shown (${filteredSuccessCount} OK, ${filteredErrorCount} failed)${latest ? ` · Latest: ${latest.syncedAt} (${latest.status})` : ''}`;
    const ok = await copyTextWithFallback(text);
    setCopyState(ok ? 'copied' : 'error');
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyState('idle'), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isKo ? 'Windows Fix Wizard 수집 이력' : 'Windows Fix Wizard Sync History'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
        }`}
      >
        <div
          className={`flex items-center justify-between gap-3 px-5 py-4 border-b ${
            isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-slate-950/60'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <History className={`w-5 h-5 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
            <div className="min-w-0">
              <h3 className="text-base font-bold truncate">
                {isKo ? 'Windows Fix Wizard 자료 수집 이력' : 'Windows Fix Wizard Sync History'}
              </h3>
              <p className={`text-[11px] font-mono truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                localStorage · {WIZARD_SYNC_HISTORY_STORAGE_KEY}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isKo ? '닫기' : 'Close'}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isLight ? 'hover:bg-slate-200 text-slate-600' : 'hover:bg-white/10 text-slate-300'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b text-xs ${
            isLight ? 'border-slate-200 bg-white text-slate-700' : 'border-white/10 bg-slate-900 text-slate-300'
          }`}
        >
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
            <span>{isKo ? `총 ${history.length}건` : `Total ${history.length}`}</span>
            <span className={isLight ? 'text-emerald-700' : 'text-emerald-400'}>
              {isKo ? `성공 ${successCount}` : `OK ${successCount}`}
            </span>
            <span className={errorCount > 0 ? (isLight ? 'text-rose-600' : 'text-rose-400') : ''}>
              {isKo ? `실패 ${errorCount}` : `Failed ${errorCount}`}
            </span>
            {filteredHistory.length !== history.length && (
              <span className={isLight ? 'text-indigo-700' : 'text-indigo-300'}>
                {isKo ? `필터 ${filteredHistory.length}건` : `Filtered ${filteredHistory.length}`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={filteredHistory.length === 0}
              onClick={handleCopySummary}
              data-testid="wizard-history-copy-btn"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              {copyState === 'copied' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : copyState === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>
                {isKo
                  ? copyState === 'copied'
                    ? '복사됨'
                    : copyState === 'error'
                    ? '복사 실패'
                    : '요약 복사'
                  : copyState === 'copied'
                  ? 'Copied'
                  : copyState === 'error'
                  ? 'Copy Failed'
                  : 'Copy'}
              </span>
            </button>
            <button
              type="button"
              disabled={filteredHistory.length === 0}
              onClick={handleExportCsv}
              data-testid="wizard-history-export-csv-btn"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              disabled={filteredHistory.length === 0}
              onClick={handleExportJson}
              data-testid="wizard-history-export-json-btn"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={onSyncNow}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isKo ? (isSyncing ? '수집 중...' : '지금 동기화') : isSyncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
            <button
              type="button"
              disabled={history.length === 0}
              onClick={onClearHistory}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isKo ? '비우기' : 'Clear'}</span>
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div
          className={`flex flex-wrap items-center gap-2 px-5 py-2.5 border-b text-xs ${
            isLight ? 'border-slate-200 bg-slate-50/60' : 'border-white/10 bg-slate-950/30'
          }`}
        >
          <select
            aria-label={isKo ? '수집 상태 필터' : 'Filter by sync status'}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'success' | 'error')}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
              isLight
                ? 'bg-white border-slate-300 text-slate-800'
                : 'bg-slate-900 border-white/15 text-slate-200'
            }`}
          >
            <option value="all">{isKo ? '상태: 전체' : 'Status: All'}</option>
            <option value="success">{isKo ? '성공만' : 'Success only'}</option>
            <option value="error">{isKo ? '실패만' : 'Failed only'}</option>
          </select>

          <select
            aria-label={isKo ? '수집 출처 필터' : 'Filter by sync origin'}
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value as 'all' | WizardSyncHistoryEntry['origin'])}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
              isLight
                ? 'bg-white border-slate-300 text-slate-800'
                : 'bg-slate-900 border-white/15 text-slate-200'
            }`}
          >
            <option value="all">{isKo ? '출처: 전체' : 'Origin: All'}</option>
            <option value="startup">{isKo ? '앱 실행' : 'Startup'}</option>
            <option value="deferred">{isKo ? '자동 재시도' : 'Auto Retry'}</option>
            <option value="manual">{isKo ? '수동 동기화' : 'Manual'}</option>
          </select>

          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              data-testid="wizard-history-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isKo ? '오류 메시지, 날짜, 미러 검색...' : 'Search error, date, mirror...'}
              className={`w-full pl-8 pr-2.5 py-1.5 rounded-lg border text-xs ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-800 placeholder:text-slate-400'
                  : 'bg-slate-900 border-white/15 text-slate-100 placeholder:text-slate-500'
              }`}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
          {filteredHistory.length === 0 ? (
            <div
              className={`py-10 text-center text-sm ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              {history.length === 0
                ? isKo
                  ? '아직 기록된 자료 수집 이력이 없습니다. 앱 실행 또는 수동 동기화 시 자동 기록됩니다.'
                  : 'No sync history recorded yet. Entries are saved on every launch and manual sync.'
                : isKo
                ? '필터 조건과 일치하는 수집 이력이 없습니다.'
                : 'No sync history entries match the current filter.'}
            </div>
          ) : (
            filteredHistory.map((entry) => {
              const dt = new Date(entry.syncedAt);
              const timeLabel = Number.isNaN(dt.getTime())
                ? entry.syncedAt
                : dt.toLocaleString(isKo ? 'ko-KR' : 'en-US');
              const isOk = entry.status === 'success';
              return (
                <div
                  key={entry.id}
                  className={`rounded-xl border p-3.5 space-y-1.5 ${
                    isOk
                      ? isLight
                        ? 'bg-slate-50/70 border-slate-200'
                        : 'bg-white/[0.03] border-white/10'
                      : isLight
                      ? 'bg-rose-50/70 border-rose-200'
                      : 'bg-rose-500/10 border-rose-500/25'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {isOk ? (
                        <CheckCircle2 className={`w-4 h-4 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                      ) : (
                        <AlertCircle className={`w-4 h-4 shrink-0 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
                      )}
                      <span className="text-xs font-semibold">{formatOriginLabel(entry.origin, isKo)}</span>
                      <span className={`text-[11px] font-mono tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {timeLabel}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-mono ${
                        isLight ? 'text-slate-600' : 'text-slate-300'
                      }`}
                    >
                      <Globe className="w-3 h-3" />
                      {formatMirrorLabel(entry.mirrorUsed, isKo)}
                    </span>
                  </div>

                  {isOk ? (
                    <div
                      className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums ${
                        isLight ? 'text-slate-700' : 'text-slate-300'
                      }`}
                    >
                      <span>{isKo ? `수집 ${entry.totalIssues}건` : `${entry.totalIssues} guides`}</span>
                      <span>
                        {isKo
                          ? `신규 +${entry.addedCount} · 갱신 ${entry.updatedCount}`
                          : `+${entry.addedCount} new · ${entry.updatedCount} updated`}
                      </span>
                      {entry.feedCollectedAt && (
                        <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>
                          {isKo ? `원본 갱신: ${entry.feedCollectedAt}` : `Feed: ${entry.feedCollectedAt}`}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className={`text-xs break-words ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                      {entry.errorMessage || (isKo ? '네트워크 또는 응답 오류' : 'Network or payload error')}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
