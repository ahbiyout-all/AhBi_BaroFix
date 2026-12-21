import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Database,
  Download,
  GitCompare,
  HardDrive,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  Wrench,
  X,
  AlertTriangle
} from 'lucide-react';
import type { WinpeDriveInfo } from '@/store/useAppStore';
import {
  clearHiveAuditHistory,
  computeHiveAuditDiff,
  deleteHiveAuditHistoryEntry,
  formatHiveAuditReportCsv,
  formatHiveAuditReportHtml,
  formatHiveAuditReportJson,
  formatHiveAuditReportMarkdown,
  hiveReportToHistoryEntry,
  listHiveAuditHistory,
  parseHiveAuditReportJson,
  recordHiveAuditHistory,
  type HiveFinding,
  type OfflineHiveAuditReport,
  type OfflineHiveHistoryEntry
} from '@/services/offlineHiveDiagnostics';

const triggerHiveDownload = (content: string, fileName: string, mimeType: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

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
  const [history, setHistory] = useState<OfflineHiveHistoryEntry[]>(() => listHiveAuditHistory());
  const [selectedBaselineId, setSelectedBaselineId] = useState<string | null>(null);
  const [importedHiveBundle, setImportedHiveBundle] = useState<{
    fileName: string;
    report: OfflineHiveAuditReport;
    baselineEntry: OfflineHiveHistoryEntry;
    mode: 'compare' | 'view';
  } | null>(null);
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState<boolean>(false);
  const [hiveSearchQuery, setHiveSearchQuery] = useState<string>('');
  const [hiveStatusFilter, setHiveStatusFilter] = useState<'all' | 'failed' | 'warning' | 'passed'>('all');
  const [abnormalOnly, setAbnormalOnly] = useState<boolean>(false);
  const lastRecordedKeyRef = useRef<string | null>(null);
  const importHiveInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!hiveReport) return;
    const reportKey = `${hiveReport.targetDrive}|${hiveReport.timestamp}`;
    if (lastRecordedKeyRef.current === reportKey) return;
    lastRecordedKeyRef.current = reportKey;

    const existing = listHiveAuditHistory();
    const prevSameDrive = existing.find(
      (e) =>
        e.targetDrive.replace(':', '').toUpperCase() === hiveReport.targetDrive.replace(':', '').toUpperCase() &&
        e.timestamp !== hiveReport.timestamp
    );
    recordHiveAuditHistory(hiveReport);
    setHistory(listHiveAuditHistory());
    setSelectedBaselineId((prev) => {
      if (importedHiveBundle && prev === importedHiveBundle.baselineEntry.id) return prev;
      return prevSameDrive?.id ?? null;
    });
  }, [hiveReport, importedHiveBundle]);

  const displayedReport =
    importedHiveBundle?.mode === 'view' ? importedHiveBundle.report : hiveReport;

  const comparableBaselines = useMemo(() => {
    if (!displayedReport) return [];
    const baseList = history.filter(
      (e) => !(e.targetDrive === displayedReport.targetDrive && e.timestamp === displayedReport.timestamp)
    );
    if (
      importedHiveBundle &&
      importedHiveBundle.mode === 'compare' &&
      !baseList.some((e) => e.id === importedHiveBundle.baselineEntry.id)
    ) {
      return [importedHiveBundle.baselineEntry, ...baseList];
    }
    return baseList;
  }, [history, displayedReport, importedHiveBundle]);

  const activeDiff = useMemo(() => {
    if (!displayedReport || !selectedBaselineId) return null;
    const baseline = comparableBaselines.find((e) => e.id === selectedBaselineId);
    return baseline ? computeHiveAuditDiff(displayedReport, baseline) : null;
  }, [displayedReport, selectedBaselineId, comparableBaselines]);

  const filteredHiveChecks = useMemo(() => {
    if (!displayedReport) return [];
    const q = hiveSearchQuery.trim().toLowerCase();
    return displayedReport.checks.filter((chk) => {
      if (abnormalOnly && chk.status === 'passed') return false;
      if (hiveStatusFilter !== 'all' && chk.status !== hiveStatusFilter) return false;
      if (!q) return true;
      return [chk.hive, chk.labelKo, chk.labelEn, chk.measuredKo, chk.measuredEn, chk.keyPath]
        .some((field) => field.toLowerCase().includes(q));
    });
  }, [displayedReport, hiveSearchQuery, hiveStatusFilter, abnormalOnly]);

  const filteredHiveFindings = useMemo(() => {
    if (!displayedReport) return [];
    const q = hiveSearchQuery.trim().toLowerCase();
    return displayedReport.findings.filter((f) => {
      if (hiveStatusFilter === 'passed') return false;
      if (hiveStatusFilter === 'failed' && f.severity !== 'critical') return false;
      if (hiveStatusFilter === 'warning' && f.severity !== 'warning') return false;
      if (!q) return true;
      return [f.hive, f.titleKo, f.titleEn, f.evidenceKo, f.evidenceEn, f.impactKo, f.impactEn]
        .some((field) => field.toLowerCase().includes(q));
    });
  }, [displayedReport, hiveSearchQuery, hiveStatusFilter]);

  const hasActiveHiveFilter =
    Boolean(hiveSearchQuery.trim()) || hiveStatusFilter !== 'all' || abnormalOnly;

  const handleImportHiveJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseHiveAuditReportJson(text);
      if (!parsed.ok || !parsed.report) {
        setImportFeedback({
          ok: false,
          text: isKo
            ? parsed.errorKo || '하이브 진단 JSON 파일을 불러올 수 없습니다.'
            : parsed.errorEn || 'Failed to import hive audit JSON.'
        });
        return;
      }
      const label = `${isKo ? '불러옴' : 'Imported'}: ${file.name}`;
      const baselineEntry = hiveReportToHistoryEntry(parsed.report, label);
      const nextMode: 'compare' | 'view' = hiveReport ? 'compare' : 'view';
      setImportedHiveBundle({
        fileName: file.name,
        report: parsed.report,
        baselineEntry,
        mode: nextMode
      });
      if (nextMode === 'compare' && hiveReport) {
        setSelectedBaselineId(baselineEntry.id);
        const diff = computeHiveAuditDiff(hiveReport, baselineEntry);
        setImportFeedback({
          ok: true,
          text: isKo
            ? `${file.name} 기준선 비교 적용: 해결 ${diff.resolvedIds.length} · 신규 ${diff.newIds.length} · 지속 ${diff.recurringIds.length}`
            : `Compared with ${file.name}: ${diff.resolvedIds.length} resolved, ${diff.newIds.length} new, ${diff.recurringIds.length} recurring.`
        });
      } else {
        setSelectedBaselineId(null);
        setImportFeedback({
          ok: true,
          text: isKo
            ? `${file.name} (${parsed.report.targetDrive} · ${parsed.report.findings.length}건) 불러옴 — 재점검 시 자동 비교됩니다.`
            : `Loaded ${file.name} (${parsed.report.targetDrive}, ${parsed.report.findings.length} findings).`
        });
      }
    } catch {
      setImportFeedback({
        ok: false,
        text: isKo ? '선택한 JSON 파일을 읽을 수 없습니다.' : 'Could not read the selected JSON file.'
      });
    }
  };

  const handleExportHiveMarkdown = () => {
    if (!displayedReport) return;
    const drv = displayedReport.targetDrive.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const md = formatHiveAuditReportMarkdown(displayedReport, isKo, activeDiff);
    triggerHiveDownload(md, `AhBi_HiveAudit_${drv}_${stamp}.md`, 'text/markdown;charset=utf-8');
  };

  const handleExportHiveJson = () => {
    if (!displayedReport) return;
    const drv = displayedReport.targetDrive.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const json = formatHiveAuditReportJson(displayedReport, activeDiff);
    triggerHiveDownload(json, `AhBi_HiveAudit_${drv}_${stamp}.json`, 'application/json;charset=utf-8');
  };

  const handleExportHiveCsv = () => {
    if (!displayedReport) return;
    const drv = displayedReport.targetDrive.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const csv = formatHiveAuditReportCsv(displayedReport, isKo, activeDiff);
    triggerHiveDownload(csv, `AhBi_HiveAudit_${drv}_${stamp}.csv`, 'text/csv;charset=utf-8');
  };

  const handleExportHiveHtml = () => {
    if (!displayedReport) return;
    const drv = displayedReport.targetDrive.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const html = formatHiveAuditReportHtml(displayedReport, isKo, activeDiff);
    triggerHiveDownload(html, `AhBi_HiveAudit_${drv}_${stamp}.html`, 'text/html;charset=utf-8');
  };

  const handleDeleteSelectedHiveBaseline = () => {
    if (!selectedBaselineId) return;
    if (importedHiveBundle?.baselineEntry.id === selectedBaselineId) {
      setImportedHiveBundle(null);
      setImportFeedback(null);
      setSelectedBaselineId(null);
      return;
    }
    const next = deleteHiveAuditHistoryEntry(selectedBaselineId);
    setHistory(next);
    setSelectedBaselineId(null);
  };

  const handleClearHiveHistory = () => {
    clearHiveAuditHistory();
    setHistory([]);
    setSelectedBaselineId(null);
    setConfirmClearHistory(false);
  };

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
          <input
            ref={importHiveInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportHiveJsonFile(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={globalLocked}
            onClick={() => importHiveInputRef.current?.click()}
            title={isKo ? '저장된 하이브 진단 JSON 리포트를 불러와 비교하거나 조회합니다' : 'Import a saved hive audit JSON report to compare or inspect'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
              isLight ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isKo ? 'JSON 불러오기' : 'Import JSON'}</span>
          </button>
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

      {importFeedback && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
            importFeedback.ok
              ? isLight
                ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                : 'bg-indigo-950/35 border-indigo-500/35 text-indigo-200'
              : isLight
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/35 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{importFeedback.text}</span>
          {importedHiveBundle ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {hiveReport && (
                <button
                  type="button"
                  onClick={() => {
                    const nextMode = importedHiveBundle.mode === 'compare' ? 'view' : 'compare';
                    setImportedHiveBundle((prev) => (prev ? { ...prev, mode: nextMode } : null));
                    if (nextMode === 'compare') setSelectedBaselineId(importedHiveBundle.baselineEntry.id);
                  }}
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                    isLight ? 'bg-white border-indigo-300 text-indigo-800 hover:bg-indigo-100' : 'bg-white/5 border-indigo-400/35 text-indigo-200 hover:bg-white/10'
                  }`}
                >
                  {importedHiveBundle.mode === 'compare'
                    ? (isKo ? '불러온 원본 보기' : 'View Imported')
                    : (isKo ? '현재 결과와 비교' : 'Compare w/ Current')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (selectedBaselineId === importedHiveBundle.baselineEntry.id) {
                    setSelectedBaselineId(null);
                  }
                  setImportedHiveBundle(null);
                  setImportFeedback(null);
                }}
                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                  isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                }`}
              >
                {isKo ? '불러오기 해제' : 'Clear Import'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setImportFeedback(null)}
              aria-label={isKo ? '알림 닫기' : 'Dismiss'}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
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
      {displayedReport && (
        <div className="space-y-3">
          {/* OS Telemetry + Mount Status Strip */}
          <div className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums ${subBg}`}>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {importedHiveBundle?.mode === 'view' && (
                <span className={`font-sans font-bold text-[11px] px-1.5 py-0.5 rounded ${isLight ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-500/20 text-indigo-200'}`}>
                  {isKo ? '불러온 리포트 보기' : 'Imported View'}
                </span>
              )}
              <span className="font-bold">
                {displayedReport.targetDrive} {displayedReport.osInfo.productName}
                {displayedReport.osInfo.displayVersion ? ` ${displayedReport.osInfo.displayVersion}` : ''}
                {displayedReport.osInfo.currentBuild ? ` (Build ${displayedReport.osInfo.currentBuild}${displayedReport.osInfo.ubr ? `.${displayedReport.osInfo.ubr}` : ''})` : ''}
              </span>
              <span aria-hidden="true" className={mutedText}>·</span>
              <span className={mutedText}>{displayedReport.osInfo.activeControlSet}</span>
              <span aria-hidden="true" className={mutedText}>·</span>
              <span className={displayedReport.mountSummary.unloadVerified ? (isLight ? 'text-emerald-700' : 'text-emerald-400') : (isLight ? 'text-amber-700' : 'text-amber-400')}>
                {displayedReport.mode === 'offline_mount'
                  ? displayedReport.mountSummary.unloadVerified
                    ? (isKo ? 'reg load / unload 검증 완료' : 'reg load / unload verified')
                    : (isKo ? '언로드 경고 확인' : 'Unload warning')
                  : displayedReport.mode === 'live_direct'
                  ? (isKo ? '실시간 HKLM 직접 조회' : 'Live HKLM Direct')
                  : (isKo ? '미리보기 시뮬레이션' : 'Preview Simulation')}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={mutedText}>{displayedReport.timestamp} · {(displayedReport.durationMs / 1000).toFixed(2)}s</span>
              <button
                type="button"
                onClick={handleExportHiveMarkdown}
                className={`inline-flex items-center gap-1 px-2 py-1 min-h-[26px] rounded-lg border font-sans text-[11px] font-semibold cursor-pointer transition-colors ${
                  isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Download className="w-3 h-3" />
                <span>Markdown</span>
              </button>
              <button
                type="button"
                onClick={handleExportHiveJson}
                className={`inline-flex items-center gap-1 px-2 py-1 min-h-[26px] rounded-lg border font-sans text-[11px] font-semibold cursor-pointer transition-colors ${
                  isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Download className="w-3 h-3" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                onClick={handleExportHiveHtml}
                className={`inline-flex items-center gap-1 px-2 py-1 min-h-[26px] rounded-lg border font-sans text-[11px] font-semibold cursor-pointer transition-colors ${
                  isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Download className="w-3 h-3" />
                <span>HTML</span>
              </button>
              <button
                type="button"
                onClick={handleExportHiveCsv}
                className={`inline-flex items-center gap-1 px-2 py-1 min-h-[26px] rounded-lg border font-sans text-[11px] font-semibold cursor-pointer transition-colors ${
                  isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Download className="w-3 h-3" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {/* Hive History & Baseline Comparison Diff Strip */}
          {(history.length > 0 || comparableBaselines.length > 0) && (
            <div className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${cardBg}`}>
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <GitCompare className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
                <span className="font-bold">
                  {isKo ? '이전 점검 대비 변화' : 'Baseline Comparison'}
                </span>
                {comparableBaselines.length > 0 ? (
                  <select
                    aria-label={isKo ? '비교 기준 하이브 점검 선택' : 'Select baseline hive audit'}
                    value={selectedBaselineId ?? ''}
                    onChange={(e) => setSelectedBaselineId(e.target.value || null)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-mono outline-none ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-800' : 'bg-slate-950 border-white/15 text-slate-200'
                    }`}
                  >
                    <option value="">{isKo ? '기준 선택 안 함' : 'No baseline'}</option>
                    {comparableBaselines.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.targetDrive} · {entry.timestamp} ({entry.findingIds.length} {isKo ? '건' : 'issues'})
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className={`text-[11px] ${mutedText}`}>
                    {isKo ? `이력 ${history.length}건 저장됨 (재점검 시 자동 비교)` : `${history.length} saved (auto-compares on next scan)`}
                  </span>
                )}
                {activeDiff && (
                  <span className="font-mono text-[11px] tabular-nums flex flex-wrap items-center gap-x-2">
                    <span className={activeDiff.findingsDelta < 0 ? (isLight ? 'text-emerald-700 font-bold' : 'text-emerald-400 font-bold') : activeDiff.findingsDelta > 0 ? (isLight ? 'text-rose-700 font-bold' : 'text-rose-400 font-bold') : mutedText}>
                      {activeDiff.findingsDelta > 0 ? `+${activeDiff.findingsDelta}` : activeDiff.findingsDelta}
                    </span>
                    <span className={isLight ? 'text-emerald-700' : 'text-emerald-400'}>
                      {isKo ? `해결 ${activeDiff.resolvedIds.length}` : `Resolved ${activeDiff.resolvedIds.length}`}
                    </span>
                    <span className={isLight ? 'text-amber-700' : 'text-amber-300'}>
                      {isKo ? `신규 ${activeDiff.newIds.length}` : `New ${activeDiff.newIds.length}`}
                    </span>
                    <span className={mutedText}>
                      {isKo ? `지속 ${activeDiff.recurringIds.length}` : `Recurring ${activeDiff.recurringIds.length}`}
                    </span>
                  </span>
                )}
              </div>
              {(selectedBaselineId || history.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedBaselineId && (
                    <button
                      type="button"
                      onClick={handleDeleteSelectedHiveBaseline}
                      title={isKo ? '선택한 기준선 이력 항목 삭제' : 'Delete selected baseline entry'}
                      className={`inline-flex items-center gap-1 px-2 py-1 min-h-[26px] rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                        isLight ? 'bg-white border-slate-300 text-slate-600 hover:text-rose-600 hover:bg-rose-50' : 'bg-white/5 border-white/15 text-slate-400 hover:text-rose-300 hover:bg-rose-950/30'
                      }`}
                    >
                      <X className="w-3 h-3" />
                      <span>{isKo ? '선택 삭제' : 'Delete Selected'}</span>
                    </button>
                  )}
                  {history.length > 0 && !confirmClearHistory && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(true)}
                      className={`inline-flex items-center gap-1 px-2 py-1 min-h-[26px] rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                        isLight ? 'bg-white border-slate-300 text-slate-600 hover:text-rose-600 hover:bg-rose-50' : 'bg-white/5 border-white/15 text-slate-400 hover:text-rose-300 hover:bg-rose-950/30'
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{isKo ? '이력 비우기' : 'Clear History'}</span>
                    </button>
                  )}
                  {history.length > 0 && confirmClearHistory && (
                    <>
                      <button
                        type="button"
                        onClick={handleClearHiveHistory}
                        className="inline-flex items-center gap-1 px-2 py-1 min-h-[26px] rounded-lg border border-rose-500 bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{isKo ? `전체 삭제 확인 (${history.length})` : `Confirm Clear (${history.length})`}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearHistory(false)}
                        className={`px-2 py-1 min-h-[26px] rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {isKo ? '취소' : 'Cancel'}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {displayedReport.policyContext?.isMdmOrPolicyManaged && (
            <div
              className={`rounded-xl border px-3.5 py-2 flex items-center gap-2 text-xs ${
                isLight
                  ? 'bg-sky-50 border-sky-200 text-sky-900'
                  : 'bg-sky-950/35 border-sky-500/30 text-sky-200'
              }`}
            >
              <ShieldAlert className={`w-4 h-4 shrink-0 ${isLight ? 'text-sky-600' : 'text-sky-400'}`} />
              <span>
                {isKo
                  ? `관리 환경 감지 (${displayedReport.policyContext.managementLabel || 'Intune/MDM · GPO'}): Windows Update·Defender 정책 잠금은 조직 관리 의도 가능성이 있어 안내(info) 수준으로 표시됩니다.`
                  : `Managed environment detected (${displayedReport.policyContext.managementLabel || 'Intune/MDM · GPO'}): Windows Update/Defender policy locks are downgraded to info as likely intentional corporate policy.`}
              </span>
            </div>
          )}

          {/* 5 Registry Hive Files Status Strip */}
          {displayedReport.hiveFiles.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {displayedReport.hiveFiles.map((hf) => {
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

          {/* Search, Status Filter & Abnormal-Only Toolbar */}
          <div className={`rounded-xl border px-3 py-2.5 flex flex-wrap items-center gap-2 text-xs ${cardBg}`}>
            <div className="relative flex-1 min-w-[180px]">
              <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${mutedText}`} />
              <input
                type="text"
                value={hiveSearchQuery}
                onChange={(e) => setHiveSearchQuery(e.target.value)}
                aria-label={isKo ? '하이브 점검 항목 및 이상 키 검색' : 'Search hive checks and findings'}
                placeholder={isKo ? '하이브, 항목, 경로, 측정값 검색...' : 'Search hive, check, key path...'}
                className={`w-full pl-8 pr-3 py-1 min-h-[30px] rounded-lg border text-xs outline-none ${
                  isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-white/15 text-slate-100'
                }`}
              />
            </div>

            <div className="inline-flex rounded-lg border overflow-hidden text-[11px] font-semibold shrink-0 border-slate-300/60 dark:border-white/15">
              {([
                ['all', isKo ? '전체' : 'All'],
                ['failed', isKo ? '실패/심각' : 'Failed'],
                ['warning', isKo ? '경고' : 'Warning'],
                ['passed', isKo ? '정상' : 'Passed']
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setHiveStatusFilter(key)}
                  className={`px-2 py-1 min-h-[30px] cursor-pointer transition-colors ${
                    hiveStatusFilter === key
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

            <label
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[30px] rounded-lg border text-[11px] font-semibold cursor-pointer select-none ${
                abnormalOnly
                  ? isLight
                    ? 'bg-amber-50 border-amber-400 text-amber-900'
                    : 'bg-amber-950/40 border-amber-500/45 text-amber-200'
                  : isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <input
                type="checkbox"
                checked={abnormalOnly}
                onChange={(e) => setAbnormalOnly(e.target.checked)}
                className="w-3.5 h-3.5 accent-amber-600 rounded cursor-pointer"
              />
              <span>{isKo ? '이상 항목만 보기' : 'Abnormal Only'}</span>
            </label>

            <span className={`font-mono text-[11px] tabular-nums ${mutedText}`}>
              {filteredHiveChecks.length}/{displayedReport.checks.length}
            </span>

            {hasActiveHiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setHiveSearchQuery('');
                  setHiveStatusFilter('all');
                  setAbnormalOnly(false);
                }}
                className={`px-2 py-1 min-h-[30px] rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                }`}
              >
                {isKo ? '필터 초기화' : 'Reset'}
              </button>
            )}
          </div>

          {/* Diagnostic Checks Table */}
          <div className={`rounded-xl border divide-y ${cardBg} ${isLight ? 'divide-slate-200' : 'divide-white/10'}`}>
            {filteredHiveChecks.length === 0 ? (
              <div className={`px-3.5 py-5 text-center text-xs ${mutedText}`}>
                {isKo ? '현재 검색/필터 조건에 일치하는 점검 항목이 없습니다.' : 'No audit checks match the current filter.'}
              </div>
            ) : (
              filteredHiveChecks.map((chk) => (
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
              ))
            )}
          </div>

          {/* Actionable Findings & Offline Hive Repairs */}
          {displayedReport.findings.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {isKo
                      ? `감지된 손상 · 이상 레지스트리 키 (${filteredHiveFindings.length}/${displayedReport.findings.length}건)`
                      : `Detected Damaged / Abnormal Registry Keys (${filteredHiveFindings.length}/${displayedReport.findings.length})`}
                  </span>
                </div>
                {importedHiveBundle?.mode !== 'view' && displayedReport.findings.some((f) => f.offlineRepairable) && (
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
              {filteredHiveFindings.length === 0 ? (
                <div className={`rounded-xl border p-4 text-center text-xs ${cardBg} ${mutedText}`}>
                  {isKo ? '현재 필터 조건에 일치하는 이상 레지스트리 키가 없습니다.' : 'No abnormal registry keys match the current filter.'}
                </div>
              ) : filteredHiveFindings.map((f) => {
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
                      {importedHiveBundle?.mode !== 'view' && f.offlineRepairable && (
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
