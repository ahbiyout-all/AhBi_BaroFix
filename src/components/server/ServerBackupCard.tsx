import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FolderOpen,
  HardDriveDownload,
  HardDriveUpload,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import { systemApi } from '@/services/systemApi';
import { formatBytesCompact } from '@/services/reportServerService';

export interface ServerBackupStatus {
  autoBackupEnabled: boolean;
  autoBackupIntervalHours: number;
  backupKeepCount: number;
  backupDir: string | null;
  effectiveBackupDir: string;
  lastBackupAt: string | null;
  backupCount: number;
  totalBackupBytes: number;
}

interface ServerBackupItem {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  reason: string;
  recordCount: number;
  checksumShort: string;
  valid: boolean;
}

interface ServerBackupCardProps {
  isLight: boolean;
  isKo: boolean;
  backupStatus?: ServerBackupStatus | null;
  onChanged: () => Promise<void>;
  onNotice: (ok: boolean, text: string) => void;
}

type ConfirmAction = {
  filename: string;
  kind: 'merge' | 'replace' | 'delete';
} | null;

const formatLocalStamp = (iso?: string | null) => {
  if (!iso) return '-';
  return String(iso).replace('T', ' ').slice(0, 19);
};

const ServerBackupCard: React.FC<ServerBackupCardProps> = ({
  isLight,
  isKo,
  backupStatus,
  onChanged,
  onNotice
}) => {
  const [items, setItems] = useState<ServerBackupItem[]>([]);
  const [effectiveDir, setEffectiveDir] = useState<string>(backupStatus?.effectiveBackupDir || '');
  const [totalBytes, setTotalBytes] = useState<number>(backupStatus?.totalBackupBytes || 0);
  const [listLoading, setListLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const [autoEnabled, setAutoEnabled] = useState<boolean>(backupStatus?.autoBackupEnabled ?? true);
  const [intervalHours, setIntervalHours] = useState<number>(backupStatus?.autoBackupIntervalHours ?? 24);
  const [keepCount, setKeepCount] = useState<number>(backupStatus?.backupKeepCount ?? 14);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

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

  useEffect(() => {
    if (!backupStatus) return;
    setAutoEnabled(Boolean(backupStatus.autoBackupEnabled));
    setIntervalHours(Number(backupStatus.autoBackupIntervalHours) || 24);
    setKeepCount(Number(backupStatus.backupKeepCount) || 14);
    if (backupStatus.effectiveBackupDir) {
      setEffectiveDir(backupStatus.effectiveBackupDir);
    }
  }, [backupStatus]);

  const onNoticeRef = useRef(onNotice);
  const isKoRef = useRef(isKo);
  const mountedRef = useRef(true);
  useEffect(() => {
    onNoticeRef.current = onNotice;
    isKoRef.current = isKo;
  }, [onNotice, isKo]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!confirmAction || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setConfirmAction(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmAction]);

  const clampedBadgeInterval = Math.max(1, Math.min(168, Math.round(Number(intervalHours) || 24)));

  const loadBackups = useCallback(async () => {
    setListLoading(true);
    try {
      const res = await systemApi.listServerBackups();
      if (!mountedRef.current) return;
      if (res?.success) {
        setItems(Array.isArray(res.items) ? res.items : []);
        setEffectiveDir(res.backupDir || backupStatus?.effectiveBackupDir || '');
        setTotalBytes(Number(res.totalBytes) || 0);
      } else if (res && res.success === false) {
        onNoticeRef.current(
          false,
          res.error ||
            (isKoRef.current
              ? '백업 목록을 불러오지 못했습니다. 저장 폴더 연결 상태를 확인하세요.'
              : 'Failed to load backup snapshots.')
        );
      }
    } finally {
      if (mountedRef.current) {
        setListLoading(false);
      }
    }
  }, [backupStatus?.effectiveBackupDir]);

  useEffect(() => {
    void loadBackups();
  }, [loadBackups]);

  const handleBackupNow = async () => {
    setBusy(true);
    setConfirmAction(null);
    try {
      const res = await systemApi.createServerBackup('manual');
      if (res?.success) {
        onNotice(
          true,
          isKo
            ? `백업 완료: ${res.backup?.filename || ''} (${res.backup?.recordCount ?? 0}건)`
            : `Backup created: ${res.backup?.filename || ''} (${res.backup?.recordCount ?? 0} records)`
        );
        await loadBackups();
        await onChanged();
      } else {
        onNotice(false, res?.error || (isKo ? '백업 생성에 실패했습니다.' : 'Backup failed.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleExportFile = async () => {
    setBusy(true);
    try {
      const res = await systemApi.exportServerBackupFile();
      if (res?.canceled) return;
      if (res?.success) {
        onNotice(
          true,
          isKo
            ? `외부 백업 저장 완료: ${res.backup?.filename || ''} (${res.backup?.recordCount ?? 0}건)`
            : `Exported backup: ${res.backup?.filename || ''}`
        );
      } else {
        onNotice(false, res?.error || (isKo ? '외부 백업 저장에 실패했습니다.' : 'Export failed.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async () => {
    setBusy(true);
    setConfirmAction(null);
    try {
      const res = await systemApi.importServerBackupFile(importMode);
      if (res?.canceled) return;
      if (res?.success) {
        onNotice(
          true,
          isKo
            ? `외부 백업 복원 완료 (${importMode === 'replace' ? '전체 교체' : '안전 병합'} · ${res.restoredCount ?? 0}건 반영 / 총 ${res.totalCount ?? 0}건). 복원 전 안전 백업 생성됨.`
            : `Backup restored (${res.restoredCount ?? 0} applied / ${res.totalCount ?? 0} total).`
        );
        await loadBackups();
        await onChanged();
      } else {
        onNotice(false, res?.error || (isKo ? '외부 백업 복원에 실패했습니다.' : 'Import failed.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async () => {
    setBusy(true);
    const nextInterval = Math.max(1, Math.min(168, Math.round(Number(intervalHours) || 24)));
    const nextKeep = Math.max(1, Math.min(100, Math.round(Number(keepCount) || 14)));
    try {
      const res = await systemApi.updateReportServerConfig({
        autoBackupEnabled: autoEnabled,
        autoBackupIntervalHours: nextInterval,
        backupKeepCount: nextKeep
      });
      if (res?.success) {
        setIntervalHours(nextInterval);
        setKeepCount(nextKeep);
        onNotice(true, isKo ? '자동 백업 설정을 저장했습니다.' : 'Backup settings saved.');
        await loadBackups();
        await onChanged();
      } else {
        onNotice(false, res?.error || (isKo ? '백업 설정 저장에 실패했습니다.' : 'Failed to save backup settings.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleChooseDir = async () => {
    setBusy(true);
    try {
      const res = await systemApi.chooseServerBackupDir();
      if (res?.canceled) return;
      if (res?.success) {
        onNotice(true, isKo ? `백업 저장 폴더를 변경했습니다: ${res.backupDir || ''}` : 'Backup folder updated.');
        await loadBackups();
        await onChanged();
      } else {
        onNotice(false, res?.error || (isKo ? '백업 폴더 변경에 실패했습니다.' : 'Folder change failed.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResetDir = async () => {
    setBusy(true);
    try {
      const res = await systemApi.updateReportServerConfig({ backupDir: null });
      if (res?.success) {
        onNotice(true, isKo ? '백업 폴더를 기본 경로로 되돌렸습니다.' : 'Backup folder reset to default.');
        await loadBackups();
        await onChanged();
      } else {
        onNotice(false, res?.error || (isKo ? '기본 경로 복원에 실패했습니다.' : 'Reset failed.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    const { filename, kind } = confirmAction;
    setConfirmAction(null);
    setBusy(true);
    try {
      if (kind === 'delete') {
        const res = await systemApi.deleteServerBackup(filename);
        if (res?.success) {
          onNotice(true, isKo ? '백업 스냅샷을 삭제했습니다.' : 'Backup deleted.');
          await loadBackups();
          await onChanged();
        } else {
          onNotice(false, res?.error || (isKo ? '백업 삭제에 실패했습니다.' : 'Delete failed.'));
        }
      } else {
        const res = await systemApi.restoreServerBackup(filename, kind);
        if (res?.success) {
          onNotice(
            true,
            isKo
              ? `복원 완료 (${kind === 'replace' ? '전체 교체' : '안전 병합'} · ${res.restoredCount ?? 0}건 반영 / 총 ${res.totalCount ?? 0}건). 복원 전 안전 백업 생성됨.`
              : `Restored ${res.restoredCount ?? 0} records (${kind}).`
          );
          await loadBackups();
          await onChanged();
        } else {
          onNotice(false, res?.error || (isKo ? '복원에 실패했습니다.' : 'Restore failed.'));
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const renderReasonBadge = (reason: string) => {
    if (reason === 'auto') {
      return (
        <span className="px-1.5 py-0.5 rounded border text-[10px] font-bold bg-sky-500/15 border-sky-500/35 text-sky-500">
          {isKo ? '자동' : 'Auto'}
        </span>
      );
    }
    if (reason === 'pre_restore') {
      return (
        <span className="px-1.5 py-0.5 rounded border text-[10px] font-bold bg-amber-500/15 border-amber-500/35 text-amber-500">
          {isKo ? '복원 전 안전' : 'Pre-restore'}
        </span>
      );
    }
    return (
      <span className="px-1.5 py-0.5 rounded border text-[10px] font-bold bg-indigo-500/15 border-indigo-500/35 text-indigo-500">
        {isKo ? '수동' : 'Manual'}
      </span>
    );
  };

  return (
    <div data-testid="server-backup-card" className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${cardClass}`}>
      {/* Header & Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Archive className="w-5 h-5 text-emerald-500" />
            <h3 className="text-sm sm:text-base font-bold">
              {isKo ? '서버 자료 보호 · 백업 및 복원' : 'Server Data Backup & Restore'}
            </h3>
            <span
              className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${
                autoEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                  : 'bg-slate-500/15 border-slate-500/30 text-slate-400'
              }`}
            >
              {autoEnabled
                ? isKo
                  ? `자동 백업 켜짐 · ${clampedBadgeInterval}시간`
                  : `Auto Backup On · ${clampedBadgeInterval}h`
                : isKo
                ? '자동 백업 꺼짐'
                : 'Auto Backup Off'}
            </span>
          </div>
          <p className={`text-xs ${mutedText}`}>
            {isKo
              ? 'SHA-256 무결성 검증이 포함된 단일 압축 번들(.ahbibak.gz)로 보관하며, 복원 직전 항상 안전 백업을 자동 생성합니다. 공유 키 해시는 백업 파일에서 제외됩니다.'
              : 'Stores verified .ahbibak.gz bundles with SHA-256 integrity checks and takes a safety snapshot before every restore.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleBackupNow()}
            data-testid="server-backup-now-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            <span>{isKo ? '지금 백업' : 'Backup Now'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExportFile()}
            className={secondaryBtn}
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
            <span>{isKo ? '외부 파일로 저장' : 'Export File'}</span>
          </button>
          <div className="inline-flex items-center gap-1">
            <select
              aria-label={isKo ? '외부 파일 복원 방식' : 'Import restore mode'}
              className={inputClass}
              value={importMode}
              onChange={(e) => setImportMode(e.target.value === 'replace' ? 'replace' : 'merge')}
            >
              <option value="merge">{isKo ? '안전 병합' : 'Merge'}</option>
              <option value="replace">{isKo ? '전체 교체' : 'Replace'}</option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleImportFile()}
              className={secondaryBtn}
            >
              <HardDriveUpload className="w-3.5 h-3.5" />
              <span>{isKo ? '백업 파일 복원' : 'Import & Restore'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick Status Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'}`}>
          <div className={`text-[10.5px] ${mutedText}`}>{isKo ? '마지막 백업 시각' : 'Last Backup'}</div>
          <div className="text-xs font-bold font-mono mt-0.5">{formatLocalStamp(backupStatus?.lastBackupAt)}</div>
        </div>
        <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'}`}>
          <div className={`text-[10.5px] ${mutedText}`}>{isKo ? '보관 스냅샷 / 용량' : 'Snapshots / Size'}</div>
          <div className="text-xs font-bold tabular-nums mt-0.5">
            {items.length}
            {isKo ? '개' : ''} · {formatBytesCompact(totalBytes)}
          </div>
        </div>
        <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'}`}>
          <div className={`text-[10.5px] ${mutedText}`}>{isKo ? '백업 저장 폴더' : 'Backup Folder'}</div>
          <div className="text-[11px] font-mono truncate mt-0.5" title={effectiveDir}>
            {effectiveDir || '-'}
          </div>
        </div>
      </div>

      {/* Auto-Backup Policy Row */}
      <div
        className={`pt-3 border-t flex flex-wrap items-end gap-2.5 ${
          isLight ? 'border-slate-200' : 'border-white/10'
        }`}
      >
        <label className="inline-flex items-center gap-1.5 text-xs pb-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoEnabled}
            onChange={(e) => setAutoEnabled(e.target.checked)}
          />
          <span className="font-semibold">{isKo ? '자동 백업 사용' : 'Auto backup'}</span>
        </label>
        <label className="space-y-1">
          <span className={`block text-[10.5px] font-semibold ${mutedText}`}>
            {isKo ? '주기 (시간, 1~168)' : 'Interval (h)'}
          </span>
          <input
            type="number"
            min={1}
            max={168}
            className={`${inputClass} w-24`}
            value={intervalHours}
            onChange={(e) => setIntervalHours(Number(e.target.value) || 24)}
          />
        </label>
        <label className="space-y-1">
          <span className={`block text-[10.5px] font-semibold ${mutedText}`}>
            {isKo ? '보관 개수 (1~100)' : 'Keep Count'}
          </span>
          <input
            type="number"
            min={1}
            max={100}
            className={`${inputClass} w-24`}
            value={keepCount}
            onChange={(e) => setKeepCount(Number(e.target.value) || 14)}
          />
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSaveSettings()}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          {isKo ? '백업 설정 저장' : 'Save Policy'}
        </button>
        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
          <button type="button" disabled={busy} onClick={() => void handleChooseDir()} className={secondaryBtn}>
            <FolderOpen className="w-3.5 h-3.5" />
            <span>{isKo ? '폴더 변경' : 'Change Folder'}</span>
          </button>
          {backupStatus?.backupDir && (
            <button type="button" disabled={busy} onClick={() => void handleResetDir()} className={secondaryBtn}>
              {isKo ? '기본 경로' : 'Default'}
            </button>
          )}
          <button
            type="button"
            disabled={listLoading}
            onClick={() => void loadBackups()}
            className={secondaryBtn}
            aria-label={isKo ? '백업 목록 새로고침' : 'Refresh backups'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${listLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Inline 2-step Confirmation Bar */}
      {confirmAction && (
        <div
          data-testid="server-backup-confirm-bar"
          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
            confirmAction.kind === 'delete' || confirmAction.kind === 'replace'
              ? isLight
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
              : isLight
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="break-all">
              {confirmAction.kind === 'delete'
                ? isKo
                  ? `백업 파일 [${confirmAction.filename}]을(를) 영구 삭제할까요?`
                  : `Permanently delete backup [${confirmAction.filename}]?`
                : confirmAction.kind === 'replace'
                ? isKo
                  ? `전체 교체 복원: 현재 보고서를 [${confirmAction.filename}] 시점으로 대체합니다. (복원 전 안전 백업이 자동 생성됩니다)`
                  : `Full replace restore from [${confirmAction.filename}]? A safety backup will be created first.`
                : isKo
                ? `안전 병합 복원: 기존 보고서를 유지하면서 [${confirmAction.filename}]의 누락·최신 항목을 병합할까요?`
                : `Merge restore missing/newer records from [${confirmAction.filename}]?`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className={secondaryBtn}
            >
              {isKo ? '취소' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void executeConfirmedAction()}
              className={`px-3 py-1.5 rounded-lg text-white text-xs font-bold cursor-pointer disabled:opacity-50 ${
                confirmAction.kind === 'delete' || confirmAction.kind === 'replace'
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : 'bg-amber-600 hover:bg-amber-500'
              }`}
            >
              {isKo ? '실행 확인' : 'Confirm'}
            </button>
          </div>
        </div>
      )}

      {/* Backup Snapshots Table */}
      {items.length === 0 ? (
        <p className={`py-5 text-center text-xs ${mutedText}`}>
          {isKo
            ? '저장된 백업 스냅샷이 없습니다. [지금 백업]으로 첫 보호 시점을 만들어 보세요.'
            : 'No backup snapshots yet. Click Backup Now to create one.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className={`border-b text-left ${isLight ? 'border-slate-200 text-slate-600' : 'border-white/10 text-slate-400'}`}>
                <th className="py-2 px-2 font-semibold">{isKo ? '구분' : 'Type'}</th>
                <th className="py-2 px-2 font-semibold">{isKo ? '스냅샷 파일 / 체크섬' : 'Snapshot / SHA-256'}</th>
                <th className="py-2 px-2 font-semibold">{isKo ? '건수' : 'Records'}</th>
                <th className="py-2 px-2 font-semibold">{isKo ? '용량' : 'Size'}</th>
                <th className="py-2 px-2 font-semibold">{isKo ? '생성 시각' : 'Created'}</th>
                <th className="py-2 px-2 font-semibold">{isKo ? '무결성' : 'Status'}</th>
                <th className="py-2 px-2 text-right font-semibold">{isKo ? '작업' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.filename}
                  className={`border-b ${isLight ? 'border-slate-100 hover:bg-slate-50' : 'border-white/5 hover:bg-white/5'}`}
                >
                  <td className="py-2 px-2 whitespace-nowrap">{renderReasonBadge(item.reason)}</td>
                  <td className="py-2 px-2 min-w-[210px]">
                    <div className="font-mono text-[11px] font-semibold truncate max-w-xs" title={item.filename}>
                      {item.filename}
                    </div>
                    {item.checksumShort && (
                      <div className={`text-[10px] font-mono ${mutedText}`}>sha256: {item.checksumShort}…</div>
                    )}
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap tabular-nums font-semibold">
                    {item.recordCount}
                    {isKo ? '건' : ''}
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap font-mono text-[10.5px]">
                    {formatBytesCompact(item.sizeBytes)}
                  </td>
                  <td className={`py-2 px-2 whitespace-nowrap text-[10.5px] ${mutedText}`}>
                    {formatLocalStamp(item.createdAt)}
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap">
                    {item.valid ? (
                      <span className="inline-flex items-center gap-1 text-emerald-500 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isKo ? '정상' : 'OK'}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-500 text-[11px] font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{isKo ? '손상' : 'Invalid'}</span>
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-2 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy || !item.valid}
                        onClick={() => setConfirmAction({ filename: item.filename, kind: 'merge' })}
                        className={secondaryBtn}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isKo ? '병합 복원' : 'Merge'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy || !item.valid}
                        onClick={() => setConfirmAction({ filename: item.filename, kind: 'replace' })}
                        className={secondaryBtn}
                      >
                        <span>{isKo ? '전체 복원' : 'Replace'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmAction({ filename: item.filename, kind: 'delete' })}
                        className="p-1.5 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer disabled:opacity-40"
                        aria-label={isKo ? '백업 삭제' : 'Delete backup'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ServerBackupCard;
