import React from 'react';
import {
  ClipboardCheck,
  Compass,
  Contrast,
  Globe,
  HelpCircle,
  ScanSearch,
  Server,
  Star,
  Wrench
} from 'lucide-react';
import type { Language } from '@/types';

export type ExtraFeatureTab =
  | 'auto_scan'
  | 'wizard'
  | 'catalog'
  | 'favorites'
  | 'delivery'
  | 'server_inbox';

export const CATALOG_CATEGORIES = [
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
];

export const NETWORK_RESTORE_KEYS = new Set([
  'flushDNS',
  'resetNetwork',
  'restartNetAdapters',
  'resetWinHTTPProxy',
  'resetNetworkProfiles',
  'fixNetworkIcon',
  'fixAutoTuning',
  'setNetworkPrivate',
  'clearARP'
]);

interface ExtraFeatureTabsBarProps {
  lang: Language;
  isLight: boolean;
  featureTab: ExtraFeatureTab;
  allFixesCount: number;
  quickAccessCount: number;
  isHelpMode?: boolean;
  highContrast: boolean;
  onSelectFeatureTab: (tab: ExtraFeatureTab) => void;
  onToggleLang: () => void;
  onToggleHelpMode: () => void;
  onToggleHighContrast: () => void;
}

export const ExtraFeatureTabsBar: React.FC<ExtraFeatureTabsBarProps> = ({
  lang,
  isLight,
  featureTab,
  allFixesCount,
  quickAccessCount,
  isHelpMode = false,
  highContrast,
  onSelectFeatureTab,
  onToggleLang,
  onToggleHelpMode,
  onToggleHighContrast
}) => {
  const isKo = lang === 'KO';
  const featureTabs: {
    id: ExtraFeatureTab;
    labelKo: string;
    labelEn: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    {
      id: 'auto_scan',
      labelKo: '자동 오류 스캔',
      labelEn: 'Auto-Scan',
      icon: <ScanSearch className="w-4 h-4 shrink-0" />
    },
    {
      id: 'wizard',
      labelKo: '증상별 마법사',
      labelEn: 'Symptom Wizard',
      icon: <Compass className="w-4 h-4 shrink-0" />
    },
    {
      id: 'catalog',
      labelKo: '전체 오류 해결',
      labelEn: 'All Fixes',
      icon: <Wrench className="w-4 h-4 shrink-0" />,
      count: allFixesCount
    },
    {
      id: 'favorites',
      labelKo: '즐겨찾기 · 최근',
      labelEn: 'Favorites & Recent',
      icon: <Star className="w-4 h-4 shrink-0" />,
      count: quickAccessCount > 0 ? quickAccessCount : undefined
    },
    {
      id: 'delivery',
      labelKo: '출고 검수서',
      labelEn: 'Delivery Report',
      icon: <ClipboardCheck className="w-4 h-4 shrink-0" />
    },
    {
      id: 'server_inbox',
      labelKo: '수신함 · 인쇄',
      labelEn: 'Inbox & Print',
      icon: <Server className="w-4 h-4 shrink-0" />
    }
  ];

  return (
    <div
      className={`p-2.5 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 ${
        isLight ? 'bg-white border-slate-200' : 'bg-slate-900/80 border-white/10'
      }`}
    >
      <div
        role="tablist"
        aria-label={isKo ? '기능별 작업 탭' : 'Feature Tabs'}
        className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1"
      >
        {featureTabs.map((tab) => {
          const isSelected = featureTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`feature-tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls={`feature-panel-${tab.id}`}
              onClick={() => onSelectFeatureTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-indigo-600 text-white'
                  : isLight
                  ? 'text-slate-700 hover:bg-slate-100'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{isKo ? tab.labelKo : tab.labelEn}</span>
              {tab.count !== undefined && (
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    isSelected ? 'text-indigo-100' : isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  · {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap justify-end">
        <button
          type="button"
          onClick={onToggleLang}
          aria-label={isKo ? '언어 전환' : 'Switch language'}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
            isLight
              ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
              : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
          }`}
        >
          <Globe className="w-3.5 h-3.5 text-indigo-400" />
          <span>{isKo ? '한국어 / EN' : 'EN / 한국어'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleHelpMode}
          aria-pressed={isHelpMode}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
            isHelpMode
              ? 'bg-emerald-600 border-emerald-500 text-white'
              : isLight
              ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
              : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
          }`}
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>{isKo ? '도움말 모드' : 'Guide Mode'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleHighContrast}
          aria-pressed={highContrast}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
            highContrast
              ? 'bg-amber-500 border-amber-400 text-slate-950'
              : isLight
              ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
              : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
          }`}
        >
          <Contrast className="w-3.5 h-3.5" />
          <span>{isKo ? '고대비' : 'Contrast'}</span>
        </button>
      </div>
    </div>
  );
};
