import React from 'react';
import { SYSTEM_ICONS } from '@/constants';

interface RebootToastProps {
  t: any;
  runSystemAction: (action: string, payload?: any, description?: string, silence?: boolean, isHighRisk?: boolean) => Promise<{ success: boolean; output?: string; error?: string }>;
  setShowRebootToast: (show: boolean) => void;
}

const RebootToast: React.FC<RebootToastProps> = ({ t, runSystemAction, setShowRebootToast }) => {
  return (
    <div className="absolute top-0 left-0 right-0 z-[110] animate-in slide-in-from-top duration-300">
      <div className="bg-amber-600 px-6 py-3 flex items-center justify-between shadow-2xl">
        <div className="flex items-center gap-3">
          <SYSTEM_ICONS.Warning className="w-5 h-5 text-white animate-bounce" />
          <span className="text-sm font-black text-white">{t.rebootRequired}</span>
        </div>
        <div className="flex gap-4">
          <button onClick={() => runSystemAction('system-reboot', null, "SYSTEM_REBOOT")} className="px-4 py-1 bg-white text-amber-600 font-black rounded-lg hover:bg-amber-50">{t.rebootNow}</button>
          <button onClick={() => setShowRebootToast(false)} className="px-4 py-1 border border-white/40 text-white font-black rounded-lg">{t.later}</button>
        </div>
      </div>
    </div>
  );
};

export default RebootToast;
