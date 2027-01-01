import React from 'react';
import { Columns2, Columns3, RefreshCw, BookOpen, Play, History, ShieldCheck, Sparkles } from 'lucide-react';
import { SYSTEM_ICONS } from '@/constants';
import ActionCard from '@/components/ActionCard';
import { FIX_COMMAND_CATALOG } from '@/services/fixCommandCatalog';
import {
  CATALOG_SAFETY_PRESETS,
  getRecommendedCatalogFixes,
  type CatalogSafetyPresetId
} from '@/services/fixCatalogIntelligence';
import type { FullScanReport } from '@/services/windowsAutoScanner';
import {
  matchWizardIssuesForFixKey,
  type WizardIssueRecord,
  type WizardSyncHistoryEntry
} from '@/services/wizardKnowledgeService';
import type { FixExecutionStatus } from '@/types';
import { WizardSyncHistoryModal } from './WizardSyncHistoryModal';

export type CatalogSourceFilter = 'all' | 'builtin' | 'wizard';

export const EXTRA_CATEGORY_MAP: Record<string, string> = {
  REPAIR: 'Shield',
  POWER: 'Power',
  UPDATES: 'Refresh',
  THEMES: 'Monitor',
  CLEAN: 'Trash',
  SHARING: 'Globe',
  ACCOUNTS: 'User',
  DISK: 'HardDrive',
  NETWORK: 'Signal',
  SYSTEM: 'Settings'
};

export const EXTRA_CATEGORY_LABELS: Record<string, { KO: string; EN: string }> = {
  REPAIR: { KO: '시스템 복구 & 진단', EN: 'System Care & Repair' },
  NETWORK: { KO: '네트워크 & 인터넷 통신', EN: 'Network & Connectivity' },
  POWER: { KO: '전원 & 배터리 / 절전 모드', EN: 'Power & Sleep Management' },
  CLEAN: { KO: '캐시 & 정크 파일 청소', EN: 'Cache & Junk Cleanup' },
  SYSTEM: { KO: '윈도우 시스템 & 셸 환경', EN: 'Windows System & Shell' },
  THEMES: { KO: '디스플레이 & 시각 효과', EN: 'Display & Visual Effects' },
  UPDATES: { KO: '윈도우 업데이트 제어', EN: 'Windows Updates' },
  SHARING: { KO: '공유 & 원격 제어 권한', EN: 'Sharing & Remote Access' },
  ACCOUNTS: { KO: '사용자 계정 & 보안 정책', EN: 'Accounts & Security' },
  DISK: { KO: '디스크 & 드라이브 관리', EN: 'Disk & Drive Storage' }
};

export const EXTRA_COLOR_MAP: Record<string, string> = {
  REPAIR: 'emerald',
  POWER: 'amber',
  UPDATES: 'blue',
  THEMES: 'purple',
  CLEAN: 'rose',
  SHARING: 'indigo',
  ACCOUNTS: 'slate',
  DISK: 'cyan',
  NETWORK: 'blue',
  SYSTEM: 'slate'
};

export const EXTRA_CATEGORIES = [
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
] as const;

const AccordionSection: React.FC<{
  sectionId: string;
  title: string;
  count?: number;
  icon?: React.ReactNode;
  indicatorClass?: string;
  textClass: string;
  children: React.ReactNode;
  isExpanded: boolean;
  onToggle: () => void;
  columnLayout?: 2 | 3;
}> = ({
  sectionId,
  title,
  count,
  icon,
  indicatorClass,
  textClass,
  children,
  isExpanded,
  onToggle,
  columnLayout = 2
}) => (
  <div className="space-y-4">
    <div className="flex items-center justify-between px-1 mb-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        aria-controls={sectionId}
        className="flex items-center gap-2.5 min-h-[40px] px-2 py-1 rounded-lg hover:bg-white/5 transition-colors group text-left cursor-pointer"
      >
        {indicatorClass && <div className={`w-1.5 h-4 rounded-full ${indicatorClass}`} />}
        {icon}
        <h3 className={`text-sm font-bold tracking-tight ${textClass}`}>{title}</h3>
        {count !== undefined && (
          <span className="text-xs font-mono tabular-nums text-slate-400">· {count}</span>
        )}
        <div className="p-1 rounded-lg bg-white/5 group-hover:bg-white/10 transition-colors ml-1">
          <SYSTEM_ICONS.ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              isExpanded ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>
    </div>
    {isExpanded && (
      <div
        id={sectionId}
        role="region"
        aria-label={title}
        className={`grid grid-cols-1 ${
          columnLayout === 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'
        } gap-3.5`}
      >
        {children}
      </div>
    )}
  </div>
);

interface FixCatalogPanelProps {
  lang: 'KO' | 'EN';
  isLight: boolean;
  isExpertMode: boolean;
  isExecuting?: boolean;
  isHelpMode?: boolean;
  activeActionKey: string | null;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  catalogSourceFilter: CatalogSourceFilter;
  onSelectSourceFilter: (src: CatalogSourceFilter) => void;
  wizardCategoryFilter: string;
  onSelectWizardCategoryFilter: (cat: string) => void;
  cardColumns: 2 | 3;
  onChangeCardColumns: (cols: 2 | 3) => void;
  expandedCategories: Record<string, boolean>;
  onToggleCategory: (cat: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  allHelpEntries: [string, any][];
  filteredEntries: [string, any][];
  currentHelpData: Record<string, any>;
  wizardIssues: WizardIssueRecord[];
  wizardCategories: string[];
  visibleWizardEntries: WizardIssueRecord[];
  totalVisibleCatalogCount: number;
  showAllWizardResults: boolean;
  onToggleShowAllWizardResults: () => void;
  onResetShowAllWizardResults?: () => void;
  knowledgeStatus: string;
  knowledgeSourceMode: string;
  knowledgeLastSyncedAt: string | null;
  pendingDeferredSync: boolean;
  deferredReason: string | null;
  nextRetryAt: string | null;
  lastSyncDelta: { added: number; mirrorUsed?: string } | null;
  syncHistory?: WizardSyncHistoryEntry[];
  onClearSyncHistory?: () => void;
  onSyncKnowledge: (force: boolean, reason?: 'manual') => void;
  favoriteFixIds: string[];
  onToggleFavorite: (key: string) => void;
  fixStatusMap: Record<string, FixExecutionStatus>;
  onExecuteFix: (key: string) => Promise<boolean>;
  onShowHelp?: (key: string, overrideTitle?: string, overrideDesc?: string) => void;
  onOpenWizardGuide: (issue: WizardIssueRecord) => void;
  safetyPreset?: CatalogSafetyPresetId;
  onSelectSafetyPreset?: (preset: CatalogSafetyPresetId) => void;
  presetCounts?: Record<CatalogSafetyPresetId, number>;
  latestScanReport?: FullScanReport | null;
  isOfflineTarget?: boolean;
  isWinPE?: boolean;
}

export const FixCatalogPanel: React.FC<FixCatalogPanelProps> = ({
  lang,
  isLight,
  isExpertMode,
  isExecuting,
  isHelpMode,
  activeActionKey,
  searchQuery,
  onSearchQueryChange,
  searchInputRef,
  selectedCategory,
  onSelectCategory,
  catalogSourceFilter,
  onSelectSourceFilter,
  wizardCategoryFilter,
  onSelectWizardCategoryFilter,
  cardColumns,
  onChangeCardColumns,
  expandedCategories,
  onToggleCategory,
  onExpandAll,
  onCollapseAll,
  allHelpEntries,
  filteredEntries,
  currentHelpData,
  wizardIssues,
  wizardCategories,
  visibleWizardEntries,
  totalVisibleCatalogCount,
  showAllWizardResults,
  onToggleShowAllWizardResults,
  onResetShowAllWizardResults,
  knowledgeStatus,
  knowledgeSourceMode,
  knowledgeLastSyncedAt,
  pendingDeferredSync,
  deferredReason,
  nextRetryAt,
  lastSyncDelta,
  syncHistory = [],
  onClearSyncHistory,
  onSyncKnowledge,
  favoriteFixIds,
  onToggleFavorite,
  fixStatusMap,
  onExecuteFix,
  onShowHelp,
  onOpenWizardGuide,
  safetyPreset = 'all',
  onSelectSafetyPreset,
  presetCounts,
  latestScanReport = null,
  isOfflineTarget = false,
  isWinPE = false
}) => {
  const [isSyncHistoryOpen, setIsSyncHistoryOpen] = React.useState(false);
  const [onlyLinkedFixes, setOnlyLinkedFixes] = React.useState(false);
  const filterResetKey = `${onlyLinkedFixes}|${safetyPreset}|${searchQuery}|${selectedCategory}|${catalogSourceFilter}|${wizardCategoryFilter}`;
  const failedSessionFixKeys = React.useMemo(
    () =>
      Object.entries(fixStatusMap)
        .filter(([, st]) => st?.status === 'error')
        .map(([k]) => k),
    [fixStatusMap]
  );
  const recommendedFixes = React.useMemo(
    () =>
      getRecommendedCatalogFixes({
        currentHelpData,
        latestScanReport,
        isOfflineTarget,
        isWinPE,
        failedFixKeys: failedSessionFixKeys,
        maxItems: 4
      }),
    [currentHelpData, latestScanReport, isOfflineTarget, isWinPE, failedSessionFixKeys]
  );
  const prevFilterResetKeyRef = React.useRef(filterResetKey);
  React.useEffect(() => {
    if (prevFilterResetKeyRef.current !== filterResetKey) {
      prevFilterResetKeyRef.current = filterResetKey;
      if (showAllWizardResults) {
        onResetShowAllWizardResults?.();
      }
    }
  }, [filterResetKey, showAllWizardResults, onResetShowAllWizardResults]);
  const linkedVisibleEntries = React.useMemo(
    () =>
      visibleWizardEntries.filter((guide) =>
        guide.mappedFixKeys.some((k) => Boolean(FIX_COMMAND_CATALOG[k]))
      ),
    [visibleWizardEntries]
  );
  const effectiveWizardEntries = onlyLinkedFixes ? linkedVisibleEntries : visibleWizardEntries;
  const matchedGuidesForSearch = React.useMemo(() => {
    if (!searchQuery.trim() || filteredEntries.length === 0) return [];
    const seen = new Set<string>();
    const hits: WizardIssueRecord[] = [];
    for (const [fixKey] of filteredEntries.slice(0, 8)) {
      for (const guide of matchWizardIssuesForFixKey(wizardIssues, fixKey, 2)) {
        if (!seen.has(guide.id)) {
          seen.add(guide.id);
          hits.push(guide);
        }
        if (hits.length >= 4) return hits;
      }
    }
    return hits;
  }, [searchQuery, filteredEntries, wizardIssues]);
  const categoryStyleMap: Record<string, { indicator: string; text: string }> = {
    REPAIR: { indicator: 'bg-emerald-500', text: isLight ? 'text-emerald-700' : 'text-emerald-400' },
    NETWORK: { indicator: 'bg-blue-500', text: isLight ? 'text-blue-700' : 'text-blue-400' },
    POWER: { indicator: 'bg-amber-500', text: isLight ? 'text-amber-700' : 'text-amber-400' },
    CLEAN: { indicator: 'bg-rose-500', text: isLight ? 'text-rose-700' : 'text-rose-400' },
    SYSTEM: { indicator: 'bg-slate-400', text: isLight ? 'text-slate-800' : 'text-slate-200' },
    THEMES: { indicator: 'bg-purple-500', text: isLight ? 'text-purple-700' : 'text-purple-400' },
    UPDATES: { indicator: 'bg-sky-500', text: isLight ? 'text-sky-700' : 'text-sky-400' },
    SHARING: { indicator: 'bg-indigo-500', text: isLight ? 'text-indigo-700' : 'text-indigo-400' },
    ACCOUNTS: { indicator: 'bg-teal-500', text: isLight ? 'text-teal-700' : 'text-teal-400' },
    DISK: { indicator: 'bg-cyan-500', text: isLight ? 'text-cyan-700' : 'text-cyan-400' }
  };

  return (
    <div
      role="tabpanel"
      id="feature-panel-catalog"
      aria-labelledby="feature-tab-catalog"
      className="space-y-5"
    >
      {/* Search & Layout Filter Toolbar */}
      <div
        className={`p-5 rounded-2xl border space-y-4 ${
          isLight ? 'bg-white border-slate-200' : 'bg-slate-900/75 border-white/10'
        }`}
      >
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <SYSTEM_ICONS.Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  onSearchQueryChange('');
                }
              }}
              aria-label={lang === 'KO' ? '오류 해결 도구 및 코드 검색' : 'Search fix tools & error codes'}
              placeholder={
                lang === 'KO'
                  ? '오류 코드(0x80070002), BSOD, 증상 키워드 검색 (단축키 /)...'
                  : 'Search error codes, BSOD, or symptoms (Press /)...'
              }
              className={`w-full pl-10 pr-10 py-2.5 min-h-[42px] rounded-xl border text-xs md:text-sm font-medium outline-none transition-colors ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white'
                  : 'bg-slate-950/70 border-white/15 text-white placeholder:text-slate-400 focus:border-indigo-400'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                aria-label={lang === 'KO' ? '검색어 지우기' : 'Clear search'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
                title={lang === 'KO' ? '검색어 지우기' : 'Clear search'}
              >
                <SYSTEM_ICONS.Close className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {isExpertMode && (
            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`flex items-center p-0.5 rounded-xl border ${
                  isLight ? 'bg-slate-50 border-slate-300' : 'bg-white/5 border-white/15'
                }`}
              >
                {(
                  [
                    { id: 'all', ko: '전체 통합', en: 'Unified' },
                    { id: 'builtin', ko: '내장 복구', en: 'Built-in' },
                    { id: 'wizard', ko: '수집 가이드', en: 'KB Guides' }
                  ] as const
                ).map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    aria-pressed={catalogSourceFilter === src.id}
                    onClick={() => {
                      onSelectSourceFilter(src.id);
                      if (src.id !== 'wizard') onSelectWizardCategoryFilter('ALL');
                    }}
                    className={`px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      catalogSourceFilter === src.id
                        ? 'bg-indigo-600 text-white'
                        : isLight
                        ? 'text-slate-700 hover:bg-slate-200/70'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    {lang === 'KO' ? src.ko : src.en}
                  </button>
                ))}
              </div>

              <div
                className={`flex items-center p-0.5 rounded-xl border ${
                  isLight ? 'bg-slate-50 border-slate-300' : 'bg-white/5 border-white/15'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={cardColumns === 2}
                  onClick={() => onChangeCardColumns(2)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    cardColumns === 2
                      ? 'bg-indigo-600 text-white'
                      : isLight
                      ? 'text-slate-700 hover:bg-slate-200/70'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>{lang === 'KO' ? '2열' : '2-Col'}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={cardColumns === 3}
                  onClick={() => onChangeCardColumns(3)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    cardColumns === 3
                      ? 'bg-indigo-600 text-white'
                      : isLight
                      ? 'text-slate-700 hover:bg-slate-200/70'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Columns3 className="w-3.5 h-3.5" />
                  <span>{lang === 'KO' ? '3열' : '3-Col'}</span>
                </button>
              </div>

              {catalogSourceFilter !== 'wizard' && (
                <>
                  <button
                    type="button"
                    onClick={onExpandAll}
                    className={`px-3 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-slate-800'
                        : 'bg-white/5 border-white/15 hover:bg-white/10 text-slate-200'
                    }`}
                  >
                    {lang === 'KO' ? '모두 펼치기' : 'Expand All'}
                  </button>
                  <button
                    type="button"
                    onClick={onCollapseAll}
                    className={`px-3 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-slate-800'
                        : 'bg-white/5 border-white/15 hover:bg-white/10 text-slate-200'
                    }`}
                  >
                    {lang === 'KO' ? '모두 접기' : 'Collapse All'}
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={knowledgeStatus === 'syncing'}
                onClick={() => onSyncKnowledge(true, 'manual')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-slate-800'
                    : 'bg-white/5 border-white/15 hover:bg-white/10 text-slate-200'
                }`}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${knowledgeStatus === 'syncing' ? 'animate-spin text-indigo-400' : ''}`}
                />
                <span>
                  {knowledgeStatus === 'syncing'
                    ? lang === 'KO'
                      ? '동기화 중...'
                      : 'Syncing...'
                    : lang === 'KO'
                    ? '지식베이스 동기화'
                    : 'Sync KB'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Category Filter Bar + KB Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {catalogSourceFilter === 'wizard' ? (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label={lang === 'KO' ? '수집 가이드 카테고리' : 'Guide category filter'}
            >
              <button
                type="button"
                aria-pressed={wizardCategoryFilter === 'ALL'}
                onClick={() => onSelectWizardCategoryFilter('ALL')}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  wizardCategoryFilter === 'ALL'
                    ? 'bg-emerald-600 text-white'
                    : isLight
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {lang === 'KO' ? `전체 가이드 (${wizardIssues.length})` : `All Guides (${wizardIssues.length})`}
              </button>
              {wizardCategories.map((wCat) => {
                const cnt = wizardIssues.filter((i) => i.category === wCat).length;
                const active = wizardCategoryFilter === wCat;
                return (
                  <button
                    key={wCat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectWizardCategoryFilter(wCat)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span>{wCat}</span>
                    <span className="ml-1.5 text-[11px] opacity-75 font-mono tabular-nums">{cnt}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label={lang === 'KO' ? '카테고리 필터' : 'Category filter'}
            >
              <button
                type="button"
                aria-pressed={selectedCategory === 'ALL'}
                onClick={() => onSelectCategory('ALL')}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-indigo-600 text-white'
                    : isLight
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {lang === 'KO' ? `전체 (${allHelpEntries.length})` : `All (${allHelpEntries.length})`}
              </button>
              {EXTRA_CATEGORIES.map((cat) => {
                const catCount = allHelpEntries.filter(([_, item]) => item.category === cat).length;
                if (catCount === 0) return null;
                const isSelected = selectedCategory === cat;
                const labelObj = EXTRA_CATEGORY_LABELS[cat];
                const shortTitle = labelObj ? (lang === 'KO' ? labelObj.KO.split('&')[0].trim() : cat) : cat;

                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectCategory(cat)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span>{shortTitle}</span>
                    <span className="ml-1.5 text-[11px] opacity-75 font-mono tabular-nums">{catCount}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div
            className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums whitespace-nowrap ${
              isLight ? 'text-slate-600' : 'text-slate-400'
            }`}
          >
            {isExpertMode && (
              <>
                <span>
                  {lang === 'KO'
                    ? `지식베이스 ${wizardIssues.length}건 · ${
                        knowledgeStatus === 'syncing'
                          ? '동기화 중'
                          : knowledgeSourceMode === 'remote'
                          ? `온라인 최신${lastSyncDelta?.mirrorUsed === 'pages_mirror' ? '(미러)' : ''}${
                              lastSyncDelta && lastSyncDelta.added > 0 ? ` (+${lastSyncDelta.added})` : ''
                            }`
                          : pendingDeferredSync
                          ? deferredReason === 'offline'
                            ? '오프라인 · 연결 시 자동 재시도'
                            : '대기 중 · 백그라운드 자동 재동기화'
                          : knowledgeSourceMode === 'cache'
                          ? '오프라인 캐시'
                          : '기본 시드'
                      }`
                    : `KB ${wizardIssues.length} · ${
                        knowledgeStatus === 'syncing'
                          ? 'Syncing'
                          : knowledgeSourceMode === 'remote'
                          ? `Online synced${lastSyncDelta?.mirrorUsed === 'pages_mirror' ? ' (Mirror)' : ''}${
                              lastSyncDelta && lastSyncDelta.added > 0 ? ` (+${lastSyncDelta.added})` : ''
                            }`
                          : pendingDeferredSync
                          ? deferredReason === 'offline'
                            ? 'Offline · Auto-sync queued'
                            : 'Deferred · Auto-retry queued'
                          : knowledgeSourceMode === 'cache'
                          ? 'Offline cache'
                          : 'Built-in seed'
                      }`}
                </span>
                {knowledgeLastSyncedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {new Date(knowledgeLastSyncedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </>
                )}
                {pendingDeferredSync && nextRetryAt && knowledgeStatus !== 'syncing' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {lang === 'KO'
                        ? `재시도 ${new Date(nextRetryAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                          })}`
                        : `Retry ${new Date(nextRetryAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                          })}`}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
              </>
            )}
            <button
              type="button"
              onClick={() => setIsSyncHistoryOpen(true)}
              data-testid="wizard-sync-history-inline-btn"
              className={`inline-flex items-center gap-1 underline decoration-dotted underline-offset-2 cursor-pointer transition-colors ${
                isLight ? 'hover:text-emerald-700' : 'hover:text-emerald-300'
              }`}
            >
              <History className="w-3 h-3" />
              <span>{lang === 'KO' ? `수집 이력 ${syncHistory.length}건` : `Sync log ${syncHistory.length}`}</span>
            </button>
            <span aria-hidden="true">·</span>
            <span>
              {lang === 'KO' ? `표시 중 ${totalVisibleCatalogCount}개` : `Showing ${totalVisibleCatalogCount}`}
            </span>
          </div>
        </div>

        {onSelectSafetyPreset && catalogSourceFilter !== 'wizard' && (
          <div
            data-testid="catalog-safe-preset-bar"
            role="group"
            aria-label={lang === 'KO' ? '안전 · 실행 환경 프리셋' : 'Safety & environment presets'}
            className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-black/10 dark:border-white/10"
          >
            <span className={`inline-flex items-center gap-1 text-[11px] font-bold mr-1 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>{lang === 'KO' ? '안전 프리셋:' : 'Safe Presets:'}</span>
            </span>
            {CATALOG_SAFETY_PRESETS.map((preset) => {
              const active = safetyPreset === preset.id;
              const cnt = presetCounts ? presetCounts[preset.id] : undefined;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`catalog-preset-${preset.id}`}
                  aria-pressed={active}
                  title={lang === 'KO' ? preset.descKo : preset.descEn}
                  onClick={() => onSelectSafetyPreset(preset.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : isLight
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span>{lang === 'KO' ? preset.labelKo : preset.labelEn}</span>
                  {cnt !== undefined && (
                    <span className="text-[10px] opacity-80 font-mono tabular-nums">{cnt}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {catalogSourceFilter !== 'wizard' && recommendedFixes.length > 0 && (
        <section
          data-testid="catalog-recommended-strip"
          aria-label={lang === 'KO' ? '상황별 맞춤 추천 원클릭 복구' : 'Recommended One-Click Fixes'}
          className={`rounded-2xl border p-4 space-y-3 ${
            isLight
              ? 'bg-indigo-50/60 border-indigo-200 text-slate-900'
              : 'bg-indigo-950/25 border-indigo-500/30 text-slate-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-500 shrink-0" />
              <h3 className="text-xs sm:text-sm font-bold">
                {isOfflineTarget || isWinPE
                  ? lang === 'KO'
                    ? 'WinPE · 오프라인 환경 맞춤 추천 복구'
                    : 'Recommended Fixes for Offline / WinPE'
                  : latestScanReport && latestScanReport.issues.length > 0
                  ? lang === 'KO'
                    ? '최근 자동 진단 기반 우선 추천 복구'
                    : 'Priority Fixes Based on Latest Scan'
                  : lang === 'KO'
                  ? '안전 우선 기본 추천 복구'
                  : 'Safe Recommended Starter Toolkit'}
              </h3>
            </div>
            <span className={`text-[11px] font-mono tabular-nums ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
              {lang === 'KO' ? `추천 ${recommendedFixes.length}건` : `${recommendedFixes.length} picks`}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
            {recommendedFixes.map((rec) => {
              const runningThis = activeActionKey === rec.fixKey;
              const succeededThis = fixStatusMap[rec.fixKey]?.status === 'success';
              return (
                <div
                  key={rec.fixKey}
                  data-testid={`catalog-rec-card-${rec.fixKey}`}
                  className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${
                    isLight ? 'bg-white border-indigo-200/80' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold truncate">{rec.title}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold shrink-0 ${
                          rec.requiresReboot
                            ? isLight
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-amber-500/20 text-amber-200'
                            : isLight
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-emerald-500/20 text-emerald-200'
                        }`}
                      >
                        {rec.requiresReboot
                          ? lang === 'KO'
                            ? '재부팅'
                            : 'Reboot'
                          : lang === 'KO'
                          ? '즉시'
                          : 'Instant'}
                      </span>
                    </div>
                    <p className={`text-[11px] leading-snug line-clamp-2 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                      {lang === 'KO' ? rec.reasonKo : rec.reasonEn}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] font-mono opacity-75">
                      {rec.offlineSupported ? 'WinPE · ' : ''}
                      {rec.riskLevel}
                      {succeededThis ? (lang === 'KO' ? ' · 완료됨' : ' · Done') : ''}
                    </span>
                    <button
                      type="button"
                      disabled={isExecuting || Boolean(activeActionKey)}
                      onClick={() => void onExecuteFix(rec.fixKey)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer transition-colors ${
                        succeededThis
                          ? 'bg-emerald-600 hover:bg-emerald-500'
                          : 'bg-indigo-600 hover:bg-indigo-500'
                      }`}
                    >
                      <Play className="w-3 h-3" />
                      <span>
                        {runningThis
                          ? lang === 'KO'
                            ? '실행 중...'
                            : 'Running...'
                          : succeededThis
                          ? lang === 'KO'
                            ? '다시 실행'
                            : 'Run Again'
                          : lang === 'KO'
                          ? '바로 실행'
                          : 'Run'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Collected Windows Fix Wizard Knowledge Base Section */}
      {catalogSourceFilter !== 'builtin' && (visibleWizardEntries.length > 0 || catalogSourceFilter === 'wizard') && (
        <section
          aria-label={lang === 'KO' ? '수집된 오류 해결 가이드' : 'Collected Troubleshooting Guides'}
          className={`${
            isLight ? 'bg-white border-slate-200' : 'bg-slate-900/55 border-white/10'
          } border rounded-2xl p-5 sm:p-6 space-y-5 transition-colors`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-xl ${
                  isLight ? 'bg-emerald-600 text-white' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`text-base font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {lang === 'KO'
                    ? `수집된 오류 해결 가이드 · Windows Fix Wizard (${visibleWizardEntries.length}건)`
                    : `Collected Guides · Windows Fix Wizard (${visibleWizardEntries.length})`}
                </h3>
                <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {pendingDeferredSync && knowledgeStatus !== 'syncing'
                    ? lang === 'KO'
                      ? '현재 오프라인/지연 상태로 로컬 가이드가 표시 중이며, 인터넷 연결이 감지되면 백그라운드에서 자동으로 최신 가이드를 동기화합니다.'
                      : 'Showing local cache/seed guides while offline; latest guides will sync automatically once internet connects.'
                    : lang === 'KO'
                    ? '오류 코드·블루스크린별 해결 절차와 스크립트 미리보기를 확인하고, 연결된 내장 안전 복구를 바로 실행할 수 있습니다.'
                    : 'Inspect step-by-step guides, read-only command previews, and launch linked built-in safe fixes.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={knowledgeStatus === 'syncing'}
                onClick={() => onSyncKnowledge(true, 'manual')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                  pendingDeferredSync
                    ? isLight
                      ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                      : 'bg-amber-500/15 border-amber-500/35 text-amber-200 hover:bg-amber-500/25'
                    : isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${knowledgeStatus === 'syncing' ? 'animate-spin text-indigo-400' : ''}`}
                />
                <span>
                  {knowledgeStatus === 'syncing'
                    ? lang === 'KO'
                      ? '동기화 중...'
                      : 'Syncing...'
                    : pendingDeferredSync
                    ? lang === 'KO'
                      ? '연결 확인 및 재동기화'
                      : 'Retry Sync'
                    : lang === 'KO'
                    ? '지금 동기화'
                    : 'Sync Now'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={onlyLinkedFixes}
                data-testid="wizard-only-linked-btn"
                onClick={() => setOnlyLinkedFixes((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  onlyLinkedFixes
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Play className="w-3 h-3" />
                <span>
                  {lang === 'KO'
                    ? `원클릭 연동만 (${linkedVisibleEntries.length})`
                    : `Linked Only (${linkedVisibleEntries.length})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsSyncHistoryOpen(true)}
                data-testid="wizard-sync-history-btn"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>{lang === 'KO' ? `수집 이력 (${syncHistory.length})` : `Sync Log (${syncHistory.length})`}</span>
              </button>

              {catalogSourceFilter === 'all' &&
                !searchQuery.trim() &&
                selectedCategory === 'ALL' &&
                effectiveWizardEntries.length > 6 && (
                  <button
                    type="button"
                    onClick={() => onSelectSourceFilter('wizard')}
                    className={`px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                        : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {lang === 'KO'
                      ? `수집 가이드 ${effectiveWizardEntries.length}건 전체 보기`
                      : `Browse All ${effectiveWizardEntries.length} Guides`}
                  </button>
                )}
            </div>
          </div>

          {effectiveWizardEntries.length === 0 ? (
            <div
              className={`p-8 text-center rounded-xl border space-y-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'
              }`}
            >
              <p className={`text-sm font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                {lang === 'KO'
                  ? '조건에 일치하는 수집 해결 가이드가 없습니다.'
                  : 'No collected guides match your current filter.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange('');
                  onSelectWizardCategoryFilter('ALL');
                  onSelectCategory('ALL');
                  setOnlyLinkedFixes(false);
                }}
                className="px-4 py-2 min-h-[38px] bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                {lang === 'KO' ? '필터 초기화' : 'Reset Filters'}
              </button>
            </div>
          ) : (
            <>
              <div
                className={`grid grid-cols-1 ${
                  cardColumns === 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'
                } gap-3.5`}
              >
                {(catalogSourceFilter === 'all' && !searchQuery.trim() && selectedCategory === 'ALL'
                  ? effectiveWizardEntries.slice(0, 6)
                  : showAllWizardResults
                  ? effectiveWizardEntries
                  : effectiveWizardEntries.slice(0, 24)
                ).map((guide) => {
                  const primaryFixKey = guide.mappedFixKeys.find((k) => Boolean(FIX_COMMAND_CATALOG[k]));
                  const primaryFixItem = primaryFixKey ? currentHelpData[primaryFixKey] : null;
                  return (
                    <div
                      key={guide.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                        isLight ? 'bg-slate-50/70 border-slate-200' : 'bg-slate-950/60 border-white/10'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div
                          className={`text-xs font-mono tabular-nums truncate ${
                            isLight ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          <span>{guide.category}</span>
                          {guide.code && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span
                                className={
                                  isLight ? 'text-indigo-700 font-semibold' : 'text-indigo-300 font-semibold'
                                }
                              >
                                {guide.code}
                              </span>
                            </>
                          )}
                          {guide.windowsVersions.length > 0 && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{guide.windowsVersions[guide.windowsVersions.length - 1]}</span>
                            </>
                          )}
                        </div>

                        <h4 className={`text-sm font-bold leading-snug ${isLight ? 'text-slate-900' : 'text-white'}`}>
                          {lang === 'KO' ? guide.title : guide.titleEn}
                        </h4>

                        <p className={`text-xs leading-relaxed line-clamp-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                          {lang === 'KO' ? guide.symptoms : guide.symptomsEn}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span
                          className={`text-[11px] font-mono tabular-nums ${
                            isLight ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          {guide.script
                            ? lang === 'KO'
                              ? '명령 미리보기 포함'
                              : 'Script preview'
                            : lang === 'KO'
                            ? `${guide.manualSteps.length}단계 가이드`
                            : `${guide.manualStepsEn.length} steps`}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {primaryFixKey && primaryFixItem && (
                            <button
                              type="button"
                              disabled={isExecuting || Boolean(activeActionKey)}
                              onClick={() => void onExecuteFix(primaryFixKey)}
                              title={primaryFixItem.title}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                                isLight
                                  ? 'bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                                  : 'bg-white/5 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
                              }`}
                            >
                              <Play className="w-3 h-3" />
                              <span className="truncate max-w-[120px]">{primaryFixItem.title}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onOpenWizardGuide(guide)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>{lang === 'KO' ? '상세 가이드' : 'Open Guide'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {effectiveWizardEntries.length > 24 &&
                (catalogSourceFilter === 'wizard' || searchQuery.trim() || selectedCategory !== 'ALL') && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={onToggleShowAllWizardResults}
                      className={`px-4 py-2 min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        isLight
                          ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                          : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {showAllWizardResults
                        ? lang === 'KO'
                          ? '처음 24건만 보기'
                          : 'Show First 24'
                        : lang === 'KO'
                        ? `나머지 ${effectiveWizardEntries.length - 24}건 모두 펼치기`
                        : `Show All ${effectiveWizardEntries.length} Guides`}
                    </button>
                  </div>
                )}
            </>
          )}
        </section>
      )}

      {/* Full Built-in One-Click Catalog Section */}
      {catalogSourceFilter !== 'wizard' && (
        <section
          id="fixes-catalog-section"
          className={`${
            isLight ? 'bg-white border-slate-200' : 'bg-slate-900/55 border-white/10'
          } border rounded-2xl p-5 sm:p-6 space-y-6 transition-colors`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-xl ${
                  isLight ? 'bg-indigo-600 text-white' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                }`}
              >
                <SYSTEM_ICONS.Settings className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`text-base font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {lang === 'KO' ? '전체 원클릭 오류 해결 목록' : 'All One-Click Misc Fixes'}
                </h3>
                <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {lang === 'KO'
                    ? '각 카드에서 설명을 바로 읽고 별표(★)로 즐겨찾기에 고정하거나 원클릭으로 실행하세요.'
                    : 'Read descriptions directly on each card, pin favorites with the star button, or run with one click.'}
                </p>
              </div>
            </div>
          </div>

          {matchedGuidesForSearch.length > 0 && (
            <div
              data-testid="catalog-matched-kb-guides"
              className={`rounded-xl border p-3 flex flex-wrap items-center gap-2 text-xs ${
                isLight
                  ? 'bg-indigo-50/60 border-indigo-200 text-indigo-950'
                  : 'bg-indigo-950/25 border-indigo-500/30 text-indigo-100'
              }`}
            >
              <span className="inline-flex items-center gap-1 font-bold shrink-0">
                <BookOpen className="w-3.5 h-3.5" />
                {lang === 'KO' ? '연관 지식베이스 가이드:' : 'Related KB Guides:'}
              </span>
              {matchedGuidesForSearch.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onOpenWizardGuide(g)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                    isLight
                      ? 'bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100'
                      : 'bg-white/5 border-indigo-400/30 text-indigo-200 hover:bg-indigo-500/20'
                  }`}
                >
                  {lang === 'KO' ? g.title : g.titleEn}
                </button>
              ))}
            </div>
          )}

          {filteredEntries.length === 0 ? (
            <div
              className={`p-10 text-center rounded-2xl border space-y-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'
              }`}
            >
              <SYSTEM_ICONS.Search className="w-9 h-9 text-slate-400 mx-auto" />
              <p className={`text-sm font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                {searchQuery.trim()
                  ? lang === 'KO'
                    ? `"${searchQuery}"에 일치하는 내장 원클릭 도구가 없습니다.`
                    : `No built-in tools found matching "${searchQuery}".`
                  : lang === 'KO'
                  ? '선택한 카테고리 및 안전 프리셋 조건에 일치하는 내장 원클릭 도구가 없습니다.'
                  : 'No built-in tools match the selected category and safety preset.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange('');
                  onSelectCategory('ALL');
                  onSelectWizardCategoryFilter('ALL');
                  onSelectSafetyPreset?.('all');
                }}
                className="px-4 py-2 min-h-[40px] bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                {lang === 'KO' ? '검색 필터 초기화' : 'Reset Search Filters'}
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {EXTRA_CATEGORIES.map((cat) => {
                const catItems = filteredEntries.filter(([_, item]) => item.category === cat);
                if (catItems.length === 0) return null;

                const iconName = EXTRA_CATEGORY_MAP[cat] || 'Activity';
                const Icon = SYSTEM_ICONS[iconName as keyof typeof SYSTEM_ICONS] || SYSTEM_ICONS.Activity;
                const color = EXTRA_COLOR_MAP[cat] || 'blue';
                const styleEntry = categoryStyleMap[cat] || { indicator: 'bg-blue-500', text: 'text-blue-400' };
                const isCatExpanded = searchQuery.trim() ? true : (expandedCategories[cat] ?? true);
                const labelObj = EXTRA_CATEGORY_LABELS[cat];
                const sectionTitle = labelObj ? `${labelObj[lang]} (${cat})` : cat;

                return (
                  <AccordionSection
                    key={cat}
                    sectionId={`extra-cat-${cat.toLowerCase()}`}
                    title={sectionTitle}
                    count={catItems.length}
                    icon={<Icon className={`w-4 h-4 ${styleEntry.text}`} />}
                    indicatorClass={styleEntry.indicator}
                    textClass={styleEntry.text}
                    isExpanded={isCatExpanded}
                    columnLayout={cardColumns}
                    onToggle={() => onToggleCategory(cat)}
                  >
                    {catItems.map(([key, item]) => (
                      <ActionCard
                        key={key}
                        icon={<Icon />}
                        title={item.title}
                        description={item.description}
                        colorClass={color}
                        onClick={() => onExecuteFix(key)}
                        isLoading={activeActionKey === key}
                        isHelpMode={isHelpMode}
                        onShowHelp={onShowHelp}
                        helpKey={key}
                        winpeReady={item.winpeReady}
                        safeModeReady={item.safeModeReady}
                        lang={lang}
                        isFavorite={favoriteFixIds.includes(key)}
                        onToggleFavorite={onToggleFavorite}
                        executionStatus={fixStatusMap[key]}
                        riskLevel={item.riskLevel}
                        isLight={isLight}
                      />
                    ))}
                  </AccordionSection>
                );
              })}
            </div>
          )}
        </section>
      )}

      <WizardSyncHistoryModal
        isOpen={isSyncHistoryOpen}
        onClose={() => setIsSyncHistoryOpen(false)}
        lang={lang}
        isLight={isLight}
        history={syncHistory}
        isSyncing={knowledgeStatus === 'syncing'}
        onSyncNow={() => onSyncKnowledge(true, 'manual')}
        onClearHistory={() => onClearSyncHistory?.()}
      />
    </div>
  );
};

export default FixCatalogPanel;
