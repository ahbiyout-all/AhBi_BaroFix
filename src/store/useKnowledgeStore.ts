import { create } from 'zustand';
import {
  WizardIssueRecord,
  WizardFeedMeta,
  KnowledgeSyncStatus,
  KnowledgeSourceMode,
  BUILTIN_WIZARD_SEED_ISSUES,
  loadCachedWizardKnowledge,
  isKnowledgeCacheFresh,
  fetchRemoteWizardKnowledge
} from '@/services/wizardKnowledgeService';

interface KnowledgeState {
  issues: WizardIssueRecord[];
  feedMeta: WizardFeedMeta | null;
  status: KnowledgeSyncStatus;
  sourceMode: KnowledgeSourceMode;
  lastSyncedAt: string | null;
  errorMessage: string | null;
  hasInitialized: boolean;
  initializeKnowledge: () => Promise<void>;
  syncKnowledge: (force?: boolean) => Promise<void>;
}

let inFlightSync: Promise<void> | null = null;

export const useKnowledgeStore = create<KnowledgeState>((set, get) => ({
  issues: BUILTIN_WIZARD_SEED_ISSUES,
  feedMeta: null,
  status: 'idle',
  sourceMode: 'seed',
  lastSyncedAt: null,
  errorMessage: null,
  hasInitialized: false,

  initializeKnowledge: async () => {
    const state = get();
    if (state.hasInitialized) return;

    const cached = loadCachedWizardKnowledge();
    if (cached && cached.issues.length > 0) {
      set({
        issues: cached.issues,
        feedMeta: cached.feedMeta,
        lastSyncedAt: cached.lastSyncedAt,
        sourceMode: 'cache',
        status: isKnowledgeCacheFresh(cached.lastSyncedAt) ? 'synced' : 'offline_cache',
        hasInitialized: true
      });
    } else {
      set({
        issues: BUILTIN_WIZARD_SEED_ISSUES,
        sourceMode: 'seed',
        status: 'offline_cache',
        hasInitialized: true
      });
    }

    // Trigger non-blocking remote refresh if cache is absent or expired
    if (!cached || !isKnowledgeCacheFresh(cached.lastSyncedAt)) {
      void get().syncKnowledge(false);
    }
  },

  syncKnowledge: async (force = false) => {
    const state = get();
    if (!force && state.status === 'syncing' && inFlightSync) {
      return inFlightSync;
    }
    if (!force && state.sourceMode === 'remote' && isKnowledgeCacheFresh(state.lastSyncedAt)) {
      return;
    }

    set({ status: 'syncing', errorMessage: null });

    inFlightSync = (async () => {
      try {
        const result = await fetchRemoteWizardKnowledge();
        set({
          issues: result.issues,
          feedMeta: result.feedMeta,
          lastSyncedAt: result.syncedAt,
          sourceMode: 'remote',
          status: 'synced',
          errorMessage: null,
          hasInitialized: true
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const cached = loadCachedWizardKnowledge();
        if (cached && cached.issues.length > 0) {
          set({
            issues: cached.issues,
            feedMeta: cached.feedMeta,
            lastSyncedAt: cached.lastSyncedAt,
            sourceMode: 'cache',
            status: 'offline_cache',
            errorMessage: msg,
            hasInitialized: true
          });
        } else {
          set({
            issues: BUILTIN_WIZARD_SEED_ISSUES,
            sourceMode: 'seed',
            status: 'error',
            errorMessage: msg,
            hasInitialized: true
          });
        }
      } finally {
        inFlightSync = null;
      }
    })();

    return inFlightSync;
  }
}));
