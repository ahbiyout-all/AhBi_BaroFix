import React, { useState, useEffect } from 'react';
import { SYSTEM_ICONS } from '@/constants';
import SyncOverlay from './SyncOverlay';
import { useAppStore } from '@/store/useAppStore';
import { FixExecutionStatus, Language } from '@/types';
import { Star, HelpCircle, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';

interface ActionCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  onClick: () => void;
  colorClass?: string;
  badge?: string;
  isLoading?: boolean;
  progress?: number;
  helpKey?: string;
  isHelpMode?: boolean;
  onShowHelp?: (key: string, overrideTitle?: string, overrideDesc?: string) => void;
  winpeReady?: boolean;
  winpeOnly?: boolean;
  safeModeReady?: boolean;
  lang?: Language;
  isFavorite?: boolean;
  onToggleFavorite?: (key: string) => void;
  executionStatus?: FixExecutionStatus;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  isLight?: boolean;
}

const ActionCard: React.FC<ActionCardProps> = ({
  icon,
  title,
  description,
  onClick,
  colorClass = 'blue',
  badge,
  isLoading,
  progress,
  helpKey,
  isHelpMode,
  onShowHelp,
  winpeReady,
  winpeOnly,
  safeModeReady,
  lang = 'KO',
  isFavorite = false,
  onToggleFavorite,
  executionStatus,
  riskLevel,
  isLight = false
}) => {
  const { envFilter } = useAppStore();
  const [renderSync, setRenderSync] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const isKo = lang === 'KO';
  const isBlockedByWinpe = false;

  const itemEnv: 'activeOs' | 'universal' | 'winPe' = winpeOnly
    ? 'winPe'
    : winpeReady
    ? 'universal'
    : 'activeOs';

  const isVisibleByEnv = itemEnv === 'universal'
    ? envFilter.universal
    : itemEnv === 'winPe'
    ? envFilter.winPe
    : envFilter.activeOs;

  useEffect(() => {
    let timeout1: ReturnType<typeof setTimeout>;
    let timeout2: ReturnType<typeof setTimeout>;
    let frame: number;
    if (isLoading) {
      setRenderSync(true);
      frame = requestAnimationFrame(() => {
        setIsSyncing(true);
      });
    } else {
      timeout1 = setTimeout(() => {
        setIsSyncing(false);
        timeout2 = setTimeout(() => {
          setRenderSync(false);
        }, 400);
      }, 300);
    }
    return () => {
      clearTimeout(timeout1);
      clearTimeout(timeout2);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [isLoading]);

  if (!isVisibleByEnv) {
    return null;
  }

  const hoverBorderMap: Record<string, string> = {
    blue: 'hover:border-blue-500/70',
    green: 'hover:border-emerald-500/70',
    emerald: 'hover:border-emerald-500/70',
    red: 'hover:border-rose-500/70',
    rose: 'hover:border-rose-500/70',
    yellow: 'hover:border-amber-500/70',
    amber: 'hover:border-amber-500/70',
    purple: 'hover:border-purple-500/70',
    indigo: 'hover:border-indigo-500/70',
    cyan: 'hover:border-cyan-500/70',
    slate: 'hover:border-slate-400/70'
  };

  const effectiveStatus = isLoading ? 'running' : executionStatus?.status || 'idle';

  const statusBorderClass =
    effectiveStatus === 'running'
      ? 'border-indigo-500/80'
      : effectiveStatus === 'success'
      ? 'border-emerald-500/50'
      : effectiveStatus === 'error'
      ? 'border-rose-500/60'
      : hoverBorderMap[colorClass] || hoverBorderMap.blue;

  const metaParts: string[] = [];
  if (riskLevel === 'HIGH') {
    metaParts.push(isKo ? '주의 작업' : 'High Impact');
  } else if (riskLevel === 'MEDIUM') {
    metaParts.push(isKo ? '초기화 포함' : 'Resets Config');
  }
  if (safeModeReady) {
    metaParts.push(isKo ? '안전모드 지원' : 'Safe Mode');
  }
  if (badge) {
    metaParts.push(badge);
  }

  return (
    <div
      className={`relative group w-full theme-card border rounded-xl overflow-hidden transition-colors duration-150 flex items-stretch ${
        isBlockedByWinpe
          ? 'opacity-40 grayscale border-slate-700'
          : statusBorderClass
      }`}
    >
      {effectiveStatus === 'running' && (
        <div className="absolute inset-x-0 top-0 h-0.5 bg-indigo-500 animate-loading-bar opacity-75 z-20" />
      )}

      {/* Primary Action Trigger Button */}
      <button
        type="button"
        onClick={isLoading || isBlockedByWinpe ? undefined : onClick}
        disabled={isLoading || isBlockedByWinpe}
        data-tooltip-title={title}
        data-tooltip-desc={isBlockedByWinpe ? 'This feature is not supported in WinPE Environment.' : description}
        aria-busy={effectiveStatus === 'running'}
        className={`relative flex-1 min-w-0 flex items-start px-4 py-3 text-left gap-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
          isLoading ? 'cursor-wait' : isBlockedByWinpe ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <div
          className={`mt-0.5 p-2 rounded-lg theme-icon-bg shrink-0 flex items-center justify-center transition-transform duration-150 ${
            isLoading
              ? 'text-indigo-400 scale-105'
              : isLight
              ? 'text-slate-600 group-hover:text-indigo-600'
              : 'text-slate-400 group-hover:text-indigo-300'
          }`}
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
          ) : React.isValidElement(icon) ? (
            React.cloneElement(icon as React.ReactElement<any>, { className: 'w-4 h-4' })
          ) : (
            icon
          )}
        </div>

        <div className="flex flex-col flex-1 min-w-0 gap-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className={`text-[13.5px] sm:text-[14px] font-bold tracking-tight theme-card-title truncate ${isLoading ? 'text-indigo-400' : ''}`}>
              {title}
            </h4>
            {isLoading && progress !== undefined && progress > 0 && (
              <span className="text-[11px] font-mono tabular-nums shrink-0 text-indigo-400">
                {progress}%
              </span>
            )}
          </div>

          <p className="text-xs leading-relaxed theme-card-desc line-clamp-2">
            {description}
          </p>

          {/* Unboxed status + quiet metadata line */}
          {(effectiveStatus !== 'idle' || metaParts.length > 0) && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 text-[11px] tabular-nums">
              {effectiveStatus === 'running' && (
                <span className={`inline-flex items-center gap-1 font-semibold ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>{isKo ? '작업 실행 중...' : 'Executing...'}</span>
                </span>
              )}
              {effectiveStatus === 'success' && (
                <span className={`inline-flex items-center gap-1 font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    {isKo ? '완료' : 'Done'}
                    {executionStatus?.timestamp ? ` · ${executionStatus.timestamp}` : ''}
                  </span>
                </span>
              )}
              {effectiveStatus === 'error' && (
                <span className={`inline-flex items-center gap-1 font-semibold ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
                  <AlertTriangle className="w-3 h-3" />
                  <span>
                    {isKo ? '실패' : 'Error'}
                    {executionStatus?.timestamp ? ` · ${executionStatus.timestamp}` : ''}
                  </span>
                </span>
              )}
              {metaParts.length > 0 && (
                <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>
                  {effectiveStatus !== 'idle' ? '· ' : ''}
                  {metaParts.join(' · ')}
                </span>
              )}
            </div>
          )}
        </div>

        {renderSync && <SyncOverlay isVisible={isSyncing} message="Processing" progress={progress} />}
      </button>

      {/* Sibling Secondary Controls (No nested buttons) */}
      {(onToggleFavorite && helpKey) || (helpKey && onShowHelp) ? (
        <div
          className={`flex flex-col justify-center gap-1 px-2 py-2 border-l shrink-0 ${
            isLight ? 'border-slate-200/80 bg-slate-50/40' : 'border-white/5 bg-black/15'
          }`}
        >
          {helpKey && onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(helpKey)}
              aria-pressed={isFavorite}
              aria-label={
                isFavorite
                  ? (isKo ? `${title} 즐겨찾기 해제` : `Unpin ${title}`)
                  : (isKo ? `${title} 즐겨찾기 고정` : `Pin ${title}`)
              }
              title={isFavorite ? (isKo ? '즐겨찾기 해제' : 'Remove favorite') : (isKo ? '즐겨찾기 고정' : 'Pin to favorites')}
              className={`p-1.5 min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                isFavorite
                  ? 'text-amber-500 bg-amber-500/15'
                  : isLight
                  ? 'text-slate-400 hover:text-amber-600 hover:bg-slate-200/60'
                  : 'text-slate-500 hover:text-amber-400 hover:bg-white/10'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}
          {helpKey && onShowHelp && (
            <button
              type="button"
              onClick={() => onShowHelp(helpKey, title, description)}
              aria-label={isKo ? `${title} 기술 가이드 보기` : `Guide for ${title}`}
              title={isKo ? '기술 가이드 및 주의사항 보기' : 'Technical Guide'}
              className={`p-1.5 min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                isHelpMode
                  ? 'text-indigo-400 bg-indigo-500/20'
                  : isLight
                  ? 'text-slate-400 hover:text-indigo-700 hover:bg-slate-200/60'
                  : 'text-slate-500 hover:text-indigo-300 hover:bg-white/10'
              }`}
            >
              {isHelpMode ? <SYSTEM_ICONS.Question className="w-3.5 h-3.5" /> : <HelpCircle className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
};

export default ActionCard;
