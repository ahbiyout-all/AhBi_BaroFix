import React from 'react';
import { BookmarkPlus, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  applyRepairPricePresetToItems,
  createDefaultRepairPricePresets,
  createPricePresetFromRepairItem,
  type CustomPrintTemplateConfig,
  type CustomRepairPricePreset,
  type RepairPricePresetCategory,
  type RepairTotalsSummary
} from '@/services/printTemplateService';

interface ReceiptPricingTabProps {
  draft: CustomPrintTemplateConfig;
  setDraft: React.Dispatch<React.SetStateAction<CustomPrintTemplateConfig>>;
  totalSummary: RepairTotalsSummary;
  isLight: boolean;
  isKo: boolean;
  inputClass: string;
  subTextClass: string;
  borderClass: string;
  subtleBtnClass: string;
  makeRowId: (prefix: string) => string;
  onFlashNotice: (type: 'ok' | 'err', text: string) => void;
}

const CATEGORY_LABELS: Record<RepairPricePresetCategory, { ko: string; en: string }> = {
  labor: { ko: '공임', en: 'Labor' },
  part: { ko: '부품', en: 'Part' },
  bundle: { ko: '패키지', en: 'Bundle' }
};

export const ReceiptPricingTab: React.FC<ReceiptPricingTabProps> = ({
  draft,
  setDraft,
  totalSummary,
  isLight,
  isKo,
  inputClass,
  subTextClass,
  borderClass,
  subtleBtnClass,
  makeRowId,
  onFlashNotice
}) => {
  const [presetFilter, setPresetFilter] = React.useState<'all' | RepairPricePresetCategory>('all');
  const [showAddPreset, setShowAddPreset] = React.useState(false);
  const [newPresetCategory, setNewPresetCategory] = React.useState<RepairPricePresetCategory>('labor');
  const [newPresetName, setNewPresetName] = React.useState('');
  const [newPresetPrice, setNewPresetPrice] = React.useState('30000');
  const [newPresetNote, setNewPresetNote] = React.useState('');

  const pricePresets = draft.pricePresets ?? createDefaultRepairPricePresets();
  const visiblePresets =
    presetFilter === 'all'
      ? pricePresets
      : pricePresets.filter((p) => p.category === presetFilter);
  const showVatBreakdown = draft.includeVatBreakdown !== false;

  const handleApplyPreset = (preset: CustomRepairPricePreset) => {
    setDraft((prev) => ({
      ...prev,
      repairItems: applyRepairPricePresetToItems(prev.repairItems, preset, makeRowId)
    }));
    onFlashNotice(
      'ok',
      isKo
        ? `'${preset.name}' 항목을 수리 내역에 반영했습니다.`
        : `Added '${preset.name}' to repair items.`
    );
  };

  const handleSaveNewPreset = () => {
    const trimmed = newPresetName.trim();
    if (!trimmed) {
      onFlashNotice('err', isKo ? '단가 프리셋 품목명을 입력해 주세요.' : 'Please enter a preset name.');
      return;
    }
    const price = Math.max(0, Math.round(Number(newPresetPrice) || 0));
    const created: CustomRepairPricePreset = {
      id: makeRowId('preset'),
      category: newPresetCategory,
      name: trimmed.slice(0, 120),
      unitPrice: price,
      note: newPresetNote.trim().slice(0, 80)
    };
    setDraft((prev) => ({
      ...prev,
      pricePresets: [...(prev.pricePresets ?? createDefaultRepairPricePresets()), created].slice(0, 40)
    }));
    setNewPresetName('');
    setNewPresetPrice('30000');
    setNewPresetNote('');
    setShowAddPreset(false);
    onFlashNotice(
      'ok',
      isKo
        ? `단가 프리셋 '${created.name}'을(를) 추가했습니다. 저장 시 기본값에 유지됩니다.`
        : `Added price preset '${created.name}'.`
    );
  };

  const handleDeletePreset = (presetId: string) => {
    setDraft((prev) => ({
      ...prev,
      pricePresets: (prev.pricePresets ?? createDefaultRepairPricePresets()).filter((p) => p.id !== presetId)
    }));
  };

  const handleResetPresets = () => {
    setDraft((prev) => ({
      ...prev,
      pricePresets: createDefaultRepairPricePresets()
    }));
    onFlashNotice(
      'ok',
      isKo ? '기본 공임·부품 단가 프리셋으로 복원했습니다.' : 'Restored default price presets.'
    );
  };

  const handleSaveRowAsPreset = (idx: number) => {
    const row = draft.repairItems[idx];
    if (!row) return;
    const preset = createPricePresetFromRepairItem(row, 'labor', makeRowId);
    if (!preset) {
      onFlashNotice('err', isKo ? '프리셋으로 저장할 품목명을 먼저 입력해 주세요.' : 'Enter an item name first.');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      pricePresets: [...(prev.pricePresets ?? createDefaultRepairPricePresets()), preset].slice(0, 40)
    }));
    onFlashNotice(
      'ok',
      isKo ? `'${preset.name}'을(를) 자주 쓰는 단가 프리셋에 저장했습니다.` : `Saved '${preset.name}' as preset.`
    );
  };

  return (
    <div className="space-y-4">
      {/* Customer Meta */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1">
          <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '고객명' : 'Customer'}</span>
          <input
            type="text"
            value={draft.customerName}
            onChange={(e) => setDraft((p) => ({ ...p, customerName: e.target.value }))}
            placeholder={isKo ? '홍길동' : 'Name'}
            className={inputClass}
          />
        </label>
        <label className="space-y-1">
          <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '고객 연락처' : 'Phone'}</span>
          <input
            type="text"
            value={draft.customerPhone}
            onChange={(e) => setDraft((p) => ({ ...p, customerPhone: e.target.value }))}
            placeholder="010-0000-0000"
            className={inputClass}
          />
        </label>
        <label className="space-y-1">
          <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? 'PC / 자리번호' : 'PC / Seat Tag'}</span>
          <input
            type="text"
            value={draft.pcTag}
            onChange={(e) => setDraft((p) => ({ ...p, pcTag: e.target.value }))}
            placeholder={isKo ? '예: 12번 PC' : 'e.g. PC-12'}
            className={inputClass}
          />
        </label>
      </div>

      {/* Reusable Labor & Parts Price Presets */}
      <div
        data-testid="receipt-price-presets-section"
        className={`p-3 rounded-xl border space-y-2.5 ${borderClass} ${
          isLight ? 'bg-slate-50/80' : 'bg-slate-950/45'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-bold">{isKo ? '자주 쓰는 공임 · 부품 단가 프리셋' : 'Unit-Price Presets'}</span>
            <span className={`text-[11px] font-mono tabular-nums ${subTextClass}`}>· {visiblePresets.length}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className={`inline-flex items-center p-0.5 rounded-lg border ${borderClass}`}>
              {(['all', 'labor', 'part', 'bundle'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={presetFilter === cat}
                  onClick={() => setPresetFilter(cat)}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                    presetFilter === cat
                      ? 'bg-indigo-600 text-white'
                      : isLight
                      ? 'text-slate-600 hover:bg-slate-200/70'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {cat === 'all' ? (isKo ? '전체' : 'All') : isKo ? CATEGORY_LABELS[cat].ko : CATEGORY_LABELS[cat].en}
                </button>
              ))}
            </div>
            <button
              type="button"
              data-testid="receipt-add-preset-toggle"
              onClick={() => setShowAddPreset((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${subtleBtnClass}`}
            >
              <Plus className="w-3 h-3" />
              <span>{isKo ? '프리셋 등록' : 'New Preset'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetPresets}
              title={isKo ? '기본 단가 목록으로 복원' : 'Restore defaults'}
              className={`p-1 rounded-md cursor-pointer ${subtleBtnClass}`}
              aria-label={isKo ? '기본 단가 복원' : 'Reset presets'}
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>

        {showAddPreset && (
          <div className={`p-2.5 rounded-lg border space-y-2 ${borderClass} ${isLight ? 'bg-white' : 'bg-slate-900/70'}`}>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <select
                value={newPresetCategory}
                onChange={(e) => setNewPresetCategory(e.target.value as RepairPricePresetCategory)}
                aria-label={isKo ? '프리셋 구분' : 'Preset category'}
                className={`sm:col-span-3 px-2 py-1.5 rounded-lg border text-xs ${
                  isLight ? 'border-slate-300 bg-white text-slate-900' : 'border-white/15 bg-slate-950 text-white'
                }`}
              >
                <option value="labor">{isKo ? '공임' : 'Labor'}</option>
                <option value="part">{isKo ? '부품' : 'Part'}</option>
                <option value="bundle">{isKo ? '패키지' : 'Bundle'}</option>
              </select>
              <input
                type="text"
                data-testid="receipt-preset-name-input"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                placeholder={isKo ? '품목/작업명 (예: SSD 장착 공임)' : 'Item name'}
                className={`${inputClass} sm:col-span-5`}
              />
              <input
                type="number"
                data-testid="receipt-preset-price-input"
                min={0}
                step={1000}
                value={newPresetPrice}
                onChange={(e) => setNewPresetPrice(e.target.value)}
                placeholder="30000"
                className={`${inputClass} sm:col-span-4 font-mono tabular-nums`}
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newPresetNote}
                onChange={(e) => setNewPresetNote(e.target.value)}
                placeholder={isKo ? '기본 비고 (선택, 예: 보증 1년)' : 'Default note (optional)'}
                className={inputClass}
              />
              <button
                type="button"
                data-testid="receipt-preset-save-btn"
                onClick={handleSaveNewPreset}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                {isKo ? '추가' : 'Add'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddPreset(false)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${subtleBtnClass}`}
              >
                {isKo ? '취소' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        {visiblePresets.length === 0 ? (
          <p className={`text-[11px] py-1 ${subTextClass}`}>
            {isKo ? '표시할 단가 프리셋이 없습니다.' : 'No presets in this category.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {visiblePresets.map((preset) => (
              <div
                key={preset.id}
                className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${borderClass} ${
                  isLight ? 'bg-white hover:border-indigo-300' : 'bg-slate-900/60 hover:border-indigo-500/40'
                }`}
              >
                <button
                  type="button"
                  data-testid={`receipt-apply-preset-${preset.id}`}
                  onClick={() => handleApplyPreset(preset)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                  title={isKo ? '클릭하면 내역에 추가(동일 항목은 수량 +1)' : 'Click to add or increment qty'}
                >
                  <div className="text-[11.5px] font-semibold truncate">{preset.name}</div>
                  <div className={`text-[10.5px] font-mono tabular-nums ${subTextClass}`}>
                    {isKo ? CATEGORY_LABELS[preset.category].ko : CATEGORY_LABELS[preset.category].en}
                    {' · '}
                    {preset.unitPrice.toLocaleString('ko-KR')}원
                    {preset.note ? ` · ${preset.note}` : ''}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeletePreset(preset.id)}
                  aria-label={isKo ? `${preset.name} 프리셋 삭제` : `Delete ${preset.name}`}
                  className={`p-1 rounded cursor-pointer shrink-0 ${
                    isLight ? 'text-slate-400 hover:text-rose-600' : 'text-slate-500 hover:text-rose-400'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Repair Items Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold">{isKo ? '수리 · 교체 항목 및 금액' : 'Repair Items & Pricing'}</span>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
            <input
              type="checkbox"
              data-testid="receipt-vat-toggle"
              checked={showVatBreakdown}
              onChange={(e) => setDraft((p) => ({ ...p, includeVatBreakdown: e.target.checked }))}
              className="accent-indigo-600"
            />
            <span>{isKo ? '공급가·부가세(10%) 표시' : 'Show VAT (10%)'}</span>
          </label>
          <button
            type="button"
            onClick={() =>
              setDraft((p) => ({
                ...p,
                repairItems: [
                  ...p.repairItems,
                  { id: makeRowId('rep'), name: '', qty: 1, unitPrice: 0, note: '' }
                ]
              }))
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-indigo-600 text-white cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            {isKo ? '항목 추가' : 'Add Item'}
          </button>
        </div>
      </div>

      {/* Repair Item Rows */}
      <div className="space-y-2">
        {draft.repairItems.map((item, idx) => {
          const lineAmount = Math.max(0, item.qty) * Math.max(0, item.unitPrice);
          return (
            <div key={item.id} className={`p-2.5 rounded-lg border space-y-2 ${borderClass}`}>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={item.name}
                  placeholder={isKo ? '품목 또는 작업 내역' : 'Service or part'}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      repairItems: p.repairItems.map((row, i) =>
                        i === idx ? { ...row, name: e.target.value } : row
                      )
                    }))
                  }
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => handleSaveRowAsPreset(idx)}
                  title={isKo ? '이 항목을 단가 프리셋으로 저장' : 'Save row as preset'}
                  aria-label={isKo ? '프리셋으로 저장' : 'Save as preset'}
                  className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
                    isLight ? 'text-slate-500 hover:text-indigo-600' : 'text-slate-400 hover:text-indigo-300'
                  }`}
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      repairItems: p.repairItems.filter((_, i) => i !== idx)
                    }))
                  }
                  aria-label={isKo ? '삭제' : 'Delete'}
                  className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
                    isLight ? 'text-slate-500 hover:text-rose-600' : 'text-slate-400 hover:text-rose-400'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-0.5">
                  <span className={`text-[10px] ${subTextClass}`}>{isKo ? '수량' : 'Qty'}</span>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={item.qty}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        repairItems: p.repairItems.map((row, i) =>
                          i === idx ? { ...row, qty: Math.max(1, Number(e.target.value) || 1) } : row
                        )
                      }))
                    }
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </label>
                <label className="space-y-0.5">
                  <span className={`text-[10px] ${subTextClass}`}>{isKo ? '단가 (원)' : 'Unit Price'}</span>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={item.unitPrice}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        repairItems: p.repairItems.map((row, i) =>
                          i === idx ? { ...row, unitPrice: Math.max(0, Number(e.target.value) || 0) } : row
                        )
                      }))
                    }
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </label>
                <label className="space-y-0.5">
                  <span className={`text-[10px] ${subTextClass}`}>
                    {isKo ? '비고' : 'Note'} ·{' '}
                    <span className="font-mono tabular-nums">{lineAmount.toLocaleString('ko-KR')}원</span>
                  </span>
                  <input
                    type="text"
                    value={item.note}
                    placeholder={isKo ? '예: 보증교체' : 'Note'}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        repairItems: p.repairItems.map((row, i) =>
                          i === idx ? { ...row, note: e.target.value } : row
                        )
                      }))
                    }
                    className={inputClass}
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {/* Auto-Total Summary Strip */}
      <div
        data-testid="receipt-totals-summary"
        className={`px-3.5 py-3 rounded-xl border space-y-1.5 ${borderClass} ${
          isLight ? 'bg-slate-50' : 'bg-slate-950/60'
        }`}
      >
        <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${subTextClass}`}>
          <span>
            {isKo
              ? `품목 ${totalSummary.itemCount}종 · 총 수량 ${totalSummary.totalQty}개`
              : `${totalSummary.itemCount} item(s) · Qty ${totalSummary.totalQty}`}
          </span>
          {showVatBreakdown && (
            <span>
              {isKo ? '공급가 ' : 'Supply '}
              {totalSummary.supplyValue.toLocaleString('ko-KR')}원
              {' · '}
              {isKo ? '부가세(10%) ' : 'VAT '}
              {totalSummary.vatAmount.toLocaleString('ko-KR')}원
            </span>
          )}
        </div>
        <div className="flex items-center justify-between font-bold text-sm">
          <span>{showVatBreakdown ? (isKo ? '합계 금액 (부가세 포함)' : 'Total (incl. VAT)') : (isKo ? '합계 금액' : 'Total Amount')}</span>
          <span className="font-mono tabular-nums text-indigo-500">
            {totalSummary.grandTotal.toLocaleString('ko-KR')}원
          </span>
        </div>
      </div>
    </div>
  );
};

export default ReceiptPricingTab;
