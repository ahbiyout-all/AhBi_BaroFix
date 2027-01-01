import { create } from 'zustand';
import {
  Language,
  TabId,
  ThemeId,
  EnvironmentFilter,
  FixExecutionStatus,
  StatusBannerItem
} from '@/types';
import { safeStorage } from '@/utils/safeStorage';
import type { RebootResumeSession } from '@/services/rebootResumeService';
import type { ScanDomainId } from '@/services/windowsAutoScanner';

import { PathManager } from '@/utils/pathManager';

export type UiMode = 'simple' | 'expert';

export type PostRebootCollectionStage =
  | 'initializing'
  | 'stabilizing'
  | 'applying'
  | 'collecting'
  | 'completed'
  | 'error';

export interface PostRebootCollectionState {
  active: boolean;
  sessionId: string;
  stage: PostRebootCollectionStage;
  targetDrive: string;
  startedAt: string;
  stabilizeRemainingSec?: number;
  stabilizeTotalSec?: number;
  uptimeSec?: number | null;
  trustedInstallerRunning?: boolean;
  appliedBeforeRebootCount: number;
  queuedFixTotal: number;
  queuedFixIndex: number;
  currentFixTitle?: string;
  resumedAppliedCount: number;
  resumedFailedCount: number;
  selectedDomains: ScanDomainId[];
  scanPercent: number;
  completedDomains: number;
  totalDomains: number;
  activeDomainTitles: string[];
  collectedIssueCount: number;
  domainStatuses: Partial<Record<ScanDomainId, 'pending' | 'running' | 'done'>>;
  beforeCount: number;
  afterCount?: number;
  beforeScore: number;
  afterScore?: number;
  resolvedCount?: number;
  historicalExcludedCount?: number;
  probeFailedAll?: boolean;
  errorMessage?: string;
}

export interface WinpeDriveInfo {
  drive: string;
  name: string;
  version: string;
  volumeLabel?: string;
  busType?: string;
  freeGb?: number;
  totalGb?: number;
  hiveReady?: boolean;
  isBooted?: boolean;
}

export interface ActiveTaskLock {
  source: 'system' | 'diagnostics';
  labelKo: string;
  labelEn: string;
  detailKo?: string;
  detailEn?: string;
  progress?: number | null;
  cancellable?: boolean;
}

interface AppState {
  lang: Language;
  setLang: (lang: Language) => void;
  uiMode: UiMode;
  setUiMode: (mode: UiMode) => void;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  themeId: ThemeId;
  setThemeId: (theme: ThemeId) => void;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  isTooltipEnabled: boolean;
  setIsTooltipEnabled: (enabled: boolean) => void;
  isHelpMode: boolean;
  setIsHelpMode: (mode: boolean | ((prev: boolean) => boolean)) => void;
  targetDrive: string;
  setTargetDrive: (drive: string) => void;
  bootDrive: string;
  setBootDrive: (drive: string) => void;
  isWinPE: boolean;
  setIsWinPE: (isWinPE: boolean) => void;
  hasPowerShell: boolean | null;
  setHasPowerShell: (has: boolean | null) => void;
  isBootstrapReady: boolean;
  setIsBootstrapReady: (ready: boolean) => void;
  autoScanOnLaunch: boolean;
  setAutoScanOnLaunch: (enabled: boolean) => void;
  detectedDrives: WinpeDriveInfo[];
  setDetectedDrives: (drives: WinpeDriveInfo[]) => void;
  uiScale: number;
  setUiScale: (scale: number) => void;
  tooltipScale: number;
  setTooltipScale: (scale: number) => void;
  // Environment Filter State: Active OS, WinPE, Universal
  envFilter: EnvironmentFilter;
  setEnvFilter: (filter: Partial<EnvironmentFilter> | ((prev: EnvironmentFilter) => EnvironmentFilter)) => void;
  // Execution engine mode (powershell vs C++ sidecar)
  executionEngine: 'powershell' | 'cpp';
  setExecutionEngine: (engine: 'powershell' | 'cpp') => void;
  // Standalone mode support
  isStandalone: boolean;
  standaloneTab: TabId | null;
  isAdmin: boolean | null;
  setIsAdmin: (isAdmin: boolean | null) => void;
  isRamAccelerated: boolean;
  setIsRamAccelerated: (isRamAccelerated: boolean) => void;
  // Accessibility: Favorites, Per-Card Execution Status, Recent Fixes & Live Banner
  favoriteFixIds: string[];
  toggleFavoriteFix: (fixId: string) => void;
  recentFixIds: string[];
  fixStatusMap: Record<string, FixExecutionStatus>;
  setFixStatus: (fixId: string, status: FixExecutionStatus) => void;
  statusBanner: StatusBannerItem | null;
  setStatusBanner: (banner: StatusBannerItem | null) => void;
  dismissStatusBanner: () => void;
  // Post-reboot continuation & guidance state
  activeResumeSession: RebootResumeSession | null;
  setActiveResumeSession: (session: RebootResumeSession | null) => void;
  pendingRebootNotice: RebootResumeSession | null;
  setPendingRebootNotice: (session: RebootResumeSession | null) => void;
  postRebootContinueRequest: RebootResumeSession | null;
  setPostRebootContinueRequest: (session: RebootResumeSession | null) => void;
  simulatedRebootOverlay: { active: boolean; session: RebootResumeSession | null };
  setSimulatedRebootOverlay: (overlay: { active: boolean; session: RebootResumeSession | null }) => void;
  postRebootCollection: PostRebootCollectionState | null;
  setPostRebootCollection: (state: PostRebootCollectionState | null) => void;
  patchPostRebootCollection: (patch: Partial<PostRebootCollectionState>) => void;
  activeTaskLock: ActiveTaskLock | null;
  setActiveTaskLock: (lock: ActiveTaskLock | null) => void;
}

const getInitialTabData = () => {
  if (typeof window === 'undefined') {
    return {
      isStandalone: false,
      activeTab: 'extra' as TabId,
      standaloneTab: null
    };
  }
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  const tauriMode = (window as any).__TAURI_STANDALONE_MODE__;
  const isStandalone = mode === 'standalone' || tauriMode === 'standalone';

  return {
    isStandalone,
    activeTab: 'extra' as TabId,
    standaloneTab: isStandalone ? ('extra' as TabId) : null
  };
};

const initialData = getInitialTabData();

const getInitialLang = (): Language => {
  const saved = safeStorage.getItem('ahbiyout_lang');
  return saved === 'EN' ? 'EN' : 'KO';
};

const getInitialUiMode = (): UiMode => {
  const saved = safeStorage.getItem('ahbiyout_ui_mode');
  return saved === 'expert' ? 'expert' : 'simple';
};

const getInitialExecutionEngine = (): 'cpp' | 'powershell' => {
  const saved = safeStorage.getItem('ahbiyout_execution_engine');
  return saved === 'powershell' ? 'powershell' : 'cpp';
};

const getInitialTheme = (): ThemeId => {
  const saved = safeStorage.getItem('ahbiyout_theme');
  const validThemes: ThemeId[] = [
    'black', 'grey', 'beige', 'emerald', 'nebula', 'cyberpunk',
    'ocean', 'amber', 'frost', 'sakura', 'steel', 'bamboo', 'velvet'
  ];
  if (saved && validThemes.includes(saved as ThemeId)) {
    return saved as ThemeId;
  }
  return 'black';
};

const getInitialUiScale = (): number => {
  const saved = safeStorage.getItem('ahbiyout_ui_scale');
  if (saved) {
    const val = parseInt(saved, 10);
    if (!isNaN(val) && val >= 80 && val <= 125) {
      return val;
    }
  }
  return 100;
};

const getInitialTooltipScale = (): number => {
  const saved = safeStorage.getItem('ahbiyout_tooltip_scale');
  if (saved) {
    const val = parseInt(saved, 10);
    if (!isNaN(val) && val >= 70 && val <= 160) {
      return val;
    }
  }
  return 100;
};

const getInitialStringList = (key: string): string[] => {
  try {
    const raw = safeStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

export const useAppStore = create<AppState>((set) => ({
  lang: getInitialLang(),
  setLang: (lang) => {
    safeStorage.setItem('ahbiyout_lang', lang);
    set({ lang });
  },
  uiMode: getInitialUiMode(),
  setUiMode: (uiMode) => {
    const normalized: UiMode = uiMode === 'expert' ? 'expert' : 'simple';
    safeStorage.setItem('ahbiyout_ui_mode', normalized);
    set({ uiMode: normalized });
  },
  activeTab: initialData.activeTab,
  setActiveTab: (activeTab) => set({ activeTab }),
  themeId: getInitialTheme(),
  setThemeId: (themeId) => {
    safeStorage.setItem('ahbiyout_theme', themeId);
    set({ themeId });
  },
  highContrast: safeStorage.getItem('ahbiyout_high_contrast') === 'true',
  setHighContrast: (highContrast) => {
    safeStorage.setItem('ahbiyout_high_contrast', String(highContrast));
    set({ highContrast });
  },
  isTooltipEnabled: safeStorage.getItem('ahbiyout_tooltip_enabled') !== 'false',
  setIsTooltipEnabled: (isTooltipEnabled) => {
    safeStorage.setItem('ahbiyout_tooltip_enabled', String(isTooltipEnabled));
    set({ isTooltipEnabled });
  },
  isHelpMode: false,
  setIsHelpMode: (mode) => set((state) => ({
    isHelpMode: typeof mode === 'function' ? mode(state.isHelpMode) : mode
  })),
  targetDrive: 'C',
  setTargetDrive: (targetDrive) => {
    const cleanLetter = String(targetDrive || 'C').trim().replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    PathManager.setTargetOSDrive(cleanLetter);
    set({ targetDrive: cleanLetter });
  },
  bootDrive: 'C',
  setBootDrive: (bootDrive) => set({ bootDrive }),
  isWinPE: false,
  setIsWinPE: (isWinPE) => set({ isWinPE }),
  hasPowerShell: null,
  setHasPowerShell: (hasPowerShell) => set({ hasPowerShell }),
  isBootstrapReady: false,
  setIsBootstrapReady: (isBootstrapReady) => set({ isBootstrapReady }),
  autoScanOnLaunch: safeStorage.getItem('ahbiyout_autoscan_on_launch') === 'true',
  setAutoScanOnLaunch: (autoScanOnLaunch) => {
    safeStorage.setItem('ahbiyout_autoscan_on_launch', String(autoScanOnLaunch));
    set({ autoScanOnLaunch });
  },
  detectedDrives: [],
  setDetectedDrives: (detectedDrives) => set({ detectedDrives }),
  uiScale: getInitialUiScale(),
  setUiScale: (uiScale) => {
    const clamped = Math.min(125, Math.max(80, uiScale));
    safeStorage.setItem('ahbiyout_ui_scale', String(clamped));
    set({ uiScale: clamped });
  },
  tooltipScale: getInitialTooltipScale(),
  setTooltipScale: (tooltipScale) => {
    safeStorage.setItem('ahbiyout_tooltip_scale', String(tooltipScale));
    set({ tooltipScale });
  },
  envFilter: {
    activeOs: true,   // 기본 ON (Active OS)
    winPe: false,     // 기본 OFF
    universal: true,  // 기본 ON (양쪽 공통)
  },
  setEnvFilter: (filterOrFn) => set((state) => ({
    envFilter: typeof filterOrFn === 'function' ? filterOrFn(state.envFilter) : { ...state.envFilter, ...filterOrFn }
  })),
  executionEngine: getInitialExecutionEngine(),
  setExecutionEngine: (executionEngine) => {
    safeStorage.setItem('ahbiyout_execution_engine', executionEngine);
    set({ executionEngine });
  },
  isStandalone: initialData.isStandalone,
  standaloneTab: initialData.standaloneTab,
  isAdmin: null,
  setIsAdmin: (isAdmin) => set({ isAdmin }),
  isRamAccelerated: false,
  setIsRamAccelerated: (isRamAccelerated) => set({ isRamAccelerated }),
  favoriteFixIds: getInitialStringList('ahbiyout_favorite_fixes'),
  toggleFavoriteFix: (fixId) => set((state) => {
    const exists = state.favoriteFixIds.includes(fixId);
    const next = exists
      ? state.favoriteFixIds.filter((id) => id !== fixId)
      : [fixId, ...state.favoriteFixIds];
    safeStorage.setItem('ahbiyout_favorite_fixes', JSON.stringify(next));
    return { favoriteFixIds: next };
  }),
  recentFixIds: getInitialStringList('ahbiyout_recent_fixes'),
  fixStatusMap: {},
  setFixStatus: (fixId, status) => set((state) => {
    const nextMap = { ...state.fixStatusMap, [fixId]: status };
    let nextRecent = state.recentFixIds;
    if (status.status === 'success' || status.status === 'error') {
      nextRecent = [fixId, ...state.recentFixIds.filter((id) => id !== fixId)].slice(0, 6);
      safeStorage.setItem('ahbiyout_recent_fixes', JSON.stringify(nextRecent));
    }
    return { fixStatusMap: nextMap, recentFixIds: nextRecent };
  }),
  statusBanner: null,
  setStatusBanner: (statusBanner) => set({ statusBanner }),
  dismissStatusBanner: () => set({ statusBanner: null }),
  activeResumeSession: null,
  setActiveResumeSession: (activeResumeSession) => set({ activeResumeSession }),
  pendingRebootNotice: null,
  setPendingRebootNotice: (pendingRebootNotice) => set({ pendingRebootNotice }),
  postRebootContinueRequest: null,
  setPostRebootContinueRequest: (postRebootContinueRequest) => set({ postRebootContinueRequest }),
  simulatedRebootOverlay: { active: false, session: null },
  setSimulatedRebootOverlay: (simulatedRebootOverlay) => set({ simulatedRebootOverlay }),
  postRebootCollection: null,
  setPostRebootCollection: (postRebootCollection) => set({ postRebootCollection }),
  patchPostRebootCollection: (patch) =>
    set((state) =>
      state.postRebootCollection
        ? { postRebootCollection: { ...state.postRebootCollection, ...patch } }
        : {}
    ),
  activeTaskLock: null,
  setActiveTaskLock: (activeTaskLock) => set({ activeTaskLock }),
}));
