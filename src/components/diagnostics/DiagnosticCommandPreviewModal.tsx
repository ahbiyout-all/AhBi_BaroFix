import React from 'react';
import { AlertTriangle, Check, Copy, Play, ShieldCheck, Terminal, X } from 'lucide-react';
import type { ScanIssue } from '@/services/windowsAutoScanner';
import {
  extractRegistryKeysFromCommand,
  FixRuntimeContext,
  getContextualFixCommandSpec
} from '@/services/fixCommandCatalog';
import type { HelpItem } from '@/constants/helpData';

export interface PreviewCommandModalState {
  mode: 'inspect' | 'batch' | 'single';
  issues: ScanIssue[];
  autoBackupRegistry: boolean;
}

interface DiagnosticCommandPreviewModalProps {
  modal: PreviewCommandModalState;
  isLight: boolean;
  isKo: boolean;
  isBusy: boolean;
  isExecuting: boolean;
  mutedText: string;
  activeSpecCtx: FixRuntimeContext;
  helpMap: Record<string, HelpItem>;
  copiedCmdKey: string | null;
  isIssueRebootRequired: (issue: ScanIssue) => boolean;
  onCopyCommand: (key: string, cmd: string) => void;
  onAutoBackupChange: (checked: boolean) => void;
  onClose: () => void;
  onConfirm: (pending: PreviewCommandModalState) => Promise<void>;
}

export const DiagnosticCommandPreviewModal: React.FC<DiagnosticCommandPreviewModalProps> = ({
  modal,
  isLight,
  isKo,
  isBusy,
  isExecuting,
  mutedText,
  activeSpecCtx,
  helpMap,
  copiedCmdKey,
  isIssueRebootRequired,
  onCopyCommand,
  onAutoBackupChange,
  onClose,
  onConfirm
}) => {
  const modalIssues = modal.issues;
  const allRegKeys = activeSpecCtx.isOfflineTarget
    ? []
    : Array.from(
        new Set(
          modalIssues.flatMap((iss) => {
            const spec = getContextualFixCommandSpec(iss.recommendedFixKey, activeSpecCtx);
            return spec?.cmd ? extractRegistryKeysFromCommand(spec.cmd) : [];
          })
        )
      );
  const hasCautionItems = modalIssues.some((i) => !i.safeToBatch || isIssueRebootRequired(i));
  const isInspectOnly = modal.mode === 'inspect';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isKo ? '명령어 미리보기 및 안전 확인' : 'Command Preview & Safety Confirmation'}
      onClick={onClose}
      className="fixed inset-0 z-[99990] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl max-h-[85vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col cursor-default ${
          isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
        }`}
      >
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Terminal className={`w-5 h-5 shrink-0 ${hasCautionItems ? 'text-amber-500' : 'text-indigo-400'}`} />
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">
                {isInspectOnly
                  ? isKo
                    ? 'PowerShell 실행 명령 미리보기 및 수동 복사'
                    : 'PowerShell Script Preview & Copy'
                  : isKo
                  ? `주의 필요 항목 포함 실행 확인 (${modalIssues.length}건)`
                  : `Confirm Fix Execution (${modalIssues.length} item(s))`}
              </h3>
              <p className={`text-[11px] font-mono ${mutedText}`}>
                {activeSpecCtx.isLive && activeSpecCtx.isWinPE
                  ? isKo
                    ? `실행 대상: WinPE 오프라인 (${activeSpecCtx.targetDrive})`
                    : `Target: WinPE Offline (${activeSpecCtx.targetDrive})`
                  : activeSpecCtx.isLive && activeSpecCtx.isOfflineTarget
                  ? isKo
                    ? `실행 대상: 멀티 부팅 오프라인 (${activeSpecCtx.targetDrive})`
                    : `Target: Multi-Boot Offline (${activeSpecCtx.targetDrive})`
                  : activeSpecCtx.isLive
                  ? isKo
                    ? `실행 대상: 실시간 Windows OS (${activeSpecCtx.targetDrive})`
                    : `Target: Live Windows OS (${activeSpecCtx.targetDrive})`
                  : isKo
                  ? '실행 환경: 미리보기 시뮬레이션'
                  : 'Target: Preview Simulation'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isKo ? '닫기' : 'Close'}
            className={`p-1.5 rounded-lg cursor-pointer ${
              isLight ? 'text-slate-500 hover:bg-slate-200' : 'text-slate-400 hover:bg-white/10'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {hasCautionItems && (
            <div
              className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                isLight ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-amber-950/30 border-amber-500/35 text-amber-200'
              }`}
            >
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>
                {isKo
                  ? '선택된 복구 항목 중 재부팅이 필요하거나 시스템 설정·서비스·레지스트리를 변경하는 주의 항목이 포함되어 있습니다. 실행 전 명령을 확인하고 계속하세요.'
                  : 'Selected fixes include items that modify system settings/registry or recommend a reboot. Review the commands below before proceeding.'}
              </span>
            </div>
          )}

          {allRegKeys.length > 0 && (
            <div
              className={`p-3 rounded-xl border space-y-1.5 text-xs ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
              }`}
            >
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={modal.autoBackupRegistry}
                  onChange={(e) => onAutoBackupChange(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                />
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>
                  {isKo
                    ? `실행 전 변경 대상 레지스트리 ${allRegKeys.length}개 자동 백업 (.reg 저장)`
                    : `Auto-backup ${allRegKeys.length} registry key(s) to .reg before executing`}
                </span>
              </label>
              <div className={`text-[11px] font-mono pl-6 break-all ${mutedText}`}>
                {allRegKeys.join(' · ')}
              </div>
            </div>
          )}

          <div className="space-y-3">
            {modalIssues.map((iss, idx) => {
              const spec = getContextualFixCommandSpec(iss.recommendedFixKey, activeSpecCtx);
              const helpEntry = helpMap[iss.recommendedFixKey];
              const offlineBlocked = activeSpecCtx.isOfflineTarget && spec && !spec.offlineSupported;
              return (
                <div
                  key={`modal-${iss.id}-${idx}`}
                  className={`p-3.5 rounded-xl border space-y-2 ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold">
                        {idx + 1}. {isKo ? iss.titleKo : iss.titleEn}
                        {helpEntry ? ` — ${helpEntry.title}` : ''}
                      </div>
                      <div className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                        {iss.recommendedFixKey}
                        {!iss.safeToBatch ? (isKo ? ' · 주의 필요' : ' · Caution') : ''}
                        {isIssueRebootRequired(iss) ? (isKo ? ' · 재부팅 권장' : ' · Reboot recommended') : ''}
                        {spec?.isOfflineAdapted
                          ? isKo
                            ? ` · ${spec.targetDrive} 오프라인 전용 명령`
                            : ` · Offline ${spec.targetDrive}`
                          : offlineBlocked
                          ? isKo
                            ? ' · 부팅 후 실행 필요'
                            : ' · Requires live OS'
                          : ''}
                      </div>
                    </div>
                    {spec?.cmd && (
                      <button
                        type="button"
                        onClick={() => onCopyCommand(`modal-${iss.id}`, spec.cmd)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {copiedCmdKey === `modal-${iss.id}` ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedCmdKey === `modal-${iss.id}` ? (isKo ? '복사됨' : 'Copied') : isKo ? '명령 복사' : 'Copy'}</span>
                      </button>
                    )}
                  </div>
                  <pre
                    className={`p-2.5 rounded-lg border font-mono text-[11px] overflow-x-auto leading-relaxed ${
                      isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-950 border-white/10 text-emerald-300'
                    }`}
                  >
                    {spec?.cmd || (isKo ? '# 내장 시스템 복구 루틴 (직접 스크립트 없음)' : '# Built-in system handler')}
                  </pre>
                </div>
              );
            })}
          </div>
        </div>

        <div
          className={`px-5 py-3.5 border-t flex items-center justify-end gap-2 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer ${
              isLight
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            {isKo ? '닫기' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={isBusy || isExecuting}
            onClick={() => void onConfirm(modal)}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Play className="w-3.5 h-3.5" />
            <span>
              {modal.mode === 'batch'
                ? isKo
                  ? `확인 후 ${modalIssues.length}개 적용 및 재스캔`
                  : `Confirm & Apply (${modalIssues.length})`
                : isKo
                ? '확인 후 복구 실행'
                : 'Confirm & Run Fix'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
