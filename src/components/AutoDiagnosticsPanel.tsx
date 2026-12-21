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
  formatDiagnosticReportMarkdown,
  formatDiagnosticReportHtml,
  getProbeCountSummary,
  getDomainProbeSpecs,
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
import {
  OfflineHiveAuditReport,
  HiveFinding,
  runOfflineHiveMountDiagnostics,
  buildOfflineHiveRepairSpec,
  backupOfflineHives
} from '@/services/offlineHiveDiagnostics';
import {
  OfflineHiveAuditDrawer,
  HiveRepairRuntimeState
} from '@/components/diagnostics/OfflineHiveAuditDrawer';
import { ScanHistoryDrawer } from '@/components/diagnostics/ScanHistoryDrawer';
import { BsodLookupDrawer } from '@/components/diagnostics/BsodLookupDrawer';
import { DiagnosticResultsSummaryView } from '@/components/diagnostics/DiagnosticResultsSummaryView';
import { DiagnosticIssuesAuditView } from '@/components/diagnostics/DiagnosticIssuesAuditView';
import { ImportedReportBanner } from '@/components/diagnostics/ImportedReportBanner';
import { RollbackManagerDrawer } from '@/components/diagnostics/RollbackManagerDrawer';
import { WinpeBootDriverDrawer } from '@/components/diagnostics/WinpeBootDriverDrawer';
import {
  RollbackSnapshotEntry,
  capturePreBatchRollbackSnapshot,
  listRollbackSnapshots
} from '@/services/rollbackService';
import { extractBsodSuspectKeywords } from '@/services/winpeBootRecoveryService';
import {
  buildPortableReportBundle,
  parsePortableReportBundle,
  reportToBaselineEntry
} from '@/services/reportBundleService';
import { CURRENT_APP_VERSION } from '@/services/gitHubUpdaterService';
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
  isLockClearingPreRebootKey,
  isServicingFixKey,
  persistResumeSessionToDisk,
  probePostRebootStabilizationNeed,
  serializeScanIssue
} from '@/services/rebootResumeService';
import {
  RemediationBaselineState,
  clearRemediationBaseline,
  getAffectedDomainsForFix,
  readRemediationBaseline,
  recordFixAppliedBaseline,
  recordPostRebootBaselineCutoff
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
  BookmarkPlus,
  Layers,
  HardDrive,
  Clock,
  Cpu,
  ShieldAlert,
  Database,
  ListChecks,
  Wrench
} from 'lucide-react';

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

interface VerificationFixAuditItem {
  id: string;
  fixKey: string;
  titleKo: string;
  titleEn: string;
  domain: ScanDomainId;
  outcome: 'resolved' | 'still_detected' | 'failed';
  historicalExcludedCount: number;
  detailKo: string;
  detailEn: string;
}

const buildVerificationAudit = (
  targets: Array<{
    id: string;
    domain: ScanDomainId;
    titleKo: string;
    titleEn: string;
    recommendedFixKey: string;
  }>,
  completedFixes: CompletedRebootFixItem[],
  verifiedReport: FullScanReport
): VerificationFixAuditItem[] => {
  const seen = new Set<string>();
  const fixSucceededMap = new Map<string, boolean>();
  for (const cf of completedFixes) {
    fixSucceededMap.set(cf.fixKey, cf.succeeded);
  }

  const domainExcludedMap = new Map<ScanDomainId, number>();
  for (const ds of verifiedReport.domainSummaries) {
    const cnt =
      ds.historicalExcludedCount ??
      ds.checks.reduce((acc, c) => acc + (c.historicalExcludedCount || 0), 0);
    domainExcludedMap.set(ds.domain, cnt);
  }

  const items: VerificationFixAuditItem[] = [];
  for (const target of targets) {
    const dedupeKey = `${target.id}::${target.recommendedFixKey}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const fixStatus = fixSucceededMap.get(target.recommendedFixKey);
    const affectedDomains = Array.from(
      new Set<ScanDomainId>([target.domain, ...getAffectedDomainsForFix(target.recommendedFixKey)])
    );
    const histExcluded = affectedDomains.reduce(
      (acc, dom) => acc + (domainExcludedMap.get(dom) || 0),
      0
    );

    if (fixStatus === false) {
      items.push({
        id: target.id,
        fixKey: target.recommendedFixKey,
        titleKo: target.titleKo,
        titleEn: target.titleEn,
        domain: target.domain,
        outcome: 'failed',
        historicalExcludedCount: histExcluded,
        detailKo: '복구 명령 적용에 실패하여 해결 여부를 확정할 수 없습니다.',
        detailEn: 'Remediation command failed; resolution cannot be confirmed.'
      });
      continue;
    }

    const stillMatched = verifiedReport.issues.find(
      (iss) =>
        iss.id === target.id ||
        (iss.recommendedFixKey === target.recommendedFixKey && affectedDomains.includes(iss.domain))
    );

    if (stillMatched) {
      items.push({
        id: target.id,
        fixKey: target.recommendedFixKey,
        titleKo: target.titleKo,
        titleEn: target.titleEn,
        domain: target.domain,
        outcome: 'still_detected',
        historicalExcludedCount: histExcluded,
        detailKo: `재검증에서도 동일 증상이 감지됨 (${stillMatched.titleKo})`,
        detailEn: `Symptom still detected after verification (${stillMatched.titleEn})`
      });
    } else {
      items.push({
        id: target.id,
        fixKey: target.recommendedFixKey,
        titleKo: target.titleKo,
        titleEn: target.titleEn,
        domain: target.domain,
        outcome: 'resolved',
        historicalExcludedCount: histExcluded,
        detailKo:
          histExcluded > 0
            ? `해결 확인 완료 · 수정 이전 과거 이벤트 ${histExcluded}건 자동 제외됨`
            : '재검증 스캔에서 해당 문제가 더 이상 감지되지 않습니다.',
        detailEn:
          histExcluded > 0
            ? `Confirmed resolved · ${histExcluded} pre-fix historical event(s) excluded`
            : 'Confirmed resolved; no longer detected in post-fix verification scan.'
      });
    }
  }
  return items;
};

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
  onShowHelp
}) => {
  const isKo = lang === 'KO';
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
    setActiveTaskLock
  } = useAppStore();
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
  const [scanHistory, setScanHistory] = useState<ScanHistoryEntry[]>(() => getScanHistory());
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [showBsodLookup, setShowBsodLookup] = useState<boolean>(false);
  const [bsodLookupQuery, setBsodLookupQuery] = useState<string>('');
  const [showHiveAudit, setShowHiveAudit] = useState<boolean>(false);
  const [isAuditingHive, setIsAuditingHive] = useState<boolean>(false);
  const [isBackingUpHives, setIsBackingUpHives] = useState<boolean>(false);
  const [isRepairingAllHives, setIsRepairingAllHives] = useState<boolean>(false);
  const [hiveBackupFeedback, setHiveBackupFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [hiveAuditReport, setHiveAuditReport] = useState<OfflineHiveAuditReport | null>(null);
  const [hiveRepairStates, setHiveRepairStates] = useState<Record<string, HiveRepairRuntimeState>>({});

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
  const [showWinpeBootDrawer, setShowWinpeBootDrawer] = useState<boolean>(false);
  const [rollbackSnapshots, setRollbackSnapshots] = useState<RollbackSnapshotEntry[]>(() =>
    listRollbackSnapshots()
  );

  const [selectedIssueIds, setSelectedIssueIds] = useState<string[]>([]);
  const [createRestoreBeforeApply, setCreateRestoreBeforeApply] = useState<boolean>(true);
  const [restorePointState, setRestorePointState] = useState<'idle' | 'creating' | 'created' | 'skipped' | 'failed'>('idle');
  const [issueStates, setIssueStates] = useState<Record<string, IssueApplyState>>({});
  const [applyProgress, setApplyProgress] = useState<{
    currentIndex: number;
    totalCount: number;
    currentTitle: string;
  } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [failedReasons, setFailedReasons] = useState<Record<string, string>>({});
  const [copiedCmdKey, setCopiedCmdKey] = useState<string | null>(null);
  const [previewCommandModal, setPreviewCommandModal] = useState<{
    mode: 'single' | 'batch' | 'inspect';
    issues: ScanIssue[];
    autoBackupRegistry: boolean;
  } | null>(null);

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
  const [verifySummary, setVerifySummary] = useState<{
    beforeCount: number;
    afterCount: number;
    beforeScore: number;
    afterScore: number;
    appliedCount: number;
    failedCount: number;
    resolvedCount: number;
    historicalExcludedCount: number;
    baselineCutoffIso?: string;
    isPostReboot?: boolean;
    itemAudits: VerificationFixAuditItem[];
  } | null>(null);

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

  const isBusy =
    stabilizeWait !== null ||
    phase === 'scanning' ||
    phase === 'applying' ||
    phase === 'verifying' ||
    rescanningDomainId !== null ||
    isAuditingHive;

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
    window.addEventListener('ahbi-cancel-active-scan', onCancelEvent);
    window.addEventListener('ahbi-skip-stabilize-wait', onSkipStabilizeEvent);
    return () => {
      window.removeEventListener('ahbi-cancel-active-scan', onCancelEvent);
      window.removeEventListener('ahbi-skip-stabilize-wait', onSkipStabilizeEvent);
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

  const handleRunHiveAudit = async (driveOverride?: string) => {
    if (isBusy || isExecuting || isAuditingHive || isBackingUpHives || isRepairingAllHives) return;
    const effectiveDrive = (driveOverride || targetDrive || 'C').replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    setShowHiveAudit(true);
    setIsAuditingHive(true);
    setHiveBackupFeedback(null);
    setActiveTaskLock({
      source: 'diagnostics',
      labelKo: `${effectiveDrive}: 레지스트리 하이브 마운트 진단 중`,
      labelEn: `Auditing ${effectiveDrive}: Registry Hives`,
      detailKo: `${effectiveDrive}:\\Windows\\System32\\config\\{SYSTEM,SOFTWARE,SAM} 임시 마운트 및 검증`,
      detailEn: `Inspecting ${effectiveDrive}:\\Windows\\System32\\config hives`,
      progress: null
    });
    try {
      const auditRes = await runOfflineHiveMountDiagnostics(effectiveDrive);
      setHiveAuditReport(auditRes);
      setHiveRepairStates({});
      setStatusBanner({
        id: `hive-audit-${Date.now()}`,
        title: isKo
          ? `${auditRes.targetDrive} 하이브 마운트 진단 완료`
          : `${auditRes.targetDrive} Registry Hive Audit Complete`,
        message: isKo
          ? `감지된 하이브 이상 ${auditRes.findings.length}건 · ${auditRes.osInfo.productName} (${auditRes.osInfo.activeControlSet})`
          : `${auditRes.findings.length} finding(s) · ${auditRes.osInfo.productName} (${auditRes.osInfo.activeControlSet})`,
        type: auditRes.findings.some((f) => f.severity === 'critical') ? 'error' : 'success',
        timestamp: auditRes.timestamp
      });
    } finally {
      setIsAuditingHive(false);
      setActiveTaskLock(null);
    }
  };

  const handleBackupHives = async () => {
    if (isBusy || isExecuting || isAuditingHive || isBackingUpHives || isRepairingAllHives) return;
    const effectiveDrive = (hiveAuditReport?.targetDrive || targetDrive || 'C').replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    const isOffline = hiveAuditReport ? hiveAuditReport.mode === 'offline_mount' : runtimeCtx.isOfflineTarget;
    setIsBackingUpHives(true);
    setHiveBackupFeedback(null);
    setActiveTaskLock({
      source: 'diagnostics',
      labelKo: `${effectiveDrive}: 레지스트리 하이브 안전 백업 중`,
      labelEn: `Backing up ${effectiveDrive}: Registry Hives`,
      detailKo: `${effectiveDrive}:\\Windows\\System32\\config\\{SYSTEM,SOFTWARE,SAM} 스냅샷 복사 중...`,
      detailEn: `Creating hive snapshot on ${effectiveDrive}:...`,
      progress: null
    });
    try {
      const res = await backupOfflineHives(effectiveDrive, isOffline, isLiveWindowsRuntime());
      setHiveBackupFeedback({
        ok: res.ok,
        text: isKo ? res.messageKo : res.messageEn
      });
    } finally {
      setIsBackingUpHives(false);
      setActiveTaskLock(null);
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

  const handleRunHiveRepair = async (finding: HiveFinding) => {
    if (isBusy || isExecuting || isRepairingAllHives || isBackingUpHives || !hiveAuditReport) return;
    const isOffline = hiveAuditReport.mode === 'offline_mount' || runtimeCtx.isOfflineTarget;
    const spec = buildOfflineHiveRepairSpec(finding.repairActionId, hiveAuditReport.targetDrive, isOffline);
    setHiveRepairStates((prev) => ({
      ...prev,
      [finding.id]: { status: 'running' }
    }));
    setActiveTaskLock({
      source: 'diagnostics',
      labelKo: isKo ? spec.titleKo : spec.titleEn,
      labelEn: spec.titleEn,
      detailKo: isKo ? `${hiveAuditReport.targetDrive} 레지스트리 하이브 안전 수정 및 언로드 중...` : `Updating offline hive on ${hiveAuditReport.targetDrive}...`,
      detailEn: `Updating offline hive on ${hiveAuditReport.targetDrive}...`,
      progress: null
    });
    try {
      if (!isLiveWindowsRuntime()) {
        await new Promise((r) => setTimeout(r, 350));
        setHiveRepairStates((prev) => ({
          ...prev,
          [finding.id]: {
            status: 'done',
            message: isKo ? '미리보기: 오프라인 하이브 복구가 시뮬레이션되었습니다.' : 'Preview: Offline hive repair simulated.'
          }
        }));
      } else {
        const res = await systemApi.runPowerShell(spec.cmd, `OfflineHiveRepair:${finding.repairActionId}`);
        if (res.success) {
          setHiveRepairStates((prev) => ({
            ...prev,
            [finding.id]: {
              status: 'done',
              message: isKo ? `${hiveAuditReport.targetDrive} 하이브 수정 및 언로드 완료` : `Repaired & unloaded hive on ${hiveAuditReport.targetDrive}`
            }
          }));
          const refreshed = await runOfflineHiveMountDiagnostics(hiveAuditReport.targetDrive);
          setHiveAuditReport(refreshed);
        } else {
          setHiveRepairStates((prev) => ({
            ...prev,
            [finding.id]: {
              status: 'error',
              message: res.error || (isKo ? '하이브 복구 실행 실패 (관리자 권한 확인)' : 'Hive repair failed (check Admin elevation)')
            }
          }));
        }
      }
    } finally {
      setActiveTaskLock(null);
    }
  };

  const handleRepairAllFindings = async () => {
    if (isBusy || isExecuting || isAuditingHive || isBackingUpHives || isRepairingAllHives || !hiveAuditReport) return;
    const targets = hiveAuditReport.findings.filter((f) => f.offlineRepairable);
    if (targets.length === 0) return;
    const isOffline = hiveAuditReport.mode === 'offline_mount' || runtimeCtx.isOfflineTarget;
    const liveRuntime = isLiveWindowsRuntime();

    setIsRepairingAllHives(true);
    setActiveTaskLock({
      source: 'diagnostics',
      labelKo: `${hiveAuditReport.targetDrive} 손상 레지스트리 키 일괄 복구 중`,
      labelEn: `Repairing Registry Keys on ${hiveAuditReport.targetDrive}`,
      detailKo: isKo ? '수정 전 하이브 안전 백업 생성 및 순차 복구 진행 중...' : 'Creating backup & repairing keys...',
      detailEn: 'Creating backup & repairing keys...',
      progress: 5
    });

    try {
      const bakRes = await backupOfflineHives(hiveAuditReport.targetDrive, isOffline, liveRuntime);
      setHiveBackupFeedback({
        ok: bakRes.ok,
        text: isKo ? bakRes.messageKo : bakRes.messageEn
      });

      let successCount = 0;
      for (let idx = 0; idx < targets.length; idx++) {
        const finding = targets[idx];
        const spec = buildOfflineHiveRepairSpec(finding.repairActionId, hiveAuditReport.targetDrive, isOffline);
        setHiveRepairStates((prev) => ({ ...prev, [finding.id]: { status: 'running' } }));
        setActiveTaskLock({
          source: 'diagnostics',
          labelKo: `${hiveAuditReport.targetDrive} 일괄 복구 (${idx + 1}/${targets.length})`,
          labelEn: `Bulk Repair (${idx + 1}/${targets.length})`,
          detailKo: isKo ? spec.titleKo : spec.titleEn,
          detailEn: spec.titleEn,
          progress: Math.round(((idx + 1) / (targets.length + 1)) * 100)
        });

        if (!liveRuntime) {
          await new Promise((r) => setTimeout(r, 220));
          successCount++;
          setHiveRepairStates((prev) => ({
            ...prev,
            [finding.id]: {
              status: 'done',
              message: isKo ? '미리보기: 일괄 복구 시뮬레이션 완료' : 'Preview: Simulated'
            }
          }));
        } else {
          const res = await systemApi.runPowerShell(spec.cmd, `OfflineHiveBulkRepair:${finding.repairActionId}`);
          if (res.success) {
            successCount++;
            setHiveRepairStates((prev) => ({
              ...prev,
              [finding.id]: {
                status: 'done',
                message: isKo ? `${hiveAuditReport.targetDrive} 키 복구 및 안전 언로드 완료` : `Repaired & unloaded`
              }
            }));
          } else {
            setHiveRepairStates((prev) => ({
              ...prev,
              [finding.id]: {
                status: 'error',
                message: res.error || (isKo ? '복구 실패' : 'Failed')
              }
            }));
          }
        }
      }

      if (liveRuntime) {
        const refreshed = await runOfflineHiveMountDiagnostics(hiveAuditReport.targetDrive);
        setHiveAuditReport(refreshed);
      }

      setStatusBanner({
        id: `hive-bulk-repair-${Date.now()}`,
        title: isKo ? `${hiveAuditReport.targetDrive} 레지스트리 하이브 일괄 복구 완료` : `${hiveAuditReport.targetDrive} Hive Bulk Repair Complete`,
        message: isKo
          ? `총 ${targets.length}건 중 ${successCount}건 복구 완료${bakRes.backupPath ? ` (백업: ${bakRes.backupPath})` : ''}`
          : `Repaired ${successCount}/${targets.length} finding(s)`,
        type: successCount === targets.length ? 'success' : 'error',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
    } finally {
      setIsRepairingAllHives(false);
      setActiveTaskLock(null);
    }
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
    const defaultSelected = activeIssues.filter((i) => i.safeToBatch && !i.policyLocked).map((i) => i.id);
    const selectableFallback = activeIssues.filter((i) => !i.policyLocked).map((i) => i.id);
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
            recordFixAppliedBaseline(rem.recommendedFixKey, [rem.domain]);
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
          recordPostRebootBaselineCutoff(succeededFixKeys, Array.from(coveredDomains), new Date().toISOString());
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
          const itemAudits = buildVerificationAudit(auditTargets, allCompletedFixes, verifiedReport);

          const effectiveBeforeCount =
            session.source === 'auto_scan'
              ? session.beforeCount
              : Math.max(session.beforeCount, itemAudits.length);
          const resolvedCount =
            session.source === 'auto_scan'
              ? Math.max(0, effectiveBeforeCount - afterCount)
              : itemAudits.filter((a) => a.outcome === 'resolved').length;
          const historicalExcludedCount = verifiedReport.historicalExcludedCount || 0;

          const nextHistory = appendScanHistory(verifiedReport);
          setReport(verifiedReport);
          setScanHistory(nextHistory);
          const prevBaseline = nextHistory.find((h) => h.id !== verifiedReport.id) || null;
          if (prevBaseline) {
            setComparisonBaselineId(prevBaseline.id);
          }
          setSelectedIssueIds(afterActiveIssues.filter((i) => i.safeToBatch && !i.policyLocked).map((i) => i.id));
          setVerifySummary({
            beforeCount: effectiveBeforeCount,
            afterCount,
            beforeScore: session.beforeScore,
            afterScore: verifiedReport.overallHealthScore,
            appliedCount: session.appliedBeforeRebootCount + resumedAppliedCount,
            failedCount: session.failedBeforeRebootCount + resumedFailedCount,
            resolvedCount,
            historicalExcludedCount,
            baselineCutoffIso: verifiedReport.baselineCutoffIso,
            isPostReboot: true,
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
                  title: isKo ? '재부팅 후 작업 결과 및 해결 여부 확인 완료' : 'Post-Reboot Verification Complete',
                  message: isKo
                    ? `해결 확인 ${itemAudits.filter((a) => a.outcome === 'resolved').length}/${itemAudits.length}건 · 잔여 오류 ${afterCount}건${historicalExcludedCount > 0 ? ` (이전 이벤트 ${historicalExcludedCount}건 제외)` : ''} · 건강도 ${session.beforeScore}→${verifiedReport.overallHealthScore}`
                    : `Confirmed resolved ${itemAudits.filter((a) => a.outcome === 'resolved').length}/${itemAudits.length} · Remaining: ${afterCount}${historicalExcludedCount > 0 ? ` (${historicalExcludedCount} historical excluded)` : ''} · Score ${session.beforeScore}→${verifiedReport.overallHealthScore}`,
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
      const nextValidIds = new Set(nextReport.issues.map((i) => i.id));
      const nextNewDomainSafeIds = updatedDom.issues
        .filter((i) => i.safeToBatch && !ignoredIssueIds.includes(i.id) && !oldDomainIssueIds.has(i.id))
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

  const triggerDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportMarkdown = () => {
    if (!report) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      formatDiagnosticReportMarkdown(report, isKo, activeComparisonDiff),
      `AhBi_BaroFix_Diagnostic_Report_${dateStamp}.md`,
      'text/markdown;charset=utf-8'
    );
    setStatusBanner({
      id: `autoscan-export-md-${Date.now()}`,
      title: isKo ? 'Markdown 리포트 저장됨' : 'Markdown Report Exported',
      message: isKo
        ? `상세 점검 내역(${report.totalChecks}개 항목)을 .md 파일로 다운로드했습니다.`
        : `Downloaded Markdown diagnostic report covering ${report.totalChecks} checks.`,
      type: 'success',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  };

  const importInputRef = useRef<HTMLInputElement>(null);

  const handleExportJson = () => {
    if (!report) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      buildPortableReportBundle(report, CURRENT_APP_VERSION, activeComparisonDiff),
      `AhBi_BaroFix_Diagnostic_Data_${dateStamp}.json`,
      'application/json;charset=utf-8'
    );
    setStatusBanner({
      id: `autoscan-export-json-${Date.now()}`,
      title: isKo ? 'JSON 진단 번들 저장됨' : 'JSON Report Bundle Exported',
      message: isKo
        ? `구조화된 진단 결과(${report.totalChecks}개 항목)를 이동식 .json 파일로 다운로드했습니다.`
        : `Downloaded portable JSON diagnostic bundle (${report.totalChecks} checks).`,
      type: 'success',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  };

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
          mode: 'compare'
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
          mode: 'view'
        });
        setReport(parsed.report);
        setPhase('diagnosed');
        setResultsViewTab('summary');
        setIssueStates({});
        setFailedReasons({});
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

  const handleExportHtml = () => {
    if (!report) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const remediationSummary = activeReportIssues
      .filter((iss) => issueStates[iss.id])
      .map((iss) => ({
        title: isKo ? iss.titleKo : iss.titleEn,
        fixKey: iss.recommendedFixKey,
        state: issueStates[iss.id]
      }));
    triggerDownload(
      formatDiagnosticReportHtml(report, isKo, activeComparisonDiff, remediationSummary),
      `AhBi_BaroFix_Diagnostic_Report_${dateStamp}.html`,
      'text/html;charset=utf-8'
    );
    setStatusBanner({
      id: `autoscan-export-html-${Date.now()}`,
      title: isKo ? 'HTML 인쇄용 리포트 저장됨' : 'HTML Report Exported',
      message: isKo
        ? `브라우저 인쇄/PDF 변환이 가능한 HTML 진단 리포트(${report.totalChecks}개 항목)를 다운로드했습니다.`
        : `Downloaded standalone printable HTML report covering ${report.totalChecks} checks.`,
      type: 'success',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  };

  const handleCopySummary = async () => {
    if (!report) return;
    const md = formatDiagnosticReportMarkdown(report, isKo, activeComparisonDiff);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
      setStatusBanner({
        id: `autoscan-copy-${Date.now()}`,
        title: isKo ? '진단 요약 복사됨' : 'Report Copied to Clipboard',
        message: isKo
          ? '전체 진단 리포트 요약을 클립보드에 복사했습니다.'
          : 'Copied full diagnostic summary to clipboard.',
        type: 'success',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
    } catch {
      handleExportMarkdown();
    }
  };

  const toggleIssueSelection = (issueId: string) => {
    if (phase === 'applying' || phase === 'verifying') return;
    const target = report?.issues.find((i) => i.id === issueId);
    if (target?.policyLocked) return;
    setSelectedIssueIds((prev) =>
      prev.includes(issueId) ? prev.filter((id) => id !== issueId) : [...prev, issueId]
    );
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
    try {
      await navigator.clipboard.writeText(cmdText);
      setCopiedCmdKey(keyId);
      setTimeout(() => setCopiedCmdKey((curr) => (curr === keyId ? null : curr)), 2000);
    } catch {
      // ignore clipboard errors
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
      recordFixAppliedBaseline(issue.recommendedFixKey, [issue.domain]);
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

    // Order fixes safely: non-reboot first; within reboot fixes, pre-reboot lock clearers before DISM/SFC
    const orderedIssues = [...issuesToApply].sort((a, b) => {
      const aReboot = a.needsReboot || doesFixRequireReboot(a.recommendedFixKey) ? 1 : 0;
      const bReboot = b.needsReboot || doesFixRequireReboot(b.recommendedFixKey) ? 1 : 0;
      if (aReboot !== bReboot) return aReboot - bReboot;
      const aLock = isLockClearingPreRebootKey(a.recommendedFixKey) ? 0 : isServicingFixKey(a.recommendedFixKey) ? 2 : 1;
      const bLock = isLockClearingPreRebootKey(b.recommendedFixKey) ? 0 : isServicingFixKey(b.recommendedFixKey) ? 2 : 1;
      return aLock - bLock;
    });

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
        recordFixAppliedBaseline(issue.recommendedFixKey, [issue.domain]);
        setIssueStates((prev) => ({ ...prev, [issue.id]: 'applied' }));

        // If a pending-lock clearer just finished and DISM/SFC remains queued,
        // checkpoint here so Windows clears boot locks cleanly before continuing after reboot.
        const remainingTail = orderedIssues.slice(idx + 1);
        if (
          isLockClearingPreRebootKey(issue.recommendedFixKey) &&
          remainingTail.some((rem) => isServicingFixKey(rem.recommendedFixKey))
        ) {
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
        shouldVerifyRescan: true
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
      const itemAudits = buildVerificationAudit(orderedIssues, completedFixes, verifiedReport);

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

  return (
    <section
      aria-label={isKo ? '윈도우 자동 오류 스캔 및 해결' : 'Windows Auto-Scan and Fix'}
      className={`rounded-2xl border transition-colors ${surfaceBg}`}
    >
      {/* Top Control Header */}
      <div className="px-5 py-4 space-y-3.5">
        {/* Title Row + Primary Scan Trigger */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                isLight ? 'bg-emerald-600 text-white' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
              }`}
            >
              <ScanSearch className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h2 className={`text-base font-bold tracking-tight break-keep ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {isKo ? '윈도우 자동 오류 스캔 및 정밀 해결' : 'Windows Auto-Diagnostics & Verified Resolver'}
                </h2>
                {report ? (
                  <span className={`text-xs font-mono tabular-nums whitespace-nowrap ${mutedText}`}>
                    ·{' '}
                    {report.isWinPE
                      ? (isKo ? `WinPE 오프라인 (${report.targetDrive || 'C:'})` : `WinPE Offline (${report.targetDrive || 'C:'})`)
                      : report.isOfflineTarget
                      ? (isKo ? `멀티부팅 오프라인 (${report.targetDrive || 'C:'})` : `Multi-Boot Offline (${report.targetDrive || 'C:'})`)
                      : report.isLiveRuntime
                      ? (isKo ? `실시간 Windows (${report.targetDrive || 'C:'})` : `Live Windows (${report.targetDrive || 'C:'})`)
                      : (isKo ? '미리보기 진단' : 'Preview Simulation')}
                  </span>
                ) : runtimeCtx.isLive && runtimeCtx.isOfflineTarget ? (
                  <span className={`text-xs font-mono tabular-nums whitespace-nowrap ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                    ·{' '}
                    {runtimeCtx.isWinPE
                      ? (isKo ? `WinPE 오프라인 대상 (${runtimeCtx.targetDrive})` : `WinPE Target (${runtimeCtx.targetDrive})`)
                      : (isKo ? `보조 OS 오프라인 대상 (${runtimeCtx.targetDrive})` : `Offline OS Target (${runtimeCtx.targetDrive})`)}
                  </span>
                ) : null}
              </div>
              <p className={`text-xs mt-1 leading-relaxed break-keep ${mutedText}`}>
                {isKo
                  ? `업데이트·네트워크·블루스크린(BSOD) 코드·앱 충돌·무결성·성능·주변장치·보안 8개 영역 심층 ${probeCounts.deep}항목(빠름 ${probeCounts.quick}항목)을 병렬 분석해 근본 원인별 복구 순서를 제안합니다.`
                  : `Runs ${probeCounts.deep} deep (${probeCounts.quick} quick) parallel probes across 8 Windows domains (including BSOD stop codes & Minidumps) with root-cause repair roadmaps.`}
              </p>
            </div>
          </div>

          <div className="shrink-0 self-start sm:self-center">
            {phase === 'scanning' ? (
              <button
                type="button"
                onClick={handleCancelScan}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                <Square className="w-3.5 h-3.5" />
                <span>{isKo ? '스캔 중지' : 'Stop Scan'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={selectedDomains.length === 0 || isBusy || isExecuting}
                onClick={() => void handleStartScan()}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {phase === 'verifying' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanSearch className="w-4 h-4" />}
                <span>
                  {report
                    ? (isKo ? '윈도우 다시 스캔' : 'Re-Scan Windows')
                    : (isKo ? '윈도우 자동 스캔 시작' : 'Start Windows Auto-Scan')}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Secondary Toolbar: Depth Selector + History + Exports */}
        <div
          className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 ${
            isLight ? 'border-slate-200/80' : 'border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label={isKo ? '스캔 깊이 선택' : 'Scan Depth'}
              className={`flex items-center p-0.5 rounded-xl border ${
                isLight ? 'bg-slate-50 border-slate-300' : 'bg-slate-950/60 border-white/15'
              }`}
            >
              <button
                type="button"
                disabled={isBusy}
                aria-pressed={scanDepth === 'quick'}
                onClick={() => {
                  setScanDepth('quick');
                  setActiveProfileId('custom');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                  scanDepth === 'quick'
                    ? 'bg-indigo-600 text-white'
                    : isLight
                    ? 'text-slate-700 hover:bg-slate-200/70'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{isKo ? '빠른 점검' : 'Quick Scan'}</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                aria-pressed={scanDepth === 'deep'}
                onClick={() => {
                  setScanDepth('deep');
                  setActiveProfileId('custom');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                  scanDepth === 'deep'
                    ? 'bg-indigo-600 text-white'
                    : isLight
                    ? 'text-slate-700 hover:bg-slate-200/70'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <Microscope className="w-3.5 h-3.5" />
                <span>{isKo ? '정밀 심층 스캔' : 'Deep Audit'}</span>
              </button>
            </div>

            {scanHistory.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistory((prev) => !prev)}
                aria-expanded={showHistory}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  showHistory
                    ? 'bg-indigo-600 border-indigo-500 text-white'
                    : isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>{isKo ? '스캔 기록' : 'History'}</span>
                <span className="font-mono tabular-nums opacity-80">({scanHistory.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowBsodLookup((prev) => !prev)}
              aria-expanded={showBsodLookup}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                showBsodLookup
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{isKo ? '블루스크린 코드 조회' : 'BSOD Code Lookup'}</span>
            </button>

            <button
              type="button"
              disabled={isBusy || isExecuting}
              onClick={() => {
                if (!showHiveAudit && !hiveAuditReport) {
                  void handleRunHiveAudit();
                } else {
                  setShowHiveAudit((prev) => !prev);
                }
              }}
              aria-expanded={showHiveAudit}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                showHiveAudit
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>{isKo ? '오프라인 하이브 마운트 진단' : 'Offline Hive Audit'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowRollbackDrawer(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-500" />
              <span>
                {isKo
                  ? `백업 롤백${rollbackSnapshots.length > 0 ? ` (${rollbackSnapshots.length})` : ''}`
                  : `Rollback${rollbackSnapshots.length > 0 ? ` (${rollbackSnapshots.length})` : ''}`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowWinpeBootDrawer(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                isLight
                  ? 'bg-amber-50/70 border-amber-300 text-amber-900 hover:bg-amber-100'
                  : 'bg-amber-950/30 border-amber-500/35 text-amber-200 hover:bg-amber-900/40'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>{isKo ? 'WinPE 부트 · 드라이버 제거' : 'WinPE EFI/BCD & Drivers'}</span>
            </button>

            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportJsonFile(e)}
              className="hidden"
              aria-hidden="true"
            />
            <button
              type="button"
              disabled={isBusy || isExecuting}
              onClick={() => importInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isKo ? '리포트 불러오기' : 'Import JSON'}</span>
            </button>
          </div>

          {report && phase !== 'scanning' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopySummary}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSummary ? (isKo ? '복사됨' : 'Copied') : (isKo ? '요약 복사' : 'Copy')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>MD</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                onClick={handleExportHtml}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>HTML</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className={`px-5 pb-5 pt-4 border-t space-y-5 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
        {/* Inline Pre-Flight Readiness & Target Windows Drive Selector */}
        <div
          aria-label={isKo ? '사전 점검 및 대상 드라이브 설정' : 'Pre-flight Readiness & Target Drive'}
          className={`px-3.5 py-2.5 rounded-xl border flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs ${
            isLight ? 'bg-slate-50/90 border-slate-200 text-slate-800' : 'bg-slate-950/60 border-white/10 text-slate-200'
          }`}
        >
          {/* Readiness Status Readout Strip (zero pills, icon + text + · separators) */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {runtimeCtx.isOfflineTarget ? (
                <HardDrive className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
              ) : (
                <Cpu className={`w-3.5 h-3.5 shrink-0 ${runtimeCtx.isLive ? 'text-emerald-500' : 'text-sky-500'}`} />
              )}
              <span>
                {runtimeCtx.isWinPE
                  ? (isKo ? `WinPE 오프라인 (${runtimeCtx.targetDrive})` : `WinPE Offline (${runtimeCtx.targetDrive})`)
                  : runtimeCtx.isOfflineTarget
                  ? (isKo
                      ? `보조 OS 오프라인 점검 (${runtimeCtx.targetDrive} · 부팅 ${runtimeCtx.bootDrive})`
                      : `Multi-Boot Offline (${runtimeCtx.targetDrive} · Boot ${runtimeCtx.bootDrive})`)
                  : runtimeCtx.isLive
                  ? (isKo ? `실시간 Windows (${runtimeCtx.bootDrive})` : `Live Windows (${runtimeCtx.bootDrive})`)
                  : (isKo ? `미리보기 모드 (${runtimeCtx.targetDrive})` : `Preview Mode (${runtimeCtx.targetDrive})`)}
              </span>
            </span>

            <span aria-hidden="true" className={mutedText}>·</span>

            <span className="inline-flex items-center gap-1.5">
              {!runtimeCtx.isLive ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span>{isKo ? '시뮬레이션 권한' : 'Preview Context'}</span>
                </>
              ) : isAdmin === false ? (
                <>
                  <ShieldAlert className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                  <span className={isLight ? 'text-amber-800 font-semibold' : 'text-amber-300 font-semibold'}>
                    {isKo ? '표준 사용자 (스캔 가능 · 일부 복구 제한)' : 'Standard User (Scan OK · Admin for fixes)'}
                  </span>
                </>
              ) : isAdmin === true ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>{isKo ? '관리자 권한 준비' : 'Admin Elevated'}</span>
                </>
              ) : (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 opacity-70" />
                  <span>{isKo ? '권한 확인 중' : 'Checking Elevation'}</span>
                </>
              )}
            </span>

            <span aria-hidden="true" className={mutedText}>·</span>

            <span className={`inline-flex items-center gap-1.5 font-mono tabular-nums ${mutedText}`}>
              <span>
                {!runtimeCtx.isLive
                  ? (isKo ? '웹 미리보기 프로브' : 'Web Preview Probes')
                  : !isBootstrapReady
                  ? (isKo ? '엔진 초기화 중...' : 'Bootstrapping Engine...')
                  : hasPowerShell === false
                  ? (isKo ? 'CMD 폴백 엔진' : 'CMD Fallback')
                  : (isKo ? 'PowerShell + DISM 준비' : 'PowerShell + DISM Ready')}
              </span>
            </span>
          </div>

          {/* Target OS Drive Selector + Re-detect + Startup Auto-Scan Opt-In */}
          <div className="flex flex-wrap items-center gap-2 xl:justify-end">
            <div className="inline-flex items-center gap-1.5">
              <label
                htmlFor="autoscan-target-drive"
                className={`text-[11px] font-semibold whitespace-nowrap ${mutedText}`}
              >
                {isKo ? '대상 OS:' : 'Target OS:'}
              </label>
              <select
                id="autoscan-target-drive"
                disabled={isBusy}
                value={targetDrive.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C'}
                onChange={(e) => setTargetDrive(e.target.value)}
                className={`px-2.5 py-1 min-h-[34px] rounded-lg border text-xs font-mono tabular-nums outline-none cursor-pointer disabled:opacity-50 ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900'
                    : 'bg-slate-900 border-white/15 text-slate-100'
                }`}
              >
                {driveOptions.map((d) => {
                  const drv = d.drive.replace(/[^A-Za-z]/g, '').toUpperCase();
                  const isBootedLive = runtimeCtx.isLive && !runtimeCtx.isWinPE && `${drv}:` === runtimeCtx.bootDrive;
                  const verTag = d.version && d.version !== 'Active' ? ` ${d.version}` : '';
                  const roleTag = isBootedLive
                    ? (isKo ? ' · 부팅됨' : ' · Booted')
                    : d.hiveReady
                    ? (isKo ? ' · 하이브 준비' : ' · Hive Ready')
                    : '';
                  return (
                    <option key={drv} value={drv}>
                      {`${drv}: ${d.name}${verTag}${roleTag}`}
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                disabled={isBusy || isRefreshingDrives}
                onClick={() => void handleRefreshDrives()}
                title={isKo ? '연결된 Windows 드라이브 볼륨 다시 찾기' : 'Re-scan fixed volumes for Windows installations'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[34px] rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshingDrives ? 'animate-spin' : ''}`} />
                <span>{isKo ? '볼륨 재탐색' : 'Refresh'}</span>
              </button>
              <button
                type="button"
                disabled={isBusy || isExecuting}
                onClick={() => void handleRunHiveAudit()}
                title={isKo ? '선택한 Windows 드라이브의 오프라인 레지스트리 하이브를 마운트해 진단합니다' : 'Mount and audit registry hives on the selected Windows drive'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[34px] rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                  isLight
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-800 hover:bg-indigo-100'
                    : 'bg-indigo-500/15 border-indigo-400/35 text-indigo-200 hover:bg-indigo-500/25'
                }`}
              >
                {isAuditingHive ? <Loader2 className="w-3 h-3 animate-spin" /> : <Database className="w-3 h-3" />}
                <span>{isKo ? '하이브 마운트 점검' : 'Hive Audit'}</span>
              </button>
            </div>

            <label
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[34px] rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                autoScanOnLaunch
                  ? isLight
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                    : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                  : isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <input
                type="checkbox"
                checked={autoScanOnLaunch}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setAutoScanOnLaunch(checked);
                  setStatusBanner({
                    id: `autoscan-opt-${Date.now()}`,
                    title: checked
                      ? (isKo ? '시작 시 자동 빠른 점검 활성화됨' : 'Startup Auto-Scan Enabled')
                      : (isKo ? '시작 시 자동 빠른 점검 해제됨' : 'Startup Auto-Scan Disabled'),
                    message: checked
                      ? (isKo
                          ? '다음 앱 실행 시 환경 감지 직후 8개 영역 빠른 점검이 자동으로 시작됩니다.'
                          : 'Next app launch will automatically start an 8-domain Quick Scan after bootstrap.')
                      : (isKo
                          ? '앱 실행 후 사용자가 직접 스캔을 시작할 때까지 대기합니다.'
                          : 'App will wait for manual scan launch on startup.'),
                    type: 'info',
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                  });
                }}
                className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
              />
              <span>{isKo ? '앱 실행 시 빠른 점검 자동 시작' : 'Auto Quick-Scan on Launch'}</span>
            </label>
          </div>
        </div>

        {/* One-Click Instant Launch Presets + Dynamic Estimated Duration */}
        <div
          className={`flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pb-3 border-b ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-mono tabular-nums min-w-0 flex-1">
            <Clock className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
            {selectedDomains.length === 0 ? (
              <span className={mutedText}>
                {isKo ? '점검할 영역을 1개 이상 선택하거나 아래 원클릭 프리셋으로 즉시 시작하세요.' : 'Select at least 1 domain or use an instant launch preset.'}
              </span>
            ) : (
              <span className={isLight ? 'text-slate-700' : 'text-slate-200'}>
                {isKo
                  ? `예상 소요: 약 ${durationEstimate.minSec === durationEstimate.maxSec ? `${durationEstimate.minSec}초` : `${durationEstimate.minSec}~${durationEstimate.maxSec}초`} · ${durationEstimate.probeCount}항목 (${selectedDomains.length}개 영역 · ${scanDepth === 'deep' ? '심층' : '빠름'})`
                  : `Est. Duration: ~${durationEstimate.minSec === durationEstimate.maxSec ? `${durationEstimate.minSec}s` : `${durationEstimate.minSec}–${durationEstimate.maxSec}s`} · ${durationEstimate.probeCount} probes (${selectedDomains.length} areas · ${scanDepth})`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 xl:justify-end">
            <span className={`text-[11px] font-semibold mr-0.5 ${mutedText}`}>
              {isKo ? '원클릭 즉시 시작:' : 'Instant Launch:'}
            </span>
            <button
              type="button"
              disabled={isBusy || isExecuting}
              onClick={() =>
                void handleStartScan({
                  depth: 'quick',
                  domains: [...ALL_SCAN_DOMAIN_IDS],
                  profileId: 'preset-quick-triage'
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                isLight
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200 hover:bg-emerald-500/25'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{isKo ? '지금 빠른 점검 시작' : 'Quick Scan Now'}</span>
            </button>
            <button
              type="button"
              disabled={isBusy || isExecuting}
              onClick={() =>
                void handleStartScan({
                  depth: 'deep',
                  domains: [...ALL_SCAN_DOMAIN_IDS],
                  profileId: 'preset-full-deep'
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                isLight
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-900 hover:bg-indigo-100'
                  : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-200 hover:bg-indigo-500/25'
              }`}
            >
              <Microscope className="w-3.5 h-3.5" />
              <span>{isKo ? '전체 심층 정밀 시작' : 'Full Deep Audit Now'}</span>
            </button>
            <button
              type="button"
              disabled={isBusy || isExecuting}
              onClick={() =>
                void handleStartScan({
                  depth: 'deep',
                  domains: ['bsod_driver'],
                  profileId: 'preset-bsod-code'
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                isLight
                  ? 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-200 hover:bg-rose-500/25'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{isKo ? '블루스크린 코드 점검' : 'BSOD Code Check'}</span>
            </button>
            <button
              type="button"
              disabled={isBusy || isExecuting}
              onClick={() =>
                void handleStartScan({
                  depth: 'deep',
                  domains: ['update_store', 'bsod_driver', 'apps_runtime', 'integrity_disk'],
                  profileId: 'custom'
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                isLight
                  ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                  : 'bg-amber-500/15 border-amber-500/35 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{isKo ? '블루스크린·업데이트·부팅 긴급' : 'BSOD, Update & Boot Now'}</span>
            </button>
          </div>
        </div>

        {/* Offline Windows Drive Selection & Registry Hive Mount Diagnostics Drawer */}
        {showHiveAudit && (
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
              setHiveBackupFeedback(null);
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
                  ? `· 수정 기준 시각(${new Date(baselineState.lastRemediationAt).toLocaleString()}) 이전 이벤트 자동 제외 (${Object.keys(baselineState.domainCutoffs).length}개 영역)`
                  : `· Filtering events prior to ${new Date(baselineState.lastRemediationAt).toLocaleString()} (${Object.keys(baselineState.domainCutoffs).length} domain(s))`}
              </span>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                void clearRemediationBaseline().then(() => {
                  resolvedPreviewKeysRef.current.clear();
                  setBaselineState(readRemediationBaseline());
                  setStatusBanner({
                    id: `autoscan-baseline-reset-${Date.now()}`,
                    title: isKo ? '수정 기준선 초기화됨' : 'Remediation Baseline Reset',
                    message: isKo
                      ? '이제 다음 스캔부터 수정 전 과거 이벤트 로그를 모두 포함하여 원본 상태로 점검합니다.'
                      : 'Next scan will inspect raw historical event logs without pre-fix filtering.',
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
        {showBsodLookup && (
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

        {/* Scan Profiles Bar (Built-in Presets & Custom User Profiles) */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`text-xs font-semibold mr-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                {isKo ? '스캔 프로필:' : 'Scan Profile:'}
              </span>
              {scanProfiles.map((prof) => {
                const isSelected = activeProfileId === prof.id;
                return (
                  <div key={prof.id} className="inline-flex items-center">
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-pressed={isSelected}
                      onClick={() => applyProfile(prof)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                        !prof.isPreset ? 'rounded-l-lg' : 'rounded-lg'
                      } ${
                        isSelected
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : isLight
                          ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span>{isKo ? prof.nameKo : prof.nameEn}</span>
                      <span className="font-mono text-[10px] opacity-75">
                        {prof.depth === 'deep' ? (isKo ? '심층' : 'Deep') : (isKo ? '빠름' : 'Quick')}·{prof.domains.length}
                      </span>
                    </button>
                    {!prof.isPreset && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteCustomProfile(prof.id)}
                        aria-label={isKo ? `${prof.nameKo} 프로필 삭제` : `Delete ${prof.nameEn}`}
                        className={`px-1.5 py-1 min-h-[32px] border-y border-r rounded-r-lg text-xs cursor-pointer transition-colors ${
                          isLight
                            ? 'bg-slate-50 border-slate-300 text-slate-500 hover:text-rose-600 hover:bg-rose-50'
                            : 'bg-white/5 border-white/15 text-slate-400 hover:text-rose-400 hover:bg-rose-950/30'
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}

              {!showProfileForm ? (
                <button
                  type="button"
                  disabled={isBusy || selectedDomains.length === 0}
                  onClick={() => setShowProfileForm(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] rounded-lg border border-dashed text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'border-white/20 text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>{isKo ? '현재 설정 저장' : 'Save Profile'}</span>
                </button>
              ) : (
                <form onSubmit={handleSaveCustomProfile} className="inline-flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    placeholder={isKo ? '프로필 이름 (예: 주간 점검)' : 'Profile name'}
                    maxLength={28}
                    autoFocus
                    className={`px-2.5 py-1 min-h-[32px] w-44 rounded-lg border text-xs outline-none ${
                      isLight
                        ? 'bg-white border-indigo-400 text-slate-900 placeholder:text-slate-400'
                        : 'bg-slate-950 border-indigo-400 text-slate-100 placeholder:text-slate-500'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={!newProfileName.trim()}
                    className="px-2.5 py-1 min-h-[32px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isKo ? '저장' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileForm(false);
                      setNewProfileName('');
                    }}
                    className={`px-2 py-1 min-h-[32px] rounded-lg border text-xs cursor-pointer ${
                      isLight ? 'border-slate-300 text-slate-600' : 'border-white/15 text-slate-400'
                    }`}
                  >
                    {isKo ? '취소' : 'Cancel'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>

        {/* 8-Domain Scope Checkboxes */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`text-xs font-semibold min-w-0 flex-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              {isKo ? '점검 대상 영역 선택' : 'Select Scan Scope'}
              <span className={`ml-2 font-normal ${mutedText}`}>
                · {scanDepth === 'deep'
                  ? (isKo
                      ? `심층(${probeCounts.deep}항목${skipHeavyChecks ? ' · DISM/WMI 제외' : ''}): 8개 영역 전체 · 블루스크린(BSOD)·EFI/BCD·드라이버·보안 정밀 점검`
                      : `Deep (${probeCounts.deep} probes${skipHeavyChecks ? ' · DISM/WMI skipped' : ''}): All 8 areas including BSOD, EFI/BCD, drivers & security`)
                  : (isKo
                      ? `빠른 점검(${probeCounts.quick}항목): 업데이트 · 게이트웨이 · 블루스크린(BSOD) · 앱 충돌 · 디스크 · 빠른 시작 · 주변장치 · 보안`
                      : `Quick (${probeCounts.quick} probes): Update, Gateway, BSOD, App crashes, Disk, Fast Startup, Peripherals & Security`)}
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {scanDepth === 'deep' && (
                <label
                  title={
                    isKo
                      ? '소요 시간이 긴 DISM 저장소 검사 및 WMI 일관성 검증을 건너뛰고 나머지 심층 항목을 빠르게 점검합니다.'
                      : 'Skip time-consuming DISM store check and WMI verification for a faster deep scan.'
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[28px] rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    skipHeavyChecks
                      ? isLight
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                      : isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                  } ${isBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={skipHeavyChecks}
                    disabled={isBusy}
                    onChange={(e) => setSkipHeavyChecks(e.target.checked)}
                    className="w-3.5 h-3.5 accent-amber-600 rounded cursor-pointer"
                  />
                  <span>{isKo ? 'DISM·WMI 고속 제외' : 'Skip DISM/WMI'}</span>
                </label>
              )}
              <button
                type="button"
                onClick={handleToggleAllScopeProbes}
                className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[28px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                }`}
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${allScopeProbesExpanded ? 'rotate-180' : ''}`}
                />
                <span>
                  {allScopeProbesExpanded
                    ? (isKo ? '세부 항목 접기' : 'Hide Probes')
                    : (isKo ? '세부 항목 펼치기' : 'Show Probes')}
                </span>
              </button>
              <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
                {isKo ? `${selectedDomains.length} / ${SCAN_DOMAINS_META.length} 영역 선택됨` : `${selectedDomains.length} / ${SCAN_DOMAINS_META.length} selected`}
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleToggleAllDomains}
                className={`px-2.5 py-1 min-h-[28px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                }`}
              >
                {allDomainsSelected
                  ? (isKo ? '전체 해제' : 'Clear All')
                  : (isKo ? '전체 선택' : 'Select All')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-start">
            {SCAN_DOMAINS_META.map((dom) => {
              const checked = selectedDomains.includes(dom.id);
              const isExpanded = Boolean(expandedScopeDomains[dom.id]);
              const domProbes = getDomainProbeSpecs(dom.id, scanDepth, skipHeavyChecks);
              return (
                <div
                  key={dom.id}
                  className={`rounded-xl border transition-colors ${
                    checked
                      ? isLight
                        ? 'bg-emerald-50/70 border-emerald-400 text-slate-900'
                        : 'bg-emerald-950/30 border-emerald-500/40 text-slate-100'
                      : isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-600'
                      : 'bg-slate-950/50 border-white/10 text-slate-400'
                  } ${isBusy ? 'opacity-70' : ''}`}
                >
                  <label
                    className={`flex items-start gap-2.5 p-3 pb-2 ${
                      isBusy ? 'cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isBusy}
                      onChange={() => toggleDomain(dom.id)}
                      className="mt-0.5 w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold leading-snug">{isKo ? dom.titleKo : dom.titleEn}</div>
                      <p className={`text-[11px] mt-0.5 leading-snug ${mutedText}`}>{isKo ? dom.descKo : dom.descEn}</p>
                    </div>
                  </label>
                  <div
                    className={`px-3 pb-2 flex items-center justify-between text-[11px] ${mutedText}`}
                  >
                    <span className="font-mono tabular-nums">
                      {isKo ? `${domProbes.length}개 항목` : `${domProbes.length} probes`}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleScopeDomainDetails(dom.id)}
                      className={`inline-flex items-center gap-1 py-0.5 px-1.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                        isLight
                          ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                          : 'text-slate-300 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span>{isExpanded ? (isKo ? '접기' : 'Hide') : (isKo ? '항목 보기' : 'Details')}</span>
                      <ChevronDown
                        className={`w-3 h-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>
                  {isExpanded && (
                    <div
                      className={`px-3 py-2 border-t text-[11px] space-y-1 max-h-52 overflow-y-auto ${
                        isLight ? 'border-slate-200/80 bg-white/60' : 'border-white/10 bg-slate-950/40'
                      }`}
                    >
                      {domProbes.map((probe) => (
                        <div key={probe.checkId} className="flex items-start justify-between gap-2 leading-snug">
                          <span className="min-w-0 break-words">
                            · {isKo ? probe.labelKo : probe.labelEn}
                          </span>
                        </div>
                      ))}
                      {skipHeavyChecks && scanDepth === 'deep' && dom.id === 'integrity_disk' && (
                        <div className={`pt-1 text-[10.5px] ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                          {isKo ? '· DISM · WMI 정밀 검사 고속 제외됨' : '· DISM & WMI checks skipped for speed'}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Post-Reboot OS Stabilization Countdown Card */}
        {stabilizeWait && (() => {
          const pct = Math.max(
            6,
            Math.min(100, Math.round(((stabilizeWait.totalSec - stabilizeWait.remainingSec) / Math.max(1, stabilizeWait.totalSec)) * 100))
          );
          return (
            <div
              role="status"
              aria-live="polite"
              className={`p-4 rounded-xl border space-y-3 ${
                isLight ? 'bg-amber-50/75 border-amber-300 text-slate-900' : 'bg-amber-950/25 border-amber-500/35 text-slate-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Clock className={`w-4 h-4 mt-0.5 shrink-0 animate-pulse ${isLight ? 'text-amber-700' : 'text-amber-300'}`} />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-bold">
                      {isKo ? 'Windows 서비스·로그 안정화 대기 중' : 'Waiting for Windows Boot Stabilization'}
                    </div>
                    <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                      {isKo
                        ? '재부팅 직후 지연 시작 서비스·이벤트 로그·시스템 기록이 정상 반영될 때까지 잠시 대기한 뒤 후속 작업을 시작합니다.'
                        : 'Allowing delayed services, event logs, and installers to flush after reboot before continuing.'}
                    </p>
                    <div className={`text-[11px] font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 ${mutedText}`}>
                      {stabilizeWait.uptimeSec !== null && (
                        <span>
                          {isKo ? `부팅 경과 ${stabilizeWait.uptimeSec}초` : `Boot uptime ${stabilizeWait.uptimeSec}s`}
                        </span>
                      )}
                      {stabilizeWait.uptimeSec !== null && stabilizeWait.trustedInstallerRunning && (
                        <span aria-hidden="true">·</span>
                      )}
                      {stabilizeWait.trustedInstallerRunning && (
                        <span className={isLight ? 'text-amber-800 font-semibold' : 'text-amber-300 font-semibold'}>
                          {isKo ? 'TrustedInstaller 활성' : 'TrustedInstaller active'}
                        </span>
                      )}
                      {(stabilizeWait.uptimeSec !== null || stabilizeWait.trustedInstallerRunning) && (
                        <span aria-hidden="true">·</span>
                      )}
                      <span>
                        {stabilizeWait.hasRemainingFixes
                          ? (isKo ? '다음: 잔여 복구 및 재검증' : 'Next: Queued fixes & verification')
                          : (isKo ? '다음: 해결 여부 자동 재검증' : 'Next: Verification rescan')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className={`text-sm font-mono tabular-nums font-bold ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                    {isKo ? `${stabilizeWait.remainingSec}초 남음` : `${stabilizeWait.remainingSec}s left`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      skipStabilizeWaitRef.current = true;
                    }}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isLight
                        ? 'bg-white border-amber-400 text-amber-900 hover:bg-amber-100'
                        : 'bg-amber-500/20 border-amber-400/50 text-amber-100 hover:bg-amber-500/35'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>
                      {stabilizeWait.hasRemainingFixes
                        ? (isKo ? '대기 건너뛰고 바로 시작' : 'Skip Wait & Start')
                        : (isKo ? '바로 재검증 시작' : 'Start Verification Now')}
                    </span>
                  </button>
                </div>
              </div>

              <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-amber-200/70' : 'bg-white/10'}`}>
                <div
                  className="h-full bg-amber-500 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })()}

        {/* Scanning / Verifying Progress Bar + Live Parallel Domain Matrix & Elapsed Timer */}
        {(phase === 'scanning' || phase === 'verifying') && (() => {
          const activeList = scanProgress.activeDomains.length > 0
            ? scanProgress.activeDomains
            : scanProgress.currentDomain
            ? [scanProgress.currentDomain]
            : [];
          const activeNames = activeList
            .map((id) => {
              const m = SCAN_DOMAINS_META.find((d) => d.id === id);
              return m ? (isKo ? m.titleKo.split('·')[0].trim() : m.titleEn.split(',')[0].trim()) : id;
            })
            .join(', ');
          const orderedTargets = scanningDomainsOrder.length > 0 ? scanningDomainsOrder : selectedDomains;
          const completedByDomain = new Map(streamingDomains.map((sd) => [sd.domain, sd]));

          return (
            <div
              role="status"
              aria-live="polite"
              className={`p-4 rounded-xl border space-y-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 font-semibold min-w-0">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-500 shrink-0" />
                  <span className="truncate">
                    {phase === 'verifying'
                      ? (isKo ? '해결 후 병렬 재검증 중' : 'Verification rescan')
                      : (isKo ? '병렬 점검 진행 중' : 'Parallel scan running')}
                    {activeNames ? `: ${activeNames}` : ''}
                  </span>
                </span>
                <div className="inline-flex items-center gap-2.5 font-mono tabular-nums shrink-0">
                  <span className={`text-[11px] ${mutedText}`}>
                    {isKo ? `경과 ${formatElapsedTimer(scanElapsedMs)}` : `Elapsed ${formatElapsedTimer(scanElapsedMs)}`}
                  </span>
                  <span aria-hidden="true" className={mutedText}>·</span>
                  <span className="font-bold">
                    {scanProgress.percent}% ({scanProgress.completedCount}/{scanProgress.totalCount})
                  </span>
                </div>
              </div>

              <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
                <div
                  className="h-full bg-emerald-500 transition-all duration-150"
                  style={{ width: `${Math.max(8, scanProgress.percent)}%` }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                {orderedTargets.map((domId) => {
                  const meta = SCAN_DOMAINS_META.find((m) => m.id === domId);
                  const shortTitle = meta
                    ? isKo
                      ? meta.titleKo.split('·')[0].trim()
                      : meta.titleEn.split(',')[0].trim()
                    : domId;
                  const completed = completedByDomain.get(domId);
                  const state = completed
                    ? 'done'
                    : scanProgress.domainStates[domId] || 'pending';

                  return (
                    <div
                      key={domId}
                      className={`px-3 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 transition-colors ${
                        state === 'done'
                          ? isLight
                            ? 'bg-white border-emerald-300 text-slate-900'
                            : 'bg-slate-900 border-emerald-500/35 text-slate-100'
                          : state === 'running'
                          ? isLight
                            ? 'bg-indigo-50/70 border-indigo-300 text-indigo-950'
                            : 'bg-indigo-950/35 border-indigo-500/40 text-indigo-100'
                          : isLight
                          ? 'bg-white/70 border-slate-200 text-slate-500'
                          : 'bg-slate-900/50 border-white/10 text-slate-400'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        {state === 'done' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : state === 'running' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 opacity-55 shrink-0" />
                        )}
                        <span className="truncate font-semibold">{shortTitle}</span>
                      </span>
                      <span
                        className={`font-mono tabular-nums shrink-0 font-bold ${
                          completed
                            ? completed.issues.length > 0
                              ? isLight
                                ? 'text-amber-700'
                                : 'text-amber-300'
                              : isLight
                              ? 'text-emerald-700'
                              : 'text-emerald-400'
                            : ''
                        }`}
                      >
                        {completed
                          ? `${completed.healthyCount}/${completed.totalChecks}${completed.issues.length > 0 ? ` · ${completed.issues.length}!` : ''}`
                          : state === 'running'
                          ? (isKo ? '점검 중' : 'Running')
                          : (isKo ? '대기' : 'Queued')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Active Batch Remediation Progress Bar */}
        {phase === 'applying' && applyProgress && (
          <div
            role="status"
            aria-live="polite"
            className={`p-4 rounded-xl border space-y-2.5 ${
              isLight ? 'bg-indigo-50/70 border-indigo-300 text-indigo-950' : 'bg-indigo-950/35 border-indigo-500/35 text-indigo-100'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-2 min-w-0">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0" />
                <span className="truncate">
                  {isKo ? `해결 적용 중: ${applyProgress.currentTitle}` : `Applying fix: ${applyProgress.currentTitle}`}
                </span>
              </span>
              <span className="font-mono tabular-nums shrink-0">
                {applyProgress.currentIndex}/{applyProgress.totalCount}
              </span>
            </div>
            <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-indigo-200' : 'bg-white/10'}`}>
              <div
                className="h-full bg-indigo-500 transition-all duration-150"
                style={{ width: `${Math.round((applyProgress.currentIndex / applyProgress.totalCount) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Post-Apply Verification Result Summary (Before → After Count, Historical Cutoff & Per-Item Audit) */}
        {phase === 'verified' && verifySummary && (
          <div
            role="status"
            aria-live="polite"
            className={`p-4 rounded-xl border space-y-3 ${
              verifySummary.afterCount === 0 &&
              verifySummary.itemAudits.every((a) => a.outcome === 'resolved')
                ? isLight
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-100'
                : isLight
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-amber-950/40 border-amber-500/40 text-amber-100'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                {verifySummary.afterCount === 0 &&
                verifySummary.itemAudits.every((a) => a.outcome === 'resolved') ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-bold">
                    {verifySummary.isPostReboot
                      ? (isKo ? '재부팅 후 작업 결과 및 해결 여부 확인 리포트' : 'Post-Reboot Verification & Resolution Audit')
                      : (isKo ? '적용 및 자동 재검증 결과 리포트' : 'Auto-Fix & Verification Rescan Summary')}
                  </div>
                  <p className="text-xs font-mono tabular-nums">
                    {isKo
                      ? `오류: ${verifySummary.beforeCount}건 → ${verifySummary.afterCount}건 (${verifySummary.resolvedCount}건 해소) · 건강도: ${verifySummary.beforeScore}/100 → ${verifySummary.afterScore}/100 (${verifySummary.afterScore - verifySummary.beforeScore >= 0 ? `+${verifySummary.afterScore - verifySummary.beforeScore}` : verifySummary.afterScore - verifySummary.beforeScore}점) · 성공 ${verifySummary.appliedCount}건${verifySummary.failedCount > 0 ? `, 실패 ${verifySummary.failedCount}건` : ''}`
                      : `Issues: ${verifySummary.beforeCount} → ${verifySummary.afterCount} (${verifySummary.resolvedCount} resolved) · Health: ${verifySummary.beforeScore} → ${verifySummary.afterScore} · Applied ${verifySummary.appliedCount}${verifySummary.failedCount > 0 ? `, Failed ${verifySummary.failedCount}` : ''}`}
                  </p>
                  {(verifySummary.historicalExcludedCount > 0 || verifySummary.baselineCutoffIso) && (
                    <p className={`text-[11px] font-medium ${isLight ? 'text-sky-800' : 'text-sky-300'}`}>
                      {verifySummary.historicalExcludedCount > 0
                        ? (isKo
                            ? `과거 이벤트 오진 방지 적용: 수정 적용 시각 이전의 기존 오류 로그 ${verifySummary.historicalExcludedCount}건을 제외하고 재부팅 이후 상태만 판정했습니다.`
                            : `False-positive protection: excluded ${verifySummary.historicalExcludedCount} pre-fix historical event(s); evaluated post-fix/post-reboot state only.`)
                        : (isKo
                            ? `과거 이벤트 오진 방지 기준선 적용됨 (${new Date(verifySummary.baselineCutoffIso!).toLocaleString()} 이후 발생분만 점검)`
                            : `Baseline cutoff applied (evaluating events after ${new Date(verifySummary.baselineCutoffIso!).toLocaleString()})`)}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {verifySummary.itemAudits.length > 0 && (
              <div
                className={`pt-2.5 border-t space-y-1.5 ${
                  isLight ? 'border-black/10' : 'border-white/10'
                }`}
              >
                <div className="text-[11px] font-bold opacity-80">
                  {isKo
                    ? `항목별 해결 검증 내역 (${verifySummary.itemAudits.filter((a) => a.outcome === 'resolved').length}/${verifySummary.itemAudits.length}건 해결 확인)`
                    : `Per-Item Resolution Audit (${verifySummary.itemAudits.filter((a) => a.outcome === 'resolved').length}/${verifySummary.itemAudits.length} Confirmed Resolved)`}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {verifySummary.itemAudits.map((audit) => {
                    const isResolved = audit.outcome === 'resolved';
                    const isFailed = audit.outcome === 'failed';
                    return (
                      <div
                        key={`${audit.id}-${audit.fixKey}`}
                        className={`p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                          isResolved
                            ? isLight
                              ? 'bg-white/85 border-emerald-200 text-slate-900'
                              : 'bg-slate-950/60 border-emerald-500/30 text-slate-100'
                            : isFailed
                            ? isLight
                              ? 'bg-rose-50 border-rose-200 text-rose-950'
                              : 'bg-rose-950/35 border-rose-500/35 text-rose-100'
                            : isLight
                            ? 'bg-white/85 border-amber-200 text-amber-950'
                            : 'bg-slate-950/60 border-amber-500/30 text-amber-100'
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {isResolved ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          ) : isFailed ? (
                            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-bold truncate">
                              {isKo ? audit.titleKo : audit.titleEn}
                            </div>
                            <div className={`text-[11px] leading-snug ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                              {isKo ? audit.detailKo : audit.detailEn}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap shrink-0 ${
                            isResolved
                              ? isLight
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-emerald-500/20 text-emerald-300'
                              : isFailed
                              ? isLight
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-rose-500/20 text-rose-300'
                              : isLight
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {isResolved
                            ? (isKo ? '해결 확인' : 'Resolved')
                            : isFailed
                            ? (isKo ? '적용 실패' : 'Failed')
                            : (isKo ? '추가 점검 필요' : 'Still Detected')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Persistent Reboot Guidance & Auto-Resume Action Banner */}
        {(pendingRebootNotice || report?.telemetry?.pendingReboot) && (
          <div
            role="region"
            aria-label={isKo ? '재부팅 안내 및 이어서 작업' : 'Reboot Guidance & Continuation'}
            className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
              isLight
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-amber-950/35 border-amber-500/40 text-amber-100'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <RotateCcw className={`w-5 h-5 shrink-0 mt-0.5 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
              <div className="space-y-0.5 min-w-0">
                <div className="text-sm font-bold">
                  {pendingRebootNotice
                    ? (isKo ? '재부팅 안내 · 변경 반영 및 자동 이어서 작업 대기 중' : 'Reboot Guidance · Changes & Continuation Pending')
                    : (isKo ? 'Windows OS 재부팅 대기 플래그 감지됨' : 'Windows Pending Reboot Detected')}
                </div>
                <p className={`text-xs ${isLight ? 'text-amber-900/90' : 'text-amber-200/85'}`}>
                  {pendingRebootNotice
                    ? pendingRebootNotice.remainingIssues.length > 0
                      ? (isKo
                          ? `적용 완료 ${pendingRebootNotice.completedFixes.filter((f) => f.succeeded).length}건 · 재부팅 후 남은 복구 ${pendingRebootNotice.remainingIssues.length}건 및 재검증이 자동 이어집니다.`
                          : `${pendingRebootNotice.completedFixes.filter((f) => f.succeeded).length} applied · ${pendingRebootNotice.remainingIssues.length} queued fix(es) and rescan will auto-resume after reboot.`)
                      : (isKo
                          ? `적용 완료 ${pendingRebootNotice.completedFixes.filter((f) => f.succeeded).length}건 · 재부팅 후 자동 복귀 및 검증을 완료합니다.`
                          : `${pendingRebootNotice.completedFixes.filter((f) => f.succeeded).length} applied · Reboot to finalize changes and auto-verify.`)
                    : (isKo
                        ? '시스템 업데이트 또는 드라이버 변경으로 인해 Windows가 재부팅을 기다리고 있습니다. 자동 재부팅 및 이어서 점검을 시작할 수 있습니다.'
                        : 'Windows has a pending system reboot flag. Start guided reboot to finalize pending OS updates and verify health.')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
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
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isKo ? '재부팅 안내 · 자동 재부팅' : 'Open Reboot Guidance'}</span>
            </button>
          </div>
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
            <div
              role="tablist"
              aria-label={isKo ? '진단 결과 보기 전환' : 'Diagnostic Results View'}
              className={`flex flex-wrap items-center justify-between gap-2 p-1 rounded-xl border ${
                isLight ? 'bg-slate-100/80 border-slate-200' : 'bg-slate-950/70 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultsViewTab === 'summary'}
                  onClick={() => setResultsViewTab('summary')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    resultsViewTab === 'summary'
                      ? isLight
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'bg-indigo-600 text-white'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{isKo ? '요약 (기본)' : 'Summary'}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultsViewTab === 'details'}
                  onClick={() => setResultsViewTab('details')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    resultsViewTab === 'details'
                      ? isLight
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'bg-indigo-600 text-white'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>
                    {isKo
                      ? `상세 문제 · 8대 영역 (${activeReportIssues.length})`
                      : `Details & Audit (${activeReportIssues.length})`}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultsViewTab === 'recovery'}
                  onClick={() => setResultsViewTab('recovery')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    resultsViewTab === 'recovery'
                      ? isLight
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'bg-indigo-600 text-white'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>{isKo ? '백업 롤백 · WinPE 복구' : 'Rollback & WinPE Boot'}</span>
                </button>
              </div>
              <span className={`px-2 text-[11px] font-mono tabular-nums ${mutedText}`}>
                {report.overallHealthScore}/100 · {report.totalHealthy}/{report.totalChecks}
              </span>
            </div>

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
              />
            )}

            {resultsViewTab === 'recovery' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <RotateCcw className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{isKo ? '자동 백업 · 원클릭 롤백' : 'Pre-Batch Rollback'}</span>
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    {isKo
                      ? `보관된 스냅샷 ${rollbackSnapshots.length}건 · 일괄 복구 직전 레지스트리(.reg)와 서비스 시작유형을 안전하게 되돌릴 수 있습니다.`
                      : `${rollbackSnapshots.length} snapshot(s) stored · Revert .reg keys & service states in one click.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowRollbackDrawer(true)}
                    className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition-colors"
                  >
                    {isKo ? '롤백 관리자 열기' : 'Open Rollback Manager'}
                  </button>
                </div>

                <div
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    isLight ? 'bg-amber-50/50 border-amber-200' : 'bg-amber-950/20 border-amber-500/30'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <HardDrive className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>{isKo ? 'WinPE EFI/BCD · 드라이버 제거' : 'WinPE EFI/BCD & Drivers'}</span>
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    {isKo
                      ? `대상 ${report.targetDrive || 'C:'} 기준 GPT EFI 파티션 마운트·BCD 재구축 및 문제 oem*.inf 드라이버 제거를 수행합니다.`
                      : `Rebuild UEFI/BIOS BCD bootloader on ${report.targetDrive || 'C:'} and remove problematic oem*.inf drivers.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowWinpeBootDrawer(true)}
                    className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white cursor-pointer transition-colors"
                  >
                    {isKo ? '부트 · 드라이버 복구 열기' : 'Open Boot & Driver Tools'}
                  </button>
                </div>

                <div
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <Database className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>{isKo ? '오프라인 하이브 마운트 점검' : 'Offline Hive Mount Audit'}</span>
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    {isKo
                      ? 'SYSTEM·SOFTWARE 오프라인 하이브를 마운트해 잠긴 부팅 설정과 손상 키를 직접 복구합니다.'
                      : 'Mount offline SYSTEM/SOFTWARE registry hives to audit and repair unbootable OS keys.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRunHiveAudit()}
                    className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer transition-colors"
                  >
                    {isKo ? '하이브 마운트 점검 실행' : 'Run Offline Hive Audit'}
                  </button>
                </div>
              </div>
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
      {previewCommandModal && (() => {
        const modalIssues = previewCommandModal.issues;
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
        const isInspectOnly = previewCommandModal.mode === 'inspect';

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isKo ? '명령어 미리보기 및 안전 확인' : 'Command Preview & Safety Confirmation'}
            onClick={() => setPreviewCommandModal(null)}
            className="fixed inset-0 z-[99990] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-3xl max-h-[85vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col cursor-default ${
                isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
              }`}
            >
              <div className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'}`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <Terminal className={`w-5 h-5 shrink-0 ${hasCautionItems ? 'text-amber-500' : 'text-indigo-400'}`} />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold truncate">
                      {isInspectOnly
                        ? (isKo ? 'PowerShell 실행 명령 미리보기 및 수동 복사' : 'PowerShell Script Preview & Copy')
                        : (isKo
                            ? `주의 필요 항목 포함 실행 확인 (${modalIssues.length}건)`
                            : `Confirm Fix Execution (${modalIssues.length} item(s))`)}
                    </h3>
                    <p className={`text-[11px] font-mono ${mutedText}`}>
                      {activeSpecCtx.isLive && activeSpecCtx.isWinPE
                        ? (isKo ? `실행 대상: WinPE 오프라인 (${activeSpecCtx.targetDrive})` : `Target: WinPE Offline (${activeSpecCtx.targetDrive})`)
                        : activeSpecCtx.isLive && activeSpecCtx.isOfflineTarget
                        ? (isKo ? `실행 대상: 멀티 부팅 오프라인 (${activeSpecCtx.targetDrive})` : `Target: Multi-Boot Offline (${activeSpecCtx.targetDrive})`)
                        : activeSpecCtx.isLive
                        ? (isKo ? `실행 대상: 실시간 Windows OS (${activeSpecCtx.targetDrive})` : `Target: Live Windows OS (${activeSpecCtx.targetDrive})`)
                        : (isKo ? '실행 환경: 미리보기 시뮬레이션' : 'Target: Preview Simulation')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewCommandModal(null)}
                  aria-label={isKo ? '닫기' : 'Close'}
                  className={`p-1.5 rounded-lg cursor-pointer ${isLight ? 'text-slate-500 hover:bg-slate-200' : 'text-slate-400 hover:bg-white/10'}`}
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
                  <div className={`p-3 rounded-xl border space-y-1.5 text-xs ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'}`}>
                    <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={previewCommandModal.autoBackupRegistry}
                        onChange={(e) =>
                          setPreviewCommandModal((prev) =>
                            prev ? { ...prev, autoBackupRegistry: e.target.checked } : prev
                          )
                        }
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
                                ? (isKo ? ` · ${spec.targetDrive} 오프라인 전용 명령` : ` · Offline ${spec.targetDrive}`)
                                : offlineBlocked
                                ? (isKo ? ` · 부팅 후 실행 필요` : ` · Requires live OS`)
                                : ''}
                            </div>
                          </div>
                          {spec?.cmd && (
                            <button
                              type="button"
                              onClick={() => handleCopyCommand(`modal-${iss.id}`, spec.cmd)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              {copiedCmdKey === `modal-${iss.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedCmdKey === `modal-${iss.id}` ? (isKo ? '복사됨' : 'Copied') : (isKo ? '명령 복사' : 'Copy')}</span>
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

              <div className={`px-5 py-3.5 border-t flex items-center justify-end gap-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'}`}>
                <button
                  type="button"
                  onClick={() => setPreviewCommandModal(null)}
                  className={`px-4 py-2 min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer ${
                    isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {isKo ? '닫기' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={isBusy || isExecuting}
                  onClick={async () => {
                    const pending = previewCommandModal;
                    setPreviewCommandModal(null);
                    if (pending.mode === 'batch') {
                      await executeBatchAndVerify(pending.issues, pending.autoBackupRegistry);
                    } else if (pending.issues[0]) {
                      await executeSingleIssueDirect(pending.issues[0], pending.autoBackupRegistry);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    {previewCommandModal.mode === 'batch'
                      ? (isKo ? `확인 후 ${modalIssues.length}개 적용 및 재스캔` : `Confirm & Apply (${modalIssues.length})`)
                      : (isKo ? '확인 후 복구 실행' : 'Confirm & Run Fix')}
                  </span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
};

export default AutoDiagnosticsPanel;
