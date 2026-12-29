import React, { useEffect, useState } from 'react';
import { FileText, Hash, RotateCcw, Save, X } from 'lucide-react';
import {
  DELIVERY_FILENAME_PRESETS,
  DELIVERY_FILENAME_TOKENS,
  DELIVERY_NUMBER_TOKENS,
  DeliveryFilenameRule,
  DeliveryFilenameSeparator,
  DeliveryNumberKind,
  DeliveryNumberRule,
  DeliveryNumberingRules,
  createDefaultFilenameRule,
  createDefaultNumberingRules,
  previewDeliveryFilename,
  previewNextNumber,
  resetDeliveryNumberingRules,
  saveDeliveryNumberingRules
} from '@/services/deliveryInspectionService';

interface DeliveryNumberingRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
  isKo: boolean;
  rules: DeliveryNumberingRules;
  sampleContext?: {
    shopName?: string;
    customerName?: string;
    certificateNo?: string;
    orderNo?: string;
    tag?: string;
    inspectionDate?: string;
  };
  onSaved: (rules: DeliveryNumberingRules, options?: { applyNow?: boolean }) => void;
}

const RULE_PRESETS: Record<
  DeliveryNumberKind,
  Array<{ labelKo: string; labelEn: string; pattern: string }>
> = {
  certificate: [
    {
      labelKo: '날짜+일련번호 (기본)',
      labelEn: 'Date + Seq (Default)',
      pattern: '{PREFIX}-{YYYY}{MM}{DD}-{SEQ}'
    },
    {
      labelKo: '연-월-일련번호',
      labelEn: 'Year-Month-Seq',
      pattern: '{PREFIX}-{YYYY}{MM}-{SEQ}'
    },
    {
      labelKo: '시간+랜덤 (중복방지)',
      labelEn: 'Date + Time + Rand',
      pattern: '{PREFIX}-{YY}{MM}{DD}-{HHMM}{RAND}'
    }
  ],
  order: [
    {
      labelKo: '단축날짜+일련번호 (기본)',
      labelEn: 'Short Date + Seq (Default)',
      pattern: '{PREFIX}-{YY}{MM}{DD}-{SEQ}'
    },
    {
      labelKo: '슬래시 구분',
      labelEn: 'Slash Format',
      pattern: '{PREFIX}/{YYYY}/{MM}/{SEQ}'
    },
    {
      labelKo: '접두어+연속번호',
      labelEn: 'Prefix + Sequence',
      pattern: '{PREFIX}-{SEQ}'
    }
  ]
};

export const DeliveryNumberingRulesModal: React.FC<DeliveryNumberingRulesModalProps> = ({
  isOpen,
  onClose,
  isLight,
  isKo,
  rules,
  sampleContext,
  onSaved
}) => {
  const [draft, setDraft] = useState<DeliveryNumberingRules>(rules);
  const [applyImmediately, setApplyImmediately] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(rules);
    setApplyImmediately(true);
  }, [isOpen, rules]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const panelClass = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900 border-white/15 text-slate-100';
  const sectionClass = isLight
    ? 'bg-slate-50/90 border-slate-200'
    : 'bg-slate-950/60 border-white/10';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const inputClass = isLight
    ? 'w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40'
    : 'w-full px-3 py-1.5 rounded-lg border border-white/15 bg-slate-950 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400/40';
  const chipBtnClass = isLight
    ? 'px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-mono cursor-pointer transition-colors'
    : 'px-2 py-1 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 text-[11px] font-mono cursor-pointer transition-colors';
  const secondaryBtnClass = isLight
    ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer transition-colors'
    : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer transition-colors';

  const updateRule = (kind: DeliveryNumberKind, patch: Partial<DeliveryNumberRule>) => {
    setDraft((prev) => ({
      ...prev,
      [kind]: { ...prev[kind], ...patch }
    }));
  };

  const appendToken = (kind: DeliveryNumberKind, token: string) => {
    setDraft((prev) => {
      const current = prev[kind].pattern || '';
      const nextPattern = current.length + token.length <= 60 ? `${current}${token}` : current;
      return {
        ...prev,
        [kind]: { ...prev[kind], pattern: nextPattern }
      };
    });
  };

  const currentFilenameRule: DeliveryFilenameRule =
    draft.filenameRule ?? createDefaultFilenameRule(isKo);

  const updateFilenameRule = (patch: Partial<DeliveryFilenameRule>) => {
    setDraft((prev) => ({
      ...prev,
      filenameRule: {
        ...(prev.filenameRule ?? createDefaultFilenameRule(isKo)),
        ...patch
      }
    }));
  };

  const appendFilenameToken = (token: string) => {
    const sep = currentFilenameRule.separator || '_';
    const current = currentFilenameRule.pattern || '';
    const glue = current && !current.endsWith('_') && !current.endsWith('-') && !current.endsWith(' ') ? sep : '';
    const next = `${current}${glue}${token}`;
    if (next.length <= 96) {
      updateFilenameRule({ pattern: next });
    }
  };

  const handleSave = () => {
    const saved = saveDeliveryNumberingRules(draft);
    onSaved(saved, { applyNow: applyImmediately });
    onClose();
  };

  const handleResetDefaults = () => {
    const defaults = resetDeliveryNumberingRules();
    setDraft(defaults);
    onSaved(defaults, { applyNow: false });
  };

  const renderRuleEditor = (kind: DeliveryNumberKind) => {
    const rule = draft[kind];
    const isCert = kind === 'certificate';
    const preview = previewNextNumber(kind, rule);
    const defaultRule = createDefaultNumberingRules()[kind];

    return (
      <div
        key={kind}
        className={`p-3.5 rounded-xl border space-y-3 ${sectionClass}`}
        data-testid={`numbering-rule-${kind}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold">
              {isCert
                ? isKo
                  ? '문서번호 규칙 (Certificate No.)'
                  : 'Certificate No. Rule'
                : isKo
                ? '주문번호 규칙 (Order No.)'
                : 'Order No. Rule'}
            </h4>
            <p className={`text-[11px] ${mutedText}`}>
              {isCert
                ? isKo
                  ? '출고 검수서 고유 문서번호 형식을 매장 기준에 맞게 지정합니다.'
                  : 'Configure how delivery certificate numbers are formatted.'
                : isKo
                ? '주문번호 자동 생성 여부 및 규칙을 매장 기준으로 지정합니다.'
                : 'Configure auto-generated order number format for your shop.'}
            </p>
          </div>
          {!isCert && (
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={rule.enabled}
                onChange={(e) => updateRule(kind, { enabled: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{isKo ? '자동 생성 사용' : 'Auto-generate'}</span>
            </label>
          )}
        </div>

        <div className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${isLight ? 'bg-indigo-50/70 border-indigo-200' : 'bg-indigo-500/10 border-indigo-400/25'}`}>
          <span className={`text-[11px] font-semibold ${isLight ? 'text-indigo-900' : 'text-indigo-200'}`}>
            {isKo ? '미리보기 (다음 발급 번호)' : 'Preview (Next Number)'}
          </span>
          <span
            className={`font-mono text-xs font-bold ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}
            data-testid={`numbering-preview-${kind}`}
          >
            {isCert || rule.enabled ? preview : isKo ? '비활성 (직접 입력)' : 'Disabled (manual)'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="space-y-1">
            <span className={`text-[11px] font-semibold ${mutedText}`}>
              {isKo ? '접두어 ({PREFIX})' : 'Prefix ({PREFIX})'}
            </span>
            <input
              type="text"
              className={`${inputClass} font-mono`}
              value={rule.prefix}
              placeholder={defaultRule.prefix}
              maxLength={16}
              onChange={(e) => updateRule(kind, { prefix: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className={`text-[11px] font-semibold ${mutedText}`}>
              {isKo ? '다음 일련번호' : 'Next Seq.'}
            </span>
            <input
              type="number"
              min={1}
              max={999999}
              className={`${inputClass} font-mono`}
              value={rule.nextSeq}
              onChange={(e) =>
                updateRule(kind, {
                  nextSeq: Math.max(1, Math.min(999999, Math.floor(Number(e.target.value) || 1)))
                })
              }
            />
          </label>
          <label className="space-y-1">
            <span className={`text-[11px] font-semibold ${mutedText}`}>
              {isKo ? '일련번호 자릿수' : 'Seq. Digits'}
            </span>
            <select
              className={inputClass}
              value={rule.seqDigits}
              onChange={(e) => updateRule(kind, { seqDigits: Number(e.target.value) || 3 })}
            >
              {[2, 3, 4, 5, 6].map((d) => (
                <option key={d} value={d}>
                  {d} {isKo ? '자리' : 'digits'} ({String(1).padStart(d, '0')})
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className={`text-[11px] font-semibold ${mutedText}`}>
            {isKo ? '번호 패턴' : 'Format Pattern'}
          </span>
          <input
            type="text"
            className={`${inputClass} font-mono`}
            value={rule.pattern}
            placeholder={defaultRule.pattern}
            maxLength={60}
            onChange={(e) => updateRule(kind, { pattern: e.target.value })}
          />
        </label>

        <div className="space-y-1.5">
          <div className={`text-[11px] font-semibold ${mutedText}`}>
            {isKo ? '클릭하여 토큰 추가:' : 'Click to insert token:'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DELIVERY_NUMBER_TOKENS.map((token) => (
              <button
                key={`${kind}-${token}`}
                type="button"
                onClick={() => appendToken(kind, token)}
                className={chipBtnClass}
              >
                {token}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {RULE_PRESETS[kind].map((preset) => (
            <button
              key={`${kind}-${preset.pattern}`}
              type="button"
              onClick={() => updateRule(kind, { pattern: preset.pattern })}
              className={
                isLight
                  ? 'px-2 py-1 rounded-md border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium cursor-pointer transition-colors'
                  : 'px-2 py-1 rounded-md border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 text-[11px] font-medium cursor-pointer transition-colors'
              }
            >
              {isKo ? preset.labelKo : preset.labelEn}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={rule.autoIncrement}
              onChange={(e) => updateRule(kind, { autoIncrement: e.target.checked })}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>{isKo ? '발급/저장 시 번호 자동 증가' : 'Auto-increment on issue/save'}</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={rule.resetSeqDaily}
              onChange={(e) => updateRule(kind, { resetSeqDaily: e.target.checked })}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>{isKo ? '매일 1번부터 초기화' : 'Reset sequence daily'}</span>
          </label>
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="delivery-numbering-rules-modal"
      role="dialog"
      aria-modal="true"
      aria-label={isKo ? '문서번호 · 주문번호 · 파일명 규칙 설정' : 'Numbering & Filename Rules'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-2xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${panelClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0 ${
            isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-slate-900/95'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Hash className={`w-4 h-4 shrink-0 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
            <h3 className="text-sm font-bold truncate">
              {isKo ? '매장 문서번호 · 주문번호 · 파일명 규칙 설정' : 'Shop Numbering & Filename Rules'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={secondaryBtnClass}
            aria-label={isKo ? '닫기' : 'Close'}
          >
            <X className="w-3.5 h-3.5" />
            <span>{isKo ? '닫기' : 'Close'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {renderRuleEditor('certificate')}
          {renderRuleEditor('order')}

          {/* Delivery Report Filename Rule Editor */}
          <div
            className={`p-3.5 rounded-xl border space-y-3 ${sectionClass}`}
            data-testid="filename-rule-editor"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <FileText className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
                <div>
                  <h4 className="text-xs font-bold">
                    {isKo ? '출고 검수서 생성 파일 이름 규칙' : 'Generated Report Filename Rule'}
                  </h4>
                  <p className={`text-[11px] ${mutedText}`}>
                    {isKo
                      ? 'PDF·HTML 저장 시 자동으로 붙는 파일 이름 형식을 매장 기준으로 미리 설정합니다.'
                      : 'Preset how PDF/HTML delivery report filenames are generated on save.'}
                  </p>
                </div>
              </div>
            </div>

            <div className={`px-3 py-2 rounded-lg border space-y-1 ${isLight ? 'bg-indigo-50/70 border-indigo-200' : 'bg-indigo-500/10 border-indigo-400/25'}`}>
              <div className={`text-[10.5px] font-semibold ${isLight ? 'text-indigo-900' : 'text-indigo-200'}`}>
                {isKo ? '생성 파일 이름 미리보기' : 'Filename Preview'}
              </div>
              <div
                className={`font-mono text-xs font-bold break-all ${isLight ? 'text-indigo-700' : 'text-indigo-300'}`}
                data-testid="filename-rule-preview"
              >
                {previewDeliveryFilename(currentFilenameRule, sampleContext, 'pdf', isKo)}
              </div>
              <div className={`font-mono text-[10.5px] break-all ${mutedText}`}>
                {previewDeliveryFilename(currentFilenameRule, sampleContext, 'html', isKo)}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className={`text-[11px] font-semibold ${mutedText}`}>
                  {isKo ? '접두어 ({PREFIX})' : 'Prefix ({PREFIX})'}
                </span>
                <input
                  id="filename-rule-prefix-input"
                  type="text"
                  className={`${inputClass}`}
                  value={currentFilenameRule.prefix}
                  maxLength={24}
                  placeholder={isKo ? '출고검수서' : 'PC_Delivery_Report'}
                  onChange={(e) => updateFilenameRule({ prefix: e.target.value })}
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className={`text-[11px] font-semibold ${mutedText}`}>
                  {isKo ? '구분자' : 'Separator'}
                </span>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      ['_', isKo ? '밑줄 (_)' : 'Underscore (_)'],
                      ['-', isKo ? '하이픈 (-)' : 'Hyphen (-)'],
                      [' ', isKo ? '공백 ( )' : 'Space ( )']
                    ] as Array<[DeliveryFilenameSeparator, string]>
                  ).map(([sep, label]) => (
                    <button
                      key={sep}
                      type="button"
                      onClick={() => updateFilenameRule({ separator: sep })}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                        currentFilenameRule.separator === sep
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : isLight
                          ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </label>
            </div>

            <label className="block space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '파일 이름 패턴' : 'Filename Pattern'}
              </span>
              <input
                id="filename-rule-pattern-input"
                type="text"
                className={`${inputClass} font-mono`}
                value={currentFilenameRule.pattern}
                maxLength={96}
                placeholder="{PREFIX}_{DATE}_{CUSTOMER}_{CERT}"
                onChange={(e) => updateFilenameRule({ pattern: e.target.value })}
              />
            </label>

            <div className="space-y-1.5">
              <div className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '클릭하여 토큰 추가 (빈 값은 자동 생략):' : 'Click to insert token (empty values omitted):'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DELIVERY_FILENAME_TOKENS.map((token) => (
                  <button
                    key={`fn-${token}`}
                    type="button"
                    onClick={() => appendFilenameToken(token)}
                    className={chipBtnClass}
                  >
                    {token}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {DELIVERY_FILENAME_PRESETS.map((preset) => (
                <button
                  key={`fn-preset-${preset.id}`}
                  type="button"
                  onClick={() => updateFilenameRule({ pattern: preset.pattern })}
                  className={
                    isLight
                      ? 'px-2 py-1 rounded-md border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium cursor-pointer transition-colors'
                      : 'px-2 py-1 rounded-md border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 text-[11px] font-medium cursor-pointer transition-colors'
                  }
                >
                  {isKo ? preset.labelKo : preset.labelEn}
                </button>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={applyImmediately}
              onChange={(e) => setApplyImmediately(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>
              {isKo
                ? '저장 시 현재 작성 중인 검수서의 문서번호/주문번호에도 즉시 적용'
                : 'Apply new rules immediately to the current draft'}
            </span>
          </label>
        </div>

        <div
          className={`px-4 py-3 border-t flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-slate-900/95'
          }`}
        >
          <button type="button" onClick={handleResetDefaults} className={secondaryBtnClass}>
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isKo ? '기본 규칙 복원' : 'Reset Defaults'}</span>
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className={secondaryBtnClass}>
              {isKo ? '취소' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isKo ? '규칙 저장' : 'Save Rules'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeliveryNumberingRulesModal;
