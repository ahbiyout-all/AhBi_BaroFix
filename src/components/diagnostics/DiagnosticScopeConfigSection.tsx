import React from 'react';
import { BookmarkPlus, ChevronDown, Clock, X, Zap } from 'lucide-react';
import {
  SCAN_DOMAINS_META,
  ScanDepth,
  ScanDomainId,
  estimateHeavyCheckTimeImpact,
  getDomainProbeSpecs,
  getRuntimeScanContext
} from '@/services/windowsAutoScanner';
import type { ScanProfile } from '@/services/scanIntelligence';
import { useAppStore } from '@/store/useAppStore';

interface DiagnosticScopeConfigSectionProps {
  isLight: boolean;
  isKo: boolean;
  isBusy: boolean;
  mutedText: string;
  scanDepth: ScanDepth;
  skipHeavyChecks: boolean;
  onSkipHeavyChecksChange: (checked: boolean) => void;
  scanProfiles: ScanProfile[];
  activeProfileId: string | null;
  onApplyProfile: (profile: ScanProfile) => void;
  onDeleteCustomProfile: (profileId: string) => void;
  showProfileForm: boolean;
  onShowProfileFormChange: (show: boolean) => void;
  newProfileName: string;
  onNewProfileNameChange: (name: string) => void;
  onSaveCustomProfile: (e: React.FormEvent) => void;
  selectedDomains: ScanDomainId[];
  allDomainsSelected: boolean;
  onToggleDomain: (domainId: ScanDomainId) => void;
  onToggleAllDomains: () => void;
  probeCounts: { quick: number; deep: number };
  expandedScopeDomains: Partial<Record<ScanDomainId, boolean>>;
  allScopeProbesExpanded: boolean;
  onToggleScopeDomainDetails: (domainId: ScanDomainId) => void;
  onToggleAllScopeProbes: () => void;
}

export const DiagnosticScopeConfigSection: React.FC<DiagnosticScopeConfigSectionProps> = ({
  isLight,
  isKo,
  isBusy,
  mutedText,
  scanDepth,
  skipHeavyChecks,
  onSkipHeavyChecksChange,
  scanProfiles,
  activeProfileId,
  onApplyProfile,
  onDeleteCustomProfile,
  showProfileForm,
  onShowProfileFormChange,
  newProfileName,
  onNewProfileNameChange,
  onSaveCustomProfile,
  selectedDomains,
  allDomainsSelected,
  onToggleDomain,
  onToggleAllDomains,
  probeCounts,
  expandedScopeDomains,
  allScopeProbesExpanded,
  onToggleScopeDomainDetails,
  onToggleAllScopeProbes
}) => {
  const targetDrive = useAppStore((state) => state.targetDrive);
  const runtimeCtx = getRuntimeScanContext(targetDrive);
  const heavyImpact = estimateHeavyCheckTimeImpact(
    selectedDomains,
    runtimeCtx.isLive,
    runtimeCtx.isOfflineTarget
  );
  const formatSecRange = (minSec: number, maxSec: number): string =>
    minSec === maxSec
      ? isKo
        ? `약 ${minSec}초`
        : `~${minSec}s`
      : isKo
      ? `약 ${minSec}~${maxSec}초`
      : `~${minSec}–${maxSec}s`;

  return (
    <>
      {/* Scan Profiles Bar (Built-in Presets & Custom User Profiles) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`text-xs font-semibold mr-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              {isKo ? '스캔 프로필:' : 'Scan Profile:'}
            </span>
            {scanProfiles.map((prof) => {
              const isSelected = activeProfileId === prof.id;
              return (
                <div key={prof.id} className="inline-flex items-center">
                  <button
                    type="button"
                    disabled={isBusy}
                    aria-pressed={isSelected}
                    onClick={() => onApplyProfile(prof)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                      !prof.isPreset ? 'rounded-l-lg' : 'rounded-lg'
                    } ${
                      isSelected
                        ? 'bg-indigo-600 border-indigo-500 text-white'
                        : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span>{isKo ? prof.nameKo : prof.nameEn}</span>
                    <span className="font-mono text-[10px] opacity-75">
                      {prof.depth === 'deep' ? (isKo ? '심층' : 'Deep') : (isKo ? '빠름' : 'Quick')}·{prof.domains.length}
                    </span>
                  </button>
                  {!prof.isPreset && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDeleteCustomProfile(prof.id)}
                      aria-label={isKo ? `${prof.nameKo} 프로필 삭제` : `Delete ${prof.nameEn}`}
                      className={`px-1.5 py-1 min-h-[32px] border-y border-r rounded-r-lg text-xs cursor-pointer transition-colors ${
                        isLight
                          ? 'bg-slate-50 border-slate-300 text-slate-500 hover:text-rose-600 hover:bg-rose-50'
                          : 'bg-white/5 border-white/15 text-slate-400 hover:text-rose-400 hover:bg-rose-950/30'
                      }`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}

            {!showProfileForm ? (
              <button
                type="button"
                disabled={isBusy || selectedDomains.length === 0}
                onClick={() => onShowProfileFormChange(true)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] rounded-lg border border-dashed text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                  isLight
                    ? 'border-slate-300 text-slate-700 hover:bg-slate-50'
                    : 'border-white/20 text-slate-300 hover:bg-white/5'
                }`}
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{isKo ? '현재 설정 저장' : 'Save Profile'}</span>
              </button>
            ) : (
              <form onSubmit={onSaveCustomProfile} className="inline-flex items-center gap-1.5">
                <input
                  type="text"
                  value={newProfileName}
                  onChange={(e) => onNewProfileNameChange(e.target.value)}
                  placeholder={isKo ? '프로필 이름 (예: 주간 점검)' : 'Profile name'}
                  maxLength={28}
                  autoFocus
                  className={`px-2.5 py-1 min-h-[32px] w-44 rounded-lg border text-xs outline-none ${
                    isLight
                      ? 'bg-white border-indigo-400 text-slate-900 placeholder:text-slate-400'
                      : 'bg-slate-950 border-indigo-400 text-slate-100 placeholder:text-slate-500'
                  }`}
                />
                <button
                  type="submit"
                  disabled={!newProfileName.trim()}
                  className="px-2.5 py-1 min-h-[32px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isKo ? '저장' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onShowProfileFormChange(false);
                    onNewProfileNameChange('');
                  }}
                  className={`px-2 py-1 min-h-[32px] rounded-lg border text-xs cursor-pointer ${
                    isLight ? 'border-slate-300 text-slate-600' : 'border-white/15 text-slate-400'
                  }`}
                >
                  {isKo ? '취소' : 'Cancel'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* 8-Domain Scope Checkboxes */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`text-xs font-semibold min-w-0 flex-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
            {isKo ? '점검 대상 영역 선택' : 'Select Scan Scope'}
            <span className={`ml-2 font-normal ${mutedText}`}>
              · {scanDepth === 'deep'
                ? (isKo
                    ? `심층(${probeCounts.deep}항목${skipHeavyChecks ? ' · DISM/WMI 제외' : ''}): 8개 영역 전체 · 블루스크린(BSOD)·EFI/BCD·드라이버·보안 정밀 점검`
                    : `Deep (${probeCounts.deep} probes${skipHeavyChecks ? ' · DISM/WMI skipped' : ''}): All 8 areas including BSOD, EFI/BCD, drivers & security`)
                : (isKo
                    ? `빠른 점검(${probeCounts.quick}항목): 업데이트 · 게이트웨이 · 블루스크린(BSOD) · 앱 충돌 · 디스크 · 빠른 시작 · 주변장치 · 보안`
                    : `Quick (${probeCounts.quick} probes): Update, Gateway, BSOD, App crashes, Disk, Fast Startup, Peripherals & Security`)}
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {scanDepth === 'deep' && (
              <label
                title={
                  isKo
                    ? '소요 시간이 긴 DISM 저장소 검사 및 WMI 일관성 검증을 건너뛰고 나머지 심층 항목을 빠르게 점검합니다.'
                    : 'Skip time-consuming DISM store check and WMI verification for a faster deep scan.'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[28px] rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  skipHeavyChecks
                    ? isLight
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                    : isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                } ${isBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <input
                  type="checkbox"
                  data-testid="skip-heavy-checks-toggle"
                  checked={skipHeavyChecks}
                  disabled={isBusy}
                  onChange={(e) => onSkipHeavyChecksChange(e.target.checked)}
                  className="w-3.5 h-3.5 accent-amber-600 rounded cursor-pointer"
                />
                <span>{isKo ? 'DISM·WMI 고속 제외' : 'Skip DISM/WMI'}</span>
              </label>
            )}
            <button
              type="button"
              onClick={onToggleAllScopeProbes}
              className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[28px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${allScopeProbesExpanded ? 'rotate-180' : ''}`}
              />
              <span>
                {allScopeProbesExpanded
                  ? (isKo ? '세부 항목 접기' : 'Hide Probes')
                  : (isKo ? '세부 항목 펼치기' : 'Show Probes')}
              </span>
            </button>
            <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
              {isKo ? `${selectedDomains.length} / ${SCAN_DOMAINS_META.length} 영역 선택됨` : `${selectedDomains.length} / ${SCAN_DOMAINS_META.length} selected`}
            </span>
            <button
              type="button"
              disabled={isBusy}
              onClick={onToggleAllDomains}
              className={`px-2.5 py-1 min-h-[28px] rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              {allDomainsSelected
                ? (isKo ? '전체 해제' : 'Clear All')
                : (isKo ? '전체 선택' : 'Select All')}
            </button>
          </div>
        </div>

        {scanDepth === 'deep' && selectedDomains.length > 0 && (
          <div
            data-testid="skip-heavy-estimate-banner"
            className={`px-3 py-2 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
              skipHeavyChecks
                ? isLight
                  ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                  : 'bg-amber-950/25 border-amber-500/30 text-amber-100'
                : isLight
                ? 'bg-slate-50 border-slate-200 text-slate-700'
                : 'bg-slate-950/40 border-white/10 text-slate-300'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              {skipHeavyChecks ? (
                <Zap className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
              ) : (
                <Clock className={`w-3.5 h-3.5 shrink-0 ${mutedText}`} />
              )}
              <span>
                {skipHeavyChecks
                  ? isKo
                    ? `DISM·WMI 고속 제외 적용: DISM 저장소·WMI 일관성 ${heavyImpact.skippedProbeCount}개 항목을 건너뜁니다.`
                    : `Fast mode active: skipping ${heavyImpact.skippedProbeCount} heavy DISM/WMI check(s).`
                  : isKo
                  ? heavyImpact.affectedDomainSelected
                    ? 'DISM·WMI 정밀 검사 포함: 무결성·디스크 영역 점검 시간이 길어질 수 있습니다.'
                    : '현재 선택 영역에 무결성·디스크 영역이 없어 DISM·WMI 시간 차이가 없습니다.'
                  : heavyImpact.affectedDomainSelected
                  ? 'Full deep scan includes DISM store and WMI consistency checks.'
                  : 'Integrity/Disk domain is unselected; DISM/WMI toggle has no time impact.'}
              </span>
            </span>
            <span className="font-mono tabular-nums font-semibold shrink-0">
              {skipHeavyChecks
                ? isKo
                  ? `예상 ${formatSecRange(heavyImpact.fastEstimate.minSec, heavyImpact.fastEstimate.maxSec)}${
                      heavyImpact.savedMaxSec > 0
                        ? ` (정밀 대비 최대 ${heavyImpact.savedMaxSec}초 단축)`
                        : runtimeCtx.isLive
                        ? ''
                        : ' · 미리보기 기준'
                    }`
                  : `ETA ${formatSecRange(heavyImpact.fastEstimate.minSec, heavyImpact.fastEstimate.maxSec)}${
                      heavyImpact.savedMaxSec > 0 ? ` (saves up to ${heavyImpact.savedMaxSec}s)` : ''
                    }`
                : isKo
                ? `예상 ${formatSecRange(heavyImpact.fullEstimate.minSec, heavyImpact.fullEstimate.maxSec)}${
                    heavyImpact.savedMaxSec > 0
                      ? ` · 제외 시 ${formatSecRange(heavyImpact.fastEstimate.minSec, heavyImpact.fastEstimate.maxSec)}`
                      : runtimeCtx.isLive
                      ? ''
                      : ' · 미리보기 기준'
                  }`
                : `ETA ${formatSecRange(heavyImpact.fullEstimate.minSec, heavyImpact.fullEstimate.maxSec)}${
                    heavyImpact.savedMaxSec > 0
                      ? ` · skip: ${formatSecRange(heavyImpact.fastEstimate.minSec, heavyImpact.fastEstimate.maxSec)}`
                      : ''
                  }`}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-start">
          {SCAN_DOMAINS_META.map((dom) => {
            const checked = selectedDomains.includes(dom.id);
            const isExpanded = Boolean(expandedScopeDomains[dom.id]);
            const domProbes = getDomainProbeSpecs(dom.id, scanDepth, skipHeavyChecks);
            return (
              <div
                key={dom.id}
                className={`rounded-xl border transition-colors ${
                  checked
                    ? isLight
                      ? 'bg-emerald-50/70 border-emerald-400 text-slate-900'
                      : 'bg-emerald-950/30 border-emerald-500/40 text-slate-100'
                    : isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-600'
                    : 'bg-slate-950/50 border-white/10 text-slate-400'
                } ${isBusy ? 'opacity-70' : ''}`}
              >
                <label
                  className={`flex items-start gap-2.5 p-3 pb-2 ${
                    isBusy ? 'cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isBusy}
                    onChange={() => onToggleDomain(dom.id)}
                    className="mt-0.5 w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold leading-snug">{isKo ? dom.titleKo : dom.titleEn}</div>
                    <p className={`text-[11px] mt-0.5 leading-snug ${mutedText}`}>{isKo ? dom.descKo : dom.descEn}</p>
                  </div>
                </label>
                <div className={`px-3 pb-2 flex items-center justify-between text-[11px] ${mutedText}`}>
                  <span className="font-mono tabular-nums">
                    {isKo ? `${domProbes.length}개 항목` : `${domProbes.length} probes`}
                    {scanDepth === 'deep' && dom.id === 'integrity_disk' && (
                      <span
                        className={`ml-1.5 font-sans font-semibold ${
                          skipHeavyChecks
                            ? isLight
                              ? 'text-amber-700'
                              : 'text-amber-300'
                            : mutedText
                        }`}
                      >
                        {skipHeavyChecks
                          ? isKo
                            ? '· 고속 제외'
                            : '· Fast'
                          : isKo
                          ? '· DISM/WMI'
                          : '· DISM/WMI'}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleScopeDomainDetails(dom.id)}
                    className={`inline-flex items-center gap-1 py-0.5 px-1.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      isLight
                        ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                        : 'text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <span>{isExpanded ? (isKo ? '접기' : 'Hide') : (isKo ? '항목 보기' : 'Details')}</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>
                {isExpanded && (
                  <div
                    className={`px-3 py-2 border-t text-[11px] space-y-1 max-h-52 overflow-y-auto ${
                      isLight ? 'border-slate-200/80 bg-white/60' : 'border-white/10 bg-slate-950/40'
                    }`}
                  >
                    {domProbes.map((probe) => (
                      <div key={probe.checkId} className="flex items-start justify-between gap-2 leading-snug">
                        <span className="min-w-0 break-words">
                          · {isKo ? probe.labelKo : probe.labelEn}
                        </span>
                      </div>
                    ))}
                    {skipHeavyChecks && scanDepth === 'deep' && dom.id === 'integrity_disk' && (
                      <div className={`pt-1 text-[10.5px] ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                        {isKo ? '· DISM · WMI 정밀 검사 고속 제외됨' : '· DISM & WMI checks skipped for speed'}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
};
