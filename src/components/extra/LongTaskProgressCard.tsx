import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Square,
  Terminal,
  X,
  Ban
} from 'lucide-react';
import {
  formatElapsedDuration,
  type LongTaskProgressState
} from '@/services/longTaskProgressService';

interface LongTaskProgressCardProps {
  task: LongTaskProgressState;
  lang: 'KO' | 'EN';
  isLight: boolean;
  onCancel: () => void;
  onDismiss: () => void;
}

export const LongTaskProgressCard: React.FC<LongTaskProgressCardProps> = ({
  task,
  lang,
  isLight,
  onCancel,
  onDismiss
}) => {
  const isKo = lang === 'KO';
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [showLogs, setShowLogs] = useState(true);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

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
          )}
        </div>
      </div>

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
