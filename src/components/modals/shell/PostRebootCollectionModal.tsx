import React, { useEffect, useState } from 'react';
import { Language } from '@/types';
import { THEMES } from '@/constants';
import { PostRebootCollectionState, useAppStore } from '@/store/useAppStore';
import { ALL_SCAN_DOMAIN_IDS, SCAN_DOMAINS_META, ScanDomainId } from '@/services/windowsAutoScanner';
import {
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Play,
  X,
  ScanSearch,
  Wrench,
  ShieldCheck
} from 'lucide-react';

interface PostRebootCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
}

const formatDuration = (secTotal: number): string => {
  const safe = Math.max(0, Math.floor(secTotal));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const PostRebootCollectionModal: React.FC<PostRebootCollectionModalProps> = ({
  isOpen,
  onClose,
  lang
}) => {
  const isKo = lang === 'KO';
  const {
    themeId,
    targetDrive,
    postRebootCollection,
    setPostRebootCollection
  } = useAppStore();
  const isLight = Boolean(THEMES[themeId]?.isLight);

  const state: PostRebootCollectionState = postRebootCollection || {
    active: true,
    sessionId: 'boot_resume',
    stage: 'initializing',
    targetDrive: (targetDrive || 'C').replace(/[^A-Za-z]/g, '').toUpperCase() || 'C',
    startedAt: new Date().toISOString(),
    appliedBeforeRebootCount: 0,
    queuedFixTotal: 0,
    queuedFixIndex: 0,
    resumedAppliedCount: 0,
    resumedFailedCount: 0,
    selectedDomains: [...ALL_SCAN_DOMAIN_IDS],
    scanPercent: 0,
    completedDomains: 0,
    totalDomains: ALL_SCAN_DOMAIN_IDS.length,
    activeDomainTitles: [],
    collectedIssueCount: 0,
    domainStatuses: {},
    beforeCount: 0,
    beforeScore: 100
  };

  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const isTerminal = state.stage === 'completed' || state.stage === 'error';

  useEffect(() => {
    if (!isOpen) return;
    const baseMs = Date.parse(state.startedAt) || Date.now();
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - baseMs) / 1000)));
    };
    update();
    if (isTerminal) return;
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [isOpen, state.startedAt, isTerminal]);

  if (!isOpen) return null;

  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const borderClass = isLight ? 'border-slate-200' : 'border-white/10';
  const surfaceClass = isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10';

  const domainsToShow: ScanDomainId[] =
    state.selectedDomains && state.selectedDomains.length > 0
      ? state.selectedDomains
      : [...ALL_SCAN_DOMAIN_IDS];

  const headlineText = (() => {
    switch (state.stage) {
      case 'initializing':
        return isKo
          ? '재부팅 후 앱 오류 수집을 준비하고 있습니다'
          : 'Preparing post-reboot Windows error collection';
      case 'stabilizing':
        return isKo
          ? 'Windows 안정화 대기 후 앱 오류를 수집합니다'
          : 'Waiting for Windows stabilization before collecting errors';
      case 'applying':
        return isKo
          ? '후속 오류 복구 적용 후 앱 오류를 수집합니다'
          : 'Applying queued fixes before collecting Windows errors';
      case 'collecting':
        return isKo
          ? '재부팅 이후 앱이 Windows 오류를 수집 중입니다'
          : 'Collecting Windows errors & verifying fixes after reboot';
      case 'completed':
        return isKo
          ? '재부팅 후 앱 오류 수집 및 확인이 완료되었습니다'
          : 'Post-reboot error collection & verification complete';
      case 'error':
        return isKo
          ? '재부팅 후 오류 수집 중 확인이 필요한 상태가 감지되었습니다'
          : 'Attention needed during post-reboot error collection';
    }
  })();

  const subCopyText = (() => {
    switch (state.stage) {
      case 'initializing':
        return isKo
          ? '자동 재부팅 이전 작업 세션과 대상 OS 드라이브 구성을 복원하고 있습니다.'
          : 'Restoring pre-reboot remediation session and probing OS drives.';
      case 'stabilizing':
        return isKo
          ? '재부팅 직후 지연 서비스·이벤트 로그·모듈 설치기 기록이 완료되길 기다리는 중입니다.'
          : 'Waiting briefly for delayed services, event logs, and installers to flush after boot.';
      case 'applying':
        return isKo
          ? `재부팅 잠금 해제 후 보류되었던 후속 복구(${state.queuedFixIndex}/${state.queuedFixTotal}건)를 순차 실행하고 있습니다.`
          : `Executing queued post-reboot remediation (${state.queuedFixIndex}/${state.queuedFixTotal}).`;
      case 'collecting':
        return isKo
          ? '재부팅 전후 복구 사항이 정상 반영되었는지 선택된 Windows 진단 영역을 실시간으로 수집하고 있습니다.'
          : 'Auditing selected Windows diagnostic areas to collect remaining issues and confirm fixes.';
      case 'completed':
        return isKo
          ? '수집된 최신 진단 결과와 해결 전후 비교 내역을 메인 진단 화면에서 바로 확인할 수 있습니다.'
          : 'Updated diagnostic telemetry and before/after verification results are ready.';
      case 'error':
        return (
          state.errorMessage ||
          (isKo
            ? '일부 진단 프로브 실행에 실패했습니다. 메인 화면에서 대상 드라이브와 권한을 확인하세요.'
            : 'Some diagnostic probes failed. Check target drive and privileges in the main panel.')
        );
    }
  })();

  const stabilizeTotal = Math.max(1, state.stabilizeTotalSec || 1);
  const stabilizeDone = Math.max(0, stabilizeTotal - (state.stabilizeRemainingSec ?? 0));
  const stabilizePercent = Math.max(6, Math.min(100, Math.round((stabilizeDone / stabilizeTotal) * 100)));

  const applyPercent =
    state.queuedFixTotal > 0
      ? Math.max(8, Math.min(100, Math.round((state.queuedFixIndex / state.queuedFixTotal) * 100)))
      : 10;

  const progressBarPercent =
    state.stage === 'completed'
      ? 100
      : state.stage === 'collecting'
      ? Math.max(8, Math.min(100, Math.round(state.scanPercent)))
      : state.stage === 'applying'
      ? applyPercent
      : state.stage === 'stabilizing'
      ? stabilizePercent
      : 12;

  const steps = [
    {
      id: 'boot',
      label: isKo ? '부팅 복귀' : 'Boot Resume',
      done: state.stage !== 'initializing',
      active: state.stage === 'initializing'
    },
    {
      id: 'prep',
      label:
        state.queuedFixTotal > 0
          ? isKo
            ? '안정화 · 후속 복구'
            : 'Settle & Apply'
          : isKo
          ? 'Windows 안정화'
          : 'OS Stabilize',
      done: state.stage === 'collecting' || isTerminal,
      active: state.stage === 'stabilizing' || state.stage === 'applying'
    },
    {
      id: 'collect',
      label: isKo ? '앱 오류 수집' : 'Collect Errors',
      done: isTerminal,
      active: state.stage === 'collecting'
    },
    {
      id: 'verify',
      label: isKo ? '결과 확정' : 'Verify',
      done: state.stage === 'completed',
      active: state.stage === 'error'
    }
  ];

  const handleCloseDone = () => {
    if (isTerminal) {
      setPostRebootCollection(null);
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isKo ? '재부팅 후 앱 오류 수집 상태' : 'Post-Reboot Error Collection Status'}
      className={`flex flex-col w-full max-h-[85vh] overflow-hidden ${
        isLight ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-100'
      }`}
    >
      {/* Header */}
      <div
        className={`px-6 py-4 border-b flex items-start justify-between gap-4 ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
        }`}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
              state.stage === 'completed'
                ? isLight
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : state.stage === 'error'
                ? isLight
                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                : isLight
                ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300'
            }`}
          >
            {state.stage === 'completed' ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : state.stage === 'error' ? (
              <AlertTriangle className="w-5 h-5" />
            ) : state.stage === 'stabilizing' ? (
              <Clock className="w-5 h-5" />
            ) : state.stage === 'applying' ? (
              <Wrench className="w-5 h-5" />
            ) : (
              <Loader2 className="w-5 h-5 animate-spin" />
            )}
          </div>

          <div className="min-w-0">
            <div className={`text-xs font-mono tabular-nums ${mutedText}`}>
              <span>{isKo ? '재부팅 후 자동 복귀' : 'Post-Reboot Auto-Resume'}</span>
              <span aria-hidden="true"> · </span>
              <span>{`${isKo ? '대상' : 'Target'} ${state.targetDrive}:`}</span>
              <span aria-hidden="true"> · </span>
              <span>{`${isKo ? '경과' : 'Elapsed'} ${formatDuration(elapsedSec)}`}</span>
            </div>
            <h2
              className={`text-base font-bold tracking-tight mt-0.5 [text-wrap:balance] ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {headlineText}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCloseDone}
          aria-label={isKo ? '창 닫기' : 'Close window'}
          className={`p-2 min-w-[36px] min-h-[36px] rounded-lg border transition-colors cursor-pointer shrink-0 flex items-center justify-center ${
            isLight
              ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
              : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10 hover:text-white'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar flex-1">
        {/* 4-Step Progress Rail */}
        <div data-testid="post-reboot-step-rail" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {steps.map((step, idx) => (
            <div
              key={step.id}
              className={`px-3 py-2 rounded-xl border text-xs transition-colors ${
                step.active
                  ? state.stage === 'error'
                    ? isLight
                      ? 'bg-rose-50 border-rose-400 text-rose-950 font-bold'
                      : 'bg-rose-950/45 border-rose-500/50 text-rose-100 font-bold'
                    : isLight
                    ? 'bg-indigo-50 border-indigo-400 text-indigo-950 font-bold'
                    : 'bg-indigo-950/45 border-indigo-500/50 text-indigo-100 font-bold'
                  : step.done
                  ? isLight
                    ? 'bg-emerald-50/70 border-emerald-300 text-emerald-900 font-semibold'
                    : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200 font-semibold'
                  : isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-500'
                  : 'bg-slate-950/40 border-white/10 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 font-mono tabular-nums text-[10px] opacity-85">
                <span>
                  {`0${idx + 1} · ${
                    step.active
                      ? state.stage === 'error'
                        ? isKo
                          ? '확인 필요'
                          : 'Attention'
                        : isKo
                        ? '진행 중'
                        : 'Active'
                      : step.done
                      ? isKo
                        ? '완료'
                        : 'Done'
                      : isKo
                      ? '대기'
                      : 'Queued'
                  }`}
                </span>
                {step.active ? (
                  state.stage === 'error' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  ) : (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500 shrink-0" />
                  )
                ) : step.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <Clock className="w-3 h-3 opacity-60 shrink-0" />
                )}
              </div>
              <div className="truncate mt-0.5">{step.label}</div>
            </div>
          ))}
        </div>

        {/* Active Status & Progress Panel */}
        <div className={`p-4 rounded-xl border space-y-3 ${surfaceClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 font-semibold">
              {state.stage === 'collecting' ? (
                <ScanSearch className={`w-4 h-4 shrink-0 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
              ) : state.stage === 'completed' ? (
                <ShieldCheck className={`w-4 h-4 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
              ) : state.stage === 'error' ? (
                <AlertTriangle className={`w-4 h-4 shrink-0 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
              ) : (
                <Loader2 className={`w-4 h-4 animate-spin shrink-0 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
              )}
              <span className="truncate">
                {state.stage === 'collecting' && state.activeDomainTitles.length > 0
                  ? `${isKo ? '수집 중' : 'Scanning'}: ${state.activeDomainTitles.join(', ')}`
                  : state.stage === 'applying' && state.currentFixTitle
                  ? `${isKo ? '복구 실행' : 'Applying'}: ${state.currentFixTitle}`
                  : subCopyText}
              </span>
            </div>

            <div className="font-mono tabular-nums font-bold shrink-0">
              {state.stage === 'stabilizing' ? (
                <span className={isLight ? 'text-amber-700' : 'text-amber-300'}>
                  {isKo
                    ? `${state.stabilizeRemainingSec ?? 0}초 남음`
                    : `${state.stabilizeRemainingSec ?? 0}s left`}
                </span>
              ) : state.stage === 'collecting' ? (
                <span>
                  {`${Math.round(state.scanPercent)}% (${state.completedDomains}/${state.totalDomains})`}
                </span>
              ) : state.stage === 'applying' ? (
                <span>{`${state.queuedFixIndex}/${state.queuedFixTotal}`}</span>
              ) : state.stage === 'completed' ? (
                <span className={isLight ? 'text-emerald-700' : 'text-emerald-400'}>100%</span>
              ) : null}
            </div>
          </div>

          <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-white/10'}`}>
            <div
              className={`h-full transition-all duration-300 ${
                state.stage === 'error'
                  ? 'bg-rose-500'
                  : state.stage === 'completed'
                  ? 'bg-emerald-500'
                  : state.stage === 'stabilizing'
                  ? 'bg-amber-500'
                  : 'bg-indigo-500'
              }`}
              style={{ width: `${progressBarPercent}%` }}
            />
          </div>

          {state.stage === 'collecting' && (
            <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${mutedText}`}>
              <span>{subCopyText}</span>
              <span>
                {isKo
                  ? `현재까지 수집된 이상 ${state.collectedIssueCount}건`
                  : `Collected issues so far: ${state.collectedIssueCount}`}
              </span>
            </div>
          )}

          {state.stage === 'stabilizing' && (
            <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${mutedText}`}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {state.uptimeSec !== null && state.uptimeSec !== undefined && (
                  <span>{isKo ? `OS 부팅 경과 ${state.uptimeSec}초` : `OS uptime ${state.uptimeSec}s`}</span>
                )}
                {state.uptimeSec !== null && state.uptimeSec !== undefined && state.trustedInstallerRunning && (
                  <span aria-hidden="true">·</span>
                )}
                {state.trustedInstallerRunning && (
                  <span className={isLight ? 'text-amber-700 font-semibold' : 'text-amber-300 font-semibold'}>
                    {isKo ? 'TrustedInstaller 작업 완료 대기' : 'TrustedInstaller active'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('ahbi-skip-stabilize-wait'))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border font-sans text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-white border-amber-400 text-amber-900 hover:bg-amber-50'
                    : 'bg-amber-500/20 border-amber-400/50 text-amber-100 hover:bg-amber-500/35'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isKo ? '대기 건너뛰고 바로 오류 수집' : 'Skip Wait & Collect Now'}</span>
              </button>
            </div>
          )}

          {(state.stage === 'initializing' || state.stage === 'applying') && (
            <p className={`text-xs leading-relaxed ${mutedText}`}>{subCopyText}</p>
          )}
        </div>

        {/* Live 8-Domain Collection Matrix */}
        {state.stage !== 'completed' && state.stage !== 'error' && (
          <div className="space-y-2">
            <div className={`text-xs font-semibold flex items-center justify-between ${mutedText}`}>
              <span>{isKo ? '진단 영역별 오류 수집 현황' : 'Domain Collection Status'}</span>
              <span className="font-mono tabular-nums">
                {isKo ? `${domainsToShow.length}개 영역` : `${domainsToShow.length} domains`}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {domainsToShow.map((domId) => {
                const meta = SCAN_DOMAINS_META.find((m) => m.id === domId);
                const shortTitle = meta
                  ? isKo
                    ? meta.titleKo.split('·')[0].trim()
                    : meta.titleEn.split(',')[0].trim()
                  : domId;
                const status = state.domainStatuses?.[domId] || 'pending';
                return (
                  <div
                    key={domId}
                    className={`px-3 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 transition-colors ${
                      status === 'done'
                        ? isLight
                          ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                          : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-100'
                        : status === 'running'
                        ? isLight
                          ? 'bg-indigo-50 border-indigo-400 text-indigo-950 font-semibold'
                          : 'bg-indigo-950/40 border-indigo-500/45 text-indigo-100 font-semibold'
                        : isLight
                        ? 'bg-white border-slate-200 text-slate-500'
                        : 'bg-slate-950/40 border-white/10 text-slate-400'
                    }`}
                  >
                    <span className="truncate">{shortTitle}</span>
                    {status === 'done' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : status === 'running' ? (
                      <Loader2 className="w-3.5 h-3.5 text-indigo-500 animate-spin shrink-0" />
                    ) : (
                      <Clock className="w-3 h-3 opacity-50 shrink-0" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Completion Comparison Strip */}
        {state.stage === 'completed' && (
          <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3`}>
            <div className={`p-3.5 rounded-xl border ${surfaceClass}`}>
              <div className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '수집된 잔여 오류' : 'Remaining Issues'}
              </div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums">
                {isKo ? `${state.afterCount ?? state.collectedIssueCount}건` : `${state.afterCount ?? state.collectedIssueCount}`}
              </div>
              <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${mutedText}`}>
                {isKo ? `해결 전 ${state.beforeCount}건` : `Before: ${state.beforeCount}`}
              </div>
            </div>

            <div className={`p-3.5 rounded-xl border ${surfaceClass}`}>
              <div className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '해결 확인 항목' : 'Confirmed Resolved'}
              </div>
              <div className={`mt-1 text-lg font-bold font-mono tabular-nums ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                {isKo
                  ? `${state.resolvedCount ?? Math.max(0, state.beforeCount - (state.afterCount ?? 0))}건`
                  : `${state.resolvedCount ?? Math.max(0, state.beforeCount - (state.afterCount ?? 0))}`}
              </div>
              <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${mutedText}`}>
                {(state.historicalExcludedCount || 0) > 0
                  ? isKo
                    ? `과거 이벤트 ${state.historicalExcludedCount}건 제외`
                    : `${state.historicalExcludedCount} pre-fix excluded`
                  : isKo
                  ? `사전 적용 ${state.appliedBeforeRebootCount + state.resumedAppliedCount}건`
                  : `Applied ${state.appliedBeforeRebootCount + state.resumedAppliedCount}`}
              </div>
            </div>

            <div className={`p-3.5 rounded-xl border ${surfaceClass}`}>
              <div className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '시스템 건강도 점수' : 'System Health Score'}
              </div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums">
                {`${state.afterScore ?? state.beforeScore}/100`}
              </div>
              <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${mutedText}`}>
                {isKo ? `변경 전 ${state.beforeScore}점` : `Before: ${state.beforeScore}`}
              </div>
            </div>
          </div>
        )}

        {/* Error Guidance Box */}
        {state.stage === 'error' && (
          <div
            role="alert"
            className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
              isLight ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-rose-950/35 border-rose-500/35 text-rose-200'
            }`}
          >
            {subCopyText}
          </div>
        )}

        {/* Pre-Reboot & Baseline Metadata */}
        <div className={`text-xs font-mono tabular-nums pt-1 ${mutedText}`}>
          {isKo
            ? `재부팅 전 적용 ${state.appliedBeforeRebootCount}건${
                state.resumedAppliedCount > 0 ? ` · 복귀 후 추가 ${state.resumedAppliedCount}건` : ''
              } · 수정 이전 과거 이벤트는 자동 제외됩니다.`
            : `Pre-reboot applied ${state.appliedBeforeRebootCount}${
                state.resumedAppliedCount > 0 ? ` · Post-reboot ${state.resumedAppliedCount}` : ''
              } · Pre-fix historical events are filtered automatically.`}
        </div>
      </div>

      {/* Footer */}
      <div
        className={`px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10'
        }`}
      >
        <span className={`text-xs ${mutedText}`}>
          {isTerminal
            ? isKo
              ? '아래 버튼으로 창을 닫으면 상세 진단 보고서를 확인할 수 있습니다.'
              : 'Close this window to inspect the full diagnostic report.'
            : isKo
            ? '창을 숨겨도 백그라운드에서 오류 수집은 계속 진행됩니다.'
            : 'Error collection continues in the background even if you hide this window.'}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {isTerminal ? (
            <button
              type="button"
              onClick={handleCloseDone}
              className="px-4 py-2 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {isKo ? '상세 결과 확인 (닫기)' : 'View Detailed Report'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              {isKo ? '창 숨기기 (백그라운드 계속)' : 'Hide (Continue in Background)'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default PostRebootCollectionModal;
