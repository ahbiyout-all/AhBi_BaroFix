import React from 'react';

export const AHBIYOUT_LOGO = ({ className = "h-8", isGrayscale = false }: { className?: string, isGrayscale?: boolean }) => (
  <div className={`flex items-center gap-2 ${className} ${isGrayscale ? 'grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-all cursor-pointer' : ''}`}>
    <svg viewBox="0 0 100 100" className="h-full w-auto drop-shadow-md" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="45" stroke="currentColor" strokeWidth="2" className={isGrayscale ? "text-slate-400" : "text-blue-500"} />
      <path d="M30 50L45 65L70 35" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" className={isGrayscale ? "text-slate-300" : "text-blue-400"} />
      <circle cx="50" cy="50" r="10" fill="currentColor" className={isGrayscale ? "text-slate-500" : "text-blue-600"} />
      <path d="M50 10V20M50 80V90M10 50H20H80 50H90" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={isGrayscale ? "text-slate-500" : "text-blue-300"} />
    </svg>
    <span className={`font-black tracking-tighter text-lg italic ${isGrayscale ? 'text-slate-400' : 'text-white'}`}>
      CIS<span className={isGrayscale ? 'text-slate-500' : 'text-blue-500'}>NET</span>
    </span>
  </div>
);
