import { safeStorage } from '@/utils/safeStorage';
import type { ScanIssue, BsodEventRecord } from '@/services/windowsAutoScanner';
import type { ExtractedDiagnosticEvent } from '@/services/scanIntelligence';
import type { SymptomDomain, SymptomChoice } from '@/constants/symptomWizardData';

export const WIZARD_KB_URLS = {
  siteUrl: 'https://ahbiyout-all.github.io/windows-fix-wizard/',
  issuesJsonUrl: 'https://raw.githubusercontent.com/ahbiyout-all/windows-fix-wizard/main/data/issues.json',
  issuesMirrorUrl: 'https://ahbiyout-all.github.io/windows-fix-wizard/data/issues.json',
  feedJsonUrl: 'https://raw.githubusercontent.com/ahbiyout-all/windows-fix-wizard/main/data/github-feed.json',
  feedMirrorUrl: 'https://ahbiyout-all.github.io/windows-fix-wizard/data/github-feed.json'
} as const;

export const WIZARD_ISSUE_MIRRORS: readonly string[] = [
  WIZARD_KB_URLS.issuesJsonUrl,
  WIZARD_KB_URLS.issuesMirrorUrl
];

export const WIZARD_FEED_MIRRORS: readonly string[] = [
  WIZARD_KB_URLS.feedJsonUrl,
  WIZARD_KB_URLS.feedMirrorUrl
];

export type KnowledgeSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline_cache' | 'error';
export type KnowledgeSourceMode = 'remote' | 'cache' | 'seed';
export type WizardMirrorOrigin = 'primary' | 'pages_mirror';

export interface WizardSyncDelta {
  added: number;
  updated: number;
  total: number;
  mirrorUsed: WizardMirrorOrigin;
}

export class WizardSyncError extends Error {
  code: 'OFFLINE' | 'TIMEOUT' | 'HTTP' | 'INVALID_PAYLOAD';
  constructor(message: string, code: 'OFFLINE' | 'TIMEOUT' | 'HTTP' | 'INVALID_PAYLOAD') {
    super(message);
    this.name = 'WizardSyncError';
    this.code = code;
  }
}

export const isBrowserOnline = (): boolean => {
  if (typeof navigator === 'undefined') return true;
  if ('onLine' in navigator && typeof navigator.onLine === 'boolean') {
    return navigator.onLine;
  }
  return true;
};

export const isLikelyConnectivityError = (err: unknown): boolean => {
  if (!isBrowserOnline()) return true;
  if (err instanceof WizardSyncError) {
    return err.code === 'OFFLINE' || err.code === 'TIMEOUT';
  }
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return /offline|network|failed to fetch|fetch|abort|timeout|err_internet|enotfound|econnrefused|ehostunreach|etimedout/i.test(
    msg
  );
};

export interface WizardIssueRecord {
  id: string;
  category: string;
  code: string;
  title: string;
  titleEn: string;
  symptoms: string;
  symptomsEn: string;
  manualSteps: string[];
  manualStepsEn: string[];
  script?: string;
  scriptSafetyWarning?: string;
  sourceUrls: string[];
  brokenLinks: string[];
  hasBrokenLinks: boolean;
  windowsVersions: string[];
  searchKeywords: string[];
  isLatest: boolean;
  createdAt?: string;
  updatedAt?: string;
  source?: string;
  mappedFixKeys: string[];
}

export interface WizardFeedMeta {
  lastCollectedAt?: string;
  targetCategory?: string;
  newlyAddedCount?: number;
  totalIssuesCount?: number;
  source?: string;
}

export interface KnowledgeCachePayload {
  version: 1;
  lastSyncedAt: string;
  feedMeta: WizardFeedMeta | null;
  issues: WizardIssueRecord[];
}

export const WIZARD_KB_STORAGE_KEY = 'ahbi_barofix_wizard_kb_v1';
export const WIZARD_SYNC_HISTORY_STORAGE_KEY = 'ahbi_barofix_wizard_sync_history_v1';
export const WIZARD_SYNC_HISTORY_LIMIT = 50;
const SYNC_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface WizardSyncHistoryEntry {
  id: string;
  syncedAt: string;
  origin: 'startup' | 'deferred' | 'manual';
  status: 'success' | 'error';
  mirrorUsed: WizardMirrorOrigin | null;
  totalIssues: number;
  addedCount: number;
  updatedCount: number;
  feedCollectedAt?: string;
  errorMessage?: string;
}

const BUILTIN_CATEGORY_TO_WIZARD: Record<string, string[]> = {
  UPDATES: ['업데이트'],
  NETWORK: ['네트워크'],
  REPAIR: ['시스템/블루스크린', '보안/백신', '파일 시스템/저장소'],
  SYSTEM: ['스토어/앱', '오디오/사운드', '정품인증', '하드웨어/드라이버'],
  THEMES: ['디스플레이/그래픽'],
  POWER: ['성능/프리징', '시스템/블루스크린'],
  CLEAN: ['성능/프리징', '파일 시스템/저장소'],
  ACCOUNTS: ['정품인증', '보안/백신'],
  DISK: ['파일 시스템/저장소', '하드웨어/드라이버'],
  SHARING: ['네트워크']
};

export const isSafeHttpUrl = (rawUrl: unknown): rawUrl is string => {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

/**
 * Deterministically maps a Windows Fix Wizard issue to verified built-in AhBi_BaroFix ExtraTab handlers.
 * Remote scripts are NEVER automatically executed; only verified built-in handlers are surfaced for one-click repair.
 */
export const mapWizardIssueToBuiltinFixKeys = (raw: {
  code?: string;
  category?: string;
  title?: string;
  titleEn?: string;
  symptoms?: string;
  searchKeywords?: string[];
}): string[] => {
  const keys = new Set<string>();
  const code = (raw.code || '').toUpperCase();
  const cat = (raw.category || '').trim();
  const haystack = [
    raw.code || '',
    raw.category || '',
    raw.title || '',
    raw.titleEn || '',
    raw.symptoms || '',
    ...(Array.isArray(raw.searchKeywords) ? raw.searchKeywords : [])
  ]
    .join(' ')
    .toLowerCase();

  // 1. Exact Error / BSOD Stop Code Rules
  if (code.includes('0X80070002') || code.includes('0X80070003') || code.includes('0X80240034') || code.includes('0X800F0922') || code.includes('0X80070422')) {
    keys.add('clearWUCache');
    keys.add('clearBitsQueue');
    keys.add('fixWindowsUpdate');
  }
  if (code.includes('0X80073CF9') || code.includes('0X80073D05') || code.includes('0X80070005') && haystack.includes('store')) {
    keys.add('resetStore');
    keys.add('clearStoreCache');
    keys.add('appRepair');
  }
  if (code.includes('0XC004') || code.includes('0X8007232B') || haystack.includes('정품') || haystack.includes('activation') || haystack.includes('slmgr')) {
    keys.add('fixActivation');
  }
  if (code.includes('0X80073AFC') || haystack.includes('defender') || haystack.includes('백신') || haystack.includes('보안 센터')) {
    keys.add('fixDefender');
    keys.add('restartWscsvc');
  }
  if (code.includes('0X00000116') || code.includes('VIDEO_TDR') || code.includes('DXGKRNL')) {
    keys.add('fixSleepWakeBug');
    keys.add('clearDirectXCache');
    keys.add('restartDWM');
  }
  if (code.includes('0X000000EF') || code.includes('CRITICAL_PROCESS_DIED') || code.includes('0X000000F4') || code.includes('0X000000ED')) {
    keys.add('sfc');
    keys.add('dism');
    keys.add('createRestorePoint');
  }
  if (code.includes('0X0000001A') || code.includes('MEMORY_MANAGEMENT') || code.includes('0X00000050') || code.includes('PAGE_FAULT')) {
    keys.add('clearPagefileOnShutdown');
    keys.add('sfc');
    keys.add('clearCrashDumps');
  }
  if (code.includes('0X0000009F') || code.includes('DRIVER_POWER_STATE') || code.includes('0X00000133') || code.includes('DPC_WATCHDOG')) {
    keys.add('fixSleepWakeBug');
    keys.add('disableUsbSelectiveSuspend');
    keys.add('resetPowerPlans');
  }
  if (code.includes('0X000000D1') || code.includes('DRIVER_IRQL') || code.includes('0X0000000A') || code.includes('IRQL_NOT_LESS')) {
    keys.add('fixPnP');
    keys.add('driverUpdate');
    keys.add('resetNetwork');
  }
  if (code.includes('DNS') || code.includes('WINSOCK') || code.includes('ERR_CONNECTION') || code.includes('ERR_NAME')) {
    keys.add('flushDNS');
    keys.add('resetWinHTTPProxy');
    keys.add('resetNetwork');
  }

  // 2. Keyword Refinements
  if (haystack.includes('dns') || haystack.includes('인터넷') || haystack.includes('네트워크') || haystack.includes('와이파이') || haystack.includes('wifi')) {
    keys.add('flushDNS');
    keys.add('restartNetAdapters');
    keys.add('resetNetwork');
  }
  if (haystack.includes('프린터') || haystack.includes('스풀러') || haystack.includes('spooler')) {
    keys.add('fixPrintSpooler');
    keys.add('fixPrintQueue');
  }
  if (haystack.includes('오디오') || haystack.includes('사운드') || haystack.includes('소리') || haystack.includes('audio')) {
    keys.add('restartAudio');
    keys.add('restartAudioEndpoint');
    keys.add('fixAudioMixer');
  }
  if (haystack.includes('블루투스') || haystack.includes('bluetooth')) {
    keys.add('restartBluetooth');
    keys.add('fixPnP');
  }
  if (haystack.includes('그래픽') || haystack.includes('화면') || haystack.includes('디스플레이') || haystack.includes('display') || haystack.includes('directx')) {
    keys.add('restartDWM');
    keys.add('fixDisplayCache');
    keys.add('clearDirectXCache');
  }
  if (haystack.includes('스토어') || haystack.includes('store') || haystack.includes('uwp')) {
    keys.add('resetStore');
    keys.add('clearStoreCache');
    keys.add('reRegisterApps');
  }
  if (haystack.includes('업데이트') || haystack.includes('update') || haystack.includes('softwaredistribution')) {
    keys.add('clearWUCache');
    keys.add('fixWindowsUpdate');
    keys.add('clearCatroot2');
  }
  if (haystack.includes('작업표시줄') || haystack.includes('시작 메뉴') || haystack.includes('탐색기') || haystack.includes('explorer')) {
    keys.add('fixStartMenu');
    keys.add('fixShellExp');
    keys.add('fixIconCache');
  }
  if (haystack.includes('절전') || haystack.includes('전원') || haystack.includes('프리징') || haystack.includes('sleep') || haystack.includes('freeze')) {
    keys.add('fixSleepWakeBug');
    keys.add('resetPowerPlans');
    keys.add('clearTemp');
  }
  if (haystack.includes('디스크') || haystack.includes('파일 시스템') || haystack.includes('ntfs') || haystack.includes('chkdsk') || haystack.includes('저장소')) {
    keys.add('sfc');
    keys.add('dism');
    keys.add('clearTemp');
  }
  if (haystack.includes('winre') || haystack.includes('복구 환경') || haystack.includes('recovery environment') || haystack.includes('reagentc')) {
    keys.add('fixWinRE');
  }
  if (haystack.includes('빠른 시작') || haystack.includes('fast startup') || haystack.includes('hiberboot')) {
    keys.add('disableFastStartup');
  }
  if (haystack.includes('네트워크 프로필') || haystack.includes('공용 네트워크') || haystack.includes('network profile')) {
    keys.add('resetNetworkProfiles');
  }

  // 3. Category Fallbacks if still sparse
  if (keys.size === 0) {
    switch (cat) {
      case '업데이트':
        keys.add('clearWUCache');
        keys.add('fixWindowsUpdate');
        keys.add('clearBitsQueue');
        break;
      case '네트워크':
        keys.add('flushDNS');
        keys.add('resetWinHTTPProxy');
        keys.add('resetNetwork');
        break;
      case '시스템/블루스크린':
        keys.add('sfc');
        keys.add('dism');
        keys.add('clearCrashDumps');
        break;
      case '정품인증':
        keys.add('fixActivation');
        break;
      case '스토어/앱':
        keys.add('resetStore');
        keys.add('clearStoreCache');
        keys.add('appRepair');
        break;
      case '보안/백신':
        keys.add('fixDefender');
        keys.add('restartWscsvc');
        keys.add('defenderScan');
        break;
      case '하드웨어/드라이버':
        keys.add('fixPnP');
        keys.add('driverUpdate');
        break;
      case '성능/프리징':
        keys.add('clearTemp');
        keys.add('fixSysMain');
        keys.add('enableUltimatePerformance');
        break;
      case '파일 시스템/저장소':
        keys.add('sfc');
        keys.add('dism');
        keys.add('fixRecycleBin');
        break;
      case '오디오/사운드':
        keys.add('restartAudio');
        keys.add('restartAudioEndpoint');
        keys.add('fixAudioMixer');
        break;
      case '디스플레이/그래픽':
        keys.add('restartDWM');
        keys.add('fixDisplayCache');
        keys.add('clearDirectXCache');
        break;
      default:
        keys.add('sfc');
        keys.add('dism');
        break;
    }
  }

  return Array.from(keys).slice(0, 4);
};

export const normalizeWizardIssue = (raw: unknown): WizardIssueRecord | null => {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!id || !title) return null;

  const category = typeof obj.category === 'string' && obj.category.trim() ? obj.category.trim() : '기타';
  const code = typeof obj.code === 'string' ? obj.code.trim() : '';
  const titleEn = typeof obj.title_en === 'string' && obj.title_en.trim() ? obj.title_en.trim() : title;
  const symptoms = typeof obj.symptoms === 'string' ? obj.symptoms.trim() : '';
  const symptomsEn = typeof obj.symptoms_en === 'string' && obj.symptoms_en.trim() ? obj.symptoms_en.trim() : symptoms;

  const manualSteps = Array.isArray(obj.manualSteps)
    ? obj.manualSteps.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
    : [];
  const manualStepsEn = Array.isArray(obj.manualSteps_en)
    ? obj.manualSteps_en.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
    : manualSteps;

  const brokenLinks = Array.isArray(obj.brokenLinks)
    ? obj.brokenLinks.filter((u): u is string => typeof u === 'string').map((u) => u.trim())
    : [];
  const brokenSet = new Set(brokenLinks);

  const sourceUrls = Array.isArray(obj.sourceUrls)
    ? obj.sourceUrls.filter((u): u is string => isSafeHttpUrl(u) && !brokenSet.has(u.trim())).map((u) => u.trim())
    : [];

  const windowsVersions = Array.isArray(obj.windowsVersions)
    ? obj.windowsVersions.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    : ['Windows 10', 'Windows 11'];

  const searchKeywords = Array.isArray(obj.searchKeywords)
    ? obj.searchKeywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
    : [];

  const script = typeof obj.script === 'string' && obj.script.trim() ? obj.script.trim() : undefined;
  const scriptSafetyWarning =
    typeof obj.scriptSafetyWarning === 'string' && obj.scriptSafetyWarning.trim()
      ? obj.scriptSafetyWarning.trim()
      : undefined;

  const mappedFixKeys = Array.isArray(obj.mappedFixKeys)
    ? obj.mappedFixKeys.filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
    : mapWizardIssueToBuiltinFixKeys({ code, category, title, titleEn, symptoms, searchKeywords });

  return {
    id,
    category,
    code,
    title,
    titleEn,
    symptoms,
    symptomsEn,
    manualSteps,
    manualStepsEn,
    script,
    scriptSafetyWarning,
    sourceUrls,
    brokenLinks,
    hasBrokenLinks: Boolean(obj.hasBrokenLinks) && brokenLinks.length > 0,
    windowsVersions,
    searchKeywords,
    isLatest: Boolean(obj.isLatest),
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : undefined,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
    source: typeof obj.source === 'string' ? obj.source : undefined,
    mappedFixKeys
  };
};

/**
 * Curated offline fallback seed snapshot used only if no remote response and no prior cache exist (e.g., fresh WinPE offline boot).
 */
export const BUILTIN_WIZARD_SEED_ISSUES: WizardIssueRecord[] = ([
  {
    id: 'seed-update-0x80070002',
    category: '업데이트',
    code: '0x80070002',
    title: 'Windows 업데이트 실패 (0x80070002)',
    title_en: 'Windows Update Failed (0x80070002)',
    symptoms: '업데이트 파일이 손상되었거나 누락되어 누적 업데이트 설치가 0% 또는 특정 비율에서 중단됩니다.',
    symptoms_en: 'Update files are corrupted or missing, causing cumulative updates to fail during installation.',
    manualSteps: [
      '관리자 권한으로 명령 프롬프트(CMD) 또는 PowerShell을 열고 wuauserv, cryptSvc, bits, msiserver 서비스를 정지합니다.',
      'C:\\Windows\\SoftwareDistribution 및 catroot2 캐시 폴더를 초기화합니다.',
      '업데이트 서비스를 다시 시작한 뒤 Windows 업데이트를 재시도합니다.'
    ],
    manualSteps_en: [
      'Stop wuauserv, cryptSvc, bits, and msiserver services with administrator privileges.',
      'Reset C:\\Windows\\SoftwareDistribution and catroot2 cache folders.',
      'Restart the update services and retry Windows Update.'
    ],
    sourceUrls: ['https://support.microsoft.com/ko-kr/windows/windows-%EC%97%85%EB%8D%B0%EC%9D%B4%ED%8A%B8-%EB%AC%B8%EC%A0%9C-%ED%95%B4%EA%B2%B0-19bc41ca-ad72-ae67-af3c-89ce169755dd'],
    windowsVersions: ['Windows 10', 'Windows 11'],
    searchKeywords: ['업데이트', 'update', '0x80070002', 'SoftwareDistribution'],
    isLatest: true
  },
  {
    id: 'seed-network-dns',
    category: '네트워크',
    code: 'DNS_PROBE_FINISHED_NO_INTERNET',
    title: '웹 브라우저 접속 장애 및 DNS 조회 실패',
    title_en: 'DNS Probe Finished No Internet Access',
    symptoms: '인터넷 선이나 공유기는 연결되어 있으나 브라우저에서 사이트에 연결할 수 없거나 DNS 오류가 발생합니다.',
    symptoms_en: 'Physical network is connected, but web pages fail with DNS resolution errors.',
    manualSteps: [
      'ipconfig /flushdns 및 ipconfig /registerdns로 로컬 DNS 캐시를 비웁니다.',
      'netsh winsock reset 명령으로 손상된 네트워크 소켓 카탈로그를 복구합니다.',
      '네트워크 어댑터를 재활성화하고 공유기/DNS 응답을 확인합니다.'
    ],
    manualSteps_en: [
      'Flush and re-register DNS resolver cache using ipconfig /flushdns.',
      'Repair the Windows Socket catalog via netsh winsock reset.',
      'Restart network adapters and verify connectivity.'
    ],
    sourceUrls: ['https://learn.microsoft.com/ko-kr/windows-server/networking/technologies/network-subsystem/net-sub-troubleshooting'],
    windowsVersions: ['Windows 10', 'Windows 11'],
    searchKeywords: ['네트워크', 'DNS', '인터넷', 'winsock'],
    isLatest: true
  },
  {
    id: 'seed-system-bsod',
    category: '시스템/블루스크린',
    code: 'CRITICAL_PROCESS_DIED',
    title: 'Critical Process Died 블루스크린 (0x000000EF)',
    title_en: 'Critical Process Died BSOD (0x000000EF)',
    symptoms: 'Windows 필수 시스템 프로세스가 예기치 않게 종료되면서 블루스크린(0x000000EF) 및 재부팅이 발생합니다.',
    symptoms_en: 'A critical Windows system process terminated unexpectedly, triggering stop code 0x000000EF.',
    manualSteps: [
      '시스템 복원 지점을 우선 생성해 현재 상태를 백업합니다.',
      'DISM /Online /Cleanup-Image /RestoreHealth 및 sfc /scannow로 손상된 시스템 파일을 복구합니다.',
      '최근 설치한 드라이버나 보안 소프트웨어 충돌 여부를 점검합니다.'
    ],
    manualSteps_en: [
      'Create a System Restore Point before making changes.',
      'Run DISM /RestoreHealth and sfc /scannow to repair system files.',
      'Check recently installed drivers or security software for conflicts.'
    ],
    sourceUrls: ['https://learn.microsoft.com/en-us/windows-hardware/drivers/debugger/bug-check-0xef--critical-process-died'],
    windowsVersions: ['Windows 10', 'Windows 11'],
    searchKeywords: ['블루스크린', 'BSOD', '0x000000EF', 'CRITICAL_PROCESS_DIED', 'sfc', 'dism'],
    isLatest: true
  },
  {
    id: 'seed-bsod-0x116',
    category: '디스플레이/그래픽',
    code: '0x00000116',
    title: 'VIDEO_TDR_FAILURE 그래픽 드라이버 응답 없음 (0x00000116)',
    title_en: 'VIDEO_TDR_FAILURE Graphics Timeout BSOD (0x00000116)',
    symptoms: '게임·절전 복귀 중 화면이 검게 멈추거나 그래픽 드라이버 응답 시간 초과(0x00000116) 블루스크린이 발생합니다.',
    symptoms_en: 'Display freezes or crashes with VIDEO_TDR_FAILURE (0x00000116) during gaming or sleep wake.',
    manualSteps: [
      'DirectX 셰이더 캐시와 디스플레이 캐시를 정리하고 TdrDelay 값을 보정합니다.',
      '데스크톱 창 관리자(DWM) 세션을 재시작합니다.',
      'GPU 제조사(NVIDIA/AMD/Intel) 최신 WHQL 드라이버 클린 설치를 진행합니다.'
    ],
    manualSteps_en: [
      'Clear DirectX shader/display caches and tune TdrDelay timeout.',
      'Restart Desktop Window Manager (DWM).',
      'Clean-install the latest WHQL GPU driver.'
    ],
    sourceUrls: ['https://learn.microsoft.com/en-us/windows-hardware/drivers/debugger/bug-check-0x116---video-tdr-failure'],
    windowsVersions: ['Windows 10', 'Windows 11'],
    searchKeywords: ['0x00000116', 'VIDEO_TDR_FAILURE', '블루스크린', '그래픽', '절전'],
    isLatest: true
  },
  {
    id: 'seed-activation-error',
    category: '정품인증',
    code: '0xC004C003',
    title: 'Windows 정품 인증 실패 (0xC004C003)',
    title_en: 'Windows Activation Error (0xC004C003)',
    symptoms: '하드웨어 변경 또는 라이선스 서비스 중단으로 정품 인증 워터마크 및 0xC004C003 오류가 표시됩니다.',
    symptoms_en: 'Windows shows activation watermarks and error 0xC004C003 after hardware changes or service faults.',
    manualSteps: [
      'Software Protection 서비스(sppsvc)를 재시작합니다.',
      '설정 > 정품 인증 > 문제 해결에서 디지털 라이선스를 재동기화합니다.',
      '필요 시 관리자 CMD에서 slmgr.vbs /ato로 온라인 활성화를 다시 요청합니다.'
    ],
    manualSteps_en: [
      'Restart the Software Protection service (sppsvc).',
      'Run the Windows Activation Troubleshooter in Settings.',
      'Run slmgr.vbs /ato from an elevated prompt to re-attempt online activation.'
    ],
    sourceUrls: ['https://learn.microsoft.com/ko-kr/windows/resources/'],
    windowsVersions: ['Windows 10', 'Windows 11'],
    searchKeywords: ['정품인증', 'activation', '0xC004C003', 'sppsvc'],
    isLatest: false
  },
  {
    id: 'seed-store-failed',
    category: '스토어/앱',
    code: '0x80073CF9',
    title: 'Microsoft Store 앱 다운로드 및 설치 오류 (0x80073CF9)',
    title_en: 'Microsoft Store Download Error (0x80073CF9)',
    symptoms: 'Microsoft Store 또는 기본 UWP 앱 다운로드/실행이 0x80073CF9 오류로 실패합니다.',
    symptoms_en: 'Microsoft Store or built-in UWP apps fail to install or launch with error 0x80073CF9.',
    manualSteps: [
      'wsreset.exe를 실행해 Microsoft Store 로컬 캐시를 초기화합니다.',
      'AppReadiness 및 InstallService 서비스 상태를 점검하고 재시작합니다.',
      '기본 앱 패키지(AppxPackage)를 재등록합니다.'
    ],
    manualSteps_en: [
      'Run wsreset.exe to clear the Microsoft Store cache.',
      'Verify and restart AppReadiness and Microsoft Store Install Service.',
      'Re-register built-in UWP Appx packages.'
    ],
    sourceUrls: ['https://support.microsoft.com/ko-kr/account-billing/microsoft-store%EC%97%90%EC%84%9C-%EC%95%B1%EC%9D%84-%EC%B0%BE%EA%B1%B0%EB%82%98-%EC%84%A4%EC%B9%98%ED%95%A0-%EC%88%98-%EC%97%86%EC%9D%8C-900d55e1-3e36-5078-8fd9-e8e3d653599c'],
    windowsVersions: ['Windows 10', 'Windows 11'],
    searchKeywords: ['스토어', '0x80073CF9', 'wsreset', '앱'],
    isLatest: true
  },
  {
    id: 'seed-defender-failed',
    category: '보안/백신',
    code: '0x80073AFC',
    title: 'Microsoft Defender 보안 센터 비활성화 및 실행 오류',
    title_en: 'Microsoft Defender Security Service Blocked (0x80073AFC)',
    symptoms: 'Windows 보안(Defender) 서비스가 중단되거나 실시간 보호가 켜지지 않고 0x80073AFC 오류가 발생합니다.',
    symptoms_en: 'Windows Security / Defender fails to enable real-time protection with error 0x80073AFC.',
    manualSteps: [
      '보안 센터 서비스(wscsvc) 및 WinDefend 서비스 상태를 점검하고 재가동합니다.',
      '그룹 정책 및 레지스트리의 DisableAntiSpyware 차단 정책을 해제합니다.',
      'Defender 정의 서명 캐시를 초기화하고 빠른 검사를 실행합니다.'
    ],
    manualSteps_en: [
      'Verify and restart wscsvc and WinDefend services.',
      'Clear DisableAntiSpyware policy overrides if present.',
      'Reset Defender signature cache and run a quick scan.'
    ],
    sourceUrls: ['https://learn.microsoft.com/ko-kr/defender-endpoint/microsoft-defender-antivirus-windows'],
    windowsVersions: ['Windows 10', 'Windows 11'],
    searchKeywords: ['Defender', '백신', '0x80073AFC', '보안'],
    isLatest: false
  },
  {
    id: 'seed-audio-broken',
    category: '오디오/사운드',
    code: 'AUDIO_ENDPOINT_ERROR',
    title: 'Windows 오디오 출력 무음 및 볼륨 믹서 응답 없음',
    title_en: 'No Audio Output or Audio Endpoint Unresponsive',
    symptoms: '스피커/헤드셋 연결 후에도 소리가 나지 않거나 작업 표시줄 볼륨 아이콘에 X 표시가 나타납니다.',
    symptoms_en: 'No audio plays despite connected speakers, or the volume control shows a disabled icon.',
    manualSteps: [
      'Windows Audio(Audiosrv)와 AudioEndpointBuilder 서비스를 강제 재시작합니다.',
      '장치 관리자/PnP 장치 스캔으로 오디오 엔드포인트를 재인식합니다.',
      '손상된 오디오 볼륨 믹서 세션을 초기화합니다.'
    ],
    manualSteps_en: [
      'Restart Audiosrv and AudioEndpointBuilder services.',
      'Rescan PnP audio hardware devices.',
      'Reset audio mixer routing.'
    ],
    sourceUrls: ['https://support.microsoft.com/ko-kr/windows/windows%EC%97%90%EC%84%9C-%EC%82%AC%EC%9A%B4%EB%93%9C-%EB%98%90%EB%8A%94-%EC%98%A4%EB%94%94%EC%98%A4-%EB%AC%B8%EC%A0%9C-%ED%95%B4%EA%B2%B0-73025246-b61c-40fb-671a-2535c7cd56c8'],
    windowsVersions: ['Windows 10', 'Windows 11'],
    searchKeywords: ['오디오', '사운드', '소리', 'Audiosrv'],
    isLatest: true
  }
] as unknown[]).map(normalizeWizardIssue).filter((x): x is WizardIssueRecord => x !== null);

const normalizeFeedMeta = (raw: unknown): WizardFeedMeta | null => {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  return {
    lastCollectedAt: typeof obj.lastCollectedAt === 'string' ? obj.lastCollectedAt : undefined,
    targetCategory: typeof obj.targetCategory === 'string' ? obj.targetCategory : undefined,
    newlyAddedCount: typeof obj.newlyAddedCount === 'number' && Number.isFinite(obj.newlyAddedCount) ? obj.newlyAddedCount : undefined,
    totalIssuesCount: typeof obj.totalIssuesCount === 'number' && Number.isFinite(obj.totalIssuesCount) ? obj.totalIssuesCount : undefined,
    source: typeof obj.source === 'string' ? obj.source : undefined
  };
};

const getIssueRichnessScore = (issue: WizardIssueRecord): number =>
  issue.manualSteps.length * 2 +
  issue.sourceUrls.length +
  (issue.script ? 3 : 0) +
  (issue.symptoms ? 1 : 0);

export const dedupeWizardIssues = (items: WizardIssueRecord[]): WizardIssueRecord[] => {
  const byId = new Map<string, WizardIssueRecord>();
  for (const item of items) {
    const key = item.id.trim().toLowerCase();
    if (!key) continue;
    const prev = byId.get(key);
    if (!prev) {
      byId.set(key, item);
      continue;
    }
    const prevTs = prev.updatedAt ? Date.parse(prev.updatedAt) : NaN;
    const nextTs = item.updatedAt ? Date.parse(item.updatedAt) : NaN;
    if (!Number.isNaN(nextTs) && (Number.isNaN(prevTs) || nextTs > prevTs)) {
      byId.set(key, item);
    } else if (getIssueRichnessScore(item) > getIssueRichnessScore(prev)) {
      byId.set(key, item);
    }
  }
  return Array.from(byId.values());
};

export const computeWizardSyncDelta = (
  previousIssues: WizardIssueRecord[],
  nextIssues: WizardIssueRecord[],
  mirrorUsed: WizardMirrorOrigin
): WizardSyncDelta => {
  const prevById = new Map<string, WizardIssueRecord>();
  for (const item of previousIssues) {
    prevById.set(item.id.trim().toLowerCase(), item);
  }
  let added = 0;
  let updated = 0;
  for (const item of nextIssues) {
    const prev = prevById.get(item.id.trim().toLowerCase());
    if (!prev) {
      added += 1;
    } else if (
      prev.updatedAt !== item.updatedAt ||
      prev.title !== item.title ||
      prev.symptoms !== item.symptoms ||
      prev.script !== item.script ||
      prev.manualSteps.length !== item.manualSteps.length
    ) {
      updated += 1;
    }
  }
  return {
    added,
    updated,
    total: nextIssues.length,
    mirrorUsed
  };
};

export const loadCachedWizardKnowledge = (): KnowledgeCachePayload | null => {
  try {
    const raw = safeStorage.getItem(WIZARD_KB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<KnowledgeCachePayload>;
    if (!parsed || !Array.isArray(parsed.issues)) return null;
    const normalized = dedupeWizardIssues(
      parsed.issues
        .map(normalizeWizardIssue)
        .filter((x): x is WizardIssueRecord => x !== null)
    );
    if (normalized.length === 0) return null;
    return {
      version: 1,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : new Date(0).toISOString(),
      feedMeta: normalizeFeedMeta(parsed.feedMeta),
      issues: normalized
    };
  } catch {
    return null;
  }
};

export const saveCachedWizardKnowledge = (payload: KnowledgeCachePayload): void => {
  try {
    safeStorage.setItem(WIZARD_KB_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota overflow silently
  }
};

export const isKnowledgeCacheFresh = (lastSyncedAt: string | null): boolean => {
  if (!lastSyncedAt) return false;
  const ts = Date.parse(lastSyncedAt);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < SYNC_TTL_MS;
};

export const loadWizardSyncHistory = (): WizardSyncHistoryEntry[] => {
  try {
    const raw = safeStorage.getItem(WIZARD_SYNC_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is WizardSyncHistoryEntry => {
        if (!item || typeof item !== 'object') return false;
        return typeof item.id === 'string' && typeof item.syncedAt === 'string' && (item.status === 'success' || item.status === 'error');
      })
      .slice(0, WIZARD_SYNC_HISTORY_LIMIT);
  } catch {
    return [];
  }
};

export const appendWizardSyncHistory = (
  entry: Omit<WizardSyncHistoryEntry, 'id'> & { id?: string }
): WizardSyncHistoryEntry[] => {
  const fullEntry: WizardSyncHistoryEntry = {
    ...entry,
    id: entry.id || `wsync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  };
  const next = [fullEntry, ...loadWizardSyncHistory().filter((item) => item.id !== fullEntry.id)].slice(
    0,
    WIZARD_SYNC_HISTORY_LIMIT
  );
  try {
    safeStorage.setItem(WIZARD_SYNC_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota overflow silently
  }
  return next;
};

export const clearWizardSyncHistory = (): WizardSyncHistoryEntry[] => {
  try {
    safeStorage.removeItem(WIZARD_SYNC_HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage errors silently
  }
  return [];
};

const fetchJsonWithTimeout = async <T>(url: string, timeoutMs = 8000): Promise<T> => {
  if (!isBrowserOnline()) {
    throw new WizardSyncError('Browser is offline', 'OFFLINE');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    });
    if (!res.ok) {
      throw new WizardSyncError(`HTTP ${res.status}`, 'HTTP');
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof WizardSyncError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new WizardSyncError(`Timeout after ${timeoutMs}ms`, 'TIMEOUT');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

const fetchJsonFromMirrors = async <T>(
  urls: readonly string[],
  timeoutMs: number,
  validate: (data: unknown) => data is T
): Promise<{ data: T; mirrorIndex: number }> => {
  let lastErr: unknown = null;
  for (let i = 0; i < urls.length; i += 1) {
    if (!isBrowserOnline()) {
      throw new WizardSyncError('Browser is offline', 'OFFLINE');
    }
    try {
      const payload = await fetchJsonWithTimeout<unknown>(urls[i], timeoutMs);
      if (!validate(payload)) {
        throw new WizardSyncError('Invalid JSON payload shape', 'INVALID_PAYLOAD');
      }
      return { data: payload, mirrorIndex: i };
    } catch (err) {
      lastErr = err;
      if (err instanceof WizardSyncError && err.code === 'OFFLINE') {
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'Mirror fetch failed'));
};

export const fetchRemoteWizardKnowledge = async (
  previousIssues: WizardIssueRecord[] = []
): Promise<{
  issues: WizardIssueRecord[];
  feedMeta: WizardFeedMeta | null;
  syncedAt: string;
  delta: WizardSyncDelta;
}> => {
  const [issuesRes, feedRes] = await Promise.allSettled([
    fetchJsonFromMirrors<unknown[]>(
      WIZARD_ISSUE_MIRRORS,
      7500,
      (data): data is unknown[] => Array.isArray(data)
    ),
    fetchJsonFromMirrors<Record<string, unknown>>(
      WIZARD_FEED_MIRRORS,
      5500,
      (data): data is Record<string, unknown> => Boolean(data && typeof data === 'object' && !Array.isArray(data))
    )
  ]);

  if (issuesRes.status !== 'fulfilled') {
    const err = issuesRes.reason;
    throw err instanceof Error ? err : new Error(String(err || 'Failed to fetch issues'));
  }

  const normalized = dedupeWizardIssues(
    issuesRes.value.data
      .map(normalizeWizardIssue)
      .filter((x): x is WizardIssueRecord => x !== null)
  );

  if (normalized.length === 0) {
    throw new WizardSyncError('No valid issues returned from Windows Fix Wizard repository', 'INVALID_PAYLOAD');
  }

  const feedMeta = feedRes.status === 'fulfilled' ? normalizeFeedMeta(feedRes.value.data) : null;
  const syncedAt = new Date().toISOString();
  const mirrorUsed: WizardMirrorOrigin = issuesRes.value.mirrorIndex === 0 ? 'primary' : 'pages_mirror';
  const delta = computeWizardSyncDelta(previousIssues, normalized, mirrorUsed);

  saveCachedWizardKnowledge({
    version: 1,
    lastSyncedAt: syncedAt,
    feedMeta,
    issues: normalized
  });

  return { issues: normalized, feedMeta, syncedAt, delta };
};

export const searchWizardIssues = (
  issues: WizardIssueRecord[],
  query: string,
  builtinCategoryFilter = 'ALL',
  wizardCategoryFilter = 'ALL'
): WizardIssueRecord[] => {
  let pool = issues;

  if (wizardCategoryFilter !== 'ALL') {
    pool = pool.filter((item) => item.category === wizardCategoryFilter);
  } else if (builtinCategoryFilter !== 'ALL') {
    const allowedCats = BUILTIN_CATEGORY_TO_WIZARD[builtinCategoryFilter];
    if (allowedCats && allowedCats.length > 0) {
      pool = pool.filter((item) => allowedCats.includes(item.category));
    }
  }

  const q = query.trim().toLowerCase();
  if (!q) return pool;

  const tokens = q.split(/\s+/).filter(Boolean);
  return pool.filter((item) => {
    const text = [
      item.code,
      item.category,
      item.title,
      item.titleEn,
      item.symptoms,
      item.symptomsEn,
      ...item.searchKeywords,
      ...item.mappedFixKeys
    ]
      .join(' ')
      .toLowerCase();

    return tokens.every((tok) => text.includes(tok));
  });
};

export const matchWizardIssuesForBsod = (
  issues: WizardIssueRecord[],
  bsodEvent: BsodEventRecord,
  limit = 3
): WizardIssueRecord[] => {
  if (issues.length === 0) return [];
  const codeNorm = bsodEvent.code.toUpperCase();
  const codeShort = codeNorm.replace(/^0X0+/, '0X');
  const symbolNorm = (bsodEvent.symbol || '').toUpperCase();
  const recKey = bsodEvent.recommendedFixKey;

  const scored = issues.map((issue) => {
    let score = 0;
    const issueBlob = `${issue.code} ${issue.title} ${issue.titleEn} ${issue.searchKeywords.join(' ')}`.toUpperCase();

    if (codeNorm && issueBlob.includes(codeNorm)) score += 100;
    else if (codeShort.length >= 4 && issueBlob.includes(codeShort)) score += 85;
    if (symbolNorm && symbolNorm !== 'UNKNOWN_BUGCHECK' && issueBlob.includes(symbolNorm)) score += 90;
    if (recKey && issue.mappedFixKeys.includes(recKey)) score += 35;
    if (issue.category.includes('블루스크린')) score += 15;
    if (issue.isLatest) score += 2;

    return { issue, score };
  });

  return scored
    .filter((entry) => entry.score >= 35)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.issue);
};

export const matchWizardIssuesForScanIssue = (
  issues: WizardIssueRecord[],
  scanIssue: ScanIssue,
  limit = 3
): WizardIssueRecord[] => {
  if (issues.length === 0) return [];
  const rawBlob = `${scanIssue.titleKo} ${scanIssue.titleEn} ${scanIssue.evidenceKo} ${scanIssue.evidenceEn}`.toUpperCase();
  const hexMatches = rawBlob.match(/0X[0-9A-F]{4,8}/g) || [];

  const domainCategories: Record<ScanIssue['domain'], string[]> = {
    update_store: ['업데이트', '스토어/앱'],
    network_dns: ['네트워크'],
    bsod_driver: ['시스템/블루스크린', '하드웨어/드라이버', '디스플레이/그래픽'],
    apps_runtime: ['스토어/앱', '성능/프리징'],
    integrity_disk: ['시스템/블루스크린', '파일 시스템/저장소', '정품인증'],
    perf_power: ['성능/프리징', '디스플레이/그래픽'],
    peripherals_audio: ['오디오/사운드', '하드웨어/드라이버'],
    security_shell: ['보안/백신', '스토어/앱', '정품인증']
  };

  const preferredCats = domainCategories[scanIssue.domain] || [];

  const scored = issues.map((issue) => {
    let score = 0;
    const issueBlob = `${issue.code} ${issue.title} ${issue.titleEn} ${issue.searchKeywords.join(' ')}`.toUpperCase();

    for (const hex of hexMatches) {
      const shortHex = hex.replace(/^0X0+/, '0X');
      if (issueBlob.includes(hex) || (shortHex.length >= 4 && issueBlob.includes(shortHex))) {
        score += 100;
      }
    }

    if (issue.mappedFixKeys.includes(scanIssue.recommendedFixKey)) {
      score += 45;
    }
    if (preferredCats.includes(issue.category)) {
      score += 12;
    }
    if (issue.isLatest) {
      score += 2;
    }

    return { issue, score };
  });

  return scored
    .filter((entry) => entry.score >= 45)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.issue);
};

export const matchWizardIssuesForSymptom = (
  issues: WizardIssueRecord[],
  domain: SymptomDomain,
  symptom: SymptomChoice,
  limit = 4
): WizardIssueRecord[] => {
  if (issues.length === 0) return [];
  const allKeys = new Set([...symptom.recommendedFixKeys, ...symptom.deepFixKeys]);
  const allowedCats = BUILTIN_CATEGORY_TO_WIZARD[symptom.fallbackCategory] || BUILTIN_CATEGORY_TO_WIZARD[domain.category] || [];

  const scored = issues.map((issue) => {
    let score = 0;
    let overlapCount = 0;
    for (const key of issue.mappedFixKeys) {
      if (allKeys.has(key)) {
        overlapCount += 1;
      }
    }
    score += overlapCount * 35;

    if (allowedCats.includes(issue.category)) {
      score += 18;
    }
    if (issue.isLatest) score += 2;
    if (issue.script) score += 1;

    return { issue, score };
  });

  return scored
    .filter((entry) => entry.score >= 30)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.issue);
};

export const matchWizardIssuesForDiagnosticEvent = (
  issues: WizardIssueRecord[],
  evt: ExtractedDiagnosticEvent,
  limit = 3
): WizardIssueRecord[] => {
  if (issues.length === 0) return [];
  const codeNorm = evt.code.toUpperCase();
  const hexMatches = codeNorm.match(/0X[0-9A-F]{4,8}/g) || [];
  const sourceNorm = evt.source.toUpperCase();

  const kindCategories: Record<ExtractedDiagnosticEvent['kind'], string[]> = {
    update_error: ['업데이트', '스토어/앱'],
    app_crash: ['스토어/앱', '성능/프리징', '시스템/블루스크린'],
    driver_fault: ['하드웨어/드라이버', '디스플레이/그래픽', '시스템/블루스크린', '네트워크']
  };
  const preferredCats = kindCategories[evt.kind] || [];

  const scored = issues.map((issue) => {
    let score = 0;
    const issueBlob = `${issue.code} ${issue.title} ${issue.titleEn} ${issue.searchKeywords.join(' ')}`.toUpperCase();

    for (const hex of hexMatches) {
      const shortHex = hex.replace(/^0X0+/, '0X');
      if (issueBlob.includes(hex) || (shortHex.length >= 4 && issueBlob.includes(shortHex))) {
        score += 100;
      }
    }
    if (codeNorm.length >= 4 && issueBlob.includes(codeNorm)) {
      score += 65;
    }
    if (sourceNorm.length >= 4 && issueBlob.includes(sourceNorm)) {
      score += 40;
    }
    if (evt.recommendedFixKey && issue.mappedFixKeys.includes(evt.recommendedFixKey)) {
      score += 40;
    }
    if (preferredCats.includes(issue.category)) {
      score += 14;
    }
    if (issue.isLatest) score += 2;

    return { issue, score };
  });

  return scored
    .filter((entry) => entry.score >= 38)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.issue);
};

export interface WizardSyncHistoryFilter {
  status?: 'all' | 'success' | 'error';
  origin?: 'all' | WizardSyncHistoryEntry['origin'];
  query?: string;
}

export const filterWizardSyncHistory = (
  history: WizardSyncHistoryEntry[],
  filter: WizardSyncHistoryFilter = {}
): WizardSyncHistoryEntry[] => {
  const status = filter.status ?? 'all';
  const origin = filter.origin ?? 'all';
  const q = (filter.query ?? '').trim().toLowerCase();

  return history.filter((entry) => {
    if (status !== 'all' && entry.status !== status) return false;
    if (origin !== 'all' && entry.origin !== origin) return false;
    if (!q) return true;
    const blob = [
      entry.id,
      entry.syncedAt,
      entry.origin,
      entry.status,
      entry.mirrorUsed ?? '',
      entry.feedCollectedAt ?? '',
      entry.errorMessage ?? '',
      String(entry.totalIssues)
    ]
      .join(' ')
      .toLowerCase();
    return blob.includes(q);
  });
};

const escapeCsvField = (value: unknown): string => {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const exportWizardSyncHistoryJson = (history: WizardSyncHistoryEntry[]): string =>
  JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      storageKey: WIZARD_SYNC_HISTORY_STORAGE_KEY,
      totalCount: history.length,
      entries: history
    },
    null,
    2
  );

export const exportWizardSyncHistoryCsv = (history: WizardSyncHistoryEntry[]): string => {
  const header = [
    'id',
    'syncedAt',
    'origin',
    'status',
    'mirrorUsed',
    'totalIssues',
    'addedCount',
    'updatedCount',
    'feedCollectedAt',
    'errorMessage'
  ];
  const rows = history.map((entry) =>
    [
      entry.id,
      entry.syncedAt,
      entry.origin,
      entry.status,
      entry.mirrorUsed ?? '',
      entry.totalIssues,
      entry.addedCount,
      entry.updatedCount,
      entry.feedCollectedAt ?? '',
      entry.errorMessage ?? ''
    ]
      .map(escapeCsvField)
      .join(',')
  );
  return `\uFEFF${header.join(',')}\n${rows.join('\n')}`;
};

export interface WizardKnowledgeStats {
  totalIssues: number;
  linkedToFixCount: number;
  withScriptCount: number;
  latestCount: number;
  categoryCount: number;
}

export const getWizardKnowledgeStats = (issues: WizardIssueRecord[]): WizardKnowledgeStats => {
  const categories = new Set<string>();
  let linkedToFixCount = 0;
  let withScriptCount = 0;
  let latestCount = 0;

  for (const issue of issues) {
    if (issue.category) categories.add(issue.category);
    if (issue.mappedFixKeys.length > 0) linkedToFixCount += 1;
    if (issue.script && issue.script.trim().length > 0) withScriptCount += 1;
    if (issue.isLatest) latestCount += 1;
  }

  return {
    totalIssues: issues.length,
    linkedToFixCount,
    withScriptCount,
    latestCount,
    categoryCount: categories.size
  };
};

export const matchWizardIssuesForFixKey = (
  issues: WizardIssueRecord[],
  fixKey: string,
  limit = 4
): WizardIssueRecord[] => {
  const key = fixKey.trim();
  if (!key || issues.length === 0) return [];
  const lowerKey = key.toLowerCase();

  return issues
    .map((issue) => {
      let score = 0;
      if (issue.mappedFixKeys.includes(key)) score += 100;
      else if (issue.mappedFixKeys.some((k) => k.toLowerCase() === lowerKey)) score += 90;
      if (issue.isLatest) score += 2;
      if (issue.script) score += 1;
      return { issue, score };
    })
    .filter((entry) => entry.score >= 90)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.issue);
};
