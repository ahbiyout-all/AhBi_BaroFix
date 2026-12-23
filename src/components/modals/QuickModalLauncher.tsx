import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useModalStore, ModalType } from '@/store/useModalStore';
import { useKnowledgeStore } from '@/store/useKnowledgeStore';
import { FIX_COMMAND_CATALOG } from '@/services/fixCommandCatalog';
import { HELP_DATA, HELP_DATA_EN } from '@/constants/helpData';
import { WizardIssueRecord } from '@/services/wizardKnowledgeService';
import {
  Search,
  X,
  CornerDownLeft,
  RotateCcw,
  FileText,
  Wrench,
  BookOpen,
  Play,
  HelpCircle,
  Settings
} from 'lucide-react';

interface QuickModalLauncherProps {
  isOpen: boolean;
  onClose: () => void;
  lang: 'KO' | 'EN';
}

type PaletteCategory = 'all' | 'fix' | 'wizard' | 'shell';

interface ModalItem {
  id: ModalType;
  titleKo: string;
  titleEn: string;
  descKo: string;
  descEn: string;
  badgeKo: string;
  badgeEn: string;
  color: string;
  icon: React.ReactNode;
  defaultPayload?: Record<string, unknown>;
}

interface PaletteEntry {
  uid: string;
  kind: 'fix' | 'wizard' | 'shell';
  title: string;
  desc: string;
  metaCode: string;
  badge: string;
  color: string;
  searchText: string;
  modalItem?: ModalItem;
  fixKey?: string;
  helpTitle?: string;
  helpDesc?: string;
  wizardIssue?: WizardIssueRecord;
}

const MODAL_ITEMS: ModalItem[] = [
  {
    id: 'HELP_DETAIL',
    titleKo: '마스터 원클릭 해결 종합 가이드',
    titleEn: 'One-Click Misc Fixes Comprehensive Guide',
    descKo: '오디오, 네트워크, 인쇄 스풀러, 탐색기 등 182개 원클릭 오류 해결 현장 노하우',
    descEn: 'Comprehensive troubleshooting guide for 182 one-click Windows error fixes',
    badgeKo: '가이드',
    badgeEn: 'DOCS',
    color: 'text-teal-400 bg-teal-500/10 border-teal-500/30',
    icon: <FileText className="w-4 h-4" />,
    defaultPayload: { helpKey: 'masterRepair', topicKey: 'extra' }
  },
  {
    id: 'GITHUB_UPDATE',
    titleKo: 'GitHub Releases 라이브 업데이트 확인기',
    titleEn: 'GitHub Releases Live Update Checker',
    descKo: 'GitHub 리포지토리의 최신 릴리즈 바이너리 및 패치노트 대조 확인',
    descEn: 'Check for latest binaries and SemVer releases on GitHub',
    badgeKo: '업데이트',
    badgeEn: 'UPDATER',
    color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30',
    icon: <RotateCcw className="w-4 h-4" />
  },
  {
    id: 'SETTINGS',
    titleKo: '환경 설정 · 매장 도장/사인 이미지 관리',
    titleEn: 'Settings & Shop Stamp/Signature',
    descKo: '컴퓨터 가게 도장(직인)·담당자 사인 사진 업로드/미리보기 및 매장 기본 정보·언어·테마 설정',
    descEn: 'Upload and preview shop stamp/signature images, shop profile defaults, and app preferences',
    badgeKo: '설정',
    badgeEn: 'SETTINGS',
    color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
    icon: <Settings className="w-4 h-4" />
  }
];

const MAX_PALETTE_RESULTS = 60;

export const QuickModalLauncher: React.FC<QuickModalLauncherProps> = ({ isOpen, onClose, lang }) => {
  const { openModal } = useModalStore();
  const wizardIssues = useKnowledgeStore((s) => s.issues);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeCategory, setActiveCategory] = useState<PaletteCategory>('all');
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const isKo = lang === 'KO';
  const helpMap = isKo ? HELP_DATA : HELP_DATA_EN;

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  const allEntries = useMemo<PaletteEntry[]>(() => {
    const entries: PaletteEntry[] = [];

    // 1. Shell & Info Modals
    for (const modal of MODAL_ITEMS) {
      const title = isKo ? modal.titleKo : modal.titleEn;
      const desc = isKo ? modal.descKo : modal.descEn;
      const badge = isKo ? modal.badgeKo : modal.badgeEn;
      entries.push({
        uid: `shell:${modal.id}`,
        kind: 'shell',
        title,
        desc,
        metaCode: modal.id,
        badge,
        color: modal.color,
        searchText: `${modal.titleKo} ${modal.titleEn} ${modal.descKo} ${modal.descEn} ${modal.id} ${modal.badgeKo} ${modal.badgeEn}`.toLowerCase(),
        modalItem: modal
      });
    }

    // 2. Built-in One-Click Fixes (182)
    for (const fixKey of Object.keys(FIX_COMMAND_CATALOG)) {
      const spec = FIX_COMMAND_CATALOG[fixKey];
      const koMeta = HELP_DATA[fixKey];
      const enMeta = HELP_DATA_EN[fixKey];
      const displayMeta = helpMap[fixKey] || koMeta || enMeta;
      const title = displayMeta?.title || fixKey;
      const desc = displayMeta?.description || (isKo ? spec.loadingKo : spec.loadingEn);
      const risk = displayMeta?.riskLevel || 'LOW';
      const color =
        risk === 'HIGH'
          ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
          : risk === 'MEDIUM'
          ? 'text-amber-400 bg-amber-500/10 border-amber-500/30'
          : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';

      entries.push({
        uid: `fix:${fixKey}`,
        kind: 'fix',
        title,
        desc,
        metaCode: fixKey,
        badge: isKo ? `원클릭 (${risk})` : `FIX (${risk})`,
        color,
        searchText: `${fixKey} ${spec.actionId} ${koMeta?.title || ''} ${koMeta?.description || ''} ${enMeta?.title || ''} ${enMeta?.description || ''} ${koMeta?.category || ''}`.toLowerCase(),
        fixKey,
        helpTitle: displayMeta?.title,
        helpDesc: displayMeta?.description
      });
    }

    // 3. Fix Wizard Collected Knowledge Issues
    for (const issue of wizardIssues) {
      const title = isKo ? issue.title || issue.titleEn : issue.titleEn || issue.title;
      const desc = isKo ? issue.symptoms || issue.symptomsEn : issue.symptomsEn || issue.symptoms;
      entries.push({
        uid: `wizard:${issue.id}`,
        kind: 'wizard',
        title,
        desc,
        metaCode: issue.code || issue.category,
        badge: issue.category,
        color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30',
        searchText: `${issue.id} ${issue.code} ${issue.category} ${issue.title} ${issue.titleEn} ${issue.symptoms} ${issue.symptomsEn} ${(issue.searchKeywords || []).join(' ')} ${(issue.mappedFixKeys || []).join(' ')}`.toLowerCase(),
        wizardIssue: issue
      });
    }

    return entries;
  }, [isKo, helpMap, wizardIssues]);

  const counts = useMemo(() => {
    const fixCount = Object.keys(FIX_COMMAND_CATALOG).length;
    const wizardCount = wizardIssues.length;
    const shellCount = MODAL_ITEMS.length;
    return {
      all: fixCount + wizardCount + shellCount,
      fix: fixCount,
      wizard: wizardCount,
      shell: shellCount
    };
  }, [wizardIssues.length]);

  const { visibleItems, totalMatchedCount } = useMemo(() => {
    const q = query.toLowerCase().trim();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const pool = activeCategory === 'all' ? allEntries : allEntries.filter((e) => e.kind === activeCategory);

    if (tokens.length === 0) {
      return {
        visibleItems: pool.slice(0, MAX_PALETTE_RESULTS),
        totalMatchedCount: pool.length
      };
    }

    const scored: Array<{ entry: PaletteEntry; score: number }> = [];
    for (const entry of pool) {
      let matchedAll = true;
      let score = 0;
      const titleLower = entry.title.toLowerCase();
      const codeLower = entry.metaCode.toLowerCase();

      for (const tok of tokens) {
        if (!entry.searchText.includes(tok)) {
          matchedAll = false;
          break;
        }
        if (codeLower === tok) score += 20;
        else if (codeLower.includes(tok)) score += 10;
        if (titleLower.startsWith(tok)) score += 12;
        else if (titleLower.includes(tok)) score += 6;
        score += 2;
      }

      if (matchedAll) {
        if (entry.kind === 'shell') score += 3;
        else if (entry.kind === 'fix') score += 2;
        scored.push({ entry, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return {
      visibleItems: scored.slice(0, MAX_PALETTE_RESULTS).map((s) => s.entry),
      totalMatchedCount: scored.length
    };
  }, [allEntries, query, activeCategory]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [visibleItems.length, activeCategory, query]);

  const handleLaunch = (entry: PaletteEntry) => {
    onClose();
    if (entry.kind === 'shell' && entry.modalItem) {
      openModal(entry.modalItem.id, entry.modalItem.defaultPayload);
      return;
    }
    if (entry.kind === 'fix' && entry.fixKey) {
      window.dispatchEvent(new CustomEvent('ahbi-run-builtin-fix', { detail: { fixKey: entry.fixKey } }));
      return;
    }
    if (entry.kind === 'wizard' && entry.wizardIssue) {
      const target = entry.wizardIssue;
      const related = wizardIssues
        .filter((w) => w.category === target.category && w.id !== target.id)
        .slice(0, 5);
      openModal('WIZARD_GUIDE', {
        issue: target,
        relatedIssues: [target, ...related],
        onExecuteBuiltinFix: (fixKey: string) => {
          window.dispatchEvent(new CustomEvent('ahbi-run-builtin-fix', { detail: { fixKey } }));
        }
      });
    }
  };

  const handleOpenHelp = (e: React.MouseEvent, entry: PaletteEntry) => {
    e.stopPropagation();
    if (!entry.fixKey) return;
    onClose();
    openModal('HELP_DETAIL', {
      helpKey: entry.fixKey,
      overrideTitle: entry.helpTitle,
      overrideDesc: entry.helpDesc
    });
  };

  const handleLaunchRef = useRef(handleLaunch);
  handleLaunchRef.current = handleLaunch;

  useEffect(() => {
    if (!isOpen) return;
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        if (visibleItems.length > 0) {
          setSelectedIndex((prev) => (prev + 1) % visibleItems.length);
        }
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        if (visibleItems.length > 0) {
          setSelectedIndex((prev) => (prev - 1 + visibleItems.length) % visibleItems.length);
        }
        return;
      }
      if (e.key === 'Enter') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'BUTTON' || activeTag === 'A') {
          return;
        }
        if (visibleItems[selectedIndex]) {
          e.preventDefault();
          e.stopPropagation();
          handleLaunchRef.current(visibleItems[selectedIndex]);
        }
      }
    };
    window.addEventListener('keydown', onWindowKeyDown, true);
    return () => window.removeEventListener('keydown', onWindowKeyDown, true);
  }, [isOpen, visibleItems, selectedIndex, onClose]);

  useEffect(() => {
    if (listRef.current && visibleItems.length > 0) {
      const activeEl = listRef.current.children[selectedIndex] as HTMLElement | undefined;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex, visibleItems.length]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-md flex items-start justify-center pt-[10vh] p-4 animate-in fade-in duration-150 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[80vh] cursor-default animate-in zoom-in-95 duration-150"
      >
        {/* Search Input Bar */}
        <div className="p-4 border-b border-white/10 flex items-center gap-3 bg-slate-950/60">
          <Search className="w-5 h-5 text-indigo-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isKo
                ? `통합 명령 팔레트 검색... (${counts.fix}개 원클릭 복구 · ${counts.wizard}개 Fix Wizard · 0x800 · DNS · BSOD)`
                : `Unified command palette... (${counts.fix} quick fixes · ${counts.wizard} Wizard guides · error codes)`
            }
            className="flex-1 bg-transparent text-sm font-medium text-slate-100 placeholder:text-slate-500 outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label={isKo ? '검색어 지우기' : 'Clear query'}
              className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 text-[10px] font-mono text-slate-400 border border-white/5 select-none">
              <span>ESC</span>
            </div>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-white/5 bg-slate-950/30 overflow-x-auto custom-scrollbar text-xs font-mono">
          {(
            [
              { id: 'all', labelKo: `전체 (${counts.all})`, labelEn: `All (${counts.all})` },
              { id: 'fix', labelKo: `원클릭 복구 (${counts.fix})`, labelEn: `Quick Fixes (${counts.fix})` },
              { id: 'wizard', labelKo: `Fix Wizard (${counts.wizard})`, labelEn: `Wizard Guides (${counts.wizard})` },
              { id: 'shell', labelKo: `셸 도구 (${counts.shell})`, labelEn: `Shell Tools (${counts.shell})` }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveCategory(tab.id);
                inputRef.current?.focus();
              }}
              className={`px-2.5 py-1 rounded-xl transition-all whitespace-nowrap cursor-pointer text-[11px] font-bold tabular-nums ${
                activeCategory === tab.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              {isKo ? tab.labelKo : tab.labelEn}
            </button>
          ))}
        </div>

        {/* Results List */}
        <div ref={listRef} className="overflow-y-auto flex-1 p-2 space-y-1 custom-scrollbar">
          {visibleItems.length === 0 ? (
            <div className="p-10 text-center text-slate-400 space-y-2">
              <p className="font-bold text-sm">{isKo ? '일치하는 복구 항목이나 가이드가 없습니다.' : 'No matching fixes, guides, or tools found.'}</p>
              <p className="text-xs text-slate-500">
                {isKo ? '검색어를 변경하거나 카테고리 필터를 전체로 전환해 보세요.' : 'Try a different keyword or switch back to All.'}
              </p>
            </div>
          ) : (
            visibleItems.map((entry, idx) => {
              const isSelected = idx === selectedIndex;
              const iconNode =
                entry.kind === 'shell' && entry.modalItem ? (
                  entry.modalItem.icon
                ) : entry.kind === 'fix' ? (
                  <Wrench className="w-4 h-4" />
                ) : (
                  <BookOpen className="w-4 h-4" />
                );

              return (
                <div
                  key={entry.uid}
                  onClick={() => handleLaunch(entry)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`p-3 rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-3 border ${
                    isSelected
                      ? 'bg-indigo-600/20 border-indigo-500/40 text-white shadow-md'
                      : 'border-transparent hover:bg-white/5 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2 rounded-xl border shrink-0 ${entry.color}`}>{iconNode}</div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-100 truncate">{entry.title}</span>
                        <span className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${entry.color}`}>
                          {entry.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{entry.desc}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {entry.kind === 'fix' && entry.fixKey && (
                      <button
                        type="button"
                        onClick={(e) => handleOpenHelp(e, entry)}
                        title={isKo ? '상세 설명 및 기술 정보 보기' : 'View help details'}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-white/10 bg-white/5 text-[10.5px] font-semibold text-slate-300 hover:text-white hover:bg-white/15 cursor-pointer"
                      >
                        <HelpCircle className="w-3 h-3" />
                        <span>{isKo ? '가이드' : 'Guide'}</span>
                      </button>
                    )}
                    <span className="text-[10px] font-mono text-slate-500 hidden sm:inline max-w-[120px] truncate">
                      {entry.metaCode}
                    </span>
                    {entry.kind === 'fix' ? (
                      <Play className={`w-3.5 h-3.5 transition-all ${isSelected ? 'text-emerald-400' : 'opacity-40'}`} />
                    ) : (
                      <CornerDownLeft className={`w-4 h-4 transition-all ${isSelected ? 'text-indigo-400 translate-x-0.5' : 'opacity-0'}`} />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info */}
        <div className="px-4 py-2.5 bg-slate-950/70 border-t border-white/5 flex items-center justify-between text-[11px] font-mono text-slate-400">
          <div className="flex items-center gap-3">
            <span>↑↓ {isKo ? '이동' : 'Navigate'}</span>
            <span>·</span>
            <span>↵ {isKo ? '실행/열기' : 'Run / Open'}</span>
            <span>·</span>
            <span>Esc {isKo ? '닫기' : 'Close'}</span>
          </div>
          <span className="text-indigo-400 font-bold tabular-nums">
            {totalMatchedCount > visibleItems.length
              ? (isKo
                  ? `${totalMatchedCount}건 중 상위 ${visibleItems.length}건`
                  : `${visibleItems.length} of ${totalMatchedCount}`)
              : (isKo ? `총 ${totalMatchedCount}개` : `${totalMatchedCount} Items`)}
          </span>
        </div>
      </div>
    </div>
  );
};

