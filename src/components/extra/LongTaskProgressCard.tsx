import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Play,
  Square,
  Terminal,
  Wrench,
  X,
  Ban,
  ShieldCheck,
  RotateCw
} from 'lucide-react';
import {
  analyzeLongTaskFailure,
  formatElapsedDuration,
  type LongTaskProgressState
} from '@/services/longTaskProgressService';

interface LongTaskProgressCardProps {
  task: LongTaskProgressState;
  lang: 'KO' | 'EN';
  isLight: boolean;
  isBusy?: boolean;
  onCancel: () => void;
  onDismiss: () => void;
  autoRescanAfterComplete?: boolean;
  onToggleAutoRescan?: (enabled: boolean) => void;
  onRequestRescan?: () => void;
  onRetryTask?: (fixKey: string) => void;
  onRunSuggestedFix?: (fixKey: string) => void;
}

export const LongTaskProgressCard: React.FC<LongTaskProgressCardProps> = ({
  task,
  lang,
  isLight,
  isBusy = false,
  onCancel,
  onDismiss,
  autoRescanAfterComplete = false,
  onToggleAutoRescan,
  onRequestRescan,
  onRetryTask,
  onRunSuggestedFix
}) => {
  const isKo = lang === 'KO';
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [showLogs, setShowLogs] = useState(true);
  const [copyStatus, setCopyStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (task.phase !== 'running') {
      setConfirmCancel(false);
    }
  }, [task.phase]);

  useEffect(() => {
    if (showLogs && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [task.logs, showLogs]);

  const timeoutMinutes = Math.max(1, Math.round(task.timeoutMs / 60_000));
  const elapsedLabel = formatElapsedDuration(task.elapsedMs);
  const pct = task.percent !== null ? Math.max(0, Math.min(100, task.percent)) : null;
  const silenceSec =
    task.phase === 'running' && task.lastOutputAt
      ? Math.max(0, Math.floor((Date.now() - task.lastOutputAt) / 1000))
      : 0;
  const failureGuide =
    task.phase === 'error' || task.phase === 'cancelled'
      ? analyzeLongTaskFailure({
          fixKey: task.fixKey,
          phase: task.phase,
          errorMessage: task.errorMessage,
          logs: task.logs,
          exitCode: task.exitCode,
          isOfflineTarget: task.isOfflineTarget,
          targetDrive: task.targetDrive,
          elapsedMs: task.elapsedMs,
          timeoutMs: task.timeoutMs
        })
      : null;

  const handleCopyDiagnosticLog = async () => {
    const lines = [
      `[${task.title}] fixKey=${task.fixKey} phase=${task.phase} exitCode=${task.exitCode ?? 'N/A'}`,
      `offline=${Boolean(task.isOfflineTarget)} drive=${task.targetDrive || 'C'} elapsed=${elapsedLabel}`,
      task.errorMessage ? `error=${task.errorMessage}` : '',
      failureGuide ? `diagnosis=${failureGuide.category} cbsLog=${failureGuide.cbsLogPathHint}` : '',
      '--- Recent Output ---',
      ...task.logs.slice(-40)
    ]
      .filter(Boolean)
      .join('\n');
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(lines);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = lines;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    setCopyStatus({
      ok,
      text: ok
        ? isKo
          ? '진단 로그를 클립보드에 복사했습니다.'
          : 'Copied failure log to clipboard.'
        : isKo
        ? '클립보드 복사에 실패했습니다.'
        : 'Copy failed.'
    });
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopyStatus(null), 2400);
  };

  const containerTone =
    task.phase === 'running'
      ? isLight
        ? 'bg-indigo-50/90 border-indigo-300 text-indigo-950'
        : 'bg-indigo-950/40 border-indigo-500/40 text-indigo-100'
      : task.phase === 'completed'
      ? isLight
        ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
        : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-100'
      : task.phase === 'cancelled'
      ? isLight
        ? 'bg-amber-50 border-amber-300 text-amber-950'
        : 'bg-amber-950/35 border-amber-500/40 text-amber-100'
      : isLight
      ? 'bg-rose-50 border-rose-300 text-rose-950'
      : 'bg-rose-950/35 border-rose-500/40 text-rose-100';

  const barFillTone =
    task.phase === 'completed'
      ? 'bg-emerald-500'
      : task.phase === 'cancelled'
      ? 'bg-amber-500'
      : task.phase === 'error'
      ? 'bg-rose-500'
      : 'bg-indigo-500';

  const statusText =
    task.phase === 'running'
      ? isKo
        ? '실시간 진행 중'
        : 'Running'
      : task.phase === 'completed'
      ? isKo
        ? '완료됨'
        : 'Completed'
      : task.phase === 'cancelled'
      ? isKo
        ? '사용자 중단됨'
        : 'Cancelled'
      : isKo
      ? '오류로 중단됨'
      : 'Failed';

  const Icon =
    task.phase === 'running'
      ? Loader2
      : task.phase === 'completed'
      ? CheckCircle2
      : task.phase === 'cancelled'
      ? Ban
      : AlertCircle;

  return (
    <section
      data-testid="long-task-progress-card"
      role="status"
      aria-live="polite"
      className={`rounded-2xl border p-4 space-y-3 transition-colors ${containerTone}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <Icon
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              task.phase === 'running'
                ? 'animate-spin text-indigo-500'
                : task.phase === 'completed'
                ? 'text-emerald-500'
                : task.phase === 'cancelled'
                ? 'text-amber-500'
                : 'text-rose-500'
            }`}
          />
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-sm font-bold truncate">{task.title}</span>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  isLight ? 'bg-white/75 text-slate-800' : 'bg-white/10 text-slate-100'
                }`}
              >
                {statusText}
              </span>
              {task.stepLabel && (
                <span className="text-xs font-semibold opacity-85">{task.stepLabel}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums opacity-80">
              <span>
                {isKo ? `경과 ${elapsedLabel}` : `Elapsed ${elapsedLabel}`}
              </span>
              <span>
                {isKo ? `최대 대기 ${timeoutMinutes}분` : `Timeout ${timeoutMinutes}m`}
              </span>
              {pct !== null && (
                <span data-testid="long-task-percent" className="font-bold">
                  {pct.toFixed(pct % 1 === 0 ? 0 : 1)}%
                </span>
              )}
              {task.phase === 'running' && task.sleepGuardActive && (
                <span
                  data-testid="long-task-sleep-guard-badge"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>{isKo ? '절전 방지 중' : 'Sleep Blocked'}</span>
                </span>
              )}
              {task.phase === 'running' && silenceSec >= 45 && (
                <span
                  data-testid="long-task-silence-badge"
                  className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300"
                >
                  <span>
                    {isKo
                      ? `출력 대기 ${silenceSec}s · WinSxS/CBS 검증 진행 중`
                      : `Waiting ${silenceSec}s · CBS verification active`}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {task.phase === 'running' ? (
            confirmCancel ? (
              <>
                <button
                  type="button"
                  data-testid="long-task-cancel-confirm-btn"
                  onClick={() => {
                    setConfirmCancel(false);
                    onCancel();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>{isKo ? '즉시 중단 확인' : 'Confirm Stop'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className={`px-2.5 py-1.5 min-h-[34px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'bg-white/5 border-white/20 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {isKo ? '계속 실행' : 'Keep Running'}
                </button>
              </>
            ) : (
              <button
                type="button"
                data-testid="long-task-cancel-btn"
                onClick={() => setConfirmCancel(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-white border-rose-300 text-rose-700 hover:bg-rose-50'
                    : 'bg-rose-950/50 border-rose-500/40 text-rose-200 hover:bg-rose-900/50'
                }`}
              >
                <Square className="w-3 h-3 fill-current" />
                <span>{isKo ? '작업 중단' : 'Stop Task'}</span>
              </button>
            )
          ) : (
            <div className="flex items-center gap-1.5">
              {task.phase === 'completed' && onRequestRescan && (
                <button
                  type="button"
                  data-testid="long-task-rescan-btn"
                  onClick={onRequestRescan}
                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>{isKo ? '지금 다시 검사' : 'Rescan Now'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onDismiss}
                aria-label={isKo ? '진행 패널 닫기' : 'Dismiss progress card'}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/20 text-slate-200 hover:bg-white/10'
                }`}
              >
                <X className="w-3.5 h-3.5" />
                <span>{isKo ? '닫기' : 'Dismiss'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {onToggleAutoRescan && (
        <label
          className={`inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none ${
            isLight ? 'text-slate-700' : 'text-slate-200'
          }`}
        >
          <input
            type="checkbox"
            data-testid="long-task-auto-rescan-toggle"
            checked={autoRescanAfterComplete}
            onChange={(e) => onToggleAutoRescan(e.target.checked)}
            className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
          />
          <span>
            {isKo
              ? '복구 완료 후 자동 진단 재검사 자동 실행'
              : 'Automatically run diagnostic rescan after repair completes'}
          </span>
        </label>
      )}

      {/* Progress Bar */}
      <div
        className={`w-full h-2.5 rounded-full overflow-hidden ${
          isLight ? 'bg-slate-200/90' : 'bg-black/40'
        }`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct !== null ? Math.round(pct) : undefined}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barFillTone} ${
            task.phase === 'running' && pct === null ? 'w-2/5 animate-pulse' : ''
          }`}
          style={pct !== null ? { width: `${pct}%` } : undefined}
        />
      </div>

      {task.phase === 'error' && task.errorMessage && (
        <p className="text-xs font-medium opacity-90 break-words">{task.errorMessage}</p>
      )}

      {failureGuide && (
        <div
          data-testid="long-task-recovery-guide"
          className={`rounded-xl border p-3 space-y-2 text-xs ${
            isLight
              ? 'bg-white/90 border-rose-200 text-slate-900'
              : 'bg-black/35 border-white/15 text-slate-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[11px] ${
                  task.phase === 'cancelled'
                    ? isLight
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-amber-500/20 text-amber-200'
                    : isLight
                    ? 'bg-rose-100 text-rose-900'
                    : 'bg-rose-500/20 text-rose-200'
                }`}
              >
                <Wrench className="w-3 h-3" />
                <span>{isKo ? failureGuide.categoryLabelKo : failureGuide.categoryLabelEn}</span>
              </span>
              {task.isOfflineTarget && (
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                    isLight ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-500/20 text-indigo-200'
                  }`}
                >
                  {isKo ? `오프라인 ${task.targetDrive || 'C'}:` : `Offline ${task.targetDrive || 'C'}:`}
                </span>
              )}
              <span className="font-bold">
                {isKo ? failureGuide.headlineKo : failureGuide.headlineEn}
              </span>
            </div>
          </div>

          <p className={`text-[11.5px] leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
            {isKo ? failureGuide.guidanceKo : failureGuide.guidanceEn}{' '}
            <span className="font-mono opacity-85">({failureGuide.cbsLogPathHint})</span>
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {failureGuide.suggestedFixKey && onRunSuggestedFix && (
              <button
                type="button"
                disabled={isBusy}
                data-testid="long-task-suggested-fix-btn"
                onClick={() => onRunSuggestedFix(failureGuide.suggestedFixKey!)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer transition-colors"
              >
                <Play className="w-3 h-3" />
                <span>
                  {isKo
                    ? failureGuide.suggestedLabelKo || failureGuide.suggestedFixKey
                    : failureGuide.suggestedLabelEn || failureGuide.suggestedFixKey}
                </span>
              </button>
            )}
            {failureGuide.retryRecommended && onRetryTask && (
              <button
                type="button"
                disabled={isBusy}
                data-testid="long-task-retry-btn"
                onClick={() => onRetryTask(task.fixKey)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg border text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/10 border-white/20 text-slate-100 hover:bg-white/15'
                }`}
              >
                <RotateCw className="w-3 h-3" />
                <span>{isKo ? '다시 시도' : 'Retry'}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="long-task-copy-log-btn"
              onClick={() => void handleCopyDiagnosticLog()}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              {copyStatus?.ok ? (
                <Check className="w-3 h-3 text-emerald-500" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>{isKo ? '진단 로그 복사' : 'Copy Log'}</span>
            </button>
            {copyStatus && (
              <span className="text-[11px] font-semibold opacity-90">{copyStatus.text}</span>
            )}
          </div>
        </div>
      )}

      {/* Live Streaming Log Console */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => setShowLogs((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-[11px] font-bold opacity-85 hover:opacity-100 cursor-pointer"
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>
            {isKo
              ? `실시간 로그 (${task.logs.length}줄)`
              : `Live Output (${task.logs.length} lines)`}
          </span>
          {showLogs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {showLogs && (
          <div
            ref={logContainerRef}
            data-testid="long-task-live-logs"
            className={`max-h-48 overflow-y-auto rounded-xl border p-2.5 font-mono text-[11px] leading-relaxed space-y-0.5 ${
              isLight
                ? 'bg-slate-900 border-slate-300 text-slate-100'
                : 'bg-black/50 border-white/10 text-slate-200'
            }`}
          >
            {task.logs.length === 0 ? (
              <div className="opacity-60">
                {isKo
                  ? '프로세스 출력 대기 중... (시스템 상태에 따라 첫 출력까지 수십 초가 걸릴 수 있습니다)'
                  : 'Waiting for process output... (first line may take a moment)'}
              </div>
            ) : (
              task.logs.map((line, idx) => (
                <div key={`${idx}-${line.slice(0, 12)}`} className="whitespace-pre-wrap break-all">
                  {line}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
};
