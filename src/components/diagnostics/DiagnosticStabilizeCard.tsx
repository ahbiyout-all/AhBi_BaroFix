import React from 'react';
import { Clock, Play } from 'lucide-react';

export interface StabilizeWaitState {
  remainingSec: number;
  totalSec: number;
  uptimeSec: number | null;
  trustedInstallerRunning: boolean;
  hasRemainingFixes: boolean;
}

interface DiagnosticStabilizeCardProps {
  stabilizeWait: StabilizeWaitState;
  isLight: boolean;
  isKo: boolean;
  mutedText: string;
  onSkipWait: () => void;
}

export const DiagnosticStabilizeCard: React.FC<DiagnosticStabilizeCardProps> = ({
  stabilizeWait,
  isLight,
  isKo,
  mutedText,
  onSkipWait
}) => {
  const pct = Math.max(
    6,
    Math.min(
      100,
      Math.round(((stabilizeWait.totalSec - stabilizeWait.remainingSec) / Math.max(1, stabilizeWait.totalSec)) * 100)
    )
  );

  return (
    <div
      role="status"
      aria-live="polite"
      className={`p-4 rounded-xl border space-y-3 ${
        isLight ? 'bg-amber-50/75 border-amber-300 text-slate-900' : 'bg-amber-950/25 border-amber-500/35 text-slate-100'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Clock className={`w-4 h-4 mt-0.5 shrink-0 animate-pulse ${isLight ? 'text-amber-700' : 'text-amber-300'}`} />
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-bold">
              {isKo ? 'Windows 서비스·로그 안정화 대기 중' : 'Waiting for Windows Boot Stabilization'}
            </div>
            <p className={`text-[11px] leading-relaxed ${mutedText}`}>
              {isKo
                ? '재부팅 직후 지연 시작 서비스·이벤트 로그·시스템 기록이 정상 반영될 때까지 잠시 대기한 뒤 후속 작업을 시작합니다.'
                : 'Allowing delayed services, event logs, and installers to flush after reboot before continuing.'}
            </p>
            <div className={`text-[11px] font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 ${mutedText}`}>
              {stabilizeWait.uptimeSec !== null && (
                <span>
                  {isKo ? `부팅 경과 ${stabilizeWait.uptimeSec}초` : `Boot uptime ${stabilizeWait.uptimeSec}s`}
                </span>
              )}
              {stabilizeWait.uptimeSec !== null && stabilizeWait.trustedInstallerRunning && (
                <span aria-hidden="true">·</span>
              )}
              {stabilizeWait.trustedInstallerRunning && (
                <span className={isLight ? 'text-amber-800 font-semibold' : 'text-amber-300 font-semibold'}>
                  {isKo ? 'TrustedInstaller 활성' : 'TrustedInstaller active'}
                </span>
              )}
              {(stabilizeWait.uptimeSec !== null || stabilizeWait.trustedInstallerRunning) && (
                <span aria-hidden="true">·</span>
              )}
              <span>
                {stabilizeWait.hasRemainingFixes
                  ? (isKo ? '다음: 잔여 복구 및 재검증' : 'Next: Queued fixes & verification')
                  : (isKo ? '다음: 해결 여부 자동 재검증' : 'Next: Verification rescan')}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className={`text-sm font-mono tabular-nums font-bold ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
            {isKo ? `${stabilizeWait.remainingSec}초 남음` : `${stabilizeWait.remainingSec}s left`}
          </span>
          <button
            type="button"
            onClick={onSkipWait}
            className={`px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              isLight
                ? 'bg-white border-amber-400 text-amber-900 hover:bg-amber-100'
                : 'bg-amber-500/20 border-amber-400/50 text-amber-100 hover:bg-amber-500/35'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>
              {stabilizeWait.hasRemainingFixes
                ? (isKo ? '대기 건너뛰고 바로 시작' : 'Skip Wait & Start')
                : (isKo ? '바로 재검증 시작' : 'Start Verification Now')}
            </span>
          </button>
        </div>
      </div>

      <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-amber-200/70' : 'bg-white/10'}`}>
        <div
          className="h-full bg-amber-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
