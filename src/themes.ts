import { ThemeId, ThemeConfig } from './types';

export const THEMES: Record<ThemeId, ThemeConfig> = {
  black: { 
    name: 'Deep Black', 
    primary: 'bg-zinc-900', 
    accent: 'zinc-400', 
    bgFrom: 'bg-black', 
    bgTo: 'bg-zinc-950', 
    text: 'text-zinc-400',
    card: 'bg-zinc-900/40',
    border: 'border-zinc-800/50',
    terminal: 'bg-black/90'
  },
  grey: {
    name: 'Cool Grey',
    primary: 'bg-slate-800',
    accent: 'slate-300',
    bgFrom: 'bg-slate-900',
    bgTo: 'bg-slate-950',
    text: 'text-slate-300',
    card: 'bg-slate-800/40',
    border: 'border-slate-800/50',
    terminal: 'bg-slate-950/90'
  },
  beige: {
    name: 'Warm Beige',
    primary: 'bg-amber-100',
    accent: 'amber-700',
    bgFrom: 'bg-[#faf8f5]',
    bgTo: 'bg-[#eee9dc]',
    text: 'text-[#5d5645]',
    card: 'bg-[#ffffff]/80',
    border: 'border-[#dfd8be]/70',
    terminal: 'bg-[#322d21]/95',
    isLight: true
  },
  emerald: {
    name: 'Emerald Forest',
    primary: 'bg-emerald-600',
    accent: 'emerald-400',
    bgFrom: 'bg-emerald-950',
    bgTo: 'bg-slate-950',
    text: 'text-emerald-300',
    card: 'bg-emerald-900/20',
    border: 'border-emerald-800/30',
    terminal: 'bg-emerald-950/95'
  },
  nebula: {
    name: 'Cosmic Nebula',
    primary: 'bg-indigo-600',
    accent: 'violet-400',
    bgFrom: 'bg-slate-950',
    bgTo: 'bg-indigo-950',
    text: 'text-indigo-200',
    card: 'bg-indigo-900/25',
    border: 'border-indigo-800/30',
    terminal: 'bg-indigo-950/90'
  },
  cyberpunk: {
    name: 'Cyber Crimson',
    primary: 'bg-rose-600',
    accent: 'rose-400',
    bgFrom: 'bg-zinc-950',
    bgTo: 'bg-stone-950',
    text: 'text-zinc-200',
    card: 'bg-rose-950/15',
    border: 'border-rose-900/30',
    terminal: 'bg-zinc-950/90'
  },
  ocean: {
    name: 'Deep Ocean',
    primary: 'bg-cyan-600',
    accent: 'cyan-400',
    bgFrom: 'bg-sky-950',
    bgTo: 'bg-slate-950',
    text: 'text-cyan-200',
    card: 'bg-cyan-900/20',
    border: 'border-cyan-800/30',
    terminal: 'bg-cyan-950/95'
  },
  amber: {
    name: 'Sunset Amber',
    primary: 'bg-amber-600',
    accent: 'amber-400',
    bgFrom: 'bg-stone-900',
    bgTo: 'bg-stone-950',
    text: 'text-amber-200',
    card: 'bg-amber-900/10',
    border: 'border-amber-900/20',
    terminal: 'bg-stone-950/90'
  },
  frost: {
    name: 'Nordic Frost',
    primary: 'bg-sky-500',
    accent: 'sky-600',
    bgFrom: 'bg-[#f0f4f8]',
    bgTo: 'bg-[#e1e8f0]',
    text: 'text-slate-700',
    card: 'bg-white/80',
    border: 'border-sky-200/50',
    terminal: 'bg-[#1e293b]/95',
    isLight: true
  },
  sakura: {
    name: 'Cherry Blossom',
    primary: 'bg-rose-400',
    accent: 'rose-600',
    bgFrom: 'bg-[#fff5f5]',
    bgTo: 'bg-[#ffe3e3]',
    text: 'text-rose-800',
    card: 'bg-white/85',
    border: 'border-rose-200/50',
    terminal: 'bg-[#341a1a]/95',
    isLight: true
  },
  steel: {
    name: 'Monochrome Steel',
    primary: 'bg-zinc-700',
    accent: 'zinc-300',
    bgFrom: 'bg-zinc-900',
    bgTo: 'bg-zinc-950',
    text: 'text-zinc-300',
    card: 'bg-zinc-800/30',
    border: 'border-zinc-700/40',
    terminal: 'bg-zinc-950/95'
  },
  bamboo: {
    name: 'Solarized Bamboo',
    primary: 'bg-emerald-500',
    accent: 'emerald-700',
    bgFrom: 'bg-[#fcfdfa]',
    bgTo: 'bg-[#f4f7f0]',
    text: 'text-[#2f4f2f]',
    card: 'bg-white/85',
    border: 'border-emerald-100/60',
    terminal: 'bg-[#1e2c1e]/95',
    isLight: true
  },
  velvet: {
    name: 'Royal Velvet',
    primary: 'bg-fuchsia-600',
    accent: 'fuchsia-400',
    bgFrom: 'bg-slate-950',
    bgTo: 'bg-fuchsia-950',
    text: 'text-fuchsia-100',
    card: 'bg-fuchsia-900/20',
    border: 'border-fuchsia-800/30',
    terminal: 'bg-fuchsia-950/95'
  }
};
