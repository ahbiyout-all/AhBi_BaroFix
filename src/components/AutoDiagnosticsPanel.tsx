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
  formatDiagnosticReportJson,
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
  matchWizardIssuesForBsod,
  matchWizardIssuesForDiagnosticEvent,
  matchWizardIssuesForScanIssue
} from '@/services/wizardKnowledgeService';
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
  Info,
  Loader2,
  ShieldCheck,
  HelpCircle,
  RefreshCw,
  ChevronDown,
  Download,
  Copy,
  Check,
  Zap,
  Microscope,
  EyeOff,
  RotateCcw,
  Terminal,
  History,
  Search,
  Trash2,
  X,
  BookOpen,
  BookmarkPlus,
  GitCompare,
  Layers,
  HardDrive,
  Clock,
  Cpu,
  ShieldAlert,
  Database,
  XCircle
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

  const [ignoredIssueIds, setIgnoredIssueIds] = useState<string[]>(() => getIgnoredIssueIds());
  const [showIgnored, setShowIgnored] = useState<boolean>(false);

  const [expandedAuditDomains, setExpandedAuditDomains] = useState<Record<string, boolean>>({});
  const [auditAbnormalOnly, setAuditAbnormalOnly] = useState<boolean>(false);
  const [expandedTechIds, setExpandedTechIds] = useState<Record<string, boolean>>({});

  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [domainFilter, setDomainFilter] = useState<DomainFilter>('all');
  const [issueSearch, setIssueSearch] = useState<string>('');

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
    const defaultSelected = activeIssues.filter((i) => i.safeToBatch).map((i) => i.id);
    setSelectedIssueIds(defaultSelected.length > 0 ? defaultSelected : activeIssues.map((i) => i.id));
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
          setSelectedIssueIds(afterActiveIssues.filter((i) => i.safeToBatch).map((i) => i.id));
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

  const handleExportJson = () => {
    if (!report) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      formatDiagnosticReportJson(report, activeComparisonDiff),
      `AhBi_BaroFix_Diagnostic_Data_${dateStamp}.json`,
      'application/json;charset=utf-8'
    );
    setStatusBanner({
      id: `autoscan-export-json-${Date.now()}`,
      title: isKo ? 'JSON 진단 데이터 저장됨' : 'JSON Telemetry Exported',
      message: isKo
        ? `구조화된 진단 결과(${report.totalChecks}개 항목)를 .json 파일로 다운로드했습니다.`
        : `Downloaded structured JSON diagnostic report.`,
      type: 'success',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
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
    setSelectedIssueIds(activeReportIssues.map((i) => i.id));
  };

  const selectSafeIssues = () => {
    setSelectedIssueIds(activeReportIssues.filter((i) => i.safeToBatch).map((i) => i.id));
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

    await runRegistryBackupIfRequested([issue], shouldBackupRegistry);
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

    await runRegistryBackupIfRequested(orderedIssues, shouldBackupRegistry);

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
      setSelectedIssueIds(afterActiveIssues.filter((i) => i.safeToBatch).map((i) => i.id));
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

  const baselineCandidates = useMemo(
    () => (report ? scanHistory.filter((h) => h.id !== report.id) : []),
    [report, scanHistory]
  );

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
        {showHistory && scanHistory.length > 0 && (
          <div
            className={`p-4 rounded-xl border space-y-3 ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold">
                {isKo ? '최근 윈도우 자동 스캔 이력' : 'Recent Auto-Scan History'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setScanHistory(clearScanHistory());
                  setShowHistory(false);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Trash2 className="w-3 h-3" />
                <span>{isKo ? '기록 비우기' : 'Clear History'}</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b ${isLight ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-400'}`}>
                    <th className="py-1.5 pr-4 font-semibold">{isKo ? '시각' : 'Timestamp'}</th>
                    <th className="py-1.5 pr-4 font-semibold">{isKo ? '모드' : 'Depth'}</th>
                    <th className="py-1.5 pr-4 font-semibold">{isKo ? '건강도' : 'Health'}</th>
                    <th className="py-1.5 pr-4 font-semibold">{isKo ? '점검 수' : 'Probes'}</th>
                    <th className="py-1.5 pr-4 font-semibold">{isKo ? '발견(심각)' : 'Issues (Crit)'}</th>
                    <th className="py-1.5 pr-3 text-right font-semibold">{isKo ? '소요' : 'Duration'}</th>
                    {report && <th className="py-1.5 text-right font-semibold">{isKo ? '비교' : 'Compare'}</th>}
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {scanHistory.map((h) => {
                    const isCurrent = report?.id === h.id;
                    const isSelectedBaseline = activeBaselineEntry?.id === h.id;
                    return (
                      <tr
                        key={h.id}
                        className={`border-b last:border-b-0 ${isLight ? 'border-slate-200/70' : 'border-white/5'}`}
                      >
                        <td className="py-1.5 pr-4">{h.timestamp}</td>
                        <td className="py-1.5 pr-4">{h.scanDepth === 'deep' ? (isKo ? '심층' : 'Deep') : (isKo ? '빠름' : 'Quick')}</td>
                        <td
                          className={`py-1.5 pr-4 font-bold ${
                            h.overallHealthScore >= 90
                              ? (isLight ? 'text-emerald-700' : 'text-emerald-400')
                              : h.overallHealthScore >= 70
                              ? (isLight ? 'text-amber-700' : 'text-amber-400')
                              : (isLight ? 'text-rose-700' : 'text-rose-400')
                          }`}
                        >
                          {h.overallHealthScore}/100
                        </td>
                        <td className="py-1.5 pr-4">{h.totalChecks}</td>
                        <td className="py-1.5 pr-4">
                          {h.issueCount} ({h.criticalCount})
                        </td>
                        <td className="py-1.5 pr-3 text-right">{(h.durationMs / 1000).toFixed(1)}s</td>
                        {report && (
                          <td className="py-1.5 text-right">
                            {isCurrent ? (
                              <span className={`font-sans text-[11px] font-semibold ${mutedText}`}>
                                {isKo ? '현재' : 'Current'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setComparisonBaselineId(h.id)}
                                className={`font-sans px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${
                                  isSelectedBaseline
                                    ? 'bg-indigo-600 border-indigo-500 text-white'
                                    : isLight
                                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                    : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                                }`}
                              >
                                {isSelectedBaseline ? (isKo ? '비교 중' : 'Comparing') : (isKo ? '대조' : 'Diff')}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Collapsible BSOD Stop Code Lookup Drawer */}
        {showBsodLookup && (
          <div
            aria-label={isKo ? '블루스크린 스톱 코드 직접 조회' : 'BSOD Stop Code Lookup'}
            className={`p-4 rounded-xl border space-y-3 ${
              isLight ? 'bg-rose-50/40 border-rose-200' : 'bg-slate-950/65 border-rose-500/30'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className={`w-4 h-4 shrink-0 ${isLight ? 'text-rose-700' : 'text-rose-400'}`} />
                <h3 className="text-xs font-bold">
                  {isKo
                    ? `블루스크린(BSOD) 스톱 코드 직접 조회 · 원인 & 복구 매핑 (${bsodCatalogCount}종 수록)`
                    : `BSOD Stop Code Lookup & Quick Fix Mapper (${bsodCatalogCount} codes)`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBsodLookup(false)}
                className={`p-1 rounded-lg border text-xs cursor-pointer ${
                  isLight ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                }`}
                aria-label={isKo ? '블루스크린 코드 조회 닫기' : 'Close BSOD lookup'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={bsodLookupQuery}
                onChange={(e) => setBsodLookupQuery(e.target.value)}
                placeholder={
                  isKo
                    ? '스톱 코드 또는 심볼 검색 (예: 0x00000116, 124, CRITICAL_PROCESS_DIED, MEMORY, 0xC000021A)...'
                    : 'Search BSOD hex code or symbol (e.g. 0x00000116, 124, CRITICAL_PROCESS_DIED)...'
                }
                aria-label={isKo ? '블루스크린 스톱 코드 검색어' : 'BSOD Stop Code search query'}
                className={`w-full pl-8 pr-8 py-2 min-h-[36px] rounded-lg border text-xs outline-none ${
                  isLight
                    ? 'bg-white border-rose-200 text-slate-900 placeholder:text-slate-400 focus:border-rose-400'
                    : 'bg-slate-900 border-white/15 text-slate-100 placeholder:text-slate-500 focus:border-rose-400'
                }`}
              />
              {bsodLookupQuery && (
                <button
                  type="button"
                  onClick={() => setBsodLookupQuery('')}
                  aria-label={isKo ? '검색어 지우기' : 'Clear query'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {bsodLookupResults.length === 0 ? (
                <div className={`text-xs py-4 text-center ${mutedText}`}>
                  {isKo ? '일치하는 블루스크린 스톱 코드가 없습니다.' : 'No matching BSOD stop code found.'}
                </div>
              ) : (
                bsodLookupResults.slice(0, bsodLookupQuery.trim() ? 20 : 8).map((entry) => {
                  const mappedFix = helpMap[entry.recommendedFixKey];
                  return (
                    <div
                      key={entry.code}
                      className={`p-3 rounded-lg border flex flex-col md:flex-row md:items-center justify-between gap-2.5 ${
                        isLight ? 'bg-white border-slate-200' : 'bg-slate-900/80 border-white/10'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className={`font-mono font-bold tabular-nums ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                            {entry.code}
                          </span>
                          <span className="font-mono font-semibold">{entry.symbol}</span>
                        </div>
                        <p className={`text-xs ${mutedText}`}>
                          {isKo ? `${entry.causeKo} — ${entry.actionKo}` : `${entry.causeEn} — ${entry.actionEn}`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {onShowHelp && mappedFix && (
                          <button
                            type="button"
                            onClick={() => onShowHelp(entry.recommendedFixKey, mappedFix.title, mappedFix.description)}
                            aria-label={isKo ? `${mappedFix.title} 가이드 보기` : `Guide for ${mappedFix.title}`}
                            className={`p-1.5 min-w-[32px] min-h-[32px] rounded-lg border flex items-center justify-center cursor-pointer ${
                              isLight
                                ? 'bg-slate-50 border-slate-300 text-slate-600 hover:text-indigo-700'
                                : 'bg-white/5 border-white/15 text-slate-300 hover:text-indigo-300'
                            }`}
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy || isExecuting}
                          onClick={() => void onExecuteFixRef.current(entry.recommendedFixKey)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[32px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                            isLight
                              ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                              : 'bg-rose-500/20 border-rose-500/40 text-rose-200 hover:bg-rose-500/30'
                          }`}
                        >
                          <Play className="w-3 h-3" />
                          <span>{mappedFix ? mappedFix.title : entry.recommendedFixKey}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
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

        {/* Diagnosed Report Section */}
        {report && phase !== 'scanning' && (
          <div className="space-y-4">
            {/* Telemetry Unboxed Line */}
            <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono tabular-nums ${mutedText}`}>
              <span>
                {report.telemetry.osCaption}
                {report.telemetry.osDisplayVersion ? ` ${report.telemetry.osDisplayVersion}` : ''} (Build {report.telemetry.osBuild}
                {report.telemetry.osUbr ? `.${report.telemetry.osUbr}` : ''})
              </span>
              <span aria-hidden="true">·</span>
              <span>{isKo ? `가동 ${report.telemetry.uptimeHours}시간` : `Uptime ${report.telemetry.uptimeHours}h`}</span>
              <span aria-hidden="true">·</span>
              <span>{`RAM ${report.telemetry.ramUsedPercent}% (${report.telemetry.ramTotalGb}GB)`}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isKo
                  ? `${report.isWinPE ? `WinPE 대상 ${report.targetDrive || 'C:'}` : report.isOfflineTarget ? `오프라인 ${report.targetDrive || 'C:'}` : (report.targetDrive || 'C:')} 여유 ${report.telemetry.cFreeGb}GB (${report.telemetry.cFreePercent}%)`
                  : `${report.isWinPE ? `WinPE ${report.targetDrive || 'C:'}` : report.isOfflineTarget ? `Offline ${report.targetDrive || 'C:'}` : (report.targetDrive || 'C:')} Free ${report.telemetry.cFreeGb}GB (${report.telemetry.cFreePercent}%)`}
              </span>
              {report.telemetry.pendingReboot && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={isLight ? 'text-amber-700 font-semibold' : 'text-amber-400 font-semibold'}>
                    {isKo ? '재부팅 대기 감지됨' : 'Pending reboot detected'}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{(report.durationMs / 1000).toFixed(1)}s</span>
              {issueDeltaFromPrevious !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={issueDeltaFromPrevious <= 0 ? (isLight ? 'text-emerald-700 font-semibold' : 'text-emerald-400 font-semibold') : ''}>
                    {issueDeltaFromPrevious === 0
                      ? (isKo ? '직전 스캔과 동일' : 'Same as previous scan')
                      : issueDeltaFromPrevious < 0
                      ? (isKo ? `직전 대비 ${Math.abs(issueDeltaFromPrevious)}건 감소` : `${Math.abs(issueDeltaFromPrevious)} fewer vs last`)
                      : (isKo ? `직전 대비 +${issueDeltaFromPrevious}건 증가` : `+${issueDeltaFromPrevious} vs last`)}
                  </span>
                </>
              )}
            </div>
            {(() => {
              const t = report.telemetry;
              const items: Array<{ text: string; toneClass?: string }> = [];
              if (t.cpuModel) items.push({ text: t.cpuModel });
              if (t.gpuSummary) items.push({ text: t.gpuSummary });
              if (t.boardModel) items.push({ text: t.boardModel });
              if (t.biosVersion) {
                items.push({
                  text: `BIOS ${t.biosVersion}${t.biosDate ? ` (${t.biosDate})` : ''}`
                });
              }
              if (t.ramSummary) items.push({ text: t.ramSummary });
              if (t.recentHotfixes && t.recentHotfixes.length > 0) {
                items.push({ text: `KB ${t.recentHotfixes[0]}` });
              }
              if (t.shadowCopyCount !== null && t.shadowCopyCount !== undefined) {
                items.push({
                  text: isKo ? `복원 지점 ${t.shadowCopyCount}개` : `Restore ${t.shadowCopyCount}`,
                  toneClass:
                    t.shadowCopyCount === 0
                      ? isLight
                        ? 'text-amber-700 font-semibold'
                        : 'text-amber-400 font-semibold'
                      : undefined
                });
              }
              if (t.secureBoot && t.secureBoot !== 'Unknown') {
                items.push({
                  text: `SecureBoot ${t.secureBoot}`,
                  toneClass:
                    t.secureBoot === 'Disabled'
                      ? isLight
                        ? 'text-amber-700 font-semibold'
                        : 'text-amber-400 font-semibold'
                      : undefined
                });
              }
              if (t.tpmSummary) items.push({ text: t.tpmSummary });
              if (t.bitLockerStatus && t.bitLockerStatus !== 'Unknown') {
                items.push({
                  text: `BitLocker ${t.bitLockerStatus}`,
                  toneClass: t.bitLockerStatus.toLowerCase().includes('locked')
                    ? isLight
                      ? 'text-rose-700 font-semibold'
                      : 'text-rose-400 font-semibold'
                    : undefined
                });
              }
              if (t.vbsStatus) items.push({ text: `VBS ${t.vbsStatus}` });
              if (t.reliabilityScore !== null && t.reliabilityScore !== undefined) {
                items.push({
                  text: isKo ? `안정성 ${t.reliabilityScore}/10` : `Reliability ${t.reliabilityScore}/10`,
                  toneClass:
                    t.reliabilityScore < 5
                      ? isLight
                        ? 'text-amber-700 font-semibold'
                        : 'text-amber-400 font-semibold'
                      : undefined
                });
              }
              if (t.batteryHealthPct !== null && t.batteryHealthPct !== undefined) {
                items.push({
                  text: isKo ? `배터리 수명 ${t.batteryHealthPct}%` : `Battery ${t.batteryHealthPct}%`,
                  toneClass:
                    t.batteryHealthPct < 60
                      ? isLight
                        ? 'text-amber-700 font-semibold'
                        : 'text-amber-400 font-semibold'
                      : undefined
                });
              }
              if (items.length === 0) return null;
              return (
                <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums ${mutedText}`}>
                  {items.map((item, idx) => (
                    <React.Fragment key={item.text}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span className={item.toneClass}>{item.text}</span>
                    </React.Fragment>
                  ))}
                </div>
              );
            })()}

            {/* 5-Metric Tabular Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className={`p-3 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
                <div className={`text-[11px] ${mutedText}`}>{isKo ? '시스템 건강도' : 'Health Score'}</div>
                <div
                  className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                    report.overallHealthScore >= 90
                      ? (isLight ? 'text-emerald-700' : 'text-emerald-400')
                      : report.overallHealthScore >= 70
                      ? (isLight ? 'text-amber-700' : 'text-amber-400')
                      : (isLight ? 'text-rose-700' : 'text-rose-400')
                  }`}
                >
                  {report.overallHealthScore}/100
                </div>
              </div>
              <div className={`p-3 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
                <div className={`text-[11px] ${mutedText}`}>{isKo ? '총 점검 항목' : 'Total Probes'}</div>
                <div className="text-lg font-bold font-mono tabular-nums mt-0.5">{report.totalChecks}</div>
              </div>
              <div className={`p-3 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
                <div className={`text-[11px] ${mutedText}`}>{isKo ? '정상 통과' : 'Passed'}</div>
                <div className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                  {report.totalHealthy}
                </div>
              </div>
              <div className={`p-3 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
                <div className={`text-[11px] ${mutedText}`}>{isKo ? '발견된 오류' : 'Active Issues'}</div>
                <div
                  className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                    activeReportIssues.length === 0
                      ? (isLight ? 'text-emerald-700' : 'text-emerald-400')
                      : (isLight ? 'text-rose-700' : 'text-rose-400')
                  }`}
                >
                  {activeReportIssues.length}
                </div>
              </div>
              <div className={`p-3 rounded-xl border col-span-2 sm:col-span-1 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-white/10'}`}>
                <div className={`text-[11px] ${mutedText}`}>{isKo ? '적용 선택됨' : 'Selected'}</div>
                <div className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`}>
                  {selectedIssues.length}
                </div>
              </div>
            </div>

            {/* Before/After Scan Comparison Diff Strip */}
            {activeComparisonDiff && (
              <div
                className={`p-3.5 rounded-xl border space-y-2.5 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/55 border-white/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <GitCompare className={`w-4 h-4 shrink-0 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
                    <span className="font-bold">
                      {isKo ? '이전 스캔 대비 상태 변화' : 'Scan Comparison Diff'}
                    </span>
                    <span aria-hidden="true" className={mutedText}>·</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        activeComparisonDiff.scoreDelta > 0
                          ? (isLight ? 'text-emerald-700' : 'text-emerald-400')
                          : activeComparisonDiff.scoreDelta < 0
                          ? (isLight ? 'text-rose-700' : 'text-rose-400')
                          : mutedText
                      }`}
                    >
                      {isKo ? '건강도 ' : 'Score '}
                      {activeComparisonDiff.scoreDelta >= 0
                        ? `+${activeComparisonDiff.scoreDelta}`
                        : activeComparisonDiff.scoreDelta}
                      {isKo ? '점' : 'pt'}
                    </span>
                    {activeComparisonDiff.hasDetailedBaseline && (
                      <>
                        <span aria-hidden="true" className={mutedText}>·</span>
                        <span className={`font-mono tabular-nums font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                          {isKo
                            ? `해소 ${activeComparisonDiff.resolvedIssues.length}건`
                            : `${activeComparisonDiff.resolvedIssues.length} resolved`}
                        </span>
                        <span aria-hidden="true" className={mutedText}>·</span>
                        <span className={`font-mono tabular-nums font-semibold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
                          {isKo
                            ? `신규 ${activeComparisonDiff.newIssueIds.length}건`
                            : `${activeComparisonDiff.newIssueIds.length} new`}
                        </span>
                        <span aria-hidden="true" className={mutedText}>·</span>
                        <span className={`font-mono tabular-nums ${mutedText}`}>
                          {isKo
                            ? `지속/재발 ${activeComparisonDiff.recurringIssueIds.length}건`
                            : `${activeComparisonDiff.recurringIssueIds.length} recurring`}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {baselineCandidates.length > 0 && (
                      <label className="inline-flex items-center gap-1.5 text-xs">
                        <span className={mutedText}>{isKo ? '비교 기준:' : 'Baseline:'}</span>
                        <select
                          value={activeBaselineEntry?.id || ''}
                          onChange={(e) => setComparisonBaselineId(e.target.value)}
                          className={`px-2 py-1 rounded-lg border text-xs font-mono tabular-nums outline-none cursor-pointer ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-800'
                              : 'bg-slate-900 border-white/15 text-slate-200'
                          }`}
                        >
                          {baselineCandidates.map((cand) => (
                            <option key={cand.id} value={cand.id}>
                              {cand.timestamp} ({cand.overallHealthScore}/100 · {cand.issueCount}건)
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {activeComparisonDiff.resolvedIssues.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowResolvedDiff((prev) => !prev)}
                        aria-expanded={showResolvedDiff}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          isLight
                            ? 'bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                            : 'bg-white/5 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
                        }`}
                      >
                        <span>
                          {showResolvedDiff
                            ? (isKo ? '해소 목록 닫기' : 'Hide Resolved')
                            : (isKo ? `해소됨 ${activeComparisonDiff.resolvedIssues.length}건 보기` : `View ${activeComparisonDiff.resolvedIssues.length} Resolved`)}
                        </span>
                        <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${showResolvedDiff ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                  </div>
                </div>

                {showResolvedDiff && activeComparisonDiff.resolvedIssues.length > 0 && (
                  <div className={`pt-2 border-t space-y-1 text-xs ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                    {activeComparisonDiff.resolvedIssues.map((resIss) => (
                      <div key={resIss.id} className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span className="truncate">{isKo ? resIss.titleKo : resIss.titleEn}</span>
                        </span>
                        <span className={`font-mono text-[11px] shrink-0 ${mutedText}`}>{resIss.recommendedFixKey}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* BSOD BugCheck Stop Codes & Extracted Event Error Codes Panel */}
            {(report.selectedDomains.includes('bsod_driver') ||
              report.selectedDomains.includes('update_store') ||
              report.selectedDomains.includes('network_dns') ||
              report.selectedDomains.includes('apps_runtime') ||
              report.bsodEvents.length > 0 ||
              report.diagnosticEvents.length > 0) && (
              <div
                className={`p-3.5 rounded-xl border space-y-3 ${
                  report.bsodEvents.length > 0
                    ? isLight
                      ? 'bg-rose-50/70 border-rose-200'
                      : 'bg-rose-950/20 border-rose-500/30'
                    : isLight
                    ? 'bg-slate-50/70 border-slate-200'
                    : 'bg-slate-950/45 border-white/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {report.bsodEvents.length > 0 ? (
                      <AlertTriangle className={`w-4 h-4 shrink-0 ${isLight ? 'text-rose-700' : 'text-rose-400'}`} />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    )}
                    <span className="text-xs font-bold">
                      {isKo
                        ? '블루스크린(BSOD) 스톱 코드 · 업데이트 · 앱 · 드라이버 오류 코드 분석'
                        : 'BSOD Stop Codes & Extracted Event Fault Analysis'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                      {report.bsodEvents.length > 0 || report.diagnosticEvents.length > 0
                        ? (isKo
                            ? `BSOD 코드 ${report.bsodEvents.length}건 · 이벤트 코드 ${report.diagnosticEvents.length}건`
                            : `${report.bsodEvents.length} BSOD · ${report.diagnosticEvents.length} event code(s)`)
                        : (isKo
                            ? 'BugCheck·Kernel-Power 41·.dmp 헤더·WHEA 점검 완료 (이상 없음)'
                            : 'BugCheck, KP41, .dmp header & WHEA clean')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowBsodLookup(true)}
                      className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer transition-colors ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {isKo ? '코드 직접 조회' : 'Lookup Code'}
                    </button>
                  </div>
                </div>

                {report.bsodEvents.length > 0 && (
                  <div className="space-y-2">
                    {report.bsodEvents.map((ev, idx) => {
                      const bsodFix = helpMap[ev.recommendedFixKey];
                      const matchedBsodGuides = matchWizardIssuesForBsod(wizardIssues, ev, 3);
                      return (
                        <div
                          key={`${ev.code}-${ev.timestamp}-${idx}`}
                          className={`p-3 rounded-lg border flex flex-col md:flex-row md:items-center justify-between gap-2.5 ${
                            isLight ? 'bg-white border-rose-200/80' : 'bg-slate-900/80 border-white/10'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                              <span className={`font-mono font-bold tabular-nums ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                                {ev.code}
                              </span>
                              <span className="font-mono font-semibold">{ev.symbol}</span>
                              <span aria-hidden="true" className={mutedText}>·</span>
                              <span className={`font-mono tabular-nums ${mutedText}`}>{ev.source}</span>
                              {ev.timestamp && (
                                <>
                                  <span aria-hidden="true" className={mutedText}>·</span>
                                  <span className={`font-mono tabular-nums ${mutedText}`}>{ev.timestamp}</span>
                                </>
                              )}
                            </div>
                            <p className={`text-xs ${mutedText}`}>
                              {isKo ? `원인: ${ev.causeKo} — ${ev.actionKo}` : `Cause: ${ev.causeEn} — ${ev.actionEn}`}
                            </p>
                            {(ev.parameters || ev.dumpFile) && (
                              <p className={`text-[11px] font-mono tabular-nums truncate ${mutedText}`}>
                                {ev.parameters ? `${isKo ? '인수' : 'Params'}: ${ev.parameters}` : ''}
                                {ev.parameters && ev.dumpFile ? ' · ' : ''}
                                {ev.dumpFile ? `${isKo ? '덤프' : 'Dump'}: ${ev.dumpFile}` : ''}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {matchedBsodGuides.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  openModal('WIZARD_GUIDE', {
                                    issue: matchedBsodGuides[0],
                                    relatedIssues: matchedBsodGuides,
                                    onExecuteBuiltinFix: onExecuteFixRef.current
                                  })
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                  isLight
                                    ? 'bg-slate-50 border-slate-300 text-indigo-700 hover:bg-indigo-50'
                                    : 'bg-white/5 border-white/15 text-indigo-300 hover:bg-white/10'
                                }`}
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                <span>
                                  {isKo
                                    ? `수집 가이드 (${matchedBsodGuides.length})`
                                    : `Guides (${matchedBsodGuides.length})`}
                                </span>
                              </button>
                            )}
                            {onShowHelp && bsodFix && (
                              <button
                                type="button"
                                onClick={() => onShowHelp(ev.recommendedFixKey, bsodFix.title, bsodFix.description)}
                                aria-label={isKo ? `${bsodFix.title} 가이드 보기` : `Guide for ${bsodFix.title}`}
                                className={`p-2 min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                                  isLight
                                    ? 'bg-slate-50 border-slate-300 text-slate-600 hover:text-indigo-700'
                                    : 'bg-white/5 border-white/15 text-slate-300 hover:text-indigo-300'
                                }`}
                              >
                                <HelpCircle className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy || isExecuting}
                              onClick={async () => {
                                const matchingIssue = activeReportIssues.find(
                                  (i) => i.recommendedFixKey === ev.recommendedFixKey
                                );
                                if (matchingIssue) {
                                  await applySingleIssue(matchingIssue);
                                } else {
                                  const ok = await onExecuteFixRef.current(ev.recommendedFixKey);
                                  if (ok) {
                                    resolvedPreviewKeysRef.current.add(ev.recommendedFixKey);
                                  }
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                                isLight
                                  ? 'bg-rose-600 border-rose-600 text-white hover:bg-rose-500'
                                  : 'bg-rose-600/80 border-rose-500 text-white hover:bg-rose-500'
                              }`}
                            >
                              <Play className="w-3 h-3" />
                              <span>{bsodFix ? bsodFix.title : (isKo ? '원인 해결 적용' : 'Apply Fix')}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Extracted Update / App Crash / Driver Fault Events */}
                {report.diagnosticEvents.length > 0 && (
                  <div className={`pt-2.5 border-t space-y-2 ${isLight ? 'border-slate-200/90' : 'border-white/10'}`}>
                    <div className={`text-[11px] font-semibold ${mutedText}`}>
                      {isKo ? '이벤트 로그에서 추출된 세부 오류 코드 (업데이트 · 앱 충돌 · 드라이버)' : 'Extracted Event Log Codes (Update, App Crash & Drivers)'}
                    </div>
                    <div className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-white/10'}`}>
                      {report.diagnosticEvents.map((ev) => {
                        const evtFix = helpMap[ev.recommendedFixKey];
                        const matchedEvtGuides = matchWizardIssuesForDiagnosticEvent(wizardIssues, ev, 3);
                        const kindLabel =
                          ev.kind === 'update_error'
                            ? (isKo ? '업데이트 오류' : 'Update Fault')
                            : ev.kind === 'app_crash'
                            ? (isKo ? '앱 충돌' : 'App Crash')
                            : (isKo ? '드라이버 오류' : 'Driver Fault');
                        return (
                          <div
                            key={ev.id}
                            className={`py-2.5 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-2 ${
                              isLight ? 'border-slate-200' : 'border-white/10'
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                <span
                                  className={`font-semibold ${
                                    ev.kind === 'update_error'
                                      ? (isLight ? 'text-amber-700' : 'text-amber-300')
                                      : ev.kind === 'driver_fault'
                                      ? (isLight ? 'text-rose-700' : 'text-rose-300')
                                      : (isLight ? 'text-sky-700' : 'text-sky-300')
                                  }`}
                                >
                                  {kindLabel}
                                </span>
                                <span aria-hidden="true" className={mutedText}>·</span>
                                <span className="font-mono font-bold tabular-nums">{ev.code}</span>
                                <span aria-hidden="true" className={mutedText}>·</span>
                                <span className="font-mono text-[11px]">{ev.source}</span>
                                <span aria-hidden="true" className={mutedText}>·</span>
                                <span className={`font-mono tabular-nums text-[11px] ${mutedText}`}>
                                  {ev.occurrenceCount}x · {ev.timestamp}
                                </span>
                              </div>
                              <p className={`text-xs ${mutedText}`}>{isKo ? ev.detailKo : ev.detailEn}</p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {matchedEvtGuides.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openModal('WIZARD_GUIDE', {
                                      issue: matchedEvtGuides[0],
                                      relatedIssues: matchedEvtGuides,
                                      onExecuteBuiltinFix: onExecuteFixRef.current
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[34px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                                    isLight
                                      ? 'bg-white border-slate-300 text-indigo-700 hover:bg-indigo-50'
                                      : 'bg-white/5 border-white/15 text-indigo-300 hover:bg-white/10'
                                  }`}
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                  <span>{isKo ? `수집 가이드 (${matchedEvtGuides.length})` : `Guides (${matchedEvtGuides.length})`}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isBusy || isExecuting}
                                onClick={async () => {
                                  const ok = await onExecuteFixRef.current(ev.recommendedFixKey);
                                  if (ok) {
                                    resolvedPreviewKeysRef.current.add(ev.recommendedFixKey);
                                  }
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[34px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                                  isLight
                                    ? 'bg-white border-slate-300 text-slate-800 hover:bg-indigo-50 hover:border-indigo-400'
                                    : 'bg-white/5 border-white/15 text-slate-100 hover:bg-indigo-600/30 hover:border-indigo-400'
                                }`}
                              >
                                <Play className="w-3 h-3" />
                                <span>{evtFix ? evtFix.title : ev.recommendedFixKey}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Root-Cause Correlation & Prioritized Repair Roadmap */}
            {report.rootCauseClusters.length > 0 && (
              <div
                className={`p-4 rounded-xl border space-y-3 ${
                  isLight ? 'bg-indigo-50/40 border-indigo-200' : 'bg-indigo-950/20 border-indigo-500/25'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <Layers className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xs font-bold">
                        {isKo
                          ? `근본 원인 묶음 분석 & 권장 복구 순서 (${report.rootCauseClusters.length}개 그룹)`
                          : `Root-Cause Correlation & Prioritized Repair Order (${report.rootCauseClusters.length})`}
                      </h3>
                      <p className={`text-[11px] ${mutedText}`}>
                        {isKo
                          ? '함께 발생한 연관 오류들을 원인별로 묶어 1단계 안전 조치 → 2단계 심층 복구 순서로 실행할 수 있습니다.'
                          : 'Co-occurring errors grouped by root cause with safe staged remediation order.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {report.rootCauseClusters.map((cluster) => {
                    const clusterBatchIssues = activeReportIssues
                      .filter((iss) => cluster.safeBatchIssueIds.includes(iss.id))
                      .sort((a, b) => {
                        const idxA = cluster.safeBatchIssueIds.indexOf(a.id);
                        const idxB = cluster.safeBatchIssueIds.indexOf(b.id);
                        return idxA - idxB;
                      });

                    return (
                      <div
                        key={cluster.id}
                        className={`p-3.5 rounded-xl border space-y-2.5 ${
                          isLight ? 'bg-white border-slate-200' : 'bg-slate-900/80 border-white/10'
                        }`}
                      >
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-2.5">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                              <span
                                className={`font-bold ${
                                  cluster.severity === 'critical'
                                    ? (isLight ? 'text-rose-700' : 'text-rose-400')
                                    : cluster.severity === 'warning'
                                    ? (isLight ? 'text-amber-700' : 'text-amber-400')
                                    : (isLight ? 'text-sky-700' : 'text-sky-400')
                                }`}
                              >
                                {cluster.severity === 'critical'
                                  ? (isKo ? '즉시 조치 그룹' : 'Critical Cluster')
                                  : cluster.severity === 'warning'
                                  ? (isKo ? '권장 복구 그룹' : 'Warning Cluster')
                                  : (isKo ? '최적화 그룹' : 'Optimization Cluster')}
                              </span>
                              <span aria-hidden="true" className={mutedText}>·</span>
                              <span className={`font-mono tabular-nums text-[11px] ${mutedText}`}>
                                {isKo ? `연관 항목 ${cluster.issueIds.length}건` : `${cluster.issueIds.length} linked issue(s)`}
                              </span>
                              <span aria-hidden="true" className={mutedText}>·</span>
                              <span className={`font-mono tabular-nums text-[11px] ${mutedText}`}>
                                {`~${cluster.totalEstimatedSec}s`}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold">{isKo ? cluster.titleKo : cluster.titleEn}</h4>
                            <p className={`text-xs leading-relaxed ${mutedText}`}>
                              {isKo ? cluster.reasonKo : cluster.reasonEn}
                            </p>
                          </div>

                          {clusterBatchIssues.length > 0 && (
                            <button
                              type="button"
                              disabled={isBusy || isExecuting}
                              onClick={() => handleApplyAndVerify(clusterBatchIssues)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>
                                {isKo
                                  ? `이 원인 순서대로 안전 복구 (${clusterBatchIssues.length}건)`
                                  : `Safe Fix Cluster (${clusterBatchIssues.length})`}
                              </span>
                            </button>
                          )}
                        </div>

                        {cluster.orderedFixSteps.length > 0 && (
                          <div className={`pt-2 border-t space-y-1 text-xs ${isLight ? 'border-slate-200/80' : 'border-white/10'}`}>
                            {cluster.orderedFixSteps.map((step) => {
                              const stepHelp = helpMap[step.fixKey];
                              return (
                                <div key={`${cluster.id}-${step.order}-${step.fixKey}`} className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                                    <span className="font-mono font-bold tabular-nums text-indigo-500">
                                      {step.order}.
                                    </span>
                                    <span className={`text-[11px] font-semibold ${mutedText}`}>
                                      {step.stage === 1
                                        ? (isKo ? '1단계 안전 즉시' : 'Stage 1 Safe')
                                        : step.stage === 2
                                        ? (isKo ? '2단계 심층·드라이버' : 'Stage 2 Deep')
                                        : (isKo ? '3단계 수동·재부팅' : 'Stage 3 Manual/Reboot')}
                                    </span>
                                    <span aria-hidden="true" className={mutedText}>·</span>
                                    <span className="font-medium truncate">
                                      {stepHelp ? stepHelp.title : (isKo ? step.labelKo : step.labelEn)}
                                    </span>
                                  </div>
                                  <span className={`font-mono text-[11px] tabular-nums ${mutedText}`}>
                                    {step.fixKey} · ~{step.estimatedSec}s
                                    {step.needsReboot ? (isKo ? ' · 재부팅 권장' : ' · Reboot') : ''}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Audit Header Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className={`text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                {isKo ? '영역별 진단 결과 및 세부 점검 내역' : 'Per-Domain Health & Probe Audit'}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer mr-2">
                  <input
                    type="checkbox"
                    checked={auditAbnormalOnly}
                    onChange={(e) => setAuditAbnormalOnly(e.target.checked)}
                    className="w-3.5 h-3.5 accent-indigo-600 rounded cursor-pointer"
                  />
                  <span className={mutedText}>{isKo ? '이상 항목만 보기' : 'Abnormal checks only'}</span>
                </label>
                <button
                  type="button"
                  onClick={() => setAllAuditsExpanded(true)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isLight ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {isKo ? '모두 펼치기' : 'Expand All'}
                </button>
                <button
                  type="button"
                  onClick={() => setAllAuditsExpanded(false)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isLight ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {isKo ? '모두 접기' : 'Collapse All'}
                </button>
              </div>
            </div>

            {/* Domain Breakdown & Expandable Probe Audit Logs */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {report.domainSummaries.map((domSum) => {
                const domMeta = SCAN_DOMAINS_META.find((d) => d.id === domSum.domain);
                const isAuditExpanded = Boolean(expandedAuditDomains[domSum.domain]);
                const visibleChecks = auditAbnormalOnly
                  ? domSum.checks.filter((c) => c.status !== 'passed')
                  : domSum.checks;
                const domainActiveIssueCount = domSum.issues.filter((i) => !ignoredIssueIds.includes(i.id)).length;
                const isRescanningThis = rescanningDomainId === domSum.domain;

                return (
                  <div
                    key={domSum.domain}
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      isLight ? 'bg-slate-50/70 border-slate-200' : 'bg-slate-950/45 border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          {domMeta ? (isKo ? domMeta.titleKo : domMeta.titleEn) : domSum.domain}
                        </div>
                        <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${mutedText}`}>
                          {domSum.healthyCount}/{domSum.totalChecks} {isKo ? '통과' : 'passed'} · {domSum.durationMs}ms
                          {domainActiveIssueCount > 0 && (
                            <span className={`ml-1.5 font-semibold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
                              · {isKo ? `문제 ${domainActiveIssueCount}건` : `${domainActiveIssueCount} issue`}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-xs font-mono font-bold tabular-nums mr-1 ${
                            domSum.healthPercent >= 90
                              ? (isLight ? 'text-emerald-700' : 'text-emerald-400')
                              : domSum.healthPercent >= 70
                              ? (isLight ? 'text-amber-700' : 'text-amber-400')
                              : (isLight ? 'text-rose-700' : 'text-rose-400')
                          }`}
                        >
                          {domSum.healthPercent}%
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRescanSingleDomain(domSum.domain)}
                          aria-label={isKo ? `${domMeta?.titleKo || domSum.domain} 단독 재스캔` : `Re-scan ${domSum.domain}`}
                          title={isKo ? '이 영역만 재스캔' : 'Re-scan this domain'}
                          className={`p-1.5 rounded-lg border cursor-pointer transition-colors disabled:opacity-50 ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isRescanningThis ? 'animate-spin text-emerald-500' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleAuditDomain(domSum.domain)}
                          aria-expanded={isAuditExpanded}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <span>{isKo ? '세부 점검' : 'Audit'}</span>
                          <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${isAuditExpanded ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {isAuditExpanded && (
                      <div className={`pt-2 border-t space-y-1.5 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                        {visibleChecks.length === 0 ? (
                          <div className={`text-[11px] py-1 ${mutedText}`}>
                            {isKo ? '이 영역에서 감지된 이상 점검 항목이 없습니다.' : 'No abnormal checks in this domain.'}
                          </div>
                        ) : (
                          visibleChecks.map((chk) => (
                            <div key={chk.id} className="flex items-start justify-between gap-2 text-[11px]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {chk.status === 'passed' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                ) : chk.status === 'warning' ? (
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                )}
                                <span className="truncate">{isKo ? chk.labelKo : chk.labelEn}</span>
                              </div>
                              <span className={`font-mono tabular-nums text-right shrink-0 ${mutedText}`}>
                                {isKo ? chk.measuredKo : chk.measuredEn}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {activeReportIssues.length === 0 && !showIgnored ? (
              <div
                className={`p-6 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                  reportProbeSummary?.allProbesFailed
                    ? isLight
                      ? 'bg-rose-50/80 border-rose-200 text-rose-900'
                      : 'bg-rose-950/30 border-rose-500/35 text-rose-100'
                    : reportProbeSummary?.anyProbeFailed
                    ? isLight
                      ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                      : 'bg-amber-950/30 border-amber-500/35 text-amber-100'
                    : isLight
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : 'bg-emerald-950/25 border-emerald-500/30 text-emerald-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  {reportProbeSummary?.allProbesFailed ? (
                    <XCircle className="w-6 h-6 text-rose-500 shrink-0" />
                  ) : reportProbeSummary?.anyProbeFailed ? (
                    <AlertTriangle className="w-6 h-6 text-amber-500 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
                  )}
                  <div>
                    <div className="text-sm font-bold">
                      {reportProbeSummary?.allProbesFailed
                        ? isKo
                          ? '진단 프로브 실행에 실패하여 Windows 상태를 판정할 수 없습니다'
                          : 'Diagnostic probes failed — unable to verify Windows health'
                        : reportProbeSummary?.anyProbeFailed
                        ? isKo
                          ? `${reportProbeSummary.failedDomainCount}개 영역의 프로브 실행이 제한되어 일부만 점검되었습니다`
                          : `${reportProbeSummary.failedDomainCount} domain probe(s) were restricted — partial scan only`
                        : isKo
                        ? '선택한 모든 Windows 영역이 정상 상태입니다'
                        : 'All checked Windows areas look healthy'}
                    </div>
                    <p
                      className={`text-xs mt-0.5 ${
                        reportProbeSummary?.allProbesFailed
                          ? isLight
                            ? 'text-rose-800'
                            : 'text-rose-200/85'
                          : reportProbeSummary?.anyProbeFailed
                          ? isLight
                            ? 'text-amber-800'
                            : 'text-amber-200/85'
                          : isLight
                          ? 'text-emerald-800'
                          : 'text-emerald-200/80'
                      }`}
                    >
                      {reportProbeSummary?.allProbesFailed || reportProbeSummary?.anyProbeFailed
                        ? isKo
                          ? `원인: ${reportProbeSummary.firstErrorKo} · 상단에서 올바른 대상 Windows 드라이브(${report.targetDrive}) 선택, CMD/PowerShell 실행 환경 및 관리자 권한을 확인하세요.`
                          : `Reason: ${reportProbeSummary.firstErrorEn} — verify target OS drive (${report.targetDrive}), CMD/PowerShell access, and Admin privileges.`
                        : isKo
                        ? `${report.totalChecks}개 세부 점검(${report.timestamp})에서 즉시 수리가 필요한 이상이 발견되지 않았습니다.`
                        : `${report.totalChecks} probes (${report.timestamp}) completed with zero active errors detected.`}
                    </p>
                  </div>
                </div>
                {ignoredReportIssues.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowIgnored(true)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      isLight ? 'bg-white border-emerald-300 text-emerald-900' : 'bg-white/10 border-white/15 text-white'
                    }`}
                  >
                    {isKo ? `무시한 항목 ${ignoredReportIssues.length}건 보기` : `View ${ignoredReportIssues.length} ignored`}
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Batch Action & Pre-Fix Safety Bar */}
                {!showIgnored && activeReportIssues.length > 0 && (
                  <div
                    className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                      isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <label
                        className={`inline-flex items-center gap-2 text-xs font-semibold ${
                          activeSpecCtx.isOfflineTarget ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={createRestoreBeforeApply && !activeSpecCtx.isOfflineTarget}
                          disabled={isBusy || activeSpecCtx.isOfflineTarget}
                          onChange={(e) => setCreateRestoreBeforeApply(e.target.checked)}
                          className="w-4 h-4 accent-indigo-600 rounded cursor-pointer disabled:cursor-not-allowed"
                        />
                        <ShieldCheck className={`w-4 h-4 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                        <span>
                          {activeSpecCtx.isOfflineTarget
                            ? (isKo
                                ? `오프라인 대상(${activeSpecCtx.targetDrive}) 복원 지점 자동 생략`
                                : `Restore point skipped for offline target (${activeSpecCtx.targetDrive})`)
                            : (isKo
                                ? '적용 전 시스템 복원 지점 자동 생성 (권장)'
                                : 'Create system restore point before applying')}
                        </span>
                      </label>
                      {restorePointState === 'creating' && (
                        <span className="text-xs text-indigo-400 inline-flex items-center gap-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>{isKo ? '복원 지점 생성 중...' : 'Creating restore point...'}</span>
                        </span>
                      )}
                      {restorePointState === 'created' && (
                        <span className="text-xs text-emerald-400 font-semibold">
                          {isKo ? '복원 지점 생성 완료' : 'Restore point saved'}
                        </span>
                      )}
                      {restorePointState === 'failed' && (
                        <span className="text-xs text-amber-400 font-semibold">
                          {isKo ? '복원 지점 건너뜀 (시스템 보호 미활성)' : 'Restore point skipped (Protection disabled)'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={selectAllIssues}
                        className={`px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {isKo ? '전체 선택' : 'Select All'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={selectSafeIssues}
                        className={`px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {isKo ? '안전 항목만' : 'Safe Only'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={clearIssueSelection}
                        className={`px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {isKo ? '선택 해제' : 'Clear'}
                      </button>

                      <button
                        type="button"
                        disabled={selectedIssues.length === 0 || isBusy || isExecuting}
                        onClick={() => handleApplyAndVerify(selectedIssues)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {phase === 'applying' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {phase === 'applying'
                            ? (isKo ? '선택 해결 적용 중...' : 'Applying fixes...')
                            : (isKo
                                ? `선택 ${selectedIssues.length}개 적용 + 자동 재스캔 (~${totalEstimatedSec}s)`
                                : `Apply ${selectedIssues.length} & Verify (~${totalEstimatedSec}s)`)}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Search + Domain Filter + Severity Filter + Ignored Toggle */}
                <div className="space-y-2.5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={issueSearch}
                        onChange={(e) => setIssueSearch(e.target.value)}
                        placeholder={isKo ? '감지된 오류 제목 · 근거 · 키 검색...' : 'Filter issues by keyword, evidence or key...'}
                        aria-label={isKo ? '감지된 오류 검색' : 'Filter detected issues'}
                        className={`w-full pl-8 pr-8 py-1.5 min-h-[36px] rounded-lg border text-xs outline-none transition-colors ${
                          isLight
                            ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500 focus:bg-white focus:border-indigo-500'
                            : 'bg-slate-950/60 border-white/15 text-slate-100 placeholder:text-slate-400 focus:border-indigo-400'
                        }`}
                      />
                      {issueSearch && (
                        <button
                          type="button"
                          onClick={() => setIssueSearch('')}
                          aria-label={isKo ? '검색어 지우기' : 'Clear search'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {ignoredReportIssues.length > 0 && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          aria-pressed={showIgnored}
                          onClick={() => setShowIgnored((prev) => !prev)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            showIgnored
                              ? 'bg-amber-600 border-amber-500 text-white'
                              : isLight
                              ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                              : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>
                            {showIgnored
                              ? (isKo ? '활성 문제 목록으로 돌아가기' : 'Back to Active Issues')
                              : (isKo ? `무시됨 (${ignoredReportIssues.length})` : `Ignored (${ignoredReportIssues.length})`)}
                          </span>
                        </button>
                        {showIgnored && (
                          <button
                            type="button"
                            onClick={handleClearIgnored}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                              isLight ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{isKo ? '전체 복원' : 'Restore All'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Domain & Severity Filter Rows */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isKo ? '심각도 필터' : 'Severity Filter'}>
                      {(
                        [
                          { id: 'all', labelKo: '전체', labelEn: 'All', count: visiblePool.length },
                          {
                            id: 'critical',
                            labelKo: '즉시 조치',
                            labelEn: 'Critical',
                            count: visiblePool.filter((i) => i.severity === 'critical').length
                          },
                          {
                            id: 'warning',
                            labelKo: '권장 조치',
                            labelEn: 'Warning',
                            count: visiblePool.filter((i) => i.severity === 'warning').length
                          },
                          {
                            id: 'info',
                            labelKo: '최적화',
                            labelEn: 'Recommended',
                            count: visiblePool.filter((i) => i.severity === 'info').length
                          }
                        ] as const
                      ).map((f) => {
                        if (f.id !== 'all' && f.count === 0) return null;
                        const active = severityFilter === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setSeverityFilter(f.id)}
                            className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                              active
                                ? 'bg-indigo-600 text-white'
                                : isLight
                                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            <span>{isKo ? f.labelKo : f.labelEn}</span>
                            <span className="ml-1.5 text-[11px] opacity-75 font-mono tabular-nums">{f.count}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isKo ? '영역 필터' : 'Domain Filter'}>
                      <button
                        type="button"
                        aria-pressed={domainFilter === 'all'}
                        onClick={() => setDomainFilter('all')}
                        className={`px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                          domainFilter === 'all'
                            ? 'bg-emerald-600 text-white'
                            : isLight
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {isKo ? '모든 영역' : 'All Domains'}
                      </button>
                      {SCAN_DOMAINS_META.map((dom) => {
                        const cnt = visiblePool.filter((i) => i.domain === dom.id).length;
                        if (cnt === 0) return null;
                        const active = domainFilter === dom.id;
                        return (
                          <button
                            key={dom.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setDomainFilter(dom.id)}
                            className={`px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                              active
                                ? 'bg-emerald-600 text-white'
                                : isLight
                                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            <span>{isKo ? dom.titleKo.split('·')[0].trim() : dom.titleEn.split(',')[0]}</span>
                            <span className="ml-1 text-[11px] opacity-75 font-mono tabular-nums">{cnt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Detected Issues List */}
                <div className="space-y-2.5">
                  {filteredIssues.length === 0 ? (
                    <div className={`p-6 rounded-xl border text-center text-xs ${isLight ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-950/40 border-white/10 text-slate-400'}`}>
                      {isKo ? '현재 필터 조건에 해당하는 항목이 없습니다.' : 'No issues match the current filters.'}
                    </div>
                  ) : (
                    filteredIssues.map((issue) => {
                      const isIgnored = ignoredIssueIds.includes(issue.id);
                      const isChecked = !isIgnored && selectedIssueIds.includes(issue.id);
                      const fixInfo = helpMap[issue.recommendedFixKey];
                      const domainMeta = SCAN_DOMAINS_META.find((d) => d.id === issue.domain);
                      const itemState = issueStates[issue.id] || 'pending';
                      const isTechExpanded = Boolean(expandedTechIds[issue.id]);
                      const matchedGuides = matchWizardIssuesForScanIssue(wizardIssues, issue, 3);
                      const isNewVsBaseline = Boolean(activeComparisonDiff?.hasDetailedBaseline && activeComparisonDiff.newIssueIds.includes(issue.id));
                      const isRecurringVsBaseline = Boolean(activeComparisonDiff?.hasDetailedBaseline && activeComparisonDiff.recurringIssueIds.includes(issue.id));
                      const clusterTitle = issueClusterTitleMap.get(issue.id);

                      const severityNode =
                        issue.severity === 'critical' ? (
                          <span className={`inline-flex items-center gap-1 text-xs font-bold ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>{isKo ? '즉시 조치 필요' : 'Critical'}</span>
                          </span>
                        ) : issue.severity === 'warning' ? (
                          <span className={`inline-flex items-center gap-1 text-xs font-bold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>{isKo ? '권장 조치' : 'Warning'}</span>
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1 text-xs font-bold ${isLight ? 'text-sky-700' : 'text-sky-400'}`}>
                            <Info className="w-3.5 h-3.5" />
                            <span>{isKo ? '최적화 권장' : 'Recommended'}</span>
                          </span>
                        );

                      return (
                        <div
                          key={issue.id}
                          className={`p-4 rounded-xl border flex flex-col gap-3 transition-colors ${
                            isChecked
                              ? isLight
                                ? 'bg-indigo-50/40 border-indigo-300'
                                : 'bg-indigo-950/20 border-indigo-500/35'
                              : isLight
                              ? 'bg-slate-50/60 border-slate-200'
                              : 'bg-slate-950/55 border-white/10'
                          }`}
                        >
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              {!isIgnored && (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={isBusy}
                                  onChange={() => toggleIssueSelection(issue.id)}
                                  aria-label={isKo ? issue.titleKo : issue.titleEn}
                                  className="mt-1 w-4 h-4 accent-indigo-600 rounded cursor-pointer shrink-0"
                                />
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                  {severityNode}
                                  {isNewVsBaseline && (
                                    <>
                                      <span aria-hidden="true" className={mutedText}>·</span>
                                      <span className={`font-bold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                                        {isKo ? '신규 발생' : 'New'}
                                      </span>
                                    </>
                                  )}
                                  {isRecurringVsBaseline && (
                                    <>
                                      <span aria-hidden="true" className={mutedText}>·</span>
                                      <span className={`font-semibold ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
                                        {isKo ? '지속/재발' : 'Recurring'}
                                      </span>
                                    </>
                                  )}
                                  <span aria-hidden="true" className={mutedText}>·</span>
                                  <span className={mutedText}>
                                    {domainMeta ? (isKo ? domainMeta.titleKo : domainMeta.titleEn) : issue.domain}
                                  </span>
                                  {clusterTitle && (
                                    <>
                                      <span aria-hidden="true" className={mutedText}>·</span>
                                      <span className={`truncate max-w-[260px] ${mutedText}`}>{clusterTitle}</span>
                                    </>
                                  )}
                                  <span aria-hidden="true" className={mutedText}>·</span>
                                  <span className={mutedText}>
                                    {isIssueRebootRequired(issue)
                                      ? (isKo ? '재부팅 권장' : 'Reboot recommended')
                                      : (isKo ? '재부팅 없이 즉시 적용' : 'No reboot needed')}
                                  </span>
                                  {issue.estimatedSec && (
                                    <>
                                      <span aria-hidden="true" className={mutedText}>·</span>
                                      <span className={`font-mono tabular-nums ${mutedText}`}>
                                        {`~${issue.estimatedSec}s`}
                                      </span>
                                    </>
                                  )}
                                </div>

                                <h4 className={`text-sm font-bold leading-snug ${isLight ? 'text-slate-900' : 'text-white'}`}>
                                  {isKo ? issue.titleKo : issue.titleEn}
                                </h4>

                                <p className={`text-xs leading-relaxed ${mutedText}`}>
                                  {isKo ? `감지 근거: ${issue.evidenceKo}` : `Evidence: ${issue.evidenceEn}`}
                                </p>

                                <p className={`text-xs leading-relaxed ${mutedText}`}>
                                  {isKo ? `영향 분석: ${issue.impactKo}` : `Impact: ${issue.impactEn}`}
                                </p>

                                {fixInfo && (
                                  <p className={`text-xs font-medium ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
                                    {isKo ? `연결된 해결 방법: ${fixInfo.title}` : `Matched fix: ${fixInfo.title}`}
                                  </p>
                                )}

                                {matchedGuides.length > 0 && (
                                  <p className={`text-xs ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                                    {isKo
                                      ? `수집 가이드 매칭: ${matchedGuides[0].title}${matchedGuides.length > 1 ? ` 외 ${matchedGuides.length - 1}건` : ''}`
                                      : `Knowledge guide: ${matchedGuides[0].titleEn}${matchedGuides.length > 1 ? ` (+${matchedGuides.length - 1})` : ''}`}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-7 md:pl-0">
                              {itemState === 'applying' && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 mr-1">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>{isKo ? '적용 중' : 'Applying'}</span>
                                </span>
                              )}
                              {itemState === 'applied' && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 mr-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{isKo ? '적용 완료' : 'Applied'}</span>
                                </span>
                              )}
                              {itemState === 'failed' && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 mr-1">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>{isKo ? '실패' : 'Failed'}</span>
                                </span>
                              )}

                              {matchedGuides.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openModal('WIZARD_GUIDE', {
                                      issue: matchedGuides[0],
                                      relatedIssues: matchedGuides,
                                      onExecuteBuiltinFix: onExecuteFixRef.current
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                    isLight
                                      ? 'bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                                      : 'bg-white/5 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
                                  }`}
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                  <span>
                                    {isKo
                                      ? `수집 가이드 (${matchedGuides.length})`
                                      : `Guides (${matchedGuides.length})`}
                                  </span>
                                </button>
                              )}

                              {fixInfo && (
                                <button
                                  type="button"
                                  onClick={() => toggleTechDetail(issue.id)}
                                  aria-expanded={isTechExpanded}
                                  title={isKo ? '기술 세부 및 실행 명령 확인' : 'View technical details'}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                    isTechExpanded
                                      ? 'bg-indigo-600 border-indigo-500 text-white'
                                      : isLight
                                      ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                      : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                                  }`}
                                >
                                  <Terminal className="w-3.5 h-3.5" />
                                  <span>{isKo ? '명령·세부' : 'Cmd / Spec'}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleToggleIgnore(issue.id)}
                                title={isIgnored ? (isKo ? '이 문제 다시 포함' : 'Restore issue') : (isKo ? '이 문제 무시하기' : 'Ignore this issue')}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                  isLight
                                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                    : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                                }`}
                              >
                                {isIgnored ? <RotateCcw className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                <span>{isIgnored ? (isKo ? '복원' : 'Restore') : (isKo ? '무시' : 'Ignore')}</span>
                              </button>

                              {onShowHelp && fixInfo && (
                                <button
                                  type="button"
                                  onClick={() => onShowHelp(issue.recommendedFixKey, fixInfo.title, fixInfo.description)}
                                  aria-label={isKo ? `${fixInfo.title} 가이드 보기` : `Guide for ${fixInfo.title}`}
                                  className={`p-2 min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                                    isLight
                                      ? 'bg-white border-slate-300 text-slate-600 hover:text-indigo-700'
                                      : 'bg-white/5 border-white/15 text-slate-300 hover:text-indigo-300'
                                  }`}
                                >
                                  <HelpCircle className="w-4 h-4" />
                                </button>
                              )}

                              {!isIgnored && (
                                <button
                                  type="button"
                                  disabled={isBusy || isExecuting || itemState === 'applying'}
                                  onClick={() => applySingleIssue(issue)}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                                    isLight
                                      ? 'bg-white border-slate-300 text-slate-800 hover:bg-indigo-50 hover:border-indigo-400'
                                      : 'bg-white/5 border-white/15 text-slate-100 hover:bg-indigo-600/30 hover:border-indigo-400'
                                  }`}
                                >
                                  <Play className="w-3 h-3" />
                                  <span>{isKo ? '단독 적용' : 'Apply One'}</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Failure Action Guidance + Wizard Fallback */}
                          {itemState === 'failed' && (() => {
                            const cmdSpec = getContextualFixCommandSpec(issue.recommendedFixKey, activeSpecCtx);
                            return (
                              <div
                                role="alert"
                                className={`p-3 rounded-lg border text-xs space-y-2 ${
                                  isLight
                                    ? 'bg-rose-50/80 border-rose-200 text-rose-950'
                                    : 'bg-rose-950/30 border-rose-500/35 text-rose-100'
                                }`}
                              >
                                <div className="flex items-start gap-2">
                                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                                  <div className="space-y-1 flex-1 min-w-0">
                                    <div className="font-bold">
                                      {isKo ? '자동 복구 실패 안내 및 수동 대처 방법' : 'Remediation Failed — Recommended Next Steps'}
                                    </div>
                                    <p className={isLight ? 'text-rose-900' : 'text-rose-200/90'}>
                                      {failedReasons[issue.id] || getFailureGuidanceReason(activeSpecCtx)}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 pl-6">
                                  {matchedGuides.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openModal('WIZARD_GUIDE', {
                                          issue: matchedGuides[0],
                                          relatedIssues: matchedGuides,
                                          onExecuteBuiltinFix: onExecuteFixRef.current
                                        })
                                      }
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-lg border text-xs font-semibold cursor-pointer ${
                                        isLight
                                          ? 'bg-white border-rose-300 text-indigo-700 hover:bg-indigo-50'
                                          : 'bg-white/10 border-white/15 text-indigo-300 hover:bg-white/15'
                                      }`}
                                    >
                                      <BookOpen className="w-3.5 h-3.5" />
                                      <span>{isKo ? '관련 가이드 마법사 열기' : 'Open Troubleshooting Guide'}</span>
                                    </button>
                                  )}
                                  {cmdSpec?.cmd && (
                                    <button
                                      type="button"
                                      onClick={() => handleCopyCommand(`fail-${issue.id}`, cmdSpec.cmd)}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-lg border text-xs font-semibold cursor-pointer ${
                                        isLight
                                          ? 'bg-white border-rose-300 text-slate-800 hover:bg-slate-50'
                                          : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/15'
                                      }`}
                                    >
                                      {copiedCmdKey === `fail-${issue.id}` ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                      <span>
                                        {copiedCmdKey === `fail-${issue.id}`
                                          ? (isKo ? 'PowerShell 명령 복사됨' : 'Script Copied')
                                          : (isKo ? 'PowerShell 명령 복사' : 'Copy PowerShell Script')}
                                      </span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewCommandModal({
                                        mode: 'inspect',
                                        issues: [issue],
                                        autoBackupRegistry: true
                                      })
                                    }
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-lg border text-xs font-semibold cursor-pointer ${
                                      isLight
                                        ? 'bg-white border-rose-300 text-slate-800 hover:bg-slate-50'
                                        : 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/15'
                                    }`}
                                  >
                                    <Terminal className="w-3.5 h-3.5" />
                                    <span>{isKo ? '명령어 자세히 보기' : 'Inspect Script'}</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })()}

                          {/* Technical Specification & Live PowerShell Preview Drawer */}
                          {isTechExpanded && fixInfo && (() => {
                            const cmdSpec = getContextualFixCommandSpec(issue.recommendedFixKey, activeSpecCtx);
                            const regKeys = cmdSpec?.cmd && !activeSpecCtx.isOfflineTarget
                              ? extractRegistryKeysFromCommand(cmdSpec.cmd)
                              : [];
                            return (
                              <div
                                className={`p-3 rounded-lg border text-xs space-y-2 ${
                                  isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-900/90 border-white/10 text-slate-300'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
                                    <span>{isKo ? `해결 키: ${issue.recommendedFixKey}` : `Handler: ${issue.recommendedFixKey}`}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{isKo ? `위험 등급: ${fixInfo.riskLevel}` : `Risk: ${fixInfo.riskLevel}`}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{isKo ? `배치 안전성: ${issue.safeToBatch ? '안전' : '수동/주의 권장'}` : `Batch Safe: ${issue.safeToBatch ? 'Yes' : 'Caution'}`}</span>
                                  </div>
                                  {cmdSpec?.cmd && (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleCopyCommand(`spec-${issue.id}`, cmdSpec.cmd)}
                                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                                          isLight ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                                        }`}
                                      >
                                        {copiedCmdKey === `spec-${issue.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                                        <span>{copiedCmdKey === `spec-${issue.id}` ? (isKo ? '복사됨' : 'Copied') : (isKo ? '명령 복사' : 'Copy Cmd')}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPreviewCommandModal({
                                            mode: 'inspect',
                                            issues: [issue],
                                            autoBackupRegistry: true
                                          })
                                        }
                                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                                          isLight ? 'bg-slate-50 border-slate-300 text-indigo-700 hover:bg-indigo-50' : 'bg-white/5 border-white/15 text-indigo-300 hover:bg-white/10'
                                        }`}
                                      >
                                        <Terminal className="w-3 h-3" />
                                        <span>{isKo ? '실행 전 미리보기' : 'Preview Modal'}</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                                <p className={`leading-relaxed ${mutedText}`}>{fixInfo.technicalDetail}</p>
                                {regKeys.length > 0 && (
                                  <div className={`text-[11px] font-mono ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                                    {isKo ? `관련 레지스트리 백업 대상 (${regKeys.length}개): ` : `Registry backup targets (${regKeys.length}): `}
                                    {regKeys.join(' | ')}
                                  </div>
                                )}
                                {cmdSpec?.cmd && (
                                  <pre
                                    className={`p-2.5 rounded-lg border font-mono text-[11px] overflow-x-auto leading-relaxed ${
                                      isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-slate-950 border-white/10 text-emerald-300'
                                    }`}
                                  >
                                    {cmdSpec.cmd}
                                  </pre>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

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
