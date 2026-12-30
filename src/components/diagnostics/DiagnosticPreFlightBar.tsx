import React from 'react';
import {
  Cpu,
  Database,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck
} from 'lucide-react';
import type { RuntimeScanContext } from '@/services/windowsAutoScanner';
import type { WinpeDriveInfo } from '@/store/useAppStore';

interface DiagnosticPreFlightBarProps {
  isLight: boolean;
  isKo: boolean;
  mutedText: string;
  runtimeCtx: RuntimeScanContext;
  isAdmin: boolean | null;
  isBootstrapReady: boolean;
  hasPowerShell: boolean | null;
  isBusy: boolean;
  isExecuting: boolean;
  isRefreshingDrives: boolean;
  isAuditingHive: boolean;
  targetDrive: string;
  driveOptions: WinpeDriveInfo[];
  autoScanOnLaunch: boolean;
  onSelectTargetDrive: (driveLetter: string) => void;
  onRefreshDrives: () => void;
  onRunHiveAudit: () => void;
  onToggleAutoScanOnLaunch: (checked: boolean) => void;
}

export const DiagnosticPreFlightBar: React.FC<DiagnosticPreFlightBarProps> = ({
  isLight,
  isKo,
  mutedText,
  runtimeCtx,
  isAdmin,
  isBootstrapReady,
  hasPowerShell,
  isBusy,
  isExecuting,
  isRefreshingDrives,
  isAuditingHive,
  targetDrive,
  driveOptions,
  autoScanOnLaunch,
  onSelectTargetDrive,
  onRefreshDrives,
  onRunHiveAudit,
  onToggleAutoScanOnLaunch
}) => {
  return (
    <div
      aria-label={isKo ? '사전 점검 및 대상 드라이브 설정' : 'Pre-flight Readiness & Target Drive'}
      className={`px-3.5 py-2.5 rounded-xl border flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs ${
        isLight
          ? 'bg-slate-50/90 border-slate-200 text-slate-800'
          : 'bg-slate-950/60 border-white/10 text-slate-200'
      }`}
    >
      {/* Readiness Status Readout Strip (zero pills, icon + text + · separators) */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0 flex-1">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          {runtimeCtx.isOfflineTarget ? (
            <HardDrive className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
          ) : (
            <Cpu className={`w-3.5 h-3.5 shrink-0 ${runtimeCtx.isLive ? 'text-emerald-500' : 'text-sky-500'}`} />
          )}
          <span>
            {runtimeCtx.isWinPE
              ? isKo
                ? `WinPE 오프라인 (${runtimeCtx.targetDrive})`
                : `WinPE Offline (${runtimeCtx.targetDrive})`
              : runtimeCtx.isOfflineTarget
              ? isKo
                ? `보조 OS 오프라인 점검 (${runtimeCtx.targetDrive} · 부팅 ${runtimeCtx.bootDrive})`
                : `Multi-Boot Offline (${runtimeCtx.targetDrive} · Boot ${runtimeCtx.bootDrive})`
              : runtimeCtx.isLive
              ? isKo
                ? `실시간 Windows (${runtimeCtx.bootDrive})`
                : `Live Windows (${runtimeCtx.bootDrive})`
              : isKo
              ? `미리보기 모드 (${runtimeCtx.targetDrive})`
              : `Preview Mode (${runtimeCtx.targetDrive})`}
          </span>
        </span>

        <span aria-hidden="true" className={mutedText}>·</span>

        <span className="inline-flex items-center gap-1.5">
          {!runtimeCtx.isLive ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span>{isKo ? '시뮬레이션 권한' : 'Preview Context'}</span>
            </>
          ) : isAdmin === false ? (
            <>
              <ShieldAlert className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
              <span className={isLight ? 'text-amber-800 font-semibold' : 'text-amber-300 font-semibold'}>
                {isKo ? '표준 사용자 (스캔 가능 · 일부 복구 제한)' : 'Standard User (Scan OK · Admin for fixes)'}
              </span>
            </>
          ) : isAdmin === true ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>{isKo ? '관리자 권한 준비' : 'Admin Elevated'}</span>
            </>
          ) : (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 opacity-70" />
              <span>{isKo ? '권한 확인 중' : 'Checking Elevation'}</span>
            </>
          )}
        </span>

        <span aria-hidden="true" className={mutedText}>·</span>

        <span className={`inline-flex items-center gap-1.5 font-mono tabular-nums ${mutedText}`}>
          <span>
            {!runtimeCtx.isLive
              ? isKo
                ? '웹 미리보기 프로브'
                : 'Web Preview Probes'
              : !isBootstrapReady
              ? isKo
                ? '엔진 초기화 중...'
                : 'Bootstrapping Engine...'
              : hasPowerShell === false
              ? isKo
                ? 'CMD 폴백 엔진'
                : 'CMD Fallback'
              : isKo
              ? 'PowerShell + DISM 준비'
              : 'PowerShell + DISM Ready'}
          </span>
        </span>

        {runtimeCtx.isLive && !runtimeCtx.isOfflineTarget && runtimeCtx.isWindowsHome && (
          <>
            <span aria-hidden="true" className={mutedText}>·</span>
            <span
              data-testid="preflight-windows-home-notice"
              className={`inline-flex items-center gap-1 font-semibold ${
                isLight ? 'text-teal-700' : 'text-teal-400'
              }`}
            >
              <span>
                {isKo
                  ? `Windows Home (${runtimeCtx.editionId || 'Core'}) 호환 모드`
                  : `Windows Home (${runtimeCtx.editionId || 'Core'}) Compat`}
              </span>
            </span>
          </>
        )}
      </div>

      {/* Target OS Drive Selector + Re-detect + Startup Auto-Scan Opt-In */}
      <div className="flex flex-wrap items-center gap-2 xl:justify-end">
        <div className="inline-flex items-center gap-1.5">
          <label
            htmlFor="autoscan-target-drive"
            className={`text-[11px] font-semibold whitespace-nowrap ${mutedText}`}
          >
            {isKo ? '대상 OS:' : 'Target OS:'}
          </label>
          <select
            id="autoscan-target-drive"
            disabled={isBusy}
            value={targetDrive.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C'}
            onChange={(e) => onSelectTargetDrive(e.target.value)}
            className={`px-2.5 py-1 min-h-[34px] rounded-lg border text-xs font-mono tabular-nums outline-none cursor-pointer disabled:opacity-50 ${
              isLight
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-slate-900 border-white/15 text-slate-100'
            }`}
          >
            {driveOptions.map((d) => {
              const drv = d.drive.replace(/[^A-Za-z]/g, '').toUpperCase();
              const isBootedLive =
                runtimeCtx.isLive && !runtimeCtx.isWinPE && `${drv}:` === runtimeCtx.bootDrive;
              const verTag = d.version && d.version !== 'Active' ? ` ${d.version}` : '';
              const roleTag = isBootedLive
                ? isKo
                  ? ' · 부팅됨'
                  : ' · Booted'
                : d.hiveReady
                ? isKo
                  ? ' · 하이브 준비'
                  : ' · Hive Ready'
                : '';
              return (
                <option key={drv} value={drv}>
                  {`${drv}: ${d.name}${verTag}${roleTag}`}
                </option>
              );
            })}
          </select>
          <button
            type="button"
            disabled={isBusy || isRefreshingDrives}
            onClick={onRefreshDrives}
            title={isKo ? '연결된 Windows 드라이브 볼륨 다시 찾기' : 'Re-scan fixed volumes for Windows installations'}
            className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[34px] rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
              isLight
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <RefreshCw className={`w-3 h-3 ${isRefreshingDrives ? 'animate-spin' : ''}`} />
            <span>{isKo ? '볼륨 재탐색' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            disabled={isBusy || isExecuting}
            onClick={onRunHiveAudit}
            title={
              isKo
                ? '선택한 Windows 드라이브의 오프라인 레지스트리 하이브를 마운트해 진단합니다'
                : 'Mount and audit registry hives on the selected Windows drive'
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[34px] rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
              isLight
                ? 'bg-indigo-50 border-indigo-300 text-indigo-800 hover:bg-indigo-100'
                : 'bg-indigo-500/15 border-indigo-400/35 text-indigo-200 hover:bg-indigo-500/25'
            }`}
          >
            {isAuditingHive ? <Loader2 className="w-3 h-3 animate-spin" /> : <Database className="w-3 h-3" />}
            <span>{isKo ? '하이브 마운트 점검' : 'Hive Audit'}</span>
          </button>
        </div>

        <label
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[34px] rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            autoScanOnLaunch
              ? isLight
                ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
              : isLight
              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
          }`}
        >
          <input
            type="checkbox"
            checked={autoScanOnLaunch}
            onChange={(e) => onToggleAutoScanOnLaunch(e.target.checked)}
            className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
          />
          <span>{isKo ? '앱 실행 시 빠른 점검 자동 시작' : 'Auto Quick-Scan on Launch'}</span>
        </label>
      </div>
    </div>
  );
};
