import { safeStorage } from '@/utils/safeStorage';
import {
  buildPartSerialRowsFromDeliveryData,
  formatDeliveryFilenameByRule,
  loadDeliveryFilenameRule,
  loadShopProfile,
  sanitizeShopImageDataUrl,
  saveShopProfile,
  type DeliveryCheckItem,
  type DeliveryOrderMeta,
  type DeliveryShopProfile,
  type DeliverySpecsSnapshot,
  type DeliveryStorageDevice
} from '@/services/deliveryInspectionService';

export const CUSTOM_PRINT_TEMPLATE_STORAGE_KEY = 'ahbi_custom_print_template_v1';
export const CUSTOM_PRINT_TEMPLATE_CHANGE_EVENT = 'ahbi:custom-print-template-change';

const emitCustomPrintTemplateChange = (detail?: unknown): void => {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(CUSTOM_PRINT_TEMPLATE_CHANGE_EVENT, { detail }));
  } catch {
    // ignore in restricted environments
  }
};

export type PrintPaperFormat = 'a4' | 'receipt_80mm';
export type PrintDocumentType = 'delivery' | 'receipt';
export type TemplateCheckStatus = 'pass' | 'fail' | 'na';

export interface CustomTemplateCheckItem {
  id: string;
  label: string;
  enabled: boolean;
  defaultStatus: TemplateCheckStatus;
}

export interface CustomTemplatePartSerial {
  id: string;
  partName: string;
  model: string;
  serialNo: string;
}

export interface CustomTemplateRepairItem {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  note: string;
}

export type RepairPricePresetCategory = 'labor' | 'part' | 'bundle';

export interface CustomRepairPricePreset {
  id: string;
  category: RepairPricePresetCategory;
  name: string;
  unitPrice: number;
  note: string;
}

export interface RepairTotalsSummary {
  itemCount: number;
  totalQty: number;
  grandTotal: number;
  supplyValue: number;
  vatAmount: number;
}

export interface CustomPrintTemplateConfig {
  shopName: string;
  businessRegNo: string;
  contactPhone: string;
  address: string;
  technicianName: string;
  documentTitleDelivery: string;
  documentTitleReceipt: string;
  paperFormat: PrintPaperFormat;
  showPartSerials: boolean;
  showChecklist: boolean;
  showRepairItems: boolean;
  showSignatureBox: boolean;
  includeVatBreakdown?: boolean;
  warrantyNotice: string;
  footerNote: string;
  customerName: string;
  customerPhone: string;
  pcTag: string;
  checklistItems: CustomTemplateCheckItem[];
  partSerials: CustomTemplatePartSerial[];
  repairItems: CustomTemplateRepairItem[];
  pricePresets?: CustomRepairPricePreset[];
  updatedAt?: string;
}

export interface CustomPrintOverrides {
  certificateNo?: string;
  inspectionDate?: string;
  customerName?: string;
  customerPhone?: string;
  pcTag?: string;
  stampImageDataUrl?: string;
  signatureImageDataUrl?: string;
}

const MAX_LIST_ITEMS = 40;
const MAX_SHORT_TEXT = 120;
const MAX_LONG_TEXT = 800;

export const escapePrintHtml = (input: unknown): string =>
  String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sanitizeText = (raw: unknown, maxLen: number): string =>
  String(raw ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);

const sanitizeMultilineText = (raw: unknown, maxLen: number): string =>
  String(raw ?? '')
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);

const sanitizeId = (raw: unknown, fallback: string): string => {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
  return cleaned || fallback;
};

export const sanitizePrintFilenamePart = (raw: string | undefined, maxLen = 36): string =>
  String(raw || '')
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);

export const createDefaultChecklistItems = (): CustomTemplateCheckItem[] => [
  { id: 'chk_power_boot', label: '전원 인가 및 POST/부팅 정상 여부', enabled: true, defaultStatus: 'pass' },
  { id: 'chk_cpu_temp', label: 'CPU/GPU 온도 및 쿨링팬 소음 점검', enabled: true, defaultStatus: 'pass' },
  { id: 'chk_ram_test', label: '메모리(RAM) 용량 인식 및 안정성', enabled: true, defaultStatus: 'pass' },
  { id: 'chk_storage_health', label: 'SSD/HDD 상태 및 OS 드라이브 확인', enabled: true, defaultStatus: 'pass' },
  { id: 'chk_os_driver', label: 'Windows 정품 인증 및 드라이버 설치', enabled: true, defaultStatus: 'pass' },
  { id: 'chk_net_io', label: '유/무선 네트워크 및 USB/사운드 포트', enabled: true, defaultStatus: 'pass' },
  { id: 'chk_exterior', label: '외관 스크래치·케이블 정리·최종 클리닝', enabled: true, defaultStatus: 'pass' }
];

export const createDefaultPartSerials = (): CustomTemplatePartSerial[] => [
  { id: 'part_cpu', partName: 'CPU', model: '', serialNo: '' },
  { id: 'part_mb', partName: '메인보드', model: '', serialNo: '' },
  { id: 'part_ram', partName: '메모리 (RAM)', model: '', serialNo: '' },
  { id: 'part_ssd', partName: 'SSD / NVMe', model: '', serialNo: '' },
  { id: 'part_gpu', partName: '그래픽카드 (GPU)', model: '', serialNo: '' },
  { id: 'part_psu', partName: '파워서플라이 (PSU)', model: '', serialNo: '' }
];

export const createDefaultRepairItems = (): CustomTemplateRepairItem[] => [
  { id: 'rep_diag', name: '정밀 점검 및 클리닝 공임', qty: 1, unitPrice: 30000, note: '' }
];

export const DEFAULT_REPAIR_PRICE_PRESETS: ReadonlyArray<CustomRepairPricePreset> = [
  { id: 'preset_diag_clean', category: 'labor', name: '정밀 점검 및 내부 클리닝', unitPrice: 30000, note: '기본공임' },
  { id: 'preset_os_setup', category: 'labor', name: 'Windows OS 재설치 · 드라이버 세팅', unitPrice: 50000, note: '백업별도' },
  { id: 'preset_thermal', category: 'labor', name: 'CPU/GPU 서멀구리스 재도포', unitPrice: 20000, note: '고성능서멀' },
  { id: 'preset_data_backup', category: 'labor', name: '데이터 백업 및 이관 작업', unitPrice: 40000, note: '용량별상이' },
  { id: 'preset_part_ssd1tb', category: 'part', name: 'NVMe M.2 SSD 1TB 교체', unitPrice: 130000, note: '부품+장착' },
  { id: 'preset_part_ram16', category: 'part', name: 'DDR5/DDR4 메모리 16GB 증설', unitPrice: 65000, note: '호환확인' },
  { id: 'preset_part_psu650', category: 'part', name: '파워서플라이 650W 교체', unitPrice: 85000, note: '정격출력' },
  { id: 'preset_bundle_tune', category: 'bundle', name: '조립·OS·안정화 풀 패키지', unitPrice: 100000, note: '출고검수포함' }
];

export const createDefaultRepairPricePresets = (): CustomRepairPricePreset[] =>
  DEFAULT_REPAIR_PRICE_PRESETS.map((p) => ({ ...p }));

export const createDefaultCustomPrintTemplate = (
  shopProfile?: Partial<DeliveryShopProfile>
): CustomPrintTemplateConfig => {
  const shop = shopProfile || (() => {
    try {
      return loadShopProfile();
    } catch {
      return undefined;
    }
  })();
  return {
    shopName: sanitizeText(shop?.shopName, MAX_SHORT_TEXT) || '우리동네 PC 수리·조립 센터',
    businessRegNo: '',
    contactPhone: sanitizeText(shop?.contactPhone, MAX_SHORT_TEXT) || '010-0000-0000',
    address: sanitizeText(shop?.address, MAX_SHORT_TEXT) || '',
    technicianName: sanitizeText(shop?.technicianName, MAX_SHORT_TEXT) || '',
    documentTitleDelivery: '컴퓨터 출고 검수서',
    documentTitleReceipt: '수리·출고 내역 영수증',
    paperFormat: 'a4',
    showPartSerials: true,
    showChecklist: true,
    showRepairItems: true,
    showSignatureBox: true,
    includeVatBreakdown: true,
    warrantyNotice:
      sanitizeMultilineText(shop?.warrantyTermsKo, MAX_LONG_TEXT) ||
      '출고일 기준 30일 이내 동일 증상 재발 시 무상 점검 지원 (소비자 과실·소프트웨어 바이러스 감염 제외). 부품별 제조사 보증 기간을 따릅니다.',
    footerNote: '이용해 주셔서 감사합니다. 문의 사항은 위 연락처로 연락 주세요.',
    customerName: '',
    customerPhone: '',
    pcTag: '',
    checklistItems: createDefaultChecklistItems(),
    partSerials: createDefaultPartSerials(),
    repairItems: createDefaultRepairItems(),
    pricePresets: createDefaultRepairPricePresets()
  };
};

export const normalizeCustomPrintTemplate = (
  raw: unknown
): CustomPrintTemplateConfig => {
  const fallback = createDefaultCustomPrintTemplate();
  if (!raw || typeof raw !== 'object') return fallback;
  const r = raw as Record<string, unknown>;

  const checklistItems: CustomTemplateCheckItem[] = Array.isArray(r.checklistItems)
    ? r.checklistItems
        .slice(0, MAX_LIST_ITEMS)
        .map((item, idx) => {
          const it = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const status: TemplateCheckStatus =
            it.defaultStatus === 'fail' || it.defaultStatus === 'na' ? it.defaultStatus : 'pass';
          return {
            id: sanitizeId(it.id, `chk_${idx + 1}`),
            label: sanitizeText(it.label, MAX_SHORT_TEXT),
            enabled: typeof it.enabled === 'boolean' ? it.enabled : true,
            defaultStatus: status
          };
        })
        .filter((it) => it.label.length > 0)
    : fallback.checklistItems;

  const partSerials: CustomTemplatePartSerial[] = Array.isArray(r.partSerials)
    ? r.partSerials
        .slice(0, MAX_LIST_ITEMS)
        .map((item, idx) => {
          const it = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            id: sanitizeId(it.id, `part_${idx + 1}`),
            partName: sanitizeText(it.partName, 60),
            model: sanitizeText(it.model, 80),
            serialNo: sanitizeText(it.serialNo, 80)
          };
        })
        .filter((it) => it.partName.length > 0 || it.model.length > 0 || it.serialNo.length > 0)
    : fallback.partSerials;

  const repairItems: CustomTemplateRepairItem[] = Array.isArray(r.repairItems)
    ? r.repairItems
        .slice(0, MAX_LIST_ITEMS)
        .map((item, idx) => {
          const it = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const qtyRaw = Number(it.qty);
          const priceRaw = Number(it.unitPrice);
          return {
            id: sanitizeId(it.id, `rep_${idx + 1}`),
            name: sanitizeText(it.name, MAX_SHORT_TEXT),
            qty: Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.min(999, Math.round(qtyRaw)) : 1,
            unitPrice: Number.isFinite(priceRaw) && priceRaw >= 0 ? Math.min(999_999_999, Math.round(priceRaw)) : 0,
            note: sanitizeText(it.note, 80)
          };
        })
        .filter((it) => it.name.length > 0)
    : fallback.repairItems;

  const pricePresets: CustomRepairPricePreset[] = Array.isArray(r.pricePresets)
    ? r.pricePresets
        .slice(0, MAX_LIST_ITEMS)
        .map((item, idx) => {
          const it = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const category: RepairPricePresetCategory =
            it.category === 'part' || it.category === 'bundle' ? it.category : 'labor';
          const priceRaw = Number(it.unitPrice);
          return {
            id: sanitizeId(it.id, `preset_${idx + 1}`),
            category,
            name: sanitizeText(it.name, MAX_SHORT_TEXT),
            unitPrice: Number.isFinite(priceRaw) && priceRaw >= 0 ? Math.min(999_999_999, Math.round(priceRaw)) : 0,
            note: sanitizeText(it.note, 80)
          };
        })
        .filter((it) => it.name.length > 0)
    : createDefaultRepairPricePresets();

  return {
    shopName: sanitizeText(r.shopName, MAX_SHORT_TEXT) || fallback.shopName,
    businessRegNo: sanitizeText(r.businessRegNo, 40),
    contactPhone: sanitizeText(r.contactPhone, MAX_SHORT_TEXT),
    address: sanitizeText(r.address, MAX_SHORT_TEXT),
    technicianName: sanitizeText(r.technicianName, MAX_SHORT_TEXT),
    documentTitleDelivery: sanitizeText(r.documentTitleDelivery, 60) || fallback.documentTitleDelivery,
    documentTitleReceipt: sanitizeText(r.documentTitleReceipt, 60) || fallback.documentTitleReceipt,
    paperFormat: r.paperFormat === 'receipt_80mm' ? 'receipt_80mm' : 'a4',
    showPartSerials: typeof r.showPartSerials === 'boolean' ? r.showPartSerials : true,
    showChecklist: typeof r.showChecklist === 'boolean' ? r.showChecklist : true,
    showRepairItems: typeof r.showRepairItems === 'boolean' ? r.showRepairItems : true,
    showSignatureBox: typeof r.showSignatureBox === 'boolean' ? r.showSignatureBox : true,
    includeVatBreakdown: typeof r.includeVatBreakdown === 'boolean' ? r.includeVatBreakdown : true,
    warrantyNotice: sanitizeMultilineText(r.warrantyNotice, MAX_LONG_TEXT),
    footerNote: sanitizeMultilineText(r.footerNote, 240),
    customerName: sanitizeText(r.customerName, 60),
    customerPhone: sanitizeText(r.customerPhone, 40),
    pcTag: sanitizeText(r.pcTag, 60),
    checklistItems,
    partSerials,
    repairItems,
    pricePresets,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt.slice(0, 40) : undefined
  };
};

export const loadCustomPrintTemplate = (): CustomPrintTemplateConfig => {
  try {
    const raw = safeStorage.getItem(CUSTOM_PRINT_TEMPLATE_STORAGE_KEY);
    if (!raw) return createDefaultCustomPrintTemplate();
    return normalizeCustomPrintTemplate(JSON.parse(raw));
  } catch {
    return createDefaultCustomPrintTemplate();
  }
};

export const saveCustomPrintTemplate = (
  config: CustomPrintTemplateConfig,
  options?: { syncShopProfile?: boolean }
): CustomPrintTemplateConfig => {
  const normalized = normalizeCustomPrintTemplate({
    ...config,
    updatedAt: new Date().toISOString()
  });
  safeStorage.setItem(CUSTOM_PRINT_TEMPLATE_STORAGE_KEY, JSON.stringify(normalized));
  emitCustomPrintTemplateChange(normalized);

  if (options?.syncShopProfile !== false) {
    try {
      const currentShop = loadShopProfile();
      const mergedShop: DeliveryShopProfile = {
        ...currentShop,
        shopName: normalized.shopName || currentShop.shopName,
        contactPhone: normalized.contactPhone,
        address: normalized.address,
        technicianName: normalized.technicianName,
        warrantyTermsKo: normalized.warrantyNotice || currentShop.warrantyTermsKo
      };
      const savedShop = saveShopProfile(mergedShop);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ahbi:shop-profile-change', { detail: savedShop }));
      }
    } catch {
      // ignore sync errors in restricted test environments
    }
  }
  return normalized;
};

export const syncTemplateFromShopProfile = (
  template: CustomPrintTemplateConfig,
  profile: DeliveryShopProfile
): CustomPrintTemplateConfig => ({
  ...template,
  shopName: sanitizeText(profile.shopName, MAX_SHORT_TEXT) || template.shopName,
  contactPhone: sanitizeText(profile.contactPhone, MAX_SHORT_TEXT) || template.contactPhone,
  address: sanitizeText(profile.address, MAX_SHORT_TEXT) || template.address,
  technicianName: sanitizeText(profile.technicianName, MAX_SHORT_TEXT) || template.technicianName,
  warrantyNotice: sanitizeMultilineText(profile.warrantyTermsKo, MAX_LONG_TEXT) || template.warrantyNotice
});

export const syncShopFieldsToCustomTemplateStorage = (
  profile: DeliveryShopProfile
): CustomPrintTemplateConfig | null => {
  try {
    const raw = safeStorage.getItem(CUSTOM_PRINT_TEMPLATE_STORAGE_KEY);
    if (!raw) return null;
    const current = normalizeCustomPrintTemplate(JSON.parse(raw));
    const updated = syncTemplateFromShopProfile(current, profile);
    return saveCustomPrintTemplate(updated, { syncShopProfile: false });
  } catch {
    return null;
  }
};

export interface ReceivedReportDraftSource {
  id: string;
  kind: 'delivery' | 'diagnostic' | 'audit' | string;
  title?: string;
  certificateNo?: string;
  customerName?: string;
  technicianName?: string;
  senderLabel?: string;
  sourceIp?: string;
  receivedAt?: string;
  verdict?: string;
  score?: number | null;
  summaryLine?: string;
  payload?: Record<string, unknown>;
}

export const buildTemplateDraftFromReceivedReport = (
  envelope: ReceivedReportDraftSource,
  baseTemplate?: CustomPrintTemplateConfig,
  isKo: boolean = true
): {
  draft: CustomPrintTemplateConfig;
  docType: PrintDocumentType;
  overrides: CustomPrintOverrides;
} => {
  const base = baseTemplate ? normalizeCustomPrintTemplate(baseTemplate) : loadCustomPrintTemplate();
  const payload = (envelope.payload && typeof envelope.payload === 'object' ? envelope.payload : {}) as Record<string, any>;

  // Case 1: Structured Delivery Inspection Report
  if (envelope.kind === 'delivery' && payload.order && typeof payload.order === 'object') {
    const remoteShop = (payload.shop && typeof payload.shop === 'object' ? payload.shop : {}) as Partial<DeliveryShopProfile>;
    const order = payload.order as Partial<DeliveryOrderMeta>;
    const specs = (payload.specs && typeof payload.specs === 'object' ? payload.specs : {}) as Partial<DeliverySpecsSnapshot>;
    const storageDevices = Array.isArray(payload.storageDevices)
      ? (payload.storageDevices as DeliveryStorageDevice[])
      : [];
    const checklistRaw = Array.isArray(payload.checklist)
      ? (payload.checklist as DeliveryCheckItem[])
      : [];

    const checklistItems: CustomTemplateCheckItem[] =
      checklistRaw.length > 0
        ? checklistRaw
            .filter((item) => !item.excluded)
            .slice(0, MAX_LIST_ITEMS)
            .map((item, idx) => ({
              id: sanitizeId(item.id, `chk_${idx + 1}`),
              label: sanitizeText(
                (isKo ? item.labelKo : item.labelEn) || item.labelKo || item.labelEn,
                MAX_SHORT_TEXT
              ) || `Check ${idx + 1}`,
              enabled: true,
              defaultStatus:
                item.status === 'fail' ? 'fail' : item.status === 'na' ? 'na' : 'pass'
            }))
        : base.checklistItems;

    const extractedRows = buildPartSerialRowsFromDeliveryData(specs, storageDevices, {
      isKo,
      boardSerial:
        typeof (specs as Record<string, unknown>)?.boardSerial === 'string'
          ? String((specs as Record<string, unknown>).boardSerial)
          : undefined
    });
    const partSerials: CustomTemplatePartSerial[] =
      extractedRows.length > 0
        ? extractedRows.map((row, idx) => ({
            id: `recv_part_${idx + 1}`,
            partName: sanitizeText(row.partName, 60),
            model: sanitizeText(row.model, 80),
            serialNo: sanitizeText(row.serialNo, 80)
          }))
        : base.partSerials;

    const localShop = loadShopProfile();
    const customerName = sanitizeText(order.customerName || envelope.customerName, 60);
    const customerPhone = sanitizeText(order.customerPhone, 40);
    const pcTag = sanitizeText(order.serialOrTag || order.orderNo || envelope.senderLabel, 60);

    const draft = normalizeCustomPrintTemplate({
      ...base,
      shopName: sanitizeText(remoteShop.shopName || base.shopName, MAX_SHORT_TEXT),
      contactPhone: sanitizeText(remoteShop.contactPhone || base.contactPhone, MAX_SHORT_TEXT),
      address: sanitizeText(remoteShop.address || base.address, MAX_SHORT_TEXT),
      technicianName: sanitizeText(remoteShop.technicianName || envelope.technicianName || base.technicianName, MAX_SHORT_TEXT),
      warrantyNotice: sanitizeMultilineText(remoteShop.warrantyTermsKo || base.warrantyNotice, MAX_LONG_TEXT),
      footerNote: sanitizeMultilineText(order.remarks || base.footerNote, 240),
      customerName,
      customerPhone,
      pcTag,
      checklistItems,
      partSerials
    });

    return {
      draft,
      docType: 'delivery',
      overrides: {
        certificateNo: sanitizeText(order.certificateNo || envelope.certificateNo, 48),
        inspectionDate: sanitizeText(order.inspectionDate, 32) || undefined,
        customerName,
        customerPhone,
        pcTag,
        stampImageDataUrl: sanitizeShopImageDataUrl(remoteShop.stampImageDataUrl || localShop.stampImageDataUrl),
        signatureImageDataUrl: sanitizeShopImageDataUrl(remoteShop.signatureImageDataUrl || localShop.signatureImageDataUrl)
      }
    };
  }

  // Case 2: Auto-Diagnostics or Audit Report -> Editable Delivery/Service Handover Sheet
  const telemetry = (payload.telemetry && typeof payload.telemetry === 'object' ? payload.telemetry : {}) as Record<string, any>;
  const rawIssues = Array.isArray(payload.issues) ? (payload.issues as Array<Record<string, any>>) : [];
  const specsFromDiag: Partial<DeliverySpecsSnapshot> = {
    cpuModel: sanitizeText(telemetry.cpuModel, 80),
    boardModel: sanitizeText(telemetry.boardModel, 80),
    ramSummary: sanitizeText(telemetry.ramSummary, 80),
    gpuSummary: sanitizeText(telemetry.gpuSummary, 80),
    storageSummary:
      telemetry.cTotalGb > 0
        ? `${telemetry.cFreeGb ?? ''}GB 여유 / ${telemetry.cTotalGb}GB`
        : ''
  };
  const diagPartsRaw = buildPartSerialRowsFromDeliveryData(specsFromDiag, [], { isKo });
  const partSerials: CustomTemplatePartSerial[] =
    diagPartsRaw.length > 0
      ? diagPartsRaw.map((row, idx) => ({
          id: `diag_part_${idx + 1}`,
          partName: sanitizeText(row.partName, 60),
          model: sanitizeText(row.model, 80),
          serialNo: sanitizeText(row.serialNo, 80)
        }))
      : base.partSerials;

  const checklistItems: CustomTemplateCheckItem[] =
    rawIssues.length > 0
      ? rawIssues.slice(0, 12).map((iss, idx) => ({
          id: sanitizeId(iss.id, `diag_${idx + 1}`),
          label: sanitizeText(
            (isKo ? iss.titleKo : iss.titleEn) || iss.titleKo || iss.titleEn || `Issue ${idx + 1}`,
            MAX_SHORT_TEXT
          ),
          enabled: true,
          defaultStatus: iss.severity === 'info' ? 'na' : 'fail'
        }))
      : base.checklistItems;

  const pcTag = sanitizeText(envelope.senderLabel || telemetry.boardModel || envelope.sourceIp, 60);
  const customerName = sanitizeText(envelope.customerName, 60);
  const draft = normalizeCustomPrintTemplate({
    ...base,
    customerName,
    pcTag,
    checklistItems,
    partSerials,
    footerNote: sanitizeMultilineText(envelope.summaryLine || base.footerNote, 240)
  });
  const localShop = loadShopProfile();

  return {
    draft,
    docType: 'delivery',
    overrides: {
      certificateNo: sanitizeText(envelope.certificateNo || envelope.id, 48),
      inspectionDate: envelope.receivedAt ? envelope.receivedAt.slice(0, 16).replace('T', ' ') : undefined,
      customerName,
      pcTag,
      stampImageDataUrl: localShop.stampImageDataUrl,
      signatureImageDataUrl: localShop.signatureImageDataUrl
    }
  };
};

export const calculateRepairTotal = (items: CustomTemplateRepairItem[]): number =>
  items.reduce((sum, item) => sum + Math.max(0, item.qty) * Math.max(0, item.unitPrice), 0);

export const summarizeRepairTotals = (items: CustomTemplateRepairItem[]): RepairTotalsSummary => {
  const validItems = items.filter((it) => it.name.trim().length > 0 || it.unitPrice > 0);
  const totalQty = validItems.reduce((sum, it) => sum + Math.max(0, Math.round(it.qty)), 0);
  const grandTotal = Math.round(Math.max(0, calculateRepairTotal(items)));
  const supplyValue = Math.round(grandTotal / 1.1);
  const vatAmount = Math.max(0, grandTotal - supplyValue);
  return {
    itemCount: validItems.length,
    totalQty,
    grandTotal,
    supplyValue,
    vatAmount
  };
};

export const applyRepairPricePresetToItems = (
  items: CustomTemplateRepairItem[],
  preset: CustomRepairPricePreset,
  makeId: (prefix: string) => string = (prefix) =>
    `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
): CustomTemplateRepairItem[] => {
  const targetName = sanitizeText(preset.name, MAX_SHORT_TEXT);
  if (!targetName) return items;
  const targetPrice = Math.max(0, Math.round(Number(preset.unitPrice) || 0));
  const targetNote = sanitizeText(preset.note, 80);

  const existingIdx = items.findIndex(
    (it) =>
      it.name.trim().toLowerCase() === targetName.toLowerCase() &&
      Math.round(it.unitPrice) === targetPrice
  );
  if (existingIdx >= 0) {
    return items.map((it, idx) =>
      idx === existingIdx
        ? { ...it, qty: Math.min(999, Math.max(1, it.qty) + 1) }
        : it
    );
  }
  return [
    ...items,
    {
      id: makeId('rep'),
      name: targetName,
      qty: 1,
      unitPrice: targetPrice,
      note: targetNote
    }
  ];
};

export const createPricePresetFromRepairItem = (
  item: CustomTemplateRepairItem,
  category: RepairPricePresetCategory = 'labor',
  makeId: (prefix: string) => string = (prefix) =>
    `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
): CustomRepairPricePreset | null => {
  const name = sanitizeText(item.name, MAX_SHORT_TEXT);
  if (!name) return null;
  const priceRaw = Number(item.unitPrice);
  const unitPrice = Number.isFinite(priceRaw) && priceRaw >= 0 ? Math.min(999_999_999, Math.round(priceRaw)) : 0;
  return {
    id: makeId('preset'),
    category,
    name,
    unitPrice,
    note: sanitizeText(item.note, 80)
  };
};

const formatKrw = (value: number): string =>
  `${Math.round(Math.max(0, value)).toLocaleString('ko-KR')}원`;

const formatStatusLabel = (status: TemplateCheckStatus, isKo: boolean): string => {
  if (status === 'fail') return isKo ? '불량/주의' : 'FAIL';
  if (status === 'na') return isKo ? '해당없음' : 'N/A';
  return isKo ? '합격' : 'PASS';
};

const getTodayDateLabel = (): string => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const buildPrintStyles = (format: PrintPaperFormat): string => {
  if (format === 'receipt_80mm') {
    return `
      @page { size: 80mm auto; margin: 4mm; }
      * { box-sizing: border-box; }
      body {
        font-family: "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", monospace;
        color: #000;
        background: #fff;
        margin: 0 auto;
        padding: 8px 6px;
        width: 72mm;
        max-width: 100%;
        font-size: 11px;
        line-height: 1.4;
      }
      .hdr { text-align: center; border-bottom: 1.5px dashed #111; padding-bottom: 8px; margin-bottom: 8px; }
      .shop { font-size: 15px; font-weight: 800; letter-spacing: -0.02em; }
      .doc-title { font-size: 12px; font-weight: 700; margin-top: 3px; }
      .meta-line { font-size: 10px; color: #334155; margin-top: 2px; word-break: keep-all; }
      .sec { border-top: 1px dashed #64748b; padding-top: 6px; margin-top: 7px; }
      .sec-title { font-size: 11px; font-weight: 800; margin: 0 0 4px; }
      .kv { display: flex; justify-content: space-between; gap: 6px; font-size: 10.5px; margin: 1.5px 0; }
      .kv .k { color: #475569; flex-shrink: 0; }
      .kv .v { font-weight: 600; text-align: right; word-break: break-all; }
      table { width: 100%; border-collapse: collapse; margin-top: 3px; font-size: 10px; }
      th, td { padding: 3px 2px; border-bottom: 1px dotted #cbd5e1; text-align: left; vertical-align: top; }
      th { font-weight: 700; border-bottom: 1px solid #334155; }
      td.num, th.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
      .status-pass { font-weight: 700; color: #047857; }
      .status-fail { font-weight: 800; color: #be123c; }
      .status-na { color: #64748b; }
      .total-row { display: flex; justify-content: space-between; border-top: 1.5px solid #000; border-bottom: 1.5px solid #000; padding: 5px 0; margin-top: 6px; font-size: 13px; font-weight: 800; font-variant-numeric: tabular-nums; }
      .notice { font-size: 9.5px; color: #334155; white-space: pre-wrap; margin-top: 6px; line-height: 1.38; }
      .footer { text-align: center; font-size: 10px; margin-top: 8px; padding-top: 6px; border-top: 1px dashed #64748b; }
      .sig-grid { display: flex; justify-content: space-between; gap: 8px; margin-top: 8px; font-size: 10px; }
      .sig-box { flex: 1; border: 1px solid #94a3b8; padding: 4px; text-align: center; min-height: 36px; display: flex; flex-direction: column; justify-content: space-between; }
      .sig-img { max-height: 28px; max-width: 100%; object-fit: contain; margin: 0 auto; }
    `;
  }

  return `
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
      color: #0f172a;
      background: #fff;
      margin: 0;
      padding: 4px 2px;
      font-size: 12px;
      line-height: 1.48;
    }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 2.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
    .doc-title { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; margin: 0; }
    .shop { font-size: 14px; font-weight: 800; text-align: right; }
    .meta-line { font-size: 11px; color: #475569; text-align: right; margin-top: 2px; }
    .info-grid { display: grid; grid-template-columns: repeat(2, 1fr); border: 1px solid #cbd5e1; margin-bottom: 14px; }
    .info-cell { display: flex; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; }
    .info-cell:nth-child(2n) { border-right: none; }
    .info-cell .k { width: 108px; background: #f8fafc; font-weight: 700; padding: 6px 10px; color: #334155; flex-shrink: 0; border-right: 1px solid #e2e8f0; font-size: 11px; }
    .info-cell .v { padding: 6px 10px; flex: 1; font-size: 11.5px; word-break: break-all; }
    .sec { margin-top: 14px; }
    .sec-title { font-size: 13px; font-weight: 800; margin: 0 0 6px; padding-bottom: 3px; border-bottom: 1.5px solid #334155; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: middle; }
    th { background: #f1f5f9; font-weight: 700; color: #1e293b; }
    td.num, th.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    td.center, th.center { text-align: center; white-space: nowrap; }
    .status-pass { font-weight: 700; color: #047857; }
    .status-fail { font-weight: 800; color: #be123c; }
    .status-na { color: #64748b; }
    .total-row { display: flex; justify-content: flex-end; align-items: baseline; gap: 18px; background: #f8fafc; border: 1.5px solid #0f172a; border-top: none; padding: 9px 12px; font-size: 15px; font-weight: 800; font-variant-numeric: tabular-nums; }
    .notice { margin-top: 14px; padding: 9px 12px; border: 1px solid #cbd5e1; background: #f8fafc; font-size: 11px; color: #334155; white-space: pre-wrap; }
    .sig-grid { display: flex; justify-content: flex-end; gap: 16px; margin-top: 16px; }
    .sig-box { width: 170px; border: 1px solid #94a3b8; padding: 8px 10px; min-height: 70px; display: flex; flex-direction: column; justify-content: space-between; text-align: center; font-size: 11px; }
    .sig-img { max-height: 44px; max-width: 100%; object-fit: contain; margin: 0 auto; }
    .footer { margin-top: 18px; text-align: center; font-size: 11px; color: #475569; border-top: 1px solid #e2e8f0; padding-top: 8px; }
  `;
};

const renderHeaderAndMeta = (
  docType: PrintDocumentType,
  template: CustomPrintTemplateConfig,
  isKo: boolean,
  overrides?: CustomPrintOverrides
): string => {
  const title =
    docType === 'receipt'
      ? template.documentTitleReceipt || (isKo ? '수리·출고 내역 영수증' : 'Repair & Delivery Receipt')
      : template.documentTitleDelivery || (isKo ? '컴퓨터 출고 검수서' : 'PC Delivery Inspection Report');
  const issuedAt = overrides?.inspectionDate || getTodayDateLabel();
  const certNo = overrides?.certificateNo || '';
  const customerName = overrides?.customerName ?? template.customerName;
  const customerPhone = overrides?.customerPhone ?? template.customerPhone;
  const pcTag = overrides?.pcTag ?? template.pcTag;

  if (template.paperFormat === 'receipt_80mm') {
    return `
      <div class="hdr">
        <div class="shop">${escapePrintHtml(template.shopName)}</div>
        <div class="doc-title">${escapePrintHtml(title)}</div>
        ${template.businessRegNo ? `<div class="meta-line">${isKo ? '사업자' : 'BRN'}: ${escapePrintHtml(template.businessRegNo)}</div>` : ''}
        ${template.contactPhone ? `<div class="meta-line">${isKo ? 'TEL' : 'TEL'}: ${escapePrintHtml(template.contactPhone)}</div>` : ''}
        ${template.address ? `<div class="meta-line">${escapePrintHtml(template.address)}</div>` : ''}
      </div>
      <div class="kv"><span class="k">${isKo ? '발행일시' : 'Date'}</span><span class="v">${escapePrintHtml(issuedAt)}</span></div>
      ${certNo ? `<div class="kv"><span class="k">${isKo ? '문서번호' : 'No.'}</span><span class="v">${escapePrintHtml(certNo)}</span></div>` : ''}
      ${customerName ? `<div class="kv"><span class="k">${isKo ? '고객명' : 'Customer'}</span><span class="v">${escapePrintHtml(customerName)}</span></div>` : ''}
      ${customerPhone ? `<div class="kv"><span class="k">${isKo ? '고객연락처' : 'Phone'}</span><span class="v">${escapePrintHtml(customerPhone)}</span></div>` : ''}
      ${pcTag ? `<div class="kv"><span class="k">${isKo ? 'PC/관리번호' : 'PC Tag'}</span><span class="v">${escapePrintHtml(pcTag)}</span></div>` : ''}
      ${template.technicianName ? `<div class="kv"><span class="k">${isKo ? '담당' : 'Tech'}</span><span class="v">${escapePrintHtml(template.technicianName)}</span></div>` : ''}
    `;
  }

  return `
    <div class="hdr">
      <div>
        <h1 class="doc-title">${escapePrintHtml(title)}</h1>
        ${certNo ? `<div style="font-size:11px;color:#475569;margin-top:4px;">${isKo ? '문서번호' : 'Ref No.'}: ${escapePrintHtml(certNo)}</div>` : ''}
      </div>
      <div>
        <div class="shop">${escapePrintHtml(template.shopName)}</div>
        ${template.businessRegNo ? `<div class="meta-line">${isKo ? '사업자등록번호' : 'Business Reg.'}: ${escapePrintHtml(template.businessRegNo)}</div>` : ''}
        ${template.contactPhone ? `<div class="meta-line">${isKo ? '연락처' : 'Tel'}: ${escapePrintHtml(template.contactPhone)}</div>` : ''}
        ${template.address ? `<div class="meta-line">${escapePrintHtml(template.address)}</div>` : ''}
      </div>
    </div>
    <div class="info-grid">
      <div class="info-cell"><div class="k">${isKo ? '발행 일시' : 'Issued At'}</div><div class="v">${escapePrintHtml(issuedAt)}</div></div>
      <div class="info-cell"><div class="k">${isKo ? '담당자' : 'Technician'}</div><div class="v">${escapePrintHtml(template.technicianName || '-')}</div></div>
      <div class="info-cell"><div class="k">${isKo ? '고객명' : 'Customer'}</div><div class="v">${escapePrintHtml(customerName || '-')}</div></div>
      <div class="info-cell"><div class="k">${isKo ? '고객 연락처' : 'Customer Tel'}</div><div class="v">${escapePrintHtml(customerPhone || '-')}</div></div>
      <div class="info-cell"><div class="k">${isKo ? '관리번호 / PC' : 'PC / Order Tag'}</div><div class="v">${escapePrintHtml(pcTag || '-')}</div></div>
      <div class="info-cell"><div class="k">${isKo ? '문서 구분' : 'Type'}</div><div class="v">${escapePrintHtml(docType === 'receipt' ? (isKo ? '수리·출고 영수증' : 'Repair Receipt') : (isKo ? '출고 검수서' : 'Delivery Inspection'))}</div></div>
    </div>
  `;
};

const renderPartSerialsSection = (
  template: CustomPrintTemplateConfig,
  isKo: boolean
): string => {
  if (!template.showPartSerials || template.partSerials.length === 0) return '';
  if (template.paperFormat === 'receipt_80mm') {
    return `
      <div class="sec">
        <div class="sec-title">${isKo ? '부품 사양 · 시리얼' : 'Parts & Serials'}</div>
        <table>
          <thead><tr><th>${isKo ? '부품' : 'Part'}</th><th>${isKo ? '모델 / S/N' : 'Model / S/N'}</th></tr></thead>
          <tbody>
            ${template.partSerials
              .map(
                (p) =>
                  `<tr><td>${escapePrintHtml(p.partName)}</td><td>${escapePrintHtml([p.model, p.serialNo ? `S/N:${p.serialNo}` : ''].filter(Boolean).join(' ') || '-')}</td></tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }
  return `
    <div class="sec">
      <h2 class="sec-title">${isKo ? '주요 부품 사양 및 시리얼 번호' : 'Hardware Parts & Serial Numbers'}</h2>
      <table>
        <thead>
          <tr>
            <th style="width:24%;">${isKo ? '부품 구분' : 'Part'}</th>
            <th style="width:38%;">${isKo ? '모델명 / 사양' : 'Model / Spec'}</th>
            <th style="width:38%;">${isKo ? '시리얼 번호 (S/N)' : 'Serial Number (S/N)'}</th>
          </tr>
        </thead>
        <tbody>
          ${template.partSerials
            .map(
              (p) =>
                `<tr><td><strong>${escapePrintHtml(p.partName)}</strong></td><td>${escapePrintHtml(p.model || '-')}</td><td style="font-family:monospace;">${escapePrintHtml(p.serialNo || '-')}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
};

const renderChecklistSection = (
  template: CustomPrintTemplateConfig,
  isKo: boolean
): string => {
  const activeItems = template.checklistItems.filter((item) => item.enabled);
  if (!template.showChecklist || activeItems.length === 0) return '';
  if (template.paperFormat === 'receipt_80mm') {
    return `
      <div class="sec">
        <div class="sec-title">${isKo ? '점검 항목 결과' : 'Inspection Checklist'}</div>
        <table>
          <tbody>
            ${activeItems
              .map(
                (item) =>
                  `<tr><td>${escapePrintHtml(item.label)}</td><td class="num status-${item.defaultStatus}">${escapePrintHtml(formatStatusLabel(item.defaultStatus, isKo))}</td></tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }
  return `
    <div class="sec">
      <h2 class="sec-title">${isKo ? '출고 점검 항목' : 'Delivery Inspection Checklist'}</h2>
      <table>
        <thead>
          <tr>
            <th style="width:8%;" class="center">#</th>
            <th style="width:70%;">${isKo ? '점검 항목' : 'Checklist Item'}</th>
            <th style="width:22%;" class="center">${isKo ? '결과' : 'Result'}</th>
          </tr>
        </thead>
        <tbody>
          ${activeItems
            .map(
              (item, idx) =>
                `<tr><td class="center">${idx + 1}</td><td>${escapePrintHtml(item.label)}</td><td class="center status-${item.defaultStatus}">${escapePrintHtml(formatStatusLabel(item.defaultStatus, isKo))}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
};

const renderRepairItemsSection = (
  template: CustomPrintTemplateConfig,
  isKo: boolean
): string => {
  if (!template.showRepairItems || template.repairItems.length === 0) return '';
  const summary = summarizeRepairTotals(template.repairItems);
  const showVat = template.includeVatBreakdown !== false;

  if (template.paperFormat === 'receipt_80mm') {
    return `
      <div class="sec">
        <div class="sec-title">${isKo ? '수리 · 교체 내역' : 'Service & Parts'}</div>
        <table>
          <thead><tr><th>${isKo ? '항목' : 'Item'}</th><th class="num">${isKo ? '수량' : 'Qty'}</th><th class="num">${isKo ? '금액' : 'Amt'}</th></tr></thead>
          <tbody>
            ${template.repairItems
              .map(
                (it) =>
                  `<tr><td>${escapePrintHtml(it.name)}${it.note ? `<div style="font-size:9px;color:#475569;">${escapePrintHtml(it.note)}</div>` : ''}</td><td class="num">${it.qty}</td><td class="num">${escapePrintHtml(formatKrw(it.qty * it.unitPrice))}</td></tr>`
              )
              .join('')}
          </tbody>
        </table>
        <div class="kv" style="margin-top:4px;"><span class="k">${isKo ? '품목 / 총 수량' : 'Items / Qty'}</span><span class="v">${summary.itemCount}${isKo ? '종' : ''} · ${summary.totalQty}${isKo ? '개' : ''}</span></div>
        ${
          showVat
            ? `<div class="kv"><span class="k">${isKo ? '공급가액' : 'Supply'}</span><span class="v">${escapePrintHtml(formatKrw(summary.supplyValue))}</span></div>
        <div class="kv"><span class="k">${isKo ? '부가세 (10%)' : 'VAT (10%)'}</span><span class="v">${escapePrintHtml(formatKrw(summary.vatAmount))}</span></div>`
            : ''
        }
        <div class="total-row"><span>${isKo ? '합계 금액' : 'TOTAL'}</span><span>${escapePrintHtml(formatKrw(summary.grandTotal))}</span></div>
      </div>
    `;
  }

  return `
    <div class="sec">
      <h2 class="sec-title">${isKo ? '수리 · 교체 내역 및 금액' : 'Service & Repair Breakdown'}</h2>
      <table>
        <thead>
          <tr>
            <th style="width:40%;">${isKo ? '품목 / 작업 내용' : 'Item / Service'}</th>
            <th style="width:10%;" class="center">${isKo ? '수량' : 'Qty'}</th>
            <th style="width:17%;" class="num">${isKo ? '단가' : 'Unit Price'}</th>
            <th style="width:17%;" class="num">${isKo ? '금액' : 'Amount'}</th>
            <th style="width:16%;">${isKo ? '비고' : 'Note'}</th>
          </tr>
        </thead>
        <tbody>
          ${template.repairItems
            .map(
              (it) =>
                `<tr><td>${escapePrintHtml(it.name)}</td><td class="center">${it.qty}</td><td class="num">${escapePrintHtml(formatKrw(it.unitPrice))}</td><td class="num">${escapePrintHtml(formatKrw(it.qty * it.unitPrice))}</td><td>${escapePrintHtml(it.note || '-')}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
      ${
        showVat
          ? `<div style="display:flex;justify-content:flex-end;gap:16px;padding:6px 12px;border:1px solid #cbd5e1;border-top:none;font-size:11px;color:#334155;font-variant-numeric:tabular-nums;">
        <span>${isKo ? `품목 ${summary.itemCount}종 · 총 ${summary.totalQty}개` : `${summary.itemCount} item(s) · Qty ${summary.totalQty}`}</span>
        <span>${isKo ? '공급가' : 'Supply'}: <strong>${escapePrintHtml(formatKrw(summary.supplyValue))}</strong></span>
        <span>${isKo ? '부가세(10%)' : 'VAT(10%)'}: <strong>${escapePrintHtml(formatKrw(summary.vatAmount))}</strong></span>
      </div>`
          : ''
      }
      <div class="total-row">
        <span>${showVat ? (isKo ? '합계 금액 (부가세 포함)' : 'Total Amount (incl. VAT)') : (isKo ? '합계 금액' : 'Total Amount')}</span>
        <span>${escapePrintHtml(formatKrw(summary.grandTotal))}</span>
      </div>
    </div>
  `;
};

const renderFooterAndSignature = (
  template: CustomPrintTemplateConfig,
  isKo: boolean,
  overrides?: CustomPrintOverrides
): string => {
  const safeStamp = sanitizeShopImageDataUrl(overrides?.stampImageDataUrl);
  const safeSig = sanitizeShopImageDataUrl(overrides?.signatureImageDataUrl);
  const noticeHtml = template.warrantyNotice
    ? `<div class="notice">${escapePrintHtml(template.warrantyNotice)}</div>`
    : '';
  const sigHtml = template.showSignatureBox
    ? `
      <div class="sig-grid">
        <div class="sig-box">
          <div>${isKo ? '담당자 / 매장 확인' : 'Shop / Technician'}</div>
          ${safeStamp ? `<img class="sig-img" src="${escapePrintHtml(safeStamp)}" alt="stamp" />` : `<div style="color:#94a3b8;">${isKo ? '(서명 / 인)' : '(Sign / Seal)'}</div>`}
        </div>
        <div class="sig-box">
          <div>${isKo ? '고객 인수 확인' : 'Customer Signature'}</div>
          ${safeSig ? `<img class="sig-img" src="${escapePrintHtml(safeSig)}" alt="signature" />` : `<div style="color:#94a3b8;">${isKo ? '(서명)' : '(Sign)'}</div>`}
        </div>
      </div>
    `
    : '';
  const footerHtml = template.footerNote
    ? `<div class="footer">${escapePrintHtml(template.footerNote)}</div>`
    : '';
  return `${noticeHtml}${sigHtml}${footerHtml}`;
};

export const formatCustomDeliveryCertificateHtml = (
  template: CustomPrintTemplateConfig,
  isKo: boolean = true,
  overrides?: CustomPrintOverrides
): string => {
  const body = [
    renderHeaderAndMeta('delivery', template, isKo, overrides),
    renderPartSerialsSection(template, isKo),
    renderChecklistSection(template, isKo),
    template.showRepairItems && template.repairItems.length > 0
      ? renderRepairItemsSection(template, isKo)
      : '',
    renderFooterAndSignature(template, isKo, overrides)
  ].join('\n');

  return `<!DOCTYPE html>
<html lang="${isKo ? 'ko' : 'en'}">
<head>
<meta charset="utf-8" />
<title>${escapePrintHtml(template.documentTitleDelivery || '출고 검수서')}</title>
<style>${buildPrintStyles(template.paperFormat)}</style>
</head>
<body>${body}</body>
</html>`;
};

export const formatCustomRepairReceiptHtml = (
  template: CustomPrintTemplateConfig,
  isKo: boolean = true,
  overrides?: CustomPrintOverrides
): string => {
  const body = [
    renderHeaderAndMeta('receipt', template, isKo, overrides),
    renderRepairItemsSection(template, isKo),
    renderPartSerialsSection(template, isKo),
    template.showChecklist ? renderChecklistSection(template, isKo) : '',
    renderFooterAndSignature(template, isKo, overrides)
  ].join('\n');

  return `<!DOCTYPE html>
<html lang="${isKo ? 'ko' : 'en'}">
<head>
<meta charset="utf-8" />
<title>${escapePrintHtml(template.documentTitleReceipt || '수리·출고 내역 영수증')}</title>
<style>${buildPrintStyles(template.paperFormat)}</style>
</head>
<body>${body}</body>
</html>`;
};

export const formatCustomPrintHtml = (
  docType: PrintDocumentType,
  template: CustomPrintTemplateConfig,
  isKo: boolean = true,
  overrides?: CustomPrintOverrides
): string =>
  docType === 'receipt'
    ? formatCustomRepairReceiptHtml(template, isKo, overrides)
    : formatCustomDeliveryCertificateHtml(template, isKo, overrides);

export const buildCustomPrintPdfFilename = (
  docType: PrintDocumentType,
  template: CustomPrintTemplateConfig,
  isKo: boolean = true,
  overrides?: CustomPrintOverrides
): string => {
  const savedRule = loadDeliveryFilenameRule(isKo);
  const prefixOverride =
    docType === 'receipt'
      ? isKo ? '수리영수증' : 'Repair_Receipt'
      : savedRule.prefix;
  const formatPart = template.paperFormat === 'receipt_80mm' ? '80mm' : 'A4';
  const baseName = formatDeliveryFilenameByRule(
    savedRule,
    {
      prefixOverride,
      certificateNo: overrides?.certificateNo,
      inspectionDate: overrides?.inspectionDate,
      shopName: template.shopName,
      customerName: overrides?.customerName ?? template.customerName,
      tag: overrides?.pcTag ?? template.pcTag,
      format: formatPart
    },
    'pdf',
    isKo
  );
  // Ensure paper format suffix stays distinguishable if the user's pattern omits {FORMAT}
  if (!savedRule.pattern.includes('{FORMAT}')) {
    const sep = savedRule.separator || '_';
    return baseName.replace(/\.pdf$/i, `${sep}${formatPart}.pdf`);
  }
  return baseName;
};

export const printHtmlViaHiddenIframe = (html: string): boolean => {
  if (typeof document === 'undefined') return false;
  try {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.srcdoc = html;
    let removed = false;
    let fallbackTimer: number | null = null;
    const removeIframe = () => {
      if (removed) return;
      removed = true;
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      try {
        iframe.remove();
      } catch {
        // ignore
      }
    };
    const scheduleFallbackCleanup = (delayMs: number) => {
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(removeIframe, delayMs);
    };
    iframe.onload = () => {
      const win = iframe.contentWindow;
      if (!win) {
        removeIframe();
        return;
      }
      try {
        win.addEventListener('afterprint', removeIframe, { once: true });
      } catch {
        // ignore if event listener unavailable
      }
      scheduleFallbackCleanup(60000);
      try {
        win.focus();
        win.print();
      } catch {
        removeIframe();
      }
    };
    document.body.appendChild(iframe);
    return true;
  } catch {
    return false;
  }
};
