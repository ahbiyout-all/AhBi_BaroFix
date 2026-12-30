import React from 'react';
import { systemApi, getPowerShellTimeoutMs } from '@/services/systemApi';
import {
  appendLiveLogLines,
  detectStepMarker,
  extractProgressPercent,
  type LongTaskProgressState
} from '@/services/longTaskProgressService';

export interface LongTaskRunResult {
  success: boolean;
  output?: string;
  error?: string;
  exitCode?: number;
  cancelled?: boolean;
}

export function useLongTaskRunner(lang: 'KO' | 'EN') {
  const [longTaskState, setLongTaskState] = React.useState<LongTaskProgressState | null>(null);
  const activeLongCancelRef = React.useRef<(() => Promise<void>) | null>(null);
  const longTaskStepRef = React.useRef<1 | 2>(1);

  React.useEffect(() => {
    if (!longTaskState || longTaskState.phase !== 'running') return;
    const timer = window.setInterval(() => {
      setLongTaskState((prev) =>
        prev && prev.phase === 'running'
          ? { ...prev, elapsedMs: Date.now() - prev.startedAt }
          : prev
      );
    }, 500);
    return () => window.clearInterval(timer);
  }, [longTaskState?.phase, longTaskState?.jobId]);

  const cancelLongTask = React.useCallback(() => {
    if (activeLongCancelRef.current) {
      void activeLongCancelRef.current();
    }
  }, []);

  const dismissLongTask = React.useCallback(() => {
    setLongTaskState(null);
  }, []);

  const runLongTask = React.useCallback(
    async (params: {
      fixKey: string;
      actionId: string;
      title: string;
      script: string;
    }): Promise<LongTaskRunResult> => {
      const { fixKey, actionId, title, script } = params;
      const jobId = `${fixKey}-${Date.now()}`;
      const startedAt = Date.now();
      const timeoutMs = getPowerShellTimeoutMs(script, actionId);
      const isMaster = fixKey === 'masterRepair';
      longTaskStepRef.current = 1;

      setLongTaskState({
        jobId,
        fixKey,
        title,
        phase: 'running',
        percent: 0,
        stepLabel: isMaster
          ? lang === 'KO'
            ? '1/2단계 · DISM 이미지 복구'
            : 'Step 1/2 · DISM RestoreHealth'
          : fixKey === 'dism'
          ? lang === 'KO'
            ? 'DISM 구성 요소 저장소 복구'
            : 'DISM Component Store Repair'
          : lang === 'KO'
          ? 'SFC 시스템 파일 검사'
          : 'SFC System File Scan',
        startedAt,
        elapsedMs: 0,
        timeoutMs,
        logs: []
      });

      return new Promise<LongTaskRunResult>((resolveDone) => {
        void systemApi
          .startLongPowerShell({
            jobId,
            script,
            actionName: actionId,
            timeoutMs,
            onEvent: (ev) => {
              if (ev.type === 'done') {
                activeLongCancelRef.current = null;
                setLongTaskState((prev) =>
                  prev && prev.jobId === jobId
                    ? {
                        ...prev,
                        phase: ev.cancelled ? 'cancelled' : ev.success ? 'completed' : 'error',
                        percent: ev.success ? 100 : prev.percent,
                        elapsedMs: Date.now() - startedAt,
                        exitCode: ev.exitCode ?? null,
                        errorMessage: ev.cancelled ? undefined : ev.error
                      }
                    : prev
                );
                resolveDone({
                  success: Boolean(ev.success),
                  output: ev.output,
                  error: ev.error,
                  exitCode: ev.exitCode,
                  cancelled: Boolean(ev.cancelled)
                });
                return;
              }
              const chunkText = ev.chunk || '';
              if (!chunkText) return;
              setLongTaskState((prev) => {
                if (!prev || prev.jobId !== jobId) return prev;
                const nextLogs = appendLiveLogLines(prev.logs, chunkText);
                let nextStepLabel = prev.stepLabel;
                let nextPercent = prev.percent;
                for (const rawLine of chunkText.split(/\r?\n|\r/)) {
                  const stepHit = detectStepMarker(rawLine, lang === 'KO');
                  if (stepHit) {
                    longTaskStepRef.current = stepHit.step;
                    nextStepLabel = stepHit.label;
                  }
                  const pct = extractProgressPercent(rawLine, {
                    isMasterRepair: isMaster,
                    currentStep: longTaskStepRef.current
                  });
                  if (pct !== null) {
                    nextPercent = prev.percent !== null ? Math.max(prev.percent, pct) : pct;
                  }
                }
                return {
                  ...prev,
                  stepLabel: nextStepLabel,
                  percent: nextPercent,
                  elapsedMs: Date.now() - startedAt,
                  logs: nextLogs
                };
              });
            }
          })
          .then((handle) => {
            activeLongCancelRef.current = handle.cancel;
          })
          .catch((streamErr) => {
            activeLongCancelRef.current = null;
            resolveDone({
              success: false,
              error: streamErr instanceof Error ? streamErr.message : String(streamErr),
              exitCode: -1
            });
          });
      });
    },
    [lang]
  );

  return {
    longTaskState,
    runLongTask,
    cancelLongTask,
    dismissLongTask
  };
}
