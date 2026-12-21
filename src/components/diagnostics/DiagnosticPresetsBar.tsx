import React from 'react';
import { Clock, Microscope, ShieldAlert, Zap } from 'lucide-react';
import {
  ALL_SCAN_DOMAIN_IDS,
  ScanDepth,
  ScanDomainId,
  ScanDurationEstimate
} from '@/services/windowsAutoScanner';

interface DiagnosticPresetsBarProps {
  isLight: boolean;
  isKo: boolean;
  mutedText: string;
  isBusy: boolean;
  isExecuting: boolean;
  selectedDomainsCount: number;
  scanDepth: ScanDepth;
  durationEstimate: ScanDurationEstimate;
  onLaunchPreset: (params: {
    depth: ScanDepth;
    domains: ScanDomainId[];
    profileId: string;
  }) => void;
}

export const DiagnosticPresetsBar: React.FC<DiagnosticPresetsBarProps> = ({
  isLight,
  isKo,
  mutedText,
  isBusy,
  isExecuting,
  selectedDomainsCount,
  scanDepth,
  durationEstimate,
  onLaunchPreset
}) => {
  return (
    <div
      className={`flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pb-3 border-b ${
        isLight ? 'border-slate-200' : 'border-white/10'
      }`}
    >
      <div className="flex items-center gap-2 text-xs font-mono tabular-nums min-w-0 flex-1">
        <Clock className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
        {selectedDomainsCount === 0 ? (
          <span className={mutedText}>
            {isKo
              ? '점검할 영역을 1개 이상 선택하거나 아래 원클릭 프리셋으로 즉시 시작하세요.'
              : 'Select at least 1 domain or use an instant launch preset.'}
          </span>
        ) : (
          <span className={isLight ? 'text-slate-700' : 'text-slate-200'}>
            {isKo
              ? `예상 소요: 약 ${
                  durationEstimate.minSec === durationEstimate.maxSec
                    ? `${durationEstimate.minSec}초`
                    : `${durationEstimate.minSec}~${durationEstimate.maxSec}초`
                } · ${durationEstimate.probeCount}항목 (${selectedDomainsCount}개 영역 · ${
                  scanDepth === 'deep' ? '심층' : '빠름'
                })`
              : `Est. Duration: ~${
                  durationEstimate.minSec === durationEstimate.maxSec
                    ? `${durationEstimate.minSec}s`
                    : `${durationEstimate.minSec}–${durationEstimate.maxSec}s`
                } · ${durationEstimate.probeCount} probes (${selectedDomainsCount} areas · ${scanDepth})`}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 xl:justify-end">
        <span className={`text-[11px] font-semibold mr-0.5 ${mutedText}`}>
          {isKo ? '원클릭 즉시 시작:' : 'Instant Launch:'}
        </span>
        <button
          type="button"
          disabled={isBusy || isExecuting}
          onClick={() =>
            onLaunchPreset({
              depth: 'quick',
              domains: [...ALL_SCAN_DOMAIN_IDS],
              profileId: 'preset-quick-triage'
            })
          }
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isLight
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
              : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200 hover:bg-emerald-500/25'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>{isKo ? '지금 빠른 점검 시작' : 'Quick Scan Now'}</span>
        </button>
        <button
          type="button"
          disabled={isBusy || isExecuting}
          onClick={() =>
            onLaunchPreset({
              depth: 'deep',
              domains: [...ALL_SCAN_DOMAIN_IDS],
              profileId: 'preset-full-deep'
            })
          }
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isLight
              ? 'bg-indigo-50 border-indigo-300 text-indigo-900 hover:bg-indigo-100'
              : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-200 hover:bg-indigo-500/25'
          }`}
        >
          <Microscope className="w-3.5 h-3.5" />
          <span>{isKo ? '전체 심층 정밀 시작' : 'Full Deep Audit Now'}</span>
        </button>
        <button
          type="button"
          disabled={isBusy || isExecuting}
          onClick={() =>
            onLaunchPreset({
              depth: 'deep',
              domains: ['bsod_driver'],
              profileId: 'preset-bsod-code'
            })
          }
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isLight
              ? 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100'
              : 'bg-rose-500/15 border-rose-500/35 text-rose-200 hover:bg-rose-500/25'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>{isKo ? '블루스크린 코드 점검' : 'BSOD Code Check'}</span>
        </button>
        <button
          type="button"
          disabled={isBusy || isExecuting}
          onClick={() =>
            onLaunchPreset({
              depth: 'deep',
              domains: ['update_store', 'bsod_driver', 'apps_runtime', 'integrity_disk'],
              profileId: 'custom'
            })
          }
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isLight
              ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
              : 'bg-amber-500/15 border-amber-500/35 text-amber-200 hover:bg-amber-500/25'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>{isKo ? '블루스크린·업데이트·부팅 긴급' : 'BSOD, Update & Boot Now'}</span>
        </button>
      </div>
    </div>
  );
};
