import React, { useState } from 'react';
import {
  History,
  RotateCcw,
  Trash2,
  X,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ExternalLink
} from 'lucide-react';
import {
  RollbackSnapshotEntry,
  RollbackExecutionResult,
  executeOneClickRollback,
  deleteRollbackSnapshot,
  clearRollbackSnapshots,
  launchWindowsSystemRestoreUi
} from '@/services/rollbackService';

interface RollbackManagerDrawerProps {
  isOpen: boolean;
  isKo: boolean;
  snapshots: RollbackSnapshotEntry[];
  onSnapshotsChange: (next: RollbackSnapshotEntry[]) => void;
  onClose: () => void;
}

export const RollbackManagerDrawer: React.FC<RollbackManagerDrawerProps> = ({
  isOpen,
  isKo,
  snapshots,
  onSnapshotsChange,
  onClose
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(snapshots[0]?.id || null);
  const [confirmRollbackId, setConfirmRollbackId] = useState<string | null>(null);
  const [executingId, setExecutingId] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<RollbackExecutionResult | null>(null);

  if (!isOpen) return null;

  const handleRollback = async (snapshotId: string) => {
    setExecutingId(snapshotId);
    setConfirmRollbackId(null);
    try {
      const res = await executeOneClickRollback(snapshotId, isKo);
      setLastResult(res);
      const refreshedRaw = localStorage.getItem('ahbi_barofix_rollback_snapshots_v1');
      if (refreshedRaw) {
        onSnapshotsChange(JSON.parse(refreshedRaw));
      }
    } finally {
      setExecutingId(null);
    }
  };

  const handleDelete = (snapshotId: string) => {
    const next = deleteRollbackSnapshot(snapshotId);
    onSnapshotsChange(next);
  };

  const handleClearAll = () => {
    const next = clearRollbackSnapshots();
    onSnapshotsChange(next);
    setLastResult(null);
  };

  const handleOpenRstrui = async () => {
    const res = await launchWindowsSystemRestoreUi();
    setLastResult({
      success: res.success,
      snapshotId: 'rstrui',
      restoredRegCount: 0,
      restoredServiceCount: 0,
      message: res.message
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <History className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {isKo ? '자동 백업 · 원클릭 롤백 관리' : 'Pre-Fix Backup & 1-Click Rollback'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {isKo
                  ? `저장된 스냅샷 ${snapshots.length}건 · 일괄 복구 직전 레지스트리(.reg) 및 서비스 시작유형 자동 보관`
                  : `${snapshots.length} snapshot(s) · Captures .reg exports & service states before batch fixes`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenRstrui}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {isKo ? '시스템 복원 (rstrui)' : 'System Restore'}
            </button>
            {snapshots.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isKo ? '전체 삭제' : 'Clear All'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={isKo ? '닫기' : 'Close'}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Execution result notice */}
        {lastResult && (
          <div
            className={`px-5 py-2.5 text-xs border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 ${
              lastResult.success
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
            }`}
          >
            {lastResult.success ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span>{lastResult.message}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {snapshots.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {isKo ? '저장된 사전 복구 스냅샷이 아직 없습니다' : 'No pre-fix rollback snapshots yet'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                {isKo
                  ? '일괄 복구를 실행할 때마다 변경될 레지스트리 키(.reg)와 서비스 시작 상태가 이곳에 자동 보관됩니다.'
                  : 'Running a batch repair automatically snapshots affected registry keys (.reg) and service states here.'}
              </p>
            </div>
          ) : (
            snapshots.map((snap) => {
              const isExpanded = expandedId === snap.id;
              const isConfirming = confirmRollbackId === snap.id;
              const isRunning = executingId === snap.id;
              const exportedRegs = snap.regBackups.filter((r) => r.exported);
              const dateText = new Date(snap.createdAt).toLocaleString();

              return (
                <div
                  key={snap.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                >
                  <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : snap.id)}
                      className="flex items-start gap-2 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {snap.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums flex flex-wrap items-center gap-x-1.5">
                          <span>{dateText}</span>
                          <span>·</span>
                          <span>
                            {isKo ? `대상 ${snap.issueCount}건` : `${snap.issueCount} issue(s)`}
                          </span>
                          <span>·</span>
                          <span>
                            {isKo
                              ? `레지스트리 ${exportedRegs.length}개 · 서비스 ${snap.serviceSnapshots.length}개`
                              : `${exportedRegs.length} .reg · ${snap.serviceSnapshots.length} service(s)`}
                          </span>
                          {snap.rolledBackAt && (
                            <>
                              <span>·</span>
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                {isKo ? '롤백 적용됨' : 'Rolled back'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isRunning}
                            onClick={() => handleRollback(snap.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {isKo ? '되돌리기 확정' : 'Confirm Rollback'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRollbackId(null)}
                            className="px-2 py-1.5 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {isKo ? '취소' : 'Cancel'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => setConfirmRollbackId(snap.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                        >
                          <RotateCcw className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
                          {isRunning
                            ? isKo
                              ? '복원 중...'
                              : 'Restoring...'
                            : isKo
                            ? '원클릭 롤백'
                            : '1-Click Rollback'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(snap.id)}
                        aria-label={isKo ? '스냅샷 삭제' : 'Delete snapshot'}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/40 space-y-2.5 text-xs">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isKo ? '포함된 복구 키:' : 'Included Fix Keys:'}{' '}
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {snap.fixKeys.join(', ')}
                        </span>
                      </div>

                      {snap.regBackups.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            {isKo ? '보관된 레지스트리 백업 (.reg)' : 'Captured Registry Backups (.reg)'}
                          </div>
                          <ul className="space-y-1">
                            {snap.regBackups.map((rb, idx) => (
                              <li
                                key={idx}
                                className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all"
                              >
                                {rb.regKey} → {rb.filePath}{' '}
                                <span className={rb.exported ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}>
                                  ({rb.exported ? 'OK' : 'Metadata'})
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {snap.serviceSnapshots.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            {isKo ? '보관된 서비스 시작 유형 스냅샷' : 'Captured Service Startup States'}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                            {snap.serviceSnapshots.map((svc) => (
                              <div
                                key={svc.serviceName}
                                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                              >
                                {svc.serviceName}: {svc.startMode} · {svc.status}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {snap.rollbackResultMessage && (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 pt-1">
                          {snap.rollbackResultMessage}
                        </div>
                      )}
                    </div>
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
