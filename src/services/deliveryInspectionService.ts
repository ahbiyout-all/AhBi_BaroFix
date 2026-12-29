import { getRuntimeScanContext, type FullScanReport, type ScanDomainId } from '@/services/windowsAutoScanner';
import { systemApi } from '@/services/systemApi';
import { safeStorage } from '@/utils/safeStorage';

export const DELIVERY_SHOP_PROFILE_STORAGE_KEY = 'ahbi_delivery_shop_profile_v1';
export const DELIVERY_HISTORY_STORAGE_KEY = 'ahbi_delivery_history_v1';
export const DELIVERY_CUSTOM_PRESETS_STORAGE_KEY = 'ahbi_delivery_custom_presets_v1';
export const DELIVERY_EXCLUDED_ITEMS_STORAGE_KEY = 'ahbi_delivery_excluded_items_v1';
export const DELIVERY_DEFAULT_REMARKS_STORAGE_KEY = 'ahbi_delivery_default_remarks_v1';
export const DELIVERY_TEXT_TEMPLATES_STORAGE_KEY = 'ahbi_delivery_text_templates_v1';
export const DELIVERY_NUMBERING_RULES_STORAGE_KEY = 'ahbi_delivery_numbering_rules_v1';
export const MAX_SHOP_IMAGE_DATA_URL_LENGTH = 160_000;
const MAX_DELIVERY_HISTORY_ENTRIES = 30;
const MAX_HISTORY_STORAGE_BYTES = 2_000_000;
const MAX_CUSTOM_CHECKLIST_PRESETS = 12;
const MAX_TEXT_TEMPLATES_PER_KIND = 15;
const MAX_REMARKS_OR_WARRANTY_CHARS = 1000;
const SHOP_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export const DELIVERY_NUMBER_TOKENS = [
  '{PREFIX}',
  '{YYYY}',
  '{YY}',
  '{MM}',
  '{DD}',
  '{HHMM}',
  '{SEQ}',
  '{RAND}'
] as const;

export type DeliveryNumberKind = 'certificate' | 'order';

export interface DeliveryNumberRule {
  enabled: boolean;
  prefix: string;
  pattern: string;
  nextSeq: number;
  seqDigits: number;
  autoIncrement: boolean;
  resetSeqDaily: boolean;
  lastSeqDate?: string;
}

export const DELIVERY_FILENAME_TOKENS = [
  '{PREFIX}',
  '{DATE}',
  '{YYYY}',
  '{MM}',
  '{DD}',
  '{HHMM}',
  '{SHOP}',
  '{CUSTOMER}',
  '{CERT}',
  '{ORDER}',
  '{TAG}',
  '{FORMAT}'
] as const;

export type DeliveryFilenameSeparator = '_' | '-' | ' ';

export interface DeliveryFilenameRule {
  prefix: string;
  pattern: string;
  separator: DeliveryFilenameSeparator;
}

export const DELIVERY_FILENAME_PRESETS: Array<{
  id: string;
  labelKo: string;
  labelEn: string;
  pattern: string;
}> = [
  {
    id: 'default',
    labelKo: '기본 (접두어+날짜+고객명+문서번호)',
    labelEn: 'Default (Prefix+Date+Customer+Cert)',
    pattern: '{PREFIX}_{DATE}_{CUSTOMER}_{CERT}'
  },
  {
    id: 'customer_first',
    labelKo: '고객 중심 (고객명+날짜+문서번호)',
    labelEn: 'Customer First (Customer+Date+Cert)',
    pattern: '{CUSTOMER}_{DATE}_{CERT}'
  },
  {
    id: 'shop_pc_tag',
    labelKo: '매장·PC 관리용 (매장+PC번호+날짜+문서번호)',
    labelEn: 'Shop & PC Tag (Shop+Tag+Date+Cert)',
    pattern: '{SHOP}_{TAG}_{DATE}_{CERT}'
  },
  {
    id: 'order_based',
    labelKo: '주문번호 기준 (주문번호+고객명+날짜)',
    labelEn: 'Order Based (Order+Customer+Date)',
    pattern: '{ORDER}_{CUSTOMER}_{DATE}'
  },
  {
    id: 'timestamp_unique',
    labelKo: '중복방지 (접두어+날짜시간+고객명+PC번호)',
    labelEn: 'Unique Timestamp (Prefix+DateTime+Customer+Tag)',
    pattern: '{PREFIX}_{DATE}_{HHMM}_{CUSTOMER}_{TAG}'
  }
];

export interface DeliveryNumberingRules {
  certificate: DeliveryNumberRule;
  order: DeliveryNumberRule;
  filenameRule?: DeliveryFilenameRule;
}

export type DeliveryCheckStatus = 'pass' | 'fail' | 'na' | 'pending';

export type DeliveryCheckCategory =
  | 'hardware'
  | 'os_activation'
  | 'drivers'
  | 'network_io'
  | 'stability'
  | 'handover';

export type DeliveryBuildType = 'new_build' | 'os_reinstall' | 'upgrade' | 'repair';

export type DeliveryVerdict = 'pass' | 'conditional' | 'fail';

export interface DeliveryCheckItem {
  id: string;
  category: DeliveryCheckCategory;
  labelKo: string;
  labelEn: string;
  detailKo: string;
  detailEn: string;
  status: DeliveryCheckStatus;
  autoMeasured?: string;
  note?: string;
  excluded?: boolean;
}

export interface DeliveryShopProfile {
  shopName: string;
  contactPhone: string;
  address: string;
  technicianName: string;
  warrantyMonths: number;
  warrantyTermsKo: string;
  warrantyTermsEn: string;
  stampImageDataUrl?: string;
  signatureImageDataUrl?: string;
}

export interface DeliverySpecsSnapshot {
  osLabel: string;
  cpuModel: string;
  ramSummary: string;
  gpuSummary: string;
  boardModel: string;
  boardSerial?: string;
  biosVersion: string;
  storageSummary: string;
  securityPosture: string;
}

export interface DeliveryOrderMeta {
  certificateNo: string;
  inspectionDate: string;
  customerName: string;
  customerPhone: string;
  orderNo: string;
  buildType: DeliveryBuildType;
  serialOrTag: string;
  remarks: string;
}

export interface DeliveryVerdictSummary {
  verdict: DeliveryVerdict;
  passCount: number;
  failCount: number;
  naCount: number;
  pendingCount: number;
  completedCount: number;
  totalCount: number;
}

export interface DeliveryLinkedScanSummary {
  reportId: string;
  timestamp: string;
  scanDepth: 'quick' | 'deep';
  isLiveRuntime: boolean;
  overallHealthScore: number;
  totalChecks: number;
  totalHealthy: number;
  issueCount: number;
  criticalCount: number;
  warningCount: number;
  environmentRiskLevel?: 'normal' | 'attention' | 'managed';
  relationshipNotesKo: string[];
  relationshipNotesEn: string[];
}

export type DeliveryStorageMediaType = 'NVMe SSD' | 'SATA SSD' | 'SSD' | 'HDD' | 'USB' | 'Unknown';

export interface DeliveryStorageDevice {
  id: string;
  diskNumber?: number;
  model: string;
  mediaType: DeliveryStorageMediaType;
  busType?: string;
  partitionStyle?: string;
  totalGb: number;
  freeGb?: number;
  driveLetters: string[];
  isOsDisk: boolean;
  hasEfiSystem?: boolean;
  healthStatus?: string;
  serialNumber?: string;
  note?: string;
}

export interface DeliveryInspectionRecord {
  id: string;
  savedAt: string;
  shop: DeliveryShopProfile;
  order: DeliveryOrderMeta;
  specs: DeliverySpecsSnapshot;
  storageDevices?: DeliveryStorageDevice[];
  checklist: DeliveryCheckItem[];
  verdict: DeliveryVerdictSummary;
  linkedScan?: DeliveryLinkedScanSummary | null;
}

export const DELIVERY_CATEGORY_META: Record<
  DeliveryCheckCategory,
  { labelKo: string; labelEn: string }
> = {
  hardware: { labelKo: '하드웨어 · 조립', labelEn: 'Hardware & Assembly' },
  os_activation: { labelKo: 'Windows · 정품/보안', labelEn: 'Windows & Security' },
  drivers: { labelKo: '드라이버 · 장치', labelEn: 'Drivers & Devices' },
  network_io: { labelKo: '네트워크 · 입출력', labelEn: 'Network & I/O' },
  stability: { labelKo: '안정성 · 진단', labelEn: 'Stability & Diagnostics' },
  handover: { labelKo: '백업 · 출고 인계', labelEn: 'Backup & Handover' }
};

export const DELIVERY_BUILD_TYPE_META: Record<
  DeliveryBuildType,
  { labelKo: string; labelEn: string }
> = {
  new_build: { labelKo: '신규 조립 PC', labelEn: 'New Custom Build' },
  os_reinstall: { labelKo: '윈도우 클린 재설치', labelEn: 'Clean OS Reinstall' },
  upgrade: { labelKo: '부품 업그레이드', labelEn: 'Hardware Upgrade' },
  repair: { labelKo: '점검 · 수리 출고', labelEn: 'Repair Handover' }
};

export const createDefaultShopProfile = (): DeliveryShopProfile => ({
  shopName: '',
  contactPhone: '',
  address: '',
  technicianName: '',
  warrantyMonths: 12,
  warrantyTermsKo:
    '초기 불량 및 조립·설치 관련 이상 발생 시 검수일 기준 보증 기간 내 무상 점검을 지원합니다. (소프트웨어 임의 변경·외부 충격·침수 제외)',
  warrantyTermsEn:
    'Covers initial hardware assembly and OS installation defects during the stated warranty period. Excludes physical damage, liquid spills, or unauthorized software changes.'
});

export const createDefaultDeliverySpecs = (): DeliverySpecsSnapshot => ({
  osLabel: '',
  cpuModel: '',
  ramSummary: '',
  gpuSummary: '',
  boardModel: '',
  biosVersion: '',
  storageSummary: '',
  securityPosture: ''
});

export const formatTodayDate = (now: Date = new Date()): string => {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const sanitizeShopImageDataUrl = (raw: unknown): string | undefined => {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_SHOP_IMAGE_DATA_URL_LENGTH) return undefined;
  if (!SHOP_IMAGE_DATA_URL_RE.test(trimmed)) return undefined;
  return trimmed;
};

export const createDefaultFilenameRule = (isKo: boolean = true): DeliveryFilenameRule => ({
  prefix: isKo ? '출고검수서' : 'PC_Delivery_Report',
  pattern: '{PREFIX}_{DATE}_{CUSTOMER}_{CERT}',
  separator: '_'
});

export const createDefaultNumberingRules = (): DeliveryNumberingRules => ({
  certificate: {
    enabled: true,
    prefix: 'BF',
    pattern: '{PREFIX}-{YYYY}{MM}{DD}-{SEQ}',
    nextSeq: 1,
    seqDigits: 3,
    autoIncrement: true,
    resetSeqDaily: true
  },
  order: {
    enabled: true,
    prefix: 'ORD',
    pattern: '{PREFIX}-{YY}{MM}{DD}-{SEQ}',
    nextSeq: 1,
    seqDigits: 3,
    autoIncrement: true,
    resetSeqDaily: true
  },
  filenameRule: createDefaultFilenameRule(true)
});

export const sanitizeNumberRulePrefix = (raw: unknown, fallback: string): string => {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^A-Za-z0-9가-힣_\-]/g, '')
    .slice(0, 16);
  return cleaned || fallback;
};

export const sanitizeNumberRulePattern = (raw: unknown, fallback: string): string => {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_\-./{}:]/g, '')
    .slice(0, 60);
  return cleaned || fallback;
};

const normalizeNumberRule = (
  input: Partial<DeliveryNumberRule> | undefined,
  fallback: DeliveryNumberRule
): DeliveryNumberRule => {
  const nextSeqRaw = Math.floor(Number(input?.nextSeq));
  const seqDigitsRaw = Math.floor(Number(input?.seqDigits));
  const lastSeqDate =
    typeof input?.lastSeqDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.lastSeqDate)
      ? input.lastSeqDate
      : undefined;
  return {
    enabled: typeof input?.enabled === 'boolean' ? input.enabled : fallback.enabled,
    prefix: sanitizeNumberRulePrefix(input?.prefix, fallback.prefix),
    pattern: sanitizeNumberRulePattern(input?.pattern, fallback.pattern),
    nextSeq: Number.isFinite(nextSeqRaw) && nextSeqRaw >= 1 && nextSeqRaw <= 999999 ? nextSeqRaw : fallback.nextSeq,
    seqDigits: Number.isFinite(seqDigitsRaw) ? Math.min(6, Math.max(2, seqDigitsRaw)) : fallback.seqDigits,
    autoIncrement:
      typeof input?.autoIncrement === 'boolean' ? input.autoIncrement : fallback.autoIncrement,
    resetSeqDaily:
      typeof input?.resetSeqDaily === 'boolean' ? input.resetSeqDaily : fallback.resetSeqDaily,
    lastSeqDate
  };
};

const WINDOWS_RESERVED_BASENAME_RE = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\..*)?$/i;

export const sanitizeFilenameSegment = (raw: unknown, maxLen: number = 36): string =>
  String(raw ?? '')
    .trim()
    .replace(/\.\.+/g, '_')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.\-\s]+|[_.\-\s]+$/g, '')
    .slice(0, maxLen);

export const sanitizeFilenameRulePattern = (raw: unknown, fallback: string): string => {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '')
    .replace(/\.\.+/g, '')
    .slice(0, 96);
  return cleaned || fallback;
};

export const normalizeFilenameRule = (
  input: Partial<DeliveryFilenameRule> | undefined,
  fallback: DeliveryFilenameRule = createDefaultFilenameRule(true)
): DeliveryFilenameRule => {
  const sep: DeliveryFilenameSeparator =
    input?.separator === '-' || input?.separator === ' ' ? input.separator : '_';
  const rawPrefix = sanitizeFilenameSegment(input?.prefix, 24);
  return {
    prefix: rawPrefix || fallback.prefix,
    pattern: sanitizeFilenameRulePattern(input?.pattern, fallback.pattern),
    separator: sep
  };
};

export const loadDeliveryNumberingRules = (): DeliveryNumberingRules => {
  const defaults = createDefaultNumberingRules();
  try {
    const raw = safeStorage.getItem(DELIVERY_NUMBERING_RULES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      certificate: normalizeNumberRule(parsed?.certificate, defaults.certificate),
      order: normalizeNumberRule(parsed?.order, defaults.order),
      filenameRule: normalizeFilenameRule(parsed?.filenameRule, defaults.filenameRule)
    };
  } catch {
    return defaults;
  }
};

export const loadDeliveryFilenameRule = (isKo: boolean = true): DeliveryFilenameRule => {
  const fallback = createDefaultFilenameRule(isKo);
  try {
    const raw = safeStorage.getItem(DELIVERY_NUMBERING_RULES_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed?.filenameRule) return fallback;
    return normalizeFilenameRule(parsed.filenameRule, fallback);
  } catch {
    return fallback;
  }
};

export const saveDeliveryNumberingRules = (
  rules: DeliveryNumberingRules
): DeliveryNumberingRules => {
  const defaults = createDefaultNumberingRules();
  const sanitized: DeliveryNumberingRules = {
    certificate: normalizeNumberRule(rules?.certificate, defaults.certificate),
    order: normalizeNumberRule(rules?.order, defaults.order),
    filenameRule: normalizeFilenameRule(rules?.filenameRule, defaults.filenameRule)
  };
  safeStorage.setItem(DELIVERY_NUMBERING_RULES_STORAGE_KEY, JSON.stringify(sanitized));
  return sanitized;
};

export const resetDeliveryNumberingRules = (): DeliveryNumberingRules => {
  const defaults = createDefaultNumberingRules();
  safeStorage.setItem(DELIVERY_NUMBERING_RULES_STORAGE_KEY, JSON.stringify(defaults));
  return defaults;
};

const resolveEffectiveSequence = (rule: DeliveryNumberRule, today: string): number => {
  if (rule.resetSeqDaily && rule.lastSeqDate !== today) return 1;
  return Math.max(1, Math.floor(Number(rule.nextSeq) || 1));
};

export const formatNumberByRule = (
  rule: DeliveryNumberRule,
  now: Date = new Date(),
  seqOverride?: number
): string => {
  const today = formatTodayDate(now);
  const [yyyy, mm, dd] = today.split('-');
  const yy = yyyy.slice(2);
  const hhmm = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const digits = Math.min(6, Math.max(2, Math.floor(Number(rule.seqDigits) || 3)));
  const seqVal =
    typeof seqOverride === 'number' && Number.isFinite(seqOverride) && seqOverride >= 0
      ? Math.floor(seqOverride)
      : resolveEffectiveSequence(rule, today);
  const seqStr = String(seqVal).padStart(digits, '0');
  const randStr = String(Math.floor(1000 + Math.random() * 9000));
  const prefix = sanitizeNumberRulePrefix(rule.prefix, '');
  const pattern = sanitizeNumberRulePattern(rule.pattern, '{PREFIX}-{YYYY}{MM}{DD}-{SEQ}');

  const expanded = pattern
    .replace(/\{PREFIX\}/g, prefix)
    .replace(/\{YYYY\}/g, yyyy)
    .replace(/\{YY\}/g, yy)
    .replace(/\{MM\}/g, mm)
    .replace(/\{DD\}/g, dd)
    .replace(/\{HHMM\}/g, hhmm)
    .replace(/\{SEQ\}/g, seqStr)
    .replace(/\{RAND\}/g, randStr);

  return expanded.replace(/^-+|-+$/g, '').slice(0, 48) || `${yyyy}${mm}${dd}-${seqStr}`;
};

export const previewNextNumber = (
  kind: DeliveryNumberKind,
  ruleOverride?: DeliveryNumberRule,
  now: Date = new Date()
): string => {
  const rule = ruleOverride
    ? normalizeNumberRule(ruleOverride, createDefaultNumberingRules()[kind])
    : loadDeliveryNumberingRules()[kind];
  return formatNumberByRule(rule, now);
};

export const issueNextNumber = (
  kind: DeliveryNumberKind,
  now: Date = new Date()
): string => {
  const rules = loadDeliveryNumberingRules();
  const rule = rules[kind];
  const today = formatTodayDate(now);
  const effectiveSeq = resolveEffectiveSequence(rule, today);
  const issued = formatNumberByRule(rule, now, effectiveSeq);
  if (rule.autoIncrement) {
    const nextRule: DeliveryNumberRule = {
      ...rule,
      nextSeq: effectiveSeq + 1,
      lastSeqDate: today
    };
    saveDeliveryNumberingRules({
      ...rules,
      [kind]: nextRule
    });
  }
  return issued;
};

export const advanceNumberIfMatches = (
  kind: DeliveryNumberKind,
  value: string,
  now: Date = new Date()
): boolean => {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return false;
  const rules = loadDeliveryNumberingRules();
  const rule = rules[kind];
  if (!rule.enabled || !rule.autoIncrement) return false;
  if (rule.pattern.includes('{RAND}')) return false;
  const today = formatTodayDate(now);
  const effectiveSeq = resolveEffectiveSequence(rule, today);
  const expected = formatNumberByRule(rule, now, effectiveSeq);
  if (trimmed !== expected) return false;
  saveDeliveryNumberingRules({
    ...rules,
    [kind]: {
      ...rule,
      nextSeq: effectiveSeq + 1,
      lastSeqDate: today
    }
  });
  return true;
};

export const generateCertificateNo = (now: Date = new Date()): string =>
  previewNextNumber('certificate', undefined, now);

export const createDefaultDeliveryOrder = (
  now: Date = new Date(),
  options?: { consumeSequence?: boolean }
): DeliveryOrderMeta => {
  const rules = loadDeliveryNumberingRules();
  const consume = Boolean(options?.consumeSequence);
  const certificateNo = consume
    ? issueNextNumber('certificate', now)
    : formatNumberByRule(rules.certificate, now);
  const orderNo = rules.order.enabled
    ? consume
      ? issueNextNumber('order', now)
      : formatNumberByRule(rules.order, now)
    : '';
  return {
    certificateNo,
    inspectionDate: formatTodayDate(now),
    customerName: '',
    customerPhone: '',
    orderNo,
    buildType: 'new_build',
    serialOrTag: '',
    remarks: ''
  };
};

export const createDefaultDeliveryChecklist = (): DeliveryCheckItem[] => [
  {
    id: 'hw_cpu_ram',
    category: 'hardware',
    labelKo: 'CPU · RAM · 메인보드 정상 인식',
    labelEn: 'CPU, RAM & Motherboard Detected',
    detailKo: '장착 사양 일치 여부 및 듀얼 채널/메모리 용량 정상 인식 확인',
    detailEn: 'Verified installed CPU, memory capacity, and motherboard recognition',
    status: 'pending'
  },
  {
    id: 'hw_storage',
    category: 'hardware',
    labelKo: 'SSD/HDD 저장장치 용량 · 여유공간 정상',
    labelEn: 'Storage Drive Health & Free Space',
    detailKo: '시스템 드라이브 인식, 파티션 분할 및 충분한 여유 공간 확인',
    detailEn: 'Confirmed OS drive health, partitioning, and ample free capacity',
    status: 'pending'
  },
  {
    id: 'hw_cooling_bios',
    category: 'hardware',
    labelKo: '조립 체결 · 팬/온도 · BIOS 기본 설정',
    labelEn: 'Assembly, Cooling, Fan & BIOS Setup',
    detailKo: '케이블 정리, 쿨링팬 동작, 소음/온도 및 UEFI 부팅 순서 점검',
    detailEn: 'Checked cable routing, cooling fans, thermals, and UEFI boot order',
    status: 'pending'
  },
  {
    id: 'os_install_clean',
    category: 'os_activation',
    labelKo: 'Windows 클린 설치 및 최신 빌드 적용',
    labelEn: 'Clean Windows Install & Build Check',
    detailKo: '운영체제 정상 설치, 초기 설정 및 시스템 업데이트 상태 확인',
    detailEn: 'Verified clean OS deployment, OOBE completion, and servicing state',
    status: 'pending'
  },
  {
    id: 'os_activation',
    category: 'os_activation',
    labelKo: 'Windows 정품 인증 · 라이선스 확인',
    labelEn: 'Windows Activation & License Check',
    detailKo: '디지털 라이선스 또는 정품 제품 키 인증 상태 확인',
    detailEn: 'Confirmed genuine license or digital entitlement activation status',
    status: 'pending'
  },
  {
    id: 'os_security',
    category: 'os_activation',
    labelKo: '보안 기본 설정 (Defender · SecureBoot · TPM)',
    labelEn: 'Security Baseline (Defender, SecureBoot, TPM)',
    detailKo: '실시간 보호, 방화벽 및 UEFI 보안 기능 활성 상태 점검',
    detailEn: 'Verified antivirus, firewall, SecureBoot, and TPM readiness',
    status: 'pending'
  },
  {
    id: 'drv_chipset_gpu',
    category: 'drivers',
    labelKo: '칩셋 · 그래픽 드라이버 및 장치 오류 없음',
    labelEn: 'Chipset & GPU Drivers / No Device Faults',
    detailKo: '장치 관리자 느낌표/오류 코드 없음 및 해상도/주사율 정상 출력',
    detailEn: 'No Device Manager faults; proper display resolution and refresh rate',
    status: 'pending'
  },
  {
    id: 'drv_audio_periph',
    category: 'drivers',
    labelKo: '사운드 · 전면/후면 USB 포트 정상 동작',
    labelEn: 'Audio Output & USB Ports Tested',
    detailKo: '오디오 출력, USB 2.0/3.0 포트 인식 및 주변장치 응답 점검',
    detailEn: 'Tested audio output, front/rear USB ports, and peripheral detection',
    status: 'pending'
  },
  {
    id: 'net_lan_wifi',
    category: 'network_io',
    labelKo: '유선 LAN / Wi-Fi 인터넷 연결 정상',
    labelEn: 'Ethernet / Wi-Fi Internet Connectivity',
    detailKo: 'IP 자동 할당, DNS 해석 및 웹 접속 정상 동작 확인',
    detailEn: 'Confirmed DHCP/IP assignment, DNS resolution, and internet access',
    status: 'pending'
  },
  {
    id: 'stb_stress_reboot',
    category: 'stability',
    labelKo: '재부팅 · 절전 복귀 · BSOD/충돌 없음',
    labelEn: 'Reboot, Sleep/Wake & Zero BSOD Crashes',
    detailKo: '초기 구동 중 블루스크린, 예기치 않은 종료 및 앱 충돌 없음 확인',
    detailEn: 'Verified clean restarts with no BSOD stop codes or crash logs',
    status: 'pending'
  },
  {
    id: 'stb_auto_diag',
    category: 'stability',
    labelKo: '자동 오류 진단 통과 (중대 오류 없음)',
    labelEn: 'Auto-Diagnostics Audit Passed',
    detailKo: 'AhBi_BaroFix 통합 자동 점검 기준 중대 오류 미발견 확인',
    detailEn: 'Completed integrated AhBi_BaroFix scan with no critical defects',
    status: 'pending'
  },
  {
    id: 'ho_restore_handover',
    category: 'handover',
    labelKo: '복원 지점 안내 · 구성품/보증서 인계',
    labelEn: 'Restore Point, Accessories & Warranty Handover',
    detailKo: '초기 복원 안내, 여분 케이블/드라이버 매뉴얼 및 보증 규정 설명',
    detailEn: 'Explained recovery options and handed over accessories & warranty card',
    status: 'pending'
  }
];

export const getActiveChecklistItems = (
  checklist: DeliveryCheckItem[]
): DeliveryCheckItem[] => checklist.filter((item) => !item.excluded);

export const computeDeliveryVerdict = (
  checklist: DeliveryCheckItem[]
): DeliveryVerdictSummary => {
  const activeItems = getActiveChecklistItems(checklist);
  let passCount = 0;
  let failCount = 0;
  let naCount = 0;
  let pendingCount = 0;

  for (const item of activeItems) {
    if (item.status === 'pass') passCount += 1;
    else if (item.status === 'fail') failCount += 1;
    else if (item.status === 'na') naCount += 1;
    else pendingCount += 1;
  }

  const totalCount = activeItems.length;
  const completedCount = passCount + failCount + naCount;
  let verdict: DeliveryVerdict = 'conditional';
  if (failCount > 0) {
    verdict = 'fail';
  } else if (pendingCount === 0 && totalCount > 0 && passCount > 0) {
    verdict = 'pass';
  } else {
    verdict = 'conditional';
  }

  return {
    verdict,
    passCount,
    failCount,
    naCount,
    pendingCount,
    completedCount,
    totalCount
  };
};

// ---------------------------------------------------------------------------
// Checklist Presets (Built-in + User Custom) & Bulk Status Updates
// ---------------------------------------------------------------------------

export interface DeliveryChecklistPreset {
  id: string;
  nameKo: string;
  nameEn: string;
  descriptionKo?: string;
  descriptionEn?: string;
  buildType?: DeliveryBuildType;
  statuses: Record<string, DeliveryCheckStatus>;
  excludedIds?: string[];
  isCustom?: boolean;
  createdAt?: string;
}

const VALID_CHECK_STATUSES: ReadonlySet<string> = new Set(['pass', 'fail', 'na', 'pending']);

const buildAllStatusMap = (status: DeliveryCheckStatus): Record<string, DeliveryCheckStatus> => {
  const map: Record<string, DeliveryCheckStatus> = {};
  for (const item of createDefaultDeliveryChecklist()) {
    map[item.id] = status;
  }
  return map;
};

export const DELIVERY_CHECKLIST_PRESETS: DeliveryChecklistPreset[] = [
  {
    id: 'preset_new_build',
    nameKo: '신규 조립 표준 (전체 정상)',
    nameEn: 'New Build (All Pass)',
    descriptionKo: '조립·Windows 설치 완료된 신규 출고 PC 12개 항목 모두 정상 처리',
    descriptionEn: 'Marks all 12 assembly & OS delivery checks as PASS.',
    buildType: 'new_build',
    statuses: buildAllStatusMap('pass')
  },
  {
    id: 'preset_os_reinstall',
    nameKo: '윈도우 재설치 전용',
    nameEn: 'Clean OS Reinstall',
    descriptionKo: 'OS·보안·드라이버·네트워크·안정성은 정상, 내부 조립/쿨링 항목은 해당없음 처리',
    descriptionEn: 'OS, drivers, network & stability PASS; internal assembly marked N/A.',
    buildType: 'os_reinstall',
    statuses: {
      ...buildAllStatusMap('pass'),
      hw_cooling_bios: 'na'
    }
  },
  {
    id: 'preset_upgrade',
    nameKo: '부품 업그레이드',
    nameEn: 'Hardware Upgrade',
    descriptionKo: '하드웨어·드라이버·안정성은 정상, OS 재설치·정품 인증은 해당없음 처리',
    descriptionEn: 'Hardware, drivers & stability PASS; clean OS & activation marked N/A.',
    buildType: 'upgrade',
    statuses: {
      ...buildAllStatusMap('pass'),
      os_install_clean: 'na',
      os_activation: 'na'
    }
  },
  {
    id: 'preset_repair',
    nameKo: '점검 · 수리 출고',
    nameEn: 'Repair Handover',
    descriptionKo: '기존 OS 유지 수리 기준 — 신규 설치·인증은 해당없음, 나머지 항목 정상 처리',
    descriptionEn: 'Existing OS kept — install & license N/A, remaining checks PASS.',
    buildType: 'repair',
    statuses: {
      ...buildAllStatusMap('pass'),
      os_install_clean: 'na',
      os_activation: 'na'
    }
  },
  {
    id: 'preset_no_os',
    nameKo: 'OS 미설치 (FreeDOS)',
    nameEn: 'Hardware Only (No OS)',
    descriptionKo: '하드웨어·조립·인계 항목만 정상, Windows·드라이버·네트워크·진단 항목은 해당없음 처리',
    descriptionEn: 'Hardware & handover PASS; Windows, drivers, network & diagnostics N/A.',
    buildType: 'new_build',
    statuses: {
      ...buildAllStatusMap('na'),
      hw_cpu_ram: 'pass',
      hw_storage: 'pass',
      hw_cooling_bios: 'pass',
      ho_restore_handover: 'pass'
    }
  },
  {
    id: 'preset_all_pending',
    nameKo: '전체 대기 초기화',
    nameEn: 'Reset All Pending',
    descriptionKo: '모든 체크리스트 항목의 판정을 미확인(대기) 상태로 되돌립니다 (메모·측정값 유지).',
    descriptionEn: 'Resets all checklist statuses to PENDING while keeping notes and measurements.',
    statuses: buildAllStatusMap('pending')
  }
];

export const applyChecklistPreset = (
  checklist: DeliveryCheckItem[],
  preset: Pick<DeliveryChecklistPreset, 'statuses' | 'excludedIds'>,
  options?: { onlyPending?: boolean }
): { checklist: DeliveryCheckItem[]; changedCount: number } => {
  const onlyPending = Boolean(options?.onlyPending);
  const excludedSet =
    !onlyPending && Array.isArray(preset.excludedIds)
      ? new Set(preset.excludedIds)
      : null;
  let changedCount = 0;

  const next = checklist.map((item) => {
    const nextExcluded = excludedSet ? excludedSet.has(item.id) : Boolean(item.excluded);
    if (nextExcluded && !excludedSet) return item;
    if (onlyPending && item.status !== 'pending') return item;
    const nextStatus = preset.statuses[item.id];
    const validStatus = nextStatus && VALID_CHECK_STATUSES.has(nextStatus) ? nextStatus : item.status;
    if (validStatus === item.status && Boolean(item.excluded) === nextExcluded) return item;
    changedCount += 1;
    return {
      ...item,
      status: validStatus,
      excluded: nextExcluded ? true : undefined
    };
  });

  return { checklist: next, changedCount };
};

export const applyBulkChecklistStatus = (
  checklist: DeliveryCheckItem[],
  targetStatus: DeliveryCheckStatus,
  scope: 'pending' | 'all' = 'pending'
): { checklist: DeliveryCheckItem[]; changedCount: number } => {
  if (!VALID_CHECK_STATUSES.has(targetStatus)) {
    return { checklist, changedCount: 0 };
  }
  let changedCount = 0;
  const next = checklist.map((item) => {
    if (item.excluded) return item;
    if (scope === 'pending' && item.status !== 'pending') return item;
    if (item.status === targetStatus) return item;
    changedCount += 1;
    return { ...item, status: targetStatus };
  });
  return { checklist: next, changedCount };
};

export const toggleChecklistItemExcluded = (
  checklist: DeliveryCheckItem[],
  id: string,
  excluded?: boolean
): DeliveryCheckItem[] =>
  checklist.map((item) => {
    if (item.id !== id) return item;
    const nextVal = typeof excluded === 'boolean' ? excluded : !item.excluded;
    return { ...item, excluded: nextVal ? true : undefined };
  });

export const restoreAllExcludedChecklistItems = (
  checklist: DeliveryCheckItem[]
): DeliveryCheckItem[] =>
  checklist.map((item) => (item.excluded ? { ...item, excluded: undefined } : item));

export const applyExcludedIdsToChecklist = (
  checklist: DeliveryCheckItem[],
  excludedIds: string[]
): DeliveryCheckItem[] => {
  const set = new Set(excludedIds);
  return checklist.map((item) => ({
    ...item,
    excluded: set.has(item.id) ? true : undefined
  }));
};

export const loadExcludedChecklistItemIds = (): string[] => {
  try {
    const raw = safeStorage.getItem(DELIVERY_EXCLUDED_ITEMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(createDefaultDeliveryChecklist().map((i) => i.id));
    return parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id));
  } catch {
    return [];
  }
};

export const saveExcludedChecklistItemIds = (ids: string[]): string[] => {
  const validIds = new Set(createDefaultDeliveryChecklist().map((i) => i.id));
  const unique = Array.from(new Set(ids.filter((id) => validIds.has(id))));
  if (unique.length === 0) {
    safeStorage.removeItem(DELIVERY_EXCLUDED_ITEMS_STORAGE_KEY);
    return [];
  }
  safeStorage.setItem(DELIVERY_EXCLUDED_ITEMS_STORAGE_KEY, JSON.stringify(unique));
  return unique;
};

export const listCustomChecklistPresets = (): DeliveryChecklistPreset[] => {
  try {
    const raw = safeStorage.getItem(DELIVERY_CUSTOM_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is DeliveryChecklistPreset =>
          Boolean(
            item &&
              typeof item.id === 'string' &&
              typeof item.nameKo === 'string' &&
              item.nameKo.trim() &&
              item.statuses &&
              typeof item.statuses === 'object'
          )
      )
      .map((item) => {
        const sanitizedStatuses: Record<string, DeliveryCheckStatus> = {};
        for (const [k, v] of Object.entries(item.statuses)) {
          if (VALID_CHECK_STATUSES.has(String(v))) {
            sanitizedStatuses[k] = v as DeliveryCheckStatus;
          }
        }
        return {
          ...item,
          nameKo: item.nameKo.trim().slice(0, 40),
          nameEn: (item.nameEn || item.nameKo).trim().slice(0, 40),
          statuses: sanitizedStatuses,
          excludedIds: Array.isArray(item.excludedIds)
            ? item.excludedIds.filter((id): id is string => typeof id === 'string')
            : undefined,
          isCustom: true
        };
      })
      .slice(0, MAX_CUSTOM_CHECKLIST_PRESETS);
  } catch {
    return [];
  }
};

export const saveCustomChecklistPreset = (
  name: string,
  checklist: DeliveryCheckItem[],
  buildType?: DeliveryBuildType
): DeliveryChecklistPreset | null => {
  const trimmed = name.trim().slice(0, 40);
  if (!trimmed) return null;
  const statuses: Record<string, DeliveryCheckStatus> = {};
  const excludedIds: string[] = [];
  for (const item of checklist) {
    if (VALID_CHECK_STATUSES.has(item.status)) {
      statuses[item.id] = item.status;
    }
    if (item.excluded) {
      excludedIds.push(item.id);
    }
  }
  const preset: DeliveryChecklistPreset = {
    id: `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    nameKo: trimmed,
    nameEn: trimmed,
    descriptionKo: '사용자 저장 체크리스트 프리셋',
    descriptionEn: 'Custom saved checklist preset',
    buildType,
    statuses,
    excludedIds: excludedIds.length > 0 ? excludedIds : undefined,
    isCustom: true,
    createdAt: new Date().toISOString()
  };
  const existing = listCustomChecklistPresets().filter((p) => p.nameKo !== trimmed);
  const next = [preset, ...existing].slice(0, MAX_CUSTOM_CHECKLIST_PRESETS);
  safeStorage.setItem(DELIVERY_CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(next));
  return preset;
};

export const deleteCustomChecklistPreset = (id: string): DeliveryChecklistPreset[] => {
  const next = listCustomChecklistPresets().filter((p) => p.id !== id);
  safeStorage.setItem(DELIVERY_CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(next));
  return next;
};

// ---------------------------------------------------------------------------
// Per-Item Frequently Used Note Presets
// ---------------------------------------------------------------------------

export const DELIVERY_ITEM_NOTE_PRESETS: Record<string, { ko: string[]; en: string[] }> = {
  hw_cpu_ram: {
    ko: [
      '사양 일치 · 듀얼 채널 정상',
      'XMP/EXPO 프로필 적용 완료',
      '단일 채널 구성 · 용량 정상',
      '장착 슬롯·인식 상태 양호',
      '기존 부품 정상 재인식'
    ],
    en: [
      'Specs matched · Dual-channel OK',
      'XMP/EXPO profile enabled',
      'Single-channel · Capacity OK',
      'DIMM slots & recognition OK',
      'Existing components verified'
    ]
  },
  hw_storage: {
    ko: [
      'OS·데이터 디스크 분리 확인',
      'GPT 초기화 및 여유 공간 충분',
      'SMART 건강 상태 정상 (Healthy)',
      '단일 SSD 파티션 정상 구성',
      'NVMe 방열판 장착 및 인식 정상'
    ],
    en: [
      'OS & data drives separated',
      'GPT formatted · Ample free space',
      'SMART health OK (Healthy)',
      'Single SSD partition OK',
      'NVMe heatsink & detection OK'
    ]
  },
  hw_cooling_bios: {
    ko: [
      '케이블 정리·팬 소음/온도 양호',
      '최신 BIOS 업데이트 및 기본값 확인',
      'UEFI 부팅 순서 정상 설정',
      '수냉 펌프·라디에이터 동작 정상',
      '내부 조립 미진행 (해당없음)'
    ],
    en: [
      'Cable routing, fan & thermals OK',
      'BIOS updated & defaults set',
      'UEFI boot order configured',
      'AIO pump & radiator verified',
      'No internal assembly (N/A)'
    ]
  },
  os_install_clean: {
    ko: [
      '클린 설치 및 최신 업데이트 완료',
      'Windows 11 24H2 초기 설정 완료',
      'Windows 10 최신 누적 패치 적용',
      '로컬 계정 기본 생성 완료',
      '기존 OS 유지 (재설치 제외)'
    ],
    en: [
      'Clean install & latest updates done',
      'Windows 11 24H2 OOBE complete',
      'Windows 10 cumulative patch done',
      'Local user account configured',
      'Existing OS kept (no reinstall)'
    ]
  },
  os_activation: {
    ko: [
      '디지털 라이선스 정품 인증 완료',
      'DSP/FPP 제품 키 정품 등록 완료',
      'OEM 메인보드 자동 인증 확인',
      '고객 별도 인증 예정',
      'OS 미설치 (FreeDOS 출고)'
    ],
    en: [
      'Digital license activated',
      'Retail/DSP key activated',
      'OEM board auto-activated',
      'Customer will activate later',
      'No OS installed (FreeDOS)'
    ]
  },
  os_security: {
    ko: [
      'Defender · SecureBoot · TPM 활성',
      '실시간 보호·방화벽 기본 정상',
      '타사 백신 설치 · 충돌 없음',
      'TPM 2.0 및 UEFI 보안 부팅 ON',
      '보안 기본 정책 변경 없음'
    ],
    en: [
      'Defender, SecureBoot & TPM active',
      'Real-time protection & firewall ON',
      '3rd-party AV active · No conflict',
      'TPM 2.0 & SecureBoot enabled',
      'Default security policy kept'
    ]
  },
  drv_chipset_gpu: {
    ko: [
      '칩셋·GPU 최신 드라이버 설치 완료',
      '장치 관리자 오류(느낌표) 0건',
      '내장 그래픽 출력·해상도 정상',
      '모니터 주사율·듀얼 출력 확인',
      'Studio / Game Ready 드라이버 적용'
    ],
    en: [
      'Latest chipset & GPU drivers installed',
      'Zero Device Manager warnings',
      'iGPU output & resolution OK',
      'Refresh rate & dual display OK',
      'Studio / Game Ready driver set'
    ]
  },
  drv_audio_periph: {
    ko: [
      '전면/후면 USB · 사운드 정상 출력',
      'USB 3.2/Type-C 포트 인식 확인',
      'HDMI/DP 오디오 출력 정상',
      '마이크·헤드셋 잭 테스트 완료',
      '블루투스 장치 페어링 확인'
    ],
    en: [
      'Front/rear USB & audio output OK',
      'USB 3.2 / Type-C ports verified',
      'HDMI / DP audio output OK',
      'Mic & headset jacks tested',
      'Bluetooth pairing verified'
    ]
  },
  net_lan_wifi: {
    ko: [
      '유선 LAN 기가비트 연결 정상',
      'Wi-Fi · 블루투스 안테나 수신 정상',
      'IP 자동 할당 · DNS 해석 정상',
      '웹 접속·속도 테스트 정상',
      'Wi-Fi 미지원 보드 (유선 전용)'
    ],
    en: [
      'Gigabit Ethernet link OK',
      'Wi-Fi & Bluetooth signal OK',
      'DHCP IP & DNS resolution OK',
      'Web browsing & speed test OK',
      'Wired LAN only (no Wi-Fi)'
    ]
  },
  stb_stress_reboot: {
    ko: [
      '3회 재부팅 · BSOD/충돌 0건',
      '절전/복귀·종료 테스트 정상',
      'CPU·GPU 부하 온도 정상 범위',
      '이벤트 뷰어 치명 오류 없음',
      'BIOS 부팅 및 전원 인가 확인'
    ],
    en: [
      '3x reboots · Zero BSOD/crashes',
      'Sleep/wake & shutdown OK',
      'CPU/GPU load thermals nominal',
      'No critical Event Viewer errors',
      'BIOS POST & power check OK'
    ]
  },
  stb_auto_diag: {
    ko: [
      'AhBi_BaroFix 통합 진단 정상 통과',
      '중대 오류 0건 · 건강 점수 양호',
      '디스크/시스템 파일 무결성 정상',
      '경미 안내 항목 고객 설명 완료',
      'OS 미설치 (자동 진단 제외)'
    ],
    en: [
      'AhBi_BaroFix full scan passed',
      '0 critical issues · Good score',
      'Disk & system integrity OK',
      'Minor notices explained to client',
      'No OS installed (scan skipped)'
    ]
  },
  ho_restore_handover: {
    ko: [
      '초기 복원 지점 생성·안내 완료',
      '여분 케이블·매뉴얼·부속 동봉',
      '보증 규정 및 A/S 연락처 안내 완료',
      '본체·구성품 외관 확인 후 인계',
      '드라이버/설치 USB 고객 전달'
    ],
    en: [
      'Initial restore point created',
      'Spare cables & manual enclosed',
      'Warranty & support info reviewed',
      'Visual check done before handover',
      'Driver / recovery USB handed over'
    ]
  }
};

export const getChecklistItemNotePresets = (
  itemId: string,
  isKo: boolean = true
): string[] => {
  const entry = DELIVERY_ITEM_NOTE_PRESETS[itemId];
  if (!entry) return [];
  return isKo ? entry.ko : entry.en;
};

export const fillDefaultChecklistNotes = (
  checklist: DeliveryCheckItem[],
  isKo: boolean = true,
  onlyEmpty: boolean = true
): { checklist: DeliveryCheckItem[]; filledCount: number } => {
  let filledCount = 0;
  const naText = isKo ? '작업 대상 아님 (해당없음)' : 'Not applicable (N/A)';
  const next = checklist.map((item) => {
    if (item.excluded) return item;
    if (onlyEmpty && item.note && item.note.trim().length > 0) return item;
    if (item.status === 'fail') return item;
    if (item.status === 'na') {
      if (item.note === naText) return item;
      filledCount += 1;
      return { ...item, note: naText };
    }
    const presets = getChecklistItemNotePresets(item.id, isKo);
    const defaultNote = presets[0];
    if (!defaultNote || item.note === defaultNote) return item;
    filledCount += 1;
    return { ...item, note: defaultNote };
  });
  return { checklist: next, filledCount };
};

const getDomainCriticalCount = (report: FullScanReport, domain: ScanDomainId): number =>
  report.issues.filter((i) => i.domain === domain && i.severity === 'critical' && !i.policyLocked)
    .length;

const getDomainIssueCount = (report: FullScanReport, domain: ScanDomainId): number =>
  report.issues.filter((i) => i.domain === domain && !i.policyLocked).length;

export const extractSpecsFromScanReport = (report: FullScanReport): DeliverySpecsSnapshot => {
  const t = report.telemetry;
  const osParts = [
    t.osCaption || 'Windows 10/11',
    t.osDisplayVersion || '',
    t.osBuild ? `(Build ${t.osBuild}${t.osUbr ? `.${t.osUbr}` : ''})` : ''
  ].filter(Boolean);

  const ramParts = [
    t.ramSummary || (t.ramTotalGb ? `${t.ramTotalGb} GB` : ''),
    typeof t.ramUsedPercent === 'number' ? `(사용률 ${t.ramUsedPercent}%)` : ''
  ].filter(Boolean);

  const biosParts = [
    t.biosVersion || '',
    t.biosDate ? `(${t.biosDate})` : ''
  ].filter(Boolean);

  const storageSummary = t.cTotalGb
    ? `${report.targetDrive || 'C:'} ${t.cFreeGb} GB 여유 / ${t.cTotalGb} GB (${t.cFreePercent}%)`
    : '';

  const secParts: string[] = [];
  if (t.secureBoot && t.secureBoot !== 'Unknown') secParts.push(`SecureBoot ${t.secureBoot}`);
  if (t.tpmSummary) secParts.push(t.tpmSummary);
  if (t.bitLockerStatus && t.bitLockerStatus !== 'Unknown') secParts.push(`BitLocker ${t.bitLockerStatus}`);
  if (report.environmentContext?.thirdPartyAvNames?.length) {
    secParts.push(`AV: ${report.environmentContext.thirdPartyAvNames.join(', ')}`);
  }

  return {
    osLabel: osParts.join(' '),
    cpuModel: t.cpuModel || '',
    ramSummary: ramParts.join(' '),
    gpuSummary: t.gpuSummary || '',
    boardModel: t.boardModel || '',
    biosVersion: biosParts.join(' '),
    storageSummary,
    securityPosture: secParts.join(' · ')
  };
};

export const applyScanReportToDeliveryDraft = (
  currentChecklist: DeliveryCheckItem[],
  report: FullScanReport
): {
  specs: DeliverySpecsSnapshot;
  checklist: DeliveryCheckItem[];
  linkedScan: DeliveryLinkedScanSummary;
} => {
  const specs = extractSpecsFromScanReport(report);
  const t = report.telemetry;

  const criticalCount = report.issues.filter((i) => i.severity === 'critical' && !i.policyLocked).length;
  const warningCount = report.issues.filter((i) => i.severity === 'warning' && !i.policyLocked).length;

  const integrityCrit = getDomainCriticalCount(report, 'integrity_disk');
  const updateCrit = getDomainCriticalCount(report, 'update_store');
  const securityCrit = getDomainCriticalCount(report, 'security_shell');
  const driverCrit = getDomainCriticalCount(report, 'bsod_driver');
  const periphCrit = getDomainCriticalCount(report, 'peripherals_audio');
  const networkCrit = getDomainCriticalCount(report, 'network_dns');
  const networkWarn = getDomainIssueCount(report, 'network_dns');
  const bsodCount = report.bsodEvents.length;

  const checklist = currentChecklist.map((item): DeliveryCheckItem => {
    switch (item.id) {
      case 'hw_cpu_ram':
        if (t.ramTotalGb > 0 || t.cpuModel) {
          return {
            ...item,
            status: 'pass',
            autoMeasured: `${t.cpuModel ? `${t.cpuModel} · ` : ''}RAM ${t.ramTotalGb}GB`
          };
        }
        return item;

      case 'hw_storage':
        if (t.cTotalGb > 0) {
          const isLow = t.cFreeGb < 20 || t.cFreePercent < 10 || integrityCrit > 0;
          return {
            ...item,
            status: isLow ? 'fail' : 'pass',
            autoMeasured: `${t.cFreeGb}/${t.cTotalGb}GB (${t.cFreePercent}% 여유)`
          };
        }
        return item;

      case 'os_install_clean':
        if (t.osCaption) {
          return {
            ...item,
            status: updateCrit > 0 ? 'fail' : 'pass',
            autoMeasured: `${t.osCaption}${t.osDisplayVersion ? ` ${t.osDisplayVersion}` : ''} · Build ${t.osBuild}`
          };
        }
        return item;

      case 'os_security': {
        const secLabel = [
          t.secureBoot && t.secureBoot !== 'Unknown' ? `SB:${t.secureBoot}` : '',
          t.tpmSummary || ''
        ]
          .filter(Boolean)
          .join(' · ');
        return {
          ...item,
          status: securityCrit > 0 ? 'fail' : 'pass',
          autoMeasured: secLabel || (securityCrit === 0 ? '보안 오류 0건' : `중대 오류 ${securityCrit}건`)
        };
      }

      case 'drv_chipset_gpu':
        return {
          ...item,
          status: driverCrit > 0 ? 'fail' : 'pass',
          autoMeasured:
            driverCrit > 0
              ? `드라이버 중대 오류 ${driverCrit}건`
              : t.gpuSummary || '장치 오류 없음'
        };

      case 'drv_audio_periph':
        return {
          ...item,
          status: periphCrit > 0 ? 'fail' : 'pass',
          autoMeasured: periphCrit > 0 ? `주변장치 오류 ${periphCrit}건` : '오류 없음'
        };

      case 'net_lan_wifi':
        return {
          ...item,
          status: networkCrit > 0 ? 'fail' : 'pass',
          autoMeasured:
            networkCrit > 0
              ? `중대 오류 ${networkCrit}건`
              : networkWarn > 0
              ? `경미 안내 ${networkWarn}건`
              : '연결 정상'
        };

      case 'stb_stress_reboot':
        return {
          ...item,
          status: bsodCount > 0 ? 'fail' : t.pendingReboot ? 'pending' : 'pass',
          autoMeasured:
            bsodCount > 0
              ? `BSOD 이력 ${bsodCount}건`
              : t.pendingReboot
              ? '재부팅 대기 중'
              : 'BSOD 0건'
        };

      case 'stb_auto_diag':
        return {
          ...item,
          status: criticalCount > 0 || report.overallHealthScore < 60 ? 'fail' : 'pass',
          autoMeasured: `${report.overallHealthScore}/100점 · 중대 ${criticalCount}건`
        };

      case 'ho_restore_handover':
        if (typeof t.shadowCopyCount === 'number') {
          return {
            ...item,
            autoMeasured: `복원 지점 ${t.shadowCopyCount}개`
          };
        }
        return item;

      default:
        return item;
    }
  });

  const rels = report.environmentContext?.relationships || [];
  const linkedScan: DeliveryLinkedScanSummary = {
    reportId: report.id,
    timestamp: report.timestamp,
    scanDepth: report.scanDepth,
    isLiveRuntime: report.isLiveRuntime,
    overallHealthScore: report.overallHealthScore,
    totalChecks: report.totalChecks,
    totalHealthy: report.totalHealthy,
    issueCount: report.issues.length,
    criticalCount,
    warningCount,
    environmentRiskLevel: report.environmentContext?.environmentRiskLevel,
    relationshipNotesKo: rels.map((r) => `${r.causeKo} → ${r.effectKo}`),
    relationshipNotesEn: rels.map((r) => `${r.causeEn} → ${r.effectEn}`)
  };

  return { specs, checklist, linkedScan };
};

// ---------------------------------------------------------------------------
// Multi-Storage Device Detection & OS-Drive Separation
// ---------------------------------------------------------------------------

const normalizeDriveLetterToken = (value: unknown): string => {
  const cleaned = String(value ?? '')
    .trim()
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();
  return cleaned ? `${cleaned[0]}:` : '';
};

const resolveStorageMediaType = (
  busType?: string | number,
  mediaType?: string,
  model?: string
): DeliveryStorageMediaType => {
  const bus = String(busType ?? '').trim().toLowerCase();
  const media = String(mediaType ?? '').trim().toLowerCase();
  const name = String(model ?? '').trim().toLowerCase();

  // Check USB first so USB-to-NVMe enclosures and technician flash drives are not misclassified as internal SSDs
  if (
    bus === '7' ||
    bus.includes('usb') ||
    media === 'usb' ||
    /\busb\b|flash\s*drive|flash\s*disk|usb\s*mass/i.test(name)
  ) {
    return 'USB';
  }
  if (bus.includes('nvme') || name.includes('nvme')) return 'NVMe SSD';
  if (media.includes('hdd') || (!media.includes('ssd') && /\b(hdd|barracuda|ironwolf|wd blue|wd red|wd purple)\b/i.test(name) && !name.includes('ssd'))) {
    return 'HDD';
  }
  if (bus.includes('sata') && (media.includes('ssd') || name.includes('ssd'))) return 'SATA SSD';
  if (media.includes('ssd') || name.includes('ssd') || name.includes('solid state')) return 'SSD';
  if (bus.includes('sata')) return 'SATA SSD';
  return 'Unknown';
};

export const isUsbStorageDevice = (
  device: Pick<DeliveryStorageDevice, 'mediaType' | 'busType' | 'model'>
): boolean => {
  if (device.mediaType === 'USB') return true;
  const bus = String(device.busType ?? '').trim().toLowerCase();
  if (bus === '7' || bus.includes('usb')) return true;
  const name = String(device.model ?? '').trim().toLowerCase();
  return /\busb\b|flash\s*drive|flash\s*disk|usb\s*mass/i.test(name);
};

export const filterOutUsbStorageDevices = (
  devices: DeliveryStorageDevice[]
): DeliveryStorageDevice[] => (devices || []).filter((d) => !isUsbStorageDevice(d));

export const sortStorageDevicesOsFirst = (
  devices: DeliveryStorageDevice[]
): DeliveryStorageDevice[] =>
  [...devices].sort((a, b) => {
    if (a.isOsDisk !== b.isOsDisk) return a.isOsDisk ? -1 : 1;
    const da = typeof a.diskNumber === 'number' ? a.diskNumber : 999;
    const db = typeof b.diskNumber === 'number' ? b.diskNumber : 999;
    return da - db;
  });

export const formatStorageSummaryLine = (
  devices: DeliveryStorageDevice[],
  isKo: boolean = true
): string => {
  const internalDevices = filterOutUsbStorageDevices(devices);
  if (internalDevices.length === 0) return '';
  const sorted = sortStorageDevicesOsFirst(internalDevices);
  const osDisk = sorted.find((d) => d.isOsDisk);
  const extraCount = sorted.filter((d) => !d.isOsDisk).length;

  const describe = (d: DeliveryStorageDevice) => {
    const letters = d.driveLetters.length > 0 ? `(${d.driveLetters.join(', ')})` : '';
    const size = d.totalGb > 0 ? `${Math.round(d.totalGb)}GB` : '';
    const typeTag = d.mediaType && d.mediaType !== 'Unknown' ? d.mediaType : '';
    return [d.model || typeTag || 'Disk', size, letters].filter(Boolean).join(' ');
  };

  if (osDisk) {
    const prefix = isKo ? '[Windows 설치]' : '[OS]';
    const base = `${prefix} ${describe(osDisk)}`;
    if (extraCount > 0) {
      return isKo ? `${base} + 추가 저장장치 ${extraCount}개` : `${base} + ${extraCount} additional drive(s)`;
    }
    return base;
  }

  return isKo
    ? `저장장치 ${sorted.length}개: ${sorted.map(describe).join(' / ')}`
    : `${sorted.length} drive(s): ${sorted.map(describe).join(' / ')}`;
};

export const createEmptyStorageDevice = (isOsDisk: boolean = false): DeliveryStorageDevice => ({
  id: `disk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
  model: '',
  mediaType: isOsDisk ? 'NVMe SSD' : 'SATA SSD',
  partitionStyle: 'GPT',
  totalGb: 0,
  driveLetters: isOsDisk ? ['C:'] : [],
  isOsDisk,
  healthStatus: 'Healthy'
});

export const buildPreviewStorageDevices = (): DeliveryStorageDevice[] => [
  {
    id: 'preview-disk-0',
    diskNumber: 0,
    model: 'Samsung SSD 990 PRO 1TB',
    mediaType: 'NVMe SSD',
    busType: 'NVMe',
    partitionStyle: 'GPT',
    totalGb: 1000,
    freeGb: 850,
    driveLetters: ['C:'],
    isOsDisk: true,
    hasEfiSystem: true,
    healthStatus: 'Healthy'
  },
  {
    id: 'preview-disk-1',
    diskNumber: 1,
    model: 'WD Blue 2TB (WD20EZBX)',
    mediaType: 'HDD',
    busType: 'SATA',
    partitionStyle: 'GPT',
    totalGb: 2000,
    freeGb: 1920,
    driveLetters: ['D:'],
    isOsDisk: false,
    hasEfiSystem: false,
    healthStatus: 'Healthy'
  }
];

const toGb = (bytes: unknown): number => {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round((n / 1073741824) * 10) / 10;
};

export const buildStorageDevicesFromNativeDiskInfo = (
  data: any,
  targetDrive: string = 'C:',
  options?: { includeUsb?: boolean }
): DeliveryStorageDevice[] => {
  if (!data || !Array.isArray(data.disks)) return [];
  const osLetter = normalizeDriveLetterToken(targetDrive) || 'C:';
  const partitions: any[] = Array.isArray(data.partitions) ? data.partitions : [];
  const volumes: any[] = Array.isArray(data.volumes) ? data.volumes : [];

  const volumeByLetter = new Map<string, any>();
  for (const v of volumes) {
    const letter = normalizeDriveLetterToken(v?.DriveLetter);
    if (letter) volumeByLetter.set(letter, v);
  }

  const devices: DeliveryStorageDevice[] = data.disks.map((d: any, idx: number) => {
    const diskNumber =
      typeof d?.Number === 'number'
        ? d.Number
        : typeof d?.diskNumber === 'number'
        ? d.diskNumber
        : idx;
    const model = String(d?.FriendlyName || d?.Model || d?.model || `Disk ${diskNumber}`).trim();
    const rawBus = d?.BusType ?? d?.busType ?? '';
    const busType = String(rawBus === 7 || rawBus === '7' ? 'USB' : rawBus).trim();
    const mediaRaw = String(d?.MediaType || d?.mediaType || '').trim();
    const partStyle = String(d?.PartitionStyle || d?.partitionStyle || '').trim();
    const serial = String(d?.SerialNumber || d?.serialNumber || '').trim();
    const health = String(d?.HealthStatus || d?.healthStatus || d?.OperationalStatus || 'Unknown').trim();

    const diskParts = partitions.filter((p) => Number(p?.DiskNumber) === diskNumber);
    const letterSet = new Set<string>();
    let hasEfiSystem = Boolean(d?.hasEfiSystem);
    let freeSum = 0;
    let hasFreeData = false;
    let hasBootFlag = Boolean(d?.IsBoot || d?.isOsDisk);

    for (const p of diskParts) {
      const pType = String(p?.Type || p?.GptType || '').toLowerCase();
      if (pType.includes('system') || pType.includes('efi') || p?.IsSystem) {
        hasEfiSystem = true;
      }
      if (p?.IsBoot) hasBootFlag = true;
      const letter = normalizeDriveLetterToken(p?.DriveLetter);
      if (letter) {
        letterSet.add(letter);
        const vol = volumeByLetter.get(letter);
        if (vol && Number.isFinite(Number(vol?.SizeRemaining))) {
          freeSum += toGb(vol.SizeRemaining);
          hasFreeData = true;
        }
      }
    }

    if (Array.isArray(d?.driveLetters)) {
      for (const rawL of d.driveLetters) {
        const l = normalizeDriveLetterToken(rawL);
        if (l) letterSet.add(l);
      }
    }

    const driveLetters = Array.from(letterSet).sort();
    const isOsDisk = hasBootFlag || driveLetters.includes(osLetter);

    const totalGb =
      typeof d?.totalGb === 'number' && d.totalGb > 0
        ? d.totalGb
        : toGb(d?.Size);

    const freeGb =
      typeof d?.freeGb === 'number'
        ? d.freeGb
        : hasFreeData
        ? Math.round(freeSum * 10) / 10
        : undefined;

    return {
      id: `disk-${diskNumber}-${model.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || idx}`,
      diskNumber,
      model,
      mediaType: resolveStorageMediaType(rawBus, mediaRaw, model),
      busType: busType || undefined,
      partitionStyle: partStyle || undefined,
      totalGb,
      freeGb,
      driveLetters,
      isOsDisk,
      hasEfiSystem,
      healthStatus: health || undefined,
      serialNumber: serial || undefined
    };
  });

  // Exclude technician USB drives by default so they never appear on the customer's delivery report
  const filtered = options?.includeUsb ? devices : filterOutUsbStorageDevices(devices);
  return sortStorageDevicesOsFirst(filtered);
};

export const parseStorageDevicesPayload = (
  rawJson: string,
  targetDrive: string = 'C:',
  options?: { includeUsb?: boolean }
): DeliveryStorageDevice[] => {
  const trimmed = String(rawJson || '').trim();
  if (!trimmed) return [];
  try {
    const startIdx = trimmed.indexOf('{');
    const altIdx = trimmed.indexOf('[');
    const jsonStart =
      startIdx >= 0 && altIdx >= 0
        ? Math.min(startIdx, altIdx)
        : Math.max(startIdx, altIdx);
    if (jsonStart < 0) return [];
    const parsed = JSON.parse(trimmed.slice(jsonStart));
    if (Array.isArray(parsed)) {
      return buildStorageDevicesFromNativeDiskInfo({ disks: parsed }, targetDrive, options);
    }
    return buildStorageDevicesFromNativeDiskInfo(parsed, targetDrive, options);
  } catch {
    return [];
  }
};

export const collectStorageDevicesForDelivery = async (
  overrideTargetDrive?: string
): Promise<{
  devices: DeliveryStorageDevice[];
  source: 'live_ps' | 'native' | 'preview';
  excludedUsbCount: number;
}> => {
  const ctx = getRuntimeScanContext(overrideTargetDrive);
  const osLetter = normalizeDriveLetterToken(ctx.targetDrive || 'C:') || 'C:';

  if (!ctx.isLive) {
    return { devices: buildPreviewStorageDevices(), source: 'preview', excludedUsbCount: 0 };
  }

  try {
    const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$physMap = @{}
foreach ($pd in @(Get-PhysicalDisk)) {
  if ($null -ne $pd.DeviceId) { $physMap["$($pd.DeviceId)"] = $pd }
}
$disks = @(Get-Disk | ForEach-Object {
  $pd = $physMap["$($_.Number)"]
  [PSCustomObject]@{
    Number = [int]$_.Number
    FriendlyName = [string]$_.FriendlyName
    BusType = [string]$_.BusType
    MediaType = if ($pd) { [string]$pd.MediaType } else { '' }
    PartitionStyle = [string]$_.PartitionStyle
    Size = [double]$_.Size
    IsBoot = [bool]$_.IsBoot
    IsSystem = [bool]$_.IsSystem
    HealthStatus = if ($pd -and $pd.HealthStatus) { [string]$pd.HealthStatus } else { [string]$_.HealthStatus }
    SerialNumber = [string]$_.SerialNumber
  }
})
$partitions = @(Get-Partition | ForEach-Object {
  [PSCustomObject]@{
    DiskNumber = [int]$_.DiskNumber
    DriveLetter = if ($_.DriveLetter) { [string]$_.DriveLetter } else { $null }
    Type = [string]$_.Type
    IsBoot = [bool]$_.IsBoot
    IsSystem = [bool]$_.IsSystem
  }
})
$volumes = @(Get-Volume | Where-Object { $_.DriveLetter } | ForEach-Object {
  [PSCustomObject]@{
    DriveLetter = [string]$_.DriveLetter
    Size = [double]$_.Size
    SizeRemaining = [double]$_.SizeRemaining
    HealthStatus = [string]$_.HealthStatus
  }
})
[PSCustomObject]@{
  disks = $disks
  partitions = $partitions
  volumes = $volumes
} | ConvertTo-Json -Depth 4 -Compress
`.trim();

    const psRes = await systemApi.runPowerShell(psScript);
    if (psRes.success && psRes.output) {
      const allParsed = parseStorageDevicesPayload(psRes.output, osLetter, { includeUsb: true });
      const filtered = filterOutUsbStorageDevices(allParsed);
      if (allParsed.length > 0) {
        return {
          devices: filtered,
          source: 'live_ps',
          excludedUsbCount: allParsed.length - filtered.length
        };
      }
    }
  } catch {
    // fall through to native disk info
  }

  try {
    const nativeRes = await systemApi.getNativeDiskInfo();
    if (nativeRes.success && nativeRes.data) {
      const allParsed = buildStorageDevicesFromNativeDiskInfo(nativeRes.data, osLetter, {
        includeUsb: true
      });
      const filtered = filterOutUsbStorageDevices(allParsed);
      if (allParsed.length > 0) {
        return {
          devices: filtered,
          source: 'native',
          excludedUsbCount: allParsed.length - filtered.length
        };
      }
    }
  } catch {
    // ignore
  }

  return { devices: [], source: 'native', excludedUsbCount: 0 };
};

// ---------------------------------------------------------------------------
// Hardware Part Serial Number Auto-Extraction (Board / BIOS / RAM / Storage)
// ---------------------------------------------------------------------------

const PLACEHOLDER_HARDWARE_SERIALS = new Set<string>([
  '',
  '-',
  '--',
  'x',
  'none',
  'null',
  'n/a',
  'na',
  'not available',
  'not applicable',
  'not specified',
  'unknown',
  'invalid',
  'oem',
  'o.e.m.',
  'empty',
  'default string',
  'to be filled by o.e.m.',
  'to be filled by oem',
  'system serial number',
  'chassis serial number',
  'base board serial number',
  'asset tag',
  'mb-1234567890',
  '0123456789',
  '123456789',
  '1234567890'
]);

export const sanitizeHardwareSerial = (raw: unknown): string => {
  const cleaned = String(raw ?? '')
    .replace(/\u0000/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();
  if (PLACEHOLDER_HARDWARE_SERIALS.has(lower)) return '';
  if (/^([0xX\-_.*])\1{3,}$/.test(cleaned)) return '';
  return cleaned;
};

export interface HardwareSerialPartRow {
  partName: string;
  model: string;
  serialNo: string;
  source?: string;
}

export interface HardwarePartSerialExtractionResult {
  parts: HardwareSerialPartRow[];
  specsPatch: Partial<DeliverySpecsSnapshot>;
  storageDevices: DeliveryStorageDevice[];
  excludedUsbCount: number;
  boardSerial: string;
  biosSerial: string;
  source: 'live_ps' | 'preview';
}

export const buildPreviewHardwarePartSerials = (
  isKo: boolean = true
): HardwarePartSerialExtractionResult => {
  const storageDevices = buildPreviewStorageDevices();
  const osDisk = storageDevices.find((d) => d.isOsDisk) || storageDevices[0];
  return {
    parts: [
      {
        partName: 'CPU',
        model: 'AMD Ryzen 5 7500F (6C/12T)',
        serialNo: '',
        source: 'preview'
      },
      {
        partName: isKo ? '메인보드' : 'Motherboard',
        model: 'ASUS PRIME B650M-A II',
        serialNo: '2409MB884120K',
        source: 'preview'
      },
      {
        partName: isKo ? '메모리 (RAM #1)' : 'RAM #1',
        model: 'Samsung 16GB 5600MT/s (M323R2GA3BB0-CQK)',
        serialNo: '3A910F22',
        source: 'preview'
      },
      {
        partName: isKo ? '메모리 (RAM #2)' : 'RAM #2',
        model: 'Samsung 16GB 5600MT/s (M323R2GA3BB0-CQK)',
        serialNo: '3A910F23',
        source: 'preview'
      },
      ...storageDevices.map((d) => ({
        partName: d.isOsDisk
          ? `${d.mediaType} (OS)`
          : d.mediaType,
        model: `${d.model}${d.totalGb > 0 ? ` · ${d.totalGb}GB` : ''}`,
        serialNo: sanitizeHardwareSerial(d.serialNumber),
        source: 'preview'
      })),
      {
        partName: isKo ? '그래픽카드 (GPU)' : 'GPU',
        model: 'NVIDIA GeForce RTX 4060',
        serialNo: '',
        source: 'preview'
      }
    ],
    specsPatch: {
      cpuModel: 'AMD Ryzen 5 7500F (6C/12T)',
      boardModel: 'ASUS PRIME B650M-A II',
      boardSerial: '2409MB884120K',
      ramSummary: '32GB · 2 DIMM · 5600MT/s',
      gpuSummary: 'NVIDIA GeForce RTX 4060',
      storageSummary: formatStorageSummaryLine(storageDevices, isKo),
      biosVersion: '3024 (2025-11)'
    },
    storageDevices,
    excludedUsbCount: 0,
    boardSerial: '2409MB884120K',
    biosSerial: osDisk?.serialNumber || '',
    source: 'preview'
  };
};

export const parseHardwarePartSerialsPayload = (
  rawJson: string,
  targetDrive: string = 'C:',
  isKo: boolean = true
): HardwarePartSerialExtractionResult => {
  const emptyResult: HardwarePartSerialExtractionResult = {
    parts: [],
    specsPatch: {},
    storageDevices: [],
    excludedUsbCount: 0,
    boardSerial: '',
    biosSerial: '',
    source: 'live_ps'
  };
  const trimmed = String(rawJson || '').trim();
  if (!trimmed) return emptyResult;
  const startIdx = trimmed.indexOf('{');
  if (startIdx < 0) return emptyResult;

  try {
    const parsed = JSON.parse(trimmed.slice(startIdx)) as Record<string, any>;
    const parts: HardwareSerialPartRow[] = [];
    const specsPatch: Partial<DeliverySpecsSnapshot> = {};

    // CPU
    const cpuObj = parsed.cpu && typeof parsed.cpu === 'object' ? parsed.cpu : null;
    const cpuName = String(cpuObj?.Name || '').replace(/\s+/g, ' ').trim();
    if (cpuName) {
      const cores = Number(cpuObj?.NumberOfCores) || 0;
      const threads = Number(cpuObj?.NumberOfLogicalProcessors) || 0;
      const cpuLabel = cores > 0 && threads > 0 ? `${cpuName} (${cores}C/${threads}T)` : cpuName;
      specsPatch.cpuModel = cpuLabel;
      parts.push({
        partName: 'CPU',
        model: cpuLabel,
        serialNo: sanitizeHardwareSerial(cpuObj?.ProcessorId),
        source: 'Win32_Processor'
      });
    }

    // Motherboard + BIOS serial fallback
    const boardObj = parsed.board && typeof parsed.board === 'object' ? parsed.board : null;
    const biosObj = parsed.bios && typeof parsed.bios === 'object' ? parsed.bios : null;
    const boardName = [
      String(boardObj?.Manufacturer || '').trim(),
      String(boardObj?.Product || '').trim()
    ]
      .filter(Boolean)
      .join(' ');
    const boardSerial = sanitizeHardwareSerial(boardObj?.SerialNumber);
    const biosSerial = sanitizeHardwareSerial(biosObj?.SerialNumber);
    const resolvedBoardSerial = boardSerial || biosSerial;
    if (boardName || resolvedBoardSerial) {
      if (boardName) specsPatch.boardModel = boardName;
      if (resolvedBoardSerial) specsPatch.boardSerial = resolvedBoardSerial;
      parts.push({
        partName: isKo ? '메인보드' : 'Motherboard',
        model: boardName || (isKo ? '메인보드 정보' : 'System Board'),
        serialNo: resolvedBoardSerial,
        source: boardSerial ? 'Win32_BaseBoard' : 'Win32_BIOS'
      });
    }
    const biosVer = String(biosObj?.SMBIOSBIOSVersion || '').trim();
    const biosDate = String(biosObj?.ReleaseDate || '').trim();
    if (biosVer) {
      specsPatch.biosVersion = biosDate ? `${biosVer} (${biosDate})` : biosVer;
    }

    // RAM DIMMs
    const rawRams = Array.isArray(parsed.rams) ? parsed.rams : parsed.rams ? [parsed.rams] : [];
    let totalRamGb = 0;
    let firstSpeed = 0;
    const ramRows: HardwareSerialPartRow[] = [];
    rawRams.forEach((ram: any, idx: number) => {
      if (!ram || typeof ram !== 'object') return;
      const capBytes = Number(ram.Capacity) || 0;
      const capGb = capBytes > 0 ? Math.round((capBytes / 1073741824) * 10) / 10 : 0;
      totalRamGb += capGb;
      const speed = Number(ram.Speed) || 0;
      if (!firstSpeed && speed > 0) firstSpeed = speed;
      const mfg = String(ram.Manufacturer || '').trim();
      const partNo = sanitizeHardwareSerial(ram.PartNumber) || String(ram.PartNumber || '').trim();
      const cleanPartNo = PLACEHOLDER_HARDWARE_SERIALS.has(partNo.toLowerCase()) ? '' : partNo;
      const sn = sanitizeHardwareSerial(ram.SerialNumber);
      const modelDesc = [
        mfg && !/unknown/i.test(mfg) ? mfg : '',
        capGb > 0 ? `${capGb}GB` : '',
        speed > 0 ? `${speed}MT/s` : '',
        cleanPartNo ? `(${cleanPartNo})` : ''
      ]
        .filter(Boolean)
        .join(' ');
      if (modelDesc || sn) {
        ramRows.push({
          partName:
            rawRams.length > 1
              ? isKo
                ? `메모리 (RAM #${idx + 1})`
                : `RAM #${idx + 1}`
              : isKo
              ? '메모리 (RAM)'
              : 'RAM',
          model: modelDesc || (isKo ? '시스템 메모리' : 'Memory Module'),
          serialNo: sn,
          source: 'Win32_PhysicalMemory'
        });
      }
    });
    if (ramRows.length > 0) {
      parts.push(...ramRows);
      specsPatch.ramSummary = [
        totalRamGb > 0 ? `${Math.round(totalRamGb)}GB` : '',
        `${ramRows.length} DIMM`,
        firstSpeed > 0 ? `${firstSpeed}MT/s` : ''
      ]
        .filter(Boolean)
        .join(' · ');
    }

    // Non-USB Storage Drives
    const allDisks = buildStorageDevicesFromNativeDiskInfo(
      {
        disks: Array.isArray(parsed.disks) ? parsed.disks : [],
        partitions: Array.isArray(parsed.partitions) ? parsed.partitions : [],
        volumes: Array.isArray(parsed.volumes) ? parsed.volumes : []
      },
      targetDrive,
      { includeUsb: true }
    );
    const nonUsbDisks = filterOutUsbStorageDevices(allDisks);
    const excludedUsbCount = Math.max(0, allDisks.length - nonUsbDisks.length);
    for (const d of nonUsbDisks) {
      const sizeStr = d.totalGb > 0 ? `${d.totalGb}GB` : '';
      parts.push({
        partName: d.isOsDisk ? `${d.mediaType} (OS)` : d.mediaType,
        model: [d.model, sizeStr].filter(Boolean).join(' · '),
        serialNo: sanitizeHardwareSerial(d.serialNumber),
        source: 'Get-Disk'
      });
    }
    if (nonUsbDisks.length > 0) {
      specsPatch.storageSummary = formatStorageSummaryLine(nonUsbDisks, isKo);
    }

    // GPU
    const gpuList = (Array.isArray(parsed.gpus) ? parsed.gpus : parsed.gpus ? [parsed.gpus] : [])
      .map((g: unknown) => String(g ?? '').trim())
      .filter(Boolean);
    if (gpuList.length > 0) {
      const discrete =
        gpuList.find((name: string) => /nvidia|geforce|radeon|amd|arc/i.test(name)) || gpuList[0];
      specsPatch.gpuSummary = gpuList.join(' / ');
      parts.push({
        partName: isKo ? '그래픽카드 (GPU)' : 'GPU',
        model: discrete,
        serialNo: '',
        source: 'Win32_VideoController'
      });
    }

    return {
      parts,
      specsPatch,
      storageDevices: nonUsbDisks,
      excludedUsbCount,
      boardSerial,
      biosSerial,
      source: 'live_ps'
    };
  } catch {
    return emptyResult;
  }
};

export const extractHardwarePartSerials = async (
  overrideTargetDrive?: string,
  isKo: boolean = true
): Promise<HardwarePartSerialExtractionResult> => {
  const ctx = getRuntimeScanContext(overrideTargetDrive);
  const osLetter = normalizeDriveLetterToken(ctx.targetDrive || 'C:') || 'C:';

  if (!ctx.isLive) {
    return buildPreviewHardwarePartSerials(isKo);
  }

  try {
    const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1 Name, NumberOfCores, NumberOfLogicalProcessors, ProcessorId
$bb = Get-CimInstance Win32_BaseBoard | Select-Object -First 1 Manufacturer, Product, SerialNumber
$bios = Get-CimInstance Win32_BIOS | Select-Object -First 1 SMBIOSBIOSVersion, SerialNumber, ReleaseDate
$rams = @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object {
  [PSCustomObject]@{
    Manufacturer = [string]$_.Manufacturer
    PartNumber = [string]$_.PartNumber
    SerialNumber = [string]$_.SerialNumber
    Capacity = [double]$_.Capacity
    Speed = [int]$_.Speed
    DeviceLocator = [string]$_.DeviceLocator
  }
})
$gpus = @(Get-CimInstance Win32_VideoController | ForEach-Object { [string]$_.Name } | Where-Object { $_ })
$physMap = @{}
foreach ($pd in @(Get-PhysicalDisk)) {
  if ($null -ne $pd.DeviceId) { $physMap["$($pd.DeviceId)"] = $pd }
}
$disks = @(Get-Disk | ForEach-Object {
  $pd = $physMap["$($_.Number)"]
  [PSCustomObject]@{
    Number = [int]$_.Number
    FriendlyName = [string]$_.FriendlyName
    BusType = [string]$_.BusType
    MediaType = if ($pd) { [string]$pd.MediaType } else { '' }
    PartitionStyle = [string]$_.PartitionStyle
    Size = [double]$_.Size
    IsBoot = [bool]$_.IsBoot
    IsSystem = [bool]$_.IsSystem
    HealthStatus = if ($pd -and $pd.HealthStatus) { [string]$pd.HealthStatus } else { [string]$_.HealthStatus }
    SerialNumber = if ($_.SerialNumber) { [string]$_.SerialNumber } elseif ($pd -and $pd.SerialNumber) { [string]$pd.SerialNumber } else { '' }
  }
})
$partitions = @(Get-Partition | ForEach-Object {
  [PSCustomObject]@{
    DiskNumber = [int]$_.DiskNumber
    DriveLetter = if ($_.DriveLetter) { [string]$_.DriveLetter } else { $null }
    Type = [string]$_.Type
    IsBoot = [bool]$_.IsBoot
    IsSystem = [bool]$_.IsSystem
  }
})
$volumes = @(Get-Volume | Where-Object { $_.DriveLetter } | ForEach-Object {
  [PSCustomObject]@{
    DriveLetter = [string]$_.DriveLetter
    Size = [double]$_.Size
    SizeRemaining = [double]$_.SizeRemaining
    HealthStatus = [string]$_.HealthStatus
  }
})
[PSCustomObject]@{
  cpu = if ($cpu) { @{ Name = [string]$cpu.Name; NumberOfCores = [int]$cpu.NumberOfCores; NumberOfLogicalProcessors = [int]$cpu.NumberOfLogicalProcessors; ProcessorId = [string]$cpu.ProcessorId } } else { $null }
  board = if ($bb) { @{ Manufacturer = [string]$bb.Manufacturer; Product = [string]$bb.Product; SerialNumber = [string]$bb.SerialNumber } } else { $null }
  bios = if ($bios) { @{ SMBIOSBIOSVersion = [string]$bios.SMBIOSBIOSVersion; SerialNumber = [string]$bios.SerialNumber; ReleaseDate = if ($bios.ReleaseDate) { try { ([datetime]$bios.ReleaseDate).ToString('yyyy-MM') } catch { '' } } else { '' } } } else { $null }
  rams = $rams
  gpus = $gpus
  disks = $disks
  partitions = $partitions
  volumes = $volumes
} | ConvertTo-Json -Depth 4 -Compress
`.trim();

    const psRes = await systemApi.runPowerShell(psScript, 'Delivery:ExtractHardwareSerials');
    if (psRes.success && psRes.output) {
      const parsed = parseHardwarePartSerialsPayload(psRes.output, osLetter, isKo);
      if (parsed.parts.length > 0 || parsed.storageDevices.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fallback below
  }

  const diskFallback = await collectStorageDevicesForDelivery(osLetter);
  const cleanDisks = filterOutUsbStorageDevices(diskFallback.devices);
  return {
    parts: cleanDisks.map((d) => ({
      partName: d.isOsDisk ? `${d.mediaType} (OS)` : d.mediaType,
      model: [d.model, d.totalGb > 0 ? `${d.totalGb}GB` : ''].filter(Boolean).join(' · '),
      serialNo: sanitizeHardwareSerial(d.serialNumber),
      source: 'disk_fallback'
    })),
    specsPatch:
      cleanDisks.length > 0 ? { storageSummary: formatStorageSummaryLine(cleanDisks, isKo) } : {},
    storageDevices: cleanDisks,
    excludedUsbCount: diskFallback.excludedUsbCount,
    boardSerial: '',
    biosSerial: '',
    source: 'live_ps'
  };
};

export const buildPartSerialRowsFromDeliveryData = (
  specs?: Partial<DeliverySpecsSnapshot> | null,
  storageDevices?: DeliveryStorageDevice[] | null,
  options?: { isKo?: boolean; boardSerial?: string }
): HardwareSerialPartRow[] => {
  const isKo = options?.isKo ?? true;
  const rows: HardwareSerialPartRow[] = [];
  if (specs?.cpuModel?.trim()) {
    rows.push({ partName: 'CPU', model: specs.cpuModel.trim(), serialNo: '' });
  }
  if (specs?.boardModel?.trim() || options?.boardSerial) {
    rows.push({
      partName: isKo ? '메인보드' : 'Motherboard',
      model: specs?.boardModel?.trim() || (isKo ? '메인보드' : 'Motherboard'),
      serialNo: sanitizeHardwareSerial(options?.boardSerial)
    });
  }
  if (specs?.ramSummary?.trim()) {
    rows.push({
      partName: isKo ? '메모리 (RAM)' : 'RAM',
      model: specs.ramSummary.trim(),
      serialNo: ''
    });
  }
  const cleanDisks = filterOutUsbStorageDevices(storageDevices || []);
  if (cleanDisks.length > 0) {
    for (const d of cleanDisks) {
      rows.push({
        partName: d.isOsDisk ? `${d.mediaType} (OS)` : d.mediaType,
        model: [d.model, d.totalGb > 0 ? `${d.totalGb}GB` : ''].filter(Boolean).join(' · '),
        serialNo: sanitizeHardwareSerial(d.serialNumber)
      });
    }
  } else if (specs?.storageSummary?.trim()) {
    rows.push({
      partName: isKo ? '저장장치' : 'Storage',
      model: specs.storageSummary.trim(),
      serialNo: ''
    });
  }
  if (specs?.gpuSummary?.trim()) {
    rows.push({
      partName: isKo ? '그래픽카드 (GPU)' : 'GPU',
      model: specs.gpuSummary.trim(),
      serialNo: ''
    });
  }
  return rows;
};

// ---------------------------------------------------------------------------
// Local persistence (Shop Profile & Issued Delivery History)
// ---------------------------------------------------------------------------

export const loadShopProfile = (): DeliveryShopProfile => {
  try {
    const raw = safeStorage.getItem(DELIVERY_SHOP_PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultShopProfile();
    const parsed = JSON.parse(raw);
    const defaults = createDefaultShopProfile();
    const months = Number(parsed?.warrantyMonths);
    return {
      shopName: typeof parsed?.shopName === 'string' ? parsed.shopName.slice(0, 120) : '',
      contactPhone:
        typeof parsed?.contactPhone === 'string' ? parsed.contactPhone.slice(0, 60) : '',
      address: typeof parsed?.address === 'string' ? parsed.address.slice(0, 200) : '',
      technicianName:
        typeof parsed?.technicianName === 'string' ? parsed.technicianName.slice(0, 80) : '',
      warrantyMonths:
        Number.isFinite(months) && months >= 0 && months <= 120 ? Math.round(months) : 12,
      warrantyTermsKo:
        typeof parsed?.warrantyTermsKo === 'string' && parsed.warrantyTermsKo.trim()
          ? parsed.warrantyTermsKo.slice(0, MAX_REMARKS_OR_WARRANTY_CHARS)
          : defaults.warrantyTermsKo,
      warrantyTermsEn:
        typeof parsed?.warrantyTermsEn === 'string' && parsed.warrantyTermsEn.trim()
          ? parsed.warrantyTermsEn.slice(0, MAX_REMARKS_OR_WARRANTY_CHARS)
          : defaults.warrantyTermsEn,
      stampImageDataUrl: sanitizeShopImageDataUrl(parsed?.stampImageDataUrl),
      signatureImageDataUrl: sanitizeShopImageDataUrl(parsed?.signatureImageDataUrl)
    };
  } catch {
    return createDefaultShopProfile();
  }
};

export const saveShopProfile = (profile: DeliveryShopProfile): DeliveryShopProfile => {
  const sanitized: DeliveryShopProfile = {
    shopName: profile.shopName.trim().slice(0, 120),
    contactPhone: profile.contactPhone.trim().slice(0, 60),
    address: profile.address.trim().slice(0, 200),
    technicianName: profile.technicianName.trim().slice(0, 80),
    warrantyMonths: Math.min(120, Math.max(0, Math.round(Number(profile.warrantyMonths) || 0))),
    warrantyTermsKo: profile.warrantyTermsKo.trim().slice(0, MAX_REMARKS_OR_WARRANTY_CHARS),
    warrantyTermsEn: profile.warrantyTermsEn.trim().slice(0, MAX_REMARKS_OR_WARRANTY_CHARS),
    stampImageDataUrl: sanitizeShopImageDataUrl(profile.stampImageDataUrl),
    signatureImageDataUrl: sanitizeShopImageDataUrl(profile.signatureImageDataUrl)
  };
  safeStorage.setItem(DELIVERY_SHOP_PROFILE_STORAGE_KEY, JSON.stringify(sanitized));
  return sanitized;
};

export const loadDefaultRemarks = (): string => {
  try {
    const raw = safeStorage.getItem(DELIVERY_DEFAULT_REMARKS_STORAGE_KEY);
    return typeof raw === 'string' ? raw.slice(0, MAX_REMARKS_OR_WARRANTY_CHARS) : '';
  } catch {
    return '';
  }
};

export const saveDefaultRemarks = (text: string): string => {
  const sanitized = String(text ?? '').trim().slice(0, MAX_REMARKS_OR_WARRANTY_CHARS);
  if (!sanitized) {
    safeStorage.removeItem(DELIVERY_DEFAULT_REMARKS_STORAGE_KEY);
    return '';
  }
  safeStorage.setItem(DELIVERY_DEFAULT_REMARKS_STORAGE_KEY, sanitized);
  return sanitized;
};

export type DeliveryTextTemplateKind = 'remarks' | 'warranty';

export interface DeliveryTextTemplate {
  id: string;
  kind: DeliveryTextTemplateKind;
  label: string;
  content: string;
  savedAt: string;
}

export const listDeliveryTextTemplates = (
  kind?: DeliveryTextTemplateKind
): DeliveryTextTemplate[] => {
  try {
    const raw = safeStorage.getItem(DELIVERY_TEXT_TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is DeliveryTextTemplate =>
        Boolean(
          item &&
            typeof item.id === 'string' &&
            (item.kind === 'remarks' || item.kind === 'warranty') &&
            typeof item.label === 'string' &&
            item.label.trim() &&
            typeof item.content === 'string' &&
            item.content.trim()
        )
    );
    return kind ? valid.filter((t) => t.kind === kind) : valid;
  } catch {
    return [];
  }
};

export const saveDeliveryTextTemplate = (
  kind: DeliveryTextTemplateKind,
  label: string,
  content: string
): DeliveryTextTemplate | null => {
  const cleanLabel = String(label ?? '').trim().slice(0, 40);
  const cleanContent = String(content ?? '').trim().slice(0, MAX_REMARKS_OR_WARRANTY_CHARS);
  if (!cleanLabel || !cleanContent) return null;

  const entry: DeliveryTextTemplate = {
    id: `tpl-${kind}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    kind,
    label: cleanLabel,
    content: cleanContent,
    savedAt: new Date().toISOString()
  };

  const all = listDeliveryTextTemplates();
  const others = all.filter((t) => t.kind !== kind);
  const sameKind = all
    .filter((t) => t.kind === kind && t.label !== cleanLabel)
    .slice(0, MAX_TEXT_TEMPLATES_PER_KIND - 1);

  const next = [entry, ...sameKind, ...others];
  safeStorage.setItem(DELIVERY_TEXT_TEMPLATES_STORAGE_KEY, JSON.stringify(next));
  return entry;
};

export const deleteDeliveryTextTemplate = (id: string): DeliveryTextTemplate[] => {
  const next = listDeliveryTextTemplates().filter((t) => t.id !== id);
  safeStorage.setItem(DELIVERY_TEXT_TEMPLATES_STORAGE_KEY, JSON.stringify(next));
  return next;
};

export const listDeliveryHistory = (): DeliveryInspectionRecord[] => {
  try {
    const raw = safeStorage.getItem(DELIVERY_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is DeliveryInspectionRecord =>
          Boolean(
            item &&
              typeof item.id === 'string' &&
              item.order &&
              typeof item.order.certificateNo === 'string' &&
              Array.isArray(item.checklist)
          )
      )
      .map((item) => ({
        ...item,
        shop: item.shop
          ? {
              ...item.shop,
              stampImageDataUrl: sanitizeShopImageDataUrl(item.shop.stampImageDataUrl),
              signatureImageDataUrl: sanitizeShopImageDataUrl(item.shop.signatureImageDataUrl)
            }
          : createDefaultShopProfile()
      }));
  } catch {
    return [];
  }
};

export const saveDeliveryRecord = (
  record: Omit<DeliveryInspectionRecord, 'id' | 'savedAt' | 'verdict'> & {
    id?: string;
    savedAt?: string;
  }
): DeliveryInspectionRecord => {
  const cleanShop: DeliveryShopProfile = {
    ...record.shop,
    stampImageDataUrl: sanitizeShopImageDataUrl(record.shop?.stampImageDataUrl),
    signatureImageDataUrl: sanitizeShopImageDataUrl(record.shop?.signatureImageDataUrl)
  };
  const full: DeliveryInspectionRecord = {
    ...record,
    shop: cleanShop,
    id: record.id || `deliv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    savedAt: record.savedAt || new Date().toISOString(),
    verdict: computeDeliveryVerdict(record.checklist)
  };
  const existing = listDeliveryHistory().filter((r) => r.id !== full.id);
  let next = [full, ...existing].slice(0, MAX_DELIVERY_HISTORY_ENTRIES);
  let serialized = JSON.stringify(next);
  if (serialized.length > MAX_HISTORY_STORAGE_BYTES) {
    // Protect localStorage quota by stripping embedded stamp/signature images from older entries
    next = next.map((item, idx) =>
      idx === 0
        ? item
        : {
            ...item,
            shop: {
              ...item.shop,
              stampImageDataUrl: undefined,
              signatureImageDataUrl: undefined
            }
          }
    );
    serialized = JSON.stringify(next);
  }
  safeStorage.setItem(DELIVERY_HISTORY_STORAGE_KEY, serialized);
  return full;
};

export const deleteDeliveryRecord = (id: string): DeliveryInspectionRecord[] => {
  const next = listDeliveryHistory().filter((r) => r.id !== id);
  safeStorage.setItem(DELIVERY_HISTORY_STORAGE_KEY, JSON.stringify(next));
  return next;
};

export const clearDeliveryHistory = (): void => {
  safeStorage.removeItem(DELIVERY_HISTORY_STORAGE_KEY);
};

// ---------------------------------------------------------------------------
// Printable A4 HTML Certificate & Plain-Text Summary Formatters
// ---------------------------------------------------------------------------

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getStatusLabel = (status: DeliveryCheckStatus, isKo: boolean): string => {
  switch (status) {
    case 'pass':
      return isKo ? '정상' : 'PASS';
    case 'fail':
      return isKo ? '불량/조치필요' : 'FAIL';
    case 'na':
      return isKo ? '해당없음' : 'N/A';
    default:
      return isKo ? '미확인' : 'PENDING';
  }
};

export interface DeliveryFilenameContext {
  certificateNo?: string;
  orderNo?: string;
  customerName?: string;
  inspectionDate?: string;
  shopName?: string;
  tag?: string;
  format?: string;
  prefixOverride?: string;
  now?: Date;
}

export const formatDeliveryFilenameByRule = (
  rule: Partial<DeliveryFilenameRule> | undefined,
  ctx: DeliveryFilenameContext,
  ext: 'pdf' | 'html' | 'txt' = 'pdf',
  isKo: boolean = true
): string => {
  const normalized = normalizeFilenameRule(rule, createDefaultFilenameRule(isKo));
  const now = ctx.now || new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const rawDate = String(ctx.inspectionDate || '').replace(/[^0-9]/g, '');
  const yyyy = rawDate.length >= 4 ? rawDate.slice(0, 4) : String(now.getFullYear());
  const mm = rawDate.length >= 6 ? rawDate.slice(4, 6) : pad(now.getMonth() + 1);
  const dd = rawDate.length >= 8 ? rawDate.slice(6, 8) : pad(now.getDate());
  const dateCompact = `${yyyy}${mm}${dd}`;
  const hhmm = `${pad(now.getHours())}${pad(now.getMinutes())}`;

  const tokenMap: Record<string, string> = {
    '{PREFIX}': sanitizeFilenameSegment(ctx.prefixOverride || normalized.prefix, 24),
    '{DATE}': dateCompact,
    '{YYYY}': yyyy,
    '{MM}': mm,
    '{DD}': dd,
    '{HHMM}': hhmm,
    '{SHOP}': sanitizeFilenameSegment(ctx.shopName, 24),
    '{CUSTOMER}': sanitizeFilenameSegment(ctx.customerName, 24),
    '{CERT}': sanitizeFilenameSegment(ctx.certificateNo, 36),
    '{ORDER}': sanitizeFilenameSegment(ctx.orderNo, 32),
    '{TAG}': sanitizeFilenameSegment(ctx.tag, 24),
    '{FORMAT}': sanitizeFilenameSegment(ctx.format, 12)
  };

  const sep = normalized.separator;
  const segments = normalized.pattern
    .split(/[_\-\s]+/)
    .map((segment) => {
      let resolved = segment;
      for (const [token, value] of Object.entries(tokenMap)) {
        resolved = resolved.split(token).join(value);
      }
      return sanitizeFilenameSegment(resolved, 64);
    })
    .filter((s) => s.length > 0);

  let rendered = segments.join(sep).slice(0, 120).replace(/^[_.\-\s]+|[_.\-\s]+$/g, '');

  if (!rendered) {
    rendered = sanitizeFilenameSegment(ctx.certificateNo || ctx.prefixOverride || normalized.prefix, 36) || 'certificate';
  }
  if (WINDOWS_RESERVED_BASENAME_RE.test(rendered)) {
    rendered = `_${rendered}`;
  }
  return `${rendered}.${ext}`;
};

export const previewDeliveryFilename = (
  rule: Partial<DeliveryFilenameRule> | undefined,
  sample: Partial<DeliveryFilenameContext> = {},
  ext: 'pdf' | 'html' | 'txt' = 'pdf',
  isKo: boolean = true
): string =>
  formatDeliveryFilenameByRule(
    rule,
    {
      certificateNo: sample.certificateNo || 'BF-20261229-001',
      orderNo: sample.orderNo || 'ORD-261229-001',
      customerName: sample.customerName || (isKo ? '홍길동' : 'Customer'),
      inspectionDate: sample.inspectionDate || '2026-12-29',
      shopName: sample.shopName || (isKo ? '청운PC' : 'ShopPC'),
      tag: sample.tag || 'PC-12',
      format: sample.format || 'A4',
      now: sample.now || new Date(2026, 11, 29, 14, 30)
    },
    ext,
    isKo
  );

export const buildDeliveryExportFilename = (
  order: Pick<DeliveryOrderMeta, 'certificateNo' | 'customerName' | 'inspectionDate'> &
    Partial<Pick<DeliveryOrderMeta, 'orderNo' | 'serialOrTag'>>,
  ext: 'pdf' | 'html' | 'txt',
  isKo: boolean = true,
  extras?: { shopName?: string; format?: string },
  ruleOverride?: Partial<DeliveryFilenameRule>
): string => {
  const rule = ruleOverride ?? loadDeliveryFilenameRule(isKo);
  return formatDeliveryFilenameByRule(
    rule,
    {
      certificateNo: order.certificateNo || 'certificate',
      orderNo: order.orderNo,
      customerName: order.customerName,
      inspectionDate: order.inspectionDate,
      shopName: extras?.shopName,
      tag: order.serialOrTag,
      format: extras?.format
    },
    ext,
    isKo
  );
};

export const buildDeliveryPdfFilename = (
  order: Pick<DeliveryOrderMeta, 'certificateNo' | 'customerName' | 'inspectionDate'> &
    Partial<Pick<DeliveryOrderMeta, 'orderNo' | 'serialOrTag'>>,
  isKo: boolean = true,
  extras?: { shopName?: string; format?: string },
  ruleOverride?: Partial<DeliveryFilenameRule>
): string => buildDeliveryExportFilename(order, 'pdf', isKo, extras, ruleOverride);

export const formatDeliveryCertificateHtml = (
  record: Pick<
    DeliveryInspectionRecord,
    'shop' | 'order' | 'specs' | 'storageDevices' | 'checklist' | 'verdict' | 'linkedScan'
  >,
  isKo: boolean = true
): string => {
  const { shop, order, specs, storageDevices, checklist, verdict, linkedScan } = record;
  const safeStampUrl = sanitizeShopImageDataUrl(shop?.stampImageDataUrl);
  const safeSignatureUrl = sanitizeShopImageDataUrl(shop?.signatureImageDataUrl);
  const sortedDevices = sortStorageDevicesOsFirst(filterOutUsbStorageDevices(storageDevices || []));
  const osDevices = sortedDevices.filter((d) => d.isOsDisk);
  const extraDevices = sortedDevices.filter((d) => !d.isOsDisk);
  const buildLabel = DELIVERY_BUILD_TYPE_META[order.buildType]
    ? isKo
      ? DELIVERY_BUILD_TYPE_META[order.buildType].labelKo
      : DELIVERY_BUILD_TYPE_META[order.buildType].labelEn
    : order.buildType;

  const verdictTitle =
    verdict.verdict === 'pass'
      ? isKo
        ? '출고 적합 · 이상 없음'
        : 'PASSED · READY FOR DELIVERY'
      : verdict.verdict === 'fail'
      ? isKo
        ? '출고 보류 · 조치 필요'
        : 'HOLD · ACTION REQUIRED'
      : isKo
      ? '검수 진행 중 · 확인 필요'
      : 'CONDITIONAL · REVIEW NEEDED';

  const verdictColor =
    verdict.verdict === 'pass'
      ? '#047857'
      : verdict.verdict === 'fail'
      ? '#b91c1c'
      : '#b45309';

  const verdictBg =
    verdict.verdict === 'pass'
      ? '#ecfdf5'
      : verdict.verdict === 'fail'
      ? '#fef2f2'
      : '#fffbeb';

  const specStorageValue =
    sortedDevices.length > 0
      ? formatStorageSummaryLine(sortedDevices, isKo)
      : specs.storageSummary || '-';

  const specRows: Array<[string, string]> = [
    [isKo ? '운영체제 (OS)' : 'Operating System', specs.osLabel || '-'],
    ['CPU', specs.cpuModel || '-'],
    [isKo ? '메모리 (RAM)' : 'Memory (RAM)', specs.ramSummary || '-'],
    [isKo ? '그래픽 (GPU)' : 'Graphics (GPU)', specs.gpuSummary || '-'],
    [isKo ? '메인보드' : 'Motherboard', specs.boardModel || '-'],
    [isKo ? 'BIOS 버전' : 'BIOS Version', specs.biosVersion || '-'],
    [
      isKo
        ? sortedDevices.length > 1
          ? `저장장치 (총 ${sortedDevices.length}개)`
          : '저장장치'
        : sortedDevices.length > 1
        ? `Storage (${sortedDevices.length} drives)`
        : 'Storage',
      specStorageValue
    ],
    [isKo ? '보안 환경' : 'Security Posture', specs.securityPosture || '-']
  ];

  const renderStorageRow = (d: DeliveryStorageDevice) => {
    const roleBadge = d.isOsDisk
      ? `<span style="display:inline-block;padding:2px 7px;border-radius:4px;font-size:10.5px;font-weight:800;color:#047857;background:#ecfdf5;border:1px solid #6ee7b7;white-space:nowrap;">${escapeHtml(
          isKo ? 'Windows 설치됨' : 'OS INSTALLED'
        )}</span>`
      : `<span style="display:inline-block;padding:2px 7px;border-radius:4px;font-size:10.5px;font-weight:700;color:#475569;background:#f1f5f9;border:1px solid #cbd5e1;white-space:nowrap;">${escapeHtml(
          isKo ? '보조 / 데이터' : 'Data / Extra'
        )}</span>`;
    const rowBg = d.isOsDisk ? 'background:#f0fdf4;' : '';
    const diskNo = typeof d.diskNumber === 'number' ? `Disk ${d.diskNumber}` : '-';
    const letters = d.driveLetters.length > 0 ? d.driveLetters.join(', ') : '-';
    const sizeText =
      d.totalGb > 0
        ? typeof d.freeGb === 'number'
          ? `${d.totalGb} GB (${isKo ? '여유' : 'Free'} ${d.freeGb} GB)`
          : `${d.totalGb} GB`
        : '-';
    const typeText = [d.mediaType, d.partitionStyle].filter(Boolean).join(' · ') || '-';
    const healthColor = /healthy|ok|정상/i.test(String(d.healthStatus || ''))
      ? '#047857'
      : /warning|unhealthy|bad|주의|불량/i.test(String(d.healthStatus || ''))
      ? '#b91c1c'
      : '#475569';
    return `
      <tr style="${rowBg}">
        <td style="text-align:center;font-family:monospace;font-size:11px;white-space:nowrap;">${escapeHtml(diskNo)}</td>
        <td style="text-align:center;">${roleBadge}</td>
        <td>
          <div style="font-weight:${d.isOsDisk ? '800' : '600'};color:#0f172a;">${escapeHtml(d.model || '-')}</div>
          ${
            d.serialNumber || d.note
              ? `<div style="font-size:10px;color:#64748b;">${escapeHtml([d.serialNumber ? `S/N: ${d.serialNumber}` : '', d.note || ''].filter(Boolean).join(' · '))}</div>`
              : ''
          }
        </td>
        <td style="font-size:11px;color:#334155;white-space:nowrap;">${escapeHtml(typeText)}</td>
        <td style="font-size:11px;color:#0f172a;font-weight:700;white-space:nowrap;">${escapeHtml(letters)}</td>
        <td style="font-size:11px;color:#334155;white-space:nowrap;">${escapeHtml(sizeText)}</td>
        <td style="text-align:center;font-size:11px;font-weight:700;color:${healthColor};white-space:nowrap;">${escapeHtml(d.healthStatus || '-')}</td>
      </tr>`;
  };

  const storageSectionHtml =
    sortedDevices.length > 0
      ? `
      <div class="section">
        <div class="section-title">${escapeHtml(
          isKo
            ? `저장장치 구성 및 Windows 설치 디스크 (${sortedDevices.length}개 연결 · OS 디스크 ${osDevices.length}개${
                extraDevices.length > 0 ? ` · 추가 ${extraDevices.length}개` : ''
              })`
            : `Storage Devices & OS Boot Drive (${sortedDevices.length} total · ${osDevices.length} OS${
                extraDevices.length > 0 ? ` · ${extraDevices.length} Data` : ''
              })`
        )}</div>
        <table>
          <thead>
            <tr>
              <th style="width:62px;text-align:center;">${escapeHtml(isKo ? '번호' : 'Disk')}</th>
              <th style="width:108px;text-align:center;">${escapeHtml(isKo ? '구분' : 'Role')}</th>
              <th>${escapeHtml(isKo ? '모델명' : 'Model')}</th>
              <th style="width:110px;">${escapeHtml(isKo ? '유형 / 파티션' : 'Type / Style')}</th>
              <th style="width:72px;">${escapeHtml(isKo ? '드라이브' : 'Letter')}</th>
              <th style="width:130px;">${escapeHtml(isKo ? '용량 (여유)' : 'Capacity')}</th>
              <th style="width:68px;text-align:center;">${escapeHtml(isKo ? '상태' : 'Health')}</th>
            </tr>
          </thead>
          <tbody>
            ${sortedDevices.map(renderStorageRow).join('')}
          </tbody>
        </table>
      </div>`
      : '';

  const checklistRows = getActiveChecklistItems(checklist)
    .map((item, idx) => {
      const cat = DELIVERY_CATEGORY_META[item.category];
      const catText = cat ? (isKo ? cat.labelKo : cat.labelEn) : item.category;
      const badgeColor =
        item.status === 'pass'
          ? 'color:#047857;background:#ecfdf5;border:1px solid #a7f3d0;'
          : item.status === 'fail'
          ? 'color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;'
          : item.status === 'na'
          ? 'color:#475569;background:#f1f5f9;border:1px solid #cbd5e1;'
          : 'color:#b45309;background:#fffbeb;border:1px solid #fde68a;';
      const detailParts = [
        item.autoMeasured || '',
        item.note || ''
      ].filter(Boolean);
      return `
        <tr>
          <td style="text-align:center;color:#64748b;">${idx + 1}</td>
          <td style="color:#475569;font-size:11px;white-space:nowrap;">${escapeHtml(catText)}</td>
          <td>
            <div style="font-weight:700;color:#0f172a;">${escapeHtml(isKo ? item.labelKo : item.labelEn)}</div>
            <div style="font-size:11px;color:#64748b;">${escapeHtml(isKo ? item.detailKo : item.detailEn)}</div>
          </td>
          <td style="font-size:11px;color:#334155;">${escapeHtml(detailParts.join(' · ') || '-')}</td>
          <td style="text-align:center;white-space:nowrap;">
            <span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;${badgeColor}">
              ${escapeHtml(getStatusLabel(item.status, isKo))}
            </span>
          </td>
        </tr>`;
    })
    .join('');

  const scanSection = linkedScan
    ? `
      <div class="section">
        <div class="section-title">${escapeHtml(isKo ? '자동 오류 진단 결과 요약' : 'Automated Diagnostics Summary')}</div>
        <div class="scan-box">
          <div>
            <strong>${escapeHtml(isKo ? '종합 건강 점수' : 'Overall Health Score')}:</strong>
            <span style="font-size:15px;font-weight:800;color:${linkedScan.criticalCount > 0 ? '#b91c1c' : '#047857'};">
              ${linkedScan.overallHealthScore} / 100
            </span>
          </div>
          <div><strong>${escapeHtml(isKo ? '정상 점검 항목' : 'Passed Checks')}:</strong> ${linkedScan.totalHealthy} / ${linkedScan.totalChecks}</div>
          <div><strong>${escapeHtml(isKo ? '중대 오류' : 'Critical Issues')}:</strong> ${linkedScan.criticalCount}${isKo ? '건' : ''}</div>
          <div><strong>${escapeHtml(isKo ? '주의 안내' : 'Warnings')}:</strong> ${linkedScan.warningCount}${isKo ? '건' : ''}</div>
          <div style="color:#64748b;font-size:11px;">${escapeHtml(linkedScan.timestamp)} · ${escapeHtml(linkedScan.scanDepth === 'deep' ? (isKo ? '정밀 점검' : 'Deep Audit') : (isKo ? '빠른 점검' : 'Quick Scan'))}</div>
        </div>
        ${
          (isKo ? linkedScan.relationshipNotesKo : linkedScan.relationshipNotesEn).length > 0
            ? `<ul class="notes-list">${(isKo ? linkedScan.relationshipNotesKo : linkedScan.relationshipNotesEn)
                .map((note) => `<li>${escapeHtml(note)}</li>`)
                .join('')}</ul>`
            : ''
        }
      </div>`
    : '';

  const warrantyText = isKo ? shop.warrantyTermsKo : shop.warrantyTermsEn;
  const shopDisplay = shop.shopName || (isKo ? 'PC 조립 · 판매 전문점' : 'Custom PC Build Shop');

  return `<!DOCTYPE html>
<html lang="${isKo ? 'ko' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(isKo ? `출고 검수 확인서 - ${order.certificateNo}` : `PC Delivery Certificate - ${order.certificateNo}`)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm 11mm; }
    * { box-sizing: border-box; }
    html, body {
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }
    body {
      font-family: 'Malgun Gothic', 'Apple SD Gothic Neo', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 14px;
      font-size: 11px;
      line-height: 1.38;
    }
    .sheet { max-width: 780px; margin: 0 auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2.5px solid #0f172a;
      padding-bottom: 9px;
      margin-bottom: 10px;
    }
    .title { font-size: 19px; font-weight: 900; letter-spacing: -0.02em; margin: 0 0 3px 0; }
    .subtitle { font-size: 10.5px; color: #475569; margin: 0; }
    .shop-meta { text-align: right; font-size: 10.5px; color: #334155; }
    .shop-name { font-size: 13px; font-weight: 800; color: #0f172a; }
    .verdict-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 9px 13px;
      border-radius: 7px;
      border: 1.5px solid ${verdictColor};
      background: ${verdictBg};
      margin-bottom: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .verdict-main { font-size: 14px; font-weight: 900; color: ${verdictColor}; }
    .verdict-counts { font-size: 10.5px; color: #334155; font-weight: 600; }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 9px;
      margin-bottom: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .card {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 7px 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .card-title { font-size: 10.5px; font-weight: 800; color: #334155; margin-bottom: 5px; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
    .kv-row { display: flex; gap: 6px; font-size: 10.5px; margin-bottom: 1.5px; }
    .kv-key { color: #64748b; width: 84px; flex-shrink: 0; }
    .kv-val { color: #0f172a; font-weight: 600; word-break: break-word; }
    .section {
      margin-bottom: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .section-title { font-size: 11px; font-weight: 800; color: #0f172a; border-left: 3.5px solid #0f172a; padding-left: 7px; margin-bottom: 5px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 4.5px 6px; vertical-align: middle; text-align: left; }
    th { background: #f1f5f9; font-weight: 800; color: #1e293b; font-size: 10px; }
    .scan-box {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 6px 10px;
      background: #f8fafc;
      font-size: 10.5px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .notes-list { margin: 5px 0 0 0; padding-left: 16px; font-size: 10px; color: #475569; }
    .remarks-box {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 7px 10px;
      min-height: 36px;
      font-size: 10.5px;
      white-space: pre-wrap;
      background: #ffffff;
    }
    .warranty-note {
      margin-top: 5px;
      font-size: 9.8px;
      color: #475569;
      white-space: pre-wrap;
      line-height: 1.42;
    }
    .sig-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-top: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 11px; min-height: 76px; display: flex; flex-direction: column; justify-content: space-between; position: relative; }
    .sig-label { font-size: 10px; font-weight: 700; color: #475569; }
    .sig-line { display: flex; justify-content: space-between; align-items: flex-end; gap: 8px; font-size: 10.5px; color: #0f172a; min-height: 44px; }
    .sig-marks { display: inline-flex; align-items: flex-end; justify-content: flex-end; gap: 6px; position: relative; }
    .sig-image { max-width: 112px; max-height: 42px; object-fit: contain; display: block; mix-blend-mode: multiply; }
    .stamp-image { width: 48px; height: 48px; object-fit: contain; display: block; opacity: 0.92; mix-blend-mode: multiply; }
    .sig-placeholder { color: #64748b; }
    .footer-note { margin-top: 9px; font-size: 9.5px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 6px; }
    @media print {
      html, body { padding: 0; background: #ffffff; }
      .sheet { max-width: none; width: 100%; }
      tr, .verdict-banner, .grid-2, .card, .section, .scan-box, .sig-grid {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      thead { display: table-header-group; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <h1 class="title">${escapeHtml(isKo ? 'PC 조립 · 설치 출고 검수 확인서' : 'PC Assembly & OS Delivery Certificate')}</h1>
        <p class="subtitle">${escapeHtml(
          isKo
            ? `문서번호: ${order.certificateNo} · 검수일자: ${order.inspectionDate} · 구분: ${buildLabel}`
            : `Cert No: ${order.certificateNo} · Date: ${order.inspectionDate} · Type: ${buildLabel}`
        )}</p>
      </div>
      <div class="shop-meta">
        <div class="shop-name">${escapeHtml(shopDisplay)}</div>
        ${shop.contactPhone ? `<div>${escapeHtml(isKo ? '연락처' : 'Tel')}: ${escapeHtml(shop.contactPhone)}</div>` : ''}
        ${shop.address ? `<div>${escapeHtml(shop.address)}</div>` : ''}
        ${shop.technicianName ? `<div>${escapeHtml(isKo ? '담당 엔지니어' : 'Technician')}: ${escapeHtml(shop.technicianName)}</div>` : ''}
      </div>
    </div>

    <div class="verdict-banner">
      <div class="verdict-main">${escapeHtml(verdictTitle)}</div>
      <div class="verdict-counts">
        ${escapeHtml(
          isKo
            ? `정상 ${verdict.passCount} · 불량 ${verdict.failCount} · 해당없음 ${verdict.naCount} · 미확인 ${verdict.pendingCount} (총 ${verdict.totalCount}항목)`
            : `Pass ${verdict.passCount} · Fail ${verdict.failCount} · N/A ${verdict.naCount} · Pending ${verdict.pendingCount} (Total ${verdict.totalCount})`
        )}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">${escapeHtml(isKo ? '고객 및 주문 정보' : 'Customer & Order Info')}</div>
        <div class="kv-row"><span class="kv-key">${escapeHtml(isKo ? '고객명' : 'Customer')}</span><span class="kv-val">${escapeHtml(order.customerName || '-')}</span></div>
        <div class="kv-row"><span class="kv-key">${escapeHtml(isKo ? '연락처' : 'Phone')}</span><span class="kv-val">${escapeHtml(order.customerPhone || '-')}</span></div>
        <div class="kv-row"><span class="kv-key">${escapeHtml(isKo ? '주문/관리번호' : 'Order No.')}</span><span class="kv-val">${escapeHtml(order.orderNo || '-')}</span></div>
        <div class="kv-row"><span class="kv-key">${escapeHtml(isKo ? '시리얼/식별태그' : 'Serial / Tag')}</span><span class="kv-val">${escapeHtml(order.serialOrTag || '-')}</span></div>
        <div class="kv-row"><span class="kv-key">${escapeHtml(isKo ? '무상 보증기간' : 'Warranty')}</span><span class="kv-val">${escapeHtml(isKo ? `출고일로부터 ${shop.warrantyMonths}개월` : `${shop.warrantyMonths} months from delivery`)}</span></div>
      </div>

      <div class="card">
        <div class="card-title">${escapeHtml(isKo ? '시스템 주요 사양' : 'System Specifications')}</div>
        ${specRows
          .map(
            ([k, v]) =>
              `<div class="kv-row"><span class="kv-key">${escapeHtml(k)}</span><span class="kv-val">${escapeHtml(v)}</span></div>`
          )
          .join('')}
      </div>
    </div>

    ${storageSectionHtml}

    <div class="section">
      <div class="section-title">${escapeHtml(isKo ? '출고 검수 체크리스트' : 'Delivery Inspection Checklist')}</div>
      <table>
        <thead>
          <tr>
            <th style="width:32px;text-align:center;">#</th>
            <th style="width:105px;">${escapeHtml(isKo ? '분류' : 'Category')}</th>
            <th>${escapeHtml(isKo ? '점검 항목 및 기준' : 'Inspection Item')}</th>
            <th style="width:155px;">${escapeHtml(isKo ? '측정값 / 메모' : 'Measured / Note')}</th>
            <th style="width:86px;text-align:center;">${escapeHtml(isKo ? '판정' : 'Result')}</th>
          </tr>
        </thead>
        <tbody>
          ${checklistRows}
        </tbody>
      </table>
    </div>

    ${scanSection}

    <div class="section">
      <div class="section-title">${escapeHtml(isKo ? '특이사항 · 고객 안내 및 보증 규정' : 'Remarks & Warranty Terms')}</div>
      <div class="remarks-box">${escapeHtml(order.remarks || (isKo ? '특이사항 없음 — 정상 조립 및 Windows 설치 검수 완료되었습니다.' : 'No special remarks — PC assembly and Windows installation passed inspection.'))}</div>
      ${warrantyText ? `<div class="warranty-note">${escapeHtml(warrantyText)}</div>` : ''}
    </div>

    <div class="sig-grid">
      <div class="sig-box">
        <div class="sig-label">${escapeHtml(isKo ? '점검 및 출고 확인 (판매점 엔지니어)' : 'Inspected By (Technician)')}</div>
        <div class="sig-line">
          <span>${escapeHtml(shop.technicianName || (isKo ? '담당자 성명:' : 'Name:'))}</span>
          <span class="sig-marks">
            ${safeSignatureUrl ? `<img class="sig-image" src="${escapeHtml(safeSignatureUrl)}" alt="${escapeHtml(isKo ? '담당자 사인' : 'Signature')}" />` : ''}
            ${safeStampUrl ? `<img class="stamp-image" src="${escapeHtml(safeStampUrl)}" alt="${escapeHtml(isKo ? '매장 도장' : 'Shop Stamp')}" />` : ''}
            ${!safeSignatureUrl && !safeStampUrl ? `<span class="sig-placeholder">${escapeHtml(isKo ? '(서명 / 인)' : '(Signature)')}</span>` : ''}
          </span>
        </div>
      </div>
      <div class="sig-box">
        <div class="sig-label">${escapeHtml(isKo ? '제품 수령 및 상태 확인 (고객)' : 'Received In Good Condition (Customer)')}</div>
        <div class="sig-line">
          <span>${escapeHtml(order.customerName || (isKo ? '수령인 성명:' : 'Name:'))}</span>
          <span class="sig-placeholder">${escapeHtml(isKo ? '(서명 / 인)' : '(Signature)')}</span>
        </div>
      </div>
    </div>

    <div class="footer-note">
      ${escapeHtml(
        isKo
          ? `본 확인서는 AhBi_BaroFix 출고 검수 도구로 생성되었습니다. (${order.certificateNo})`
          : `Generated with AhBi_BaroFix Delivery Inspection Suite. (${order.certificateNo})`
      )}
    </div>
  </div>
</body>
</html>`;
};

export const formatDeliverySummaryText = (
  record: Pick<
    DeliveryInspectionRecord,
    'shop' | 'order' | 'specs' | 'storageDevices' | 'checklist' | 'verdict' | 'linkedScan'
  >,
  isKo: boolean = true
): string => {
  const { shop, order, specs, storageDevices, checklist, verdict, linkedScan } = record;
  const sortedDevices = sortStorageDevicesOsFirst(filterOutUsbStorageDevices(storageDevices || []));
  const line = '==================================================';
  const sub = '--------------------------------------------------';
  const verdictLabel =
    verdict.verdict === 'pass'
      ? isKo
        ? '출고 적합 (이상 없음)'
        : 'PASSED (Ready for Delivery)'
      : verdict.verdict === 'fail'
      ? isKo
        ? '출고 보류 (조치 필요)'
        : 'HOLD (Action Required)'
      : isKo
      ? '검수 진행 중 (확인 필요)'
      : 'CONDITIONAL (Pending Checks)';

  const lines: string[] = [
    line,
    isKo ? 'PC 조립 · 설치 출고 검수 확인서 (요약본)' : 'PC Assembly & OS Delivery Certificate Summary',
    line,
    `${isKo ? '문서번호' : 'Cert No'}: ${order.certificateNo}`,
    ...(order.orderNo ? [`${isKo ? '주문번호' : 'Order No'}: ${order.orderNo}`] : []),
    `${isKo ? '검수일자' : 'Date'}: ${order.inspectionDate}`,
    `${isKo ? '판매점' : 'Shop'}: ${shop.shopName || '-'}${shop.contactPhone ? ` (${shop.contactPhone})` : ''}`,
    `${isKo ? '담당자' : 'Technician'}: ${shop.technicianName || '-'}${
      [
        sanitizeShopImageDataUrl(shop?.signatureImageDataUrl)
          ? isKo
            ? '서명 등록됨'
            : 'Signature attached'
          : '',
        sanitizeShopImageDataUrl(shop?.stampImageDataUrl)
          ? isKo
            ? '도장 등록됨'
            : 'Stamp attached'
          : ''
      ]
        .filter(Boolean)
        .length > 0
        ? ` (${[
            sanitizeShopImageDataUrl(shop?.signatureImageDataUrl)
              ? isKo
                ? '서명 등록됨'
                : 'Signature attached'
              : '',
            sanitizeShopImageDataUrl(shop?.stampImageDataUrl)
              ? isKo
                ? '도장 등록됨'
                : 'Stamp attached'
              : ''
          ]
            .filter(Boolean)
            .join(', ')})`
        : ''
    }`,
    `${isKo ? '고객명' : 'Customer'}: ${order.customerName || '-'}${order.customerPhone ? ` (${order.customerPhone})` : ''}`,
    `${isKo ? '최종 판정' : 'Verdict'}: ${verdictLabel}`,
    `${isKo ? '항목 집계' : 'Summary'}: ${isKo ? `정상 ${verdict.passCount} / 불량 ${verdict.failCount} / 해당없음 ${verdict.naCount} / 미확인 ${verdict.pendingCount}` : `Pass ${verdict.passCount} / Fail ${verdict.failCount} / N/A ${verdict.naCount} / Pending ${verdict.pendingCount}`}`,
    '',
    isKo ? '[시스템 사양]' : '[System Specs]',
    sub,
    `OS: ${specs.osLabel || '-'}`,
    `CPU: ${specs.cpuModel || '-'}`,
    `RAM: ${specs.ramSummary || '-'}`,
    `GPU: ${specs.gpuSummary || '-'}`,
    `${isKo ? '메인보드' : 'Board'}: ${specs.boardModel || '-'}${specs.biosVersion ? ` / BIOS ${specs.biosVersion}` : ''}`,
    `${isKo ? '저장장치' : 'Storage'}: ${sortedDevices.length > 0 ? formatStorageSummaryLine(sortedDevices, isKo) : specs.storageSummary || '-'}`,
    ''
  ];

  if (sortedDevices.length > 0) {
    lines.push(
      isKo
        ? `[저장장치 상세 구성 (${sortedDevices.length}개 · Windows 설치 디스크 별도 표시)]`
        : `[Storage Devices (${sortedDevices.length} total · OS drive marked)]`,
      sub
    );
    sortedDevices.forEach((d) => {
      const role = d.isOsDisk
        ? isKo
          ? '[★ Windows 설치됨]'
          : '[★ OS INSTALLED]'
        : isKo
        ? '[보조 / 데이터]'
        : '[Data / Extra]';
      const letters = d.driveLetters.length > 0 ? d.driveLetters.join(', ') : '-';
      const size =
        d.totalGb > 0
          ? typeof d.freeGb === 'number'
            ? `${d.totalGb}GB (${isKo ? '여유' : 'Free'} ${d.freeGb}GB)`
            : `${d.totalGb}GB`
          : '';
      lines.push(
        `- ${role} ${d.model || 'Disk'} | ${d.mediaType} | ${letters}${size ? ` | ${size}` : ''}${d.healthStatus ? ` | ${d.healthStatus}` : ''}`
      );
    });
    lines.push('');
  }

  if (linkedScan) {
    lines.push(
      isKo ? '[자동 오류 진단 요약]' : '[Auto-Diagnostics Summary]',
      sub,
      `${isKo ? '종합 점수' : 'Health Score'}: ${linkedScan.overallHealthScore}/100 (${linkedScan.totalHealthy}/${linkedScan.totalChecks} ${isKo ? '정상' : 'healthy'}) · ${isKo ? '중대 오류' : 'Critical'} ${linkedScan.criticalCount}${isKo ? '건' : ''}`,
      ''
    );
  }

  lines.push(isKo ? '[검수 체크리스트]' : '[Inspection Checklist]', sub);
  getActiveChecklistItems(checklist).forEach((item, idx) => {
    const label = isKo ? item.labelKo : item.labelEn;
    const status = getStatusLabel(item.status, isKo);
    const meta = [item.autoMeasured, item.note].filter(Boolean).join(' · ');
    lines.push(`${idx + 1}. [${status}] ${label}${meta ? ` (${meta})` : ''}`);
  });

  if (order.remarks) {
    lines.push('', isKo ? '[특이사항]' : '[Remarks]', sub, order.remarks);
  }
  lines.push('', `${isKo ? '무상 보증기간' : 'Warranty'}: ${shop.warrantyMonths}${isKo ? '개월' : ' months'}`, line);
  return lines.join('\r\n');
};
