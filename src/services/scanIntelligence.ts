import { safeStorage } from '@/utils/safeStorage';
import { doesFixRequireReboot } from '@/services/rebootResumeService';
import type {
  BsodEventRecord,
  FullScanReport,
  ScanDepth,
  ScanDomainId,
  ScanHistoryEntry,
  ScanIssue,
  ScanSeverity
} from '@/services/windowsAutoScanner';

export type DiagnosticEventKind = 'update_error' | 'app_crash' | 'driver_fault';

export interface ExtractedDiagnosticEvent {
  id: string;
  kind: DiagnosticEventKind;
  code: string;
  source: string;
  timestamp: string;
  occurrenceCount: number;
  detailKo: string;
  detailEn: string;
  recommendedFixKey: string;
  severity: ScanSeverity;
}

export interface RootCauseClusterStep {
  order: number;
  stage: 1 | 2 | 3;
  fixKey: string;
  labelKo: string;
  labelEn: string;
  issueId?: string;
  safeToBatch: boolean;
  needsReboot: boolean;
  estimatedSec: number;
}

export type RootCauseCategoryKey =
  | 'update_stack'
  | 'gpu_bsod_power'
  | 'os_driver_crash'
  | 'network_dns'
  | 'peripherals_services'
  | 'storage_perf_shell'
  | 'security_policy';

export interface RootCauseCluster {
  id: string;
  categoryKey: RootCauseCategoryKey;
  titleKo: string;
  titleEn: string;
  reasonKo: string;
  reasonEn: string;
  severity: ScanSeverity;
  issueIds: string[];
  relatedCodes: string[];
  orderedFixSteps: RootCauseClusterStep[];
  safeBatchIssueIds: string[];
  totalEstimatedSec: number;
}

export interface ScanHistoryIssueSummary {
  id: string;
  domain: ScanDomainId;
  severity: ScanSeverity;
  titleKo: string;
  titleEn: string;
  recommendedFixKey: string;
}

export interface ScanComparisonDiff {
  baselineId: string;
  baselineTimestamp: string;
  baselineScore: number;
  scoreDelta: number;
  issueDelta: number;
  hasDetailedBaseline: boolean;
  resolvedIssues: ScanHistoryIssueSummary[];
  newIssueIds: string[];
  recurringIssueIds: string[];
}

export interface ScanProfile {
  id: string;
  nameKo: string;
  nameEn: string;
  depth: ScanDepth;
  domains: ScanDomainId[];
  isPreset: boolean;
}

const SCAN_PROFILES_STORAGE_KEY = 'ahbi_barofix_scan_profiles_v1';

const ALL_DOMAINS: ScanDomainId[] = [
  'update_store',
  'network_dns',
  'bsod_driver',
  'apps_runtime',
  'integrity_disk',
  'perf_power',
  'peripherals_audio',
  'security_shell'
];

const VALID_DOMAIN_SET = new Set<string>(ALL_DOMAINS);

const normalizeProfileDomains = (domains: unknown[]): ScanDomainId[] => {
  const out: ScanDomainId[] = [];
  const seen = new Set<ScanDomainId>();
  const push = (d: ScanDomainId) => {
    if (!seen.has(d)) {
      seen.add(d);
      out.push(d);
    }
  };
  for (const item of domains) {
    if (typeof item !== 'string') continue;
    if (VALID_DOMAIN_SET.has(item)) {
      push(item as ScanDomainId);
    } else if (item === 'service_net') {
      push('update_store');
      push('network_dns');
      push('peripherals_audio');
    } else if (item === 'integrity_boot') {
      push('bsod_driver');
      push('integrity_disk');
    }
  }
  return out;
};

export const BUILTIN_SCAN_PROFILE_PRESETS: ScanProfile[] = [
  {
    id: 'preset-full-deep',
    nameKo: '전체 정밀 감사',
    nameEn: 'Full Deep Audit',
    depth: 'deep',
    domains: [...ALL_DOMAINS],
    isPreset: true
  },
  {
    id: 'preset-quick-triage',
    nameKo: '긴급 응급 점검',
    nameEn: 'Quick Emergency Triage',
    depth: 'quick',
    domains: [...ALL_DOMAINS],
    isPreset: true
  },
  {
    id: 'preset-update-net',
    nameKo: '업데이트 · 네트워크 집중',
    nameEn: 'Update & Network Focus',
    depth: 'deep',
    domains: ['update_store', 'network_dns'],
    isPreset: true
  },
  {
    id: 'preset-bsod-code',
    nameKo: '블루스크린 코드 점검',
    nameEn: 'BSOD Stop Code Check',
    depth: 'deep',
    domains: ['bsod_driver'],
    isPreset: true
  },
  {
    id: 'preset-bsod-crash',
    nameKo: '블루스크린 · 드라이버 · 앱 충돌',
    nameEn: 'BSOD, Drivers & App Crashes',
    depth: 'deep',
    domains: ['bsod_driver', 'apps_runtime', 'integrity_disk'],
    isPreset: true
  },
  {
    id: 'preset-perf-periph',
    nameKo: '성능 · 전원 · 주변장치',
    nameEn: 'Perf, Power & Peripherals',
    depth: 'deep',
    domains: ['perf_power', 'peripherals_audio'],
    isPreset: true
  }
];

export const getCustomScanProfiles = (): ScanProfile[] => {
  try {
    const raw = safeStorage.getItem(SCAN_PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (p): p is ScanProfile =>
          Boolean(p && typeof p.id === 'string' && typeof p.nameKo === 'string' && Array.isArray(p.domains) && p.domains.length > 0)
      )
      .map((p) => {
        const normalized = normalizeProfileDomains(p.domains);
        return {
          ...p,
          domains: normalized.length > 0 ? normalized : [...ALL_DOMAINS],
          nameEn: p.nameEn || p.nameKo,
          depth: p.depth === 'quick' ? 'quick' : 'deep',
          isPreset: false
        };
      });
  } catch {
    return [];
  }
};

export const getScanProfiles = (): ScanProfile[] => {
  return [...BUILTIN_SCAN_PROFILE_PRESETS, ...getCustomScanProfiles()];
};

export const saveCustomScanProfile = (
  name: string,
  depth: ScanDepth,
  domains: ScanDomainId[]
): { profiles: ScanProfile[]; created: ScanProfile | null } => {
  const trimmed = name.trim();
  if (!trimmed || domains.length === 0) {
    return { profiles: getScanProfiles(), created: null };
  }
  const custom = getCustomScanProfiles();
  const created: ScanProfile = {
    id: `custom-${Date.now()}`,
    nameKo: trimmed,
    nameEn: trimmed,
    depth,
    domains: [...domains],
    isPreset: false
  };
  const nextCustom = [created, ...custom].slice(0, 8);
  safeStorage.setItem(SCAN_PROFILES_STORAGE_KEY, JSON.stringify(nextCustom));
  return { profiles: [...BUILTIN_SCAN_PROFILE_PRESETS, ...nextCustom], created };
};

export const deleteCustomScanProfile = (profileId: string): ScanProfile[] => {
  const nextCustom = getCustomScanProfiles().filter((p) => p.id !== profileId);
  safeStorage.setItem(SCAN_PROFILES_STORAGE_KEY, JSON.stringify(nextCustom));
  return [...BUILTIN_SCAN_PROFILE_PRESETS, ...nextCustom];
};

const severityWeight: Record<ScanSeverity, number> = {
  critical: 3,
  warning: 2,
  info: 1
};

const maxSeverity = (a: ScanSeverity, b: ScanSeverity): ScanSeverity =>
  severityWeight[a] >= severityWeight[b] ? a : b;

const classifyIssueCluster = (issue: ScanIssue): RootCauseCategoryKey => {
  const key = issue.recommendedFixKey;
  const id = issue.id;

  if (
    id.includes('wu_') ||
    id.includes('bits') ||
    id.includes('crypt') ||
    id.includes('pending_xml') ||
    id.includes('do_bloat') ||
    id.includes('store_cache') ||
    key === 'fixWindowsUpdate' ||
    key === 'clearWUCache' ||
    key === 'clearBitsQueue' ||
    key === 'clearCatroot2' ||
    key === 'fixWUPolicies' ||
    key === 'deletePendingXml' ||
    key === 'clearDeliveryOptCache' ||
    key === 'clearStoreCache' ||
    key === 'resetStore'
  ) {
    return 'update_stack';
  }

  if (
    id.includes('tdr') ||
    id.includes('sleep') ||
    id.includes('usb_suspend') ||
    id.includes('fast_startup') ||
    id.includes('dx_') ||
    id.includes('kernel_power_41') ||
    id.includes('0x00000116') ||
    id.includes('0x00000113') ||
    id.includes('0x00000119') ||
    id.includes('0x0000009f') ||
    id.includes('0x00000133') ||
    id.includes('0x00000124') ||
    id.includes('whea') ||
    id.includes('driver_lke') ||
    id.includes('gpu') ||
    key === 'fixSleepWakeBug' ||
    key === 'disableUsbSelectiveSuspend' ||
    key === 'disableFastStartup' ||
    key === 'clearDirectXCache' ||
    key === 'fixDisplayCache' ||
    key === 'restartDWM' ||
    key === 'resetPowerPlans'
  ) {
    return 'gpu_bsod_power';
  }

  if (
    id.includes('net_') ||
    id.includes('dns') ||
    id.includes('winhttp') ||
    id.includes('dhcp') ||
    id.includes('nla') ||
    id.includes('wlan') ||
    id.includes('gateway') ||
    id === 'chk_net_profile' ||
    id.includes('net_profile') ||
    id.includes('0x000000d1') ||
    key === 'flushDNS' ||
    key === 'clearARP' ||
    key === 'resetNetworkProfiles' ||
    key === 'resetWinHTTPProxy' ||
    key === 'resetNetwork' ||
    key === 'restartNetAdapters' ||
    key === 'fixNetworkIcon' ||
    key === 'fixWLANAutoConfig' ||
    key === 'resetHosts'
  ) {
    return 'network_dns';
  }

  if (
    issue.domain === 'peripherals_audio' ||
    id.includes('audio') ||
    id.includes('spooler') ||
    id.includes('bt_') ||
    id.includes('time_') ||
    id.includes('ime_') ||
    key === 'restartAudio' ||
    key === 'restartBluetooth' ||
    key === 'fixPrintSpooler' ||
    key === 'fixTimeSync' ||
    key === 'fixIME'
  ) {
    return 'peripherals_services';
  }

  if (
    id.startsWith('sec_') ||
    id.includes('driver_sig') ||
    id.includes('activation') ||
    key === 'fixDefender' ||
    key === 'restartWscsvc' ||
    key === 'fixFirewall' ||
    key === 'disableSmb1' ||
    key === 'fixTaskManager' ||
    key === 'resetSecPol' ||
    key === 'resetDefenderSigs' ||
    key === 'fixActivation'
  ) {
    return 'security_policy';
  }

  if (
    id.includes('dism') ||
    id.includes('wmi') ||
    id.includes('winre') ||
    id.includes('pnp') ||
    id.includes('app_crash') ||
    id.includes('event_burst') ||
    id.includes('bsod_') ||
    id.includes('msi_') ||
    id.includes('pagefile') ||
    id.includes('sched') ||
    id.includes('vss') ||
    id.includes('smart') ||
    key === 'sfc' ||
    key === 'dism' ||
    key === 'fixWinRE' ||
    key === 'fixPnP' ||
    key === 'driverUpdate' ||
    key === 'resetWMI' ||
    key === 'appRepair' ||
    key === 'reRegisterApps' ||
    key === 'killMsiExec' ||
    key === 'clearPagefileOnShutdown' ||
    key === 'restartTaskScheduler' ||
    key === 'restartVSS' ||
    key === 'enableMinidump' ||
    key === 'clearCrashDumps'
  ) {
    return 'os_driver_crash';
  }

  return 'storage_perf_shell';
};

const CLUSTER_METADATA: Record<
  RootCauseCategoryKey,
  {
    titleKo: string;
    titleEn: string;
    baseReasonKo: string;
    baseReasonEn: string;
  }
> = {
  update_stack: {
    titleKo: 'Windows 업데이트 · 전송 큐 · 서명 저장소 연쇄 장애',
    titleEn: 'Windows Update Stack & Delivery Pipeline Faults',
    baseReasonKo:
      '업데이트 정책 잠금, BITS 전송 큐 적체, CryptSvc/Catroot2 서명 및 SoftwareDistribution 캐시 손상은 동일한 업데이트 실패 코드(0x800...)를 연쇄 유발합니다.',
    baseReasonEn:
      'Update policy locks, stalled BITS jobs, Catroot2 signature issues, and bloated download caches co-occur to trigger 0x800... Windows Update failures.'
  },
  gpu_bsod_power: {
    titleKo: 'GPU 드라이버 타임아웃 · 절전 복귀 · 전원 상태 불안정',
    titleEn: 'GPU Timeout, Sleep-Wake & Power State Instability',
    baseReasonKo:
      '그래픽 드라이버 응답 지연(LiveKernelEvent 141 / TDR), 절전 모드 복귀 충돌, USB 선택적 절전 및 구형 셰이더 캐시가 겹치면 블랙스크린이나 BSOD가 발생합니다.',
    baseReasonEn:
      'Display driver TDR stalls, aggressive USB/power sleep policies, and stale DirectX shaders compound into black screens and BSOD crashes.'
  },
  os_driver_crash: {
    titleKo: 'OS 구성 요소 · 장치 드라이버(PnP) · 응용프로그램 충돌',
    titleEn: 'OS Integrity, PnP Driver & Application Crash Chain',
    baseReasonKo:
      '손상된 시스템 구성 요소(DISM/SFC), PnP 장치 드라이버 오류, 과다한 가상 메모리/설치 잠금이 겹치면 앱 강제 종료(Event 1000)와 커널 예외가 동반됩니다.',
    baseReasonEn:
      'Corrupted OS component stores, PnP driver errors, and memory/installer locks frequently manifest together as Event 1000 app crashes and kernel faults.'
  },
  network_dns: {
    titleKo: '네트워크 어댑터 · DNS 해석 · WinHTTP 프록시 경로 장애',
    titleEn: 'Network Adapter, DNS Resolution & Proxy Stack Faults',
    baseReasonKo:
      'DNS 캐시 지연, WinHTTP 수동 프록시 잔재, 어댑터 드라이버 오류 및 NLA/DHCP 중단은 인터넷 연결 끊김과 온라인 업데이트 실패의 공통 원인입니다.',
    baseReasonEn:
      'Stale DNS caches, leftover WinHTTP proxies, adapter errors, and NLA/DHCP failures combine to break connectivity and cloud sync.'
  },
  peripherals_services: {
    titleKo: '오디오 · 블루투스 · 프린터 · 입력기(IME) 주변장치 서비스 중단',
    titleEn: 'Audio, Bluetooth, Printer Spooler & Input Service Faults',
    baseReasonKo:
      'Audiosrv, Bluetooth, Spooler, 시간 동기화(w32time) 또는 IME 입력 서비스가 중지되거나 대기열이 정체되면 소리·출력·무선 주변장치 및 한/영 입력이 멈춥니다.',
    baseReasonEn:
      'Stopped Audio, Bluetooth, Spooler, Time Sync, or IME services disrupt sound output, wireless peripherals, printing, and text input.'
  },
  storage_perf_shell: {
    titleKo: '시스템 셸(탐색기) · 캐시 비대화 · 시작/디스크 병목',
    titleEn: 'Shell Stability, Cache Bloat & Startup/Disk Bottlenecks',
    baseReasonKo:
      '임시·덤프·썸네일/아이콘 캐시 누적과 백그라운드 시작 부하가 겹치면 탐색기 응답 없음, 부팅 지연 및 전반적 체감 속도 저하를 유발합니다.',
    baseReasonEn:
      'Accumulated temp/dump/thumbnail/icon caches combined with startup load degrade Explorer responsiveness and boot times.'
  },
  security_policy: {
    titleKo: '보안 센터 · Defender 보호 · 시스템 정책 차단',
    titleEn: 'Security Center, Defender & System Policy Restrictions',
    baseReasonKo:
      'Defender 실시간 보호 중단, 방화벽/보안센터 비활성, 구형 SMBv1 허용 또는 UAC/작업 관리자 정책 차단은 악성코드 노출 및 앱 권한 오류를 초래합니다.',
    baseReasonEn:
      'Disabled Defender/Firewall services, legacy SMBv1 exposure, or locked UAC/Task Manager policies compromise protection and break modern apps.'
  }
};

const computeStageForIssue = (issue: ScanIssue): 1 | 2 | 3 => {
  if (!issue.safeToBatch || issue.needsReboot || doesFixRequireReboot(issue.recommendedFixKey)) return 3;
  if ((issue.estimatedSec || 5) <= 6) return 1;
  return 2;
};

export const buildRootCauseClusters = (
  issues: ScanIssue[],
  bsodEvents: BsodEventRecord[],
  diagnosticEvents: ExtractedDiagnosticEvent[]
): RootCauseCluster[] => {
  if (issues.length === 0 && bsodEvents.length === 0 && diagnosticEvents.length === 0) {
    return [];
  }

  const buckets = new Map<
    RootCauseCategoryKey,
    {
      issues: ScanIssue[];
      codes: Set<string>;
      severity: ScanSeverity;
    }
  >();

  const ensureBucket = (key: RootCauseCategoryKey) => {
    let b = buckets.get(key);
    if (!b) {
      b = { issues: [], codes: new Set<string>(), severity: 'info' };
      buckets.set(key, b);
    }
    return b;
  };

  for (const issue of issues) {
    const cat = classifyIssueCluster(issue);
    const b = ensureBucket(cat);
    b.issues.push(issue);
    b.severity = maxSeverity(b.severity, issue.severity);
  }

  for (const bsod of bsodEvents) {
    let cat: RootCauseCategoryKey = 'os_driver_crash';
    if (
      ['0x00000116', '0x00000113', '0x00000119', '0x0000009F', '0x00000133', '0x00000124'].includes(bsod.code)
    ) {
      cat = 'gpu_bsod_power';
    } else if (bsod.code === '0x000000D1') {
      cat = 'network_dns';
    }
    const b = ensureBucket(cat);
    b.codes.add(`${bsod.code} (${bsod.symbol})`);
    b.severity = maxSeverity(b.severity, bsod.severity);
  }

  for (const evt of diagnosticEvents) {
    let cat: RootCauseCategoryKey = 'os_driver_crash';
    if (evt.kind === 'update_error') {
      cat = 'update_stack';
    } else if (evt.kind === 'driver_fault') {
      const upper = `${evt.code} ${evt.source} ${evt.detailEn}`.toUpperCase();
      if (upper.includes('141') || upper.includes('117') || upper.includes('DISPLAY') || upper.includes('GPU') || upper.includes('TDR')) {
        cat = 'gpu_bsod_power';
      } else if (upper.includes('NET') || upper.includes('WIFI') || upper.includes('WLAN') || upper.includes('ETHERNET')) {
        cat = 'network_dns';
      } else {
        cat = 'os_driver_crash';
      }
    } else if (evt.kind === 'app_crash') {
      const upper = `${evt.source} ${evt.detailEn}`.toUpperCase();
      if (upper.includes('EXPLORER') || upper.includes('STARTMENU') || upper.includes('SHELLEXPERIENCE')) {
        cat = 'storage_perf_shell';
      } else {
        cat = 'os_driver_crash';
      }
    }
    const b = ensureBucket(cat);
    b.codes.add(`${evt.code} (${evt.source})`);
    b.severity = maxSeverity(b.severity, evt.severity);
  }

  const clusters: RootCauseCluster[] = [];

  buckets.forEach((bucket, catKey) => {
    if (bucket.issues.length === 0 && bucket.codes.size === 0) return;

    const meta = CLUSTER_METADATA[catKey];
    const sortedIssues = [...bucket.issues].sort((a, b) => {
      const stA = computeStageForIssue(a);
      const stB = computeStageForIssue(b);
      if (stA !== stB) return stA - stB;
      return (a.estimatedSec || 5) - (b.estimatedSec || 5);
    });

    const seenKeys = new Set<string>();
    const orderedFixSteps: RootCauseClusterStep[] = [];
    const safeBatchIssueIds: string[] = [];

    sortedIssues.forEach((iss) => {
      const stage = computeStageForIssue(iss);
      if (iss.safeToBatch && !iss.policyLocked && !safeBatchIssueIds.includes(iss.id)) {
        safeBatchIssueIds.push(iss.id);
      }
      if (!seenKeys.has(iss.recommendedFixKey)) {
        seenKeys.add(iss.recommendedFixKey);
        orderedFixSteps.push({
          order: orderedFixSteps.length + 1,
          stage,
          fixKey: iss.recommendedFixKey,
          labelKo: iss.titleKo,
          labelEn: iss.titleEn,
          issueId: iss.id,
          safeToBatch: iss.safeToBatch,
          needsReboot: Boolean(iss.needsReboot || doesFixRequireReboot(iss.recommendedFixKey)),
          estimatedSec: iss.estimatedSec || 5
        });
      }
    });

    // If a cluster only had diagnostic events / BSOD codes without a mapped ScanIssue, derive a recommended step from diagnosticEvents
    if (orderedFixSteps.length === 0) {
      const matchingEvts = diagnosticEvents.filter((evt) => {
        if (catKey === 'update_stack') return evt.kind === 'update_error';
        if (catKey === 'gpu_bsod_power') return evt.kind === 'driver_fault';
        return true;
      });
      matchingEvts.slice(0, 2).forEach((evt) => {
        if (!seenKeys.has(evt.recommendedFixKey)) {
          seenKeys.add(evt.recommendedFixKey);
          const evtNeedsReboot = doesFixRequireReboot(evt.recommendedFixKey);
          orderedFixSteps.push({
            order: orderedFixSteps.length + 1,
            stage: evtNeedsReboot ? 3 : 2,
            fixKey: evt.recommendedFixKey,
            labelKo: `${evt.source} (${evt.code}) 복구`,
            labelEn: `Remediate ${evt.source} (${evt.code})`,
            safeToBatch: !evtNeedsReboot,
            needsReboot: evtNeedsReboot,
            estimatedSec: 6
          });
        }
      });
    }

    const codeList = Array.from(bucket.codes).slice(0, 4);
    const totalEstimatedSec = orderedFixSteps.reduce((acc, s) => acc + s.estimatedSec, 0);

    const reasonKo =
      codeList.length > 0
        ? `${meta.baseReasonKo} (감지 코드: ${codeList.join(', ')})`
        : meta.baseReasonKo;
    const reasonEn =
      codeList.length > 0
        ? `${meta.baseReasonEn} (Codes: ${codeList.join(', ')})`
        : meta.baseReasonEn;

    clusters.push({
      id: `cluster-${catKey}`,
      categoryKey: catKey,
      titleKo: meta.titleKo,
      titleEn: meta.titleEn,
      reasonKo,
      reasonEn,
      severity: bucket.severity,
      issueIds: sortedIssues.map((i) => i.id),
      relatedCodes: codeList,
      orderedFixSteps,
      safeBatchIssueIds,
      totalEstimatedSec
    });
  });

  return clusters.sort((a, b) => {
    const sevDiff = severityWeight[b.severity] - severityWeight[a.severity];
    if (sevDiff !== 0) return sevDiff;
    return b.issueIds.length - a.issueIds.length;
  });
};

export const computeScanComparisonDiff = (
  report: FullScanReport,
  baselineEntry: ScanHistoryEntry | null
): ScanComparisonDiff | null => {
  if (!baselineEntry || baselineEntry.id === report.id) {
    return null;
  }

  const scoreDelta = report.overallHealthScore - baselineEntry.overallHealthScore;
  const issueDelta = report.issues.length - baselineEntry.issueCount;

  const baselineSummaries = Array.isArray(baselineEntry.issueSummaries)
    ? baselineEntry.issueSummaries
    : null;

  if (!baselineSummaries) {
    return {
      baselineId: baselineEntry.id,
      baselineTimestamp: baselineEntry.timestamp,
      baselineScore: baselineEntry.overallHealthScore,
      scoreDelta,
      issueDelta,
      hasDetailedBaseline: false,
      resolvedIssues: [],
      newIssueIds: [],
      recurringIssueIds: []
    };
  }

  const currentDomainSet = new Set(report.selectedDomains);
  const currentIssueIdSet = new Set(report.issues.map((i) => i.id));
  const baselineIdSet = new Set(baselineSummaries.map((i) => i.id));

  // Only count an issue as resolved if its domain was actually covered in the current scan
  const resolvedIssues = baselineSummaries.filter(
    (b) => currentDomainSet.has(b.domain) && !currentIssueIdSet.has(b.id)
  );

  // Only classify current issues as "new" vs "recurring" if the baseline also scanned that domain
  const baselineDomainSet = baselineEntry.selectedDomains
    ? new Set(baselineEntry.selectedDomains)
    : null;

  const newIssueIds: string[] = [];
  const recurringIssueIds: string[] = [];

  for (const iss of report.issues) {
    if (baselineDomainSet && !baselineDomainSet.has(iss.domain)) {
      continue;
    }
    if (baselineIdSet.has(iss.id)) {
      recurringIssueIds.push(iss.id);
    } else {
      newIssueIds.push(iss.id);
    }
  }

  return {
    baselineId: baselineEntry.id,
    baselineTimestamp: baselineEntry.timestamp,
    baselineScore: baselineEntry.overallHealthScore,
    scoreDelta,
    issueDelta,
    hasDetailedBaseline: true,
    resolvedIssues,
    newIssueIds,
    recurringIssueIds
  };
};
