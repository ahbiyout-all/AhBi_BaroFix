import React from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  FileDown,
  Loader2,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Save,
  Store,
  Trash2,
  X,
  AlertCircle
} from 'lucide-react';
import { systemApi } from '@/services/systemApi';
import {
  CUSTOM_PRINT_TEMPLATE_CHANGE_EVENT,
  buildCustomPrintPdfFilename,
  calculateRepairTotal,
  createDefaultChecklistItems,
  createDefaultCustomPrintTemplate,
  formatCustomPrintHtml,
  loadCustomPrintTemplate,
  printHtmlViaHiddenIframe,
  saveCustomPrintTemplate,
  syncTemplateFromShopProfile,
  type CustomPrintOverrides,
  type CustomPrintTemplateConfig,
  type PrintDocumentType,
  type TemplateCheckStatus
} from '@/services/printTemplateService';
import {
  extractHardwarePartSerials,
  loadShopProfile
} from '@/services/deliveryInspectionService';
import { useAppStore } from '@/store/useAppStore';

interface CustomPrintTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
  isKo: boolean;
  initialDocType?: PrintDocumentType;
  seedSerials?: Array<{ partName: string; model: string; serialNo?: string }>;
  seedCustomer?: { customerName?: string; customerPhone?: string; pcTag?: string };
  seedDraftOverride?: CustomPrintTemplateConfig | null;
  seedOverrides?: CustomPrintOverrides;
  editMode?: 'template' | 'report_edit';
  sessionTitle?: string;
  onSaved?: (config: CustomPrintTemplateConfig) => void;
}

type EditorTab = 'shop' | 'checklist' | 'serials' | 'receipt';

const makeRowId = (prefix: string): string =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

export const CustomPrintTemplateModal: React.FC<CustomPrintTemplateModalProps> = ({
  isOpen,
  onClose,
  isLight,
  isKo,
  initialDocType = 'delivery',
  seedSerials,
  seedCustomer,
  seedDraftOverride,
  seedOverrides,
  editMode = 'template',
  sessionTitle,
  onSaved
}) => {
  const targetDrive = useAppStore((s) => s.targetDrive);
  const [editorTab, setEditorTab] = React.useState<EditorTab>(editMode === 'report_edit' ? 'serials' : 'shop');
  const [previewDocType, setPreviewDocType] = React.useState<PrintDocumentType>(initialDocType);
  const [draft, setDraft] = React.useState<CustomPrintTemplateConfig>(() => loadCustomPrintTemplate());
  const [confirmReset, setConfirmReset] = React.useState(false);
  const [isExportingPdf, setIsExportingPdf] = React.useState(false);
  const [isExtractingSerials, setIsExtractingSerials] = React.useState(false);
  const [notice, setNotice] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const mountedRef = React.useRef(true);
  const noticeTimerRef = React.useRef<number | null>(null);
  const resetTimerRef = React.useRef<number | null>(null);

  const flashNotice = React.useCallback((type: 'ok' | 'err', text: string) => {
    if (!mountedRef.current) return;
    setNotice({ type, text });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setNotice(null);
    }, 3500);
  }, []);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (!isOpen) return;
    if (seedDraftOverride) {
      setDraft(seedDraftOverride);
      setEditorTab('serials');
    } else {
      const loaded = loadCustomPrintTemplate();
      setDraft({
        ...loaded,
        customerName: seedCustomer?.customerName || loaded.customerName,
        customerPhone: seedCustomer?.customerPhone || loaded.customerPhone,
        pcTag: seedCustomer?.pcTag || loaded.pcTag
      });
      setEditorTab('shop');
    }
    setPreviewDocType(initialDocType);
    setConfirmReset(false);
    setNotice(null);
  }, [
    isOpen,
    initialDocType,
    seedDraftOverride,
    seedCustomer?.customerName,
    seedCustomer?.customerPhone,
    seedCustomer?.pcTag
  ]);

  React.useEffect(() => {
    if (!isOpen || seedDraftOverride) return;
    const onTplChange = () => {
      setDraft(loadCustomPrintTemplate());
    };
    window.addEventListener(CUSTOM_PRINT_TEMPLATE_CHANGE_EVENT, onTplChange);
    return () => window.removeEventListener(CUSTOM_PRINT_TEMPLATE_CHANGE_EVENT, onTplChange);
  }, [isOpen, seedDraftOverride]);

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const previewHtml = React.useMemo(() => {
    if (!isOpen) return '';
    let stampUrl: string | undefined;
    let sigUrl: string | undefined;
    try {
      const shop = loadShopProfile();
      stampUrl = shop.stampImageDataUrl;
      sigUrl = shop.signatureImageDataUrl;
    } catch {
      // ignore
    }
    return formatCustomPrintHtml(previewDocType, draft, isKo, {
      certificateNo: seedOverrides?.certificateNo,
      inspectionDate: seedOverrides?.inspectionDate,
      customerName: draft.customerName,
      customerPhone: draft.customerPhone,
      pcTag: draft.pcTag,
      stampImageDataUrl: seedOverrides?.stampImageDataUrl ?? stampUrl,
      signatureImageDataUrl: seedOverrides?.signatureImageDataUrl ?? sigUrl
    });
  }, [isOpen, previewDocType, draft, isKo, seedOverrides]);

  if (!isOpen) return null;

  const totalRepairAmount = calculateRepairTotal(draft.repairItems);

  const handleSave = () => {
    const saved = saveCustomPrintTemplate(draft);
    setDraft(saved);
    onSaved?.(saved);
    flashNotice('ok', isKo ? '커스텀 출력 템플릿을 저장했습니다.' : 'Template saved.');
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = window.setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    setConfirmReset(false);
    if (editMode === 'report_edit' && seedDraftOverride) {
      setDraft(seedDraftOverride);
      flashNotice(
        'ok',
        isKo ? '수신된 원본 보고서 내용으로 되돌렸습니다.' : 'Restored received report contents.'
      );
      return;
    }
    const fresh = createDefaultCustomPrintTemplate();
    setDraft(fresh);
    flashNotice('ok', isKo ? '기본 템플릿으로 초기화했습니다. 저장 버튼을 눌러 반영하세요.' : 'Reset to defaults.');
  };

  const handleSyncShopProfile = () => {
    try {
      const profile = loadShopProfile();
      setDraft((prev) => syncTemplateFromShopProfile(prev, profile));
      flashNotice('ok', isKo ? '설정된 매장 정보(상호·연락처·주소·보증문구)를 불러왔습니다.' : 'Loaded shop profile.');
    } catch {
      flashNotice('err', isKo ? '매장 정보를 불러오지 못했습니다.' : 'Failed to load shop profile.');
    }
  };

  const handleImportDetectedSpecs = () => {
    if (!seedSerials || seedSerials.length === 0) return;
    setDraft((prev) => ({
      ...prev,
      partSerials: seedSerials.map((s, idx) => ({
        id: makeRowId(`part_${idx}`),
        partName: s.partName,
        model: s.model,
        serialNo: s.serialNo || ''
      }))
    }));
    flashNotice('ok', isKo ? '현재 검수서의 부품 사양을 불러왔습니다. 필요 시 시리얼을 확인하세요.' : 'Imported hardware specs.');
  };

  const handleExtractHardwareSerials = async () => {
    if (isExtractingSerials) return;
    setIsExtractingSerials(true);
    try {
      const res = await extractHardwarePartSerials(targetDrive, isKo);
      if (!mountedRef.current) return;
      if (res.parts.length === 0) {
        flashNotice('err', isKo ? '부품 시리얼을 추출하지 못했습니다. 수동으로 입력해 주세요.' : 'Could not extract part serials.');
        return;
      }
      setDraft((prev) => ({
        ...prev,
        partSerials: res.parts.map((row, idx) => ({
          id: makeRowId(`ext_${idx}`),
          partName: row.partName,
          model: row.model,
          serialNo: row.serialNo
        }))
      }));
      const foundSerialCount = res.parts.filter((p) => p.serialNo.trim().length > 0).length;
      flashNotice(
        'ok',
        isKo
          ? `부품 ${res.parts.length}종 사양 및 시리얼 ${foundSerialCount}건 자동 추출 완료${res.source === 'preview' ? ' (미리보기)' : ''}`
          : `Extracted ${res.parts.length} hardware part(s) (${foundSerialCount} with S/N).`
      );
    } catch {
      if (!mountedRef.current) return;
      flashNotice('err', isKo ? '하드웨어 시리얼 추출 중 오류가 발생했습니다.' : 'Hardware serial extraction failed.');
    } finally {
      if (mountedRef.current) setIsExtractingSerials(false);
    }
  };

  const handlePrintNow = () => {
    if (editMode !== 'report_edit') {
      const saved = saveCustomPrintTemplate(draft);
      onSaved?.(saved);
    }
    const ok = printHtmlViaHiddenIframe(previewHtml);
    if (ok) {
      flashNotice(
        'ok',
        previewDocType === 'receipt'
          ? isKo ? '수리 내역 영수증 인쇄 창을 열었습니다.' : 'Opened receipt print dialog.'
          : isKo ? '출고 검수서 인쇄 창을 열었습니다.' : 'Opened delivery report print dialog.'
      );
    } else {
      flashNotice('err', isKo ? '인쇄 창을 열지 못했습니다. PDF 저장을 이용해 주세요.' : 'Unable to open print dialog.');
    }
  };

  const handleSavePdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const filename = buildCustomPrintPdfFilename(previewDocType, draft, isKo, {
        ...seedOverrides,
        customerName: draft.customerName,
        customerPhone: draft.customerPhone,
        pcTag: draft.pcTag
      });
      const res = await systemApi.exportHtmlToPdf(filename, previewHtml);
      if (!mountedRef.current || res?.canceled) return;
      if (res?.success) {
        flashNotice('ok', isKo ? 'PDF 파일로 저장했습니다.' : 'Saved as PDF.');
      } else {
        flashNotice('err', res?.error || (isKo ? 'PDF 저장에 실패했습니다.' : 'Failed to save PDF.'));
      }
    } finally {
      if (mountedRef.current) setIsExportingPdf(false);
    }
  };

  const shellClass = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900 border-white/10 text-slate-100';
  const inputClass = isLight
    ? 'w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40'
    : 'w-full px-2.5 py-1.5 rounded-lg border border-white/15 bg-slate-950/70 text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40';
  const subTextClass = isLight ? 'text-slate-600' : 'text-slate-400';
  const borderClass = isLight ? 'border-slate-200' : 'border-white/10';
  const subtleBtnClass = isLight
    ? 'border border-slate-300 text-slate-700 hover:bg-slate-100'
    : 'border border-white/15 text-slate-200 hover:bg-white/10';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-label={isKo ? '커스텀 출력 템플릿 설정 및 미리보기' : 'Custom Print Template & Preview'}
      data-testid="custom-print-template-modal"
    >
      <div className={`w-full max-w-7xl h-[92vh] rounded-2xl border flex flex-col overflow-hidden shadow-2xl ${shellClass}`}>
        {/* Header */}
        <div className={`px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${borderClass}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <Store className="w-5 h-5 text-indigo-500 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                {sessionTitle ||
                  (editMode === 'report_edit'
                    ? isKo ? '수신 보고서 편집 · 바로 인쇄' : 'Edit Received Report & Print'
                    : isKo ? '출고 검수서 · 수리 영수증 커스텀 템플릿' : 'Custom Delivery Report & Receipt Template')}
              </h2>
              <p className={`text-[11px] truncate ${subTextClass}`}>
                {editMode === 'report_edit'
                  ? isKo
                    ? '수신된 고객·부품 시리얼·수리 내역을 편집한 뒤 바로 인쇄하거나 PDF로 저장합니다. (기존 기본 양식은 덮어쓰지 않음)'
                    : 'Edit received customer, hardware serials, and repair items before printing or saving PDF.'
                  : isKo
                  ? '상호명, 연락처, 점검 항목, 부품 시리얼, 수리 내역을 편집하고 A4 또는 80mm 영수증으로 즉시 인쇄합니다.'
                  : 'Customize shop details, checklist, part serials, and repair items with live A4 / 80mm preview.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              id="tpl-reset-btn"
              onClick={handleReset}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                confirmReset
                  ? 'bg-rose-600 text-white border border-rose-500'
                  : subtleBtnClass
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{confirmReset ? (isKo ? '초기화 확인' : 'Confirm Reset') : (isKo ? '기본값' : 'Reset')}</span>
            </button>
            {editMode !== 'report_edit' && (
              <button
                type="button"
                id="tpl-save-btn"
                onClick={handleSave}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${subtleBtnClass}`}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isKo ? '저장' : 'Save'}</span>
              </button>
            )}
            <button
              type="button"
              id="tpl-export-pdf-btn"
              disabled={isExportingPdf}
              onClick={() => void handleSavePdf()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-50 cursor-pointer"
            >
              {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
              <span>{isKo ? 'PDF 저장' : 'PDF'}</span>
            </button>
            <button
              type="button"
              id="tpl-print-now-btn"
              onClick={handlePrintNow}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isKo ? '바로 인쇄' : 'Print'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isKo ? '닫기' : 'Close'}
              className={`p-1.5 rounded-lg cursor-pointer ${isLight ? 'hover:bg-slate-100 text-slate-600' : 'hover:bg-white/10 text-slate-300'}`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className={`mx-4 mt-2.5 flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              notice.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
            }`}
          >
            {notice.type === 'ok' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Editor Pane */}
          <div className={`w-full lg:w-[46%] flex flex-col border-b lg:border-b-0 lg:border-r min-h-0 ${borderClass}`}>
            {/* Sub-tabs */}
            <div className={`px-3 py-2 border-b flex items-center gap-1 overflow-x-auto ${borderClass}`}>
              {(
                [
                  ['shop', isKo ? '매장·양식' : 'Shop', Store],
                  ['checklist', isKo ? '점검 항목' : 'Checklist', ClipboardCheck],
                  ['serials', isKo ? '부품 시리얼' : 'Serials', Cpu],
                  ['receipt', isKo ? '수리·영수증' : 'Receipt', Receipt]
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEditorTab(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    editorTab === id
                      ? 'bg-indigo-600 text-white'
                      : isLight
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Editor Fields */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {editorTab === 'shop' && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{isKo ? '매장 기본 정보' : 'Shop Details'}</span>
                    <button
                      type="button"
                      onClick={handleSyncShopProfile}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${subtleBtnClass}`}
                    >
                      <RefreshCw className="w-3 h-3" />
                      {isKo ? '기존 매장정보 불러오기' : 'Load Shop Profile'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '상호명' : 'Shop Name'}</span>
                      <input
                        id="tpl-shop-name-input"
                        type="text"
                        value={draft.shopName}
                        onChange={(e) => setDraft((p) => ({ ...p, shopName: e.target.value }))}
                        className={inputClass}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '사업자등록번호 (선택)' : 'Business Reg. No'}</span>
                      <input
                        type="text"
                        value={draft.businessRegNo}
                        onChange={(e) => setDraft((p) => ({ ...p, businessRegNo: e.target.value }))}
                        placeholder="000-00-00000"
                        className={inputClass}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '연락처 / AS 전화' : 'Contact Phone'}</span>
                      <input
                        id="tpl-contact-phone-input"
                        type="text"
                        value={draft.contactPhone}
                        onChange={(e) => setDraft((p) => ({ ...p, contactPhone: e.target.value }))}
                        className={inputClass}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '담당 기사 / 대표자' : 'Technician / Owner'}</span>
                      <input
                        type="text"
                        value={draft.technicianName}
                        onChange={(e) => setDraft((p) => ({ ...p, technicianName: e.target.value }))}
                        className={inputClass}
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '매장 주소' : 'Address'}</span>
                    <input
                      type="text"
                      value={draft.address}
                      onChange={(e) => setDraft((p) => ({ ...p, address: e.target.value }))}
                      className={inputClass}
                    />
                  </label>

                  <div className={`pt-3 border-t space-y-3 ${borderClass}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold">{isKo ? '출력 용지 규격' : 'Paper Format'}</span>
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            ['a4', isKo ? 'A4 표준 문서' : 'A4 Sheet'],
                            ['receipt_80mm', isKo ? '80mm 감열 영수증' : '80mm Thermal']
                          ] as const
                        ).map(([fmt, label]) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => setDraft((p) => ({ ...p, paperFormat: fmt }))}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              draft.paperFormat === fmt
                                ? 'bg-indigo-600 text-white'
                                : subtleBtnClass
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '출고 검수서 제목' : 'Delivery Title'}</span>
                        <input
                          type="text"
                          value={draft.documentTitleDelivery}
                          onChange={(e) => setDraft((p) => ({ ...p, documentTitleDelivery: e.target.value }))}
                          className={inputClass}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '수리 영수증 제목' : 'Receipt Title'}</span>
                        <input
                          type="text"
                          value={draft.documentTitleReceipt}
                          onChange={(e) => setDraft((p) => ({ ...p, documentTitleReceipt: e.target.value }))}
                          className={inputClass}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {(
                        [
                          ['showPartSerials', isKo ? '부품 시리얼 표 표시' : 'Show Part Serials'],
                          ['showChecklist', isKo ? '점검 항목 표 표시' : 'Show Checklist'],
                          ['showRepairItems', isKo ? '수리·금액 내역 표시' : 'Show Repair Items'],
                          ['showSignatureBox', isKo ? '서명·도장 확인란 표시' : 'Show Signature Box']
                        ] as const
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border cursor-pointer ${borderClass}`}
                        >
                          <input
                            type="checkbox"
                            checked={draft[key]}
                            onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.checked }))}
                            className="accent-indigo-600"
                          />
                          <span className="font-semibold text-[11.5px]">{label}</span>
                        </label>
                      ))}
                    </div>

                    <label className="block space-y-1">
                      <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '보증 · 유의사항 문구' : 'Warranty / Notice'}</span>
                      <textarea
                        rows={3}
                        value={draft.warrantyNotice}
                        onChange={(e) => setDraft((p) => ({ ...p, warrantyNotice: e.target.value }))}
                        className={inputClass}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className={`text-[11px] font-semibold ${subTextClass}`}>{isKo ? '하단 인사말' : 'Footer Note'}</span>
                      <input
                        type="text"
                        value={draft.footerNote}
                        onChange={(e) => setDraft((p) => ({ ...p, footerNote: e.target.value }))}
                        className={inputClass}
                      />
                    </label>
                  </div>
                </>
              )}

              {editorTab === 'checklist' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{isKo ? '출고 점검 항목 관리' : 'Inspection Checklist'}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, checklistItems: createDefaultChecklistItems() }))}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${subtleBtnClass}`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        {isKo ? '기본 항목' : 'Defaults'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            checklistItems: [
                              ...p.checklistItems,
                              { id: makeRowId('chk'), label: '', enabled: true, defaultStatus: 'pass' }
                            ]
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-indigo-600 text-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        {isKo ? '항목 추가' : 'Add'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {draft.checklistItems.map((item, idx) => (
                      <div key={item.id} className={`flex items-center gap-2 p-2 rounded-lg border ${borderClass}`}>
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              checklistItems: p.checklistItems.map((row, i) =>
                                i === idx ? { ...row, enabled: e.target.checked } : row
                              )
                            }))
                          }
                          className="accent-indigo-600 shrink-0"
                        />
                        <input
                          type="text"
                          value={item.label}
                          placeholder={isKo ? '점검 항목 내용 입력' : 'Checklist item'}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              checklistItems: p.checklistItems.map((row, i) =>
                                i === idx ? { ...row, label: e.target.value } : row
                              )
                            }))
                          }
                          className={inputClass}
                        />
                        <select
                          value={item.defaultStatus}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              checklistItems: p.checklistItems.map((row, i) =>
                                i === idx ? { ...row, defaultStatus: e.target.value as TemplateCheckStatus } : row
                              )
                            }))
                          }
                          className={`w-24 shrink-0 px-2 py-1.5 rounded-lg border text-xs ${
                            isLight ? 'border-slate-300 bg-white text-slate-900' : 'border-white/15 bg-slate-950 text-white'
                          }`}
                        >
                          <option value="pass">{isKo ? '합격' : 'PASS'}</option>
                          <option value="fail">{isKo ? '불량' : 'FAIL'}</option>
                          <option value="na">{isKo ? '해당없음' : 'N/A'}</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              checklistItems: p.checklistItems.filter((_, i) => i !== idx)
                            }))
                          }
                          aria-label={isKo ? '삭제' : 'Delete'}
                          className={`p-1.5 rounded-lg cursor-pointer ${isLight ? 'text-slate-500 hover:text-rose-600' : 'text-slate-400 hover:text-rose-400'}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {editorTab === 'serials' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold">{isKo ? '주요 부품 사양 · 시리얼 번호' : 'Parts & Serial Numbers'}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="tpl-extract-serials-btn"
                        disabled={isExtractingSerials}
                        onClick={() => void handleExtractHardwareSerials()}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer disabled:opacity-50 ${subtleBtnClass}`}
                      >
                        {isExtractingSerials ? <Loader2 className="w-3 h-3 animate-spin" /> : <Cpu className="w-3 h-3" />}
                        {isKo ? '시리얼 자동 추출' : 'Extract S/N'}
                      </button>
                      {seedSerials && seedSerials.length > 0 && (
                        <button
                          type="button"
                          onClick={handleImportDetectedSpecs}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${subtleBtnClass}`}
                        >
                          <RefreshCw className="w-3 h-3" />
                          {isKo ? '검수 사양 불러오기' : 'Import Specs'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            partSerials: [
                              ...p.partSerials,
                              { id: makeRowId('part'), partName: '', model: '', serialNo: '' }
                            ]
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-indigo-600 text-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        {isKo ? '부품 추가' : 'Add Part'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {draft.partSerials.map((part, idx) => (
                      <div key={part.id} className={`p-2.5 rounded-lg border space-y-2 ${borderClass}`}>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={part.partName}
                            placeholder={isKo ? '부품명 (예: SSD)' : 'Part name'}
                            onChange={(e) =>
                              setDraft((p) => ({
                                ...p,
                                partSerials: p.partSerials.map((row, i) =>
                                  i === idx ? { ...row, partName: e.target.value } : row
                                )
                              }))
                            }
                            className={`${inputClass} w-36 shrink-0 font-semibold`}
                          />
                          <input
                            type="text"
                            value={part.model}
                            placeholder={isKo ? '모델명 / 용량' : 'Model / Spec'}
                            onChange={(e) =>
                              setDraft((p) => ({
                                ...p,
                                partSerials: p.partSerials.map((row, i) =>
                                  i === idx ? { ...row, model: e.target.value } : row
                                )
                              }))
                            }
                            className={inputClass}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((p) => ({
                                ...p,
                                partSerials: p.partSerials.filter((_, i) => i !== idx)
                              }))
                            }
                            aria-label={isKo ? '삭제' : 'Delete'}
                            className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${isLight ? 'text-slate-500 hover:text-rose-600' : 'text-slate-400 hover:text-rose-400'}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={part.serialNo}
                          placeholder={isKo ? '시리얼 번호 (S/N)' : 'Serial Number (S/N)'}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              partSerials: p.partSerials.map((row, i) =>
                                i === idx ? { ...row, serialNo: e.target.value } : row
                              )
                            }))
                          }
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {editorTab === 'receipt' && (
                <div className="space-y-4">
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

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{isKo ? '수리 · 교체 항목 및 금액' : 'Repair Items & Pricing'}</span>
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

                  <div className="space-y-2">
                    {draft.repairItems.map((item, idx) => (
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
                            onClick={() =>
                              setDraft((p) => ({
                                ...p,
                                repairItems: p.repairItems.filter((_, i) => i !== idx)
                              }))
                            }
                            aria-label={isKo ? '삭제' : 'Delete'}
                            className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${isLight ? 'text-slate-500 hover:text-rose-600' : 'text-slate-400 hover:text-rose-400'}`}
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
                            <span className={`text-[10px] ${subTextClass}`}>{isKo ? '비고' : 'Note'}</span>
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
                    ))}
                  </div>

                  <div className={`flex items-center justify-between px-3 py-2.5 rounded-xl border font-bold text-sm ${borderClass} ${isLight ? 'bg-slate-50' : 'bg-slate-950/60'}`}>
                    <span>{isKo ? '합계 금액' : 'Total Amount'}</span>
                    <span className="font-mono tabular-nums text-indigo-500">
                      {totalRepairAmount.toLocaleString('ko-KR')}원
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Live Preview Pane */}
          <div className={`flex-1 flex flex-col min-h-0 ${isLight ? 'bg-slate-200/80' : 'bg-slate-950/85'}`}>
            <div className={`px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${isLight ? 'bg-slate-100 border-slate-300' : 'bg-slate-900/70 border-white/10'}`}>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  id="tpl-preview-delivery-btn"
                  onClick={() => setPreviewDocType('delivery')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    previewDocType === 'delivery'
                      ? 'bg-indigo-600 text-white'
                      : subtleBtnClass
                  }`}
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>{isKo ? '출고 검수서 미리보기' : 'Delivery Report'}</span>
                </button>
                <button
                  type="button"
                  id="tpl-preview-receipt-btn"
                  onClick={() => setPreviewDocType('receipt')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    previewDocType === 'receipt'
                      ? 'bg-indigo-600 text-white'
                      : subtleBtnClass
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>{isKo ? '수리 영수증 미리보기' : 'Repair Receipt'}</span>
                </button>
              </div>
              <span className={`text-[11px] font-mono font-bold ${subTextClass}`}>
                {draft.paperFormat === 'receipt_80mm'
                  ? isKo ? '용지: 80mm 감열지' : 'Format: 80mm Receipt'
                  : isKo ? '용지: A4 (210×297mm)' : 'Format: A4'}
              </span>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-5 flex justify-center items-start">
              <div
                className={`bg-white rounded-lg shadow-xl overflow-hidden border border-slate-300/80 transition-all ${
                  draft.paperFormat === 'receipt_80mm'
                    ? 'w-full max-w-[330px] min-h-[560px]'
                    : 'w-full max-w-[780px] min-h-[960px]'
                }`}
              >
                <iframe
                  title={
                    previewDocType === 'receipt'
                      ? isKo ? '수리 내역 영수증 미리보기' : 'Repair Receipt Preview'
                      : isKo ? '출고 검수서 미리보기' : 'Delivery Report Preview'
                  }
                  sandbox=""
                  srcDoc={previewHtml}
                  className={`w-full border-0 bg-white ${
                    draft.paperFormat === 'receipt_80mm' ? 'min-h-[560px] h-[680px]' : 'min-h-[960px] h-[1080px]'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomPrintTemplateModal;
