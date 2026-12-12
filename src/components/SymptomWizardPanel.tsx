import React, { useState, useMemo } from 'react';
import { SYMPTOM_DOMAINS } from '@/constants/symptomWizardData';
import { HELP_DATA, HELP_DATA_EN, HelpItem } from '@/constants/helpData';
import { FixExecutionStatus, Language } from '@/types';
import { useKnowledgeStore } from '@/store/useKnowledgeStore';
import { useModalStore } from '@/store/useModalStore';
import { matchWizardIssuesForSymptom } from '@/services/wizardKnowledgeService';
import {
  Compass,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  Star,
  HelpCircle,
  Play,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ChevronDown,
  ShieldCheck,
  BookOpen
} from 'lucide-react';

interface SymptomWizardPanelProps {
  lang: Language;
  isLight?: boolean;
  isExecuting?: boolean;
  activeActionKey: string | null;
  favoriteFixIds: string[];
  fixStatusMap: Record<string, FixExecutionStatus>;
  onToggleFavorite: (key: string) => void;
  onExecuteFix: (key: string) => void;
  onShowHelp?: (key: string, title?: string, desc?: string) => void;
  onJumpToCategory: (category: string) => void;
}

type SafetyMode = 'safe_only' | 'all_fixes';

export const SymptomWizardPanel: React.FC<SymptomWizardPanelProps> = ({
  lang,
  isLight = false,
  isExecuting = false,
  activeActionKey,
  favoriteFixIds,
  fixStatusMap,
  onToggleFavorite,
  onExecuteFix,
  onShowHelp,
  onJumpToCategory
}) => {
  const isKo = lang === 'KO';
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedDomainId, setSelectedDomainId] = useState<string | null>(null);
  const [selectedSymptomId, setSelectedSymptomId] = useState<string | null>(null);
  const [safetyMode, setSafetyMode] = useState<SafetyMode>('safe_only');

  const currentDomain = useMemo(
    () => SYMPTOM_DOMAINS.find((d) => d.id === selectedDomainId) || null,
    [selectedDomainId]
  );

  const currentSymptom = useMemo(
    () => currentDomain?.symptoms.find((s) => s.id === selectedSymptomId) || null,
    [currentDomain, selectedSymptomId]
  );

  const helpMap: Record<string, HelpItem> = isKo ? HELP_DATA : HELP_DATA_EN;
  const wizardIssues = useKnowledgeStore((s) => s.issues);
  const openModal = useModalStore((s) => s.openModal);

  const recommendedKeys = useMemo(() => {
    if (!currentSymptom) return [];
    const base = [...currentSymptom.recommendedFixKeys];
    if (safetyMode === 'all_fixes') {
      currentSymptom.deepFixKeys.forEach((k) => {
        if (!base.includes(k)) base.push(k);
      });
    }
    return base.filter((k) => Boolean(helpMap[k])).slice(0, 6);
  }, [currentSymptom, safetyMode, helpMap]);

  const matchedWizardGuides = useMemo(() => {
    if (!currentDomain || !currentSymptom) return [];
    return matchWizardIssuesForSymptom(wizardIssues, currentDomain, currentSymptom, 4);
  }, [wizardIssues, currentDomain, currentSymptom]);

  const handleSelectDomain = (domainId: string) => {
    setSelectedDomainId(domainId);
    setSelectedSymptomId(null);
    setStep(2);
  };

  const handleSelectSymptom = (symptomId: string) => {
    setSelectedSymptomId(symptomId);
    setStep(3);
  };

  const handleReset = () => {
    setStep(1);
    setSelectedDomainId(null);
    setSelectedSymptomId(null);
    setSafetyMode('safe_only');
  };

  const surfaceBg = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/75 border-white/10 text-slate-100';

  const subtleCardBg = isLight
    ? 'bg-slate-50 border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/60 text-slate-800'
    : 'bg-slate-950/60 border-white/10 hover:border-indigo-400 hover:bg-indigo-950/30 text-slate-100';

  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  const stepLabels = isKo
    ? ['1. 증상 영역', '2. 세부 증상', '3. 해결 강도', '추천 결과']
    : ['1. Area', '2. Symptom', '3. Scope', 'Results'];

  return (
    <section
      aria-label={isKo ? '단계별 증상 질문 마법사' : 'Step-by-step Symptom Triage Wizard'}
      className={`rounded-2xl border transition-colors ${surfaceBg}`}
    >
      {/* Header Row */}
      <div className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls="symptom-wizard-body"
          className="flex items-start sm:items-center gap-3 text-left min-w-0 flex-1 min-h-[40px] rounded-lg pr-2 transition-opacity hover:opacity-90 cursor-pointer"
        >
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isLight ? 'bg-indigo-600 text-white' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
          }`}>
            <Compass className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className={`text-sm sm:text-base font-bold tracking-tight break-keep ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {isKo ? '증상 질문 마법사 · 3단계 빠른 해결 찾기' : 'Symptom Triage Wizard · 3-Step Quick Fix'}
            </h2>
            <p className={`text-xs mt-0.5 leading-relaxed break-keep ${mutedText}`}>
              {isKo
                ? '170여 개 기능을 직접 찾지 않아도 겪고 있는 증상을 고르면 적합한 해결책을 순서대로 추천합니다.'
                : 'Answer 3 quick questions about your Windows issue to get tailored one-click fixes.'}
            </p>
          </div>
          <ChevronDown className={`w-4 h-4 ml-1 shrink-0 transition-transform duration-150 ${mutedText} ${isOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* Step Breadcrumb Indicator + Reset */}
        {isOpen && (
          <div className="flex items-center gap-3 flex-wrap">
            <nav aria-label={isKo ? '마법사 진행 단계' : 'Wizard progress'} className="flex items-center gap-1.5 text-xs tabular-nums">
              {stepLabels.map((label, idx) => {
                const stepNum = (idx + 1) as 1 | 2 | 3 | 4;
                const isActive = step === stepNum;
                const isCompleted = step > stepNum;
                const canClick =
                  stepNum === 1 ||
                  (stepNum === 2 && Boolean(selectedDomainId)) ||
                  (stepNum === 3 && Boolean(selectedSymptomId)) ||
                  (stepNum === 4 && Boolean(selectedSymptomId));

                return (
                  <React.Fragment key={label}>
                    {idx > 0 && <span aria-hidden="true" className={mutedText}>·</span>}
                    <button
                      type="button"
                      disabled={!canClick}
                      onClick={() => canClick && setStep(stepNum)}
                      className={`px-2 py-1 rounded-md text-xs whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-indigo-600 text-white font-semibold'
                          : isCompleted
                          ? isLight
                            ? 'text-indigo-700 hover:bg-indigo-50 font-medium cursor-pointer'
                            : 'text-indigo-300 hover:bg-white/5 font-medium cursor-pointer'
                          : `${mutedText} opacity-50 cursor-not-allowed`
                      }`}
                    >
                      {label}
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>

            {(step > 1 || selectedDomainId) && (
              <button
                type="button"
                onClick={handleReset}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isLight
                    ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'border-white/15 text-slate-300 hover:bg-white/10'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isKo ? '처음부터' : 'Restart'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Body */}
      {isOpen && (
        <div
          id="symptom-wizard-body"
          className={`px-5 pb-5 pt-4 border-t space-y-4 ${isLight ? 'border-slate-200' : 'border-white/10'}`}
        >
          {/* Step 1: Choose Symptom Domain */}
          {step === 1 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-sm font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {isKo ? '01. 어떤 영역에서 문제가 발생하고 있나요?' : '01. Which area is experiencing an issue?'}
                </h3>
                <span className={`text-xs tabular-nums ${mutedText}`}>
                  {isKo ? `${SYMPTOM_DOMAINS.length}개 영역` : `${SYMPTOM_DOMAINS.length} areas`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" role="list">
                {SYMPTOM_DOMAINS.map((domain) => (
                  <button
                    key={domain.id}
                    type="button"
                    onClick={() => handleSelectDomain(domain.id)}
                    className={`group p-3.5 rounded-xl border text-left transition-all min-h-[76px] flex items-center justify-between gap-3 cursor-pointer ${subtleCardBg}`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-snug">
                        {isKo ? domain.titleKo : domain.titleEn}
                      </div>
                      <p className={`text-xs mt-1 line-clamp-2 ${mutedText}`}>
                        {isKo ? domain.subtitleKo : domain.subtitleEn}
                      </p>
                    </div>
                    <ChevronRight className={`w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${mutedText}`} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Choose Specific Symptom */}
          {step === 2 && currentDomain && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className={`text-xs ${mutedText}`}>
                    {isKo ? currentDomain.titleKo : currentDomain.titleEn}
                  </div>
                  <h3 className={`text-sm font-semibold mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    {isKo ? '02. 가장 가까운 증상을 하나 선택해 주세요.' : '02. Select the symptom that matches best.'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-lg border text-xs font-semibold cursor-pointer ${
                    isLight ? 'border-slate-300 text-slate-700 hover:bg-slate-100' : 'border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{isKo ? '이전 단계' : 'Back'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {currentDomain.symptoms.map((symptom) => (
                  <button
                    key={symptom.id}
                    type="button"
                    onClick={() => handleSelectSymptom(symptom.id)}
                    className={`group p-4 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 min-h-[96px] cursor-pointer ${subtleCardBg}`}
                  >
                    <span className="text-sm font-semibold leading-snug">
                      {isKo ? symptom.labelKo : symptom.labelEn}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-xs font-medium ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
                      <span>{isKo ? '이 증상으로 진행' : 'Choose symptom'}</span>
                      <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 3: Choose Scope / Reboot Preference */}
          {step === 3 && currentDomain && currentSymptom && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className={`text-xs ${mutedText}`}>
                    {isKo ? `${currentDomain.titleKo} · ${currentSymptom.labelKo}` : `${currentDomain.titleEn} · ${currentSymptom.labelEn}`}
                  </div>
                  <h3 className={`text-sm font-semibold mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    {isKo ? '03. 어떤 방식으로 해결을 진행할까요?' : '03. Which repair scope do you prefer?'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-lg border text-xs font-semibold cursor-pointer ${
                    isLight ? 'border-slate-300 text-slate-700 hover:bg-slate-100' : 'border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{isKo ? '이전 단계' : 'Back'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3" role="radiogroup" aria-label={isKo ? '해결 강도 선택' : 'Select repair scope'}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={safetyMode === 'safe_only'}
                  onClick={() => {
                    setSafetyMode('safe_only');
                    setStep(4);
                  }}
                  className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                    safetyMode === 'safe_only'
                      ? isLight
                        ? 'bg-indigo-50 border-indigo-500 text-slate-900'
                        : 'bg-indigo-950/40 border-indigo-400 text-white'
                      : subtleCardBg
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <ShieldCheck className={`w-4 h-4 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                    <span>{isKo ? '안전하고 빠른 즉시 해결 우선 (권장)' : 'Safe & Instant Fixes First (Recommended)'}</span>
                  </div>
                  <p className={`text-xs mt-1.5 leading-relaxed ${mutedText}`}>
                    {isKo
                      ? '캐시 정리나 서비스 재시작 등 재부팅 없이 안전하게 시도할 수 있는 핵심 해결책만 추천합니다.'
                      : 'Shows fast, low-risk fixes such as service restarts and cache resets without requiring a reboot.'}
                  </p>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={safetyMode === 'all_fixes'}
                  onClick={() => {
                    setSafetyMode('all_fixes');
                    setStep(4);
                  }}
                  className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                    safetyMode === 'all_fixes'
                      ? isLight
                        ? 'bg-indigo-50 border-indigo-500 text-slate-900'
                        : 'bg-indigo-950/40 border-indigo-400 text-white'
                      : subtleCardBg
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <Compass className={`w-4 h-4 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
                    <span>{isKo ? '재부팅·시스템 정밀 복구까지 모두 포함' : 'Include Deep Repair & Reboot Fixes'}</span>
                  </div>
                  <p className={`text-xs mt-1.5 leading-relaxed ${mutedText}`}>
                    {isKo
                      ? '즉시 조치로 해결되지 않을 때 사용하는 네트워크 스택 초기화, SFC/DISM 등 심층 복구까지 함께 보여줍니다.'
                      : 'Includes deeper repair tools (Winsock reset, SFC/DISM, registry resets) in addition to instant fixes.'}
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* Step 4: Recommended Ordered Actions */}
          {step === 4 && currentDomain && currentSymptom && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className={`text-xs ${mutedText}`}>
                    {isKo ? currentDomain.titleKo : currentDomain.titleEn} · {isKo ? currentSymptom.labelKo : currentSymptom.labelEn}
                  </div>
                  <h3 className={`text-sm sm:text-base font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    {isKo
                      ? `추천 해결 순서 (${recommendedKeys.length}개 항목)`
                      : `Recommended Fixes (${recommendedKeys.length} items)`}
                  </h3>
                  <p className={`text-xs ${mutedText}`}>
                    {isKo ? currentSymptom.hintKo : currentSymptom.hintEn}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSafetyMode((m) => (m === 'safe_only' ? 'all_fixes' : 'safe_only'))}
                    className={`px-3 py-1.5 min-h-[38px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      isLight ? 'border-slate-300 text-slate-700 hover:bg-slate-100' : 'border-white/15 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {safetyMode === 'safe_only'
                      ? (isKo ? '정밀 복구도 함께 보기' : 'Show Deep Fixes Too')
                      : (isKo ? '안전 즉시 해결만 보기' : 'Safe Fixes Only')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpToCategory(currentSymptom.fallbackCategory)}
                    className="px-3 py-1.5 min-h-[38px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                  >
                    {isKo ? '해당 카테고리 전체 보기' : 'Open Full Category'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {recommendedKeys.map((fixKey, index) => {
                  const item = helpMap[fixKey];
                  if (!item) return null;
                  const statusEntry = fixStatusMap[fixKey];
                  const isRunning = activeActionKey === fixKey || statusEntry?.status === 'running';
                  const isSuccess = statusEntry?.status === 'success';
                  const isError = statusEntry?.status === 'error';
                  const isFav = favoriteFixIds.includes(fixKey);

                  const riskText =
                    item.riskLevel === 'LOW'
                      ? (isKo ? '안전 (즉시 적용)' : 'Low risk')
                      : item.riskLevel === 'MEDIUM'
                      ? (isKo ? '주의 (설정 초기화)' : 'Medium risk')
                      : (isKo ? '고급 (재부팅 권장)' : 'High impact');

                  return (
                    <div
                      key={fixKey}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                        isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-950/70 border-white/10'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className={`text-xs tabular-nums ${mutedText}`}>
                              {isKo ? `단계 0${index + 1}` : `Step 0${index + 1}`} · {riskText}
                            </div>
                            <h4 className={`text-sm font-bold mt-0.5 leading-snug ${isLight ? 'text-slate-900' : 'text-white'}`}>
                              {item.title}
                            </h4>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onToggleFavorite(fixKey)}
                              aria-pressed={isFav}
                              aria-label={isFav ? (isKo ? '즐겨찾기 해제' : 'Unpin favorite') : (isKo ? '즐겨찾기 추가' : 'Pin to favorites')}
                              title={isFav ? (isKo ? '즐겨찾기 해제' : 'Unpin') : (isKo ? '즐겨찾기 고정' : 'Pin')}
                              className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                                isFav
                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                                  : isLight
                                  ? 'border-slate-200 text-slate-400 hover:text-amber-600 hover:bg-white'
                                  : 'border-white/10 text-slate-400 hover:text-amber-400 hover:bg-white/5'
                              }`}
                            >
                              <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                            </button>
                            {onShowHelp && (
                              <button
                                type="button"
                                onClick={() => onShowHelp(fixKey, item.title, item.description)}
                                aria-label={isKo ? `${item.title} 상세 가이드` : `Guide for ${item.title}`}
                                title={isKo ? '상세 기술 가이드 보기' : 'Technical Guide'}
                                className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                                  isLight
                                    ? 'border-slate-200 text-slate-500 hover:text-indigo-700 hover:bg-white'
                                    : 'border-white/10 text-slate-400 hover:text-indigo-300 hover:bg-white/5'
                                }`}
                              >
                                <HelpCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className={`text-xs leading-relaxed ${mutedText}`}>
                          {item.description}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="text-xs min-w-0 tabular-nums">
                          {isRunning && (
                            <span className={`inline-flex items-center gap-1.5 font-semibold ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>{isKo ? '실행 중...' : 'Running...'}</span>
                            </span>
                          )}
                          {!isRunning && isSuccess && (
                            <span className={`inline-flex items-center gap-1.5 font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isKo ? `완료 · ${statusEntry.timestamp || ''}` : `Done · ${statusEntry.timestamp || ''}`}</span>
                            </span>
                          )}
                          {!isRunning && isError && (
                            <span className={`inline-flex items-center gap-1.5 font-semibold ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>{isKo ? `오류 · ${statusEntry.timestamp || ''}` : `Failed · ${statusEntry.timestamp || ''}`}</span>
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isExecuting || Boolean(activeActionKey)}
                          onClick={() => onExecuteFix(fixKey)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            isRunning
                              ? 'bg-indigo-700 text-white'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          }`}
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>{isRunning ? (isKo ? '처리 중' : 'Running') : (isKo ? '원클릭 실행' : 'Run Fix')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {matchedWizardGuides.length > 0 && (
                <div className={`pt-4 border-t space-y-3 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BookOpen className={`w-4 h-4 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                      <h4 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {isKo
                          ? `수집된 연관 오류 해결 가이드 (${matchedWizardGuides.length}건)`
                          : `Related Knowledge Base Guides (${matchedWizardGuides.length})`}
                      </h4>
                    </div>
                    <span className={`text-xs ${mutedText}`}>
                      {isKo ? '단계별 절차 및 참고 명령어 미리보기 제공' : 'Step-by-step guides & command previews'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {matchedWizardGuides.map((guide) => (
                      <div
                        key={guide.id}
                        className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                          isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-950/60 border-white/10'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className={`text-xs font-mono tabular-nums ${mutedText}`}>
                            {guide.category}
                            {guide.code ? ` · ${guide.code}` : ''}
                            {guide.mappedFixKeys.length > 0
                              ? (isKo ? ` · 내장 복구 ${guide.mappedFixKeys.length}개 연결` : ` · ${guide.mappedFixKeys.length} linked fixes`)
                              : ''}
                          </div>
                          <h5 className={`text-sm font-bold leading-snug ${isLight ? 'text-slate-900' : 'text-white'}`}>
                            {isKo ? guide.title : guide.titleEn}
                          </h5>
                          <p className={`text-xs leading-relaxed line-clamp-2 ${mutedText}`}>
                            {isKo ? guide.symptoms : guide.symptomsEn}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                            {guide.script
                              ? (isKo ? '명령 스크립트 포함' : 'Includes script preview')
                              : (isKo ? '단계별 수동 가이드' : 'Manual guide')}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              openModal('WIZARD_GUIDE', {
                                issue: guide,
                                relatedIssues: matchedWizardGuides,
                                onExecuteBuiltinFix: onExecuteFix
                              })
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                              isLight
                                ? 'bg-white border-slate-300 text-indigo-700 hover:bg-indigo-50'
                                : 'bg-white/5 border-white/15 text-indigo-300 hover:bg-white/10'
                            }`}
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>{isKo ? '가이드 · 명령어 보기' : 'View Guide'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default SymptomWizardPanel;
