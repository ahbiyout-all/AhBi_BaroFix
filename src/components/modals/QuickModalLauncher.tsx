import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useModalStore, ModalType } from '@/store/useModalStore';
import { 
  Search, 
  X, 
  CornerDownLeft, 
  Sparkles, 
  RotateCcw,
  Sliders,
  FileText
} from 'lucide-react';

interface QuickModalLauncherProps {
  isOpen: boolean;
  onClose: () => void;
  lang: 'KO' | 'EN';
}

interface ModalItem {
  id: ModalType;
  titleKo: string;
  titleEn: string;
  descKo: string;
  descEn: string;
  category: 'docs' | 'shell';
  badgeKo: string;
  badgeEn: string;
  color: string;
  icon: React.ReactNode;
  defaultPayload?: any;
}

const MODAL_ITEMS: ModalItem[] = [
  {
    id: 'AI_ASSISTANT',
    titleKo: 'AI 시스템 엔지니어 보조 비서 (AI Assistant)',
    titleEn: 'AI System Engineer Assistant',
    descKo: 'Windows 장애 진단, 블루스크린 오류 코드 해석, 실시간 복구 명령어 추천',
    descEn: 'Diagnose Windows errors, BSOD codes, and recommended recovery commands',
    category: 'shell',
    badgeKo: 'AI 비서',
    badgeEn: 'AI ASSIST',
    color: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
    icon: <Sparkles className="w-4 h-4" />
  },
  {
    id: 'HELP_DETAIL',
    titleKo: '마스터 원클릭 해결 종합 가이드',
    titleEn: 'One-Click Misc Fixes Comprehensive Guide',
    descKo: '오디오, 네트워크, 인쇄 스풀러, 탐색기 등 170+ 원클릭 오류 해결 현장 노하우',
    descEn: 'Comprehensive troubleshooting guide for 170+ one-click Windows error fixes',
    category: 'docs',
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
    category: 'shell',
    badgeKo: '업데이트',
    badgeEn: 'UPDATER',
    color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30',
    icon: <RotateCcw className="w-4 h-4" />
  },
  {
    id: 'STARTUP_CHOICE',
    titleKo: '실행 모드 선택 마법사 (포터블 vs 설치형)',
    titleEn: 'Startup Mode Selector (Portable vs Installed)',
    descKo: 'USB 포터블 단독 실행 모드 또는 로컬 C: 드라이브 영구 설치 모드 재선택',
    descEn: 'Select USB portable mode or local C: drive permanent installation mode',
    category: 'shell',
    badgeKo: '구동 모드',
    badgeEn: 'STARTUP MODE',
    color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
    icon: <Sliders className="w-4 h-4" />
  },
  {
    id: 'LICENSE_AGREEMENT',
    titleKo: '소프트웨어 라이선스 & 오픈소스 고지',
    titleEn: 'Software License & Open Source Notice',
    descKo: 'AhBi_BaroFix 정식 사용 허가권 및 서드파티 오픈소스 라이선스 약관',
    descEn: 'AhBi_BaroFix commercial license and third-party open source notices',
    category: 'docs',
    badgeKo: '라이선스',
    badgeEn: 'LICENSE',
    color: 'text-sky-400 bg-sky-500/10 border-sky-500/30',
    icon: <FileText className="w-4 h-4" />
  }
];

export const QuickModalLauncher: React.FC<QuickModalLauncherProps> = ({ isOpen, onClose, lang }) => {
  const { openModal } = useModalStore();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const isKo = lang === 'KO';

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Filter items
  const filteredItems = useMemo(() => {
    const q = query.toLowerCase().trim();
    return MODAL_ITEMS.filter(item => {
      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      const matchKo = item.titleKo.toLowerCase().includes(q) || item.descKo.toLowerCase().includes(q);
      const matchEn = item.titleEn.toLowerCase().includes(q) || item.descEn.toLowerCase().includes(q);
      const matchId = item.id.toLowerCase().includes(q);
      const matchBadge = item.badgeKo.toLowerCase().includes(q) || item.badgeEn.toLowerCase().includes(q);
      return matchKo || matchEn || matchId || matchBadge;
    });
  }, [query, activeCategory]);

  // Adjust selected index if it exceeds filtered length
  useEffect(() => {
    setSelectedIndex(0);
  }, [filteredItems.length]);

  const handleLaunch = (item: ModalItem) => {
    onClose();
    openModal(item.id, item.defaultPayload);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % Math.max(1, filteredItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredItems[selectedIndex]) {
        handleLaunch(filteredItems[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  // Scroll active item into view
  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.children[selectedIndex] as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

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
            onKeyDown={handleKeyDown}
            placeholder={isKo ? '보조 도구 및 가이드 모달 검색... (예: AI, 가이드, 업데이트, 모드, 라이선스)' : 'Search assistant & guide modals... (AI, Guide, Update, Startup, License)'}
            className="flex-1 bg-transparent text-sm font-medium text-slate-100 placeholder:text-slate-500 outline-none"
          />
          {query ? (
            <button
              onClick={() => { setQuery(''); inputRef.current?.focus(); }}
              className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 text-[10px] font-mono text-slate-400 border border-white/5 select-none">
              <span>ESC to close</span>
            </div>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-white/5 bg-slate-950/30 overflow-x-auto custom-scrollbar text-xs font-mono">
          {[
            { id: 'all', labelKo: '전체 (All)', labelEn: 'All' },
            { id: 'shell', labelKo: '🤖 AI / 셸 도구', labelEn: 'Shell Tools' },
            { id: 'docs', labelKo: '📘 가이드 / 약관', labelEn: 'Docs & Legal' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveCategory(tab.id)}
              className={`px-2.5 py-1 rounded-xl transition-all whitespace-nowrap cursor-pointer text-[11px] font-bold ${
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
          {filteredItems.length === 0 ? (
            <div className="p-10 text-center text-slate-400 space-y-2">
              <p className="font-bold text-sm">{isKo ? '일치하는 모달 도구가 없습니다.' : 'No matching modal tools found.'}</p>
              <p className="text-xs text-slate-500">{isKo ? '검색어를 변경하거나 카테고리 필터를 초기화해 보세요.' : 'Try a different search query or reset category filter.'}</p>
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={item.id}
                  onClick={() => handleLaunch(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`p-3 rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-3 border ${
                    isSelected
                      ? 'bg-indigo-600/20 border-indigo-500/40 text-white shadow-md'
                      : 'border-transparent hover:bg-white/5 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2 rounded-xl border shrink-0 ${item.color}`}>
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-100 truncate">
                          {isKo ? item.titleKo : item.titleEn}
                        </span>
                        <span className={`text-[9.5px] font-mono font-bold px-1.5 py-0.2 rounded border shrink-0 ${item.color}`}>
                          {isKo ? item.badgeKo : item.badgeEn}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {isKo ? item.descKo : item.descEn}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono text-slate-500 hidden sm:inline">
                      {item.id}
                    </span>
                    <CornerDownLeft className={`w-4 h-4 transition-all ${isSelected ? 'text-indigo-400 translate-x-0.5' : 'opacity-0'}`} />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info */}
        <div className="px-4 py-2.5 bg-slate-950/70 border-t border-white/5 flex items-center justify-between text-[11px] font-mono text-slate-400">
          <div className="flex items-center gap-3">
            <span>↑↓ 이동 (Navigate)</span>
            <span>·</span>
            <span>↵ 실행 (Launch)</span>
            <span>·</span>
            <span>Esc 닫기 (Close)</span>
          </div>
          <span className="text-indigo-400 font-bold">
            {isKo ? `총 ${filteredItems.length}개 모달` : `${filteredItems.length} Modals`}
          </span>
        </div>
      </div>
    </div>
  );
};
