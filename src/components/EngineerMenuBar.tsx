import React from 'react';
import { useModalStore } from '@/store/useModalStore';
import { useAppStore } from '@/store/useAppStore';
import { THEMES } from '@/constants';
import {
  Layers,
  Sun,
  Moon,
  ZoomIn,
  ZoomOut
} from 'lucide-react';

interface EngineerMenuBarProps {
  lang: 'KO' | 'EN';
  runSystemAction?: any;
  addLog?: (msg: string, type?: 'info' | 'error' | 'success' | 'warning' | 'command') => void;
  createRestorePoint?: () => Promise<boolean>;
  onQuit?: () => void;
}

export const EngineerMenuBar: React.FC<EngineerMenuBarProps> = ({ lang }) => {
  const { minimizedModals, restoreModal } = useModalStore();
  const {
    navigationStyle,
    setNavigationStyle,
    themeId,
    setThemeId,
    uiScale,
    setUiScale
  } = useAppStore();

  const isLight = Boolean(THEMES[themeId]?.isLight);
  const isKo = lang === 'KO';
  const menuControlClass = isLight
    ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
    : 'border-slate-700 bg-slate-900/80 text-slate-200 hover:bg-slate-800';

  return (
    <header
      className={`w-full border-b px-4 py-2 flex items-center justify-between gap-8 text-xs shrink-0 select-none z-50 transition-colors ${
        isLight
          ? 'bg-slate-50/95 border-slate-200 text-slate-800'
          : 'bg-slate-950/95 border-slate-800/80 text-slate-200'
      }`}
    >
      {/* Left: Clean Brand Wordmark */}
      <span
        className={`text-sm font-bold tracking-tight whitespace-nowrap shrink-0 ${
          isLight ? 'text-slate-900' : 'text-white'
        }`}
      >
        AhBi_BaroFix
      </span>

      {/* Right: Window & View Controls Only */}
      <div className="flex items-center gap-2 shrink-0">
        {/* UI Scale / Text Zoom Controls */}
        <div
          className={`hidden sm:flex items-center border rounded-lg overflow-hidden ${
            isLight ? 'border-slate-300 bg-white' : 'border-slate-700/80 bg-slate-900/70'
          }`}
          role="group"
          aria-label={isKo ? '화면 글자 크기 조절' : 'UI Zoom'}
        >
          <button
            type="button"
            onClick={() => setUiScale(uiScale - 5)}
            aria-label={isKo ? '화면 축소' : 'Zoom out'}
            title={isKo ? '화면/글자 축소' : 'Zoom out'}
            className={`px-2 py-1 cursor-pointer transition-colors ${
              isLight ? 'text-slate-700 hover:bg-slate-100' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setUiScale(100)}
            title={isKo ? '기본 배율(100%)로 복원' : 'Reset zoom to 100%'}
            className={`px-2 py-1 text-[11px] font-mono tabular-nums font-semibold cursor-pointer whitespace-nowrap ${
              isLight ? 'text-slate-800 hover:bg-slate-100' : 'text-slate-200 hover:bg-slate-800'
            }`}
          >
            {uiScale}%
          </button>
          <button
            type="button"
            onClick={() => setUiScale(uiScale + 5)}
            aria-label={isKo ? '화면 확대' : 'Zoom in'}
            title={isKo ? '화면/글자 크게 보기' : 'Zoom in'}
            className={`px-2 py-1 cursor-pointer transition-colors ${
              isLight ? 'text-slate-700 hover:bg-slate-100' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Light / Dark Quick Switch */}
        <button
          type="button"
          onClick={() => setThemeId(isLight ? 'black' : 'frost')}
          aria-label={isKo ? '라이트/다크 테마 전환' : 'Toggle light/dark theme'}
          title={isKo ? '라이트 / 다크 화면 전환' : 'Toggle Light / Dark'}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${menuControlClass}`}
        >
          {isLight ? (
            <Sun className="w-3.5 h-3.5 text-amber-500" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-sky-400" />
          )}
          <span className="hidden md:inline">
            {isLight ? (isKo ? '라이트' : 'Light') : (isKo ? '다크' : 'Dark')}
          </span>
        </button>

        {/* Minimized Background Tasks Button (only when active) */}
        {minimizedModals && minimizedModals.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (minimizedModals.length > 0) {
                restoreModal(minimizedModals[0]);
              }
            }}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors border bg-emerald-950/80 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/80 cursor-pointer whitespace-nowrap shrink-0"
            title={isKo ? '클릭하여 백그라운드 창 복원' : 'Click to restore background task'}
          >
            <span>{isKo ? `백그라운드 (${minimizedModals.length})` : `Tasks (${minimizedModals.length})`}</span>
          </button>
        )}

        {/* Navigation Style Toggle (Tree Sidebar vs Standard View) */}
        <button
          type="button"
          onClick={() => setNavigationStyle(navigationStyle === 'engineer' ? 'standard' : 'engineer')}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors border whitespace-nowrap shrink-0 cursor-pointer ${
            navigationStyle === 'engineer'
              ? isLight
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                : 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/80'
              : menuControlClass
          }`}
          title={isKo ? '왼쪽 트리 탐색기 표시 전환' : 'Toggle Left Tree Sidebar'}
        >
          <Layers className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
          <span className="hidden md:inline">
            {navigationStyle === 'engineer' ? (isKo ? '트리 보기' : 'Tree View') : (isKo ? '기본 보기' : 'Clean View')}
          </span>
        </button>
      </div>
    </header>
  );
};

export default EngineerMenuBar;
