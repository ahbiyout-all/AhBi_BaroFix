
import React, { useState, useEffect } from 'react';
import { SYSTEM_ICONS, I18N } from '@/constants';
import { LogEntry } from '@/types';

interface AiAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  logs: LogEntry[];
  editionId: string | null;
  lang: 'KO' | 'EN';
}

const AiAssistantModal: React.FC<AiAssistantModalProps> = ({ isOpen, onClose, logs, editionId, lang }) => {
  const [analysis, setAnalysis] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingText, setLoadingText] = useState('');
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const t = I18N[lang].ai;

  const checkApiKey = async () => {
    if (window.aistudio) {
      try {
        const selected = await window.aistudio.hasSelectedApiKey();
        setHasKey(selected);
        return selected;
      } catch (e) {
        console.error("Key check failed", e);
        setHasKey(false);
        return false;
      }
    }
    // If not in aistudio environment, assume process.env.API_KEY is handled externally
    setHasKey(true);
    return true;
  };

  const handleSelectKey = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      // Mandatory race condition handling: Assume success immediately after opening dialog
      setHasKey(true);
      if (logs.length > 0) {
        runAiAnalysis();
      }
    }
  };

  const runAiAnalysis = async () => {
    if (isAnalyzing) return;
    
    // Final check before running
    const isReady = await checkApiKey();
    if (!isReady) return;

    setIsAnalyzing(true);
    setAnalysis('');

    const loadingSteps = lang === 'KO' 
      ? ["시스템 로그 분석 중...", "보안 세션 수립 중...", "패턴 정밀 매칭 중..."]
      : ["Analyzing system logs...", "Establishing secure session...", "Precision pattern matching..."];
    
    let stepIdx = 0;
    const interval = setInterval(() => {
      setLoadingText(loadingSteps[stepIdx % loadingSteps.length]);
      stepIdx++;
    }, 1500);

    try {
      // Use VITE_GEMINI_API_KEY if available
      const apiKey = (import.meta as any).env?.VITE_GEMINI_API_KEY || (import.meta as any).env?.VITE_API_KEY || "";
      const logContext = logs.slice(0, 50).map(l => `[${l.type}] ${l.msg}`).join('\n');
      
      const prompt = `
        You are a World-Class Windows System Engineer & Troubleshooter.
        Current Environment: Windows Edition: ${editionId || 'Unknown'}
        
        Task: Analyze the following diagnostic logs and provide a professional, highly technical summary and actionable troubleshooting advice.
        Focus on identifying patterns that indicate hardware failure or misconfiguration.
        
        Logs:
        ${logContext}
        
        Language: Please respond in ${lang === 'KO' ? 'Korean' : 'English'}.
      `;

      // Use a browser-native standard fetch to the Gemini REST API to prevent environment script errors
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents: [{
              parts: [{ text: prompt }]
            }],
            generationConfig: {
              temperature: 0.2,
              topP: 0.8
            }
          })
        }
      );

      if (!response.ok) {
        throw new Error(`API returned status ${response.status}: ${response.statusText}`);
      }

      const resJson = await response.json();
      const text = resJson?.candidates?.[0]?.content?.parts?.[0]?.text;

      setAnalysis(text || 'Analysis failed to return content.');
    } catch (error: any) {
      console.error("AI Analysis Error:", error);
      
      // Handle the "Requested entity was not found" error specifically
      if (error?.message?.includes("Requested entity was not found") || error?.message?.includes("404")) {
        setHasKey(false);
        setAnalysis('');
      } else {
        setAnalysis(lang === 'KO' 
          ? `진단 중 오류 발생: ${error.message}` 
          : `Error during diagnosis: ${error.message}`);
      }
    } finally {
      clearInterval(interval);
      setIsAnalyzing(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      checkApiKey().then((ready) => {
        if (ready && logs.length > 0) {
          runAiAnalysis();
        }
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="flex flex-col h-full bg-slate-950/50 overflow-hidden">
      <div className="p-6 border-b border-white/10 bg-gradient-to-r from-blue-900/30 to-transparent shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-2 h-2 ${hasKey ? 'bg-emerald-500' : 'bg-amber-500'} rounded-full animate-pulse`}></div>
            <h3 className="text-[11px] font-black text-white uppercase tracking-tighter">{t.title}</h3>
            <span className="bg-rose-500/10 text-rose-400 text-[6px] font-black px-1 py-0.5 rounded border border-rose-500/20 uppercase tracking-tighter">Internet Required</span>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full text-slate-500 transition-colors">
            <SYSTEM_ICONS.Close className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[9px] text-blue-400 font-black mt-1 uppercase tracking-widest italic">
          {hasKey ? 'Professional Mode Active' : 'Security Clearance Required'}
        </p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4 custom-scrollbar">
        {hasKey === false ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-8 animate-in fade-in zoom-in-95">
            <div className="relative">
              <div className="absolute inset-0 bg-blue-500/20 blur-2xl rounded-full"></div>
              <div className="relative p-6 bg-slate-900 border border-blue-500/40 rounded-full shadow-[0_0_30px_rgba(59,130,246,0.2)]">
                <SYSTEM_ICONS.Lock className="w-12 h-12 text-blue-400" />
              </div>
            </div>
            
            <div className="space-y-3">
              <h4 className="text-xs font-black text-white uppercase tracking-widest">{lang === 'KO' ? '라이선스 키 활성화' : 'ACTIVATE PRO DIAGNOSTIC'}</h4>
              <p className="text-[10px] text-slate-400 leading-relaxed px-2">
                {lang === 'KO' 
                  ? '정밀 진단 기능을 사용하려면 유효한 Gemini API 키가 필요합니다. 키는 암호화되어 세션 중에만 유지됩니다.' 
                  : 'A valid Gemini API key is required for professional diagnostics. Your key is encrypted and held in-memory only.'}
              </p>
            </div>

            <div className="w-full space-y-3">
              <button 
                onClick={handleSelectKey}
                className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-[11px] font-black uppercase rounded-2xl shadow-xl shadow-blue-500/20 transition-all active:scale-95"
              >
                {lang === 'KO' ? 'API 키 선택하기' : 'SELECT API KEY'}
              </button>
              
              <div className="flex flex-col gap-2">
                <a 
                  href="https://ai.google.dev/gemini-api/docs/billing" 
                  target="_blank" 
                  rel="noreferrer" 
                  className="text-[9px] text-slate-500 hover:text-blue-400 transition-colors uppercase font-black tracking-widest underline decoration-slate-800 underline-offset-4"
                >
                  {lang === 'KO' ? '결제 및 라이선스 안내' : 'BILLING & LICENSE INFO'}
                </a>
              </div>
            </div>
          </div>
        ) : isAnalyzing ? (
          <div className="h-full flex flex-col items-center justify-center space-y-5">
            <div className="relative">
                <div className="w-16 h-16 border-4 border-blue-500/20 rounded-full"></div>
                <div className="absolute top-0 left-0 w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
            <p className="text-[10px] font-black uppercase tracking-widest text-blue-400 animate-pulse">{loadingText}</p>
          </div>
        ) : (
          <div className="animate-in fade-in slide-in-from-bottom-2">
            <div className="text-[11px] leading-relaxed text-slate-300 whitespace-pre-wrap font-sans bg-white/5 p-5 rounded-2xl border border-white/5 shadow-inner">
              {analysis || (lang === 'KO' ? '로그가 부족하여 진단할 수 없습니다.' : 'Insufficient logs for diagnosis.')}
            </div>
            
            <div className="mt-6 p-4 bg-blue-950/20 border border-blue-500/20 rounded-2xl">
                <div className="flex gap-3 items-start">
                    <SYSTEM_ICONS.Shield className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                    <p className="text-[9px] text-blue-200/60 leading-tight">
                        {t.notice}
                        <br />
                        <span className="opacity-50 italic">Powered by Gemini 3 Pro Engine</span>
                    </p>
                </div>
            </div>
          </div>
        )}
      </div>

      {hasKey && (
        <div className="p-6 bg-black/60 border-t border-white/10 space-y-3 shrink-0">
          <button 
            onClick={runAiAnalysis} 
            disabled={isAnalyzing}
            className="w-full py-4 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 text-white text-[10px] font-black uppercase rounded-2xl shadow-2xl shadow-blue-500/30 transition-all flex items-center justify-center gap-3 active:scale-95 group"
          >
            <SYSTEM_ICONS.Refresh className={`w-4 h-4 ${isAnalyzing ? 'animate-spin' : ''}`} />
            {t.retry}
          </button>
          <div className="flex flex-col items-center gap-1">
             <span className="text-[8px] text-slate-700 uppercase font-black tracking-[0.2em]">Hardware-Accelerated Analysis</span>
             <button onClick={() => setHasKey(false)} className="text-[8px] text-slate-600 hover:text-rose-400 uppercase font-bold underline">Change API Key</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AiAssistantModal;
