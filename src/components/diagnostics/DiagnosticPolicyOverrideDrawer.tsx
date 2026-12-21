import React, { useMemo, useState } from 'react';
import {
  Download,
  Lock,
  Search,
  Trash2,
  Unlock,
  X
} from 'lucide-react';
import type { PolicyLockOverrideEntry } from '@/services/environmentContextService';

interface DiagnosticPolicyOverrideDrawerProps {
  isOpen: boolean;
  isLight: boolean;
  isKo: boolean;
  localOverrides: PolicyLockOverrideEntry[];
  importedOverrides?: PolicyLockOverrideEntry[];
  importedFileName?: string | null;
  onClearLocalOverrides: () => void;
  onClose: () => void;
}

const escapeCsvField = (value: unknown): string => {
  let s = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

const downloadOverrideCsv = (entries: (PolicyLockOverrideEntry & { source: 'local' | 'imported' })[], isKo: boolean) => {
  const header = isKo
    ? ['출처', '시각', '작업', '항목 ID', '항목명', '정책 사유', '점검자 메모', '리포트 ID']
    : ['Source', 'Timestamp', 'Action', 'Issue ID', 'Title', 'Policy Reason', 'Reason Note', 'Report ID'];
  const rows = [
    header,
    ...entries.map((e) => [
      e.source === 'imported' ? (isKo ? '불러온 리포트' : 'IMPORTED') : (isKo ? '현재 PC' : 'LOCAL'),
      e.unlockedAt,
      e.action === 'unlocked' ? (isKo ? '수동 해제' : 'UNLOCKED') : (isKo ? '재잠금' : 'RELOCKED'),
      e.issueId,
      isKo ? e.titleKo : e.titleEn,
      isKo ? e.policyReasonKo || '' : e.policyReasonEn || '',
      e.reasonNote || '',
      e.reportId || ''
    ])
  ];
  const content = `\uFEFF${rows.map((r) => r.map(escapeCsvField).join(',')).join('\r\n')}\r\n`;
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `AhBi_PolicyOverrideLog_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const DiagnosticPolicyOverrideDrawer: React.FC<DiagnosticPolicyOverrideDrawerProps> = ({
  isOpen,
  isLight,
  isKo,
  localOverrides,
  importedOverrides = [],
  importedFileName,
  onClearLocalOverrides,
  onClose
}) => {
  const [actionFilter, setActionFilter] = useState<'all' | 'unlocked' | 'relocked'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'local' | 'imported'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const mergedEntries = useMemo(() => {
    const localItems = localOverrides.map((entry) => ({ ...entry, source: 'local' as const }));
    const importedItems = importedOverrides.map((entry) => ({ ...entry, source: 'imported' as const }));
    return [...importedItems, ...localItems].sort((a, b) =>
      String(b.unlockedAt || '').localeCompare(String(a.unlockedAt || ''))
    );
  }, [localOverrides, importedOverrides]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedEntries.filter((entry) => {
      if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
      if (sourceFilter !== 'all' && entry.source !== sourceFilter) return false;
      if (!q) return true;
      return [
        entry.issueId,
        entry.titleKo,
        entry.titleEn,
        entry.policyReasonKo || '',
        entry.policyReasonEn || '',
        entry.reasonNote || '',
        entry.reportId || ''
      ].some((field) => field.toLowerCase().includes(q));
    });
  }, [mergedEntries, actionFilter, sourceFilter, searchQuery]);

  if (!isOpen) return null;

  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const cardBg = isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10';
  const unlockedCount = mergedEntries.filter((e) => e.action === 'unlocked').length;
  const relockedCount = mergedEntries.filter((e) => e.action === 'relocked').length;

  return (
    <section
      aria-label={isKo ? '정책 잠금 수동 해제 감사 이력' : 'Policy Lock Override Audit Log'}
      className={`rounded-2xl border p-4 space-y-3 ${
        isLight
          ? 'bg-white border-sky-200 text-slate-900 shadow-sm'
          : 'bg-slate-900/90 border-sky-500/30 text-slate-100'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Unlock className={`w-4 h-4 shrink-0 ${isLight ? 'text-sky-600' : 'text-sky-400'}`} />
            <h3 className="text-sm font-bold tracking-tight">
              {isKo ? '정책 잠금 수동 해제 감사 이력' : 'Policy Lock Override Audit Log'}
            </h3>
            <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
              ({isKo
                ? `전체 ${mergedEntries.length} · 해제 ${unlockedCount} · 재잠금 ${relockedCount}`
                : `Total ${mergedEntries.length} · Unlocked ${unlockedCount} · Relocked ${relockedCount}`})
            </span>
          </div>
          <p className={`text-xs ${mutedText}`}>
            {isKo
              ? '기업·학교 관리 PC(GPO/Intune/MDM)에서 현장에서 수동 해제하거나 재잠금한 정책 항목의 추적 이력입니다.'
              : 'Audit trail of policy-locked items manually unlocked or re-locked during field inspections.'}
            {importedOverrides.length > 0 && importedFileName && (
              <span className={`ml-1 font-semibold ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
                · {isKo ? `불러온 리포트(${importedFileName}) 이력 ${importedOverrides.length}건 포함` : `Includes ${importedOverrides.length} from ${importedFileName}`}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {filteredEntries.length > 0 && (
            <button
              type="button"
              onClick={() => downloadOverrideCsv(filteredEntries, isKo)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          )}
          {localOverrides.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                isLight ? 'bg-white border-slate-300 text-slate-600 hover:text-rose-600 hover:bg-rose-50' : 'bg-white/5 border-white/15 text-slate-300 hover:text-rose-300 hover:bg-rose-950/30'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isKo ? '이력 비우기' : 'Clear Local'}</span>
            </button>
          )}
          {localOverrides.length > 0 && confirmClear && (
            <>
              <button
                type="button"
                onClick={() => {
                  onClearLocalOverrides();
                  setConfirmClear(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isKo ? `삭제 확인 (${localOverrides.length})` : `Confirm (${localOverrides.length})`}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className={`px-2 py-1.5 min-h-[32px] rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  isLight ? 'bg-white border-slate-300 text-slate-700' : 'bg-white/5 border-white/15 text-slate-300'
                }`}
              >
                {isKo ? '취소' : 'Cancel'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={isKo ? '정책 해제 이력 패널 닫기' : 'Close override audit log'}
            className={`p-1.5 min-h-[32px] min-w-[32px] rounded-lg border cursor-pointer transition-colors ${
              isLight ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border overflow-hidden text-[11px] font-semibold shrink-0 border-slate-300/60 dark:border-white/15">
          {([
            ['all', isKo ? '전체' : 'All'],
            ['unlocked', isKo ? '수동 해제' : 'Unlocked'],
            ['relocked', isKo ? '재잠금' : 'Relocked']
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActionFilter(key)}
              className={`px-2.5 py-1 min-h-[30px] cursor-pointer transition-colors ${
                actionFilter === key
                  ? 'bg-sky-600 text-white'
                  : isLight
                  ? 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-950/60 text-slate-300 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {importedOverrides.length > 0 && (
          <div className="inline-flex rounded-lg border overflow-hidden text-[11px] font-semibold shrink-0 border-slate-300/60 dark:border-white/15">
            {([
              ['all', isKo ? '모든 출처' : 'All Sources'],
              ['local', isKo ? '현재 PC' : 'Local'],
              ['imported', isKo ? '불러온 리포트' : 'Imported']
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSourceFilter(key)}
                className={`px-2.5 py-1 min-h-[30px] cursor-pointer transition-colors ${
                  sourceFilter === key
                    ? 'bg-indigo-600 text-white'
                    : isLight
                    ? 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-950/60 text-slate-300 hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="relative flex-1 min-w-[180px]">
          <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${mutedText}`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isKo ? '항목명, ID, 정책 사유 검색...' : 'Search issue title, ID, reason...'}
            className={`w-full pl-8 pr-3 py-1 min-h-[30px] rounded-lg border text-xs outline-none ${
              isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-white/15 text-slate-100'
            }`}
          />
        </div>
      </div>

      {/* Entry List */}
      {filteredEntries.length === 0 ? (
        <div className={`rounded-xl border p-4 text-center text-xs ${cardBg} ${mutedText}`}>
          {mergedEntries.length === 0
            ? (isKo ? '기록된 정책 잠금 수동 해제/재잠금 이력이 없습니다.' : 'No policy lock override events recorded yet.')
            : (isKo ? '검색 또는 필터 조건에 일치하는 이력이 없습니다.' : 'No override entries match the current filters.')}
        </div>
      ) : (
        <div className={`rounded-xl border divide-y max-h-[260px] overflow-y-auto ${cardBg} ${isLight ? 'divide-slate-200' : 'divide-white/10'}`}>
          {filteredEntries.map((entry, idx) => (
            <div key={`${entry.source}-${entry.issueId}-${entry.unlockedAt}-${idx}`} className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5 font-bold">
                  {entry.action === 'unlocked' ? (
                    <span className={`inline-flex items-center gap-1 ${isLight ? 'text-sky-700' : 'text-sky-300'}`}>
                      <Unlock className="w-3 h-3" />
                      <span>{isKo ? '수동 해제' : 'UNLOCKED'}</span>
                    </span>
                  ) : (
                    <span className={`inline-flex items-center gap-1 ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                      <Lock className="w-3 h-3" />
                      <span>{isKo ? '재잠금' : 'RELOCKED'}</span>
                    </span>
                  )}
                  <span aria-hidden="true" className={mutedText}>·</span>
                  <span className="truncate">{isKo ? entry.titleKo : entry.titleEn}</span>
                  {entry.source === 'imported' && (
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${isLight ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-500/20 text-indigo-200'}`}>
                      {isKo ? '불러온 리포트' : 'Imported'}
                    </span>
                  )}
                </div>
                <div className={`text-[11px] font-mono ${mutedText}`}>
                  {entry.issueId}
                  {entry.reportId ? ` · ${entry.reportId}` : ''}
                </div>
                {(entry.policyReasonKo || entry.policyReasonEn) && (
                  <div className={`text-[11px] ${mutedText}`}>
                    {isKo ? entry.policyReasonKo || entry.policyReasonEn : entry.policyReasonEn || entry.policyReasonKo}
                  </div>
                )}
                {entry.reasonNote && (
                  <div className={`text-[11px] font-medium ${isLight ? 'text-sky-800' : 'text-sky-300'}`}>
                    {isKo ? `메모: ${entry.reasonNote}` : `Note: ${entry.reasonNote}`}
                  </div>
                )}
              </div>
              <div className={`text-[11px] font-mono tabular-nums shrink-0 ${mutedText}`}>
                {entry.unlockedAt.replace('T', ' ').slice(0, 19)}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
