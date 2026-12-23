import React from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  FileText,
  History,
  Loader2,
  Microscope,
  Printer,
  RotateCcw,
  ScanSearch,
  Send,
  ShieldAlert,
  Square,
  Upload,
  Wrench,
  Zap
} from 'lucide-react';
import type { FullScanReport, RuntimeScanContext, ScanDepth } from '@/services/windowsAutoScanner';

interface DiagnosticHeaderToolbarProps {
  isLight: boolean;
  isKo: boolean;
  isExpertMode: boolean;
  mutedText: string;
  phase: 'idle' | 'scanning' | 'diagnosed' | 'applying' | 'verifying' | 'verified';
  isBusy: boolean;
  isExecuting: boolean;
  report: FullScanReport | null;
  runtimeCtx: RuntimeScanContext;
  probeCounts: { quick: number; deep: number };
  selectedDomainsCount: number;
  scanDepth: ScanDepth;
  scanHistoryCount: number;
  rollbackCount: number;
  overrideLogCount: number;
  showHistory: boolean;
  showBsodLookup: boolean;
  showHiveAudit: boolean;
  showPolicyOverrideDrawer: boolean;
  copiedSummary: boolean;
  importInputRef: React.RefObject<HTMLInputElement | null>;
  onStartScan: () => void;
  onCancelScan: () => void;
  onChangeDepth: (depth: ScanDepth) => void;
  onToggleHistory: () => void;
  onToggleBsodLookup: () => void;
  onToggleHiveAudit: () => void;
  onOpenRollbackDrawer: () => void;
  onTogglePolicyOverrideDrawer: () => void;
  onOpenWinpeBootDrawer: () => void;
  onImportJsonFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSwitchToExpertMode: () => void;
  onCopySummary: () => void;
  onSaveEasySummary: () => void;
  onPrintReport: () => void;
  onSendToServer?: () => void;
  isSendingServer?: boolean;
  onExportMarkdown: () => void;
  onExportJson: () => void;
  onExportHtml: () => void;
  onExportCsv: () => void;
}

export const DiagnosticHeaderToolbar: React.FC<DiagnosticHeaderToolbarProps> = ({
  isLight,
  isKo,
  isExpertMode,
  mutedText,
  phase,
  isBusy,
  isExecuting,
  report,
  runtimeCtx,
  probeCounts,
  selectedDomainsCount,
  scanDepth,
  scanHistoryCount,
  rollbackCount,
  overrideLogCount,
  showHistory,
  showBsodLookup,
  showHiveAudit,
  showPolicyOverrideDrawer,
  copiedSummary,
  importInputRef,
  onStartScan,
  onCancelScan,
  onChangeDepth,
  onToggleHistory,
  onToggleBsodLookup,
  onToggleHiveAudit,
  onOpenRollbackDrawer,
  onTogglePolicyOverrideDrawer,
  onOpenWinpeBootDrawer,
  onImportJsonFile,
  onSwitchToExpertMode,
  onCopySummary,
  onSaveEasySummary,
  onPrintReport,
  onSendToServer,
  isSendingServer = false,
  onExportMarkdown,
  onExportJson,
  onExportHtml,
  onExportCsv
}) => {
  const neutralBtnClass = isLight
    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10';

  return (
    <div className="px-5 py-4 space-y-3.5">
      {/* Title Row + Primary Scan Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
              isLight ? 'bg-emerald-600 text-white' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
            }`}
          >
            <ScanSearch className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className={`text-base font-bold tracking-tight break-keep ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {isKo ? '윈도우 자동 오류 스캔 및 정밀 해결' : 'Windows Auto-Diagnostics & Verified Resolver'}
              </h2>
              {report ? (
                <span className={`text-xs font-mono tabular-nums whitespace-nowrap ${mutedText}`}>
                  ·{' '}
                  {report.isWinPE
                    ? (isKo ? `WinPE 오프라인 (${report.targetDrive || 'C:'})` : `WinPE Offline (${report.targetDrive || 'C:'})`)
                    : report.isOfflineTarget
                    ? (isKo ? `멀티부팅 오프라인 (${report.targetDrive || 'C:'})` : `Multi-Boot Offline (${report.targetDrive || 'C:'})`)
                    : report.isLiveRuntime
                    ? (isKo ? `실시간 Windows (${report.targetDrive || 'C:'})` : `Live Windows (${report.targetDrive || 'C:'})`)
                    : (isKo ? '미리보기 진단' : 'Preview Simulation')}
                </span>
              ) : runtimeCtx.isLive && runtimeCtx.isOfflineTarget ? (
                <span className={`text-xs font-mono tabular-nums whitespace-nowrap ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                  ·{' '}
                  {runtimeCtx.isWinPE
                    ? (isKo ? `WinPE 오프라인 대상 (${runtimeCtx.targetDrive})` : `WinPE Target (${runtimeCtx.targetDrive})`)
                    : (isKo ? `보조 OS 오프라인 대상 (${runtimeCtx.targetDrive})` : `Offline OS Target (${runtimeCtx.targetDrive})`)}
                </span>
              ) : null}
            </div>
            <p className={`text-xs mt-1 leading-relaxed break-keep ${mutedText}`}>
              {isKo
                ? `업데이트·네트워크·블루스크린(BSOD) 코드·앱 충돌·무결성·성능·주변장치·보안 8개 영역 심층 ${probeCounts.deep}항목(빠름 ${probeCounts.quick}항목)을 병렬 분석해 근본 원인별 복구 순서를 제안합니다.`
                : `Runs ${probeCounts.deep} deep (${probeCounts.quick} quick) parallel probes across 8 Windows domains (including BSOD stop codes & Minidumps) with root-cause repair roadmaps.`}
            </p>
          </div>
        </div>

        <div className="shrink-0 self-start sm:self-center">
          {phase === 'scanning' ? (
            <button
              type="button"
              onClick={onCancelScan}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
            >
              <Square className="w-3.5 h-3.5" />
              <span>{isKo ? '스캔 중지' : 'Stop Scan'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={selectedDomainsCount === 0 || isBusy || isExecuting}
              onClick={onStartScan}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {phase === 'verifying' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanSearch className="w-4 h-4" />}
              <span>
                {report
                  ? (isKo ? '윈도우 다시 스캔' : 'Re-Scan Windows')
                  : (isKo ? '윈도우 자동 스캔 시작' : 'Start Windows Auto-Scan')}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Secondary Toolbar: Depth Selector + History + Exports */}
      <div
        className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 ${
          isLight ? 'border-slate-200/80' : 'border-white/10'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={isKo ? '스캔 깊이 선택' : 'Scan Depth'}
            className={`flex items-center p-0.5 rounded-xl border ${
              isLight ? 'bg-slate-50 border-slate-300' : 'bg-slate-950/60 border-white/15'
            }`}
          >
            <button
              type="button"
              disabled={isBusy}
              aria-pressed={scanDepth === 'quick'}
              onClick={() => onChangeDepth('quick')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                scanDepth === 'quick'
                  ? 'bg-indigo-600 text-white'
                  : isLight
                  ? 'text-slate-700 hover:bg-slate-200/70'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{isKo ? '빠른 점검' : 'Quick Scan'}</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              aria-pressed={scanDepth === 'deep'}
              onClick={() => onChangeDepth('deep')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                scanDepth === 'deep'
                  ? 'bg-indigo-600 text-white'
                  : isLight
                  ? 'text-slate-700 hover:bg-slate-200/70'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              <Microscope className="w-3.5 h-3.5" />
              <span>{isKo ? '정밀 심층 스캔' : 'Deep Audit'}</span>
            </button>
          </div>

          {scanHistoryCount > 0 && (
            <button
              type="button"
              onClick={onToggleHistory}
              aria-expanded={showHistory}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                showHistory ? 'bg-indigo-600 border-indigo-500 text-white' : neutralBtnClass
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>{isKo ? '스캔 기록' : 'History'}</span>
              <span className="font-mono tabular-nums opacity-80">({scanHistoryCount})</span>
            </button>
          )}

          {isExpertMode ? (
            <>
              <button
                type="button"
                onClick={onToggleBsodLookup}
                aria-expanded={showBsodLookup}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  showBsodLookup ? 'bg-rose-600 border-rose-500 text-white' : neutralBtnClass
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{isKo ? '블루스크린 코드 조회' : 'BSOD Code Lookup'}</span>
              </button>

              <button
                type="button"
                disabled={isBusy || isExecuting}
                onClick={onToggleHiveAudit}
                aria-expanded={showHiveAudit}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                  showHiveAudit ? 'bg-indigo-600 border-indigo-500 text-white' : neutralBtnClass
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>{isKo ? '오프라인 하이브 마운트 진단' : 'Offline Hive Audit'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenRollbackDrawer}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${neutralBtnClass}`}
              >
                <RotateCcw className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {isKo
                    ? `백업 롤백${rollbackCount > 0 ? ` (${rollbackCount})` : ''}`
                    : `Rollback${rollbackCount > 0 ? ` (${rollbackCount})` : ''}`}
                </span>
              </button>

              <button
                type="button"
                onClick={onTogglePolicyOverrideDrawer}
                aria-expanded={showPolicyOverrideDrawer}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  showPolicyOverrideDrawer ? 'bg-sky-600 border-sky-500 text-white' : neutralBtnClass
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-sky-500" />
                <span>
                  {isKo
                    ? `정책 해제 이력${overrideLogCount > 0 ? ` (${overrideLogCount})` : ''}`
                    : `Override Log${overrideLogCount > 0 ? ` (${overrideLogCount})` : ''}`}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenWinpeBootDrawer}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-amber-50/70 border-amber-300 text-amber-900 hover:bg-amber-100'
                    : 'bg-amber-950/30 border-amber-500/35 text-amber-200 hover:bg-amber-900/40'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>{isKo ? 'WinPE 부트 · 드라이버 제거' : 'WinPE EFI/BCD & Drivers'}</span>
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={onImportJsonFile}
                className="hidden"
                aria-hidden="true"
              />
              <button
                type="button"
                disabled={isBusy || isExecuting}
                onClick={() => importInputRef.current?.click()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${neutralBtnClass}`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isKo ? '리포트 불러오기' : 'Import JSON'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSwitchToExpertMode}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-indigo-700 hover:bg-indigo-50'
                  : 'bg-white/5 border-white/15 text-indigo-300 hover:bg-indigo-500/15'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>{isKo ? '전문가 도구 열기' : 'Open Expert Tools'}</span>
            </button>
          )}
        </div>

        {report && phase !== 'scanning' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onCopySummary}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${neutralBtnClass}`}
            >
              {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSummary ? (isKo ? '복사됨' : 'Copied') : (isKo ? '요약 복사' : 'Copy')}</span>
            </button>
            <button
              type="button"
              onClick={onSaveEasySummary}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${neutralBtnClass}`}
            >
              <FileText className="w-3.5 h-3.5 text-emerald-500" />
              <span>{isKo ? '쉬운 요약 저장' : 'Save Summary'}</span>
            </button>
            <button
              type="button"
              onClick={onPrintReport}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${neutralBtnClass}`}
            >
              <Printer className="w-3.5 h-3.5 text-indigo-400" />
              <span>{isKo ? '인쇄' : 'Print'}</span>
            </button>
            {onSendToServer && (
              <button
                type="button"
                disabled={isSendingServer}
                onClick={onSendToServer}
                data-testid="diagnostics-send-server-button"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${neutralBtnClass}`}
              >
                {isSendingServer ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-violet-400" />
                )}
                <span>{isKo ? '서버 전송' : 'Send'}</span>
              </button>
            )}
            {isExpertMode && (
              <>
                <button
                  type="button"
                  onClick={onExportMarkdown}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${neutralBtnClass}`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>MD</span>
                </button>
                <button
                  type="button"
                  onClick={onExportJson}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${neutralBtnClass}`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>
                <button
                  type="button"
                  onClick={onExportHtml}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${neutralBtnClass}`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>HTML</span>
                </button>
                <button
                  type="button"
                  onClick={onExportCsv}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${neutralBtnClass}`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
