import React, { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Database,
  HardDrive,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Wrench,
  X,
  AlertTriangle
} from 'lucide-react';
import type { WinpeDriveInfo } from '@/store/useAppStore';
import type { HiveFinding, OfflineHiveAuditReport } from '@/services/offlineHiveDiagnostics';

export interface HiveRepairRuntimeState {
  status: 'idle' | 'running' | 'done' | 'error';
  message?: string;
}

interface OfflineHiveAuditDrawerProps {
  isLight: boolean;
  isKo: boolean;
  isBusy: boolean;
  isExecuting: boolean;
  isLive: boolean;
  isWinPE: boolean;
  targetDrive: string;
  bootDrive: string;
  driveOptions: WinpeDriveInfo[];
  isRefreshingDrives: boolean;
  onRefreshDrives: () => Promise<void>;
  onSelectDrive: (driveLetter: string) => void;
  onProbeManualDrive: (driveLetter: string) => Promise<{ ok: boolean; message: string }>;
  hiveReport: OfflineHiveAuditReport | null;
  isAuditingHive: boolean;
  isBackingUpHives: boolean;
  isRepairingAllHives: boolean;
  hiveBackupFeedback: { ok: boolean; text: string } | null;
  onRunHiveAudit: (driveOverride?: string) => Promise<void>;
  onBackupHives: () => Promise<void>;
  onRunHiveRepair: (finding: HiveFinding) => Promise<void>;
  onRepairAllFindings: () => Promise<void>;
  repairStates: Record<string, HiveRepairRuntimeState>;
  onClose: () => void;
}

export const OfflineHiveAuditDrawer: React.FC<OfflineHiveAuditDrawerProps> = ({
  isLight,
  isKo,
  isBusy,
  isExecuting,
  isLive,
  isWinPE,
  targetDrive,
  bootDrive,
  driveOptions,
  isRefreshingDrives,
  onRefreshDrives,
  onSelectDrive,
  onProbeManualDrive,
  hiveReport,
  isAuditingHive,
  isBackingUpHives,
  isRepairingAllHives,
  hiveBackupFeedback,
  onRunHiveAudit,
  onBackupHives,
  onRunHiveRepair,
  onRepairAllFindings,
  repairStates,
  onClose
}) => {
  const [manualLetter, setManualLetter] = useState<string>('');
  const [manualFeedback, setManualFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isProbingManual, setIsProbingManual] = useState<boolean>(false);

  const normalizedTarget = targetDrive.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
  const normalizedBoot = bootDrive.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
  const isTargetOffline = isWinPE || (isLive && normalizedTarget !== normalizedBoot);

  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const cardBg = isLight ? 'bg-white border-slate-200' : 'bg-slate-900/75 border-white/10';
  const subBg = isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10';
  const globalLocked = isBusy || isExecuting || isAuditingHive || isBackingUpHives || isRepairingAllHives;

  const handleManualCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const letter = manualLetter.trim().replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 1);
    if (!letter || globalLocked || isProbingManual) return;
    setIsProbingManual(true);
    setManualFeedback(null);
    try {
      const res = await onProbeManualDrive(letter);
      setManualFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setManualLetter('');
      }
    } finally {
      setIsProbingManual(false);
    }
  };

  return (
    <section
      aria-label={isKo ? '오프라인 Windows 드라이브 및 레지스트리 하이브 마운트 진단' : 'Offline Windows Drive & Registry Hive Mount Audit'}
      className={`rounded-2xl border p-4 space-y-4 ${
        isLight ? 'bg-indigo-50/40 border-indigo-200/90 text-slate-900' : 'bg-slate-900/80 border-indigo-500/25 text-slate-100'
      }`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isLight ? 'bg-indigo-600 text-white' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
            }`}
          >
            <Database className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 className="text-sm font-bold tracking-tight">
                {isKo ? '오프라인 Windows 드라이브 · 레지스트리 하이브 마운트 진단' : 'Offline Windows Drive & Registry Hive Mount Audit'}
              </h3>
              <span className={`text-[11px] font-mono tabular-nums ${isTargetOffline ? (isLight ? 'text-amber-700 font-semibold' : 'text-amber-300 font-semibold') : mutedText}`}>
                · {normalizedTarget}: {isTargetOffline ? (isKo ? '(오프라인 reg load 마운트 대상)' : '(Offline Hive Mount Target)') : (isKo ? '(실시간 부팅 OS)' : '(Active Booted OS)')}
              </span>
            </div>
            <p className={`text-xs mt-0.5 leading-relaxed ${mutedText}`}>
              {isKo
                ? '선택한 Windows 볼륨의 System32\\config\\SYSTEM · SOFTWARE · SAM 하이브를 임시 마운트(reg load)하여 부팅 드라이버·서비스 비활성·CBS·Winlogon·덤프 설정을 정밀 검증하고 안전 언로드합니다.'
                : 'Temporarily mounts System32\\config\\SYSTEM, SOFTWARE & SAM hives from the selected Windows volume to audit boot storage drivers, disabled services, CBS locks, Winlogon & CrashControl, then cleanly unloads.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={globalLocked}
            onClick={() => void onBackupHives()}
            title={isKo ? 'SYSTEM·SOFTWARE 하이브 파일을 수정 전 안전 스냅샷으로 백업합니다' : 'Backup SYSTEM & SOFTWARE hives before modification'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
              isLight ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            {isBackingUpHives ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
            <span>{isBackingUpHives ? (isKo ? '백업 중...' : 'Backing up...') : (isKo ? '하이브 안전 백업' : 'Backup Hives')}</span>
          </button>
          <button
            type="button"
            disabled={globalLocked}
            onClick={() => void onRunHiveAudit()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50"
          >
            {isAuditingHive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isAuditingHive ? (isKo ? '하이브 마운트 점검 중...' : 'Auditing Hives...') : (isKo ? '하이브 마운트 진단 실행' : 'Run Hive Mount Audit')}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={isKo ? '하이브 진단 패널 닫기' : 'Close Hive Audit Panel'}
            className={`p-2 min-h-[36px] min-w-[36px] rounded-xl border cursor-pointer transition-colors ${
              isLight ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {hiveBackupFeedback && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs font-medium ${
            hiveBackupFeedback.ok
              ? isLight
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-emerald-950/35 border-emerald-500/30 text-emerald-300'
              : isLight
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/35 border-rose-500/30 text-rose-300'
          }`}
        >
          {hiveBackupFeedback.text}
        </div>
      )}

      {/* Offline Drive Selector Cards + Manual Probe */}
      <div className={`rounded-xl border p-3 space-y-2.5 ${cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold flex items-center gap-1.5">
            <HardDrive className={`w-3.5 h-3.5 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
            <span>{isKo ? '진단 대상 Windows 드라이브 선택' : 'Select Target Windows Volume'}</span>
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={(e) => void handleManualCheck(e)} className="inline-flex items-center gap-1.5">
              <input
                type="text"
                maxLength={2}
                value={manualLetter}
                onChange={(e) => setManualLetter(e.target.value.toUpperCase())}
                placeholder={isKo ? '문자 (예: D)' : 'Letter (D)'}
                aria-label={isKo ? '수동 드라이브 문자 입력' : 'Manual drive letter'}
                disabled={globalLocked || isProbingManual}
                className={`w-24 px-2 py-1 min-h-[30px] rounded-lg border text-xs font-mono uppercase outline-none ${
                  isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-white/15 text-slate-100'
                }`}
              />
              <button
                type="submit"
                disabled={!manualLetter.trim() || globalLocked || isProbingManual}
                className={`px-2.5 py-1 min-h-[30px] rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                  isLight ? 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                {isProbingManual ? (isKo ? '확인 중...' : 'Checking...') : (isKo ? '수동 지정' : 'Attach Drive')}
              </button>
            </form>

            <button
              type="button"
              disabled={globalLocked || isRefreshingDrives}
              onClick={() => void onRefreshDrives()}
              className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <RefreshCw className={`w-3 h-3 ${isRefreshingDrives ? 'animate-spin' : ''}`} />
              <span>{isKo ? '볼륨 재탐색' : 'Refresh Volumes'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {driveOptions.map((d) => {
            const drv = d.drive.replace(/[^A-Za-z]/g, '').toUpperCase();
            const isSelected = drv === normalizedTarget;
            const isBootedDrv = isLive && !isWinPE && (d.isBooted ?? drv === normalizedBoot);
            return (
              <button
                key={drv}
                type="button"
                disabled={globalLocked}
                onClick={() => {
                  onSelectDrive(drv);
                  void onRunHiveAudit(drv);
                }}
                className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer disabled:opacity-60 ${
                  isSelected
                    ? isLight
                      ? 'bg-indigo-50 border-indigo-500 ring-1 ring-indigo-500/30'
                      : 'bg-indigo-500/15 border-indigo-400 ring-1 ring-indigo-400/30'
                    : isLight
                    ? 'bg-slate-50 border-slate-200 hover:border-slate-300'
                    : 'bg-slate-950/60 border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold">
                    {drv}: {d.name}
                  </span>
                  <span
                    className={`text-[10px] font-mono font-semibold ${
                      isBootedDrv
                        ? isLight ? 'text-emerald-700' : 'text-emerald-400'
                        : d.hiveReady === false
                        ? isLight ? 'text-rose-700' : 'text-rose-400'
                        : isLight ? 'text-amber-700' : 'text-amber-300'
                    }`}
                  >
                    {isBootedDrv
                      ? (isKo ? '현재 부팅 OS' : 'Live Boot')
                      : d.hiveReady === false
                      ? (isKo ? '하이브 미확인' : 'No Hives')
                      : (isKo ? '오프라인 하이브 준비' : 'Offline Hive Ready')}
                  </span>
                </div>
                <div className={`text-[11px] font-mono tabular-nums mt-1 ${mutedText}`}>
                  {[
                    d.version && d.version !== 'Active' ? d.version : null,
                    d.volumeLabel ? `[${d.volumeLabel}]` : null,
                    typeof d.freeGb === 'number' && typeof d.totalGb === 'number' && d.totalGb > 0
                      ? `${d.freeGb}/${d.totalGb}GB`
                      : null,
                    d.busType && d.busType !== 'Fixed' ? d.busType : null
                  ]
                    .filter(Boolean)
                    .join(' · ') || (isKo ? `${drv}:\\Windows 설치 볼륨` : `${drv}:\\Windows volume`)}
                </div>
              </button>
            );
          })}
        </div>

        {manualFeedback && (
          <div className={`text-xs font-medium ${manualFeedback.ok ? (isLight ? 'text-emerald-700' : 'text-emerald-400') : (isLight ? 'text-rose-700' : 'text-rose-400')}`}>
            {manualFeedback.text}
          </div>
        )}
      </div>

      {/* Hive Audit Report */}
      {hiveReport && (
        <div className="space-y-3">
          {/* OS Telemetry + Mount Status Strip */}
          <div className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums ${subBg}`}>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-bold">
                {hiveReport.targetDrive} {hiveReport.osInfo.productName}
                {hiveReport.osInfo.displayVersion ? ` ${hiveReport.osInfo.displayVersion}` : ''}
                {hiveReport.osInfo.currentBuild ? ` (Build ${hiveReport.osInfo.currentBuild}${hiveReport.osInfo.ubr ? `.${hiveReport.osInfo.ubr}` : ''})` : ''}
              </span>
              <span aria-hidden="true" className={mutedText}>·</span>
              <span className={mutedText}>{hiveReport.osInfo.activeControlSet}</span>
              <span aria-hidden="true" className={mutedText}>·</span>
              <span className={hiveReport.mountSummary.unloadVerified ? (isLight ? 'text-emerald-700' : 'text-emerald-400') : (isLight ? 'text-amber-700' : 'text-amber-400')}>
                {hiveReport.mode === 'offline_mount'
                  ? hiveReport.mountSummary.unloadVerified
                    ? (isKo ? 'reg load / unload 검증 완료' : 'reg load / unload verified')
                    : (isKo ? '언로드 경고 확인' : 'Unload warning')
                  : hiveReport.mode === 'live_direct'
                  ? (isKo ? '실시간 HKLM 직접 조회' : 'Live HKLM Direct')
                  : (isKo ? '미리보기 시뮬레이션' : 'Preview Simulation')}
              </span>
            </div>
            <span className={mutedText}>{hiveReport.timestamp} · {(hiveReport.durationMs / 1000).toFixed(2)}s</span>
          </div>

          {/* 5 Registry Hive Files Status Strip */}
          {hiveReport.hiveFiles.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {hiveReport.hiveFiles.map((hf) => {
                const statusTone =
                  hf.mountStatus === 'mounted_ok'
                    ? isLight ? 'text-emerald-700' : 'text-emerald-400'
                    : hf.mountStatus === 'mount_failed' || hf.mountStatus === 'missing'
                    ? isLight ? 'text-rose-700' : 'text-rose-400'
                    : isLight ? 'text-sky-700' : 'text-sky-300';
                const statusLabel =
                  hf.mountStatus === 'mounted_ok'
                    ? (isKo ? '마운트 검증됨' : 'Mounted OK')
                    : hf.mountStatus === 'live_locked'
                    ? (isKo ? '실행 중 OS 사용' : 'Active Kernel')
                    : hf.mountStatus === 'mount_failed'
                    ? (isKo ? '마운트 실패' : 'Mount Failed')
                    : hf.mountStatus === 'missing'
                    ? (isKo ? '파일 없음' : 'Missing')
                    : (isKo ? '파일 정상' : 'File Ready');
                return (
                  <div key={hf.name} className={`rounded-xl border p-2.5 text-xs ${cardBg}`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold">{hf.name}</span>
                      <span className="font-mono text-[11px] tabular-nums opacity-80">{hf.exists ? `${hf.sizeMb}MB` : '-'}</span>
                    </div>
                    <div className={`text-[11px] font-semibold mt-1 ${statusTone}`}>{statusLabel}</div>
                    {hf.exists && (
                      <div className={`text-[10px] mt-0.5 ${mutedText}`}>
                        {hf.hasDirtyLogs ? (isKo ? 'LOG1/2 있음' : 'LOG1/2') : (isKo ? '클린' : 'Clean')}
                        {hf.regBackExists ? ' · RegBack' : ''}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Diagnostic Checks Table */}
          <div className={`rounded-xl border divide-y ${cardBg} ${isLight ? 'divide-slate-200' : 'divide-white/10'}`}>
            {hiveReport.checks.map((chk) => (
              <div key={chk.id} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-start gap-2 min-w-0">
                  {chk.status === 'passed' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  ) : chk.status === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold">
                      <span className={`font-mono text-[10px] mr-1.5 ${mutedText}`}>[{chk.hive}]</span>
                      {isKo ? chk.labelKo : chk.labelEn}
                    </div>
                    <div className={`font-mono text-[11px] truncate ${mutedText}`}>{chk.keyPath}</div>
                  </div>
                </div>
                <div
                  className={`font-mono text-xs shrink-0 ${
                    chk.status === 'failed'
                      ? isLight ? 'text-rose-700 font-bold' : 'text-rose-400 font-bold'
                      : chk.status === 'warning'
                      ? isLight ? 'text-amber-700 font-semibold' : 'text-amber-300 font-semibold'
                      : isLight ? 'text-emerald-700' : 'text-emerald-400'
                  }`}
                >
                  {isKo ? chk.measuredKo : chk.measuredEn}
                </div>
              </div>
            ))}
          </div>

          {/* Actionable Findings & Offline Hive Repairs */}
          {hiveReport.findings.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {isKo
                      ? `감지된 손상 · 이상 레지스트리 키 (${hiveReport.findings.length}건)`
                      : `Detected Damaged / Abnormal Registry Keys (${hiveReport.findings.length})`}
                  </span>
                </div>
                {hiveReport.findings.some((f) => f.offlineRepairable) && (
                  <button
                    type="button"
                    disabled={globalLocked}
                    onClick={() => void onRepairAllFindings()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[32px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {isRepairingAllHives ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
                    <span>
                      {isRepairingAllHives
                        ? (isKo ? '백업 및 일괄 복구 중...' : 'Backing up & repairing...')
                        : (isKo ? '백업 후 이상 키 일괄 복구' : 'Backup & Repair All Keys')}
                    </span>
                  </button>
                )}
              </div>
              {hiveReport.findings.map((f) => {
                const st = repairStates[f.id]?.status || 'idle';
                const msg = repairStates[f.id]?.message;
                return (
                  <div key={f.id} className={`rounded-xl border p-3 space-y-2 ${cardBg}`}>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-bold">
                          <span className={f.severity === 'critical' ? 'text-rose-500 mr-1.5' : 'text-amber-500 mr-1.5'}>
                            [{f.hive} · {f.severity.toUpperCase()}]
                          </span>
                          {isKo ? f.titleKo : f.titleEn}
                        </div>
                        <div className={`text-[11px] font-mono ${mutedText}`}>{isKo ? f.evidenceKo : f.evidenceEn}</div>
                        <div className={`text-xs ${mutedText}`}>{isKo ? f.impactKo : f.impactEn}</div>
                      </div>
                      {f.offlineRepairable && (
                        <button
                          type="button"
                          disabled={globalLocked || st === 'running'}
                          onClick={() => void onRunHiveRepair(f)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                        >
                          {st === 'running' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
                          <span>{isKo ? f.repairLabelKo : f.repairLabelEn}</span>
                        </button>
                      )}
                    </div>
                    {msg && (
                      <div className={`text-xs font-medium ${st === 'done' ? (isLight ? 'text-emerald-700' : 'text-emerald-400') : (isLight ? 'text-rose-700' : 'text-rose-400')}`}>
                        {msg}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
