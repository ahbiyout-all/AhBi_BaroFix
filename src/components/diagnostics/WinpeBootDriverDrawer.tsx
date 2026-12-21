import React, { useEffect, useRef, useState } from 'react';
import {
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  Search,
  Wrench,
  Archive,
  RotateCcw
} from 'lucide-react';
import {
  BootFirmwareMode,
  DriverBackupRecord,
  EfiBcdAuditReport,
  ThirdPartyDriverEntry,
  auditEfiAndBcd,
  rebuildEfiAndBcd,
  enumerateThirdPartyDrivers,
  removeThirdPartyDriver,
  removeThirdPartyDriversBatch,
  listDriverBackups,
  restoreDriverBackup,
  deleteDriverBackup,
  matchSuspectDrivers
} from '@/services/winpeBootRecoveryService';

interface WinpeBootDriverDrawerProps {
  isOpen: boolean;
  isLight: boolean;
  isKo: boolean;
  targetDrive: string;
  isOfflineTarget: boolean;
  suspectHints?: string[];
  onClose: () => void;
}

export const WinpeBootDriverDrawer: React.FC<WinpeBootDriverDrawerProps> = ({
  isOpen,
  isLight,
  isKo,
  targetDrive,
  isOfflineTarget,
  suspectHints = [],
  onClose
}) => {
  const [auditReport, setAuditReport] = useState<EfiBcdAuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [firmwareMode, setFirmwareMode] = useState<BootFirmwareMode>('UEFI');
  const [isRebuilding, setIsRebuilding] = useState(false);
  const [confirmRebuild, setConfirmRebuild] = useState(false);

  const [drivers, setDrivers] = useState<ThirdPartyDriverEntry[]>([]);
  const [isLoadingDrivers, setIsLoadingDrivers] = useState(false);
  const [driverQuery, setDriverQuery] = useState('');
  const [suspectOnly, setSuspectOnly] = useState(false);
  const [confirmRemoveInf, setConfirmRemoveInf] = useState<string | null>(null);
  const [removingInf, setRemovingInf] = useState<string | null>(null);
  const [selectedInfs, setSelectedInfs] = useState<string[]>([]);
  const [backupBeforeRemove, setBackupBeforeRemove] = useState<boolean>(true);
  const [isBatchRemoving, setIsBatchRemoving] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    inf: string;
  } | null>(null);
  const [confirmBatchRemove, setConfirmBatchRemove] = useState<boolean>(false);
  const [driverBackups, setDriverBackups] = useState<DriverBackupRecord[]>([]);
  const [restoringBackupId, setRestoringBackupId] = useState<string | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);

  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const requestIdRef = useRef(0);

  const loadAuditAndDrivers = async () => {
    const reqId = ++requestIdRef.current;
    setIsAuditing(true);
    setIsLoadingDrivers(true);
    try {
      const [auditRes, drvRes] = await Promise.allSettled([
        auditEfiAndBcd(targetDrive, isOfflineTarget),
        enumerateThirdPartyDrivers(targetDrive, isOfflineTarget)
      ]);
      if (reqId !== requestIdRef.current) return;

      const errors: string[] = [];
      if (auditRes.status === 'fulfilled') {
        const audit = auditRes.value;
        setAuditReport(audit);
        setFirmwareMode(audit.firmwareType === 'LegacyBIOS' ? 'BIOS' : 'UEFI');
      } else {
        errors.push(auditRes.reason instanceof Error ? auditRes.reason.message : String(auditRes.reason));
      }

      if (drvRes.status === 'fulfilled') {
        setDrivers(drvRes.value);
      } else {
        setDrivers([]);
        errors.push(drvRes.reason instanceof Error ? drvRes.reason.message : String(drvRes.reason));
      }

      if (errors.length > 0) {
        setStatusNotice({
          ok: false,
          text: isKo
            ? `EFI/BCD 또는 드라이버 조회 중 일부 오류가 발생했습니다: ${errors.join(' / ')}`
            : `Partial error inspecting EFI/BCD or drivers: ${errors.join(' / ')}`
        });
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setIsAuditing(false);
        setIsLoadingDrivers(false);
      }
    }
  };

  useEffect(() => {
    if (isOpen) {
      setStatusNotice(null);
      setConfirmRebuild(false);
      setConfirmRemoveInf(null);
      setConfirmBatchRemove(false);
      setSelectedInfs([]);
      setBatchProgress(null);
      setSuspectOnly(false);
      setConfirmRestoreId(null);
      setDriverBackups(listDriverBackups());
      void loadAuditAndDrivers();
    } else {
      requestIdRef.current += 1;
    }
  }, [isOpen, targetDrive, isOfflineTarget]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !isRebuilding &&
        !removingInf &&
        !isBatchRemoving &&
        !restoringBackupId
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isRebuilding, removingInf, isBatchRemoving, restoringBackupId, onClose]);

  if (!isOpen) return null;

  const isMutating =
    isRebuilding || Boolean(removingInf) || isBatchRemoving || Boolean(restoringBackupId);

  const handleRebuild = async () => {
    setIsRebuilding(true);
    setConfirmRebuild(false);
    const reqId = requestIdRef.current;
    try {
      const res = await rebuildEfiAndBcd(targetDrive, firmwareMode, isKo);
      if (reqId !== requestIdRef.current) return;
      setStatusNotice({ ok: res.success, text: res.message });
      if (res.success) {
        const refreshedAudit = await auditEfiAndBcd(targetDrive, isOfflineTarget);
        if (reqId !== requestIdRef.current) return;
        setAuditReport(refreshedAudit);
      }
    } finally {
      setIsRebuilding(false);
    }
  };

  const handleRemoveDriver = async (infName: string) => {
    setRemovingInf(infName);
    setConfirmRemoveInf(null);
    const meta = drivers.find((d) => d.publishedName === infName);
    try {
      const res = await removeThirdPartyDriver(infName, targetDrive, isOfflineTarget, isKo, {
        backupBeforeRemove,
        meta: meta
          ? {
              originalFileName: meta.originalFileName,
              provider: meta.provider,
              className: meta.className,
              version: meta.version
            }
          : undefined
      });
      setStatusNotice({ ok: res.success, text: res.message });
      if (res.backupSuccess) {
        setDriverBackups(listDriverBackups());
      }
      if (res.success) {
        setDrivers((prev) => prev.filter((d) => d.publishedName !== infName));
        setSelectedInfs((prev) => prev.filter((x) => x !== infName));
      }
    } finally {
      setRemovingInf(null);
    }
  };

  const handleBatchRemoveDrivers = async () => {
    if (selectedInfs.length === 0) return;
    const targets = [...selectedInfs];
    const metaByInf: Record<
      string,
      Pick<ThirdPartyDriverEntry, 'originalFileName' | 'provider' | 'className' | 'version'>
    > = {};
    for (const d of drivers) {
      metaByInf[d.publishedName] = {
        originalFileName: d.originalFileName,
        provider: d.provider,
        className: d.className,
        version: d.version
      };
    }
    setIsBatchRemoving(true);
    setConfirmBatchRemove(false);
    setConfirmRemoveInf(null);
    setBatchProgress({ current: 0, total: targets.length, inf: targets[0] });
    try {
      const res = await removeThirdPartyDriversBatch(
        targets,
        targetDrive,
        isOfflineTarget,
        isKo,
        {
          backupBeforeRemove,
          metaByInf,
          onProgress: (current, total, inf) => {
            setBatchProgress({ current, total, inf });
          }
        }
      );
      if (res.backupCount > 0) {
        setDriverBackups(listDriverBackups());
      }
      const removedInfs = res.results.filter((r) => r.success).map((r) => r.publishedName);
      const failedResults = res.results.filter((r) => !r.success);
      if (removedInfs.length > 0) {
        const removedSet = new Set(removedInfs);
        setDrivers((prev) => prev.filter((d) => !removedSet.has(d.publishedName)));
        setSelectedInfs((prev) => prev.filter((x) => !removedSet.has(x)));
      }
      const backupSuffix = backupBeforeRemove
        ? isKo
          ? ` · 백업 ${res.backupCount}건`
          : ` · ${res.backupCount} backed up`
        : '';
      setStatusNotice({
        ok: res.failed === 0,
        text: isKo
          ? `일괄 제거 완료: 성공 ${res.removed}건, 실패 ${res.failed}건${backupSuffix}${
              failedResults.length > 0
                ? ` (${failedResults.map((f) => f.publishedName).join(', ')})`
                : ''
            }`
          : `Batch removal complete: ${res.removed} removed, ${res.failed} failed${backupSuffix}${
              failedResults.length > 0
                ? ` (${failedResults.map((f) => f.publishedName).join(', ')})`
                : ''
            }`
      });
    } finally {
      setIsBatchRemoving(false);
      setBatchProgress(null);
    }
  };

  const handleRestoreDriverBackup = async (backupId: string) => {
    setRestoringBackupId(backupId);
    setConfirmRestoreId(null);
    try {
      const res = await restoreDriverBackup(backupId, targetDrive, isOfflineTarget, isKo);
      setStatusNotice({ ok: res.success, text: res.message });
      setDriverBackups(listDriverBackups());
      if (res.success) {
        const refreshedDrivers = await enumerateThirdPartyDrivers(targetDrive, isOfflineTarget);
        setDrivers(refreshedDrivers);
      }
    } finally {
      setRestoringBackupId(null);
    }
  };

  const handleDeleteBackupRecord = (backupId: string) => {
    setDriverBackups(deleteDriverBackup(backupId));
    if (confirmRestoreId === backupId) setConfirmRestoreId(null);
  };

  const suspectMap = matchSuspectDrivers(drivers, suspectHints);
  const suspectCount = Object.keys(suspectMap).length;

  const filteredDrivers = drivers
    .filter((d) => {
      if (suspectOnly && !suspectMap[d.publishedName]) return false;
      const q = driverQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        d.publishedName.toLowerCase().includes(q) ||
        (d.originalFileName || '').toLowerCase().includes(q) ||
        (d.provider || '').toLowerCase().includes(q) ||
        (d.className || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aMatch = suspectMap[a.publishedName];
      const bMatch = suspectMap[b.publishedName];
      const aRank = aMatch ? (aMatch.severity === 'high' ? 0 : 1) : 2;
      const bRank = bMatch ? (bMatch.severity === 'high' ? 0 : 1) : 2;
      return aRank - bRank;
    });

  const filteredInfs = filteredDrivers.map((d) => d.publishedName);
  const allFilteredSelected =
    filteredInfs.length > 0 && filteredInfs.every((inf) => selectedInfs.includes(inf));
  const suspectInfNames = drivers
    .filter((d) => Boolean(suspectMap[d.publishedName]))
    .map((d) => d.publishedName);

  const toggleSelectInf = (infName: string) => {
    setSelectedInfs((prev) =>
      prev.includes(infName) ? prev.filter((x) => x !== infName) : [...prev, infName]
    );
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredInfs);
      setSelectedInfs((prev) => prev.filter((x) => !filteredSet.has(x)));
    } else {
      setSelectedInfs((prev) => Array.from(new Set([...prev, ...filteredInfs])));
    }
  };

  const handleSelectAllSuspects = () => {
    setSelectedInfs(Array.from(new Set(suspectInfNames)));
    setConfirmBatchRemove(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        isKo
          ? `WinPE · 오프라인(${targetDrive}:) 부트로더 재구축 & 드라이버 제거`
          : `WinPE · Offline (${targetDrive}:) EFI/BCD Rebuild & Driver Removal`
      }
      onClick={() => {
        if (!isMutating) onClose();
      }}
      className="fixed inset-0 z-[99980] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl border shadow-2xl overflow-hidden cursor-default ${
          isLight
            ? 'border-slate-200 bg-white text-slate-900'
            : 'border-slate-800 bg-slate-900 text-slate-100'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 px-5 py-3.5 border-b ${
            isLight
              ? 'border-slate-200 bg-slate-50/90'
              : 'border-slate-800 bg-slate-950/70'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <HardDrive
              className={`w-4.5 h-4.5 shrink-0 ${
                isLight ? 'text-amber-600' : 'text-amber-400'
              }`}
            />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold truncate">
                {isKo
                  ? `WinPE · 오프라인(${targetDrive}:) 부트로더(EFI/BCD) 재구축 & 드라이버 제거`
                  : `WinPE · Offline (${targetDrive}:) EFI/BCD Rebuild & Driver Removal`}
              </h3>
              <p
                className={`text-xs truncate ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {isOfflineTarget
                  ? isKo
                    ? `대상 볼륨 ${targetDrive}: 오프라인 복구 모드 · EFI 파티션 자동 마운트·BCD 재작성 및 DISM oem*.inf 제거`
                    : `Offline target ${targetDrive}: · Auto ESP mount, BCD rebuild & DISM driver removal`
                  : isKo
                  ? `활성 OS(${targetDrive}:) 부팅 저장소 진단 및 pnputil 문제 드라이버(oem*.inf) 안전 제거`
                  : `Live OS (${targetDrive}:) boot store audit & pnputil oem*.inf driver cleanup`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isAuditing || isLoadingDrivers || isMutating}
              onClick={loadAuditAndDrivers}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60 ${
                isLight
                  ? 'border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isAuditing || isLoadingDrivers ? 'animate-spin' : ''}`}
              />
              {isKo ? '다시 검사' : 'Re-check'}
            </button>
            <button
              type="button"
              disabled={isMutating}
              onClick={onClose}
              aria-label={isKo ? '닫기' : 'Close'}
              className={`p-1.5 rounded-lg cursor-pointer transition-colors disabled:opacity-50 ${
                isLight
                  ? 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status notification bar */}
        {statusNotice && (
          <div
            className={`px-5 py-2.5 text-xs border-b flex items-center gap-2 ${
              isLight ? 'border-slate-200' : 'border-slate-800'
            } ${
              statusNotice.ok
                ? isLight
                  ? 'bg-emerald-50/80 text-emerald-800'
                  : 'bg-emerald-950/30 text-emerald-200'
                : isLight
                ? 'bg-rose-50/80 text-rose-800'
                : 'bg-rose-950/30 text-rose-200'
            }`}
          >
            {statusNotice.ok ? (
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  isLight ? 'text-emerald-600' : 'text-emerald-400'
                }`}
              />
            ) : (
              <AlertTriangle
                className={`w-4 h-4 shrink-0 ${
                  isLight ? 'text-rose-600' : 'text-rose-400'
                }`}
              />
            )}
            <span>{statusNotice.text}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Section 1: EFI & BCD Rebuild */}
          <section
            className={`rounded-lg border p-4 space-y-3 ${
              isLight
                ? 'border-slate-200 bg-slate-50/70'
                : 'border-slate-800 bg-slate-950/30'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-semibold flex items-center gap-1.5">
                  <Wrench
                    className={`w-3.5 h-3.5 ${
                      isLight ? 'text-amber-600' : 'text-amber-400'
                    }`}
                  />
                  {isKo
                    ? 'EFI 시스템 파티션(ESP) · BCD 부트로더 진단 및 자동 재구축'
                    : 'EFI/ESP & BCD Bootloader Diagnostics & Rebuild'}
                </h4>
                <p
                  className={`text-[11px] mt-0.5 tabular-nums ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {auditReport
                    ? `${auditReport.firmwareType} · ${isKo ? '대상' : 'Target'} ${auditReport.targetDrive}: · ESP ${
                        auditReport.espDetected
                          ? `${auditReport.espSizeMb || 100} MB${auditReport.espLetter ? ` (${auditReport.espLetter}:)` : ''}`
                          : isKo
                          ? '미검출'
                          : 'Missing'
                      } · BCD ${auditReport.bcdPresent ? `${auditReport.bootEntriesCount} entries` : isKo ? '누락' : 'Missing'}`
                    : isKo
                    ? '부트로더 상태 확인 중...'
                    : 'Auditing bootloader...'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={firmwareMode}
                  disabled={isMutating}
                  onChange={(e) => setFirmwareMode(e.target.value as BootFirmwareMode)}
                  aria-label={isKo ? '펌웨어 부트 모드' : 'Boot firmware mode'}
                  className={`px-2.5 py-1.5 rounded-md text-xs border disabled:opacity-60 ${
                    isLight
                      ? 'border-slate-200 bg-white text-slate-800'
                      : 'border-slate-700 bg-slate-900 text-slate-200'
                  }`}
                >
                  <option value="UEFI">UEFI / GPT (bcdboot /f UEFI)</option>
                  <option value="BIOS">Legacy BIOS / MBR (bootsect + BIOS)</option>
                  <option value="ALL">ALL Hybrid (UEFI + BIOS)</option>
                </select>

                {confirmRebuild ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isRebuilding}
                      onClick={handleRebuild}
                      className="px-3 py-1.5 rounded-md text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      {isRebuilding
                        ? isKo
                          ? '재구축 중...'
                          : 'Rebuilding...'
                        : isKo
                        ? '기존 BCD 백업 후 재구축 실행'
                        : 'Backup & Rebuild Now'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRebuild(false)}
                      className={`px-2 py-1.5 rounded-md text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                        isLight
                          ? 'text-slate-600 hover:bg-slate-200/70'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {isKo ? '취소' : 'Cancel'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isRebuilding || isAuditing}
                    onClick={() => setConfirmRebuild(true)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60 ${
                      isLight
                        ? 'bg-slate-900 text-white hover:bg-slate-800'
                        : 'bg-slate-100 text-slate-900 hover:bg-white'
                    }`}
                  >
                    {isKo ? 'EFI · BCD 자동 재구축' : 'Rebuild EFI & BCD'}
                  </button>
                )}
              </div>
            </div>

            {auditReport && auditReport.issues.length > 0 && (
              <div
                className={`rounded-md border px-3 py-2 text-xs space-y-0.5 ${
                  isLight
                    ? 'border-amber-200 bg-amber-50/80 text-amber-800'
                    : 'border-amber-900/60 bg-amber-950/30 text-amber-200'
                }`}
              >
                {auditReport.issues.map((msg, i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{msg}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 2: Third-party Driver Removal (oem*.inf) */}
          <section
            className={`rounded-lg border overflow-hidden ${
              isLight ? 'border-slate-200' : 'border-slate-800'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${
                isLight
                  ? 'border-slate-200 bg-slate-50/80'
                  : 'border-slate-800 bg-slate-900/80'
              }`}
            >
              <div>
                <h4 className="text-xs font-semibold">
                  {isKo
                    ? `타사 드라이버(oem*.inf) 목록 · 문제 드라이버 선택 제거 (${filteredDrivers.length}건)`
                    : `Third-Party Drivers (oem*.inf) · Selective Removal (${filteredDrivers.length})`}
                </h4>
                <p
                  className={`text-[11px] ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {isKo
                    ? '블루스크린·부팅 루프를 유발한 비표준 타사 드라이버만 엄격히 검증해 안전하게 제거합니다.'
                    : 'Strictly validates oem*.inf package names before offline DISM or live pnputil removal.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <label
                  className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs border cursor-pointer select-none whitespace-nowrap shrink-0 ${
                    isLight
                      ? 'border-slate-200 bg-white text-slate-700'
                      : 'border-slate-700 bg-slate-900 text-slate-200'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={backupBeforeRemove}
                    disabled={isMutating}
                    onChange={(e) => setBackupBeforeRemove(e.target.checked)}
                    className="rounded border-slate-400 accent-emerald-600"
                  />
                  <span>{isKo ? '삭제 전 자동 백업' : 'Backup before remove'}</span>
                </label>
                {suspectCount > 0 && (
                  <>
                    <button
                      type="button"
                      aria-pressed={suspectOnly}
                      onClick={() => setSuspectOnly((prev) => !prev)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        suspectOnly
                          ? 'bg-rose-600 border-rose-500 text-white'
                          : isLight
                          ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                          : 'bg-rose-950/40 border-rose-500/35 text-rose-300 hover:bg-rose-900/50'
                      }`}
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>
                        {isKo ? `BSOD 의심만 (${suspectCount})` : `Suspects Only (${suspectCount})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={handleSelectAllSuspects}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                        isLight
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-amber-500/35 bg-amber-950/35 text-amber-300 hover:bg-amber-900/40'
                      }`}
                    >
                      <span>
                        {isKo
                          ? `의심 전체 선택 (${suspectCount})`
                          : `Select Suspects (${suspectCount})`}
                      </span>
                    </button>
                  </>
                )}
                <div className="relative flex-1 sm:w-52">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={driverQuery}
                    onChange={(e) => setDriverQuery(e.target.value)}
                    aria-label={isKo ? '타사 드라이버 검색' : 'Filter third-party drivers'}
                    placeholder={isKo ? 'oem*.inf / 제조사 검색...' : 'Filter oem*.inf / provider...'}
                    className={`w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md border placeholder:text-slate-400 ${
                      isLight
                        ? 'border-slate-200 bg-white text-slate-800'
                        : 'border-slate-700 bg-slate-950 text-slate-200'
                    }`}
                  />
                </div>
              </div>
            </div>

            {selectedInfs.length > 0 && (
              <div
                className={`px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs ${
                  isLight
                    ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                    : 'border-amber-500/30 bg-amber-950/25 text-amber-200'
                }`}
              >
                <span className="font-medium tabular-nums">
                  {isBatchRemoving && batchProgress
                    ? isKo
                      ? `일괄 제거 중 (${batchProgress.current}/${batchProgress.total}): ${batchProgress.inf}`
                      : `Batch removing (${batchProgress.current}/${batchProgress.total}): ${batchProgress.inf}`
                    : isKo
                    ? `${selectedInfs.length}건 선택됨 · ${
                        backupBeforeRemove ? '삭제 전 백업 후 순차 제거합니다.' : '백업 없이 즉시 제거합니다.'
                      }`
                    : `${selectedInfs.length} selected · ${
                        backupBeforeRemove ? 'Will back up before removal.' : 'Removal without backup.'
                      }`}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {confirmBatchRemove ? (
                    <>
                      <button
                        type="button"
                        disabled={isBatchRemoving}
                        onClick={() => void handleBatchRemoveDrivers()}
                        className="px-2.5 py-1 rounded text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        {isKo
                          ? backupBeforeRemove
                            ? `백업 후 ${selectedInfs.length}건 제거 확인`
                            : `${selectedInfs.length}건 제거 확인`
                          : backupBeforeRemove
                          ? `Confirm Backup & Remove (${selectedInfs.length})`
                          : `Confirm Remove (${selectedInfs.length})`}
                      </button>
                      <button
                        type="button"
                        disabled={isBatchRemoving}
                        onClick={() => setConfirmBatchRemove(false)}
                        className={`px-2 py-1 rounded text-[11px] whitespace-nowrap cursor-pointer ${
                          isLight ? 'hover:bg-amber-100' : 'hover:bg-slate-800'
                        }`}
                      >
                        {isKo ? '취소' : 'Cancel'}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => setConfirmBatchRemove(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>
                          {isKo
                            ? `선택 제거 (${selectedInfs.length})`
                            : `Remove Selected (${selectedInfs.length})`}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => {
                          setSelectedInfs([]);
                          setConfirmBatchRemove(false);
                        }}
                        className={`px-2 py-1 rounded text-[11px] whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                          isLight ? 'hover:bg-amber-100' : 'hover:bg-slate-800'
                        }`}
                      >
                        {isKo ? '선택 해제' : 'Clear'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {isLoadingDrivers ? (
              <div
                className={`py-10 text-center text-xs ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {isKo ? '설치된 타사 드라이버 패키지를 조회하고 있습니다...' : 'Enumerating third-party driver packages...'}
              </div>
            ) : filteredDrivers.length === 0 ? (
              <div
                className={`py-10 text-center text-xs ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {isKo ? '조건에 일치하는 타사 oem*.inf 드라이버가 없습니다.' : 'No matching third-party oem*.inf drivers found.'}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead
                    className={`sticky top-0 border-b text-[11px] ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-500'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    <tr>
                      <th className="py-2 px-3 w-9">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          disabled={isMutating || filteredDrivers.length === 0}
                          aria-label={isKo ? '표시된 드라이버 전체 선택' : 'Select all displayed drivers'}
                          onChange={toggleSelectAllFiltered}
                          className="rounded border-slate-400 accent-rose-600 cursor-pointer"
                        />
                      </th>
                      <th className="py-2 px-3 font-medium">INF</th>
                      <th className="py-2 px-3 font-medium">{isKo ? '원본 파일 / 클래스' : 'Original / Class'}</th>
                      <th className="py-2 px-3 font-medium">{isKo ? '공급자' : 'Provider'}</th>
                      <th className="py-2 px-3 font-medium">{isKo ? '버전 · 날짜' : 'Version · Date'}</th>
                      <th className="py-2 px-3 font-medium text-right">{isKo ? '조치' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody
                    className={`divide-y ${
                      isLight ? 'divide-slate-100' : 'divide-slate-800'
                    }`}
                  >
                    {filteredDrivers.map((drv) => {
                      const isConfirming = confirmRemoveInf === drv.publishedName;
                      const isDeleting = removingInf === drv.publishedName;
                      const isSelected = selectedInfs.includes(drv.publishedName);
                      const suspect = suspectMap[drv.publishedName];
                      return (
                        <tr
                          key={drv.publishedName}
                          className={
                            suspect
                              ? suspect.severity === 'high'
                                ? isLight
                                  ? 'bg-rose-50/70 hover:bg-rose-50'
                                  : 'bg-rose-950/25 hover:bg-rose-950/35'
                                : isLight
                                ? 'bg-amber-50/60 hover:bg-amber-50'
                                : 'bg-amber-950/20 hover:bg-amber-950/30'
                              : isLight
                              ? 'hover:bg-slate-50/80'
                              : 'hover:bg-slate-800/40'
                          }
                        >
                          <td className="py-2 px-3 w-9">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={isMutating}
                              aria-label={isKo ? `${drv.publishedName} 선택` : `Select ${drv.publishedName}`}
                              onChange={() => toggleSelectInf(drv.publishedName)}
                              className="rounded border-slate-400 accent-rose-600 cursor-pointer"
                            />
                          </td>
                          <td
                            className={`py-2 px-3 font-mono font-semibold whitespace-nowrap ${
                              suspect
                                ? suspect.severity === 'high'
                                  ? isLight ? 'text-rose-700' : 'text-rose-300'
                                  : isLight ? 'text-amber-700' : 'text-amber-300'
                                : isLight
                                ? 'text-slate-800'
                                : 'text-slate-200'
                            }`}
                          >
                            {drv.publishedName}
                          </td>
                          <td
                            className={`py-2 px-3 ${
                              isLight ? 'text-slate-600' : 'text-slate-300'
                            }`}
                          >
                            <div>{drv.originalFileName || '-'}</div>
                            {drv.className && (
                              <div className="text-[11px] text-slate-400">{drv.className}</div>
                            )}
                            {suspect && (
                              <div
                                className={`text-[11px] font-medium mt-0.5 flex items-center gap-1 ${
                                  suspect.severity === 'high'
                                    ? isLight ? 'text-rose-700' : 'text-rose-300'
                                    : isLight ? 'text-amber-700' : 'text-amber-300'
                                }`}
                              >
                                <ShieldAlert className="w-3 h-3 shrink-0" />
                                <span>{isKo ? suspect.reasonKo : suspect.reasonEn}</span>
                              </div>
                            )}
                          </td>
                          <td
                            className={`py-2 px-3 ${
                              isLight ? 'text-slate-700' : 'text-slate-300'
                            }`}
                          >
                            {drv.provider || '-'}
                          </td>
                          <td
                            className={`py-2 px-3 tabular-nums whitespace-nowrap ${
                              isLight ? 'text-slate-500' : 'text-slate-400'
                            }`}
                          >
                            {drv.version || '-'}
                            {drv.date ? ` · ${drv.date}` : ''}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {isConfirming ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => handleRemoveDriver(drv.publishedName)}
                                  className="px-2 py-1 rounded text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-60"
                                >
                                  {isDeleting
                                    ? isKo
                                      ? '제거 중...'
                                      : 'Removing...'
                                    : isKo
                                    ? '제거 확인'
                                    : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveInf(null)}
                                  className={`px-2 py-1 rounded text-[11px] text-slate-500 cursor-pointer ${
                                    isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                                  }`}
                                >
                                  {isKo ? '취소' : 'Cancel'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => setConfirmRemoveInf(drv.publishedName)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border cursor-pointer transition-colors disabled:opacity-50 ${
                                  isLight
                                    ? 'border-slate-200 text-rose-600 hover:bg-rose-50'
                                    : 'border-slate-700 text-rose-400 hover:bg-rose-950/30'
                                }`}
                              >
                                <Trash2 className="w-3 h-3" />
                                {isKo ? '제거' : 'Remove'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Section 3: Backed-up Driver History & 1-Click Restore */}
          <section
            aria-label={isKo ? '백업된 타사 드라이버 복원 목록' : 'Backed-Up Driver Restore History'}
            className={`rounded-lg border overflow-hidden ${
              isLight ? 'border-slate-200' : 'border-slate-800'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${
                isLight
                  ? 'border-slate-200 bg-slate-50/80'
                  : 'border-slate-800 bg-slate-900/80'
              }`}
            >
              <div>
                <h4 className="text-xs font-semibold flex items-center gap-1.5">
                  <Archive
                    className={`w-3.5 h-3.5 ${
                      isLight ? 'text-emerald-600' : 'text-emerald-400'
                    }`}
                  />
                  <span>
                    {isKo
                      ? `백업된 타사 드라이버 목록 · 원클릭 복원 (${driverBackups.length}건)`
                      : `Backed-Up Drivers · 1-Click Restore (${driverBackups.length})`}
                  </span>
                </h4>
                <p
                  className={`text-[11px] mt-0.5 ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {isKo
                    ? '제거 전 자동 백업된 패키지를 Live(pnputil /add-driver) 또는 오프라인 WinPE(DISM /Add-Driver)로 즉시 재설치합니다.'
                    : 'Reinstall backed-up driver packages via live pnputil /add-driver or offline DISM /Add-Driver.'}
                </p>
              </div>
            </div>

            {driverBackups.length === 0 ? (
              <div
                className={`py-6 px-4 text-center text-xs ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {isKo
                  ? '저장된 드라이버 백업 이력이 없습니다. 삭제 전 자동 백업을 켠 상태로 드라이버를 제거하면 여기에 자동 기록됩니다.'
                  : 'No driver backups saved yet. Remove a driver with auto-backup enabled to record it here.'}
              </div>
            ) : (
              <div className="divide-y max-h-56 overflow-y-auto divide-slate-200/60 dark:divide-slate-800">
                {driverBackups.map((bak) => {
                  const isRestoring = restoringBackupId === bak.id;
                  const isConfirming = confirmRestoreId === bak.id;
                  return (
                    <div
                      key={bak.id}
                      className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                        isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono font-semibold">{bak.publishedName}</span>
                          {bak.originalFileName && (
                            <span className={isLight ? 'text-slate-600' : 'text-slate-300'}>
                              {bak.originalFileName}
                            </span>
                          )}
                          {bak.provider && (
                            <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              · {bak.provider}
                            </span>
                          )}
                          {bak.restoredAt && (
                            <span
                              className={`text-[10px] font-semibold ${
                                isLight ? 'text-emerald-700' : 'text-emerald-400'
                              }`}
                            >
                              · {isKo ? '복원 완료됨' : 'Restored'}
                            </span>
                          )}
                          {bak.lastRestoreFailed && (
                            <span
                              className={`text-[10px] font-semibold ${
                                isLight ? 'text-rose-700' : 'text-rose-400'
                              }`}
                            >
                              · {isKo ? '최근 복원 실패' : 'Last restore failed'}
                            </span>
                          )}
                        </div>
                        <div
                          className={`text-[11px] font-mono truncate ${
                            isLight ? 'text-slate-500' : 'text-slate-400'
                          }`}
                          title={bak.backupPath}
                        >
                          {bak.targetDrive}: {bak.isOfflineTarget ? '(WinPE)' : '(Live)'} ·{' '}
                          {bak.createdAt.slice(0, 19).replace('T', ' ')} · {bak.backupPath}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={isRestoring}
                              onClick={() => void handleRestoreDriverBackup(bak.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-60"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>
                                {isRestoring
                                  ? isKo
                                    ? '복원 중...'
                                    : 'Restoring...'
                                  : isKo
                                  ? '복원 실행'
                                  : 'Confirm Restore'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreId(null)}
                              className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                                isLight ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              {isKo ? '취소' : 'Cancel'}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => setConfirmRestoreId(bak.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer transition-colors disabled:opacity-50 ${
                                isLight
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-emerald-500/35 bg-emerald-950/35 text-emerald-300 hover:bg-emerald-900/45'
                              }`}
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{isKo ? '원클릭 복원' : 'Restore'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => handleDeleteBackupRecord(bak.id)}
                              aria-label={isKo ? `${bak.publishedName} 백업 이력 삭제` : `Delete ${bak.publishedName} backup record`}
                              className={`p-1 rounded text-slate-400 hover:text-rose-500 cursor-pointer disabled:opacity-50 ${
                                isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
