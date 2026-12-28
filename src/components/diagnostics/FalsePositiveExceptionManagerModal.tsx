import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  ListFilter,
  Plus,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';
import { ExceptionCategoryStatsChart } from '@/components/diagnostics/ExceptionCategoryStatsChart';
import { ExceptionServerSyncPanel } from '@/components/diagnostics/ExceptionServerSyncPanel';
import { SCAN_DOMAINS_META, type ScanDomainId, type ScanIssue } from '@/services/windowsAutoScanner';
import {
  HOME_OFFICE_CATEGORY_META,
  HOME_OFFICE_EXCLUSION_CATALOG,
  HomeOfficeExclusionCategory,
  HomeOfficeExclusionPrefs,
  HomeOfficeExclusionScope,
  MAX_CUSTOM_EXCLUSION_ENTRIES,
  addCustomExclusionEntry,
  clearAutoRegisteredExceptions,
  clearCustomExclusionEntries,
  evaluateHomeOfficeIssueExclusion,
  exportHomeOfficeSyncBundle,
  getEffectiveHomeOfficeExcludedIds,
  getHomeOfficeExclusionDisplayMeta,
  isProtectedCriticalIssueId,
  mergeSyncedHomeOfficePayload,
  removeAutoRegisteredException,
  removeCustomExclusionEntry,
  toggleHomeOfficeRule
} from '@/services/homeOfficeExclusionService';
import {
  ExceptionSyncStatusRecord,
  ServerEndpointConfig,
  buildServerBaseUrl,
  clearExceptionSyncStatus,
  loadExceptionSyncStatus,
  loadServerEndpoint,
  pullHomeOfficeExceptionsFromServer,
  pushHomeOfficeExceptionsToServer,
  saveExceptionSyncStatus
} from '@/services/reportServerService';

export interface FalsePositiveExceptionManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
  isKo: boolean;
  prefs: HomeOfficeExclusionPrefs;
  reportIssues?: ScanIssue[];
  reportScanId?: string;
  initialTab?: 'list' | 'add' | 'stats' | 'sync';
}

type SourceFilter = 'all' | 'manual' | 'auto' | 'builtin';

interface UnifiedExceptionRow {
  key: string;
  id: string;
  source: 'manual' | 'auto' | 'builtin';
  title: string;
  category: HomeOfficeExclusionCategory;
  scope: HomeOfficeExclusionScope;
  domain?: ScanDomainId;
  reason?: string;
  timestamp?: string;
  isActive: boolean;
  isHighFp?: boolean;
  hasGuard?: boolean;
}

const formatTimestamp = (iso?: string): string | undefined => {
  if (!iso) return undefined;
  if (iso.startsWith('1970-01-01')) return undefined;
  return iso.replace('T', ' ').slice(0, 16);
};

export const FalsePositiveExceptionManagerModal: React.FC<FalsePositiveExceptionManagerModalProps> = ({
  isOpen,
  onClose,
  isLight,
  isKo,
  prefs,
  reportIssues = [],
  reportScanId,
  initialTab = 'list'
}) => {
  const [activeTab, setActiveTab] = useState<'list' | 'add' | 'stats' | 'sync'>(initialTab);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<HomeOfficeExclusionCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState<'manual' | 'auto' | null>(null);
  const [confirmReplaceAction, setConfirmReplaceAction] = useState<'pull' | 'push' | null>(null);
  const [serverEndpoint, setServerEndpoint] = useState<ServerEndpointConfig>(() => loadServerEndpoint());
  const [syncStatus, setSyncStatus] = useState<ExceptionSyncStatusRecord | null>(() => loadExceptionSyncStatus());
  const [syncBusy, setSyncBusy] = useState(false);
  const [showGuardDetails, setShowGuardDetails] = useState(false);
  const [scrollToTop10Token, setScrollToTop10Token] = useState(0);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const syncBusyRef = useRef(false);

  // Manual add form state
  const [formId, setFormId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<HomeOfficeExclusionCategory>('optional_service');
  const [formScope, setFormScope] = useState<HomeOfficeExclusionScope>('both');
  const [formDomain, setFormDomain] = useState<ScanDomainId | ''>('');
  const [formReason, setFormReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setConfirmClear(null);
    setConfirmReplaceAction(null);
    setServerEndpoint(loadServerEndpoint());
    setSyncStatus(loadExceptionSyncStatus());
    setShowGuardDetails(false);
    setFormError(null);
    setNotice(null);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmReplaceAction) {
        setConfirmReplaceAction(null);
        return;
      }
      if (confirmClear) {
        setConfirmClear(null);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, confirmReplaceAction, confirmClear, onClose]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

  const flash = (ok: boolean, text: string) => {
    setNotice({ ok, text });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
      noticeTimerRef.current = null;
    }, 3200);
  };

  const activeExcludedIds = useMemo(() => getEffectiveHomeOfficeExcludedIds(prefs), [prefs]);
  const autoRegisteredSet = useMemo(
    () => new Set(prefs.autoRegisteredIds || []),
    [prefs.autoRegisteredIds]
  );
  const customEntries = prefs.customEntries || [];

  const unifiedRows = useMemo<UnifiedExceptionRow[]>(() => {
    const rows: UnifiedExceptionRow[] = [];

    for (const c of customEntries) {
      rows.push({
        key: `manual:${c.id}`,
        id: c.id,
        source: 'manual',
        title: c.title,
        category: c.category,
        scope: c.scope,
        domain: c.domain,
        reason: c.reason,
        timestamp: formatTimestamp(c.addedAt),
        isActive: !isProtectedCriticalIssueId(c.id)
      });
    }

    for (const entry of HOME_OFFICE_EXCLUSION_CATALOG) {
      const isAuto = autoRegisteredSet.has(entry.id);
      const isActive = activeExcludedIds.has(entry.id);
      if (isAuto) {
        rows.push({
          key: `auto:${entry.id}`,
          id: entry.id,
          source: 'auto',
          title: isKo ? entry.titleKo : entry.titleEn,
          category: entry.category,
          scope: entry.scope,
          domain: entry.domain,
          reason: isKo ? entry.reasonKo : entry.reasonEn,
          timestamp: formatTimestamp(prefs.autoRegisteredMeta?.[entry.id]?.registeredAt),
          isActive,
          isHighFp: entry.isHighFalsePositive,
          hasGuard: Boolean(entry.guard)
        });
      } else {
        rows.push({
          key: `builtin:${entry.id}`,
          id: entry.id,
          source: 'builtin',
          title: isKo ? entry.titleKo : entry.titleEn,
          category: entry.category,
          scope: entry.scope,
          domain: entry.domain,
          reason: isKo ? entry.reasonKo : entry.reasonEn,
          isActive,
          isHighFp: entry.isHighFalsePositive,
          hasGuard: Boolean(entry.guard)
        });
      }
    }

    return rows;
  }, [customEntries, autoRegisteredSet, activeExcludedIds, isKo, prefs.autoRegisteredMeta]);

  const builtinActiveCount = useMemo(
    () => unifiedRows.filter((r) => r.source === 'builtin' && r.isActive).length,
    [unifiedRows]
  );
  const autoCount = autoRegisteredSet.size;
  const manualCount = customEntries.length;
  const totalActiveCount = useMemo(
    () => unifiedRows.filter((r) => r.isActive).length,
    [unifiedRows]
  );

  const autoGuardSummary = useMemo(() => {
    const liveBlocked: Array<{
      id: string;
      title: string;
      category: HomeOfficeExclusionCategory;
      reason: string;
    }> = [];
    for (const issue of reportIssues) {
      const decision = evaluateHomeOfficeIssueExclusion(issue, reportIssues, prefs, activeExcludedIds);
      if (!decision.blockedByGuard) continue;
      const meta = getHomeOfficeExclusionDisplayMeta(issue.id, prefs);
      liveBlocked.push({
        id: issue.id,
        title: isKo ? meta?.titleKo || issue.titleKo : meta?.titleEn || issue.titleEn,
        category: meta?.category || 'optional_service',
        reason: isKo
          ? decision.guardReasonKo || '연관 오류 또는 안전 기준에 의해 자동 보호됨'
          : decision.guardReasonEn || 'Protected automatically by safety guard'
      });
    }
    const history = prefs.filterStatsHistory || [];
    const cumulativeBlocked = history.reduce((sum, snap) => sum + (snap.totalGuarded || 0), 0);
    const activeGuardRuleCount = HOME_OFFICE_EXCLUSION_CATALOG.filter(
      (entry) => Boolean(entry.guard) && activeExcludedIds.has(entry.id)
    ).length;
    const effectiveCumulativeBlocked = Math.max(cumulativeBlocked, liveBlocked.length);
    return {
      liveBlocked,
      liveCount: liveBlocked.length,
      cumulativeBlocked: effectiveCumulativeBlocked,
      activeGuardRuleCount,
      hasLiveScan: reportIssues.length > 0
    };
  }, [reportIssues, prefs, activeExcludedIds, isKo]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedRows.filter((row) => {
      if (sourceFilter !== 'all' && row.source !== sourceFilter) return false;
      if (categoryFilter !== 'all' && row.category !== categoryFilter) return false;
      if (!q) return true;
      const catMeta = HOME_OFFICE_CATEGORY_META[row.category];
      const hay = `${row.id} ${row.title} ${row.reason || ''} ${catMeta.labelKo} ${catMeta.labelEn}`.toLowerCase();
      return hay.includes(q);
    });
  }, [unifiedRows, sourceFilter, categoryFilter, search]);

  const persistSyncStatus = (record: Omit<ExceptionSyncStatusRecord, 'lastSyncedAt'> & { lastSyncedAt?: string }) => {
    try {
      const saved = saveExceptionSyncStatus(record);
      setSyncStatus(saved);
    } catch {
      // Ignore storage write errors
    }
  };

  const handleServerPull = async (
    mode: 'merge' | 'replace' = 'merge',
    overrideEndpoint?: ServerEndpointConfig
  ) => {
    if (syncBusyRef.current) return;
    const ep = overrideEndpoint || loadServerEndpoint();
    setServerEndpoint(ep);
    if (!ep.host) {
      setActiveTab('sync');
      flash(
        false,
        isKo
          ? '먼저 [서버 동기화] 탭에서 보고서 수신 서버 IP 주소를 설정해 주세요.'
          : 'Configure a report server IP in the Server Sync tab first.'
      );
      return;
    }
    const targetUrl = buildServerBaseUrl(ep);
    syncBusyRef.current = true;
    setSyncBusy(true);
    try {
      const res = await pullHomeOfficeExceptionsFromServer(ep);
      if (!mountedRef.current) return;
      if (!res.success || !res.bundle) {
        const errMsg = res.error || (isKo ? '서버에서 가져오지 못했습니다.' : 'Pull failed.');
        persistSyncStatus({
          lastAction: 'pull',
          lastStatus: 'error',
          lastEndpoint: targetUrl,
          lastMode: mode,
          lastError: errMsg
        });
        flash(false, errMsg);
        return;
      }
      const bundleObj = res.bundle as {
        revision?: number;
        customEntries?: unknown[];
        filterStatsHistory?: unknown[];
      };
      const merged = mergeSyncedHomeOfficePayload(res.bundle as any, mode, prefs);
      persistSyncStatus({
        lastAction: 'pull',
        lastStatus: 'ok',
        lastEndpoint: targetUrl,
        lastMode: mode,
        lastRevision: typeof bundleObj.revision === 'number' ? bundleObj.revision : undefined,
        addedManualCount: merged.addedManualCount,
        addedStatsCount: merged.addedStatsCount,
        serverManualCount: Array.isArray(bundleObj.customEntries) ? bundleObj.customEntries.length : undefined,
        serverStatsCount: Array.isArray(bundleObj.filterStatsHistory)
          ? bundleObj.filterStatsHistory.length
          : undefined
      });
      flash(
        true,
        isKo
          ? mode === 'replace'
            ? `서버 기준으로 교체 완료: 사용자 예외 ${merged.addedManualCount}건 · 누적 통계 ${merged.addedStatsCount}회차 적용됨`
            : `서버 동기화 완료: 사용자 예외 +${merged.addedManualCount}종 · 누적 통계 +${merged.addedStatsCount}회차 병합됨`
          : mode === 'replace'
          ? `Replaced local data from server: ${merged.addedManualCount} manual rule(s), ${merged.addedStatsCount} scan(s).`
          : `Synced from server: +${merged.addedManualCount} manual rule(s), +${merged.addedStatsCount} scan(s).`
      );
    } finally {
      syncBusyRef.current = false;
      if (mountedRef.current) {
        setSyncBusy(false);
      }
    }
  };

  const handleServerPush = async (
    mode: 'merge' | 'replace' = 'merge',
    overrideEndpoint?: ServerEndpointConfig
  ) => {
    if (syncBusyRef.current) return;
    const ep = overrideEndpoint || loadServerEndpoint();
    setServerEndpoint(ep);
    if (!ep.host) {
      setActiveTab('sync');
      flash(
        false,
        isKo
          ? '먼저 [서버 동기화] 탭에서 보고서 수신 서버 IP 주소를 설정해 주세요.'
          : 'Configure a report server IP in the Server Sync tab first.'
      );
      return;
    }
    const targetUrl = buildServerBaseUrl(ep);
    syncBusyRef.current = true;
    setSyncBusy(true);
    try {
      const bundle = exportHomeOfficeSyncBundle(prefs, ep.senderLabel || undefined);
      const res = await pushHomeOfficeExceptionsToServer(bundle as unknown as Record<string, unknown>, mode, ep);
      if (!mountedRef.current) return;
      if (!res.success || !res.bundle) {
        const errMsg = res.error || (isKo ? '서버로 올리지 못했습니다.' : 'Push failed.');
        persistSyncStatus({
          lastAction: 'push',
          lastStatus: 'error',
          lastEndpoint: targetUrl,
          lastMode: mode,
          lastError: errMsg
        });
        flash(false, errMsg);
        return;
      }
      const bundleObj = res.bundle as {
        revision?: number;
        customEntries?: unknown[];
        filterStatsHistory?: unknown[];
      };
      const rev = typeof bundleObj.revision === 'number' ? bundleObj.revision : undefined;
      persistSyncStatus({
        lastAction: 'push',
        lastStatus: 'ok',
        lastEndpoint: targetUrl,
        lastMode: mode,
        lastRevision: rev,
        serverManualCount: Array.isArray(bundleObj.customEntries) ? bundleObj.customEntries.length : undefined,
        serverStatsCount: Array.isArray(bundleObj.filterStatsHistory)
          ? bundleObj.filterStatsHistory.length
          : undefined
      });
      flash(
        true,
        isKo
          ? mode === 'replace'
            ? `서버 중앙 저장소를 현재 PC 데이터로 교체했습니다.${rev ? ` (리비전 r${rev})` : ''}`
            : `서버 중앙 저장소로 병합 동기화했습니다.${rev ? ` (리비전 r${rev})` : ''}`
          : mode === 'replace'
          ? `Replaced server central exceptions.${rev ? ` (r${rev})` : ''}`
          : `Uploaded and merged exceptions to server.${rev ? ` (r${rev})` : ''}`
      );
    } finally {
      syncBusyRef.current = false;
      if (mountedRef.current) {
        setSyncBusy(false);
      }
    }
  };

  const candidateIssues = useMemo(() => {
    const catalogIds = new Set<string>();
    for (const entry of HOME_OFFICE_EXCLUSION_CATALOG) {
      catalogIds.add(entry.id);
      if (entry.aliases) {
        for (const alias of entry.aliases) catalogIds.add(alias);
      }
    }
    const customIds = new Set(customEntries.map((c) => c.id.toLowerCase()));
    return reportIssues.filter((issue) => {
      if (issue.policyLocked) return false;
      if (issue.severity === 'critical') return false;
      if (isProtectedCriticalIssueId(issue.id)) return false;
      if (catalogIds.has(issue.id)) return false;
      if (customIds.has(issue.id.toLowerCase())) return false;
      return true;
    });
  }, [reportIssues, customEntries]);

  const trimmedFormId = formId.trim();
  const liveIdWarning = useMemo(() => {
    if (!trimmedFormId) return null;
    if (isProtectedCriticalIssueId(trimmedFormId)) {
      return isKo
        ? '보안·디스크·BSOD 핵심 오류는 안전을 위해 예외로 등록할 수 없습니다.'
        : 'Protected critical hardware/security/BSOD faults cannot be excluded.';
    }
    if (HOME_OFFICE_EXCLUSION_CATALOG.some((e) => e.id === trimmedFormId || e.aliases?.includes(trimmedFormId))) {
      return isKo
        ? '이미 기본 규칙 목록에 포함된 항목입니다. 목록 탭에서 체크하여 활성화하세요.'
        : 'Already in the built-in rule catalog. Enable it from the List tab.';
    }
    if (customEntries.some((e) => e.id.toLowerCase() === trimmedFormId.toLowerCase())) {
      return isKo
        ? '이미 사용자 예외 목록에 등록된 항목 ID입니다.'
        : 'This ID is already registered in your manual exceptions.';
    }
    return null;
  }, [trimmedFormId, isKo, customEntries]);

  if (!isOpen) return null;

  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const hairline = isLight ? 'border-slate-200' : 'border-white/10';
  const surfaceBg = isLight ? 'bg-slate-50' : 'bg-slate-950/60';
  const inputClass = isLight
    ? 'w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40'
    : 'w-full px-3 py-2 rounded-lg border border-white/15 bg-slate-950/70 text-slate-100 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/40';

  const getDomainLabel = (domain?: ScanDomainId): string | null => {
    if (!domain) return null;
    const found = SCAN_DOMAINS_META.find((d) => d.id === domain);
    if (!found) return domain;
    return isKo ? found.titleKo : found.titleEn;
  };

  const handleSelectCandidate = (issue: ScanIssue) => {
    setFormId(issue.id);
    setFormTitle(isKo ? issue.titleKo : issue.titleEn);
    setFormDomain(issue.domain);
    setFormReason(
      isKo
        ? `현재 환경에서 오탐지로 확인됨 (${issue.evidenceKo || ''})`.slice(0, 280)
        : `Confirmed false positive (${issue.evidenceEn || ''})`.slice(0, 280)
    );
    setFormError(null);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const res = addCustomExclusionEntry({
      id: formId,
      title: formTitle,
      category: formCategory,
      scope: formScope,
      domain: formDomain || undefined,
      reason: formReason || undefined
    });

    if (!res.ok) {
      const msgMap: Record<string, { ko: string; en: string }> = {
        invalid_id: {
          ko: '항목 ID는 영문·숫자·밑줄(_)·하이픈(-)·점(.)·콜론(:)으로 2~100자 이내여야 합니다.',
          en: 'ID must be 2-100 characters using letters, numbers, _, -, ., or :.'
        },
        empty_title: {
          ko: '표시 이름(제목)을 입력해 주세요.',
          en: 'Please enter a display title.'
        },
        protected_critical: {
          ko: '보안·디스크·BSOD 핵심 오류는 안전을 위해 수동 예외에 추가할 수 없습니다.',
          en: 'Core security, disk, or BSOD faults cannot be excluded for safety.'
        },
        duplicate_builtin: {
          ko: '이미 기본 카탈로그에 있는 항목입니다. [예외 목록 조회] 탭에서 활성 상태를 전환하세요.',
          en: 'This ID already exists in the built-in catalog. Toggle it in the List tab.'
        },
        duplicate_custom: {
          ko: '동일한 항목 ID가 이미 사용자 예외 목록에 등록되어 있습니다.',
          en: 'A manual exception with this ID already exists.'
        },
        limit_reached: {
          ko: `사용자 예외 항목은 최대 ${MAX_CUSTOM_EXCLUSION_ENTRIES}개까지 등록할 수 있습니다.`,
          en: `Up to ${MAX_CUSTOM_EXCLUSION_ENTRIES} manual exceptions are allowed.`
        }
      };
      const entry = res.errorCode ? msgMap[res.errorCode] : null;
      setFormError(entry ? (isKo ? entry.ko : entry.en) : isKo ? '등록에 실패했습니다.' : 'Failed to add entry.');
      return;
    }

    const addedTitle = res.entry?.title || formTitle.trim();
    setFormId('');
    setFormTitle('');
    setFormReason('');
    setFormDomain('');
    setSourceFilter('manual');
    setSearch('');
    setActiveTab('list');
    flash(
      true,
      isKo
        ? `'${addedTitle}' 항목을 사용자 예외 목록에 추가했습니다.`
        : `Added '${addedTitle}' to manual exceptions.`
    );
  };

  const handleDeleteRow = (row: UnifiedExceptionRow) => {
    if (row.source === 'manual') {
      removeCustomExclusionEntry(row.id);
      flash(
        true,
        isKo
          ? `'${row.title}' 항목을 삭제했습니다.`
          : `Deleted '${row.title}'.`
      );
      return;
    }
    if (row.source === 'auto') {
      removeAutoRegisteredException(row.id);
      flash(
        true,
        isKo
          ? `'${row.title}' 자동 등록 예외를 삭제하고 다시 자동 등록되지 않도록 해제했습니다.`
          : `Removed auto-registered '${row.title}' and opted it out.`
      );
      return;
    }
    toggleHomeOfficeRule(row.id);
    flash(
      true,
      row.isActive
        ? isKo
          ? `'${row.title}' 항목을 제외 목록에서 해제했습니다.`
          : `Disabled built-in rule '${row.title}'.`
        : isKo
        ? `'${row.title}' 항목을 제외 목록에 활성화했습니다.`
        : `Enabled built-in rule '${row.title}'.`
    );
  };

  const handleExecuteConfirmClear = () => {
    if (confirmClear === 'manual') {
      clearCustomExclusionEntries();
      flash(
        true,
        isKo
          ? '사용자가 직접 추가한 예외 항목을 모두 삭제했습니다.'
          : 'Cleared all manually added exceptions.'
      );
    } else if (confirmClear === 'auto') {
      clearAutoRegisteredExceptions();
      flash(
        true,
        isKo
          ? '자동 등록된 예외 이력을 모두 비웠습니다.'
          : 'Cleared all auto-registered exceptions.'
      );
    }
    setConfirmClear(null);
  };

  const sourceLabels: Record<UnifiedExceptionRow['source'], { ko: string; en: string }> = {
    manual: { ko: '사용자 추가', en: 'Manual' },
    auto: { ko: '자동 등록', en: 'Auto-registered' },
    builtin: { ko: '기본 규칙', en: 'Built-in' }
  };

  return (
    <div
      className="fixed inset-0 z-[195] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          isKo
            ? '시스템 오탐지 제외 예외 목록 관리'
            : 'False-Positive Exception List Manager'
        }
        data-testid="fp-exception-manager-modal"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-slate-900 border-white/15 text-slate-100'
        }`}
      >
        {/* Header */}
        <div className={`px-6 py-4 border-b flex items-start justify-between gap-4 ${surfaceBg} ${hairline}`}>
          <div className="space-y-1 min-w-0">
            <h2 className="text-base font-bold tracking-tight">
              {isKo ? '오탐지 제외 예외 목록 관리' : 'False-Positive Exception Manager'}
            </h2>
            <p className={`text-xs ${mutedText} flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums`}>
              <span>{isKo ? `활성 제외 ${totalActiveCount}건` : `${totalActiveCount} active`}</span>
              <span aria-hidden="true">·</span>
              <span>{isKo ? `사용자 추가 ${manualCount}건` : `${manualCount} manual`}</span>
              <span aria-hidden="true">·</span>
              <span>{isKo ? `자동 등록 ${autoCount}건` : `${autoCount} auto`}</span>
              <span aria-hidden="true">·</span>
              <span>{isKo ? `기본 활성 ${builtinActiveCount}건` : `${builtinActiveCount} built-in active`}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isKo ? '닫기' : 'Close'}
            className={`p-1.5 rounded-lg border cursor-pointer shrink-0 transition-colors ${
              isLight
                ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className={`px-6 border-b flex items-center justify-between gap-4 ${hairline}`}>
          <div className="flex items-center gap-5">
            <button
              type="button"
              data-testid="fp-manager-tab-list"
              onClick={() => {
                setActiveTab('list');
                setFormError(null);
              }}
              className={`py-3 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeTab === 'list'
                  ? 'border-teal-600 text-teal-600 dark:text-teal-400'
                  : `border-transparent ${mutedText} hover:text-teal-500`
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              <span>{isKo ? '예외 목록 조회' : 'View Exceptions'}</span>
            </button>
            <button
              type="button"
              data-testid="fp-manager-tab-add"
              onClick={() => {
                setActiveTab('add');
                setConfirmClear(null);
              }}
              className={`py-3 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeTab === 'add'
                  ? 'border-teal-600 text-teal-600 dark:text-teal-400'
                  : `border-transparent ${mutedText} hover:text-teal-500`
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isKo ? '수동 추가' : 'Add Manual'}</span>
            </button>
            <button
              type="button"
              data-testid="fp-manager-tab-stats"
              onClick={() => {
                setActiveTab('stats');
                setConfirmClear(null);
                setConfirmReplaceAction(null);
                setFormError(null);
              }}
              className={`py-3 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeTab === 'stats'
                  ? 'border-teal-600 text-teal-600 dark:text-teal-400'
                  : `border-transparent ${mutedText} hover:text-teal-500`
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{isKo ? '통계 · 차트' : 'Stats & Chart'}</span>
            </button>
            <button
              type="button"
              data-testid="fp-manager-tab-sync"
              onClick={() => {
                setActiveTab('sync');
                setConfirmClear(null);
                setFormError(null);
              }}
              className={`py-3 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeTab === 'sync'
                  ? 'border-teal-600 text-teal-600 dark:text-teal-400'
                  : `border-transparent ${mutedText} hover:text-teal-500`
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>{isKo ? '서버 동기화' : 'Server Sync'}</span>
            </button>
          </div>

          {activeTab === 'list' && (manualCount > 0 || autoCount > 0) && (
            <div className="flex items-center gap-3">
              {manualCount > 0 && (
                <button
                  type="button"
                  data-testid="fp-manager-clear-manual-btn"
                  onClick={() => setConfirmClear('manual')}
                  className={`text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:underline ${
                    isLight ? 'text-rose-700' : 'text-rose-300'
                  }`}
                >
                  {isKo ? '사용자 추가 비우기' : 'Clear manual'}
                </button>
              )}
              {autoCount > 0 && (
                <button
                  type="button"
                  data-testid="fp-manager-clear-auto-btn"
                  onClick={() => setConfirmClear('auto')}
                  className={`text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:underline ${mutedText}`}
                >
                  {isKo ? '자동 등록 비우기' : 'Clear auto'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Live Auto-Guard Blocked Summary Card (always visible across tabs) */}
        <div
          data-testid="fp-manager-auto-guard-card"
          className={`px-6 py-2.5 border-b ${
            autoGuardSummary.liveCount > 0
              ? isLight
                ? 'bg-rose-50/75 border-rose-200/80'
                : 'bg-rose-950/25 border-rose-500/25'
              : isLight
              ? 'bg-teal-50/50 border-slate-200'
              : 'bg-teal-950/15 border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  autoGuardSummary.liveCount > 0
                    ? isLight
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-rose-500/20 text-rose-300'
                    : isLight
                    ? 'bg-teal-100 text-teal-700'
                    : 'bg-teal-500/20 text-teal-300'
                }`}
              >
                {autoGuardSummary.liveCount > 0 ? (
                  <ShieldAlert className="w-4 h-4" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span className="text-xs font-bold">
                    {isKo ? '실시간 자동 보호(Auto-Guard) 차단' : 'Live Auto-Guard Blocked'}
                  </span>
                  <span
                    data-testid="fp-manager-auto-guard-live-count"
                    className={`text-xs font-bold font-mono tabular-nums ${
                      autoGuardSummary.liveCount > 0
                        ? isLight
                          ? 'text-rose-700'
                          : 'text-rose-300'
                        : isLight
                        ? 'text-teal-800'
                        : 'text-teal-300'
                    }`}
                  >
                    {isKo
                      ? `현재 ${autoGuardSummary.liveCount}건`
                      : `${autoGuardSummary.liveCount} live`}
                  </span>
                  <span aria-hidden="true" className={mutedText}>·</span>
                  <span
                    data-testid="fp-manager-auto-guard-total-count"
                    className={`text-[11px] font-semibold font-mono tabular-nums ${mutedText}`}
                  >
                    {isKo
                      ? `누적 ${autoGuardSummary.cumulativeBlocked}건`
                      : `${autoGuardSummary.cumulativeBlocked} total`}
                  </span>
                  <span aria-hidden="true" className={mutedText}>·</span>
                  <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                    {isKo
                      ? `활성 보호 규칙 ${autoGuardSummary.activeGuardRuleCount}종`
                      : `${autoGuardSummary.activeGuardRuleCount} active guards`}
                  </span>
                </div>
                <p className={`text-[11px] truncate ${mutedText}`}>
                  {autoGuardSummary.liveCount > 0
                    ? isKo
                      ? '연관 실제 장애나 위험 근거가 감지되어 예외 제외를 자동으로 차단하고 문제 목록에 유지했습니다.'
                      : 'Corroborating faults or risk evidence kept these items visible instead of excluding them.'
                    : autoGuardSummary.hasLiveScan
                    ? isKo
                      ? '현재 진단에서 자동 보호로 차단된 항목이 없습니다.'
                      : 'No items were blocked by Auto-Guard in the current scan.'
                    : isKo
                    ? '진단을 실행하면 실시간 자동 보호 차단 건수가 여기에 표시됩니다.'
                    : 'Run a scan to inspect real-time Auto-Guard blocked items here.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {autoGuardSummary.liveCount > 0 && (
                <button
                  type="button"
                  data-testid="fp-manager-auto-guard-toggle-btn"
                  onClick={() => setShowGuardDetails((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                    isLight
                      ? 'bg-white border-rose-200 text-rose-800 hover:bg-rose-50'
                      : 'bg-rose-950/40 border-rose-500/35 text-rose-200 hover:bg-rose-950/70'
                  }`}
                >
                  <span>{isKo ? (showGuardDetails ? '차단 내역 접기' : '차단 내역 보기') : showGuardDetails ? 'Hide' : 'Details'}</span>
                  {showGuardDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
              <button
                type="button"
                data-testid="fp-manager-open-top10-btn"
                onClick={() => {
                  setActiveTab('stats');
                  setConfirmClear(null);
                  setFormError(null);
                  setScrollToTop10Token((n) => n + 1);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>{isKo ? 'TOP 10 차트' : 'Top 10'}</span>
              </button>
            </div>
          </div>

          {showGuardDetails && autoGuardSummary.liveBlocked.length > 0 && (
            <div
              data-testid="fp-manager-auto-guard-details"
              className={`mt-2.5 pt-2 border-t space-y-1.5 max-h-28 overflow-y-auto ${
                isLight ? 'border-rose-200/80' : 'border-rose-500/20'
              }`}
            >
              {autoGuardSummary.liveBlocked.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <span className="font-semibold">{item.title}</span>
                    <span className={`ml-1.5 font-mono text-[10.5px] ${mutedText}`}>{item.id}</span>
                  </div>
                  <span className={isLight ? 'text-rose-800' : 'text-rose-300'}>{item.reason}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Inline Notice / Confirm Strip */}
        {(notice || confirmClear) && (
          <div className={`px-6 py-2.5 border-b ${hairline}`}>
            {confirmClear ? (
              <div
                role="alertdialog"
                aria-label={isKo ? '일괄 삭제 확인' : 'Confirm bulk clear'}
                className="flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className={isLight ? 'text-rose-800 font-semibold' : 'text-rose-200 font-semibold'}>
                  {confirmClear === 'manual'
                    ? isKo
                      ? `사용자가 직접 추가한 예외 ${manualCount}건을 모두 삭제할까요?`
                      : `Delete all ${manualCount} manually added exceptions?`
                    : isKo
                    ? `자동 등록된 예외 이력 ${autoCount}건을 모두 비울까요?`
                    : `Clear all ${autoCount} auto-registered exception records?`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="fp-manager-confirm-clear-btn"
                    onClick={handleExecuteConfirmClear}
                    className="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer"
                  >
                    {isKo ? '확인 삭제' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(null)}
                    className={`px-3 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {isKo ? '취소' : 'Cancel'}
                  </button>
                </div>
              </div>
            ) : (
              notice && (
                <div
                  role={notice.ok ? 'status' : 'alert'}
                  className={`flex items-center gap-2 text-xs font-medium ${
                    notice.ok
                      ? isLight
                        ? 'text-emerald-800'
                        : 'text-emerald-300'
                      : isLight
                      ? 'text-rose-800'
                      : 'text-rose-300'
                  }`}
                >
                  {notice.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{notice.text}</span>
                </div>
              )
            )}
          </div>
        )}

        {/* Body */}
        {activeTab === 'list' && (
          <>
            {/* Filter & Search Toolbar */}
            <div className={`px-6 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${hairline}`}>
              <div
                className={`inline-flex items-center gap-1 p-1 rounded-lg ${
                  isLight ? 'bg-slate-100' : 'bg-slate-950/70'
                }`}
              >
                {(
                  [
                    { id: 'all', ko: `전체 (${unifiedRows.length})`, en: `All (${unifiedRows.length})` },
                    { id: 'manual', ko: `사용자 추가 (${manualCount})`, en: `Manual (${manualCount})` },
                    { id: 'auto', ko: `자동 등록 (${autoCount})`, en: `Auto (${autoCount})` },
                    {
                      id: 'builtin',
                      ko: `기본 규칙 (${HOME_OFFICE_EXCLUSION_CATALOG.length - autoCount})`,
                      en: `Built-in (${HOME_OFFICE_EXCLUSION_CATALOG.length - autoCount})`
                    }
                  ] as Array<{ id: SourceFilter; ko: string; en: string }>
                ).map((seg) => {
                  const active = sourceFilter === seg.id;
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      data-testid={`fp-manager-filter-${seg.id}`}
                      onClick={() => setSourceFilter(seg.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-colors ${
                        active
                          ? isLight
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'bg-slate-800 text-white shadow-xs'
                          : `${mutedText} hover:text-slate-900 dark:hover:text-slate-100`
                      }`}
                    >
                      {isKo ? seg.ko : seg.en}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <select
                  data-testid="fp-manager-category-filter"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as HomeOfficeExclusionCategory | 'all')}
                  aria-label={isKo ? '카테고리 필터' : 'Filter by category'}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs outline-none cursor-pointer ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-950/70 border-white/15 text-slate-100'
                  }`}
                >
                  <option value="all">{isKo ? '전체 카테고리' : 'All Categories'}</option>
                  {(Object.keys(HOME_OFFICE_CATEGORY_META) as HomeOfficeExclusionCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {isKo ? HOME_OFFICE_CATEGORY_META[cat].labelKo : HOME_OFFICE_CATEGORY_META[cat].labelEn}
                    </option>
                  ))}
                </select>
                <div className="relative flex-1 sm:flex-none sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    data-testid="fp-manager-search-input"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={isKo ? 'ID · 제목 · 사유 검색...' : 'Search ID, title, reason...'}
                    aria-label={isKo ? '예외 목록 검색' : 'Search exception list'}
                    className={`w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900'
                        : 'bg-slate-950/70 border-white/15 text-slate-100'
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* Flat Hairline-Divided List */}
            <div className={`flex-1 overflow-y-auto divide-y ${isLight ? 'divide-slate-200' : 'divide-white/10'}`}>
              {filteredRows.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-3">
                  <p className={`text-xs ${mutedText}`}>
                    {sourceFilter === 'manual' && manualCount === 0
                      ? isKo
                        ? '아직 사용자가 직접 추가한 예외 항목이 없습니다.'
                        : 'No manual exceptions have been added yet.'
                      : isKo
                      ? '조건에 맞는 예외 항목이 없습니다.'
                      : 'No exceptions match your current filter.'}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('add')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isKo ? '첫 예외 항목 추가' : 'Add First Exception'}</span>
                    </button>
                    {(search || sourceFilter !== 'all' || categoryFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setSourceFilter('all');
                          setCategoryFilter('all');
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                            : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {isKo ? '필터 초기화' : 'Reset filter'}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                filteredRows.map((row) => {
                  const catLabel = isKo
                    ? HOME_OFFICE_CATEGORY_META[row.category].labelKo
                    : HOME_OFFICE_CATEGORY_META[row.category].labelEn;
                  const scopeLabel =
                    row.scope === 'home'
                      ? isKo
                        ? '가정용 전용'
                        : 'Home only'
                      : isKo
                      ? '가정·사무 공통'
                      : 'Home & Office';
                  const srcLabel = isKo ? sourceLabels[row.source].ko : sourceLabels[row.source].en;
                  const domLabel = getDomainLabel(row.domain);

                  return (
                    <div
                      key={row.key}
                      data-testid={`fp-manager-row-${row.source}-${row.id}`}
                      className={`px-6 py-3 flex items-start justify-between gap-4 transition-colors ${
                        isLight ? 'hover:bg-slate-50/80' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-xs font-bold">{row.title}</span>
                          <span
                            className={`text-[11px] font-semibold ${
                              row.isActive
                                ? isLight
                                  ? 'text-teal-700'
                                  : 'text-teal-400'
                                : mutedText
                            }`}
                          >
                            {row.isActive
                              ? isKo
                                ? '적용 중'
                                : 'Active'
                              : isKo
                              ? '비활성'
                              : 'Inactive'}
                          </span>
                        </div>
                        <p className={`text-[11px] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${mutedText}`}>
                          <span className="font-mono">{row.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold">{srcLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{catLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{scopeLabel}</span>
                          {domLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{domLabel}</span>
                            </>
                          )}
                          {row.hasGuard && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{isKo ? '연관 오류 자동 보호' : 'Auto-Guard'}</span>
                            </>
                          )}
                          {row.timestamp && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{row.timestamp}</span>
                            </>
                          )}
                        </p>
                        {row.reason && (
                          <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                            {row.reason}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 pt-0.5">
                        {row.source === 'manual' ? (
                          <button
                            type="button"
                            data-testid={`fp-manager-delete-${row.id}`}
                            onClick={() => handleDeleteRow(row)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                              isLight
                                ? 'bg-white border-rose-200 text-rose-700 hover:bg-rose-50'
                                : 'bg-rose-950/30 border-rose-500/35 text-rose-300 hover:bg-rose-950/60'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isKo ? '삭제' : 'Delete'}</span>
                          </button>
                        ) : row.source === 'auto' ? (
                          <button
                            type="button"
                            data-testid={`fp-manager-delete-${row.id}`}
                            onClick={() => handleDeleteRow(row)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                              isLight
                                ? 'bg-white border-slate-300 text-slate-700 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700'
                                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-rose-950/40 hover:border-rose-500/35 hover:text-rose-300'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isKo ? '해제 · 삭제' : 'Remove'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid={`fp-manager-toggle-${row.id}`}
                            onClick={() => handleDeleteRow(row)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                              row.isActive
                                ? isLight
                                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                                : isLight
                                ? 'bg-teal-50 border-teal-300 text-teal-800 hover:bg-teal-100'
                                : 'bg-teal-950/40 border-teal-500/40 text-teal-200 hover:bg-teal-950/65'
                            }`}
                          >
                            {row.isActive
                              ? isKo
                                ? '제외 해제'
                                : 'Disable'
                              : isKo
                              ? '제외 활성화'
                              : 'Enable'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {activeTab === 'add' && (
          /* Manual Add Form */
          <form
            onSubmit={handleAddSubmit}
            data-testid="fp-manager-add-form"
            className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
          >
            {candidateIssues.length > 0 && (
              <div className={`pb-4 border-b space-y-2 ${hairline}`}>
                <div className="text-xs font-bold">
                  {isKo ? '현재 진단 결과에서 빠르게 선택' : 'Quick-fill from Current Scan'}
                </div>
                <p className={`text-[11px] ${mutedText}`}>
                  {isKo
                    ? '심각(critical) 등급과 보안·디스크 핵심 항목은 안전을 위해 자동 제외되었습니다.'
                    : 'Critical and core safety issues are excluded from quick-fill for protection.'}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {candidateIssues.slice(0, 12).map((issue) => (
                    <button
                      key={issue.id}
                      type="button"
                      data-testid={`fp-manager-candidate-${issue.id}`}
                      onClick={() => handleSelectCandidate(issue)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                        isLight
                          ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-teal-50 hover:border-teal-400'
                          : 'bg-white/5 border-white/15 text-slate-200 hover:bg-teal-950/40 hover:border-teal-500/40'
                      }`}
                    >
                      {isKo ? issue.titleKo : issue.titleEn}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                data-testid="fp-manager-form-error"
                className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                  isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-bold block">
                  {isKo ? '진단 항목 ID (필수)' : 'Issue ID (Required)'}
                </span>
                <input
                  type="text"
                  data-testid="fp-manager-input-id"
                  value={formId}
                  onChange={(e) => {
                    setFormId(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="custom_app_warning"
                  maxLength={100}
                  className={`${inputClass} font-mono`}
                />
                {liveIdWarning ? (
                  <span
                    className={`flex items-start gap-1 text-[11px] leading-snug ${
                      isProtectedCriticalIssueId(trimmedFormId)
                        ? isLight
                          ? 'text-rose-700 font-semibold'
                          : 'text-rose-300 font-semibold'
                        : isLight
                        ? 'text-amber-800'
                        : 'text-amber-300'
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{liveIdWarning}</span>
                  </span>
                ) : (
                  <span className={`block text-[11px] ${mutedText}`}>
                    {isKo
                      ? '영문·숫자·_·-·.·: (2~100자). 진단 리포트의 항목 ID와 정확히 일치해야 합니다.'
                      : 'Letters, numbers, _, -, ., or : (2-100 chars). Must match the issue ID.'}
                  </span>
                )}
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-bold block">
                  {isKo ? '표시 이름 (필수)' : 'Display Title (Required)'}
                </span>
                <input
                  type="text"
                  data-testid="fp-manager-input-title"
                  value={formTitle}
                  onChange={(e) => {
                    setFormTitle(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder={isKo ? '예: 사내 보안 에이전트 일시 지연 경고' : 'e.g. Corporate agent idle warning'}
                  maxLength={120}
                  className={inputClass}
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-bold block">{isKo ? '분류' : 'Category'}</span>
                <select
                  data-testid="fp-manager-input-category"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as HomeOfficeExclusionCategory)}
                  className={inputClass}
                >
                  {(Object.keys(HOME_OFFICE_CATEGORY_META) as HomeOfficeExclusionCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {isKo
                        ? HOME_OFFICE_CATEGORY_META[cat].labelKo
                        : HOME_OFFICE_CATEGORY_META[cat].labelEn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-bold block">{isKo ? '적용 범위' : 'Scope'}</span>
                <select
                  data-testid="fp-manager-input-scope"
                  value={formScope}
                  onChange={(e) => setFormScope(e.target.value as HomeOfficeExclusionScope)}
                  className={inputClass}
                >
                  <option value="both">{isKo ? '가정·사무 공통' : 'Home & Office'}</option>
                  <option value="home">{isKo ? '가정용 전용' : 'Home only'}</option>
                </select>
              </label>

              <label className="space-y-1.5 block sm:col-span-2">
                <span className="text-xs font-bold block">
                  {isKo ? '진단 영역 (선택)' : 'Scan Domain (Optional)'}
                </span>
                <select
                  data-testid="fp-manager-input-domain"
                  value={formDomain}
                  onChange={(e) => setFormDomain(e.target.value as ScanDomainId | '')}
                  className={inputClass}
                >
                  <option value="">{isKo ? '미지정' : 'Unspecified'}</option>
                  {SCAN_DOMAINS_META.map((d) => (
                    <option key={d.id} value={d.id}>
                      {isKo ? d.titleKo : d.titleEn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 block sm:col-span-2">
                <span className="text-xs font-bold block">
                  {isKo ? '제외 사유 · 메모 (선택)' : 'Reason / Note (Optional)'}
                </span>
                <textarea
                  data-testid="fp-manager-input-reason"
                  rows={3}
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  maxLength={300}
                  placeholder={
                    isKo
                      ? '예: 매장·사내 전용 프로그램 사용으로 인한 정상 상태입니다.'
                      : 'e.g. Expected warning from installed shop/office software.'
                  }
                  className={inputClass}
                />
                <span className={`block text-right text-[10.5px] font-mono tabular-nums ${mutedText}`}>
                  {formReason.length}/300
                </span>
              </label>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('list')}
                className={`px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                {isKo ? '목록으로' : 'Back to List'}
              </button>
              <button
                type="submit"
                data-testid="fp-manager-submit-btn"
                disabled={Boolean(liveIdWarning)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                  liveIdWarning
                    ? 'bg-slate-400/50 text-white/70 cursor-not-allowed'
                    : 'bg-teal-600 hover:bg-teal-500 text-white cursor-pointer'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isKo ? '예외 목록에 추가' : 'Add Exception'}</span>
              </button>
            </div>
          </form>
        )}

        {activeTab === 'stats' && (
          <ExceptionCategoryStatsChart
            isLight={isLight}
            isKo={isKo}
            prefs={prefs}
            reportIssues={reportIssues}
            reportScanId={reportScanId}
            onStatsCleared={() =>
              flash(
                true,
                isKo
                  ? '카테고리별 누적 필터링 통계를 초기화했습니다.'
                  : 'Cleared cumulative filter statistics.'
              )
            }
            onSelectCategory={(cat) => {
              setCategoryFilter(cat);
              setSourceFilter('all');
              setActiveTab('list');
            }}
            onExportNotice={(ok, message) => flash(ok, message)}
            scrollToTop10Token={scrollToTop10Token}
          />
        )}

        {activeTab === 'sync' && (
          <ExceptionServerSyncPanel
            isLight={isLight}
            isKo={isKo}
            endpoint={serverEndpoint}
            syncStatus={syncStatus}
            syncBusy={syncBusy}
            localManualCount={manualCount}
            localAutoCount={autoCount}
            localStatsCount={(prefs.filterStatsHistory || []).length}
            confirmReplaceAction={confirmReplaceAction}
            onConfirmReplaceActionChange={setConfirmReplaceAction}
            onEndpointSaved={(saved) => setServerEndpoint(saved)}
            onStatusChange={(next) => {
              if (!next) {
                clearExceptionSyncStatus();
                setSyncStatus(null);
              } else {
                persistSyncStatus(next);
              }
            }}
            onClearStatus={() => {
              clearExceptionSyncStatus();
              setSyncStatus(null);
              flash(
                true,
                isKo
                  ? '동기화 상태 기록을 비웠습니다.'
                  : 'Cleared sync status history.'
              );
            }}
            onPull={handleServerPull}
            onPush={handleServerPush}
            onNotice={flash}
          />
        )}

        {/* Footer */}
        <div className={`px-6 py-3 border-t flex flex-wrap items-center justify-between gap-2 ${surfaceBg} ${hairline}`}>
          <div className="flex items-center gap-2 text-xs min-w-0">
            <ShieldCheck className={`w-4 h-4 shrink-0 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
            <span className={`${mutedText} truncate`}>
              {isKo
                ? '보안·디스크 손상·BSOD 핵심 오류 및 정책 잠금 항목은 수동 예외로 숨길 수 없습니다.'
                : 'Core security, disk, BSOD faults, and policy-locked items stay protected.'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="fp-manager-footer-sync-status"
              onClick={() => {
                setActiveTab('sync');
                setConfirmClear(null);
                setFormError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                !serverEndpoint.host
                  ? isLight
                    ? 'text-amber-800 hover:bg-amber-50'
                    : 'text-amber-300 hover:bg-amber-950/30'
                  : syncStatus?.lastStatus === 'error'
                  ? isLight
                    ? 'text-rose-700 hover:bg-rose-50'
                    : 'text-rose-300 hover:bg-rose-950/30'
                  : syncStatus?.lastStatus === 'ok'
                  ? isLight
                    ? 'text-emerald-700 hover:bg-emerald-50'
                    : 'text-emerald-300 hover:bg-emerald-950/30'
                  : `${mutedText} hover:underline`
              }`}
              title={isKo ? '보고서 서버 동기화 설정 열기' : 'Open server sync settings'}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  !serverEndpoint.host
                    ? 'bg-amber-500'
                    : syncStatus?.lastStatus === 'error'
                    ? 'bg-rose-500'
                    : syncStatus?.lastStatus === 'ok'
                    ? 'bg-emerald-500'
                    : 'bg-slate-400'
                }`}
              />
              <span className="font-mono">
                {!serverEndpoint.host
                  ? isKo
                    ? '서버 미설정'
                    : 'Server unset'
                  : syncStatus?.lastStatus === 'error'
                  ? isKo
                    ? '동기화 오류'
                    : 'Sync error'
                  : syncStatus?.lastStatus === 'ok' && typeof syncStatus.lastRevision === 'number'
                  ? isKo
                    ? `동기화 r${syncStatus.lastRevision}`
                    : `Synced r${syncStatus.lastRevision}`
                  : syncStatus?.lastStatus === 'ok'
                  ? isKo
                    ? '연결됨'
                    : 'Connected'
                  : serverEndpoint.host}
              </span>
            </button>
            <button
              type="button"
              data-testid="fp-manager-sync-pull-btn"
              disabled={syncBusy}
              onClick={() => void handleServerPull('merge')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <CloudDownload className="w-3.5 h-3.5" />
              <span>{isKo ? '서버에서 받기' : 'Sync Pull'}</span>
            </button>
            <button
              type="button"
              data-testid="fp-manager-sync-push-btn"
              disabled={syncBusy}
              onClick={() => void handleServerPush('merge')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                isLight
                  ? 'bg-white border-teal-300 text-teal-800 hover:bg-teal-50'
                  : 'bg-teal-950/40 border-teal-500/35 text-teal-200 hover:bg-teal-900/40'
              }`}
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{isKo ? '서버로 올리기' : 'Sync Push'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
              }`}
            >
              {isKo ? '닫기' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
