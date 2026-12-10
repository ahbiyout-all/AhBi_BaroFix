import React, { useEffect, useState } from 'react';
import { I18N, SYSTEM_ICONS } from '@/constants';
import { Language } from '@/types';

interface LicenseAgreementModalProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
}

const LicenseAgreementModal: React.FC<LicenseAgreementModalProps> = ({ isOpen, lang, onClose }) => {
  const [countdown, setCountdown] = useState(5);
  const [isTimerActive, setIsTimerActive] = useState(true);
  const t = I18N[lang]?.installation || I18N.KO.installation;

  useEffect(() => {
    if (!isOpen || !isTimerActive) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, isTimerActive]);

  useEffect(() => {
    if (countdown === 0 && isOpen && isTimerActive) {
      onClose();
    }
  }, [countdown, isOpen, onClose, isTimerActive]);

  if (!isOpen) return null;

  const handleStopTimer = () => {
    setIsTimerActive(false);
  };

  return (
    <div 
      className="flex flex-col h-full bg-slate-900 text-slate-100 cursor-pointer select-none overflow-hidden" 
      onClick={handleStopTimer}
    >
      {/* Header */}
      <div className="p-6 border-b border-white/5 bg-gradient-to-br from-blue-600/20 to-transparent shrink-0">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-blue-600 rounded-xl shadow-lg shadow-blue-500/20">
            <SYSTEM_ICONS.Shield className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-base font-black uppercase tracking-tight text-white">
              {t.eulaTitle}
            </h1>
            <p className="text-[10px] text-slate-400 mt-0.5 font-medium uppercase tracking-wider opacity-70">
              User License & Terms of Service
            </p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-6 space-y-4 flex-1 min-h-0 overflow-y-auto">
        <p className="text-xs text-slate-300 leading-relaxed font-medium">
          {t.eulaDesc}
        </p>

        <div className="bg-black/40 border border-white/10 rounded-xl p-4 max-h-60 overflow-y-auto custom-scrollbar">
          <pre className="text-[11px] text-slate-300 font-sans whitespace-pre-wrap leading-relaxed">
            {t.eulaContent}
          </pre>
        </div>
      </div>

      {/* Footer */}
      <div className="p-6 bg-black/40 border-t border-white/5 flex flex-col sm:flex-row justify-between items-center gap-4 shrink-0" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          {isTimerActive ? (
            <>
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                {lang === 'KO' ? `${countdown}초 후 자동 닫힘` : `Auto-closing in ${countdown}s`}
              </span>
            </>
          ) : (
            <>
              <div className="w-2 h-2 bg-amber-500 rounded-full" />
              <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest">
                {lang === 'KO' ? `자동 닫힘 일시정지됨` : `Auto-close paused`}
              </span>
            </>
          )}
        </div>

        <button
          onClick={onClose}
          className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-widest rounded-lg transition-all shadow-lg shadow-blue-500/20 active:scale-95 flex items-center justify-center gap-2 font-bold"
        >
          {isTimerActive 
            ? (lang === 'KO' ? `동의 및 닫기 (${countdown}초)` : `Agree & Close (${countdown}s)`)
            : (lang === 'KO' ? `동의 및 닫기` : `Agree & Close`)}
        </button>
      </div>
    </div>
  );
};

export default LicenseAgreementModal;
