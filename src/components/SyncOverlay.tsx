
import React from 'react';

interface SyncOverlayProps {
  isVisible: boolean;
  message?: string;
  progress?: number;
}

const SyncOverlay: React.FC<SyncOverlayProps> = ({ isVisible, message = 'Processing', progress }) => {
  const hasProgress = progress !== undefined && progress >= 0;

  return (
    <div className={`absolute inset-0 bg-slate-900/80 backdrop-blur-[4px] rounded-xl flex items-center justify-center z-30 overflow-hidden transition-opacity duration-500 ease-in-out ${isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
      {/* Global Shimmer Effect */}
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full animate-shimmer pointer-events-none" />
      
      <div className="flex flex-col items-center gap-4 relative z-10 w-full px-8">
        <div className="relative">
          {/* Outer Ring */}
          <div className="w-12 h-12 border-2 border-indigo-500/20 rounded-full"></div>
          {/* Inner Spinning Ring */}
          <div className="absolute top-0 left-0 w-12 h-12 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          {/* Center Point or Progress Text */}
          {hasProgress ? (
             <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] font-mono font-black text-indigo-400">
                {progress}%
             </div>
          ) : (
             <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 bg-indigo-400 rounded-full animate-pulse-fast"></div>
          )}
        </div>
        
        <div className="flex flex-col items-center w-full">
            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-white animate-pulse-fast">{message}</span>
            
            {hasProgress ? (
              <div className="w-full max-w-[120px] h-1 bg-white/10 rounded-full mt-3 overflow-hidden border border-white/5">
                <div 
                  className="h-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.6)] transition-all duration-500 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
            ) : (
              <div className="flex gap-1 mt-2">
                  <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                  <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                  <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce"></div>
              </div>
            )}
        </div>
      </div>
    </div>
  );
};

export default SyncOverlay;
