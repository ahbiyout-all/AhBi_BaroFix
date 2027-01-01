import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  ALL_SCAN_DOMAIN_IDS,
  SCAN_DOMAINS_META,
  ScanDomainId,
  ScanDepth,
  ScanIssue,
  ScanSeverity,
  DomainScanResult,
  FullScanReport,
  ScanHistoryEntry,
  ScanProgressPayload,
  runWindowsAutoScan,
  scanWindowsDomain,
  buildFullScanReport,
  getScanHistory,
  appendScanHistory,
  clearScanHistory,
  getIgnoredIssueIds,
  toggleIgnoreIssueId,
  clearIgnoredIssueIds,
  formatDiagnosticReportCsv,
  getProbeCountSummary,
  estimateScanDurationRange,
  getRuntimeScanContext,
  RuntimeScanContext,
  isLiveWindowsRuntime,
  lookupBsodStopCodes,
  BSOD_STOP_CODE_CATALOG,
  summarizeProbeFailures
} from '@/services/windowsAutoScanner';
import {
  refreshDetectedWindowsDrives,
  probeManualWindowsDrive
} from '@/services/systemBootstrapper';
import { OfflineHiveAuditDrawer } from '@/components/diagnostics/OfflineHiveAuditDrawer';
import { ScanHistoryDrawer } from '@/components/diagnostics/ScanHistoryDrawer';
import { BsodLookupDrawer } from '@/components/diagnostics/BsodLookupDrawer';
import { DiagnosticResultsSummaryView } from '@/components/diagnostics/DiagnosticResultsSummaryView';
import { DiagnosticIssuesAuditView } from '@/components/diagnostics/DiagnosticIssuesAuditView';
import { ImportedReportBanner } from '@/components/diagnostics/ImportedReportBanner';
import { DiagnosticPresetsBar } from '@/components/diagnostics/DiagnosticPresetsBar';
import { DiagnosticScopeConfigSection } from '@/components/diagnostics/DiagnosticScopeConfigSection';
import { DiagnosticRecoveryTab } from '@/components/diagnostics/DiagnosticRecoveryTab';
import { DiagnosticPreFlightBar } from '@/components/diagnostics/DiagnosticPreFlightBar';
import { DiagnosticPolicyOverrideDrawer } from '@/components/diagnostics/DiagnosticPolicyOverrideDrawer';
import { DiagnosticScanProgressPanel } from '@/components/diagnostics/DiagnosticScanProgressPanel';
import { DiagnosticHeaderToolbar } from '@/components/diagnostics/DiagnosticHeaderToolbar';
import { DiagnosticStabilizeCard } from '@/components/diagnostics/DiagnosticStabilizeCard';
import { PostRebootRecurrencePanel } from '@/components/diagnostics/PostRebootRecurrencePanel';
import { useOfflineHiveOperations } from '@/hooks/useOfflineHiveOperations';
import { useDiagnosticReportActions } from '@/hooks/useDiagnosticReportActions';
import { ServerSyncModal } from '@/components/ServerSyncModal';
import {
  DiagnosticVerificationSummary,
  type DiagnosticVerifySummaryData
} from '@/components/diagnostics/DiagnosticVerificationSummary';
import {
  DiagnosticCommandPreviewModal,
  type PreviewCommandModalState
} from '@/components/diagnostics/DiagnosticCommandPreviewModal';
import { RollbackManagerDrawer } from '@/components/diagnostics/RollbackManagerDrawer';
import { WinpeBootDriverDrawer } from '@/components/diagnostics/WinpeBootDriverDrawer';
import {
  type PolicyLockOverrideEntry,
  listPolicyLockOverrides,
  recordPolicyLockOverride,
  clearPolicyLockOverrides
} from '@/services/environmentContextService';
import {
  RollbackSnapshotEntry,
  capturePreBatchRollbackSnapshot,
  listRollbackSnapshots
} from '@/services/rollbackService';
import { extractBsodSuspectKeywords } from '@/services/winpeBootRecoveryService';
import { copyTextWithFallback } from '@/utils/clipboard';
import {
  parsePortableReportBundle,
  reportToBaselineEntry
} from '@/services/reportBundleService';
import {
  getContextualFixCommandSpec,
  extractRegistryKeysFromCommand,
  buildRegistryBackupScript
} from '@/services/fixCommandCatalog';
import { systemApi } from '@/services/systemApi';
import { PathManager } from '@/utils/pathManager';
import {
  ScanProfile,
  getScanProfiles,
  saveCustomScanProfile,
  deleteCustomScanProfile,
  computeScanComparisonDiff
} from '@/services/scanIntelligence';
import { HELP_DATA, HELP_DATA_EN, HelpItem } from '@/constants/helpData';
import { useAppStore } from '@/store/useAppStore';
import { useKnowledgeStore } from '@/store/useKnowledgeStore';
import { useModalStore } from '@/store/useModalStore';
import {
  CompletedRebootFixItem,
  RebootResumeSession,
  SerializedResumeIssue,
  createRebootResumeSession,
  doesFixRequireReboot,
  getFixDisplayTitles,
  persistResumeSessionToDisk,
  probePostRebootStabilizationNeed,
  serializeScanIssue
} from '@/services/rebootResumeService';
import {
  orderBatchIssuesForRemediation,
  shouldCheckpointBeforeServicing
} from '@/services/batchRemediationOrder';
import {
  REMEDIATION_BASELINE_RESET_EVENT,
  RemediationBaselineResetDetail,
  RemediationBaselineState,
  buildVerificationAudit,
  clearAllPostRebootRecurrencesAndPersist,
  clearPostRebootRecurrenceEntryAndPersist,
  clearRemediationBaseline,
  emitRemediationBaselineReset,
  evaluatePostRebootEscalation,
  filterAutoSelectableIssuesAfterReboot,
  getAffectedDomainsForFix,
  listPostRebootRecurrences,
  partitionBatchIssuesForLoopGuard,
  readRemediationBaseline,
  recordAlternativeAttemptOnRecurrenceAndPersist,
  recordFixAppliedBaselineAndPersist,
  recordIssueStateAfterFixAndPersist,
  recordPostRebootAuditResultAndPersist,
  recordPostRebootBaselineCutoffAndPersist
} from '@/services/remediationBaselineService';
import { Language } from '@/types';
import {
  ScanSearch,
  Play,
  Square,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  ShieldCheck,
  RefreshCw,
  ChevronDown,
  Download,
  Upload,
  Copy,
  Check,
  Zap,
  Microscope,
  RotateCcw,
  Terminal,
  History,
  X,
  Layers,
  HardDrive,
  Clock,
  Cpu,
  ShieldAlert,
  ListChecks,
  Wrench
} from 'lucide-react';
import {
  DiagnosticRebootGuidanceBanner,
  DiagnosticResultsTabSwitcher
} from '@/components/diagnostics/DiagnosticStatusStrips';

interface AutoDiagnosticsPanelProps {
  lang: Language;
  isLight?: boolean;
  isExecuting?: boolean;
  onExecuteFix: (
    fixKey: string,
    options?: { skipAutoRebootPrompt?: boolean; sourceOverride?: 'auto_scan' }
  ) => Promise<boolean>;
  onCreateRestorePoint?: (silent?: boolean) => Promise<boolean>;
  onRebootRequired?: () => void;
  onShowHelp?: (key: string, title?: string, desc?: string) => void;
  onReportChange?: (report: FullScanReport | null) => void;
  externalRescanToken?: number;
}

type PanelPhase = 'idle' | 'scanning' | 'diagnosed' | 'applying' | 'verifying' | 'verified';
type IssueApplyState = 'pending' | 'applying' | 'applied' | 'failed';
type SeverityFilter = 'all' | ScanSeverity;
type DomainFilter = 'all' | ScanDomainId;

interface LaunchScanOverride {
  depth?: ScanDepth;
  domains?: ScanDomainId[];
  profileId?: string;
  drive?: string;
  isAutoLaunch?: boolean;
}

let hasAutoScannedThisSession = false;

const formatElapsedTimer = (ms: number): string => {
  const totalSec = Math.max(0, ms) / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`;
};

export const AutoDiagnosticsPanel: React.FC<AutoDiagnosticsPanelProps> = ({
  lang,
  isLight = false,
  isExecuting = false,
  onExecuteFix,
  onCreateRestorePoint,
  onRebootRequired,
  onShowHelp,
  onReportChange,
  externalRescanToken = 0
}) => {
  const isKo = lang === 'KO';
  const [showServerModal, setShowServerModal] = useState(false);
  const [isInstalledEdition, setIsInstalledEdition] = useState(false);
  useEffect(() => {
    void systemApi.getAppEdition().then((ed) => setIsInstalledEdition(Boolean(ed?.isInstalledEdition)));
  }, []);
  const {
    setStatusBanner,
    isAdmin,
    targetDrive,
    setTargetDrive,
    bootDrive,
    isWinPE,
    hasPowerShell,
    isBootstrapReady,
    detectedDrives,
    setDetectedDrives,
    autoScanOnLaunch,
    setAutoScanOnLaunch,
    activeResumeSession,
    setActiveResumeSession,
    pendingRebootNotice,
    setPendingRebootNotice,
    postRebootContinueRequest,
    setPostRebootContinueRequest,
    patchPostRebootCollection,
    setActiveTaskLock,
    uiMode,
    setUiMode
  } = useAppStore();
  const isExpertMode = uiMode === 'expert';
  const wizardIssues = useKnowledgeStore((s) => s.issues);
  const openModal = useModalStore((s) => s.openModal);
  const helpMap: Record<string, HelpItem> = isKo ? HELP_DATA : HELP_DATA_EN;

  const [phase, setPhase] = useState<PanelPhase>('idle');
  const [scanDepth, setScanDepth] = useState<ScanDepth>('deep');
  const [selectedDomains, setSelectedDomains] = useState<ScanDomainId[]>(() => [...ALL_SCAN_DOMAIN_IDS]);
  const [skipHeavyChecks, setSkipHeavyChecks] = useState<boolean>(false);
  const [expandedScopeDomains, setExpandedScopeDomains] = useState<Record<string, boolean>>({});

  const [scanProgress, setScanProgress] = useState<ScanProgressPayload>({
    percent: 0,
    currentDomain: null,
    activeDomains: [],
    domainStates: {},
    completedCount: 0,
    totalCount: ALL_SCAN_DOMAIN_IDS.length
  });
  const [scanningDomainsOrder, setScanningDomainsOrder] = useState<ScanDomainId[]>(() => [...ALL_SCAN_DOMAIN_IDS]);
  const [scanElapsedMs, setScanElapsedMs] = useState<number>(0);
  const [streamingDomains, setStreamingDomains] = useState<DomainScanResult[]>([]);
  const [rescanningDomainId, setRescanningDomainId] = useState<ScanDomainId | null>(null);
  const [isRefreshingDrives, setIsRefreshingDrives] = useState<boolean>(false);

  const [report, setReport] = useState<FullScanReport | null>(null);
  useEffect(() => {
    onReportChange?.(report);
  }, [report, onReportChange]);
  const [scanHistory, setScanHistory] = useState<ScanHistoryEntry[]>(() => getScanHistory());
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [showBsodLookup, setShowBsodLookup] = useState<boolean>(false);
  const [bsodLookupQuery, setBsodLookupQuery] = useState<string>('');

  const [scanProfiles, setScanProfiles] = useState<ScanProfile[]>(() => getScanProfiles());
  const [activeProfileId, setActiveProfileId] = useState<string>('preset-full-deep');
  const [showProfileForm, setShowProfileForm] = useState<boolean>(false);
  const [newProfileName, setNewProfileName] = useState<string>('');

  const [comparisonBaselineId, setComparisonBaselineId] = useState<string | null>(null);
  const [showResolvedDiff, setShowResolvedDiff] = useState<boolean>(false);
  const [importedBundleState, setImportedBundleState] = useState<{
    fileName: string;
    report: FullScanReport;
    baselineEntry: ScanHistoryEntry;
    mode: 'compare' | 'view';
    policyOverrides?: PolicyLockOverrideEntry[];
  } | null>(null);
  const [savedLiveReport, setSavedLiveReport] = useState<FullScanReport | null>(null);

  const [ignoredIssueIds, setIgnoredIssueIds] = useState<string[]>(() => getIgnoredIssueIds());
  const [showIgnored, setShowIgnored] = useState<boolean>(false);

  const [expandedAuditDomains, setExpandedAuditDomains] = useState<Record<string, boolean>>({});
  const [auditAbnormalOnly, setAuditAbnormalOnly] = useState<boolean>(false);
  const [expandedTechIds, setExpandedTechIds] = useState<Record<string, boolean>>({});

  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [domainFilter, setDomainFilter] = useState<DomainFilter>('all');
  const [issueSearch, setIssueSearch] = useState<string>('');
  const [resultsViewTab, setResultsViewTab] = useState<'summary' | 'details' | 'recovery'>('summary');
  const [showRollbackDrawer, setShowRollbackDrawer] = useState<boolean>(false);
  const [showPolicyOverrideDrawer, setShowPolicyOverrideDrawer] = useState<boolean>(false);
  const [showWinpeBootDrawer, setShowWinpeBootDrawer] = useState<boolean>(false);
  const [rollbackSnapshots, setRollbackSnapshots] = useState<RollbackSnapshotEntry[]>(() =>
    listRollbackSnapshots()
  );

  const [selectedIssueIds, setSelectedIssueIds] = useState<string[]>([]);
  const [unlockedPolicyIssueIds, setUnlockedPolicyIssueIds] = useState<string[]>([]);
  const [policyOverrides, setPolicyOverrides] = useState<PolicyLockOverrideEntry[]>(() =>
    listPolicyLockOverrides()
  );
  const [createRestoreBeforeApply, setCreateRestoreBeforeApply] = useState<boolean>(true);
  const [restorePointState, setRestorePointState] = useState<'idle' | 'creating' | 'created' | 'skipped' | 'failed'>('idle');
  const [issueStates, setIssueStates] = useState<Record<string, IssueApplyState>>({});
  const [applyProgress, setApplyProgress] = useState<{
    currentIndex: number;
    totalCount: number;
    currentTitle: string;
  } | null>(null);
  const [failedReasons, setFailedReasons] = useState<Record<string, string>>({});
  const [copiedCmdKey, setCopiedCmdKey] = useState<string | null>(null);
  const [previewCommandModal, setPreviewCommandModal] = useState<PreviewCommandModalState | null>(null);

  const probeCounts = useMemo(() => getProbeCountSummary(skipHeavyChecks), [skipHeavyChecks]);
  const runtimeCtx = useMemo(
    () => getRuntimeScanContext(targetDrive),
    [targetDrive, bootDrive, isWinPE]
  );
  const activeSpecCtx = useMemo(
    () =>
      report
        ? {
            isLive: report.isLiveRuntime,
            isWinPE: Boolean(report.isWinPE),
            isOfflineTarget: Boolean(report.isOfflineTarget ?? report.isWinPE),
            targetDrive: report.targetDrive || runtimeCtx.targetDrive
          }
        : runtimeCtx,
    [report, runtimeCtx]
  );
  const isIssueRebootRequired = (issue: Pick<ScanIssue, 'needsReboot' | 'recommendedFixKey'>): boolean =>
    Boolean(issue.needsReboot || doesFixRequireReboot(issue.recommendedFixKey));
  const durationEstimate = useMemo(
    () =>
      estimateScanDurationRange(
        selectedDomains,
        scanDepth,
        runtimeCtx.isLive,
        runtimeCtx.isOfflineTarget,
        skipHeavyChecks
      ),
    [selectedDomains, scanDepth, runtimeCtx.isLive, runtimeCtx.isOfflineTarget, skipHeavyChecks]
  );

  const driveOptions = useMemo(() => {
    const list = detectedDrives.length > 0 ? [...detectedDrives] : [];
    const normalizedTarget = (targetDrive || 'C').replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    if (!list.some((d) => d.drive.toUpperCase() === normalizedTarget)) {
      list.unshift({
        drive: normalizedTarget,
        name: runtimeCtx.isLive ? 'Windows' : 'Windows 11 Pro (Preview)',
        version: runtimeCtx.isLive ? 'Active' : '22631'
      });
    }
    return list;
  }, [detectedDrives, targetDrive, runtimeCtx.isLive]);

  const [baselineState, setBaselineState] = useState<RemediationBaselineState>(() => readRemediationBaseline());
  const [verifySummary, setVerifySummary] = useState<DiagnosticVerifySummaryData | null>(null);

  const resolvedPreviewKeysRef = useRef<Set<string>>(new Set());
  const cancelRequestedRef = useRef<boolean>(false);
  const skipStabilizeWaitRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const onExecuteFixRef = useRef(onExecuteFix);
  onExecuteFixRef.current = onExecuteFix;
  const onRebootRequiredRef = useRef(onRebootRequired);
  onRebootRequiredRef.current = onRebootRequired;
  const initialAutoScanArmedRef = useRef<boolean>(autoScanOnLaunch);
  const handledResumeSessionIdRef = useRef<string | null>(null);

  const [stabilizeWait, setStabilizeWait] = useState<{
    remainingSec: number;
    totalSec: number;
    uptimeSec: number | null;
    trustedInstallerRunning: boolean;
    hasRemainingFixes: boolean;
  } | null>(null);

  const isCoreBusy =
    stabilizeWait !== null ||
    phase === 'scanning' ||
    phase === 'applying' ||
    phase === 'verifying' ||
    rescanningDomainId !== null;

  const {
    showHiveAudit,
    setShowHiveAudit,
    isAuditingHive,
    isBackingUpHives,
    isRepairingAllHives,
    hiveBackupFeedback,
    clearHiveBackupFeedback,
    hiveAuditReport,
    hiveRepairStates,
    handleRunHiveAudit,
    handleBackupHives,
    handleRunHiveRepair,
    handleRepairAllFindings
  } = useOfflineHiveOperations({
    isKo,
    isBusy: isCoreBusy,
    isExecuting,
    targetDrive,
    runtimeCtx,
    setStatusBanner,
    setActiveTaskLock
  });

  const isBusy = isCoreBusy || isAuditingHive;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const onCancelEvent = () => {
      cancelRequestedRef.current = true;
    };
    const onSkipStabilizeEvent = () => {
      skipStabilizeWaitRef.current = true;
    };
    const onBaselineResetEvent = (e: Event) => {
      const detail = (e as CustomEvent<RemediationBaselineResetDetail>).detail;
      resolvedPreviewKeysRef.current.clear();
      setBaselineState(readRemediationBaseline());
      if (detail?.rescanFull) {
        void handleStartScanRef.current({
          depth: 'deep',
          domains: [...ALL_SCAN_DOMAIN_IDS]
        });
      }
    };
    window.addEventListener('ahbi-cancel-active-scan', onCancelEvent);
    window.addEventListener('ahbi-skip-stabilize-wait', onSkipStabilizeEvent);
    window.addEventListener(REMEDIATION_BASELINE_RESET_EVENT, onBaselineResetEvent);
    return () => {
      window.removeEventListener('ahbi-cancel-active-scan', onCancelEvent);
      window.removeEventListener('ahbi-skip-stabilize-wait', onSkipStabilizeEvent);
      window.removeEventListener(REMEDIATION_BASELINE_RESET_EVENT, onBaselineResetEvent);
    };
  }, []);

  useEffect(() => {
    if (!isBusy || stabilizeWait !== null) {
      if (useAppStore.getState().activeTaskLock?.source === 'diagnostics') {
        setActiveTaskLock(null);
      }
      return;
    }

    if (rescanningDomainId) {
      const domMeta = SCAN_DOMAINS_META.find((d) => d.id === rescanningDomainId);
      setActiveTaskLock({
        source: 'diagnostics',
        labelKo: `${domMeta?.titleKo || rescanningDomainId} 재스캔 중`,
        labelEn: `Rescanning ${domMeta?.titleEn || rescanningDomainId}`,
        detailKo: '해당 영역 정밀 재점검 진행 중...',
        detailEn: 'Re-auditing selected diagnostic area...',
        progress: null,
        cancellable: false
      });
      return;
    }

    if (phase === 'scanning') {
      const pct = Math.max(0, Math.min(100, Math.round(scanProgress.percent)));
      setActiveTaskLock({
        source: 'diagnostics',
        labelKo: scanDepth === 'deep' ? '8대 영역 정밀 심층 스캔 중' : '시스템 빠른 점검 스캔 중',
        labelEn: scanDepth === 'deep' ? 'Deep System Diagnostics Scan' : 'Quick Diagnostics Triage',
        detailKo: `${pct}% 완료 · ${scanProgress.completedCount}/${scanProgress.totalCount} 영역 점검`,
        detailEn: `${pct}% complete · ${scanProgress.completedCount}/${scanProgress.totalCount} areas`,
        progress: pct,
        cancellable: true
      });
      return;
    }

    if (phase === 'applying') {
      const pct =
        applyProgress && applyProgress.totalCount > 0
          ? Math.max(0, Math.min(100, Math.round(((applyProgress.currentIndex - 1) / applyProgress.totalCount) * 100)))
          : null;
      setActiveTaskLock({
        source: 'diagnostics',
        labelKo: applyProgress ? `자동 복구 실행 중 (${applyProgress.currentIndex}/${applyProgress.totalCount})` : '일괄 안전 복구 준비 중',
        labelEn: applyProgress ? `Applying Fixes (${applyProgress.currentIndex}/${applyProgress.totalCount})` : 'Preparing Batch Fixes',
        detailKo: applyProgress?.currentTitle || '사전 백업 및 안전 검사 진행 중...',
        detailEn: applyProgress?.currentTitle || 'Preparing restore point and safe fixes...',
        progress: pct,
        cancellable: false
      });
      return;
    }

    if (phase === 'verifying') {
      const pct = Math.max(0, Math.min(100, Math.round(scanProgress.percent)));
      setActiveTaskLock({
        source: 'diagnostics',
        labelKo: '복구 후 해결 검증 재스캔 중',
        labelEn: 'Post-Fix Verification Rescan',
        detailKo: `${pct}% 완료 · 문제 해결 여부 확인 중`,
        detailEn: `${pct}% complete · Verifying resolution`,
        progress: pct,
        cancellable: false
      });
    }
  }, [
    isBusy,
    stabilizeWait,
    phase,
    rescanningDomainId,
    scanDepth,
    scanProgress.percent,
    scanProgress.completedCount,
    scanProgress.totalCount,
    applyProgress,
    setActiveTaskLock
  ]);

  useEffect(() => {
    return () => {
      if (useAppStore.getState().activeTaskLock?.source === 'diagnostics') {
        useAppStore.getState().setActiveTaskLock(null);
      }
    };
  }, []);

  useEffect(() => {
    if (!isExpertMode && resultsViewTab === 'recovery') setResultsViewTab('summary');
  }, [isExpertMode, resultsViewTab]);

  useEffect(() => {
    setBaselineState(readRemediationBaseline());
  }, [isBootstrapReady, activeResumeSession]);

  useEffect(() => {
    if (phase !== 'scanning' && phase !== 'verifying') return;
    const started = Date.now();
    setScanElapsedMs(0);
    const timer = window.setInterval(() => {
      setScanElapsedMs(Date.now() - started);
    }, 150);
    return () => window.clearInterval(timer);
  }, [phase]);

  const applyProfile = (profile: ScanProfile) => {
    if (isBusy) return;
    setActiveProfileId(profile.id);
    setScanDepth(profile.depth);
    setSelectedDomains([...profile.domains]);
  };

  const handleSaveCustomProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim() || selectedDomains.length === 0) return;
    const { profiles, created } = saveCustomScanProfile(newProfileName, scanDepth, selectedDomains);
    setScanProfiles(profiles);
    if (created) {
      setActiveProfileId(created.id);
    }
    setNewProfileName('');
    setShowProfileForm(false);
  };

  const handleDeleteCustomProfile = (profileId: string) => {
    const next = deleteCustomScanProfile(profileId);
    setScanProfiles(next);
    if (activeProfileId === profileId) {
      setActiveProfileId('custom');
    }
  };

  const toggleDomain = (domainId: ScanDomainId) => {
    if (isBusy) return;
    setActiveProfileId('custom');
    setSelectedDomains((prev) =>
      prev.includes(domainId) ? prev.filter((id) => id !== domainId) : [...prev, domainId]
    );
  };

  const allDomainsSelected = selectedDomains.length === SCAN_DOMAINS_META.length;
  const handleToggleAllDomains = () => {
    if (isBusy) return;
    setActiveProfileId('custom');
    setSelectedDomains(allDomainsSelected ? [] : [...ALL_SCAN_DOMAIN_IDS]);
  };

  const allScopeProbesExpanded = SCAN_DOMAINS_META.every((d) => Boolean(expandedScopeDomains[d.id]));
  const handleToggleScopeDomainDetails = (domainId: ScanDomainId) => {
    setExpandedScopeDomains((prev) => ({
      ...prev,
      [domainId]: !prev[domainId]
    }));
  };
  const handleToggleAllScopeProbes = () => {
    const nextState = !allScopeProbesExpanded;
    const next: Record<string, boolean> = {};
    SCAN_DOMAINS_META.forEach((d) => {
      next[d.id] = nextState;
    });
    setExpandedScopeDomains(next);
  };

  const toggleAuditDomain = (domainId: ScanDomainId) => {
    setExpandedAuditDomains((prev) => ({
      ...prev,
      [domainId]: !prev[domainId]
    }));
  };

  const setAllAuditsExpanded = (expanded: boolean) => {
    if (!report) return;
    const next: Record<string, boolean> = {};
    report.domainSummaries.forEach((d) => {
      next[d.domain] = expanded;
    });
    setExpandedAuditDomains(next);
  };

  const toggleTechDetail = (issueId: string) => {
    setExpandedTechIds((prev) => ({
      ...prev,
      [issueId]: !prev[issueId]
    }));
  };

  const handleToggleIgnore = (issueId: string) => {
    const next = toggleIgnoreIssueId(issueId);
    setIgnoredIssueIds(next);
    if (next.includes(issueId)) {
      setSelectedIssueIds((prev) => prev.filter((id) => id !== issueId));
    }
  };

  const handleClearIgnored = () => {
    setIgnoredIssueIds(clearIgnoredIssueIds());
    setShowIgnored(false);
  };

  const handleRefreshDrives = async () => {
    if (isBusy || isRefreshingDrives) return;
    setIsRefreshingDrives(true);
    try {
      const drives = await refreshDetectedWindowsDrives();
      setDetectedDrives(drives);
      if (drives.length > 0 && !drives.some((d) => d.drive.toUpperCase() === targetDrive.toUpperCase())) {
        setTargetDrive(drives[0].drive);
      }
      setStatusBanner({
        id: `autoscan-drives-${Date.now()}`,
        title: isKo ? '대상 OS 드라이브 재탐색 완료' : 'Windows Volumes Refreshed',
        message: isKo
          ? `${drives.length}개 Windows 설치 볼륨 확인됨: ${drives.map((d) => `${d.drive}: (${d.name})`).join(', ')}`
          : `Detected ${drives.length} Windows volume(s): ${drives.map((d) => `${d.drive}: (${d.name})`).join(', ')}`,
        type: 'info',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
    } finally {
      setIsRefreshingDrives(false);
    }
  };

  const handleProbeManualDrive = async (driveLetter: string): Promise<{ ok: boolean; message: string }> => {
    const res = await probeManualWindowsDrive(driveLetter);
    if (!res.found || !res.driveInfo) {
      return {
        ok: false,
        message:
          res.reason ||
          (isKo ? `${driveLetter}: 드라이브에서 Windows 설치를 찾지 못했습니다.` : `No Windows installation found on ${driveLetter}:`)
      };
    }
    const info = res.driveInfo;
    setDetectedDrives([
      info,
      ...detectedDrives.filter((d) => d.drive.toUpperCase() !== info.drive.toUpperCase())
    ]);
    setTargetDrive(info.drive);
    return {
      ok: true,
      message: isKo
        ? `${info.drive}: 볼륨 연결됨 (${info.name}${info.hiveReady ? ' · 하이브 준비됨' : ' · 하이브 없음'})`
        : `Attached ${info.drive}: (${info.name})`
    };
  };

  const handleStartScan = async (override?: LaunchScanOverride) => {
    const effectiveDepth = override?.depth ?? scanDepth;
    const effectiveDomains = override?.domains ?? selectedDomains;
    const effectiveDrive = override?.drive ?? targetDrive;
    if (effectiveDomains.length === 0 || isBusy) {
      return;
    }

    if (override?.depth) setScanDepth(override.depth);
    if (override?.domains) setSelectedDomains([...override.domains]);
    if (override?.profileId) setActiveProfileId(override.profileId);

    cancelRequestedRef.current = false;
    setPhase('scanning');
    setVerifySummary(null);
    setRestorePointState('idle');
    setIssueStates({});
    setUnlockedPolicyIssueIds([]);
    setApplyProgress(null);
    setStreamingDomains([]);
    setScanningDomainsOrder([...effectiveDomains]);
    setSeverityFilter('all');
    setDomainFilter('all');
    setIssueSearch('');
    setResultsViewTab('summary');

    const initStates: Record<string, 'pending'> = {};
    for (const d of effectiveDomains) {
      initStates[d] = 'pending';
    }
    setScanProgress({
      percent: 0,
      currentDomain: effectiveDomains[0],
      activeDomains: [],
      domainStates: initStates,
      completedCount: 0,
      totalCount: effectiveDomains.length
    });

    const launchCtx = getRuntimeScanContext(effectiveDrive);
    const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setStatusBanner({
      id: `autoscan-start-${Date.now()}`,
      title: override?.isAutoLaunch
        ? (isKo ? '앱 시작 자동 빠른 점검 실행 중' : 'Startup Auto Quick-Scan Running')
        : isKo
        ? effectiveDepth === 'deep'
          ? '윈도우 정밀 심층 스캔'
          : '윈도우 빠른 점검'
        : effectiveDepth === 'deep'
        ? 'Windows Deep Audit'
        : 'Windows Quick Scan',
      message: isKo
        ? `대상 ${launchCtx.targetDrive}${launchCtx.isOfflineTarget ? ' (오프라인)' : ''} · ${effectiveDomains.length}개 영역 병렬 점검 중...`
        : `Target ${launchCtx.targetDrive}${launchCtx.isOfflineTarget ? ' (Offline)' : ''} · Scanning ${effectiveDomains.length} areas in parallel...`,
      type: 'running',
      timestamp: nowStr
    });

    const result = await runWindowsAutoScan(
      effectiveDomains,
      (prog) => setScanProgress(prog),
      () => cancelRequestedRef.current,
      resolvedPreviewKeysRef.current,
      effectiveDepth,
      (_domRes, partial) => setStreamingDomains(partial),
      effectiveDrive,
      skipHeavyChecks
    );

    if (!result) {
      setPhase(report ? 'diagnosed' : 'idle');
      setStatusBanner({
        id: `autoscan-cancel-${Date.now()}`,
        title: isKo ? '스캔 취소됨' : 'Scan Cancelled',
        message: isKo ? '사용자 요청으로 자동 스캔이 중단되었습니다.' : 'Auto-scan was cancelled.',
        type: 'info',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
      return;
    }

    const activeIssues = result.issues.filter((i) => !ignoredIssueIds.includes(i.id));
    const nextHistory = appendScanHistory(result);
    setReport(result);
    setScanHistory(nextHistory);
    const defaultBaseline = nextHistory.find((h) => h.id !== result.id) || null;
    setComparisonBaselineId(defaultBaseline ? defaultBaseline.id : null);
    setShowResolvedDiff(false);
    const safeNonLoopIssues = partitionBatchIssuesForLoopGuard(activeIssues, readRemediationBaseline()).runnableIssues;
    const defaultSelected = safeNonLoopIssues.filter((i) => i.safeToBatch && !i.policyLocked).map((i) => i.id);
    const selectableFallback = safeNonLoopIssues.filter((i) => !i.policyLocked).map((i) => i.id);
    setImportedBundleState(null);
    setSavedLiveReport(result);
    setSelectedIssueIds(defaultSelected.length > 0 ? defaultSelected : selectableFallback);
    setPhase('diagnosed');

    const probeSummary = summarizeProbeFailures(result);
    setStatusBanner(
      probeSummary.allProbesFailed
        ? {
            id: `autoscan-done-${Date.now()}`,
            title: isKo ? '윈도우 진단 프로브 실행 실패' : 'Diagnostic Probe Execution Failed',
            message: isKo
              ? `${probeSummary.failedDomainCount}/${probeSummary.totalDomains}개 영역 프로브 실패 (${probeSummary.firstErrorKo}) · 대상 OS 드라이브(${result.targetDrive})·CMD/관리자 권한을 확인하세요.`
              : `${probeSummary.failedDomainCount}/${probeSummary.totalDomains} domain probes failed (${probeSummary.firstErrorEn}) — verify target OS drive (${result.targetDrive}), CMD access, and Admin privileges.`,
            type: 'error',
            timestamp: result.timestamp
          }
        : probeSummary.anyProbeFailed && activeIssues.length === 0
        ? {
            id: `autoscan-done-${Date.now()}`,
            title: isKo ? '윈도우 자동 스캔 일부 제한됨' : 'Windows Auto-Scan Partially Restricted',
            message: isKo
              ? `${probeSummary.failedDomainCount}개 영역 프로브 제한됨 (${probeSummary.firstErrorKo}) · 정상 판별을 위해 대상 드라이브·권한을 확인하세요.`
              : `${probeSummary.failedDomainCount} domain probe(s) restricted (${probeSummary.firstErrorEn}) — verify target OS drive and privileges.`,
            type: 'warning',
            timestamp: result.timestamp
          }
        : {
            id: `autoscan-done-${Date.now()}`,
            title: isKo ? '윈도우 자동 스캔 완료' : 'Windows Auto-Scan Complete',
            message:
              activeIssues.length === 0
                ? isKo
                  ? `${result.totalChecks}개 점검 항목 모두 정상 (건강 점수 ${result.overallHealthScore}/100)`
                  : `All ${result.totalChecks} checks passed (${result.overallHealthScore}/100 health).`
                : isKo
                ? `${result.totalChecks}개 항목 점검 완료 · 건강 점수 ${result.overallHealthScore}/100 · 문제 ${activeIssues.length}건 발견`
                : `${result.totalChecks} checks complete · Score ${result.overallHealthScore}/100 · ${activeIssues.length} issue(s) found.`,
            type: activeIssues.length === 0 ? 'success' : 'warning',
            timestamp: result.timestamp
          }
    );
  };

  const handleStartScanRef = useRef(handleStartScan);
  handleStartScanRef.current = handleStartScan;
  const lastExternalRescanTokenRef = useRef<number>(0);

  useEffect(() => {
    if (!externalRescanToken || externalRescanToken === lastExternalRescanTokenRef.current) return;
    if (isBusy || isExecuting) return;
    lastExternalRescanTokenRef.current = externalRescanToken;
    void handleStartScanRef.current({
      depth: 'quick',
      domains: [...ALL_SCAN_DOMAIN_IDS],
      profileId: 'preset-quick-triage'
    });
  }, [externalRescanToken, isBusy, isExecuting]);

  useEffect(() => {
    if (!initialAutoScanArmedRef.current || !autoScanOnLaunch || hasAutoScannedThisSession) return;
    if (postRebootContinueRequest || activeResumeSession?.status === 'resumed') return;
    if (runtimeCtx.isLive && !isBootstrapReady) return;
    if (isBusy || isExecuting || report) return;
    hasAutoScannedThisSession = true;
    void handleStartScanRef.current({
      depth: 'quick',
      domains: [...ALL_SCAN_DOMAIN_IDS],
      profileId: 'preset-quick-triage',
      isAutoLaunch: true
    });
  }, [autoScanOnLaunch, isBootstrapReady, runtimeCtx.isLive, isBusy, isExecuting, report, postRebootContinueRequest, activeResumeSession]);

  // Automatic Post-Reboot Continuation: executes queued remaining fixes & verification rescan
  useEffect(() => {
    if (!postRebootContinueRequest) return;
    if (
      postRebootContinueRequest.source !== 'auto_scan' &&
      !postRebootContinueRequest.shouldVerifyRescan &&
      postRebootContinueRequest.remainingIssues.length === 0
    ) {
      return;
    }
    if (handledResumeSessionIdRef.current === postRebootContinueRequest.sessionId) return;
    if (runtimeCtx.isLive && !isBootstrapReady) return;

    const session = postRebootContinueRequest;
    handledResumeSessionIdRef.current = session.sessionId;
    setPostRebootContinueRequest(null);

    const runPostRebootContinuation = async () => {
      hasAutoScannedThisSession = true;
      const effectiveDepth = session.scanDepth || 'deep';
      const effectiveDomains =
        session.selectedDomains && session.selectedDomains.length > 0
          ? [...session.selectedDomains]
          : [...ALL_SCAN_DOMAIN_IDS];
      const effectiveDrive = session.targetDrive || targetDrive;

      setScanDepth(effectiveDepth);
      setSelectedDomains(effectiveDomains);
      if (effectiveDrive) {
        setTargetDrive(effectiveDrive);
      }

      session.completedFixes
        .filter((f) => f.succeeded)
        .forEach((f) => resolvedPreviewKeysRef.current.add(f.fixKey));

      // Adaptive post-reboot stabilization wait based on OS boot uptime & TrustedInstaller servicing
      const probe = await probePostRebootStabilizationNeed();
      if (!isMountedRef.current) return;

      if (probe.waitSec > 0) {
        skipStabilizeWaitRef.current = false;
        setStabilizeWait({
          remainingSec: probe.waitSec,
          totalSec: probe.waitSec,
          uptimeSec: probe.uptimeSec,
          trustedInstallerRunning: probe.trustedInstallerRunning,
          hasRemainingFixes: session.remainingIssues.length > 0
        });
        patchPostRebootCollection({
          stage: 'stabilizing',
          stabilizeRemainingSec: probe.waitSec,
          stabilizeTotalSec: probe.waitSec,
          uptimeSec: probe.uptimeSec,
          trustedInstallerRunning: probe.trustedInstallerRunning,
          queuedFixTotal: session.remainingIssues.length,
          appliedBeforeRebootCount: session.appliedBeforeRebootCount
        });
        setStatusBanner({
          id: `autoscan-resume-stabilize-${Date.now()}`,
          title: isKo ? '재부팅 직후 Windows 안정화 대기 중' : 'Waiting for Windows Boot Stabilization',
          message: isKo
            ? `부팅 후 지연 서비스·이벤트 로그·모듈 설치기 반영이 완료될 때까지 ${probe.waitSec}초간 대기합니다 (원하면 바로 시작 가능).`
            : `Allowing ${probe.waitSec}s for delayed services, event logs, and installers to flush after reboot (can be skipped).`,
          type: 'running',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });

        for (let rem = probe.waitSec; rem > 0; rem--) {
          if (!isMountedRef.current || skipStabilizeWaitRef.current) break;
          setStabilizeWait((prev) => (prev ? { ...prev, remainingSec: rem } : null));
          patchPostRebootCollection({ stabilizeRemainingSec: rem });
          for (let slice = 0; slice < 5; slice++) {
            if (!isMountedRef.current || skipStabilizeWaitRef.current) break;
            await new Promise((resolve) => setTimeout(resolve, 200));
          }
        }
        if (isMountedRef.current) {
          setStabilizeWait(null);
        }
        if (!isMountedRef.current) return;
      }

      let resumedAppliedCount = 0;
      let resumedFailedCount = 0;
      const allCompletedFixes: CompletedRebootFixItem[] = [...session.completedFixes];

      if (session.remainingIssues.length > 0) {
        setPhase('applying');
        patchPostRebootCollection({
          stage: 'applying',
          queuedFixTotal: session.remainingIssues.length,
          queuedFixIndex: 1,
          currentFixTitle: isKo ? session.remainingIssues[0].titleKo : session.remainingIssues[0].titleEn
        });
        const nextStates: Record<string, IssueApplyState> = {};
        session.remainingIssues.forEach((iss) => {
          nextStates[iss.id] = 'pending';
        });
        setIssueStates((prev) => ({ ...prev, ...nextStates }));

        for (let idx = 0; idx < session.remainingIssues.length; idx++) {
          const rem = session.remainingIssues[idx];
          const fixLabel = isKo ? rem.titleKo : rem.titleEn;
          setApplyProgress({
            currentIndex: idx + 1,
            totalCount: session.remainingIssues.length,
            currentTitle: fixLabel
          });
          patchPostRebootCollection({
            queuedFixIndex: idx + 1,
            currentFixTitle: fixLabel
          });
          setIssueStates((prev) => ({ ...prev, [rem.id]: 'applying' }));

          const ok = await onExecuteFixRef.current(rem.recommendedFixKey, {
            skipAutoRebootPrompt: true,
            sourceOverride: 'auto_scan'
          });
          allCompletedFixes.push({
            fixKey: rem.recommendedFixKey,
            titleKo: rem.titleKo,
            titleEn: rem.titleEn,
            succeeded: ok,
            needsReboot: Boolean(rem.needsReboot || doesFixRequireReboot(rem.recommendedFixKey)),
            finishedAt: new Date().toISOString()
          });
          if (ok) {
            resumedAppliedCount++;
            resolvedPreviewKeysRef.current.add(rem.recommendedFixKey);
            await recordFixAppliedBaselineAndPersist(rem.recommendedFixKey, [rem.domain]);
            await recordIssueStateAfterFixAndPersist(rem, {
              targetDrive: effectiveDrive,
              isOfflineTarget: getRuntimeScanContext(effectiveDrive).isOfflineTarget
            });
            setIssueStates((prev) => ({ ...prev, [rem.id]: 'applied' }));
          } else {
            resumedFailedCount++;
            setIssueStates((prev) => ({ ...prev, [rem.id]: 'failed' }));
            setFailedReasons((prev) => ({
              ...prev,
              [rem.id]: getFailureGuidanceReason(getRuntimeScanContext(effectiveDrive))
            }));
          }
          patchPostRebootCollection({
            resumedAppliedCount,
            resumedFailedCount
          });
        }
        setApplyProgress(null);
      }

      if (session.shouldVerifyRescan) {
        // Refresh post-reboot baseline cutoff after stabilization wait & queued fixes
        // so transient boot-startup log noise is filtered while preserving pre-reboot BSOD cutoffs.
        const succeededFixKeys = allCompletedFixes.filter((f) => f.succeeded).map((f) => f.fixKey);
        if (succeededFixKeys.length > 0) {
          const coveredDomains = new Set<ScanDomainId>();
          succeededFixKeys.forEach((fk) => {
            getAffectedDomainsForFix(fk).forEach((d) => coveredDomains.add(d));
          });
          (session.beforeIssues || []).forEach((bi) => {
            if (succeededFixKeys.includes(bi.recommendedFixKey)) {
              coveredDomains.add(bi.domain);
            }
          });
          session.remainingIssues.forEach((ri) => {
            if (succeededFixKeys.includes(ri.recommendedFixKey)) {
              coveredDomains.add(ri.domain);
            }
          });
          await recordPostRebootBaselineCutoffAndPersist(succeededFixKeys, Array.from(coveredDomains), new Date().toISOString());
        }

        setScanningDomainsOrder(effectiveDomains);
        setScanProgress({
          percent: 0,
          currentDomain: effectiveDomains[0] || null,
          activeDomains: [],
          domainStates: Object.fromEntries(effectiveDomains.map((d) => [d, 'pending'])),
          completedCount: 0,
          totalCount: effectiveDomains.length
        });
        setStreamingDomains([]);
        setPhase('verifying');
        patchPostRebootCollection({
          stage: 'collecting',
          selectedDomains: effectiveDomains,
          scanPercent: 0,
          completedDomains: 0,
          totalDomains: effectiveDomains.length,
          domainStatuses: Object.fromEntries(effectiveDomains.map((d) => [d, 'pending'])),
          activeDomainTitles: [],
          collectedIssueCount: 0,
          resumedAppliedCount,
          resumedFailedCount
        });

        setStatusBanner({
          id: `autoscan-resume-verify-${Date.now()}`,
          title: isKo ? '재부팅 후 작업 결과 및 해결 여부 확인 중' : 'Running Post-Reboot Verification Scan',
          message: isKo
            ? `재부팅 전후 복구 사항이 Windows에 정상 반영되었는지 ${effectiveDomains.length}개 영역을 점검합니다 (수정 이전 과거 이벤트 제외)...`
            : `Verifying post-reboot remediation across ${effectiveDomains.length} domains (pre-fix historical events excluded)...`,
          type: 'running',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });

        const verifiedReport = await runWindowsAutoScan(
          effectiveDomains,
          (prog) => {
            setScanProgress(prog);
            const activeIds =
              prog.activeDomains.length > 0
                ? prog.activeDomains
                : prog.currentDomain
                ? [prog.currentDomain]
                : [];
            const activeDomainTitles = activeIds.map((domId) => {
              const meta = SCAN_DOMAINS_META.find((m) => m.id === domId);
              return meta ? (isKo ? meta.titleKo.split('·')[0].trim() : meta.titleEn.split(',')[0].trim()) : domId;
            });
            patchPostRebootCollection({
              scanPercent: Math.round(prog.percent),
              completedDomains: prog.completedCount,
              totalDomains: prog.totalCount,
              domainStatuses: prog.domainStates,
              activeDomainTitles
            });
          },
          undefined,
          resolvedPreviewKeysRef.current,
          effectiveDepth,
          (_domRes, partial) => {
            setStreamingDomains(partial);
            const liveCount = partial.reduce(
              (acc, d) => acc + d.issues.filter((i) => !ignoredIssueIds.includes(i.id)).length,
              0
            );
            patchPostRebootCollection({ collectedIssueCount: liveCount });
          },
          effectiveDrive,
          skipHeavyChecks
        );

        const completedSession: RebootResumeSession = {
          ...session,
          status: 'completed',
          completedAt: new Date().toISOString(),
          resumedAppliedCount,
          resumedFailedCount
        };
        setActiveResumeSession(completedSession);
        await persistResumeSessionToDisk(completedSession);
        setBaselineState(readRemediationBaseline());

        if (verifiedReport) {
          const afterActiveIssues = verifiedReport.issues.filter((i) => !ignoredIssueIds.includes(i.id));
          const afterCount = afterActiveIssues.length;

          const fallbackTargets: SerializedResumeIssue[] = session.completedFixes.map((cf, idx) => ({
            id: `resume_${cf.fixKey}_${idx}`,
            domain: getAffectedDomainsForFix(cf.fixKey)[0] || effectiveDomains[0] || 'integrity_disk',
            severity: 'warning',
            titleKo: cf.titleKo,
            titleEn: cf.titleEn,
            recommendedFixKey: cf.fixKey,
            needsReboot: cf.needsReboot,
            safeToBatch: false,
            estimatedSec: 10
          }));
          const auditTargets =
            session.beforeIssues && session.beforeIssues.length > 0
              ? session.beforeIssues
              : [...session.remainingIssues, ...fallbackTargets];
          const itemAudits = buildVerificationAudit(auditTargets, allCompletedFixes, verifiedReport, {
            isPostReboot: true,
            isRebootFix: doesFixRequireReboot,
            baselineState: readRemediationBaseline()
          });
          itemAudits.filter((a) => a.outcome === 'still_detected').forEach((a) => resolvedPreviewKeysRef.current.delete(a.fixKey));
          const updatedBaseline = await recordPostRebootAuditResultAndPersist(itemAudits, effectiveDrive);
          setBaselineState(updatedBaseline);
          const escalation = evaluatePostRebootEscalation(itemAudits, updatedBaseline);
          if (escalation.shouldEscalateToAdvanced) {
            setUiMode('expert'); setScanDepth('deep'); setResultsViewTab('details'); setAuditAbnormalOnly(true);
            setExpandedAuditDomains((prev) => ({ ...prev, ...Object.fromEntries(escalation.expandDomains.map((d) => [d, true])) }));
            setExpandedTechIds((prev) => ({ ...prev, ...Object.fromEntries(escalation.recurringIssueIds.map((id) => [id, true])) }));
            if (escalation.openBsodLookup) setShowBsodLookup(true);
          }

          const effectiveBeforeCount = session.source === 'auto_scan' ? session.beforeCount : Math.max(session.beforeCount, itemAudits.length);
          const resolvedCount = session.source === 'auto_scan' ? Math.max(0, effectiveBeforeCount - afterCount) : itemAudits.filter((a) => a.outcome === 'resolved').length;
          const historicalExcludedCount = verifiedReport.historicalExcludedCount || 0;
          const baselineReconciledCount = verifiedReport.baselineReconciledCount || 0;

          const nextHistory = appendScanHistory(verifiedReport);
          setReport(verifiedReport);
          setScanHistory(nextHistory);
          const prevBaseline = nextHistory.find((h) => h.id !== verifiedReport.id) || null;
          if (prevBaseline) setComparisonBaselineId(prevBaseline.id);
          setSelectedIssueIds(filterAutoSelectableIssuesAfterReboot(afterActiveIssues, itemAudits));
          setVerifySummary({
            beforeCount: effectiveBeforeCount,
            afterCount,
            beforeScore: session.beforeScore,
            afterScore: verifiedReport.overallHealthScore,
            appliedCount: session.appliedBeforeRebootCount + resumedAppliedCount,
            failedCount: session.failedBeforeRebootCount + resumedFailedCount,
            resolvedCount,
            historicalExcludedCount,
            baselineReconciledCount,
            baselineCutoffIso: verifiedReport.baselineCutoffIso,
            isPostReboot: true,
            escalatedToAdvanced: escalation.shouldEscalateToAdvanced,
            itemAudits
          });
          setPhase('verified');

          const verifyProbeSummary = summarizeProbeFailures(verifiedReport);
          patchPostRebootCollection({
            stage: verifyProbeSummary.allProbesFailed ? 'error' : 'completed',
            scanPercent: 100,
            completedDomains: effectiveDomains.length,
            totalDomains: effectiveDomains.length,
            domainStatuses: Object.fromEntries(effectiveDomains.map((d) => [d, 'done'])),
            activeDomainTitles: [],
            beforeCount: effectiveBeforeCount,
            afterCount,
            beforeScore: session.beforeScore,
            afterScore: verifiedReport.overallHealthScore,
            collectedIssueCount: afterCount,
            resolvedCount,
            historicalExcludedCount,
            resumedAppliedCount,
            resumedFailedCount,
            probeFailedAll: verifyProbeSummary.allProbesFailed,
            errorMessage: verifyProbeSummary.allProbesFailed
              ? (isKo ? verifyProbeSummary.firstErrorKo : verifyProbeSummary.firstErrorEn)
              : undefined
          });
          setStatusBanner(
            verifyProbeSummary.allProbesFailed
              ? {
                  id: `autoscan-resume-done-${Date.now()}`,
                  title: isKo ? '재부팅 후 재검증 프로브 실행 실패' : 'Post-Reboot Verification Probes Failed',
                  message: isKo
                    ? `${verifyProbeSummary.failedDomainCount}개 영역 프로브 실패 (${verifyProbeSummary.firstErrorKo}) · 대상 드라이브·CMD/관리자 권한을 확인하세요.`
                    : `${verifyProbeSummary.failedDomainCount} domain probe(s) failed (${verifyProbeSummary.firstErrorEn}) — check target drive and privileges.`,
                  type: 'error',
                  timestamp: verifiedReport.timestamp
                }
              : {
                  id: `autoscan-resume-done-${Date.now()}`,
                  title: escalation.shouldEscalateToAdvanced
                    ? (isKo ? '재부팅 후 재발 감지 · 고급 진단 분석 모드 전환됨' : 'Post-Reboot Recurrence · Switched to Advanced Analysis')
                    : (isKo ? '재부팅 후 작업 결과 및 해결 여부 확인 완료' : 'Post-Reboot Verification Complete'),
                  message: escalation.shouldEscalateToAdvanced
                    ? (isKo
                        ? `동일 오류 ${escalation.recurringCount}건 재발로 무한 루프를 차단하고 전문가·정밀 스캔·상세 근거 화면으로 전환했습니다. 해결 ${itemAudits.filter((a) => a.outcome === 'resolved').length}/${itemAudits.length}건 · 잔여 ${afterCount}건`
                        : `Blocked loop on ${escalation.recurringCount} recurring issue(s) and switched to Expert/Deep/Details mode. Resolved ${itemAudits.filter((a) => a.outcome === 'resolved').length}/${itemAudits.length} · Remaining: ${afterCount}`)
                    : (isKo
                        ? `해결 확인 ${itemAudits.filter((a) => a.outcome === 'resolved').length}/${itemAudits.length}건 · 잔여 오류 ${afterCount}건${historicalExcludedCount > 0 ? ` (이전 이벤트 ${historicalExcludedCount}건 제외)` : ''} · 건강도 ${session.beforeScore}→${verifiedReport.overallHealthScore}`
                        : `Confirmed resolved ${itemAudits.filter((a) => a.outcome === 'resolved').length}/${itemAudits.length} · Remaining: ${afterCount}${historicalExcludedCount > 0 ? ` (${historicalExcludedCount} historical excluded)` : ''} · Score ${session.beforeScore}→${verifiedReport.overallHealthScore}`),
                  type:
                    !verifyProbeSummary.anyProbeFailed &&
                    afterCount === 0 &&
                    itemAudits.every((a) => a.outcome === 'resolved')
                      ? 'success'
                      : 'warning',
                  timestamp: verifiedReport.timestamp
                }
          );
        } else {
          setPhase('idle');
          patchPostRebootCollection({
            stage: 'error',
            errorMessage: isKo
              ? '재부팅 후 오류 수집 스캔이 중단되었습니다.'
              : 'Post-reboot error collection scan was cancelled.'
          });
        }
      } else {
        const completedSession: RebootResumeSession = {
          ...session,
          status: 'completed',
          completedAt: new Date().toISOString(),
          resumedAppliedCount,
          resumedFailedCount
        };
        setActiveResumeSession(completedSession);
        await persistResumeSessionToDisk(completedSession);
        patchPostRebootCollection({
          stage: 'completed',
          scanPercent: 100,
          resumedAppliedCount,
          resumedFailedCount,
          resolvedCount: session.appliedBeforeRebootCount + resumedAppliedCount,
          afterCount: 0,
          afterScore: session.beforeScore
        });
        setPhase('idle');
      }
    };

    void runPostRebootContinuation();
  }, [
    postRebootContinueRequest,
    isBootstrapReady,
    runtimeCtx.isLive,
    targetDrive,
    ignoredIssueIds,
    isKo,
    setTargetDrive,
    setPostRebootContinueRequest,
    setActiveResumeSession,
    patchPostRebootCollection,
    setStatusBanner
  ]);

  const handleRescanSingleDomain = async (domainId: ScanDomainId) => {
    if (!report || isBusy) return;
    setRescanningDomainId(domainId);
    try {
      const updatedDom = await scanWindowsDomain(
        domainId,
        report.scanDepth,
        resolvedPreviewKeysRef.current,
        report.targetDrive,
        skipHeavyChecks
      );
      const updatedSummaries = report.domainSummaries.map((d) =>
        d.domain === domainId ? updatedDom : d
      );
      const nextReport = buildFullScanReport(
        report.selectedDomains,
        updatedSummaries,
        report.telemetry,
        report.scanDepth,
        report.isLiveRuntime,
        report.durationMs + updatedDom.durationMs,
        Boolean(report.isWinPE),
        report.targetDrive,
        Boolean(report.isOfflineTarget ?? report.isWinPE)
      );
      const nextHistory = appendScanHistory(nextReport);
      const oldDomainIssueIds = new Set(
        (report.domainSummaries.find((d) => d.domain === domainId)?.issues || []).map((i) => i.id)
      );
      const syncedUpdatedDom = nextReport.domainSummaries.find((d) => d.domain === domainId) || updatedDom;
      const nextValidIds = new Set(nextReport.issues.map((i) => i.id));
      const nextNewDomainSafeIds = syncedUpdatedDom.issues
        .filter((i) => i.safeToBatch && !i.policyLocked && !ignoredIssueIds.includes(i.id) && !oldDomainIssueIds.has(i.id))
        .map((i) => i.id);

      setSelectedIssueIds((prev) => {
        const retained = prev.filter((id) => nextValidIds.has(id) && !oldDomainIssueIds.has(id));
        const merged = new Set([...retained, ...nextNewDomainSafeIds]);
        return Array.from(merged);
      });
      setIssueStates((prev) => {
        const next = { ...prev };
        oldDomainIssueIds.forEach((id) => {
          delete next[id];
        });
        return next;
      });
      setFailedReasons((prev) => {
        const next = { ...prev };
        oldDomainIssueIds.forEach((id) => {
          delete next[id];
        });
        return next;
      });

      setReport(nextReport);
      setScanHistory(nextHistory);

      const domMeta = SCAN_DOMAINS_META.find((m) => m.id === domainId);
      const domProbeSummary = summarizeProbeFailures([updatedDom]);
      setStatusBanner(
        domProbeSummary.allProbesFailed
          ? {
              id: `autoscan-dom-${domainId}-${Date.now()}`,
              title: isKo ? '개별 영역 프로브 실행 실패' : 'Domain Probe Execution Failed',
              message: isKo
                ? `${domMeta?.titleKo || domainId}: ${domProbeSummary.firstErrorKo}`
                : `${domMeta?.titleEn || domainId}: ${domProbeSummary.firstErrorEn}`,
              type: 'error',
              timestamp: nextReport.timestamp
            }
          : {
              id: `autoscan-dom-${domainId}-${Date.now()}`,
              title: isKo ? '개별 영역 재스캔 완료' : 'Domain Re-Scan Complete',
              message: isKo
                ? `${domMeta?.titleKo || domainId}: ${updatedDom.healthyCount}/${updatedDom.totalChecks} 통과 (건강도 ${updatedDom.healthPercent}%)`
                : `${domMeta?.titleEn || domainId}: ${updatedDom.healthyCount}/${updatedDom.totalChecks} passed (${updatedDom.healthPercent}%)`,
              type: updatedDom.issues.length === 0 && !domProbeSummary.anyProbeFailed ? 'success' : 'warning',
              timestamp: nextReport.timestamp
            }
      );
    } finally {
      setRescanningDomainId(null);
    }
  };

  const handleCancelScan = () => {
    cancelRequestedRef.current = true;
  };

  const importInputRef = useRef<HTMLInputElement>(null);

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parsePortableReportBundle(text);
      if (!parsed.ok) {
        const err = parsed as { errorKo: string; errorEn: string };
        setStatusBanner({
          id: `autoscan-import-err-${Date.now()}`,
          title: isKo ? '진단 리포트 불러오기 실패' : 'Report Import Failed',
          message: isKo ? err.errorKo : err.errorEn,
          type: 'error',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });
        return;
      }
      const importedLabel = `${isKo ? '불러온 리포트' : 'Imported'}: ${file.name}`;
      const baselineEntry = reportToBaselineEntry(parsed.report, importedLabel);
      const currentLive =
        importedBundleState?.mode === 'view' ? savedLiveReport : report;

      if (currentLive) {
        const diffPreview = computeScanComparisonDiff(currentLive, baselineEntry);
        setSavedLiveReport(currentLive);
        setReport(currentLive);
        setImportedBundleState({
          fileName: file.name,
          report: parsed.report,
          baselineEntry,
          mode: 'compare',
          ...(parsed.policyOverrides ? { policyOverrides: parsed.policyOverrides } : {})
        });
        setComparisonBaselineId(baselineEntry.id);
        setShowResolvedDiff(false);
        setPhase('diagnosed');
        setResultsViewTab('summary');
        const scoreDeltaText = diffPreview
          ? diffPreview.scoreDelta >= 0
            ? `+${diffPreview.scoreDelta}`
            : `${diffPreview.scoreDelta}`
          : '0';
        setStatusBanner({
          id: `autoscan-import-cmp-${Date.now()}`,
          title: isKo ? '불러온 리포트와 현재 상태 자동 비교 완료' : 'Imported Report Compared',
          message: isKo
            ? `${file.name} (${parsed.report.overallHealthScore}/100) 대비 현재 건강도 변화 ${scoreDeltaText}점 · 해소 ${diffPreview?.resolvedIssues.length ?? 0}건 · 신규 ${diffPreview?.newIssueIds.length ?? 0}건`
            : `Compared against ${file.name} (${parsed.report.overallHealthScore}/100): score ${scoreDeltaText}, ${diffPreview?.resolvedIssues.length ?? 0} resolved, ${diffPreview?.newIssueIds.length ?? 0} new.`,
          type: 'success',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });
      } else {
        setSavedLiveReport(null);
        setImportedBundleState({
          fileName: file.name,
          report: parsed.report,
          baselineEntry,
          mode: 'view',
          ...(parsed.policyOverrides ? { policyOverrides: parsed.policyOverrides } : {})
        });
        setReport(parsed.report);
        setPhase('diagnosed');
        setResultsViewTab('summary');
        setIssueStates({});
        setFailedReasons({});
        setUnlockedPolicyIssueIds([]);
        setSelectedIssueIds(parsed.report.issues.filter((i) => i.safeToBatch && !i.policyLocked).map((i) => i.id));
        setStatusBanner({
          id: `autoscan-import-ok-${Date.now()}`,
          title: isKo ? '진단 리포트 불러오기 완료' : 'Report Imported',
          message: isKo
            ? `${file.name} (${parsed.report.totalChecks}개 점검 · 건강도 ${parsed.report.overallHealthScore}/100)을 요약 뷰에 열었습니다.`
            : `Loaded ${file.name} (${parsed.report.totalChecks} checks · score ${parsed.report.overallHealthScore}/100).`,
          type: 'success',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });
      }
    } catch {
      setStatusBanner({
        id: `autoscan-import-ex-${Date.now()}`,
        title: isKo ? '파일 읽기 오류' : 'File Read Error',
        message: isKo
          ? '선택한 JSON 파일을 읽을 수 없습니다.'
          : 'Could not read the selected JSON file.',
        type: 'error',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
    }
  };

  const toggleIssueSelection = (issueId: string) => {
    if (phase === 'applying' || phase === 'verifying') return;
    const target = report?.issues.find((i) => i.id === issueId);
    if (target?.policyLocked && !unlockedPolicyIssueIds.includes(issueId)) return;
    setSelectedIssueIds((prev) =>
      prev.includes(issueId) ? prev.filter((id) => id !== issueId) : [...prev, issueId]
    );
  };

  const activePolicyOverrides = useMemo(() => {
    const importedList = importedBundleState?.policyOverrides ?? [];
    if (!report) return [];
    const issueIds = new Set(report.issues.map((i) => i.id));
    const localMatching = policyOverrides.filter(
      (ov) => issueIds.has(ov.issueId) && (!ov.reportId || ov.reportId === report.id)
    );
    const importedMatching = importedList.filter(
      (ov) => issueIds.has(ov.issueId) && (!ov.reportId || ov.reportId === report.id)
    );
    const merged = [...localMatching, ...importedMatching];
    const seen = new Set<string>();
    return merged.filter((ov) => {
      const key = `${ov.issueId}|${ov.unlockedAt}|${ov.action}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [policyOverrides, importedBundleState, report]);

  const handleUnlockPolicyIssue = (issueId: string, reasonNote?: string) => {
    if (phase === 'applying' || phase === 'verifying') return;
    setUnlockedPolicyIssueIds((prev) => (prev.includes(issueId) ? prev : [...prev, issueId]));
    const target = report?.issues.find((i) => i.id === issueId);
    if (target) {
      recordPolicyLockOverride({
        issueId: target.id,
        titleKo: target.titleKo,
        titleEn: target.titleEn,
        reportId: report?.id,
        action: 'unlocked',
        policyReasonKo: target.policyLockReasonKo,
        policyReasonEn: target.policyLockReasonEn,
        ...(reasonNote ? { reasonNote } : {})
      });
      setPolicyOverrides(listPolicyLockOverrides());
    }
  };

  const handleRelockPolicyIssue = (issueId: string) => {
    if (phase === 'applying' || phase === 'verifying') return;
    setUnlockedPolicyIssueIds((prev) => prev.filter((id) => id !== issueId));
    setSelectedIssueIds((prev) => prev.filter((id) => id !== issueId));
    const target = report?.issues.find((i) => i.id === issueId);
    if (target) {
      recordPolicyLockOverride({
        issueId: target.id,
        titleKo: target.titleKo,
        titleEn: target.titleEn,
        reportId: report?.id,
        action: 'relocked',
        policyReasonKo: target.policyLockReasonKo,
        policyReasonEn: target.policyLockReasonEn
      });
      setPolicyOverrides(listPolicyLockOverrides());
    }
  };

  const activeReportIssues = report
    ? report.issues.filter((i) => !ignoredIssueIds.includes(i.id))
    : [];

  const ignoredReportIssues = report
    ? report.issues.filter((i) => ignoredIssueIds.includes(i.id))
    : [];

  const reportProbeSummary = report ? summarizeProbeFailures(report) : null;

  const selectAllIssues = () => {
    setSelectedIssueIds(activeReportIssues.filter((i) => !i.policyLocked).map((i) => i.id));
  };

  const selectSafeIssues = () => {
    setSelectedIssueIds(activeReportIssues.filter((i) => i.safeToBatch && !i.policyLocked).map((i) => i.id));
  };

  const clearIssueSelection = () => {
    setSelectedIssueIds([]);
  };

  const getFailureGuidanceReason = (
    ctxOrWinpe?: boolean | Partial<RuntimeScanContext>
  ): string => {
    const isWinpeFlag = typeof ctxOrWinpe === 'boolean' ? ctxOrWinpe : Boolean(ctxOrWinpe?.isWinPE);
    const isOfflineFlag =
      typeof ctxOrWinpe === 'boolean'
        ? ctxOrWinpe
        : Boolean(ctxOrWinpe?.isOfflineTarget ?? ctxOrWinpe?.isWinPE);
    const drvLabel = typeof ctxOrWinpe === 'object' && ctxOrWinpe?.targetDrive ? ctxOrWinpe.targetDrive : runtimeCtx.targetDrive;

    if (isLiveWindowsRuntime() && isAdmin === false) {
      return isKo
        ? '관리자 권한이 없거나 UAC 승인이 취소되었습니다. 프로그램을 관리자 권한으로 재실행한 뒤 다시 적용하거나, 아래 명령어를 관리자 PowerShell에 붙여넣어 실행하세요.'
        : 'Requires Administrator elevation or UAC prompt was declined. Re-launch as Administrator or copy the script below into an elevated PowerShell.';
    }
    if (isWinpeFlag) {
      return isKo
        ? `WinPE 오프라인 환경에서는 파일·DISM·SFC 및 하이브 마운트 복구(enableMinidump·fixWUPolicies·fixDefender·fixWindowsUpdate·repairServices)가 ${drvLabel} 대상으로 적용되며, 실행 중 서비스 제어·스토어 앱 명령은 제한됩니다.`
        : `In WinPE offline mode, file/DISM/SFC and hive-mount repairs target ${drvLabel}; live running service/Store fixes require booting into ${drvLabel}.`;
    }
    if (isOfflineFlag) {
      return isKo
        ? `멀티 부팅 오프라인 대상(${drvLabel})에서는 파일·DISM·SFC 및 오프라인 레지스트리 하이브 마운트 복구만 가능하며, 실행 중 Windows 서비스·정책 변경은 현재 부팅 OS 보호를 위해 차단됩니다.`
        : `On offline Multi-Boot target ${drvLabel}, file/DISM/SFC and offline registry hive repairs are available while live host-only fixes remain blocked.`;
    }
    return isKo
      ? '관련 시스템 서비스/파일이 사용 중이거나 보안 정책·백신에 의해 차단되었을 수 있습니다. 안전 모드에서 재시도하거나 아래 가이드·수동 명령을 이용하세요.'
      : 'A service or file may be locked by an active process or policy/AV. Try Safe Mode, or use the matched manual guide or PowerShell snippet below.';
  };

  const handleCopyCommand = async (keyId: string, cmdText: string) => {
    if (!cmdText) return;
    const ok = await copyTextWithFallback(cmdText);
    if (ok) {
      setCopiedCmdKey(keyId);
      setTimeout(() => setCopiedCmdKey((curr) => (curr === keyId ? null : curr)), 2000);
    }
  };

  const runRegistryBackupIfRequested = async (issues: ScanIssue[], shouldBackup: boolean) => {
    if (!shouldBackup || !isLiveWindowsRuntime() || activeSpecCtx.isOfflineTarget) return;
    const keySet = new Set<string>();
    const regKeys: string[] = [];
    for (const iss of issues) {
      const spec = getContextualFixCommandSpec(iss.recommendedFixKey, activeSpecCtx);
      if (!spec?.cmd || !spec.offlineSupported) continue;
      for (const k of extractRegistryKeysFromCommand(spec.cmd)) {
        const upper = k.toUpperCase();
        if (!keySet.has(upper)) {
          keySet.add(upper);
          regKeys.push(k);
        }
      }
    }
    if (regKeys.length === 0) return;

    setStatusBanner({
      id: `autoscan-regbak-${Date.now()}`,
      title: isKo ? '변경 대상 레지스트리 자동 백업 중' : 'Backing Up Registry Keys',
      message: isKo
        ? `${regKeys.length}개 레지스트리 키를 ${PathManager.getConfig().registry} 경로에 .reg로 백업하고 있습니다...`
        : `Exporting ${regKeys.length} registry key(s) to ${PathManager.getConfig().registry}...`,
      type: 'running',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });

    await systemApi.runPowerShell(
      buildRegistryBackupScript(regKeys, PathManager.getConfig().registry),
      'AutoScan:RegBackup'
    );
  };

  const executeSingleIssueDirect = async (issue: ScanIssue, shouldBackupRegistry = false) => {
    if (isBusy || isExecuting) return;

    setIssueStates((prev) => ({ ...prev, [issue.id]: 'applying' }));
    setFailedReasons((prev) => {
      const next = { ...prev };
      delete next[issue.id];
      return next;
    });

    if (shouldBackupRegistry) {
      try {
        await runRegistryBackupIfRequested([issue], true);
        await capturePreBatchRollbackSnapshot({
          label: isKo ? `단독 복구 전 백업: ${issue.titleKo}` : `Pre-Fix Snapshot: ${issue.titleEn}`,
          issues: [issue],
          ctx: activeSpecCtx
        });
        setRollbackSnapshots(listRollbackSnapshots());
      } catch {
        // Proceed without blocking repair if snapshot capture fails
      }
    }
    const ok = await onExecuteFixRef.current(issue.recommendedFixKey, {
      skipAutoRebootPrompt: true,
      sourceOverride: 'auto_scan'
    });
    if (ok) {
      resolvedPreviewKeysRef.current.add(issue.recommendedFixKey);
      await recordFixAppliedBaselineAndPersist(issue.recommendedFixKey, [issue.domain]);
      await recordIssueStateAfterFixAndPersist(issue, {
        targetDrive: report?.targetDrive || targetDrive,
        isOfflineTarget: Boolean(report?.isOfflineTarget)
      });
      setBaselineState(readRemediationBaseline());
    } else {
      setFailedReasons((prev) => ({
        ...prev,
        [issue.id]: getFailureGuidanceReason(activeSpecCtx)
      }));
    }
    setIssueStates((prev) => ({ ...prev, [issue.id]: ok ? 'applied' : 'failed' }));

    const requiresReboot = ok && isIssueRebootRequired(issue);
    if (requiresReboot) {
      const session = createRebootResumeSession({
        source: 'auto_scan',
        featureTab: 'auto_scan',
        targetDrive: report?.targetDrive || targetDrive,
        scanDepth: report?.scanDepth || scanDepth,
        selectedDomains: report?.selectedDomains || selectedDomains,
        beforeCount: activeReportIssues.length,
        beforeScore: report?.overallHealthScore ?? 100,
        appliedBeforeRebootCount: 1,
        failedBeforeRebootCount: 0,
        completedFixes: [
          {
            fixKey: issue.recommendedFixKey,
            titleKo: issue.titleKo,
            titleEn: issue.titleEn,
            succeeded: true,
            needsReboot: true,
            finishedAt: new Date().toISOString()
          }
        ],
        beforeIssues: [serializeScanIssue(issue)],
        remainingIssues: [],
        shouldVerifyRescan: true
      });
      await persistResumeSessionToDisk(session);
      setPendingRebootNotice(session);
      onRebootRequiredRef.current?.();
      setStatusBanner({
        id: `autoscan-single-reboot-${Date.now()}`,
        fixKey: issue.recommendedFixKey,
        title: isKo ? issue.titleKo : issue.titleEn,
        message: isKo
          ? '작업이 적용되었습니다. 변경 사항 반영과 자동 재검증을 위해 시스템 재부팅이 필요합니다.'
          : 'Fix applied. System reboot is required to finalize changes and verify.',
        type: 'warning',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        needsReboot: true
      });
      openModal('REBOOT_GUIDANCE', { session });
    }
  };

  const applySingleIssue = async (issue: ScanIssue) => {
    if (isBusy || isExecuting) return;
    if (!issue.safeToBatch || isIssueRebootRequired(issue)) {
      setPreviewCommandModal({
        mode: 'single',
        issues: [issue],
        autoBackupRegistry: true
      });
      return;
    }
    await executeSingleIssueDirect(issue, false);
  };

  const executeBatchAndVerify = async (issuesToApply: ScanIssue[], shouldBackupRegistry = false) => {
    if (!report || issuesToApply.length === 0 || isBusy) {
      return;
    }

    const { runnableIssues, blockedLoopIssues } = partitionBatchIssuesForLoopGuard(issuesToApply, readRemediationBaseline());
    if (blockedLoopIssues.length > 0) {
      setUiMode('expert'); setScanDepth('deep'); setResultsViewTab('details'); setAuditAbnormalOnly(true);
      setStatusBanner({ id: `autoscan-loop-guard-${Date.now()}`, title: isKo ? '무한 루프 방지 · 고급 진단 분석 모드 전환' : 'Loop Guard · Switched to Advanced Analysis', message: isKo ? `재부팅 후 재발한 동일 복구 ${blockedLoopIssues.length}건을 차단했습니다. 미시도 대안 복구 또는 상세 로그를 확인하세요.` : `Blocked ${blockedLoopIssues.length} repeated post-reboot fix(es). Inspect logs or run an untried alternative.`, type: 'warning', timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) });
      if (runnableIssues.length === 0) return;
    }
    // Order fixes deterministically: non-reboot -> reboot regular -> lock-clearing -> DISM -> SFC -> masterRepair
    const blockedLoopSet = new Set(blockedLoopIssues.map((i) => `${i.id}::${i.recommendedFixKey}`));
    const orderedIssues = orderBatchIssuesForRemediation(issuesToApply).filter((i) => !blockedLoopSet.has(`${i.id}::${i.recommendedFixKey}`));

    const beforeCount = activeReportIssues.length;
    const beforeScore = report.overallHealthScore;
    setPhase('applying');
    setVerifySummary(null);

    const initialStates: Record<string, IssueApplyState> = {};
    orderedIssues.forEach((i) => {
      initialStates[i.id] = 'pending';
    });
    setIssueStates(initialStates);

    try {
      await runRegistryBackupIfRequested(orderedIssues, shouldBackupRegistry);
      await capturePreBatchRollbackSnapshot({
        label: isKo
          ? `일괄 복구 사전 스냅샷 (${orderedIssues.length}건 · ${report.timestamp})`
          : `Pre-Batch Rollback Snapshot (${orderedIssues.length} fixes · ${report.timestamp})`,
        issues: orderedIssues,
        ctx: activeSpecCtx
      });
      setRollbackSnapshots(listRollbackSnapshots());
    } catch {
      // Do not leave applying phase stuck if pre-batch backup encounters an error
    }

    if (createRestoreBeforeApply && onCreateRestorePoint && !report.isOfflineTarget && !report.isWinPE) {
      setRestorePointState('creating');
      setStatusBanner({
        id: `autoscan-rp-${Date.now()}`,
        title: isKo ? '사전 시스템 복원 지점 생성 중' : 'Creating System Restore Point',
        message: isKo
          ? '해결 방법을 적용하기 전에 안전 복원 지점을 만들고 있습니다...'
          : 'Creating safety restore point before applying fixes...',
        type: 'running',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
      const rpOk = await onCreateRestorePoint(false);
      setRestorePointState(rpOk ? 'created' : 'failed');
    } else {
      setRestorePointState('skipped');
    }

    let appliedCount = 0;
    let failedCount = 0;
    const completedFixes: CompletedRebootFixItem[] = [];
    let pausedRemainingIssues: ScanIssue[] = [];

    for (let idx = 0; idx < orderedIssues.length; idx++) {
      const issue = orderedIssues[idx];
      const issueNeedsReboot = issue.needsReboot || doesFixRequireReboot(issue.recommendedFixKey);
      setApplyProgress({
        currentIndex: idx + 1,
        totalCount: orderedIssues.length,
        currentTitle: isKo ? issue.titleKo : issue.titleEn
      });
      setIssueStates((prev) => ({ ...prev, [issue.id]: 'applying' }));

      const ok = await onExecuteFixRef.current(issue.recommendedFixKey, {
        skipAutoRebootPrompt: true,
        sourceOverride: 'auto_scan'
      });

      completedFixes.push({
        fixKey: issue.recommendedFixKey,
        titleKo: issue.titleKo,
        titleEn: issue.titleEn,
        succeeded: ok,
        needsReboot: issueNeedsReboot,
        finishedAt: new Date().toISOString()
      });

      if (ok) {
        appliedCount++;
        resolvedPreviewKeysRef.current.add(issue.recommendedFixKey);
        await recordFixAppliedBaselineAndPersist(issue.recommendedFixKey, [issue.domain]);
        await recordIssueStateAfterFixAndPersist(issue, {
          targetDrive: report.targetDrive || targetDrive,
          isOfflineTarget: Boolean(report.isOfflineTarget)
        });
        setIssueStates((prev) => ({ ...prev, [issue.id]: 'applied' }));

        // If a pending-lock clearer just finished and DISM/SFC remains queued,
        // checkpoint here so Windows clears boot locks cleanly before continuing after reboot.
        const remainingTail = orderedIssues.slice(idx + 1);
        if (shouldCheckpointBeforeServicing(issue.recommendedFixKey, remainingTail)) {
          pausedRemainingIssues = remainingTail;
          break;
        }
      } else {
        failedCount++;
        setIssueStates((prev) => ({ ...prev, [issue.id]: 'failed' }));
        setFailedReasons((prev) => ({
          ...prev,
          [issue.id]: getFailureGuidanceReason({
            isWinPE: report.isWinPE,
            isOfflineTarget: report.isOfflineTarget,
            targetDrive: report.targetDrive
          })
        }));
      }
    }

    setApplyProgress(null);
    setBaselineState(readRemediationBaseline());

    const hasAppliedRebootFix = completedFixes.some((f) => f.succeeded && f.needsReboot);
    if (hasAppliedRebootFix || pausedRemainingIssues.length > 0) {
      const session = createRebootResumeSession({
        source: 'auto_scan',
        featureTab: 'auto_scan',
        targetDrive: report.targetDrive || targetDrive,
        scanDepth: report.scanDepth,
        selectedDomains: report.selectedDomains,
        beforeCount,
        beforeScore,
        appliedBeforeRebootCount: appliedCount,
        failedBeforeRebootCount: failedCount,
        completedFixes,
        beforeIssues: orderedIssues.map(serializeScanIssue),
        remainingIssues: pausedRemainingIssues.map(serializeScanIssue),
        shouldVerifyRescan: true,
        rebootCycleCount: Object.keys(readRemediationBaseline().postRebootRecurrences || {}).length > 0 ? 2 : 1
      });
      await persistResumeSessionToDisk(session);
      setPendingRebootNotice(session);
      onRebootRequiredRef.current?.();
      setPhase('diagnosed');
      setStatusBanner({
        id: `autoscan-reboot-needed-${Date.now()}`,
        title: isKo ? '재부팅 후 이어서 작업 및 검증 필요' : 'Reboot Required Before Verification',
        message: pausedRemainingIssues.length > 0
          ? (isKo
              ? `${appliedCount}건 적용 후 대기 중인 ${pausedRemainingIssues.length}건과 검증 스캔을 재부팅 후 자동으로 이어서 실행합니다.`
              : `Applied ${appliedCount} fix(es). ${pausedRemainingIssues.length} queued fix(es) and verification will auto-resume after reboot.`)
          : (isKo
              ? `${appliedCount}건 적용 완료 · 변경 반영을 위해 재부팅 후 자동 재검증을 실행합니다.`
              : `Applied ${appliedCount} fix(es) · Reboot to finalize changes and auto-verify.`),
        type: 'warning',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        needsReboot: true
      });
      openModal('REBOOT_GUIDANCE', { session });
      return;
    }

    if (appliedCount === 0 && failedCount > 0) {
      setPhase('diagnosed');
      setStatusBanner({
        id: `autoscan-all-failed-${Date.now()}`,
        title: isKo ? '일괄 복구 실행 실패' : 'Batch Remediation Failed',
        message: isKo
          ? `선택한 ${failedCount}개 항목을 적용하지 못했습니다. 각 항목 아래의 실패 원인 안내(권한·오프라인 대상·수동 PowerShell 명령)를 확인하세요.`
          : `All ${failedCount} selected fix(es) failed to apply. Check the guidance and manual PowerShell scripts under each item.`,
        type: 'error',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
      return;
    }

    setScanningDomainsOrder([...report.selectedDomains]);
    setScanProgress({
      percent: 0,
      currentDomain: report.selectedDomains[0] || null,
      activeDomains: [],
      domainStates: Object.fromEntries(report.selectedDomains.map((d) => [d, 'pending'])),
      completedCount: 0,
      totalCount: report.selectedDomains.length
    });
    setPhase('verifying');
    setStreamingDomains([]);
    setStatusBanner({
      id: `autoscan-verify-${Date.now()}`,
      title: isKo ? '해결 후 자동 재검증 준비 및 스캔 중' : 'Settling & Running Verification Rescan',
      message: isKo
        ? `${appliedCount}건 적용 완료 · 서비스·레지스트리 변경 반영(2초) 후 문제가 정상 해소되었는지 다시 점검합니다...`
        : `${appliedCount} fix(es) applied · Waiting 2s for service/registry flush before verifying resolution...`,
      type: 'running',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });

    await new Promise((resolve) => setTimeout(resolve, 2000));
    if (!isMountedRef.current) return;

    const verifiedReport = await runWindowsAutoScan(
      report.selectedDomains,
      (prog) => setScanProgress(prog),
      undefined,
      resolvedPreviewKeysRef.current,
      report.scanDepth,
      (_domRes, partial) => setStreamingDomains(partial),
      report.targetDrive,
      skipHeavyChecks
    );

    if (verifiedReport) {
      const afterActiveIssues = verifiedReport.issues.filter((i) => !ignoredIssueIds.includes(i.id));
      const afterCount = afterActiveIssues.length;
      const resolvedCount = Math.max(0, beforeCount - afterCount);
      const historicalExcludedCount = verifiedReport.historicalExcludedCount || 0;
      const baselineReconciledCount = verifiedReport.baselineReconciledCount || 0;
      const itemAudits = buildVerificationAudit(orderedIssues, completedFixes, verifiedReport, {
        isPostReboot: false,
        isRebootFix: doesFixRequireReboot
      });

      const nextHistory = appendScanHistory(verifiedReport);
      setReport(verifiedReport);
      setScanHistory(nextHistory);
      const prevBaseline = nextHistory.find((h) => h.id !== verifiedReport.id) || null;
      if (prevBaseline) {
        setComparisonBaselineId(prevBaseline.id);
      }
      setSelectedIssueIds(afterActiveIssues.filter((i) => i.safeToBatch && !i.policyLocked).map((i) => i.id));
      setVerifySummary({
        beforeCount,
        afterCount,
        beforeScore,
        afterScore: verifiedReport.overallHealthScore,
        appliedCount,
        failedCount,
        resolvedCount,
        historicalExcludedCount,
        baselineReconciledCount,
        baselineCutoffIso: verifiedReport.baselineCutoffIso,
        isPostReboot: false,
        itemAudits
      });
      setPhase('verified');

      const batchProbeSummary = summarizeProbeFailures(verifiedReport);
      setStatusBanner(
        batchProbeSummary.allProbesFailed
          ? {
              id: `autoscan-verified-${Date.now()}`,
              title: isKo ? '자동 해결 후 재검증 프로브 실패' : 'Verification Probes Failed',
              message: isKo
                ? `재검증 스캔 프로브 실행 실패 (${batchProbeSummary.firstErrorKo}) · 대상 드라이브와 권한을 확인하세요.`
                : `Verification scan probes failed (${batchProbeSummary.firstErrorEn}) — check target drive and privileges.`,
              type: 'error',
              timestamp: verifiedReport.timestamp
            }
          : {
              id: `autoscan-verified-${Date.now()}`,
              title: isKo ? '자동 해결 및 재검증 완료' : 'Auto-Fix & Verification Complete',
              message: isKo
                ? `해결 전 ${beforeCount}건 → 재스캔 후 ${afterCount}건 (${resolvedCount}건 해소${historicalExcludedCount > 0 ? ` · 이전 이벤트 ${historicalExcludedCount}건 제외` : ''} · 건강도 ${beforeScore}→${verifiedReport.overallHealthScore})`
                : `Before: ${beforeCount} → After: ${afterCount} (${resolvedCount} resolved${historicalExcludedCount > 0 ? ` · ${historicalExcludedCount} historical excluded` : ''} · Score ${beforeScore}→${verifiedReport.overallHealthScore})`,
              type: afterCount === 0 && !batchProbeSummary.anyProbeFailed ? 'success' : 'warning',
              timestamp: verifiedReport.timestamp
            }
      );
    } else {
      setPhase('diagnosed');
    }
  };

  const handleApplyAndVerify = async (issuesToApply: ScanIssue[]) => {
    if (!report || issuesToApply.length === 0 || isBusy) {
      return;
    }
    if (issuesToApply.some((i) => !i.safeToBatch || isIssueRebootRequired(i))) {
      setPreviewCommandModal({
        mode: 'batch',
        issues: issuesToApply,
        autoBackupRegistry: true
      });
      return;
    }
    await executeBatchAndVerify(issuesToApply, false);
  };

  const surfaceBg = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/80 border-white/10 text-slate-100';

  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  const selectedIssues = activeReportIssues.filter((i) => selectedIssueIds.includes(i.id));

  const visiblePool = showIgnored ? ignoredReportIssues : activeReportIssues;
  const filteredIssues = visiblePool.filter((i) => {
    if (severityFilter !== 'all' && i.severity !== severityFilter) return false;
    if (domainFilter !== 'all' && i.domain !== domainFilter) return false;
    if (issueSearch.trim()) {
      const q = issueSearch.toLowerCase().trim();
      const fixTitle = helpMap[i.recommendedFixKey]?.title || '';
      const haystack = `${i.titleKo} ${i.titleEn} ${i.evidenceKo} ${i.evidenceEn} ${i.impactKo} ${i.recommendedFixKey} ${fixTitle}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const baselineCandidates = useMemo(() => {
    if (!report) return [];
    const historyList = scanHistory.filter((h) => h.id !== report.id);
    if (
      importedBundleState &&
      importedBundleState.mode === 'compare' &&
      importedBundleState.baselineEntry.id !== report.id
    ) {
      return [importedBundleState.baselineEntry, ...historyList];
    }
    return historyList;
  }, [report, scanHistory, importedBundleState]);

  const activeBaselineEntry = useMemo(() => {
    if (!report || baselineCandidates.length === 0) return null;
    return (
      baselineCandidates.find((h) => h.id === comparisonBaselineId) ||
      baselineCandidates[0] ||
      null
    );
  }, [report, baselineCandidates, comparisonBaselineId]);

  const activeComparisonDiff = useMemo(
    () => (report ? computeScanComparisonDiff(report, activeBaselineEntry) : null),
    [report, activeBaselineEntry]
  );

  const issueClusterTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!report) return map;
    for (const cl of report.rootCauseClusters) {
      for (const id of cl.issueIds) {
        map.set(id, isKo ? cl.titleKo : cl.titleEn);
      }
    }
    return map;
  }, [report, isKo]);

  const previousHistoryEntry = scanHistory.length > 1 ? scanHistory[1] : null;
  const issueDeltaFromPrevious =
    report && previousHistoryEntry ? report.issues.length - previousHistoryEntry.issueCount : null;

  const bsodLookupResults = useMemo(
    () => lookupBsodStopCodes(bsodLookupQuery),
    [bsodLookupQuery]
  );
  const bsodCatalogCount = useMemo(() => Object.keys(BSOD_STOP_CODE_CATALOG).length, []);

  const totalEstimatedSec = selectedIssues.reduce((acc, i) => acc + (i.estimatedSec || 5), 0);

  const {
    copiedSummary,
    isSendingServer,
    exportMarkdown: handleExportMarkdown,
    exportJson: handleExportJson,
    exportHtml: handleExportHtml,
    exportCsv,
    saveEasySummary: handleSaveEasySummary,
    sendReportToServer: handleSendReportToServer,
    printReport: handlePrintReport,
    copySummary: handleCopySummary
  } = useDiagnosticReportActions({
    report,
    isKo,
    activeReportIssues,
    issueStates,
    activeComparisonDiff,
    activePolicyOverrides,
    setStatusBanner,
    setShowServerModal
  });
  const handleExportCsv = () => exportCsv(formatDiagnosticReportCsv);

  const recurrenceEntries = useMemo(() => listPostRebootRecurrences(baselineState), [baselineState]);
  const currentOsSummary = report
    ? [report.telemetry.osCaption, report.telemetry.osBuild ? `Build ${report.telemetry.osBuild}` : '']
        .filter(Boolean)
        .join(' · ')
    : undefined;

  const handleUnlockRecurrenceEntry = async (issueId: string) => {
    const updated = await clearPostRebootRecurrenceEntryAndPersist(issueId);
    setBaselineState(updated);
    const matched = activeReportIssues.find((i) => i.id === issueId);
    if (matched && (!matched.policyLocked || unlockedPolicyIssueIds.includes(issueId))) {
      setSelectedIssueIds((prev) => (prev.includes(issueId) ? prev : [...prev, issueId]));
    }
    setStatusBanner({
      id: `autoscan-recurrence-unlock-${Date.now()}`,
      title: isKo ? '재부팅 루프 차단 해제됨' : 'Recurrence Loop Guard Unlocked',
      message: isKo
        ? `${matched ? matched.titleKo : issueId} 항목의 재실행 잠금을 해제했습니다.`
        : `Cleared post-reboot loop guard for ${matched ? matched.titleEn : issueId}.`,
      type: 'info',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  };

  const handleClearAllRecurrences = async () => {
    const updated = await clearAllPostRebootRecurrencesAndPersist();
    setBaselineState(updated);
    setStatusBanner({
      id: `autoscan-recurrence-unlock-all-${Date.now()}`,
      title: isKo ? '전체 재발 루프 차단 해제됨' : 'All Recurrence Guards Unlocked',
      message: isKo
        ? '모든 재부팅 후 재발 차단 이력을 초기화했습니다.'
        : 'Cleared all post-reboot recurrence loop guard locks.',
      type: 'info',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  };

  const handleApplyAlternativeForRecurrence = async (altFixKey: string, issueId?: string) => {
    if (isBusy || isExecuting) return;
    const effectiveDrive = report?.targetDrive || targetDrive;
    const ok = await onExecuteFixRef.current(altFixKey, {
      skipAutoRebootPrompt: Boolean(issueId),
      sourceOverride: 'auto_scan'
    });
    if (issueId) {
      const updated = await recordAlternativeAttemptOnRecurrenceAndPersist(issueId, altFixKey);
      setBaselineState(updated);
      setVerifySummary((prev) =>
        prev
          ? {
              ...prev,
              itemAudits: prev.itemAudits.map((item) =>
                item.id === issueId
                  ? {
                      ...item,
                      triedFixKeys: Array.from(new Set([...(item.triedFixKeys || [item.fixKey]), altFixKey]))
                    }
                  : item
              )
            }
          : prev
      );
    }
    if (!ok) return;
    resolvedPreviewKeysRef.current.add(altFixKey);
    const matchedIssue = issueId ? activeReportIssues.find((i) => i.id === issueId) : undefined;
    const recEntry = issueId ? recurrenceEntries.find((r) => r.issueId === issueId) : undefined;
    const domains = matchedIssue ? [matchedIssue.domain] : recEntry ? [recEntry.domain] : undefined;
    await recordFixAppliedBaselineAndPersist(altFixKey, domains);
    if (matchedIssue) {
      await recordIssueStateAfterFixAndPersist(
        { ...matchedIssue, recommendedFixKey: altFixKey },
        { targetDrive: effectiveDrive, isOfflineTarget: Boolean(activeSpecCtx.isOfflineTarget) }
      );
    }
    setBaselineState(readRemediationBaseline());
    if (issueId && doesFixRequireReboot(altFixKey)) {
      const titles = getFixDisplayTitles(altFixKey);
      const beforeItem = matchedIssue
        ? serializeScanIssue({ ...matchedIssue, recommendedFixKey: altFixKey, needsReboot: true })
        : {
            id: issueId,
            domain: recEntry?.domain || getAffectedDomainsForFix(altFixKey)[0] || 'integrity_disk',
            severity: 'critical' as ScanSeverity,
            titleKo: recEntry?.titleKo || titles.titleKo,
            titleEn: recEntry?.titleEn || titles.titleEn,
            recommendedFixKey: altFixKey,
            needsReboot: true,
            safeToBatch: false,
            estimatedSec: 15
          };
      const session = createRebootResumeSession({
        source: 'auto_scan',
        featureTab: 'auto_scan',
        targetDrive: effectiveDrive,
        scanDepth: report?.scanDepth || scanDepth,
        selectedDomains: report?.selectedDomains || selectedDomains,
        beforeCount: activeReportIssues.length || 1,
        beforeScore: report?.overallHealthScore ?? 85,
        completedFixes: [{ fixKey: altFixKey, ...titles, succeeded: true, needsReboot: true, finishedAt: new Date().toISOString() }],
        beforeIssues: [beforeItem],
        remainingIssues: [],
        shouldVerifyRescan: true,
        autoLaunchEnabled: true
      });
      await persistResumeSessionToDisk(session);
      setPendingRebootNotice(session);
      onRebootRequiredRef.current?.();
      openModal('REBOOT_GUIDANCE', { session });
    }
  };

  return (
    <section
      aria-label={isKo ? '윈도우 자동 오류 스캔 및 해결' : 'Windows Auto-Scan and Fix'}
      className={`rounded-2xl border transition-colors ${surfaceBg}`}
    >
      <DiagnosticHeaderToolbar
        isLight={isLight}
        isKo={isKo}
        isExpertMode={isExpertMode}
        mutedText={mutedText}
        phase={phase}
        isBusy={isBusy}
        isExecuting={isExecuting}
        report={report}
        runtimeCtx={runtimeCtx}
        probeCounts={probeCounts}
        selectedDomainsCount={selectedDomains.length}
        scanDepth={scanDepth}
        scanHistoryCount={scanHistory.length}
        rollbackCount={rollbackSnapshots.length}
        overrideLogCount={policyOverrides.length + (importedBundleState?.policyOverrides?.length ?? 0)}
        showHistory={showHistory}
        showBsodLookup={showBsodLookup}
        showHiveAudit={showHiveAudit}
        showPolicyOverrideDrawer={showPolicyOverrideDrawer}
        copiedSummary={copiedSummary}
        importInputRef={importInputRef}
        onStartScan={() => void handleStartScan()}
        onCancelScan={handleCancelScan}
        onChangeDepth={(depth) => {
          setScanDepth(depth);
          setActiveProfileId('custom');
        }}
        onToggleHistory={() => setShowHistory((prev) => !prev)}
        onToggleBsodLookup={() => setShowBsodLookup((prev) => !prev)}
        onToggleHiveAudit={() => {
          if (!showHiveAudit && !hiveAuditReport) {
            void handleRunHiveAudit();
          } else {
            setShowHiveAudit((prev) => !prev);
          }
        }}
        onOpenRollbackDrawer={() => setShowRollbackDrawer(true)}
        onTogglePolicyOverrideDrawer={() => setShowPolicyOverrideDrawer((prev) => !prev)}
        onOpenWinpeBootDrawer={() => setShowWinpeBootDrawer(true)}
        onImportJsonFile={(e) => void handleImportJsonFile(e)}
        onSwitchToExpertMode={() => setUiMode('expert')}
        onCopySummary={handleCopySummary}
        onSaveEasySummary={handleSaveEasySummary}
        onPrintReport={handlePrintReport}
        onSendToServer={() => void handleSendReportToServer()}
        isSendingServer={isSendingServer}
        onExportMarkdown={handleExportMarkdown}
        onExportJson={handleExportJson}
        onExportHtml={handleExportHtml}
        onExportCsv={handleExportCsv}
      />

      <div className={`px-5 pb-5 pt-4 border-t space-y-5 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
        {(isExpertMode || runtimeCtx.isOfflineTarget || runtimeCtx.isWinPE) && (
        <DiagnosticPreFlightBar
          isLight={isLight}
          isKo={isKo}
          mutedText={mutedText}
          runtimeCtx={runtimeCtx}
          isAdmin={isAdmin}
          isBootstrapReady={isBootstrapReady}
          hasPowerShell={hasPowerShell}
          isBusy={isBusy}
          isExecuting={isExecuting}
          isRefreshingDrives={isRefreshingDrives}
          isAuditingHive={isAuditingHive}
          targetDrive={targetDrive}
          driveOptions={driveOptions}
          autoScanOnLaunch={autoScanOnLaunch}
          onSelectTargetDrive={setTargetDrive}
          onRefreshDrives={() => void handleRefreshDrives()}
          onRunHiveAudit={() => void handleRunHiveAudit()}
          onToggleAutoScanOnLaunch={(checked) => {
            setAutoScanOnLaunch(checked);
            setStatusBanner({
              id: `autoscan-opt-${Date.now()}`,
              title: checked
                ? isKo
                  ? '시작 시 자동 빠른 점검 활성화됨'
                  : 'Startup Auto-Scan Enabled'
                : isKo
                ? '시작 시 자동 빠른 점검 해제됨'
                : 'Startup Auto-Scan Disabled',
              message: checked
                ? isKo
                  ? '다음 앱 실행 시 환경 감지 직후 8개 영역 빠른 점검이 자동으로 시작됩니다.'
                  : 'Next app launch will automatically start an 8-domain Quick Scan after bootstrap.'
                : isKo
                ? '앱 실행 후 사용자가 직접 스캔을 시작할 때까지 대기합니다.'
                : 'App will wait for manual scan launch on startup.',
              type: 'info',
              timestamp: new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
              })
            });
          }}
        />
        )}

        {isExpertMode && (
        <DiagnosticPolicyOverrideDrawer
          isOpen={showPolicyOverrideDrawer}
          isLight={isLight}
          isKo={isKo}
          localOverrides={policyOverrides}
          importedOverrides={importedBundleState?.policyOverrides}
          importedFileName={importedBundleState?.fileName ?? null}
          onClearLocalOverrides={() => {
            clearPolicyLockOverrides();
            setPolicyOverrides([]);
          }}
          onClose={() => setShowPolicyOverrideDrawer(false)}
        />
        )}

        {/* One-Click Instant Launch Presets + Dynamic Estimated Duration */}
        <DiagnosticPresetsBar
          isLight={isLight}
          isKo={isKo}
          mutedText={mutedText}
          isBusy={isBusy}
          isExecuting={isExecuting}
          selectedDomainsCount={selectedDomains.length}
          scanDepth={scanDepth}
          durationEstimate={durationEstimate}
          onLaunchPreset={(params) => void handleStartScan(params)}
        />

        {/* Offline Windows Drive Selection & Registry Hive Mount Diagnostics Drawer */}
        {isExpertMode && showHiveAudit && (
          <OfflineHiveAuditDrawer
            isLight={isLight}
            isKo={isKo}
            isBusy={isBusy}
            isExecuting={isExecuting}
            isLive={runtimeCtx.isLive}
            isWinPE={runtimeCtx.isWinPE}
            targetDrive={targetDrive}
            bootDrive={bootDrive}
            driveOptions={driveOptions}
            isRefreshingDrives={isRefreshingDrives}
            onRefreshDrives={handleRefreshDrives}
            onSelectDrive={(drv) => {
              setTargetDrive(drv);
              clearHiveBackupFeedback();
            }}
            onProbeManualDrive={handleProbeManualDrive}
            hiveReport={hiveAuditReport}
            isAuditingHive={isAuditingHive}
            isBackingUpHives={isBackingUpHives}
            isRepairingAllHives={isRepairingAllHives}
            hiveBackupFeedback={hiveBackupFeedback}
            onRunHiveAudit={handleRunHiveAudit}
            onBackupHives={handleBackupHives}
            onRunHiveRepair={handleRunHiveRepair}
            onRepairAllFindings={handleRepairAllFindings}
            repairStates={hiveRepairStates}
            onClose={() => setShowHiveAudit(false)}
          />
        )}

        {/* Post-Remediation Historical Event Baseline Strip */}
        {baselineState.lastRemediationAt && (
          <div
            aria-label={isKo ? '수정 기준선 및 과거 이벤트 오진 방지 상태' : 'Remediation Baseline Cutoff'}
            className={`px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
              isLight
                ? 'bg-sky-50/80 border-sky-200 text-sky-950'
                : 'bg-sky-950/30 border-sky-500/30 text-sky-100'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 flex-1">
              <ShieldCheck className={`w-4 h-4 shrink-0 ${isLight ? 'text-sky-700' : 'text-sky-400'}`} />
              <span className="font-semibold">
                {isKo ? '과거 이벤트 오진 방지 기준선 활성화' : 'Historical Event Cutoff Active'}
              </span>
              <span className={`font-mono tabular-nums text-[11px] ${isLight ? 'text-sky-800/85' : 'text-sky-200/80'}`}>
                {isKo
                  ? `· 수정 기준 시각(${new Date(baselineState.lastRemediationAt).toLocaleString()}) 이전 이벤트 자동 제외 (${Object.keys(baselineState.domainCutoffs).length}개 영역 · 상태 캐시 ${Object.keys(baselineState.issueStateCache || {}).length}건)`
                  : `· Filtering events prior to ${new Date(baselineState.lastRemediationAt).toLocaleString()} (${Object.keys(baselineState.domainCutoffs).length} domain(s) · ${Object.keys(baselineState.issueStateCache || {}).length} state cache)`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="baseline-reset-btn"
                disabled={isBusy}
                onClick={() => {
                  void clearRemediationBaseline().then(() => {
                    emitRemediationBaselineReset({ rescanFull: false });
                    setStatusBanner({
                      id: `autoscan-baseline-reset-${Date.now()}`,
                      title: isKo ? '수정 기준선 초기화됨' : 'Remediation Baseline Reset',
                      message: isKo
                        ? '이제 다음 스캔부터 수정 전 과거 이벤트·상태 캐시 없이 전체 시스템을 처음부터 점검합니다.'
                        : 'Next scan will inspect the entire system from scratch without baseline cache filtering.',
                      type: 'info',
                      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                    });
                  });
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                  isLight
                    ? 'bg-white border-sky-300 text-sky-900 hover:bg-sky-100'
                    : 'bg-white/5 border-sky-400/35 text-sky-200 hover:bg-white/10'
                }`}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isKo ? '기준선 초기화' : 'Reset Baseline'}</span>
              </button>
              <button
                type="button"
                data-testid="baseline-reset-and-rescan-btn"
                disabled={isBusy}
                onClick={() => {
                  void clearRemediationBaseline().then(() => {
                    emitRemediationBaselineReset({ rescanFull: true });
                  });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50"
              >
                <ScanSearch className="w-3 h-3" />
                <span>{isKo ? '초기화 후 전체 검사' : 'Reset & Full Scan'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Collapsible Scan History Timeline */}
        {showHistory && (
          <ScanHistoryDrawer
            isLight={isLight}
            isKo={isKo}
            mutedText={mutedText}
            scanHistory={scanHistory}
            currentReportId={report?.id || null}
            activeBaselineId={activeBaselineEntry?.id || null}
            hasReport={Boolean(report)}
            onSelectBaseline={setComparisonBaselineId}
            onClearHistory={() => {
              setScanHistory(clearScanHistory());
              setShowHistory(false);
            }}
          />
        )}

        {/* Collapsible BSOD Stop Code Lookup Drawer */}
        {isExpertMode && showBsodLookup && (
          <BsodLookupDrawer
            isLight={isLight}
            isKo={isKo}
            mutedText={mutedText}
            isBusy={isBusy}
            isExecuting={isExecuting}
            bsodCatalogCount={bsodCatalogCount}
            bsodLookupQuery={bsodLookupQuery}
            bsodLookupResults={bsodLookupResults}
            helpMap={helpMap}
            onQueryChange={setBsodLookupQuery}
            onClose={() => setShowBsodLookup(false)}
            onShowHelp={onShowHelp}
            onExecuteFix={onExecuteFixRef.current}
          />
        )}

        {isExpertMode && (
        <DiagnosticScopeConfigSection
          isLight={isLight}
          isKo={isKo}
          isBusy={isBusy}
          mutedText={mutedText}
          scanDepth={scanDepth}
          skipHeavyChecks={skipHeavyChecks}
          onSkipHeavyChecksChange={setSkipHeavyChecks}
          scanProfiles={scanProfiles}
          activeProfileId={activeProfileId}
          onApplyProfile={applyProfile}
          onDeleteCustomProfile={handleDeleteCustomProfile}
          showProfileForm={showProfileForm}
          onShowProfileFormChange={setShowProfileForm}
          newProfileName={newProfileName}
          onNewProfileNameChange={setNewProfileName}
          onSaveCustomProfile={handleSaveCustomProfile}
          selectedDomains={selectedDomains}
          allDomainsSelected={allDomainsSelected}
          onToggleDomain={toggleDomain}
          onToggleAllDomains={handleToggleAllDomains}
          probeCounts={probeCounts}
          expandedScopeDomains={expandedScopeDomains}
          allScopeProbesExpanded={allScopeProbesExpanded}
          onToggleScopeDomainDetails={handleToggleScopeDomainDetails}
          onToggleAllScopeProbes={handleToggleAllScopeProbes}
        />
        )}

        {/* Post-Reboot OS Stabilization Countdown Card */}
        {stabilizeWait && (
          <DiagnosticStabilizeCard
            stabilizeWait={stabilizeWait}
            isLight={isLight}
            isKo={isKo}
            mutedText={mutedText}
            onSkipWait={() => {
              skipStabilizeWaitRef.current = true;
            }}
          />
        )}

        {/* Scanning / Verifying / Applying Progress Matrix */}
        {(phase === 'scanning' || phase === 'verifying' || phase === 'applying') && (
          <DiagnosticScanProgressPanel
            isLight={isLight}
            isKo={isKo}
            mutedText={mutedText}
            phase={phase}
            scanProgress={scanProgress}
            scanElapsedMs={scanElapsedMs}
            scanningDomainsOrder={scanningDomainsOrder}
            selectedDomains={selectedDomains}
            streamingDomains={streamingDomains}
            formatElapsedTimer={formatElapsedTimer}
            applyProgress={applyProgress}
          />
        )}

        {/* Cumulative Post-Reboot Recurrence Lock History & Copy Panel */}
        {recurrenceEntries.length > 0 && (
          <PostRebootRecurrencePanel
            isLight={isLight}
            isKo={isKo}
            recurrences={recurrenceEntries}
            audits={verifySummary?.itemAudits}
            targetDrive={report?.targetDrive || targetDrive}
            osSummary={currentOsSummary}
            isBusy={isBusy}
            onUnlockEntry={handleUnlockRecurrenceEntry}
            onUnlockAll={handleClearAllRecurrences}
            onApplyAlternative={(altFixKey, issueId) =>
              void handleApplyAlternativeForRecurrence(altFixKey, issueId)
            }
          />
        )}

        {/* Post-Apply Verification Result Summary */}
        {phase === 'verified' && verifySummary && (
          <DiagnosticVerificationSummary
            isLight={isLight}
            isKo={isKo}
            verifySummary={verifySummary}
            recurrences={recurrenceEntries}
            targetDrive={report?.targetDrive || targetDrive}
            osSummary={currentOsSummary}
            onApplyAlternative={(altFixKey) => void handleApplyAlternativeForRecurrence(altFixKey)}
            onApplyAlternativeForAudit={(altFixKey, issueId) => void handleApplyAlternativeForRecurrence(altFixKey, issueId)}
            onUnlockRecurrence={(issueId) => void handleUnlockRecurrenceEntry(issueId)}
            onOpenAdvancedAnalysis={() => { setUiMode('expert'); setScanDepth('deep'); setResultsViewTab('details'); setAuditAbnormalOnly(true); }}
          />
        )}

        {/* Persistent Reboot Guidance & Auto-Resume Action Banner */}
        {(pendingRebootNotice || report?.telemetry?.pendingReboot) && (
          <DiagnosticRebootGuidanceBanner
            isLight={isLight}
            isKo={isKo}
            pendingRebootNotice={pendingRebootNotice}
            onOpenRebootGuidance={() => {
              const session =
                pendingRebootNotice ||
                createRebootResumeSession({
                  source: 'auto_scan',
                  featureTab: 'auto_scan',
                  targetDrive: report?.targetDrive || targetDrive,
                  scanDepth: report?.scanDepth || scanDepth,
                  selectedDomains: report?.selectedDomains || selectedDomains,
                  beforeCount: activeReportIssues.length,
                  beforeScore: report?.overallHealthScore ?? 100,
                  completedFixes: [],
                  remainingIssues: [],
                  shouldVerifyRescan: true
                });
              setPendingRebootNotice(session);
              openModal('REBOOT_GUIDANCE', { session });
            }}
          />
        )}

        {/* Diagnosed Report Section (Summary-First Segmented Views) */}
        {report && phase !== 'scanning' && (
          <div className="space-y-4">
            {importedBundleState && (
              <ImportedReportBanner
                isLight={isLight}
                isKo={isKo}
                fileName={importedBundleState.fileName}
                importedTimestamp={importedBundleState.report.timestamp}
                importedScore={importedBundleState.report.overallHealthScore}
                mode={importedBundleState.mode}
                hasLiveReport={Boolean(savedLiveReport)}
                onSwitchMode={(nextMode) => {
                  setUnlockedPolicyIssueIds([]);
                  if (nextMode === 'compare' && savedLiveReport) {
                    setReport(savedLiveReport);
                    setImportedBundleState((prev) => (prev ? { ...prev, mode: 'compare' } : null));
                    setComparisonBaselineId(importedBundleState.baselineEntry.id);
                    setSelectedIssueIds(
                      savedLiveReport.issues
                        .filter((i) => i.safeToBatch && !i.policyLocked)
                        .map((i) => i.id)
                    );
                  } else if (nextMode === 'view') {
                    setReport(importedBundleState.report);
                    setImportedBundleState((prev) => (prev ? { ...prev, mode: 'view' } : null));
                    setSelectedIssueIds(
                      importedBundleState.report.issues
                        .filter((i) => i.safeToBatch && !i.policyLocked)
                        .map((i) => i.id)
                    );
                  }
                }}
                onClear={() => {
                  setUnlockedPolicyIssueIds([]);
                  const restoreLive =
                    importedBundleState.mode === 'view' ? savedLiveReport : report;
                  setImportedBundleState(null);
                  setComparisonBaselineId(null);
                  if (restoreLive) {
                    setReport(restoreLive);
                    setSelectedIssueIds(
                      restoreLive.issues
                        .filter((i) => i.safeToBatch && !i.policyLocked)
                        .map((i) => i.id)
                    );
                  } else {
                    setReport(null);
                    setPhase('idle');
                    setSelectedIssueIds([]);
                  }
                }}
              />
            )}

            {/* Segmented Summary-First View Switcher */}
            <DiagnosticResultsTabSwitcher
              isLight={isLight}
              isKo={isKo}
              isExpertMode={isExpertMode}
              mutedText={mutedText}
              resultsViewTab={resultsViewTab}
              activeIssuesCount={activeReportIssues.length}
              overallHealthScore={report.overallHealthScore}
              totalHealthy={report.totalHealthy}
              totalChecks={report.totalChecks}
              onSelectTab={setResultsViewTab}
            />

            {resultsViewTab === 'summary' && (
              <DiagnosticResultsSummaryView
                isLight={isLight}
                isKo={isKo}
                mutedText={mutedText}
                isBusy={isBusy}
                isExecuting={isExecuting}
                report={report}
                activeReportIssues={activeReportIssues}
                ignoredReportIssues={ignoredReportIssues}
                selectedIssues={selectedIssues}
                helpMap={helpMap}
                issueDeltaFromPrevious={issueDeltaFromPrevious}
                activeComparisonDiff={activeComparisonDiff}
                baselineCandidates={baselineCandidates}
                activeBaselineEntry={activeBaselineEntry}
                showResolvedDiff={showResolvedDiff}
                reportProbeSummary={reportProbeSummary}
                rollbackCount={rollbackSnapshots.length}
                recurringCount={recurrenceEntries.length}
                onSelectBaseline={setComparisonBaselineId}
                onToggleResolvedDiff={() => setShowResolvedDiff((prev) => !prev)}
                onApplyAndVerify={handleApplyAndVerify}
                onSwitchToDetails={() => setResultsViewTab('details')}
                onSwitchToIgnored={() => {
                  setShowIgnored(true);
                  setResultsViewTab('details');
                }}
                onOpenRollbackModal={() => setShowRollbackDrawer(true)}
              />
            )}

            {resultsViewTab === 'details' && (
              <DiagnosticIssuesAuditView
                isLight={isLight}
                isKo={isKo}
                mutedText={mutedText}
                phase={phase}
                isBusy={isBusy}
                isExecuting={isExecuting}
                report={report}
                activeSpecCtx={activeSpecCtx}
                activeReportIssues={activeReportIssues}
                ignoredReportIssues={ignoredReportIssues}
                ignoredIssueIds={ignoredIssueIds}
                selectedIssueIds={selectedIssueIds}
                selectedIssues={selectedIssues}
                visiblePool={visiblePool}
                filteredIssues={filteredIssues}
                issueSearch={issueSearch}
                severityFilter={severityFilter}
                domainFilter={domainFilter}
                showIgnored={showIgnored}
                auditAbnormalOnly={auditAbnormalOnly}
                expandedAuditDomains={expandedAuditDomains}
                expandedTechIds={expandedTechIds}
                rescanningDomainId={rescanningDomainId}
                issueStates={issueStates}
                failedReasons={failedReasons}
                copiedCmdKey={copiedCmdKey}
                createRestoreBeforeApply={createRestoreBeforeApply}
                restorePointState={restorePointState}
                totalEstimatedSec={totalEstimatedSec}
                activeComparisonDiff={activeComparisonDiff}
                issueClusterTitleMap={issueClusterTitleMap}
                wizardIssues={wizardIssues}
                helpMap={helpMap}
                isIssueRebootRequired={isIssueRebootRequired}
                getFailureGuidanceReason={getFailureGuidanceReason}
                onOpenBsodLookup={() => setShowBsodLookup(true)}
                onOpenWizardModal={(payload) =>
                  openModal('WIZARD_GUIDE', {
                    issue: payload.issue,
                    relatedIssues: payload.relatedIssues,
                    onExecuteBuiltinFix: onExecuteFixRef.current
                  })
                }
                onShowHelp={onShowHelp}
                onExecuteBuiltinFix={onExecuteFixRef.current}
                onMarkResolvedPreviewKey={(fixKey) => resolvedPreviewKeysRef.current.add(fixKey)}
                onApplySingleIssue={applySingleIssue}
                onApplyAndVerify={handleApplyAndVerify}
                onCreateRestoreChange={setCreateRestoreBeforeApply}
                onSelectAllIssues={selectAllIssues}
                onSelectSafeIssues={selectSafeIssues}
                onClearIssueSelection={clearIssueSelection}
                onIssueSearchChange={setIssueSearch}
                onSeverityFilterChange={setSeverityFilter}
                onDomainFilterChange={setDomainFilter}
                onToggleShowIgnored={() => setShowIgnored((prev) => !prev)}
                onClearIgnored={handleClearIgnored}
                onToggleIssueSelection={toggleIssueSelection}
                onToggleTechDetail={toggleTechDetail}
                onToggleIgnore={handleToggleIgnore}
                onCopyCommand={handleCopyCommand}
                onOpenPreviewModal={(issues) =>
                  setPreviewCommandModal({
                    mode: 'inspect',
                    issues,
                    autoBackupRegistry: true
                  })
                }
                onAuditAbnormalOnlyChange={setAuditAbnormalOnly}
                onSetAllAuditsExpanded={setAllAuditsExpanded}
                onToggleAuditDomain={toggleAuditDomain}
                onRescanSingleDomain={handleRescanSingleDomain}
                unlockedPolicyIssueIds={unlockedPolicyIssueIds}
                policyOverrides={activePolicyOverrides}
                onUnlockPolicyIssue={handleUnlockPolicyIssue}
                onRelockPolicyIssue={handleRelockPolicyIssue}
              />
            )}

            {isExpertMode && resultsViewTab === 'recovery' && (
              <DiagnosticRecoveryTab
                isLight={isLight}
                isKo={isKo}
                mutedText={mutedText}
                rollbackCount={rollbackSnapshots.length}
                targetDrive={report.targetDrive || 'C:'}
                onOpenRollbackDrawer={() => setShowRollbackDrawer(true)}
                onOpenWinpeBootDrawer={() => setShowWinpeBootDrawer(true)}
                onRunHiveAudit={handleRunHiveAudit}
              />
            )}
          </div>
        )}
      </div>

      <RollbackManagerDrawer
        isOpen={showRollbackDrawer}
        isLight={isLight}
        isKo={isKo}
        snapshots={rollbackSnapshots}
        onSnapshotsChange={setRollbackSnapshots}
        onClose={() => setShowRollbackDrawer(false)}
      />

      <WinpeBootDriverDrawer
        isOpen={showWinpeBootDrawer}
        isLight={isLight}
        isKo={isKo}
        targetDrive={(report?.targetDrive || targetDrive || 'C').replace(/[^A-Za-z]/g, '') || 'C'}
        isOfflineTarget={Boolean(report?.isOfflineTarget ?? runtimeCtx.isOfflineTarget)}
        suspectHints={
          report ? extractBsodSuspectKeywords(report.bsodEvents, report.issues) : []
        }
        onClose={() => setShowWinpeBootDrawer(false)}
      />

      {/* Pre-Execution Command Preview & Registry Backup Confirmation Modal */}
      {previewCommandModal && (
        <DiagnosticCommandPreviewModal
          modal={previewCommandModal}
          isLight={isLight}
          isKo={isKo}
          isBusy={isBusy}
          isExecuting={isExecuting}
          mutedText={mutedText}
          activeSpecCtx={activeSpecCtx}
          helpMap={helpMap}
          copiedCmdKey={copiedCmdKey}
          isIssueRebootRequired={isIssueRebootRequired}
          onCopyCommand={handleCopyCommand}
          onAutoBackupChange={(checked) =>
            setPreviewCommandModal((prev) => (prev ? { ...prev, autoBackupRegistry: checked } : prev))
          }
          onClose={() => setPreviewCommandModal(null)}
          onConfirm={async (pending) => {
            setPreviewCommandModal(null);
            if (pending.mode === 'batch') {
              await executeBatchAndVerify(pending.issues, pending.autoBackupRegistry);
            } else if (pending.issues[0]) {
              await executeSingleIssueDirect(pending.issues[0], pending.autoBackupRegistry);
            }
          }}
        />
      )}

      <ServerSyncModal
        isOpen={showServerModal}
        onClose={() => setShowServerModal(false)}
        isLight={isLight}
        isKo={isKo}
        isInstalledEdition={isInstalledEdition}
      />
    </section>
  );
};

export default AutoDiagnosticsPanel;
