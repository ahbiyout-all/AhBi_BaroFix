import React from 'react';
import { Loader2 } from 'lucide-react';

interface LazyFallbackProps {
  message?: string;
  className?: string;
  isModal?: boolean;
}

const LazyFallback: React.FC<LazyFallbackProps> = ({ 
  message = "모듈 로딩 중... / Loading Module...", 
  className = "", 
  isModal = false 
}) => {
  return (
    <div className={`flex flex-col items-center justify-center p-8 text-center animate-in fade-in duration-300 ${isModal ? 'min-h-[220px]' : 'min-h-[350px] w-full'} ${className}`}>
      <div className="relative mb-4 flex items-center justify-center">
        <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shadow-lg shadow-indigo-500/10">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
        <span className="absolute -top-1 -right-1 flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-indigo-500"></span>
        </span>
      </div>
      <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
        {message}
      </span>
      <span className="text-[10px] font-mono text-slate-500 mt-1 uppercase tracking-widest">
        RAM OPTIMIZED CHUNK LOADER
      </span>
    </div>
  );
};

export default LazyFallback;
