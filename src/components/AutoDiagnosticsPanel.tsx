import React, { useState, useRef, useMemo } from 'react';
import {
  SCAN_DOMAINS_META,
  ScanDomainId,
  ScanDepth,
  ScanIssue,
  ScanSeverity,
  DomainScanResult,
  FullScanReport,
  ScanHistoryEntry,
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
  isLiveWindowsRuntime
} from '@/services/windowsAutoScanner';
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
  Layers
} from 'lucide-react';

interface AutoDiagnosticsPanelProps {
  lang: Language;
  isLight?: boolean;
  isExecuting?: boolean;
  onExecuteFix: (fixKey: string) => Promise<boolean>;
  onCreateRestorePoint?: (silent?: boolean) => Promise<boolean>;
  onShowHelp?: (key: string, title?: string, desc?: string) => void;
}

type PanelPhase = 'idle' | 'scanning' | 'diagnosed' | 'applying' | 'verifying' | 'verified';
type IssueApplyState = 'pending' | 'applying' | 'applied' | 'failed';
type SeverityFilter = 'all' | ScanSeverity;
type DomainFilter = 'all' | ScanDomainId;

export const AutoDiagnosticsPanel: React.FC<AutoDiagnosticsPanelProps> = ({
  lang,
  isLight = false,
  isExecuting = false,
  onExecuteFix,
  onCreateRestorePoint,
  onShowHelp
}) => {
  const isKo = lang === 'KO';
  const { setStatusBanner, isAdmin } = useAppStore();
  const wizardIssues = useKnowledgeStore((s) => s.issues);
  const openModal = useModalStore((s) => s.openModal);
  const helpMap: Record<string, HelpItem> = isKo ? HELP_DATA : HELP_DATA_EN;

  const [phase, setPhase] = useState<PanelPhase>('idle');
  const [scanDepth, setScanDepth] = useState<ScanDepth>('deep');
  const [selectedDomains, setSelectedDomains] = useState<ScanDomainId[]>([
    'service_net',
    'integrity_boot',
    'perf_power',
    'security_shell'
  ]);

  const [scanProgress, setScanProgress] = useState<{
    percent: number;
    currentDomain: ScanDomainId | null;
    completedCount: number;
    totalCount: number;
  }>({ percent: 0, currentDomain: null, completedCount: 0, totalCount: 4 });
  const [streamingDomains, setStreamingDomains] = useState<DomainScanResult[]>([]);
  const [rescanningDomainId, setRescanningDomainId] = useState<ScanDomainId | null>(null);

  const [report, setReport] = useState<FullScanReport | null>(null);
  const [scanHistory, setScanHistory] = useState<ScanHistoryEntry[]>(() => getScanHistory());
  const [showHistory, setShowHistory] = useState<boolean>(false);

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

  const [verifySummary, setVerifySummary] = useState<{
    beforeCount: number;
    afterCount: number;
    beforeScore: number;
    afterScore: number;
    appliedCount: number;
    failedCount: number;
    resolvedCount: number;
  } | null>(null);

  const resolvedPreviewKeysRef = useRef<Set<string>>(new Set());
  const cancelRequestedRef = useRef<boolean>(false);
  const onExecuteFixRef = useRef(onExecuteFix);
  onExecuteFixRef.current = onExecuteFix;

  const isBusy = phase === 'scanning' || phase === 'applying' || phase === 'verifying' || rescanningDomainId !== null;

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

  const handleStartScan = async () => {
    if (selectedDomains.length === 0 || isBusy) {
      return;
    }

    cancelRequestedRef.current = false;
    setPhase('scanning');
    setVerifySummary(null);
    setRestorePointState('idle');
    setIssueStates({});
    setApplyProgress(null);
    setStreamingDomains([]);
    setSeverityFilter('all');
    setDomainFilter('all');
    setIssueSearch('');
    setScanProgress({
      percent: 0,
      currentDomain: selectedDomains[0],
      completedCount: 0,
      totalCount: selectedDomains.length
    });

    const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setStatusBanner({
      id: `autoscan-start-${Date.now()}`,
      title: isKo
        ? scanDepth === 'deep'
          ? '윈도우 정밀 심층 스캔'
          : '윈도우 빠른 점검'
        : scanDepth === 'deep'
        ? 'Windows Deep Audit'
        : 'Windows Quick Scan',
      message: isKo
        ? `${selectedDomains.length}개 시스템 영역을 순차적으로 점검하고 있습니다...`
        : `Inspecting ${selectedDomains.length} Windows system areas...`,
      type: 'running',
      timestamp: nowStr
    });

    const result = await runWindowsAutoScan(
      selectedDomains,
      (prog) => setScanProgress(prog),
      () => cancelRequestedRef.current,
      resolvedPreviewKeysRef.current,
      scanDepth,
      (_domRes, partial) => setStreamingDomains(partial)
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

    setStatusBanner({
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
    });
  };

  const handleRescanSingleDomain = async (domainId: ScanDomainId) => {
    if (!report || isBusy) return;
    setRescanningDomainId(domainId);
    try {
      const updatedDom = await scanWindowsDomain(domainId, report.scanDepth, resolvedPreviewKeysRef.current);
      const updatedSummaries = report.domainSummaries.map((d) =>
        d.domain === domainId ? updatedDom : d
      );
      const nextReport = buildFullScanReport(
        report.selectedDomains,
        updatedSummaries,
        report.telemetry,
        report.scanDepth,
        report.isLiveRuntime,
        report.durationMs + updatedDom.durationMs
      );
      const nextHistory = appendScanHistory(nextReport);
      setReport(nextReport);
      setScanHistory(nextHistory);

      const domMeta = SCAN_DOMAINS_META.find((m) => m.id === domainId);
      setStatusBanner({
        id: `autoscan-dom-${domainId}-${Date.now()}`,
        title: isKo ? '개별 영역 재스캔 완료' : 'Domain Re-Scan Complete',
        message: isKo
          ? `${domMeta?.titleKo || domainId}: ${updatedDom.healthyCount}/${updatedDom.totalChecks} 통과 (건강도 ${updatedDom.healthPercent}%)`
          : `${domMeta?.titleEn || domainId}: ${updatedDom.healthyCount}/${updatedDom.totalChecks} passed (${updatedDom.healthPercent}%)`,
        type: updatedDom.issues.length === 0 ? 'success' : 'warning',
        timestamp: nextReport.timestamp
      });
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

  const selectAllIssues = () => {
    setSelectedIssueIds(activeReportIssues.map((i) => i.id));
  };

  const selectSafeIssues = () => {
    setSelectedIssueIds(activeReportIssues.filter((i) => i.safeToBatch).map((i) => i.id));
  };

  const clearIssueSelection = () => {
    setSelectedIssueIds([]);
  };

  const applySingleIssue = async (issue: ScanIssue) => {
    if (isBusy || isExecuting) return;

    setIssueStates((prev) => ({ ...prev, [issue.id]: 'applying' }));
    const ok = await onExecuteFixRef.current(issue.recommendedFixKey);
    if (ok) {
      resolvedPreviewKeysRef.current.add(issue.recommendedFixKey);
    }
    setIssueStates((prev) => ({ ...prev, [issue.id]: ok ? 'applied' : 'failed' }));
  };

  const handleApplyAndVerify = async (issuesToApply: ScanIssue[]) => {
    if (!report || issuesToApply.length === 0 || isBusy) {
      return;
    }

    const beforeCount = activeReportIssues.length;
    const beforeScore = report.overallHealthScore;
    setPhase('applying');
    setVerifySummary(null);

    const initialStates: Record<string, IssueApplyState> = {};
    issuesToApply.forEach((i) => {
      initialStates[i.id] = 'pending';
    });
    setIssueStates(initialStates);

    if (createRestoreBeforeApply && onCreateRestorePoint) {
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

    for (let idx = 0; idx < issuesToApply.length; idx++) {
      const issue = issuesToApply[idx];
      setApplyProgress({
        currentIndex: idx + 1,
        totalCount: issuesToApply.length,
        currentTitle: isKo ? issue.titleKo : issue.titleEn
      });
      setIssueStates((prev) => ({ ...prev, [issue.id]: 'applying' }));
      const ok = await onExecuteFixRef.current(issue.recommendedFixKey);
      if (ok) {
        appliedCount++;
        resolvedPreviewKeysRef.current.add(issue.recommendedFixKey);
        setIssueStates((prev) => ({ ...prev, [issue.id]: 'applied' }));
      } else {
        failedCount++;
        setIssueStates((prev) => ({ ...prev, [issue.id]: 'failed' }));
      }
    }

    setApplyProgress(null);
    setPhase('verifying');
    setStreamingDomains([]);
    setStatusBanner({
      id: `autoscan-verify-${Date.now()}`,
      title: isKo ? '해결 후 자동 재검증 스캔 중' : 'Running Verification Rescan',
      message: isKo
        ? `${appliedCount}건 적용 완료 · 문제가 정상 해소되었는지 다시 점검합니다...`
        : `${appliedCount} fix(es) applied · Re-scanning Windows to verify resolution...`,
      type: 'running',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });

    const verifiedReport = await runWindowsAutoScan(
      report.selectedDomains,
      (prog) => setScanProgress(prog),
      undefined,
      resolvedPreviewKeysRef.current,
      report.scanDepth,
      (_domRes, partial) => setStreamingDomains(partial)
    );

    if (verifiedReport) {
      const afterActiveIssues = verifiedReport.issues.filter((i) => !ignoredIssueIds.includes(i.id));
      const afterCount = afterActiveIssues.length;
      const resolvedCount = Math.max(0, beforeCount - afterCount);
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
        resolvedCount
      });
      setPhase('verified');

      setStatusBanner({
        id: `autoscan-verified-${Date.now()}`,
        title: isKo ? '자동 해결 및 재검증 완료' : 'Auto-Fix & Verification Complete',
        message: isKo
          ? `해결 전 ${beforeCount}건 → 재스캔 후 ${afterCount}건 (${resolvedCount}건 해소 · 건강도 ${beforeScore}→${verifiedReport.overallHealthScore})`
          : `Before: ${beforeCount} → After: ${afterCount} (${resolvedCount} resolved · Score ${beforeScore}→${verifiedReport.overallHealthScore})`,
        type: afterCount === 0 ? 'success' : 'warning',
        timestamp: verifiedReport.timestamp
      });
    } else {
      setPhase('diagnosed');
    }
  };

  const surfaceBg = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/80 border-white/10 text-slate-100';

  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  const currentScanningDomainMeta = SCAN_DOMAINS_META.find((d) => d.id === scanProgress.currentDomain);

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

  const totalEstimatedSec = selectedIssues.reduce((acc, i) => acc + (i.estimatedSec || 5), 0);

  return (
    <section
      aria-label={isKo ? '윈도우 자동 오류 스캔 및 해결' : 'Windows Auto-Scan and Fix'}
      className={`rounded-2xl border transition-colors ${surfaceBg}`}
    >
      {/* Top Control Header */}
      <div className="px-5 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isLight ? 'bg-emerald-600 text-white' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
            }`}
          >
            <ScanSearch className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className={`text-base font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {isKo ? '윈도우 자동 오류 스캔 및 정밀 해결' : 'Windows Auto-Diagnostics & Verified Resolver'}
              </h2>
              {report && (
                <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
                  · {report.isLiveRuntime ? (isKo ? '실시간 Windows 점검' : 'Live Windows Probe') : (isKo ? '미리보기 진단' : 'Preview Simulation')}
                </span>
              )}
            </div>
            <p className={`text-xs mt-0.5 leading-relaxed ${mutedText}`}>
              {isKo
                ? '서비스·업데이트 오류 코드(0x800), BSOD·LiveKernelEvent·PnP, 앱 충돌(1000/1002), 캐시·전원, 보안(Defender·서명)·셸 60개 항목을 분석해 근본 원인별 복구 순서를 제안합니다.'
                : 'Runs 60 precision probes across update codes, BSOD/LiveKernelEvent/PnP, app crashes (1000/1002), caches/power, and security/shell with root-cause repair roadmaps.'}
            </p>
          </div>
        </div>

        {/* Depth Selector + History + Exports + Primary Scan Trigger */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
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
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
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

          {report && phase !== 'scanning' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopySummary}
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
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
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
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
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
            </div>
          )}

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
              onClick={handleStartScan}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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

      <div className={`px-5 pb-5 pt-4 border-t space-y-5 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
        {/* Standard Privilege Advisory when running live without Admin elevation */}
        {isLiveWindowsRuntime() && isAdmin === false && (
          <div
            role="note"
            className={`px-4 py-3 rounded-xl border flex items-start gap-2.5 text-xs ${
              isLight
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-amber-950/30 border-amber-500/35 text-amber-200'
            }`}
          >
            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              {isKo
                ? '현재 표준 사용자 권한으로 실행 중입니다. 읽기 전용 자동 스캔은 정상 작동하지만, 서비스 재시작·DISM·레지스트리 해결 작업을 적용하려면 관리자 권한 실행을 권장합니다.'
                : 'Running without Administrator elevation. Read-only auto-scans work normally, while applying service, DISM, or registry fixes requires elevated privileges.'}
            </span>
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

        {/* 4-Domain Scope Checkboxes */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              {isKo ? '점검 대상 영역 선택' : 'Select Scan Scope'}
              <span className={`ml-2 font-normal ${mutedText}`}>
                · {scanDepth === 'deep'
                  ? (isKo ? '심층(60항목): 업데이트 오류 코드 · 앱 충돌 · LiveKernelEvent · DISM · BSOD · 24h 이벤트 · 서명 정책' : 'Deep (60 probes): Update Codes, App Crashes, LiveKernelEvent, DISM, BSOD, 24h events & Drivers')
                  : (isKo ? '빠른 점검(43항목): 핵심 서비스 · 업데이트 코드 · 앱 충돌 · SMART/PnP · BSOD · 전원 · 보안 정책' : 'Quick (43 probes): Services, Update Codes, App Crashes, SMART/PnP, BSOD, Power & Security')}
              </span>
            </span>
            <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
              {isKo ? `${selectedDomains.length} / 4 영역 선택됨` : `${selectedDomains.length} / 4 selected`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {SCAN_DOMAINS_META.map((dom) => {
              const checked = selectedDomains.includes(dom.id);
              return (
                <label
                  key={dom.id}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border transition-colors cursor-pointer ${
                    checked
                      ? isLight
                        ? 'bg-emerald-50/70 border-emerald-400 text-slate-900'
                        : 'bg-emerald-950/30 border-emerald-500/40 text-slate-100'
                      : isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-600'
                      : 'bg-slate-950/50 border-white/10 text-slate-400'
                  } ${isBusy ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isBusy}
                    onChange={() => toggleDomain(dom.id)}
                    className="mt-0.5 w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-snug">{isKo ? dom.titleKo : dom.titleEn}</div>
                    <p className={`text-[11px] mt-0.5 leading-snug ${mutedText}`}>{isKo ? dom.descKo : dom.descEn}</p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Scanning / Verifying Progress Bar + Live Progressive Domain Feed */}
        {(phase === 'scanning' || phase === 'verifying') && (
          <div
            role="status"
            aria-live="polite"
            className={`p-4 rounded-xl border space-y-3 ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                <span>
                  {phase === 'verifying'
                    ? (isKo ? '해결 후 자동 재검증 중: ' : 'Verification rescan: ')
                    : (isKo ? '자동 점검 진행 중: ' : 'Scanning: ')}
                  {currentScanningDomainMeta
                    ? (isKo ? currentScanningDomainMeta.titleKo : currentScanningDomainMeta.titleEn)
                    : ''}
                </span>
              </span>
              <span className="font-mono font-bold tabular-nums">
                {scanProgress.percent}% ({scanProgress.completedCount}/{scanProgress.totalCount})
              </span>
            </div>
            <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
              <div
                className="h-full bg-emerald-500 transition-all duration-150"
                style={{ width: `${Math.max(8, scanProgress.percent)}%` }}
              />
            </div>

            {streamingDomains.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                {streamingDomains.map((sd) => {
                  const meta = SCAN_DOMAINS_META.find((m) => m.id === sd.domain);
                  return (
                    <div
                      key={sd.domain}
                      className={`px-3 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${
                        isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-white/10'
                      }`}
                    >
                      <span className="truncate font-semibold">{meta ? (isKo ? meta.titleKo.split('·')[0].trim() : meta.titleEn.split(',')[0]) : sd.domain}</span>
                      <span className="font-mono tabular-nums shrink-0 text-emerald-500 font-bold">
                        {sd.healthyCount}/{sd.totalChecks}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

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

        {/* Post-Apply Verification Result Summary (Before → After Count & Health Score) */}
        {phase === 'verified' && verifySummary && (
          <div
            role="status"
            aria-live="polite"
            className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
              verifySummary.afterCount === 0
                ? isLight
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-100'
                : isLight
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-amber-950/40 border-amber-500/40 text-amber-100'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {verifySummary.afterCount === 0 ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <div className="text-sm font-bold">
                  {isKo ? '적용 및 자동 재검증 결과 리포트' : 'Auto-Fix & Verification Rescan Summary'}
                </div>
                <p className="text-xs font-mono tabular-nums">
                  {isKo
                    ? `오류: ${verifySummary.beforeCount}건 → ${verifySummary.afterCount}건 (${verifySummary.resolvedCount}건 해소) · 건강도: ${verifySummary.beforeScore}/100 → ${verifySummary.afterScore}/100 (${verifySummary.afterScore - verifySummary.beforeScore >= 0 ? `+${verifySummary.afterScore - verifySummary.beforeScore}` : verifySummary.afterScore - verifySummary.beforeScore}점) · 성공 ${verifySummary.appliedCount}건${verifySummary.failedCount > 0 ? `, 실패 ${verifySummary.failedCount}건` : ''}`
                    : `Issues: ${verifySummary.beforeCount} → ${verifySummary.afterCount} (${verifySummary.resolvedCount} resolved) · Health: ${verifySummary.beforeScore} → ${verifySummary.afterScore} · Applied ${verifySummary.appliedCount}${verifySummary.failedCount > 0 ? `, Failed ${verifySummary.failedCount}` : ''}`}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Diagnosed Report Section */}
        {report && phase !== 'scanning' && (
          <div className="space-y-4">
            {/* Telemetry Unboxed Line */}
            <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono tabular-nums ${mutedText}`}>
              <span>{report.telemetry.osCaption} (Build {report.telemetry.osBuild})</span>
              <span aria-hidden="true">·</span>
              <span>{isKo ? `가동 ${report.telemetry.uptimeHours}시간` : `Uptime ${report.telemetry.uptimeHours}h`}</span>
              <span aria-hidden="true">·</span>
              <span>{`RAM ${report.telemetry.ramUsedPercent}% (${report.telemetry.ramTotalGb}GB)`}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isKo
                  ? `C: 여유 ${report.telemetry.cFreeGb}GB (${report.telemetry.cFreePercent}%)`
                  : `C: Free ${report.telemetry.cFreeGb}GB (${report.telemetry.cFreePercent}%)`}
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
            {(report.selectedDomains.includes('integrity_boot') || report.diagnosticEvents.length > 0) && (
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
                        ? '블루스크린(BSOD) · 업데이트 · 앱 · 드라이버 오류 코드 분석'
                        : 'BSOD Stop Codes & Extracted Event Fault Analysis'}
                    </span>
                  </div>
                  <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                    {report.bsodEvents.length > 0 || report.diagnosticEvents.length > 0
                      ? (isKo
                          ? `BSOD ${report.bsodEvents.length}건 · 이벤트 코드 ${report.diagnosticEvents.length}건`
                          : `${report.bsodEvents.length} BSOD · ${report.diagnosticEvents.length} event code(s)`)
                      : (isKo ? '최근 감지된 코드 없음 (정상)' : 'No error codes detected')}
                  </span>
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
                  <div className="flex items-center gap-2">
                    <Layers className={`w-4 h-4 shrink-0 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
                    <div>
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
                  isLight ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-emerald-950/25 border-emerald-500/30 text-emerald-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
                  <div>
                    <div className="text-sm font-bold">
                      {isKo ? '선택한 모든 Windows 영역이 정상 상태입니다' : 'All checked Windows areas look healthy'}
                    </div>
                    <p className={`text-xs mt-0.5 ${isLight ? 'text-emerald-800' : 'text-emerald-200/80'}`}>
                      {isKo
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
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={createRestoreBeforeApply}
                          disabled={isBusy}
                          onChange={(e) => setCreateRestoreBeforeApply(e.target.checked)}
                          className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                        />
                        <ShieldCheck className={`w-4 h-4 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                        <span>{isKo ? '적용 전 시스템 복원 지점 자동 생성 (권장)' : 'Create system restore point before applying'}</span>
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
                                    {issue.needsReboot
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
                                  <span>{isKo ? '기술 세부' : 'Spec'}</span>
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

                          {/* Technical Specification Drawer */}
                          {isTechExpanded && fixInfo && (
                            <div
                              className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                                isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-900/90 border-white/10 text-slate-300'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
                                <span>{isKo ? `해결 키: ${issue.recommendedFixKey}` : `Handler: ${issue.recommendedFixKey}`}</span>
                                <span aria-hidden="true">·</span>
                                <span>{isKo ? `위험 등급: ${fixInfo.riskLevel}` : `Risk: ${fixInfo.riskLevel}`}</span>
                                <span aria-hidden="true">·</span>
                                <span>{isKo ? `배치 안전성: ${issue.safeToBatch ? '안전' : '수동 권장'}` : `Batch Safe: ${issue.safeToBatch ? 'Yes' : 'Manual'}`}</span>
                              </div>
                              <p className={`leading-relaxed ${mutedText}`}>{fixInfo.technicalDetail}</p>
                            </div>
                          )}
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
    </section>
  );
};

export default AutoDiagnosticsPanel;
