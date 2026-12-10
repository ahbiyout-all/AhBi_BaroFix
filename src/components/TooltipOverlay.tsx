
import React from 'react';
import { useAppStore } from '@/store/useAppStore';

interface TooltipOverlayProps {
  title: string;
  description: string;
  x: number;
  y: number;
}

const TooltipOverlay: React.FC<TooltipOverlayProps> = ({ title, description, x, y }) => {
  const { tooltipScale } = useAppStore();
  const scale = (tooltipScale || 100) / 100;

  const width = Math.min(460, typeof window !== 'undefined' ? window.innerWidth - 32 : 460);

  // Offset from cursor
  const offsetX = 16;
  const offsetY = 16;

  let left = x + offsetX;
  let top = y + offsetY;

  const isBottomHalf = typeof window !== 'undefined' && y > window.innerHeight * 0.65;
  const isRightHalf = typeof window !== 'undefined' && x > window.innerWidth * 0.65;

  if (isBottomHalf) {
    top = y - 12;
  } else {
    top = y + offsetY;
  }

  if (isRightHalf) {
    left = x - width - 12;
  } else {
    left = x + offsetX;
  }

  // Viewport safety clamp
  if (typeof window !== 'undefined') {
    if (left < 12) left = 12;
    if (left + width > window.innerWidth - 12) {
      left = window.innerWidth - width - 12;
    }
  }

  const originY = isBottomHalf ? 'bottom' : 'top';
  const originX = isRightHalf ? 'right' : 'left';
  const transformOrigin = `${originX} ${originY}`;

  return (
    <div 
      className="fixed z-[99999] pointer-events-none bg-slate-950/95 border border-indigo-500/40 rounded-2xl p-4 shadow-[0_12px_40px_rgba(0,0,0,0.85)] shadow-indigo-950/40 backdrop-blur-2xl flex flex-col gap-2 transition-all duration-150 ease-out animate-in fade-in"
      style={{ 
        top, 
        left, 
        width: `${width}px`,
        transform: `${isBottomHalf ? 'translateY(-100%) ' : ''}scale(${scale})`,
        transformOrigin
      }}
    >
      {/* Header Tag */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
          </span>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-300">
            기능 설명 / Technical Guide
          </span>
        </div>
        <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-tighter">
          AhBi_BaroFix Hover HUD
        </span>
      </div>

      {/* Content */}
      <div className="flex-1 space-y-1 pt-0.5">
        {title && (
          <h4 className="text-[13px] font-black text-white tracking-tight uppercase leading-snug">
            {title}
          </h4>
        )}
        {description && (
          <p className="text-[11.5px] text-slate-300 font-medium leading-relaxed break-keep">
            {description}
          </p>
        )}
      </div>

      {/* Footer Indicator */}
      <div className="pt-1.5 border-t border-white/5 flex items-center justify-between text-[9px] text-slate-500 font-bold">
        <span>마우스 호버 가이드</span>
        <span className="text-indigo-400/60 font-mono">INSIGHT VIEW</span>
      </div>
    </div>
  );
};

export default TooltipOverlay;

