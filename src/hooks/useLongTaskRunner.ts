import React from 'react';
import { systemApi, getPowerShellTimeoutMs } from '@/services/systemApi';
import { useAppStore } from '@/store/useAppStore';
import {
  appendLiveLogLines,
  detectStepMarker,
  extractProgressPercent,
  loadAutoRescanPreference,
  saveAutoRescanPreference,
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
  const [autoRescanAfterComplete, setAutoRescanState] = React.useState<boolean>(() => loadAutoRescanPreference());
  const [lastCompletedRescanToken, setLastCompletedRescanToken] = React.useState<number>(0);
  const autoRescanRef = React.useRef<boolean>(autoRescanAfterComplete);
  autoRescanRef.current = autoRescanAfterComplete;

  const activeLongCancelRef = React.useRef<(() => Promise<void>) | null>(null);
  const cancelRequestedRef = React.useRef(false);
  const jobDoneRef = React.useRef(true);
  const ownsLockRef = React.useRef(false);
  const sleepGuardHeldRef = React.useRef(false);
  const longTaskStepRef = React.useRef<1 | 2>(1);

  const setAutoRescanAfterComplete = React.useCallback((enabled: boolean) => {
    setAutoRescanState(enabled);
    autoRescanRef.current = enabled;
    saveAutoRescanPreference(enabled);
  }, []);

  const releaseSleepGuard = React.useCallback(() => {
    if (!sleepGuardHeldRef.current) return;
    sleepGuardHeldRef.current = false;
    void systemApi.setPowerSaveBlocker(false);
  }, []);

  const releaseGlobalLock = React.useCallback(() => {
    if (!ownsLockRef.current) return;
    ownsLockRef.current = false;
    const store = useAppStore.getState();
    if (store.activeTaskLock?.source === 'system') {
      store.setActiveTaskLock(null);
    }
  }, []);

  React.useEffect(() => {
    return () => {
      releaseSleepGuard();
      releaseGlobalLock();
    };
  }, [releaseGlobalLock, releaseSleepGuard]);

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
    cancelRequestedRef.current = true;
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
      isOfflineTarget?: boolean;
      targetDrive?: string;
    }): Promise<LongTaskRunResult> => {
      const { fixKey, actionId, title, script, isOfflineTarget = false, targetDrive } = params;
      const jobId = `${fixKey}-${Date.now()}`;
      const startedAt = Date.now();
      const timeoutMs = getPowerShellTimeoutMs(script, actionId);
      const isMaster = fixKey === 'masterRepair';
      longTaskStepRef.current = 1;
      cancelRequestedRef.current = false;
      jobDoneRef.current = false;
      activeLongCancelRef.current = null;

      const store = useAppStore.getState();
      const isStandaloneSystemRun = store.activeTaskLock?.source !== 'diagnostics';
      if (isStandaloneSystemRun) {
        ownsLockRef.current = true;
        store.setActiveTaskLock({
          source: 'system',
          labelKo: title,
          labelEn: title,
          detailKo: '장기 복구 진행 중 · 다른 작업이 제한됩니다',
          detailEn: 'Long repair running · Other actions blocked',
          progress: 0,
          cancellable: false
        });
      }

      sleepGuardHeldRef.current = true;
      void systemApi.setPowerSaveBlocker(true, fixKey).then((active) => {
        if (!jobDoneRef.current && sleepGuardHeldRef.current) {
          setLongTaskState((prev) =>
            prev && prev.jobId === jobId ? { ...prev, sleepGuardActive: active } : prev
          );
        } else if (active) {
          void systemApi.setPowerSaveBlocker(false);
        }
      });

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
        lastOutputAt: startedAt,
        elapsedMs: 0,
        timeoutMs,
        logs: [],
        isOfflineTarget,
        targetDrive,
        sleepGuardActive: false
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
                jobDoneRef.current = true;
                activeLongCancelRef.current = null;
                const shouldAutoRescan =
                  isStandaloneSystemRun &&
                  Boolean(ev.success) &&
                  !ev.cancelled &&
                  autoRescanRef.current;
                releaseSleepGuard();
                releaseGlobalLock();
                setLongTaskState((prev) =>
                  prev && prev.jobId === jobId
                    ? {
                        ...prev,
                        phase: ev.cancelled ? 'cancelled' : ev.success ? 'completed' : 'error',
                        percent: ev.success ? 100 : prev.percent,
                        elapsedMs: Date.now() - startedAt,
                        exitCode: ev.exitCode ?? null,
                        errorMessage: ev.cancelled ? undefined : ev.error,
                        sleepGuardActive: false
                      }
                    : prev
                );
                if (shouldAutoRescan) {
                  setLastCompletedRescanToken(Date.now());
                }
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
                    nextPercent = nextPercent !== null ? Math.max(nextPercent, pct) : pct;
                  }
                }
                if (ownsLockRef.current && nextPercent !== prev.percent) {
                  const cur = useAppStore.getState();
                  if (cur.activeTaskLock?.source === 'system') {
                    cur.setActiveTaskLock({
                      ...cur.activeTaskLock,
                      progress: nextPercent
                    });
                  }
                }
                return {
                  ...prev,
                  stepLabel: nextStepLabel,
                  percent: nextPercent,
                  lastOutputAt: Date.now(),
                  elapsedMs: Date.now() - startedAt,
                  logs: nextLogs
                };
              });
            }
          })
          .then((handle) => {
            if (jobDoneRef.current) {
              activeLongCancelRef.current = null;
              return;
            }
            activeLongCancelRef.current = handle.cancel;
            if (cancelRequestedRef.current) {
              void handle.cancel();
            }
          })
          .catch((streamErr) => {
            jobDoneRef.current = true;
            activeLongCancelRef.current = null;
            releaseSleepGuard();
            releaseGlobalLock();
            const errMsg = streamErr instanceof Error ? streamErr.message : String(streamErr);
            setLongTaskState((prev) =>
              prev && prev.jobId === jobId
                ? {
                    ...prev,
                    phase: 'error',
                    elapsedMs: Date.now() - startedAt,
                    exitCode: -1,
                    errorMessage: errMsg,
                    sleepGuardActive: false
                  }
                : prev
            );
            resolveDone({
              success: false,
              error: errMsg,
              exitCode: -1
            });
          });
      });
    },
    [lang, releaseGlobalLock, releaseSleepGuard]
  );

  return {
    longTaskState,
    autoRescanAfterComplete,
    setAutoRescanAfterComplete,
    lastCompletedRescanToken,
    runLongTask,
    cancelLongTask,
    dismissLongTask
  };
}
