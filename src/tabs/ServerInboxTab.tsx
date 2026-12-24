import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Server,
  Shield,
  Square,
  Trash2,
  X,
  XCircle
} from 'lucide-react';
import { systemApi } from '@/services/systemApi';
import {
  SERVER_DEFAULT_PORT,
  ServerIndexEntry,
  ServerStatsSummary,
  formatBytesCompact,
  formatServerRecordsCsv
} from '@/services/reportServerService';
import ServerBackupCard from '@/components/server/ServerBackupCard';

interface ServerInboxTabProps {
  lang: 'KO' | 'EN';
  isLight: boolean;
}

const downloadBlob = (filename: string, content: string, mimeType: string) => {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // ignore
  }
};

const ServerInboxTab: React.FC<ServerInboxTabProps> = ({ lang, isLight }) => {
  const isKo = lang === 'KO';
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [portInput, setPortInput] = useState<number>(SERVER_DEFAULT_PORT);
  const [retentionInput, setRetentionInput] = useState<number>(365);
  const [maxRecordsInput, setMaxRecordsInput] = useState<number>(5000);
  const [newKeyInput, setNewKeyInput] = useState('');

  const [kindFilter, setKindFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ServerIndexEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState<ServerStatsSummary | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [sharedExceptions, setSharedExceptions] = useState<any | null>(null);

  const cardClass = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/75 border-white/10 text-slate-100';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const inputClass = isLight
    ? 'px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40'
    : 'px-3 py-1.5 rounded-lg border border-white/15 bg-slate-950/60 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400/40';
  const secondaryBtn = isLight
    ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-45'
    : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-45';

  const flash = (ok: boolean, text: string) => {
    setNotice({ ok, text });
    window.setTimeout(() => setNotice((p) => (p?.text === text ? null : p)), 3500);
  };

  const refreshAll = useCallback(async (targetPage = page, targetKind = kindFilter, targetQ = query) => {
    try {
      const st = await systemApi.getReportServerStatus();
      setStatus(st);
      setPortInput(Number(st?.port) || SERVER_DEFAULT_PORT);
      setRetentionInput(Number(st?.retentionDays) || 365);
      setMaxRecordsInput(Number(st?.maxRecords) || 5000);
      if (st?.edition?.isInstalledEdition) {
        const list = await systemApi.listServerReports({
          kind: targetKind,
          q: targetQ,
          page: targetPage,
          pageSize: 25
        });
        if (list?.success) {
          setItems(list.items || []);
          setTotal(list.total || 0);
          setTotalPages(list.totalPages || 1);
          setPage(list.page || 1);
          setStats(list.stats || st.stats || null);
        }
        const syncRes = await systemApi.getServerSharedExceptions();
        if (syncRes?.success && syncRes.bundle) {
          setSharedExceptions(syncRes.bundle);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [page, kindFilter, query]);

  useEffect(() => {
    void refreshAll(1, 'all', '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedRecord) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedRecord(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRecord]);

  const handleToggleServer = async () => {
    setBusy(true);
    try {
      if (status?.running) {
        const res = await systemApi.stopReportServer();
        flash(Boolean(res.success), res.success ? (isKo ? '수신 서버를 중지했습니다.' : 'Server stopped.') : res.error || 'Error');
      } else {
        const res = await systemApi.startReportServer(portInput);
        flash(
          Boolean(res.success),
          res.success
            ? isKo
              ? `수신 서버가 시작되었습니다. (포트 ${res.port})`
              : `Server started on port ${res.port}.`
            : res.error || 'Error'
        );
      }
      await refreshAll();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveServerConfig = async (extra?: { autoStart?: boolean; clearKey?: boolean; newKey?: string }) => {
    setBusy(true);
    try {
      const res = await systemApi.updateReportServerConfig({
        port: portInput,
        retentionDays: retentionInput,
        maxRecords: maxRecordsInput,
        ...extra
      });
      if (res.success) {
        if (extra?.newKey) setNewKeyInput('');
        flash(true, isKo ? '서버 정책 및 설정을 저장했습니다.' : 'Server configuration saved.');
        await refreshAll();
      } else {
        flash(false, res.error || (isKo ? '설정 저장에 실패했습니다.' : 'Failed to save config.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopyIp = async (ip: string) => {
    try {
      await navigator.clipboard.writeText(ip);
      flash(true, isKo ? `서버 IP(${ip})를 복사했습니다.` : `Copied IP ${ip}.`);
    } catch {
      flash(false, isKo ? '복사에 실패했습니다.' : 'Copy failed.');
    }
  };

  const handleOpenDetail = async (id: string) => {
    const res = await systemApi.getServerReportDetail(id);
    if (res.success && res.record) {
      setSelectedRecord(res.record);
    } else {
      flash(false, res.error || (isKo ? '상세 데이터를 불러오지 못했습니다.' : 'Could not load detail.'));
    }
  };

  const handleDelete = async (id: string) => {
    const res = await systemApi.deleteServerReport(id);
    if (res.success) {
      if (selectedRecord?.id === id) setSelectedRecord(null);
      flash(true, isKo ? '보고서를 삭제했습니다.' : 'Deleted report.');
      await refreshAll();
    } else {
      flash(false, res.error || (isKo ? '삭제에 실패했습니다.' : 'Delete failed.'));
    }
  };

  const handleExportCsv = () => {
    const csv = formatServerRecordsCsv(items, isKo);
    downloadBlob(`AhBi_Server_Reports_${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    flash(true, isKo ? '수신 목록 CSV를 저장했습니다.' : 'Exported CSV.');
  };

  if (loading) {
    return (
      <div className={`p-6 rounded-2xl border flex items-center justify-center gap-2 text-xs ${cardClass}`}>
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>{isKo ? '서버 상태를 확인하는 중...' : 'Loading server status...'}</span>
      </div>
    );
  }

  if (!status?.edition?.isInstalledEdition) {
    return (
      <div
        data-testid="server-install-only-guard"
        className={`p-6 rounded-2xl border space-y-2 ${cardClass}`}
      >
        <div className="flex items-center gap-2 text-amber-500 font-bold text-sm">
          <Shield className="w-5 h-5" />
          <span>{isKo ? '설치형(Install) 버전 전용 기능' : 'Installed Edition Only'}</span>
        </div>
        <p className={`text-xs leading-relaxed ${mutedText}`}>
          {isKo
            ? '보고서 수신 서버 및 통합 보관함 기능은 PC에 설치된 AhBi_BaroFix (Install) 버전에서만 활성화됩니다. 포터블 버전에서는 출고 검수·자동 진단 탭의 [서버 전송] 버튼으로 서버 IP에 보고서를 보내실 수 있습니다.'
            : 'The report receiver server runs only on the installed edition of AhBi_BaroFix.'}
        </p>
      </div>
    );
  }

  return (
    <div data-testid="server-inbox-tab" className="space-y-4">
      {/* Server Control & Storage Compression Stats */}
      <div className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${cardClass}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Server className="w-5 h-5 text-indigo-500" />
              <h2 className="text-base font-bold">
                {isKo ? '보고서 수신 서버 · 통합 보관함' : 'Report Receiver Server & Inbox'}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${
                  status.running
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                    : 'bg-slate-500/15 border-slate-500/30 text-slate-400'
                }`}
              >
                {status.running
                  ? isKo
                    ? `수신 중 · :${status.port}`
                    : `Running · :${status.port}`
                  : isKo
                  ? '중지됨'
                  : 'Stopped'}
              </span>
            </div>
            <p className={`text-xs ${mutedText}`}>
              {isKo
                ? '월별 분할 gzip 압축 저장, 중복 해시 차단, 원자적 파일 기록, 보존 기한 자동 정리로 대량 기록도 안정적으로 처리합니다.'
                : 'Uses monthly sharded gzip storage, content-hash deduplication, atomic writes, and retention pruning.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void refreshAll()} className={secondaryBtn}>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isKo ? '새로고침' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleServer}
              data-testid="server-toggle-button"
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                status.running ? 'bg-rose-600 hover:bg-rose-500' : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              {status.running ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{status.running ? (isKo ? '서버 중지' : 'Stop Server') : (isKo ? '서버 시작' : 'Start Server')}</span>
            </button>
          </div>
        </div>

        {/* LAN IP addresses */}
        {Array.isArray(status.lanIps) && status.lanIps.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`font-semibold ${mutedText}`}>
              {isKo ? '클라이언트에 입력할 서버 IP:' : 'Server LAN IP:'}
            </span>
            {status.lanIps.map((ip: string) => (
              <button
                key={ip}
                type="button"
                onClick={() => void handleCopyIp(ip)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono text-[11px] font-bold cursor-pointer ${
                  isLight
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-800 hover:bg-indigo-100'
                    : 'bg-indigo-950/40 border-indigo-500/40 text-indigo-200 hover:bg-indigo-900/50'
                }`}
              >
                <span>{ip}:{status.port}</span>
                <Copy className="w-3 h-3" />
              </button>
            ))}
          </div>
        )}

        {/* Stats strip */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'}`}>
              <div className={`text-[10.5px] ${mutedText}`}>{isKo ? '누적 보관 (오늘)' : 'Stored (Today)'}</div>
              <div className="text-base font-extrabold tabular-nums">
                {stats.totalCount} <span className="text-xs font-semibold text-indigo-500">(+{stats.todayCount})</span>
              </div>
            </div>
            <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'}`}>
              <div className={`text-[10.5px] ${mutedText}`}>{isKo ? '출고 검수 / 자동 진단' : 'Delivery / Scan'}</div>
              <div className="text-base font-extrabold tabular-nums">
                {stats.deliveryCount} / {stats.diagnosticCount}
              </div>
            </div>
            <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'}`}>
              <div className={`text-[10.5px] ${mutedText}`}>{isKo ? '압축 저장 용량' : 'Compressed Size'}</div>
              <div className="text-base font-extrabold tabular-nums">
                {formatBytesCompact(stats.totalCompressedBytes)}{' '}
                <span className="text-xs font-semibold text-emerald-500">(-{stats.savingsPercent}%)</span>
              </div>
            </div>
            <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'}`}>
              <div className={`text-[10.5px] ${mutedText}`}>{isKo ? '중복 차단 건수' : 'Duplicates Skipped'}</div>
              <div className="text-base font-extrabold tabular-nums">{stats.duplicatesSkipped}</div>
            </div>
          </div>
        )}

        {/* Config row */}
        <div
          className={`pt-3 border-t flex flex-wrap items-end gap-2.5 ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <label className="space-y-1">
            <span className={`block text-[10.5px] font-semibold ${mutedText}`}>{isKo ? '포트' : 'Port'}</span>
            <input
              type="number"
              className={`${inputClass} w-24`}
              value={portInput}
              onChange={(e) => setPortInput(Number(e.target.value) || SERVER_DEFAULT_PORT)}
            />
          </label>
          <label className="space-y-1">
            <span className={`block text-[10.5px] font-semibold ${mutedText}`}>{isKo ? '보존 일수' : 'Retention (days)'}</span>
            <input
              type="number"
              className={`${inputClass} w-24`}
              value={retentionInput}
              onChange={(e) => setRetentionInput(Number(e.target.value) || 365)}
            />
          </label>
          <label className="space-y-1">
            <span className={`block text-[10.5px] font-semibold ${mutedText}`}>{isKo ? '최대 건수' : 'Max Records'}</span>
            <input
              type="number"
              className={`${inputClass} w-24`}
              value={maxRecordsInput}
              onChange={(e) => setMaxRecordsInput(Number(e.target.value) || 5000)}
            />
          </label>
          <label className="space-y-1">
            <span className={`block text-[10.5px] font-semibold ${mutedText}`}>
              {isKo ? (status.hasKey ? '공유 키 변경 (설정됨)' : '공유 키 설정 (선택)') : 'Pairing Key'}
            </span>
            <input
              type="password"
              placeholder={isKo ? '미입력 시 유지' : 'Optional'}
              className={`${inputClass} w-40`}
              value={newKeyInput}
              onChange={(e) => setNewKeyInput(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveServerConfig(newKeyInput.trim() ? { newKey: newKeyInput.trim() } : undefined)}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {isKo ? '설정 적용' : 'Apply'}
          </button>
          {status.hasKey && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveServerConfig({ clearKey: true })}
              className={secondaryBtn}
            >
              {isKo ? '키 해제' : 'Clear Key'}
            </button>
          )}
          <label className="inline-flex items-center gap-1.5 text-xs ml-auto cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(status.autoStart)}
              onChange={(e) => void handleSaveServerConfig({ autoStart: e.target.checked })}
            />
            <span className={mutedText}>{isKo ? '앱 실행 시 자동 시작' : 'Auto-start'}</span>
          </label>
        </div>

        {notice && (
          <div
            className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
              notice.ok
                ? isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                : isLight
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
            }`}
          >
            {notice.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}
      </div>

      {/* Data Protection Backup & Restore Card (Install-edition only) */}
      <ServerBackupCard
        isLight={isLight}
        isKo={isKo}
        backupStatus={status.backup}
        onChanged={async () => {
          await refreshAll();
        }}
        onNotice={flash}
      />

      {/* Shared Central False-Positive Exception Sync Status */}
      <div
        data-testid="server-shared-exceptions-card"
        className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${cardClass}`}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="text-xs font-bold">
            {isKo
              ? '중앙 동기화: 공유 오탐지 예외 · 누적 통계'
              : 'Central Sync: Shared Exceptions & Stats'}
          </div>
          <p className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
            {sharedExceptions && sharedExceptions.revision > 0
              ? isKo
                ? `리비전 r${sharedExceptions.revision} · 사용자 예외 ${sharedExceptions.customEntries?.length || 0}종 · 자동 등록 ${sharedExceptions.autoRegisteredIds?.length || 0}종 · 통계 ${sharedExceptions.filterStatsHistory?.length || 0}회차${sharedExceptions.sourceLabel ? ` · 최근 동기화: ${sharedExceptions.sourceLabel}` : ''}`
                : `r${sharedExceptions.revision} · ${sharedExceptions.customEntries?.length || 0} manual · ${sharedExceptions.autoRegisteredIds?.length || 0} auto · ${sharedExceptions.filterStatsHistory?.length || 0} scans`
              : isKo
              ? '아직 클라이언트 PC에서 서버로 동기화된 예외 규칙이 없습니다. 예외 관리 창에서 [서버로 올리기]를 실행하세요.'
              : 'No shared exceptions pushed yet. Use Upload in the Exception Manager modal.'}
          </p>
        </div>
        <span className={`text-[11px] font-mono ${mutedText}`}>
          /api/exceptions
        </span>
      </div>

      {/* Filter & Paginated Report Table */}
      <div className={`p-4 rounded-2xl border space-y-3 ${cardClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              className={inputClass}
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value);
                void refreshAll(1, e.target.value, query);
              }}
            >
              <option value="all">{isKo ? '전체 유형' : 'All Types'}</option>
              <option value="delivery">{isKo ? '출고 검수서' : 'Delivery'}</option>
              <option value="diagnostic">{isKo ? '자동 진단' : 'Auto-Scan'}</option>
              <option value="audit">{isKo ? '감사 기록' : 'Audit'}</option>
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={isKo ? '고객명·문서번호·PC명 검색' : 'Search customer, cert, host'}
                className={`${inputClass} pl-8 w-56`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void refreshAll(1, kindFilter, query);
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => void refreshAll(1, kindFilter, query)}
              className={secondaryBtn}
            >
              {isKo ? '검색' : 'Search'}
            </button>
          </div>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleExportCsv}
            className={secondaryBtn}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isKo ? '목록 CSV' : 'Export CSV'}</span>
          </button>
        </div>

        {items.length === 0 ? (
          <p className={`py-8 text-center text-xs ${mutedText}`}>
            {isKo ? '수신된 보고서가 아직 없습니다.' : 'No reports received yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className={`border-b text-left ${isLight ? 'border-slate-200 text-slate-600' : 'border-white/10 text-slate-400'}`}>
                  <th className="py-2 px-2 font-semibold">{isKo ? '유형' : 'Kind'}</th>
                  <th className="py-2 px-2 font-semibold">{isKo ? '제목 / 요약' : 'Title'}</th>
                  <th className="py-2 px-2 font-semibold">{isKo ? '고객/발신' : 'Customer / Source'}</th>
                  <th className="py-2 px-2 font-semibold">{isKo ? '판정' : 'Verdict'}</th>
                  <th className="py-2 px-2 font-semibold">{isKo ? '용량(개정)' : 'Size'}</th>
                  <th className="py-2 px-2 font-semibold">{isKo ? '수신 시각' : 'Received'}</th>
                  <th className="py-2 px-2 text-right font-semibold">{isKo ? '작업' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className={`border-b cursor-pointer ${
                      isLight ? 'border-slate-100 hover:bg-slate-50' : 'border-white/5 hover:bg-white/5'
                    }`}
                    onClick={() => void handleOpenDetail(item.id)}
                  >
                    <td className="py-2 px-2 whitespace-nowrap font-bold">
                      {item.kind === 'delivery'
                        ? isKo
                          ? '출고'
                          : 'Delivery'
                        : item.kind === 'diagnostic'
                        ? isKo
                          ? '진단'
                          : 'Scan'
                        : isKo
                        ? '감사'
                        : 'Audit'}
                    </td>
                    <td className="py-2 px-2 min-w-[200px]">
                      <div className="font-semibold truncate max-w-xs">{item.title}</div>
                      <div className={`text-[10.5px] truncate max-w-xs ${mutedText}`}>{item.summaryLine}</div>
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <div>{item.customerName || '-'}</div>
                      <div className={`text-[10px] ${mutedText}`}>{item.senderLabel || item.hostname || item.sourceIp}</div>
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap font-bold">
                      {item.verdict}
                      {item.score !== null ? ` (${item.score})` : ''}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap font-mono text-[10.5px]">
                      {formatBytesCompact(item.compressedBytes)}
                      {item.revision > 1 ? ` · r${item.revision}` : ''}
                    </td>
                    <td className={`py-2 px-2 whitespace-nowrap text-[10.5px] ${mutedText}`}>
                      {String(item.receivedAt || '').replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="py-2 px-2 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        className="p-1 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        aria-label={isKo ? '삭제' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between text-[11px] pt-1">
          <span className={mutedText}>
            {isKo ? `총 ${total}건 · ${page}/${totalPages} 페이지` : `${total} records · Page ${page}/${totalPages}`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => void refreshAll(page - 1)}
              className={secondaryBtn}
            >
              {isKo ? '이전' : 'Prev'}
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => void refreshAll(page + 1)}
              className={secondaryBtn}
            >
              {isKo ? '다음' : 'Next'}
            </button>
          </div>
        </div>
      </div>

      {/* Record Detail Modal */}
      {selectedRecord && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            className={`w-full max-w-3xl max-h-[85vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${cardClass}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10'}`}>
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">{selectedRecord.title}</h3>
                <p className={`text-[11px] ${mutedText}`}>
                  {selectedRecord.id} · r{selectedRecord.revision} · {selectedRecord.sourceIp}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      `${selectedRecord.certificateNo || selectedRecord.id}.json`,
                      JSON.stringify(selectedRecord, null, 2),
                      'application/json;charset=utf-8'
                    )
                  }
                  className={secondaryBtn}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className={secondaryBtn}
                  aria-label={isKo ? '닫기' : 'Close'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <pre className={`p-4 overflow-auto text-[11px] leading-relaxed ${isLight ? 'bg-slate-50 text-slate-800' : 'bg-slate-950 text-slate-200'}`}>
              {JSON.stringify(selectedRecord.payload, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};

export default ServerInboxTab;
