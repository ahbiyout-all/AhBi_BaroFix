import { create } from 'zustand';
import {
  WizardIssueRecord,
  WizardFeedMeta,
  WizardSyncDelta,
  WizardSyncHistoryEntry,
  KnowledgeSyncStatus,
  KnowledgeSourceMode,
  BUILTIN_WIZARD_SEED_ISSUES,
  loadCachedWizardKnowledge,
  loadWizardSyncHistory,
  appendWizardSyncHistory,
  clearWizardSyncHistory,
  isKnowledgeCacheFresh,
  isBrowserOnline,
  isLikelyConnectivityError,
  fetchRemoteWizardKnowledge
} from '@/services/wizardKnowledgeService';

export type KnowledgeSyncOrigin = 'startup' | 'deferred' | 'manual';
export type KnowledgeDeferredReason = 'offline' | 'network' | null;

interface KnowledgeState {
  issues: WizardIssueRecord[];
  feedMeta: WizardFeedMeta | null;
  status: KnowledgeSyncStatus;
  sourceMode: KnowledgeSourceMode;
  lastSyncedAt: string | null;
  errorMessage: string | null;
  hasInitialized: boolean;
  pendingDeferredSync: boolean;
  deferredReason: KnowledgeDeferredReason;
  retryCount: number;
  nextRetryAt: string | null;
  lastSyncDelta: WizardSyncDelta | null;
  lastSyncOrigin: KnowledgeSyncOrigin | null;
  lastSyncAttemptId: string | null;
  syncHistory: WizardSyncHistoryEntry[];
  initializeKnowledge: () => Promise<void>;
  syncKnowledge: (force?: boolean, origin?: KnowledgeSyncOrigin) => Promise<boolean>;
  retryPendingSync: (reason?: string) => Promise<boolean>;
  clearSyncHistory: () => void;
}

const DEFERRED_RETRY_DELAYS_MS = [
  15 * 1000,
  30 * 1000,
  60 * 1000,
  2 * 60 * 1000,
  5 * 60 * 1000
] as const;

const PERIODIC_WAKE_CHECK_MS = 10 * 60 * 1000;
const MIN_EVENT_RETRY_GAP_MS = 8 * 1000;

let inFlightSync: Promise<boolean> | null = null;
let deferredRetryTimer: ReturnType<typeof setTimeout> | null = null;
let periodicCheckTimer: ReturnType<typeof setInterval> | null = null;
let listenersAttached = false;
let lastAttemptStartedAt = 0;

const clearDeferredRetryTimer = () => {
  if (deferredRetryTimer !== null) {
    clearTimeout(deferredRetryTimer);
    deferredRetryTimer = null;
  }
};

export const useKnowledgeStore = create<KnowledgeState>((set, get) => {
  const scheduleDeferredRetry = (reason: Exclude<KnowledgeDeferredReason, null>) => {
    clearDeferredRetryTimer();

    const currentRetry = get().retryCount;
    // After quick backoff ladder completes (retryCount is 1-based after increment, so > length - 1 means exhausted),
    // keep pendingDeferredSync armed for 'online', focus, network-fix events, and periodic 10m wake checks.
    if (currentRetry >= DEFERRED_RETRY_DELAYS_MS.length) {
      set({
        pendingDeferredSync: true,
        deferredReason: reason,
        nextRetryAt: null
      });
      return;
    }

    const delayIdx = Math.max(0, currentRetry - 1);
    const delayMs = DEFERRED_RETRY_DELAYS_MS[delayIdx];
    const nextRetryAt = new Date(Date.now() + delayMs).toISOString();

    set({
      pendingDeferredSync: true,
      deferredReason: reason,
      nextRetryAt
    });

    deferredRetryTimer = setTimeout(() => {
      deferredRetryTimer = null;
      const latest = get();
      if (!latest.pendingDeferredSync || latest.status === 'syncing') return;

      if (!isBrowserOnline()) {
        set({ nextRetryAt: null });
        return;
      }

      void latest.syncKnowledge(false, 'deferred');
    }, delayMs);
  };

  const attachNetworkRecoveryListeners = () => {
    if (listenersAttached || typeof window === 'undefined') return;
    listenersAttached = true;

    const handleOnlineRecovered = () => {
      const state = get();
      if (state.pendingDeferredSync || state.sourceMode !== 'remote' || !isKnowledgeCacheFresh(state.lastSyncedAt)) {
        clearDeferredRetryTimer();
        set({ retryCount: 0, nextRetryAt: null });
        void state.syncKnowledge(true, 'deferred');
      }
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const state = get();
      if (!state.pendingDeferredSync && state.sourceMode === 'remote' && isKnowledgeCacheFresh(state.lastSyncedAt)) {
        return;
      }
      if (!isBrowserOnline()) return;
      if (Date.now() - lastAttemptStartedAt < MIN_EVENT_RETRY_GAP_MS) return;
      void state.retryPendingSync('visibility_focus');
    };

    const handleNetworkFixCompleted = () => {
      const state = get();
      if (state.pendingDeferredSync || state.sourceMode !== 'remote' || !isKnowledgeCacheFresh(state.lastSyncedAt)) {
        clearDeferredRetryTimer();
        const nextRetryAt = new Date(Date.now() + 2500).toISOString();
        set({ pendingDeferredSync: true, nextRetryAt });
        deferredRetryTimer = setTimeout(() => {
          deferredRetryTimer = null;
          void get().syncKnowledge(true, 'deferred');
        }, 2500);
      }
    };

    window.addEventListener('online', handleOnlineRecovered);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('ahbi-network-restored', handleNetworkFixCompleted);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }

    periodicCheckTimer = setInterval(() => {
      const state = get();
      if (state.status === 'syncing') return;
      const needsCatchUp =
        state.pendingDeferredSync ||
        state.sourceMode !== 'remote' ||
        !isKnowledgeCacheFresh(state.lastSyncedAt);
      if (needsCatchUp && isBrowserOnline()) {
        void state.syncKnowledge(false, 'deferred');
      }
    }, PERIODIC_WAKE_CHECK_MS);
  };

  return {
    issues: BUILTIN_WIZARD_SEED_ISSUES,
    feedMeta: null,
    status: 'idle',
    sourceMode: 'seed',
    lastSyncedAt: null,
    errorMessage: null,
    hasInitialized: false,
    pendingDeferredSync: false,
    deferredReason: null,
    retryCount: 0,
    nextRetryAt: null,
    lastSyncDelta: null,
    lastSyncOrigin: null,
    lastSyncAttemptId: null,
    syncHistory: [],

    clearSyncHistory: () => {
      set({ syncHistory: clearWizardSyncHistory() });
    },

    initializeKnowledge: async () => {
      attachNetworkRecoveryListeners();

      const state = get();
      if (state.hasInitialized) {
        // When user switches into Tools / ExtraTab after startup offline, opportunistically re-try if due
        if (
          state.pendingDeferredSync &&
          state.status !== 'syncing' &&
          isBrowserOnline() &&
          Date.now() - lastAttemptStartedAt >= MIN_EVENT_RETRY_GAP_MS
        ) {
          void state.syncKnowledge(false, 'deferred');
        }
        return;
      }

      const cached = loadCachedWizardKnowledge();
      const persistedHistory = loadWizardSyncHistory();
      const cacheFresh = Boolean(cached && isKnowledgeCacheFresh(cached.lastSyncedAt));

      if (cached && cached.issues.length > 0) {
        set({
          issues: cached.issues,
          feedMeta: cached.feedMeta,
          lastSyncedAt: cached.lastSyncedAt,
          sourceMode: 'cache',
          status: cacheFresh ? 'synced' : 'offline_cache',
          pendingDeferredSync: !cacheFresh,
          deferredReason: !cacheFresh && !isBrowserOnline() ? 'offline' : null,
          syncHistory: persistedHistory,
          hasInitialized: true
        });
      } else {
        set({
          issues: BUILTIN_WIZARD_SEED_ISSUES,
          sourceMode: 'seed',
          status: 'offline_cache',
          pendingDeferredSync: true,
          deferredReason: !isBrowserOnline() ? 'offline' : null,
          syncHistory: persistedHistory,
          hasInitialized: true
        });
      }

      // Force remote sync check on every app launch to record collection/download activity
      void get().syncKnowledge(true, 'startup');
    },

    retryPendingSync: async () => {
      const state = get();
      if (state.status === 'syncing' && inFlightSync) {
        return inFlightSync;
      }
      if (!state.pendingDeferredSync && state.sourceMode === 'remote' && isKnowledgeCacheFresh(state.lastSyncedAt)) {
        return true;
      }
      return state.syncKnowledge(false, 'deferred');
    },

    syncKnowledge: async (force = false, origin?: KnowledgeSyncOrigin) => {
      attachNetworkRecoveryListeners();
      const effectiveOrigin: KnowledgeSyncOrigin = origin ?? (force ? 'manual' : 'startup');
      const state = get();

      if (inFlightSync) {
        return inFlightSync;
      }
      if (!force && state.sourceMode === 'remote' && isKnowledgeCacheFresh(state.lastSyncedAt)) {
        clearDeferredRetryTimer();
        if (state.pendingDeferredSync) {
          set({ pendingDeferredSync: false, deferredReason: null, retryCount: 0, nextRetryAt: null });
        }
        return true;
      }

      clearDeferredRetryTimer();
      lastAttemptStartedAt = Date.now();
      set({ status: 'syncing', errorMessage: null, nextRetryAt: null });

      inFlightSync = (async () => {
        try {
          const previousIssues = get().issues;
          const result = await fetchRemoteWizardKnowledge(previousIssues);
          const attemptId = `wsync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const nextHistory = appendWizardSyncHistory({
            id: attemptId,
            syncedAt: result.syncedAt,
            origin: effectiveOrigin,
            status: 'success',
            mirrorUsed: result.delta.mirrorUsed,
            totalIssues: result.issues.length,
            addedCount: result.delta.added,
            updatedCount: result.delta.updated,
            feedCollectedAt: result.feedMeta?.lastCollectedAt
          });
          set({
            issues: result.issues,
            feedMeta: result.feedMeta,
            lastSyncedAt: result.syncedAt,
            sourceMode: 'remote',
            status: 'synced',
            errorMessage: null,
            hasInitialized: true,
            pendingDeferredSync: false,
            deferredReason: null,
            retryCount: 0,
            nextRetryAt: null,
            lastSyncDelta: result.delta,
            lastSyncOrigin: effectiveOrigin,
            lastSyncAttemptId: attemptId,
            syncHistory: nextHistory
          });
          return true;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const offlineNow = !isBrowserOnline();
          const connectivityErr = isLikelyConnectivityError(err);
          const deferredReason: Exclude<KnowledgeDeferredReason, null> = offlineNow ? 'offline' : 'network';
          const nextRetryCount = Math.min(get().retryCount + 1, DEFERRED_RETRY_DELAYS_MS.length);
          const cached = loadCachedWizardKnowledge();
          const attemptId = `wsync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const nextHistory = appendWizardSyncHistory({
            id: attemptId,
            syncedAt: new Date().toISOString(),
            origin: effectiveOrigin,
            status: 'error',
            mirrorUsed: null,
            totalIssues: cached?.issues.length ?? BUILTIN_WIZARD_SEED_ISSUES.length,
            addedCount: 0,
            updatedCount: 0,
            errorMessage: msg
          });

          if (cached && cached.issues.length > 0) {
            set({
              issues: cached.issues,
              feedMeta: cached.feedMeta,
              lastSyncedAt: cached.lastSyncedAt,
              sourceMode: 'cache',
              status: 'offline_cache',
              errorMessage: msg,
              hasInitialized: true,
              pendingDeferredSync: true,
              deferredReason,
              retryCount: nextRetryCount,
              lastSyncOrigin: effectiveOrigin,
              lastSyncAttemptId: attemptId,
              syncHistory: nextHistory
            });
          } else {
            set({
              issues: BUILTIN_WIZARD_SEED_ISSUES,
              sourceMode: 'seed',
              status: connectivityErr || effectiveOrigin !== 'manual' ? 'offline_cache' : 'error',
              errorMessage: msg,
              hasInitialized: true,
              pendingDeferredSync: true,
              deferredReason,
              retryCount: nextRetryCount,
              lastSyncOrigin: effectiveOrigin,
              lastSyncAttemptId: attemptId,
              syncHistory: nextHistory
            });
          }

          scheduleDeferredRetry(deferredReason);
          return false;
        } finally {
          inFlightSync = null;
        }
      })();

      return inFlightSync;
    }
  };
});

export const resetKnowledgeSyncTimersForTest = () => {
  clearDeferredRetryTimer();
  if (periodicCheckTimer !== null) {
    clearInterval(periodicCheckTimer);
    periodicCheckTimer = null;
  }
};
