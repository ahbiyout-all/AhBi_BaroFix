import { systemApi } from '@/services/systemApi';
import { safeStorage } from '@/utils/safeStorage';
import { PathManager } from '@/utils/pathManager';
import { getCachedBootstrapData, bootstrapSystemEnv } from '@/services/systemBootstrapper';
import { useAppStore } from '@/store/useAppStore';
import {
  buildRootCauseClusters,
  ExtractedDiagnosticEvent,
  RootCauseCluster,
  ScanComparisonDiff,
  ScanHistoryIssueSummary
} from '@/services/scanIntelligence';
import { doesFixRequireReboot } from '@/services/rebootResumeService';
import {
  getEffectiveDomainEventCutoff,
  readRemediationBaseline
} from '@/services/remediationBaselineService';
import {
  EnvironmentContextSummary,
  EnvironmentSuppressedNote,
  PnpFaultDeviceInput,
  buildPreviewEnvironmentContext,
  classifyPnpFaultDevices,
  detectKnownThirdPartyAvFromList,
  detectKnownThirdPartyFwFromList,
  evaluateSecurityEnvironment,
  filterVirtualVpnAdapterNames
} from '@/services/environmentContextService';

const psDateFilterPrelude = (varName: string, isoCutoff?: string | null): string => {
  if (!isoCutoff) return `${varName} = $null`;
  const safeIso = isoCutoff.replace(/[^0-9T:.\-+Zz]/g, '');
  if (!safeIso) return `${varName} = $null`;
  return `${varName} = try { [DateTimeOffset]::Parse("${safeIso}", [System.Globalization.CultureInfo]::InvariantCulture).LocalDateTime } catch { $null }`;
};

export type ScanDomainId =
  | 'update_store'
  | 'network_dns'
  | 'bsod_driver'
  | 'apps_runtime'
  | 'integrity_disk'
  | 'perf_power'
  | 'peripherals_audio'
  | 'security_shell';

export type ScanSeverity = 'critical' | 'warning' | 'info';
export type ScanDepth = 'quick' | 'deep';
export type CheckStatus = 'passed' | 'warning' | 'failed';

export interface ScanDomainMeta {
  id: ScanDomainId;
  titleKo: string;
  titleEn: string;
  descKo: string;
  descEn: string;
}

export interface ScanCheckDetail {
  id: string;
  labelKo: string;
  labelEn: string;
  measuredKo: string;
  measuredEn: string;
  status: CheckStatus;
  deepOnly?: boolean;
  historicalExcludedCount?: number;
}

export interface ScanIssue {
  id: string;
  domain: ScanDomainId;
  severity: ScanSeverity;
  titleKo: string;
  titleEn: string;
  evidenceKo: string;
  evidenceEn: string;
  impactKo: string;
  impactEn: string;
  recommendedFixKey: string;
  needsReboot: boolean;
  safeToBatch: boolean;
  estimatedSec?: number;
}

export interface SystemTelemetrySnapshot {
  osCaption: string;
  osBuild: string;
  uptimeHours: number;
  ramTotalGb: number;
  ramUsedPercent: number;
  cFreeGb: number;
  cTotalGb: number;
  cFreePercent: number;
  pendingReboot?: boolean;
  boardModel?: string;
  biosVersion?: string;
  biosDate?: string;
  ramSummary?: string;
  secureBoot?: string;
  tpmSummary?: string;
  bitLockerStatus?: string;
  vbsStatus?: string;
  reliabilityScore?: number | null;
  batteryHealthPct?: number | null;
  cpuModel?: string;
  gpuSummary?: string;
  osDisplayVersion?: string;
  osUbr?: string;
  recentHotfixes?: string[];
  shadowCopyCount?: number | null;
  hasBattery?: boolean;
  isDomainJoined?: boolean;
  domainName?: string;
  thirdPartyAvNames?: string[];
  thirdPartyFwNames?: string[];
  virtualAdapters?: string[];
}

export interface BsodEventRecord {
  code: string;
  symbol: string;
  timestamp: string;
  source: string;
  parameters?: string;
  dumpFile?: string;
  causeKo: string;
  causeEn: string;
  actionKo: string;
  actionEn: string;
  recommendedFixKey: string;
  severity: ScanSeverity;
}

export interface DomainScanResult {
  domain: ScanDomainId;
  totalChecks: number;
  healthyCount: number;
  healthPercent: number;
  checks: ScanCheckDetail[];
  issues: ScanIssue[];
  bsodEvents?: BsodEventRecord[];
  diagnosticEvents?: ExtractedDiagnosticEvent[];
  envSuppressedNotes?: EnvironmentSuppressedNote[];
  historicalExcludedCount?: number;
  durationMs: number;
}

export interface FullScanReport {
  id: string;
  timestamp: string;
  scanDepth: ScanDepth;
  isLiveRuntime: boolean;
  isWinPE?: boolean;
  isOfflineTarget?: boolean;
  targetDrive?: string;
  selectedDomains: ScanDomainId[];
  telemetry: SystemTelemetrySnapshot;
  environmentContext?: EnvironmentContextSummary;
  overallHealthScore: number;
  totalChecks: number;
  totalHealthy: number;
  issues: ScanIssue[];
  bsodEvents: BsodEventRecord[];
  diagnosticEvents: ExtractedDiagnosticEvent[];
  rootCauseClusters: RootCauseCluster[];
  domainSummaries: DomainScanResult[];
  historicalExcludedCount?: number;
  baselineCutoffIso?: string;
  durationMs: number;
}

export interface ScanHistoryEntry {
  id: string;
  timestamp: string;
  scanDepth: ScanDepth;
  overallHealthScore: number;
  totalChecks: number;
  issueCount: number;
  criticalCount: number;
  durationMs: number;
  selectedDomains?: ScanDomainId[];
  issueSummaries?: ScanHistoryIssueSummary[];
  bsodCodes?: string[];
}

export const SCAN_DOMAINS_META: ScanDomainMeta[] = [
  {
    id: 'update_store',
    titleKo: 'Windows 업데이트 · 스토어 · 설치',
    titleEn: 'Windows Update, Store & Installer',
    descKo: 'WU/BITS/CryptSvc, 0x800 오류, 정책, CBS/Panther, 최근 KB, EFI 공간, 시간 동기화',
    descEn: 'WU/BITS/CryptSvc, 0x800 errors, policies, CBS/Panther, recent KB, EFI ESP & time sync'
  },
  {
    id: 'network_dns',
    titleKo: '네트워크 · 인터넷 · DNS',
    titleEn: 'Network, Internet & DNS',
    descKo: 'DHCP/NLA, WinHTTP/프록시, DNS·TCP 자동 튜닝, Wi-Fi, Hosts, NDIS, 프로필',
    descEn: 'DHCP/NLA, WinHTTP/proxy, DNS & TCP auto-tuning, WLAN, Hosts, NDIS & profiles'
  },
  {
    id: 'bsod_driver',
    titleKo: '블루스크린(BSOD) 코드 · 커널 · 드라이버',
    titleEn: 'BSOD Stop Codes, Kernel & Drivers',
    descKo: 'BSOD 스톱 코드·.dmp, WHEA 하드웨어, LKE 141/117, 덤프 설정, fltMC 미니필터, GPU·PnP',
    descEn: 'BSOD stop codes & .dmp, WHEA faults, LKE 141/117, dump config, fltMC, GPU & PnP'
  },
  {
    id: 'apps_runtime',
    titleKo: '응용프로그램 · 런타임 · 셸 충돌',
    titleEn: 'Apps, Runtime & Shell Crashes',
    descKo: '앱 충돌(1000/1002/.NET), WER 보고서, FontCache, 시작메뉴·탐색기, 임시 프로필(.bak)',
    descEn: 'App crashes (1000/1002/.NET), WER logs, FontCache, Start/Shell & temp profile (.bak)'
  },
  {
    id: 'integrity_disk',
    titleKo: '시스템 무결성 · 디스크 · 복원',
    titleEn: 'OS Integrity, Disk & Restore',
    descKo: 'pending.xml, SMART·SSD 수명/온도, NTFS Dirty, BCD/WinRE, VSS 복원지점, DISM · WMI',
    descEn: 'pending.xml, SMART/SSD wear & temp, NTFS Dirty, BCD/WinRE, VSS points, DISM & WMI'
  },
  {
    id: 'perf_power',
    titleKo: '성능 · 부팅 · 캐시 · 전원',
    titleEn: 'Performance, Boot, Cache & Power',
    descKo: '부팅 지연, 시작/RAM/페이지파일, powercfg 절전 방해, TEMP/DirectX, TdrDelay, 안정성 지수',
    descEn: 'Boot delay, Startup/RAM/Pagefile, powercfg wake/blockers, TEMP/DX, TdrDelay & reliability'
  },
  {
    id: 'peripherals_audio',
    titleKo: '오디오 · 블루투스 · 프린터 · 시간',
    titleEn: 'Audio, Bluetooth, Printer & Time',
    descKo: 'Windows 오디오, Bluetooth, 인쇄 스풀러, PrintService 오류 로그, w32time, 한글/터치 IME',
    descEn: 'Windows Audio, Bluetooth, Print Spooler, PrintService event log, w32time & IME'
  },
  {
    id: 'security_shell',
    titleKo: '보안(Defender) · 정책 · 탐색기',
    titleEn: 'Security, Policy & Explorer',
    descKo: 'Defender 실시간·위험 예외, 방화벽 프로필, SecureBoot·TPM·VBS, 예약 작업, SMBv1·UAC',
    descEn: 'Defender RT/exclusions, Firewall profiles, SecureBoot/TPM/VBS, Tasks, SMBv1 & UAC'
  }
];

export const ALL_SCAN_DOMAIN_IDS: ScanDomainId[] = SCAN_DOMAINS_META.map((d) => d.id);

const VALID_DOMAIN_SET = new Set<string>(ALL_SCAN_DOMAIN_IDS);

export const expandLegacyDomainId = (rawDomain: string): ScanDomainId[] => {
  if (VALID_DOMAIN_SET.has(rawDomain)) {
    return [rawDomain as ScanDomainId];
  }
  switch (rawDomain) {
    case 'service_net':
      return ['update_store', 'network_dns', 'peripherals_audio'];
    case 'integrity_boot':
      return ['bsod_driver', 'integrity_disk'];
    default:
      return [];
  }
};

export const normalizeScanDomainList = (domains: unknown): ScanDomainId[] => {
  if (!Array.isArray(domains)) return [];
  const out: ScanDomainId[] = [];
  const seen = new Set<ScanDomainId>();
  for (const d of domains) {
    if (typeof d !== 'string') continue;
    for (const mapped of expandLegacyDomainId(d)) {
      if (!seen.has(mapped)) {
        seen.add(mapped);
        out.push(mapped);
      }
    }
  }
  return out;
};

const normalizeIssueDomain = (rawDomain: string, issueId: string): ScanDomainId => {
  if (VALID_DOMAIN_SET.has(rawDomain)) return rawDomain as ScanDomainId;
  if (rawDomain === 'service_net') {
    if (issueId.includes('net_') || issueId.includes('dns') || issueId.includes('winhttp') || issueId.includes('dhcp') || issueId.includes('nla') || issueId.includes('wlan')) {
      return 'network_dns';
    }
    if (issueId.includes('audio') || issueId.includes('spooler') || issueId.includes('bt_') || issueId.includes('time')) {
      return 'peripherals_audio';
    }
    return 'update_store';
  }
  if (rawDomain === 'integrity_boot') {
    if (issueId.includes('bsod') || issueId.includes('pnp') || issueId.includes('lke') || issueId.includes('kernel_power')) {
      return 'bsod_driver';
    }
    if (issueId.includes('boot_delay') || issueId.includes('pagefile')) {
      return 'perf_power';
    }
    return 'integrity_disk';
  }
  if (rawDomain === 'perf_power' && (issueId.includes('app_') || issueId.includes('wer') || issueId.includes('fontcache'))) {
    return 'apps_runtime';
  }
  return 'integrity_disk';
};

const SCAN_HISTORY_STORAGE_KEY = 'ahbiyout_autoscan_history_v1';
const IGNORED_ISSUES_STORAGE_KEY = 'ahbiyout_autoscan_ignored_v1';

export const getScanHistory = (): ScanHistoryEntry[] => {
  try {
    const raw = safeStorage.getItem(SCAN_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((entry: any) => ({
      ...entry,
      selectedDomains: entry?.selectedDomains ? normalizeScanDomainList(entry.selectedDomains) : undefined,
      issueSummaries: Array.isArray(entry?.issueSummaries)
        ? entry.issueSummaries.map((iss: any) => ({
            ...iss,
            domain: normalizeIssueDomain(String(iss?.domain || ''), String(iss?.id || ''))
          }))
        : undefined
    }));
  } catch {
    return [];
  }
};

export const appendScanHistory = (report: FullScanReport): ScanHistoryEntry[] => {
  const entry: ScanHistoryEntry = {
    id: report.id,
    timestamp: report.timestamp,
    scanDepth: report.scanDepth,
    overallHealthScore: report.overallHealthScore,
    totalChecks: report.totalChecks,
    issueCount: report.issues.length,
    criticalCount: report.issues.filter((i) => i.severity === 'critical').length,
    durationMs: report.durationMs,
    selectedDomains: [...report.selectedDomains],
    issueSummaries: report.issues.map((i) => ({
      id: i.id,
      domain: i.domain,
      severity: i.severity,
      titleKo: i.titleKo,
      titleEn: i.titleEn,
      recommendedFixKey: i.recommendedFixKey
    })),
    bsodCodes: Array.from(new Set(report.bsodEvents.map((b) => b.code)))
  };
  const next = [entry, ...getScanHistory().filter((h) => h.id !== entry.id)].slice(0, 8);
  safeStorage.setItem(SCAN_HISTORY_STORAGE_KEY, JSON.stringify(next));
  return next;
};

export const clearScanHistory = (): ScanHistoryEntry[] => {
  safeStorage.removeItem(SCAN_HISTORY_STORAGE_KEY);
  return [];
};

export const getIgnoredIssueIds = (): string[] => {
  try {
    const raw = safeStorage.getItem(IGNORED_ISSUES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

export const toggleIgnoreIssueId = (issueId: string): string[] => {
  const current = getIgnoredIssueIds();
  const next = current.includes(issueId)
    ? current.filter((id) => id !== issueId)
    : [issueId, ...current];
  safeStorage.setItem(IGNORED_ISSUES_STORAGE_KEY, JSON.stringify(next));
  return next;
};

export const clearIgnoredIssueIds = (): string[] => {
  safeStorage.removeItem(IGNORED_ISSUES_STORAGE_KEY);
  return [];
};

export const isLiveWindowsRuntime = (): boolean => {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).__TAURI_INTERNALS__ || window.electron);
};

const normalizeTargetDrive = (raw?: string): string => {
  const cleaned = String(raw || 'C:').trim().toUpperCase().replace(/[^A-Z]/g, '');
  return cleaned ? `${cleaned[0]}:` : 'C:';
};

export interface RuntimeScanContext {
  isLive: boolean;
  isWinPE: boolean;
  bootDrive: string;
  targetDrive: string;
  isOfflineTarget: boolean;
}

export const getRuntimeScanContext = (overrideTargetDrive?: string): RuntimeScanContext => {
  const isLive = isLiveWindowsRuntime();
  const cached = getCachedBootstrapData();
  const storeState = useAppStore.getState();
  const isWinPE = Boolean(
    storeState.isWinPE ||
      PathManager.getIsWinPE() ||
      cached?.isWinPE ||
      (typeof window !== 'undefined' && (window as any).__IS_WINPE__)
  );
  const bootDrive = normalizeTargetDrive(
    storeState.bootDrive || cached?.bootDrive || cached?.targetDrive || 'C:'
  );
  const rawDrive =
    (overrideTargetDrive && overrideTargetDrive.trim()) ||
    (storeState.targetDrive && storeState.targetDrive.trim()) ||
    PathManager.getTargetOSDrive() ||
    cached?.targetDrive ||
    'C:';
  const targetDrive = normalizeTargetDrive(rawDrive);
  const isOfflineTarget = isWinPE || (isLive && targetDrive !== bootDrive);
  return {
    isLive,
    isWinPE,
    bootDrive,
    targetDrive,
    isOfflineTarget
  };
};

const extractJson = (raw?: string): any | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
};

export const computeDomainHealthPercent = (checks: ScanCheckDetail[]): number => {
  if (checks.length === 0) return 100;
  let score = 100;
  for (const c of checks) {
    if (c.status === 'failed') score -= Math.round(100 / Math.max(checks.length, 5)) + 5;
    else if (c.status === 'warning') score -= Math.round(60 / Math.max(checks.length, 5));
  }
  return Math.max(0, Math.min(100, score));
};

const PROBE_FAILURE_CHECK_IDS = new Set([
  'chk_winpe_probe_status',
  'chk_live_probe_status',
  'chk_winpe_target_missing',
  'chk_probe_error'
]);

export interface ProbeFailureSummary {
  totalDomains: number;
  failedDomainCount: number;
  allProbesFailed: boolean;
  anyProbeFailed: boolean;
  firstErrorKo: string;
  firstErrorEn: string;
}

export const summarizeProbeFailures = (
  reportOrSummaries: Pick<FullScanReport, 'domainSummaries'> | DomainScanResult[]
): ProbeFailureSummary => {
  const summaries = Array.isArray(reportOrSummaries)
    ? reportOrSummaries
    : reportOrSummaries.domainSummaries || [];
  let failedDomainCount = 0;
  let firstErrorKo = '';
  let firstErrorEn = '';

  for (const dom of summaries) {
    const chks = dom.checks || [];
    const failedChks = chks.filter((c) => PROBE_FAILURE_CHECK_IDS.has(c.id));
    const isDomProbeFailure = chks.length === 0 || (failedChks.length > 0 && failedChks.length === chks.length);
    if (isDomProbeFailure) {
      failedDomainCount += 1;
      if (!firstErrorKo && failedChks[0]) {
        firstErrorKo = failedChks[0].measuredKo;
        firstErrorEn = failedChks[0].measuredEn;
      }
    }
  }

  return {
    totalDomains: summaries.length,
    failedDomainCount,
    allProbesFailed: summaries.length > 0 && failedDomainCount === summaries.length,
    anyProbeFailed: failedDomainCount > 0,
    firstErrorKo: firstErrorKo || '진단 프로브 응답을 받지 못했습니다.',
    firstErrorEn: firstErrorEn || 'Diagnostic probes returned no valid response.'
  };
};

export interface BsodCatalogEntry {
  symbol: string;
  causeKo: string;
  causeEn: string;
  actionKo: string;
  actionEn: string;
  recommendedFixKey: string;
  severity: ScanSeverity;
}

export const BSOD_STOP_CODE_CATALOG: Record<string, BsodCatalogEntry> = {
  '0x00000001': {
    symbol: 'APC_INDEX_MISMATCH',
    causeKo: '커널 비동기 프로시저 호출(APC) 인덱스 불일치(커널 드라이버·보안 모듈 충돌)',
    causeEn: 'Kernel APC index mismatch triggered by faulty driver or filesystem filter',
    actionKo: 'SFC 무결성 검사 및 최근 설치한 보안/오디오/가상 드라이버 점검을 권장합니다.',
    actionEn: 'Run SFC integrity scan and verify recent audio/security filter drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x0000000A': {
    symbol: 'IRQL_NOT_LESS_OR_EQUAL',
    causeKo: '커널 모드 드라이버 또는 잘못된 메모리 주소 접근(IRQL 충돌)',
    causeEn: 'Kernel driver or invalid memory address access at elevated IRQL',
    actionKo: 'PnP 드라이버 상태 복구 및 손상된 장치 드라이버 재점검이 필요합니다.',
    actionEn: 'Reset faulty PnP hardware flags and update device drivers.',
    recommendedFixKey: 'fixPnP',
    severity: 'critical'
  },
  '0x00000019': {
    symbol: 'BAD_POOL_HEADER',
    causeKo: '커널 메모리 풀 헤더 손상(저장소·네트워크·USB 드라이버 메모리 덮어쓰기)',
    causeEn: 'Kernel pool header corruption caused by a buggy driver',
    actionKo: 'PnP 장치 드라이버 재점검 및 손상된 주변장치 드라이버 업데이트를 권장합니다.',
    actionEn: 'Reset PnP device state and update storage/network/USB drivers.',
    recommendedFixKey: 'fixPnP',
    severity: 'critical'
  },
  '0x0000001A': {
    symbol: 'MEMORY_MANAGEMENT',
    causeKo: '메모리 관리 오류(가상 메모리/페이지파일 또는 RAM 불안정)',
    causeEn: 'Serious memory management fault (Pagefile or RAM instability)',
    actionKo: '종료 시 페이지파일 정리 활성화 및 메모리/XMP 안정성 점검을 권장합니다.',
    actionEn: 'Enable pagefile clearing on shutdown and check RAM stability.',
    recommendedFixKey: 'clearPagefileOnShutdown',
    severity: 'critical'
  },
  '0x0000001E': {
    symbol: 'KMODE_EXCEPTION_NOT_HANDLED',
    causeKo: '커널 모드 프로그램에서 처리되지 않은 예외 발생',
    causeEn: 'Unhandled exception thrown by a kernel-mode driver or system module',
    actionKo: 'SFC 시스템 파일 무결성 검사 및 최근 설치 드라이버 점검이 필요합니다.',
    actionEn: 'Run SFC system file integrity scan and audit recent drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x00000024': {
    symbol: 'NTFS_FILE_SYSTEM',
    causeKo: 'NTFS 파일 시스템 드라이버 또는 디스크 저장소 손상',
    causeEn: 'NTFS file system driver fault or disk volume corruption',
    actionKo: 'DISM 저장소 복구 및 파일 시스템/디스크 점검이 필요합니다.',
    actionEn: 'Repair OS component store with DISM and check NTFS volume health.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x0000002E': {
    symbol: 'DATA_BUS_ERROR',
    causeKo: '시스템 메모리 패리티 오류 또는 L2 캐시/VRAM/RAM 데이터 버스 손상',
    causeEn: 'Parity error in system memory or hardware bus fault',
    actionKo: '페이지파일 초기화 설정 및 RAM 모듈/슬롯·BIOS XMP 안정성 점검을 권장합니다.',
    actionEn: 'Clear pagefile on shutdown and verify RAM modules/XMP stability.',
    recommendedFixKey: 'clearPagefileOnShutdown',
    severity: 'critical'
  },
  '0x0000003B': {
    symbol: 'SYSTEM_SERVICE_EXCEPTION',
    causeKo: '시스템 서비스 루틴 실행 중 예외 발생(그래픽·보안 드라이버 충돌 등)',
    causeEn: 'Exception in privileged system service routine or display/AV driver',
    actionKo: 'SFC 무결성 검사 및 그래픽·시스템 드라이버 업데이트를 권장합니다.',
    actionEn: 'Run SFC scan and verify GPU or security drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x0000004E': {
    symbol: 'PFN_LIST_CORRUPT',
    causeKo: '메모리 페이지 프레임 번호(PFN) 리스트 손상(드라이버·RAM 불량)',
    causeEn: 'Page Frame Number (PFN) list corrupted by driver or faulty RAM',
    actionKo: '페이지파일 정리 설정 활성화 및 Windows 메모리 진단을 권장합니다.',
    actionEn: 'Enable pagefile clearing on shutdown and test physical RAM.',
    recommendedFixKey: 'clearPagefileOnShutdown',
    severity: 'critical'
  },
  '0x00000050': {
    symbol: 'PAGE_FAULT_IN_NONPAGED_AREA',
    causeKo: '비페이징 메모리 영역에서 유효하지 않은 시스템 메모리 참조',
    causeEn: 'Invalid system memory referenced in non-paged pool',
    actionKo: '페이지파일 초기화 설정 및 시스템 파일/메모리 진단을 권장합니다.',
    actionEn: 'Reset pagefile on shutdown and verify RAM/system files.',
    recommendedFixKey: 'clearPagefileOnShutdown',
    severity: 'critical'
  },
  '0x0000007A': {
    symbol: 'KERNEL_DATA_INPAGE_ERROR',
    causeKo: '디스크 페이지 파일에서 커널 데이터를 메모리로 읽어오는 데 실패',
    causeEn: 'Requested kernel data from paging file could not be read from disk',
    actionKo: 'DISM 복구 및 SSD/케이블·SMART 상태를 즉시 점검하세요.',
    actionEn: 'Run DISM health repair and check SSD/cable SMART status.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x0000007B': {
    symbol: 'INACCESSIBLE_BOOT_DEVICE',
    causeKo: '부팅 중 시스템 볼륨 또는 저장소 컨트롤러(NVMe/AHCI/VMD) 접근 불가',
    causeEn: 'OS lost access to boot partition or storage controller during startup',
    actionKo: 'DISM 이미지 복구 및 BIOS SATA/NVMe/VMD 모드·BCD 부팅 구성을 점검하세요.',
    actionEn: 'Run DISM repair and check BIOS storage mode (AHCI/RAID) & BCD config.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x0000007E': {
    symbol: 'SYSTEM_THREAD_EXCEPTION_NOT_HANDLED',
    causeKo: '시스템 스레드에서 처리되지 않은 예외(드라이버·BIOS 호환성)',
    causeEn: 'System thread generated an unhandled driver/firmware exception',
    actionKo: '드라이버 업데이트 점검 및 장치 충돌 해소를 권장합니다.',
    actionEn: 'Check Windows device driver updates and firmware patches.',
    recommendedFixKey: 'driverUpdate',
    severity: 'critical'
  },
  '0x0000007F': {
    symbol: 'UNEXPECTED_KERNEL_MODE_TRAP',
    causeKo: 'CPU 커널 트랩 발생(스택 오버플로우, 커널 파일 손상 또는 오버클럭)',
    causeEn: 'Unexpected CPU trap in kernel mode (corruption or hardware fault)',
    actionKo: 'SFC 무결성 복구 및 오버클럭/전압 설정 원복을 권장합니다.',
    actionEn: 'Run SFC integrity repair and revert any CPU/RAM overclock.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x0000009F': {
    symbol: 'DRIVER_POWER_STATE_FAILURE',
    causeKo: '절전·종료·최대절전 전환 중 드라이버 전원 상태 응답 지연',
    causeEn: 'Driver failed to transition power state during sleep/wake/shutdown',
    actionKo: '절전 모드 깨어남/전원 버그 보정(TdrDelay 및 USB 절전 완화) 적용 권장',
    actionEn: 'Apply Sleep-Wake TdrDelay & power state guard fix.',
    recommendedFixKey: 'fixSleepWakeBug',
    severity: 'critical'
  },
  '0x000000C2': {
    symbol: 'BAD_POOL_CALLER',
    causeKo: '드라이버가 잘못된 커널 풀 메모리 할당/해제 요청을 수행함',
    causeEn: 'Faulty driver made an invalid kernel pool memory request',
    actionKo: 'PnP 장치 드라이버 재점검 및 문제 주변장치 드라이버 교체가 필요합니다.',
    actionEn: 'Rescan PnP devices and update problematic kernel drivers.',
    recommendedFixKey: 'fixPnP',
    severity: 'critical'
  },
  '0x000000D1': {
    symbol: 'DRIVER_IRQL_NOT_LESS_OR_EQUAL',
    causeKo: '네트워크(ndis.sys/tcpip.sys) 또는 저장장치 드라이버 IRQL 메모리 위반',
    causeEn: 'Driver accessed pageable memory at high IRQL (often network/storage)',
    actionKo: '네트워크 스택(Winsock/TCP) 초기화 및 NIC 드라이버 점검을 권장합니다.',
    actionEn: 'Reset network stack and verify NIC/storage drivers.',
    recommendedFixKey: 'resetNetwork',
    severity: 'critical'
  },
  '0x000000D8': {
    symbol: 'DRIVER_USED_EXCESSIVE_PTES',
    causeKo: '커널 드라이버가 시스템 페이지 테이블 엔트리(PTE)를 과도하게 고갈시킴',
    causeEn: 'Kernel driver exhausted available system Page Table Entries (PTEs)',
    actionKo: '장치 드라이버 업데이트 확인 및 구버전 그래픽/캡처 드라이버 교체를 권장합니다.',
    actionEn: 'Run driver update check and replace legacy kernel drivers.',
    recommendedFixKey: 'driverUpdate',
    severity: 'critical'
  },
  '0x000000EA': {
    symbol: 'THREAD_STUCK_IN_DEVICE_DRIVER',
    causeKo: '장치 드라이버(주로 디스플레이 GPU) 스레드가 무한 루프에 빠져 응답 중단됨',
    causeEn: 'Device driver (usually GPU) thread stuck in an infinite wait loop',
    actionKo: '절전/TDR 타임아웃 가드 보정(TdrDelay) 적용 및 그래픽 드라이버 재설치를 권장합니다.',
    actionEn: 'Apply TdrDelay guard (Sleep-Wake fix) and reinstall GPU driver.',
    recommendedFixKey: 'fixSleepWakeBug',
    severity: 'critical'
  },
  '0x000000ED': {
    symbol: 'UNMOUNTABLE_BOOT_VOLUME',
    causeKo: '부팅 볼륨(OS 파티션) 마운트 실패 또는 시스템 저장소 손상',
    causeEn: 'Windows boot volume mount error or filesystem corruption',
    actionKo: 'DISM 저장소 복구 및 디스크 무결성 검사가 시급합니다.',
    actionEn: 'Run DISM repair and check disk integrity immediately.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x000000EF': {
    symbol: 'CRITICAL_PROCESS_DIED',
    causeKo: 'Windows 핵심 시스템 프로세스(csrss/wininit 등) 예기치 않은 종료',
    causeEn: 'Critical Windows system process terminated unexpectedly',
    actionKo: 'SFC /scannow 시스템 파일 복구 및 DISM 이미지 검사를 실행하세요.',
    actionEn: 'Run SFC /scannow to restore corrupted critical OS files.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x000000F4': {
    symbol: 'CRITICAL_OBJECT_TERMINATION',
    causeKo: '필수 시스템 프로세스/스레드 강제 종료 또는 SSD 응답 끊김',
    causeEn: 'Essential system object terminated (often storage controller drop)',
    actionKo: 'DISM 이미지 복구 및 스토리지/전원 설정 점검이 필요합니다.',
    actionEn: 'Run DISM repair and verify storage link stability.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x000000F7': {
    symbol: 'DRIVER_OVERRAN_STACK_BUFFER',
    causeKo: '커널 드라이버의 스택 버퍼 오버런 감지(/GS 보안 쿠키 손상)',
    causeEn: 'Driver overran a kernel stack-based buffer (/GS cookie failure)',
    actionKo: 'SFC 시스템 파일 무결성 검사 및 최근 설치한 타사 커널 드라이버 점검이 필요합니다.',
    actionEn: 'Run SFC scan and inspect recently updated third-party drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x00000101': {
    symbol: 'CLOCK_WATCHDOG_TIMEOUT',
    causeKo: '멀티코어 CPU 코어 간 클럭 인터럽트 응답 시간 초과',
    causeEn: 'Secondary processor failed to respond to clock interrupt in time',
    actionKo: '전원 계획 표준 복원 및 CPU 발열·전압(BIOS) 안정화가 필요합니다.',
    actionEn: 'Restore Windows power plans and check CPU thermals/BIOS voltage.',
    recommendedFixKey: 'resetPowerPlans',
    severity: 'critical'
  },
  '0x00000109': {
    symbol: 'CRITICAL_STRUCTURE_CORRUPTION',
    causeKo: '커널 핵심 코드 또는 데이터 구조 변조 감지(드라이버/시스템 손상)',
    causeEn: 'Kernel detected modification of critical kernel code or data',
    actionKo: 'SFC 무결성 검사로 변조·손상된 시스템 파일을 복구하세요.',
    actionEn: 'Run SFC integrity check to restore critical system modules.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x0000010D': {
    symbol: 'WDF_VIOLATION',
    causeKo: 'Windows 드라이버 프레임워크(WDF/KMDF) 위반 오류(USB/키보드/터치패드 등)',
    causeEn: 'Windows Driver Framework (WDF) detected a driver protocol violation',
    actionKo: '장치 드라이버 업데이트 점검 및 문제 USB/주변장치 드라이버 재설치가 필요합니다.',
    actionEn: 'Run driver update check and reinstall conflicting WDF drivers.',
    recommendedFixKey: 'driverUpdate',
    severity: 'critical'
  },
  '0x0000010E': {
    symbol: 'VIDEO_MEMORY_MANAGEMENT_INTERNAL',
    causeKo: '비디오 메모리 관리자(VRAM) 내부 구조 위반 또는 DirectX 캐시 충돌',
    causeEn: 'Video memory manager encountered a fatal internal violation',
    actionKo: 'DirectX 셰이더 캐시 초기화 및 GPU 드라이버 클린 설치를 권장합니다.',
    actionEn: 'Clear DirectX shader cache and refresh GPU driver.',
    recommendedFixKey: 'clearDirectXCache',
    severity: 'critical'
  },
  '0x00000113': {
    symbol: 'VIDEO_DXGKRNL_FATAL_ERROR',
    causeKo: 'DirectX 그래픽 커널 서브시스템(dxgkrnl.sys) 치명적 오류',
    causeEn: 'DirectX Graphics Kernel subsystem encountered a fatal error',
    actionKo: 'DirectX 셰이더 캐시 초기화 및 GPU 드라이버 재설치가 권장됩니다.',
    actionEn: 'Clear DirectX shader cache and update display drivers.',
    recommendedFixKey: 'clearDirectXCache',
    severity: 'critical'
  },
  '0x00000116': {
    symbol: 'VIDEO_TDR_FAILURE',
    causeKo: 'GPU 디스플레이 드라이버 응답 지연 후 타임아웃 복구(TDR) 실패',
    causeEn: 'Display driver failed to respond and GPU TDR recovery timed out',
    actionKo: 'TdrDelay 타임아웃 가드 보정(절전/복귀 버그 해결) 및 GPU 캐시 정리를 권장합니다.',
    actionEn: 'Apply TdrDelay guard (Sleep-Wake fix) and refresh GPU drivers.',
    recommendedFixKey: 'fixSleepWakeBug',
    severity: 'critical'
  },
  '0x00000117': {
    symbol: 'VIDEO_TDR_TIMEOUT_DETECTED',
    causeKo: '디스플레이 드라이버가 정해진 시간 내 응답하지 않아 TDR 재설정 발생',
    causeEn: 'Display driver failed to respond in time (TDR timeout)',
    actionKo: 'TdrDelay 타임아웃 가드 보정(절전/복귀 버그 해결) 및 GPU 드라이버 업데이트를 권장합니다.',
    actionEn: 'Apply TdrDelay guard (Sleep-Wake fix) and update GPU drivers.',
    recommendedFixKey: 'fixSleepWakeBug',
    severity: 'critical'
  },
  '0x00000119': {
    symbol: 'VIDEO_SCHEDULER_INTERNAL_ERROR',
    causeKo: '비디오 스케줄러 내부 오류 또는 손상된 GPU 셰이더/드라이버 명령',
    causeEn: 'Video scheduler detected fatal violation in GPU command queue',
    actionKo: 'DirectX 셰이더 캐시 정리 및 디스플레이 드라이버 점검을 실행하세요.',
    actionEn: 'Clear DirectX shader cache and verify display drivers.',
    recommendedFixKey: 'clearDirectXCache',
    severity: 'critical'
  },
  '0x00000124': {
    symbol: 'WHEA_UNCORRECTABLE_ERROR',
    causeKo: '치명적 하드웨어 오류(CPU·전원·메모리·PCIe 버스) 감지',
    causeEn: 'Fatal hardware error reported by CPU/PCIe/memory (WHEA)',
    actionKo: '전원 관리 옵션 초기화 및 하드웨어 온도·전원·오버클럭 해제 점검이 필요합니다.',
    actionEn: 'Reset Windows power plans and check CPU/RAM thermals & defaults.',
    recommendedFixKey: 'resetPowerPlans',
    severity: 'critical'
  },
  '0x00000133': {
    symbol: 'DPC_WATCHDOG_VIOLATION',
    causeKo: 'DPC(지연 프로시저 호출)가 허용 시간 이상 CPU를 점유(SSD·Wi-Fi·USB 드라이버)',
    causeEn: 'DPC ran longer than allowed timeout (storage, network, or USB driver)',
    actionKo: '장치 드라이버 업데이트 확인 및 USB/전원 절전 충돌 완화를 권장합니다.',
    actionEn: 'Run driver update check and audit storage/USB/Wi-Fi drivers.',
    recommendedFixKey: 'driverUpdate',
    severity: 'critical'
  },
  '0x00000139': {
    symbol: 'KERNEL_SECURITY_CHECK_FAILURE',
    causeKo: '커널 보안 쿠키/데이터 구조 손상 감지(시스템 파일 또는 드라이버 결함)',
    causeEn: 'Kernel detected corruption of a critical security data structure',
    actionKo: 'SFC /scannow 시스템 파일 복구 및 드라이버 업데이트를 실행하세요.',
    actionEn: 'Run SFC system file check and update kernel drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x0000013A': {
    symbol: 'KERNEL_MODE_HEAP_CORRUPTION',
    causeKo: '커널 모드 힙 메모리 손상(타사 필터·오디오·네트워크 드라이버 버그)',
    causeEn: 'Kernel mode heap corruption detected by OS memory allocator',
    actionKo: '장치 드라이버 업데이트 확인 및 최근 설치한 드라이버 롤백을 권장합니다.',
    actionEn: 'Run driver update check and inspect recent kernel drivers.',
    recommendedFixKey: 'driverUpdate',
    severity: 'critical'
  },
  '0x0000014A': {
    symbol: 'IRQL_GT_ZERO_AT_SYSTEM_SERVICE',
    causeKo: '시스템 서비스 호출 종료 시 IRQL이 0으로 복귀하지 않음(드라이버 락 누수)',
    causeEn: 'Driver failed to release spinlock / lower IRQL before returning',
    actionKo: 'SFC 무결성 검사 및 커널 드라이버 업데이트 점검을 권장합니다.',
    actionEn: 'Run SFC check and update third-party kernel drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x00000154': {
    symbol: 'UNEXPECTED_STORE_EXCEPTION',
    causeKo: '커널 메모리 압축 저장소(Store) 또는 SSD I/O 읽기 예외 발생',
    causeEn: 'Kernel memory store exception (often SSD I/O or OS store corruption)',
    actionKo: 'DISM 저장소 복구 실행 및 SSD/스토리지 드라이버 상태 점검을 권장합니다.',
    actionEn: 'Run DISM repair and inspect SSD/storage health.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x0000019C': {
    symbol: 'WIN32K_POWER_WATCHDOG_TIMEOUT',
    causeKo: '절전/모니터 전환 중 Win32k 그래픽 전원 응답 시간 초과',
    causeEn: 'Win32k power watchdog timeout during display sleep/wake transition',
    actionKo: '절전 깨어남 버그 해결(TdrDelay 및 전원 충돌 완화) 적용을 권장합니다.',
    actionEn: 'Apply Sleep-Wake TdrDelay fix and review display power settings.',
    recommendedFixKey: 'fixSleepWakeBug',
    severity: 'critical'
  },
  '0xC000021A': {
    symbol: 'WINLOGON_FATAL_ERROR',
    causeKo: '핵심 사용자 모드 서브시스템(winlogon.exe 또는 csrss.exe) 손상으로 부팅/세션 중단',
    causeEn: 'Critical user-mode subsystem (winlogon/csrss) terminated abnormally',
    actionKo: 'SFC /scannow 및 DISM 복구(부팅 불가 시 WinPE 오프라인 스캔)가 시급합니다.',
    actionEn: 'Run SFC & DISM repair immediately (or offline WinPE scan if unbootable).',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0xC0000221': {
    symbol: 'STATUS_IMAGE_CHECKSUM_MISMATCH',
    causeKo: '핵심 시스템 DLL 또는 드라이버 파일의 체크섬 불일치(파일 손상)',
    causeEn: 'Header checksum mismatch on critical system DLL or kernel driver',
    actionKo: 'SFC 시스템 파일 무결성 검사 및 손상 파일 자동 복원을 실행하세요.',
    actionEn: 'Run SFC /scannow to replace corrupted system binaries.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  }
};

export const normalizeBugCheckCode = (raw: string): string => {
  const cleaned = String(raw || '').trim().replace(/^0x/i, '');
  if (!cleaned || !/^[0-9a-fA-F]+$/.test(cleaned)) return '0x00000000';
  return `0x${cleaned.toUpperCase().padStart(8, '0')}`;
};

export const resolveBsodCatalogEntry = (code: string): BsodCatalogEntry => {
  const norm = normalizeBugCheckCode(code);
  return (
    BSOD_STOP_CODE_CATALOG[norm] || {
      symbol: 'KERNEL_BUGCHECK',
      causeKo: `Windows 커널 정지 오류(${norm})가 시스템 이벤트/덤프에 기록되었습니다`,
      causeEn: `Windows kernel stop error (${norm}) recorded in System EventLog/dump`,
      actionKo: 'SFC 무결성 검사로 손상된 시스템 파일과 드라이버 상태를 점검하세요.',
      actionEn: 'Run SFC integrity scan to verify OS files and system stability.',
      recommendedFixKey: 'sfc',
      severity: 'warning'
    }
  );
};

export interface BsodCatalogSearchItem extends BsodCatalogEntry {
  code: string;
}

export const lookupBsodStopCodes = (query: string): BsodCatalogSearchItem[] => {
  const entries = Object.entries(BSOD_STOP_CODE_CATALOG).map(([code, entry]) => ({
    code,
    ...entry
  }));
  const trimmed = String(query || '').trim();
  if (!trimmed) {
    return entries;
  }
  const qLower = trimmed.toLowerCase();
  const maybeHex = trimmed.replace(/^0x/i, '');
  const normalizedQuery =
    /^[0-9a-fA-F]{1,8}$/.test(maybeHex) ? normalizeBugCheckCode(maybeHex).toLowerCase() : null;

  const matched = entries.filter((item) => {
    if (normalizedQuery && item.code.toLowerCase() === normalizedQuery) return true;
    const hay = `${item.code} ${item.symbol} ${item.causeKo} ${item.causeEn} ${item.actionKo} ${item.actionEn}`.toLowerCase();
    return hay.includes(qLower);
  });

  if (matched.length === 0 && normalizedQuery) {
    const fallback = resolveBsodCatalogEntry(normalizedQuery);
    return [{ code: normalizeBugCheckCode(normalizedQuery), ...fallback }];
  }
  return matched;
};

const fetchSystemTelemetryLive = async (): Promise<SystemTelemetrySnapshot> => {
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    $os = Get-CimInstance Win32_OperatingSystem
    $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0,2) } else { "C:" }
    $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$sysDrv'"
    $uptime = if ($os.LastBootUpTime) { [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 1) } else { 0 }
    $ramTotal = if ($os.TotalVisibleMemorySize) { [math]::Round($os.TotalVisibleMemorySize / 1MB, 1) } else { 0 }
    $ramFree = if ($os.FreePhysicalMemory) { [math]::Round($os.FreePhysicalMemory / 1MB, 1) } else { 0 }
    $ramUsedPct = if ($ramTotal -gt 0) { [math]::Round((($ramTotal - $ramFree) / $ramTotal) * 100, 0) } else { 0 }
    $cTotal = if ($disk.Size) { [math]::Round($disk.Size / 1GB, 1) } else { 0 }
    $cFree = if ($disk.FreeSpace) { [math]::Round($disk.FreeSpace / 1GB, 1) } else { 0 }
    $cFreePct = if ($cTotal -gt 0) { [math]::Round(($cFree / $cTotal) * 100, 0) } else { 0 }
    $pendingReboot = (Test-Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending") -or
                     (Test-Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired")

    $boardModel = ""
    $biosVer = ""
    $biosDate = ""
    $ramSummary = ""
    try {
      $bb = Get-CimInstance Win32_BaseBoard | Select-Object -First 1
      if ($bb) { $boardModel = ("$($bb.Manufacturer) $($bb.Product)").Trim() }
      $bios = Get-CimInstance Win32_BIOS | Select-Object -First 1
      if ($bios) {
        $biosVer = ([string]$bios.SMBIOSBIOSVersion).Trim()
        if ($bios.ReleaseDate) { $biosDate = ([datetime]$bios.ReleaseDate).ToString('yyyy-MM') }
      }
      $dimms = @(Get-CimInstance Win32_PhysicalMemory)
      if ($dimms.Count -gt 0) {
        $spd = ($dimms | Where-Object { $_.Speed -gt 0 } | Select-Object -First 1).Speed
        $ramSummary = if ($spd) { "$($dimms.Count) DIMM · $($spd)MT/s" } else { "$($dimms.Count) DIMM" }
      }
    } catch {}

    $secBoot = "Unknown"
    try {
      if (Get-Command Confirm-SecureBootUEFI -ErrorAction SilentlyContinue) {
        $sbVal = Confirm-SecureBootUEFI
        $secBoot = if ($sbVal) { "Enabled" } else { "Disabled" }
      }
    } catch { $secBoot = "Unsupported" }

    $tpmSum = ""
    try {
      $tpm = Get-Tpm
      if ($tpm -and $tpm.TpmPresent) {
        $tpmSum = if ($tpm.TpmReady) { "TPM Ready" } else { "TPM Present (Not Ready)" }
      } elseif ($tpm) {
        $tpmSum = "No TPM"
      }
    } catch {}

    $blState = "Unknown"
    try {
      $blOut = (manage-bde -status $sysDrv 2>&1 | Out-String)
      if ($blOut -match "Conversion Status:\\s*(.+)") {
        $conv = $Matches[1].Trim()
        if ($blOut -match "Protection Status:\\s*Protection On") { $blState = "Protected ($conv)" }
        elseif ($conv -match "Fully Decrypted") { $blState = "Off" }
        else { $blState = $conv }
      }
    } catch {}

    $vbsState = ""
    try {
      $dg = Get-CimInstance -Namespace "root\\Microsoft\\Windows\\DeviceGuard" -ClassName Win32_DeviceGuard | Select-Object -First 1
      if ($dg) {
        $vbsState = if ($dg.VirtualizationBasedSecurityStatus -eq 2) { "Running" } elseif ($dg.VirtualizationBasedSecurityStatus -eq 1) { "Configured" } else { "Off" }
      }
    } catch {}

    $relScore = $null
    try {
      $rel = Get-CimInstance Win32_ReliabilityStabilityMetrics | Sort-Object TimeGenerated -Descending | Select-Object -First 1
      if ($rel -and $null -ne $rel.SystemStabilityIndex) {
        $relScore = [math]::Round([double]$rel.SystemStabilityIndex, 1)
      }
    } catch {}

    $batPct = $null
    try {
      if (@(Get-CimInstance Win32_Battery).Count -gt 0) {
        $bDes = (Get-CimInstance -Namespace "root\\WMI" -ClassName BatteryStaticData | Select-Object -First 1).DesignedCapacity
        $bFull = (Get-CimInstance -Namespace "root\\WMI" -ClassName BatteryFullChargedCapacity | Select-Object -First 1).FullChargedCapacity
        if ($bDes -gt 0 -and $bFull -gt 0) {
          $batPct = [math]::Min(100, [math]::Round(($bFull / $bDes) * 100, 0))
        }
      }
    } catch {}

    $cpuModel = ""
    $gpuSummary = ""
    try {
      $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
      if ($cpu) {
        $cName = ([string]$cpu.Name -replace '\\s+', ' ').Trim()
        $cpuModel = "$cName ($($cpu.NumberOfCores)C/$($cpu.NumberOfLogicalProcessors)T)"
      }
      $gpus = @(Get-CimInstance Win32_VideoController)
      $primaryGpu = $gpus | Where-Object { $_.Name -match "NVIDIA|AMD|Radeon|GeForce|Arc" } | Select-Object -First 1
      if (-not $primaryGpu) { $primaryGpu = $gpus | Select-Object -First 1 }
      if ($primaryGpu) {
        $gDate = ""
        if ($primaryGpu.DriverDate) {
          try { $gDate = ([datetime]$primaryGpu.DriverDate).ToString('yyyy-MM') } catch {}
        }
        $gpuSummary = if ($primaryGpu.DriverVersion) {
          "$($primaryGpu.Name) ($($primaryGpu.DriverVersion)$(if ($gDate) { " · $gDate" }))"
        } else { [string]$primaryGpu.Name }
      }
    } catch {}

    $osDispVer = ""
    $osUbr = ""
    try {
      $cv = Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion"
      if ($cv.DisplayVersion) { $osDispVer = [string]$cv.DisplayVersion }
      if ($null -ne $cv.UBR) { $osUbr = [string]$cv.UBR }
    } catch {}

    $hotfixes = @()
    try {
      $hfs = @(Get-HotFix | Where-Object { $_.InstalledOn } | Sort-Object InstalledOn -Descending | Select-Object -First 3)
      foreach ($hf in $hfs) {
        $hotfixes += "$($hf.HotFixID) ($($hf.InstalledOn.ToString('yyyy-MM-dd')))"
      }
    } catch {}

    $shadowCnt = $null
    try {
      $shadowCnt = @(Get-CimInstance Win32_ShadowCopy).Count
    } catch {}

    $hasBat = $false
    $isDomJoined = $false
    $domName = ""
    $scAvNames = @()
    $scFwNames = @()
    $avSvcNames = @()
    $virtAdps = @()
    try {
      $hasBat = (@(Get-CimInstance Win32_Battery).Count -gt 0)
      $cs = Get-CimInstance Win32_ComputerSystem | Select-Object -First 1
      if ($cs) {
        $isDomJoined = [bool]$cs.PartOfDomain
        if ($cs.Domain) { $domName = [string]$cs.Domain }
      }
      $scAvNames = @(Get-CimInstance -Namespace "root\\SecurityCenter2" -ClassName AntiVirusProduct | ForEach-Object { [string]$_.displayName } | Where-Object { $_ })
      $scFwNames = @(Get-CimInstance -Namespace "root\\SecurityCenter2" -ClassName FirewallProduct | ForEach-Object { [string]$_.displayName } | Where-Object { $_ })
      $avSvcNames = @(Get-Service | Where-Object { $_.Status -eq 'Running' -and $_.Name -match '^(V3|ASDSvc|ALYac|AYRTSrv|AYUpdSrv|AVP|ekrn|bdagent|vsserv|Norton|Avast|AVG|McAfee|mfefire|MBAMService|CSFalcon|Sentinel)' } | ForEach-Object { [string]$_.Name })
      $virtAdps = @(Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and ($_.Name -match 'WireGuard|Wintun|TAP|OpenVPN|ZeroTier|Tailscale|Hyper-V|vEthernet|VMware|VirtualBox|WSL' -or $_.InterfaceDescription -match 'WireGuard|Wintun|TAP|OpenVPN|Hyper-V|VMware|VirtualBox') } | ForEach-Object { [string]$_.Name })
    } catch {}

    @{
      osCaption = [string]$os.Caption
      osBuild = [string]$os.BuildNumber
      uptimeHours = $uptime
      ramTotalGb = $ramTotal
      ramUsedPercent = $ramUsedPct
      cFreeGb = $cFree
      cTotalGb = $cTotal
      cFreePercent = $cFreePct
      pendingReboot = [bool]$pendingReboot
      boardModel = $boardModel
      biosVersion = $biosVer
      biosDate = $biosDate
      ramSummary = $ramSummary
      secureBoot = $secBoot
      tpmSummary = $tpmSum
      bitLockerStatus = $blState
      vbsStatus = $vbsState
      reliabilityScore = $relScore
      batteryHealthPct = $batPct
      cpuModel = $cpuModel
      gpuSummary = $gpuSummary
      osDisplayVersion = $osDispVer
      osUbr = $osUbr
      recentHotfixes = @($hotfixes)
      shadowCopyCount = $shadowCnt
      hasBattery = $hasBat
      isDomainJoined = $isDomJoined
      domainName = $domName
      scAvNames = @($scAvNames)
      scFwNames = @($scFwNames)
      avSvcNames = @($avSvcNames)
      virtAdps = @($virtAdps)
    } | ConvertTo-Json -Depth 3 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:Telemetry');
  const data = extractJson(res.output);
  if (data) {
    const rawAv = Array.isArray(data.scAvNames) ? data.scAvNames : [];
    const rawFw = Array.isArray(data.scFwNames) ? data.scFwNames : [];
    const rawAvSvcs = Array.isArray(data.avSvcNames) ? data.avSvcNames : [];
    const rawVirt = Array.isArray(data.virtAdps) ? data.virtAdps : [];
    const avDetected = detectKnownThirdPartyAvFromList(rawAv, rawAvSvcs);
    const fwDetected = detectKnownThirdPartyFwFromList(rawFw, rawAvSvcs, avDetected);
    const virtDetected = filterVirtualVpnAdapterNames(rawVirt);

    return {
      osCaption: data.osCaption || 'Windows',
      osBuild: data.osBuild || 'Unknown',
      uptimeHours: Number(data.uptimeHours || 0),
      ramTotalGb: Number(data.ramTotalGb || 0),
      ramUsedPercent: Number(data.ramUsedPercent || 0),
      cFreeGb: Number(data.cFreeGb || 0),
      cTotalGb: Number(data.cTotalGb || 0),
      cFreePercent: Number(data.cFreePercent || 0),
      pendingReboot: Boolean(data.pendingReboot),
      boardModel: data.boardModel ? String(data.boardModel) : undefined,
      biosVersion: data.biosVersion ? String(data.biosVersion) : undefined,
      biosDate: data.biosDate ? String(data.biosDate) : undefined,
      ramSummary: data.ramSummary ? String(data.ramSummary) : undefined,
      secureBoot: data.secureBoot ? String(data.secureBoot) : undefined,
      tpmSummary: data.tpmSummary ? String(data.tpmSummary) : undefined,
      bitLockerStatus: data.bitLockerStatus ? String(data.bitLockerStatus) : undefined,
      vbsStatus: data.vbsStatus ? String(data.vbsStatus) : undefined,
      reliabilityScore:
        data.reliabilityScore !== null && data.reliabilityScore !== undefined
          ? Number(data.reliabilityScore)
          : null,
      batteryHealthPct:
        data.batteryHealthPct !== null && data.batteryHealthPct !== undefined
          ? Number(data.batteryHealthPct)
          : null,
      cpuModel: data.cpuModel ? String(data.cpuModel) : undefined,
      gpuSummary: data.gpuSummary ? String(data.gpuSummary) : undefined,
      osDisplayVersion: data.osDisplayVersion ? String(data.osDisplayVersion) : undefined,
      osUbr: data.osUbr ? String(data.osUbr) : undefined,
      recentHotfixes: Array.isArray(data.recentHotfixes)
        ? data.recentHotfixes.map((x: unknown) => String(x)).filter(Boolean)
        : undefined,
      shadowCopyCount:
        data.shadowCopyCount !== null && data.shadowCopyCount !== undefined
          ? Number(data.shadowCopyCount)
          : null,
      hasBattery: Boolean(data.hasBattery) || (data.batteryHealthPct !== null && data.batteryHealthPct !== undefined),
      isDomainJoined: Boolean(data.isDomainJoined),
      domainName: data.domainName ? String(data.domainName) : undefined,
      thirdPartyAvNames: avDetected,
      thirdPartyFwNames: fwDetected,
      virtualAdapters: virtDetected
    };
  }
  return {
    osCaption: 'Windows Workstation',
    osBuild: 'Unknown',
    uptimeHours: 0,
    ramTotalGb: 0,
    ramUsedPercent: 0,
    cFreeGb: 0,
    cTotalGb: 0,
    cFreePercent: 0,
    pendingReboot: false
  };
};

// 1. Windows Update, Store & Installer
const scanUpdateAndStoreLive = async (depth: ScanDepth): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const cutoff = getEffectiveDomainEventCutoff('update_store');
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    ${psDateFilterPrelude('$wuCutoff', cutoff.runtimeEventCutoffIso)}
    $svcNames = @("wuauserv", "bits", "CryptSvc")
    $svcReport = @{}
    foreach ($n in $svcNames) {
      $s = Get-Service -Name $n
      if ($s) {
        $w = Get-CimInstance Win32_Service -Filter "Name='$n'"
        $svcReport[$n] = @{ Status = [string]$s.Status; StartMode = [string]$w.StartMode }
      } else {
        $svcReport[$n] = @{ Status = "Missing"; StartMode = "None" }
      }
    }
    $bitsCount = @(Get-BitsTransfer -AllUsers | Where-Object { $_.JobState -match "Error|TransientError" }).Count
    $wuOldSize = 0
    if (Test-Path "$env:windir\\SoftwareDistribution\\Download") {
      $wuOldSize = [math]::Round(((Get-ChildItem "$env:windir\\SoftwareDistribution\\Download" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
    }
    $wuPolAU = (Get-ItemProperty "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU" -Name "NoAutoUpdate").NoAutoUpdate
    $wuServer = (Get-ItemProperty "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate" -Name "WUServer").WUServer
    $wuPolicyBlocked = ($wuPolAU -eq 1) -or ([string]::IsNullOrWhiteSpace($wuServer) -eq $false)

    $sinceWu = (Get-Date).AddDays(-14)
    $wuErrEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='System'; ProviderName='Microsoft-Windows-WindowsUpdateClient'; Id=20,25; StartTime=$sinceWu } -MaxEvents 25)
    $wuExcludedCount = 0
    if ($wuCutoff -ne $null) {
      $wuExcludedCount = @($wuErrEvtsAll | Where-Object { $_.TimeCreated -le $wuCutoff }).Count
      $wuErrEvts = @($wuErrEvtsAll | Where-Object { $_.TimeCreated -gt $wuCutoff })
    } else {
      $wuErrEvts = $wuErrEvtsAll
    }
    $wuFailCodes = New-Object System.Collections.ArrayList
    foreach ($we in $wuErrEvts) {
      $msg = [string]$we.Message
      if ($msg -match '(0x80[0-9a-fA-F]{6})') {
        $wCode = ('0x' + $Matches[1].Substring(2).ToUpper())
        $pkgTitle = ($msg -split "[\\r\\n]+" | Select-Object -First 1).Trim()
        if ($pkgTitle.Length -gt 85) { $pkgTitle = $pkgTitle.Substring(0, 85) + '...' }
        [void]$wuFailCodes.Add(@{
          code = $wCode
          timestamp = $we.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
          detail = $pkgTitle
        })
      }
    }

    $msiProcs = @(Get-Process -Name "msiexec" | Where-Object { ((Get-Date) - $_.StartTime).TotalMinutes -gt 20 }).Count
    $timeSyncWarn = $false
    $timeSource = "Synced"
    try {
      $w32Out = (w32tm /query /status 2>&1 | Out-String)
      if ($w32Out -match "Source:\\s*(.+)") {
        $src = $Matches[1].Trim()
        $timeSource = $src
        if ($src -match "Local CMOS Clock|Free-running") { $timeSyncWarn = $true }
      }
      if ($w32Out -match "Phase Offset:\\s*([-+]?[\\d\\.]+)s") {
        $offSec = [math]::Abs([double]$Matches[1])
        if ($offSec -gt 120) { $timeSyncWarn = $true; $timeSource = "Offset $($offSec)s" }
      }
    } catch {}

    $doMb = 0
    $storeMb = 0
    $cbsLogErrCount = 0
    $cbsLogSample = ""
    $pantherErrCount = 0
    $pantherSample = ""
    if ("${depth}" -eq "deep") {
      if (Test-Path "$env:WINDIR\\ServiceProfiles\\NetworkService\\AppData\\Local\\Microsoft\\Windows\\DeliveryOptimization\\Cache") {
        $doMb = [math]::Round(((Get-ChildItem "$env:WINDIR\\ServiceProfiles\\NetworkService\\AppData\\Local\\Microsoft\\Windows\\DeliveryOptimization\\Cache" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $storePath = "$env:LOCALAPPDATA\\Packages\\Microsoft.WindowsStore_8wekyb3d8bbwe\\LocalCache"
      if (Test-Path $storePath) {
        $storeMb = [math]::Round(((Get-ChildItem $storePath -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $cbsLogPath = "$env:WINDIR\\Logs\\CBS\\CBS.log"
      if (Test-Path $cbsLogPath) {
        $cbsLines = @(Get-Content $cbsLogPath -Tail 250 -ErrorAction SilentlyContinue | Where-Object { $_ -match "Failed|HRESULT\\s*=\\s*0x800|ERROR_" -and $_ -notmatch "0x00000000" })
        $cbsLogErrCount = $cbsLines.Count
        if ($cbsLogErrCount -gt 0) {
          $lastCbs = [string]$cbsLines[-1]
          $cbsLogSample = if ($lastCbs.Length -gt 95) { $lastCbs.Substring(0, 95) + '...' } else { $lastCbs }
        }
      }
      foreach ($pPath in @("$env:SystemDrive\\\`$WINDOWS.~BT\\Sources\\Panther\\setuperr.log", "$env:WINDIR\\Panther\\setuperr.log")) {
        if (Test-Path $pPath) {
          $pLines = @(Get-Content $pPath -Tail 80 -ErrorAction SilentlyContinue | Where-Object { $_.Trim().Length -gt 0 })
          if ($pLines.Count -gt 0) {
            $pantherErrCount += $pLines.Count
            if (-not $pantherSample) {
              $psL = [string]$pLines[-1]
              $pantherSample = if ($psL.Length -gt 95) { $psL.Substring(0, 95) + '...' } else { $psL }
            }
          }
        }
      }
      $hotfixSummary = ""
      $espFreeMb = -1
      try {
        $hfs = @(Get-HotFix | Where-Object { $_.InstalledOn } | Sort-Object InstalledOn -Descending | Select-Object -First 3)
        if ($hfs.Count -gt 0) {
          $hotfixSummary = ($hfs | ForEach-Object { "$($_.HotFixID) ($($_.InstalledOn.ToString('MM-dd')))" }) -join ", "
        }
      } catch {}
      try {
        $espPart = Get-Partition | Where-Object { $_.GptType -eq '{c12a7328-f81f-11d2-ba4b-00a0c93ec93b}' } | Select-Object -First 1
        if ($espPart) {
          $espVol = Get-CimInstance Win32_Volume | Where-Object { $_.DeviceID -and $espPart.AccessPaths -contains $_.DeviceID } | Select-Object -First 1
          if ($espVol -and $null -ne $espVol.FreeSpace) {
            $espFreeMb = [math]::Round($espVol.FreeSpace / 1MB, 1)
          }
        }
      } catch {}
    }

    @{
      services = $svcReport
      bitsErrors = $bitsCount
      wuDownloadMb = $wuOldSize
      wuPolicyBlocked = $wuPolicyBlocked
      wuPolicyDetail = if ($wuServer) { "WUServer=$wuServer" } elseif ($wuPolAU -eq 1) { "NoAutoUpdate=1" } else { "" }
      wuFailCodes = @($wuFailCodes.ToArray())
      wuExcludedCount = $wuExcludedCount
      msiStuck = $msiProcs
      timeSyncWarn = $timeSyncWarn
      timeSource = $timeSource
      doMb = $doMb
      storeMb = $storeMb
      cbsLogErrCount = $cbsLogErrCount
      cbsLogSample = $cbsLogSample
      pantherErrCount = $pantherErrCount
      pantherSample = $pantherSample
      hotfixSummary = $hotfixSummary
      espFreeMb = $espFreeMb
    } | ConvertTo-Json -Depth 4 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:UpdateAndStore');
  const data = extractJson(res.output);
  const issues: ScanIssue[] = [];
  const checks: ScanCheckDetail[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];

  if (data) {
    const svcs = data.services || {};

    // 1. Windows Update service
    const wuDisabled = svcs.wuauserv?.Status === 'Stopped' && svcs.wuauserv?.StartMode === 'Disabled';
    checks.push({
      id: 'chk_wu_svc',
      labelKo: 'Windows Update 서비스 (wuauserv)',
      labelEn: 'Windows Update Service (wuauserv)',
      measuredKo: `${svcs.wuauserv?.Status || 'Unknown'} (${svcs.wuauserv?.StartMode || '-'})`,
      measuredEn: `${svcs.wuauserv?.Status || 'Unknown'} (${svcs.wuauserv?.StartMode || '-'})`,
      status: wuDisabled ? 'failed' : 'passed'
    });
    if (wuDisabled) {
      issues.push({
        id: 'svc_wu_disabled',
        domain: 'update_store',
        severity: 'warning',
        titleKo: 'Windows Update 서비스(wuauserv)가 비활성화되어 있습니다',
        titleEn: 'Windows Update service (wuauserv) is disabled',
        evidenceKo: `감지 상태: ${svcs.wuauserv.Status} · 시작 유형: ${svcs.wuauserv.StartMode}`,
        evidenceEn: `Status: ${svcs.wuauserv.Status} · StartMode: ${svcs.wuauserv.StartMode}`,
        impactKo: '보안 패치와 드라이버 자동 업데이트가 차단되며 스토어 앱 설치 오류가 발생할 수 있습니다.',
        impactEn: 'Blocks security patches and can break Microsoft Store updates.',
        recommendedFixKey: 'fixWindowsUpdate',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 8
      });
    }

    // 2. WU Policy Lock
    const wuPolBlocked = Boolean(data.wuPolicyBlocked);
    checks.push({
      id: 'chk_wu_policy',
      labelKo: '업데이트 그룹 정책 잠금 (WSUS/AU)',
      labelEn: 'Windows Update Policy Lock',
      measuredKo: wuPolBlocked ? `차단 정책 (${data.wuPolicyDetail})` : '정상 (잠금 없음)',
      measuredEn: wuPolBlocked ? `Blocked (${data.wuPolicyDetail})` : 'Unlocked',
      status: wuPolBlocked ? 'warning' : 'passed'
    });
    if (wuPolBlocked) {
      issues.push({
        id: 'svc_wu_policy_blocked',
        domain: 'update_store',
        severity: 'warning',
        titleKo: '레지스트리 업데이트 차단 정책(WSUS/NoAutoUpdate)이 감지되었습니다',
        titleEn: 'Windows Update policy restriction detected',
        evidenceKo: `WindowsUpdate 정책 값: ${data.wuPolicyDetail}`,
        evidenceEn: `WindowsUpdate policy lock: ${data.wuPolicyDetail}`,
        impactKo: '업데이트 확인 시 "조직에서 일부 설정을 관리합니다" 메시지가 표시되며 패치가 실패할 수 있습니다.',
        impactEn: 'Causes "Some settings are managed by your organization" and update stalls.',
        recommendedFixKey: 'fixWUPolicies',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 3. BITS queue
    const bitsErr = Number(data.bitsErrors || 0);
    checks.push({
      id: 'chk_bits_queue',
      labelKo: 'BITS 백그라운드 전송 큐',
      labelEn: 'BITS Transfer Queue',
      measuredKo: bitsErr > 0 ? `오류 대기 ${bitsErr}건` : '오류 작업 0건',
      measuredEn: bitsErr > 0 ? `${bitsErr} error job(s)` : '0 stalled jobs',
      status: bitsErr > 0 ? 'warning' : 'passed'
    });
    if (bitsErr > 0) {
      issues.push({
        id: 'svc_bits_errors',
        domain: 'update_store',
        severity: 'warning',
        titleKo: '오류 상태로 멈춘 백그라운드 업데이트 전송(BITS) 작업 발견',
        titleEn: 'Stuck BITS background update transfer jobs detected',
        evidenceKo: `오류 대기 작업: ${bitsErr}건`,
        evidenceEn: `Failed/Transient BITS jobs: ${bitsErr}`,
        impactKo: '업데이트 다운로드가 0%에서 멈추거나 반복 실패하는 원인이 됩니다.',
        impactEn: 'Causes Windows Update downloads to stall at 0%.',
        recommendedFixKey: 'clearBitsQueue',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 4. CryptSvc (Signature & Catroot2)
    const cryptStopped = Boolean(svcs.CryptSvc?.Status && svcs.CryptSvc.Status !== 'Running' && svcs.CryptSvc.Status !== 'Missing');
    checks.push({
      id: 'chk_crypt_svc',
      labelKo: '암호화 서명 및 Catroot2 서비스 (CryptSvc)',
      labelEn: 'Cryptographic Signatures Service (CryptSvc)',
      measuredKo: svcs.CryptSvc?.Status || 'Unknown',
      measuredEn: svcs.CryptSvc?.Status || 'Unknown',
      status: cryptStopped ? 'failed' : 'passed'
    });
    if (cryptStopped) {
      issues.push({
        id: 'svc_crypt_stopped',
        domain: 'update_store',
        severity: 'warning',
        titleKo: '암호화 서비스(CryptSvc)가 중지되어 업데이트/서명 검증이 차단됩니다',
        titleEn: 'Cryptographic service (CryptSvc) is stopped',
        evidenceKo: `CryptSvc 상태: ${svcs.CryptSvc.Status}`,
        evidenceEn: `CryptSvc status: ${svcs.CryptSvc.Status}`,
        impactKo: 'Windows Update 패키지 서명 검증 및 드라이버 설치가 0x8009 오류로 실패할 수 있습니다.',
        impactEn: 'Breaks Windows Update package signature verification and driver installs.',
        recommendedFixKey: 'clearCatroot2',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 6
      });
    }

    // 5. WU download cache
    const wuMb = Number(data.wuDownloadMb || 0);
    checks.push({
      id: 'chk_wu_cache',
      labelKo: 'SoftwareDistribution 다운로드 캐시',
      labelEn: 'Windows Update Download Cache',
      measuredKo: `${wuMb} MB`,
      measuredEn: `${wuMb} MB`,
      status: wuMb > 1536 ? 'warning' : 'passed'
    });
    if (wuMb > 1536) {
      issues.push({
        id: 'svc_wu_cache_bloat',
        domain: 'update_store',
        severity: 'info',
        titleKo: 'Windows Update 다운로드 임시 캐시가 과도하게 누적됨',
        titleEn: 'Oversized Windows Update download cache accumulated',
        evidenceKo: `SoftwareDistribution\\Download 용량: ${wuMb} MB`,
        evidenceEn: `SoftwareDistribution\\Download size: ${wuMb} MB`,
        impactKo: '불필요한 디스크 점유와 손상된 패치 패키지 재시도 지연을 유발합니다.',
        impactEn: 'Consumes system drive space and can block fresh patch downloads.',
        recommendedFixKey: 'clearWUCache',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }

    // 6. Windows Update Client Error Codes (0x800...)
    const rawWuFails = Array.isArray(data.wuFailCodes)
      ? data.wuFailCodes
      : data.wuFailCodes
      ? [data.wuFailCodes]
      : [];
    const wuGrouped = new Map<string, { count: number; latestTs: string; detail: string }>();
    for (const item of rawWuFails) {
      if (!item || !item.code) continue;
      const code = String(item.code).toUpperCase().replace(/^0X/, '0x');
      const existing = wuGrouped.get(code);
      if (existing) {
        existing.count += 1;
      } else {
        wuGrouped.set(code, {
          count: 1,
          latestTs: String(item.timestamp || ''),
          detail: String(item.detail || '')
        });
      }
    }
    const wuUniqueCodes = Array.from(wuGrouped.entries());
    const wuExcludedCount = Number(data.wuExcludedCount || 0);
    checks.push({
      id: 'chk_wu_client_errors',
      labelKo: 'Windows Update 실패 오류 코드 (0x800...)',
      labelEn: 'Windows Update Failure Codes (0x800...)',
      measuredKo:
        wuUniqueCodes.length > 0
          ? `${wuUniqueCodes[0][0]} (${rawWuFails.length}건)`
          : wuExcludedCount > 0
          ? `신규 0건 (이전 이력 ${wuExcludedCount}건 제외)`
          : '최근 실패 코드 없음',
      measuredEn:
        wuUniqueCodes.length > 0
          ? `${wuUniqueCodes[0][0]} (${rawWuFails.length} failure(s))`
          : wuExcludedCount > 0
          ? `0 new (${wuExcludedCount} pre-fix excluded)`
          : 'No recent update errors',
      status: wuUniqueCodes.length > 0 ? 'warning' : 'passed',
      historicalExcludedCount: wuExcludedCount > 0 ? wuExcludedCount : undefined
    });
    if (wuUniqueCodes.length > 0) {
      const [primaryCode, primaryMeta] = wuUniqueCodes[0];
      const recFix =
        primaryCode === '0x80070422'
          ? 'fixWindowsUpdate'
          : primaryCode === '0x80092004' || primaryCode === '0x80096004'
          ? 'clearCatroot2'
          : 'clearWUCache';
      wuUniqueCodes.slice(0, 4).forEach(([code, meta]) => {
        diagnosticEvents.push({
          id: `evt-wu-${code.toLowerCase()}`,
          kind: 'update_error',
          code,
          source: 'WindowsUpdateClient',
          timestamp: meta.latestTs,
          occurrenceCount: meta.count,
          detailKo: meta.detail || `최근 14일 내 업데이트 설치 실패 (${meta.count}회)`,
          detailEn: meta.detail || `Windows Update installation failure (${meta.count}x in 14d)`,
          recommendedFixKey: recFix,
          severity: meta.count >= 2 ? 'critical' : 'warning'
        });
      });
      issues.push({
        id: 'svc_wu_client_error_codes',
        domain: 'update_store',
        severity: rawWuFails.length >= 2 ? 'critical' : 'warning',
        titleKo: `Windows Update 실패 오류 코드(${primaryCode}${wuUniqueCodes.length > 1 ? ` 외 ${wuUniqueCodes.length - 1}종` : ''}) 감지됨`,
        titleEn: `Windows Update failure error code ${primaryCode} detected`,
        evidenceKo: `WindowsUpdateClient 실패 ${rawWuFails.length}건 (${primaryMeta.latestTs}) · ${primaryMeta.detail || primaryCode}`,
        evidenceEn: `${rawWuFails.length} WindowsUpdateClient failure(s) (${primaryMeta.latestTs}) · ${primaryCode}`,
        impactKo: '손상된 SoftwareDistribution 캐시 또는 서명 저장소로 인해 누적/보안 업데이트가 계속 실패합니다.',
        impactEn: 'Corrupted update download cache or catalog signatures block Windows patches.',
        recommendedFixKey: recFix,
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 6
      });
    }

    // 7. Stuck Windows Installer (msiexec)
    const msiStuck = Number(data.msiStuck || 0);
    checks.push({
      id: 'chk_msi_lock',
      labelKo: 'Windows Installer 잠금 프로세스 (msiexec)',
      labelEn: 'Windows Installer Process Lock',
      measuredKo: msiStuck > 0 ? `장기 점유 ${msiStuck}개` : '잠금 없음',
      measuredEn: msiStuck > 0 ? `${msiStuck} hung msiexec` : 'Clear',
      status: msiStuck > 0 ? 'warning' : 'passed'
    });
    if (msiStuck > 0) {
      issues.push({
        id: 'int_msi_stuck',
        domain: 'update_store',
        severity: 'warning',
        titleKo: `백그라운드 설치 프로세스(msiexec ${msiStuck}건)가 응답 없이 점유 중입니다`,
        titleEn: `Hung Windows Installer process (${msiStuck}) blocking installs`,
        evidenceKo: `20분 이상 경과한 유휴 msiexec.exe 프로세스 ${msiStuck}개 감지`,
        evidenceEn: `${msiStuck} stale msiexec.exe process(es) active >20m`,
        impactKo: '새 프로그램 설치·삭제 시 "다른 설치가 진행 중입니다" 오류가 발생합니다.',
        impactEn: 'Causes "Another installation is in progress" errors.',
        recommendedFixKey: 'killMsiExec',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    if (depth === 'deep') {
      // 8. Delivery Optimization Cache
      const doMb = Number(data.doMb || 0);
      checks.push({
        id: 'chk_do_cache',
        labelKo: '배달 최적화(DO) P2P 캐시 (심층)',
        labelEn: 'Delivery Optimization Cache (Deep)',
        measuredKo: `${doMb} MB`,
        measuredEn: `${doMb} MB`,
        status: doMb > 512 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (doMb > 512) {
        issues.push({
          id: 'perf_do_bloat',
          domain: 'update_store',
          severity: 'info',
          titleKo: `배달 최적화 캐시(${doMb} MB)가 시스템 용량을 점유하고 있습니다`,
          titleEn: `Delivery Optimization cache bloated (${doMb} MB)`,
          evidenceKo: `DeliveryOptimization\\Cache 크기: ${doMb} MB`,
          evidenceEn: `DeliveryOptimization\\Cache size: ${doMb} MB`,
          impactKo: '업데이트 파일 배포용 임시 캐시가 누적되어 SSD 공간을 낭비합니다.',
          impactEn: 'Peer-to-peer update cache occupies excessive drive space.',
          recommendedFixKey: 'clearDeliveryOptCache',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }

      // 9. Microsoft Store LocalCache
      const storeMb = Number(data.storeMb || 0);
      checks.push({
        id: 'chk_store_cache',
        labelKo: 'Microsoft Store 로컬 캐시 (심층)',
        labelEn: 'Microsoft Store LocalCache (Deep)',
        measuredKo: `${storeMb} MB`,
        measuredEn: `${storeMb} MB`,
        status: storeMb > 256 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (storeMb > 256) {
        issues.push({
          id: 'perf_store_cache_bloat',
          domain: 'update_store',
          severity: 'info',
          titleKo: `Microsoft Store 로컬 캐시(${storeMb} MB) 비대화 정리 권장`,
          titleEn: `Microsoft Store cache bloated (${storeMb} MB)`,
          evidenceKo: `WindowsStore\\LocalCache 크기: ${storeMb} MB`,
          evidenceEn: `WindowsStore\\LocalCache size: ${storeMb} MB`,
          impactKo: '손상된 스토어 캐시로 앱 다운로드 멈춤 또는 스토어 실행 지연이 생길 수 있습니다.',
          impactEn: 'Can stall Microsoft Store downloads or app updates.',
          recommendedFixKey: 'clearStoreCache',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }

      // 10. CBS / DISM / Panther Upgrade Setup Error Logs
      const cbsErrCnt = Number(data.cbsLogErrCount || 0);
      const pantherCnt = Number(data.pantherErrCount || 0);
      const totalLogErrs = cbsErrCnt + pantherCnt;
      checks.push({
        id: 'chk_cbs_panther_logs',
        labelKo: 'CBS · Panther 업그레이드 오류 로그 (심층)',
        labelEn: 'CBS.log & Panther Upgrade Error Logs (Deep)',
        measuredKo:
          totalLogErrs > 0
            ? `CBS ${cbsErrCnt}건 · Panther ${pantherCnt}건`
            : '오류 기록 없음',
        measuredEn:
          totalLogErrs > 0
            ? `CBS ${cbsErrCnt} · Panther ${pantherCnt}`
            : 'No servicing errors',
        status: cbsErrCnt >= 6 || pantherCnt > 0 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (cbsErrCnt >= 6 || pantherCnt > 0) {
        issues.push({
          id: 'wu_cbs_panther_errors',
          domain: 'update_store',
          severity: 'warning',
          titleKo: `CBS 또는 기능 업그레이드(Panther) 로그에 최근 오류(${totalLogErrs}건)가 기록되었습니다`,
          titleEn: `CBS / Panther upgrade logs contain ${totalLogErrs} recent servicing error(s)`,
          evidenceKo: data.pantherSample
            ? `Panther setuperr.log: ${data.pantherSample}`
            : `CBS.log 최근 오류: ${data.cbsLogSample || `${cbsErrCnt}건`}`,
          evidenceEn: data.pantherSample
            ? `Panther: ${data.pantherSample}`
            : `CBS.log: ${data.cbsLogSample || `${cbsErrCnt} error lines`}`,
          impactKo: '누적 업데이트 롤백·DISM 컴포넌트 불일치 또는 기능 업데이트 실패의 직접적인 단서입니다.',
          impactEn: 'Indicates component store mismatch or feature upgrade rollback failures.',
          recommendedFixKey: 'dism',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 90
        });
      }

      // 11. Recent Installed KB Hotfixes
      const hfStr = String(data.hotfixSummary || '');
      checks.push({
        id: 'chk_recent_hotfixes',
        labelKo: '최근 설치된 Windows 업데이트 (KB 이력, 심층)',
        labelEn: 'Recent Installed Windows KB Hotfixes (Deep)',
        measuredKo: hfStr || '이력 미확인',
        measuredEn: hfStr || 'No recent KB found',
        status: 'passed',
        deepOnly: true
      });

      // 12. EFI System Partition (ESP) Free Space
      const espFree = Number(data.espFreeMb ?? -1);
      if (espFree >= 0) {
        checks.push({
          id: 'chk_efi_esp_space',
          labelKo: 'EFI 시스템 파티션(ESP) 여유 공간 (심층)',
          labelEn: 'EFI System Partition (ESP) Free Space (Deep)',
          measuredKo: `${espFree} MB 여유`,
          measuredEn: `${espFree} MB free`,
          status: espFree < 15 ? 'warning' : 'passed',
          deepOnly: true
        });
        if (espFree < 15) {
          issues.push({
            id: 'wu_efi_esp_low_space',
            domain: 'update_store',
            severity: 'warning',
            titleKo: `EFI 시스템 파티션(ESP) 여유 공간이 ${espFree} MB로 부족해 업데이트 실패(0x800f0922) 위험이 있습니다`,
            titleEn: `Low EFI System Partition space (${espFree} MB) risks update 0x800f0922 errors`,
            evidenceKo: `EFI ESP 남은 용량: ${espFree} MB (권장 15 MB 이상)`,
            evidenceEn: `EFI ESP free space: ${espFree} MB (< 15 MB threshold)`,
            impactKo: '누적 업데이트나 부트로더·BIOS 펌웨어 업데이트 시 저장 공간 부족으로 롤백될 수 있습니다.',
            impactEn: 'Insufficient EFI partition space causes 0x800f0922 update rollbacks.',
            recommendedFixKey: 'dism',
            needsReboot: true,
            safeToBatch: false,
            estimatedSec: 45
          });
        }
      }
    }

    // Time Sync Check (TLS / WU 0x80072F8F prevention)
    const timeWarn = Boolean(data.timeSyncWarn);
    checks.push({
      id: 'chk_time_sync',
      labelKo: 'Windows 시간 동기화 (W32Time · TLS 인증)',
      labelEn: 'Windows Time Sync (W32Time · TLS)',
      measuredKo: timeWarn ? `동기화 필요 (${data.timeSource || 'CMOS'})` : `정상 (${data.timeSource || 'NTP'})`,
      measuredEn: timeWarn ? `Desynced (${data.timeSource || 'CMOS'})` : `Synced (${data.timeSource || 'NTP'})`,
      status: timeWarn ? 'warning' : 'passed'
    });
    if (timeWarn) {
      issues.push({
        id: 'wu_time_desync',
        domain: 'update_store',
        severity: 'warning',
        titleKo: '시스템 시간 동기화(W32Time)가 NTP 서버와 어긋나 있습니다',
        titleEn: 'Windows system time sync (W32Time) is out of sync',
        evidenceKo: `w32tm 상태: ${data.timeSource || 'Local CMOS Clock'}`,
        evidenceEn: `w32tm status: ${data.timeSource || 'Local CMOS Clock'}`,
        impactKo: '보안 인증서(TLS) 검증 실패로 Windows Update(0x80072F8F)·스토어·웹 접속 오류가 발생할 수 있습니다.',
        impactEn: 'Breaks HTTPS/TLS certificates and triggers 0x80072F8F Windows Update failures.',
        recommendedFixKey: 'fixTimeSync',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }
  } else {
    checks.push({
      id: 'chk_live_probe_status',
      labelKo: 'Windows Update · 저장소 진단 프로브',
      labelEn: 'Windows Update & Store Probe',
      measuredKo: res.error || '진단 프로브 응답 파싱 실패 (PowerShell 실행 확인 필요)',
      measuredEn: res.error || 'Diagnostic probe failed (check PowerShell availability)',
      status: 'warning'
    });
  }

  return {
    domain: 'update_store',
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    diagnosticEvents,
    durationMs: Date.now() - startedAt
  };
};

// 2. Network, Internet & DNS
const scanNetworkAndDnsLive = async (depth: ScanDepth): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    $svcNames = @("WlanSvc", "NlaSvc", "Dhcp")
    $svcReport = @{}
    foreach ($n in $svcNames) {
      $s = Get-Service -Name $n
      if ($s) {
        $w = Get-CimInstance Win32_Service -Filter "Name='$n'"
        $svcReport[$n] = @{ Status = [string]$s.Status; StartMode = [string]$w.StartMode }
      } else {
        $svcReport[$n] = @{ Status = "Missing"; StartMode = "None" }
      }
    }
    $proxyOut = (netsh winhttp show proxy | Out-String)
    $hasDirectAccess = ($proxyOut -match "Direct access" -or $proxyOut -match "직접 액세스")
    $userProxy = (Get-ItemProperty "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" -Name "ProxyEnable").ProxyEnable
    $hasUserProxy = ($null -ne $userProxy -and [int]$userProxy -eq 1)
    $dnsOk = $false
    try {
      $res = [System.Net.Dns]::GetHostAddresses("dns.msftncsi.com")
      if ($res -and $res.Count -gt 0) { $dnsOk = $true }
    } catch { $dnsOk = $false }
    $wlanAdapters = @(Get-NetAdapter -Physical | Where-Object { $_.InterfaceDescription -match "Wi-Fi|Wireless|WLAN" }).Count
    $gatewayLatencyMs = -1
    $gatewayIp = ""
    try {
      $gwRoute = Get-NetRoute -DestinationPrefix "0.0.0.0/0" | Sort-Object RouteMetric | Select-Object -First 1
      if ($gwRoute -and $gwRoute.NextHop -and $gwRoute.NextHop -ne "0.0.0.0") {
        $gatewayIp = [string]$gwRoute.NextHop
        $pingRes = Test-Connection -ComputerName $gatewayIp -Count 1 -ErrorAction SilentlyContinue
        if ($pingRes) {
          if ($null -ne $pingRes.ResponseTime) {
            $gatewayLatencyMs = [int]$pingRes.ResponseTime
          } elseif ($null -ne $pingRes.Latency) {
            $gatewayLatencyMs = [int]$pingRes.Latency
          } else {
            $gatewayLatencyMs = 1
          }
        } else {
          $gatewayLatencyMs = 9999
        }
      }
    } catch {}
    $hostsCustomLines = 0
    $netErrCount = 0
    $netExcludedCount = 0
    $netErrName = ""
    $netProfileCount = 0
    $publicProfileOnEthernet = $false
    if ("${depth}" -eq "deep") {
      ${psDateFilterPrelude('$netCutoff', getEffectiveDomainEventCutoff('network_dns').runtimeEventCutoffIso)}
      if (Test-Path "$env:windir\\System32\\drivers\\etc\\hosts") {
        $hostsCustomLines = @(Get-Content "$env:windir\\System32\\drivers\\etc\\hosts" | Where-Object { $_.Trim() -and -not $_.Trim().StartsWith("#") }).Count
      }
      $sinceNet = (Get-Date).AddHours(-48)
      $netEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='System'; Level=1,2,3; StartTime=$sinceNet } -MaxEvents 50 | Where-Object { $_.ProviderName -match "NDIS|Netwtw|e1d|rt640|Tcpip|WLAN-AutoConfig" })
      if ($netCutoff -ne $null) {
        $netExcludedCount = @($netEvtsAll | Where-Object { $_.TimeCreated -le $netCutoff }).Count
        $netEvts = @($netEvtsAll | Where-Object { $_.TimeCreated -gt $netCutoff })
      } else {
        $netEvts = $netEvtsAll
      }
      $netErrCount = $netEvts.Count
      if ($netErrCount -gt 0) {
        $topNet = $netEvts | Group-Object ProviderName | Sort-Object Count -Descending | Select-Object -First 1
        $netErrName = "$($topNet.Name) ($($topNet.Count))"
      }
      if (Test-Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\NetworkList\\Profiles") {
        $netProfileCount = @(Get-ChildItem "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\NetworkList\\Profiles").Count
      }
      $profiles = @(Get-NetConnectionProfile)
      $publicProfileOnEthernet = @($profiles | Where-Object { $_.NetworkCategory -eq "Public" -and $_.InterfaceAlias -match "Ethernet|이더넷" }).Count -gt 0
      $activeDnsServers = ""
      try {
        $dnsAddrs = @(Get-DnsClientServerAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.ServerAddresses.Count -gt 0 } | Select-Object -First 2 | ForEach-Object { $_.ServerAddresses } | Select-Object -Unique -First 3)
        $activeDnsServers = $dnsAddrs -join ", "
      } catch {}
      $tcpAutoTuning = "normal"
      try {
        $tcpOut = (netsh int tcp show global 2>&1 | Out-String)
        if ($tcpOut -match "Receive Window Auto-Tuning Level\\s*:\\s*(\\S+)" -or $tcpOut -match "수신 창 자동 튜닝 수준\\s*:\\s*(\\S+)") {
          $tcpAutoTuning = $Matches[1].Trim().ToLower()
        }
      } catch {}
    }
    @{
      services = $svcReport
      hasProxy = ((-not $hasDirectAccess) -or $hasUserProxy)
      hasUserProxy = $hasUserProxy
      dnsOk = $dnsOk
      wlanAdapters = $wlanAdapters
      gatewayIp = $gatewayIp
      gatewayLatencyMs = $gatewayLatencyMs
      hostsCustomLines = $hostsCustomLines
      netErrCount = $netErrCount
      netExcludedCount = $netExcludedCount
      netErrName = $netErrName
      netProfileCount = $netProfileCount
      publicProfileOnEthernet = $publicProfileOnEthernet
      activeDnsServers = $activeDnsServers
      tcpAutoTuning = $tcpAutoTuning
    } | ConvertTo-Json -Depth 4 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:NetworkAndDns');
  const data = extractJson(res.output);
  const issues: ScanIssue[] = [];
  const checks: ScanCheckDetail[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];

  if (data) {
    const svcs = data.services || {};

    // 1. NlaSvc & DHCP Client
    const nlaIssue = Boolean(svcs.NlaSvc?.Status && svcs.NlaSvc.Status !== 'Running' && svcs.NlaSvc.Status !== 'Missing');
    const dhcpIssue = Boolean(svcs.Dhcp?.Status && svcs.Dhcp.Status !== 'Running' && svcs.Dhcp.Status !== 'Missing');
    checks.push({
      id: 'chk_nlasvc',
      labelKo: '네트워크 위치 인식 · DHCP 클라이언트',
      labelEn: 'Network Location Awareness & DHCP',
      measuredKo: `NlaSvc=${svcs.NlaSvc?.Status || '?'} · Dhcp=${svcs.Dhcp?.Status || '?'}`,
      measuredEn: `NlaSvc=${svcs.NlaSvc?.Status || '?'} · Dhcp=${svcs.Dhcp?.Status || '?'}`,
      status: dhcpIssue ? 'failed' : nlaIssue ? 'warning' : 'passed'
    });
    if (dhcpIssue) {
      issues.push({
        id: 'svc_dhcp_stopped',
        domain: 'network_dns',
        severity: 'critical',
        titleKo: 'DHCP 클라이언트 서비스가 중지되어 자동 IP 할당을 받지 못하고 있습니다',
        titleEn: 'DHCP Client service stopped',
        evidenceKo: `Dhcp 서비스 상태: ${svcs.Dhcp?.Status}`,
        evidenceEn: `Dhcp service status: ${svcs.Dhcp?.Status}`,
        impactKo: '네트워크 IP 주소가 169.254.x.x로 고정되어 인터넷 접속이 전면 끊어질 수 있습니다.',
        impactEn: 'Blocks automatic IP leasing and breaks internet access.',
        recommendedFixKey: 'resetNetwork',
        needsReboot: true,
        safeToBatch: false,
        estimatedSec: 10
      });
    } else if (nlaIssue) {
      issues.push({
        id: 'svc_nlasvc_stopped',
        domain: 'network_dns',
        severity: 'warning',
        titleKo: '네트워크 위치 인식(NlaSvc) 서비스 중단 — 트레이 아이콘 오류 가능',
        titleEn: 'Network Location Awareness (NlaSvc) stopped',
        evidenceKo: `현재 상태: ${svcs.NlaSvc.Status}`,
        evidenceEn: `Current status: ${svcs.NlaSvc.Status}`,
        impactKo: '인터넷이 연결되어 있어도 "인터넷 없음" 아이콘이 표시되고 일부 앱이 오프라인으로 오인할 수 있습니다.',
        impactEn: 'System tray may falsely show "No Internet" even when online.',
        recommendedFixKey: 'fixNetworkIcon',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 2. WinHTTP proxy
    checks.push({
      id: 'chk_winhttp_proxy',
      labelKo: 'WinHTTP 시스템 프록시 경로',
      labelEn: 'WinHTTP System Proxy',
      measuredKo: data.hasProxy ? '수동 프록시 활성화됨' : '직접 액세스(Direct)',
      measuredEn: data.hasProxy ? 'Custom proxy active' : 'Direct access',
      status: data.hasProxy ? 'warning' : 'passed'
    });
    if (data.hasProxy) {
      issues.push({
        id: 'net_winhttp_proxy',
        domain: 'network_dns',
        severity: 'warning',
        titleKo: '수동 WinHTTP 프록시 설정이 활성화되어 연결을 방해할 수 있습니다',
        titleEn: 'Custom WinHTTP proxy configuration detected',
        evidenceKo: 'netsh winhttp show proxy 결과가 직접 액세스(Direct) 상태가 아님',
        evidenceEn: 'WinHTTP proxy is not set to Direct access',
        impactKo: 'Windows Update, Microsoft Store 및 보안 프로그램 통신이 타임아웃될 수 있습니다.',
        impactEn: 'Can block Windows Update and background API connections.',
        recommendedFixKey: 'resetWinHTTPProxy',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    // 3. DNS resolution
    checks.push({
      id: 'chk_dns_query',
      labelKo: '외부 DNS 이름 해석 (dns.msftncsi.com)',
      labelEn: 'External DNS Resolution',
      measuredKo: data.dnsOk === false ? '응답 실패' : '정상 응답',
      measuredEn: data.dnsOk === false ? 'Lookup failed' : 'Resolved OK',
      status: data.dnsOk === false ? 'failed' : 'passed'
    });
    if (data.dnsOk === false) {
      issues.push({
        id: 'net_dns_fail',
        domain: 'network_dns',
        severity: 'critical',
        titleKo: '외부 DNS 이름 해석(dns.msftncsi.com)에 응답하지 않습니다',
        titleEn: 'External DNS name resolution failed',
        evidenceKo: 'DNS 질의 실패 — DNS 캐시 손상 또는 어댑터 연결 이상',
        evidenceEn: 'DNS lookup failed — stale DNS resolver cache or adapter issue',
        impactKo: '웹사이트 접속 불가 또는 도메인 주소 연결 지연이 발생합니다.',
        impactEn: 'Prevents domain resolution and breaks web connectivity.',
        recommendedFixKey: 'flushDNS',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 4. WLAN AutoConfig
    const wlanIssue = Number(data.wlanAdapters || 0) > 0 && svcs.WlanSvc?.Status !== 'Running' && svcs.WlanSvc?.Status !== 'Missing';
    checks.push({
      id: 'chk_wlansvc',
      labelKo: 'Wi-Fi 무선 자동 구성 (WlanSvc)',
      labelEn: 'WLAN AutoConfig (WlanSvc)',
      measuredKo: Number(data.wlanAdapters || 0) > 0 ? svcs.WlanSvc?.Status || 'Unknown' : '유선 환경(N/A)',
      measuredEn: Number(data.wlanAdapters || 0) > 0 ? svcs.WlanSvc?.Status || 'Unknown' : 'Wired/No Wi-Fi',
      status: wlanIssue ? 'failed' : 'passed'
    });
    if (wlanIssue) {
      issues.push({
        id: 'svc_wlan_stopped',
        domain: 'network_dns',
        severity: 'critical',
        titleKo: '무선 LAN 자동 구성(WlanSvc) 서비스가 중지되어 Wi-Fi 목록이 표시되지 않습니다',
        titleEn: 'WLAN AutoConfig service stopped with Wi-Fi hardware present',
        evidenceKo: `Wi-Fi 어댑터 ${data.wlanAdapters}개 감지 · WlanSvc 상태: ${svcs.WlanSvc?.Status}`,
        evidenceEn: `${data.wlanAdapters} Wi-Fi adapter(s) · WlanSvc status: ${svcs.WlanSvc?.Status}`,
        impactKo: '무선 네트워크 목록 검색과 Wi-Fi 자동 재연결이 작동하지 않습니다.',
        impactEn: 'Prevents discovering or connecting to Wi-Fi networks.',
        recommendedFixKey: 'fixWLANAutoConfig',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 5. Gateway Ping / Latency
    const gwIp = String(data.gatewayIp || '');
    const gwMs = Number(data.gatewayLatencyMs ?? -1);
    const gwUnreachable = Boolean(gwIp) && (gwMs >= 9000 || gwMs > 180);
    checks.push({
      id: 'chk_gateway_ping',
      labelKo: '기본 게이트웨이 통신 및 지연 시간',
      labelEn: 'Default Gateway Connectivity & Latency',
      measuredKo: !gwIp
        ? '활성 게이트웨이 없음'
        : gwMs >= 9000
        ? `${gwIp} 응답 없음 (Timeout)`
        : `${gwIp} (${Math.max(1, gwMs)} ms)`,
      measuredEn: !gwIp
        ? 'No active gateway'
        : gwMs >= 9000
        ? `${gwIp} unreachable`
        : `${gwIp} (${Math.max(1, gwMs)} ms)`,
      status: !gwIp || gwMs >= 9000 ? 'warning' : gwMs > 180 ? 'warning' : 'passed'
    });
    if (gwUnreachable || (!gwIp && data.dnsOk === false)) {
      issues.push({
        id: 'net_gateway_latency',
        domain: 'network_dns',
        severity: 'warning',
        titleKo: gwIp
          ? `기본 게이트웨이(${gwIp}) 응답 지연 또는 패킷 손실(${gwMs >= 9000 ? '시간 초과' : `${gwMs} ms`})`
          : '활성 기본 게이트웨이 경로를 찾을 수 없습니다',
        titleEn: gwIp
          ? `Default gateway (${gwIp}) latency/loss (${gwMs >= 9000 ? 'Timeout' : `${gwMs} ms`})`
          : 'No active default gateway route detected',
        evidenceKo: `기본 게이트웨이 ARP/ICMP 점검: ${gwIp || 'None'} (${gwMs >= 9000 ? 'Timeout' : `${gwMs} ms`})`,
        evidenceEn: `Default gateway ping: ${gwIp || 'None'} (${gwMs >= 9000 ? 'Timeout' : `${gwMs} ms`})`,
        impactKo: '로컬 ARP 테이블 손상이나 라우터 통신 불안정으로 인터넷 끊김·지연이 발생할 수 있습니다.',
        impactEn: 'Stale local ARP cache or router drop causes local network lag.',
        recommendedFixKey: 'clearARP',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    if (depth === 'deep') {
      // 6. Hosts integrity
      const hostsLines = Number(data.hostsCustomLines || 0);
      checks.push({
        id: 'chk_hosts_file',
        labelKo: 'Hosts 파일 변조 여부 (심층)',
        labelEn: 'Hosts File Integrity (Deep)',
        measuredKo: `사용자 매핑 ${hostsLines}줄`,
        measuredEn: `${hostsLines} active host rule(s)`,
        status: hostsLines > 25 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (hostsLines > 25) {
        issues.push({
          id: 'net_hosts_bloat',
          domain: 'network_dns',
          severity: 'warning',
          titleKo: `Hosts 파일에 비정상적으로 많은 사용자 정의 항목(${hostsLines}줄)이 등록됨`,
          titleEn: `Hosts file contains ${hostsLines} non-default mapping entries`,
          evidenceKo: `C:\\Windows\\System32\\drivers\\etc\\hosts 유효 라인 ${hostsLines}개`,
          evidenceEn: `${hostsLines} active host overrides in System32\\drivers\\etc\\hosts`,
          impactKo: '특정 업데이트 서버나 웹사이트 접속이 차단·우회되고 있을 가능성이 있습니다.',
          impactEn: 'Excessive host overrides can block updates or redirect sites.',
          recommendedFixKey: 'resetHosts',
          needsReboot: false,
          safeToBatch: false,
          estimatedSec: 3
        });
      }

      // 7. Network Adapter / NDIS Error Burst
      const netErrs = Number(data.netErrCount || 0);
      const netExcludedCount = Number(data.netExcludedCount || 0);
      checks.push({
        id: 'chk_net_adapter_err',
        labelKo: '네트워크 어댑터 · NDIS 드라이버 오류 (심층)',
        labelEn: 'Network Adapter & NDIS Driver Errors (Deep)',
        measuredKo:
          netErrs > 0
            ? `${netErrs}건 (${data.netErrName || 'NDIS'})`
            : netExcludedCount > 0
            ? `신규 0건 (이전 이력 ${netExcludedCount}건 제외)`
            : '0건 (안정)',
        measuredEn:
          netErrs > 0
            ? `${netErrs} error(s) (${data.netErrName || 'NDIS'})`
            : netExcludedCount > 0
            ? `0 new (${netExcludedCount} pre-fix excluded)`
            : '0 errors',
        status: netErrs >= 6 ? 'warning' : 'passed',
        deepOnly: true,
        historicalExcludedCount: netExcludedCount > 0 ? netExcludedCount : undefined
      });
      if (netErrs >= 6) {
        diagnosticEvents.push({
          id: 'evt-drv-net-ndis',
          kind: 'driver_fault',
          code: 'NDIS/NIC Reset',
          source: String(data.netErrName || 'NDIS / Network Adapter'),
          timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
          occurrenceCount: netErrs,
          detailKo: `최근 48시간 내 네트워크 어댑터·NDIS 오류/경고 ${netErrs}건 감지`,
          detailEn: `${netErrs} NDIS/NIC warning or error events in last 48h`,
          recommendedFixKey: 'restartNetAdapters',
          severity: 'warning'
        });
        issues.push({
          id: 'net_adapter_driver_errors',
          domain: 'network_dns',
          severity: 'warning',
          titleKo: `네트워크 어댑터·드라이버(NDIS/Wi-Fi) 반복 오류 ${netErrs}건 감지`,
          titleEn: `${netErrs} recurring network adapter/NDIS driver warnings detected`,
          evidenceKo: `최근 48시간 NDIS/Tcpip/WLAN 이벤트 ${netErrs}건 · 최다: ${data.netErrName}`,
          evidenceEn: `${netErrs} NDIS/Tcpip/WLAN events in 48h · Top: ${data.netErrName}`,
          impactKo: '간헐적 Wi-Fi 끊김, 속도 저하 또는 게임/화상회의 패킷 손실 원인이 될 수 있습니다.',
          impactEn: 'Can cause intermittent Wi-Fi drops, packet loss, and link resets.',
          recommendedFixKey: 'restartNetAdapters',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }

      // 8. Network Profiles Conflict
      const profCnt = Number(data.netProfileCount || 0);
      const profConflict = profCnt >= 15 || Boolean(data.publicProfileOnEthernet);
      checks.push({
        id: 'chk_net_profile',
        labelKo: '네트워크 프로필(Public/Private) 충돌 및 누적 (심층)',
        labelEn: 'Network Profile Category & Bloat (Deep)',
        measuredKo: data.publicProfileOnEthernet
          ? `유선 이더넷이 공용(Public)으로 제한됨 · 저장 프로필 ${profCnt}개`
          : `정상 · 저장 프로필 ${profCnt}개`,
        measuredEn: data.publicProfileOnEthernet
          ? `Ethernet restricted to Public · ${profCnt} profiles`
          : `Clean · ${profCnt} saved profiles`,
        status: profConflict ? 'warning' : 'passed',
        deepOnly: true
      });
      if (profConflict) {
        issues.push({
          id: 'net_profile_conflict',
          domain: 'network_dns',
          severity: 'info',
          titleKo: data.publicProfileOnEthernet
            ? '유선 네트워크가 공용(Public) 프로필로 묶여 공유·프린터 연결이 차단될 수 있습니다'
            : `오래된 네트워크 프로필(${profCnt}개)이 누적되어 어댑터 인식 지연을 유발할 수 있습니다`,
          titleEn: data.publicProfileOnEthernet
            ? 'Wired Ethernet classified as Public profile, blocking local sharing'
            : `Accumulated network profiles (${profCnt}) may slow NLA identification`,
          evidenceKo: `NetworkList\\Profiles ${profCnt}개${data.publicProfileOnEthernet ? ' · 유선 LAN Public 카테고리 감지' : ''}`,
          evidenceEn: `${profCnt} stored NetworkList profiles`,
          impactKo: '파일/프린터 공유 차단이나 "식별되지 않은 네트워크" 지연을 유발합니다.',
          impactEn: 'Can block local file sharing and delay network identification.',
          recommendedFixKey: 'resetNetworkProfiles',
          needsReboot: doesFixRequireReboot('resetNetworkProfiles'),
          safeToBatch: true,
          estimatedSec: 4
        });
      }

      // 9. Active DNS Servers & TCP Receive Window Auto-Tuning
      const dnsList = String(data.activeDnsServers || '');
      const autoTune = String(data.tcpAutoTuning || 'normal');
      const autoTuneDisabled = autoTune.includes('disabled') || autoTune.includes('사용 안 함');
      checks.push({
        id: 'chk_dns_servers_and_tcp',
        labelKo: '활성 DNS 서버 · TCP 자동 튜닝 수준 (심층)',
        labelEn: 'Active DNS Servers & TCP Auto-Tuning (Deep)',
        measuredKo: `${dnsList || '자동(DHCP)'} · TCP ${autoTune}`,
        measuredEn: `${dnsList || 'DHCP Auto'} · TCP ${autoTune}`,
        status: autoTuneDisabled ? 'warning' : 'passed',
        deepOnly: true
      });
      if (autoTuneDisabled) {
        issues.push({
          id: 'net_tcp_autotuning_off',
          domain: 'network_dns',
          severity: 'info',
          titleKo: 'TCP 수신 창 자동 튜닝(Auto-Tuning)이 비활성화되어 다운로드 속도가 저하될 수 있습니다',
          titleEn: 'TCP Receive Window Auto-Tuning is disabled',
          evidenceKo: `netsh int tcp show global -> ${autoTune} (권장: normal)`,
          evidenceEn: `TCP Auto-Tuning Level: ${autoTune} (expected: normal)`,
          impactKo: '기가비트 인터넷 환경이나 대용량 업데이트 다운로드 시 전송 속도가 크게 제한될 수 있습니다.',
          impactEn: 'Limits throughput on broadband downloads and Windows Update.',
          recommendedFixKey: 'fixAutoTuning',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 3
        });
      }
    }
  } else {
    checks.push({
      id: 'chk_live_probe_status',
      labelKo: '네트워크 · DNS 진단 프로브',
      labelEn: 'Network & DNS Probe',
      measuredKo: res.error || '진단 프로브 응답 파싱 실패 (PowerShell 실행 확인 필요)',
      measuredEn: res.error || 'Diagnostic probe failed (check PowerShell availability)',
      status: 'warning'
    });
  }

  return {
    domain: 'network_dns',
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    diagnosticEvents,
    durationMs: Date.now() - startedAt
  };
};

// 3. BSOD, Kernel & Drivers
const scanBsodAndDriversLive = async (depth: ScanDepth): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const cutoff = getEffectiveDomainEventCutoff('bsod_driver');
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    ${psDateFilterPrelude('$bsodCutoff', cutoff.bsodCutoffIso)}
    ${psDateFilterPrelude('$sysEvtCutoff', cutoff.runtimeEventCutoffIso)}
    $pnpRawAll = @(Get-CimInstance Win32_PnPEntity -Filter "ConfigManagerErrorCode != 0" | Select-Object -First 25 Name, ConfigManagerErrorCode, Present, PNPClass, DeviceID, Manufacturer)
    $pnpDetails = @()
    foreach ($pe in $pnpRawAll) {
      $pnpDetails += @{
        name = if ($pe.Name) { [string]$pe.Name } else { "Unknown Device" }
        errorCode = [int]$pe.ConfigManagerErrorCode
        present = if ($null -eq $pe.Present) { $true } else { [bool]$pe.Present }
        pnpClass = if ($pe.PNPClass) { [string]$pe.PNPClass } else { "" }
        deviceId = if ($pe.DeviceID) { [string]$pe.DeviceID } else { "" }
        manufacturer = if ($pe.Manufacturer) { [string]$pe.Manufacturer } else { "" }
      }
    }
    $pnpErrors = $pnpDetails.Count
    $pnpNames = ($pnpDetails | Select-Object -First 3 | ForEach-Object { "$($_.name) (Code $($_.errorCode))" }) -join ", "
    $dumpMb = 0
    $dumpCount = 0
    if (Test-Path "$env:WINDIR\\Minidump") {
      $dmps = @(Get-ChildItem "$env:WINDIR\\Minidump" -Recurse -File)
      $dumpCount = $dmps.Count
      $dumpMb += [math]::Round((($dmps | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
    }
    if (Test-Path "$env:WINDIR\\MEMORY.DMP") {
      $dumpCount += 1
      $dumpMb += [math]::Round(((Get-Item "$env:WINDIR\\MEMORY.DMP").Length) / 1MB, 1)
    }

    $bsodWindowDays = if ("${depth}" -eq "deep") { 30 } else { 14 }
    $sinceBsod = (Get-Date).AddDays(-$bsodWindowDays)
    $bsodRecords = New-Object System.Collections.ArrayList
    $bsodExcludedCount = 0

    $bugEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='System'; Id=1001; StartTime=$sinceBsod } -MaxEvents 20 | Where-Object { $_.ProviderName -match "BugCheck|WER-SystemErrorReporting" })
    if ($bsodCutoff -ne $null) {
      $bsodExcludedCount += @($bugEvtsAll | Where-Object { $_.TimeCreated -le $bsodCutoff }).Count
      $bugEvts = @($bugEvtsAll | Where-Object { $_.TimeCreated -gt $bsodCutoff })
    } else {
      $bugEvts = $bugEvtsAll
    }
    foreach ($evt in $bugEvts) {
      $msg = [string]$evt.Message
      $normCode = ''
      $params = ''
      $dumpPath = ''
      if ($msg -match '(0x[0-9a-fA-F]{1,8})\\s*\\(([^)]*)\\)') {
        $normCode = '0x' + $Matches[1].Substring(2).ToUpper().PadLeft(8, '0')
        $params = $Matches[2].Trim()
      } elseif ($msg -match '(0x[0-9a-fA-F]{1,8})') {
        $normCode = '0x' + $Matches[1].Substring(2).ToUpper().PadLeft(8, '0')
      } else {
        try {
          $x = [xml]$evt.ToXml()
          $p1 = ($x.Event.EventData.Data | Select-Object -First 1).'#text'
          if ($p1 -match '0x([0-9a-fA-F]{1,8})') {
            $normCode = '0x' + $Matches[1].ToUpper().PadLeft(8, '0')
          }
        } catch {}
      }
      if ($normCode -and $normCode -ne '0x00000000') {
        if ($msg -match '([A-Za-z]:\\\\[^\\r\\n]+?\\.dmp)') { $dumpPath = $Matches[1].Trim() }
        [void]$bsodRecords.Add(@{
          code = $normCode
          timestamp = $evt.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
          source = 'BugCheck 1001'
          parameters = $params
          dumpFile = $dumpPath
        })
      }
    }

    $kpEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='System'; ProviderName='Microsoft-Windows-Kernel-Power'; Id=41; StartTime=$sinceBsod } -MaxEvents 20)
    if ($bsodCutoff -ne $null) {
      $bsodExcludedCount += @($kpEvtsAll | Where-Object { $_.TimeCreated -le $bsodCutoff }).Count
      $kpEvts = @($kpEvtsAll | Where-Object { $_.TimeCreated -gt $bsodCutoff })
    } else {
      $kpEvts = $kpEvtsAll
    }
    foreach ($evt in $kpEvts) {
      try {
        $xml = [xml]$evt.ToXml()
        $dataNodes = $xml.Event.EventData.Data
        $bcNode = $dataNodes | Where-Object { $_.Name -eq 'BugcheckCode' } | Select-Object -First 1
        if ($bcNode -and [int64]$bcNode.'#text' -ne 0) {
          $bcInt = [uint32]([int64]$bcNode.'#text')
          $normCode = ('0x{0:X8}' -f $bcInt)
          $p1 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter1' } | Select-Object -First 1).'#text'
          $p2 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter2' } | Select-Object -First 1).'#text'
          $p3 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter3' } | Select-Object -First 1).'#text'
          $p4 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter4' } | Select-Object -First 1).'#text'
          $params = (@($p1, $p2, $p3, $p4) | Where-Object { $_ }) -join ', '
          $ts = $evt.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
          $already = $bsodRecords | Where-Object { $_.code -eq $normCode -and $_.timestamp.Length -ge 13 -and $ts.Length -ge 13 -and $_.timestamp.Substring(0, 13) -eq $ts.Substring(0, 13) }
          if (-not $already) {
            [void]$bsodRecords.Add(@{
              code = $normCode
              timestamp = $ts
              source = 'Kernel-Power 41'
              parameters = $params
              dumpFile = ''
            })
          }
        }
      } catch {}
    }

    $minidumpFiles = @()
    $preFixDumpCount = 0
    if (Test-Path "$env:WINDIR\\Minidump") {
      $recentDumps = @(Get-ChildItem "$env:WINDIR\\Minidump\\*.dmp" -File | Where-Object { $_.LastWriteTime -ge $sinceBsod })
      if ($bsodCutoff -ne $null) {
        $preFixDumpCount = @($recentDumps | Where-Object { $_.LastWriteTime -le $bsodCutoff }).Count
        $recentDumps = @($recentDumps | Where-Object { $_.LastWriteTime -gt $bsodCutoff })
      }
      $recentDumpsSorted = @($recentDumps | Sort-Object LastWriteTime -Descending | Select-Object -First 6)
      foreach ($df in $recentDumpsSorted) {
        $minidumpFiles += @{ name = $df.Name; path = $df.FullName; timestamp = $df.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss') }
        try {
          $fs = [System.IO.File]::OpenRead($df.FullName)
          try {
            $buf = New-Object byte[] 96
            $readLen = $fs.Read($buf, 0, 96)
            if ($readLen -ge 64) {
              $sig = [System.Text.Encoding]::ASCII.GetString($buf, 0, 8)
              if ($sig -eq 'PAGEDU64' -or $sig -eq 'PAGEDUMP') {
                $bcVal = [BitConverter]::ToUInt32($buf, 0x38)
                if ($bcVal -ne 0) {
                  $normCode = ('0x{0:X8}' -f $bcVal)
                  $dmpParams = ''
                  if ($sig -eq 'PAGEDU64' -and $readLen -ge 96) {
                    $dp1 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x40))
                    $dp2 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x48))
                    $dp3 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x50))
                    $dp4 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x58))
                    $dmpParams = "$dp1, $dp2, $dp3, $dp4"
                  } elseif ($sig -eq 'PAGEDUMP' -and $readLen -ge 76) {
                    $dp1 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x3C))
                    $dp2 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x40))
                    $dp3 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x44))
                    $dp4 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x48))
                    $dmpParams = "$dp1, $dp2, $dp3, $dp4"
                  }
                  $dts = $df.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
                  $alreadyDmp = $bsodRecords | Where-Object { $_.code -eq $normCode -and $_.timestamp.Length -ge 13 -and $dts.Length -ge 13 -and $_.timestamp.Substring(0, 13) -eq $dts.Substring(0, 13) }
                  if (-not $alreadyDmp) {
                    [void]$bsodRecords.Add(@{
                      code = $normCode
                      timestamp = $dts
                      source = 'Minidump (.dmp Header)'
                      parameters = $dmpParams
                      dumpFile = $df.FullName
                    })
                  }
                }
              }
            }
          } finally {
            $fs.Close()
          }
        } catch {}
      }
    }

    $crashCtrl = Get-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\CrashControl"
    $crashDumpEnabled = if ($null -ne $crashCtrl.CrashDumpEnabled) { [int]$crashCtrl.CrashDumpEnabled } else { 3 }
    $crashLogEvent = if ($null -ne $crashCtrl.LogEvent) { [int]$crashCtrl.LogEvent } else { 1 }

    $sinceLke = (Get-Date).AddDays(-14)
    $lkeEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='System'; Id=1001; StartTime=$sinceLke } -MaxEvents 25 | Where-Object { $_.Message -match "LiveKernelEvent|LKD|141|117|144|193" })
    $lkeExcludedCount = 0
    if ($bsodCutoff -ne $null) {
      $lkeExcludedCount = @($lkeEvtsAll | Where-Object { $_.TimeCreated -le $bsodCutoff }).Count
      $lkeEvts = @($lkeEvtsAll | Where-Object { $_.TimeCreated -gt $bsodCutoff })
    } else {
      $lkeEvts = $lkeEvtsAll
    }
    $lkeRecords = New-Object System.Collections.ArrayList
    foreach ($le in $lkeEvts) {
      $lMsg = [string]$le.Message
      if ($lMsg -match '(?:LiveKernelEvent|P1:?)\\s*(141|117|144|193|1a8|1b8)') {
        [void]$lkeRecords.Add(@{
          code = "LiveKernelEvent $($Matches[1].ToUpper())"
          timestamp = $le.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
          detail = ($lMsg -split "[\\r\\n]+" | Select-Object -First 1).Trim()
        })
      }
    }

    $eventErrCount = 0
    $sysEvtExcludedCount = 0
    $eventTopSource = ""
    $bsodCount = 0
    $kp7dExcludedCount = 0
    $wheaCount = 0
    $wheaExcludedCount = 0
    $wheaLatestCode = ""
    $wheaLatestTs = ""
    $testSigningOn = $false
    $lkdCount = 0
    $lkdMb = 0
    $setupApiFailCount = 0
    $setupApiSample = ""
    $pageFileMb = 0
    $unsignedDrivers = 0
    if ("${depth}" -eq "deep") {
      if (Test-Path "$env:WINDIR\\LiveKernelReports") {
        $lkdFiles = @(Get-ChildItem "$env:WINDIR\\LiveKernelReports" -Filter "*.dmp" -Recurse -File)
        $lkdCount = $lkdFiles.Count
        if ($lkdCount -gt 0) { $lkdMb = [math]::Round((($lkdFiles | Measure-Object -Property Length -Sum).Sum) / 1MB, 1) }
      }
      $since = (Get-Date).AddHours(-24)
      $evtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='System'; Level=1,2; StartTime=$since } -MaxEvents 45)
      if ($sysEvtCutoff -ne $null) {
        $sysEvtExcludedCount = @($evtsAll | Where-Object { $_.TimeCreated -le $sysEvtCutoff }).Count
        $evts = @($evtsAll | Where-Object { $_.TimeCreated -gt $sysEvtCutoff })
      } else {
        $evts = $evtsAll
      }
      $eventErrCount = $evts.Count
      if ($eventErrCount -gt 0) {
        $top = $evts | Group-Object ProviderName | Sort-Object Count -Descending | Select-Object -First 1
        $eventTopSource = "$($top.Name) ($($top.Count))"
      }
      $since7d = (Get-Date).AddDays(-7)
      $bsodEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='System'; Id=41,1001; StartTime=$since7d } -MaxEvents 25 | Where-Object { $_.ProviderName -match "Kernel-Power|BugCheck" })
      if ($bsodCutoff -ne $null) {
        $kp7dExcludedCount = @($bsodEvtsAll | Where-Object { $_.TimeCreated -le $bsodCutoff }).Count
        $bsodEvts = @($bsodEvtsAll | Where-Object { $_.TimeCreated -gt $bsodCutoff })
      } else {
        $bsodEvts = $bsodEvtsAll
      }
      $bsodCount = $bsodEvts.Count

      $wheaAll = @(Get-WinEvent -FilterHashtable @{ LogName='System'; ProviderName='Microsoft-Windows-WHEA-Logger'; Id=17,18,19,20,47; StartTime=$sinceLke } -MaxEvents 20)
      if ($bsodCutoff -ne $null) {
        $wheaExcludedCount = @($wheaAll | Where-Object { $_.TimeCreated -le $bsodCutoff }).Count
        $wheaEvts = @($wheaAll | Where-Object { $_.TimeCreated -gt $bsodCutoff })
      } else {
        $wheaEvts = $wheaAll
      }
      $wheaCount = $wheaEvts.Count
      if ($wheaCount -gt 0) {
        $wheaLatestCode = "WHEA Event $($wheaEvts[0].Id)"
        $wheaLatestTs = $wheaEvts[0].TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
      }

      $bcdOut = (bcdedit /enum "{current}" | Out-String)
      $testSigningOn = ($bcdOut -match "testsigning\\s+Yes")

      $setupApiPath = "$env:WINDIR\\INF\\setupapi.dev.log"
      if (Test-Path $setupApiPath) {
        $saErrs = @(Get-Content $setupApiPath -Tail 260 -ErrorAction SilentlyContinue | Where-Object { $_ -match "!!!\\s+Error|Exit status: FAILURE" })
        $setupApiFailCount = $saErrs.Count
        if ($setupApiFailCount -gt 0) {
          $saLast = [string]$saErrs[-1]
          $setupApiSample = if ($saLast.Length -gt 85) { $saLast.Substring(0, 85) + '...' } else { $saLast }
        }
      }
      try {
        $pf = @(Get-CimInstance Win32_PageFileUsage)
        if ($pf.Count -gt 0) {
          $pageFileMb = [int](($pf | Measure-Object -Property AllocatedBaseSize -Sum).Sum)
        }
      } catch {}
      try {
        $unsignedDrivers = @(Get-CimInstance Win32_PnPSignedDriver -Filter "IsSigned = false and DeviceName != null" | Select-Object -First 20).Count
      } catch {}
      $minifilterCount = 0
      $gpuStatusBad = ""
      try {
        $fltLines = @((fltMC.exe 2>&1 | Out-String) -split "[\\r\\n]+" | Where-Object { $_ -match "\\s+\\d+\\s+\\d+\\.\\d+\\s+" })
        $minifilterCount = $fltLines.Count
      } catch {}
      try {
        $badGpus = @(Get-CimInstance Win32_VideoController | Where-Object { $_.Status -and $_.Status -ne "OK" })
        if ($badGpus.Count -gt 0) {
          $gpuStatusBad = "$($badGpus[0].Name) ($($badGpus[0].Status))"
        }
      } catch {}
    }

    @{
      pnpErrors = $pnpErrors
      pnpNames = $pnpNames
      pnpDetails = @($pnpDetails)
      dumpMb = $dumpMb
      dumpCount = $dumpCount
      lkdCount = $lkdCount
      lkdMb = $lkdMb
      crashDumpEnabled = $crashDumpEnabled
      crashLogEvent = $crashLogEvent
      bsodRecords = @($bsodRecords.ToArray())
      bsodExcludedCount = ($bsodExcludedCount + $preFixDumpCount)
      minidumpFiles = $minidumpFiles
      lkeRecords = @($lkeRecords.ToArray())
      lkeExcludedCount = $lkeExcludedCount
      eventErrCount = $eventErrCount
      sysEvtExcludedCount = $sysEvtExcludedCount
      eventTopSource = $eventTopSource
      bsodCount = $bsodCount
      kp7dExcludedCount = $kp7dExcludedCount
      wheaCount = $wheaCount
      wheaExcludedCount = $wheaExcludedCount
      wheaLatestCode = $wheaLatestCode
      wheaLatestTs = $wheaLatestTs
      testSigningOn = $testSigningOn
      setupApiFailCount = $setupApiFailCount
      setupApiSample = $setupApiSample
      pageFileMb = $pageFileMb
      unsignedDrivers = $unsignedDrivers
      minifilterCount = $minifilterCount
      gpuStatusBad = $gpuStatusBad
    } | ConvertTo-Json -Depth 4 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:BsodAndDrivers');
  const data = extractJson(res.output);
  const issues: ScanIssue[] = [];
  const checks: ScanCheckDetail[] = [];
  const bsodEvents: BsodEventRecord[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];
  const envSuppressedNotes: EnvironmentSuppressedNote[] = [];

  if (data) {
    // 1. BSOD Stop Codes
    const rawBsodList = Array.isArray(data.bsodRecords)
      ? data.bsodRecords
      : data.bsodRecords
      ? [data.bsodRecords]
      : [];
    const rawMinidumps = Array.isArray(data.minidumpFiles)
      ? data.minidumpFiles
      : data.minidumpFiles
      ? [data.minidumpFiles]
      : [];

    for (const rec of rawBsodList) {
      if (!rec || !rec.code) continue;
      const code = normalizeBugCheckCode(rec.code);
      const catalog = resolveBsodCatalogEntry(code);
      bsodEvents.push({
        code,
        symbol: catalog.symbol,
        timestamp: String(rec.timestamp || ''),
        source: String(rec.source || 'BugCheck 1001'),
        parameters: rec.parameters ? String(rec.parameters) : undefined,
        dumpFile: rec.dumpFile ? String(rec.dumpFile) : undefined,
        causeKo: catalog.causeKo,
        causeEn: catalog.causeEn,
        actionKo: catalog.actionKo,
        actionEn: catalog.actionEn,
        recommendedFixKey: catalog.recommendedFixKey,
        severity: catalog.severity
      });
    }

    const groupedBsod = new Map<string, BsodEventRecord[]>();
    for (const ev of bsodEvents) {
      const list = groupedBsod.get(ev.code) || [];
      list.push(ev);
      groupedBsod.set(ev.code, list);
    }

    const latestBsod = bsodEvents[0];
    const bsodExcludedCount = Number(data.bsodExcludedCount || 0);
    checks.push({
      id: 'chk_bsod_stop_codes',
      labelKo: 'BSOD 블루스크린 스톱 코드 분석 (BugCheck)',
      labelEn: 'BSOD BugCheck Stop Code Inspection',
      measuredKo:
        bsodEvents.length > 0
          ? `${latestBsod.code} (${latestBsod.symbol})${bsodEvents.length > 1 ? ` 외 ${bsodEvents.length - 1}건` : ''}`
          : rawMinidumps.length > 0
          ? `이벤트 없음 · 덤프 ${rawMinidumps.length}건`
          : bsodExcludedCount > 0
          ? `신규 0건 (이전 이력 ${bsodExcludedCount}건 제외)`
          : '감지된 코드 없음 (정상)',
      measuredEn:
        bsodEvents.length > 0
          ? `${latestBsod.code} (${latestBsod.symbol})${bsodEvents.length > 1 ? ` +${bsodEvents.length - 1}` : ''}`
          : rawMinidumps.length > 0
          ? `0 logs · ${rawMinidumps.length} dump(s)`
          : bsodExcludedCount > 0
          ? `0 new (${bsodExcludedCount} pre-fix excluded)`
          : 'No stop codes (Clean)',
      status: bsodEvents.length > 0 ? 'failed' : rawMinidumps.length > 0 ? 'warning' : 'passed',
      historicalExcludedCount: bsodExcludedCount > 0 ? bsodExcludedCount : undefined
    });

    groupedBsod.forEach((events, code) => {
      const first = events[0];
      issues.push({
        id: `bsod_code_${code.toLowerCase()}`,
        domain: 'bsod_driver',
        severity: first.severity,
        titleKo: `블루스크린(BSOD) 코드 감지: ${code} (${first.symbol})${events.length > 1 ? ` · ${events.length}회` : ''}`,
        titleEn: `BSOD Stop Code detected: ${code} (${first.symbol})${events.length > 1 ? ` (${events.length}x)` : ''}`,
        evidenceKo: `${first.source} (${first.timestamp})${first.parameters ? ` · 인수: ${first.parameters}` : ''}${first.dumpFile ? ` · 덤프: ${first.dumpFile}` : ''}`,
        evidenceEn: `${first.source} (${first.timestamp})${first.parameters ? ` · Params: ${first.parameters}` : ''}${first.dumpFile ? ` · Dump: ${first.dumpFile}` : ''}`,
        impactKo: `${first.causeKo}. ${first.actionKo}`,
        impactEn: `${first.causeEn}. ${first.actionEn}`,
        recommendedFixKey: first.recommendedFixKey,
        needsReboot: doesFixRequireReboot(first.recommendedFixKey),
        safeToBatch: first.recommendedFixKey !== 'dism' && first.recommendedFixKey !== 'clearPagefileOnShutdown',
        estimatedSec: first.recommendedFixKey === 'sfc' ? 45 : first.recommendedFixKey === 'dism' ? 90 : 6
      });
    });

    // 2. LiveKernelEvent (141/117/144)
    const rawLkeList = Array.isArray(data.lkeRecords)
      ? data.lkeRecords
      : data.lkeRecords
      ? [data.lkeRecords]
      : [];
    const lkeExcludedCount = Number(data.lkeExcludedCount || 0);
    checks.push({
      id: 'chk_driver_lke',
      labelKo: '커널 드라이버 라이브 오류 (LiveKernelEvent 141/117/144)',
      labelEn: 'Kernel Driver LiveKernelEvent (141/117/144)',
      measuredKo:
        rawLkeList.length > 0
          ? `${rawLkeList[0].code} (${rawLkeList.length}건)`
          : lkeExcludedCount > 0
          ? `신규 0건 (이전 이력 ${lkeExcludedCount}건 제외)`
          : '감지된 오류 없음',
      measuredEn:
        rawLkeList.length > 0
          ? `${rawLkeList[0].code} (${rawLkeList.length} event(s))`
          : lkeExcludedCount > 0
          ? `0 new (${lkeExcludedCount} pre-fix excluded)`
          : 'No LiveKernelEvent faults',
      status: rawLkeList.length > 0 ? 'warning' : 'passed',
      historicalExcludedCount: lkeExcludedCount > 0 ? lkeExcludedCount : undefined
    });
    if (rawLkeList.length > 0) {
      const firstLke = rawLkeList[0];
      const isDisplayTdr = String(firstLke.code).includes('141') || String(firstLke.code).includes('117');
      const lkeFixKey = isDisplayTdr ? 'clearDirectXCache' : 'driverUpdate';
      diagnosticEvents.push({
        id: 'evt-drv-lke',
        kind: 'driver_fault',
        code: String(firstLke.code || 'LiveKernelEvent'),
        source: isDisplayTdr ? 'Display / GPU Driver (TDR)' : 'USB / Kernel Driver',
        timestamp: String(firstLke.timestamp || ''),
        occurrenceCount: rawLkeList.length,
        detailKo: `하드웨어 커널 타임아웃(${firstLke.code}) ${rawLkeList.length}건 감지`,
        detailEn: `${rawLkeList.length} hardware LiveKernelEvent (${firstLke.code}) fault(s)`,
        recommendedFixKey: lkeFixKey,
        severity: rawLkeList.length >= 2 ? 'critical' : 'warning'
      });
      issues.push({
        id: 'int_driver_lke',
        domain: 'bsod_driver',
        severity: rawLkeList.length >= 2 ? 'critical' : 'warning',
        titleKo: `드라이버 커널 응답 지연 오류(${firstLke.code} · ${rawLkeList.length}건) 감지`,
        titleEn: `Hardware driver timeout (${firstLke.code}, ${rawLkeList.length}x) detected`,
        evidenceKo: `최근 14일 ${firstLke.code} 기록 ${rawLkeList.length}회 (${firstLke.timestamp || ''})`,
        evidenceEn: `${rawLkeList.length} ${firstLke.code} record(s) in last 14 days`,
        impactKo: isDisplayTdr
          ? '화면 깜빡임·블랙스크린·게임 중 프리징을 유발하므로 GPU 셰이더 캐시 및 드라이버 정비가 필요합니다.'
          : 'USB/스토리지/장치 드라이버 응답 지연으로 간헐적 끊김이 발생하므로 드라이버 점검을 권장합니다.',
        impactEn: isDisplayTdr
          ? 'Causes brief black screens and GPU hangs; clear DirectX cache and update GPU driver.'
          : 'Causes peripheral/storage stutters; run device driver update check.',
        recommendedFixKey: lkeFixKey,
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }

    // 3. PnP Hardware Errors (Environment-aware: separates transient USB / disabled devices from persistent hardware faults)
    const rawPnpDetails: PnpFaultDeviceInput[] = Array.isArray(data.pnpDetails)
      ? data.pnpDetails.map((d: any) => ({
          name: String(d?.name || 'Unknown Device'),
          errorCode: Number(d?.errorCode || 0),
          present: d?.present !== false,
          pnpClass: d?.pnpClass ? String(d.pnpClass) : undefined,
          deviceId: d?.deviceId ? String(d.deviceId) : undefined,
          manufacturer: d?.manufacturer ? String(d.manufacturer) : undefined
        }))
      : [];
    const pnpClassSummary =
      rawPnpDetails.length > 0
        ? classifyPnpFaultDevices(rawPnpDetails)
        : classifyPnpFaultDevices(
            Number(data.pnpErrors || 0) > 0
              ? [
                  {
                    name: String(data.pnpNames || `PnP Device`),
                    errorCode: 28,
                    present: true
                  }
                ]
              : []
          );

    if (pnpClassSummary.transientOrDisabled.length > 0) {
      const sampleNames = pnpClassSummary.transientOrDisabled
        .slice(0, 3)
        .map((d) => `${d.name} (${d.reasonKo})`)
        .join(', ');
      envSuppressedNotes.push({
        id: 'env-note-transient-pnp',
        domain: 'bsod_driver',
        category: 'transient_usb',
        titleKo: `임시 USB·사용중지 장치 ${pnpClassSummary.transientOrDisabled.length}건 환경 필터링 완료`,
        titleEn: `Filtered ${pnpClassSummary.transientOrDisabled.length} transient USB / disabled PnP node(s)`,
        detailKo: `분리된 임시 USB 장치, 안전 제거 대기 또는 사용자가 직접 사용 안 함(Code 22) 설정한 항목(${sampleNames})을 시스템 드라이버 결함에서 제외했습니다.`,
        detailEn: `Excluded transient unplugged USB or disabled devices (${sampleNames}) from persistent hardware error alerts.`
      });
    }

    checks.push({
      id: 'chk_pnp_errors',
      labelKo: '장치 관리자 PnP 드라이버 오류',
      labelEn: 'PnP Device Driver Errors',
      measuredKo: pnpClassSummary.summaryKo,
      measuredEn: pnpClassSummary.summaryEn,
      status: pnpClassSummary.hasPersistentHardwareFault ? 'warning' : 'passed'
    });
    if (pnpClassSummary.hasPersistentHardwareFault) {
      const persistentCount = pnpClassSummary.persistentErrors.length;
      const persistentNames = pnpClassSummary.persistentErrors
        .slice(0, 3)
        .map((d) => `${d.name} (Code ${d.errorCode})`)
        .join(', ');
      diagnosticEvents.push({
        id: 'evt-drv-pnp-code',
        kind: 'driver_fault',
        code: 'PnP ConfigError',
        source: persistentNames || `PnP Device (${persistentCount})`,
        timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
        occurrenceCount: persistentCount,
        detailKo: `시스템 하드웨어 드라이버 오류: ${persistentNames}`,
        detailEn: `Persistent PnP error devices: ${persistentNames}`,
        recommendedFixKey: 'fixPnP',
        severity: 'warning'
      });
      issues.push({
        id: 'int_pnp_errors',
        domain: 'bsod_driver',
        severity: 'warning',
        titleKo: `장치 관리자 핵심 드라이버 오류(${persistentCount}개 장치)가 발견되었습니다`,
        titleEn: `Persistent hardware driver error flags on ${persistentCount} PnP device(s)`,
        evidenceKo: `감지 장치: ${persistentNames}${
          pnpClassSummary.transientOrDisabled.length > 0
            ? ` (임시 USB/사용중지 ${pnpClassSummary.transientOrDisabled.length}건 제외)`
            : ''
        }`,
        evidenceEn: `Devices: ${persistentNames}`,
        impactKo: '내장 그래픽·네트워크·저장소 등 핵심 장치가 정상 초기화되지 않아 성능 저하 또는 충돌이 발생할 수 있습니다.',
        impactEn: 'Core hardware peripherals may malfunction or fail to initialize.',
        recommendedFixKey: 'fixPnP',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }

    // 4. Crash Dumps
    const dumpMb = Number(data.dumpMb || 0);
    const dumpCount = Number(data.dumpCount || 0);
    checks.push({
      id: 'chk_crash_dumps',
      labelKo: 'BSOD 크래시 메모리 덤프',
      labelEn: 'BSOD Crash Dumps',
      measuredKo: dumpMb > 0 ? `${dumpMb} MB (${dumpCount}개)` : '없음 (0 MB)',
      measuredEn: dumpMb > 0 ? `${dumpMb} MB (${dumpCount} file(s))` : 'Clean (0 MB)',
      status: dumpMb > 0 ? 'warning' : 'passed'
    });
    if (dumpMb > 0) {
      issues.push({
        id: 'perf_crash_dumps',
        domain: 'bsod_driver',
        severity: 'info',
        titleKo: `이전 시스템 충돌(BSOD) 크래시 덤프 파일(${dumpMb} MB · ${dumpCount}건)이 남아 있습니다`,
        titleEn: `System crash dump logs found (${dumpMb} MB · ${dumpCount} file(s))`,
        evidenceKo: `Minidump / MEMORY.DMP 합계 용량: ${dumpMb} MB (${dumpCount}개 파일)`,
        evidenceEn: `Minidump / MEMORY.DMP size: ${dumpMb} MB (${dumpCount} files)`,
        impactKo: '대용량 덤프 파일이 SSD 공간을 차지하며 디스크 정리 효율을 떨어뜨립니다.',
        impactEn: 'Crash dump archives consume significant SSD capacity.',
        recommendedFixKey: 'clearCrashDumps',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 4b. CrashControl Dump Recording Configuration
    const dumpEnabledVal = Number(data.crashDumpEnabled ?? 3);
    const logEventVal = Number(data.crashLogEvent ?? 1);
    const dumpConfigDisabled = dumpEnabledVal === 0 || logEventVal === 0;
    const dumpModeLabelKo =
      dumpEnabledVal === 0
        ? '기록 비활성화(0)'
        : dumpEnabledVal === 3
        ? '소형 메모리 덤프(3)'
        : dumpEnabledVal === 7
        ? '자동 메모리 덤프(7)'
        : `활성(${dumpEnabledVal})`;
    const dumpModeLabelEn =
      dumpEnabledVal === 0
        ? 'Disabled (0)'
        : dumpEnabledVal === 3
        ? 'Small Minidump (3)'
        : dumpEnabledVal === 7
        ? 'Automatic Dump (7)'
        : `Enabled (${dumpEnabledVal})`;
    checks.push({
      id: 'chk_bsod_dump_config',
      labelKo: '블루스크린(BSOD) 코드·미니덤프 자동 기록 설정',
      labelEn: 'BSOD Stop Code & Minidump Recording Config',
      measuredKo: dumpConfigDisabled
        ? `${dumpModeLabelKo} · 이벤트기록=${logEventVal}`
        : `${dumpModeLabelKo} · 정상`,
      measuredEn: dumpConfigDisabled
        ? `${dumpModeLabelEn} · LogEvent=${logEventVal}`
        : `${dumpModeLabelEn} · Active`,
      status: dumpConfigDisabled ? 'warning' : 'passed'
    });
    if (dumpConfigDisabled) {
      issues.push({
        id: 'bsod_dump_logging_disabled',
        domain: 'bsod_driver',
        severity: 'warning',
        titleKo: '블루스크린(BSOD) 코드·미니덤프 자동 기록이 꺼져 있습니다',
        titleEn: 'BSOD Minidump & Stop Code Event Logging is disabled',
        evidenceKo: `CrashControl CrashDumpEnabled=${dumpEnabledVal}, LogEvent=${logEventVal}`,
        evidenceEn: `CrashControl CrashDumpEnabled=${dumpEnabledVal}, LogEvent=${logEventVal}`,
        impactKo: '블루스크린 발생 시 스톱 코드와 덤프 파일이 남지 않아 정확한 원인 분석이 어려워집니다.',
        impactEn: 'Future BSODs will not record minidump stop codes or system events for diagnosis.',
        recommendedFixKey: 'enableMinidump',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    if (depth === 'deep') {
      // 5. 7-day Kernel-Power 41 / BugCheck
      const bsodCount = Number(data.bsodCount || 0);
      const kp7dExcludedCount = Number(data.kp7dExcludedCount || 0);
      checks.push({
        id: 'chk_bsod_reboot',
        labelKo: '최근 7일 비정상 종료 · BSOD 이벤트 (심층)',
        labelEn: '7-Day Kernel-Power 41 / BSOD Events (Deep)',
        measuredKo:
          bsodCount > 0
            ? `비정상 종료 ${bsodCount}회`
            : kp7dExcludedCount > 0
            ? `신규 0회 (이전 이력 ${kp7dExcludedCount}건 제외)`
            : '0회 (안정)',
        measuredEn:
          bsodCount > 0
            ? `${bsodCount} unexpected reboot(s)`
            : kp7dExcludedCount > 0
            ? `0 new (${kp7dExcludedCount} pre-fix excluded)`
            : '0 crashes',
        status: bsodCount >= 2 ? 'failed' : bsodCount === 1 ? 'warning' : 'passed',
        deepOnly: true,
        historicalExcludedCount: kp7dExcludedCount > 0 ? kp7dExcludedCount : undefined
      });
      if (bsodCount >= 2) {
        issues.push({
          id: 'int_kernel_power_41',
          domain: 'bsod_driver',
          severity: 'critical',
          titleKo: `최근 7일간 예기치 않은 시스템 종료/BSOD가 ${bsodCount}회 발생했습니다`,
          titleEn: `${bsodCount} unexpected Kernel-Power/BSOD shutdowns in 7 days`,
          evidenceKo: `최근 7일 Kernel-Power(ID 41) / BugCheck(ID 1001) 이벤트 ${bsodCount}건`,
          evidenceEn: `${bsodCount} Kernel-Power 41 / BugCheck 1001 events in last 7 days`,
          impactKo: '절전/전원 관리 충돌 또는 GPU 드라이버 응답 지연으로 강제 재부팅이 반복되고 있습니다.',
          impactEn: 'Often triggered by sleep-wake power bugs or GPU TDR timeouts.',
          recommendedFixKey: 'fixSleepWakeBug',
          needsReboot: true,
          safeToBatch: true,
          estimatedSec: 5
        });
      }

      // 6. 24h System EventLog error bursts
      const evtCount = Number(data.eventErrCount || 0);
      const sysEvtExcludedCount = Number(data.sysEvtExcludedCount || 0);
      checks.push({
        id: 'chk_event_burst',
        labelKo: '최근 24시간 시스템 심각/오류 이벤트 (심층)',
        labelEn: '24h System Critical/Error Events (Deep)',
        measuredKo:
          evtCount > 0
            ? `${evtCount}건${data.eventTopSource ? ` · 최다: ${data.eventTopSource}` : ''}`
            : sysEvtExcludedCount > 0
            ? `신규 0건 (이전 이력 ${sysEvtExcludedCount}건 제외)`
            : '0건 (안정)',
        measuredEn:
          evtCount > 0
            ? `${evtCount} event(s)${data.eventTopSource ? ` · Top: ${data.eventTopSource}` : ''}`
            : sysEvtExcludedCount > 0
            ? `0 new (${sysEvtExcludedCount} pre-fix excluded)`
            : '0 events',
        status: evtCount >= 18 ? 'warning' : 'passed',
        deepOnly: true,
        historicalExcludedCount: sysEvtExcludedCount > 0 ? sysEvtExcludedCount : undefined
      });
      if (evtCount >= 18) {
        issues.push({
          id: 'int_event_burst',
          domain: 'bsod_driver',
          severity: 'warning',
          titleKo: `최근 24시간 내 시스템 심각/오류 이벤트가 급증했습니다 (${evtCount}건)`,
          titleEn: `Elevated System Error/Critical events in last 24h (${evtCount})`,
          evidenceKo: `System 이벤트 로그 오류 ${evtCount}건 · 주요 원인: ${data.eventTopSource || 'System'}`,
          evidenceEn: `${evtCount} Level 1-2 System events · Top source: ${data.eventTopSource || 'System'}`,
          impactKo: '반복적인 드라이버 충돌이나 시스템 파일 손상 징후일 수 있어 SFC 무결성 점검을 권장합니다.',
          impactEn: 'Indicates recurring driver or system file faults; SFC scan recommended.',
          recommendedFixKey: 'sfc',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 45
        });
      }

      // 7. Kernel Driver Signature Policy
      const testSign = Boolean(data.testSigningOn);
      checks.push({
        id: 'chk_driver_sig_policy',
        labelKo: '커널 드라이버 서명 무결성 정책 (심층)',
        labelEn: 'Kernel Driver Signature Policy (Deep)',
        measuredKo: testSign ? '테스트 서명 모드(TestSigning=Yes)' : '정상 적용됨',
        measuredEn: testSign ? 'TestSigning Enabled' : 'Enforced (Secure)',
        status: testSign ? 'warning' : 'passed',
        deepOnly: true
      });
      if (testSign) {
        issues.push({
          id: 'sec_driver_testsig',
          domain: 'bsod_driver',
          severity: 'warning',
          titleKo: '커널 드라이버 테스트 서명 모드(TestSigning)가 활성화되어 있습니다',
          titleEn: 'Windows Kernel Driver TestSigning mode is enabled',
          evidenceKo: 'bcdedit testsigning = Yes — 미서명 드라이버 로드 허용 상태',
          evidenceEn: 'bcdedit testsigning = Yes',
          impactKo: '안티치트(게임 보안) 실행 거부 및 비서명 드라이버 충돌 위험이 높아집니다.',
          impactEn: 'Breaks anti-cheat software and weakens kernel driver verification.',
          recommendedFixKey: 'sfc',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 45
        });
      }

      // 8. WHEA Hardware Fault Events (0x124 Precursors)
      const wheaCount = Number(data.wheaCount || 0);
      const wheaExcludedCount = Number(data.wheaExcludedCount || 0);
      checks.push({
        id: 'chk_whea_hardware',
        labelKo: '하드웨어 오류 경고 (WHEA-Logger · 0x124 전조, 심층)',
        labelEn: 'Hardware WHEA-Logger Faults (0x124 Precursor, Deep)',
        measuredKo:
          wheaCount > 0
            ? `${wheaCount}건 (${data.wheaLatestCode || 'WHEA'})`
            : wheaExcludedCount > 0
            ? `신규 0건 (이전 이력 ${wheaExcludedCount}건 제외)`
            : '0건 (하드웨어 안정)',
        measuredEn:
          wheaCount > 0
            ? `${wheaCount} fault(s) (${data.wheaLatestCode || 'WHEA'})`
            : wheaExcludedCount > 0
            ? `0 new (${wheaExcludedCount} pre-fix excluded)`
            : '0 hardware errors',
        status: wheaCount > 0 ? 'failed' : 'passed',
        deepOnly: true,
        historicalExcludedCount: wheaExcludedCount > 0 ? wheaExcludedCount : undefined
      });
      if (wheaCount > 0) {
        diagnosticEvents.push({
          id: 'evt-bsod-whea',
          kind: 'driver_fault',
          code: String(data.wheaLatestCode || 'WHEA Hardware'),
          source: 'Microsoft-Windows-WHEA-Logger',
          timestamp: String(data.wheaLatestTs || new Date().toISOString().slice(0, 19).replace('T', ' ')),
          occurrenceCount: wheaCount,
          detailKo: `CPU/PCIe/메모리/NVMe 하드웨어 WHEA 오류 ${wheaCount}건 감지 (0x124 블루스크린 위험)`,
          detailEn: `${wheaCount} WHEA hardware bus/CPU/memory warning(s) detected (0x124 BSOD risk)`,
          recommendedFixKey: 'resetPowerPlans',
          severity: 'critical'
        });
        issues.push({
          id: 'bsod_whea_hardware_error',
          domain: 'bsod_driver',
          severity: 'critical',
          titleKo: `하드웨어 오류(WHEA-Logger ${wheaCount}건) 감지 — 0x124 블루스크린 전조 증상`,
          titleEn: `${wheaCount} WHEA-Logger hardware error(s) detected (0x124 BSOD risk)`,
          evidenceKo: `최근 14일 WHEA-Logger (Event 17/18/19/20/47) ${wheaCount}건 · 최신: ${data.wheaLatestCode || 'WHEA'}`,
          evidenceEn: `${wheaCount} WHEA-Logger events in last 14 days (${data.wheaLatestCode || 'WHEA'})`,
          impactKo: 'CPU 전압/오버클럭·PCIe 링크 전원 관리·SSD/RAM 불안정으로 0x00000124 블루스크린이 발생할 수 있습니다.',
          impactEn: 'Indicates CPU/PCIe/RAM/NVMe hardware instability that often precedes 0x00000124 BSOD.',
          recommendedFixKey: 'resetPowerPlans',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }

      // 9. setupapi.dev.log Driver Installation Failures
      const setupFail = Number(data.setupApiFailCount || 0);
      checks.push({
        id: 'chk_setupapi_log',
        labelKo: 'PnP 드라이버 설치 오류 로그 (setupapi.dev.log, 심층)',
        labelEn: 'PnP SetupAPI Driver Log Failures (Deep)',
        measuredKo: setupFail > 0 ? `최근 설치 실패 ${setupFail}건` : '최근 오류 없음',
        measuredEn: setupFail > 0 ? `${setupFail} recent failure(s)` : 'Clean',
        status: setupFail >= 4 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (setupFail >= 4) {
        issues.push({
          id: 'drv_setupapi_failures',
          domain: 'bsod_driver',
          severity: 'info',
          titleKo: `드라이버 설치 로그(setupapi.dev.log)에 실패 기록 ${setupFail}건이 확인되었습니다`,
          titleEn: `${setupFail} PnP driver installation failures logged in setupapi.dev.log`,
          evidenceKo: data.setupApiSample ? `setupapi.dev.log: ${data.setupApiSample}` : `최근 설치 실패 ${setupFail}건`,
          evidenceEn: data.setupApiSample ? `setupapi.dev.log: ${data.setupApiSample}` : `${setupFail} failure lines`,
          impactKo: '하드웨어 장치 드라이버 재설치·서명 실패로 장치 인식 오류가 반복될 수 있습니다.',
          impactEn: 'Recurring driver setup errors can leave PnP devices malfunctioning.',
          recommendedFixKey: 'fixPnP',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }

      // 10. Active Pagefile (for Minidump generation) & Unsigned Drivers
      const pfMb = Number(data.pageFileMb || 0);
      const unsignedCnt = Number(data.unsignedDrivers || 0);
      checks.push({
        id: 'chk_pagefile_dump_ready',
        labelKo: '페이지파일 기반 크래시 덤프 기록 준비 상태 (심층)',
        labelEn: 'Pagefile Crash Dump Readiness (Deep)',
        measuredKo: pfMb > 0 ? `활성 (${pfMb} MB) · 비서명 드라이버 ${unsignedCnt}개` : `페이지파일 미할당 (덤프 누락 주의)`,
        measuredEn: pfMb > 0 ? `Active (${pfMb} MB) · ${unsignedCnt} unsigned drv` : `No active pagefile (dumps may fail)`,
        status: pfMb === 0 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (pfMb === 0) {
        issues.push({
          id: 'bsod_no_pagefile_dump',
          domain: 'bsod_driver',
          severity: 'info',
          titleKo: '시스템 페이지파일이 꺼져 있어 블루스크린 덤프(.dmp)가 생성되지 않을 수 있습니다',
          titleEn: 'No active pagefile detected — BSOD crash dumps may fail to write',
          evidenceKo: 'Win32_PageFileUsage 할당 크기 = 0 MB',
          evidenceEn: 'Win32_PageFileUsage allocated size = 0 MB',
          impactKo: '블루스크린 발생 시 원인 분석에 필요한 미니덤프 기록이 남지 않을 수 있습니다.',
          impactEn: 'Windows requires an active pagefile on the OS volume to save crash dumps.',
          recommendedFixKey: 'enableMinidump',
          needsReboot: true,
          safeToBatch: true,
          estimatedSec: 3
        });
      }
    }

    if (depth === 'deep') {
      // LiveKernelReports real-time kernel dumps (WATCHDOG / NDIS / USB)
      const lkdCnt = Number(data.lkdCount || 0);
      const lkdMb = Number(data.lkdMb || 0);
      checks.push({
        id: 'chk_livekernel_dumps',
        labelKo: '실시간 커널 덤프 아카이브 (LiveKernelReports, 심층)',
        labelEn: 'LiveKernelReports Watchdog Dumps (Deep)',
        measuredKo: lkdCnt > 0 ? `${lkdCnt}개 (${lkdMb} MB)` : '0개 (안정)',
        measuredEn: lkdCnt > 0 ? `${lkdCnt} dump(s) (${lkdMb} MB)` : 'Clean',
        status: lkdMb > 40 || lkdCnt >= 5 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (lkdMb > 40 || lkdCnt >= 5) {
        issues.push({
          id: 'bsod_livekernel_reports',
          domain: 'bsod_driver',
          severity: 'info',
          titleKo: `실시간 커널 오류 덤프(LiveKernelReports ${lkdCnt}개 · ${lkdMb} MB)가 누적되었습니다`,
          titleEn: `${lkdCnt} LiveKernelReports watchdog dumps (${lkdMb} MB) accumulated`,
          evidenceKo: `Windows\\LiveKernelReports\\*.dmp (${lkdCnt}개 / ${lkdMb} MB)`,
          evidenceEn: `${lkdCnt} LiveKernelReports dumps (${lkdMb} MB)`,
          impactKo: 'GPU TDR·USB·네트워크 드라이버 일시 복구 기록으로, 누적 시 디스크 용량을 점유합니다.',
          impactEn: 'Indicates transient kernel driver resets and consumes OS drive space.',
          recommendedFixKey: 'clearCrashDumps',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }

      // 11. Kernel Filesystem Minifilter Drivers (fltMC)
      const mfCnt = Number(data.minifilterCount || 0);
      checks.push({
        id: 'chk_minifilter_drivers',
        labelKo: '커널 파일시스템 미니필터 드라이버 (fltMC, 심층)',
        labelEn: 'Kernel Filesystem Minifilter Drivers (fltMC, Deep)',
        measuredKo: mfCnt > 0 ? `${mfCnt}개 활성` : '확인됨',
        measuredEn: mfCnt > 0 ? `${mfCnt} loaded` : 'Checked',
        status: mfCnt > 20 ? 'warning' : 'passed',
        deepOnly: true
      });

      // 12. Display / GPU Controller Status (Win32_VideoController)
      const gpuBad = String(data.gpuStatusBad || '');
      checks.push({
        id: 'chk_gpu_driver_status',
        labelKo: '디스플레이 · GPU 컨트롤러 드라이버 상태 (심층)',
        labelEn: 'Display & GPU Driver Status (Deep)',
        measuredKo: gpuBad || '정상 (OK)',
        measuredEn: gpuBad || 'OK',
        status: gpuBad ? 'failed' : 'passed',
        deepOnly: true
      });
      if (gpuBad) {
        issues.push({
          id: 'drv_gpu_controller_error',
          domain: 'bsod_driver',
          severity: 'warning',
          titleKo: `디스플레이 어댑터(${gpuBad}) 상태 이상이 감지되었습니다`,
          titleEn: `Display adapter reported non-OK status: ${gpuBad}`,
          evidenceKo: `Win32_VideoController Status: ${gpuBad}`,
          evidenceEn: `Win32_VideoController: ${gpuBad}`,
          impactKo: '화면 주사율 저하, 절전 복귀 블랙스크린 또는 DXGI 오류의 원인이 됩니다.',
          impactEn: 'Causes display glitches, TDR black screens, or DirectX initialization errors.',
          recommendedFixKey: 'fixDisplayCache',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
    }
  } else {
    checks.push({
      id: 'chk_live_probe_status',
      labelKo: 'BSOD · 드라이버 진단 프로브',
      labelEn: 'BSOD & Driver Probe',
      measuredKo: res.error || '진단 프로브 응답 파싱 실패 (PowerShell 실행 확인 필요)',
      measuredEn: res.error || 'Diagnostic probe failed (check PowerShell availability)',
      status: 'warning'
    });
  }

  return {
    domain: 'bsod_driver',
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    bsodEvents,
    diagnosticEvents,
    envSuppressedNotes: envSuppressedNotes.length > 0 ? envSuppressedNotes : undefined,
    durationMs: Date.now() - startedAt
  };
};

// 4. Apps, Runtime & Shell Crashes
const scanAppsAndRuntimeLive = async (depth: ScanDepth): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const cutoff = getEffectiveDomainEventCutoff('apps_runtime');
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    ${psDateFilterPrelude('$appCutoff', cutoff.runtimeEventCutoffIso)}
    $werMb = 0
    if (Test-Path "$env:ProgramData\\Microsoft\\Windows\\WER") {
      $werMb = [math]::Round(((Get-ChildItem "$env:ProgramData\\Microsoft\\Windows\\WER" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
    }
    $fontSvc = Get-Service -Name "FontCache"
    $sinceApp = (Get-Date).AddDays(-7)
    $appCrashEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='Application'; Id=1000,1002,1026; StartTime=$sinceApp } -MaxEvents 35 | Where-Object { $_.ProviderName -match "Application Error|Application Hang|\\.NET Runtime" })
    $appExcludedCount = 0
    if ($appCutoff -ne $null) {
      $appExcludedCount = @($appCrashEvtsAll | Where-Object { $_.TimeCreated -le $appCutoff }).Count
      $appCrashEvts = @($appCrashEvtsAll | Where-Object { $_.TimeCreated -gt $appCutoff })
    } else {
      $appCrashEvts = $appCrashEvtsAll
    }
    $appCrashList = New-Object System.Collections.ArrayList
    foreach ($ae in $appCrashEvts) {
      $aMsg = [string]$ae.Message
      $appName = "Application"
      if ($aMsg -match '([A-Za-z0-9_.\\-]+\\.exe)') { $appName = $Matches[1] }
      $exCode = "Event $($ae.Id)"
      if ($aMsg -match '(0x[0-9a-fA-F]{8})') { $exCode = "Event $($ae.Id) ($($Matches[1].ToLower()))" }
      [void]$appCrashList.Add(@{
        app = $appName
        code = $exCode
        timestamp = $ae.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
      })
    }

    $startPkgOk = $true
    $shellCrashCount = 0
    $shellExcludedCount = 0
    $profileBakCount = 0
    $profileEvtCount = 0
    if ("${depth}" -eq "deep") {
      $pkg = Get-AppxPackage -Name "*ShellExperienceHost*"
      if (-not $pkg) {
        $pkg2 = Get-AppxPackage -Name "*Windows.StartMenuExperienceHost*"
        if (-not $pkg2) { $startPkgOk = $false }
      }
      $shellEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='Application'; Id=1000,1002; StartTime=$sinceApp } -MaxEvents 40 | Where-Object { $_.Message -match "explorer\\.exe|ShellExperienceHost|StartMenuExperienceHost" })
      if ($appCutoff -ne $null) {
        $shellExcludedCount = @($shellEvtsAll | Where-Object { $_.TimeCreated -le $appCutoff }).Count
        $shellCrashCount = @($shellEvtsAll | Where-Object { $_.TimeCreated -gt $appCutoff }).Count
      } else {
        $shellCrashCount = $shellEvtsAll.Count
      }
      try {
        $profileBakCount = @(Get-ChildItem "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\ProfileList" -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -like "*.bak" }).Count
      } catch {}
      try {
        $profileEvtCount = @(Get-WinEvent -FilterHashtable @{ LogName='Application'; Id=1511,1515; StartTime=$sinceApp } -MaxEvents 15 -ErrorAction SilentlyContinue).Count
      } catch {}
    }

    @{
      werMb = $werMb
      fontStatus = if ($fontSvc) { [string]$fontSvc.Status } else { "Missing" }
      appCrashList = @($appCrashList.ToArray())
      appExcludedCount = $appExcludedCount
      startPkgOk = $startPkgOk
      shellCrashCount = $shellCrashCount
      shellExcludedCount = $shellExcludedCount
      profileBakCount = $profileBakCount
      profileEvtCount = $profileEvtCount
    } | ConvertTo-Json -Depth 4 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:AppsAndRuntime');
  const data = extractJson(res.output);
  const issues: ScanIssue[] = [];
  const checks: ScanCheckDetail[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];

  if (data) {
    // 1. App Crashes / Hangs
    const rawAppCrashes = Array.isArray(data.appCrashList)
      ? data.appCrashList
      : data.appCrashList
      ? [data.appCrashList]
      : [];
    const crashMap = new Map<string, { code: string; count: number; latestTs: string }>();
    for (const c of rawAppCrashes) {
      if (!c || !c.app) continue;
      const appName = String(c.app);
      const cur = crashMap.get(appName);
      if (cur) {
        cur.count += 1;
      } else {
        crashMap.set(appName, {
          code: String(c.code || 'Event 1000'),
          count: 1,
          latestTs: String(c.timestamp || '')
        });
      }
    }
    const topCrashes = Array.from(crashMap.entries()).sort((a, b) => b[1].count - a[1].count);
    const appExcludedCount = Number(data.appExcludedCount || 0);
    checks.push({
      id: 'chk_app_crashes',
      labelKo: '응용프로그램 충돌 · 응답 없음 (Event 1000/1002/.NET 1026)',
      labelEn: 'Application Crashes & Hangs (Event 1000/1002/1026)',
      measuredKo:
        topCrashes.length > 0
          ? `${topCrashes[0][0]} (${rawAppCrashes.length}건)`
          : appExcludedCount > 0
          ? `신규 0건 (이전 이력 ${appExcludedCount}건 제외)`
          : '최근 7일 충돌 0건',
      measuredEn:
        topCrashes.length > 0
          ? `${topCrashes[0][0]} (${rawAppCrashes.length} crash(es))`
          : appExcludedCount > 0
          ? `0 new (${appExcludedCount} pre-fix excluded)`
          : '0 crashes in 7d',
      status: rawAppCrashes.length >= 3 ? 'warning' : 'passed',
      historicalExcludedCount: appExcludedCount > 0 ? appExcludedCount : undefined
    });
    if (rawAppCrashes.length >= 3 && topCrashes.length > 0) {
      topCrashes.slice(0, 3).forEach(([appName, meta]) => {
        diagnosticEvents.push({
          id: `evt-app-${appName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
          kind: 'app_crash',
          code: meta.code,
          source: appName,
          timestamp: meta.latestTs,
          occurrenceCount: meta.count,
          detailKo: `최근 7일간 ${appName} 충돌/응답 없음 ${meta.count}회 (${meta.code})`,
          detailEn: `${appName} crashed/hung ${meta.count}x in 7d (${meta.code})`,
          recommendedFixKey: 'appRepair',
          severity: meta.count >= 3 ? 'warning' : 'info'
        });
      });
      const [topApp, topMeta] = topCrashes[0];
      issues.push({
        id: 'perf_app_crashes',
        domain: 'apps_runtime',
        severity: rawAppCrashes.length >= 6 ? 'warning' : 'info',
        titleKo: `최근 7일간 앱 충돌·응답 없음(${topApp} 등 ${rawAppCrashes.length}건) 감지`,
        titleEn: `${rawAppCrashes.length} recent app crash/hang events (${topApp})`,
        evidenceKo: `Application Event 1000/1002/.NET 1026: ${topApp} (${topMeta.code}, ${topMeta.count}회)`,
        evidenceEn: `Event 1000/1002/1026: ${topApp} (${topMeta.code}, ${topMeta.count}x)`,
        impactKo: '손상된 앱 패키지 캐시나 런타임 등록 오류로 프로그램이 튕기거나 멈출 수 있습니다.',
        impactEn: 'Corrupted UWP/app registration or runtime state causes unexpected crashes.',
        recommendedFixKey: 'appRepair',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 8
      });
    }

    // 2. WER logs
    const werMb = Number(data.werMb || 0);
    checks.push({
      id: 'chk_wer_logs',
      labelKo: 'Windows 오류 보고(WER) 아카이브',
      labelEn: 'Windows Error Reporting (WER)',
      measuredKo: `${werMb} MB`,
      measuredEn: `${werMb} MB`,
      status: werMb > 50 ? 'warning' : 'passed'
    });
    if (werMb > 50) {
      issues.push({
        id: 'perf_wer_bloat',
        domain: 'apps_runtime',
        severity: 'info',
        titleKo: `Windows 오류 보고(WER) 누적 기록(${werMb} MB) 정리 권장`,
        titleEn: `Windows Error Reporting archive bloat (${werMb} MB)`,
        evidenceKo: `ProgramData\\...\\WER 용량: ${werMb} MB`,
        evidenceEn: `WER archive size: ${werMb} MB`,
        impactKo: '과거 앱 충돌 보고서 폴더 비대화로 불필요한 용량 점유가 발생합니다.',
        impactEn: 'Accumulated crash reports consume storage unnecessarily.',
        recommendedFixKey: 'clearWER',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 3. FontCache
    const fontStopped = Boolean(data.fontStatus && data.fontStatus !== 'Running' && data.fontStatus !== 'Missing');
    checks.push({
      id: 'chk_font_cache',
      labelKo: 'Windows 글꼴 캐시 서비스 (FontCache)',
      labelEn: 'Windows Font Cache Service',
      measuredKo: data.fontStatus || 'Unknown',
      measuredEn: data.fontStatus || 'Unknown',
      status: fontStopped ? 'warning' : 'passed'
    });
    if (fontStopped) {
      issues.push({
        id: 'perf_fontcache_stopped',
        domain: 'apps_runtime',
        severity: 'info',
        titleKo: '글꼴 캐시 서비스(FontCache)가 중지되어 앱 UI 렌더링이 지연될 수 있습니다',
        titleEn: 'Windows Font Cache service is stopped',
        evidenceKo: `FontCache 서비스 상태: ${data.fontStatus}`,
        evidenceEn: `FontCache status: ${data.fontStatus}`,
        impactKo: '브라우저 및 문서 편집기에서 글꼴 깨짐이나 초기 로딩 지연이 발생할 수 있습니다.',
        impactEn: 'Slows down typography rendering across desktop apps and browsers.',
        recommendedFixKey: 'fixFontCache',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    if (depth === 'deep') {
      // 4. StartMenu Shell Experience Host
      checks.push({
        id: 'chk_start_pkg',
        labelKo: '시작 메뉴 셸 경험 패키지 (심층)',
        labelEn: 'Start Menu Shell Host Package (Deep)',
        measuredKo: data.startPkgOk === false ? '패키지 등록 누락' : '정상 등록됨',
        measuredEn: data.startPkgOk === false ? 'Registration missing' : 'Registered OK',
        status: data.startPkgOk === false ? 'failed' : 'passed',
        deepOnly: true
      });
      if (data.startPkgOk === false) {
        issues.push({
          id: 'shell_startmenu_broken',
          domain: 'apps_runtime',
          severity: 'critical',
          titleKo: '시작 메뉴 셸 패키지(ShellExperienceHost) 등록 이상이 감지되었습니다',
          titleEn: 'Start Menu Shell Host registration anomaly detected',
          evidenceKo: 'ShellExperienceHost / StartMenuExperienceHost 패키지 미검출',
          evidenceEn: 'ShellExperienceHost / StartMenuExperienceHost package not detected',
          impactKo: '시작 버튼 클릭 무반응 또는 알림 센터 열기 오류가 발생할 수 있습니다.',
          impactEn: 'Causes Start Menu and Action Center clicks to stop responding.',
          recommendedFixKey: 'fixStartMenu',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 12
        });
      }

      // 5. Explorer / Shell Crash Frequency
      const shellCrashes = Number(data.shellCrashCount || 0);
      const shellExcludedCount = Number(data.shellExcludedCount || 0);
      checks.push({
        id: 'chk_shell_crash_freq',
        labelKo: '탐색기 · 시작 메뉴 셸 충돌 빈도 (심층)',
        labelEn: 'Explorer & Shell Crash Frequency (Deep)',
        measuredKo:
          shellCrashes > 0
            ? `최근 7일 ${shellCrashes}건`
            : shellExcludedCount > 0
            ? `신규 0건 (이전 이력 ${shellExcludedCount}건 제외)`
            : '0건 (안정)',
        measuredEn:
          shellCrashes > 0
            ? `${shellCrashes} crash(es) in 7d`
            : shellExcludedCount > 0
            ? `0 new (${shellExcludedCount} pre-fix excluded)`
            : '0 crashes',
        status: shellCrashes >= 2 ? 'warning' : 'passed',
        deepOnly: true,
        historicalExcludedCount: shellExcludedCount > 0 ? shellExcludedCount : undefined
      });
      if (shellCrashes >= 2) {
        diagnosticEvents.push({
          id: 'evt-app-shell-crash',
          kind: 'app_crash',
          code: 'Event 1000 (Shell)',
          source: 'explorer.exe / ShellExperienceHost',
          timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
          occurrenceCount: shellCrashes,
          detailKo: `최근 7일간 탐색기·시작메뉴 셸 프로세스 비정상 종료 ${shellCrashes}회`,
          detailEn: `${shellCrashes} Explorer/ShellHost crashes in last 7 days`,
          recommendedFixKey: 'fixShellExp',
          severity: 'warning'
        });
        issues.push({
          id: 'shell_crash_frequent',
          domain: 'apps_runtime',
          severity: 'warning',
          titleKo: `탐색기(explorer.exe) 및 Windows 셸 반복 충돌(${shellCrashes}회) 감지`,
          titleEn: `Recurring Windows Shell/Explorer crashes (${shellCrashes}x) detected`,
          evidenceKo: `최근 7일 explorer.exe / ShellExperienceHost 충돌 ${shellCrashes}건`,
          evidenceEn: `${shellCrashes} explorer.exe / ShellExperienceHost crashes in 7d`,
          impactKo: '작업 표시줄 깜빡임, 바탕화면 새로고침 및 탐색기 창 꺼짐 현상을 유발합니다.',
          impactEn: 'Causes taskbar resets and sudden File Explorer closures.',
          recommendedFixKey: 'fixShellExp',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 6
        });
      }

      // 6. Temporary User Profile (.bak) & Event 1511/1515
      const bakCnt = Number(data.profileBakCount || 0);
      const profEvts = Number(data.profileEvtCount || 0);
      const profileCorrupt = bakCnt > 0 || profEvts > 0;
      checks.push({
        id: 'chk_profile_list_bak',
        labelKo: '사용자 프로필(.bak) 및 임시 프로필 로그인 오류 (심층)',
        labelEn: 'User Profile (.bak) & Temp Logon Faults (Deep)',
        measuredKo: profileCorrupt ? `.bak ${bakCnt}개 · 오류 이벤트 ${profEvts}건` : '정상 (임시 프로필 없음)',
        measuredEn: profileCorrupt ? `${bakCnt} .bak · ${profEvts} fault event(s)` : 'Clean',
        status: profileCorrupt ? 'failed' : 'passed',
        deepOnly: true
      });
      if (profileCorrupt) {
        issues.push({
          id: 'app_temp_profile_bak',
          domain: 'apps_runtime',
          severity: 'warning',
          titleKo: `임시 사용자 프로필(.bak ${bakCnt}개) 또는 프로필 로드 오류(${profEvts}건)가 감지되었습니다`,
          titleEn: `Temporary Windows user profile (.bak=${bakCnt}, Events=${profEvts}) detected`,
          evidenceKo: `ProfileList\\*.bak: ${bakCnt}개 · User Profile Service 1511/1515: ${profEvts}건`,
          evidenceEn: `ProfileList\\*.bak count=${bakCnt} · Event 1511/1515 count=${profEvts}`,
          impactKo: '바탕화면·문서·앱 설정이 초기화되어 보이는 임시 계정 로그인 증상의 직접 원인입니다.',
          impactEn: 'Causes Windows to log into a temporary profile hiding desktop files and app settings.',
          recommendedFixKey: 'repairServices',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 8
        });
      }
    }
  } else {
    checks.push({
      id: 'chk_live_probe_status',
      labelKo: '앱 · 런타임 진단 프로브',
      labelEn: 'Apps & Runtime Probe',
      measuredKo: res.error || '진단 프로브 응답 파싱 실패 (PowerShell 실행 확인 필요)',
      measuredEn: res.error || 'Diagnostic probe failed (check PowerShell availability)',
      status: 'warning'
    });
  }

  return {
    domain: 'apps_runtime',
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    diagnosticEvents,
    durationMs: Date.now() - startedAt
  };
};

// 5. OS Integrity, Disk & Restore
const scanIntegrityAndDiskLive = async (
  depth: ScanDepth,
  skipHeavyChecks: boolean = false
): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const skipHeavyFlag = skipHeavyChecks ? '1' : '0';
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    $pendingXml = Test-Path "$env:windir\\WinSxS\\pending.xml"
    $smartBad = @(Get-PhysicalDisk | Where-Object { $_.HealthStatus -ne "Healthy" }).Count
    $smartTotal = @(Get-PhysicalDisk).Count
    $vss = Get-Service -Name "VSS"
    $sched = Get-Service -Name "Schedule"
    $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0,2) } else { "C:" }
    $winOldGb = 0
    if (Test-Path "$sysDrv\\Windows.old") {
      $winOldGb = [math]::Round(((Get-ChildItem "$sysDrv\\Windows.old" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1GB, 2)
    }
    $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$sysDrv'"
    $cFreeGb = if ($disk -and $null -ne $disk.FreeSpace) { [math]::Round($disk.FreeSpace / 1GB, 1) } else { 999 }
    $recycleMb = 0
    if (Test-Path "$sysDrv\\\`$Recycle.Bin") {
      $recycleMb = [math]::Round(((Get-ChildItem "$sysDrv\\\`$Recycle.Bin" -Force -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
    }
    $wmiOk = $true
    $dismCorrupt = $false
    $winreEnabled = $true
    $osLicensed = $true
    $diskWearMax = -1
    $diskErrTotal = 0
    $diskTempMax = 0
    $ntfsDirty = $false
    $ntfsCtrlEvtCount = 0
    $ntfsCtrlSample = ""
    $bcdTestSigning = $false
    $bcdNoIntegrity = $false
    $bcdRecoveryOff = $false
    $shadowCopyCnt = 0
    if ("${depth}" -eq "deep") {
      try {
        $dirtyOut = (fsutil dirty query $sysDrv 2>&1 | Out-String)
        if ($dirtyOut -match "is Dirty|더티 상태") { $ntfsDirty = $true }
      } catch {}
      if ("${skipHeavyFlag}" -ne "1") {
        try {
          $wmiRes = (winmgmt /verifyrepository 2>&1 | Out-String)
          if ($wmiRes -match "inconsistent" -or $wmiRes -match "일치하지") { $wmiOk = $false }
        } catch {}
        $dismOut = (dism.exe /Online /Cleanup-Image /CheckHealth 2>&1 | Out-String)
        $dismCorrupt = ($dismOut -match "repairable" -or $dismOut -match "복구 가능" -or $dismOut -match "corrupted" -or $dismOut -match "손상")
      }
      try {
        $reOut = (reagentc.exe /info 2>&1 | Out-String)
        if ($reOut -match "Disabled") { $winreEnabled = $false }
      } catch {}
      try {
        $lic = Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' and PartialProductKey != null" | Select-Object -First 1
        if ($lic -and $lic.LicenseStatus -ne 1) { $osLicensed = $false }
      } catch {}
      try {
        foreach ($pd in @(Get-PhysicalDisk)) {
          $rel = Get-StorageReliabilityCounter -PhysicalDisk $pd -ErrorAction SilentlyContinue
          if ($rel) {
            if ($null -ne $rel.Wear -and [int]$rel.Wear -gt $diskWearMax) { $diskWearMax = [int]$rel.Wear }
            if ($null -ne $rel.Temperature -and [int]$rel.Temperature -gt $diskTempMax) { $diskTempMax = [int]$rel.Temperature }
            $diskErrTotal += ([int64]($rel.ReadErrorsTotal) + [int64]($rel.WriteErrorsTotal))
          }
        }
      } catch {}
      try {
        $sinceDisk = (Get-Date).AddDays(-14)
        $dEvts = @(Get-WinEvent -FilterHashtable @{ LogName='System'; StartTime=$sinceDisk } -MaxEvents 80 | Where-Object {
          ($_.ProviderName -match "Ntfs" -and $_.Id -in 55,98) -or
          ($_.ProviderName -match "^disk$" -and $_.Id -in 7,11,15) -or
          ($_.ProviderName -match "stornvme|storahci" -and $_.Id -in 129,153)
        })
        $ntfsCtrlEvtCount = $dEvts.Count
        if ($ntfsCtrlEvtCount -gt 0) {
          $ntfsCtrlSample = "$($dEvts[0].ProviderName) ID $($dEvts[0].Id)"
        }
      } catch {}
      try {
        $bcdOut = (bcdedit.exe /enum "{current}" 2>&1 | Out-String)
        if ($bcdOut -match "(?im)testsigning\\s+Yes") { $bcdTestSigning = $true }
        if ($bcdOut -match "(?im)nointegritychecks\\s+Yes") { $bcdNoIntegrity = $true }
        if ($bcdOut -match "(?im)recoveryenabled\\s+No") { $bcdRecoveryOff = $true }
      } catch {}
      try {
        $shadowCopyCnt = @(Get-CimInstance Win32_ShadowCopy -ErrorAction SilentlyContinue).Count
      } catch {}
    }
    @{
      pendingXml = $pendingXml
      smartBad = $smartBad
      smartTotal = $smartTotal
      vssStatus = if ($vss) { [string]$vss.Status } else { "Missing" }
      vssMode = if ($vss) { [string]$vss.StartType } else { "None" }
      schedStatus = if ($sched) { [string]$sched.Status } else { "Missing" }
      winOldGb = $winOldGb
      cFreeGb = $cFreeGb
      recycleMb = $recycleMb
      wmiOk = $wmiOk
      dismCorrupt = $dismCorrupt
      winreEnabled = $winreEnabled
      osLicensed = $osLicensed
      diskWearMax = $diskWearMax
      diskErrTotal = $diskErrTotal
      diskTempMax = $diskTempMax
      ntfsDirty = $ntfsDirty
      ntfsCtrlEvtCount = $ntfsCtrlEvtCount
      ntfsCtrlSample = $ntfsCtrlSample
      bcdTestSigning = $bcdTestSigning
      bcdNoIntegrity = $bcdNoIntegrity
      bcdRecoveryOff = $bcdRecoveryOff
      shadowCopyCnt = $shadowCopyCnt
    } | ConvertTo-Json -Depth 3 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:IntegrityAndDisk');
  const data = extractJson(res.output);
  const issues: ScanIssue[] = [];
  const checks: ScanCheckDetail[] = [];

  if (data) {
    // 1. pending.xml
    const hasPendingXml = Boolean(data.pendingXml);
    checks.push({
      id: 'chk_pending_xml',
      labelKo: 'WinSxS 업데이트 잠금 파일 (pending.xml)',
      labelEn: 'WinSxS pending.xml Lock',
      measuredKo: hasPendingXml ? '잠금 파일 존재' : '없음 (정상)',
      measuredEn: hasPendingXml ? 'Lock present' : 'Clean',
      status: hasPendingXml ? 'failed' : 'passed'
    });
    if (hasPendingXml) {
      issues.push({
        id: 'int_pending_xml',
        domain: 'integrity_disk',
        severity: 'critical',
        titleKo: '업데이트·구성 잠금 파일(WinSxS\\pending.xml)이 남아 있습니다',
        titleEn: 'Stale WinSxS\\pending.xml lock file detected',
        evidenceKo: 'C:\\Windows\\WinSxS\\pending.xml 존재 — 부팅/업데이트 반복 실패 원인',
        evidenceEn: 'pending.xml lock present — can cause repeated update/boot loops',
        impactKo: '재부팅 시 "업데이트 구성 실패" 루프나 신규 패치 차단을 유발할 수 있습니다.',
        impactEn: 'Triggers update configuration rollback loops on boot.',
        recommendedFixKey: 'deletePendingXml',
        needsReboot: true,
        safeToBatch: false,
        estimatedSec: 4
      });
    }

    // 2. Physical Disk SMART
    const smartBad = Number(data.smartBad || 0);
    const smartTotal = Number(data.smartTotal || 0);
    checks.push({
      id: 'chk_smart_disk',
      labelKo: '물리 디스크 SMART 하드웨어 상태',
      labelEn: 'Physical Disk SMART Health',
      measuredKo: smartBad > 0 ? `주의/경고 디스크 ${smartBad}개` : `정상 (${Math.max(1, smartTotal)}개 드라이브)`,
      measuredEn: smartBad > 0 ? `${smartBad} unhealthy drive(s)` : `Healthy (${Math.max(1, smartTotal)} disk)`,
      status: smartBad > 0 ? 'failed' : 'passed'
    });
    if (smartBad > 0) {
      issues.push({
        id: 'int_smart_warning',
        domain: 'integrity_disk',
        severity: 'critical',
        titleKo: `물리 디스크 SMART 상태 경고(${smartBad}개 드라이브)가 감지되었습니다`,
        titleEn: `Physical disk SMART health warning on ${smartBad} drive(s)`,
        evidenceKo: 'Get-PhysicalDisk HealthStatus != Healthy 감지 — 데이터 백업 및 파일 무결성 점검 권장',
        evidenceEn: 'Get-PhysicalDisk reported non-Healthy SMART status',
        impactKo: '배드섹터 또는 스토리지 컨트롤러 오류로 데이터 유실 위험이 있습니다. 즉시 백업 후 SFC 검사를 실행하세요.',
        impactEn: 'Signals potential drive degradation. Back up data and verify OS files immediately.',
        recommendedFixKey: 'sfc',
        needsReboot: doesFixRequireReboot('sfc'),
        safeToBatch: false,
        estimatedSec: 45
      });
    }

    // 3. C: free space
    const cFreeGb = Number(data.cFreeGb ?? 999);
    checks.push({
      id: 'chk_c_freespace',
      labelKo: '시스템 드라이브(C:) 여유 공간',
      labelEn: 'System Drive (C:) Free Space',
      measuredKo: `${cFreeGb} GB 여유`,
      measuredEn: `${cFreeGb} GB free`,
      status: cFreeGb < 10 ? 'failed' : cFreeGb < 20 ? 'warning' : 'passed'
    });
    if (cFreeGb < 10) {
      issues.push({
        id: 'int_c_low_space',
        domain: 'integrity_disk',
        severity: 'critical',
        titleKo: `C: 드라이브 여유 공간이 ${cFreeGb} GB로 매우 부족합니다`,
        titleEn: `Critically low free disk space on C: (${cFreeGb} GB left)`,
        evidenceKo: `C: 여유 공간 ${cFreeGb} GB (최소 권장 15 GB 미만)`,
        evidenceEn: `C: free space ${cFreeGb} GB (< 15 GB recommended minimum)`,
        impactKo: '가상 메모리 부족, 업데이트 실패 및 전반적 시스템 프리징이 발생할 수 있습니다.',
        impactEn: 'Causes update failures, pagefile pressure, and system slowdowns.',
        recommendedFixKey: 'winPurify',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 20
      });
    }

    // 4. Windows.old leftover
    const winOldGb = Number(data.winOldGb || 0);
    checks.push({
      id: 'chk_windows_old',
      labelKo: '이전 버전 백업 (C:\\Windows.old)',
      labelEn: 'Previous Windows.old Folder',
      measuredKo: winOldGb > 0 ? `${winOldGb} GB` : '없음 (0 GB)',
      measuredEn: winOldGb > 0 ? `${winOldGb} GB` : 'Not present',
      status: winOldGb > 2 ? 'warning' : 'passed'
    });
    if (winOldGb > 2) {
      issues.push({
        id: 'int_windows_old',
        domain: 'integrity_disk',
        severity: 'info',
        titleKo: `이전 Windows 업그레이드 백업 폴더(Windows.old · ${winOldGb} GB)가 남아 있습니다`,
        titleEn: `Leftover C:\\Windows.old folder consuming ${winOldGb} GB`,
        evidenceKo: `C:\\Windows.old 크기: ${winOldGb} GB`,
        evidenceEn: `C:\\Windows.old size: ${winOldGb} GB`,
        impactKo: '업그레이드 롤백 기간이 끝났다면 대용량 SSD 공간을 불필요하게 차지합니다.',
        impactEn: 'Reclaimable OS upgrade backup space if rollback is no longer needed.',
        recommendedFixKey: 'clearWindowsOld',
        needsReboot: false,
        safeToBatch: false,
        estimatedSec: 15
      });
    }

    // 5. VSS Shadow Copy
    const vssDisabled = data.vssMode === 'Disabled';
    checks.push({
      id: 'chk_vss_service',
      labelKo: '볼륨 섀도 복사본 (VSS · 시스템 복원)',
      labelEn: 'Volume Shadow Copy (VSS)',
      measuredKo: `${data.vssStatus || 'Unknown'} (${data.vssMode || '-'})`,
      measuredEn: `${data.vssStatus || 'Unknown'} (${data.vssMode || '-'})`,
      status: vssDisabled ? 'warning' : 'passed'
    });
    if (vssDisabled) {
      issues.push({
        id: 'int_vss_disabled',
        domain: 'integrity_disk',
        severity: 'warning',
        titleKo: '볼륨 섀도 복사본(VSS) 서비스가 비활성화되어 복원 지점 생성이 불가함',
        titleEn: 'VSS service is disabled (blocks Restore Points)',
        evidenceKo: `VSS 상태: ${data.vssStatus} · 시작 유형: ${data.vssMode}`,
        evidenceEn: `VSS status: ${data.vssStatus} · StartType: ${data.vssMode}`,
        impactKo: '시스템 변경 전 안전 복원 지점 생성과 백업 작업이 실패하게 됩니다.',
        impactEn: 'Prevents creating System Restore points and VSS backups.',
        recommendedFixKey: 'restartVSS',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    // 6. Task Scheduler
    const schedDown = data.schedStatus !== 'Running' && data.schedStatus !== 'Missing';
    checks.push({
      id: 'chk_task_sched',
      labelKo: '작업 스케줄러 서비스 (Schedule)',
      labelEn: 'Task Scheduler Service',
      measuredKo: data.schedStatus || 'Unknown',
      measuredEn: data.schedStatus || 'Unknown',
      status: schedDown ? 'warning' : 'passed'
    });
    if (schedDown) {
      issues.push({
        id: 'int_sched_stopped',
        domain: 'integrity_disk',
        severity: 'warning',
        titleKo: 'Windows 작업 스케줄러(Schedule)가 중지되어 자동 유지관리가 멈춤',
        titleEn: 'Task Scheduler service is stopped',
        evidenceKo: `Schedule 상태: ${data.schedStatus}`,
        evidenceEn: `Schedule status: ${data.schedStatus}`,
        impactKo: '시스템 복원 예약, 디펜더 예약 검사 및 백그라운드 유지관리가 실행되지 않습니다.',
        impactEn: 'Prevents scheduled maintenance, backups, and security scans.',
        recommendedFixKey: 'restartTaskScheduler',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    // 7. Recycle Bin Size / Integrity
    const recycleMb = Number(data.recycleMb || 0);
    checks.push({
      id: 'chk_recycle_bin',
      labelKo: '휴지통 점유 용량 및 손상 여부 ($Recycle.Bin)',
      labelEn: 'Recycle Bin Usage & Integrity',
      measuredKo: `${recycleMb} MB`,
      measuredEn: `${recycleMb} MB`,
      status: recycleMb > 4096 ? 'warning' : 'passed'
    });
    if (recycleMb > 4096) {
      issues.push({
        id: 'int_recycle_bloat',
        domain: 'integrity_disk',
        severity: 'info',
        titleKo: `휴지통($Recycle.Bin)에 ${Math.round(recycleMb / 1024 * 10) / 10} GB의 삭제 파일이 남아 있습니다`,
        titleEn: `Recycle Bin holding ${Math.round(recycleMb / 1024 * 10) / 10} GB of deleted files`,
        evidenceKo: `C:\\$Recycle.Bin 합계: ${recycleMb} MB`,
        evidenceEn: `C:\\$Recycle.Bin size: ${recycleMb} MB`,
        impactKo: '대용량 휴지통 파일이 디스크 여유 공간을 불필요하게 잠식합니다.',
        impactEn: 'Recovers gigabytes of usable SSD space when cleaned.',
        recommendedFixKey: 'fixRecycleBin',
        needsReboot: false,
        safeToBatch: false,
        estimatedSec: 4
      });
    }

    if (depth === 'deep') {
      if (!skipHeavyChecks) {
        // 8. DISM CheckHealth
        const dismBad = Boolean(data.dismCorrupt);
        checks.push({
          id: 'chk_dism_health',
          labelKo: 'DISM 구성 요소 저장소 무결성 (심층)',
          labelEn: 'DISM Component Store Health (Deep)',
          measuredKo: dismBad ? '복구 가능 손상 플래그 감지' : '정상 (Healthy)',
          measuredEn: dismBad ? 'Repairable corruption flagged' : 'Healthy',
          status: dismBad ? 'failed' : 'passed',
          deepOnly: true
        });
        if (dismBad) {
          issues.push({
            id: 'int_dism_repairable',
            domain: 'integrity_disk',
            severity: 'critical',
            titleKo: 'Windows 구성 요소 저장소(DISM) 손상이 감지되었습니다',
            titleEn: 'Windows Component Store (DISM) corruption flagged',
            evidenceKo: 'DISM /CheckHealth 검사에서 복구 가능 손상 플래그 반환',
            evidenceEn: 'DISM /CheckHealth reported repairable store corruption',
            impactKo: '핵심 OS 시스템 파일 손상으로 블루스크린·앱 충돌·업데이트 오류가 발생할 수 있습니다.',
            impactEn: 'Corrupted component store can trigger BSODs and failed updates.',
            recommendedFixKey: 'dism',
            needsReboot: true,
            safeToBatch: false,
            estimatedSec: 90
          });
        }

        // 9. WMI Repository
        checks.push({
          id: 'chk_wmi_repo',
          labelKo: 'WMI 시스템 관리 저장소 (심층)',
          labelEn: 'WMI Repository Consistency (Deep)',
          measuredKo: data.wmiOk === false ? '일관성 오류(Inconsistent)' : '일관성 정상',
          measuredEn: data.wmiOk === false ? 'Inconsistent' : 'Consistent',
          status: data.wmiOk === false ? 'warning' : 'passed',
          deepOnly: true
        });
        if (data.wmiOk === false) {
          issues.push({
            id: 'int_wmi_inconsistent',
            domain: 'integrity_disk',
            severity: 'warning',
            titleKo: 'WMI 시스템 관리 저장소 일관성 오류가 감지되었습니다',
            titleEn: 'WMI Repository inconsistency detected',
            evidenceKo: 'winmgmt /verifyrepository 점검 결과 불일치 보고',
            evidenceEn: 'winmgmt /verifyrepository reported inconsistent repository',
            impactKo: '시스템 정보 조회, 보안 센터 상태 보고 및 관리 도구 작동이 실패할 수 있습니다.',
            impactEn: 'Breaks system telemetry queries and hardware monitoring utilities.',
            recommendedFixKey: 'resetWMI',
            needsReboot: doesFixRequireReboot('resetWMI'),
            safeToBatch: false,
            estimatedSec: 12
          });
        }
      }

      // 10. Windows Recovery Environment (WinRE)
      const winreDisabled = data.winreEnabled === false;
      checks.push({
        id: 'chk_winre_status',
        labelKo: 'Windows 복구 환경(WinRE) 활성 상태 (심층)',
        labelEn: 'Windows Recovery Environment (WinRE) (Deep)',
        measuredKo: winreDisabled ? '비활성(Disabled)' : 'Enabled (복구 이미지 활성)',
        measuredEn: winreDisabled ? 'Disabled' : 'Enabled',
        status: winreDisabled ? 'warning' : 'passed',
        deepOnly: true
      });
      if (winreDisabled) {
        issues.push({
          id: 'int_winre_disabled',
          domain: 'integrity_disk',
          severity: 'warning',
          titleKo: 'Windows 복구 환경(WinRE)이 비활성화되어 부팅 복구 모드를 사용할 수 없습니다',
          titleEn: 'Windows Recovery Environment (WinRE) is disabled',
          evidenceKo: 'reagentc /info 결과: Windows RE status = Disabled',
          evidenceEn: 'reagentc /info reported Windows RE Disabled',
          impactKo: '시동 복구·안전 모드 진입 및 누적 보안 패치 설치가 실패할 수 있습니다.',
          impactEn: 'Prevents Safe Mode boot recovery and may break BitLocker/WinRE updates.',
          recommendedFixKey: 'fixWinRE',
          needsReboot: doesFixRequireReboot('fixWinRE'),
          safeToBatch: true,
          estimatedSec: 5
        });
      }

      // 11. Windows Activation / License
      const unlicensed = data.osLicensed === false;
      checks.push({
        id: 'chk_os_activation',
        labelKo: 'Windows 정품 인증 및 라이선스 서비스 (심층)',
        labelEn: 'Windows Activation & License Status (Deep)',
        measuredKo: unlicensed ? '미인증 / 알림 모드' : '정품 인증됨 (Licensed)',
        measuredEn: unlicensed ? 'Unlicensed / Notification' : 'Licensed',
        status: unlicensed ? 'warning' : 'passed',
        deepOnly: true
      });
      if (unlicensed) {
        issues.push({
          id: 'int_activation_unlicensed',
          domain: 'integrity_disk',
          severity: 'info',
          titleKo: 'Windows 정품 인증 상태가 비정상 또는 대기 중입니다 (sppsvc 점검 권장)',
          titleEn: 'Windows activation state is unlicensed or pending verification',
          evidenceKo: 'SoftwareLicensingProduct LicenseStatus != 1',
          evidenceEn: 'SoftwareLicensingProduct reported non-licensed status',
          impactKo: '개인 설정 잠금 및 우측 하단 정품 인증 워터마크가 표시될 수 있습니다.',
          impactEn: 'Blocks personalization features and shows activation notices.',
          recommendedFixKey: 'fixActivation',
          needsReboot: doesFixRequireReboot('fixActivation'),
          safeToBatch: true,
          estimatedSec: 4
        });
      }

      // 12. SSD/NVMe Wear, Temperature & Media Errors (Get-StorageReliabilityCounter)
      const wear = Number(data.diskWearMax ?? -1);
      const errTot = Number(data.diskErrTotal || 0);
      const tempMax = Number(data.diskTempMax || 0);
      const storageDegraded = wear >= 85 || errTot > 0 || tempMax >= 70;
      checks.push({
        id: 'chk_storage_reliability',
        labelKo: 'SSD/NVMe 마모도 · 온도 · 미디어 오류 카운터 (심층)',
        labelEn: 'SSD/NVMe Wear, Temperature & Media Errors (Deep)',
        measuredKo:
          wear >= 0
            ? `마모 ${wear}%${tempMax > 0 ? ` · ${tempMax}°C` : ''}${errTot > 0 ? ` · 오류 ${errTot}건` : ''}`
            : errTot > 0
            ? `미디어 오류 ${errTot}건`
            : '정상 (카운터 양호)',
        measuredEn:
          wear >= 0
            ? `Wear ${wear}%${tempMax > 0 ? ` · ${tempMax}°C` : ''}${errTot > 0 ? ` · ${errTot} errors` : ''}`
            : errTot > 0
            ? `${errTot} media error(s)`
            : 'Healthy',
        status: storageDegraded ? 'warning' : 'passed',
        deepOnly: true
      });
      if (storageDegraded) {
        issues.push({
          id: 'int_storage_wear_or_err',
          domain: 'integrity_disk',
          severity: wear >= 92 || errTot > 5 ? 'critical' : 'warning',
          titleKo: '저장장치 SSD 마모도/온도 상승 또는 읽기·쓰기 미디어 오류가 감지되었습니다',
          titleEn: 'Storage drive wear/temperature elevation or media errors detected',
          evidenceKo: `Wear=${wear >= 0 ? `${wear}%` : 'N/A'}, Temp=${tempMax}°C, R/W Errors=${errTot}`,
          evidenceEn: `Wear=${wear >= 0 ? `${wear}%` : 'N/A'}, Temp=${tempMax}°C, Errors=${errTot}`,
          impactKo: '저장장치 노후화·발열이나 미디어 오류는 OS 파일 손상과 데이터 유실로 이어질 수 있습니다.',
          impactEn: 'Degraded flash blocks or controller errors risk OS file corruption.',
          recommendedFixKey: 'sfc',
          needsReboot: doesFixRequireReboot('sfc'),
          safeToBatch: false,
          estimatedSec: 45
        });
      }

      // 13. NTFS / Disk / Storage Controller Error Events
      const ctrlEvts = Number(data.ntfsCtrlEvtCount || 0);
      checks.push({
        id: 'chk_ntfs_controller_evts',
        labelKo: 'NTFS 파일시스템 · 스토리지 컨트롤러 오류 이벤트 (심층)',
        labelEn: 'NTFS & Storage Controller Fault Events (Deep)',
        measuredKo: ctrlEvts > 0 ? `${ctrlEvts}건 (${data.ntfsCtrlSample || 'NTFS/Disk'})` : '0건 (안정)',
        measuredEn: ctrlEvts > 0 ? `${ctrlEvts} event(s) (${data.ntfsCtrlSample || 'Disk'})` : '0 errors',
        status: ctrlEvts > 0 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (ctrlEvts > 0) {
        issues.push({
          id: 'int_ntfs_controller_faults',
          domain: 'integrity_disk',
          severity: 'warning',
          titleKo: `NTFS/디스크/NVMe 컨트롤러 오류 이벤트(${ctrlEvts}건)가 기록되었습니다`,
          titleEn: `${ctrlEvts} NTFS/disk/storage controller error(s) logged in last 14 days`,
          evidenceKo: `${data.ntfsCtrlSample || 'Ntfs/Disk'} 포함 ${ctrlEvts}건`,
          evidenceEn: `${ctrlEvts} storage/NTFS errors (${data.ntfsCtrlSample || 'Disk'})`,
          impactKo: '디스크 케이블 접촉 불량, NVMe 타임아웃 또는 NTFS 구조 손상의 신호일 수 있습니다.',
          impactEn: 'Indicates potential NTFS corruption, bad blocks, or NVMe bus timeouts.',
          recommendedFixKey: 'sfc',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 45
        });
      }

      // 14. BCD Boot Loader Flags (testsigning / nointegritychecks / recoveryenabled)
      const bcdTestSign = Boolean(data.bcdTestSigning);
      const bcdNoInteg = Boolean(data.bcdNoIntegrity);
      const bcdRecOff = Boolean(data.bcdRecoveryOff);
      const bcdFlags: string[] = [];
      if (bcdTestSign) bcdFlags.push('testsigning=Yes');
      if (bcdNoInteg) bcdFlags.push('nointegritychecks=Yes');
      if (bcdRecOff) bcdFlags.push('recoveryenabled=No');
      checks.push({
        id: 'chk_bcd_boot_config',
        labelKo: 'BCD 부트로더 보안 · 자동 복구 플래그 (심층)',
        labelEn: 'BCD Boot Loader Security & Recovery Flags (Deep)',
        measuredKo: bcdFlags.length > 0 ? bcdFlags.join(', ') : '정상 (표준 부팅 플래그)',
        measuredEn: bcdFlags.length > 0 ? bcdFlags.join(', ') : 'Standard Boot Flags',
        status: bcdFlags.length > 0 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (bcdRecOff) {
        issues.push({
          id: 'int_bcd_recovery_disabled',
          domain: 'integrity_disk',
          severity: 'warning',
          titleKo: 'BCD 부트 구성에서 시동 자동 복구(recoveryenabled)가 비활성화되어 있습니다',
          titleEn: 'Windows boot auto-recovery (recoveryenabled=No) is disabled in BCD',
          evidenceKo: 'bcdedit /enum {current} -> recoveryenabled = No',
          evidenceEn: 'bcdedit /enum {current} reported recoveryenabled No',
          impactKo: '연속 부팅 실패 시 자동 복구 화면(WinRE) 진입이 차단됩니다.',
          impactEn: 'Prevents automatic recovery menu entry after boot failures.',
          recommendedFixKey: 'fixWinRE',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      } else if (bcdTestSign || bcdNoInteg) {
        issues.push({
          id: 'int_bcd_security_relaxed',
          domain: 'integrity_disk',
          severity: 'warning',
          titleKo: `BCD 커널 무결성/테스트 서명 플래그(${bcdFlags.join(', ')})가 완화되어 있습니다`,
          titleEn: `BCD integrity/testsigning flag enabled (${bcdFlags.join(', ')})`,
          evidenceKo: `bcdedit /enum {current}: ${bcdFlags.join(', ')}`,
          evidenceEn: `bcdedit flags: ${bcdFlags.join(', ')}`,
          impactKo: '미서명 드라이버 로드 허용 상태로 보안 게임(안티치트) 실행 차단 또는 커널 불안정을 유발할 수 있습니다.',
          impactEn: 'Allows unsigned kernel drivers and can trigger anti-cheat or boot blocks.',
          recommendedFixKey: 'sfc',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 45
        });
      }

      // 15. System Restore Shadow Copies (Win32_ShadowCopy)
      const scCount = Number(data.shadowCopyCnt || 0);
      checks.push({
        id: 'chk_shadow_restore_points',
        labelKo: '시스템 복원 지점(VSS 섀도 복사본, 심층)',
        labelEn: 'System Restore Points (Win32_ShadowCopy, Deep)',
        measuredKo: scCount > 0 ? `복원 지점 ${scCount}개 확보됨` : '0개 (복원 지점 없음)',
        measuredEn: scCount > 0 ? `${scCount} snapshot(s)` : '0 snapshots',
        status: scCount === 0 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (scCount === 0) {
        issues.push({
          id: 'int_no_restore_points',
          domain: 'integrity_disk',
          severity: 'info',
          titleKo: '현재 생성된 시스템 복원 지점(VSS 섀도 복사본)이 0개입니다',
          titleEn: 'No System Restore points (VSS snapshots) are available',
          evidenceKo: 'Win32_ShadowCopy 조회 결과: 0개',
          evidenceEn: 'Win32_ShadowCopy returned 0 snapshots',
          impactKo: '드라이버나 레지스트리 복구 작업 전 문제 발생 시 이전 정상 상태로 되돌릴 안전망이 없습니다.',
          impactEn: 'Leaves no rollback safety net prior to system or driver repairs.',
          recommendedFixKey: 'createRestorePoint',
          needsReboot: false,
          safeToBatch: false,
          estimatedSec: 12
        });
      }

      // 16. NTFS Volume Dirty Bit Check
      const isDirty = Boolean(data.ntfsDirty);
      checks.push({
        id: 'chk_ntfs_dirty_bit',
        labelKo: '시스템 볼륨 NTFS Dirty 비트 상태 (심층)',
        labelEn: 'OS Volume NTFS Dirty Bit (Deep)',
        measuredKo: isDirty ? 'Dirty 플래그 설정됨 (무결성 검사 필요)' : 'Clean (정상)',
        measuredEn: isDirty ? 'Dirty bit set' : 'Clean',
        status: isDirty ? 'failed' : 'passed',
        deepOnly: true
      });
      if (isDirty) {
        issues.push({
          id: 'int_ntfs_dirty_flag',
          domain: 'integrity_disk',
          severity: 'critical',
          titleKo: '시스템 드라이브에 NTFS Dirty 플래그가 설정되어 파일시스템 복구가 필요합니다',
          titleEn: 'NTFS Dirty Bit is set on the Windows volume',
          evidenceKo: 'fsutil dirty query 결과: Volume is Dirty',
          evidenceEn: 'fsutil dirty query reported Volume is Dirty',
          impactKo: '비정상 종료 후 파일 시스템 인덱스가 손상된 상태로, 부팅 시 chkdsk가 요구됩니다.',
          impactEn: 'Indicates unclean filesystem metadata requiring SFC/DISM and CHKDSK.',
          recommendedFixKey: 'dism',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 90
        });
      }
    }
  } else {
    checks.push({
      id: 'chk_live_probe_status',
      labelKo: '시스템 파일 · 디스크 무결성 프로브',
      labelEn: 'System Integrity & Disk Probe',
      measuredKo: res.error || '진단 프로브 응답 파싱 실패 (PowerShell 실행 확인 필요)',
      measuredEn: res.error || 'Diagnostic probe failed (check PowerShell availability)',
      status: 'warning'
    });
  }

  return {
    domain: 'integrity_disk',
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    durationMs: Date.now() - startedAt
  };
};

// 6. Performance, Boot, Cache & Power
const scanPerfAndPowerLive = async (depth: ScanDepth): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    $userTemp = [math]::Round(((Get-ChildItem "$env:TEMP" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
    $winTemp = [math]::Round(((Get-ChildItem "$env:WINDIR\\Temp" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
    $prefetchMb = 0
    if (Test-Path "$env:WINDIR\\Prefetch") {
      $prefetchMb = [math]::Round(((Get-ChildItem "$env:WINDIR\\Prefetch" -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
    }
    $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2) } else { "C:" }
    $hiberGb = 0
    if (Test-Path "$sysDrv\\hiberfil.sys") {
      $hiberGb = [math]::Round(((Get-Item "$sysDrv\\hiberfil.sys" -Force).Length) / 1GB, 1)
    }
    $tdr = (Get-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "TdrDelay").TdrDelay
    $sysMain = Get-Service -Name "SysMain"
    $powerLine = (powercfg /getactivescheme | Out-String).Trim()
    $isPowerSaver = ($powerLine -match "Power saver|절전|a1841308-3541-4fab-bc81-f71556f20b4a")
    $usbQuery = (powercfg /query SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bea1222653 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 | Out-String)
    $usbSuspendEnabled = ($usbQuery -match "0x00000001")
    $hasBattery = @(Get-CimInstance Win32_Battery).Count -gt 0
    $hiberboot = (Get-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" -Name "HiberbootEnabled").HiberbootEnabled
    $uptimeHrs = 0
    try {
      $osUp = Get-CimInstance Win32_OperatingSystem
      if ($osUp.LastBootUpTime) { $uptimeHrs = [math]::Round(((Get-Date) - $osUp.LastBootUpTime).TotalHours, 1) }
    } catch {}

    $dxMb = 0
    $startupCount = 0
    $ramUsedPct = 0
    $commitPct = 0
    $bootDelayMs = 0
    $bootSlowApp = ""
    if ("${depth}" -eq "deep") {
      if (Test-Path "$env:LOCALAPPDATA\\D3DSCache") {
        $dxMb = [math]::Round(((Get-ChildItem "$env:LOCALAPPDATA\\D3DSCache" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $startupCount = @(Get-CimInstance Win32_StartupCommand).Count
      $osMem = Get-CimInstance Win32_OperatingSystem
      if ($osMem.TotalVisibleMemorySize -gt 0) {
        $ramUsedPct = [math]::Round((($osMem.TotalVisibleMemorySize - $osMem.FreePhysicalMemory) / $osMem.TotalVisibleMemorySize) * 100, 0)
      }
      if ($osMem.TotalVirtualMemorySize -gt 0) {
        $commitPct = [math]::Round((($osMem.TotalVirtualMemorySize - $osMem.FreeVirtualMemory) / $osMem.TotalVirtualMemorySize) * 100, 0)
      }
      $sinceBoot = (Get-Date).AddDays(-7)
      ${psDateFilterPrelude('$perfCutoff', getEffectiveDomainEventCutoff('perf_power').bootPerfCutoffIso)}
      $bootExcludedCount = 0
      $bootEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-Diagnostics-Performance/Operational'; Id=100; StartTime=$sinceBoot } -MaxEvents 6)
      $degEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-Diagnostics-Performance/Operational'; Id=101,102,103; StartTime=$sinceBoot } -MaxEvents 6)
      if ($perfCutoff -ne $null) {
        $effectiveBootTimeCutoff = if ($osMem -and $osMem.LastBootUpTime -and $osMem.LastBootUpTime -gt $perfCutoff) {
          $osMem.LastBootUpTime.AddMinutes(-1)
        } else {
          $perfCutoff
        }
        $bootExcludedCount += @($bootEvtsAll | Where-Object { $_.TimeCreated -le $effectiveBootTimeCutoff }).Count
        $bootEvts = @($bootEvtsAll | Where-Object { $_.TimeCreated -gt $effectiveBootTimeCutoff })
        $bootExcludedCount += @($degEvtsAll | Where-Object { $_.TimeCreated -le $effectiveBootTimeCutoff }).Count
        $degEvts = @($degEvtsAll | Where-Object { $_.TimeCreated -gt $effectiveBootTimeCutoff })
      } else {
        $bootEvts = $bootEvtsAll
        $degEvts = $degEvtsAll
      }
      if ($bootEvts.Count -gt 0) {
        try {
          $bXml = [xml]$bootEvts[0].ToXml()
          $bootTimeNode = $bXml.Event.EventData.Data | Where-Object { $_.Name -eq 'BootTime' } | Select-Object -First 1
          if ($bootTimeNode) { $bootDelayMs = [int64]$bootTimeNode.'#text' }
        } catch {}
      }
      if ($degEvts.Count -gt 0) {
        $bootSlowApp = ($degEvts[0].Message -split "[\\r\\n]+" | Select-Object -First 1).Trim()
        if ($bootSlowApp.Length -gt 75) { $bootSlowApp = $bootSlowApp.Substring(0, 75) + '...' }
      }
      $relScore = $null
      try {
        $relRow = Get-CimInstance Win32_ReliabilityStabilityMetrics | Sort-Object TimeGenerated -Descending | Select-Object -First 1
        if ($relRow -and $null -ne $relRow.SystemStabilityIndex) {
          $relScore = [math]::Round([double]$relRow.SystemStabilityIndex, 1)
        }
      } catch {}
      $batteryWearPct = $null
      if ($hasBattery) {
        try {
          $bDes = (Get-CimInstance -Namespace "root\\WMI" -ClassName BatteryStaticData | Select-Object -First 1).DesignedCapacity
          $bFull = (Get-CimInstance -Namespace "root\\WMI" -ClassName BatteryFullChargedCapacity | Select-Object -First 1).FullChargedCapacity
          if ($bDes -gt 0 -and $bFull -gt 0) {
            $batteryWearPct = [math]::Min(100, [math]::Round(($bFull / $bDes) * 100, 0))
          }
        } catch {}
      }
      $lastWakeSrc = ""
      $powerReqBlockers = 0
      $powerReqSample = ""
      try {
        $lw = (powercfg /lastwake 2>&1 | Out-String)
        $lwLine = ($lw -split "[\\r\\n]+" | Where-Object { $_ -match "Description|설명|Friendly Name|친숙한 이름" } | Select-Object -First 1)
        if ($lwLine) { $lastWakeSrc = ($lwLine -replace '^[^:：]+[:：]\\s*', '').Trim() }
        $pr = (powercfg /requests 2>&1 | Out-String)
        $inSec = ""
        foreach ($pl in ($pr -split "[\\r\\n]+")) {
          $pt = $pl.Trim()
          if ($pt -match "^(DISPLAY|SYSTEM|AWAYMODE):$") { $inSec = $Matches[1]; continue }
          if ($pt -match "^(EXECUTION|PERFBOOST|ACTIVELOCKSCREEN):$") { $inSec = ""; continue }
          if (($inSec -eq "DISPLAY" -or $inSec -eq "SYSTEM") -and $pt -and $pt -notmatch "^(None\\.?|없음\\.?)$" -and $pt -notmatch "^\\[") {
            $powerReqBlockers += 1
            if (-not $powerReqSample) { $powerReqSample = "$($inSec): $pt" }
          }
        }
      } catch {}
    }

    @{
      sysDrv = $sysDrv
      tempMb = ($userTemp + $winTemp)
      prefetchMb = $prefetchMb
      hiberGb = $hiberGb
      hasBattery = $hasBattery
      hiberboot = if ($null -eq $hiberboot) { 0 } else { [int]$hiberboot }
      uptimeHrs = $uptimeHrs
      tdrDelay = if ($null -eq $tdr) { 0 } else { [int]$tdr }
      sysMainStatus = if ($sysMain) { [string]$sysMain.Status } else { "Missing" }
      isPowerSaver = $isPowerSaver
      powerLine = $powerLine
      usbSuspendEnabled = $usbSuspendEnabled
      dxMb = $dxMb
      startupCount = $startupCount
      ramUsedPct = $ramUsedPct
      commitPct = $commitPct
      bootDelayMs = $bootDelayMs
      bootSlowApp = $bootSlowApp
      bootExcludedCount = $bootExcludedCount
      relScore = $relScore
      batteryWearPct = $batteryWearPct
      lastWakeSrc = $lastWakeSrc
      powerReqBlockers = $powerReqBlockers
      powerReqSample = $powerReqSample
    } | ConvertTo-Json -Depth 3 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:PerfAndPower');
  const data = extractJson(res.output);
  const issues: ScanIssue[] = [];
  const checks: ScanCheckDetail[] = [];

  if (data) {
    // 1. Temp files
    const tempMb = Number(data.tempMb || 0);
    checks.push({
      id: 'chk_temp_mb',
      labelKo: 'Windows 임시 폴더 (%TEMP% + Temp)',
      labelEn: 'Windows Temp Folders',
      measuredKo: `${tempMb} MB`,
      measuredEn: `${tempMb} MB`,
      status: tempMb > 512 ? 'warning' : 'passed'
    });
    if (tempMb > 512) {
      issues.push({
        id: 'perf_temp_bloat',
        domain: 'perf_power',
        severity: 'warning',
        titleKo: `시스템 임시 파일이 ${tempMb} MB 누적되어 정리가 필요합니다`,
        titleEn: `${tempMb} MB of Windows temporary files accumulated`,
        evidenceKo: `%TEMP% + C:\\Windows\\Temp 합계: ${tempMb} MB (권장 임계값 512 MB 초과)`,
        evidenceEn: `Combined Temp folders: ${tempMb} MB (exceeds 512 MB threshold)`,
        impactKo: '디스크 공간 낭비와 설치/압축 해제 작업의 지연 또는 충돌을 유발할 수 있습니다.',
        impactEn: 'Wastes disk space and slows down installer extraction.',
        recommendedFixKey: 'clearTemp',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 6
      });
    }

    // 2. Prefetch
    const prefetchMb = Number(data.prefetchMb || 0);
    checks.push({
      id: 'chk_prefetch',
      labelKo: 'Prefetch 프리패치 캐시',
      labelEn: 'Windows Prefetch Cache',
      measuredKo: `${prefetchMb} MB`,
      measuredEn: `${prefetchMb} MB`,
      status: prefetchMb > 180 ? 'warning' : 'passed'
    });
    if (prefetchMb > 180) {
      issues.push({
        id: 'perf_prefetch_bloat',
        domain: 'perf_power',
        severity: 'info',
        titleKo: `오래된 Prefetch 캐시(${prefetchMb} MB)가 과도하게 누적됨`,
        titleEn: `Oversized Prefetch cache (${prefetchMb} MB)`,
        evidenceKo: `C:\\Windows\\Prefetch 크기: ${prefetchMb} MB`,
        evidenceEn: `C:\\Windows\\Prefetch size: ${prefetchMb} MB`,
        impactKo: '삭제된 옛 프로그램의 프리패치 잔재로 부팅 및 앱 로딩 최적화가 저하됩니다.',
        impactEn: 'Stale prefetch entries degrade launch prediction efficiency.',
        recommendedFixKey: 'clearPrefetch',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 3. Sleep-wake TdrDelay
    const tdrDelay = Number(data.tdrDelay || 0);
    checks.push({
      id: 'chk_tdr_delay',
      labelKo: '절전 복귀 GPU 타임아웃 가드 (TdrDelay)',
      labelEn: 'GPU Sleep-Wake TdrDelay Guard',
      measuredKo: tdrDelay >= 8 ? `${tdrDelay}초 (보호 적용됨)` : `${tdrDelay || 2}초 (기본값)`,
      measuredEn: tdrDelay >= 8 ? `${tdrDelay}s (Guarded)` : `${tdrDelay || 2}s (Default)`,
      status: tdrDelay < 8 ? 'warning' : 'passed'
    });
    if (tdrDelay < 8) {
      issues.push({
        id: 'perf_sleep_tdr',
        domain: 'perf_power',
        severity: 'info',
        titleKo: '절전 모드 복귀 시 GPU 드라이버 타임아웃(TdrDelay) 완화 설정이 미적용됨',
        titleEn: 'Sleep-wake GPU driver timeout guard (TdrDelay) not configured',
        evidenceKo: `현재 GraphicsDrivers\\TdrDelay: ${tdrDelay || '기본값(2초)'} — 절전 깨어남 블랙스크린 예방 권장`,
        evidenceEn: `GraphicsDrivers\\TdrDelay: ${tdrDelay || 'Default (2s)'}`,
        impactKo: '절전 모드에서 복귀할 때 화면이 켜지지 않거나 드라이버가 응답을 멈추는 현상을 완화합니다.',
        impactEn: 'Helps prevent black screens and GPU TDR freezes after sleep wake.',
        recommendedFixKey: 'fixSleepWakeBug',
        needsReboot: true,
        safeToBatch: true,
        estimatedSec: 5
      });
    }

    // 4. USB Selective Suspend
    const usbSus = Boolean(data.usbSuspendEnabled);
    checks.push({
      id: 'chk_usb_suspend',
      labelKo: 'USB 선택적 절전 전원 정책',
      labelEn: 'USB Selective Suspend Policy',
      measuredKo: usbSus ? '절전 활성 (연결 끊김 가능)' : '비활성 (안정)',
      measuredEn: usbSus ? 'Enabled (May drop USB)' : 'Disabled (Stable)',
      status: usbSus && !data.hasBattery ? 'warning' : 'passed'
    });
    if (usbSus && !data.hasBattery) {
      issues.push({
        id: 'perf_usb_suspend',
        domain: 'perf_power',
        severity: 'info',
        titleKo: '데스크톱 환경에서 USB 선택적 절전 모드가 켜져 있어 포트 끊김 가능성이 있습니다',
        titleEn: 'USB Selective Suspend enabled on desktop power profile',
        evidenceKo: '전원 계획 USB 선택적 일시 중단 설정 = Enabled (0x1)',
        evidenceEn: 'Active power plan USB selective suspend = Enabled',
        impactKo: '외장 DAC, 마우스, 무선 동글이 유휴 상태 후 절전 해제 시 응답을 멈출 수 있습니다.',
        impactEn: 'Can cause USB audio interfaces, mice, and dongles to disconnect randomly.',
        recommendedFixKey: 'disableUsbSelectiveSuspend',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    // 5. SysMain
    checks.push({
      id: 'chk_sysmain',
      labelKo: 'SysMain 앱 실행 가속 서비스',
      labelEn: 'SysMain Prefetch Service',
      measuredKo: data.sysMainStatus || 'Unknown',
      measuredEn: data.sysMainStatus || 'Unknown',
      status: data.sysMainStatus === 'Stopped' ? 'warning' : 'passed'
    });
    if (data.sysMainStatus === 'Stopped') {
      issues.push({
        id: 'perf_sysmain_stopped',
        domain: 'perf_power',
        severity: 'info',
        titleKo: '앱 실행 가속(SysMain) 서비스가 중지되어 있습니다',
        titleEn: 'SysMain prefetch optimization service is stopped',
        evidenceKo: `SysMain 서비스 상태: ${data.sysMainStatus}`,
        evidenceEn: `SysMain status: ${data.sysMainStatus}`,
        impactKo: '자주 쓰는 앱의 메모리 사전 로딩이 비활성화되어 초기 실행 반응이 느려질 수 있습니다.',
        impactEn: 'Disables intelligent memory preloading for frequent apps.',
        recommendedFixKey: 'fixSysMain',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    // 6. Active Power Plan
    checks.push({
      id: 'chk_power_plan',
      labelKo: '활성 전원 관리 옵션',
      labelEn: 'Active Power Plan',
      measuredKo: data.isPowerSaver ? '절전 모드 (성능 제한)' : '균형/고성능 정상',
      measuredEn: data.isPowerSaver ? 'Power Saver (Throttled)' : 'Balanced/Performance',
      status: data.isPowerSaver ? 'warning' : 'passed'
    });
    if (data.isPowerSaver) {
      issues.push({
        id: 'perf_power_saver',
        domain: 'perf_power',
        severity: 'warning',
        titleKo: '현재 전원 옵션이 [절전]으로 설정되어 CPU/응답 속도가 제한되고 있습니다',
        titleEn: 'System is throttled by Power Saver scheme',
        evidenceKo: `활성 전원 계획: ${data.powerLine || 'Power saver'}`,
        evidenceEn: `Active scheme: ${data.powerLine || 'Power saver'}`,
        impactKo: 'CPU 클럭 제한 및 USB 장치 반응 저하로 전반적 시스템 체감 속도가 느려집니다.',
        impactEn: 'Caps CPU frequency and increases UI/peripheral latency.',
        recommendedFixKey: 'enableUltimatePerformance',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 7. Hibernation file (hiberfil.sys)
    const hiberGb = Number(data.hiberGb || 0);
    const hiberBloat = hiberGb >= 4 && !data.hasBattery;
    checks.push({
      id: 'chk_hiberfil',
      labelKo: '최대 절전 파일 점유 (hiberfil.sys)',
      labelEn: 'Hibernation File Footprint (hiberfil.sys)',
      measuredKo: hiberGb > 0 ? `${hiberGb} GB` : '비활성 (0 GB)',
      measuredEn: hiberGb > 0 ? `${hiberGb} GB` : 'Disabled (0 GB)',
      status: hiberBloat ? 'warning' : 'passed'
    });
    if (hiberBloat) {
      issues.push({
        id: 'perf_hiberfil_bloat',
        domain: 'perf_power',
        severity: 'info',
        titleKo: `데스크톱 PC에서 최대 절전 파일(hiberfil.sys)이 ${hiberGb} GB를 차지 중입니다`,
        titleEn: `hiberfil.sys occupying ${hiberGb} GB on desktop system`,
        evidenceKo: `${data.sysDrv || 'C:'}\\hiberfil.sys 용량: ${hiberGb} GB (배터리 없는 데스크톱 환경)`,
        evidenceEn: `${data.sysDrv || 'C:'}\\hiberfil.sys size: ${hiberGb} GB (No battery detected)`,
        impactKo: `사용하지 않는 최대 절전 이미지를 끄면 즉시 수 GB의 ${data.sysDrv || 'C:'} SSD 공간을 회수할 수 있습니다.`,
        impactEn: `Disabling unused hibernation immediately reclaims gigabytes on ${data.sysDrv || 'C:'}.`,
        recommendedFixKey: 'disableHibernation',
        needsReboot: doesFixRequireReboot('disableHibernation'),
        safeToBatch: false,
        estimatedSec: 4
      });
    }

    // 8. Fast Startup (HiberbootEnabled) conflict check
    const hiberbootOn = Number(data.hiberboot || 0) === 1;
    const fastStartupWarn = hiberbootOn && Number(data.uptimeHrs || 0) >= 72;
    checks.push({
      id: 'chk_fast_startup',
      labelKo: '빠른 시작(HiberbootEnabled) 커널 상태 유지 충돌',
      labelEn: 'Fast Startup (HiberbootEnabled) Session Check',
      measuredKo: hiberbootOn
        ? fastStartupWarn
          ? `활성 (가동시간 ${data.uptimeHrs}h 누적)`
          : '활성 (정상)'
        : '비활성 (클린 부팅)',
      measuredEn: hiberbootOn
        ? fastStartupWarn
          ? `Enabled (${data.uptimeHrs}h uptime)`
          : 'Enabled'
        : 'Disabled (Clean Boot)',
      status: fastStartupWarn ? 'warning' : 'passed'
    });
    if (fastStartupWarn) {
      issues.push({
        id: 'perf_fast_startup_conflict',
        domain: 'perf_power',
        severity: 'info',
        titleKo: `빠른 시작(Hiberboot) 활성 상태에서 가동 시간(${data.uptimeHrs}시간)이 누적되어 드라이버 충돌 위험이 있습니다`,
        titleEn: `Fast Startup enabled with ${data.uptimeHrs}h accumulated kernel uptime`,
        evidenceKo: `HiberbootEnabled = 1 · 실제 커널 재초기화 없이 ${data.uptimeHrs}시간 경과`,
        evidenceEn: `HiberbootEnabled = 1 · ${data.uptimeHrs}h since full cold kernel reset`,
        impactKo: '빠른 시작을 비활성화하면 전원 종료 시 드라이버와 커널 상태가 매번 깨끗하게 초기화됩니다.',
        impactEn: 'Disabling Fast Startup ensures clean driver/kernel reinitialization on shutdown.',
        recommendedFixKey: 'disableFastStartup',
        needsReboot: doesFixRequireReboot('disableFastStartup'),
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    if (depth === 'deep') {
      // 8. DirectX Shader Cache
      const dxMb = Number(data.dxMb || 0);
      checks.push({
        id: 'chk_dx_cache',
        labelKo: 'DirectX 셰이더 캐시 (심층)',
        labelEn: 'DirectX Shader Cache (Deep)',
        measuredKo: `${dxMb} MB`,
        measuredEn: `${dxMb} MB`,
        status: dxMb > 512 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (dxMb > 512) {
        issues.push({
          id: 'perf_dx_bloat',
          domain: 'perf_power',
          severity: 'info',
          titleKo: `DirectX 셰이더 캐시(${dxMb} MB)가 비대해져 그래픽 스터터링 유발 가능`,
          titleEn: `Bloated DirectX shader cache (${dxMb} MB)`,
          evidenceKo: `D3DSCache 폴더 크기: ${dxMb} MB`,
          evidenceEn: `D3DSCache size: ${dxMb} MB`,
          impactKo: '드라이버 업데이트 이후 남은 구형 셰이더 캐시로 게임/그래픽 프레임 드랍이 생길 수 있습니다.',
          impactEn: 'Stale compiled shaders can cause frame hitches after GPU updates.',
          recommendedFixKey: 'clearDirectXCache',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }

      // 9. Startup Programs & Memory Pressure
      const startupCnt = Number(data.startupCount || 0);
      const ramPct = Number(data.ramUsedPct || 0);
      const pressureHigh = startupCnt >= 14 || ramPct >= 86;
      checks.push({
        id: 'chk_startup_pressure',
        labelKo: '시작 프로그램 및 백그라운드 메모리 점유 (심층)',
        labelEn: 'Startup Apps & Memory Pressure (Deep)',
        measuredKo: `시작 항목 ${startupCnt}개 · RAM ${ramPct}%`,
        measuredEn: `${startupCnt} startup items · ${ramPct}% RAM`,
        status: pressureHigh ? 'warning' : 'passed',
        deepOnly: true
      });
      if (pressureHigh) {
        issues.push({
          id: 'perf_startup_pressure',
          domain: 'perf_power',
          severity: 'info',
          titleKo: `시작 항목(${startupCnt}개) 또는 메모리 점유(${ramPct}%)가 높아 최적화가 권장됩니다`,
          titleEn: `Elevated startup load (${startupCnt}) or RAM saturation (${ramPct}%)`,
          evidenceKo: `등록된 시작 항목 ${startupCnt}개 · 현재 RAM 사용률 ${ramPct}%`,
          evidenceEn: `${startupCnt} startup entries · ${ramPct}% physical memory used`,
          impactKo: '로그인 직후 체감 속도가 느려지고 불필요한 백그라운드 앱이 배터리를 소모합니다.',
          impactEn: 'Slows desktop responsiveness after login and wastes memory.',
          recommendedFixKey: 'disableBackgroundApps',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }

      // 10. Virtual Memory Pagefile Pressure
      const commitPct = Number(data.commitPct || 0);
      checks.push({
        id: 'chk_pagefile_pressure',
        labelKo: '가상 메모리(Pagefile) 커밋 점유율 (심층)',
        labelEn: 'Virtual Memory Commit Load (Deep)',
        measuredKo: `${commitPct}% 사용 중`,
        measuredEn: `${commitPct}% committed`,
        status: commitPct >= 88 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (commitPct >= 88) {
        issues.push({
          id: 'int_pagefile_high',
          domain: 'perf_power',
          severity: 'info',
          titleKo: `가상 메모리 커밋 사용률(${commitPct}%)이 높아 메모리 파편화 정리가 권장됩니다`,
          titleEn: `High virtual memory commit load (${commitPct}%)`,
          evidenceKo: `시스템 가상 메모리 사용률: ${commitPct}% (권장 88% 미만)`,
          evidenceEn: `Virtual memory committed: ${commitPct}%`,
          impactKo: '장시간 사용으로 커진 페이지파일 잠금을 종료 시 정리하여 메모리 효율을 높일 수 있습니다.',
          impactEn: 'High commit load slows app switching and allocation.',
          recommendedFixKey: 'clearPagefileOnShutdown',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 3
        });
      }

      // 11. Boot Performance & Delay Events
      const bootSec = Math.round(Number(data.bootDelayMs || 0) / 100) / 10;
      const bootExcludedCount = Number(data.bootExcludedCount || 0);
      const bootSlow = bootSec >= 45;
      checks.push({
        id: 'chk_boot_delay_evt',
        labelKo: 'Windows 부팅 성능 및 지연 이벤트 (심층)',
        labelEn: 'Boot Duration & Degradation Events (Deep)',
        measuredKo:
          bootSec > 0
            ? `최근 부팅 ${bootSec}s${bootSlow ? ' (지연)' : ''}`
            : bootExcludedCount > 0
            ? `지연 0건 (이전 이력 ${bootExcludedCount}건 제외)`
            : '정상 (기록 양호)',
        measuredEn:
          bootSec > 0
            ? `Last boot ${bootSec}s${bootSlow ? ' (Slow)' : ''}`
            : bootExcludedCount > 0
            ? `0 slow (${bootExcludedCount} pre-fix excluded)`
            : 'Nominal',
        status: bootSlow ? 'warning' : 'passed',
        deepOnly: true,
        historicalExcludedCount: bootExcludedCount > 0 ? bootExcludedCount : undefined
      });
      if (bootSlow) {
        issues.push({
          id: 'int_boot_delay',
          domain: 'perf_power',
          severity: 'info',
          titleKo: `최근 부팅 소요 시간(${bootSec}초)이 길어지고 지연 이벤트가 기록됨`,
          titleEn: `Slow Windows boot duration (${bootSec}s) with degradation events`,
          evidenceKo: `Diagnostics-Performance 부팅 시간: ${bootSec}s${data.bootSlowApp ? ` · ${data.bootSlowApp}` : ''}`,
          evidenceEn: `BootTime: ${bootSec}s${data.bootSlowApp ? ` · ${data.bootSlowApp}` : ''}`,
          impactKo: '오래된 프리패치·백그라운드 서비스 초기화 병목으로 부팅 대기 시간이 길어집니다.',
          impactEn: 'Stale prefetch entries and background delays lengthen Windows startup.',
          recommendedFixKey: 'fixSysMain',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }

      // 12. Windows Reliability Stability Index & Battery Health
      const relScore = data.relScore !== null && data.relScore !== undefined ? Number(data.relScore) : null;
      if (relScore !== null) {
        checks.push({
          id: 'chk_reliability_index',
          labelKo: 'Windows 안정성 모니터 지수 (Reliability Index, 심층)',
          labelEn: 'Windows Reliability Stability Index (Deep)',
          measuredKo: `${relScore} / 10.0`,
          measuredEn: `${relScore} / 10.0`,
          status: relScore < 5.0 ? 'warning' : 'passed',
          deepOnly: true
        });
      }
      const batHealth = data.batteryWearPct !== null && data.batteryWearPct !== undefined ? Number(data.batteryWearPct) : null;
      if (data.hasBattery && batHealth !== null) {
        checks.push({
          id: 'chk_battery_health',
          labelKo: '노트북 배터리 잔여 수명 (설계 대비 충전 용량, 심층)',
          labelEn: 'Battery Health vs Design Capacity (Deep)',
          measuredKo: `${batHealth}%`,
          measuredEn: `${batHealth}%`,
          status: batHealth < 60 ? 'warning' : 'passed',
          deepOnly: true
        });
        if (batHealth < 60) {
          issues.push({
            id: 'perf_battery_wear',
            domain: 'perf_power',
            severity: 'info',
            titleKo: `배터리 최대 충전 용량이 설계치 대비 ${batHealth}%로 저하되었습니다`,
            titleEn: `Battery capacity degraded to ${batHealth}% of original design`,
            evidenceKo: `FullChargedCapacity / DesignedCapacity = ${batHealth}%`,
            evidenceEn: `Battery health measured at ${batHealth}%`,
            impactKo: '실사용 시간 급감 및 고부하 시 예기치 않은 전원 차단이 발생할 수 있습니다.',
            impactEn: 'Degraded battery cells shorten runtime and can trigger sudden power-off.',
            recommendedFixKey: 'generateBatteryReport',
            needsReboot: false,
            safeToBatch: false,
            estimatedSec: 4
          });
        }
      }

      // 13. Powercfg LastWake & Active Sleep Blockers
      const wakeBlockers = Number(data.powerReqBlockers || 0);
      const lastWake = String(data.lastWakeSrc || '');
      const blockerSample = String(data.powerReqSample || '');
      checks.push({
        id: 'chk_powercfg_wake_requests',
        labelKo: '절전 해제 원인 · 활성 절전 방해 요청 (powercfg, 심층)',
        labelEn: 'Powercfg LastWake & Sleep Blockers (Deep)',
        measuredKo: wakeBlockers > 0
          ? `절전 차단 ${wakeBlockers}건 (${blockerSample.slice(0, 42)})`
          : lastWake
          ? `차단 0건 · 최근 깨움: ${lastWake.slice(0, 36)}`
          : '절전 차단 요청 0건',
        measuredEn: wakeBlockers > 0
          ? `${wakeBlockers} sleep blocker(s) (${blockerSample.slice(0, 42)})`
          : lastWake
          ? `0 blockers · Last wake: ${lastWake.slice(0, 36)}`
          : '0 sleep blockers',
        status: wakeBlockers > 0 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (wakeBlockers > 0) {
        issues.push({
          id: 'perf_sleep_wake_blocker',
          domain: 'perf_power',
          severity: 'info',
          titleKo: `절전 모드 진입을 막는 활성 전원 요청(${wakeBlockers}건)이 감지되었습니다`,
          titleEn: `${wakeBlockers} active powercfg sleep-blocking request(s) detected`,
          evidenceKo: `powercfg /requests -> ${blockerSample || `${wakeBlockers}건`}`,
          evidenceEn: `powercfg /requests -> ${blockerSample || `${wakeBlockers} active`}`,
          impactKo: '화면 꺼짐·절전 모드 진입이 지연되거나 절전 중 배터리가 빠르게 소모될 수 있습니다.',
          impactEn: 'Prevents display sleep or standby and drains laptop battery.',
          recommendedFixKey: 'fixSleepWakeBug',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
    }
  } else {
    checks.push({
      id: 'chk_live_probe_status',
      labelKo: '성능 · 전원 진단 프로브',
      labelEn: 'Performance & Power Probe',
      measuredKo: res.error || '진단 프로브 응답 파싱 실패 (PowerShell 실행 확인 필요)',
      measuredEn: res.error || 'Diagnostic probe failed (check PowerShell availability)',
      status: 'warning'
    });
  }

  return {
    domain: 'perf_power',
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    durationMs: Date.now() - startedAt
  };
};

// 7. Audio, Bluetooth, Printer & Time
const scanPeripheralsAndAudioLive = async (depth: ScanDepth): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    $svcNames = @("Audiosrv", "bthserv", "Spooler", "w32time", "TabletInputService")
    $svcReport = @{}
    foreach ($n in $svcNames) {
      $s = Get-Service -Name $n
      if ($s) {
        $w = Get-CimInstance Win32_Service -Filter "Name='$n'"
        $svcReport[$n] = @{ Status = [string]$s.Status; StartMode = [string]$w.StartMode }
      } else {
        $svcReport[$n] = @{ Status = "Missing"; StartMode = "None" }
      }
    }
    $btAdapters = @(Get-PnpDevice -Class Bluetooth | Where-Object { $_.Status -eq "OK" -or $_.Status -eq "Error" }).Count
    $spoolJobs = 0
    if (Test-Path "$env:windir\\System32\\spool\\PRINTERS") {
      $spoolJobs = @(Get-ChildItem "$env:windir\\System32\\spool\\PRINTERS" -File).Count
    }
    $printAdminErrors = 0
    if ("${depth}" -eq "deep") {
      try {
        $sincePrint = (Get-Date).AddDays(-7)
        $printAdminErrors = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-PrintService/Admin'; Level=1,2; StartTime=$sincePrint } -MaxEvents 20 -ErrorAction SilentlyContinue).Count
      } catch {}
    }
    @{
      services = $svcReport
      btAdapters = $btAdapters
      spoolJobs = $spoolJobs
      printAdminErrors = $printAdminErrors
    } | ConvertTo-Json -Depth 4 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:PeripheralsAndAudio');
  const data = extractJson(res.output);
  const issues: ScanIssue[] = [];
  const checks: ScanCheckDetail[] = [];

  if (data) {
    const svcs = data.services || {};

    // 1. Audio Service
    const audioStopped = Boolean(svcs.Audiosrv?.Status && svcs.Audiosrv.Status !== 'Running' && svcs.Audiosrv.Status !== 'Missing');
    checks.push({
      id: 'chk_audio_svc',
      labelKo: 'Windows 오디오 서비스 (Audiosrv)',
      labelEn: 'Windows Audio Service (Audiosrv)',
      measuredKo: svcs.Audiosrv?.Status || 'Unknown',
      measuredEn: svcs.Audiosrv?.Status || 'Unknown',
      status: audioStopped ? 'failed' : 'passed'
    });
    if (audioStopped) {
      issues.push({
        id: 'svc_audio_stopped',
        domain: 'peripherals_audio',
        severity: 'critical',
        titleKo: 'Windows 오디오 서비스(Audiosrv)가 중지되어 있습니다',
        titleEn: 'Windows Audio service (Audiosrv) is stopped',
        evidenceKo: `현재 상태: ${svcs.Audiosrv.Status}`,
        evidenceEn: `Current status: ${svcs.Audiosrv.Status}`,
        impactKo: '시스템 소리가 전혀 출력되지 않으며 작업 표시줄 스피커 아이콘에 X 표시가 나타납니다.',
        impactEn: 'Disables all system audio output across apps and browsers.',
        recommendedFixKey: 'restartAudio',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    // 2. Bluetooth Support Service
    const btIssue = Number(data.btAdapters || 0) > 0 && svcs.bthserv?.Status === 'Stopped' && svcs.bthserv?.StartMode === 'Disabled';
    checks.push({
      id: 'chk_bt_svc',
      labelKo: 'Bluetooth 지원 서비스 (bthserv)',
      labelEn: 'Bluetooth Support Service (bthserv)',
      measuredKo: Number(data.btAdapters || 0) > 0 ? `${svcs.bthserv?.Status || 'Unknown'} (${svcs.bthserv?.StartMode || '-'})` : '장치 없음(N/A)',
      measuredEn: Number(data.btAdapters || 0) > 0 ? `${svcs.bthserv?.Status || 'Unknown'}` : 'No BT Adapter',
      status: btIssue ? 'warning' : 'passed'
    });
    if (btIssue) {
      issues.push({
        id: 'svc_bt_disabled',
        domain: 'peripherals_audio',
        severity: 'warning',
        titleKo: 'Bluetooth 장치가 있으나 bthserv 서비스가 비활성화되어 있습니다',
        titleEn: 'Bluetooth adapter present but bthserv is disabled',
        evidenceKo: `Bluetooth 장치 ${data.btAdapters}개 · bthserv: ${svcs.bthserv?.Status} (${svcs.bthserv?.StartMode})`,
        evidenceEn: `${data.btAdapters} BT devices · bthserv: ${svcs.bthserv?.Status}`,
        impactKo: '무선 이어폰·키보드·마우스 페어링 및 연결이 작동하지 않습니다.',
        impactEn: 'Prevents Bluetooth device pairing and audio/input connections.',
        recommendedFixKey: 'restartBluetooth',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 3. Print Spooler
    const spoolStopped = Boolean(svcs.Spooler?.Status && svcs.Spooler.Status !== 'Running' && svcs.Spooler.StartMode !== 'Disabled' && svcs.Spooler.Status !== 'Missing');
    const stuckJobs = Number(data.spoolJobs || 0);
    checks.push({
      id: 'chk_spooler',
      labelKo: '인쇄 스풀러 및 대기열 (Spooler)',
      labelEn: 'Print Spooler & Queue',
      measuredKo: `${svcs.Spooler?.Status || 'Unknown'} · 대기 파일 ${stuckJobs}개`,
      measuredEn: `${svcs.Spooler?.Status || 'Unknown'} · ${stuckJobs} queued file(s)`,
      status: spoolStopped || stuckJobs > 4 ? 'warning' : 'passed'
    });
    if (spoolStopped || stuckJobs > 4) {
      issues.push({
        id: 'svc_spooler_stopped',
        domain: 'peripherals_audio',
        severity: 'warning',
        titleKo: spoolStopped ? '인쇄 스풀러(Spooler) 서비스가 중지되어 있습니다' : `인쇄 스풀러 대기열에 정체된 작업(${stuckJobs}개)이 남아 있습니다`,
        titleEn: spoolStopped ? 'Print Spooler service is not running' : `Print spooler queue stuck (${stuckJobs} file(s))`,
        evidenceKo: `상태: ${svcs.Spooler?.Status} (${svcs.Spooler?.StartMode}) · spool\\PRINTERS 파일 ${stuckJobs}개`,
        evidenceEn: `Status: ${svcs.Spooler?.Status} · ${stuckJobs} queued spool file(s)`,
        impactKo: '문서 인쇄 및 PDF 출력 기능이 응답하지 않을 수 있습니다.',
        impactEn: 'Blocks document printing and PDF spool jobs.',
        recommendedFixKey: 'fixPrintSpooler',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 4. Time Sync (w32time)
    const timeStopped = svcs.w32time?.Status === 'Stopped' && svcs.w32time?.StartMode === 'Disabled';
    checks.push({
      id: 'chk_time_sync',
      labelKo: 'Windows 시간 동기화 (w32time)',
      labelEn: 'Windows Time Sync (w32time)',
      measuredKo: `${svcs.w32time?.Status || 'Unknown'} (${svcs.w32time?.StartMode || '-'})`,
      measuredEn: `${svcs.w32time?.Status || 'Unknown'} (${svcs.w32time?.StartMode || '-'})`,
      status: timeStopped ? 'warning' : 'passed'
    });
    if (timeStopped) {
      issues.push({
        id: 'svc_time_disabled',
        domain: 'peripherals_audio',
        severity: 'warning',
        titleKo: '시스템 시간 동기화 서비스(w32time)가 비활성 상태입니다',
        titleEn: 'Windows Time service (w32time) is disabled',
        evidenceKo: `상태: ${svcs.w32time.Status} · 시작 유형: ${svcs.w32time.StartMode}`,
        evidenceEn: `Status: ${svcs.w32time.Status} · StartMode: ${svcs.w32time.StartMode}`,
        impactKo: '시스템 시각 오차로 HTTPS 보안 인증서 오류 및 로그인 토큰 실패가 발생할 수 있습니다.',
        impactEn: 'Clock drift can break HTTPS certificates and cloud authentication.',
        recommendedFixKey: 'fixTimeSync',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 5. IME / Touch Keyboard Service
    const imeDisabled = svcs.TabletInputService?.Status === 'Stopped' && svcs.TabletInputService?.StartMode === 'Disabled';
    checks.push({
      id: 'chk_ime_svc',
      labelKo: '한글 입력기 · 터치 키보드 서비스 (IME)',
      labelEn: 'IME & Text Input Service',
      measuredKo:
        svcs.TabletInputService?.Status === 'Missing'
          ? '최신 Windows 입력 서비스 사용'
          : `${svcs.TabletInputService?.Status || 'Unknown'} (${svcs.TabletInputService?.StartMode || '-'})`,
      measuredEn:
        svcs.TabletInputService?.Status === 'Missing'
          ? 'Modern TextInput Active'
          : `${svcs.TabletInputService?.Status || 'Unknown'} (${svcs.TabletInputService?.StartMode || '-'})`,
      status: imeDisabled ? 'warning' : 'passed'
    });
    if (imeDisabled) {
      issues.push({
        id: 'periph_ime_disabled',
        domain: 'peripherals_audio',
        severity: 'warning',
        titleKo: '텍스트 입력기 지원 서비스(TabletInputService)가 비활성화되어 있습니다',
        titleEn: 'Text/Touch Keyboard Input service is disabled',
        evidenceKo: `TabletInputService 상태: ${svcs.TabletInputService?.Status} (${svcs.TabletInputService?.StartMode})`,
        evidenceEn: `TabletInputService: ${svcs.TabletInputService?.Status} (${svcs.TabletInputService?.StartMode})`,
        impactKo: '일부 앱·게임·검색창에서 한/영 전환 먹통 또는 IME 입력기 지연이 발생할 수 있습니다.',
        impactEn: 'Can cause IME input freezing or language switching issues in apps.',
        recommendedFixKey: 'fixIME',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    if (depth === 'deep') {
      const printErrCnt = Number(data.printAdminErrors || 0);
      checks.push({
        id: 'chk_printservice_errors',
        labelKo: 'PrintService/Admin 인쇄 오류 이벤트 로그 (심층)',
        labelEn: 'PrintService/Admin Error Event Log (Deep)',
        measuredKo: printErrCnt > 0 ? `최근 7일 오류 ${printErrCnt}건` : '0건 (정상)',
        measuredEn: printErrCnt > 0 ? `${printErrCnt} error(s) in 7d` : '0 errors',
        status: printErrCnt >= 3 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (printErrCnt >= 3) {
        issues.push({
          id: 'periph_print_admin_errors',
          domain: 'peripherals_audio',
          severity: 'warning',
          titleKo: `PrintService/Admin 로그에 인쇄 오류 이벤트 ${printErrCnt}건이 반복 기록되었습니다`,
          titleEn: `${printErrCnt} recurring print error(s) in PrintService/Admin log`,
          evidenceKo: `최근 7일 Microsoft-Windows-PrintService/Admin Level 1,2 오류 ${printErrCnt}건`,
          evidenceEn: `${printErrCnt} PrintService/Admin critical/error events in 7d`,
          impactKo: '프린터 드라이버 충돌이나 정체된 스풀 작업으로 인쇄 실패가 발생할 수 있습니다.',
          impactEn: 'Stalled print jobs or driver mismatches are interrupting printing.',
          recommendedFixKey: 'fixPrintSpooler',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }
    }
  } else {
    checks.push({
      id: 'chk_live_probe_status',
      labelKo: '주변장치 · 오디오 진단 프로브',
      labelEn: 'Peripherals & Audio Probe',
      measuredKo: res.error || '진단 프로브 응답 파싱 실패 (PowerShell 실행 확인 필요)',
      measuredEn: res.error || 'Diagnostic probe failed (check PowerShell availability)',
      status: 'warning'
    });
  }

  return {
    domain: 'peripherals_audio',
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    durationMs: Date.now() - startedAt
  };
};

// 8. Security (Defender), Policy & Explorer Shell
const scanSecurityAndShellLive = async (depth: ScanDepth): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const script = `
  $ErrorActionPreference = "SilentlyContinue"
    $def = Get-Service -Name "WinDefend"
    $wsc = Get-Service -Name "wscsvc"
    $fw = Get-Service -Name "mpssvc"
    $wsearch = Get-Service -Name "WSearch"
    $taskMgrPolicy = (Get-ItemProperty "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "DisableTaskMgr").DisableTaskMgr
    $uacLua = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "EnableLUA").EnableLUA
    $smb1Feature = (Get-WindowsOptionalFeature -Online -FeatureName "SMB1Protocol").State
    $avProducts = @()
    $fwProducts = @()
    $runningSecSvcs = @()
    try {
      $avObjs = @(Get-CimInstance -Namespace "root\\SecurityCenter2" -ClassName AntiVirusProduct -ErrorAction SilentlyContinue)
      foreach ($a in $avObjs) {
        if ($a.displayName) { $avProducts += [string]$a.displayName }
      }
      $fwObjs = @(Get-CimInstance -Namespace "root\\SecurityCenter2" -ClassName FirewallProduct -ErrorAction SilentlyContinue)
      foreach ($f in $fwObjs) {
        if ($f.displayName) { $fwProducts += [string]$f.displayName }
      }
      $secSvcCandidates = @(Get-Service -ErrorAction SilentlyContinue | Where-Object {
        $_.Status -eq "Running" -and ($_.Name -match "v3|asdsvc|ayrt|ayup|avp|bdagent|vsserv|ekrn|norton|avast|avg|mfefire|masvc|mbam|glasswire|simplewall|comodo|sophos|csfalcon|sentinel|ntrtscan" -or $_.DisplayName -match "AhnLab|ALYac|Kaspersky|Bitdefender|ESET|Norton|Avast|McAfee|Malwarebytes|GlassWire|Sophos|Trend Micro|CrowdStrike")
      })
      foreach ($s in $secSvcCandidates) {
        $runningSecSvcs += "$($s.Name) ($($s.DisplayName))"
      }
    } catch {}
    $iconCacheMb = 0
    if (Test-Path "$env:localappdata\\IconCache.db") {
      $iconCacheMb = [math]::Round(((Get-Item "$env:localappdata\\IconCache.db").Length) / 1MB, 1)
    }
    $thumbMb = 0
    $defRealtimeOk = $true
    $sigAgeDays = 0
    $secBoot = "Unknown"
    $tpmReady = $false
    $vbsRunning = $false
    $suspiciousTaskCount = 0
    $riskyExclusions = @()
    $disabledFwProfiles = @()
    if ("${depth}" -eq "deep") {
      if (Test-Path "$env:localappdata\\Microsoft\\Windows\\Explorer") {
        $thumbMb = [math]::Round(((Get-ChildItem "$env:localappdata\\Microsoft\\Windows\\Explorer" -Filter "thumbcache_*.db" -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $mp = Get-MpComputerStatus
      if ($mp) {
        $defRealtimeOk = [bool]$mp.RealTimeProtectionEnabled
        $sigAgeDays = [int]$mp.AntivirusSignatureAge
      }
      try {
        if (Get-Command Confirm-SecureBootUEFI -ErrorAction SilentlyContinue) {
          $secBoot = if (Confirm-SecureBootUEFI) { "Enabled" } else { "Disabled" }
        }
      } catch { $secBoot = "Unsupported" }
      try {
        $tpm = Get-Tpm
        if ($tpm -and $tpm.TpmReady) { $tpmReady = $true }
      } catch {}
      try {
        $dg = Get-CimInstance -Namespace "root\\Microsoft\\Windows\\DeviceGuard" -ClassName Win32_DeviceGuard | Select-Object -First 1
        if ($dg -and $dg.VirtualizationBasedSecurityStatus -eq 2) { $vbsRunning = $true }
      } catch {}
      try {
        $suspTasks = @(Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object {
          $_.TaskPath -notlike "\\Microsoft\\*" -and $_.State -ne "Disabled" -and
          ($_.Actions | Where-Object { $_.Execute -match "powershell|cmd\\.exe|wscript|cscript|mshta" -and $_.Arguments -match "\\\\Temp\\\\|\\\\AppData\\\\|-enc" })
        })
        $suspiciousTaskCount = $suspTasks.Count
      } catch {}
      try {
        $pref = Get-MpPreference -ErrorAction SilentlyContinue
        if ($pref) {
          foreach ($ep in @($pref.ExclusionPath)) {
            $s = ([string]$ep).Trim()
            if ($s -match '(?i)^([a-z]:\\\\?$|[a-z]:\\\\users\\\\?$|[a-z]:\\\\windows\\\\temp|\\\\appdata\\\\|\\\\temp\\\\?)') {
              $riskyExclusions += $s
            }
          }
          foreach ($eproc in @($pref.ExclusionProcess)) {
            $sp = ([string]$eproc).Trim()
            if ($sp -match '(?i)^(powershell(\\.exe)?|cmd(\\.exe)?|wscript(\\.exe)?|mshta(\\.exe)?|rundll32(\\.exe)?)$') {
              $riskyExclusions += $sp
            }
          }
        }
      } catch {}
      try {
        $fwProfs = @(Get-NetFirewallProfile -ErrorAction SilentlyContinue | Where-Object { -not $_.Enabled })
        foreach ($fp in $fwProfs) { $disabledFwProfiles += [string]$fp.Name }
      } catch {}
    }
    @{
      winDefend = if ($def) { [string]$def.Status } else { "Missing" }
      wscsvc = if ($wsc) { [string]$wsc.Status } else { "Missing" }
      firewall = if ($fw) { [string]$fw.Status } else { "Missing" }
      wsearch = if ($wsearch) { [string]$wsearch.Status } else { "Missing" }
      avProducts = @($avProducts)
      fwProducts = @($fwProducts)
      runningSecSvcs = @($runningSecSvcs)
      disableTaskMgr = if ($null -eq $taskMgrPolicy) { 0 } else { [int]$taskMgrPolicy }
      uacEnabled = if ($null -eq $uacLua) { 1 } else { [int]$uacLua }
      smb1Enabled = ($smb1Feature -eq "Enabled")
      iconCacheMb = $iconCacheMb
      thumbMb = $thumbMb
      defRealtimeOk = $defRealtimeOk
      sigAgeDays = $sigAgeDays
      secBoot = $secBoot
      tpmReady = $tpmReady
      vbsRunning = $vbsRunning
      suspiciousTaskCount = $suspiciousTaskCount
      riskyExclusions = @($riskyExclusions | Select-Object -Unique)
      disabledFwProfiles = @($disabledFwProfiles)
    } | ConvertTo-Json -Depth 3 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:SecurityAndShell');
  const data = extractJson(res.output);
  const issues: ScanIssue[] = [];
  const checks: ScanCheckDetail[] = [];
  let envSuppressedNotes: EnvironmentSuppressedNote[] = [];

  if (data) {
    const rawAvProducts = Array.isArray(data.avProducts) ? data.avProducts : [];
    const rawFwProducts = Array.isArray(data.fwProducts) ? data.fwProducts : [];
    const rawSecSvcs = Array.isArray(data.runningSecSvcs) ? data.runningSecSvcs : [];
    const thirdPartyAvNames = detectKnownThirdPartyAvFromList(rawAvProducts, rawSecSvcs);
    const thirdPartyFwNames = detectKnownThirdPartyFwFromList(rawFwProducts, rawSecSvcs, thirdPartyAvNames);
    const disabledFwArr: string[] = Array.isArray(data.disabledFwProfiles)
      ? data.disabledFwProfiles.map((v: unknown) => String(v))
      : data.disabledFwProfiles
      ? [String(data.disabledFwProfiles)]
      : [];

    const secEval = evaluateSecurityEnvironment({
      winDefendStatus: String(data.winDefend || 'Unknown'),
      defRealtimeOk: data.defRealtimeOk,
      sigAgeDays: Number(data.sigAgeDays || 0),
      firewallStatus: String(data.firewall || 'Unknown'),
      disabledFwProfiles: disabledFwArr,
      thirdPartyAvNames,
      thirdPartyFwNames
    });
    envSuppressedNotes = secEval.notes;

    // 1. WinDefend
    const defIsStopped = data.winDefend === 'Stopped';
    checks.push({
      id: 'chk_windefend',
      labelKo: 'Windows Defender 백신 서비스',
      labelEn: 'Windows Defender Antivirus',
      measuredKo: secEval.defenderStopSuppressed
        ? `${data.winDefend} (타사 백신 ${thirdPartyAvNames.join(', ')} 활성 · 정상 대기)`
        : data.winDefend || 'Unknown',
      measuredEn: secEval.defenderStopSuppressed
        ? `${data.winDefend} (${thirdPartyAvNames.join(', ')} active · Expected standby)`
        : data.winDefend || 'Unknown',
      status: defIsStopped && !secEval.defenderStopSuppressed ? 'failed' : 'passed'
    });
    if (defIsStopped && !secEval.defenderStopSuppressed) {
      issues.push({
        id: 'sec_defender_stopped',
        domain: 'security_shell',
        severity: 'critical',
        titleKo: 'Windows Defender 보안 서비스가 중지되어 있습니다',
        titleEn: 'Windows Defender service is stopped',
        evidenceKo: `WinDefend 서비스 상태: ${data.winDefend} (등록된 타사 백신 미감지)`,
        evidenceEn: `WinDefend status: ${data.winDefend} (No third-party AV detected)`,
        impactKo: '실시간 악성코드 보호가 비활성화되어 보안 위협에 노출될 수 있습니다.',
        impactEn: 'Leaves the system without active real-time malware protection.',
        recommendedFixKey: 'fixDefender',
        needsReboot: doesFixRequireReboot('fixDefender'),
        safeToBatch: true,
        estimatedSec: 6
      });
    }

    // 2. wscsvc
    checks.push({
      id: 'chk_wscsvc',
      labelKo: 'Windows 보안 센터 (wscsvc)',
      labelEn: 'Windows Security Center (wscsvc)',
      measuredKo: data.wscsvc || 'Unknown',
      measuredEn: data.wscsvc || 'Unknown',
      status: data.wscsvc === 'Stopped' ? 'warning' : 'passed'
    });
    if (data.wscsvc === 'Stopped') {
      issues.push({
        id: 'sec_wscsvc_stopped',
        domain: 'security_shell',
        severity: 'warning',
        titleKo: 'Windows 보안 센터(wscsvc) 서비스가 비활성 상태입니다',
        titleEn: 'Windows Security Center service (wscsvc) is stopped',
        evidenceKo: `wscsvc 상태: ${data.wscsvc}`,
        evidenceEn: `wscsvc status: ${data.wscsvc}`,
        impactKo: '보안 상태 모니터링 및 방화벽·백신 알림 연동이 중단됩니다.',
        impactEn: 'Prevents Windows Security app from tracking protection health.',
        recommendedFixKey: 'restartWscsvc',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 3. Firewall (mpssvc)
    const fwIsStopped = data.firewall === 'Stopped';
    checks.push({
      id: 'chk_firewall',
      labelKo: 'Windows Defender 방화벽 (mpssvc)',
      labelEn: 'Windows Defender Firewall (mpssvc)',
      measuredKo: secEval.firewallStopSuppressed
        ? `${data.firewall} (타사 방화벽 ${thirdPartyFwNames.join(', ')} 제어 중)`
        : data.firewall || 'Unknown',
      measuredEn: secEval.firewallStopSuppressed
        ? `${data.firewall} (Managed by ${thirdPartyFwNames.join(', ')})`
        : data.firewall || 'Unknown',
      status: fwIsStopped && !secEval.firewallStopSuppressed ? 'failed' : 'passed'
    });
    if (fwIsStopped && !secEval.firewallStopSuppressed) {
      issues.push({
        id: 'sec_firewall_stopped',
        domain: 'security_shell',
        severity: 'critical',
        titleKo: 'Windows 방화벽(mpssvc) 서비스가 중지되어 있습니다',
        titleEn: 'Windows Firewall service (mpssvc) is stopped',
        evidenceKo: `mpssvc 서비스 상태: ${data.firewall}`,
        evidenceEn: `mpssvc status: ${data.firewall}`,
        impactKo: '인바운드 네트워크 차단이 해제되며 Microsoft Store 및 일부 공유 기능이 오류를 일으킵니다.',
        impactEn: 'Disables network firewall protection and can break Store apps.',
        recommendedFixKey: 'fixFirewall',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }

    // 4. Legacy SMBv1 protocol
    const smb1On = Boolean(data.smb1Enabled);
    checks.push({
      id: 'chk_smb1_proto',
      labelKo: '취약한 레거시 SMBv1 프로토콜 차단',
      labelEn: 'Legacy SMBv1 Protocol Hardening',
      measuredKo: smb1On ? '활성화됨 (취약)' : '비활성화 (안전)',
      measuredEn: smb1On ? 'Enabled (Vulnerable)' : 'Disabled (Secure)',
      status: smb1On ? 'warning' : 'passed'
    });
    if (smb1On) {
      issues.push({
        id: 'sec_smb1_enabled',
        domain: 'security_shell',
        severity: 'warning',
        titleKo: '보안 취약 프로토콜(SMBv1)이 활성화되어 있습니다',
        titleEn: 'Legacy SMBv1 network protocol is enabled',
        evidenceKo: 'Windows 기능 SMB1Protocol = Enabled (랜섬웨어·네트워크 웜 취약)',
        evidenceEn: 'SMB1Protocol feature is Enabled',
        impactKo: '구형 SMBv1 취약점을 이용한 네트워크 침투 위험을 차단하기 위해 비활성화를 권장합니다.',
        impactEn: 'SMBv1 exposes systems to legacy worm and ransomware exploits.',
        recommendedFixKey: 'disableSmb1',
        needsReboot: true,
        safeToBatch: false,
        estimatedSec: 8
      });
    }

    // 5. DisableTaskMgr
    const tmLocked = Number(data.disableTaskMgr || 0) === 1;
    checks.push({
      id: 'chk_taskmgr_policy',
      labelKo: '작업 관리자 실행 정책',
      labelEn: 'Task Manager Policy',
      measuredKo: tmLocked ? '차단됨 (DisableTaskMgr=1)' : '정상 허용',
      measuredEn: tmLocked ? 'Blocked (DisableTaskMgr=1)' : 'Allowed',
      status: tmLocked ? 'failed' : 'passed'
    });
    if (tmLocked) {
      issues.push({
        id: 'sec_taskmgr_locked',
        domain: 'security_shell',
        severity: 'critical',
        titleKo: '레지스트리 정책에 의해 작업 관리자 실행이 차단되어 있습니다',
        titleEn: 'Task Manager is disabled by registry policy',
        evidenceKo: 'HKCU\\...\\Policies\\System\\DisableTaskMgr = 1',
        evidenceEn: 'HKCU\\...\\Policies\\System\\DisableTaskMgr = 1',
        impactKo: 'Ctrl+Shift+Esc 또는 작업 관리자 실행 시 관리자 차단 오류가 표시됩니다.',
        impactEn: 'Prevents launching Task Manager via shortcuts or Ctrl+Alt+Del.',
        recommendedFixKey: 'fixTaskManager',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 3
      });
    }

    // 6. UAC EnableLUA
    const uacOff = Number(data.uacEnabled ?? 1) === 0;
    checks.push({
      id: 'chk_uac_policy',
      labelKo: '사용자 계정 컨트롤(UAC) 보안 보호',
      labelEn: 'User Account Control (UAC)',
      measuredKo: uacOff ? '비활성화됨 (EnableLUA=0)' : '활성 (정상)',
      measuredEn: uacOff ? 'Disabled (EnableLUA=0)' : 'Enabled',
      status: uacOff ? 'warning' : 'passed'
    });
    if (uacOff) {
      issues.push({
        id: 'sec_uac_disabled',
        domain: 'security_shell',
        severity: 'warning',
        titleKo: '사용자 계정 컨트롤(UAC) 또는 로컬 보안 정책이 비정상 해제 상태입니다',
        titleEn: 'User Account Control (EnableLUA=0) is disabled',
        evidenceKo: 'HKLM\\...\\Policies\\System\\EnableLUA = 0',
        evidenceEn: 'EnableLUA registry policy set to 0',
        impactKo: 'Microsoft Store 및 UWP 기본 앱 실행 오류가 발생하고 무승인 권한 상승에 노출될 수 있습니다.',
        impactEn: 'Breaks UWP/Store app sandboxing and weakens privilege separation.',
        recommendedFixKey: 'resetSecPol',
        needsReboot: true,
        safeToBatch: false,
        estimatedSec: 8
      });
    }

    // 7. WSearch
    checks.push({
      id: 'chk_wsearch',
      labelKo: 'Windows 검색 인덱싱 (WSearch)',
      labelEn: 'Windows Search Indexing (WSearch)',
      measuredKo: data.wsearch || 'Unknown',
      measuredEn: data.wsearch || 'Unknown',
      status: data.wsearch === 'Stopped' ? 'warning' : 'passed'
    });
    if (data.wsearch === 'Stopped') {
      issues.push({
        id: 'shell_search_stopped',
        domain: 'security_shell',
        severity: 'warning',
        titleKo: 'Windows 검색 인덱싱(WSearch) 서비스가 중지되어 있습니다',
        titleEn: 'Windows Search indexing service (WSearch) is stopped',
        evidenceKo: `WSearch 상태: ${data.wsearch}`,
        evidenceEn: `WSearch status: ${data.wsearch}`,
        impactKo: '작업 표시줄 검색 및 파일 탐색기 검색 속도가 느려지거나 결과가 누락됩니다.',
        impactEn: 'Slows down taskbar and File Explorer file search results.',
        recommendedFixKey: 'fixSearch',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }

    // 8. IconCache.db
    const iconMb = Number(data.iconCacheMb || 0);
    checks.push({
      id: 'chk_icon_cache',
      labelKo: '탐색기 아이콘 캐시 (IconCache.db)',
      labelEn: 'Explorer IconCache.db',
      measuredKo: `${iconMb} MB`,
      measuredEn: `${iconMb} MB`,
      status: iconMb > 16 ? 'warning' : 'passed'
    });
    if (iconMb > 16) {
      issues.push({
        id: 'shell_iconcache_bloat',
        domain: 'security_shell',
        severity: 'info',
        titleKo: '아이콘 캐시 DB가 비정상적으로 커져 깨짐·지연이 발생할 수 있습니다',
        titleEn: 'Oversized IconCache.db detected',
        evidenceKo: `IconCache.db 크기: ${iconMb} MB`,
        evidenceEn: `IconCache.db size: ${iconMb} MB`,
        impactKo: '바탕화면이나 탐색기 파일 아이콘이 흰색 빈 문서로 깨져 보일 수 있습니다.',
        impactEn: 'Can cause blank white icons on Desktop and File Explorer.',
        recommendedFixKey: 'fixIconCache',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }

    if (depth === 'deep') {
      const thirdPartyAvNames = detectKnownThirdPartyAvFromList(
        Array.isArray(data.avProducts) ? data.avProducts : [],
        Array.isArray(data.runningSecSvcs) ? data.runningSecSvcs : []
      );
      const thirdPartyFwNames = detectKnownThirdPartyFwFromList(
        Array.isArray(data.fwProducts) ? data.fwProducts : [],
        Array.isArray(data.runningSecSvcs) ? data.runningSecSvcs : [],
        thirdPartyAvNames
      );
      const disabledFwForDeep: string[] = Array.isArray(data.disabledFwProfiles)
        ? data.disabledFwProfiles.map((v: unknown) => String(v))
        : data.disabledFwProfiles
        ? [String(data.disabledFwProfiles)]
        : [];
      const deepSecEval = evaluateSecurityEnvironment({
        winDefendStatus: String(data.winDefend || 'Unknown'),
        defRealtimeOk: data.defRealtimeOk,
        sigAgeDays: Number(data.sigAgeDays || 0),
        firewallStatus: String(data.firewall || 'Unknown'),
        disabledFwProfiles: disabledFwForDeep,
        thirdPartyAvNames,
        thirdPartyFwNames
      });

      // 9. Defender RealTime & Signature Age
      const sigAge = Number(data.sigAgeDays || 0);
      const defIssue = (data.defRealtimeOk === false || sigAge > 7) && !deepSecEval.defenderStaleSuppressed;
      checks.push({
        id: 'chk_defender_sigs',
        labelKo: 'Defender 실시간 보호 및 정의 최신성 (심층)',
        labelEn: 'Defender Real-Time & Signature Age (Deep)',
        measuredKo: deepSecEval.defenderStaleSuppressed
          ? `타사 백신(${thirdPartyAvNames.join(', ')}) 보호 중 · Defender 대기`
          : data.defRealtimeOk === false
          ? '실시간 보호 꺼짐'
          : `실시간 활성 · 정의 ${sigAge}일 경과`,
        measuredEn: deepSecEval.defenderStaleSuppressed
          ? `Protected by ${thirdPartyAvNames.join(', ')} · Defender standby`
          : data.defRealtimeOk === false
          ? 'Real-Time Off'
          : `Active · Sig age ${sigAge}d`,
        status: defIssue ? 'warning' : 'passed',
        deepOnly: true
      });
      if (defIssue) {
        issues.push({
          id: 'sec_defender_stale',
          domain: 'security_shell',
          severity: 'warning',
          titleKo: data.defRealtimeOk === false
            ? 'Defender 실시간 보호가 꺼져 있어 보안 정의·엔진 복구가 필요합니다'
            : `Defender 바이러스 정의가 ${sigAge}일 동안 업데이트되지 않았습니다`,
          titleEn: data.defRealtimeOk === false
            ? 'Defender Real-Time Protection disabled'
            : `Defender signatures outdated (${sigAge} days old)`,
          evidenceKo: `RealTime=${data.defRealtimeOk} · SignatureAge=${sigAge}일`,
          evidenceEn: `RealTime=${data.defRealtimeOk} · SignatureAge=${sigAge}d`,
          impactKo: '최신 악성코드 패턴 탐지가 누락되므로 시그니처 캐시 재설정 및 갱신이 필요합니다.',
          impactEn: 'Outdated definitions miss newly emerging malware threats.',
          recommendedFixKey: 'resetDefenderSigs',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 8
        });
      }

      // 10. Thumbnail cache
      const thumbMb = Number(data.thumbMb || 0);
      checks.push({
        id: 'chk_thumb_cache',
        labelKo: '탐색기 썸네일 미리보기 캐시 (심층)',
        labelEn: 'Explorer Thumbnail Cache (Deep)',
        measuredKo: `${thumbMb} MB`,
        measuredEn: `${thumbMb} MB`,
        status: thumbMb > 128 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (thumbMb > 128) {
        issues.push({
          id: 'shell_thumb_bloat',
          domain: 'security_shell',
          severity: 'info',
          titleKo: `탐색기 썸네일 캐시(${thumbMb} MB)가 비대해져 폴더 열기가 느려질 수 있습니다`,
          titleEn: `Oversized Explorer thumbnail cache (${thumbMb} MB)`,
          evidenceKo: `Explorer\\thumbcache_*.db 합계: ${thumbMb} MB`,
          evidenceEn: `Explorer\\thumbcache_*.db size: ${thumbMb} MB`,
          impactKo: '사진/동영상 폴더를 열 때 탐색기 응답 없음 또는 미리보기 깨짐 현상이 발생할 수 있습니다.',
          impactEn: 'Can stall File Explorer when rendering media folder thumbnails.',
          recommendedFixKey: 'clearThumbnails',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }

      // 11. Secure Boot, TPM & VBS Security Posture
      const sbStr = String(data.secBoot || 'Unknown');
      const tpmReady = Boolean(data.tpmReady);
      const vbsRunning = Boolean(data.vbsRunning);
      checks.push({
        id: 'chk_tpm_secureboot_vbs',
        labelKo: 'Secure Boot · TPM 2.0 · VBS 메모리 무결성 (심층)',
        labelEn: 'Secure Boot, TPM & VBS Posture (Deep)',
        measuredKo: `SecureBoot=${sbStr} · ${tpmReady ? 'TPM 준비' : 'TPM 미준비'} · VBS=${vbsRunning ? '실행 중' : '비활성'}`,
        measuredEn: `SecureBoot=${sbStr} · ${tpmReady ? 'TPM Ready' : 'TPM Not Ready'} · VBS=${vbsRunning ? 'Running' : 'Off'}`,
        status: 'passed',
        deepOnly: true
      });

      // 12. Suspicious Script Scheduled Tasks
      const suspTaskCnt = Number(data.suspiciousTaskCount || 0);
      checks.push({
        id: 'chk_scheduled_tasks',
        labelKo: '비표준 스크립트 실행 예약 작업 점검 (심층)',
        labelEn: 'Suspicious Script Scheduled Tasks (Deep)',
        measuredKo: suspTaskCnt > 0 ? `주의 대상 ${suspTaskCnt}건` : '이상 없음',
        measuredEn: suspTaskCnt > 0 ? `${suspTaskCnt} suspicious task(s)` : 'Clean',
        status: suspTaskCnt > 0 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (suspTaskCnt > 0) {
        issues.push({
          id: 'sec_suspicious_scheduled_tasks',
          domain: 'security_shell',
          severity: 'warning',
          titleKo: `Temp/AppData 경로에서 스크립트를 실행하는 예약 작업 ${suspTaskCnt}건이 감지되었습니다`,
          titleEn: `${suspTaskCnt} scheduled task(s) invoking scripts from Temp/AppData`,
          evidenceKo: `사용자 예약 작업 중 powershell/wscript/mshta 실행 항목 ${suspTaskCnt}개`,
          evidenceEn: `${suspTaskCnt} non-Microsoft task(s) running script interpreters`,
          impactKo: '애드웨어·백그라운드 스크립트 자동 실행이나 Defender 경고의 원인이 될 수 있습니다.',
          impactEn: 'May persist adware scripts or unwanted background shells.',
          recommendedFixKey: 'defenderScan',
          needsReboot: false,
          safeToBatch: false,
          estimatedSec: 25
        });
      }

      // 13. Defender Broad Exclusions & Firewall Profile State
      const riskyExcl: string[] = Array.isArray(data.riskyExclusions)
        ? data.riskyExclusions.map((v: unknown) => String(v))
        : data.riskyExclusions
        ? [String(data.riskyExclusions)]
        : [];
      const effectiveDisabledFw = deepSecEval.firewallProfileSuppressed ? [] : disabledFwForDeep;
      const exclOrFwIssue = riskyExcl.length > 0 || effectiveDisabledFw.length > 0;
      checks.push({
        id: 'chk_defender_exclusions_firewall',
        labelKo: 'Defender 위험 예외 경로 · 방화벽 프로필 상태 (심층)',
        labelEn: 'Defender Broad Exclusions & Firewall Profiles (Deep)',
        measuredKo: exclOrFwIssue
          ? [
              riskyExcl.length > 0 ? `위험 예외 ${riskyExcl.length}건` : '',
              effectiveDisabledFw.length > 0 ? `방화벽 꺼짐(${effectiveDisabledFw.join('/')})` : ''
            ]
              .filter(Boolean)
              .join(' · ')
          : deepSecEval.firewallProfileSuppressed
          ? `위험 예외 없음 · 타사 방화벽(${thirdPartyFwNames.join(', ')}) 제어`
          : '위험 예외 없음 · 방화벽 전 프로필 활성',
        measuredEn: exclOrFwIssue
          ? [
              riskyExcl.length > 0 ? `${riskyExcl.length} broad exclusion(s)` : '',
              effectiveDisabledFw.length > 0 ? `FW off (${effectiveDisabledFw.join('/')})` : ''
            ]
              .filter(Boolean)
              .join(' · ')
          : deepSecEval.firewallProfileSuppressed
          ? `No broad exclusions · Managed by ${thirdPartyFwNames.join(', ')}`
          : 'No broad exclusions · Firewall active',
        status: exclOrFwIssue ? 'warning' : 'passed',
        deepOnly: true
      });
      if (riskyExcl.length > 0) {
        issues.push({
          id: 'sec_defender_risky_exclusions',
          domain: 'security_shell',
          severity: 'warning',
          titleKo: `Defender 예외 목록에 광범위 위험 경로/프로세스(${riskyExcl.slice(0, 2).join(', ')})가 등록되어 있습니다`,
          titleEn: `Broad or risky Defender exclusions registered (${riskyExcl.slice(0, 2).join(', ')})`,
          evidenceKo: `Get-MpPreference 예외 감지: ${riskyExcl.join(', ')}`,
          evidenceEn: `MpPreference risky exclusions: ${riskyExcl.join(', ')}`,
          impactKo: 'C:\\·Users·AppData·Temp 또는 스크립트 엔진 예외는 악성코드 은신처로 악용될 수 있습니다.',
          impactEn: 'Broad folder or interpreter exclusions create a malware blind spot.',
          recommendedFixKey: 'defenderScan',
          needsReboot: false,
          safeToBatch: false,
          estimatedSec: 25
        });
      }
      if (effectiveDisabledFw.length > 0) {
        issues.push({
          id: 'sec_firewall_profile_disabled',
          domain: 'security_shell',
          severity: 'warning',
          titleKo: `Windows 방화벽 프로필(${effectiveDisabledFw.join(', ')})이 꺼져 있습니다`,
          titleEn: `Windows Firewall profile(s) disabled: ${effectiveDisabledFw.join(', ')}`,
          evidenceKo: `Get-NetFirewallProfile Enabled=False -> ${effectiveDisabledFw.join(', ')}`,
          evidenceEn: `Disabled firewall profiles: ${effectiveDisabledFw.join(', ')}`,
          impactKo: '공용/개인 네트워크에서 인바운드 포트 보호가 작동하지 않습니다.',
          impactEn: 'Leaves inbound network traffic unprotected on disabled profiles.',
          recommendedFixKey: 'fixFirewall',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }
    }
  } else {
    checks.push({
      id: 'chk_live_probe_status',
      labelKo: '보안 · 셸 진단 프로브',
      labelEn: 'Security & Shell Probe',
      measuredKo: res.error || '진단 프로브 응답 파싱 실패 (PowerShell 실행 확인 필요)',
      measuredEn: res.error || 'Diagnostic probe failed (check PowerShell availability)',
      status: 'warning'
    });
  }

  return {
    domain: 'security_shell',
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    envSuppressedNotes: envSuppressedNotes.length > 0 ? envSuppressedNotes : undefined,
    durationMs: Date.now() - startedAt
  };
};

// Preview simulation probes (full parity across all 8 domains: 92 deep / 49 quick)
interface PreviewProbeSpec {
  domain: ScanDomainId;
  checkId: string;
  labelKo: string;
  labelEn: string;
  healthyMeasuredKo: string;
  healthyMeasuredEn: string;
  deepOnly?: boolean;
  issue?: ScanIssue;
}

const PREVIEW_PROBE_SPECS: PreviewProbeSpec[] = [
  // update_store (9 checks)
  {
    domain: 'update_store',
    checkId: 'chk_wu_svc',
    labelKo: 'Windows Update 서비스 (wuauserv)',
    labelEn: 'Windows Update Service (wuauserv)',
    healthyMeasuredKo: 'Running (Manual)',
    healthyMeasuredEn: 'Running (Manual)'
  },
  {
    domain: 'update_store',
    checkId: 'chk_wu_policy',
    labelKo: '업데이트 그룹 정책 잠금 (WSUS/AU)',
    labelEn: 'Windows Update Policy Lock',
    healthyMeasuredKo: '정상 (잠금 없음)',
    healthyMeasuredEn: 'Unlocked'
  },
  {
    domain: 'update_store',
    checkId: 'chk_bits_queue',
    labelKo: 'BITS 백그라운드 전송 큐',
    labelEn: 'BITS Transfer Queue',
    healthyMeasuredKo: '오류 작업 0건',
    healthyMeasuredEn: '0 stalled jobs',
    issue: {
      id: 'sim_wu_bits',
      domain: 'update_store',
      severity: 'warning',
      titleKo: '대기 오류 상태의 Windows Update 전송(BITS) 작업 2건 발견',
      titleEn: '2 stalled BITS Windows Update transfer jobs detected',
      evidenceKo: 'BITS 큐 오류 상태 감지 · SoftwareDistribution 캐시 재정비 권장',
      evidenceEn: 'BITS queue transient error state · Cache cleanup recommended',
      impactKo: '업데이트 다운로드가 0%에서 멈추거나 반복 실패하는 원인이 됩니다.',
      impactEn: 'Causes Windows Update downloads to stall at 0%.',
      recommendedFixKey: 'clearBitsQueue',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 4
    }
  },
  {
    domain: 'update_store',
    checkId: 'chk_crypt_svc',
    labelKo: '암호화 서명 및 Catroot2 서비스 (CryptSvc)',
    labelEn: 'Cryptographic Signatures Service (CryptSvc)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'update_store',
    checkId: 'chk_wu_cache',
    labelKo: 'SoftwareDistribution 다운로드 캐시',
    labelEn: 'Windows Update Download Cache',
    healthyMeasuredKo: '142.0 MB',
    healthyMeasuredEn: '142.0 MB'
  },
  {
    domain: 'update_store',
    checkId: 'chk_wu_client_errors',
    labelKo: 'Windows Update 실패 오류 코드 (0x800...)',
    labelEn: 'Windows Update Failure Codes (0x800...)',
    healthyMeasuredKo: '최근 실패 코드 없음',
    healthyMeasuredEn: 'No recent update errors',
    issue: {
      id: 'sim_wu_client_error_codes',
      domain: 'update_store',
      severity: 'warning',
      titleKo: 'Windows Update 실패 오류 코드(0x80070002) 감지됨',
      titleEn: 'Windows Update failure error code 0x80070002 detected',
      evidenceKo: 'WindowsUpdateClient 실패 2건 · 누적 업데이트 패키지 파일 누락/캐시 손상',
      evidenceEn: '2 WindowsUpdateClient failures (0x80070002) · Corrupted update download cache',
      impactKo: 'SoftwareDistribution 캐시 손상으로 누적 업데이트 설치가 반복 실패합니다.',
      impactEn: 'Corrupted update cache repeatedly blocks Windows cumulative updates.',
      recommendedFixKey: 'clearWUCache',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 6
    }
  },
  {
    domain: 'update_store',
    checkId: 'chk_msi_lock',
    labelKo: 'Windows Installer 잠금 프로세스 (msiexec)',
    labelEn: 'Windows Installer Process Lock',
    healthyMeasuredKo: '잠금 없음',
    healthyMeasuredEn: 'Clear'
  },
  {
    domain: 'update_store',
    checkId: 'chk_wu_time_sync',
    labelKo: 'Windows 시간 동기화 (W32Time · TLS 인증)',
    labelEn: 'Windows Time Sync (W32Time · TLS)',
    healthyMeasuredKo: '정상 (NTP)',
    healthyMeasuredEn: 'Synced (NTP)'
  },
  {
    domain: 'update_store',
    checkId: 'chk_do_cache',
    labelKo: '배달 최적화(DO) P2P 캐시 (심층)',
    labelEn: 'Delivery Optimization Cache (Deep)',
    healthyMeasuredKo: '12.4 MB',
    healthyMeasuredEn: '12.4 MB',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_store_cache',
    labelKo: 'Microsoft Store 로컬 캐시 (심층)',
    labelEn: 'Microsoft Store LocalCache (Deep)',
    healthyMeasuredKo: '18.2 MB',
    healthyMeasuredEn: '18.2 MB',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_cbs_panther_logs',
    labelKo: 'CBS · Panther 업그레이드 오류 로그 (심층)',
    labelEn: 'CBS.log & Panther Upgrade Error Logs (Deep)',
    healthyMeasuredKo: '오류 기록 없음',
    healthyMeasuredEn: 'No servicing errors',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_recent_hotfixes',
    labelKo: '최근 설치된 Windows 업데이트 (KB 이력, 심층)',
    labelEn: 'Recent Installed Windows KB Hotfixes (Deep)',
    healthyMeasuredKo: 'KB5046633 (2026-11-12) 외 2건',
    healthyMeasuredEn: 'KB5046633 (2026-11-12) + 2',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_efi_esp_space',
    labelKo: 'EFI 시스템 파티션(ESP) 여유 공간 (심층)',
    labelEn: 'EFI System Partition (ESP) Free Space (Deep)',
    healthyMeasuredKo: '64.5 MB 여유',
    healthyMeasuredEn: '64.5 MB free',
    deepOnly: true
  },

  // network_dns (6 checks)
  {
    domain: 'network_dns',
    checkId: 'chk_nlasvc',
    labelKo: '네트워크 위치 인식 · DHCP 클라이언트',
    labelEn: 'Network Location Awareness & DHCP',
    healthyMeasuredKo: 'NlaSvc=Running · Dhcp=Running',
    healthyMeasuredEn: 'NlaSvc=Running · Dhcp=Running'
  },
  {
    domain: 'network_dns',
    checkId: 'chk_winhttp_proxy',
    labelKo: 'WinHTTP 시스템 프록시 경로',
    labelEn: 'WinHTTP System Proxy',
    healthyMeasuredKo: '직접 액세스(Direct)',
    healthyMeasuredEn: 'Direct access'
  },
  {
    domain: 'network_dns',
    checkId: 'chk_dns_query',
    labelKo: '외부 DNS 이름 해석 (dns.msftncsi.com)',
    labelEn: 'External DNS Resolution',
    healthyMeasuredKo: '정상 응답 (14ms)',
    healthyMeasuredEn: 'Resolved OK (14ms)',
    issue: {
      id: 'sim_dns_stale',
      domain: 'network_dns',
      severity: 'warning',
      titleKo: 'DNS 확인자 캐시 지연 및 네트워크 아이콘 응답 저하',
      titleEn: 'Stale DNS resolver cache & delayed NLA network check',
      evidenceKo: 'Dnscache 응답 지연(>220ms) 감지 — DNS 캐시 초기화로 즉시 개선 가능',
      evidenceEn: 'Dnscache resolution delay (>220ms) — flushDNS resolves immediately',
      impactKo: '브라우저 페이지 열림 지연 및 일부 앱의 연결 시간 초과가 발생할 수 있습니다.',
      impactEn: 'Slows down web page loads and causes app connection timeouts.',
      recommendedFixKey: 'flushDNS',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 4
    }
  },
  {
    domain: 'network_dns',
    checkId: 'chk_wlansvc',
    labelKo: 'Wi-Fi 무선 자동 구성 (WlanSvc)',
    labelEn: 'WLAN AutoConfig (WlanSvc)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'network_dns',
    checkId: 'chk_gateway_ping',
    labelKo: '기본 게이트웨이 통신 및 지연 시간',
    labelEn: 'Default Gateway Connectivity & Latency',
    healthyMeasuredKo: '192.168.0.1 (1 ms)',
    healthyMeasuredEn: '192.168.0.1 (1 ms)'
  },
  {
    domain: 'network_dns',
    checkId: 'chk_hosts_file',
    labelKo: 'Hosts 파일 변조 여부 (심층)',
    labelEn: 'Hosts File Integrity (Deep)',
    healthyMeasuredKo: '사용자 매핑 0줄',
    healthyMeasuredEn: '0 active host rules',
    deepOnly: true
  },
  {
    domain: 'network_dns',
    checkId: 'chk_net_adapter_err',
    labelKo: '네트워크 어댑터 · NDIS 드라이버 오류 (심층)',
    labelEn: 'Network Adapter & NDIS Driver Errors (Deep)',
    healthyMeasuredKo: '0건 (안정)',
    healthyMeasuredEn: '0 errors',
    deepOnly: true
  },
  {
    domain: 'network_dns',
    checkId: 'chk_net_profile',
    labelKo: '네트워크 프로필(Public/Private) 충돌 및 누적 (심층)',
    labelEn: 'Network Profile Category & Bloat (Deep)',
    healthyMeasuredKo: '정상 · 저장 프로필 2개',
    healthyMeasuredEn: 'Clean · 2 saved profiles',
    deepOnly: true
  },
  {
    domain: 'network_dns',
    checkId: 'chk_dns_servers_and_tcp',
    labelKo: '활성 DNS 서버 · TCP 자동 튜닝 수준 (심층)',
    labelEn: 'Active DNS Servers & TCP Auto-Tuning (Deep)',
    healthyMeasuredKo: '1.1.1.1, 8.8.8.8 · TCP normal',
    healthyMeasuredEn: '1.1.1.1, 8.8.8.8 · TCP normal',
    deepOnly: true
  },

  // bsod_driver (9 checks)
  {
    domain: 'bsod_driver',
    checkId: 'chk_bsod_stop_codes',
    labelKo: 'BSOD 블루스크린 스톱 코드 분석 (BugCheck · Minidump)',
    labelEn: 'BSOD BugCheck & Minidump Stop Code Inspection',
    healthyMeasuredKo: '감지된 코드 없음 (정상)',
    healthyMeasuredEn: 'No stop codes (Clean)',
    issue: {
      id: 'bsod_code_0x00000116',
      domain: 'bsod_driver',
      severity: 'critical',
      titleKo: '블루스크린(BSOD) 코드 감지: 0x00000116 (VIDEO_TDR_FAILURE)',
      titleEn: 'BSOD Stop Code detected: 0x00000116 (VIDEO_TDR_FAILURE)',
      evidenceKo: 'BugCheck 1001 (최근 기록) · 인수: 0xffffd18a..., 0xfffff803... · GPU 드라이버 타임아웃',
      evidenceEn: 'BugCheck 1001 (Recent) · Params: 0xffffd18a..., 0xfffff803... · GPU TDR timeout',
      impactKo: 'GPU 디스플레이 드라이버 응답 지연 후 타임아웃 복구(TDR) 실패. TdrDelay 타임아웃 가드 보정(절전/복귀 버그 해결) 및 GPU 캐시 정리를 권장합니다.',
      impactEn: 'Display driver failed to respond and GPU TDR recovery timed out. Apply TdrDelay guard (Sleep-Wake fix) and refresh GPU drivers.',
      recommendedFixKey: 'fixSleepWakeBug',
      needsReboot: true,
      safeToBatch: false,
      estimatedSec: 5
    }
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_driver_lke',
    labelKo: '커널 드라이버 라이브 오류 (LiveKernelEvent 141/117/144)',
    labelEn: 'Kernel Driver LiveKernelEvent (141/117/144)',
    healthyMeasuredKo: '감지된 오류 없음',
    healthyMeasuredEn: 'No LiveKernelEvent faults',
    issue: {
      id: 'sim_driver_lke',
      domain: 'bsod_driver',
      severity: 'warning',
      titleKo: '드라이버 커널 응답 지연 오류(LiveKernelEvent 141 · 2건) 감지',
      titleEn: 'Hardware driver timeout (LiveKernelEvent 141, 2x) detected',
      evidenceKo: '최근 14일 LiveKernelEvent 141 (GPU/디스플레이 TDR 타임아웃) 2회 기록',
      evidenceEn: '2 LiveKernelEvent 141 (GPU TDR) records in last 14 days',
      impactKo: '화면 깜빡임·블랙스크린·게임 중 프리징을 유발하므로 GPU 셰이더 캐시 및 드라이버 정비가 필요합니다.',
      impactEn: 'Causes brief black screens and GPU hangs; clear DirectX cache and refresh GPU driver.',
      recommendedFixKey: 'clearDirectXCache',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 5
    }
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_pnp_errors',
    labelKo: '장치 관리자 PnP 드라이버 오류',
    labelEn: 'PnP Device Driver Errors',
    healthyMeasuredKo: '오류 장치 0개',
    healthyMeasuredEn: '0 errors',
    issue: {
      id: 'sim_pnp_driver',
      domain: 'bsod_driver',
      severity: 'warning',
      titleKo: '장치 관리자 PnP 장치 구성 오류 코드(Code 43/28) 1건 감지',
      titleEn: '1 PnP device flagged with driver error code (Code 43/28)',
      evidenceKo: 'Win32_PnPEntity 오류 장치 1건 — 하드웨어 재스캔 필요',
      evidenceEn: '1 Win32_PnPEntity device with ConfigManagerErrorCode != 0',
      impactKo: '연결된 USB 또는 주변 장치가 정상 인식되지 않을 수 있습니다.',
      impactEn: 'Affected hardware peripheral may fail to initialize.',
      recommendedFixKey: 'fixPnP',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 5
    }
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_crash_dumps',
    labelKo: 'BSOD 크래시 메모리 덤프',
    labelEn: 'BSOD Crash Dumps',
    healthyMeasuredKo: '없음 (0 MB)',
    healthyMeasuredEn: 'Clean (0 MB)'
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_bsod_dump_config',
    labelKo: '블루스크린(BSOD) 코드·미니덤프 자동 기록 설정',
    labelEn: 'BSOD Stop Code & Minidump Recording Config',
    healthyMeasuredKo: '소형 메모리 덤프(3) · 정상',
    healthyMeasuredEn: 'Small Minidump (3) · Active'
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_bsod_reboot',
    labelKo: '최근 7일 비정상 종료 · BSOD 이벤트 (심층)',
    labelEn: '7-Day Kernel-Power 41 / BSOD Events (Deep)',
    healthyMeasuredKo: '0회 (안정)',
    healthyMeasuredEn: '0 crashes',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_event_burst',
    labelKo: '최근 24시간 시스템 심각/오류 이벤트 (심층)',
    labelEn: '24h System Critical/Error Events (Deep)',
    healthyMeasuredKo: '2건 (안정 범위)',
    healthyMeasuredEn: '2 events (Normal)',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_driver_sig_policy',
    labelKo: '커널 드라이버 서명 무결성 정책 (심층)',
    labelEn: 'Kernel Driver Signature Policy (Deep)',
    healthyMeasuredKo: '정상 적용됨',
    healthyMeasuredEn: 'Enforced (Secure)',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_whea_hardware',
    labelKo: '하드웨어 오류 경고 (WHEA-Logger · 0x124 전조, 심층)',
    labelEn: 'Hardware WHEA-Logger Faults (0x124 Precursor, Deep)',
    healthyMeasuredKo: '0건 (하드웨어 안정)',
    healthyMeasuredEn: '0 hardware errors',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_livekernel_dumps',
    labelKo: '실시간 커널 덤프 아카이브 (LiveKernelReports, 심층)',
    labelEn: 'LiveKernelReports Watchdog Dumps (Deep)',
    healthyMeasuredKo: '0개 (안정)',
    healthyMeasuredEn: 'Clean',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_setupapi_log',
    labelKo: 'SetupAPI 장치 드라이버 설치 오류 로그 (심층)',
    labelEn: 'SetupAPI Device Driver Install Failures (Deep)',
    healthyMeasuredKo: '실패 기록 없음',
    healthyMeasuredEn: 'Clean',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_pagefile_dump_ready',
    labelKo: '크래시 덤프용 페이지파일 할당 상태 (심층)',
    labelEn: 'Pagefile Crash Dump Readiness (Deep)',
    healthyMeasuredKo: '할당 정상 (덤프 기록 가능)',
    healthyMeasuredEn: 'Ready',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_minifilter_drivers',
    labelKo: '커널 파일시스템 미니필터 드라이버 (fltMC, 심층)',
    labelEn: 'Kernel Filesystem Minifilter Drivers (fltMC, Deep)',
    healthyMeasuredKo: '8개 활성',
    healthyMeasuredEn: '8 loaded',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_gpu_driver_status',
    labelKo: '디스플레이 · GPU 컨트롤러 드라이버 상태 (심층)',
    labelEn: 'Display & GPU Driver Status (Deep)',
    healthyMeasuredKo: '정상 (OK)',
    healthyMeasuredEn: 'OK',
    deepOnly: true
  },

  // apps_runtime (5 checks)
  {
    domain: 'apps_runtime',
    checkId: 'chk_app_crashes',
    labelKo: '응용프로그램 충돌 · 응답 없음 (Event 1000/1002/.NET 1026)',
    labelEn: 'Application Crashes & Hangs (Event 1000/1002/1026)',
    healthyMeasuredKo: '최근 7일 충돌 0건',
    healthyMeasuredEn: '0 crashes in 7d',
    issue: {
      id: 'sim_app_crashes',
      domain: 'apps_runtime',
      severity: 'info',
      titleKo: '최근 7일간 앱 충돌·응답 없음(explorer.exe 등 3건) 감지',
      titleEn: '3 recent app crash/hang events (explorer.exe)',
      evidenceKo: 'Application Event 1000 (0xc0000005): explorer.exe (3회)',
      evidenceEn: 'Event 1000 (0xc0000005): explorer.exe (3x)',
      impactKo: '손상된 앱 패키지 캐시나 런타임 등록 오류로 프로그램이 튕기거나 멈출 수 있습니다.',
      impactEn: 'Corrupted app registration or runtime cache can trigger unexpected crashes.',
      recommendedFixKey: 'appRepair',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 8
    }
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_wer_logs',
    labelKo: 'Windows 오류 보고(WER) 아카이브',
    labelEn: 'Windows Error Reporting (WER)',
    healthyMeasuredKo: '4.2 MB',
    healthyMeasuredEn: '4.2 MB'
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_font_cache',
    labelKo: 'Windows 글꼴 캐시 서비스 (FontCache)',
    labelEn: 'Windows Font Cache Service',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_start_pkg',
    labelKo: '시작 메뉴 셸 경험 패키지 (심층)',
    labelEn: 'Start Menu Shell Host Package (Deep)',
    healthyMeasuredKo: '정상 등록됨',
    healthyMeasuredEn: 'Registered OK',
    deepOnly: true
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_shell_crash_freq',
    labelKo: '탐색기 · 시작 메뉴 셸 충돌 빈도 (심층)',
    labelEn: 'Explorer & Shell Crash Frequency (Deep)',
    healthyMeasuredKo: '0건 (안정)',
    healthyMeasuredEn: '0 crashes',
    deepOnly: true
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_profile_list_bak',
    labelKo: '사용자 프로필(.bak) 및 임시 프로필 로그인 오류 (심층)',
    labelEn: 'User Profile (.bak) & Temp Logon Faults (Deep)',
    healthyMeasuredKo: '정상 (임시 프로필 없음)',
    healthyMeasuredEn: 'Clean',
    deepOnly: true
  },

  // integrity_disk (8 checks)
  {
    domain: 'integrity_disk',
    checkId: 'chk_pending_xml',
    labelKo: 'WinSxS 업데이트 잠금 파일 (pending.xml)',
    labelEn: 'WinSxS pending.xml Lock',
    healthyMeasuredKo: '없음 (정상)',
    healthyMeasuredEn: 'Clean'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_smart_disk',
    labelKo: '물리 디스크 SMART 하드웨어 상태',
    labelEn: 'Physical Disk SMART Health',
    healthyMeasuredKo: '정상 (2개 드라이브)',
    healthyMeasuredEn: 'Healthy (2 disks)'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_c_freespace',
    labelKo: '시스템 드라이브(C:) 여유 공간',
    labelEn: 'System Drive (C:) Free Space',
    healthyMeasuredKo: '148.5 GB 여유',
    healthyMeasuredEn: '148.5 GB free'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_windows_old',
    labelKo: '이전 버전 백업 (C:\\Windows.old)',
    labelEn: 'Previous Windows.old Folder',
    healthyMeasuredKo: '없음 (0 GB)',
    healthyMeasuredEn: 'Not present'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_vss_service',
    labelKo: '볼륨 섀도 복사본 (VSS · 시스템 복원)',
    labelEn: 'Volume Shadow Copy (VSS)',
    healthyMeasuredKo: 'Running (Manual)',
    healthyMeasuredEn: 'Running (Manual)'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_task_sched',
    labelKo: '작업 스케줄러 서비스 (Schedule)',
    labelEn: 'Task Scheduler Service',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_recycle_bin',
    labelKo: '휴지통 점유 용량 및 손상 여부 ($Recycle.Bin)',
    labelEn: 'Recycle Bin Usage & Integrity',
    healthyMeasuredKo: '124.0 MB',
    healthyMeasuredEn: '124.0 MB'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_dism_health',
    labelKo: 'DISM 구성 요소 저장소 무결성 (심층)',
    labelEn: 'DISM Component Store Health (Deep)',
    healthyMeasuredKo: '정상 (Healthy)',
    healthyMeasuredEn: 'Healthy',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_wmi_repo',
    labelKo: 'WMI 시스템 관리 저장소 (심층)',
    labelEn: 'WMI Repository Consistency (Deep)',
    healthyMeasuredKo: '일관성 정상',
    healthyMeasuredEn: 'Consistent',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_winre_status',
    labelKo: 'Windows 복구 환경(WinRE) 활성 상태 (심층)',
    labelEn: 'Windows Recovery Environment (WinRE) (Deep)',
    healthyMeasuredKo: 'Enabled (복구 이미지 활성)',
    healthyMeasuredEn: 'Enabled',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_os_activation',
    labelKo: 'Windows 정품 인증 및 라이선스 서비스 (심층)',
    labelEn: 'Windows Activation & License Status (Deep)',
    healthyMeasuredKo: '정품 인증됨 (Licensed)',
    healthyMeasuredEn: 'Licensed',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_ntfs_dirty_bit',
    labelKo: '시스템 볼륨 NTFS Dirty 비트 상태 (심층)',
    labelEn: 'OS Volume NTFS Dirty Bit (Deep)',
    healthyMeasuredKo: 'Clean (정상)',
    healthyMeasuredEn: 'Clean',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_storage_reliability',
    labelKo: 'SSD · NVMe 수명(Wear) · 온도 · I/O 오류 카운터 (심층)',
    labelEn: 'Storage Reliability Counter (Wear · Temp · Errors, Deep)',
    healthyMeasuredKo: 'Wear 2% · 36°C · 오류 0건',
    healthyMeasuredEn: 'Wear 2% · 36°C · 0 errors',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_ntfs_controller_evts',
    labelKo: 'NTFS · Disk · NVMe 컨트롤러 I/O 오류 이벤트 (심층)',
    labelEn: 'NTFS / Disk / NVMe Controller Fault Events (Deep)',
    healthyMeasuredKo: '최근 14일 오류 0건',
    healthyMeasuredEn: '0 errors in 14d',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_bcd_boot_config',
    labelKo: 'BCD 부트로더 보안 · 자동 복구 플래그 (심층)',
    labelEn: 'BCD Boot Loader Security & Recovery Flags (Deep)',
    healthyMeasuredKo: '정상 (표준 부팅 플래그)',
    healthyMeasuredEn: 'Standard Boot Flags',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_shadow_restore_points',
    labelKo: '시스템 복원 지점(VSS 섀도 복사본, 심층)',
    labelEn: 'System Restore Points (Win32_ShadowCopy, Deep)',
    healthyMeasuredKo: '복원 지점 2개 확보됨',
    healthyMeasuredEn: '2 snapshots',
    deepOnly: true
  },

  // perf_power (11 checks)
  {
    domain: 'perf_power',
    checkId: 'chk_temp_mb',
    labelKo: 'Windows 임시 폴더 (%TEMP% + Temp)',
    labelEn: 'Windows Temp Folders',
    healthyMeasuredKo: '38.4 MB',
    healthyMeasuredEn: '38.4 MB',
    issue: {
      id: 'sim_temp_bloat',
      domain: 'perf_power',
      severity: 'warning',
      titleKo: '누적된 Windows 임시 파일 1,280 MB 정리 필요',
      titleEn: '1,280 MB of accumulated Windows temp files need cleanup',
      evidenceKo: '%TEMP% (840 MB) + C:\\Windows\\Temp (440 MB) — 디스크 공간 확보 가능',
      evidenceEn: '%TEMP% (840 MB) + C:\\Windows\\Temp (440 MB) reclaimable',
      impactKo: '불필요한 SSD 용량 점유와 설치 프로그램 임시 압축 해제 지연을 줄입니다.',
      impactEn: 'Frees SSD space and speeds up installer operations.',
      recommendedFixKey: 'clearTemp',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 6
    }
  },
  {
    domain: 'perf_power',
    checkId: 'chk_prefetch',
    labelKo: 'Prefetch 프리패치 캐시',
    labelEn: 'Windows Prefetch Cache',
    healthyMeasuredKo: '48.1 MB',
    healthyMeasuredEn: '48.1 MB'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_tdr_delay',
    labelKo: '절전 복귀 GPU 타임아웃 가드 (TdrDelay)',
    labelEn: 'GPU Sleep-Wake TdrDelay Guard',
    healthyMeasuredKo: '8초 (보호 적용됨)',
    healthyMeasuredEn: '8s (Guarded)',
    issue: {
      id: 'sim_sleep_tdr',
      domain: 'perf_power',
      severity: 'info',
      titleKo: '절전 모드 복귀 블랙스크린 예방용 TdrDelay 가드 미설정',
      titleEn: 'Sleep-wake black screen TdrDelay guard not applied',
      evidenceKo: 'GraphicsDrivers\\TdrDelay = 기본값(2초) — 8초 완화 및 USB 절전 버그 보정 권장',
      evidenceEn: 'GraphicsDrivers\\TdrDelay = Default(2s) — 8s sleep guard recommended',
      impactKo: '절전 해제 시 모니터 무신호 또는 화면 프리징 증상을 예방합니다.',
      impactEn: 'Prevents black screens or display driver hangs when waking from sleep.',
      recommendedFixKey: 'fixSleepWakeBug',
      needsReboot: true,
      safeToBatch: true,
      estimatedSec: 5
    }
  },
  {
    domain: 'perf_power',
    checkId: 'chk_usb_suspend',
    labelKo: 'USB 선택적 절전 전원 정책',
    labelEn: 'USB Selective Suspend Policy',
    healthyMeasuredKo: '비활성 (안정)',
    healthyMeasuredEn: 'Disabled (Stable)'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_sysmain',
    labelKo: 'SysMain 앱 실행 가속 서비스',
    labelEn: 'SysMain Prefetch Service',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_power_plan',
    labelKo: '활성 전원 관리 옵션',
    labelEn: 'Active Power Plan',
    healthyMeasuredKo: '균형/고성능 정상',
    healthyMeasuredEn: 'Balanced/Performance'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_hiberfil',
    labelKo: '최대 절전 파일 점유 (hiberfil.sys)',
    labelEn: 'Hibernation File Footprint (hiberfil.sys)',
    healthyMeasuredKo: '비활성 (0 GB)',
    healthyMeasuredEn: 'Disabled (0 GB)'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_fast_startup',
    labelKo: '빠른 시작(HiberbootEnabled) 커널 상태 유지 충돌',
    labelEn: 'Fast Startup (HiberbootEnabled) Session Check',
    healthyMeasuredKo: '비활성 (클린 부팅)',
    healthyMeasuredEn: 'Disabled (Clean Boot)'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_dx_cache',
    labelKo: 'DirectX 셰이더 캐시 (심층)',
    labelEn: 'DirectX Shader Cache (Deep)',
    healthyMeasuredKo: '42.0 MB',
    healthyMeasuredEn: '42.0 MB',
    deepOnly: true,
    issue: {
      id: 'sim_dx_cache',
      domain: 'perf_power',
      severity: 'info',
      titleKo: '누적된 구형 DirectX 셰이더 캐시(684 MB) 정리 권장',
      titleEn: 'Bloated DirectX shader cache (684 MB) detected',
      evidenceKo: 'D3DSCache 폴더 크기: 684.0 MB (권장 512 MB 초과)',
      evidenceEn: 'D3DSCache size: 684.0 MB (> 512 MB threshold)',
      impactKo: '그래픽 드라이버 갱신 후 남은 셰이더 파편으로 인한 프레임 끊김을 예방합니다.',
      impactEn: 'Clears stale shader fragments to prevent frame stutters.',
      recommendedFixKey: 'clearDirectXCache',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 4
    }
  },
  {
    domain: 'perf_power',
    checkId: 'chk_startup_pressure',
    labelKo: '시작 프로그램 및 백그라운드 메모리 점유 (심층)',
    labelEn: 'Startup Apps & Memory Pressure (Deep)',
    healthyMeasuredKo: '시작 항목 6개 · RAM 46%',
    healthyMeasuredEn: '6 startup items · 46% RAM',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_pagefile_pressure',
    labelKo: '가상 메모리(Pagefile) 커밋 점유율 (심층)',
    labelEn: 'Virtual Memory Commit Load (Deep)',
    healthyMeasuredKo: '42% 사용 중',
    healthyMeasuredEn: '42% committed',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_boot_delay_evt',
    labelKo: 'Windows 부팅 성능 및 지연 이벤트 (심층)',
    labelEn: 'Boot Duration & Degradation Events (Deep)',
    healthyMeasuredKo: '최근 부팅 16.4s (정상)',
    healthyMeasuredEn: 'Last boot 16.4s (Nominal)',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_reliability_index',
    labelKo: 'Windows 안정성 모니터 지수 (Reliability Index, 심층)',
    labelEn: 'Windows Reliability Stability Index (Deep)',
    healthyMeasuredKo: '9.4 / 10.0',
    healthyMeasuredEn: '9.4 / 10.0',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_battery_health',
    labelKo: '노트북 배터리 잔여 수명 (설계 대비 충전 용량, 심층)',
    labelEn: 'Battery Health vs Design Capacity (Deep)',
    healthyMeasuredKo: '92%',
    healthyMeasuredEn: '92%',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_powercfg_wake_requests',
    labelKo: '절전 해제 원인 · 활성 절전 방해 요청 (powercfg, 심층)',
    labelEn: 'Powercfg LastWake & Sleep Blockers (Deep)',
    healthyMeasuredKo: '절전 차단 요청 0건',
    healthyMeasuredEn: '0 sleep blockers',
    deepOnly: true
  },

  // peripherals_audio (5 checks)
  {
    domain: 'peripherals_audio',
    checkId: 'chk_audio_svc',
    labelKo: 'Windows 오디오 서비스 (Audiosrv)',
    labelEn: 'Windows Audio Service (Audiosrv)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_bt_svc',
    labelKo: 'Bluetooth 지원 서비스 (bthserv)',
    labelEn: 'Bluetooth Support Service (bthserv)',
    healthyMeasuredKo: 'Running (Manual)',
    healthyMeasuredEn: 'Running (Manual)'
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_spooler',
    labelKo: '인쇄 스풀러 및 대기열 (Spooler)',
    labelEn: 'Print Spooler & Queue',
    healthyMeasuredKo: 'Running · 대기 파일 0개',
    healthyMeasuredEn: 'Running · 0 queued files'
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_time_sync',
    labelKo: 'Windows 시간 동기화 (w32time)',
    labelEn: 'Windows Time Sync (w32time)',
    healthyMeasuredKo: 'Running (Automatic)',
    healthyMeasuredEn: 'Running (Automatic)'
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_ime_svc',
    labelKo: '한글 입력기 · 터치 키보드 서비스 (IME)',
    labelEn: 'IME & Text Input Service',
    healthyMeasuredKo: '최신 Windows 입력 서비스 사용',
    healthyMeasuredEn: 'Modern TextInput Active'
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_printservice_errors',
    labelKo: 'PrintService/Admin 인쇄 오류 이벤트 로그 (심층)',
    labelEn: 'PrintService/Admin Error Event Log (Deep)',
    healthyMeasuredKo: '0건 (정상)',
    healthyMeasuredEn: '0 errors',
    deepOnly: true
  },

  // security_shell (10 checks)
  {
    domain: 'security_shell',
    checkId: 'chk_windefend',
    labelKo: 'Windows Defender 백신 서비스',
    labelEn: 'Windows Defender Antivirus',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_wscsvc',
    labelKo: 'Windows 보안 센터 (wscsvc)',
    labelEn: 'Windows Security Center (wscsvc)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_firewall',
    labelKo: 'Windows Defender 방화벽 (mpssvc)',
    labelEn: 'Windows Defender Firewall (mpssvc)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_smb1_proto',
    labelKo: '취약한 레거시 SMBv1 프로토콜 차단',
    labelEn: 'Legacy SMBv1 Protocol Hardening',
    healthyMeasuredKo: '비활성화 (안전)',
    healthyMeasuredEn: 'Disabled (Secure)'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_taskmgr_policy',
    labelKo: '작업 관리자 실행 정책',
    labelEn: 'Task Manager Policy',
    healthyMeasuredKo: '정상 허용',
    healthyMeasuredEn: 'Allowed'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_uac_policy',
    labelKo: '사용자 계정 컨트롤(UAC) 보안 보호',
    labelEn: 'User Account Control (UAC)',
    healthyMeasuredKo: '활성 (정상)',
    healthyMeasuredEn: 'Enabled'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_wsearch',
    labelKo: 'Windows 검색 인덱싱 (WSearch)',
    labelEn: 'Windows Search Indexing (WSearch)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_icon_cache',
    labelKo: '탐색기 아이콘 캐시 (IconCache.db)',
    labelEn: 'Explorer IconCache.db',
    healthyMeasuredKo: '1.8 MB',
    healthyMeasuredEn: '1.8 MB',
    issue: {
      id: 'sim_icon_cache',
      domain: 'security_shell',
      severity: 'info',
      titleKo: '탐색기 아이콘 캐시(IconCache.db) 비대화 및 재생성 권장',
      titleEn: 'Explorer IconCache.db oversized and due for rebuild',
      evidenceKo: 'IconCache.db 용량 24.6 MB — 흰색 빈 아이콘 현상 예방 가능',
      evidenceEn: 'IconCache.db size 24.6 MB — rebuilding prevents blank icon glitches',
      impactKo: '바로가기나 실행 파일 아이콘이 깨지거나 느리게 표시되는 현상을 해결합니다.',
      impactEn: 'Resolves blank white shortcut icons and slow Explorer rendering.',
      recommendedFixKey: 'fixIconCache',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 5
    }
  },
  {
    domain: 'security_shell',
    checkId: 'chk_defender_sigs',
    labelKo: 'Defender 실시간 보호 및 정의 최신성 (심층)',
    labelEn: 'Defender Real-Time & Signature Age (Deep)',
    healthyMeasuredKo: '실시간 활성 · 정의 0일 경과',
    healthyMeasuredEn: 'Active · Sig age 0d',
    deepOnly: true
  },
  {
    domain: 'security_shell',
    checkId: 'chk_thumb_cache',
    labelKo: '탐색기 썸네일 미리보기 캐시 (심층)',
    labelEn: 'Explorer Thumbnail Cache (Deep)',
    healthyMeasuredKo: '28.5 MB',
    healthyMeasuredEn: '28.5 MB',
    deepOnly: true
  },
  {
    domain: 'security_shell',
    checkId: 'chk_tpm_secureboot_vbs',
    labelKo: 'Secure Boot · TPM 2.0 · VBS 메모리 무결성 (심층)',
    labelEn: 'Secure Boot, TPM & VBS Posture (Deep)',
    healthyMeasuredKo: 'SecureBoot=Enabled · TPM 준비 · VBS=실행 중',
    healthyMeasuredEn: 'SecureBoot=Enabled · TPM Ready · VBS=Running',
    deepOnly: true
  },
  {
    domain: 'security_shell',
    checkId: 'chk_scheduled_tasks',
    labelKo: '비표준 스크립트 실행 예약 작업 점검 (심층)',
    labelEn: 'Suspicious Script Scheduled Tasks (Deep)',
    healthyMeasuredKo: '이상 없음',
    healthyMeasuredEn: 'Clean',
    deepOnly: true
  },
  {
    domain: 'security_shell',
    checkId: 'chk_defender_exclusions_firewall',
    labelKo: 'Defender 위험 예외 경로 · 방화벽 프로필 상태 (심층)',
    labelEn: 'Defender Broad Exclusions & Firewall Profiles (Deep)',
    healthyMeasuredKo: '위험 예외 없음 · 방화벽 전 프로필 활성',
    healthyMeasuredEn: 'No broad exclusions · Firewall active',
    deepOnly: true
  }
];

export const HEAVY_INTEGRITY_CHECK_IDS = new Set<string>(['chk_dism_health', 'chk_wmi_repo']);

export interface DomainProbeDescriptor {
  checkId: string;
  domain: ScanDomainId;
  labelKo: string;
  labelEn: string;
  deepOnly: boolean;
  isHeavy: boolean;
}

export const getDomainProbeSpecs = (
  domain: ScanDomainId,
  depth: ScanDepth,
  skipHeavyChecks: boolean = false
): DomainProbeDescriptor[] =>
  PREVIEW_PROBE_SPECS.filter(
    (s) =>
      s.domain === domain &&
      (depth === 'deep' || !s.deepOnly) &&
      (!skipHeavyChecks || !HEAVY_INTEGRITY_CHECK_IDS.has(s.checkId))
  ).map((s) => ({
    checkId: s.checkId,
    domain: s.domain,
    labelKo: s.labelKo,
    labelEn: s.labelEn,
    deepOnly: Boolean(s.deepOnly),
    isHeavy: HEAVY_INTEGRITY_CHECK_IDS.has(s.checkId)
  }));

export const getProbeCountSummary = (skipHeavyChecks: boolean = false) => ({
  quick: PREVIEW_PROBE_SPECS.filter((s) => !s.deepOnly).length,
  deep: PREVIEW_PROBE_SPECS.filter(
    (s) => !skipHeavyChecks || !HEAVY_INTEGRITY_CHECK_IDS.has(s.checkId)
  ).length
});

export interface ScanDurationEstimate {
  minSec: number;
  maxSec: number;
  probeCount: number;
}

const DOMAIN_DURATION_WEIGHTS: Record<
  ScanDomainId,
  { quickMin: number; quickMax: number; deepMin: number; deepMax: number }
> = {
  update_store: { quickMin: 1.2, quickMax: 2.0, deepMin: 2.8, deepMax: 4.5 },
  network_dns: { quickMin: 1.0, quickMax: 1.6, deepMin: 2.0, deepMax: 3.4 },
  bsod_driver: { quickMin: 1.4, quickMax: 2.4, deepMin: 3.0, deepMax: 5.0 },
  apps_runtime: { quickMin: 1.1, quickMax: 1.8, deepMin: 2.6, deepMax: 4.2 },
  integrity_disk: { quickMin: 1.3, quickMax: 2.2, deepMin: 4.4, deepMax: 7.5 },
  perf_power: { quickMin: 0.9, quickMax: 1.5, deepMin: 2.0, deepMax: 3.4 },
  peripherals_audio: { quickMin: 0.8, quickMax: 1.4, deepMin: 1.7, deepMax: 2.8 },
  security_shell: { quickMin: 0.9, quickMax: 1.5, deepMin: 2.0, deepMax: 3.3 }
};

export const estimateScanDurationRange = (
  domains: ScanDomainId[],
  depth: ScanDepth,
  isLive: boolean,
  isOfflineTarget: boolean,
  skipHeavyChecks: boolean = false
): ScanDurationEstimate => {
  if (domains.length === 0) {
    return { minSec: 0, maxSec: 0, probeCount: 0 };
  }
  const selectedSet = new Set(domains);
  const probeCount = PREVIEW_PROBE_SPECS.filter(
    (s) =>
      selectedSet.has(s.domain) &&
      (depth === 'deep' || !s.deepOnly) &&
      (!skipHeavyChecks || !HEAVY_INTEGRITY_CHECK_IDS.has(s.checkId))
  ).length;

  if (!isLive) {
    const concurrency = Math.max(1, Math.min(3, domains.length));
    const batches = Math.ceil(domains.length / concurrency);
    const est = Math.max(1, Math.round(batches * (depth === 'deep' ? 0.25 : 0.12) + 0.4));
    return { minSec: est, maxSec: Math.max(est, est + 1), probeCount };
  }

  let sumMin = 0;
  let sumMax = 0;
  for (const d of domains) {
    const w = DOMAIN_DURATION_WEIGHTS[d];
    let dMin = depth === 'deep' ? w.deepMin : w.quickMin;
    let dMax = depth === 'deep' ? w.deepMax : w.quickMax;
    if (skipHeavyChecks && depth === 'deep' && d === 'integrity_disk') {
      dMin = 2.2;
      dMax = 3.6;
    }
    const modeFactor = isOfflineTarget && d !== 'integrity_disk' ? 0.65 : 1;
    sumMin += dMin * modeFactor;
    sumMax += dMax * modeFactor;
  }

  const concurrency = Math.max(1, Math.min(2, domains.length));
  const minSec = Math.max(1, Math.round(sumMin / concurrency + 0.6));
  const maxSec = Math.max(minSec + 1, Math.ceil(sumMax / concurrency + 1.2));
  return { minSec, maxSec, probeCount };
};

const scanDomainPreview = async (
  domain: ScanDomainId,
  depth: ScanDepth,
  resolvedKeys: Set<string>,
  skipHeavyChecks: boolean = false
): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  await new Promise((r) => setTimeout(r, depth === 'deep' ? 140 : 70));

  const specs = PREVIEW_PROBE_SPECS.filter(
    (s) =>
      s.domain === domain &&
      (depth === 'deep' || !s.deepOnly) &&
      (!skipHeavyChecks || !HEAVY_INTEGRITY_CHECK_IDS.has(s.checkId))
  );

  const checks: ScanCheckDetail[] = [];
  const issues: ScanIssue[] = [];

  const baselineFixCutoffs = readRemediationBaseline().fixCutoffs || {};
  const isPreviewFixResolved = (fixKey: string) =>
    resolvedKeys.has(fixKey) || Boolean(baselineFixCutoffs[fixKey]);

  for (const spec of specs) {
    const hasActiveIssue = spec.issue && !isPreviewFixResolved(spec.issue.recommendedFixKey);
    if (hasActiveIssue && spec.issue) {
      issues.push(spec.issue);
      checks.push({
        id: spec.checkId,
        labelKo: spec.labelKo,
        labelEn: spec.labelEn,
        measuredKo: spec.issue.evidenceKo,
        measuredEn: spec.issue.evidenceEn,
        status: spec.issue.severity === 'critical' ? 'failed' : 'warning',
        deepOnly: spec.deepOnly
      });
    } else {
      checks.push({
        id: spec.checkId,
        labelKo: spec.labelKo,
        labelEn: spec.labelEn,
        measuredKo: spec.healthyMeasuredKo,
        measuredEn: spec.healthyMeasuredEn,
        status: 'passed',
        deepOnly: spec.deepOnly
      });
    }
  }

  const bsodEvents: BsodEventRecord[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];
  const nowPreviewTs = new Date(Date.now() - 3600_000).toISOString().slice(0, 19).replace('T', ' ');

  if (domain === 'update_store' && !isPreviewFixResolved('clearWUCache')) {
    diagnosticEvents.push({
      id: 'evt-wu-0x80070002',
      kind: 'update_error',
      code: '0x80070002',
      source: 'WindowsUpdateClient',
      timestamp: nowPreviewTs,
      occurrenceCount: 2,
      detailKo: '누적 업데이트 설치 단계에서 지정된 다운로드 캐시 파일을 찾을 수 없음',
      detailEn: 'Windows Update could not find expected cached payload files during install',
      recommendedFixKey: 'clearWUCache',
      severity: 'warning'
    });
  }

  if (domain === 'bsod_driver') {
    if (!isPreviewFixResolved('fixSleepWakeBug')) {
      const cat = resolveBsodCatalogEntry('0x00000116');
      bsodEvents.push({
        code: '0x00000116',
        symbol: cat.symbol,
        timestamp: new Date(Date.now() - 86400_000).toISOString().slice(0, 19).replace('T', ' '),
        source: 'BugCheck 1001 (Preview)',
        parameters: '0xffffd18a42190010, 0xfffff8037a1204f0, 0xffffffffc000009a, 0x0000000000000004',
        dumpFile: 'C:\\Windows\\Minidump\\preview-121026-01.dmp',
        causeKo: cat.causeKo,
        causeEn: cat.causeEn,
        actionKo: cat.actionKo,
        actionEn: cat.actionEn,
        recommendedFixKey: cat.recommendedFixKey,
        severity: cat.severity
      });
    }
    if (!isPreviewFixResolved('clearDirectXCache')) {
      diagnosticEvents.push({
        id: 'evt-drv-lke-141',
        kind: 'driver_fault',
        code: 'LiveKernelEvent 141',
        source: 'Display / GPU Driver (TDR)',
        timestamp: nowPreviewTs,
        occurrenceCount: 2,
        detailKo: '그래픽 하드웨어 응답 지연으로 디스플레이 드라이버가 재설정됨',
        detailEn: 'Display driver failed to respond in time and recovered via TDR',
        recommendedFixKey: 'clearDirectXCache',
        severity: 'warning'
      });
    }
    if (!isPreviewFixResolved('fixPnP')) {
      diagnosticEvents.push({
        id: 'evt-drv-pnp-43',
        kind: 'driver_fault',
        code: 'PnP Code 43',
        source: 'USB xHCI / Peripheral',
        timestamp: nowPreviewTs,
        occurrenceCount: 1,
        detailKo: '장치 관리자 PnP 장치 구성 오류(Code 43) 플래그 감지',
        detailEn: 'PnP peripheral flagged with ConfigManagerErrorCode 43',
        recommendedFixKey: 'fixPnP',
        severity: 'warning'
      });
    }
  }

  if (domain === 'apps_runtime' && !isPreviewFixResolved('appRepair')) {
    diagnosticEvents.push({
      id: 'evt-app-explorer',
      kind: 'app_crash',
      code: 'Event 1000 (0xc0000005)',
      source: 'explorer.exe',
      timestamp: nowPreviewTs,
      occurrenceCount: 3,
      detailKo: '메모리 액세스 위반(0xc0000005)으로 셸/응용프로그램 비정상 종료 3건 기록',
      detailEn: 'Application Error 1000 (0xc0000005) access violation recorded 3 times',
      recommendedFixKey: 'appRepair',
      severity: 'info'
    });
  }

  const previewEnvNotes = buildPreviewEnvironmentContext().suppressedNotes.filter(
    (n) => n.domain === domain
  );

  return {
    domain,
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    bsodEvents,
    diagnosticEvents,
    envSuppressedNotes: previewEnvNotes.length > 0 ? previewEnvNotes : undefined,
    durationMs: Date.now() - startedAt
  };
};

const isRealCmdResult = (res?: { success?: boolean; output?: string } | null): boolean => {
  if (!res || !res.success) return false;
  const out = String(res.output || '');
  if (!out || out.startsWith('Web Console CMD Execute Simulated:')) return false;
  return true;
};

const extractCmdSections = (output: string): Record<string, string> => {
  const sections: Record<string, string> = {};
  const lines = String(output || '').split(/\r?\n/);
  let current = '__preamble__';
  const buf: Record<string, string[]> = { __preamble__: [] };
  for (const line of lines) {
    const m = line.trim().match(/^==([A-Z0-9_]+)==$/);
    if (m) {
      current = m[1];
      if (!buf[current]) buf[current] = [];
      continue;
    }
    buf[current].push(line);
  }
  for (const [k, arr] of Object.entries(buf)) {
    sections[k] = arr.join('\n').trim();
  }
  return sections;
};

const parseDirSummaryStats = (dirOutput: string): { fileCount: number; totalMb: number; bytes: number } => {
  if (!dirOutput) return { fileCount: 0, totalMb: 0, bytes: 0 };
  const matches = Array.from(
    dirOutput.matchAll(/(\d[\d,]*)\s*(?:File\(s\)|개\s*파일)[^\d\n]*(\d[\d,]*)\s*(?:bytes|바이트)/gi)
  );
  if (matches.length === 0) return { fileCount: 0, totalMb: 0, bytes: 0 };
  const last = matches[matches.length - 1];
  const fileCount = Number(String(last[1] || '0').replace(/,/g, '')) || 0;
  const bytes = Number(String(last[2] || '0').replace(/,/g, '')) || 0;
  return {
    fileCount,
    bytes,
    totalMb: Math.round((bytes / (1024 * 1024)) * 10) / 10
  };
};

const parseRegStartDisabled = (sectionText: string, controlSet: string, serviceNames: string[]): string[] => {
  const disabled: string[] = [];
  if (!sectionText) return disabled;
  for (const svc of serviceNames) {
    const blockMatch = sectionText.match(
      new RegExp(`${controlSet}\\\\Services\\\\${svc}[\\s\\S]*?(?=(HKEY_LOCAL_MACHINE\\\\|$))`, 'i')
    );
    if (blockMatch && /Start\s+REG_DWORD\s+0x0*4\b/i.test(blockMatch[0])) {
      disabled.push(svc);
    }
  }
  return disabled;
};

const resolveCmdControlSet = (sectionText: string): string => {
  const m = sectionText.match(/Current\s+REG_DWORD\s+0x([0-9a-fA-F]+)/i);
  if (m && m[1]) {
    const num = parseInt(m[1], 16);
    if (num >= 1 && num <= 99) {
      return `ControlSet${String(num).padStart(3, '0')}`;
    }
  }
  return 'ControlSet001';
};

const fetchSystemTelemetryOfflineWinPECmd = async (
  safeDrive: string,
  isWinPE: boolean
): Promise<SystemTelemetrySnapshot> => {
  const swKey = `AhBiCMDTEL_${Math.floor(1000 + Math.random() * 8999)}`;
  const cmd = [
    `@echo off`,
    `echo ==WIN_EXISTS==`,
    `if exist "${safeDrive}\\Windows\\System32" (echo YES) else (echo NO)`,
    `echo ==PENDING==`,
    `if exist "${safeDrive}\\Windows\\WinSxS\\pending.xml" (echo YES) else (echo NO)`,
    `echo ==DISKFREE==`,
    `fsutil volume diskfree ${safeDrive} 2>nul`,
    `echo ==SW_REG==`,
    `reg load HKLM\\${swKey} "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion" /v ProductName 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion" /v DisplayVersion 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion" /v CurrentBuild 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion" /v UBR 2>nul & reg unload HKLM\\${swKey} >nul 2>&1)`,
    `echo ==BITLOCKER==`,
    `manage-bde -status ${safeDrive} 2>nul`,
    `echo ==MEM==`,
    `wmic ComputerSystem get TotalPhysicalMemory /value 2>nul`
  ].join(' & ');

  const res = await systemApi.runCmd(cmd).catch(() => null);
  const sec = isRealCmdResult(res) ? extractCmdSections(String(res?.output || '')) : {};
  const swReg = sec.SW_REG || '';
  const pn = swReg.match(/ProductName\s+REG_SZ\s+(.+)/i)?.[1]?.trim() || '';
  const dv = swReg.match(/DisplayVersion\s+REG_SZ\s+(.+)/i)?.[1]?.trim();
  const cb = swReg.match(/CurrentBuild\s+REG_SZ\s+(\d+)/i)?.[1]?.trim();
  const ubrHex = swReg.match(/UBR\s+REG_DWORD\s+0x([0-9a-fA-F]+)/i)?.[1];
  const ubr = ubrHex ? String(parseInt(ubrHex, 16)) : undefined;

  let cTotalGb = 0;
  let cFreeGb = 0;
  const df = sec.DISKFREE || '';
  const freeMatches = df.match(/(\d[\d,]*)\s*\(/g);
  const nums = Array.from(df.matchAll(/:\s*(\d[\d,]*)/g)).map((m) => Number(m[1].replace(/,/g, '')));
  if (nums.length >= 2) {
    cFreeGb = Math.round((nums[0] / 1024 ** 3) * 10) / 10;
    cTotalGb = Math.round((nums[1] / 1024 ** 3) * 10) / 10;
  } else if (freeMatches && freeMatches.length >= 2) {
    cFreeGb = Math.round((Number(freeMatches[0].replace(/[^0-9]/g, '')) / 1024 ** 3) * 10) / 10;
    cTotalGb = Math.round((Number(freeMatches[1].replace(/[^0-9]/g, '')) / 1024 ** 3) * 10) / 10;
  }
  const cFreePercent = cTotalGb > 0 ? Math.round((cFreeGb / cTotalGb) * 100) : 0;

  let ramTotalGb = 0;
  const memM = (sec.MEM || '').match(/TotalPhysicalMemory=(\d+)/i);
  if (memM && memM[1]) {
    ramTotalGb = Math.round((Number(memM[1]) / 1024 ** 3) * 10) / 10;
  }

  let bitLockerStatus: string | undefined;
  const bl = sec.BITLOCKER || '';
  if (/Lock Status:\s*Locked/i.test(bl)) bitLockerStatus = 'Locked';
  else if (/Protection Status:\s*Protection On/i.test(bl)) bitLockerStatus = 'Protected';
  else if (/Fully Decrypted/i.test(bl)) bitLockerStatus = 'Off';

  let resolvedCaption = pn;
  if (cb && parseInt(cb, 10) >= 22000 && resolvedCaption.includes('Windows 10')) {
    resolvedCaption = resolvedCaption.replace(/Windows 10/g, 'Windows 11');
  }

  return {
    osCaption: resolvedCaption
      ? `${resolvedCaption} (${safeDrive} · ${isWinPE ? 'WinPE CMD' : 'Offline CMD'})`
      : isWinPE
      ? `Windows Offline OS (${safeDrive} · WinPE CMD)`
      : `Windows Offline OS (${safeDrive} · Multi-Boot CMD)`,
    osBuild: cb || 'Offline',
    osDisplayVersion: dv,
    osUbr: ubr,
    uptimeHours: 0,
    ramTotalGb,
    ramUsedPercent: 0,
    cFreeGb,
    cTotalGb,
    cFreePercent,
    pendingReboot: (sec.PENDING || '').includes('YES'),
    bitLockerStatus
  };
};

const fetchSystemTelemetryOfflineWinPE = async (
  targetDrive: string,
  isWinPE: boolean = true
): Promise<SystemTelemetrySnapshot> => {
  const safeDrive = normalizeTargetDrive(targetDrive);
  if (useAppStore.getState().hasPowerShell === false) {
    return fetchSystemTelemetryOfflineWinPECmd(safeDrive, isWinPE);
  }
  const telRand = `${Date.now().toString(36).slice(-4)}_${Math.floor(1000 + Math.random() * 8999)}`;
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    $drv = "${safeDrive}"
    $dInfo = [System.IO.DriveInfo]::GetDrives() | Where-Object { $_.Name -eq "$drv\\" } | Select-Object -First 1
    $cTotal = if ($dInfo -and $dInfo.TotalSize) { [math]::Round($dInfo.TotalSize / 1GB, 1) } else { 0 }
    $cFree = if ($dInfo -and $dInfo.AvailableFreeSpace) { [math]::Round($dInfo.AvailableFreeSpace / 1GB, 1) } else { 0 }
    $cFreePct = if ($cTotal -gt 0) { [math]::Round(($cFree / $cTotal) * 100, 0) } else { 0 }
    $cs = Get-CimInstance Win32_ComputerSystem
    $ramTotal = if ($cs -and $cs.TotalPhysicalMemory) { [math]::Round($cs.TotalPhysicalMemory / 1GB, 1) } else { 0 }
    $build = "Offline"
    $kPath = "$drv\\Windows\\System32\\ntoskrnl.exe"
    if (Test-Path $kPath) {
      $vi = (Get-Item $kPath).VersionInfo
      if ($vi.ProductBuildPart) { $build = [string]$vi.ProductBuildPart }
    }
    $pending = Test-Path "$drv\\Windows\\WinSxS\\pending.xml"

    $boardModel = ""
    $biosVer = ""
    $biosDate = ""
    $ramSummary = ""
    $cpuModel = ""
    $gpuSummary = ""
    try {
      $bb = Get-CimInstance Win32_BaseBoard | Select-Object -First 1
      if ($bb) { $boardModel = ("$($bb.Manufacturer) $($bb.Product)").Trim() }
      $bios = Get-CimInstance Win32_BIOS | Select-Object -First 1
      if ($bios) {
        $biosVer = ([string]$bios.SMBIOSBIOSVersion).Trim()
        if ($bios.ReleaseDate) { $biosDate = ([datetime]$bios.ReleaseDate).ToString('yyyy-MM') }
      }
      $dimms = @(Get-CimInstance Win32_PhysicalMemory)
      if ($dimms.Count -gt 0) {
        $spd = ($dimms | Where-Object { $_.Speed -gt 0 } | Select-Object -First 1).Speed
        $ramSummary = if ($spd) { "$($dimms.Count) DIMM · $($spd)MT/s" } else { "$($dimms.Count) DIMM" }
      }
      $cpuObj = Get-CimInstance Win32_Processor | Select-Object -First 1
      if ($cpuObj -and $cpuObj.Name) { $cpuModel = ([string]$cpuObj.Name -replace '\\s+', ' ').Trim() }
      $gpuObj = Get-CimInstance Win32_VideoController | Select-Object -First 1
      if ($gpuObj -and $gpuObj.Name) { $gpuSummary = ([string]$gpuObj.Name).Trim() }
    } catch {}

    $osProductName = ""
    $osDisplayVer = ""
    $osUbr = ""
    $swTelKey = "AhBiTEL_SW_${telRand}"
    $swTelLoaded = $false
    try {
      $swHivePath = "$drv\\Windows\\System32\\config\\SOFTWARE"
      if (Test-Path $swHivePath) {
        $null = & reg.exe load "HKLM\\$swTelKey" "$swHivePath" 2>&1
        if ($LASTEXITCODE -eq 0) {
          $swTelLoaded = $true
          $rk = $null
          try {
            $rk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey("$swTelKey\\Microsoft\\Windows NT\\CurrentVersion", $false)
            if ($null -ne $rk) {
              $pn = $rk.GetValue("ProductName", $null)
              $dv = $rk.GetValue("DisplayVersion", $null)
              $cb = $rk.GetValue("CurrentBuild", $null)
              $ub = $rk.GetValue("UBR", $null)
              if ($pn) { $osProductName = [string]$pn }
              if ($dv) { $osDisplayVer = [string]$dv }
              if ($cb -and $build -eq "Offline") { $build = [string]$cb }
              if ($null -ne $ub) { $osUbr = [string]$ub }
            }
          } finally { if ($null -ne $rk) { $rk.Dispose() } }
        }
      }
    } catch {} finally {
      [gc]::Collect(); [gc]::WaitForPendingFinalizers()
      if ($swTelLoaded) { & reg.exe unload "HKLM\\$swTelKey" 2>&1 | Out-Null }
    }

    $secBoot = "Unknown"
    try {
      if (Get-Command Confirm-SecureBootUEFI -ErrorAction SilentlyContinue) {
        $sbVal = Confirm-SecureBootUEFI
        $secBoot = if ($sbVal) { "Enabled" } else { "Disabled" }
      }
    } catch { $secBoot = "Unsupported" }

    $tpmSum = ""
    try {
      $tpm = Get-Tpm
      if ($tpm -and $tpm.TpmPresent) {
        $tpmSum = if ($tpm.TpmReady) { "TPM Ready" } else { "TPM Present" }
      } elseif ($tpm) {
        $tpmSum = "No TPM"
      }
    } catch {}

    $blState = "Unknown"
    try {
      $blOut = (manage-bde -status $drv 2>&1 | Out-String)
      if ($blOut -match "Lock Status:\\s*Locked") {
        $blState = "Locked"
      } elseif ($blOut -match "Conversion Status:\\s*(.+)") {
        $conv = $Matches[1].Trim()
        if ($blOut -match "Protection Status:\\s*Protection On") { $blState = "Protected ($conv)" }
        elseif ($conv -match "Fully Decrypted") { $blState = "Off" }
        else { $blState = $conv }
      }
    } catch {}

    @{
      osBuild = $build
      osProductName = $osProductName
      osDisplayVersion = $osDisplayVer
      osUbr = $osUbr
      cpuModel = $cpuModel
      gpuSummary = $gpuSummary
      ramTotalGb = $ramTotal
      cFreeGb = $cFree
      cTotalGb = $cTotal
      cFreePercent = $cFreePct
      pendingReboot = [bool]$pending
      boardModel = $boardModel
      biosVersion = $biosVer
      biosDate = $biosDate
      ramSummary = $ramSummary
      secureBoot = $secBoot
      tpmSummary = $tpmSum
      bitLockerStatus = $blState
    } | ConvertTo-Json -Depth 2 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:WinPETelemetry');
  const data = extractJson(res.output);
  if (!res.success || !data) {
    return fetchSystemTelemetryOfflineWinPECmd(safeDrive, isWinPE);
  }
  const offName = data?.osProductName ? String(data.osProductName).trim() : '';
  return {
    osCaption: offName
      ? `${offName} (${safeDrive} · ${isWinPE ? 'WinPE' : 'Offline'})`
      : isWinPE
      ? `Windows Offline OS (${safeDrive} · WinPE)`
      : `Windows Offline OS (${safeDrive} · Multi-Boot)`,
    osBuild: data?.osBuild || 'Offline',
    osDisplayVersion: data?.osDisplayVersion ? String(data.osDisplayVersion) : undefined,
    osUbr: data?.osUbr ? String(data.osUbr) : undefined,
    cpuModel: data?.cpuModel ? String(data.cpuModel) : undefined,
    gpuSummary: data?.gpuSummary ? String(data.gpuSummary) : undefined,
    uptimeHours: 0,
    ramTotalGb: Number(data?.ramTotalGb || 0),
    ramUsedPercent: 0,
    cFreeGb: Number(data?.cFreeGb || 0),
    cTotalGb: Number(data?.cTotalGb || 0),
    cFreePercent: Number(data?.cFreePercent || 0),
    pendingReboot: Boolean(data?.pendingReboot),
    boardModel: data?.boardModel ? String(data.boardModel) : undefined,
    biosVersion: data?.biosVersion ? String(data.biosVersion) : undefined,
    biosDate: data?.biosDate ? String(data.biosDate) : undefined,
    ramSummary: data?.ramSummary ? String(data.ramSummary) : undefined,
    secureBoot: data?.secureBoot ? String(data.secureBoot) : undefined,
    tpmSummary: data?.tpmSummary ? String(data.tpmSummary) : undefined,
    bitLockerStatus: data?.bitLockerStatus ? String(data.bitLockerStatus) : undefined
  };
};

const scanDomainOfflineWinPECmd = async (
  domain: ScanDomainId,
  depth: ScanDepth,
  safeDrive: string,
  skipHeavyChecks: boolean = false,
  psFailureReason?: string
): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const checks: ScanCheckDetail[] = [];
  const issues: ScanIssue[] = [];
  const bsodEvents: BsodEventRecord[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];
  const randKey = `${Date.now().toString(36).slice(-3)}_${Math.floor(100 + Math.random() * 899)}`;
  const sysKey = `AhBiCMD_SYS_${randKey}`;
  const swKey = `AhBiCMD_SW_${randKey}`;

  const labelMap: Record<ScanDomainId, { ko: string; en: string }> = {
    update_store: { ko: 'Windows Update', en: 'Windows Update' },
    network_dns: { ko: '네트워크 · DNS', en: 'Network & DNS' },
    bsod_driver: { ko: 'BSOD · 드라이버', en: 'BSOD & Driver' },
    apps_runtime: { ko: '앱 · 런타임', en: 'Apps & Runtime' },
    integrity_disk: { ko: '무결성 · 디스크', en: 'OS Integrity & Disk' },
    perf_power: { ko: '성능 · 전원', en: 'Perf & Power' },
    peripherals_audio: { ko: '주변장치 · 오디오', en: 'Peripherals & Audio' },
    security_shell: { ko: '보안 · 셸', en: 'Security & Shell' }
  };

  let cmdParts: string[] = [
    `@echo off`,
    `echo ==WIN_EXISTS==`,
    `if exist "${safeDrive}\\Windows\\System32" (echo YES) else (echo NO)`
  ];

  if (domain === 'update_store') {
    cmdParts.push(
      `echo ==PENDING==`,
      `if exist "${safeDrive}\\Windows\\WinSxS\\pending.xml" (echo YES) else (echo NO)`,
      `echo ==CATROOT==`,
      `if exist "${safeDrive}\\Windows\\System32\\catroot2" (echo YES) else (echo NO)`,
      `echo ==WUDIR==`,
      `if exist "${safeDrive}\\Windows\\SoftwareDistribution\\Download" (dir /-c /s "${safeDrive}\\Windows\\SoftwareDistribution\\Download" 2>nul)`,
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\wuauserv" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\BITS" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\CryptSvc" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\TrustedInstaller" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\wuauserv" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\BITS" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\CryptSvc" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\TrustedInstaller" /v Start 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`,
      `echo ==SW_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" (reg load HKLM\\${swKey} "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (echo LOADED=1 & (reg query "HKLM\\${swKey}\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending" >nul 2>&1 && echo CBS_PENDING=1) & (reg query "HKLM\\${swKey}\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootInProgress" >nul 2>&1 && echo CBS_PENDING=1) & reg query "HKLM\\${swKey}\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU" /v NoAutoUpdate 2>nul & reg query "HKLM\\${swKey}\\Policies\\Microsoft\\Windows\\WindowsUpdate" /v DisableWindowsUpdateAccess 2>nul & reg unload HKLM\\${swKey} >nul 2>&1))`
    );
    if (depth === 'deep') {
      cmdParts.push(
        `echo ==CBS_ERRS==`,
        `if exist "${safeDrive}\\Windows\\Logs\\CBS\\CBS.log" (findstr /i /c:", Error " /c:"0x800" "${safeDrive}\\Windows\\Logs\\CBS\\CBS.log" 2>nul | find /c /v "") else (echo 0)`,
        `echo ==PANTHER_ERRS==`,
        `if exist "${safeDrive}\\Windows\\Panther\\setuperr.log" (findstr /r "." "${safeDrive}\\Windows\\Panther\\setuperr.log" 2>nul | find /c /v "") else (if exist "${safeDrive}\\$WINDOWS.~BT\\Sources\\Panther\\setuperr.log" (findstr /r "." "${safeDrive}\\$WINDOWS.~BT\\Sources\\Panther\\setuperr.log" 2>nul | find /c /v "") else (echo 0))`
      );
    }
  } else if (domain === 'network_dns') {
    cmdParts.push(
      `echo ==HOSTS_CNT==`,
      `if exist "${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts" (findstr /r /v "^# ^[ ]*$ ^$" "${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts" 2>nul | find /c /v "") else (echo 0)`,
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\Dhcp" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\Dnscache" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\NlaSvc" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\Dhcp" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\Dnscache" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\NlaSvc" /v Start 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`
    );
  } else if (domain === 'bsod_driver') {
    cmdParts.push(
      `echo ==MINIDUMP_DIR==`,
      `if exist "${safeDrive}\\Windows\\Minidump" (dir /-c /a-d "${safeDrive}\\Windows\\Minidump\\*.dmp" 2>nul)`,
      `echo ==MEMDMP==`,
      `if exist "${safeDrive}\\Windows\\MEMORY.DMP" (dir /-c "${safeDrive}\\Windows\\MEMORY.DMP" 2>nul)`,
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Control\\CrashControl" /v CrashDumpEnabled 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\storahci" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\stornvme" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Control\\CrashControl" /v CrashDumpEnabled 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\storahci" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\stornvme" /v Start 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`,
      `echo ==WEVT_BSOD==`,
      `if exist "${safeDrive}\\Windows\\System32\\winevt\\Logs\\System.evtx" (wevtutil qe "${safeDrive}\\Windows\\System32\\winevt\\Logs\\System.evtx" /lf:true /q:"*[System[(EventID=1001 or EventID=41)]]" /c:12 /rd:true /f:text 2>nul)`
    );
    if (depth === 'deep') {
      cmdParts.push(
        `echo ==LKD_DIR==`,
        `if exist "${safeDrive}\\Windows\\LiveKernelReports" (dir /-c /s "${safeDrive}\\Windows\\LiveKernelReports\\*.dmp" 2>nul)`,
        `echo ==SETUPAPI_ERRS==`,
        `if exist "${safeDrive}\\Windows\\INF\\setupapi.dev.log" (findstr /i /c:"!!!  Error" /c:"Exit status: FAILURE" "${safeDrive}\\Windows\\INF\\setupapi.dev.log" 2>nul | find /c /v "") else (echo 0)`
      );
    }
  } else if (domain === 'integrity_disk') {
    cmdParts.push(
      `echo ==PENDING==`,
      `if exist "${safeDrive}\\Windows\\WinSxS\\pending.xml" (echo YES) else (echo NO)`,
      `echo ==DISKFREE==`,
      `fsutil volume diskfree ${safeDrive} 2>nul`,
      `echo ==BITLOCKER==`,
      `manage-bde -status ${safeDrive} 2>nul`,
      `echo ==RECYCLE==`,
      `if exist "${safeDrive}\\$Recycle.Bin" (dir /-c /s /a "${safeDrive}\\$Recycle.Bin" 2>nul)`,
      `echo ==WINRE==`,
      `if exist "${safeDrive}\\Windows\\System32\\Recovery\\Winre.wim" (echo YES) else (echo NO)`,
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Control\\SafeBoot\\Option" /v OptionValue 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Control\\SafeBoot\\Option" /v OptionValue 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`,
      `echo ==SW_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" (reg load HKLM\\${swKey} "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (echo LOADED=1 & reg unload HKLM\\${swKey} >nul 2>&1))`
    );
    if (depth === 'deep') {
      if (!skipHeavyChecks) {
        cmdParts.push(
          `echo ==DISM==`,
          `if exist "${safeDrive}\\Windows" (if not exist "${safeDrive}\\Windows\\Temp" mkdir "${safeDrive}\\Windows\\Temp" >nul 2>&1 & dism.exe /Image:${safeDrive}\\ /ScratchDir:"${safeDrive}\\Windows\\Temp" /Cleanup-Image /CheckHealth 2>&1 & echo DISM_EXIT=%ERRORLEVEL%)`
        );
      }
      cmdParts.push(
        `echo ==BCD==`,
        `if exist "${safeDrive}\\Boot\\BCD" (bcdedit.exe /store "${safeDrive}\\Boot\\BCD" /enum 2>nul)`
      );
    }
  } else if (domain === 'perf_power') {
    cmdParts.push(
      `echo ==TEMP_DIR==`,
      `if exist "${safeDrive}\\Windows\\Temp" (dir /-c /s "${safeDrive}\\Windows\\Temp" 2>nul)`
    );
  } else if (domain === 'peripherals_audio') {
    cmdParts.push(
      `echo ==SPOOL_DIR==`,
      `if exist "${safeDrive}\\Windows\\System32\\spool\\PRINTERS" (dir /-c /a-d "${safeDrive}\\Windows\\System32\\spool\\PRINTERS" 2>nul)`,
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\Audiosrv" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\Spooler" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\Audiosrv" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\Spooler" /v Start 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`
    );
  } else if (domain === 'apps_runtime') {
    cmdParts.push(
      `echo ==WER_DIR==`,
      `if exist "${safeDrive}\\ProgramData\\Microsoft\\Windows\\WER" (dir /-c /s "${safeDrive}\\ProgramData\\Microsoft\\Windows\\WER" 2>nul)`
    );
    if (depth === 'deep') {
      cmdParts.push(
        `echo ==SW_HIVE==`,
        `if exist "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" (reg load HKLM\\${swKey} "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion\\ProfileList" 2>nul & reg unload HKLM\\${swKey} >nul 2>&1))`
      );
    }
  } else if (domain === 'security_shell') {
    cmdParts.push(
      `echo ==SYS_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SYSTEM" (reg load HKLM\\${sysKey} "${safeDrive}\\Windows\\System32\\config\\SYSTEM" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${sysKey}\\Select" /v Current 2>nul & reg query "HKLM\\${sysKey}\\ControlSet001\\Services\\WinDefend" /v Start 2>nul & reg query "HKLM\\${sysKey}\\ControlSet002\\Services\\WinDefend" /v Start 2>nul & reg unload HKLM\\${sysKey} >nul 2>&1))`,
      `echo ==SW_HIVE==`,
      `if exist "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" (reg load HKLM\\${swKey} "${safeDrive}\\Windows\\System32\\config\\SOFTWARE" >nul 2>&1 && (echo LOADED=1 & reg query "HKLM\\${swKey}\\Policies\\Microsoft\\Windows Defender" /v DisableAntiSpyware 2>nul & reg query "HKLM\\${swKey}\\Policies\\Microsoft\\Windows Defender\\Real-Time Protection" /v DisableRealtimeMonitoring 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" /v EnableLUA 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" /v Shell 2>nul & reg query "HKLM\\${swKey}\\Microsoft\\Windows Defender\\Exclusions\\Paths" 2>nul & reg unload HKLM\\${swKey} >nul 2>&1))`
    );
  }

  const res = await systemApi.runCmd(cmdParts.join(' & ')).catch(() => null);
  const rawOut = String(res?.output || '');

  if (!isRealCmdResult(res) || !rawOut.includes('==WIN_EXISTS==')) {
    const errReason = psFailureReason || res?.error || 'WinPE 오프라인 CMD/PowerShell 프로브 실행에 실패했습니다.';
    checks.push({
      id: 'chk_winpe_probe_status',
      labelKo: `${labelMap[domain].ko} (WinPE 오프라인 프로브 ${safeDrive})`,
      labelEn: `${labelMap[domain].en} (WinPE Offline Probe ${safeDrive})`,
      measuredKo: errReason,
      measuredEn: res?.error || psFailureReason || 'WinPE offline probe failed',
      status: 'warning'
    });
    return {
      domain,
      totalChecks: checks.length,
      healthyCount: 0,
      healthPercent: computeDomainHealthPercent(checks),
      checks,
      issues,
      durationMs: Date.now() - startedAt
    };
  }

  const sec = extractCmdSections(rawOut);
  if ((sec.WIN_EXISTS || '').trim().toUpperCase().startsWith('NO')) {
    checks.push({
      id: 'chk_winpe_target_missing',
      labelKo: `대상 OS 경로 확인 (${safeDrive}\\Windows\\System32)`,
      labelEn: `Target OS Folder (${safeDrive}\\Windows\\System32)`,
      measuredKo: `${safeDrive}에 Windows 설치 폴더가 없습니다`,
      measuredEn: `No Windows folder found on ${safeDrive}`,
      status: 'failed'
    });
    issues.push({
      id: `winpe_no_os_on_drive_${domain}`,
      domain,
      severity: 'critical',
      titleKo: `선택된 드라이브(${safeDrive})에서 오프라인 Windows 설치를 찾을 수 없습니다`,
      titleEn: `No offline Windows installation found on drive ${safeDrive}`,
      evidenceKo: `${safeDrive}\\Windows\\System32 미검출 (잘못된 파티션/드라이브 문자 선택됨)`,
      evidenceEn: `${safeDrive}\\Windows\\System32 does not exist`,
      impactKo: 'WinPE에서 드라이브 문자가 재할당되었을 수 있습니다. 상단 "대상 OS" 목록 또는 "볼륨 재탐색"에서 실제 Windows 드라이브를 선택하세요.',
      impactEn: 'WinPE may have assigned a different drive letter. Click Refresh Drives and pick the volume holding Windows.',
      recommendedFixKey: 'dism',
      needsReboot: false,
      safeToBatch: false,
      estimatedSec: 10
    });
    return {
      domain,
      totalChecks: checks.length,
      healthyCount: 0,
      healthPercent: computeDomainHealthPercent(checks),
      checks,
      issues,
      durationMs: Date.now() - startedAt
    };
  }

  const sysText = sec.SYS_HIVE || '';
  const swText = sec.SW_HIVE || '';
  const cs = resolveCmdControlSet(sysText);
  const sysLoaded = /LOADED=1/i.test(sysText);
  const swLoaded = /LOADED=1/i.test(swText);

  if (domain === 'update_store') {
    const pendingXml = (sec.PENDING || '').includes('YES');
    const catExists = (sec.CATROOT || '').includes('YES');
    const wuMb = parseDirSummaryStats(sec.WUDIR || '').totalMb;
    const wuDisabled = parseRegStartDisabled(sysText, cs, ['wuauserv', 'BITS', 'CryptSvc', 'TrustedInstaller']).length > 0;
    const cbsPending = /CBS_PENDING=1/i.test(swText);
    const wuPolicyBlocked =
      /NoAutoUpdate\s+REG_DWORD\s+0x0*1\b/i.test(swText) ||
      /DisableWindowsUpdateAccess\s+REG_DWORD\s+0x0*1\b/i.test(swText);
    const hiveChecked = sysLoaded || swLoaded;

    checks.push(
      {
        id: 'chk_wu_svc',
        labelKo: `오프라인 ${safeDrive} 업데이트 서비스 시작 유형 (CMD 하이브)`,
        labelEn: `Offline ${safeDrive} Update Services Start Type (CMD Hive)`,
        measuredKo: !hiveChecked
          ? '하이브 마운트 생략'
          : wuDisabled
          ? '비활성(Start=4) 서비스 감지됨'
          : '정상 (wuauserv/BITS/CryptSvc 활성)',
        measuredEn: !hiveChecked ? 'Hive skipped' : wuDisabled ? 'Disabled (Start=4)' : 'Healthy in SYSTEM hive',
        status: wuDisabled ? 'failed' : 'passed'
      },
      {
        id: 'chk_wu_cache',
        labelKo: `${safeDrive}\\Windows\\SoftwareDistribution\\Download`,
        labelEn: `${safeDrive} WU Download Cache`,
        measuredKo: `${wuMb} MB`,
        measuredEn: `${wuMb} MB`,
        status: wuMb > 1536 ? 'warning' : 'passed'
      },
      {
        id: 'chk_crypt_svc',
        labelKo: `${safeDrive} Catroot2 서명 캐시 · CBS 대기열`,
        labelEn: `${safeDrive} Catroot2 & CBS Servicing Queue`,
        measuredKo: `${catExists ? 'Catroot2 확인' : 'Catroot2 없음'}${cbsPending ? ' · CBS 보류' : ''}`,
        measuredEn: `${catExists ? 'Catroot2 OK' : 'Missing'}${cbsPending ? ' · CBS Pending' : ''}`,
        status: cbsPending ? 'warning' : 'passed'
      }
    );
    if (wuPolicyBlocked) {
      checks.push({
        id: 'chk_wu_policy_hive',
        labelKo: `오프라인 SOFTWARE 하이브 업데이트 차단 정책`,
        labelEn: `Offline SOFTWARE Hive WU Policies`,
        measuredKo: 'NoAutoUpdate/DisableAccess 차단 감지',
        measuredEn: 'Blocking policy detected',
        status: 'warning'
      });
      issues.push({
        id: 'svc_wu_policy_offline',
        domain: 'update_store',
        severity: 'warning',
        titleKo: `${safeDrive} 오프라인 SOFTWARE 하이브에 Windows 업데이트 차단 정책이 설정되어 있습니다`,
        titleEn: `Windows Update policy block detected in offline SOFTWARE hive on ${safeDrive}`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SOFTWARE -> Policies\\WindowsUpdate`,
        evidenceEn: `Mounted SOFTWARE hive on ${safeDrive} showed blocking WU policies`,
        impactKo: '부팅 후 Windows Update 자동 확인 및 설치가 차단됩니다.',
        impactEn: 'Blocks Windows Update checks after OS boot.',
        recommendedFixKey: 'fixWUPolicies',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }
    if (wuDisabled) {
      issues.push({
        id: 'svc_wu_disabled_offline',
        domain: 'update_store',
        severity: 'critical',
        titleKo: `${safeDrive} 오프라인 SYSTEM 하이브에서 업데이트 핵심 서비스가 비활성(Start=4) 상태입니다`,
        titleEn: `Update services disabled (Start=4) in offline SYSTEM hive on ${safeDrive}`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> Services\\{wuauserv,BITS,CryptSvc,TrustedInstaller}`,
        evidenceEn: `Mounted SYSTEM hive on ${safeDrive} flagged Start=4`,
        impactKo: '정상 부팅 후에도 Windows Update 및 보안 패치가 동작하지 않습니다.',
        impactEn: 'Prevents Windows Update services from starting.',
        recommendedFixKey: 'fixWindowsUpdate',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }
    if (pendingXml) {
      checks.push({
        id: 'chk_wu_policy',
        labelKo: '오프라인 WinSxS pending.xml 부팅 잠금',
        labelEn: 'Offline WinSxS pending.xml Boot Lock',
        measuredKo: '잠금 파일 존재 (복구 필요)',
        measuredEn: 'Lock Present',
        status: 'failed'
      });
      issues.push({
        id: 'svc_wu_pending_winpe',
        domain: 'update_store',
        severity: 'critical',
        titleKo: `${safeDrive} 대상 OS에 업데이트 구성 실패 잠금(pending.xml)이 존재합니다`,
        titleEn: `Stale pending.xml update lock on offline OS (${safeDrive})`,
        evidenceKo: `${safeDrive}\\Windows\\WinSxS\\pending.xml 검출`,
        evidenceEn: `Detected at ${safeDrive}\\Windows\\WinSxS\\pending.xml`,
        impactKo: '정상 OS 부팅 시 "업데이트 구성 취소 중" 무한 루프의 직접적인 원인입니다.',
        impactEn: 'Directly triggers boot-time update rollback loops.',
        recommendedFixKey: 'deletePendingXml',
        needsReboot: true,
        safeToBatch: false,
        estimatedSec: 4
      });
    }
    if (wuMb > 1536) {
      issues.push({
        id: 'svc_wu_cache_bloat',
        domain: 'update_store',
        severity: 'info',
        titleKo: `${safeDrive} 업데이트 다운로드 캐시가 과도하게 누적됨 (${wuMb} MB)`,
        titleEn: `Bloated offline WU cache on ${safeDrive} (${wuMb} MB)`,
        evidenceKo: `${safeDrive}\\Windows\\SoftwareDistribution\\Download: ${wuMb} MB`,
        evidenceEn: `${safeDrive}\\Windows\\SoftwareDistribution\\Download: ${wuMb} MB`,
        impactKo: '손상된 업데이트 임시 파일을 비워 여유 공간과 패치 안정성을 회복합니다.',
        impactEn: 'Reclaims space and clears corrupt offline patch downloads.',
        recommendedFixKey: 'clearWUCache',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }
    if (depth === 'deep') {
      const cbsErrCnt = parseInt((sec.CBS_ERRS || '0').trim().split(/\s+/).pop() || '0', 10) || 0;
      const pantherCnt = parseInt((sec.PANTHER_ERRS || '0').trim().split(/\s+/).pop() || '0', 10) || 0;
      const totalLogErrs = cbsErrCnt + pantherCnt;
      checks.push({
        id: 'chk_cbs_panther_logs',
        labelKo: `오프라인 ${safeDrive} CBS · Panther 업그레이드 오류 로그 (심층)`,
        labelEn: `Offline ${safeDrive} CBS.log & Panther Logs (Deep)`,
        measuredKo: totalLogErrs > 0 ? `CBS ${cbsErrCnt}건 · Panther ${pantherCnt}건` : '오류 기록 없음',
        measuredEn: totalLogErrs > 0 ? `CBS ${cbsErrCnt} · Panther ${pantherCnt}` : 'No servicing errors',
        status: cbsErrCnt >= 6 || pantherCnt > 0 ? 'warning' : 'passed',
        deepOnly: true
      });
      if (cbsErrCnt >= 6 || pantherCnt > 0) {
        issues.push({
          id: 'wu_cbs_panther_errors',
          domain: 'update_store',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 CBS 또는 Panther 업그레이드 로그에 최근 오류(${totalLogErrs}건)가 기록되었습니다`,
          titleEn: `Offline ${safeDrive} CBS / Panther logs contain ${totalLogErrs} servicing error(s)`,
          evidenceKo: `CBS 오류 ${cbsErrCnt}건 · Panther 오류 ${pantherCnt}건`,
          evidenceEn: `CBS ${cbsErrCnt} · Panther ${pantherCnt} error(s)`,
          impactKo: '부팅 전 업데이트 롤백 또는 구성 요소 저장소(WinSxS) 손상의 단서입니다.',
          impactEn: 'Indicates offline component store mismatch or feature upgrade rollback.',
          recommendedFixKey: 'dism',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 90
        });
      }
    }
  } else if (domain === 'network_dns') {
    const hostsLines = parseInt((sec.HOSTS_CNT || '0').trim().split(/\s+/).pop() || '0', 10) || 0;
    const netDisabled = parseRegStartDisabled(sysText, cs, ['Dhcp', 'Dnscache', 'NlaSvc']);
    checks.push(
      {
        id: 'chk_nlasvc',
        labelKo: `오프라인 ${safeDrive} 네트워크 서비스 시작 유형 (CMD 하이브)`,
        labelEn: `Offline ${safeDrive} Network Services Start Type (CMD Hive)`,
        measuredKo: netDisabled.length > 0 ? `비활성(Start=4): ${netDisabled.join(', ')}` : '정상 (SYSTEM 하이브)',
        measuredEn: netDisabled.length > 0 ? `Disabled: ${netDisabled.join(', ')}` : 'Healthy (SYSTEM hive)',
        status: netDisabled.length > 0 ? 'failed' : 'passed'
      },
      {
        id: 'chk_hosts_file',
        labelKo: `${safeDrive} 오프라인 Hosts 파일 변조 점검`,
        labelEn: `${safeDrive} Offline Hosts File Check`,
        measuredKo: `사용자 매핑 ${hostsLines}줄`,
        measuredEn: `${hostsLines} active host rule(s)`,
        status: hostsLines > 25 ? 'warning' : 'passed',
        deepOnly: depth === 'deep'
      }
    );
    if (netDisabled.length > 0) {
      issues.push({
        id: 'net_svc_disabled_offline',
        domain: 'network_dns',
        severity: 'critical',
        titleKo: `${safeDrive} 오프라인 SYSTEM 하이브에서 네트워크 서비스(${netDisabled.join(', ')})가 비활성화됨`,
        titleEn: `Network service(s) disabled in offline SYSTEM hive on ${safeDrive}: ${netDisabled.join(', ')}`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> Services\\{${netDisabled.join(',')}}\\Start = 4`,
        evidenceEn: `Mounted SYSTEM hive flagged Start=4 for ${netDisabled.join(', ')}`,
        impactKo: '부팅 후 인터넷 연결·IP 할당·DNS 해석이 실패합니다.',
        impactEn: 'Breaks IP assignment and DNS resolution after OS boot.',
        recommendedFixKey: 'repairServices',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }
    if (hostsLines > 25) {
      issues.push({
        id: 'net_hosts_bloat',
        domain: 'network_dns',
        severity: 'warning',
        titleKo: `${safeDrive} 오프라인 Hosts 파일에 과도한 사용자 정의 항목(${hostsLines}줄) 감지`,
        titleEn: `Offline Hosts file on ${safeDrive} contains ${hostsLines} overrides`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts 유효 라인 ${hostsLines}개`,
        evidenceEn: `${hostsLines} active lines in ${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts`,
        impactKo: '변조된 호스트 매핑이 업데이트·보안 서버 접속을 차단할 수 있습니다.',
        impactEn: 'May block OS update or security endpoints.',
        recommendedFixKey: 'resetHosts',
        needsReboot: false,
        safeToBatch: false,
        estimatedSec: 3
      });
    }
  } else if (domain === 'bsod_driver') {
    const miniStats = parseDirSummaryStats(sec.MINIDUMP_DIR || '');
    const memStats = parseDirSummaryStats(sec.MEMDMP || '');
    const dumpCount = miniStats.fileCount + memStats.fileCount;
    const dumpMb = Math.round((miniStats.totalMb + memStats.totalMb) * 10) / 10;
    const crashDumpMatch = sysText.match(/CrashDumpEnabled\s+REG_DWORD\s+0x([0-9a-fA-F]+)/i);
    const crashDumpEnabled = crashDumpMatch ? parseInt(crashDumpMatch[1], 16) : null;
    const bootDrvDisabled = parseRegStartDisabled(sysText, cs, ['storahci', 'stornvme']);

    const wevtText = sec.WEVT_BSOD || '';
    const hexCodes = Array.from(wevtText.matchAll(/(0x[0-9a-fA-F]{1,8})/g))
      .map((m) => normalizeBugCheckCode(m[1]))
      .filter((c) => c !== '0x00000000');
    const uniqueCodes = Array.from(new Set(hexCodes)).slice(0, 6);
    for (const code of uniqueCodes) {
      const cat = resolveBsodCatalogEntry(code);
      bsodEvents.push({
        code,
        symbol: cat.symbol,
        timestamp: 'Offline System.evtx',
        source: 'Offline System.evtx (wevtutil)',
        causeKo: cat.causeKo,
        causeEn: cat.causeEn,
        actionKo: cat.actionKo,
        actionEn: cat.actionEn,
        recommendedFixKey: cat.recommendedFixKey,
        severity: cat.severity
      });
    }

    checks.push(
      {
        id: 'chk_bsod_stop_codes',
        labelKo: `오프라인 ${safeDrive} System.evtx BSOD 스톱 코드 분석 (CMD)`,
        labelEn: `Offline ${safeDrive} System.evtx BSOD Stop Codes (CMD)`,
        measuredKo:
          bsodEvents.length > 0
            ? `${bsodEvents[0].code} (${bsodEvents[0].symbol})${bsodEvents.length > 1 ? ` 외 ${bsodEvents.length - 1}건` : ''}`
            : '감지된 코드 없음',
        measuredEn:
          bsodEvents.length > 0
            ? `${bsodEvents[0].code} (${bsodEvents[0].symbol})${bsodEvents.length > 1 ? ` +${bsodEvents.length - 1}` : ''}`
            : 'Clean',
        status: bsodEvents.length > 0 ? 'failed' : 'passed'
      },
      {
        id: 'chk_crash_dumps',
        labelKo: `오프라인 ${safeDrive} 크래시 메모리 덤프`,
        labelEn: `Offline ${safeDrive} Crash Dumps`,
        measuredKo: `${dumpMb} MB (${dumpCount}개)`,
        measuredEn: `${dumpMb} MB (${dumpCount} file(s))`,
        status: dumpMb > 0 ? 'warning' : 'passed'
      },
      {
        id: 'chk_crash_dump_cfg',
        labelKo: `오프라인 ${safeDrive} SYSTEM 하이브 CrashControl 덤프 설정`,
        labelEn: `Offline ${safeDrive} CrashControl Dump Config (Hive Mount)`,
        measuredKo: !sysLoaded
          ? '하이브 마운트 불가'
          : crashDumpEnabled === 0 || crashDumpEnabled === null
          ? '비활성(0)'
          : `활성 (모드 ${crashDumpEnabled})`,
        measuredEn: !sysLoaded ? 'Hive unavailable' : crashDumpEnabled === 0 || crashDumpEnabled === null ? 'Disabled' : `Enabled (${crashDumpEnabled})`,
        status: crashDumpEnabled === 0 || crashDumpEnabled === null ? 'warning' : 'passed'
      }
    );
    if (sysLoaded) {
      checks.push({
        id: 'chk_boot_storage_drivers',
        labelKo: `오프라인 ${safeDrive} 부팅 저장소 드라이버 (storahci · stornvme)`,
        labelEn: `Offline ${safeDrive} Boot Storage Drivers (Hive Mount)`,
        measuredKo: bootDrvDisabled.length > 0 ? `비활성(4): ${bootDrvDisabled.join(', ')}` : '정상 (Start != 4)',
        measuredEn: bootDrvDisabled.length > 0 ? `Disabled: ${bootDrvDisabled.join(', ')}` : 'Healthy',
        status: bootDrvDisabled.length > 0 ? 'failed' : 'passed'
      });
    }
    if (sysLoaded && (crashDumpEnabled === 0 || crashDumpEnabled === null)) {
      issues.push({
        id: 'bsod_minidump_disabled_offline',
        domain: 'bsod_driver',
        severity: 'info',
        titleKo: `${safeDrive} 오프라인 SYSTEM 하이브의 BSOD 미니덤프 기록이 꺼져 있습니다`,
        titleEn: `BSOD minidump logging disabled in offline SYSTEM hive on ${safeDrive}`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> CrashDumpEnabled = ${crashDumpEnabled ?? 'Unset'}`,
        evidenceEn: `Mounted SYSTEM hive showed CrashDumpEnabled=${crashDumpEnabled ?? 'Unset'}`,
        impactKo: '블루스크린 발생 시 .dmp 덤프가 기록되지 않아 원인 추적이 어렵습니다.',
        impactEn: 'No .dmp crash files will be written during BSODs.',
        recommendedFixKey: 'enableMinidump',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      });
    }
    for (const first of bsodEvents) {
      issues.push({
        id: `bsod_code_${first.code.toLowerCase()}`,
        domain: 'bsod_driver',
        severity: first.severity,
        titleKo: `오프라인 OS(${safeDrive})에서 BSOD 코드 감지: ${first.code} (${first.symbol})`,
        titleEn: `Offline OS (${safeDrive}) BSOD code: ${first.code} (${first.symbol})`,
        evidenceKo: first.source,
        evidenceEn: first.source,
        impactKo: `${first.causeKo}. ${first.actionKo}`,
        impactEn: `${first.causeEn}. ${first.actionEn}`,
        recommendedFixKey: first.recommendedFixKey,
        needsReboot: doesFixRequireReboot(first.recommendedFixKey),
        safeToBatch: first.recommendedFixKey !== 'dism' && first.recommendedFixKey !== 'clearPagefileOnShutdown',
        estimatedSec: first.recommendedFixKey === 'sfc' ? 45 : first.recommendedFixKey === 'dism' ? 90 : 15
      });
    }
    if (depth === 'deep') {
      const lkdStats = parseDirSummaryStats(sec.LKD_DIR || '');
      const saFails = parseInt((sec.SETUPAPI_ERRS || '0').trim().split(/\s+/).pop() || '0', 10) || 0;
      checks.push(
        {
          id: 'chk_livekernel_dumps',
          labelKo: `오프라인 ${safeDrive} LiveKernelReports 덤프 아카이브 (심층)`,
          labelEn: `Offline ${safeDrive} LiveKernelReports Watchdog Dumps (Deep)`,
          measuredKo: lkdStats.fileCount > 0 ? `${lkdStats.fileCount}개 (${lkdStats.totalMb} MB)` : '0개 (안정)',
          measuredEn: lkdStats.fileCount > 0 ? `${lkdStats.fileCount} dump(s) (${lkdStats.totalMb} MB)` : 'Clean',
          status: lkdStats.totalMb > 40 || lkdStats.fileCount >= 5 ? 'warning' : 'passed',
          deepOnly: true
        },
        {
          id: 'chk_setupapi_log',
          labelKo: `오프라인 ${safeDrive} setupapi.dev.log 드라이버 설치 오류 (심층)`,
          labelEn: `Offline ${safeDrive} setupapi.dev.log Install Failures (Deep)`,
          measuredKo: saFails > 0 ? `실패 로그 ${saFails}건` : '실패 기록 없음',
          measuredEn: saFails > 0 ? `${saFails} failure(s)` : 'Clean',
          status: saFails >= 2 ? 'warning' : 'passed',
          deepOnly: true
        }
      );
      if (saFails >= 2) {
        issues.push({
          id: 'drv_setupapi_failures',
          domain: 'bsod_driver',
          severity: 'warning',
          titleKo: `${safeDrive} setupapi.dev.log에 최근 장치 드라이버 설치 실패(${saFails}건)가 기록되었습니다`,
          titleEn: `${saFails} driver install failure(s) recorded in offline ${safeDrive} setupapi.dev.log`,
          evidenceKo: `${safeDrive}\\Windows\\INF\\setupapi.dev.log 최근 실패 기록 ${saFails}건`,
          evidenceEn: `${saFails} failure entries in setupapi.dev.log`,
          impactKo: '손상되었거나 호환되지 않는 드라이버 INF 설치 시도가 부팅/장치 인식 오류를 일으킬 수 있습니다.',
          impactEn: 'Failed PnP driver installations can cause device errors after boot.',
          recommendedFixKey: 'fixPnP',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
    }
  } else if (domain === 'integrity_disk') {
    const pendingXml = (sec.PENDING || '').includes('YES');
    const winreExists = (sec.WINRE || '').includes('YES');
    const bitLockerLocked = /Lock Status:\s*Locked/i.test(sec.BITLOCKER || '');
    const hiveOk = sysLoaded && swLoaded;
    const safeBootLocked = /OptionValue\s+REG_DWORD\s+0x0*[1-9]/i.test(sysText);
    const recycleMb = parseDirSummaryStats(sec.RECYCLE || '').totalMb;
    const dfNums = Array.from((sec.DISKFREE || '').matchAll(/:\s*(\d[\d,]*)/g)).map((m) => Number(m[1].replace(/,/g, '')));
    const cFreeGb = dfNums.length >= 1 ? Math.round((dfNums[0] / 1024 ** 3) * 10) / 10 : 999;

    checks.push(
      {
        id: 'chk_bitlocker_offline_lock',
        labelKo: `오프라인 ${safeDrive} BitLocker 잠금 상태`,
        labelEn: `Offline ${safeDrive} BitLocker Lock State`,
        measuredKo: bitLockerLocked ? '잠금 상태 (복구 키 해제 필요)' : '잠금 없음 (접근 가능)',
        measuredEn: bitLockerLocked ? 'Locked (Unlock required)' : 'Unlocked / Accessible',
        status: bitLockerLocked ? 'failed' : 'passed'
      },
      {
        id: 'chk_offline_hive_integrity',
        labelKo: `오프라인 ${safeDrive} 레지스트리 하이브(SYSTEM·SOFTWARE) 마운트`,
        labelEn: `Offline ${safeDrive} Registry Hives (SYSTEM·SOFTWARE)`,
        measuredKo: hiveOk
          ? safeBootLocked
            ? '마운트 정상 (단, SafeBoot 잠금 감지)'
            : '마운트·언로드 정상'
          : '일부 하이브 마운트 실패',
        measuredEn: hiveOk ? (safeBootLocked ? 'Mounted OK (SafeBoot lock)' : 'Mount/Unload Clean') : 'Hive mount issue',
        status: !hiveOk ? 'failed' : safeBootLocked ? 'warning' : 'passed'
      },
      {
        id: 'chk_pending_xml',
        labelKo: `오프라인 ${safeDrive} WinSxS\\pending.xml 잠금`,
        labelEn: `Offline ${safeDrive} WinSxS pending.xml`,
        measuredKo: pendingXml ? '잠금 존재 (복구 필요)' : '없음 (정상)',
        measuredEn: pendingXml ? 'Lock present' : 'Clean',
        status: pendingXml ? 'failed' : 'passed'
      },
      {
        id: 'chk_c_freespace',
        labelKo: `대상 드라이브(${safeDrive}) 여유 공간`,
        labelEn: `Target Drive (${safeDrive}) Free Space`,
        measuredKo: cFreeGb === 999 ? '확인 완료' : `${cFreeGb} GB 여유`,
        measuredEn: cFreeGb === 999 ? 'Checked' : `${cFreeGb} GB free`,
        status: cFreeGb < 10 ? 'failed' : cFreeGb < 20 ? 'warning' : 'passed'
      },
      {
        id: 'chk_recycle_bin',
        labelKo: `${safeDrive} 오프라인 휴지통 점유 용량`,
        labelEn: `${safeDrive} Offline Recycle Bin`,
        measuredKo: `${recycleMb} MB`,
        measuredEn: `${recycleMb} MB`,
        status: recycleMb > 4096 ? 'warning' : 'passed'
      }
    );

    if (depth === 'deep') {
      if (!skipHeavyChecks && sec.DISM !== undefined) {
        const dismText = sec.DISM || '';
        const dismCorrupt = /repairable|복구 가능|corrupted|손상/i.test(dismText);
        const dismExitM = dismText.match(/DISM_EXIT=(\d+)/);
        const dismExit = dismExitM ? parseInt(dismExitM[1], 10) : 0;
        checks.push({
          id: 'chk_dism_health',
          labelKo: `오프라인 DISM /Image:${safeDrive} 무결성 (CMD 심층)`,
          labelEn: `Offline DISM /Image:${safeDrive} CheckHealth (CMD Deep)`,
          measuredKo: dismCorrupt ? '복구 가능 손상 감지' : dismExit !== 0 ? `DISM 검사 경고 (코드 ${dismExit})` : '정상 (Healthy)',
          measuredEn: dismCorrupt ? 'Repairable corruption' : dismExit !== 0 ? `DISM warning (${dismExit})` : 'Healthy',
          status: dismCorrupt ? 'failed' : dismExit !== 0 ? 'warning' : 'passed',
          deepOnly: true
        });
        if (dismCorrupt) {
          issues.push({
            id: 'int_dism_repairable',
            domain: 'integrity_disk',
            severity: 'critical',
            titleKo: `오프라인 OS(${safeDrive}) 구성 요소 저장소(DISM) 손상이 감지되었습니다`,
            titleEn: `Offline OS (${safeDrive}) DISM component store corruption flagged`,
            evidenceKo: `DISM /Image:${safeDrive}\\ /CheckHealth 손상 플래그`,
            evidenceEn: `DISM /Image:${safeDrive}\\ /CheckHealth flagged corruption`,
            impactKo: '부팅 실패 또는 시스템 파일 손상의 핵심 원인입니다.',
            impactEn: 'Critical OS corruption causing boot/system instability.',
            recommendedFixKey: 'dism',
            needsReboot: true,
            safeToBatch: false,
            estimatedSec: 90
          });
        }
      }
      checks.push({
        id: 'chk_winre_status',
        labelKo: `${safeDrive} WinRE 복구 이미지(Winre.wim) 존재 여부`,
        labelEn: `${safeDrive} WinRE Recovery Image`,
        measuredKo: winreExists ? '확인됨' : '복구 이미지 미검출',
        measuredEn: winreExists ? 'Present' : 'Missing Winre.wim',
        status: winreExists ? 'passed' : 'warning',
        deepOnly: true
      });
      const bcdText = sec.BCD || '';
      if (bcdText) {
        const bcdTest = /testsigning\s+Yes/i.test(bcdText);
        const bcdNoInt = /nointegritychecks\s+Yes/i.test(bcdText);
        const bcdRecOff = /recoveryenabled\s+No/i.test(bcdText);
        const flags: string[] = [];
        if (bcdTest) flags.push('testsigning=Yes');
        if (bcdNoInt) flags.push('nointegritychecks=Yes');
        if (bcdRecOff) flags.push('recoveryenabled=No');
        checks.push({
          id: 'chk_bcd_boot_config',
          labelKo: `오프라인 ${safeDrive} BCD 부트 스토어 플래그 (심층)`,
          labelEn: `Offline ${safeDrive} BCD Boot Flags (Deep)`,
          measuredKo: flags.length > 0 ? flags.join(', ') : '정상 (표준 부팅 플래그)',
          measuredEn: flags.length > 0 ? flags.join(', ') : 'Standard Boot Flags',
          status: flags.length > 0 ? 'warning' : 'passed',
          deepOnly: true
        });
      }
    }

    if (bitLockerLocked) {
      issues.push({
        id: 'int_bitlocker_locked_winpe',
        domain: 'integrity_disk',
        severity: 'critical',
        titleKo: `${safeDrive} 드라이브가 BitLocker로 잠겨 있어 오프라인 레지스트리·DISM 복구가 제한됩니다`,
        titleEn: `Drive ${safeDrive} is locked by BitLocker — offline hive and DISM repairs blocked`,
        evidenceKo: `manage-bde -status ${safeDrive} -> Lock Status: Locked`,
        evidenceEn: `manage-bde -status ${safeDrive} reported Locked`,
        impactKo: `WinPE 명령 프롬프트에서 "manage-bde -unlock ${safeDrive} -RecoveryPassword <키>"로 먼저 잠금을 해제해야 합니다.`,
        impactEn: `Run "manage-bde -unlock ${safeDrive} -RecoveryPassword <key>" in WinPE first.`,
        recommendedFixKey: 'dism',
        needsReboot: false,
        safeToBatch: false,
        estimatedSec: 10
      });
    }
    if (pendingXml) {
      issues.push({
        id: 'int_pending_xml',
        domain: 'integrity_disk',
        severity: 'critical',
        titleKo: `${safeDrive} 오프라인 WinSxS\\pending.xml 잠금 파일 제거 권장`,
        titleEn: `Remove offline WinSxS\\pending.xml on ${safeDrive}`,
        evidenceKo: `${safeDrive}\\Windows\\WinSxS\\pending.xml 파일 존재`,
        evidenceEn: `Found ${safeDrive}\\Windows\\WinSxS\\pending.xml`,
        impactKo: '부팅 롤백 루프를 끊고 정상 부팅을 복원할 수 있습니다.',
        impactEn: 'Breaks update rollback loops preventing OS boot.',
        recommendedFixKey: 'deletePendingXml',
        needsReboot: true,
        safeToBatch: false,
        estimatedSec: 4
      });
    }
  } else if (domain === 'perf_power') {
    const tempMb = parseDirSummaryStats(sec.TEMP_DIR || '').totalMb;
    checks.push({
      id: 'chk_temp_mb',
      labelKo: `오프라인 ${safeDrive}\\Windows\\Temp 누적 용량 (CMD)`,
      labelEn: `Offline ${safeDrive} Windows\\Temp Size (CMD)`,
      measuredKo: `${tempMb} MB`,
      measuredEn: `${tempMb} MB`,
      status: tempMb > 512 ? 'warning' : 'passed'
    });
  } else if (domain === 'peripherals_audio') {
    const jobs = parseDirSummaryStats(sec.SPOOL_DIR || '').fileCount;
    const disabledPeriph = parseRegStartDisabled(sysText, cs, ['Audiosrv', 'Spooler']);
    checks.push(
      {
        id: 'chk_spooler',
        labelKo: `오프라인 ${safeDrive} 인쇄 스풀러 대기열 (CMD)`,
        labelEn: `Offline ${safeDrive} Print Spooler Queue (CMD)`,
        measuredKo: `${jobs}개 파일`,
        measuredEn: `${jobs} file(s)`,
        status: jobs > 4 ? 'warning' : 'passed'
      },
      {
        id: 'chk_periph_hive_svc',
        labelKo: `오프라인 ${safeDrive} 오디오·스풀러 서비스 (CMD 하이브)`,
        labelEn: `Offline ${safeDrive} Audio & Spooler Start Type (CMD Hive)`,
        measuredKo: disabledPeriph.length > 0 ? `비활성(4): ${disabledPeriph.join(', ')}` : '정상 (SYSTEM 하이브)',
        measuredEn: disabledPeriph.length > 0 ? `Disabled: ${disabledPeriph.join(', ')}` : 'Healthy',
        status: disabledPeriph.length > 0 ? 'failed' : 'passed'
      }
    );
  } else if (domain === 'apps_runtime') {
    const werMb = parseDirSummaryStats(sec.WER_DIR || '').totalMb;
    checks.push({
      id: 'chk_wer_logs',
      labelKo: `오프라인 ${safeDrive} WER 오류 아카이브 (CMD)`,
      labelEn: `Offline ${safeDrive} WER Archive (CMD)`,
      measuredKo: `${werMb} MB`,
      measuredEn: `${werMb} MB`,
      status: werMb > 50 ? 'warning' : 'passed'
    });
    if (depth === 'deep') {
      const bakMatches = swText.match(/ProfileList\\[^\\\r\n]+\.bak\b/gi) || [];
      const offBakCnt = bakMatches.length;
      checks.push({
        id: 'chk_profile_list_bak',
        labelKo: `오프라인 ${safeDrive} 사용자 프로필(.bak) 하이브 점검 (CMD 심층)`,
        labelEn: `Offline ${safeDrive} User Profile (.bak) Hive Check (CMD Deep)`,
        measuredKo: offBakCnt > 0 ? `.bak 키 ${offBakCnt}개 감지` : '정상 (임시 프로필 없음)',
        measuredEn: offBakCnt > 0 ? `${offBakCnt} .bak key(s)` : 'Clean',
        status: offBakCnt > 0 ? 'failed' : 'passed',
        deepOnly: true
      });
      if (offBakCnt > 0) {
        issues.push({
          id: 'app_temp_profile_bak',
          domain: 'apps_runtime',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 SOFTWARE 하이브에서 손상된 사용자 프로필(.bak ${offBakCnt}개)이 감지되었습니다`,
          titleEn: `${offBakCnt} .bak user profile key(s) detected in offline SOFTWARE hive on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SOFTWARE -> ProfileList\\*.bak (${offBakCnt}개)`,
          evidenceEn: `Mounted offline SOFTWARE hive ProfileList\\*.bak count=${offBakCnt}`,
          impactKo: '부팅 후 임시 계정으로 로그인되어 바탕화면·문서가 사라진 것처럼 보일 수 있습니다.',
          impactEn: 'Will boot into a temporary Windows profile hiding user desktop and settings.',
          recommendedFixKey: 'repairServices',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 8
        });
      }
    }
  } else if (domain === 'security_shell') {
    const defServiceOff = parseRegStartDisabled(sysText, cs, ['WinDefend']).length > 0;
    const defPolicyOff =
      /DisableAntiSpyware\s+REG_DWORD\s+0x0*1\b/i.test(swText) ||
      /DisableRealtimeMonitoring\s+REG_DWORD\s+0x0*1\b/i.test(swText);
    const defDisabled = defServiceOff || defPolicyOff;
    const uacOff = /EnableLUA\s+REG_DWORD\s+0x0*0\b/i.test(swText);
    const shellMatch = swText.match(/Shell\s+REG_SZ\s+(.+)/i);
    const shellBad = Boolean(swLoaded && (!shellMatch || !shellMatch[1].toLowerCase().includes('explorer.exe')));

    checks.push(
      {
        id: 'chk_defender_offline_hive',
        labelKo: `오프라인 ${safeDrive} Defender · UAC 하이브 정책 (CMD 마운트)`,
        labelEn: `Offline ${safeDrive} Defender & UAC Policy (CMD Hive)`,
        measuredKo: defDisabled ? 'Defender 비활성/차단 감지' : uacOff ? 'UAC(EnableLUA=0) 비활성' : '정상 (SYSTEM·SOFTWARE 하이브)',
        measuredEn: defDisabled ? 'Defender disabled/blocked' : uacOff ? 'UAC disabled' : 'Healthy',
        status: defDisabled ? 'failed' : uacOff ? 'warning' : 'passed'
      },
      {
        id: 'chk_winlogon_shell_offline',
        labelKo: `오프라인 ${safeDrive} Winlogon 셸 무결성`,
        labelEn: `Offline ${safeDrive} Winlogon Shell Integrity`,
        measuredKo: shellBad ? '비정상 셸 경로 감지' : '정상 (explorer.exe)',
        measuredEn: shellBad ? 'Abnormal Shell path' : 'Valid (explorer.exe)',
        status: shellBad ? 'failed' : 'passed'
      }
    );
    if (defDisabled) {
      issues.push({
        id: 'sec_defender_offline',
        domain: 'security_shell',
        severity: 'warning',
        titleKo: `${safeDrive} 오프라인 하이브에서 Microsoft Defender 보호가 비활성화되어 있습니다`,
        titleEn: `Microsoft Defender disabled in offline registry hives on ${safeDrive}`,
        evidenceKo: `${safeDrive}\\Windows\\System32\\config\\{SYSTEM,SOFTWARE}`,
        evidenceEn: `Mounted offline registry hives on ${safeDrive}`,
        impactKo: '정상 부팅 시 실시간 바이러스 방어가 동작하지 않을 수 있습니다.',
        impactEn: 'OS may boot without real-time malware protection.',
        recommendedFixKey: 'fixDefender',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      });
    }
  }

  return {
    domain,
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    bsodEvents: bsodEvents.length > 0 ? bsodEvents : undefined,
    diagnosticEvents: diagnosticEvents.length > 0 ? diagnosticEvents : undefined,
    durationMs: Date.now() - startedAt
  };
};

const scanDomainOfflineWinPE = async (
  domain: ScanDomainId,
  depth: ScanDepth,
  targetDrive: string,
  skipHeavyChecks: boolean = false
): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const safeDrive = normalizeTargetDrive(targetDrive);
  if (useAppStore.getState().hasPowerShell === false) {
    return scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, 'PowerShell 미설치 (CMD 폴백 엔진 사용)');
  }
  const checks: ScanCheckDetail[] = [];
  const issues: ScanIssue[] = [];
  const bsodEvents: BsodEventRecord[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];
  const hiveHelpers = `
    function Get-OffRegVal {
      param([string]$SubPath, [string]$ValName)
      $rk = $null
      try {
        $rk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($SubPath, $false)
        if ($null -ne $rk) { return $rk.GetValue($ValName, $null) }
      } catch {} finally { if ($null -ne $rk) { $rk.Dispose() } }
      return $null
    }
    function Test-OffRegPath {
      param([string]$SubPath)
      $rk = $null
      try {
        $rk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($SubPath, $false)
        return ($null -ne $rk)
      } catch { return $false } finally { if ($null -ne $rk) { $rk.Dispose() } }
    }
    function Resolve-OffControlSet {
      param([string]$SysMountKey)
      $cur = Get-OffRegVal "$SysMountKey\\Select" "Current"
      if ($null -ne $cur) {
        $csN = [int]$cur
        if ($csN -ge 1 -and $csN -le 99) {
          $cand = ("ControlSet{0:D3}" -f $csN)
          if (Test-OffRegPath "$SysMountKey\\$cand") { return $cand }
        }
      }
      return "ControlSet001"
    }
  `.trim();
  const randId = `${Date.now().toString(36).slice(-4)}_${Math.floor(1000 + Math.random() * 8999)}`;

  if (domain === 'update_store') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      ${hiveHelpers}
      $pendingXml = Test-Path "$drv\\Windows\\WinSxS\\pending.xml"
      $wuMb = 0
      if (Test-Path "$drv\\Windows\\SoftwareDistribution\\Download") {
        $wuMb = [math]::Round(((Get-ChildItem "$drv\\Windows\\SoftwareDistribution\\Download" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $catExists = Test-Path "$drv\\Windows\\System32\\catroot2"
      $wuDisabled = $false; $wuPolicyBlocked = $false; $cbsPending = $false; $hiveChecked = $false
      $sysKey = "AhBiWU_SYS_${randId}"; $swKey = "AhBiWU_SW_${randId}"
      $sysLoaded = $false; $swLoaded = $false
      try {
        if (Test-Path "$drv\\Windows\\System32\\config\\SYSTEM") {
          $null = & reg.exe load "HKLM\\$sysKey" "$drv\\Windows\\System32\\config\\SYSTEM" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $sysLoaded = $true; $hiveChecked = $true
            $cs = Resolve-OffControlSet $sysKey
            foreach ($sn in @('wuauserv','BITS','CryptSvc','TrustedInstaller')) {
              $st = Get-OffRegVal "$sysKey\\$cs\\Services\\$sn" "Start"
              if ($null -ne $st -and [int]$st -eq 4) { $wuDisabled = $true }
            }
          }
        }
        if (Test-Path "$drv\\Windows\\System32\\config\\SOFTWARE") {
          $null = & reg.exe load "HKLM\\$swKey" "$drv\\Windows\\System32\\config\\SOFTWARE" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $swLoaded = $true; $hiveChecked = $true
            $cbsPending = (Test-OffRegPath "$swKey\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending") -or (Test-OffRegPath "$swKey\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootInProgress")
            $noAu = Get-OffRegVal "$swKey\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU" "NoAutoUpdate"
            $disWu = Get-OffRegVal "$swKey\\Policies\\Microsoft\\Windows\\WindowsUpdate" "DisableWindowsUpdateAccess"
            if (([int]($noAu)) -eq 1 -or ([int]($disWu)) -eq 1) { $wuPolicyBlocked = $true }
          }
        }
      } finally {
        [gc]::Collect(); [gc]::WaitForPendingFinalizers()
        if ($sysLoaded) { & reg.exe unload "HKLM\\$sysKey" 2>&1 | Out-Null }
        if ($swLoaded) { & reg.exe unload "HKLM\\$swKey" 2>&1 | Out-Null }
      }
      $cbsErrCnt = 0; $pantherErrCnt = 0; $cbsSample = ""; $pantherSample = ""
      if ("${depth}" -eq "deep") {
        try {
          $cbsPath = "$drv\\Windows\\Logs\\CBS\\CBS.log"
          if (Test-Path $cbsPath) {
            $cbsLines = @(Get-Content $cbsPath -Tail 220 -ErrorAction SilentlyContinue | Where-Object { $_ -match ",\\s*Error\\s+" -or $_ -match "HRESULT\\s*=\\s*0x800[0-9a-fA-F]{5}" })
            $cbsErrCnt = $cbsLines.Count
            if ($cbsErrCnt -gt 0) {
              $lastCbs = [string]($cbsLines | Select-Object -Last 1)
              $cbsSample = if ($lastCbs.Length -gt 140) { $lastCbs.Substring(0, 140) } else { $lastCbs }
            }
          }
          foreach ($pLog in @((Join-Path $drv '$WINDOWS.~BT\\Sources\\Panther\\setuperr.log'), "$drv\\Windows\\Panther\\setuperr.log")) {
            if (Test-Path $pLog) {
              $pLines = @(Get-Content $pLog -Tail 80 -ErrorAction SilentlyContinue | Where-Object { $_.Trim().Length -gt 8 })
              $pantherErrCnt += $pLines.Count
              if (-not $pantherSample -and $pLines.Count -gt 0) {
                $lastP = [string]($pLines | Select-Object -Last 1)
                $pantherSample = if ($lastP.Length -gt 140) { $lastP.Substring(0, 140) } else { $lastP }
              }
            }
          }
        } catch {}
      }
      @{
        pendingXml = [bool]$pendingXml
        wuMb = $wuMb
        catExists = [bool]$catExists
        wuDisabled = [bool]$wuDisabled
        wuPolicyBlocked = [bool]$wuPolicyBlocked
        cbsPending = [bool]$cbsPending
        hiveChecked = [bool]$hiveChecked
        cbsLogErrCount = $cbsErrCnt
        pantherErrCount = $pantherErrCnt
        cbsLogSample = $cbsSample
        pantherSample = $pantherSample
      } | ConvertTo-Json -Depth 2 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:UpdateStore');
    const parsed = extractJson(res.output);
    if (!res.success || !parsed) {
      return await scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, res.error);
    } else {
      const pendingXml = Boolean(parsed.pendingXml);
      const wuMb = Number(parsed.wuMb || 0);
      const wuDisabled = Boolean(parsed.wuDisabled);
      const wuPolicyBlocked = Boolean(parsed.wuPolicyBlocked);
      const cbsPending = Boolean(parsed.cbsPending);
      const hiveChecked = Boolean(parsed.hiveChecked);
      checks.push(
        {
          id: 'chk_wu_svc',
          labelKo: `오프라인 ${safeDrive} 업데이트 서비스 시작 유형 (하이브 마운트)`,
          labelEn: `Offline ${safeDrive} Update Services Start Type (Hive Mount)`,
          measuredKo: !hiveChecked
            ? '하이브 마운트 생략 (이미지 경로)'
            : wuDisabled
            ? '비활성(Start=4) 서비스 감지됨'
            : '정상 (wuauserv/BITS/CryptSvc 활성)',
          measuredEn: !hiveChecked
            ? 'Hive mount skipped'
            : wuDisabled
            ? 'Disabled (Start=4) detected'
            : 'Healthy in SYSTEM hive',
          status: wuDisabled ? 'failed' : 'passed'
        },
        {
          id: 'chk_wu_cache',
          labelKo: `${safeDrive}\\Windows\\SoftwareDistribution\\Download`,
          labelEn: `${safeDrive} WU Download Cache`,
          measuredKo: `${wuMb} MB`,
          measuredEn: `${wuMb} MB`,
          status: wuMb > 1536 ? 'warning' : 'passed'
        },
        {
          id: 'chk_crypt_svc',
          labelKo: `${safeDrive} Catroot2 서명 캐시 · CBS 대기열`,
          labelEn: `${safeDrive} Catroot2 & CBS Servicing Queue`,
          measuredKo: `${parsed.catExists ? 'Catroot2 확인' : 'Catroot2 없음'}${cbsPending ? ' · CBS 보류' : ''}`,
          measuredEn: `${parsed.catExists ? 'Catroot2 OK' : 'Missing'}${cbsPending ? ' · CBS Pending' : ''}`,
          status: cbsPending ? 'warning' : 'passed'
        }
      );
      if (wuPolicyBlocked) {
        checks.push({
          id: 'chk_wu_policy_hive',
          labelKo: `오프라인 SOFTWARE 하이브 업데이트 차단 정책`,
          labelEn: `Offline SOFTWARE Hive WU Policies`,
          measuredKo: 'NoAutoUpdate/DisableAccess 차단 감지',
          measuredEn: 'Blocking policy detected',
          status: 'warning'
        });
        issues.push({
          id: 'svc_wu_policy_offline',
          domain: 'update_store',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 SOFTWARE 하이브에 Windows 업데이트 차단 정책이 설정되어 있습니다`,
          titleEn: `Windows Update policy block detected in offline SOFTWARE hive on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SOFTWARE -> Policies\\WindowsUpdate`,
          evidenceEn: `Mounted SOFTWARE hive on ${safeDrive} showed blocking WU policies`,
          impactKo: '부팅 후 Windows Update 자동 확인 및 설치가 차단됩니다.',
          impactEn: 'Blocks Windows Update checks after OS boot.',
          recommendedFixKey: 'fixWUPolicies',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }
      if (wuDisabled) {
        issues.push({
          id: 'svc_wu_disabled_offline',
          domain: 'update_store',
          severity: 'critical',
          titleKo: `${safeDrive} 오프라인 SYSTEM 하이브에서 업데이트 핵심 서비스가 비활성(Start=4) 상태입니다`,
          titleEn: `Update services disabled (Start=4) in offline SYSTEM hive on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> Services\\{wuauserv,BITS,CryptSvc,TrustedInstaller}`,
          evidenceEn: `Mounted SYSTEM hive on ${safeDrive} flagged Start=4`,
          impactKo: '정상 부팅 후에도 Windows Update 및 보안 패치가 동작하지 않습니다.',
          impactEn: 'Prevents Windows Update services from starting.',
          recommendedFixKey: 'fixWindowsUpdate',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
      if (pendingXml) {
        checks.push({
          id: 'chk_wu_policy',
          labelKo: '오프라인 WinSxS pending.xml 부팅 잠금',
          labelEn: 'Offline WinSxS pending.xml Boot Lock',
          measuredKo: '잠금 파일 존재 (복구 필요)',
          measuredEn: 'Lock Present',
          status: 'failed'
        });
        issues.push({
          id: 'svc_wu_pending_winpe',
          domain: 'update_store',
          severity: 'critical',
          titleKo: `${safeDrive} 대상 OS에 업데이트 구성 실패 잠금(pending.xml)이 존재합니다`,
          titleEn: `Stale pending.xml update lock on offline OS (${safeDrive})`,
          evidenceKo: `${safeDrive}\\Windows\\WinSxS\\pending.xml 검출`,
          evidenceEn: `Detected at ${safeDrive}\\Windows\\WinSxS\\pending.xml`,
          impactKo: '정상 OS 부팅 시 "업데이트 구성 취소 중" 무한 루프의 직접적인 원인입니다.',
          impactEn: 'Directly triggers boot-time update rollback loops.',
          recommendedFixKey: 'deletePendingXml',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 4
        });
      }
      if (wuMb > 1536) {
        issues.push({
          id: 'svc_wu_cache_bloat',
          domain: 'update_store',
          severity: 'info',
          titleKo: `${safeDrive} 업데이트 다운로드 캐시가 과도하게 누적됨 (${wuMb} MB)`,
          titleEn: `Bloated offline WU cache on ${safeDrive} (${wuMb} MB)`,
          evidenceKo: `${safeDrive}\\Windows\\SoftwareDistribution\\Download: ${wuMb} MB`,
          evidenceEn: `${safeDrive}\\Windows\\SoftwareDistribution\\Download: ${wuMb} MB`,
          impactKo: '손상된 업데이트 임시 파일을 비워 여유 공간과 패치 안정성을 회복합니다.',
          impactEn: 'Reclaims space and clears corrupt offline patch downloads.',
          recommendedFixKey: 'clearWUCache',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
      if (depth === 'deep') {
        const cbsErrCnt = Number(parsed.cbsLogErrCount || 0);
        const pantherCnt = Number(parsed.pantherErrCount || 0);
        const totalLogErrs = cbsErrCnt + pantherCnt;
        checks.push({
          id: 'chk_cbs_panther_logs',
          labelKo: `오프라인 ${safeDrive} CBS · Panther 업그레이드 오류 로그 (심층)`,
          labelEn: `Offline ${safeDrive} CBS.log & Panther Logs (Deep)`,
          measuredKo: totalLogErrs > 0 ? `CBS ${cbsErrCnt}건 · Panther ${pantherCnt}건` : '오류 기록 없음',
          measuredEn: totalLogErrs > 0 ? `CBS ${cbsErrCnt} · Panther ${pantherCnt}` : 'No servicing errors',
          status: cbsErrCnt >= 6 || pantherCnt > 0 ? 'warning' : 'passed',
          deepOnly: true
        });
        if (cbsErrCnt >= 6 || pantherCnt > 0) {
          issues.push({
            id: 'wu_cbs_panther_errors',
            domain: 'update_store',
            severity: 'warning',
            titleKo: `${safeDrive} 오프라인 CBS 또는 Panther 업그레이드 로그에 최근 오류(${totalLogErrs}건)가 기록되었습니다`,
            titleEn: `Offline ${safeDrive} CBS / Panther logs contain ${totalLogErrs} servicing error(s)`,
            evidenceKo: parsed.pantherSample
              ? `Panther setuperr.log: ${parsed.pantherSample}`
              : `CBS.log 최근 오류: ${parsed.cbsLogSample || `${cbsErrCnt}건`}`,
            evidenceEn: parsed.pantherSample
              ? `Panther: ${parsed.pantherSample}`
              : `CBS.log: ${parsed.cbsLogSample || `${cbsErrCnt} error lines`}`,
            impactKo: '부팅 전 업데이트 롤백 또는 구성 요소 저장소(WinSxS) 손상의 단서입니다.',
            impactEn: 'Indicates offline component store mismatch or feature upgrade rollback.',
            recommendedFixKey: 'dism',
            needsReboot: true,
            safeToBatch: false,
            estimatedSec: 90
          });
        }
      }
    }
  } else if (domain === 'network_dns') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      ${hiveHelpers}
      $hostsLines = 0
      if (Test-Path "$drv\\Windows\\System32\\drivers\\etc\\hosts") {
        $hostsLines = @(Get-Content "$drv\\Windows\\System32\\drivers\\etc\\hosts" | Where-Object { $_.Trim() -and -not $_.Trim().StartsWith("#") }).Count
      }
      $netSvcDisabled = @()
      $sysKey = "AhBiNET_SYS_${randId}"
      $sysLoaded = $false
      try {
        if (Test-Path "$drv\\Windows\\System32\\config\\SYSTEM") {
          $null = & reg.exe load "HKLM\\$sysKey" "$drv\\Windows\\System32\\config\\SYSTEM" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $sysLoaded = $true
            $cs = Resolve-OffControlSet $sysKey
            foreach ($sn in @('Dhcp','Dnscache','NlaSvc')) {
              $st = Get-OffRegVal "$sysKey\\$cs\\Services\\$sn" "Start"
              if ($null -ne $st -and [int]$st -eq 4) { $netSvcDisabled += $sn }
            }
          }
        }
      } finally {
        [gc]::Collect(); [gc]::WaitForPendingFinalizers()
        if ($sysLoaded) { & reg.exe unload "HKLM\\$sysKey" 2>&1 | Out-Null }
      }
      @{ hostsCustomLines = $hostsLines; netSvcDisabled = @($netSvcDisabled) } | ConvertTo-Json -Depth 2 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:NetworkDns');
    const d = extractJson(res.output);
    if (!res.success || !d) {
      return await scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, res.error);
    } else {
      const hostsLines = Number(d.hostsCustomLines || 0);
      const netDisabled: string[] = Array.isArray(d.netSvcDisabled) ? d.netSvcDisabled : [];
      checks.push(
        {
          id: 'chk_nlasvc',
          labelKo: `오프라인 ${safeDrive} 네트워크 서비스 시작 유형 (Dhcp · Dnscache · NlaSvc)`,
          labelEn: `Offline ${safeDrive} Network Services Start Type (Hive Mount)`,
          measuredKo: netDisabled.length > 0 ? `비활성(Start=4): ${netDisabled.join(', ')}` : '정상 (SYSTEM 하이브)',
          measuredEn: netDisabled.length > 0 ? `Disabled: ${netDisabled.join(', ')}` : 'Healthy (SYSTEM hive)',
          status: netDisabled.length > 0 ? 'failed' : 'passed'
        },
        {
          id: 'chk_hosts_file',
          labelKo: `${safeDrive} 오프라인 Hosts 파일 변조 점검`,
          labelEn: `${safeDrive} Offline Hosts File Check`,
          measuredKo: `사용자 매핑 ${hostsLines}줄`,
          measuredEn: `${hostsLines} active host rule(s)`,
          status: hostsLines > 25 ? 'warning' : 'passed',
          deepOnly: depth === 'deep'
        }
      );
      if (netDisabled.length > 0) {
        issues.push({
          id: 'net_svc_disabled_offline',
          domain: 'network_dns',
          severity: 'critical',
          titleKo: `${safeDrive} 오프라인 SYSTEM 하이브에서 네트워크 서비스(${netDisabled.join(', ')})가 비활성화됨`,
          titleEn: `Network service(s) disabled in offline SYSTEM hive on ${safeDrive}: ${netDisabled.join(', ')}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> Services\\{${netDisabled.join(',')}}\\Start = 4`,
          evidenceEn: `Mounted SYSTEM hive flagged Start=4 for ${netDisabled.join(', ')}`,
          impactKo: '부팅 후 인터넷 연결·IP 할당·DNS 해석이 실패합니다.',
          impactEn: 'Breaks IP assignment and DNS resolution after OS boot.',
          recommendedFixKey: 'repairServices',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
      if (hostsLines > 25) {
        issues.push({
          id: 'net_hosts_bloat',
          domain: 'network_dns',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 Hosts 파일에 과도한 사용자 정의 항목(${hostsLines}줄) 감지`,
          titleEn: `Offline Hosts file on ${safeDrive} contains ${hostsLines} overrides`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts 유효 라인 ${hostsLines}개`,
          evidenceEn: `${hostsLines} active lines in ${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts`,
          impactKo: '변조된 호스트 매핑이 업데이트·보안 서버 접속을 차단할 수 있습니다.',
          impactEn: 'May block OS update or security endpoints.',
          recommendedFixKey: 'resetHosts',
          needsReboot: false,
          safeToBatch: false,
          estimatedSec: 3
        });
      }
    }
  } else if (domain === 'bsod_driver') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      ${hiveHelpers}
      $dumpCount = 0; $dumpMb = 0
      $dmps = @()
      if (Test-Path "$drv\\Windows\\Minidump") {
        $dmps = @(Get-ChildItem "$drv\\Windows\\Minidump\\*.dmp" -File)
        $dumpCount = $dmps.Count
        $dumpMb += [math]::Round((($dmps | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      if (Test-Path "$drv\\Windows\\MEMORY.DMP") {
        $dumpCount += 1
        $dumpMb += [math]::Round(((Get-Item "$drv\\Windows\\MEMORY.DMP").Length) / 1MB, 1)
      }
      $crashDumpEnabled = $null
      $bootDrvDisabled = @()
      $hiveMounted = $false
      $sysKey = "AhBiBSOD_SYS_${randId}"
      $sysLoaded = $false
      try {
        if (Test-Path "$drv\\Windows\\System32\\config\\SYSTEM") {
          $null = & reg.exe load "HKLM\\$sysKey" "$drv\\Windows\\System32\\config\\SYSTEM" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $sysLoaded = $true; $hiveMounted = $true
            $cs = Resolve-OffControlSet $sysKey
            $crashDumpEnabled = Get-OffRegVal "$sysKey\\$cs\\Control\\CrashControl" "CrashDumpEnabled"
            foreach ($bd in @('storahci','stornvme')) {
              $st = Get-OffRegVal "$sysKey\\$cs\\Services\\$bd" "Start"
              if ($null -ne $st -and [int]$st -eq 4) { $bootDrvDisabled += $bd }
            }
          }
        }
      } finally {
        [gc]::Collect(); [gc]::WaitForPendingFinalizers()
        if ($sysLoaded) { & reg.exe unload "HKLM\\$sysKey" 2>&1 | Out-Null }
      }
      $evtxPath = "$drv\\Windows\\System32\\winevt\\Logs\\System.evtx"
      $bsodRecords = New-Object System.Collections.ArrayList
      ${psDateFilterPrelude('$winpeBsodCutoff', getEffectiveDomainEventCutoff('bsod_driver').bsodCutoffIso)}
      $winpeBsodExcluded = 0
      if (Test-Path $evtxPath) {
        $evtsAll = @(Get-WinEvent -Path $evtxPath -MaxEvents 300 | Where-Object { ($_.Id -eq 1001 -and $_.ProviderName -match "BugCheck|WER-SystemErrorReporting") -or ($_.Id -eq 41 -and $_.ProviderName -match "Kernel-Power") })
        if ($winpeBsodCutoff -ne $null) {
          $winpeBsodExcluded = @($evtsAll | Where-Object { $_.TimeCreated -le $winpeBsodCutoff }).Count
          $evts = @($evtsAll | Where-Object { $_.TimeCreated -gt $winpeBsodCutoff } | Select-Object -First 15)
        } else {
          $evts = @($evtsAll | Select-Object -First 15)
        }
        foreach ($e in $evts) {
          if ($e.Id -eq 1001) {
            $eMsg = [string]$e.Message
            $normCode = ''
            $params = ''
            $dumpFile = ''
            if ($eMsg -match '(0x[0-9a-fA-F]{1,8})\\s*\\(([^)]*)\\)') {
              $normCode = ('0x' + $Matches[1].Substring(2).ToUpper().PadLeft(8, '0'))
              $params = $Matches[2].Trim()
            } elseif ($eMsg -match '(0x[0-9a-fA-F]{1,8})') {
              $normCode = ('0x' + $Matches[1].Substring(2).ToUpper().PadLeft(8, '0'))
            } else {
              try {
                $x = [xml]$e.ToXml()
                $p1 = ($x.Event.EventData.Data | Select-Object -First 1).'#text'
                if ($p1 -match '0x([0-9a-fA-F]{1,8})') {
                  $normCode = ('0x' + $Matches[1].ToUpper().PadLeft(8, '0'))
                }
              } catch {}
            }
            if ($normCode -and $normCode -ne '0x00000000') {
              if ($eMsg -match '([A-Za-z]:\\\\[^\\r\\n]+?\\.dmp)') { $dumpFile = $Matches[1].Trim() }
              [void]$bsodRecords.Add(@{
                code = $normCode
                timestamp = $e.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
                source = 'Offline System.evtx (BugCheck 1001)'
                parameters = $params
                dumpFile = $dumpFile
              })
            }
          } elseif ($e.Id -eq 41) {
            try {
              $xml = [xml]$e.ToXml()
              $dataNodes = $xml.Event.EventData.Data
              $bcNode = $dataNodes | Where-Object { $_.Name -eq 'BugcheckCode' } | Select-Object -First 1
              if ($bcNode -and [int64]$bcNode.'#text' -ne 0) {
                $bcInt = [uint32]([int64]$bcNode.'#text')
                $normCode = ('0x{0:X8}' -f $bcInt)
                $p1 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter1' } | Select-Object -First 1).'#text'
                $p2 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter2' } | Select-Object -First 1).'#text'
                $p3 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter3' } | Select-Object -First 1).'#text'
                $p4 = ($dataNodes | Where-Object { $_.Name -eq 'BugcheckParameter4' } | Select-Object -First 1).'#text'
                $params = (@($p1, $p2, $p3, $p4) | Where-Object { $_ }) -join ', '
                $ts = $e.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
                $already = $bsodRecords | Where-Object { $_.code -eq $normCode -and $_.timestamp.Length -ge 13 -and $ts.Length -ge 13 -and $_.timestamp.Substring(0, 13) -eq $ts.Substring(0, 13) }
                if (-not $already) {
                  [void]$bsodRecords.Add(@{
                    code = $normCode
                    timestamp = $ts
                    source = 'Offline System.evtx (Kernel-Power 41)'
                    parameters = $params
                    dumpFile = ''
                  })
                }
              }
            } catch {}
          }
        }
      }
      if ($dmps.Count -gt 0) {
        $filteredDmps = $dmps
        if ($winpeBsodCutoff -ne $null) {
          $winpeBsodExcluded += @($dmps | Where-Object { $_.LastWriteTime -le $winpeBsodCutoff }).Count
          $filteredDmps = @($dmps | Where-Object { $_.LastWriteTime -gt $winpeBsodCutoff })
        }
        foreach ($df in ($filteredDmps | Sort-Object LastWriteTime -Descending | Select-Object -First 6)) {
          try {
            $fs = [System.IO.File]::OpenRead($df.FullName)
            try {
              $buf = New-Object byte[] 96
              $readLen = $fs.Read($buf, 0, 96)
              if ($readLen -ge 64) {
                $sig = [System.Text.Encoding]::ASCII.GetString($buf, 0, 8)
                if ($sig -eq 'PAGEDU64' -or $sig -eq 'PAGEDUMP') {
                  $bcVal = [BitConverter]::ToUInt32($buf, 0x38)
                  if ($bcVal -ne 0) {
                    $normCode = ('0x{0:X8}' -f $bcVal)
                    $dmpParams = ''
                    if ($sig -eq 'PAGEDU64' -and $readLen -ge 96) {
                      $dp1 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x40))
                      $dp2 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x48))
                      $dp3 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x50))
                      $dp4 = ('0x{0:X16}' -f [BitConverter]::ToUInt64($buf, 0x58))
                      $dmpParams = "$dp1, $dp2, $dp3, $dp4"
                    } elseif ($sig -eq 'PAGEDUMP' -and $readLen -ge 76) {
                      $dp1 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x3C))
                      $dp2 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x40))
                      $dp3 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x44))
                      $dp4 = ('0x{0:X8}' -f [BitConverter]::ToUInt32($buf, 0x48))
                      $dmpParams = "$dp1, $dp2, $dp3, $dp4"
                    }
                    $dts = $df.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
                    $alreadyDmp = $bsodRecords | Where-Object { $_.code -eq $normCode -and $_.timestamp.Length -ge 13 -and $dts.Length -ge 13 -and $_.timestamp.Substring(0, 13) -eq $dts.Substring(0, 13) }
                    if (-not $alreadyDmp) {
                      [void]$bsodRecords.Add(@{
                        code = $normCode
                        timestamp = $dts
                        source = 'Offline Minidump (.dmp Header)'
                        parameters = $dmpParams
                        dumpFile = $df.FullName
                      })
                    }
                  }
                }
              }
            } finally {
              $fs.Close()
            }
          } catch {}
        }
      }
      $lkdCount = 0; $lkdMb = 0; $setupApiFails = 0
      if ("${depth}" -eq "deep") {
        try {
          if (Test-Path "$drv\\Windows\\LiveKernelReports") {
            $lkdFiles = @(Get-ChildItem "$drv\\Windows\\LiveKernelReports" -Recurse -File -Filter "*.dmp" -ErrorAction SilentlyContinue)
            $lkdCount = $lkdFiles.Count
            $lkdMb = [math]::Round((($lkdFiles | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
          }
          $saPath = "$drv\\Windows\\INF\\setupapi.dev.log"
          if (Test-Path $saPath) {
            $saLines = @(Get-Content $saPath -Tail 250 -ErrorAction SilentlyContinue | Where-Object { $_ -match "!!!\\s+Error" -or $_ -match "Exit status:\\s+FAILURE" })
            $setupApiFails = $saLines.Count
          }
        } catch {}
      }
      @{
        dumpCount = $dumpCount
        dumpMb = $dumpMb
        bsodRecords = @($bsodRecords.ToArray())
        bsodExcludedCount = $winpeBsodExcluded
        crashDumpEnabled = $crashDumpEnabled
        bootDrvDisabled = @($bootDrvDisabled)
        hiveMounted = [bool]$hiveMounted
        lkdCount = $lkdCount
        lkdMb = $lkdMb
        setupApiFails = $setupApiFails
      } | ConvertTo-Json -Depth 4 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:BsodDriver');
    const d = extractJson(res.output);
    if (!res.success || !d) {
      return await scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, res.error);
    } else {
      const rawBsod = Array.isArray(d.bsodRecords) ? d.bsodRecords : d.bsodRecords ? [d.bsodRecords] : [];
      const winpeBsodExcluded = Number(d.bsodExcludedCount || 0);
      const crashDumpEnabled = d.crashDumpEnabled !== null && d.crashDumpEnabled !== undefined ? Number(d.crashDumpEnabled) : null;
      const bootDrvDisabled: string[] = Array.isArray(d.bootDrvDisabled) ? d.bootDrvDisabled : [];
      for (const rec of rawBsod) {
        if (!rec || !rec.code) continue;
        const code = normalizeBugCheckCode(rec.code);
        const cat = resolveBsodCatalogEntry(code);
        bsodEvents.push({
          code,
          symbol: cat.symbol,
          timestamp: String(rec.timestamp || ''),
          source: String(rec.source || 'Offline System.evtx'),
          parameters: rec.parameters ? String(rec.parameters) : undefined,
          dumpFile: rec.dumpFile ? String(rec.dumpFile) : undefined,
          causeKo: cat.causeKo,
          causeEn: cat.causeEn,
          actionKo: cat.actionKo,
          actionEn: cat.actionEn,
          recommendedFixKey: cat.recommendedFixKey,
          severity: cat.severity
        });
      }
      const groupedOfflineBsod = new Map<string, BsodEventRecord[]>();
      for (const ev of bsodEvents) {
        const list = groupedOfflineBsod.get(ev.code) || [];
        list.push(ev);
        groupedOfflineBsod.set(ev.code, list);
      }
      checks.push(
        {
          id: 'chk_bsod_stop_codes',
          labelKo: `오프라인 ${safeDrive} System.evtx · Minidump BSOD 스톱 코드 분석`,
          labelEn: `Offline ${safeDrive} System.evtx & Minidump BSOD Stop Codes`,
          measuredKo:
            bsodEvents.length > 0
              ? `${bsodEvents[0].code} (${bsodEvents[0].symbol})${bsodEvents.length > 1 ? ` 외 ${bsodEvents.length - 1}건` : ''}`
              : winpeBsodExcluded > 0
              ? `신규 0건 (이전 이력 ${winpeBsodExcluded}건 제외)`
              : '감지된 코드 없음',
          measuredEn:
            bsodEvents.length > 0
              ? `${bsodEvents[0].code} (${bsodEvents[0].symbol})${bsodEvents.length > 1 ? ` +${bsodEvents.length - 1}` : ''}`
              : winpeBsodExcluded > 0
              ? `0 new (${winpeBsodExcluded} pre-fix excluded)`
              : 'Clean',
          status: bsodEvents.length > 0 ? 'failed' : 'passed',
          historicalExcludedCount: winpeBsodExcluded > 0 ? winpeBsodExcluded : undefined
        },
        {
          id: 'chk_crash_dumps',
          labelKo: `오프라인 ${safeDrive} 크래시 메모리 덤프`,
          labelEn: `Offline ${safeDrive} Crash Dumps`,
          measuredKo: `${Number(d.dumpMb || 0)} MB (${Number(d.dumpCount || 0)}개)`,
          measuredEn: `${Number(d.dumpMb || 0)} MB (${Number(d.dumpCount || 0)} file(s))`,
          status: Number(d.dumpMb || 0) > 0 ? 'warning' : 'passed'
        },
        {
          id: 'chk_crash_dump_cfg',
          labelKo: `오프라인 ${safeDrive} SYSTEM 하이브 CrashControl 덤프 설정`,
          labelEn: `Offline ${safeDrive} CrashControl Dump Config (Hive Mount)`,
          measuredKo: !d.hiveMounted
            ? '하이브 마운트 불가'
            : crashDumpEnabled === 0 || crashDumpEnabled === null
            ? '비활성(0)'
            : `활성 (모드 ${crashDumpEnabled})`,
          measuredEn: !d.hiveMounted
            ? 'Hive unavailable'
            : crashDumpEnabled === 0 || crashDumpEnabled === null
            ? 'Disabled'
            : `Enabled (${crashDumpEnabled})`,
          status: crashDumpEnabled === 0 || crashDumpEnabled === null ? 'warning' : 'passed'
        }
      );
      if (d.hiveMounted) {
        checks.push({
          id: 'chk_boot_storage_drivers',
          labelKo: `오프라인 ${safeDrive} 부팅 저장소 드라이버 (storahci · stornvme)`,
          labelEn: `Offline ${safeDrive} Boot Storage Drivers (Hive Mount)`,
          measuredKo: bootDrvDisabled.length > 0 ? `비활성(4): ${bootDrvDisabled.join(', ')}` : '정상 (Start != 4)',
          measuredEn: bootDrvDisabled.length > 0 ? `Disabled: ${bootDrvDisabled.join(', ')}` : 'Healthy',
          status: bootDrvDisabled.length > 0 ? 'failed' : 'passed'
        });
      }
      if (d.hiveMounted && (crashDumpEnabled === 0 || crashDumpEnabled === null)) {
        issues.push({
          id: 'bsod_minidump_disabled_offline',
          domain: 'bsod_driver',
          severity: 'info',
          titleKo: `${safeDrive} 오프라인 SYSTEM 하이브의 BSOD 미니덤프 기록이 꺼져 있습니다`,
          titleEn: `BSOD minidump logging disabled in offline SYSTEM hive on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SYSTEM -> CrashDumpEnabled = ${crashDumpEnabled ?? 'Unset'}`,
          evidenceEn: `Mounted SYSTEM hive showed CrashDumpEnabled=${crashDumpEnabled ?? 'Unset'}`,
          impactKo: '블루스크린 발생 시 .dmp 덤프가 기록되지 않아 원인 추적이 어렵습니다.',
          impactEn: 'No .dmp crash files will be written during BSODs.',
          recommendedFixKey: 'enableMinidump',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 4
        });
      }
      groupedOfflineBsod.forEach((events, code) => {
        const first = events[0];
        issues.push({
          id: `bsod_code_${code.toLowerCase()}`,
          domain: 'bsod_driver',
          severity: first.severity,
          titleKo: `오프라인 OS(${safeDrive})에서 BSOD 코드 감지: ${code} (${first.symbol})${events.length > 1 ? ` · ${events.length}회` : ''}`,
          titleEn: `Offline OS (${safeDrive}) BSOD code: ${code} (${first.symbol})${events.length > 1 ? ` (${events.length}x)` : ''}`,
          evidenceKo: `${first.source} (${first.timestamp})${first.parameters ? ` · 인수: ${first.parameters}` : ''}${first.dumpFile ? ` · 덤프: ${first.dumpFile}` : ''}`,
          evidenceEn: `${first.source} (${first.timestamp})${first.parameters ? ` · Params: ${first.parameters}` : ''}${first.dumpFile ? ` · Dump: ${first.dumpFile}` : ''}`,
          impactKo: `${first.causeKo}. ${first.actionKo}`,
          impactEn: `${first.causeEn}. ${first.actionEn}`,
          recommendedFixKey: first.recommendedFixKey,
          needsReboot: doesFixRequireReboot(first.recommendedFixKey),
          safeToBatch: first.recommendedFixKey !== 'dism' && first.recommendedFixKey !== 'clearPagefileOnShutdown',
          estimatedSec: first.recommendedFixKey === 'sfc' ? 45 : first.recommendedFixKey === 'dism' ? 90 : 15
        });
      });
      if (depth === 'deep') {
        const lkdCount = Number(d.lkdCount || 0);
        const lkdMb = Number(d.lkdMb || 0);
        const saFails = Number(d.setupApiFails || 0);
        checks.push(
          {
            id: 'chk_livekernel_dumps',
            labelKo: `오프라인 ${safeDrive} LiveKernelReports 덤프 아카이브 (심층)`,
            labelEn: `Offline ${safeDrive} LiveKernelReports Watchdog Dumps (Deep)`,
            measuredKo: lkdCount > 0 ? `${lkdCount}개 (${lkdMb} MB)` : '0개 (안정)',
            measuredEn: lkdCount > 0 ? `${lkdCount} dump(s) (${lkdMb} MB)` : 'Clean',
            status: lkdMb > 40 || lkdCount >= 5 ? 'warning' : 'passed',
            deepOnly: true
          },
          {
            id: 'chk_setupapi_log',
            labelKo: `오프라인 ${safeDrive} setupapi.dev.log 드라이버 설치 오류 (심층)`,
            labelEn: `Offline ${safeDrive} setupapi.dev.log Install Failures (Deep)`,
            measuredKo: saFails > 0 ? `실패 로그 ${saFails}건` : '실패 기록 없음',
            measuredEn: saFails > 0 ? `${saFails} failure(s)` : 'Clean',
            status: saFails >= 2 ? 'warning' : 'passed',
            deepOnly: true
          }
        );
        if (lkdMb > 40 || lkdCount >= 5) {
          issues.push({
            id: 'bsod_livekernel_reports',
            domain: 'bsod_driver',
            severity: 'info',
            titleKo: `${safeDrive} 오프라인 OS에 LiveKernelReports 오류 덤프(${lkdCount}개 · ${lkdMb} MB)가 누적되었습니다`,
            titleEn: `${lkdCount} LiveKernelReports dumps (${lkdMb} MB) on offline ${safeDrive}`,
            evidenceKo: `${safeDrive}\\Windows\\LiveKernelReports\\*.dmp (${lkdCount}개 / ${lkdMb} MB)`,
            evidenceEn: `${lkdCount} LiveKernelReports dumps (${lkdMb} MB)`,
            impactKo: 'GPU TDR·USB·네트워크 드라이버 일시 복구 덤프로 디스크 공간을 점유합니다.',
            impactEn: 'Transient kernel driver dumps consuming offline OS drive space.',
            recommendedFixKey: 'clearCrashDumps',
            needsReboot: false,
            safeToBatch: true,
            estimatedSec: 4
          });
        }
        if (saFails >= 2) {
          issues.push({
            id: 'drv_setupapi_failures',
            domain: 'bsod_driver',
            severity: 'warning',
            titleKo: `${safeDrive} setupapi.dev.log에 최근 장치 드라이버 설치 실패(${saFails}건)가 기록되었습니다`,
            titleEn: `${saFails} driver install failure(s) recorded in offline ${safeDrive} setupapi.dev.log`,
            evidenceKo: `${safeDrive}\\Windows\\INF\\setupapi.dev.log 최근 실패 기록 ${saFails}건`,
            evidenceEn: `${saFails} failure entries in setupapi.dev.log`,
            impactKo: '손상되었거나 호환되지 않는 드라이버 INF 설치 시도가 부팅/장치 인식 오류를 일으킬 수 있습니다.',
            impactEn: 'Failed PnP driver installations can cause device errors after boot.',
            recommendedFixKey: 'fixPnP',
            needsReboot: false,
            safeToBatch: true,
            estimatedSec: 5
          });
        }
      }
    }
  } else if (domain === 'integrity_disk') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      ${hiveHelpers}
      $pendingXml = Test-Path "$drv\\Windows\\WinSxS\\pending.xml"
      $smartBad = @(Get-PhysicalDisk | Where-Object { $_.HealthStatus -ne "Healthy" }).Count
      $dInfo = [System.IO.DriveInfo]::GetDrives() | Where-Object { $_.Name -eq "$drv\\" } | Select-Object -First 1
      $cFreeGb = if ($dInfo -and $dInfo.AvailableFreeSpace) { [math]::Round($dInfo.AvailableFreeSpace / 1GB, 1) } else { 999 }
      $winOldGb = 0
      if (Test-Path "$drv\\Windows.old") {
        $winOldGb = [math]::Round(((Get-ChildItem "$drv\\Windows.old" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1GB, 2)
      }
      $recycleMb = 0
      if (Test-Path "$drv\\\`$Recycle.Bin") {
        $recycleMb = [math]::Round(((Get-ChildItem "$drv\\\`$Recycle.Bin" -Force -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $hiveSysOk = $false; $hiveSwOk = $false; $safeBootLocked = $false
      $sysKey = "AhBiINT_SYS_${randId}"; $swKey = "AhBiINT_SW_${randId}"
      $sysLoaded = $false; $swLoaded = $false
      try {
        if (Test-Path "$drv\\Windows\\System32\\config\\SYSTEM") {
          $null = & reg.exe load "HKLM\\$sysKey" "$drv\\Windows\\System32\\config\\SYSTEM" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $sysLoaded = $true; $hiveSysOk = $true
            $cs = Resolve-OffControlSet $sysKey
            $sbOpt = Get-OffRegVal "$sysKey\\$cs\\Control\\SafeBoot\\Option" "OptionValue"
            if ($null -ne $sbOpt -and [int]$sbOpt -gt 0) { $safeBootLocked = $true }
          }
        }
        if (Test-Path "$drv\\Windows\\System32\\config\\SOFTWARE") {
          $null = & reg.exe load "HKLM\\$swKey" "$drv\\Windows\\System32\\config\\SOFTWARE" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $swLoaded = $true; $hiveSwOk = $true
          }
        }
      } finally {
        [gc]::Collect(); [gc]::WaitForPendingFinalizers()
        if ($sysLoaded) { & reg.exe unload "HKLM\\$sysKey" 2>&1 | Out-Null }
        if ($swLoaded) { & reg.exe unload "HKLM\\$swKey" 2>&1 | Out-Null }
      }
      $bitLockerLocked = $false
      try {
        $blOut = (manage-bde -status $drv 2>&1 | Out-String)
        if ($blOut -match "Lock Status:\\s*Locked") { $bitLockerLocked = $true }
      } catch {}
      $dismCorrupt = $false
      $dismChecked = $false
      $dismExit = 0
      $ntfsFaultCount = 0
      $espFreeMb = -1
      $bcdChecked = $false
      $bcdTestSigning = $false
      $bcdNoIntegrity = $false
      $bcdRecoveryOff = $false
      $winreImgExists = Test-Path "$drv\\Windows\\System32\\Recovery\\Winre.wim"
      if ("${depth}" -eq "deep" -and (Test-Path "$drv\\Windows")) {
        if ("${skipHeavyChecks ? '1' : '0'}" -ne "1") {
          $scratch = "$drv\\Windows\\Temp"
          if (-not (Test-Path $scratch)) { New-Item -ItemType Directory -Path $scratch -Force | Out-Null }
          $dismOut = (dism.exe /Image:$drv\\ /ScratchDir:"$scratch" /Cleanup-Image /CheckHealth 2>&1 | Out-String)
          $dismExit = $LASTEXITCODE
          $dismChecked = $true
          $dismCorrupt = ($dismOut -match "repairable" -or $dismOut -match "복구 가능" -or $dismOut -match "corrupted" -or $dismOut -match "손상")
        }
        try {
          $sysEvtx = "$drv\\Windows\\System32\\winevt\\Logs\\System.evtx"
          if (Test-Path $sysEvtx) {
            $ntfsEvts = @(Get-WinEvent -Path $sysEvtx -MaxEvents 250 -ErrorAction SilentlyContinue | Where-Object {
              ($_.ProviderName -match "Ntfs" -and $_.Id -in @(55, 98)) -or
              ($_.ProviderName -match "^disk$" -and $_.Id -in @(7, 11, 15)) -or
              ($_.ProviderName -match "stornvme|storahci" -and $_.Id -in @(129, 153))
            })
            $ntfsFaultCount = $ntfsEvts.Count
          }
        } catch {}
        $espVolObj = $null
        try {
          $espPart = Get-Partition -ErrorAction SilentlyContinue | Where-Object { $_.GptType -match 'c12a7328-f81f-11d2-ba4b-00a0c93ec93b' } | Select-Object -First 1
          if ($espPart) {
            $espVolObj = Get-CimInstance Win32_Volume -ErrorAction SilentlyContinue | Where-Object {
              ($_.DeviceID -and $espPart.AccessPaths -contains $_.DeviceID) -or ($_.SystemVolume -eq $true -and $_.FileSystem -eq "FAT32")
            } | Select-Object -First 1
            if ($espVolObj -and $null -ne $espVolObj.FreeSpace) {
              $espFreeMb = [math]::Round([double]$espVolObj.FreeSpace / 1MB, 1)
            }
          }
        } catch {}
        try {
          $bcdPath = "$drv\\Boot\\BCD"
          if (-not (Test-Path $bcdPath) -and $espVolObj -and $espVolObj.DeviceID) {
            $candBcd = "$($espVolObj.DeviceID.TrimEnd('\\'))\\EFI\\Microsoft\\Boot\\BCD"
            if ([System.IO.File]::Exists($candBcd) -or (Test-Path $candBcd)) { $bcdPath = $candBcd }
          }
          if ([System.IO.File]::Exists($bcdPath) -or (Test-Path $bcdPath)) {
            $bcdOut = (bcdedit.exe /store "$bcdPath" /enum "{current}" 2>&1 | Out-String)
            if ($LASTEXITCODE -ne 0) { $bcdOut = (bcdedit.exe /store "$bcdPath" /enum 2>&1 | Out-String) }
            if ($bcdOut) {
              $bcdChecked = $true
              if ($bcdOut -match "(?im)testsigning\\s+Yes") { $bcdTestSigning = $true }
              if ($bcdOut -match "(?im)nointegritychecks\\s+Yes") { $bcdNoIntegrity = $true }
              if ($bcdOut -match "(?im)recoveryenabled\\s+No") { $bcdRecoveryOff = $true }
            }
          }
        } catch {}
      }
      @{
        pendingXml = [bool]$pendingXml
        smartBad = $smartBad
        cFreeGb = $cFreeGb
        winOldGb = $winOldGb
        recycleMb = $recycleMb
        dismCorrupt = $dismCorrupt
        dismChecked = $dismChecked
        dismExit = $dismExit
        winreImgExists = [bool]$winreImgExists
        hiveSysOk = [bool]$hiveSysOk
        hiveSwOk = [bool]$hiveSwOk
        safeBootLocked = [bool]$safeBootLocked
        bitLockerLocked = [bool]$bitLockerLocked
        ntfsFaultCount = $ntfsFaultCount
        espFreeMb = $espFreeMb
        bcdChecked = $bcdChecked
        bcdTestSigning = $bcdTestSigning
        bcdNoIntegrity = $bcdNoIntegrity
        bcdRecoveryOff = $bcdRecoveryOff
      } | ConvertTo-Json -Depth 3 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:IntegrityDisk');
    const d = extractJson(res.output);
    if (!res.success || !d) {
      return await scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, res.error);
    } else {
      const pendingXml = Boolean(d.pendingXml);
      const smartBad = Number(d.smartBad || 0);
      const cFreeGb = Number(d.cFreeGb ?? 999);
      const dismCorrupt = Boolean(d.dismCorrupt);
      const dismChecked = Boolean(d.dismChecked);
      const dismExit = Number(d.dismExit || 0);
      const hiveOk = Boolean(d.hiveSysOk && d.hiveSwOk);
      const safeBootLocked = Boolean(d.safeBootLocked);
      const bitLockerLocked = Boolean(d.bitLockerLocked);
      const ntfsFaultCount = Number(d.ntfsFaultCount || 0);
      checks.push(
        {
          id: 'chk_bitlocker_offline_lock',
          labelKo: `오프라인 ${safeDrive} BitLocker 잠금 상태`,
          labelEn: `Offline ${safeDrive} BitLocker Lock State`,
          measuredKo: bitLockerLocked ? '잠금 상태 (복구 키 해제 필요)' : '잠금 없음 (접근 가능)',
          measuredEn: bitLockerLocked ? 'Locked (Unlock required)' : 'Unlocked / Accessible',
          status: bitLockerLocked ? 'failed' : 'passed'
        },
        {
          id: 'chk_offline_hive_integrity',
          labelKo: `오프라인 ${safeDrive} 레지스트리 하이브(SYSTEM·SOFTWARE) 마운트`,
          labelEn: `Offline ${safeDrive} Registry Hives (SYSTEM·SOFTWARE)`,
          measuredKo: hiveOk
            ? safeBootLocked
              ? '마운트 정상 (단, SafeBoot 잠금 감지)'
              : '마운트·언로드 정상'
            : '일부 하이브 마운트 실패',
          measuredEn: hiveOk
            ? safeBootLocked
              ? 'Mounted OK (SafeBoot lock active)'
              : 'Mount/Unload Clean'
            : 'Hive mount issue',
          status: !hiveOk ? 'failed' : safeBootLocked ? 'warning' : 'passed'
        },
        {
          id: 'chk_pending_xml',
          labelKo: `오프라인 ${safeDrive} WinSxS\\pending.xml 잠금`,
          labelEn: `Offline ${safeDrive} WinSxS pending.xml`,
          measuredKo: pendingXml ? '잠금 존재 (복구 필요)' : '없음 (정상)',
          measuredEn: pendingXml ? 'Lock present' : 'Clean',
          status: pendingXml ? 'failed' : 'passed'
        },
        {
          id: 'chk_smart_disk',
          labelKo: '물리 디스크 SMART 하드웨어 상태',
          labelEn: 'Physical Disk SMART Health',
          measuredKo: smartBad > 0 ? `경고 ${smartBad}개` : '정상',
          measuredEn: smartBad > 0 ? `${smartBad} warning` : 'Healthy',
          status: smartBad > 0 ? 'failed' : 'passed'
        },
        {
          id: 'chk_c_freespace',
          labelKo: `대상 드라이브(${safeDrive}) 여유 공간`,
          labelEn: `Target Drive (${safeDrive}) Free Space`,
          measuredKo: `${cFreeGb} GB 여유`,
          measuredEn: `${cFreeGb} GB free`,
          status: cFreeGb < 10 ? 'failed' : cFreeGb < 20 ? 'warning' : 'passed'
        },
        {
          id: 'chk_recycle_bin',
          labelKo: `${safeDrive} 오프라인 휴지통 점유 용량`,
          labelEn: `${safeDrive} Offline Recycle Bin`,
          measuredKo: `${Number(d.recycleMb || 0)} MB`,
          measuredEn: `${Number(d.recycleMb || 0)} MB`,
          status: Number(d.recycleMb || 0) > 4096 ? 'warning' : 'passed'
        }
      );
      if (depth === 'deep') {
        if (!skipHeavyChecks) {
          const dismStatus = dismCorrupt ? 'failed' : !dismChecked || dismExit !== 0 ? 'warning' : 'passed';
          checks.push({
            id: 'chk_dism_health',
            labelKo: `오프라인 DISM /Image:${safeDrive} 무결성 (심층)`,
            labelEn: `Offline DISM /Image:${safeDrive} CheckHealth (Deep)`,
            measuredKo: dismCorrupt
              ? '복구 가능 손상 감지'
              : !dismChecked
              ? '대상 Windows 폴더 없음'
              : dismExit !== 0
              ? `DISM 검사 경고 (코드 ${dismExit})`
              : '정상 (Healthy)',
            measuredEn: dismCorrupt
              ? 'Repairable corruption'
              : !dismChecked
              ? 'Windows folder missing'
              : dismExit !== 0
              ? `DISM check warning (code ${dismExit})`
              : 'Healthy',
            status: dismStatus,
            deepOnly: true
          });
        }
        checks.push(
          {
            id: 'chk_winre_status',
            labelKo: `${safeDrive} WinRE 복구 이미지(Winre.wim) 존재 여부`,
            labelEn: `${safeDrive} WinRE Recovery Image`,
            measuredKo: d.winreImgExists === false ? '복구 이미지 미검출' : '확인됨',
            measuredEn: d.winreImgExists === false ? 'Missing Winre.wim' : 'Present',
            status: d.winreImgExists === false ? 'warning' : 'passed',
            deepOnly: true
          },
          {
            id: 'chk_ntfs_controller_evts',
            labelKo: `오프라인 ${safeDrive} NTFS · Disk · NVMe 오류 이벤트 (심층)`,
            labelEn: `Offline ${safeDrive} NTFS / Disk / NVMe Faults (Deep)`,
            measuredKo: ntfsFaultCount > 0 ? `저장소 오류 ${ntfsFaultCount}건` : '오류 기록 없음',
            measuredEn: ntfsFaultCount > 0 ? `${ntfsFaultCount} storage fault(s)` : '0 faults',
            status: ntfsFaultCount >= 2 ? 'warning' : 'passed',
            deepOnly: true
          }
        );
        const espFreeMb = Number(d.espFreeMb ?? -1);
        if (espFreeMb >= 0) {
          checks.push({
            id: 'chk_efi_esp_space',
            labelKo: '오프라인 EFI 시스템 파티션(ESP) 여유 공간 (심층)',
            labelEn: 'Offline EFI System Partition Free Space (Deep)',
            measuredKo: `${espFreeMb} MB 여유`,
            measuredEn: `${espFreeMb} MB free`,
            status: espFreeMb < 15 ? 'warning' : 'passed',
            deepOnly: true
          });
          if (espFreeMb < 15) {
            issues.push({
              id: 'wu_efi_esp_low_space',
              domain: 'integrity_disk',
              severity: 'warning',
              titleKo: `EFI 시스템 파티션(ESP) 여유 공간이 ${espFreeMb} MB로 부족합니다`,
              titleEn: `Low EFI System Partition space (${espFreeMb} MB)`,
              evidenceKo: `EFI ESP 남은 용량: ${espFreeMb} MB (권장 15 MB 이상)`,
              evidenceEn: `EFI ESP free space: ${espFreeMb} MB`,
              impactKo: '부트 로더 갱신 또는 누적 업데이트 설치 시 0x800f0922 오류가 발생할 수 있습니다.',
              impactEn: 'Insufficient EFI partition space risks bootloader or update failures.',
              recommendedFixKey: 'dism',
              needsReboot: true,
              safeToBatch: false,
              estimatedSec: 45
            });
          }
        }
        if (d.bcdChecked) {
          const offBcdFlags: string[] = [];
          if (d.bcdTestSigning) offBcdFlags.push('testsigning=Yes');
          if (d.bcdNoIntegrity) offBcdFlags.push('nointegritychecks=Yes');
          if (d.bcdRecoveryOff) offBcdFlags.push('recoveryenabled=No');
          checks.push({
            id: 'chk_bcd_boot_config',
            labelKo: `오프라인 ${safeDrive} BCD 부트 스토어 플래그 (심층)`,
            labelEn: `Offline ${safeDrive} BCD Boot Flags (Deep)`,
            measuredKo: offBcdFlags.length > 0 ? offBcdFlags.join(', ') : '정상 (표준 부팅 플래그)',
            measuredEn: offBcdFlags.length > 0 ? offBcdFlags.join(', ') : 'Standard Boot Flags',
            status: offBcdFlags.length > 0 ? 'warning' : 'passed',
            deepOnly: true
          });
          if (d.bcdRecoveryOff) {
            issues.push({
              id: 'int_bcd_recovery_disabled',
              domain: 'integrity_disk',
              severity: 'warning',
              titleKo: `오프라인 BCD 스토어에서 시동 자동 복구(recoveryenabled=No)가 꺼져 있습니다`,
              titleEn: `Offline BCD store has recoveryenabled=No`,
              evidenceKo: `bcdedit /store BCD -> recoveryenabled=No`,
              evidenceEn: `Offline BCD recoveryenabled=No`,
              impactKo: '부팅 오류 시 자동 복구 화면으로 진입하지 못합니다.',
              impactEn: 'Disables automatic Windows Recovery Environment fallback on boot error.',
              recommendedFixKey: 'fixWinRE',
              needsReboot: false,
              safeToBatch: true,
              estimatedSec: 5
            });
          } else if (d.bcdTestSigning || d.bcdNoIntegrity) {
            issues.push({
              id: 'int_bcd_security_relaxed',
              domain: 'integrity_disk',
              severity: 'warning',
              titleKo: `오프라인 BCD 커널 서명/무결성 플래그(${offBcdFlags.join(', ')})가 완화되어 있습니다`,
              titleEn: `Offline BCD flags relaxed (${offBcdFlags.join(', ')})`,
              evidenceKo: `오프라인 BCD 스토어: ${offBcdFlags.join(', ')}`,
              evidenceEn: `Offline BCD: ${offBcdFlags.join(', ')}`,
              impactKo: '미서명 드라이버가 로드되어 부팅 충돌이나 보안 차단이 발생할 수 있습니다.',
              impactEn: 'Allows unsigned drivers to load during OS boot.',
              recommendedFixKey: 'sfc',
              needsReboot: true,
              safeToBatch: false,
              estimatedSec: 45
            });
          }
        }
      }
      if (bitLockerLocked) {
        issues.push({
          id: 'int_bitlocker_locked_winpe',
          domain: 'integrity_disk',
          severity: 'critical',
          titleKo: `${safeDrive} 드라이브가 BitLocker로 잠겨 있어 오프라인 레지스트리·DISM 복구가 제한됩니다`,
          titleEn: `Drive ${safeDrive} is locked by BitLocker — offline hive and DISM repairs blocked`,
          evidenceKo: `manage-bde -status ${safeDrive} -> Lock Status: Locked`,
          evidenceEn: `manage-bde -status ${safeDrive} reported Locked`,
          impactKo: 'WinPE 명령 프롬프트에서 "manage-bde -unlock ' + safeDrive + ' -RecoveryPassword <키>"로 먼저 잠금을 해제해야 파일/하이브 복구가 가능합니다.',
          impactEn: `Run "manage-bde -unlock ${safeDrive} -RecoveryPassword <key>" in WinPE before repairing offline hives or system files.`,
          recommendedFixKey: 'dism',
          needsReboot: false,
          safeToBatch: false,
          estimatedSec: 10
        });
      }
      if (pendingXml) {
        issues.push({
          id: 'int_pending_xml',
          domain: 'integrity_disk',
          severity: 'critical',
          titleKo: `${safeDrive} 오프라인 WinSxS\\pending.xml 잠금 파일 제거 권장`,
          titleEn: `Remove offline WinSxS\\pending.xml on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\WinSxS\\pending.xml 파일 존재`,
          evidenceEn: `Found ${safeDrive}\\Windows\\WinSxS\\pending.xml`,
          impactKo: '부팅 롤백 루프를 끊고 정상 부팅을 복원할 수 있습니다.',
          impactEn: 'Breaks update rollback loops preventing OS boot.',
          recommendedFixKey: 'deletePendingXml',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 4
        });
      }
      if (dismCorrupt) {
        issues.push({
          id: 'int_dism_repairable',
          domain: 'integrity_disk',
          severity: 'critical',
          titleKo: `오프라인 OS(${safeDrive}) 구성 요소 저장소(DISM) 손상이 감지되었습니다`,
          titleEn: `Offline OS (${safeDrive}) DISM component store corruption flagged`,
          evidenceKo: `DISM /Image:${safeDrive}\\ /CheckHealth 손상 플래그`,
          evidenceEn: `DISM /Image:${safeDrive}\\ /CheckHealth flagged corruption`,
          impactKo: '부팅 실패 또는 시스템 파일 손상의 핵심 원인입니다.',
          impactEn: 'Critical OS corruption causing boot/system instability.',
          recommendedFixKey: 'dism',
          needsReboot: true,
          safeToBatch: false,
          estimatedSec: 90
        });
      }
      if (depth === 'deep' && ntfsFaultCount >= 2) {
        issues.push({
          id: 'int_ntfs_controller_faults',
          domain: 'integrity_disk',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 System.evtx에 NTFS/디스크/컨트롤러 I/O 오류(${ntfsFaultCount}건)가 기록되었습니다`,
          titleEn: `${ntfsFaultCount} NTFS/disk/controller I/O fault(s) in offline ${safeDrive} System.evtx`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\winevt\\Logs\\System.evtx -> Ntfs(55/98)·disk·stornvme/storahci 오류 ${ntfsFaultCount}건`,
          evidenceEn: `${ntfsFaultCount} Ntfs/disk/storage controller error events`,
          impactKo: 'SSD/NVMe 케이블·컨트롤러 타임아웃 또는 파일시스템 손상으로 부팅 실패가 발생했을 수 있습니다.',
          impactEn: 'Storage controller resets or NTFS metadata errors may have triggered boot/OS failure.',
          recommendedFixKey: 'sfc',
          needsReboot: false,
          safeToBatch: false,
          estimatedSec: 45
        });
      }
    }
  } else {
    const labelMap: Record<ScanDomainId, string> = {
      update_store: 'Windows Update',
      network_dns: 'Network',
      bsod_driver: 'BSOD / Driver',
      apps_runtime: 'Apps / Runtime',
      integrity_disk: 'OS Integrity',
      perf_power: 'Perf / Power',
      peripherals_audio: 'Peripherals / Audio',
      security_shell: 'Security / Shell'
    };
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      ${hiveHelpers}
      $winTemp = 0
      if (Test-Path "$drv\\Windows\\Temp") {
        $winTemp = [math]::Round(((Get-ChildItem "$drv\\Windows\\Temp" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $spoolJobs = 0
      if (Test-Path "$drv\\Windows\\System32\\spool\\PRINTERS") {
        $spoolJobs = @(Get-ChildItem "$drv\\Windows\\System32\\spool\\PRINTERS" -File).Count
      }
      $werMb = 0
      if (Test-Path "$drv\\ProgramData\\Microsoft\\Windows\\WER") {
        $werMb = [math]::Round(((Get-ChildItem "$drv\\ProgramData\\Microsoft\\Windows\\WER" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $defDisabled = $false; $uacOff = $false; $shellBad = $false; $audioSpoolDisabled = @()
      $profileBakCount = 0; $riskyExclusions = @(); $suspiciousRunCount = 0
      $sysKey = "AhBiOTH_SYS_${randId}"; $swKey = "AhBiOTH_SW_${randId}"
      $sysLoaded = $false; $swLoaded = $false
      try {
        if ("${domain}" -eq "security_shell" -or "${domain}" -eq "peripherals_audio") {
          if (Test-Path "$drv\\Windows\\System32\\config\\SYSTEM") {
            $null = & reg.exe load "HKLM\\$sysKey" "$drv\\Windows\\System32\\config\\SYSTEM" 2>&1
            if ($LASTEXITCODE -eq 0) {
              $sysLoaded = $true
              $cs = Resolve-OffControlSet $sysKey
              if ("${domain}" -eq "security_shell") {
                $wd = Get-OffRegVal "$sysKey\\$cs\\Services\\WinDefend" "Start"
                if ($null -ne $wd -and [int]$wd -eq 4) { $defDisabled = $true }
              } elseif ("${domain}" -eq "peripherals_audio") {
                foreach ($sn in @('Audiosrv','Spooler')) {
                  $st = Get-OffRegVal "$sysKey\\$cs\\Services\\$sn" "Start"
                  if ($null -ne $st -and [int]$st -eq 4) { $audioSpoolDisabled += $sn }
                }
              }
            }
          }
        }
        if (("${domain}" -eq "security_shell" -or ("${domain}" -eq "apps_runtime" -and "${depth}" -eq "deep")) -and (Test-Path "$drv\\Windows\\System32\\config\\SOFTWARE")) {
          $null = & reg.exe load "HKLM\\$swKey" "$drv\\Windows\\System32\\config\\SOFTWARE" 2>&1
          if ($LASTEXITCODE -eq 0) {
            $swLoaded = $true
            if ("${domain}" -eq "apps_runtime") {
              $plRk = $null
              try {
                $plRk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey("$swKey\\Microsoft\\Windows NT\\CurrentVersion\\ProfileList", $false)
                if ($null -ne $plRk) {
                  foreach ($sk in @($plRk.GetSubKeyNames())) {
                    if ($sk -like "*.bak") { $profileBakCount += 1 }
                  }
                }
              } finally { if ($null -ne $plRk) { $plRk.Dispose() } }
            } else {
              $disAs = Get-OffRegVal "$swKey\\Policies\\Microsoft\\Windows Defender" "DisableAntiSpyware"
              $disRt = Get-OffRegVal "$swKey\\Policies\\Microsoft\\Windows Defender\\Real-Time Protection" "DisableRealtimeMonitoring"
              if (([int]$disAs) -eq 1 -or ([int]$disRt) -eq 1) { $defDisabled = $true }
              $lua = Get-OffRegVal "$swKey\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" "EnableLUA"
              if ($null -ne $lua -and [int]$lua -eq 0) { $uacOff = $true }
              $sh = Get-OffRegVal "$swKey\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" "Shell"
              if (-not $sh -or -not ([string]$sh).ToLower().Contains("explorer.exe")) { $shellBad = $true }
              if ("${depth}" -eq "deep") {
                $exRk = $null
                try {
                  $exRk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey("$swKey\\Microsoft\\Windows Defender\\Exclusions\\Paths", $false)
                  if ($null -ne $exRk) {
                    foreach ($vn in @($exRk.GetValueNames())) {
                      $s = ([string]$vn).Trim()
                      if ($s -match '(?i)^([a-z]:\\\\?$|[a-z]:\\\\users\\\\?$|[a-z]:\\\\windows\\\\temp|\\\\appdata\\\\|\\\\temp\\\\?)') {
                        $riskyExclusions += $s
                      }
                    }
                  }
                } finally { if ($null -ne $exRk) { $exRk.Dispose() } }
                foreach ($runSub in @(
                  "$swKey\\Microsoft\\Windows\\CurrentVersion\\Run",
                  "$swKey\\Microsoft\\Windows\\CurrentVersion\\RunOnce",
                  "$swKey\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run"
                )) {
                  $rRk = $null
                  try {
                    $rRk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($runSub, $false)
                    if ($null -ne $rRk) {
                      foreach ($rvn in @($rRk.GetValueNames())) {
                        $cmd = [string]$rRk.GetValue($rvn, "")
                        if (($cmd -match "(?i)(powershell|pwsh|wscript|cscript|mshta)") -and ($cmd -match "(?i)(\\\\Temp\\\\|\\\\AppData\\\\|-enc|-EncodedCommand)")) {
                          $suspiciousRunCount += 1
                        }
                      }
                    }
                  } finally { if ($null -ne $rRk) { $rRk.Dispose() } }
                }
              }
            }
          }
        }
      } finally {
        [gc]::Collect(); [gc]::WaitForPendingFinalizers()
        if ($sysLoaded) { & reg.exe unload "HKLM\\$sysKey" 2>&1 | Out-Null }
        if ($swLoaded) { & reg.exe unload "HKLM\\$swKey" 2>&1 | Out-Null }
      }
      $suspiciousTaskCount = 0
      if ("${domain}" -eq "security_shell" -and "${depth}" -eq "deep") {
        try {
          $tasksDir = "$drv\\Windows\\System32\\Tasks"
          if (Test-Path $tasksDir) {
            $tFiles = @(Get-ChildItem $tasksDir -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch "\\\\Microsoft\\\\" } | Select-Object -First 80)
            foreach ($tf in $tFiles) {
              $raw = Get-Content $tf.FullName -Raw -ErrorAction SilentlyContinue
              if ($raw -and ($raw -match "(?i)(powershell|pwsh|wscript|cscript|mshta)") -and ($raw -match "(?i)(\\\\Temp\\\\|\\\\AppData\\\\|-enc|-EncodedCommand|DownloadString)")) {
                $suspiciousTaskCount += 1
              }
            }
          }
        } catch {}
      }
      @{
        winTemp = $winTemp
        spoolJobs = $spoolJobs
        werMb = $werMb
        defDisabled = [bool]$defDisabled
        uacOff = [bool]$uacOff
        shellBad = [bool]$shellBad
        audioSpoolDisabled = @($audioSpoolDisabled)
        profileBakCount = $profileBakCount
        riskyExclusions = @($riskyExclusions | Select-Object -Unique)
        suspiciousTaskCount = $suspiciousTaskCount
        suspiciousRunCount = $suspiciousRunCount
      } | ConvertTo-Json -Depth 2 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, `AutoScan:WinPE:${domain}`);
    const d = extractJson(res.output);
    if (!res.success || !d) {
      return await scanDomainOfflineWinPECmd(domain, depth, safeDrive, skipHeavyChecks, res.error);
    } else if (domain === 'perf_power') {
      const tempMb = Number(d.winTemp || 0);
      checks.push({
        id: 'chk_temp_mb',
        labelKo: `오프라인 ${safeDrive}\\Windows\\Temp 누적 용량`,
        labelEn: `Offline ${safeDrive} Windows\\Temp Size`,
        measuredKo: `${tempMb} MB`,
        measuredEn: `${tempMb} MB`,
        status: tempMb > 512 ? 'warning' : 'passed'
      });
    } else if (domain === 'peripherals_audio') {
      const jobs = Number(d.spoolJobs || 0);
      const disabledPeriph: string[] = Array.isArray(d.audioSpoolDisabled) ? d.audioSpoolDisabled : [];
      checks.push(
        {
          id: 'chk_spooler',
          labelKo: `오프라인 ${safeDrive} 인쇄 스풀러 대기열`,
          labelEn: `Offline ${safeDrive} Print Spooler Queue`,
          measuredKo: `${jobs}개 파일`,
          measuredEn: `${jobs} file(s)`,
          status: jobs > 4 ? 'warning' : 'passed'
        },
        {
          id: 'chk_periph_hive_svc',
          labelKo: `오프라인 ${safeDrive} 오디오·스풀러 서비스 (하이브 마운트)`,
          labelEn: `Offline ${safeDrive} Audio & Spooler Start Type (Hive Mount)`,
          measuredKo: disabledPeriph.length > 0 ? `비활성(4): ${disabledPeriph.join(', ')}` : '정상 (SYSTEM 하이브)',
          measuredEn: disabledPeriph.length > 0 ? `Disabled: ${disabledPeriph.join(', ')}` : 'Healthy',
          status: disabledPeriph.length > 0 ? 'failed' : 'passed'
        }
      );
    } else if (domain === 'apps_runtime') {
      const werMb = Number(d.werMb || 0);
      checks.push({
        id: 'chk_wer_logs',
        labelKo: `오프라인 ${safeDrive} WER 오류 아카이브`,
        labelEn: `Offline ${safeDrive} WER Archive`,
        measuredKo: `${werMb} MB`,
        measuredEn: `${werMb} MB`,
        status: werMb > 50 ? 'warning' : 'passed'
      });
      if (depth === 'deep') {
        const offBakCnt = Number(d.profileBakCount || 0);
        checks.push({
          id: 'chk_profile_list_bak',
          labelKo: `오프라인 ${safeDrive} 사용자 프로필(.bak) 하이브 점검 (심층)`,
          labelEn: `Offline ${safeDrive} User Profile (.bak) Hive Check (Deep)`,
          measuredKo: offBakCnt > 0 ? `.bak 키 ${offBakCnt}개 감지` : '정상 (임시 프로필 없음)',
          measuredEn: offBakCnt > 0 ? `${offBakCnt} .bak key(s)` : 'Clean',
          status: offBakCnt > 0 ? 'failed' : 'passed',
          deepOnly: true
        });
        if (offBakCnt > 0) {
          issues.push({
            id: 'app_temp_profile_bak',
            domain: 'apps_runtime',
            severity: 'warning',
            titleKo: `${safeDrive} 오프라인 SOFTWARE 하이브에서 손상된 사용자 프로필(.bak ${offBakCnt}개)이 감지되었습니다`,
            titleEn: `${offBakCnt} .bak user profile key(s) detected in offline SOFTWARE hive on ${safeDrive}`,
            evidenceKo: `${safeDrive}\\Windows\\System32\\config\\SOFTWARE -> ProfileList\\*.bak (${offBakCnt}개)`,
            evidenceEn: `Mounted offline SOFTWARE hive ProfileList\\*.bak count=${offBakCnt}`,
            impactKo: '부팅 후 임시 계정으로 로그인되어 바탕화면·문서가 사라진 것처럼 보일 수 있습니다.',
            impactEn: 'Will boot into a temporary Windows profile hiding user desktop and settings.',
            recommendedFixKey: 'repairServices',
            needsReboot: true,
            safeToBatch: false,
            estimatedSec: 8
          });
        }
      }
    } else if (domain === 'security_shell') {
      const defDisabled = Boolean(d.defDisabled);
      const uacOff = Boolean(d.uacOff);
      const shellBad = Boolean(d.shellBad);
      checks.push(
        {
          id: 'chk_defender_offline_hive',
          labelKo: `오프라인 ${safeDrive} Defender · UAC 하이브 정책 (마운트 점검)`,
          labelEn: `Offline ${safeDrive} Defender & UAC Policy (Hive Mount)`,
          measuredKo: defDisabled
            ? 'Defender 비활성/차단 감지'
            : uacOff
            ? 'UAC(EnableLUA=0) 비활성'
            : '정상 (SYSTEM·SOFTWARE 하이브)',
          measuredEn: defDisabled
            ? 'Defender disabled/blocked'
            : uacOff
            ? 'UAC disabled'
            : 'Healthy',
          status: defDisabled ? 'failed' : uacOff ? 'warning' : 'passed'
        },
        {
          id: 'chk_winlogon_shell_offline',
          labelKo: `오프라인 ${safeDrive} Winlogon 셸 무결성`,
          labelEn: `Offline ${safeDrive} Winlogon Shell Integrity`,
          measuredKo: shellBad ? '비정상 셸 경로 감지' : '정상 (explorer.exe)',
          measuredEn: shellBad ? 'Abnormal Shell path' : 'Valid (explorer.exe)',
          status: shellBad ? 'failed' : 'passed'
        }
      );
      if (defDisabled) {
        issues.push({
          id: 'sec_defender_offline',
          domain: 'security_shell',
          severity: 'warning',
          titleKo: `${safeDrive} 오프라인 하이브에서 Microsoft Defender 보호가 비활성화되어 있습니다`,
          titleEn: `Microsoft Defender disabled in offline registry hives on ${safeDrive}`,
          evidenceKo: `${safeDrive}\\Windows\\System32\\config\\{SYSTEM,SOFTWARE}`,
          evidenceEn: `Mounted offline registry hives on ${safeDrive}`,
          impactKo: '정상 부팅 시 실시간 바이러스 방어가 동작하지 않을 수 있습니다.',
          impactEn: 'OS may boot without real-time malware protection.',
          recommendedFixKey: 'fixDefender',
          needsReboot: false,
          safeToBatch: true,
          estimatedSec: 5
        });
      }
      if (depth === 'deep') {
        const suspTaskCnt = Number(d.suspiciousTaskCount || 0) + Number(d.suspiciousRunCount || 0);
        checks.push({
          id: 'chk_scheduled_tasks',
          labelKo: `오프라인 ${safeDrive} 비표준 스크립트 예약 작업 · Run 시작 항목 (심층)`,
          labelEn: `Offline ${safeDrive} Suspicious Tasks & Run Entries (Deep)`,
          measuredKo: suspTaskCnt > 0 ? `주의 대상 ${suspTaskCnt}건` : '이상 없음',
          measuredEn: suspTaskCnt > 0 ? `${suspTaskCnt} suspicious entry(s)` : 'Clean',
          status: suspTaskCnt > 0 ? 'warning' : 'passed',
          deepOnly: true
        });
        if (suspTaskCnt > 0) {
          issues.push({
            id: 'sec_suspicious_scheduled_tasks',
            domain: 'security_shell',
            severity: 'warning',
            titleKo: `${safeDrive} 오프라인 Tasks·Run 시작 항목에 Temp/AppData 스크립트 ${suspTaskCnt}건이 감지되었습니다`,
            titleEn: `${suspTaskCnt} suspicious script task/Run entry(s) on offline ${safeDrive}`,
            evidenceKo: `Tasks/Run 하이브 비표준 스크립트 호출 ${suspTaskCnt}건`,
            evidenceEn: `${suspTaskCnt} offline Tasks/Run script entries`,
            impactKo: '부팅 후 원치 않는 백그라운드 스크립트나 애드웨어가 자동 실행될 수 있습니다.',
            impactEn: 'May auto-run unwanted background scripts or adware after OS boot.',
            recommendedFixKey: 'defenderScan',
            needsReboot: false,
            safeToBatch: false,
            estimatedSec: 25
          });
        }

        const offRiskyExcl: string[] = Array.isArray(d.riskyExclusions)
          ? d.riskyExclusions.map((v: unknown) => String(v))
          : d.riskyExclusions
          ? [String(d.riskyExclusions)]
          : [];
        checks.push({
          id: 'chk_defender_exclusions_firewall',
          labelKo: `오프라인 ${safeDrive} Defender 위험 예외 경로 (하이브, 심층)`,
          labelEn: `Offline ${safeDrive} Defender Broad Exclusions (Deep)`,
          measuredKo: offRiskyExcl.length > 0 ? `위험 예외 ${offRiskyExcl.length}건` : '위험 예외 없음',
          measuredEn: offRiskyExcl.length > 0 ? `${offRiskyExcl.length} broad exclusion(s)` : 'Clean',
          status: offRiskyExcl.length > 0 ? 'warning' : 'passed',
          deepOnly: true
        });
        if (offRiskyExcl.length > 0) {
          issues.push({
            id: 'sec_defender_risky_exclusions',
            domain: 'security_shell',
            severity: 'warning',
            titleKo: `${safeDrive} 오프라인 Defender 예외에 광범위 위험 경로(${offRiskyExcl.slice(0, 2).join(', ')})가 등록되어 있습니다`,
            titleEn: `Broad Defender exclusions in offline ${safeDrive} hive (${offRiskyExcl.slice(0, 2).join(', ')})`,
            evidenceKo: `SOFTWARE\\Microsoft\\Windows Defender\\Exclusions\\Paths: ${offRiskyExcl.join(', ')}`,
            evidenceEn: `Offline Exclusions\\Paths: ${offRiskyExcl.join(', ')}`,
            impactKo: '루트·Users·AppData·Temp 예외는 부팅 후 악성코드 검사 우회 통로가 될 수 있습니다.',
            impactEn: 'Broad folder exclusions create a malware scan blind spot.',
            recommendedFixKey: 'defenderScan',
            needsReboot: false,
            safeToBatch: false,
            estimatedSec: 25
          });
        }
      }
    } else {
      checks.push({
        id: `chk_winpe_${domain}`,
        labelKo: `${labelMap[domain]} (WinPE 오프라인 ${safeDrive})`,
        labelEn: `${labelMap[domain]} (WinPE Offline ${safeDrive})`,
        measuredKo: '오프라인 점검 완료',
        measuredEn: 'Offline inspection clean',
        status: 'passed'
      });
    }
  }

  return {
    domain,
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    bsodEvents: bsodEvents.length > 0 ? bsodEvents : undefined,
    diagnosticEvents: diagnosticEvents.length > 0 ? diagnosticEvents : undefined,
    durationMs: Date.now() - startedAt
  };
};

export type DomainProgressState = 'pending' | 'running' | 'done';

export interface ScanProgressPayload {
  percent: number;
  currentDomain: ScanDomainId | null;
  activeDomains: ScanDomainId[];
  domainStates: Partial<Record<ScanDomainId, DomainProgressState>>;
  completedCount: number;
  totalCount: number;
}

export const scanWindowsDomain = async (
  domain: ScanDomainId,
  depth: ScanDepth,
  resolvedPreviewKeys: Set<string>,
  overrideTargetDrive?: string,
  skipHeavyChecks: boolean = false
): Promise<DomainScanResult> => {
  const ctx = getRuntimeScanContext(overrideTargetDrive);
  if (!ctx.isLive) {
    return scanDomainPreview(domain, depth, resolvedPreviewKeys, skipHeavyChecks);
  }
  if (ctx.isOfflineTarget) {
    return scanDomainOfflineWinPE(domain, depth, ctx.targetDrive, skipHeavyChecks);
  }
  switch (domain) {
    case 'update_store':
      return scanUpdateAndStoreLive(depth);
    case 'network_dns':
      return scanNetworkAndDnsLive(depth);
    case 'bsod_driver':
      return scanBsodAndDriversLive(depth);
    case 'apps_runtime':
      return scanAppsAndRuntimeLive(depth);
    case 'integrity_disk':
      return scanIntegrityAndDiskLive(depth, skipHeavyChecks);
    case 'perf_power':
      return scanPerfAndPowerLive(depth);
    case 'peripherals_audio':
      return scanPeripheralsAndAudioLive(depth);
    case 'security_shell':
      return scanSecurityAndShellLive(depth);
  }
};

export const buildFullScanReport = (
  selectedDomains: ScanDomainId[],
  domainSummaries: DomainScanResult[],
  telemetry: SystemTelemetrySnapshot,
  depth: ScanDepth,
  isLive: boolean,
  durationMs: number,
  isWinPE: boolean = false,
  targetDrive?: string,
  isOfflineTarget: boolean = isWinPE
): FullScanReport => {
  const allIssues = domainSummaries.flatMap((d) => d.issues);
  const allBsodEvents = domainSummaries.flatMap((d) => d.bsodEvents || []);
  const allDiagnosticEvents = domainSummaries.flatMap((d) => d.diagnosticEvents || []);
  const severityRank: Record<ScanSeverity, number> = {
    critical: 0,
    warning: 1,
    info: 2
  };
  allIssues.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  const rootCauseClusters = buildRootCauseClusters(allIssues, allBsodEvents, allDiagnosticEvents);

  const totalChecks = domainSummaries.reduce((acc, d) => acc + d.totalChecks, 0);
  const totalHealthy = domainSummaries.reduce((acc, d) => acc + d.healthyCount, 0);
  const historicalExcludedCount = domainSummaries.reduce(
    (acc, d) =>
      acc +
      (d.historicalExcludedCount ??
        d.checks.reduce((cAcc, chk) => cAcc + (chk.historicalExcludedCount || 0), 0)),
    0
  );
  const baselineState = readRemediationBaseline();
  const overallHealthScore =
    domainSummaries.length > 0
      ? Math.round(domainSummaries.reduce((acc, d) => acc + d.healthPercent, 0) / domainSummaries.length)
      : 100;

  const suppressedNotes = domainSummaries.flatMap((d) => d.envSuppressedNotes || []);
  const previewEnv = !isLive ? buildPreviewEnvironmentContext() : null;
  const boardLower = String(telemetry.boardModel || '').toLowerCase();
  const isVmBoard = /vmware|virtualbox|qemu|hyper-v|kvm|xen/i.test(boardLower);
  const environmentContext: EnvironmentContextSummary = previewEnv
    ? {
        ...previewEnv,
        suppressedNotes: suppressedNotes.length > 0 ? suppressedNotes : previewEnv.suppressedNotes
      }
    : {
        deviceFormFactor: isVmBoard
          ? 'vm'
          : telemetry.hasBattery || telemetry.batteryHealthPct !== null
          ? 'laptop'
          : telemetry.boardModel
          ? 'desktop'
          : 'unknown',
        hasBattery: Boolean(telemetry.hasBattery || telemetry.batteryHealthPct !== null),
        isDomainOrMdmManaged: Boolean(telemetry.isDomainJoined),
        domainOrTenantName: telemetry.domainName,
        thirdPartyAvNames: telemetry.thirdPartyAvNames || [],
        thirdPartyFwNames: telemetry.thirdPartyFwNames || [],
        virtualOrVpnAdapters: telemetry.virtualAdapters || [],
        transientPnpCount: suppressedNotes.filter((n) => n.category === 'transient_usb').length,
        disabledPnpCount: 0,
        suppressedNotes
      };

  return {
    id: `scan-${Date.now()}`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    scanDepth: depth,
    isLiveRuntime: isLive,
    isWinPE,
    isOfflineTarget,
    targetDrive,
    selectedDomains,
    telemetry,
    environmentContext,
    overallHealthScore,
    totalChecks,
    totalHealthy,
    issues: allIssues,
    bsodEvents: allBsodEvents,
    diagnosticEvents: allDiagnosticEvents,
    rootCauseClusters,
    domainSummaries,
    historicalExcludedCount: historicalExcludedCount > 0 ? historicalExcludedCount : undefined,
    baselineCutoffIso: baselineState.lastRemediationAt,
    durationMs
  };
};

export const runWindowsAutoScan = async (
  selectedDomains: ScanDomainId[],
  onProgress?: (progress: ScanProgressPayload) => void,
  shouldCancel?: () => boolean,
  resolvedPreviewKeys: Set<string> = new Set(),
  depth: ScanDepth = 'deep',
  onDomainComplete?: (domainResult: DomainScanResult, partialSummaries: DomainScanResult[]) => void,
  overrideTargetDrive?: string,
  skipHeavyChecks: boolean = false
): Promise<FullScanReport | null> => {
  const startedAt = Date.now();
  if (isLiveWindowsRuntime() && !useAppStore.getState().isBootstrapReady && !getCachedBootstrapData()) {
    try {
      const envData = await bootstrapSystemEnv();
      const store = useAppStore.getState();
      store.setIsWinPE(envData.isWinPE);
      store.setHasPowerShell(envData.hasPowerShell);
      if (envData.bootDrive || envData.targetDrive) {
        store.setBootDrive((envData.bootDrive || envData.targetDrive).replace(/:$/, '').toUpperCase() || 'C');
      }
      if (!overrideTargetDrive && envData.targetDrive) {
        store.setTargetDrive(envData.targetDrive.replace(/:$/, '').toUpperCase() || 'C');
      }
      if (envData.winDrives && envData.winDrives.length > 0) {
        store.setDetectedDrives(envData.winDrives);
      }
      store.setIsBootstrapReady(true);
    } catch {}
  }

  const ctx = getRuntimeScanContext(overrideTargetDrive);
  const isLive = ctx.isLive;

  const telemetry: SystemTelemetrySnapshot = isLive
    ? ctx.isOfflineTarget
      ? await fetchSystemTelemetryOfflineWinPE(ctx.targetDrive, ctx.isWinPE)
      : await fetchSystemTelemetryLive()
    : {
        osCaption: `Windows 11 Pro (Preview · ${ctx.targetDrive})`,
        osBuild: '22631',
        osDisplayVersion: '23H2',
        osUbr: '4460',
        cpuModel: '12th Gen Intel(R) Core(TM) i7-12700K',
        gpuSummary: 'NVIDIA GeForce RTX 4070',
        recentHotfixes: ['KB5046633 (2026-11-12)', 'KB5044285 (2026-10-08)'],
        shadowCopyCount: 2,
        uptimeHours: 14.2,
        ramTotalGb: 32.0,
        ramUsedPercent: 46,
        cFreeGb: 148.5,
        cTotalGb: 476.0,
        cFreePercent: 31,
        pendingReboot: false,
        boardModel: 'Preview Workstation Board',
        biosVersion: 'F24',
        biosDate: '2026-04',
        ramSummary: '2 DIMM · 5600MT/s',
        secureBoot: 'Enabled',
        tpmSummary: 'TPM Ready',
        bitLockerStatus: 'Off',
        vbsStatus: 'Running',
        reliabilityScore: 9.4,
        batteryHealthPct: null
      };

  const resultsByIndex: Array<DomainScanResult | undefined> = new Array(selectedDomains.length);
  const total = selectedDomains.length;
  let nextIndex = 0;
  let completedCount = 0;
  const concurrency = Math.max(1, Math.min(isLive ? 2 : 3, total));
  const activeDomainsSet = new Set<ScanDomainId>();
  const domainStates: Partial<Record<ScanDomainId, DomainProgressState>> = {};
  for (const dom of selectedDomains) {
    domainStates[dom] = 'pending';
  }

  const emitProgress = (fallbackDomain: ScanDomainId | null) => {
    const activeList = Array.from(activeDomainsSet);
    onProgress?.({
      percent: total > 0 ? Math.round((completedCount / total) * 100) : 100,
      currentDomain: activeList[0] || fallbackDomain,
      activeDomains: activeList,
      domainStates: { ...domainStates },
      completedCount,
      totalCount: total
    });
  };

  if (total > 0) {
    emitProgress(selectedDomains[0]);
  }

  const runWorker = async () => {
    while (true) {
      if (shouldCancel?.()) return;
      const idx = nextIndex++;
      if (idx >= total) return;
      const domain = selectedDomains[idx];
      activeDomainsSet.add(domain);
      domainStates[domain] = 'running';
      emitProgress(domain);

      const result = await scanWindowsDomain(domain, depth, resolvedPreviewKeys, ctx.targetDrive, skipHeavyChecks);
      activeDomainsSet.delete(domain);
      if (shouldCancel?.()) return;

      domainStates[domain] = 'done';
      resultsByIndex[idx] = result;
      completedCount += 1;
      const orderedSoFar = resultsByIndex.filter((r): r is DomainScanResult => Boolean(r));
      onDomainComplete?.(result, orderedSoFar);
      emitProgress(domain);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => runWorker()));

  if (shouldCancel?.()) {
    return null;
  }

  const domainSummaries = resultsByIndex.filter((r): r is DomainScanResult => Boolean(r));
  return buildFullScanReport(
    selectedDomains,
    domainSummaries,
    telemetry,
    depth,
    isLive,
    Date.now() - startedAt,
    ctx.isWinPE,
    ctx.targetDrive,
    ctx.isOfflineTarget
  );
};

export const formatDiagnosticReportMarkdown = (
  report: FullScanReport,
  isKo: boolean,
  comparisonDiff?: ScanComparisonDiff | null
): string => {
  const lines: string[] = [];
  lines.push(`# ${isKo ? 'AhBi_BaroFix Windows 자동 진단 리포트' : 'AhBi_BaroFix Windows Diagnostic Report'}`);
  lines.push(`- ${isKo ? '진단 시각' : 'Timestamp'}: ${report.timestamp}`);
  lines.push(
    `- ${isKo ? '스캔 모드' : 'Scan Depth'}: ${report.scanDepth.toUpperCase()} (${
      report.isWinPE
        ? `WinPE Offline ${report.targetDrive || 'C:'}`
        : report.isOfflineTarget
        ? `Multi-Boot Offline ${report.targetDrive || 'C:'}`
        : report.isLiveRuntime
        ? `LIVE ${report.targetDrive || 'C:'}`
        : `PREVIEW ${report.targetDrive || 'C:'}`
    })`
  );
  const buildLabel = `${report.telemetry.osBuild}${report.telemetry.osUbr ? `.${report.telemetry.osUbr}` : ''}`;
  const verSuffix = report.telemetry.osDisplayVersion ? ` ${report.telemetry.osDisplayVersion}` : '';
  lines.push(`- ${isKo ? '시스템 정보' : 'System'}: ${report.telemetry.osCaption}${verSuffix} (Build ${buildLabel})`);
  lines.push(`- ${isKo ? '가동 시간 / 메모리 / C: 여유' : 'Uptime / RAM / C: Free'}: ${report.telemetry.uptimeHours}h · ${report.telemetry.ramUsedPercent}% RAM · ${report.telemetry.cFreeGb}/${report.telemetry.cTotalGb} GB`);
  const hwDetails: string[] = [];
  if (report.telemetry.cpuModel) hwDetails.push(report.telemetry.cpuModel);
  if (report.telemetry.gpuSummary) hwDetails.push(report.telemetry.gpuSummary);
  if (report.telemetry.boardModel) hwDetails.push(report.telemetry.boardModel);
  if (report.telemetry.biosVersion) hwDetails.push(`BIOS ${report.telemetry.biosVersion}${report.telemetry.biosDate ? ` (${report.telemetry.biosDate})` : ''}`);
  if (report.telemetry.ramSummary) hwDetails.push(report.telemetry.ramSummary);
  if (report.telemetry.recentHotfixes && report.telemetry.recentHotfixes.length > 0) hwDetails.push(`KB ${report.telemetry.recentHotfixes[0]}`);
  if (report.telemetry.shadowCopyCount !== null && report.telemetry.shadowCopyCount !== undefined) hwDetails.push(`${isKo ? '복원 지점' : 'Restore Points'} ${report.telemetry.shadowCopyCount}`);
  if (report.telemetry.secureBoot && report.telemetry.secureBoot !== 'Unknown') hwDetails.push(`SecureBoot ${report.telemetry.secureBoot}`);
  if (report.telemetry.tpmSummary) hwDetails.push(report.telemetry.tpmSummary);
  if (report.telemetry.bitLockerStatus && report.telemetry.bitLockerStatus !== 'Unknown') hwDetails.push(`BitLocker ${report.telemetry.bitLockerStatus}`);
  if (report.telemetry.vbsStatus) hwDetails.push(`VBS ${report.telemetry.vbsStatus}`);
  if (report.telemetry.reliabilityScore !== null && report.telemetry.reliabilityScore !== undefined) hwDetails.push(`${isKo ? '안정성' : 'Reliability'} ${report.telemetry.reliabilityScore}/10`);
  if (report.telemetry.batteryHealthPct !== null && report.telemetry.batteryHealthPct !== undefined) hwDetails.push(`${isKo ? '배터리 수명' : 'Battery'} ${report.telemetry.batteryHealthPct}%`);
  if (hwDetails.length > 0) {
    lines.push(`- ${isKo ? '하드웨어 · 보안 자세' : 'Hardware & Security Posture'}: ${hwDetails.join(' · ')}`);
  }
  if (report.telemetry.pendingReboot) {
    lines.push(`- ${isKo ? '재부팅 대기' : 'Pending Reboot'}: YES`);
  }
  lines.push(`- ${isKo ? '종합 건강 점수' : 'Overall Health Score'}: ${report.overallHealthScore}/100 (${report.totalHealthy}/${report.totalChecks} ${isKo ? '정상' : 'healthy'})`);
  if (report.environmentContext && report.environmentContext.suppressedNotes.length > 0) {
    lines.push(
      `- ${isKo ? '환경 맞춤 오진 방지' : 'Environment Context Filters'}: ${report.environmentContext.suppressedNotes
        .map((n) => (isKo ? n.titleKo : n.titleEn))
        .join(' · ')}`
    );
  }
  if (comparisonDiff) {
    const scoreSign = comparisonDiff.scoreDelta >= 0 ? `+${comparisonDiff.scoreDelta}` : `${comparisonDiff.scoreDelta}`;
    lines.push(
      `- ${isKo ? '이전 스캔 대비 변화' : 'Comparison vs Baseline'} (${comparisonDiff.baselineTimestamp}): ${
        isKo
          ? `건강도 ${scoreSign}점 · 해소 ${comparisonDiff.resolvedIssues.length}건 · 신규 ${comparisonDiff.newIssueIds.length}건 · 지속/재발 ${comparisonDiff.recurringIssueIds.length}건`
          : `Score ${scoreSign} · ${comparisonDiff.resolvedIssues.length} resolved · ${comparisonDiff.newIssueIds.length} new · ${comparisonDiff.recurringIssueIds.length} recurring`
      }`
    );
  }
  lines.push('');

  if (report.rootCauseClusters.length > 0) {
    lines.push(`## ${isKo ? '1. 근본 원인 묶음 & 우선순위 복구 로드맵' : '1. Root-Cause Clusters & Repair Order'} (${report.rootCauseClusters.length})`);
    report.rootCauseClusters.forEach((cl, idx) => {
      lines.push(`### ${idx + 1}. [${cl.severity.toUpperCase()}] ${isKo ? cl.titleKo : cl.titleEn}`);
      lines.push(`- ${isKo ? '연관 분석' : 'Correlation'}: ${isKo ? cl.reasonKo : cl.reasonEn}`);
      cl.orderedFixSteps.forEach((step) => {
        lines.push(
          `  - ${step.order}. [Stage ${step.stage}] ${isKo ? step.labelKo : step.labelEn} (\`${step.fixKey}\`, ~${step.estimatedSec}s${
            step.needsReboot ? (isKo ? ', 재부팅 권장' : ', Reboot recommended') : ''
          })`
        );
      });
      lines.push('');
    });
  }

  lines.push(`## ${isKo ? '2. 추출된 이벤트 · 업데이트 · 앱 · 드라이버 오류 코드' : '2. Extracted Update, App & Driver Fault Events'} (${report.diagnosticEvents.length})`);
  if (report.diagnosticEvents.length === 0) {
    lines.push(isKo ? '- 추출된 업데이트/앱 충돌/드라이버 이벤트 오류가 없습니다.' : '- No extracted update, app crash, or driver fault events.');
  } else {
    report.diagnosticEvents.forEach((ev, idx) => {
      lines.push(`- ${idx + 1}. [${ev.kind.toUpperCase()}] **${ev.code}** · ${ev.source} (${ev.occurrenceCount}x · ${ev.timestamp})`);
      lines.push(`  - ${isKo ? ev.detailKo : ev.detailEn} (\`${ev.recommendedFixKey}\`)`);
    });
  }
  lines.push('');

  lines.push(`## ${isKo ? '3. 발견된 문제 목록' : '3. Detected Issues'} (${report.issues.length})`);
  if (report.issues.length === 0) {
    lines.push(isKo ? '- 발견된 오류가 없습니다.' : '- No issues detected.');
  } else {
    report.issues.forEach((issue, idx) => {
      lines.push(`### ${idx + 1}. [${issue.severity.toUpperCase()}] ${isKo ? issue.titleKo : issue.titleEn}`);
      lines.push(`- ${isKo ? '감지 근거' : 'Evidence'}: ${isKo ? issue.evidenceKo : issue.evidenceEn}`);
      lines.push(`- ${isKo ? '영향' : 'Impact'}: ${isKo ? issue.impactKo : issue.impactEn}`);
      lines.push(`- ${isKo ? '연결 해결 키' : 'Recommended Fix Key'}: \`${issue.recommendedFixKey}\``);
      lines.push('');
    });
  }

  lines.push(`## ${isKo ? '4. BSOD 블루스크린 스톱 코드 분석' : '4. BSOD BugCheck Stop Codes'} (${report.bsodEvents.length})`);
  if (report.bsodEvents.length === 0) {
    lines.push(isKo ? '- 최근 감지된 블루스크린(BugCheck) 스톱 코드가 없습니다.' : '- No BSOD BugCheck stop codes recorded.');
  } else {
    report.bsodEvents.forEach((ev, idx) => {
      lines.push(`- ${idx + 1}. **${ev.code} (${ev.symbol})** · ${ev.source} · ${ev.timestamp}`);
      lines.push(`  - ${isKo ? '원인' : 'Cause'}: ${isKo ? ev.causeKo : ev.causeEn}`);
      lines.push(`  - ${isKo ? '권장 조치' : 'Action'}: ${isKo ? ev.actionKo : ev.actionEn} (\`${ev.recommendedFixKey}\`)`);
      if (ev.parameters) lines.push(`  - ${isKo ? '인수(Params)' : 'Parameters'}: \`${ev.parameters}\``);
      if (ev.dumpFile) lines.push(`  - ${isKo ? '덤프 파일' : 'Dump File'}: \`${ev.dumpFile}\``);
    });
  }
  lines.push('');

  lines.push(`## ${isKo ? '5. 영역별 세부 점검 내역' : '5. Domain Probe Audit'}`);
  report.domainSummaries.forEach((dom) => {
    const meta = SCAN_DOMAINS_META.find((m) => m.id === dom.domain);
    lines.push(`### ${meta ? (isKo ? meta.titleKo : meta.titleEn) : dom.domain} (${dom.healthPercent}/100 · ${dom.healthyCount}/${dom.totalChecks})`);
    dom.checks.forEach((chk) => {
      lines.push(`- [${chk.status.toUpperCase()}] ${isKo ? chk.labelKo : chk.labelEn}: ${isKo ? chk.measuredKo : chk.measuredEn}`);
    });
    lines.push('');
  });

  return lines.join('\n');
};

const escapeHtml = (input: unknown): string =>
  String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const formatDiagnosticReportHtml = (
  report: FullScanReport,
  isKo: boolean,
  comparisonDiff?: ScanComparisonDiff | null,
  remediationSummary?: Array<{ title: string; fixKey: string; state: string }>
): string => {
  const modeLabel = report.isWinPE
    ? `WinPE Offline (${report.targetDrive || 'C:'})`
    : report.isOfflineTarget
    ? `Multi-Boot Offline (${report.targetDrive || 'C:'})`
    : report.isLiveRuntime
    ? `LIVE OS (${report.targetDrive || 'C:'})`
    : 'PREVIEW';
  const scoreColor =
    report.overallHealthScore >= 85
      ? '#059669'
      : report.overallHealthScore >= 60
      ? '#d97706'
      : '#e11d48';

  const clusterRows = report.rootCauseClusters
    .map(
      (cl, idx) => `
      <div class="card">
        <div class="card-head">
          <span class="tag tag-${escapeHtml(cl.severity)}">${escapeHtml(cl.severity.toUpperCase())}</span>
          <strong>${idx + 1}. ${escapeHtml(isKo ? cl.titleKo : cl.titleEn)}</strong>
        </div>
        <p class="muted">${escapeHtml(isKo ? cl.reasonKo : cl.reasonEn)}</p>
        <ul class="step-list">
          ${cl.orderedFixSteps
            .map(
              (s) =>
                `<li><strong>[${s.order}] Stage ${s.stage}</strong> · ${escapeHtml(
                  isKo ? s.labelKo : s.labelEn
                )} <code>${escapeHtml(s.fixKey)}</code> (~${s.estimatedSec}s${
                  s.needsReboot ? (isKo ? ', 재부팅 권장' : ', Reboot') : ''
                })</li>`
            )
            .join('')}
        </ul>
      </div>`
    )
    .join('');

  const issueRows =
    report.issues.length === 0
      ? `<tr><td colspan="5" class="muted">${escapeHtml(isKo ? '발견된 오류가 없습니다.' : 'No issues detected.')}</td></tr>`
      : report.issues
          .map(
            (i, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><span class="tag tag-${escapeHtml(i.severity)}">${escapeHtml(i.severity.toUpperCase())}</span></td>
            <td><strong>${escapeHtml(isKo ? i.titleKo : i.titleEn)}</strong><div class="sub">${escapeHtml(isKo ? i.impactKo : i.impactEn)}</div></td>
            <td>${escapeHtml(isKo ? i.evidenceKo : i.evidenceEn)}</td>
            <td><code>${escapeHtml(i.recommendedFixKey)}</code></td>
          </tr>`
          )
          .join('');

  const eventRows =
    report.diagnosticEvents.length === 0
      ? ''
      : `<h2>${escapeHtml(isKo ? '추출된 오류 코드 및 BSOD 기록' : 'Extracted Fault Codes & BSOD History')}</h2>
         <table><thead><tr><th>Kind</th><th>Code</th><th>Source</th><th>Count</th><th>Fix Key</th></tr></thead><tbody>
         ${report.diagnosticEvents
           .map(
             (ev) =>
               `<tr><td>${escapeHtml(ev.kind)}</td><td><code>${escapeHtml(ev.code)}</code></td><td>${escapeHtml(
                 ev.source
               )}</td><td>${ev.occurrenceCount}x</td><td><code>${escapeHtml(ev.recommendedFixKey)}</code></td></tr>`
           )
           .join('')}
         ${report.bsodEvents
           .map(
             (b) =>
               `<tr><td>BSOD</td><td><code>${escapeHtml(b.code)} (${escapeHtml(b.symbol)})</code></td><td>${escapeHtml(
                 b.source
               )}</td><td>1</td><td><code>${escapeHtml(b.recommendedFixKey)}</code></td></tr>`
           )
           .join('')}
         </tbody></table>`;

  const remediationHtml =
    remediationSummary && remediationSummary.length > 0
      ? `<h2>${escapeHtml(isKo ? '적용된 복구 실행 결과' : 'Applied Remediation Results')}</h2>
         <table><thead><tr><th>Task</th><th>Fix Key</th><th>Result</th></tr></thead><tbody>
         ${remediationSummary
           .map(
             (r) =>
               `<tr><td>${escapeHtml(r.title)}</td><td><code>${escapeHtml(r.fixKey)}</code></td><td><strong>${escapeHtml(
                 r.state.toUpperCase()
               )}</strong></td></tr>`
           )
           .join('')}
         </tbody></table>`
      : '';

  const domainHtml = report.domainSummaries
    .map((dom) => {
      const meta = SCAN_DOMAINS_META.find((m) => m.id === dom.domain);
      const title = meta ? (isKo ? meta.titleKo : meta.titleEn) : dom.domain;
      return `
        <div class="domain-block">
          <div class="domain-head">
            <span>${escapeHtml(title)}</span>
            <span>${dom.healthPercent}/100 · ${dom.healthyCount}/${dom.totalChecks}</span>
          </div>
          <table>
            <tbody>
              ${dom.checks
                .map(
                  (c) => `<tr>
                    <td style="width:90px"><span class="st-${escapeHtml(c.status)}">${escapeHtml(c.status.toUpperCase())}</span></td>
                    <td>${escapeHtml(isKo ? c.labelKo : c.labelEn)}</td>
                    <td class="mono">${escapeHtml(isKo ? c.measuredKo : c.measuredEn)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`;
    })
    .join('');

  return `<!doctype html>
<html lang="${isKo ? 'ko' : 'en'}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(isKo ? 'AhBi_BaroFix Windows 진단 리포트' : 'AhBi_BaroFix Diagnostic Report')}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 28px; line-height: 1.5; }
  .wrap { max-width: 1020px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 28px 32px; }
  header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 20px; }
  h2 { font-size: 15px; margin: 22px 0 10px; border-left: 3px solid #4f46e5; padding-left: 10px; }
  .score { font-size: 28px; font-weight: 800; color: ${scoreColor}; text-align: right; }
  .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
  .meta-box { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; font-size: 12px; }
  .meta-label { color: #64748b; font-size: 11px; margin-bottom: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 14px; }
  th, td { border: 1px solid #e2e8f0; padding: 7px 9px; text-align: left; vertical-align: top; }
  th { background: #f8fafc; color: #475569; font-weight: 700; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; background: #f1f5f9; padding: 1px 5px; border-radius: 4px; }
  .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; margin-bottom: 10px; background: #fcfcfd; }
  .card-head { display: flex; align-items: center; gap: 8px; font-size: 13px; }
  .muted { color: #475569; font-size: 12px; margin: 5px 0; }
  .sub { color: #64748b; font-size: 11px; margin-top: 3px; }
  .step-list { margin: 6px 0 0 18px; padding: 0; font-size: 12px; }
  .tag { display: inline-block; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; }
  .tag-critical { background: #ffe4e6; color: #be123c; }
  .tag-warning { background: #fef3c7; color: #b45309; }
  .tag-info { background: #e0f2fe; color: #0369a1; }
  .st-passed { color: #059669; font-weight: 700; }
  .st-warning { color: #d97706; font-weight: 700; }
  .st-failed { color: #dc2626; font-weight: 700; }
  .domain-block { margin-bottom: 12px; page-break-inside: avoid; }
  .domain-head { display: flex; justify-content: space-between; font-size: 12.5px; font-weight: 700; background: #f1f5f9; padding: 6px 10px; border: 1px solid #e2e8f0; border-bottom: none; border-radius: 6px 6px 0 0; }
  .mono { font-family: ui-monospace, monospace; font-size: 11px; }
  @media print {
    body { background: #fff; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .wrap { border: none; padding: 12px; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>${escapeHtml(isKo ? 'AhBi_BaroFix Windows 자동 정밀 진단 리포트' : 'AhBi_BaroFix Windows Diagnostic Inspection Report')}</h1>
      <div class="muted">${escapeHtml(report.timestamp)} · ${escapeHtml(report.scanDepth.toUpperCase())} · ${escapeHtml(modeLabel)} · ${report.durationMs} ms</div>
    </div>
    <div class="score">${report.overallHealthScore}/100<div class="sub">${report.totalHealthy}/${report.totalChecks} ${escapeHtml(isKo ? '항목 정상' : 'Passed')}</div></div>
  </header>

  <div class="meta-grid">
    <div class="meta-box"><div class="meta-label">OS</div><strong>${escapeHtml(report.telemetry.osCaption)}${report.telemetry.osDisplayVersion ? ` ${escapeHtml(report.telemetry.osDisplayVersion)}` : ''}</strong><div>Build ${escapeHtml(report.telemetry.osBuild)}${report.telemetry.osUbr ? `.${escapeHtml(report.telemetry.osUbr)}` : ''}</div></div>
    <div class="meta-box"><div class="meta-label">${escapeHtml(isKo ? '메모리 / 가동' : 'RAM / Uptime')}</div><strong>${report.telemetry.ramTotalGb} GB (${report.telemetry.ramUsedPercent}%)</strong><div>${report.telemetry.uptimeHours}h${report.telemetry.ramSummary ? ` · ${escapeHtml(report.telemetry.ramSummary)}` : ''}</div></div>
    <div class="meta-box"><div class="meta-label">${escapeHtml(isKo ? '시스템 볼륨 여유' : 'OS Volume Free')}</div><strong>${report.telemetry.cFreeGb} / ${report.telemetry.cTotalGb} GB</strong><div>${report.telemetry.cFreePercent}% free</div></div>
    <div class="meta-box"><div class="meta-label">${escapeHtml(isKo ? '감지 문제 / 재부팅' : 'Issues / Reboot')}</div><strong>${report.issues.length} ${escapeHtml(isKo ? '건' : 'issues')}</strong><div>${report.telemetry.pendingReboot ? (isKo ? '재부팅 대기 중' : 'Pending Reboot') : (isKo ? '대기 없음' : 'Clear')}</div></div>
  </div>
  ${
    report.telemetry.cpuModel || report.telemetry.gpuSummary || report.telemetry.boardModel || report.telemetry.secureBoot || report.telemetry.tpmSummary || report.telemetry.bitLockerStatus
      ? `<div class="muted" style="margin-bottom:14px;"><strong>${escapeHtml(isKo ? '하드웨어 · 보안:' : 'Hardware & Security:')}</strong> ${escapeHtml(
          [
            report.telemetry.cpuModel,
            report.telemetry.gpuSummary,
            report.telemetry.boardModel,
            report.telemetry.biosVersion ? `BIOS ${report.telemetry.biosVersion}${report.telemetry.biosDate ? ` (${report.telemetry.biosDate})` : ''}` : '',
            report.telemetry.recentHotfixes && report.telemetry.recentHotfixes.length > 0 ? `KB ${report.telemetry.recentHotfixes[0]}` : '',
            report.telemetry.shadowCopyCount !== null && report.telemetry.shadowCopyCount !== undefined ? `${isKo ? '복원 지점' : 'Restore Points'} ${report.telemetry.shadowCopyCount}` : '',
            report.telemetry.secureBoot && report.telemetry.secureBoot !== 'Unknown' ? `SecureBoot ${report.telemetry.secureBoot}` : '',
            report.telemetry.tpmSummary,
            report.telemetry.bitLockerStatus && report.telemetry.bitLockerStatus !== 'Unknown' ? `BitLocker ${report.telemetry.bitLockerStatus}` : '',
            report.telemetry.vbsStatus ? `VBS ${report.telemetry.vbsStatus}` : '',
            report.telemetry.reliabilityScore !== null && report.telemetry.reliabilityScore !== undefined ? `${isKo ? '안정성' : 'Reliability'} ${report.telemetry.reliabilityScore}/10` : '',
            report.telemetry.batteryHealthPct !== null && report.telemetry.batteryHealthPct !== undefined ? `${isKo ? '배터리' : 'Battery'} ${report.telemetry.batteryHealthPct}%` : ''
          ]
            .filter(Boolean)
            .join(' · ')
        )}</div>`
      : ''
  }

  ${
    report.environmentContext && report.environmentContext.suppressedNotes.length > 0
      ? `<div class="card"><strong>${escapeHtml(
          isKo ? 'PC 환경 맞춤 진단 필터 (오진 방지)' : 'Environment-Aware Diagnostic Filters'
        )}</strong><ul class="step-list">${report.environmentContext.suppressedNotes
          .map(
            (n) =>
              `<li><strong>${escapeHtml(isKo ? n.titleKo : n.titleEn)}</strong> — ${escapeHtml(
                isKo ? n.detailKo : n.detailEn
              )}</li>`
          )
          .join('')}</ul></div>`
      : ''
  }

  ${
    comparisonDiff
      ? `<div class="card"><strong>${escapeHtml(
          isKo ? `이전 스캔(${comparisonDiff.baselineTimestamp}) 대비 변화` : `Delta vs Baseline (${comparisonDiff.baselineTimestamp})`
        )}</strong>: ${comparisonDiff.scoreDelta >= 0 ? `+${comparisonDiff.scoreDelta}` : comparisonDiff.scoreDelta} pts · ${
          isKo
            ? `해소 ${comparisonDiff.resolvedIssues.length}건 · 신규 ${comparisonDiff.newIssueIds.length}건 · 지속/재발 ${comparisonDiff.recurringIssueIds.length}건`
            : `${comparisonDiff.resolvedIssues.length} resolved · ${comparisonDiff.newIssueIds.length} new · ${comparisonDiff.recurringIssueIds.length} recurring`
        }</div>`
      : ''
  }

  ${report.rootCauseClusters.length > 0 ? `<h2>${escapeHtml(isKo ? '근본 원인 묶음 & 우선순위 복구 순서' : 'Root-Cause Clusters & Repair Order')}</h2>${clusterRows}` : ''}

  <h2>${escapeHtml(isKo ? '발견된 문제 상세' : 'Detected Issues')} (${report.issues.length})</h2>
  <table><thead><tr><th>#</th><th>Severity</th><th>${escapeHtml(isKo ? '문제 및 영향' : 'Issue & Impact')}</th><th>${escapeHtml(isKo ? '근거' : 'Evidence')}</th><th>Fix Key</th></tr></thead><tbody>${issueRows}</tbody></table>

  ${eventRows}
  ${remediationHtml}

  <h2>${escapeHtml(isKo ? '영역별 세부 프로브 결과' : 'Domain Probe Audit')}</h2>
  ${domainHtml}
</div>
</body>
</html>`;
};

export const formatDiagnosticReportJson = (
  report: FullScanReport,
  comparisonDiff?: ScanComparisonDiff | null
): string => {
  return JSON.stringify(
    comparisonDiff ? { ...report, comparisonDiff } : report,
    null,
    2
  );
};
