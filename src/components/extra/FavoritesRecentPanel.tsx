import React from 'react';
import { History, Star } from 'lucide-react';
import { SYSTEM_ICONS } from '@/constants';
import ActionCard from '@/components/ActionCard';
import { EXTRA_CATEGORY_MAP, EXTRA_COLOR_MAP } from '@/components/extra/FixCatalogPanel';
import type { FixExecutionStatus } from '@/types';

interface FavoritesRecentPanelProps {
  lang: 'KO' | 'EN';
  isLight: boolean;
  cardColumns: 2 | 3;
  validFavoriteKeys: string[];
  validRecentKeys: string[];
  favoriteFixIds: string[];
  currentHelpData: Record<string, any>;
  activeActionKey: string | null;
  isHelpMode?: boolean;
  fixStatusMap: Record<string, FixExecutionStatus>;
  onToggleFavorite: (key: string) => void;
  onExecuteFix: (key: string) => Promise<boolean>;
  onShowHelp?: (key: string, overrideTitle?: string, overrideDesc?: string) => void;
  onJumpToTab: (tab: 'auto_scan' | 'catalog') => void;
}

export const FavoritesRecentPanel: React.FC<FavoritesRecentPanelProps> = ({
  lang,
  isLight,
  cardColumns,
  validFavoriteKeys,
  validRecentKeys,
  favoriteFixIds,
  currentHelpData,
  activeActionKey,
  isHelpMode,
  fixStatusMap,
  onToggleFavorite,
  onExecuteFix,
  onShowHelp,
  onJumpToTab
}) => (
  <section
    role="tabpanel"
    id="feature-panel-favorites"
    aria-labelledby="feature-tab-favorites"
    aria-label={lang === 'KO' ? '즐겨찾기 및 최근 실행 항목' : 'Favorites and Recently Run'}
    className={`border rounded-2xl p-6 space-y-6 ${
      isLight ? 'bg-white border-slate-200' : 'bg-slate-900/65 border-white/10'
    }`}
  >
    {validFavoriteKeys.length === 0 && validRecentKeys.length === 0 ? (
      <div
        className={`p-10 text-center rounded-2xl border space-y-4 ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/45 border-white/10'
        }`}
      >
        <Star className="w-9 h-9 text-amber-400 mx-auto" />
        <div className="space-y-1">
          <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
            {lang === 'KO'
              ? '저장된 즐겨찾기 또는 최근 실행 기록이 아직 없습니다'
              : 'No pinned favorites or recent fixes yet'}
          </h3>
          <p className={`text-xs max-w-md mx-auto ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            {lang === 'KO'
              ? '전체 오류 해결 탭 또는 증상별 마법사에서 별표(★)를 누르거나 작업을 실행하면 이 탭에서 바로 모아볼 수 있습니다.'
              : 'Star any fix or run an action from All Fixes or Symptom Wizard to see quick shortcuts here.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => onJumpToTab('auto_scan')}
            className="px-4 py-2 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            {lang === 'KO' ? '자동 오류 스캔으로 이동' : 'Go to Auto-Scan'}
          </button>
          <button
            type="button"
            onClick={() => onJumpToTab('catalog')}
            className="px-4 py-2 min-h-[40px] bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            {lang === 'KO' ? '전체 오류 해결 둘러보기' : 'Browse All Fixes'}
          </button>
        </div>
      </div>
    ) : (
      <>
        {validFavoriteKeys.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500 fill-current" />
                <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {lang === 'KO' ? '즐겨찾기 고정 항목' : 'Pinned Favorites'}
                </h3>
                <span className={`text-xs font-mono tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  · {validFavoriteKeys.length}
                </span>
              </div>
            </div>
            <div
              className={`grid grid-cols-1 ${
                cardColumns === 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'
              } gap-3.5`}
            >
              {validFavoriteKeys.map((key) => {
                const item = currentHelpData[key];
                const cat = item.category || 'SYSTEM';
                const iconName = EXTRA_CATEGORY_MAP[cat] || 'Activity';
                const Icon = SYSTEM_ICONS[iconName as keyof typeof SYSTEM_ICONS] || SYSTEM_ICONS.Activity;
                return (
                  <ActionCard
                    key={`fav-${key}`}
                    icon={<Icon />}
                    title={item.title}
                    description={item.description}
                    colorClass={EXTRA_COLOR_MAP[cat] || 'blue'}
                    onClick={() => onExecuteFix(key)}
                    isLoading={activeActionKey === key}
                    isHelpMode={isHelpMode}
                    onShowHelp={onShowHelp}
                    helpKey={key}
                    winpeReady={item.winpeReady}
                    safeModeReady={item.safeModeReady}
                    lang={lang}
                    isFavorite={true}
                    onToggleFavorite={onToggleFavorite}
                    executionStatus={fixStatusMap[key]}
                    riskLevel={item.riskLevel}
                    isLight={isLight}
                  />
                );
              })}
            </div>
          </div>
        )}

        {validRecentKeys.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <History className={`w-4 h-4 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
              <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {lang === 'KO' ? '최근 실행한 해결 작업' : 'Recently Run Fixes'}
              </h3>
              <span className={`text-xs font-mono tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                · {validRecentKeys.length}
              </span>
            </div>
            <div
              className={`grid grid-cols-1 ${
                cardColumns === 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'
              } gap-3.5`}
            >
              {validRecentKeys.map((key) => {
                const item = currentHelpData[key];
                const cat = item.category || 'SYSTEM';
                const iconName = EXTRA_CATEGORY_MAP[cat] || 'Activity';
                const Icon = SYSTEM_ICONS[iconName as keyof typeof SYSTEM_ICONS] || SYSTEM_ICONS.Activity;
                return (
                  <ActionCard
                    key={`recent-${key}`}
                    icon={<Icon />}
                    title={item.title}
                    description={item.description}
                    colorClass={EXTRA_COLOR_MAP[cat] || 'blue'}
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
                );
              })}
            </div>
          </div>
        )}
      </>
    )}
  </section>
);

export default FavoritesRecentPanel;
