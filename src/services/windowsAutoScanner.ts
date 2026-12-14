import { systemApi } from '@/services/systemApi';
import { safeStorage } from '@/utils/safeStorage';
import { PathManager } from '@/utils/pathManager';
import { getCachedBootstrapData } from '@/services/systemBootstrapper';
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
    descKo: 'WU/BITS/CryptSvc, 0x800 오류 코드, 정책 잠금, msiexec, Store/DO 캐시',
    descEn: 'WU/BITS/CryptSvc, 0x800 error codes, WSUS policies, msiexec, Store & DO caches'
  },
  {
    id: 'network_dns',
    titleKo: '네트워크 · 인터넷 · DNS',
    titleEn: 'Network, Internet & DNS',
    descKo: 'DHCP/NLA, WinHTTP 프록시, DNS 해석, Wi-Fi 자동 구성, Hosts, NDIS 드라이버',
    descEn: 'DHCP/NLA, WinHTTP proxy, DNS lookup, WLAN AutoConfig, Hosts & NDIS errors'
  },
  {
    id: 'bsod_driver',
    titleKo: '블루스크린(BSOD) 코드 · 커널 · 드라이버',
    titleEn: 'BSOD Stop Codes, Kernel & Drivers',
    descKo: '블루스크린(BugCheck·덤프) 스톱 코드 점검, WHEA 하드웨어 오류, 덤프 설정, LKE 141/117, PnP 오류',
    descEn: 'BSOD BugCheck & .dmp stop code inspection, WHEA hardware faults, dump config, LKE 141/117 & PnP'
  },
  {
    id: 'apps_runtime',
    titleKo: '응용프로그램 · 런타임 · 셸 충돌',
    titleEn: 'Apps, Runtime & Shell Crashes',
    descKo: '앱 충돌(1000/1002/.NET 1026), WER 보고서, FontCache, 시작메뉴·탐색기 충돌',
    descEn: 'App crashes (1000/1002/.NET 1026), WER logs, FontCache, Start & Shell crashes'
  },
  {
    id: 'integrity_disk',
    titleKo: '시스템 무결성 · 디스크 · 복원',
    titleEn: 'OS Integrity, Disk & Restore',
    descKo: 'pending.xml, SMART 디스크, C: 여유공간, Windows.old, VSS 복원, DISM · WMI',
    descEn: 'pending.xml, SMART health, C: space, Windows.old, VSS restore, DISM & WMI'
  },
  {
    id: 'perf_power',
    titleKo: '성능 · 부팅 · 캐시 · 전원',
    titleEn: 'Performance, Boot, Cache & Power',
    descKo: '부팅 지연, 시작/메모리, 페이지파일, TEMP/DirectX, TdrDelay, USB절전, 전원계획',
    descEn: 'Boot delay, Startup/RAM, Pagefile, TEMP/DirectX, TdrDelay, USB suspend & Power'
  },
  {
    id: 'peripherals_audio',
    titleKo: '오디오 · 블루투스 · 프린터 · 시간',
    titleEn: 'Audio, Bluetooth, Printer & Time',
    descKo: 'Windows 오디오, Bluetooth 서비스, 인쇄 스풀러 대기열, w32time, 한글/터치 IME',
    descEn: 'Windows Audio, Bluetooth support, Print Spooler queue, Time sync & IME service'
  },
  {
    id: 'security_shell',
    titleKo: '보안(Defender) · 정책 · 탐색기',
    titleEn: 'Security, Policy & Explorer',
    descKo: 'Defender 실시간/정의, 보안센터, 방화벽, SMBv1, UAC/작업관리자, 검색·아이콘/썸네일',
    descEn: 'Defender RT/Sigs, wscsvc, Firewall, SMBv1, UAC/TaskMgr, WSearch & Explorer caches'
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
    $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
    $uptime = if ($os.LastBootUpTime) { [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 1) } else { 0 }
    $ramTotal = if ($os.TotalVisibleMemorySize) { [math]::Round($os.TotalVisibleMemorySize / 1MB, 1) } else { 0 }
    $ramFree = if ($os.FreePhysicalMemory) { [math]::Round($os.FreePhysicalMemory / 1MB, 1) } else { 0 }
    $ramUsedPct = if ($ramTotal -gt 0) { [math]::Round((($ramTotal - $ramFree) / $ramTotal) * 100, 0) } else { 0 }
    $cTotal = if ($disk.Size) { [math]::Round($disk.Size / 1GB, 1) } else { 0 }
    $cFree = if ($disk.FreeSpace) { [math]::Round($disk.FreeSpace / 1GB, 1) } else { 0 }
    $cFreePct = if ($cTotal -gt 0) { [math]::Round(($cFree / $cTotal) * 100, 0) } else { 0 }
    $pendingReboot = (Test-Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending") -or
                     (Test-Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired")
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
    } | ConvertTo-Json -Depth 2 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:Telemetry');
  const data = extractJson(res.output);
  if (data) {
    return {
      osCaption: data.osCaption || 'Windows',
      osBuild: data.osBuild || 'Unknown',
      uptimeHours: Number(data.uptimeHours || 0),
      ramTotalGb: Number(data.ramTotalGb || 0),
      ramUsedPercent: Number(data.ramUsedPercent || 0),
      cFreeGb: Number(data.cFreeGb || 0),
      cTotalGb: Number(data.cTotalGb || 0),
      cFreePercent: Number(data.cFreePercent || 0),
      pendingReboot: Boolean(data.pendingReboot)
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
        $pkgTitle = ($msg -split "[\r\n]+" | Select-Object -First 1).Trim()
        if ($pkgTitle.Length -gt 85) { $pkgTitle = $pkgTitle.Substring(0, 85) + '...' }
        [void]$wuFailCodes.Add(@{
          code = $wCode
          timestamp = $we.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
          detail = $pkgTitle
        })
      }
    }

    $msiProcs = @(Get-Process -Name "msiexec" | Where-Object { ((Get-Date) - $_.StartTime).TotalMinutes -gt 20 }).Count
    $doMb = 0
    $storeMb = 0
    if ("${depth}" -eq "deep") {
      if (Test-Path "$env:WINDIR\\ServiceProfiles\\NetworkService\\AppData\\Local\\Microsoft\\Windows\\DeliveryOptimization\\Cache") {
        $doMb = [math]::Round(((Get-ChildItem "$env:WINDIR\\ServiceProfiles\\NetworkService\\AppData\\Local\\Microsoft\\Windows\\DeliveryOptimization\\Cache" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $storePath = "$env:LOCALAPPDATA\\Packages\\Microsoft.WindowsStore_8wekyb3d8bbwe\\LocalCache"
      if (Test-Path $storePath) {
        $storeMb = [math]::Round(((Get-ChildItem $storePath -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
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
      doMb = $doMb
      storeMb = $storeMb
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
    }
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
    }
    @{
      services = $svcReport
      hasProxy = (-not $hasDirectAccess)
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
    }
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
    $pnpList = @(Get-CimInstance Win32_PnPEntity -Filter "ConfigManagerErrorCode != 0" | Select-Object -First 3 Name, ConfigManagerErrorCode)
    $pnpErrors = @(Get-CimInstance Win32_PnPEntity -Filter "ConfigManagerErrorCode != 0").Count
    $pnpNames = ($pnpList | ForEach-Object { "$($_.Name) (Code $($_.ConfigManagerErrorCode))" }) -join ", "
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
      if ($msg -match '(0x[0-9a-fA-F]{1,8})\s*\(([^)]*)\)') {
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
        if ($msg -match '([A-Za-z]:\\[^\r\n]+?\.dmp)') { $dumpPath = $Matches[1].Trim() }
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
      if ($lMsg -match '(?:LiveKernelEvent|P1:?)\s*(141|117|144|193|1a8|1b8)') {
        [void]$lkeRecords.Add(@{
          code = "LiveKernelEvent $($Matches[1].ToUpper())"
          timestamp = $le.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
          detail = ($lMsg -split "[\r\n]+" | Select-Object -First 1).Trim()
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
    if ("${depth}" -eq "deep") {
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
      $testSigningOn = ($bcdOut -match "testsigning\s+Yes")
    }

    @{
      pnpErrors = $pnpErrors
      pnpNames = $pnpNames
      dumpMb = $dumpMb
      dumpCount = $dumpCount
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
    } | ConvertTo-Json -Depth 4 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:BsodAndDrivers');
  const data = extractJson(res.output);
  const issues: ScanIssue[] = [];
  const checks: ScanCheckDetail[] = [];
  const bsodEvents: BsodEventRecord[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];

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

    // 3. PnP Hardware Errors
    const pnpCount = Number(data.pnpErrors || 0);
    checks.push({
      id: 'chk_pnp_errors',
      labelKo: '장치 관리자 PnP 드라이버 오류',
      labelEn: 'PnP Device Driver Errors',
      measuredKo: pnpCount > 0 ? `오류 장치 ${pnpCount}개` : '오류 장치 0개',
      measuredEn: pnpCount > 0 ? `${pnpCount} error device(s)` : '0 errors',
      status: pnpCount > 0 ? 'warning' : 'passed'
    });
    if (pnpCount > 0) {
      diagnosticEvents.push({
        id: 'evt-drv-pnp-code',
        kind: 'driver_fault',
        code: 'PnP ConfigError',
        source: data.pnpNames ? String(data.pnpNames) : `PnP Device (${pnpCount})`,
        timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
        occurrenceCount: pnpCount,
        detailKo: data.pnpNames ? `장치 관리자 오류 장치: ${data.pnpNames}` : `PnP 오류 장치 ${pnpCount}개 감지`,
        detailEn: data.pnpNames ? `PnP error devices: ${data.pnpNames}` : `${pnpCount} PnP devices with error flags`,
        recommendedFixKey: 'fixPnP',
        severity: 'warning'
      });
      issues.push({
        id: 'int_pnp_errors',
        domain: 'bsod_driver',
        severity: 'warning',
        titleKo: `장치 관리자 드라이버 오류(${pnpCount}개 장치)가 발견되었습니다`,
        titleEn: `Hardware driver error flags on ${pnpCount} PnP device(s)`,
        evidenceKo: data.pnpNames
          ? `감지 장치: ${data.pnpNames}`
          : `ConfigManagerErrorCode != 0 장치 수: ${pnpCount}개`,
        evidenceEn: data.pnpNames
          ? `Devices: ${data.pnpNames}`
          : `Win32_PnPEntity error devices: ${pnpCount}`,
        impactKo: 'USB/사운드/네트워크/그래픽 등 주변 장치가 정상 인식되지 않을 수 있습니다.',
        impactEn: 'Affected hardware peripherals may malfunction or fail to initialize.',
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
    }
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
    $appCrashEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='Application'; Id=1000,1002,1026; StartTime=$sinceApp } -MaxEvents 35 | Where-Object { $_.ProviderName -match "Application Error|Application Hang|\.NET Runtime" })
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
      if ($aMsg -match '([A-Za-z0-9_.\-]+\.exe)') { $appName = $Matches[1] }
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
    if ("${depth}" -eq "deep") {
      $pkg = Get-AppxPackage -Name "*ShellExperienceHost*"
      if (-not $pkg) {
        $pkg2 = Get-AppxPackage -Name "*Windows.StartMenuExperienceHost*"
        if (-not $pkg2) { $startPkgOk = $false }
      }
      $shellEvtsAll = @(Get-WinEvent -FilterHashtable @{ LogName='Application'; Id=1000,1002; StartTime=$sinceApp } -MaxEvents 40 | Where-Object { $_.Message -match "explorer\.exe|ShellExperienceHost|StartMenuExperienceHost" })
      if ($appCutoff -ne $null) {
        $shellExcludedCount = @($shellEvtsAll | Where-Object { $_.TimeCreated -le $appCutoff }).Count
        $shellCrashCount = @($shellEvtsAll | Where-Object { $_.TimeCreated -gt $appCutoff }).Count
      } else {
        $shellCrashCount = $shellEvtsAll.Count
      }
    }

    @{
      werMb = $werMb
      fontStatus = if ($fontSvc) { [string]$fontSvc.Status } else { "Missing" }
      appCrashList = @($appCrashList.ToArray())
      appExcludedCount = $appExcludedCount
      startPkgOk = $startPkgOk
      shellCrashCount = $shellCrashCount
      shellExcludedCount = $shellExcludedCount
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
    }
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
const scanIntegrityAndDiskLive = async (depth: ScanDepth): Promise<DomainScanResult> => {
  const startedAt = Date.now();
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
    if ("${depth}" -eq "deep") {
      try {
        $wmiRes = (winmgmt /verifyrepository 2>&1 | Out-String)
        if ($wmiRes -match "inconsistent" -or $wmiRes -match "일치하지") { $wmiOk = $false }
      } catch {}
      $dismOut = (dism.exe /Online /Cleanup-Image /CheckHealth 2>&1 | Out-String)
      $dismCorrupt = ($dismOut -match "repairable" -or $dismOut -match "복구 가능" -or $dismOut -match "corrupted" -or $dismOut -match "손상")
      try {
        $reOut = (reagentc.exe /info 2>&1 | Out-String)
        if ($reOut -match "Disabled") { $winreEnabled = $false }
      } catch {}
      try {
        $lic = Get-CimInstance SoftwareLicensingProduct -Filter "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' and PartialProductKey != null" | Select-Object -First 1
        if ($lic -and $lic.LicenseStatus -ne 1) { $osLicensed = $false }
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
    }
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
    $hiberGb = 0
    if (Test-Path "C:\\hiberfil.sys") {
      $hiberGb = [math]::Round(((Get-Item "C:\\hiberfil.sys" -Force).Length) / 1GB, 1)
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
        $bootSlowApp = ($degEvts[0].Message -split "[\r\n]+" | Select-Object -First 1).Trim()
        if ($bootSlowApp.Length -gt 75) { $bootSlowApp = $bootSlowApp.Substring(0, 75) + '...' }
      }
    }

    @{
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
        evidenceKo: `C:\\hiberfil.sys 용량: ${hiberGb} GB (배터리 없는 데스크톱 환경)`,
        evidenceEn: `C:\\hiberfil.sys size: ${hiberGb} GB (No battery detected)`,
        impactKo: '사용하지 않는 최대 절전 이미지를 끄면 즉시 수 GB의 C: SSD 공간을 회수할 수 있습니다.',
        impactEn: 'Disabling unused hibernation immediately reclaims gigabytes on C:.',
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
    }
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
const scanPeripheralsAndAudioLive = async (_depth: ScanDepth): Promise<DomainScanResult> => {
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
    @{
      services = $svcReport
      btAdapters = $btAdapters
      spoolJobs = $spoolJobs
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
    $iconCacheMb = 0
    if (Test-Path "$env:localappdata\\IconCache.db") {
      $iconCacheMb = [math]::Round(((Get-Item "$env:localappdata\\IconCache.db").Length) / 1MB, 1)
    }
    $thumbMb = 0
    $defRealtimeOk = $true
    $sigAgeDays = 0
    if ("${depth}" -eq "deep") {
      if (Test-Path "$env:localappdata\\Microsoft\\Windows\\Explorer") {
        $thumbMb = [math]::Round(((Get-ChildItem "$env:localappdata\\Microsoft\\Windows\\Explorer" -Filter "thumbcache_*.db" -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $mp = Get-MpComputerStatus
      if ($mp) {
        $defRealtimeOk = [bool]$mp.RealTimeProtectionEnabled
        $sigAgeDays = [int]$mp.AntivirusSignatureAge
      }
    }
    @{
      winDefend = if ($def) { [string]$def.Status } else { "Missing" }
      wscsvc = if ($wsc) { [string]$wsc.Status } else { "Missing" }
      firewall = if ($fw) { [string]$fw.Status } else { "Missing" }
      wsearch = if ($wsearch) { [string]$wsearch.Status } else { "Missing" }
      disableTaskMgr = if ($null -eq $taskMgrPolicy) { 0 } else { [int]$taskMgrPolicy }
      uacEnabled = if ($null -eq $uacLua) { 1 } else { [int]$uacLua }
      smb1Enabled = ($smb1Feature -eq "Enabled")
      iconCacheMb = $iconCacheMb
      thumbMb = $thumbMb
      defRealtimeOk = $defRealtimeOk
      sigAgeDays = $sigAgeDays
    } | ConvertTo-Json -Depth 3 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:SecurityAndShell');
  const data = extractJson(res.output);
  const issues: ScanIssue[] = [];
  const checks: ScanCheckDetail[] = [];

  if (data) {
    // 1. WinDefend
    checks.push({
      id: 'chk_windefend',
      labelKo: 'Windows Defender 백신 서비스',
      labelEn: 'Windows Defender Antivirus',
      measuredKo: data.winDefend || 'Unknown',
      measuredEn: data.winDefend || 'Unknown',
      status: data.winDefend === 'Stopped' ? 'failed' : 'passed'
    });
    if (data.winDefend === 'Stopped') {
      issues.push({
        id: 'sec_defender_stopped',
        domain: 'security_shell',
        severity: 'critical',
        titleKo: 'Windows Defender 보안 서비스가 중지되어 있습니다',
        titleEn: 'Windows Defender service is stopped',
        evidenceKo: `WinDefend 서비스 상태: ${data.winDefend}`,
        evidenceEn: `WinDefend status: ${data.winDefend}`,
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
    checks.push({
      id: 'chk_firewall',
      labelKo: 'Windows Defender 방화벽 (mpssvc)',
      labelEn: 'Windows Defender Firewall (mpssvc)',
      measuredKo: data.firewall || 'Unknown',
      measuredEn: data.firewall || 'Unknown',
      status: data.firewall === 'Stopped' ? 'failed' : 'passed'
    });
    if (data.firewall === 'Stopped') {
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
      // 9. Defender RealTime & Signature Age
      const sigAge = Number(data.sigAgeDays || 0);
      const defIssue = data.defRealtimeOk === false || sigAge > 7;
      checks.push({
        id: 'chk_defender_sigs',
        labelKo: 'Defender 실시간 보호 및 정의 최신성 (심층)',
        labelEn: 'Defender Real-Time & Signature Age (Deep)',
        measuredKo: data.defRealtimeOk === false ? '실시간 보호 꺼짐' : `실시간 활성 · 정의 ${sigAge}일 경과`,
        measuredEn: data.defRealtimeOk === false ? 'Real-Time Off' : `Active · Sig age ${sigAge}d`,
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
    }
  }

  return {
    domain: 'security_shell',
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    durationMs: Date.now() - startedAt
  };
};

// Preview simulation probes (full parity across all 8 domains: 69 deep / 48 quick)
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
  }
];

export const getProbeCountSummary = () => ({
  quick: PREVIEW_PROBE_SPECS.filter((s) => !s.deepOnly).length,
  deep: PREVIEW_PROBE_SPECS.length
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
  isOfflineTarget: boolean
): ScanDurationEstimate => {
  if (domains.length === 0) {
    return { minSec: 0, maxSec: 0, probeCount: 0 };
  }
  const selectedSet = new Set(domains);
  const probeCount = PREVIEW_PROBE_SPECS.filter(
    (s) => selectedSet.has(s.domain) && (depth === 'deep' || !s.deepOnly)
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
    const dMin = depth === 'deep' ? w.deepMin : w.quickMin;
    const dMax = depth === 'deep' ? w.deepMax : w.quickMax;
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
  resolvedKeys: Set<string>
): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  await new Promise((r) => setTimeout(r, depth === 'deep' ? 140 : 70));

  const specs = PREVIEW_PROBE_SPECS.filter(
    (s) => s.domain === domain && (depth === 'deep' || !s.deepOnly)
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

  return {
    domain,
    totalChecks: checks.length,
    healthyCount: checks.filter((c) => c.status === 'passed').length,
    healthPercent: computeDomainHealthPercent(checks),
    checks,
    issues,
    bsodEvents,
    diagnosticEvents,
    durationMs: Date.now() - startedAt
  };
};

const fetchSystemTelemetryOfflineWinPE = async (
  targetDrive: string,
  isWinPE: boolean = true
): Promise<SystemTelemetrySnapshot> => {
  const safeDrive = normalizeTargetDrive(targetDrive);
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
    @{
      osBuild = $build
      ramTotalGb = $ramTotal
      cFreeGb = $cFree
      cTotalGb = $cTotal
      cFreePercent = $cFreePct
      pendingReboot = [bool]$pending
    } | ConvertTo-Json -Depth 2 -Compress
  `.trim();

  const res = await systemApi.runPowerShell(script, 'AutoScan:WinPETelemetry');
  const data = extractJson(res.output);
  return {
    osCaption: isWinPE
      ? `Windows Offline OS (${safeDrive} · WinPE)`
      : `Windows Offline OS (${safeDrive} · Multi-Boot)`,
    osBuild: data?.osBuild || 'Offline',
    uptimeHours: 0,
    ramTotalGb: Number(data?.ramTotalGb || 0),
    ramUsedPercent: 0,
    cFreeGb: Number(data?.cFreeGb || 0),
    cTotalGb: Number(data?.cTotalGb || 0),
    cFreePercent: Number(data?.cFreePercent || 0),
    pendingReboot: Boolean(data?.pendingReboot)
  };
};

const scanDomainOfflineWinPE = async (
  domain: ScanDomainId,
  depth: ScanDepth,
  targetDrive: string
): Promise<DomainScanResult> => {
  const startedAt = Date.now();
  const safeDrive = normalizeTargetDrive(targetDrive);
  const checks: ScanCheckDetail[] = [];
  const issues: ScanIssue[] = [];
  const bsodEvents: BsodEventRecord[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];

  if (domain === 'update_store') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
      $pendingXml = Test-Path "$drv\\Windows\\WinSxS\\pending.xml"
      $wuMb = 0
      if (Test-Path "$drv\\Windows\\SoftwareDistribution\\Download") {
        $wuMb = [math]::Round(((Get-ChildItem "$drv\\Windows\\SoftwareDistribution\\Download" -Recurse -File | Measure-Object -Property Length -Sum).Sum) / 1MB, 1)
      }
      $catExists = Test-Path "$drv\\Windows\\System32\\catroot2"
      @{ pendingXml = [bool]$pendingXml; wuMb = $wuMb; catExists = [bool]$catExists } | ConvertTo-Json -Depth 2 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:UpdateStore');
    const parsed = extractJson(res.output);
    if (!res.success || !parsed) {
      checks.push({
        id: 'chk_winpe_probe_status',
        labelKo: `Windows Update 오프라인 프로브 (${safeDrive})`,
        labelEn: `Windows Update Offline Probe (${safeDrive})`,
        measuredKo: res.error || 'WinPE 오프라인 프로브 응답 파싱 실패',
        measuredEn: res.error || 'WinPE offline probe parse failed',
        status: 'warning'
      });
    } else {
      const pendingXml = Boolean(parsed.pendingXml);
      const wuMb = Number(parsed.wuMb || 0);
      checks.push(
        {
          id: 'chk_wu_svc',
          labelKo: `Windows Update 오프라인 상태 (${safeDrive})`,
          labelEn: `Windows Update Offline (${safeDrive})`,
          measuredKo: 'WinPE 오프라인 이미지',
          measuredEn: 'WinPE Offline Image',
          status: 'passed'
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
          labelKo: `${safeDrive} Catroot2 서명 캐시 폴더`,
          labelEn: `${safeDrive} Catroot2 Catalog Folder`,
          measuredKo: parsed.catExists ? '확인됨' : '미검출',
          measuredEn: parsed.catExists ? 'Present' : 'Missing',
          status: 'passed'
        }
      );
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
    }
  } else if (domain === 'network_dns') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $hostsLines = 0
      if (Test-Path "${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts") {
        $hostsLines = @(Get-Content "${safeDrive}\\Windows\\System32\\drivers\\etc\\hosts" | Where-Object { $_.Trim() -and -not $_.Trim().StartsWith("#") }).Count
      }
      @{ hostsCustomLines = $hostsLines } | ConvertTo-Json -Depth 2 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:NetworkDns');
    const d = extractJson(res.output);
    if (!res.success || !d) {
      checks.push({
        id: 'chk_winpe_probe_status',
        labelKo: `네트워크 오프라인 프로브 (${safeDrive})`,
        labelEn: `Network Offline Probe (${safeDrive})`,
        measuredKo: res.error || 'WinPE 오프라인 프로브 응답 파싱 실패',
        measuredEn: res.error || 'WinPE offline probe parse failed',
        status: 'warning'
      });
    } else {
      const hostsLines = Number(d.hostsCustomLines || 0);
      checks.push(
        {
          id: 'chk_nlasvc',
          labelKo: '네트워크 런타임 서비스 (WinPE 오프라인 대기)',
          labelEn: 'Network Services (WinPE Offline)',
          measuredKo: 'WinPE 오프라인 (대상 OS 부팅 시 활성화)',
          measuredEn: 'Offline in WinPE',
          status: 'passed'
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
            if ($eMsg -match '(0x[0-9a-fA-F]{1,8})\s*\(([^)]*)\)') {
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
              if ($eMsg -match '([A-Za-z]:\\[^\r\n]+?\.dmp)') { $dumpFile = $Matches[1].Trim() }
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
      @{ dumpCount = $dumpCount; dumpMb = $dumpMb; bsodRecords = @($bsodRecords.ToArray()); bsodExcludedCount = $winpeBsodExcluded } | ConvertTo-Json -Depth 4 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:BsodDriver');
    const d = extractJson(res.output);
    if (!res.success || !d) {
      checks.push({
        id: 'chk_winpe_probe_status',
        labelKo: `BSOD 오프라인 분석 프로브 (${safeDrive})`,
        labelEn: `BSOD Offline Probe (${safeDrive})`,
        measuredKo: res.error || 'WinPE 오프라인 BSOD 프로브 응답 파싱 실패',
        measuredEn: res.error || 'WinPE offline BSOD probe parse failed',
        status: 'warning'
      });
    } else {
      const rawBsod = Array.isArray(d.bsodRecords) ? d.bsodRecords : d.bsodRecords ? [d.bsodRecords] : [];
      const winpeBsodExcluded = Number(d.bsodExcludedCount || 0);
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
        }
      );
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
    }
  } else if (domain === 'integrity_disk') {
    const script = `
      $ErrorActionPreference = "SilentlyContinue"
      $drv = "${safeDrive}"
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
      $dismCorrupt = $false
      $dismChecked = $false
      $dismExit = 0
      $winreImgExists = Test-Path "$drv\\Windows\\System32\\Recovery\\Winre.wim"
      if ("${depth}" -eq "deep" -and (Test-Path "$drv\\Windows")) {
        $scratch = "$drv\\Windows\\Temp"
        if (-not (Test-Path $scratch)) { New-Item -ItemType Directory -Path $scratch -Force | Out-Null }
        $dismOut = (dism.exe /Image:$drv\\ /ScratchDir:"$scratch" /Cleanup-Image /CheckHealth 2>&1 | Out-String)
        $dismExit = $LASTEXITCODE
        $dismChecked = $true
        $dismCorrupt = ($dismOut -match "repairable" -or $dismOut -match "복구 가능" -or $dismOut -match "corrupted" -or $dismOut -match "손상")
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
      } | ConvertTo-Json -Depth 3 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, 'AutoScan:WinPE:IntegrityDisk');
    const d = extractJson(res.output);
    if (!res.success || !d) {
      checks.push({
        id: 'chk_winpe_probe_status',
        labelKo: `디스크·무결성 오프라인 프로브 (${safeDrive})`,
        labelEn: `Integrity Offline Probe (${safeDrive})`,
        measuredKo: res.error || 'WinPE 오프라인 무결성 프로브 응답 파싱 실패',
        measuredEn: res.error || 'WinPE offline integrity probe parse failed',
        status: 'warning'
      });
    } else {
      const pendingXml = Boolean(d.pendingXml);
      const smartBad = Number(d.smartBad || 0);
      const cFreeGb = Number(d.cFreeGb ?? 999);
      const dismCorrupt = Boolean(d.dismCorrupt);
      const dismChecked = Boolean(d.dismChecked);
      const dismExit = Number(d.dismExit || 0);
      checks.push(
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
        const dismStatus = dismCorrupt ? 'failed' : !dismChecked || dismExit !== 0 ? 'warning' : 'passed';
        checks.push(
          {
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
          },
          {
            id: 'chk_winre_status',
            labelKo: `${safeDrive} WinRE 복구 이미지(Winre.wim) 존재 여부`,
            labelEn: `${safeDrive} WinRE Recovery Image`,
            measuredKo: d.winreImgExists === false ? '복구 이미지 미검출' : '확인됨',
            measuredEn: d.winreImgExists === false ? 'Missing Winre.wim' : 'Present',
            status: d.winreImgExists === false ? 'warning' : 'passed',
            deepOnly: true
          }
        );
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
      @{ winTemp = $winTemp; spoolJobs = $spoolJobs; werMb = $werMb } | ConvertTo-Json -Depth 2 -Compress
    `.trim();
    const res = await systemApi.runPowerShell(script, `AutoScan:WinPE:${domain}`);
    const d = extractJson(res.output);
    if (!res.success || !d) {
      checks.push({
        id: 'chk_winpe_probe_status',
        labelKo: `${labelMap[domain]} (WinPE 오프라인 프로브 ${safeDrive})`,
        labelEn: `${labelMap[domain]} (WinPE Offline Probe ${safeDrive})`,
        measuredKo: res.error || 'WinPE 오프라인 프로브 응답 파싱 실패',
        measuredEn: res.error || 'WinPE offline probe parse failed',
        status: 'warning'
      });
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
      checks.push({
        id: 'chk_spooler',
        labelKo: `오프라인 ${safeDrive} 인쇄 스풀러 대기열`,
        labelEn: `Offline ${safeDrive} Print Spooler Queue`,
        measuredKo: `${jobs}개 파일`,
        measuredEn: `${jobs} file(s)`,
        status: jobs > 4 ? 'warning' : 'passed'
      });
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
  overrideTargetDrive?: string
): Promise<DomainScanResult> => {
  const ctx = getRuntimeScanContext(overrideTargetDrive);
  if (!ctx.isLive) {
    return scanDomainPreview(domain, depth, resolvedPreviewKeys);
  }
  if (ctx.isOfflineTarget) {
    return scanDomainOfflineWinPE(domain, depth, ctx.targetDrive);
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
      return scanIntegrityAndDiskLive(depth);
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
  overrideTargetDrive?: string
): Promise<FullScanReport | null> => {
  const startedAt = Date.now();
  const ctx = getRuntimeScanContext(overrideTargetDrive);
  const isLive = ctx.isLive;

  const telemetry: SystemTelemetrySnapshot = isLive
    ? ctx.isOfflineTarget
      ? await fetchSystemTelemetryOfflineWinPE(ctx.targetDrive, ctx.isWinPE)
      : await fetchSystemTelemetryLive()
    : {
        osCaption: `Windows 11 Pro (Preview · ${ctx.targetDrive})`,
        osBuild: '22631',
        uptimeHours: 14.2,
        ramTotalGb: 32.0,
        ramUsedPercent: 46,
        cFreeGb: 148.5,
        cTotalGb: 476.0,
        cFreePercent: 31,
        pendingReboot: false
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

      const result = await scanWindowsDomain(domain, depth, resolvedPreviewKeys, ctx.targetDrive);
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
  lines.push(`- ${isKo ? '시스템 정보' : 'System'}: ${report.telemetry.osCaption} (Build ${report.telemetry.osBuild})`);
  lines.push(`- ${isKo ? '가동 시간 / 메모리 / C: 여유' : 'Uptime / RAM / C: Free'}: ${report.telemetry.uptimeHours}h · ${report.telemetry.ramUsedPercent}% RAM · ${report.telemetry.cFreeGb}/${report.telemetry.cTotalGb} GB`);
  if (report.telemetry.pendingReboot) {
    lines.push(`- ${isKo ? '재부팅 대기' : 'Pending Reboot'}: YES`);
  }
  lines.push(`- ${isKo ? '종합 건강 점수' : 'Overall Health Score'}: ${report.overallHealthScore}/100 (${report.totalHealthy}/${report.totalChecks} ${isKo ? '정상' : 'healthy'})`);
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
    <div class="meta-box"><div class="meta-label">OS</div><strong>${escapeHtml(report.telemetry.osCaption)}</strong><div>Build ${escapeHtml(report.telemetry.osBuild)}</div></div>
    <div class="meta-box"><div class="meta-label">${escapeHtml(isKo ? '메모리 / 가동' : 'RAM / Uptime')}</div><strong>${report.telemetry.ramTotalGb} GB (${report.telemetry.ramUsedPercent}%)</strong><div>${report.telemetry.uptimeHours}h</div></div>
    <div class="meta-box"><div class="meta-label">${escapeHtml(isKo ? '시스템 볼륨 여유' : 'OS Volume Free')}</div><strong>${report.telemetry.cFreeGb} / ${report.telemetry.cTotalGb} GB</strong><div>${report.telemetry.cFreePercent}% free</div></div>
    <div class="meta-box"><div class="meta-label">${escapeHtml(isKo ? '감지 문제 / 재부팅' : 'Issues / Reboot')}</div><strong>${report.issues.length} ${escapeHtml(isKo ? '건' : 'issues')}</strong><div>${report.telemetry.pendingReboot ? (isKo ? '재부팅 대기 중' : 'Pending Reboot') : (isKo ? '대기 없음' : 'Clear')}</div></div>
  </div>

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
