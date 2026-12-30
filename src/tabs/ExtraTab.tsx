import React from 'react';
import { THEMES } from '@/constants';
import { HELP_DATA, HELP_DATA_EN } from '@/constants/helpData';
import SymptomWizardPanel from '@/components/SymptomWizardPanel';
import AutoDiagnosticsPanel from '@/components/AutoDiagnosticsPanel';
import {
  FixCatalogPanel,
  type CatalogSourceFilter
} from '@/components/extra/FixCatalogPanel';
import { FavoritesRecentPanel } from '@/components/extra/FavoritesRecentPanel';
import { RunSystemAction } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { safeStorage } from '@/utils/safeStorage';
import { useKnowledgeStore } from '@/store/useKnowledgeStore';
import { useModalStore } from '@/store/useModalStore';
import { searchWizardIssues } from '@/services/wizardKnowledgeService';
import {
  FIX_COMMAND_CATALOG,
  evaluateFixPreflight
} from '@/services/fixCommandCatalog';
import { getRuntimeScanContext, type FullScanReport } from '@/services/windowsAutoScanner';
import {
  Star,
  Globe,
  HelpCircle,
  Contrast,
  ScanSearch,
  Compass,
  Wrench,
  RotateCcw,
  CheckCircle2,
  Loader2,
  X,
  ClipboardCheck,
  Server
} from 'lucide-react';
import DeliveryReportTab from '@/tabs/DeliveryReportTab';
import ServerInboxTab from '@/tabs/ServerInboxTab';
import { systemApi } from '@/services/systemApi';
import { LongTaskProgressCard } from '@/components/extra/LongTaskProgressCard';
import { useLongTaskRunner } from '@/hooks/useLongTaskRunner';
import {
  buildStreamingScriptForFix,
  isLongStreamingFixKey
} from '@/services/longTaskProgressService';
import {
  RebootResumeSource,
  clearDiskResumeSession,
  createRebootResumeSession,
  doesFixRequireReboot,
  getFixDisplayTitles,
  persistResumeSessionToDisk
} from '@/services/rebootResumeService';
import {
  REMEDIATION_BASELINE_RESET_EVENT,
  type RemediationBaselineResetDetail,
  getAffectedDomainsForFix,
  recordFixAppliedBaselineAndPersist
} from '@/services/remediationBaselineService';
import {
  clearFixExecutionFailure,
  recordFixExecutionFailure,
  resolveFixExecutionResult
} from '@/services/fixFailureDiagnosisService';

type ExtraFeatureTab = 'auto_scan' | 'wizard' | 'catalog' | 'favorites' | 'delivery' | 'server_inbox';

const CATALOG_CATEGORIES = [
  'REPAIR',
  'NETWORK',
  'POWER',
  'CLEAN',
  'SYSTEM',
  'THEMES',
  'UPDATES',
  'SHARING',
  'ACCOUNTS',
  'DISK'
];

const NETWORK_RESTORE_KEYS = new Set([
  'flushDNS',
  'resetNetwork',
  'restartNetAdapters',
  'resetWinHTTPProxy',
  'resetNetworkProfiles',
  'fixNetworkIcon',
  'fixAutoTuning',
  'setNetworkPrivate',
  'clearARP'
]);

export interface ExecuteFixOptions {
  skipAutoRebootPrompt?: boolean;
  sourceOverride?: RebootResumeSource;
}

interface MiscTabProps {
  lang: 'KO' | 'EN';
  runSystemAction: RunSystemAction;
  createRestorePoint?: (silent?: boolean) => Promise<boolean>;
  onRebootRequired?: () => void;
  isExecuting?: boolean;
  isHelpMode?: boolean;
  onShowHelp?: (key: string, overrideTitle?: string, overrideDesc?: string) => void;
}

const ExtraTab: React.FC<MiscTabProps> = ({
  lang,
  runSystemAction: rawRunSystemAction,
  createRestorePoint,
  onRebootRequired,
  isExecuting,
  isHelpMode,
  onShowHelp
}) => {
  const {
    themeId,
    setLang,
    highContrast,
    setHighContrast,
    setIsHelpMode,
    favoriteFixIds,
    toggleFavoriteFix,
    recentFixIds,
    fixStatusMap,
    setFixStatus,
    setStatusBanner,
    targetDrive,
    activeResumeSession,
    setActiveResumeSession,
    setPendingRebootNotice,
    postRebootContinueRequest,
    setPostRebootContinueRequest,
    postRebootCollection,
    patchPostRebootCollection,
    setPostRebootCollection,
    uiMode
  } = useAppStore();
  const isExpertMode = uiMode === 'expert';
  const {
    issues: wizardIssues,
    status: knowledgeStatus,
    sourceMode: knowledgeSourceMode,
    lastSyncedAt: knowledgeLastSyncedAt,
    pendingDeferredSync,
    deferredReason,
    nextRetryAt,
    lastSyncDelta,
    initializeKnowledge,
    syncKnowledge
  } = useKnowledgeStore();
  const openModal = useModalStore((s) => s.openModal);
  const isLight = Boolean(THEMES[themeId]?.isLight);

  React.useEffect(() => {
    void initializeKnowledge();
  }, [initializeKnowledge]);

  const pendingActionPromiseRef = React.useRef<Promise<any> | null>(null);
  const actionLockRef = React.useRef<boolean>(false);
  const runSystemAction = React.useCallback<RunSystemAction>(
    (action, payload, description, silence, isHighRisk) => {
      const p = rawRunSystemAction(action, payload, description, silence, isHighRisk);
      pendingActionPromiseRef.current = p;
      return p;
    },
    [rawRunSystemAction]
  );

  const [activeActionKey, setActiveActionKey] = React.useState<string | null>(null);
  const [latestScanReport, setLatestScanReport] = React.useState<FullScanReport | null>(null);
  const [isInstalledEdition, setIsInstalledEdition] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    void systemApi.getAppEdition().then((ed) => {
      if (active) setIsInstalledEdition(Boolean(ed?.isInstalledEdition));
    });
    return () => {
      active = false;
    };
  }, []);

  const [featureTab, setFeatureTab] = React.useState<ExtraFeatureTab>(() => {
    const saved = safeStorage.getItem('ahbiyout_extra_feature_tab');
    if (
      saved === 'auto_scan' ||
      saved === 'wizard' ||
      saved === 'catalog' ||
      saved === 'favorites' ||
      saved === 'delivery' ||
      saved === 'server_inbox'
    ) {
      return saved;
    }
    return 'auto_scan';
  });

  const handleSelectFeatureTab = React.useCallback((tab: ExtraFeatureTab) => {
    setFeatureTab(tab);
    safeStorage.setItem('ahbiyout_extra_feature_tab', tab);
  }, []);

  React.useEffect(() => {
    if (!postRebootContinueRequest) return;
    handleSelectFeatureTab(
      postRebootContinueRequest.shouldVerifyRescan
        ? 'auto_scan'
        : postRebootContinueRequest.featureTab || 'auto_scan'
    );
    if (
      postRebootContinueRequest.source !== 'auto_scan' &&
      !postRebootContinueRequest.shouldVerifyRescan &&
      postRebootContinueRequest.remainingIssues.length === 0
    ) {
      const completed = {
        ...postRebootContinueRequest,
        status: 'completed' as const,
        completedAt: new Date().toISOString()
      };
      setActiveResumeSession(completed);
      setPostRebootContinueRequest(null);
      patchPostRebootCollection({
        stage: 'completed',
        scanPercent: 100,
        afterCount: 0,
        afterScore: completed.beforeScore,
        resolvedCount: completed.appliedBeforeRebootCount
      });
      void persistResumeSessionToDisk(completed);
      setStatusBanner({
        id: `resume-done-${Date.now()}`,
        title: lang === 'KO' ? '재부팅 후 작업 복귀 완료' : 'Post-Reboot Resume Completed',
        message:
          lang === 'KO'
            ? '재부팅 전에 적용한 수정 사항이 시스템에 반영되었습니다.'
            : 'Pre-reboot fixes have now been finalized after Windows restart.',
        type: 'success',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
    }
  }, [
    postRebootContinueRequest,
    handleSelectFeatureTab,
    setActiveResumeSession,
    setPostRebootContinueRequest,
    patchPostRebootCollection,
    setStatusBanner,
    lang
  ]);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('ALL');
  const [catalogSourceFilter, setCatalogSourceFilter] = React.useState<CatalogSourceFilter>('all');
  const [wizardCategoryFilter, setWizardCategoryFilter] = React.useState<string>('ALL');
  const [showAllWizardResults, setShowAllWizardResults] = React.useState<boolean>(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const { longTaskState, runLongTask, cancelLongTask, dismissLongTask } = useLongTaskRunner(lang);
  const [cardColumns, setCardColumns] = React.useState<2 | 3>(() => {
    const saved = safeStorage.getItem('ahbiyout_misc_card_columns');
    return saved === '3' ? 3 : 2;
  });
  const [expandedCategories, setExpandedCategories] = React.useState<Record<string, boolean>>({
    REPAIR: true,
    NETWORK: true,
    POWER: true,
    CLEAN: false,
    SYSTEM: false,
    THEMES: false,
    UPDATES: false,
    SHARING: false,
    ACCOUNTS: false,
    DISK: false
  });

  React.useEffect(() => {
    const handleKeyShortcut = (e: KeyboardEvent) => {
      if (useAppStore.getState().activeTaskLock || actionLockRef.current) return;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')) {
        e.preventDefault();
        handleSelectFeatureTab('catalog');
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', handleKeyShortcut);
    return () => window.removeEventListener('keydown', handleKeyShortcut);
  }, [handleSelectFeatureTab]);

  const currentHelpData = lang === 'KO' ? HELP_DATA : HELP_DATA_EN;

  // Unified preflight check + FIX_COMMAND_CATALOG SSoT execution + result resolution
  const executeHandler = async (key: string, options?: ExecuteFixOptions): Promise<boolean> => {
    if (actionLockRef.current) return false;
    const runtimeCtx = getRuntimeScanContext(targetDrive);
    const titles = getFixDisplayTitles(key);
    const item = currentHelpData[key];
    const itemTitle = item?.title || (lang === 'KO' ? titles.titleKo : titles.titleEn) || key;

    const preflight = evaluateFixPreflight(key, runtimeCtx, {
      titleKo: item?.title || titles.titleKo,
      titleEn: item?.title || titles.titleEn
    });

    if (!preflight.ok || !preflight.spec) {
      if (preflight.reasonCode === 'unknown_fix') {
        return false;
      }
      const endTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const blockMsg =
        lang === 'KO'
          ? preflight.messageKo || '현재 환경에서는 이 작업을 실행할 수 없습니다.'
          : preflight.messageEn || 'This fix cannot run in the current environment.';
      setFixStatus(key, { status: 'error', timestamp: endTime, message: blockMsg });
      recordFixExecutionFailure({
        fixKey: key,
        error: blockMsg,
        commandText: preflight.spec?.cmd,
        shell: 'action',
        isAdmin: useAppStore.getState().isAdmin,
        isWinPE: runtimeCtx.isWinPE,
        isOfflineTarget: runtimeCtx.isOfflineTarget,
        targetDrive: runtimeCtx.targetDrive
      });
      setStatusBanner({
        id: `${key}-${Date.now()}`,
        fixKey: key,
        title: itemTitle,
        message: blockMsg,
        type: 'error',
        timestamp: endTime
      });
      return false;
    }

    const spec = preflight.spec;
    actionLockRef.current = true;
    const startTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    setActiveActionKey(key);
    setFixStatus(key, { status: 'running', timestamp: startTime });
    const preflightWarning =
      lang === 'KO' ? preflight.warningKo : preflight.warningEn;
    setStatusBanner({
      id: `${key}-${Date.now()}`,
      fixKey: key,
      title: itemTitle,
      message: preflightWarning
        ? preflightWarning
        : lang === 'KO'
        ? '요청한 해결 작업을 시스템에서 실행 중입니다...'
        : 'Executing selected system fix...',
      type: 'running',
      timestamp: startTime
    });

    try {
      pendingActionPromiseRef.current = null;
      let res: { success: boolean; output?: string; error?: string; exitCode?: number; cancelled?: boolean } | undefined;
      const streamingScript = isLongStreamingFixKey(key)
        ? buildStreamingScriptForFix(key, {
            offlineDrive: runtimeCtx.isOfflineTarget ? runtimeCtx.targetDrive : undefined
          })
        : null;

      if (streamingScript) {
        res = await runLongTask({
          fixKey: key,
          actionId: spec.actionId,
          title: itemTitle,
          script: streamingScript
        });
        if (res?.cancelled) {
          const endTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          const cancelMsg =
            lang === 'KO'
              ? '사용자에 의해 장기 복구 작업이 중단되었습니다.'
              : 'Long-running repair task was cancelled by the user.';
          setFixStatus(key, { status: 'error', timestamp: endTime, message: cancelMsg });
          setStatusBanner({
            id: `${key}-${Date.now()}`,
            fixKey: key,
            title: itemTitle,
            message: cancelMsg,
            type: 'warning',
            timestamp: endTime
          });
          return false;
        }
      } else {
        const directRes = await runSystemAction(
          spec.actionId,
          runtimeCtx.isOfflineTarget
            ? { cmd: spec.cmd, targetDrive: runtimeCtx.targetDrive }
            : { cmd: spec.cmd },
          lang === 'KO' ? spec.loadingKo : spec.loadingEn
        );
        res = directRes ?? (pendingActionPromiseRef.current ? await pendingActionPromiseRef.current : undefined);
      }

      const endTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const hasResultObj = res && typeof res === 'object' && 'success' in res;
      const outcome = resolveFixExecutionResult(res, {
        allowVoidSuccess: options?.sourceOverride !== 'auto_scan'
      });
      const resOutput = hasResultObj && typeof res.output === 'string' ? res.output : undefined;

      if (outcome.succeeded) {
        if (typeof window !== 'undefined' && NETWORK_RESTORE_KEYS.has(key)) {
          window.dispatchEvent(new CustomEvent('ahbi-network-restored', { detail: { fixKey: key } }));
        }
        const needsReboot = doesFixRequireReboot(key, resOutput);
        const homeFallbackLine = resOutput
          ? resOutput
              .split(/\r?\n/)
              .find((l) => l.includes('[HOME_REG_FALLBACK]'))
              ?.replace(/^.*\[HOME_REG_FALLBACK\]\s*/, '')
              .trim()
          : undefined;
        const usedHomeFallback = Boolean(homeFallbackLine);
        clearFixExecutionFailure(key);
        await recordFixAppliedBaselineAndPersist(key);
        setFixStatus(key, { status: 'success', timestamp: endTime });
        setStatusBanner({
          id: `${key}-${Date.now()}`,
          fixKey: key,
          title: itemTitle,
          message: usedHomeFallback
            ? lang === 'KO'
              ? `Windows Home 우회 적용 완료: ${homeFallbackLine}`
              : `Windows Home registry bypass applied: ${homeFallbackLine}`
            : needsReboot
            ? lang === 'KO'
              ? '작업이 완료되었습니다. 변경 사항을 완전히 반영하려면 시스템 재부팅이 필요합니다.'
              : 'Completed successfully. System reboot is required to finalize changes.'
            : lang === 'KO'
            ? '작업이 정상적으로 완료되었습니다. 문제가 지속되면 기술 가이드를 확인하세요.'
            : 'Completed successfully. Open Guide if you need follow-up steps.',
          type: needsReboot || usedHomeFallback ? 'warning' : 'success',
          timestamp: endTime,
          needsReboot
        });

        if (needsReboot && !options?.skipAutoRebootPrompt) {
          const source: RebootResumeSource =
            options?.sourceOverride ||
            (featureTab === 'delivery' || featureTab === 'server_inbox' ? 'manual' : featureTab);
          const affectedDomains = getAffectedDomainsForFix(key);
          const session = createRebootResumeSession({
            source,
            featureTab:
              affectedDomains.length > 0 || featureTab === 'delivery' || featureTab === 'server_inbox'
                ? 'auto_scan'
                : featureTab,
            targetDrive,
            selectedDomains: affectedDomains.length > 0 ? affectedDomains : undefined,
            scanDepth: 'deep',
            beforeCount: affectedDomains.length > 0 ? 1 : 0,
            beforeScore: 100,
            completedFixes: [
              {
                fixKey: key,
                titleKo: titles.titleKo,
                titleEn: titles.titleEn,
                succeeded: true,
                needsReboot: true,
                finishedAt: new Date().toISOString()
              }
            ],
            beforeIssues: [
              {
                id: `catalog_${key}`,
                domain: affectedDomains[0] || 'integrity_disk',
                severity: 'warning',
                titleKo: titles.titleKo,
                titleEn: titles.titleEn,
                recommendedFixKey: key,
                needsReboot: true,
                safeToBatch: false,
                estimatedSec: 10
              }
            ],
            shouldVerifyRescan: affectedDomains.length > 0
          });
          void persistResumeSessionToDisk(session);
          setPendingRebootNotice(session);
          if (onRebootRequired) onRebootRequired();
          openModal('REBOOT_GUIDANCE', { session });
        }
        return true;
      }

      const errMsg =
        outcome.errorMessage ||
        res?.error ||
        (lang === 'KO' ? '권한 부족 또는 시스템 정책으로 인해 실패했습니다.' : 'Action failed due to permissions or policy.');
      recordFixExecutionFailure({
        fixKey: key,
        error: errMsg,
        output: resOutput,
        exitCode: outcome.exitCode ?? (hasResultObj && typeof (res as any).exitCode === 'number' ? (res as any).exitCode : null),
        commandText: spec.cmd,
        isAdmin: useAppStore.getState().isAdmin,
        isWinPE: runtimeCtx.isWinPE,
        isOfflineTarget: runtimeCtx.isOfflineTarget,
        targetDrive: runtimeCtx.targetDrive
      });
      setFixStatus(key, { status: 'error', timestamp: endTime, message: errMsg });
      setStatusBanner({
        id: `${key}-${Date.now()}`,
        fixKey: key,
        title: itemTitle,
        message: errMsg,
        type: 'error',
        timestamp: endTime
      });
      return false;
    } catch (err) {
      const endTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const errMsg = err instanceof Error ? err.message : String(err);
      recordFixExecutionFailure({
        fixKey: key,
        error: errMsg,
        commandText: spec.cmd,
        isAdmin: useAppStore.getState().isAdmin,
        isWinPE: runtimeCtx.isWinPE,
        isOfflineTarget: runtimeCtx.isOfflineTarget,
        targetDrive: runtimeCtx.targetDrive
      });
      setFixStatus(key, { status: 'error', timestamp: endTime, message: errMsg });
      setStatusBanner({
        id: `${key}-${Date.now()}`,
        fixKey: key,
        title: itemTitle,
        message: errMsg,
        type: 'error',
        timestamp: endTime
      });
      return false;
    } finally {
      pendingActionPromiseRef.current = null;
      actionLockRef.current = false;
      setActiveActionKey(null);
    }
  };

  const executeHandlerRef = React.useRef(executeHandler);
  executeHandlerRef.current = executeHandler;

  React.useEffect(() => {
    const onRunBuiltinFix = (e: CustomEvent<{ fixKey?: string }>) => {
      const fixKey = e.detail?.fixKey;
      if (fixKey) {
        void executeHandlerRef.current(fixKey);
      }
    };
    const onBaselineReset = (e: CustomEvent<RemediationBaselineResetDetail>) => {
      if (e.detail?.rescanFull) {
        handleSelectFeatureTab('auto_scan');
      }
    };
    window.addEventListener('ahbi-run-builtin-fix' as any, onRunBuiltinFix);
    window.addEventListener(REMEDIATION_BASELINE_RESET_EVENT as any, onBaselineReset);
    return () => {
      window.removeEventListener('ahbi-run-builtin-fix' as any, onRunBuiltinFix);
      window.removeEventListener(REMEDIATION_BASELINE_RESET_EVENT as any, onBaselineReset);
    };
  }, [handleSelectFeatureTab]);

  const toggleCategory = (cat: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [cat]: !prev[cat]
    }));
  };

  const expandAll = () => {
    const allExpanded: Record<string, boolean> = {};
    CATALOG_CATEGORIES.forEach((cat) => {
      allExpanded[cat] = true;
    });
    setExpandedCategories(allExpanded);
  };

  const collapseAll = () => {
    const allCollapsed: Record<string, boolean> = {};
    CATALOG_CATEGORIES.forEach((cat) => {
      allCollapsed[cat] = false;
    });
    setExpandedCategories(allCollapsed);
  };

  const handleJumpToCategory = (category: string) => {
    handleSelectFeatureTab('catalog');
    setSelectedCategory(category);
    setSearchQuery('');
    setExpandedCategories((prev) => ({ ...prev, [category]: true }));
    setTimeout(() => {
      const el = document.getElementById('fixes-catalog-section');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  };

  const handleChangeCardColumns = (cols: 2 | 3) => {
    setCardColumns(cols);
    safeStorage.setItem('ahbiyout_misc_card_columns', String(cols));
  };

  const allHelpEntries = (Object.entries(currentHelpData) as [string, any][]).filter(
    ([key]) => Boolean(FIX_COMMAND_CATALOG[key])
  );

  const filteredEntries = allHelpEntries.filter(([key, item]) => {
    if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (item.title || '').toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q) ||
      (item.technicalDetail || '').toLowerCase().includes(q) ||
      (item.category || '').toLowerCase().includes(q) ||
      key.toLowerCase().includes(q)
    );
  });

  const wizardCategories = React.useMemo(() => {
    const set = new Set<string>();
    wizardIssues.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [wizardIssues]);

  const filteredWizardIssues = React.useMemo(
    () => searchWizardIssues(wizardIssues, searchQuery, selectedCategory, wizardCategoryFilter),
    [wizardIssues, searchQuery, selectedCategory, wizardCategoryFilter]
  );

  const visibleBuiltinEntries = catalogSourceFilter === 'wizard' ? [] : filteredEntries;
  const visibleWizardEntries = catalogSourceFilter === 'builtin' ? [] : filteredWizardIssues;
  const totalVisibleCatalogCount = visibleBuiltinEntries.length + visibleWizardEntries.length;

  const validFavoriteKeys = favoriteFixIds.filter((k) => Boolean(FIX_COMMAND_CATALOG[k] && currentHelpData[k]));
  const validRecentKeys = recentFixIds.filter(
    (k) => Boolean(FIX_COMMAND_CATALOG[k] && currentHelpData[k]) && !validFavoriteKeys.includes(k)
  );
  const quickAccessCount = validFavoriteKeys.length + validRecentKeys.length;

  const featureTabs: {
    id: ExtraFeatureTab;
    labelKo: string;
    labelEn: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    { id: 'auto_scan', labelKo: '자동 오류 스캔', labelEn: 'Auto-Scan', icon: <ScanSearch className="w-4 h-4 shrink-0" /> },
    { id: 'wizard', labelKo: '증상별 마법사', labelEn: 'Symptom Wizard', icon: <Compass className="w-4 h-4 shrink-0" /> },
    {
      id: 'catalog',
      labelKo: '전체 오류 해결',
      labelEn: 'All Fixes',
      icon: <Wrench className="w-4 h-4 shrink-0" />,
      count: allHelpEntries.length + wizardIssues.length
    },
    {
      id: 'favorites',
      labelKo: '즐겨찾기 · 최근',
      labelEn: 'Favorites & Recent',
      icon: <Star className="w-4 h-4 shrink-0" />,
      count: quickAccessCount > 0 ? quickAccessCount : undefined
    },
    { id: 'delivery', labelKo: '출고 검수서', labelEn: 'Delivery Report', icon: <ClipboardCheck className="w-4 h-4 shrink-0" /> },
    { id: 'server_inbox', labelKo: '수신함 · 인쇄', labelEn: 'Inbox & Print', icon: <Server className="w-4 h-4 shrink-0" /> }
  ];

  return (
    <div className="space-y-5">
      {/* Feature Tabs Navigation + Persistent Quick Accessibility Controls */}
      <div
        className={`p-2.5 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 ${
          isLight ? 'bg-white border-slate-200' : 'bg-slate-900/80 border-white/10'
        }`}
      >
        <div
          role="tablist"
          aria-label={lang === 'KO' ? '기능별 작업 탭' : 'Feature Tabs'}
          className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1"
        >
          {featureTabs.map((tab) => {
            const isSelected = featureTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`feature-tab-${tab.id}`}
                aria-selected={isSelected}
                aria-controls={`feature-panel-${tab.id}`}
                onClick={() => handleSelectFeatureTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-600 text-white'
                    : isLight
                    ? 'text-slate-700 hover:bg-slate-100'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{lang === 'KO' ? tab.labelKo : tab.labelEn}</span>
                {tab.count !== undefined && (
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      isSelected ? 'text-indigo-100' : isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    · {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap justify-end">
          <button
            type="button"
            onClick={() => setLang(lang === 'KO' ? 'EN' : 'KO')}
            aria-label={lang === 'KO' ? '언어 전환' : 'Switch language'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              isLight
                ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-indigo-400" />
            <span>{lang === 'KO' ? '한국어 / EN' : 'EN / 한국어'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsHelpMode((prev) => !prev)}
            aria-pressed={isHelpMode}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              isHelpMode
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : isLight
                ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{lang === 'KO' ? '도움말 모드' : 'Guide Mode'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHighContrast(!highContrast)}
            aria-pressed={highContrast}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              highContrast
                ? 'bg-amber-500 border-amber-400 text-slate-950'
                : isLight
                ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Contrast className="w-3.5 h-3.5" />
            <span>{lang === 'KO' ? '고대비' : 'Contrast'}</span>
          </button>
        </div>
      </div>

      {/* Post-Reboot Continuation Status Card */}
      {activeResumeSession && (activeResumeSession.status === 'resumed' || activeResumeSession.status === 'completed') && (
        <div
          role="status"
          aria-live="polite"
          className={`px-4 py-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
            activeResumeSession.status === 'resumed'
              ? isLight
                ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                : 'bg-indigo-950/35 border-indigo-500/35 text-indigo-100'
              : isLight
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-emerald-950/35 border-emerald-500/35 text-emerald-100'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {activeResumeSession.status === 'resumed' ? (
              <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeResumeSession.status === 'resumed'
                      ? lang === 'KO'
                        ? '재부팅 후 자동 복귀 · 이어서 작업 진행 중'
                        : 'Resumed After Reboot · Continuing Workflow'
                      : lang === 'KO'
                      ? '재부팅 후 이어서 작업 및 검증 완료'
                      : 'Post-Reboot Continuation Complete'}
                  </span>
                </span>
                <span className={`font-mono tabular-nums font-normal ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  ·{' '}
                  {lang === 'KO'
                    ? `사전 적용 ${activeResumeSession.appliedBeforeRebootCount}건${
                        (activeResumeSession.resumedAppliedCount || 0) > 0
                          ? ` + 후속 적용 ${activeResumeSession.resumedAppliedCount}건`
                          : ''
                      }`
                    : `Pre-reboot ${activeResumeSession.appliedBeforeRebootCount}${
                        (activeResumeSession.resumedAppliedCount || 0) > 0
                          ? ` + Resumed ${activeResumeSession.resumedAppliedCount}`
                          : ''
                      }`}
                </span>
              </div>
              {activeResumeSession.completedFixes.length > 0 && (
                <p className={`text-[11px] truncate ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  {lang === 'KO' ? '재부팅 전 반영 항목: ' : 'Finalized fixes: '}
                  {activeResumeSession.completedFixes
                    .map((f) => (lang === 'KO' ? f.titleKo : f.titleEn))
                    .join(', ')}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {postRebootCollection?.active && (
              <button
                type="button"
                onClick={() => openModal('POST_REBOOT_COLLECTION')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 min-h-[30px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-white border-indigo-300 text-indigo-800 hover:bg-indigo-50'
                    : 'bg-indigo-500/15 border-indigo-400/40 text-indigo-200 hover:bg-indigo-500/25'
                }`}
              >
                <ScanSearch className="w-3.5 h-3.5" />
                <span>{lang === 'KO' ? '오류 수집 현황 창 보기' : 'Show Collection Window'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveResumeSession(null);
                setPostRebootCollection(null);
                void clearDiskResumeSession();
              }}
              aria-label={lang === 'KO' ? '안내 닫기' : 'Dismiss'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <X className="w-3.5 h-3.5" />
              <span>{lang === 'KO' ? '닫기' : 'Dismiss'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Real-time Streaming Progress Card for SFC / DISM / Master Repair */}
      {longTaskState && (
        <LongTaskProgressCard
          task={longTaskState}
          lang={lang}
          isLight={isLight}
          onCancel={cancelLongTask}
          onDismiss={dismissLongTask}
        />
      )}

      {/* Tab 1: Auto-Scan */}
      <div
        role="tabpanel"
        id="feature-panel-auto_scan"
        aria-labelledby="feature-tab-auto_scan"
        hidden={featureTab !== 'auto_scan'}
      >
        <AutoDiagnosticsPanel
          lang={lang}
          isLight={isLight}
          isExecuting={isExecuting}
          onExecuteFix={executeHandler}
          onCreateRestorePoint={createRestorePoint}
          onRebootRequired={onRebootRequired}
          onShowHelp={onShowHelp}
          onReportChange={setLatestScanReport}
        />
      </div>

      {/* Tab 2: Symptom Wizard */}
      <div
        role="tabpanel"
        id="feature-panel-wizard"
        aria-labelledby="feature-tab-wizard"
        hidden={featureTab !== 'wizard'}
      >
        <SymptomWizardPanel
          lang={lang}
          isLight={isLight}
          isExecuting={isExecuting}
          activeActionKey={activeActionKey}
          favoriteFixIds={favoriteFixIds}
          fixStatusMap={fixStatusMap}
          onToggleFavorite={toggleFavoriteFix}
          onExecuteFix={executeHandler}
          onShowHelp={onShowHelp}
          onJumpToCategory={handleJumpToCategory}
        />
      </div>

      {/* Tab 3: Modular Fix Catalog Panel */}
      {featureTab === 'catalog' && (
        <FixCatalogPanel
          lang={lang}
          isLight={isLight}
          isExpertMode={isExpertMode}
          isExecuting={isExecuting}
          isHelpMode={isHelpMode}
          activeActionKey={activeActionKey}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          searchInputRef={searchInputRef}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          catalogSourceFilter={catalogSourceFilter}
          onSelectSourceFilter={setCatalogSourceFilter}
          wizardCategoryFilter={wizardCategoryFilter}
          onSelectWizardCategoryFilter={setWizardCategoryFilter}
          cardColumns={cardColumns}
          onChangeCardColumns={handleChangeCardColumns}
          expandedCategories={expandedCategories}
          onToggleCategory={toggleCategory}
          onExpandAll={expandAll}
          onCollapseAll={collapseAll}
          allHelpEntries={allHelpEntries}
          filteredEntries={filteredEntries}
          currentHelpData={currentHelpData}
          wizardIssues={wizardIssues}
          wizardCategories={wizardCategories}
          visibleWizardEntries={visibleWizardEntries}
          totalVisibleCatalogCount={totalVisibleCatalogCount}
          showAllWizardResults={showAllWizardResults}
          onToggleShowAllWizardResults={() => setShowAllWizardResults((prev) => !prev)}
          knowledgeStatus={knowledgeStatus}
          knowledgeSourceMode={knowledgeSourceMode}
          knowledgeLastSyncedAt={knowledgeLastSyncedAt}
          pendingDeferredSync={pendingDeferredSync}
          deferredReason={deferredReason}
          nextRetryAt={nextRetryAt}
          lastSyncDelta={lastSyncDelta}
          onSyncKnowledge={(force, reason) => void syncKnowledge(force, reason)}
          favoriteFixIds={favoriteFixIds}
          onToggleFavorite={toggleFavoriteFix}
          fixStatusMap={fixStatusMap}
          onExecuteFix={executeHandler}
          onShowHelp={onShowHelp}
          onOpenWizardGuide={(guide) =>
            openModal('WIZARD_GUIDE', {
              issue: guide,
              relatedIssues: [guide],
              onExecuteBuiltinFix: executeHandler
            })
          }
        />
      )}

      {/* Tab 4: Favorites & Recent */}
      {featureTab === 'favorites' && (
        <FavoritesRecentPanel
          lang={lang}
          isLight={isLight}
          cardColumns={cardColumns}
          validFavoriteKeys={validFavoriteKeys}
          validRecentKeys={validRecentKeys}
          favoriteFixIds={favoriteFixIds}
          currentHelpData={currentHelpData}
          activeActionKey={activeActionKey}
          isHelpMode={isHelpMode}
          fixStatusMap={fixStatusMap}
          onToggleFavorite={toggleFavoriteFix}
          onExecuteFix={executeHandler}
          onShowHelp={onShowHelp}
          onJumpToTab={(tab) => handleSelectFeatureTab(tab)}
        />
      )}

      {/* Tab 5: Delivery Report */}
      <div
        role="tabpanel"
        id="feature-panel-delivery"
        aria-labelledby="feature-tab-delivery"
        hidden={featureTab !== 'delivery'}
      >
        <DeliveryReportTab
          lang={lang}
          isLight={isLight}
          latestScanReport={latestScanReport}
        />
      </div>

      {/* Tab 6: Server Inbox & Print */}
      {featureTab === 'server_inbox' && (
        <div
          role="tabpanel"
          id="feature-panel-server_inbox"
          aria-labelledby="feature-tab-server_inbox"
        >
          <ServerInboxTab
            lang={lang}
            isLight={isLight}
            isInstalledEdition={isInstalledEdition}
          />
        </div>
      )}
    </div>
  );
};

export default ExtraTab;
