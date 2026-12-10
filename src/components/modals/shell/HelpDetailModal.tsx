
import React from 'react';
import { SYSTEM_ICONS } from '@/constants';
import { HELP_DATA, HELP_DATA_EN } from '@/constants/helpData';

interface HelpDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  helpKey: string | null;
  lang: 'KO' | 'EN';
  overrideTitle?: string;
  overrideDesc?: string;
}

const HelpDetailModal: React.FC<HelpDetailModalProps> = ({ isOpen, onClose, helpKey, lang, overrideTitle, overrideDesc }) => {
  if (!isOpen || !helpKey) return null;

  const helpData = lang === 'KO' ? HELP_DATA : (HELP_DATA_EN || HELP_DATA);
  const rawItem = helpData[helpKey] || HELP_DATA[helpKey];

  const item = rawItem || {
    title: overrideTitle || helpKey,
    description: overrideDesc || (lang === 'KO' ? '시스템 제어 및 최적화 항목 도움말입니다.' : 'System control and optimization topic guidance.'),
    technicalDetail: lang === 'KO' ? 'Windows API 및 시스템 서비스 제어 가이드라인입니다.' : 'Windows API & System Service execution guidelines.',
    riskLevel: 'LOW' as const,
    category: 'GENERAL'
  };

  const titleToDisplay = overrideTitle || item.title;
  const descToDisplay = overrideDesc || item.description;

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'HIGH': return 'text-rose-400 bg-rose-400/10 border-rose-400/20';
      case 'MEDIUM': return 'text-amber-400 bg-amber-400/10 border-amber-400/20';
      case 'LOW': return 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20';
      default: return 'text-slate-400 bg-slate-400/10 border-slate-400/20';
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 overflow-hidden">
        <div className="p-6 border-b border-white/10 flex justify-between items-center bg-black/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-xl">
              <SYSTEM_ICONS.Question className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-black uppercase tracking-widest text-white">{titleToDisplay}</h3>
              <span className={`text-[8px] font-black px-2 py-0.5 rounded-full border uppercase tracking-tighter ${getRiskColor(item.riskLevel)}`}>
                {item.riskLevel} Risk
              </span>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full text-slate-500 transition-colors">
            <SYSTEM_ICONS.Close className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-8 space-y-6 overflow-y-auto flex-1 min-h-0 custom-scrollbar">
          <div className="space-y-2">
            <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Description</h4>
            <p className="text-sm text-slate-200 leading-relaxed">{descToDisplay}</p>
          </div>

          <div className="p-5 bg-black/40 rounded-2xl border border-white/5 space-y-3">
            <div className="flex items-center gap-2">
              <SYSTEM_ICONS.Bolt className="w-4 h-4 text-blue-400" />
              <h4 className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Technical Detail</h4>
            </div>
            <p className="text-[12px] text-slate-300 leading-relaxed font-mono">
              {item.technicalDetail}
            </p>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-slate-500 italic">
            <SYSTEM_ICONS.Shield className="w-3 h-3" />
            <span>{lang === 'KO' ? '이 정보는 시스템 최적화를 위한 가이드라인입니다.' : 'This info is a guideline for system optimization.'}</span>
          </div>
        </div>

        <div className="p-6 bg-black/20 border-t border-white/5 flex justify-end shrink-0">
          <button 
            onClick={onClose}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-[11px] font-black uppercase tracking-widest transition-all shadow-lg shadow-blue-600/20"
          >
            Close
          </button>
        </div>
    </div>
  );
};

export default HelpDetailModal;
