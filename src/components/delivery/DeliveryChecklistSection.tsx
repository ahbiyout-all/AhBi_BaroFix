import React from 'react';
import {
  CheckCircle2,
  EyeOff,
  FileText,
  Plus,
  Save,
  SlidersHorizontal,
  X
} from 'lucide-react';
import {
  DELIVERY_CATEGORY_META,
  DELIVERY_CHECKLIST_PRESETS,
  getChecklistItemNotePresets,
  type DeliveryCheckItem,
  type DeliveryCheckStatus,
  type DeliveryChecklistPreset,
  type DeliveryVerdictSummary
} from '@/services/deliveryInspectionService';

interface DeliveryChecklistSectionProps {
  isKo: boolean;
  isLight: boolean;
  cardClass: string;
  mutedText: string;
  secondaryBtnClass: string;
  verdict: DeliveryVerdictSummary;
  activeChecklist: DeliveryCheckItem[];
  excludedChecklist: DeliveryCheckItem[];
  savedExcludedIds: string[];
  bulkStatus: DeliveryCheckStatus;
  bulkScope: 'pending' | 'all';
  onBulkStatusChange: (status: DeliveryCheckStatus) => void;
  onBulkScopeChange: (scope: 'pending' | 'all') => void;
  onApplyBulkStatus: (overrideStatus?: DeliveryCheckStatus, overrideScope?: 'pending' | 'all') => void;
  customPresets: DeliveryChecklistPreset[];
  presetOnlyPending: boolean;
  onPresetOnlyPendingChange: (v: boolean) => void;
  showSavePresetForm: boolean;
  onToggleSavePresetForm: () => void;
  newPresetName: string;
  onNewPresetNameChange: (name: string) => void;
  onApplyPreset: (preset: DeliveryChecklistPreset) => void;
  onSaveCustomPreset: () => void;
  onDeleteCustomPreset: (id: string, name: string) => void;
  onFillDefaultNotes: () => void;
  onSetItemStatus: (id: string, status: DeliveryCheckStatus) => void;
  onSetItemNote: (id: string, note: string) => void;
  onToggleItemExcluded: (id: string, label: string, excluded: boolean) => void;
  onSaveExcludedDefaults: () => void;
  onRestoreAllExcluded: () => void;
  statusButtons: Array<{
    value: DeliveryCheckStatus;
    labelKo: string;
    labelEn: string;
    activeClass: string;
  }>;
}

export const DeliveryChecklistSection: React.FC<DeliveryChecklistSectionProps> = ({
  isKo,
  isLight,
  cardClass,
  mutedText,
  secondaryBtnClass,
  verdict,
  activeChecklist,
  excludedChecklist,
  savedExcludedIds,
  bulkStatus,
  bulkScope,
  onBulkStatusChange,
  onBulkScopeChange,
  onApplyBulkStatus,
  customPresets,
  presetOnlyPending,
  onPresetOnlyPendingChange,
  showSavePresetForm,
  onToggleSavePresetForm,
  newPresetName,
  onNewPresetNameChange,
  onApplyPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onFillDefaultNotes,
  onSetItemStatus,
  onSetItemNote,
  onToggleItemExcluded,
  onSaveExcludedDefaults,
  onRestoreAllExcluded,
  statusButtons
}) => (
  <div className={`p-4 rounded-2xl border space-y-3 ${cardClass}`}>
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
      <div className="space-y-0.5">
        <h3 className="text-sm font-bold">
          {isKo
            ? `출고 검수 체크리스트 (${verdict.completedCount}/${verdict.totalCount} 완료)`
            : `Inspection Checklist (${verdict.completedCount}/${verdict.totalCount} done)`}
        </h3>
        <p className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
          {isKo
            ? `정상 ${verdict.passCount} · 불량 ${verdict.failCount} · 해당없음 ${verdict.naCount} · 미확인 ${verdict.pendingCount}${
                excludedChecklist.length > 0 ? ` · 제외 ${excludedChecklist.length}` : ''
              }`
            : `Pass ${verdict.passCount} · Fail ${verdict.failCount} · N/A ${verdict.naCount} · Pending ${verdict.pendingCount}${
                excludedChecklist.length > 0 ? ` · Excluded ${excludedChecklist.length}` : ''
              }`}
        </p>
      </div>

      <div
        data-testid="delivery-bulk-action-bar"
        className="flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          disabled={verdict.pendingCount === 0}
          onClick={() => onApplyBulkStatus('pass', 'pending')}
          className={secondaryBtnClass}
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          <span>{isKo ? '남은 항목 정상' : 'Pending → Pass'}</span>
        </button>
        <button
          type="button"
          disabled={verdict.pendingCount === 0}
          onClick={() => onApplyBulkStatus('na', 'pending')}
          className={secondaryBtnClass}
        >
          <span>{isKo ? '남은 항목 해당없음' : 'Pending → N/A'}</span>
        </button>

        <div
          className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
          }`}
        >
          <select
            aria-label={isKo ? '일괄 적용 상태' : 'Bulk target status'}
            data-testid="delivery-bulk-status-select"
            value={bulkStatus}
            onChange={(e) => onBulkStatusChange(e.target.value as DeliveryCheckStatus)}
            className={`px-2 py-1 rounded border text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
              isLight
                ? 'bg-white border-slate-300 text-slate-800'
                : 'bg-slate-900 border-white/15 text-slate-100'
            }`}
          >
            <option value="pass">{isKo ? '정상' : 'PASS'}</option>
            <option value="na">{isKo ? '해당없음' : 'N/A'}</option>
            <option value="fail">{isKo ? '불량/조치필요' : 'FAIL'}</option>
            <option value="pending">{isKo ? '대기(미확인)' : 'PENDING'}</option>
          </select>
          <select
            aria-label={isKo ? '일괄 적용 범위' : 'Bulk target scope'}
            data-testid="delivery-bulk-scope-select"
            value={bulkScope}
            onChange={(e) => onBulkScopeChange(e.target.value as 'pending' | 'all')}
            className={`px-2 py-1 rounded border text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
              isLight
                ? 'bg-white border-slate-300 text-slate-800'
                : 'bg-slate-900 border-white/15 text-slate-100'
            }`}
          >
            <option value="pending">
              {isKo ? `미확인만 (${verdict.pendingCount})` : `Pending (${verdict.pendingCount})`}
            </option>
            <option value="all">
              {isKo ? `전체 (${verdict.totalCount})` : `All (${verdict.totalCount})`}
            </option>
          </select>
          <button
            type="button"
            data-testid="delivery-bulk-apply-button"
            onClick={() => onApplyBulkStatus()}
            className={`px-2.5 py-1 rounded text-[11px] font-bold text-white cursor-pointer transition-colors ${
              bulkStatus === 'fail'
                ? 'bg-rose-600 hover:bg-rose-500'
                : bulkStatus === 'na'
                ? 'bg-slate-600 hover:bg-slate-500'
                : bulkStatus === 'pending'
                ? 'bg-amber-600 hover:bg-amber-500'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {isKo ? '일괄 적용' : 'Apply'}
          </button>
        </div>
      </div>
    </div>

    {/* Checklist Presets Bar */}
    <div
      data-testid="delivery-checklist-presets-bar"
      className={`p-3 rounded-xl border space-y-2 ${
        isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-950/45 border-white/10'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className={`w-3.5 h-3.5 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
          <span className="text-[11px] font-bold">
            {isKo ? '체크리스트 프리셋' : 'Checklist Presets'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className={`inline-flex items-center gap-1.5 text-[11px] cursor-pointer ${mutedText}`}>
            <input
              type="checkbox"
              checked={presetOnlyPending}
              onChange={(e) => onPresetOnlyPendingChange(e.target.checked)}
              className="rounded border-slate-400 text-indigo-600 focus:ring-indigo-500/40"
            />
            <span>{isKo ? '미확인 항목만 적용' : 'Pending items only'}</span>
          </label>
          <button
            type="button"
            data-testid="delivery-fill-default-notes-btn"
            onClick={onFillDefaultNotes}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
              isLight
                ? 'bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                : 'bg-slate-900 border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/40'
            }`}
          >
            <FileText className="w-3 h-3" />
            <span>{isKo ? '빈 메모 대표값 채우기' : 'Fill Default Notes'}</span>
          </button>
          <button
            type="button"
            data-testid="delivery-save-preset-toggle"
            onClick={onToggleSavePresetForm}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
              isLight
                ? 'bg-white border-indigo-300 text-indigo-700 hover:bg-indigo-50'
                : 'bg-slate-900 border-indigo-500/40 text-indigo-300 hover:bg-indigo-950/50'
            }`}
          >
            <Plus className="w-3 h-3" />
            <span>{isKo ? '현재 상태 저장' : 'Save Current'}</span>
          </button>
        </div>
      </div>

      {showSavePresetForm && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <input
            type="text"
            data-testid="delivery-custom-preset-name"
            value={newPresetName}
            maxLength={40}
            placeholder={isKo ? '프리셋 이름 (예: 게이밍 조립 표준)' : 'Preset name'}
            onChange={(e) => onNewPresetNameChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSaveCustomPreset();
            }}
            className={`flex-1 min-w-[180px] px-2.5 py-1 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
              isLight
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-slate-900 border-white/15 text-slate-100'
            }`}
          />
          <button
            type="button"
            data-testid="delivery-custom-preset-save-btn"
            onClick={onSaveCustomPreset}
            className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer"
          >
            {isKo ? '저장' : 'Save'}
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleSavePresetForm();
              onNewPresetNameChange('');
            }}
            className={`px-2 py-1 rounded-lg border text-[11px] cursor-pointer ${
              isLight ? 'border-slate-300 text-slate-700' : 'border-white/15 text-slate-300'
            }`}
          >
            {isKo ? '취소' : 'Cancel'}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {DELIVERY_CHECKLIST_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            title={isKo ? preset.descriptionKo : preset.descriptionEn}
            onClick={() => onApplyPreset(preset)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
              preset.id === 'preset_all_pending'
                ? isLight
                  ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                  : 'bg-amber-950/30 border-amber-500/30 text-amber-300 hover:bg-amber-950/50'
                : isLight
                ? 'bg-white border-slate-300 text-slate-800 hover:bg-indigo-50 hover:border-indigo-300'
                : 'bg-slate-900 border-white/15 text-slate-200 hover:bg-indigo-950/40 hover:border-indigo-400/40'
            }`}
          >
            {isKo ? preset.nameKo : preset.nameEn}
          </button>
        ))}

        {customPresets.map((preset) => (
          <div
            key={preset.id}
            className={`inline-flex items-center rounded-lg border overflow-hidden ${
              isLight
                ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                : 'bg-indigo-950/40 border-indigo-500/40 text-indigo-200'
            }`}
          >
            <button
              type="button"
              title={isKo ? preset.descriptionKo : preset.descriptionEn}
              onClick={() => onApplyPreset(preset)}
              className="px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:bg-indigo-500/15 transition-colors"
            >
              ★ {isKo ? preset.nameKo : preset.nameEn}
            </button>
            <button
              type="button"
              aria-label={isKo ? `${preset.nameKo} 프리셋 삭제` : `Delete ${preset.nameEn}`}
              onClick={() => onDeleteCustomPreset(preset.id, isKo ? preset.nameKo : preset.nameEn)}
              className="px-1.5 py-1 border-l border-indigo-500/20 hover:bg-rose-500/20 text-rose-500 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>

    {/* Excluded Checklist Items Bar */}
    {(excludedChecklist.length > 0 || savedExcludedIds.length > 0) && (
      <div
        data-testid="delivery-excluded-items-bar"
        className={`p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
          isLight ? 'bg-amber-50/70 border-amber-200' : 'bg-amber-950/20 border-amber-500/30'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <EyeOff className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
          <span className={`text-[11px] font-bold shrink-0 ${isLight ? 'text-amber-900' : 'text-amber-200'}`}>
            {excludedChecklist.length > 0
              ? isKo
                ? `제외된 항목 (${excludedChecklist.length}개 · 판정/A4 출력에서 제외)`
                : `Excluded (${excludedChecklist.length} · omitted from verdict & print)`
              : isKo
              ? `저장된 기본 제외 설정 (${savedExcludedIds.length}개)`
              : `Saved excluded defaults (${savedExcludedIds.length})`}
          </span>
          {excludedChecklist.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`restore-item-btn-${item.id}`}
              onClick={() => onToggleItemExcluded(item.id, isKo ? item.labelKo : item.labelEn, false)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold cursor-pointer ${
                isLight
                  ? 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100'
                  : 'bg-slate-900 border-amber-500/40 text-amber-200 hover:bg-amber-950/60'
              }`}
            >
              <Plus className="w-2.5 h-2.5" />
              <span>{isKo ? item.labelKo : item.labelEn}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="delivery-save-excluded-btn"
            onClick={onSaveExcludedDefaults}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold cursor-pointer ${
              isLight
                ? 'bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                : 'bg-slate-900 border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/50'
            }`}
          >
            <Save className="w-2.5 h-2.5" />
            <span>
              {excludedChecklist.length > 0
                ? isKo
                  ? '제외 설정 기본 저장'
                  : 'Save Defaults'
                : isKo
                ? '기본 제외 해제'
                : 'Clear Defaults'}
            </span>
          </button>
          {excludedChecklist.length > 0 && (
            <button
              type="button"
              data-testid="delivery-restore-all-excluded-btn"
              onClick={onRestoreAllExcluded}
              className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-900 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              {isKo ? '모두 복원' : 'Restore All'}
            </button>
          )}
        </div>
      </div>
    )}

    <div className="space-y-2">
      {activeChecklist.length === 0 ? (
        <div
          className={`p-4 rounded-xl border text-center text-xs ${
            isLight ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-950/40 border-white/10 text-slate-400'
          }`}
        >
          {isKo
            ? '모든 체크리스트 항목이 제외되었습니다. 상단의 [모두 복원] 또는 항목 칩을 눌러 다시 포함해 주세요.'
            : 'All checklist items are excluded. Click Restore All or an item chip above to re-include items.'}
        </div>
      ) : (
        activeChecklist.map((item, idx) => {
          const catMeta = DELIVERY_CATEGORY_META[item.category];
          const notePresets = getChecklistItemNotePresets(item.id, isKo);
          const datalistId = `delivery-note-presets-${item.id}`;
          return (
            <div
              key={item.id}
              className={`p-3 rounded-xl border flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 ${
                isLight ? 'bg-slate-50/70 border-slate-200' : 'bg-slate-950/45 border-white/10'
              }`}
            >
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-[11px] font-mono tabular-nums font-bold ${mutedText}`}>
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className={`text-[10px] font-semibold ${mutedText}`}>
                    · {isKo ? catMeta.labelKo : catMeta.labelEn}
                  </span>
                  <span className="text-xs font-bold">
                    {isKo ? item.labelKo : item.labelEn}
                  </span>
                  {item.autoMeasured && (
                    <span
                      className={`text-[10px] font-mono tabular-nums ${
                        isLight ? 'text-indigo-700' : 'text-indigo-300'
                      }`}
                    >
                      · {item.autoMeasured}
                    </span>
                  )}
                </div>
                <p className={`text-[11px] ${mutedText}`}>
                  {isKo ? item.detailKo : item.detailEn}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                <div className="flex items-center gap-1">
                  {notePresets.length > 0 && (
                    <>
                      <datalist id={datalistId}>
                        {notePresets.map((presetText) => (
                          <option key={presetText} value={presetText} />
                        ))}
                      </datalist>
                      <select
                        aria-label={`${isKo ? item.labelKo : item.labelEn} ${isKo ? '메모 프리셋' : 'note preset'}`}
                        data-testid={`note-preset-select-${item.id}`}
                        defaultValue=""
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val) {
                            onSetItemNote(item.id, val);
                            e.target.value = '';
                          }
                        }}
                        className={`max-w-[116px] px-1.5 py-1 rounded-lg border text-[11px] font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer ${
                          isLight
                            ? 'bg-slate-100 border-slate-300 text-slate-700'
                            : 'bg-slate-800 border-white/15 text-slate-200'
                        }`}
                      >
                        <option value="">{isKo ? '자주 쓰는 메모' : 'Note presets'}</option>
                        {notePresets.map((presetText) => (
                          <option key={presetText} value={presetText}>
                            {presetText}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                  <input
                    type="text"
                    list={notePresets.length > 0 ? datalistId : undefined}
                    value={item.note || ''}
                    placeholder={isKo ? '메모 (선택)' : 'Note (optional)'}
                    aria-label={`${isKo ? item.labelKo : item.labelEn} ${isKo ? '메모' : 'note'}`}
                    onChange={(e) => onSetItemNote(item.id, e.target.value)}
                    className={`sm:w-44 px-2.5 py-1 rounded-lg border text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-800'
                        : 'bg-slate-900 border-white/15 text-slate-200'
                    }`}
                  />
                </div>
                <div
                  role="group"
                  aria-label={isKo ? item.labelKo : item.labelEn}
                  className="inline-flex items-center gap-1"
                >
                  {statusButtons.map((btn) => {
                    const active = item.status === btn.value;
                    return (
                      <button
                        key={btn.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSetItemStatus(item.id, btn.value)}
                        className={`px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                          active
                            ? btn.activeClass
                            : isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-900 border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {isKo ? btn.labelKo : btn.labelEn}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    data-testid={`exclude-item-btn-${item.id}`}
                    title={isKo ? '이 항목을 검수 및 A4 보고서에서 제외' : 'Exclude this item'}
                    aria-label={`${isKo ? item.labelKo : item.labelEn} ${isKo ? '제외' : 'exclude'}`}
                    onClick={() =>
                      onToggleItemExcluded(item.id, isKo ? item.labelKo : item.labelEn, true)
                    }
                    className={`ml-1 p-1 rounded-md border text-[11px] cursor-pointer transition-colors ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-400 hover:text-amber-700 hover:border-amber-300 hover:bg-amber-50'
                        : 'bg-slate-900 border-white/10 text-slate-500 hover:text-amber-300 hover:border-amber-500/40 hover:bg-amber-950/40'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  </div>
);

export default DeliveryChecklistSection;
