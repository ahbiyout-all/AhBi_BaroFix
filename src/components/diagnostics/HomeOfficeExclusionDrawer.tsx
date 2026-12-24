import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Filter,
  Home,
  RotateCcw,
  Search,
  ShieldCheck,
  X
} from 'lucide-react';
import type { ScanIssue } from '@/services/windowsAutoScanner';
import {
  HOME_OFFICE_CATEGORY_META,
  HOME_OFFICE_EXCLUSION_CATALOG,
  HomeOfficeExclusionCategory,
  HomeOfficeExclusionPrefs,
  HomeOfficeExclusionProfile,
  clearAutoRegisteredExceptions,
  evaluateHomeOfficeIssueExclusion,
  getEffectiveHomeOfficeExcludedIds,
  resetHomeOfficeExclusionPrefs,
  setAutoRegisterHighFp,
  setHomeOfficeProfile,
  toggleHomeOfficeRule
} from '@/services/homeOfficeExclusionService';

import { FalsePositiveExceptionManagerModal } from '@/components/diagnostics/FalsePositiveExceptionManagerModal';

interface HomeOfficeExclusionDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
  isKo: boolean;
  prefs: HomeOfficeExclusionPrefs;
  reportIssues?: ScanIssue[];
  reportScanId?: string;
  onApplyToIgnored?: (issueIds: string[]) => void;
  onOpenExceptionManager?: () => void;
}

export const HomeOfficeExclusionDrawer: React.FC<HomeOfficeExclusionDrawerProps> = ({
  isOpen,
  onClose,
  isLight,
  isKo,
  prefs,
  reportIssues = [],
  reportScanId,
  onApplyToIgnored,
  onOpenExceptionManager
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | HomeOfficeExclusionCategory>('all');
  const [search, setSearch] = useState('');
  const [showLocalManager, setShowLocalManager] = useState(false);

  useEffect(() => {
    if (!isOpen || showLocalManager) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showLocalManager, onClose]);

  const activeExcludedIds = useMemo(
    () => getEffectiveHomeOfficeExcludedIds(prefs),
    [prefs]
  );

  const autoRegisteredSet = useMemo(
    () => new Set(prefs.autoRegisteredIds || []),
    [prefs.autoRegisteredIds]
  );

  const detectedIssueIdSet = useMemo(() => {
    const s = new Set<string>();
    for (const iss of reportIssues) s.add(iss.id);
    return s;
  }, [reportIssues]);

  const detectedMatches = useMemo(() => {
    return reportIssues.filter(
      (i) => evaluateHomeOfficeIssueExclusion(i, reportIssues, prefs, activeExcludedIds).excluded
    );
  }, [reportIssues, prefs, activeExcludedIds]);

  const guardedCount = useMemo(() => {
    return reportIssues.filter(
      (i) => evaluateHomeOfficeIssueExclusion(i, reportIssues, prefs, activeExcludedIds).blockedByGuard
    ).length;
  }, [reportIssues, prefs, activeExcludedIds]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return HOME_OFFICE_EXCLUSION_CATALOG.filter((entry) => {
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = `${entry.id} ${entry.titleKo} ${entry.titleEn} ${entry.reasonKo} ${entry.reasonEn} ${entry.keepIfKo}`.toLowerCase();
      return hay.includes(q);
    });
  }, [categoryFilter, search]);

  if (!isOpen) return null;

  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const cardBg = isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10';
  const homeOfficeCount = HOME_OFFICE_EXCLUSION_CATALOG.filter((e) => e.scope === 'both').length;
  const homeTotalCount = HOME_OFFICE_EXCLUSION_CATALOG.length;

  const profiles: Array<{
    id: HomeOfficeExclusionProfile;
    labelKo: string;
    labelEn: string;
    descKo: string;
    descEn: string;
  }> = [
    {
      id: 'off',
      labelKo: '전체 점검 (제외 끔)',
      labelEn: 'All Checks (Off)',
      descKo: '모든 진단 항목을 그대로 표시합니다.',
      descEn: 'Show every diagnostic finding without preset exclusions.'
    },
    {
      id: 'home_office',
      labelKo: `가정 · 사무용 권장 (${homeOfficeCount}종)`,
      labelEn: `Home & Office (${homeOfficeCount})`,
      descKo: '인쇄·인터넷·소리·한글 입력·보안·디스크·BSOD를 제외한 무영향 항목만 분류합니다.',
      descEn: 'Excludes benign logs, caches, and tuning while preserving office essentials.'
    },
    {
      id: 'home',
      labelKo: `가정용 전용 (${homeTotalCount}종)`,
      labelEn: `Home PC (${homeTotalCount})`,
      descKo: '가정·사무용 항목에 더해 프린터 미사용 환경의 인쇄 로그·스풀러까지 제외합니다.',
      descEn: 'Adds print log/spooler exclusions for printer-free home PCs.'
    }
  ];

  const activeRuleCount = HOME_OFFICE_EXCLUSION_CATALOG.filter((e) =>
    activeExcludedIds.has(e.id)
  ).length;

  return (
    <div
      className="fixed inset-0 z-[180] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isKo ? '가정·사무용 무영향 제외항목 관리' : 'Home & Office Benign Exclusion Manager'}
        data-testid="home-office-exclusion-drawer"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-slate-900 border-white/15 text-slate-100'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-start justify-between gap-3 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
          }`}
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Home className={`w-4 h-4 shrink-0 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
              <h3 className="text-sm font-bold">
                {isKo
                  ? '가정용 · 사무용 무영향 제외항목 분류'
                  : 'Home & Office Benign Issue Exclusions'}
              </h3>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono tabular-nums ${
                  activeRuleCount > 0
                    ? isLight
                      ? 'bg-teal-100 text-teal-800'
                      : 'bg-teal-900/50 text-teal-300'
                    : isLight
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                {isKo ? `활성 ${activeRuleCount}종` : `${activeRuleCount} active`}
              </span>
            </div>
            <p className={`text-xs ${mutedText}`}>
              {isKo
                ? '보안·BSOD·디스크 고장·인터넷 장애·소리·한글 입력·업데이트 오류는 절대 제외하지 않고, 일상 사용에 지장이 없는 항목만 엄선해 분류합니다.'
                : 'Critical security, BSOD, disk, network, audio, IME, and update faults are never excluded.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isKo ? '닫기' : 'Close'}
            className={`p-1.5 rounded-lg border cursor-pointer shrink-0 ${
              isLight
                ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Selector */}
        <div className={`px-5 py-3 border-b space-y-2.5 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {profiles.map((p) => {
              const active = prefs.profile === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`home-office-profile-${p.id}`}
                  aria-pressed={active}
                  onClick={() => setHomeOfficeProfile(p.id)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                    active
                      ? isLight
                        ? 'bg-teal-50 border-teal-400 text-teal-950'
                        : 'bg-teal-950/45 border-teal-400/60 text-teal-100'
                      : isLight
                      ? 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                      : 'bg-slate-950/40 border-white/10 hover:bg-white/5 text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span>{isKo ? p.labelKo : p.labelEn}</span>
                    {active && <CheckCircle2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />}
                  </div>
                  <p className={`text-[11px] leading-snug ${mutedText}`}>
                    {isKo ? p.descKo : p.descEn}
                  </p>
                </button>
              );
            })}
          </div>

          <div
            className={`px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs ${
              isLight
                ? 'bg-violet-50/60 border-violet-200 text-slate-800'
                : 'bg-violet-950/25 border-violet-500/30 text-slate-200'
            }`}
          >
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="home-office-auto-register-toggle"
                checked={prefs.autoRegisterHighFp !== false}
                onChange={(e) => setAutoRegisterHighFp(e.target.checked)}
                className="w-3.5 h-3.5 accent-violet-600 rounded cursor-pointer shrink-0"
              />
              <span className="font-semibold">
                {isKo
                  ? '정밀 진단 시 안전한 고오탐지 항목을 예외 목록에 자동 등록'
                  : 'Auto-register safe high-FP findings into exception list'}
              </span>
            </label>
            <div className="flex items-center gap-2">
              {autoRegisteredSet.size > 0 && (
                <>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold font-mono tabular-nums ${
                      isLight
                        ? 'bg-violet-100 text-violet-800'
                        : 'bg-violet-900/60 text-violet-200'
                    }`}
                  >
                    {isKo
                      ? `자동 등록 ${autoRegisteredSet.size}종`
                      : `${autoRegisteredSet.size} auto-registered`}
                  </span>
                  <button
                    type="button"
                    data-testid="home-office-clear-auto-btn"
                    onClick={() => clearAutoRegisteredExceptions()}
                    className={`text-[11px] font-semibold underline cursor-pointer ${
                      isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {isKo ? '자동 등록 비우기' : 'Clear'}
                  </button>
                </>
              )}
              <button
                type="button"
                data-testid="open-fp-manager-from-drawer-btn"
                onClick={() => {
                  if (onOpenExceptionManager) {
                    onOpenExceptionManager();
                  } else {
                    setShowLocalManager(true);
                  }
                }}
                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  isLight
                    ? 'bg-white border-violet-300 text-violet-800 hover:bg-violet-50'
                    : 'bg-white/5 border-violet-400/40 text-violet-200 hover:bg-violet-900/40'
                }`}
              >
                {isKo
                  ? `수동 추가·삭제${(prefs.customEntries?.length || 0) > 0 ? ` (${prefs.customEntries!.length})` : ''}`
                  : `Manual list${(prefs.customEntries?.length || 0) > 0 ? ` (${prefs.customEntries!.length})` : ''}`}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-teal-600 text-white'
                    : isLight
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {isKo ? `전체 (${HOME_OFFICE_EXCLUSION_CATALOG.length})` : `All (${HOME_OFFICE_EXCLUSION_CATALOG.length})`}
              </button>
              {(Object.keys(HOME_OFFICE_CATEGORY_META) as HomeOfficeExclusionCategory[]).map((cat) => {
                const count = HOME_OFFICE_EXCLUSION_CATALOG.filter((e) => e.category === cat).length;
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      active
                        ? 'bg-teal-600 text-white'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {isKo ? HOME_OFFICE_CATEGORY_META[cat].labelKo : HOME_OFFICE_CATEGORY_META[cat].labelEn} ({count})
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isKo ? '제외 항목 검색...' : 'Filter exclusion items...'}
                aria-label={isKo ? '제외 항목 검색' : 'Filter exclusion items'}
                className={`w-full pl-8 pr-3 py-1 rounded-lg border text-xs outline-none ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900'
                    : 'bg-slate-950/70 border-white/15 text-slate-100'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Item List */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2">
          {filteredEntries.length === 0 ? (
            <div className={`p-6 rounded-xl border text-center text-xs ${cardBg} ${mutedText}`}>
              {isKo ? '검색 조건에 맞는 제외 항목이 없습니다.' : 'No exclusion entries match your filter.'}
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const checked = activeExcludedIds.has(entry.id);
              const detectedInScan =
                detectedIssueIdSet.has(entry.id) ||
                Boolean(entry.aliases?.some((a) => detectedIssueIdSet.has(a)));
              return (
                <label
                  key={entry.id}
                  className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                    checked
                      ? isLight
                        ? 'bg-teal-50/55 border-teal-300'
                        : 'bg-teal-950/25 border-teal-500/35'
                      : cardBg
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleHomeOfficeRule(entry.id)}
                    className="mt-0.5 w-4 h-4 accent-teal-600 rounded cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-bold">
                        {isKo ? entry.titleKo : entry.titleEn}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                          entry.scope === 'home'
                            ? isLight
                              ? 'bg-amber-50 border-amber-200 text-amber-800'
                              : 'bg-amber-950/40 border-amber-500/35 text-amber-300'
                            : isLight
                            ? 'bg-teal-50 border-teal-200 text-teal-800'
                            : 'bg-teal-950/40 border-teal-500/35 text-teal-300'
                        }`}
                      >
                        {entry.scope === 'home'
                          ? isKo
                            ? '가정용 전용'
                            : 'Home only'
                          : isKo
                          ? '가정·사무 공통'
                          : 'Home & Office'}
                      </span>
                      <span className={`text-[10px] ${mutedText}`}>
                        {isKo
                          ? HOME_OFFICE_CATEGORY_META[entry.category].labelKo
                          : HOME_OFFICE_CATEGORY_META[entry.category].labelEn}
                      </span>
                      {entry.guard && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                            isLight
                              ? 'bg-sky-50 border-sky-200 text-sky-800'
                              : 'bg-sky-950/40 border-sky-500/35 text-sky-300'
                          }`}
                        >
                          {isKo ? '연관 오류 자동 보호' : 'Auto-Guard'}
                        </span>
                      )}
                      {entry.isHighFalsePositive && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                            isLight
                              ? 'bg-violet-50 border-violet-200 text-violet-800'
                              : 'bg-violet-950/40 border-violet-500/35 text-violet-300'
                          }`}
                        >
                          {isKo ? '오탐지 빈번' : 'High FP'}
                        </span>
                      )}
                      {autoRegisteredSet.has(entry.id) && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                            isLight
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-emerald-950/40 border-emerald-500/35 text-emerald-300'
                          }`}
                        >
                          {isKo ? '자동 등록됨' : 'Auto-registered'}
                        </span>
                      )}
                      {detectedInScan && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            isLight
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-indigo-900/55 text-indigo-300'
                          }`}
                        >
                          {isKo ? '현재 진단 감지됨' : 'Detected now'}
                        </span>
                      )}
                    </div>
                    <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                      {isKo ? `제외 근거: ${entry.reasonKo}` : `Why benign: ${entry.reasonEn}`}
                    </p>
                    <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400/90'}`}>
                      {isKo ? `유지 권장 시점: ${entry.keepIfKo}` : `Keep visible if: ${entry.keepIfEn}`}
                    </p>
                  </div>
                </label>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <ShieldCheck className={`w-4 h-4 shrink-0 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
            <span className={mutedText}>
              {reportIssues.length > 0
                ? isKo
                  ? `현재 진단 결과 중 ${detectedMatches.length}건이 제외 대상으로 분류됩니다.${
                      guardedCount > 0 ? ` (연관 오류로 자동 유지 보호 ${guardedCount}건)` : ''
                    }`
                  : `${detectedMatches.length} issue(s) classified as benign.${
                      guardedCount > 0 ? ` (${guardedCount} kept visible by auto-guard)` : ''
                    }`
                : isKo
                ? '스캔 실행 시 선택한 기준이 자동 분류에 적용됩니다.'
                : 'Selected rules apply automatically to scan results.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => resetHomeOfficeExclusionPrefs()}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isKo ? '초기화' : 'Reset'}</span>
            </button>
            {onApplyToIgnored && detectedMatches.length > 0 && (
              <button
                type="button"
                data-testid="home-office-apply-ignored-btn"
                onClick={() => {
                  onApplyToIgnored(detectedMatches.map((i) => i.id));
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5" />
                <span>
                  {isKo
                    ? `감지된 ${detectedMatches.length}건 무시 목록으로 이동`
                    : `Move ${detectedMatches.length} to Ignored`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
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
      {!onOpenExceptionManager && (
        <FalsePositiveExceptionManagerModal
          isOpen={showLocalManager}
          onClose={() => setShowLocalManager(false)}
          isLight={isLight}
          isKo={isKo}
          prefs={prefs}
          reportIssues={reportIssues}
          reportScanId={reportScanId}
        />
      )}
    </div>
  );
};
