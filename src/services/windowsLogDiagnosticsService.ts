import { systemApi } from '@/services/systemApi';
import { doesFixRequireReboot } from '@/services/rebootResumeService';
import type { ExtractedDiagnosticEvent } from '@/services/scanIntelligence';
import type {
  CheckStatus,
  ScanCheckDetail,
  ScanDepth,
  ScanDomainId,
  ScanIssue
} from '@/services/windowsAutoScanner';
import type { PreviewProbeSpec } from '@/services/previewProbeCatalog';

export interface ExtendedLogProbeMeta {
  checkId: string;
  domain: ScanDomainId;
  labelKo: string;
  labelEn: string;
  sourcePath: string;
  supportsOffline: boolean;
  recommendedFixKey: string;
}

export interface ExtendedLogScanBundle {
  checks: ScanCheckDetail[];
  issues: ScanIssue[];
  diagnosticEvents: ExtractedDiagnosticEvent[];
  historicalExcludedCount?: number;
}

export const sanitizeWinDrivePrefix = (rawDrive?: string): string => {
  const m = String(rawDrive || '')
    .trim()
    .toUpperCase()
    .match(/^([A-Z]):?\\*$/);
  return m ? `${m[1]}:` : 'C:';
};

const safeExtractJson = (raw?: string): Record<string, any> | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return null;
  try {
    const parsed = JSON.parse(trimmed.slice(start, end + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const clampInt = (value: unknown, max = 100000): number => {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(Math.floor(n), max);
};

const clampNum = (value: unknown, max = 1000000): number => {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(Math.round(n * 10) / 10, max);
};

const cleanSnippet = (value: unknown, maxLen = 140): string =>
  String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);

const psCutoffPrelude = (varName: string, isoCutoff?: string | null): string => {
  if (!isoCutoff) return `${varName} = $null`;
  const safeIso = isoCutoff.replace(/[^0-9T:.\-+Zz]/g, '');
  if (!safeIso) return `${varName} = $null`;
  return `${varName} = try { [DateTimeOffset]::Parse("${safeIso}", [System.Globalization.CultureInfo]::InvariantCulture).LocalDateTime } catch { $null }`;
};

const makeIssue = (params: {
  id: string;
  domain: ScanDomainId;
  severity: ScanIssue['severity'];
  titleKo: string;
  titleEn: string;
  evidenceKo: string;
  evidenceEn: string;
  impactKo: string;
  impactEn: string;
  recommendedFixKey: string;
  safeToBatch?: boolean;
  estimatedSec?: number;
}): ScanIssue => ({
  id: params.id,
  domain: params.domain,
  severity: params.severity,
  titleKo: params.titleKo,
  titleEn: params.titleEn,
  evidenceKo: params.evidenceKo,
  evidenceEn: params.evidenceEn,
  impactKo: params.impactKo,
  impactEn: params.impactEn,
  recommendedFixKey: params.recommendedFixKey,
  needsReboot: doesFixRequireReboot(params.recommendedFixKey),
  safeToBatch: params.safeToBatch ?? true,
  estimatedSec: params.estimatedSec ?? 8
});

/**
 * Pure TypeScript parsers for Windows-recorded log files (exported for unit tests).
 */
export interface ParsedSrtTrailResult {
  errorCount: number;
  rootCause: string;
  errorCode: string;
}

export const parseSrtTrailText = (text: string): ParsedSrtTrailResult => {
  if (!text) return { errorCount: 0, rootCause: '', errorCode: '' };
  let errorCount = 0;
  let rootCause = '';
  let errorCode = '';
  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const isRootCause = /^(?:Root cause found|근본 원인 발견)\s*[:：]\s*(.*)$/i.exec(line);
    if (isRootCause) {
      errorCount += 1;
      if (!rootCause && isRootCause[1]) rootCause = cleanSnippet(isRootCause[1], 120);
      continue;
    }
    const errCodeLine = /^(?:Error code|오류 코드)\s*=\s*(0x[0-9a-fA-F]+)\b/i.exec(line);
    if (errCodeLine) {
      const code = errCodeLine[1].toLowerCase();
      if (!/^0x0+$/.test(code)) {
        errorCount += 1;
        if (!errorCode) errorCode = code;
      }
      continue;
    }
    if (!rootCause && /\b(?:boot critical file|corrupt|unable to load|missing|손상|누락)\b/i.test(line)) {
      rootCause = cleanSnippet(line, 120);
    }
  }
  return { errorCount, rootCause, errorCode };
};

export interface ParsedNtbtlogResult {
  notLoadedCount: number;
  sampleDrivers: string[];
}

export const parseNtbtlogText = (text: string): ParsedNtbtlogResult => {
  if (!text) return { notLoadedCount: 0, sampleDrivers: [] };
  const unique = new Set<string>();
  let count = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!/BOOTLOG_NOT_LOADED/i.test(line)) continue;
    count += 1;
    const driver = line.replace(/^.*BOOTLOG_NOT_LOADED\s+/i, '').trim();
    if (driver && unique.size < 4) {
      unique.add(cleanSnippet(driver, 60));
    }
  }
  return { notLoadedCount: count, sampleDrivers: Array.from(unique) };
};

export interface ParsedDismLogResult {
  errorCount: number;
  lastErrorCode: string;
  sampleLine: string;
}

export const parseDismLogText = (text: string): ParsedDismLogResult => {
  if (!text) return { errorCount: 0, lastErrorCode: '', sampleLine: '' };
  let errorCount = 0;
  let lastErrorCode = '';
  let sampleLine = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!/\bError\b/i.test(line)) continue;
    if (/HRESULT=0x0+\b|Error:\s*0\b/i.test(line)) continue;
    if (/,\s*Error\s+|DISM\s+.*Error|0x800[0-9a-fA-F]{5}|0x8024[0-9a-fA-F]{4}/i.test(line)) {
      errorCount += 1;
      sampleLine = cleanSnippet(line.replace(/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2},\s*/i, ''), 120);
      const codeMatch = /(0x[8c][0-9a-fA-F]{7})/i.exec(line);
      if (codeMatch) lastErrorCode = codeMatch[1].toLowerCase();
    }
  }
  return { errorCount, lastErrorCode, sampleLine };
};

export interface ParsedCompatDataResult {
  blockerCount: number;
  sampleBlockers: string[];
}

export const parseCompatDataXml = (xml: string): ParsedCompatDataResult => {
  if (!xml) return { blockerCount: 0, sampleBlockers: [] };
  const blockers = new Set<string>();
  const tagRe = /<(?:Program|DriverPackage|Device)\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(xml)) !== null) {
    const attrs = m[1];
    if (!/BlockType\s*=\s*"(?:Hard|Soft|Dismissible|Warning)"|BlockingType\s*=\s*"Hard"/i.test(attrs)) {
      if (!/BlockingType\s*=\s*"[^"]+"/i.test(attrs) || /BlockingType\s*=\s*"None"/i.test(attrs)) {
        continue;
      }
    }
    const nameMatch = /(?:Name|BinaryName|Inf)\s*=\s*"([^"]+)"/i.exec(attrs);
    if (nameMatch?.[1]) {
      blockers.add(cleanSnippet(nameMatch[1], 60));
    } else if (blockers.size < 6) {
      blockers.add('호환성 차단 항목');
    }
    if (blockers.size >= 8) break;
  }
  return { blockerCount: blockers.size, sampleBlockers: Array.from(blockers).slice(0, 4) };
};

export interface ParsedSetupActResult {
  errorCount: number;
  lastErrorCode: string;
  sampleLine: string;
}

export const parseSetupActLogText = (text: string): ParsedSetupActResult => {
  if (!text) return { errorCount: 0, lastErrorCode: '', sampleLine: '' };
  let errorCount = 0;
  let lastErrorCode = '';
  let sampleLine = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!/,\s*Error\s+/i.test(line)) continue;
    errorCount += 1;
    sampleLine = cleanSnippet(line.replace(/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2},\s*Error\s+/i, ''), 120);
    const codeMatch = /(0x[8c][0-9a-fA-F]{7})/i.exec(line);
    if (codeMatch) lastErrorCode = codeMatch[1].toLowerCase();
  }
  return { errorCount, lastErrorCode, sampleLine };
};

export interface ParsedBlueBoxResult {
  errorCount: number;
  lastErrorCode: string;
  sampleLine: string;
}

export const parseBlueBoxLogText = (text: string): ParsedBlueBoxResult => {
  if (!text) return { errorCount: 0, lastErrorCode: '', sampleLine: '' };
  let errorCount = 0;
  let lastErrorCode = '';
  let sampleLine = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!/\b(?:Error|Failed|hr=0x[8c])/i.test(line)) continue;
    errorCount += 1;
    sampleLine = cleanSnippet(line, 120);
    const codeMatch = /(0x[8c][0-9a-fA-F]{7})/i.exec(line);
    if (codeMatch) lastErrorCode = codeMatch[1].toLowerCase();
  }
  return { errorCount, lastErrorCode, sampleLine };
};

export interface ParsedReportWerResult {
  appName: string;
  faultModule: string;
  exceptionCode: string;
  eventType: string;
}

export const parseReportWerText = (text: string): ParsedReportWerResult => {
  if (!text) return { appName: '', faultModule: '', exceptionCode: '', eventType: '' };
  let appName = '';
  let faultModule = '';
  let exceptionCode = '';
  let eventType = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('EventType=')) {
      eventType = cleanSnippet(line.slice('EventType='.length), 48);
    } else if (line.startsWith('AppName=')) {
      appName = cleanSnippet(line.slice('AppName='.length), 64);
    } else if (/^NsAppName=/i.test(line) && !appName) {
      appName = cleanSnippet(line.split('=')[1], 64);
    } else if (/^Sig\[0\]\.Value=/i.test(line) && !appName) {
      appName = cleanSnippet(line.split('=').slice(1).join('='), 64);
    } else if (/^Sig\[3\]\.Value=/i.test(line) && !faultModule) {
      faultModule = cleanSnippet(line.split('=').slice(1).join('='), 64);
    } else if (/^Sig\[6\]\.Value=/i.test(line) && !exceptionCode) {
      exceptionCode = cleanSnippet(line.split('=').slice(1).join('='), 24);
    } else if (/^FriendlyEventName=/i.test(line) && !eventType) {
      eventType = cleanSnippet(line.split('=').slice(1).join('='), 48);
    }
  }
  return { appName, faultModule, exceptionCode, eventType };
};

export interface ParsedNetSetupLogResult {
  errorCount: number;
  lastErrorCode: string;
  sampleLine: string;
}

export const parseNetSetupLogText = (text: string): ParsedNetSetupLogResult => {
  if (!text) return { errorCount: 0, lastErrorCode: '', sampleLine: '' };
  let errorCount = 0;
  let lastErrorCode = '';
  let sampleLine = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!/(?:0x[0-9a-fA-F]{3,8}|failed|NetpCompleteOfflineDomainJoin|status\s*[:=]\s*(?!0x0+\b|0\b))/i.test(line)) {
      continue;
    }
    if (/NetpGetComputerObjectDn|successfully/i.test(line)) continue;
    if (/\bstatus\s*[:=]\s*(?:0x0+|0)\b/i.test(line) && !/(?:failed|error)/i.test(line)) continue;
    if (/(?:failed|error|0x[1-9a-f][0-9a-f]{2,7}|status\s*[:=]\s*0x[1-9a-f])/i.test(line)) {
      errorCount += 1;
      sampleLine = cleanSnippet(line, 120);
      const codeMatch = /(0x[0-9a-fA-F]{3,8})/i.exec(line);
      if (codeMatch && !/^0x0+$/i.test(codeMatch[1])) {
        lastErrorCode = codeMatch[1].toLowerCase();
      }
    }
  }
  return { errorCount, lastErrorCode, sampleLine };
};

export interface ParsedPowerCfgHtmlResult {
  energyErrors: number;
  energyWarnings: number;
  batteryHealthPct: number | null;
  sleepRedSessions: number;
}

export const parsePowerCfgReportHtml = (
  html: string,
  kind: 'energy' | 'battery' | 'sleepstudy'
): ParsedPowerCfgHtmlResult => {
  const out: ParsedPowerCfgHtmlResult = {
    energyErrors: 0,
    energyWarnings: 0,
    batteryHealthPct: null,
    sleepRedSessions: 0
  };
  if (!html) return out;
  if (kind === 'energy') {
    const errMatch = /(\d+)\s*(?:개(?:의)?\s*)?(?:Errors?|오류)/i.exec(html);
    const warnMatch = /(\d+)\s*(?:개(?:의)?\s*)?(?:Warnings?|경고)/i.exec(html);
    if (errMatch) out.energyErrors = clampInt(errMatch[1], 500);
    if (warnMatch) out.energyWarnings = clampInt(warnMatch[1], 500);
  } else if (kind === 'battery') {
    const designMatch = /(?:DESIGN\s+CAPACITY|설계\s*용량)[\s\S]{0,160}?([\d,]+)\s*mWh/i.exec(html);
    const fullMatch = /(?:FULL\s+CHARGE\s+CAPACITY|전체\s*충전\s*용량)[\s\S]{0,160}?([\d,]+)\s*mWh/i.exec(html);
    if (designMatch && fullMatch) {
      const design = Number(designMatch[1].replace(/,/g, ''));
      const full = Number(fullMatch[1].replace(/,/g, ''));
      if (design > 0 && full > 0) {
        out.batteryHealthPct = Math.min(100, Math.round((full / design) * 100));
      }
    }
  } else if (kind === 'sleepstudy') {
    const redMatches = html.match(/class="[^"]*sleep-state-red[^"]*"|high-activity|excessive-drain/gi);
    out.sleepRedSessions = redMatches ? Math.min(redMatches.length, 200) : 0;
  }
  return out;
};

/**
 * Metadata & preview catalog for all 18 newly integrated Windows-recorded log sources (deepOnly: true).
 */
export const EXTENDED_LOG_PROBES: ExtendedLogProbeMeta[] = [
  // update_store (4)
  {
    checkId: 'chk_setup_evtx_log',
    domain: 'update_store',
    labelKo: 'Setup 이벤트 채널 (KB 설치 · 롤백 이력, 심층)',
    labelEn: 'Setup Event Channel (KB Install / Rollback, Deep)',
    sourcePath: 'Windows\\System32\\winevt\\Logs\\Setup.evtx',
    supportsOffline: true,
    recommendedFixKey: 'fixWindowsUpdate'
  },
  {
    checkId: 'chk_panther_compat_log',
    domain: 'update_store',
    labelKo: 'Panther setupact.log · CompatData*.xml 호환성 차단 (심층)',
    labelEn: 'Panther setupact.log & CompatData*.xml Blockers (Deep)',
    sourcePath: '$WINDOWS.~BT\\Sources\\Panther\\CompatData*.xml',
    supportsOffline: true,
    recommendedFixKey: 'fixWindowsUpdate'
  },
  {
    checkId: 'chk_mosetup_wu_etl',
    domain: 'update_store',
    labelKo: 'MoSetup BlueBox.log · WindowsUpdate ETL 기록 (심층)',
    labelEn: 'MoSetup BlueBox.log & WindowsUpdate ETL Logs (Deep)',
    sourcePath: 'Windows\\Logs\\MoSetup\\BlueBox.log',
    supportsOffline: true,
    recommendedFixKey: 'clearWUCache'
  },
  {
    checkId: 'chk_bits_operational_log',
    domain: 'update_store',
    labelKo: 'BITS-Client/Operational 다운로드 전송 오류 로그 (심층)',
    labelEn: 'BITS-Client/Operational Transfer Error Log (Deep)',
    sourcePath: 'Microsoft-Windows-BITS-Client/Operational',
    supportsOffline: true,
    recommendedFixKey: 'clearBitsQueue'
  },

  // network_dns (2)
  {
    checkId: 'chk_netsetup_log',
    domain: 'network_dns',
    labelKo: 'NetSetup.LOG 도메인 가입 · 이름 변경 오류 (심층)',
    labelEn: 'NetSetup.LOG Domain Join & Rename Log (Deep)',
    sourcePath: 'Windows\\debug\\NetSetup.LOG',
    supportsOffline: true,
    recommendedFixKey: 'netReset'
  },
  {
    checkId: 'chk_wlan_operational_log',
    domain: 'network_dns',
    labelKo: 'WLAN-AutoConfig/Operational Wi-Fi 인증 · 끊김 로그 (심층)',
    labelEn: 'WLAN-AutoConfig/Operational Disconnect Log (Deep)',
    sourcePath: 'Microsoft-Windows-WLAN-AutoConfig/Operational',
    supportsOffline: true,
    recommendedFixKey: 'netReset'
  },

  // bsod_driver (2)
  {
    checkId: 'chk_ntbtlog_boot_drivers',
    domain: 'bsod_driver',
    labelKo: 'ntbtlog.txt 부팅 로깅 드라이버 실패 (심층)',
    labelEn: 'ntbtlog.txt Boot Driver Load Failures (Deep)',
    sourcePath: 'Windows\\ntbtlog.txt',
    supportsOffline: true,
    recommendedFixKey: 'enableMinidump'
  },
  {
    checkId: 'chk_codeintegrity_log',
    domain: 'bsod_driver',
    labelKo: 'CodeIntegrity/Operational 서명 · HVCI 차단 드라이버 (심층)',
    labelEn: 'CodeIntegrity/Operational Signature & HVCI Blocks (Deep)',
    sourcePath: 'Microsoft-Windows-CodeIntegrity/Operational',
    supportsOffline: true,
    recommendedFixKey: 'sfc'
  },

  // apps_runtime (2)
  {
    checkId: 'chk_wer_report_content',
    domain: 'apps_runtime',
    labelKo: 'WER Report.wer 충돌 모듈 · 예외 코드 분석 (심층)',
    labelEn: 'WER Report.wer Fault Module & Exception Parser (Deep)',
    sourcePath: 'ProgramData\\Microsoft\\Windows\\WER\\ReportArchive\\*\\Report.wer',
    supportsOffline: true,
    recommendedFixKey: 'clearWER'
  },
  {
    checkId: 'chk_reliability_records',
    domain: 'apps_runtime',
    labelKo: '신뢰성 모니터 (Win32_ReliabilityRecords 14일 이력, 심층)',
    labelEn: 'Reliability Monitor (Win32_ReliabilityRecords 14d, Deep)',
    sourcePath: 'Win32_ReliabilityRecords',
    supportsOffline: false,
    recommendedFixKey: 'clearWER'
  },

  // integrity_disk (4)
  {
    checkId: 'chk_srttrail_log',
    domain: 'integrity_disk',
    labelKo: 'SrtTrail.txt 시동 복구 실패 원인 문서 (심층)',
    labelEn: 'SrtTrail.txt Startup Repair Failure Log (Deep)',
    sourcePath: 'Windows\\System32\\LogFiles\\Srt\\SrtTrail.txt',
    supportsOffline: true,
    recommendedFixKey: 'fixWinRE'
  },
  {
    checkId: 'chk_dism_log_file',
    domain: 'integrity_disk',
    labelKo: 'DISM dism.log 실패 코드 · 패키지 오류 로그 (심층)',
    labelEn: 'DISM dism.log Failure Codes & Package Errors (Deep)',
    sourcePath: 'Windows\\Logs\\DISM\\dism.log',
    supportsOffline: true,
    recommendedFixKey: 'dism'
  },
  {
    checkId: 'chk_kernel_boot_log',
    domain: 'integrity_disk',
    labelKo: 'Kernel-Boot/Operational 부팅 모드 · 빠른 시작 오류 (심층)',
    labelEn: 'Kernel-Boot/Operational Boot Mode & Fast Startup (Deep)',
    sourcePath: 'Microsoft-Windows-Kernel-Boot/Operational',
    supportsOffline: true,
    recommendedFixKey: 'fixWinRE'
  },
  {
    checkId: 'chk_wininit_chkdsk_log',
    domain: 'integrity_disk',
    labelKo: 'Wininit / chkdsk 재부팅 디스크 검사 로그 (심층)',
    labelEn: 'Wininit / Chkdsk Boot-Time Disk Check Log (Deep)',
    sourcePath: 'Application.evtx (Wininit ID 1001)',
    supportsOffline: true,
    recommendedFixKey: 'sfc'
  },

  // perf_power (1)
  {
    checkId: 'chk_powercfg_and_srum',
    domain: 'perf_power',
    labelKo: 'powercfg 리포트 파싱 · SRUDB.dat 자원 사용 기록 (심층)',
    labelEn: 'powercfg Reports & SRUDB.dat Resource Log (Deep)',
    sourcePath: 'Windows\\System32\\sru\\SRUDB.dat',
    supportsOffline: true,
    recommendedFixKey: 'fixSleepWakeBug'
  },

  // peripherals_audio (1)
  {
    checkId: 'chk_dsm_pnp_config_log',
    domain: 'peripherals_audio',
    labelKo: 'DeviceSetupManager · Kernel-PnP 장치 설치 오류 (심층)',
    labelEn: 'DeviceSetupManager & Kernel-PnP Config Log (Deep)',
    sourcePath: 'Microsoft-Windows-DeviceSetupManager/Admin',
    supportsOffline: true,
    recommendedFixKey: 'fixPnP'
  },

  // security_shell (2)
  {
    checkId: 'chk_defender_operational_log',
    domain: 'security_shell',
    labelKo: 'Windows Defender/Operational 탐지 · 보호 중단 로그 (심층)',
    labelEn: 'Windows Defender/Operational Detection & Stops (Deep)',
    sourcePath: 'Microsoft-Windows-Windows Defender/Operational',
    supportsOffline: true,
    recommendedFixKey: 'fixDefender'
  },
  {
    checkId: 'chk_task_security_audit_log',
    domain: 'security_shell',
    labelKo: 'TaskScheduler 실패 · Security.evtx 로그인 실패 건수 (심층)',
    labelEn: 'TaskScheduler Failures & Security Logon Audit Counts (Deep)',
    sourcePath: 'Windows\\System32\\winevt\\Logs\\Security.evtx',
    supportsOffline: true,
    recommendedFixKey: 'repairServices'
  }
];

export const EXTENDED_LOG_PREVIEW_SPECS: PreviewProbeSpec[] = [
  {
    domain: 'update_store',
    checkId: 'chk_setup_evtx_log',
    labelKo: 'Setup 이벤트 채널 (KB 설치 · 롤백 이력, 심층)',
    labelEn: 'Setup Event Channel (KB Install / Rollback, Deep)',
    healthyMeasuredKo: '실패·롤백 없음',
    healthyMeasuredEn: 'No KB failures or rollbacks',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_panther_compat_log',
    labelKo: 'Panther setupact.log · CompatData*.xml 호환성 차단 (심층)',
    labelEn: 'Panther setupact.log & CompatData*.xml Blockers (Deep)',
    healthyMeasuredKo: '차단 항목 없음',
    healthyMeasuredEn: 'No upgrade blockers',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_mosetup_wu_etl',
    labelKo: 'MoSetup BlueBox.log · WindowsUpdate ETL 기록 (심층)',
    labelEn: 'MoSetup BlueBox.log & WindowsUpdate ETL Logs (Deep)',
    healthyMeasuredKo: '오류 기록 없음',
    healthyMeasuredEn: 'No MoSetup/WU ETL errors',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_bits_operational_log',
    labelKo: 'BITS-Client/Operational 다운로드 전송 오류 로그 (심층)',
    labelEn: 'BITS-Client/Operational Transfer Error Log (Deep)',
    healthyMeasuredKo: '전송 오류 0건',
    healthyMeasuredEn: '0 BITS errors',
    deepOnly: true
  },
  {
    domain: 'network_dns',
    checkId: 'chk_netsetup_log',
    labelKo: 'NetSetup.LOG 도메인 가입 · 이름 변경 오류 (심층)',
    labelEn: 'NetSetup.LOG Domain Join & Rename Log (Deep)',
    healthyMeasuredKo: '오류 기록 없음',
    healthyMeasuredEn: 'No NetSetup errors',
    deepOnly: true
  },
  {
    domain: 'network_dns',
    checkId: 'chk_wlan_operational_log',
    labelKo: 'WLAN-AutoConfig/Operational Wi-Fi 인증 · 끊김 로그 (심층)',
    labelEn: 'WLAN-AutoConfig/Operational Disconnect Log (Deep)',
    healthyMeasuredKo: '최근 인증 실패 0건',
    healthyMeasuredEn: '0 WLAN auth failures',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_ntbtlog_boot_drivers',
    labelKo: 'ntbtlog.txt 부팅 로깅 드라이버 실패 (심층)',
    labelEn: 'ntbtlog.txt Boot Driver Load Failures (Deep)',
    healthyMeasuredKo: '부팅 로깅 파일 없음(정상)',
    healthyMeasuredEn: 'No boot failure log',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_codeintegrity_log',
    labelKo: 'CodeIntegrity/Operational 서명 · HVCI 차단 드라이버 (심층)',
    labelEn: 'CodeIntegrity/Operational Signature & HVCI Blocks (Deep)',
    healthyMeasuredKo: '서명 차단 드라이버 0건',
    healthyMeasuredEn: '0 blocked drivers',
    deepOnly: true
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_wer_report_content',
    labelKo: 'WER Report.wer 충돌 모듈 · 예외 코드 분석 (심층)',
    labelEn: 'WER Report.wer Fault Module & Exception Parser (Deep)',
    healthyMeasuredKo: '반복 충돌 보고서 없음',
    healthyMeasuredEn: 'No recurring WER crash reports',
    deepOnly: true
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_reliability_records',
    labelKo: '신뢰성 모니터 (Win32_ReliabilityRecords 14일 이력, 심층)',
    labelEn: 'Reliability Monitor (Win32_ReliabilityRecords 14d, Deep)',
    healthyMeasuredKo: '최근 14일 중대 충돌 0건',
    healthyMeasuredEn: '0 critical reliability events',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_srttrail_log',
    labelKo: 'SrtTrail.txt 시동 복구 실패 원인 문서 (심층)',
    labelEn: 'SrtTrail.txt Startup Repair Failure Log (Deep)',
    healthyMeasuredKo: '시동 복구 실패 기록 없음',
    healthyMeasuredEn: 'No Startup Repair failures',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_dism_log_file',
    labelKo: 'DISM dism.log 실패 코드 · 패키지 오류 로그 (심층)',
    labelEn: 'DISM dism.log Failure Codes & Package Errors (Deep)',
    healthyMeasuredKo: 'DISM 로그 오류 없음',
    healthyMeasuredEn: 'No DISM log errors',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_kernel_boot_log',
    labelKo: 'Kernel-Boot/Operational 부팅 모드 · 빠른 시작 오류 (심층)',
    labelEn: 'Kernel-Boot/Operational Boot Mode & Fast Startup (Deep)',
    healthyMeasuredKo: '부팅 채널 오류 0건',
    healthyMeasuredEn: '0 Kernel-Boot errors',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_wininit_chkdsk_log',
    labelKo: 'Wininit / chkdsk 재부팅 디스크 검사 로그 (심층)',
    labelEn: 'Wininit / Chkdsk Boot-Time Disk Check Log (Deep)',
    healthyMeasuredKo: '파일 시스템 복구 이력 없음',
    healthyMeasuredEn: 'No Chkdsk repair alerts',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_powercfg_and_srum',
    labelKo: 'powercfg 리포트 파싱 · SRUDB.dat 자원 사용 기록 (심층)',
    labelEn: 'powercfg Reports & SRUDB.dat Resource Log (Deep)',
    healthyMeasuredKo: 'SRUDB 42.0 MB · 기존 리포트 이상 없음',
    healthyMeasuredEn: 'SRUDB 42.0 MB · reports clean',
    deepOnly: true
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_dsm_pnp_config_log',
    labelKo: 'DeviceSetupManager · Kernel-PnP 장치 설치 오류 (심층)',
    labelEn: 'DeviceSetupManager & Kernel-PnP Config Log (Deep)',
    healthyMeasuredKo: '장치 설치 오류 0건',
    healthyMeasuredEn: '0 device setup failures',
    deepOnly: true
  },
  {
    domain: 'security_shell',
    checkId: 'chk_defender_operational_log',
    labelKo: 'Windows Defender/Operational 탐지 · 보호 중단 로그 (심층)',
    labelEn: 'Windows Defender/Operational Detection & Stops (Deep)',
    healthyMeasuredKo: '최근 위협·보호 중단 0건',
    healthyMeasuredEn: '0 Defender alerts',
    deepOnly: true
  },
  {
    domain: 'security_shell',
    checkId: 'chk_task_security_audit_log',
    labelKo: 'TaskScheduler 실패 · Security.evtx 로그인 실패 건수 (심층)',
    labelEn: 'TaskScheduler Failures & Security Logon Audit Counts (Deep)',
    healthyMeasuredKo: '작업 실패 0 · 로그인 실패 0 · 잠금 0',
    healthyMeasuredEn: 'Tasks 0 · Failed logons 0 · Lockouts 0',
    deepOnly: true
  }
];

const buildLiveExtendedScript = (
  domain: ScanDomainId,
  baselineCutoffIso?: string | null
): string => {
  const cutoffLine = psCutoffPrelude('$cutoff', baselineCutoffIso);
  switch (domain) {
    case 'update_store':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${cutoffLine}
$extExcluded = 0
$since = (Get-Date).AddDays(-30)
if ($cutoff -and $cutoff -gt $since) { $since = $cutoff }
$setupFail = 0; $setupSample = ''
try {
  $seAll = @(Get-WinEvent -FilterHashtable @{ LogName='Setup'; Id=3,4; StartTime=(Get-Date).AddDays(-30) } -MaxEvents 20)
  if ($cutoff) {
    $extExcluded += @($seAll | Where-Object { $_.TimeCreated -le $cutoff }).Count
    $se = @($seAll | Where-Object { $_.TimeCreated -gt $cutoff })
  } else { $se = $seAll }
  $setupFail = $se.Count
  if ($setupFail -gt 0) { $setupSample = ($se[0].Message -replace '\\s+',' ').Trim() }
} catch {}
$setupActErr = 0; $setupActSample = ''
foreach ($p in @("$env:SystemDrive\\\`$WINDOWS.~BT\\Sources\\Panther\\setupact.log", "$env:WINDIR\\Panther\\setupact.log")) {
  if (Test-Path $p) {
    $pf = Get-Item $p -ErrorAction SilentlyContinue
    if ($cutoff -and $pf -and $pf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
    else {
      $hits = @(Get-Content $p -Tail 250 | Where-Object { $_ -match ',\\s*Error\\s+' })
      $setupActErr += $hits.Count
      if (-not $setupActSample -and $hits.Count -gt 0) { $setupActSample = $hits[-1] }
    }
  }
}
$compatBlockers = @()
foreach ($dir in @("$env:SystemDrive\\\`$WINDOWS.~BT\\Sources\\Panther", "$env:WINDIR\\Panther")) {
  if (Test-Path $dir) {
    Get-ChildItem $dir -Filter 'CompatData*.xml' -File | Sort-Object LastWriteTime -Descending | Select-Object -First 3 | ForEach-Object {
      if ($cutoff -and $_.LastWriteTime -le $cutoff) { $extExcluded += 1; return }
      $xml = Get-Content $_.FullName -Raw
      $ms = [regex]::Matches($xml, '<(?:Program|DriverPackage|Device)\\b([^>]*)>', 'IgnoreCase')
      foreach ($m in $ms) {
        $attrs = $m.Groups[1].Value
        if (($attrs -match 'BlockType\\s*=\\s*"(?:Hard|Soft|Dismissible|Warning)"' -or ($attrs -match 'BlockingType\\s*=\\s*"[^"]+"' -and $attrs -notmatch 'BlockingType\\s*=\\s*"None"')) -and $compatBlockers.Count -lt 6) {
          $nm = [regex]::Match($attrs, '(?:Name|BinaryName|Inf)\\s*=\\s*"([^"]+)"', 'IgnoreCase')
          if ($nm.Success) { $compatBlockers += $nm.Groups[1].Value }
        }
      }
    }
  }
}
$blueBoxErr = 0; $blueBoxSample = ''
$bbPath = "$env:WINDIR\\Logs\\MoSetup\\BlueBox.log"
if (Test-Path $bbPath) {
  $bbf = Get-Item $bbPath -ErrorAction SilentlyContinue
  if ($cutoff -and $bbf -and $bbf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $bh = @(Get-Content $bbPath -Tail 200 | Where-Object { $_ -match '\\b(?:Error|Failed)\\b|hr=0x[8c]' })
    $blueBoxErr = $bh.Count
    if ($blueBoxErr -gt 0) { $blueBoxSample = $bh[-1] }
  }
}
$wuEtlCount = 0; $wuEtlMb = 0
$wuLogDir = "$env:WINDIR\\Logs\\WindowsUpdate"
if (Test-Path $wuLogDir) {
  $etls = @(Get-ChildItem $wuLogDir -Filter '*.etl' -File)
  $wuEtlCount = $etls.Count
  $wuEtlMb = [math]::Round((($etls | Measure-Object Length -Sum).Sum) / 1MB, 1)
}
$repEvtErr = 0
$repEvtPath = "$env:WINDIR\\SoftwareDistribution\\ReportingEvents.log"
if (Test-Path $repEvtPath) {
  $ref = Get-Item $repEvtPath -ErrorAction SilentlyContinue
  if ($cutoff -and $ref -and $ref.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $repEvtErr = @(Get-Content $repEvtPath -Tail 150 | Where-Object { $_ -match 'Failure|0x800[0-9a-f]{5}' }).Count
  }
}
$bitsErr = 0; $bitsSample = ''
try {
  $be = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-BITS-Client/Operational'; Level=1,2; StartTime=$since } -MaxEvents 20)
  $bitsErr = $be.Count
  if ($bitsErr -gt 0) { $bitsSample = ($be[0].Message -replace '\\s+',' ').Trim() }
} catch {}
@{
  setupFail = $setupFail; setupSample = $setupSample.Substring(0,[math]::Min(140,$setupSample.Length));
  setupActErr = $setupActErr; setupActSample = $setupActSample.Substring(0,[math]::Min(140,$setupActSample.Length));
  compatBlockers = @($compatBlockers | Select-Object -Unique);
  blueBoxErr = $blueBoxErr; blueBoxSample = $blueBoxSample.Substring(0,[math]::Min(140,$blueBoxSample.Length));
  wuEtlCount = $wuEtlCount; wuEtlMb = $wuEtlMb; repEvtErr = $repEvtErr;
  bitsErr = $bitsErr; bitsSample = $bitsSample.Substring(0,[math]::Min(140,$bitsSample.Length));
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'network_dns':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${cutoffLine}
$extExcluded = 0
$since = (Get-Date).AddDays(-14)
if ($cutoff -and $cutoff -gt $since) { $since = $cutoff }
$nsErr = 0; $nsSample = ''
$nsPath = "$env:WINDIR\\debug\\NetSetup.LOG"
if (Test-Path $nsPath) {
  $nsf = Get-Item $nsPath -ErrorAction SilentlyContinue
  if ($cutoff -and $nsf -and $nsf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $nh = @(Get-Content $nsPath -Tail 220 | Where-Object { $_ -notmatch 'NetpGetComputerObjectDn|successfully' -and -not ($_ -match '\\bstatus\\s*[:=]\\s*(?:0x0+|0)\\b' -and $_ -notmatch '(?:failed|error)') -and $_ -match '(?:failed|error|0x[1-9a-f][0-9a-f]{2,7})' })
    $nsErr = $nh.Count
    if ($nsErr -gt 0) { $nsSample = $nh[-1] }
  }
}
$wlanErr = 0; $wlanSample = ''
try {
  $we = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-WLAN-AutoConfig/Operational'; Level=1,2; StartTime=$since } -MaxEvents 25)
  $wlanErr = $we.Count
  if ($wlanErr -gt 0) { $wlanSample = ($we[0].Message -replace '\\s+',' ').Trim() }
} catch {}
@{
  nsErr = $nsErr; nsSample = $nsSample.Substring(0,[math]::Min(140,$nsSample.Length));
  wlanErr = $wlanErr; wlanSample = $wlanSample.Substring(0,[math]::Min(140,$wlanSample.Length));
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'bsod_driver':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${cutoffLine}
$extExcluded = 0
$since = (Get-Date).AddDays(-30)
if ($cutoff -and $cutoff -gt $since) { $since = $cutoff }
$ntbtCount = 0; $ntbtDrivers = @()
$nbPath = "$env:WINDIR\\ntbtlog.txt"
if (Test-Path $nbPath) {
  $nbf = Get-Item $nbPath -ErrorAction SilentlyContinue
  if ($cutoff -and $nbf -and $nbf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $hits = @(Get-Content $nbPath -Tail 400 | Where-Object { $_ -match 'BOOTLOG_NOT_LOADED' })
    $ntbtCount = $hits.Count
    $ntbtDrivers = @($hits | ForEach-Object { ($_ -replace '^.*BOOTLOG_NOT_LOADED\\s+','').Trim() } | Select-Object -Unique -First 4)
  }
}
$ciErr = 0; $ciSample = ''
try {
  $ce = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-CodeIntegrity/Operational'; Level=1,2; StartTime=$since } -MaxEvents 25)
  $ciErr = $ce.Count
  if ($ciErr -gt 0) { $ciSample = ($ce[0].Message -replace '\\s+',' ').Trim() }
} catch {}
@{
  ntbtCount = $ntbtCount; ntbtDrivers = $ntbtDrivers;
  ciErr = $ciErr; ciSample = $ciSample.Substring(0,[math]::Min(140,$ciSample.Length));
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'apps_runtime':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${cutoffLine}
$extExcluded = 0
$since = (Get-Date).AddDays(-14)
if ($cutoff -and $cutoff -gt $since) { $since = $cutoff }
$werFiles = 0; $werTopApp = ''; $werTopMod = ''; $werTopCode = ''; $werTopCount = 0
$appCounts = @{}
$werRoot = "$env:ProgramData\\Microsoft\\Windows\\WER\\ReportArchive"
if (Test-Path $werRoot) {
  $reportsAll = @(Get-ChildItem $werRoot -Recurse -Filter 'Report.wer' -File | Sort-Object LastWriteTime -Descending | Select-Object -First 20)
  if ($cutoff) {
    $extExcluded += @($reportsAll | Where-Object { $_.LastWriteTime -le $cutoff }).Count
    $reports = @($reportsAll | Where-Object { $_.LastWriteTime -gt $cutoff })
  } else { $reports = $reportsAll }
  $werFiles = $reports.Count
  foreach ($rf in $reports) {
    $txt = Get-Content $rf.FullName -TotalCount 90
    $a = ''; $m = ''; $c = ''
    foreach ($ln in $txt) {
      if (-not $a -and $ln -match '^(?:AppName|NsAppName|Sig\\[0\\]\\.Value)=(.+)$') { $a = $Matches[1].Trim() }
      elseif (-not $m -and $ln -match '^Sig\\[3\\]\\.Value=(.+)$') { $m = $Matches[1].Trim() }
      elseif (-not $c -and $ln -match '^Sig\\[6\\]\\.Value=(.+)$') { $c = $Matches[1].Trim() }
    }
    if ($a) {
      if (-not $appCounts.ContainsKey($a)) { $appCounts[$a] = @{ n=0; mod=$m; code=$c } }
      $appCounts[$a].n += 1
      if ($appCounts[$a].n -gt $werTopCount) {
        $werTopCount = $appCounts[$a].n; $werTopApp = $a; $werTopMod = $appCounts[$a].mod; $werTopCode = $appCounts[$a].code
      }
    }
  }
}
$relCrash = 0; $relHang = 0; $relSample = ''
try {
  $rr = @(Get-CimInstance Win32_ReliabilityRecords | Where-Object { $_.TimeGenerated -ge $since -and $_.EventIdentifier -in 1000,1001,1002,6008 } | Select-Object -First 40)
  foreach ($r in $rr) {
    if ($r.EventIdentifier -eq 1002) { $relHang += 1 } else { $relCrash += 1 }
    if (-not $relSample) { $relSample = "$($r.SourceName) (ID $($r.EventIdentifier))" }
  }
} catch {}
@{
  werFiles = $werFiles; werTopApp = $werTopApp; werTopMod = $werTopMod; werTopCode = $werTopCode; werTopCount = $werTopCount;
  relCrash = $relCrash; relHang = $relHang; relSample = $relSample;
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'integrity_disk':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${cutoffLine}
$extExcluded = 0
$since = (Get-Date).AddDays(-30)
if ($cutoff -and $cutoff -gt $since) { $since = $cutoff }
$srtErr = 0; $srtCause = ''
$srtPath = "$env:WINDIR\\System32\\LogFiles\\Srt\\SrtTrail.txt"
if (Test-Path $srtPath) {
  $srtf = Get-Item $srtPath -ErrorAction SilentlyContinue
  if ($cutoff -and $srtf -and $srtf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $st = Get-Content $srtPath -Tail 250
    foreach ($ln in $st) {
      if ($ln -match '(?:Root cause found|근본 원인 발견)\\s*[:：]\\s*(.*)$') {
        $srtErr += 1
        if (-not $srtCause -and $Matches[1]) { $srtCause = $Matches[1].Trim() }
      } elseif ($ln -match '(?:Error code|오류 코드)\\s*=\\s*(0x[0-9a-fA-F]+)' -and $Matches[1] -notmatch '^0x0+$') {
        $srtErr += 1
        if (-not $srtCause) { $srtCause = "Error code $($Matches[1])" }
      }
    }
  }
}
$dismErr = 0; $dismSample = ''
$dismPath = "$env:WINDIR\\Logs\\DISM\\dism.log"
if (Test-Path $dismPath) {
  $dismf = Get-Item $dismPath -ErrorAction SilentlyContinue
  if ($cutoff -and $dismf -and $dismf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $dh = @(Get-Content $dismPath -Tail 250 | Where-Object { $_ -match '\\bError\\b' -and $_ -notmatch 'HRESULT=0x0+\\b|Error:\\s*0\\b' -and $_ -match ',\\s*Error\\s+|0x800[0-9a-fA-F]{5}' })
    $dismErr = $dh.Count
    if ($dismErr -gt 0) { $dismSample = $dh[-1] }
  }
}
$kbErr = 0; $kbSample = ''
try {
  $ke = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-Kernel-Boot/Operational'; Level=1,2; StartTime=$since } -MaxEvents 20)
  $kbErr = $ke.Count
  if ($kbErr -gt 0) { $kbSample = ($ke[0].Message -replace '\\s+',' ').Trim() }
} catch {}
$chkErr = 0; $chkSample = ''
try {
  $ce = @(Get-WinEvent -FilterHashtable @{ LogName='Application'; ProviderName='Microsoft-Windows-Wininit','Chkdsk'; Id=1001; StartTime=$since } -MaxEvents 10 | Where-Object { $_.Message -match 'found problems|bad sectors|corrupt|오류|불량|손상|복구' })
  $chkErr = $ce.Count
  if ($chkErr -gt 0) { $chkSample = ($ce[0].Message -replace '\\s+',' ').Trim() }
} catch {}
@{
  srtErr = $srtErr; srtCause = $srtCause.Substring(0,[math]::Min(120,$srtCause.Length));
  dismErr = $dismErr; dismSample = $dismSample.Substring(0,[math]::Min(140,$dismSample.Length));
  kbErr = $kbErr; kbSample = $kbSample.Substring(0,[math]::Min(140,$kbSample.Length));
  chkErr = $chkErr; chkSample = $chkSample.Substring(0,[math]::Min(140,$chkSample.Length));
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'perf_power':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${cutoffLine}
$extExcluded = 0
$srumMb = 0; $srumExists = $false
$srumPath = "$env:WINDIR\\System32\\sru\\SRUDB.dat"
if (Test-Path $srumPath) {
  $srumExists = $true
  $srumMb = [math]::Round(((Get-Item $srumPath).Length) / 1MB, 1)
}
$energyErr = 0; $energyWarn = 0; $batHealth = -1; $sleepRed = 0; $foundReports = @()
$candidates = @(
  @{ p="$env:TEMP\\energy-report.html"; k='energy' },
  @{ p="$env:USERPROFILE\\Desktop\\energy-report.html"; k='energy' },
  @{ p="$env:SystemDrive\\battery-report.html"; k='battery' },
  @{ p="$env:USERPROFILE\\Desktop\\battery-report.html"; k='battery' },
  @{ p="$env:TEMP\\sleepstudy-report.html"; k='sleepstudy' },
  @{ p="$env:SystemDrive\\sleepstudy-report.html"; k='sleepstudy' }
)
foreach ($c in $candidates) {
  if (Test-Path $c.p) {
    $cf = Get-Item $c.p -ErrorAction SilentlyContinue
    if ($cutoff -and $cf -and $cf.LastWriteTime -le $cutoff -and $c.k -ne 'battery') { $extExcluded += 1; continue }
    $foundReports += $c.k
    $raw = Get-Content $c.p -Raw
    if ($c.k -eq 'energy') {
      if ($raw -match '(\\d+)\\s*(?:개(?:의)?\\s*)?(?:Errors?|오류)') { $energyErr = [int]$Matches[1] }
      if ($raw -match '(\\d+)\\s*(?:개(?:의)?\\s*)?(?:Warnings?|경고)') { $energyWarn = [int]$Matches[1] }
    } elseif ($c.k -eq 'battery') {
      $dm = [regex]::Match($raw, '(?:DESIGN\\s+CAPACITY|설계\\s*용량)[\\s\\S]{0,160}?([\\d,]+)\\s*mWh', 'IgnoreCase')
      $fm = [regex]::Match($raw, '(?:FULL\\s+CHARGE\\s+CAPACITY|전체\\s*충전\\s*용량)[\\s\\S]{0,160}?([\\d,]+)\\s*mWh', 'IgnoreCase')
      if ($dm.Success -and $fm.Success) {
        $d = [double]($dm.Groups[1].Value -replace ',','')
        $f = [double]($fm.Groups[1].Value -replace ',','')
        if ($d -gt 0 -and $f -gt 0) { $batHealth = [math]::Min(100, [math]::Round(($f / $d) * 100)) }
      }
    } elseif ($c.k -eq 'sleepstudy') {
      $sleepRed = ([regex]::Matches($raw, 'sleep-state-red|high-activity|excessive-drain', 'IgnoreCase')).Count
    }
  }
}
@{
  srumExists = $srumExists; srumMb = $srumMb;
  energyErr = $energyErr; energyWarn = $energyWarn;
  batHealth = $batHealth; sleepRed = $sleepRed;
  foundReports = @($foundReports | Select-Object -Unique);
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'peripherals_audio':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${cutoffLine}
$since = (Get-Date).AddDays(-14)
if ($cutoff -and $cutoff -gt $since) { $since = $cutoff }
$dsmErr = 0; $dsmSample = ''
try {
  $de = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-DeviceSetupManager/Admin'; Level=1,2; StartTime=$since } -MaxEvents 20)
  $dsmErr = $de.Count
  if ($dsmErr -gt 0) { $dsmSample = ($de[0].Message -replace '\\s+',' ').Trim() }
} catch {}
$pnpCfgErr = 0; $pnpCfgSample = ''
try {
  $pe = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-Kernel-PnP/Configuration'; Level=1,2; StartTime=$since } -MaxEvents 20)
  $pnpCfgErr = $pe.Count
  if ($pnpCfgErr -gt 0) { $pnpCfgSample = ($pe[0].Message -replace '\\s+',' ').Trim() }
} catch {}
@{
  dsmErr = $dsmErr; dsmSample = $dsmSample.Substring(0,[math]::Min(120,$dsmSample.Length));
  pnpCfgErr = $pnpCfgErr; pnpCfgSample = $pnpCfgSample.Substring(0,[math]::Min(120,$pnpCfgSample.Length))
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'security_shell':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${cutoffLine}
$since = (Get-Date).AddDays(-14)
if ($cutoff -and $cutoff -gt $since) { $since = $cutoff }
$defThreat = 0; $defStop = 0
try {
  $dv = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-Windows Defender/Operational'; Id=1116,1117,5001,5010,5012; StartTime=$since } -MaxEvents 30)
  foreach ($e in $dv) {
    if ($e.Id -in 1116,1117) { $defThreat += 1 }
    elseif ($e.Id -in 5001,5010,5012) { $defStop += 1 }
  }
} catch {}
$taskErr = 0
try {
  $taskErr = @(Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-TaskScheduler/Operational'; Id=101,103,203; Level=1,2; StartTime=$since } -MaxEvents 30).Count
} catch {}
$secFail = 0; $secLock = 0
try {
  $se = @(Get-WinEvent -FilterHashtable @{ LogName='Security'; Id=4625,4740; StartTime=$since } -MaxEvents 80)
  foreach ($e in $se) {
    if ($e.Id -eq 4625) { $secFail += 1 }
    elseif ($e.Id -eq 4740) { $secLock += 1 }
  }
} catch {}
@{
  defThreat = $defThreat; defStop = $defStop;
  taskErr = $taskErr; secFail = $secFail; secLock = $secLock
} | ConvertTo-Json -Compress -Depth 3
`;
  }
};

const buildOfflineExtendedScript = (
  domain: ScanDomainId,
  safeDrive: string,
  baselineCutoffIso?: string | null
): string => {
  const drvExpr = `$drv = "${safeDrive}"\n${psCutoffPrelude('$cutoff', baselineCutoffIso)}\n$extExcluded = 0`;
  switch (domain) {
    case 'update_store':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${drvExpr}
$setupFail = 0; $setupSample = ''
$sePath = "$drv\\Windows\\System32\\winevt\\Logs\\Setup.evtx"
if (Test-Path $sePath) {
  $seAll = @(Get-WinEvent -Path $sePath -MaxEvents 120 | Where-Object { $_.Id -in 3,4 })
  if ($cutoff) { $extExcluded += @($seAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $se = @($seAll | Where-Object { $_.TimeCreated -gt $cutoff }) } else { $se = $seAll }
  $setupFail = $se.Count
  if ($setupFail -gt 0) { $setupSample = ($se[0].Message -replace '\\s+',' ').Trim() }
}
$setupActErr = 0; $setupActSample = ''
foreach ($p in @((Join-Path $drv '$WINDOWS.~BT\\Sources\\Panther\\setupact.log'), "$drv\\Windows\\Panther\\setupact.log")) {
  if (Test-Path $p) {
    $pf = Get-Item $p -ErrorAction SilentlyContinue
    if ($cutoff -and $pf -and $pf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
    else {
      $hits = @(Get-Content $p -Tail 250 | Where-Object { $_ -match ',\\s*Error\\s+' })
      $setupActErr += $hits.Count
      if (-not $setupActSample -and $hits.Count -gt 0) { $setupActSample = $hits[-1] }
    }
  }
}
$compatBlockers = @()
foreach ($dir in @((Join-Path $drv '$WINDOWS.~BT\\Sources\\Panther'), "$drv\\Windows\\Panther")) {
  if (Test-Path $dir) {
    Get-ChildItem $dir -Filter 'CompatData*.xml' -File | Sort-Object LastWriteTime -Descending | Select-Object -First 3 | ForEach-Object {
      if ($cutoff -and $_.LastWriteTime -le $cutoff) { $extExcluded += 1; return }
      $xml = Get-Content $_.FullName -Raw
      $ms = [regex]::Matches($xml, '<(?:Program|DriverPackage|Device)\\b([^>]*)>', 'IgnoreCase')
      foreach ($m in $ms) {
        $attrs = $m.Groups[1].Value
        if (($attrs -match 'BlockType\\s*=\\s*"(?:Hard|Soft|Dismissible|Warning)"' -or ($attrs -match 'BlockingType\\s*=\\s*"[^"]+"' -and $attrs -notmatch 'BlockingType\\s*=\\s*"None"')) -and $compatBlockers.Count -lt 6) {
          $nm = [regex]::Match($attrs, '(?:Name|BinaryName|Inf)\\s*=\\s*"([^"]+)"', 'IgnoreCase')
          if ($nm.Success) { $compatBlockers += $nm.Groups[1].Value }
        }
      }
    }
  }
}
$blueBoxErr = 0; $blueBoxSample = ''
$bbPath = "$drv\\Windows\\Logs\\MoSetup\\BlueBox.log"
if (Test-Path $bbPath) {
  $bbf = Get-Item $bbPath -ErrorAction SilentlyContinue
  if ($cutoff -and $bbf -and $bbf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $bh = @(Get-Content $bbPath -Tail 200 | Where-Object { $_ -match '\\b(?:Error|Failed)\\b|hr=0x[8c]' })
    $blueBoxErr = $bh.Count
    if ($blueBoxErr -gt 0) { $blueBoxSample = $bh[-1] }
  }
}
$wuEtlCount = 0; $wuEtlMb = 0
$wuLogDir = "$drv\\Windows\\Logs\\WindowsUpdate"
if (Test-Path $wuLogDir) {
  $etls = @(Get-ChildItem $wuLogDir -Filter '*.etl' -File)
  $wuEtlCount = $etls.Count
  $wuEtlMb = [math]::Round((($etls | Measure-Object Length -Sum).Sum) / 1MB, 1)
}
$repEvtErr = 0
$repEvtPath = "$drv\\Windows\\SoftwareDistribution\\ReportingEvents.log"
if (Test-Path $repEvtPath) {
  $ref = Get-Item $repEvtPath -ErrorAction SilentlyContinue
  if ($cutoff -and $ref -and $ref.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $repEvtErr = @(Get-Content $repEvtPath -Tail 150 | Where-Object { $_ -match 'Failure|0x800[0-9a-f]{5}' }).Count
  }
}
$bitsErr = 0; $bitsSample = ''
$bPath = "$drv\\Windows\\System32\\winevt\\Logs\\Microsoft-Windows-Bits-Client%4Operational.evtx"
if (Test-Path $bPath) {
  $beAll = @(Get-WinEvent -Path $bPath -MaxEvents 120 | Where-Object { $_.Level -in 1,2 })
  if ($cutoff) { $extExcluded += @($beAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $be = @($beAll | Where-Object { $_.TimeCreated -gt $cutoff }) } else { $be = $beAll }
  $bitsErr = $be.Count
  if ($bitsErr -gt 0) { $bitsSample = ($be[0].Message -replace '\\s+',' ').Trim() }
}
@{
  setupFail = $setupFail; setupSample = $setupSample.Substring(0,[math]::Min(140,$setupSample.Length));
  setupActErr = $setupActErr; setupActSample = $setupActSample.Substring(0,[math]::Min(140,$setupActSample.Length));
  compatBlockers = @($compatBlockers | Select-Object -Unique);
  blueBoxErr = $blueBoxErr; blueBoxSample = $blueBoxSample.Substring(0,[math]::Min(140,$blueBoxSample.Length));
  wuEtlCount = $wuEtlCount; wuEtlMb = $wuEtlMb; repEvtErr = $repEvtErr;
  bitsErr = $bitsErr; bitsSample = $bitsSample.Substring(0,[math]::Min(140,$bitsSample.Length));
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'network_dns':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${drvExpr}
$nsErr = 0; $nsSample = ''
$nsPath = "$drv\\Windows\\debug\\NetSetup.LOG"
if (Test-Path $nsPath) {
  $nsf = Get-Item $nsPath -ErrorAction SilentlyContinue
  if ($cutoff -and $nsf -and $nsf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $nh = @(Get-Content $nsPath -Tail 220 | Where-Object { $_ -notmatch 'NetpGetComputerObjectDn|successfully' -and -not ($_ -match '\\bstatus\\s*[:=]\\s*(?:0x0+|0)\\b' -and $_ -notmatch '(?:failed|error)') -and $_ -match '(?:failed|error|0x[1-9a-f][0-9a-f]{2,7})' })
    $nsErr = $nh.Count
    if ($nsErr -gt 0) { $nsSample = $nh[-1] }
  }
}
$wlanErr = 0; $wlanSample = ''
$wPath = "$drv\\Windows\\System32\\winevt\\Logs\\Microsoft-Windows-WLAN-AutoConfig%4Operational.evtx"
if (Test-Path $wPath) {
  $weAll = @(Get-WinEvent -Path $wPath -MaxEvents 120 | Where-Object { $_.Level -in 1,2 })
  if ($cutoff) { $extExcluded += @($weAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $we = @($weAll | Where-Object { $_.TimeCreated -gt $cutoff }) } else { $we = $weAll }
  $wlanErr = $we.Count
  if ($wlanErr -gt 0) { $wlanSample = ($we[0].Message -replace '\\s+',' ').Trim() }
}
@{
  nsErr = $nsErr; nsSample = $nsSample.Substring(0,[math]::Min(140,$nsSample.Length));
  wlanErr = $wlanErr; wlanSample = $wlanSample.Substring(0,[math]::Min(140,$wlanSample.Length));
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'bsod_driver':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${drvExpr}
$ntbtCount = 0; $ntbtDrivers = @()
$nbPath = "$drv\\Windows\\ntbtlog.txt"
if (Test-Path $nbPath) {
  $nbf = Get-Item $nbPath -ErrorAction SilentlyContinue
  if ($cutoff -and $nbf -and $nbf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $hits = @(Get-Content $nbPath -Tail 400 | Where-Object { $_ -match 'BOOTLOG_NOT_LOADED' })
    $ntbtCount = $hits.Count
    $ntbtDrivers = @($hits | ForEach-Object { ($_ -replace '^.*BOOTLOG_NOT_LOADED\\s+','').Trim() } | Select-Object -Unique -First 4)
  }
}
$ciErr = 0; $ciSample = ''
$ciPath = "$drv\\Windows\\System32\\winevt\\Logs\\Microsoft-Windows-CodeIntegrity%4Operational.evtx"
if (Test-Path $ciPath) {
  $ceAll = @(Get-WinEvent -Path $ciPath -MaxEvents 120 | Where-Object { $_.Level -in 1,2 })
  if ($cutoff) { $extExcluded += @($ceAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $ce = @($ceAll | Where-Object { $_.TimeCreated -gt $cutoff }) } else { $ce = $ceAll }
  $ciErr = $ce.Count
  if ($ciErr -gt 0) { $ciSample = ($ce[0].Message -replace '\\s+',' ').Trim() }
}
@{
  ntbtCount = $ntbtCount; ntbtDrivers = $ntbtDrivers;
  ciErr = $ciErr; ciSample = $ciSample.Substring(0,[math]::Min(140,$ciSample.Length));
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'apps_runtime':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${drvExpr}
$werFiles = 0; $werTopApp = ''; $werTopMod = ''; $werTopCode = ''; $werTopCount = 0
$appCounts = @{}
$werRoot = "$drv\\ProgramData\\Microsoft\\Windows\\WER\\ReportArchive"
if (Test-Path $werRoot) {
  $reportsAll = @(Get-ChildItem $werRoot -Recurse -Filter 'Report.wer' -File | Sort-Object LastWriteTime -Descending | Select-Object -First 20)
  if ($cutoff) { $extExcluded += @($reportsAll | Where-Object { $_.LastWriteTime -le $cutoff }).Count; $reports = @($reportsAll | Where-Object { $_.LastWriteTime -gt $cutoff }) } else { $reports = $reportsAll }
  $werFiles = $reports.Count
  foreach ($rf in $reports) {
    $txt = Get-Content $rf.FullName -TotalCount 90
    $a = ''; $m = ''; $c = ''
    foreach ($ln in $txt) {
      if (-not $a -and $ln -match '^(?:AppName|NsAppName|Sig\\[0\\]\\.Value)=(.+)$') { $a = $Matches[1].Trim() }
      elseif (-not $m -and $ln -match '^Sig\\[3\\]\\.Value=(.+)$') { $m = $Matches[1].Trim() }
      elseif (-not $c -and $ln -match '^Sig\\[6\\]\\.Value=(.+)$') { $c = $Matches[1].Trim() }
    }
    if ($a) {
      if (-not $appCounts.ContainsKey($a)) { $appCounts[$a] = @{ n=0; mod=$m; code=$c } }
      $appCounts[$a].n += 1
      if ($appCounts[$a].n -gt $werTopCount) {
        $werTopCount = $appCounts[$a].n; $werTopApp = $a; $werTopMod = $appCounts[$a].mod; $werTopCode = $appCounts[$a].code
      }
    }
  }
}
@{
  werFiles = $werFiles; werTopApp = $werTopApp; werTopMod = $werTopMod; werTopCode = $werTopCode; werTopCount = $werTopCount;
  offlineUnavailableRel = $true; relCrash = 0; relHang = 0; relSample = '';
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'integrity_disk':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${drvExpr}
$srtErr = 0; $srtCause = ''
$srtPath = "$drv\\Windows\\System32\\LogFiles\\Srt\\SrtTrail.txt"
if (Test-Path $srtPath) {
  $srtf = Get-Item $srtPath -ErrorAction SilentlyContinue
  if ($cutoff -and $srtf -and $srtf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $st = Get-Content $srtPath -Tail 250
    foreach ($ln in $st) {
      if ($ln -match '(?:Root cause found|근본 원인 발견)\\s*[:：]\\s*(.*)$') {
        $srtErr += 1
        if (-not $srtCause -and $Matches[1]) { $srtCause = $Matches[1].Trim() }
      } elseif ($ln -match '(?:Error code|오류 코드)\\s*=\\s*(0x[0-9a-fA-F]+)' -and $Matches[1] -notmatch '^0x0+$') {
        $srtErr += 1
        if (-not $srtCause) { $srtCause = "Error code $($Matches[1])" }
      }
    }
  }
}
$dismErr = 0; $dismSample = ''
$dismPath = "$drv\\Windows\\Logs\\DISM\\dism.log"
if (Test-Path $dismPath) {
  $dismf = Get-Item $dismPath -ErrorAction SilentlyContinue
  if ($cutoff -and $dismf -and $dismf.LastWriteTime -le $cutoff) { $extExcluded += 1 }
  else {
    $dh = @(Get-Content $dismPath -Tail 250 | Where-Object { $_ -match '\\bError\\b' -and $_ -notmatch 'HRESULT=0x0+\\b|Error:\\s*0\\b' -and $_ -match ',\\s*Error\\s+|0x800[0-9a-fA-F]{5}' })
    $dismErr = $dh.Count
    if ($dismErr -gt 0) { $dismSample = $dh[-1] }
  }
}
$kbErr = 0; $kbSample = ''
$kbPath = "$drv\\Windows\\System32\\winevt\\Logs\\Microsoft-Windows-Kernel-Boot%4Operational.evtx"
if (Test-Path $kbPath) {
  $keAll = @(Get-WinEvent -Path $kbPath -MaxEvents 120 | Where-Object { $_.Level -in 1,2 })
  if ($cutoff) { $extExcluded += @($keAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $ke = @($keAll | Where-Object { $_.TimeCreated -gt $cutoff }) } else { $ke = $keAll }
  $kbErr = $ke.Count
  if ($kbErr -gt 0) { $kbSample = ($ke[0].Message -replace '\\s+',' ').Trim() }
}
$chkErr = 0; $chkSample = ''
$appEvtx = "$drv\\Windows\\System32\\winevt\\Logs\\Application.evtx"
if (Test-Path $appEvtx) {
  $ceAll = @(Get-WinEvent -Path $appEvtx -MaxEvents 200 | Where-Object { $_.Id -eq 1001 -and $_.ProviderName -match 'Wininit|Chkdsk' -and $_.Message -match 'found problems|bad sectors|corrupt|오류|불량|손상|복구' })
  if ($cutoff) { $extExcluded += @($ceAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $ce = @($ceAll | Where-Object { $_.TimeCreated -gt $cutoff }) } else { $ce = $ceAll }
  $chkErr = $ce.Count
  if ($chkErr -gt 0) { $chkSample = ($ce[0].Message -replace '\\s+',' ').Trim() }
}
@{
  srtErr = $srtErr; srtCause = $srtCause.Substring(0,[math]::Min(120,$srtCause.Length));
  dismErr = $dismErr; dismSample = $dismSample.Substring(0,[math]::Min(140,$dismSample.Length));
  kbErr = $kbErr; kbSample = $kbSample.Substring(0,[math]::Min(140,$kbSample.Length));
  chkErr = $chkErr; chkSample = $chkSample.Substring(0,[math]::Min(140,$chkSample.Length));
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'perf_power':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${drvExpr}
$srumMb = 0; $srumExists = $false
$srumPath = "$drv\\Windows\\System32\\sru\\SRUDB.dat"
if (Test-Path $srumPath) {
  $srumExists = $true
  $srumMb = [math]::Round(((Get-Item $srumPath).Length) / 1MB, 1)
}
$energyErr = 0; $energyWarn = 0; $batHealth = -1; $sleepRed = 0; $foundReports = @()
foreach ($c in @(@{ p="$drv\\battery-report.html"; k='battery' }, @{ p="$drv\\sleepstudy-report.html"; k='sleepstudy' }, @{ p="$drv\\energy-report.html"; k='energy' })) {
  if (Test-Path $c.p) {
    $cf = Get-Item $c.p -ErrorAction SilentlyContinue
    if ($cutoff -and $cf -and $cf.LastWriteTime -le $cutoff -and $c.k -ne 'battery') { $extExcluded += 1; continue }
    $foundReports += $c.k
    $raw = Get-Content $c.p -Raw
    if ($c.k -eq 'energy') {
      if ($raw -match '(\\d+)\\s*(?:개(?:의)?\\s*)?(?:Errors?|오류)') { $energyErr = [int]$Matches[1] }
      if ($raw -match '(\\d+)\\s*(?:개(?:의)?\\s*)?(?:Warnings?|경고)') { $energyWarn = [int]$Matches[1] }
    } elseif ($c.k -eq 'battery') {
      $dm = [regex]::Match($raw, '(?:DESIGN\\s+CAPACITY|설계\\s*용량)[\\s\\S]{0,160}?([\\d,]+)\\s*mWh', 'IgnoreCase')
      $fm = [regex]::Match($raw, '(?:FULL\\s+CHARGE\\s+CAPACITY|전체\\s*충전\\s*용량)[\\s\\S]{0,160}?([\\d,]+)\\s*mWh', 'IgnoreCase')
      if ($dm.Success -and $fm.Success) {
        $d = [double]($dm.Groups[1].Value -replace ',','')
        $f = [double]($fm.Groups[1].Value -replace ',','')
        if ($d -gt 0 -and $f -gt 0) { $batHealth = [math]::Min(100, [math]::Round(($f / $d) * 100)) }
      }
    } elseif ($c.k -eq 'sleepstudy') {
      $sleepRed = ([regex]::Matches($raw, 'sleep-state-red|high-activity|excessive-drain', 'IgnoreCase')).Count
    }
  }
}
@{
  srumExists = $srumExists; srumMb = $srumMb;
  energyErr = $energyErr; energyWarn = $energyWarn;
  batHealth = $batHealth; sleepRed = $sleepRed;
  foundReports = @($foundReports | Select-Object -Unique);
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'peripherals_audio':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${drvExpr}
$dsmErr = 0; $dsmSample = ''
$dsmPath = "$drv\\Windows\\System32\\winevt\\Logs\\Microsoft-Windows-DeviceSetupManager%4Admin.evtx"
if (Test-Path $dsmPath) {
  $deAll = @(Get-WinEvent -Path $dsmPath -MaxEvents 120 | Where-Object { $_.Level -in 1,2 })
  if ($cutoff) { $extExcluded += @($deAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $de = @($deAll | Where-Object { $_.TimeCreated -gt $cutoff }) } else { $de = $deAll }
  $dsmErr = $de.Count
  if ($dsmErr -gt 0) { $dsmSample = ($de[0].Message -replace '\\s+',' ').Trim() }
}
$pnpCfgErr = 0; $pnpCfgSample = ''
$pnpPath = "$drv\\Windows\\System32\\winevt\\Logs\\Microsoft-Windows-Kernel-PnP%4Configuration.evtx"
if (Test-Path $pnpPath) {
  $peAll = @(Get-WinEvent -Path $pnpPath -MaxEvents 120 | Where-Object { $_.Level -in 1,2 })
  if ($cutoff) { $extExcluded += @($peAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $pe = @($peAll | Where-Object { $_.TimeCreated -gt $cutoff }) } else { $pe = $peAll }
  $pnpCfgErr = $pe.Count
  if ($pnpCfgErr -gt 0) { $pnpCfgSample = ($pe[0].Message -replace '\\s+',' ').Trim() }
}
@{
  dsmErr = $dsmErr; dsmSample = $dsmSample.Substring(0,[math]::Min(120,$dsmSample.Length));
  pnpCfgErr = $pnpCfgErr; pnpCfgSample = $pnpCfgSample.Substring(0,[math]::Min(120,$pnpCfgSample.Length));
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
    case 'security_shell':
      return `
$ErrorActionPreference = 'SilentlyContinue'
${drvExpr}
$defThreat = 0; $defStop = 0
$defPath = "$drv\\Windows\\System32\\winevt\\Logs\\Microsoft-Windows-Windows Defender%4Operational.evtx"
if (Test-Path $defPath) {
  $dvAll = @(Get-WinEvent -Path $defPath -MaxEvents 120 | Where-Object { $_.Id -in 1116,1117,5001,5010,5012 })
  if ($cutoff) { $extExcluded += @($dvAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $dv = @($dvAll | Where-Object { $_.TimeCreated -gt $cutoff }) } else { $dv = $dvAll }
  foreach ($e in $dv) {
    if ($e.Id -in 1116,1117) { $defThreat += 1 }
    elseif ($e.Id -in 5001,5010,5012) { $defStop += 1 }
  }
}
$taskErr = 0
$tPath = "$drv\\Windows\\System32\\winevt\\Logs\\Microsoft-Windows-TaskScheduler%4Operational.evtx"
if (Test-Path $tPath) {
  $teAll = @(Get-WinEvent -Path $tPath -MaxEvents 120 | Where-Object { $_.Id -in 101,103,203 -and $_.Level -in 1,2 })
  if ($cutoff) { $extExcluded += @($teAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $taskErr = @($teAll | Where-Object { $_.TimeCreated -gt $cutoff }).Count } else { $taskErr = $teAll.Count }
}
$secFail = 0; $secLock = 0
$sPath = "$drv\\Windows\\System32\\winevt\\Logs\\Security.evtx"
if (Test-Path $sPath) {
  $seAll = @(Get-WinEvent -Path $sPath -MaxEvents 120 | Where-Object { $_.Id -in 4625,4740 })
  if ($cutoff) { $extExcluded += @($seAll | Where-Object { $_.TimeCreated -le $cutoff }).Count; $se = @($seAll | Where-Object { $_.TimeCreated -gt $cutoff }) } else { $se = $seAll }
  foreach ($e in $se) {
    if ($e.Id -eq 4625) { $secFail += 1 }
    elseif ($e.Id -eq 4740) { $secLock += 1 }
  }
}
@{
  defThreat = $defThreat; defStop = $defStop;
  taskErr = $taskErr; secFail = $secFail; secLock = $secLock;
  extExcluded = $extExcluded
} | ConvertTo-Json -Compress -Depth 3
`;
  }
};

export const mapExtendedLogDataToResults = (
  domain: ScanDomainId,
  data: Record<string, any> | null,
  isOffline: boolean,
  safeDrive: string
): ExtendedLogScanBundle => {
  const checks: ScanCheckDetail[] = [];
  const issues: ScanIssue[] = [];
  const diagnosticEvents: ExtractedDiagnosticEvent[] = [];
  const nowTs = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const prefixKo = isOffline ? `오프라인 ${safeDrive} ` : '';
  const prefixEn = isOffline ? `Offline ${safeDrive} ` : '';
  const d = data || {};

  const pushCheck = (
    id: string,
    labelKo: string,
    labelEn: string,
    measuredKo: string,
    measuredEn: string,
    status: CheckStatus
  ) => {
    checks.push({ id, labelKo, labelEn, measuredKo, measuredEn, status, deepOnly: true });
  };

  if (domain === 'update_store') {
    const setupFail = clampInt(d.setupFail);
    const setupSample = cleanSnippet(d.setupSample, 110);
    pushCheck(
      'chk_setup_evtx_log',
      `${prefixKo}Setup 이벤트 채널 (KB 설치 · 롤백 이력, 심층)`,
      `${prefixEn}Setup Event Channel (KB Install / Rollback, Deep)`,
      setupFail > 0 ? `실패·롤백 ${setupFail}건` : '실패·롤백 없음',
      setupFail > 0 ? `${setupFail} failure/rollback event(s)` : 'No KB failures or rollbacks',
      setupFail > 0 ? 'warning' : 'passed'
    );
    if (setupFail > 0) {
      issues.push(
        makeIssue({
          id: 'wu_setup_evtx_failures',
          domain,
          severity: setupFail >= 3 ? 'critical' : 'warning',
          titleKo: `Setup 이벤트 채널에 KB 업데이트 실패·롤백(${setupFail}건)이 기록되었습니다`,
          titleEn: `${setupFail} KB install failure/rollback event(s) in Setup event channel`,
          evidenceKo: setupSample || `Setup.evtx ID 3/4 오류 ${setupFail}건`,
          evidenceEn: setupSample || `${setupFail} Setup.evtx ID 3/4 events`,
          impactKo: '누적 업데이트가 반복 설치·롤백되며 부팅 지연이나 기능 손상을 유발합니다.',
          impactEn: 'Repeated KB rollbacks delay startup and leave servicing inconsistent.',
          recommendedFixKey: 'fixWindowsUpdate'
        })
      );
      diagnosticEvents.push({
        id: 'evt-setup-evtx',
        kind: 'update_error',
        code: 'Setup.evtx',
        source: 'Windows Setup Event Log',
        timestamp: nowTs,
        occurrenceCount: setupFail,
        detailKo: setupSample || `Setup 채널 KB 실패·롤백 ${setupFail}건`,
        detailEn: setupSample || `${setupFail} Setup channel failures`,
        recommendedFixKey: 'fixWindowsUpdate',
        severity: setupFail >= 3 ? 'critical' : 'warning'
      });
    }

    const setupActErr = clampInt(d.setupActErr);
    const setupActSample = cleanSnippet(d.setupActSample, 110);
    const blockers = Array.isArray(d.compatBlockers)
      ? d.compatBlockers.map((x) => cleanSnippet(x, 50)).filter(Boolean)
      : [];
    const hasCompatIssue = setupActErr > 0 || blockers.length > 0;
    pushCheck(
      'chk_panther_compat_log',
      `${prefixKo}Panther setupact.log · CompatData*.xml 호환성 차단 (심층)`,
      `${prefixEn}Panther setupact.log & CompatData*.xml Blockers (Deep)`,
      blockers.length > 0
        ? `호환성 차단 ${blockers.length}건 (${blockers.slice(0, 2).join(', ')})`
        : setupActErr > 0
        ? `setupact.log 오류 ${setupActErr}건`
        : '차단 항목 없음',
      blockers.length > 0
        ? `${blockers.length} blocker(s): ${blockers.slice(0, 2).join(', ')}`
        : setupActErr > 0
        ? `${setupActErr} setupact.log error(s)`
        : 'No upgrade blockers',
      hasCompatIssue ? 'warning' : 'passed'
    );
    if (hasCompatIssue) {
      issues.push(
        makeIssue({
          id: 'wu_panther_compat_blockers',
          domain,
          severity: blockers.length > 0 ? 'warning' : 'info',
          titleKo:
            blockers.length > 0
              ? `Windows 업그레이드 호환성 차단 항목(${blockers.length}건)이 감지되었습니다`
              : `Panther setupact.log에 설치 오류(${setupActErr}건)가 기록되었습니다`,
          titleEn:
            blockers.length > 0
              ? `${blockers.length} upgrade compatibility blocker(s) found in CompatData XML`
              : `${setupActErr} setup error(s) found in Panther setupact.log`,
          evidenceKo:
            blockers.length > 0
              ? `차단 목록: ${blockers.join(', ')}`
              : setupActSample || `setupact.log 오류 ${setupActErr}건`,
          evidenceEn:
            blockers.length > 0
              ? `Blocked: ${blockers.join(', ')}`
              : setupActSample || `${setupActErr} errors in setupact.log`,
          impactKo: '차단 앱·드라이버가 있으면 기능 업데이트가 설치 도중 중단되거나 롤백됩니다.',
          impactEn: 'Compatibility blockers stop feature upgrades from completing.',
          recommendedFixKey: 'fixWindowsUpdate',
          safeToBatch: false
        })
      );
    }

    const blueBoxErr = clampInt(d.blueBoxErr);
    const blueBoxSample = cleanSnippet(d.blueBoxSample, 110);
    const wuEtlCount = clampInt(d.wuEtlCount);
    const wuEtlMb = clampNum(d.wuEtlMb);
    const repEvtErr = clampInt(d.repEvtErr);
    const wuEtlIssue = blueBoxErr > 0 || repEvtErr > 0 || wuEtlMb > 500;
    pushCheck(
      'chk_mosetup_wu_etl',
      `${prefixKo}MoSetup BlueBox.log · WindowsUpdate ETL 기록 (심층)`,
      `${prefixEn}MoSetup BlueBox.log & WindowsUpdate ETL Logs (Deep)`,
      wuEtlIssue
        ? `BlueBox ${blueBoxErr}건 · ETL ${wuEtlCount}개(${wuEtlMb}MB)${repEvtErr > 0 ? ` · 실패 ${repEvtErr}` : ''}`
        : `오류 없음 · ETL ${wuEtlCount}개(${wuEtlMb}MB)`,
      wuEtlIssue
        ? `BlueBox ${blueBoxErr} · ETL ${wuEtlCount} (${wuEtlMb}MB)`
        : `Clean · ETL ${wuEtlCount} (${wuEtlMb}MB)`,
      wuEtlIssue ? 'warning' : 'passed'
    );
    if (wuEtlIssue) {
      issues.push(
        makeIssue({
          id: 'wu_mosetup_etl_errors',
          domain,
          severity: 'warning',
          titleKo: `MoSetup/WindowsUpdate 상세 로그에 오류 또는 과다 누적(${wuEtlMb} MB)이 감지되었습니다`,
          titleEn: `MoSetup/WindowsUpdate detailed log errors or large ETL buildup (${wuEtlMb} MB)`,
          evidenceKo: blueBoxSample || `BlueBox 오류 ${blueBoxErr}건 · ReportingEvents 실패 ${repEvtErr}건 · ETL ${wuEtlMb}MB`,
          evidenceEn: blueBoxSample || `BlueBox ${blueBoxErr} · ReportingEvents ${repEvtErr} · ETL ${wuEtlMb}MB`,
          impactKo: '업데이트 엔진 임시 캐시 및 이전 실패 로그가 누적되어 후속 업데이트를 방해합니다.',
          impactEn: 'Accumulated servicing errors and ETL logs slow or break updates.',
          recommendedFixKey: 'clearWUCache'
        })
      );
    }

    const bitsErr = clampInt(d.bitsErr);
    const bitsSample = cleanSnippet(d.bitsSample, 110);
    pushCheck(
      'chk_bits_operational_log',
      `${prefixKo}BITS-Client/Operational 다운로드 전송 오류 로그 (심층)`,
      `${prefixEn}BITS-Client/Operational Transfer Error Log (Deep)`,
      bitsErr > 0 ? `전송 오류 ${bitsErr}건` : '전송 오류 0건',
      bitsErr > 0 ? `${bitsErr} BITS error(s)` : '0 BITS errors',
      bitsErr > 0 ? 'warning' : 'passed'
    );
    if (bitsErr > 0) {
      issues.push(
        makeIssue({
          id: 'wu_bits_operational_errors',
          domain,
          severity: 'warning',
          titleKo: `BITS 백그라운드 전송 로그에 다운로드 오류(${bitsErr}건)가 기록되었습니다`,
          titleEn: `${bitsErr} download error(s) in BITS-Client/Operational log`,
          evidenceKo: bitsSample || `BITS-Client/Operational 오류 ${bitsErr}건`,
          evidenceEn: bitsSample || `${bitsErr} BITS operational errors`,
          impactKo: '업데이트나 Store 패키지 다운로드가 중단·지연되는 원인이 됩니다.',
          impactEn: 'Stalls background downloads for Windows Update and Store apps.',
          recommendedFixKey: 'clearBitsQueue'
        })
      );
    }
  } else if (domain === 'network_dns') {
    const nsErr = clampInt(d.nsErr);
    const nsSample = cleanSnippet(d.nsSample, 110);
    pushCheck(
      'chk_netsetup_log',
      `${prefixKo}NetSetup.LOG 도메인 가입 · 이름 변경 오류 (심층)`,
      `${prefixEn}NetSetup.LOG Domain Join & Rename Log (Deep)`,
      nsErr > 0 ? `오류 ${nsErr}건` : '오류 기록 없음',
      nsErr > 0 ? `${nsErr} error(s)` : 'No NetSetup errors',
      nsErr > 0 ? 'warning' : 'passed'
    );
    if (nsErr > 0) {
      issues.push(
        makeIssue({
          id: 'net_netsetup_log_errors',
          domain,
          severity: 'info',
          titleKo: `NetSetup.LOG에 도메인 가입/워크그룹/이름 변경 오류(${nsErr}건)가 기록되었습니다`,
          titleEn: `${nsErr} domain/workgroup/rename error(s) recorded in NetSetup.LOG`,
          evidenceKo: nsSample || `Windows\\debug\\NetSetup.LOG 오류 ${nsErr}건`,
          evidenceEn: nsSample || `${nsErr} errors in NetSetup.LOG`,
          impactKo: '사내 도메인 인증 또는 PC 이름 변경 작업이 실패한 흔적일 수 있습니다.',
          impactEn: 'Indicates failed domain join, workgroup, or computer rename attempts.',
          recommendedFixKey: 'netReset',
          safeToBatch: false
        })
      );
    }

    const wlanErr = clampInt(d.wlanErr);
    const wlanSample = cleanSnippet(d.wlanSample, 110);
    pushCheck(
      'chk_wlan_operational_log',
      `${prefixKo}WLAN-AutoConfig/Operational Wi-Fi 인증 · 끊김 로그 (심층)`,
      `${prefixEn}WLAN-AutoConfig/Operational Disconnect Log (Deep)`,
      wlanErr > 0 ? `인증·연결 실패 ${wlanErr}건` : '최근 인증 실패 0건',
      wlanErr > 0 ? `${wlanErr} WLAN error(s)` : '0 WLAN auth failures',
      wlanErr > 0 ? 'warning' : 'passed'
    );
    if (wlanErr > 0) {
      issues.push(
        makeIssue({
          id: 'net_wlan_operational_errors',
          domain,
          severity: 'warning',
          titleKo: `Wi-Fi 무선 연결 상세 로그에 인증·끊김 오류(${wlanErr}건)가 감지되었습니다`,
          titleEn: `${wlanErr} Wi-Fi disconnect/auth failure(s) in WLAN-AutoConfig log`,
          evidenceKo: wlanSample || `WLAN-AutoConfig/Operational 오류 ${wlanErr}건`,
          evidenceEn: wlanSample || `${wlanErr} WLAN operational errors`,
          impactKo: '무선 랜 인증 실패 또는 절전 복귀 후 간헐적 연결 끊김이 발생할 수 있습니다.',
          impactEn: 'Causes intermittent Wi-Fi drops and authentication failures.',
          recommendedFixKey: 'netReset'
        })
      );
    }
  } else if (domain === 'bsod_driver') {
    const ntbtCount = clampInt(d.ntbtCount);
    const ntbtDrivers = Array.isArray(d.ntbtDrivers)
      ? d.ntbtDrivers.map((x) => cleanSnippet(x, 50)).filter(Boolean)
      : [];
    pushCheck(
      'chk_ntbtlog_boot_drivers',
      `${prefixKo}ntbtlog.txt 부팅 로깅 드라이버 실패 (심층)`,
      `${prefixEn}ntbtlog.txt Boot Driver Load Failures (Deep)`,
      ntbtCount > 0 ? `미로드 ${ntbtCount}건${ntbtDrivers[0] ? ` (${ntbtDrivers[0]})` : ''}` : '부팅 로깅 실패 없음',
      ntbtCount > 0 ? `${ntbtCount} unloaded driver(s)` : 'No boot failure log',
      ntbtCount > 0 ? 'warning' : 'passed'
    );
    if (ntbtCount > 0) {
      issues.push(
        makeIssue({
          id: 'drv_ntbtlog_not_loaded',
          domain,
          severity: 'warning',
          titleKo: `ntbtlog.txt에 부팅 시 로드 실패한 드라이버(${ntbtCount}건)가 기록되었습니다`,
          titleEn: `${ntbtCount} driver(s) failed to load in ntbtlog.txt`,
          evidenceKo: ntbtDrivers.length > 0 ? `BOOTLOG_NOT_LOADED: ${ntbtDrivers.join(', ')}` : `미로드 항목 ${ntbtCount}건`,
          evidenceEn: ntbtDrivers.length > 0 ? `BOOTLOG_NOT_LOADED: ${ntbtDrivers.join(', ')}` : `${ntbtCount} unloaded entries`,
          impactKo: '드라이버 로드 충돌로 안전 모드 전환 또는 부팅 지연을 초래할 수 있습니다.',
          impactEn: 'May trigger startup delays or prevent clean driver initialization.',
          recommendedFixKey: 'enableMinidump',
          safeToBatch: false
        })
      );
    }

    const ciErr = clampInt(d.ciErr);
    const ciSample = cleanSnippet(d.ciSample, 110);
    pushCheck(
      'chk_codeintegrity_log',
      `${prefixKo}CodeIntegrity/Operational 서명 · HVCI 차단 드라이버 (심층)`,
      `${prefixEn}CodeIntegrity/Operational Signature & HVCI Blocks (Deep)`,
      ciErr > 0 ? `차단 기록 ${ciErr}건` : '서명 차단 드라이버 0건',
      ciErr > 0 ? `${ciErr} blocked event(s)` : '0 blocked drivers',
      ciErr > 0 ? 'warning' : 'passed'
    );
    if (ciErr > 0) {
      issues.push(
        makeIssue({
          id: 'drv_codeintegrity_blocks',
          domain,
          severity: 'warning',
          titleKo: `CodeIntegrity 로그에 서명 오류·메모리 무결성 차단(${ciErr}건)이 기록되었습니다`,
          titleEn: `${ciErr} driver/binary block(s) in CodeIntegrity/Operational log`,
          evidenceKo: ciSample || `CodeIntegrity/Operational 오류 ${ciErr}건`,
          evidenceEn: ciSample || `${ciErr} CodeIntegrity operational events`,
          impactKo: '구형/미서명 드라이버가 차단되어 장치 오작동 또는 보안 부팅 경고가 발생합니다.',
          impactEn: 'Blocked unsigned drivers cause device failures or HVCI warnings.',
          recommendedFixKey: 'sfc',
          safeToBatch: false
        })
      );
      diagnosticEvents.push({
        id: 'evt-codeintegrity',
        kind: 'driver_fault',
        code: 'CodeIntegrity',
        source: 'CodeIntegrity/Operational',
        timestamp: nowTs,
        occurrenceCount: ciErr,
        detailKo: ciSample || `서명·HVCI 차단 ${ciErr}건`,
        detailEn: ciSample || `${ciErr} CodeIntegrity blocks`,
        recommendedFixKey: 'sfc',
        severity: 'warning'
      });
    }
  } else if (domain === 'apps_runtime') {
    const werFiles = clampInt(d.werFiles);
    const topApp = cleanSnippet(d.werTopApp, 50);
    const topMod = cleanSnippet(d.werTopMod, 50);
    const topCode = cleanSnippet(d.werTopCode, 24);
    const topCount = clampInt(d.werTopCount);
    const hasRecurringWer = topCount >= 2;
    pushCheck(
      'chk_wer_report_content',
      `${prefixKo}WER Report.wer 충돌 모듈 · 예외 코드 분석 (심층)`,
      `${prefixEn}WER Report.wer Fault Module & Exception Parser (Deep)`,
      hasRecurringWer
        ? `${topApp} ${topCount}회 (${topMod || topCode || '모듈 확인'})`
        : werFiles > 0
        ? `보고서 ${werFiles}건 파싱 (반복 없음)`
        : '반복 충돌 보고서 없음',
      hasRecurringWer
        ? `${topApp} x${topCount} (${topMod || topCode || 'fault'})`
        : werFiles > 0
        ? `${werFiles} parsed (non-recurring)`
        : 'No recurring WER crash reports',
      hasRecurringWer ? 'warning' : 'passed'
    );
    if (hasRecurringWer) {
      issues.push(
        makeIssue({
          id: 'app_wer_recurring_crash',
          domain,
          severity: topCount >= 5 ? 'critical' : 'warning',
          titleKo: `WER Report.wer 분석 결과 '${topApp}' 앱이 반복 충돌(${topCount}회)했습니다`,
          titleEn: `Recurring crash in '${topApp}' (${topCount}x) parsed from WER Report.wer`,
          evidenceKo: `앱: ${topApp}${topMod ? ` · 모듈: ${topMod}` : ''}${topCode ? ` · 예외: ${topCode}` : ''}`,
          evidenceEn: `App: ${topApp}${topMod ? ` · Module: ${topMod}` : ''}${topCode ? ` · Code: ${topCode}` : ''}`,
          impactKo: '동일 모듈에서 반복 종료가 발생하므로 앱 업데이트/재설치 또는 런타임 복구가 필요합니다.',
          impactEn: 'Repeated faults in the same module point to a broken runtime or app build.',
          recommendedFixKey: 'clearWER'
        })
      );
      diagnosticEvents.push({
        id: `evt-wer-${topApp}`,
        kind: 'app_crash',
        code: topCode || 'WER',
        source: 'WER Report.wer',
        timestamp: nowTs,
        occurrenceCount: topCount,
        detailKo: `${topApp} (${topMod || '모듈 미상'}) ${topCount}회 충돌`,
        detailEn: `${topApp} (${topMod || 'unknown module'}) ${topCount} crashes`,
        recommendedFixKey: 'clearWER',
        severity: topCount >= 5 ? 'critical' : 'warning'
      });
    }

    const offlineRel = Boolean(d.offlineUnavailableRel);
    const relCrash = clampInt(d.relCrash);
    const relHang = clampInt(d.relHang);
    const relSample = cleanSnippet(d.relSample, 100);
    const relTotal = relCrash + relHang;
    pushCheck(
      'chk_reliability_records',
      `${prefixKo}신뢰성 모니터 (Win32_ReliabilityRecords 14일 이력, 심층)`,
      `${prefixEn}Reliability Monitor (Win32_ReliabilityRecords 14d, Deep)`,
      offlineRel
        ? '오프라인 미지원 (실시간 Windows 전용)'
        : relTotal > 0
        ? `충돌 ${relCrash}건 · 응답 없음 ${relHang}건`
        : '최근 14일 중대 충돌 0건',
      offlineRel
        ? 'Offline N/A (live Windows only)'
        : relTotal > 0
        ? `Crashes ${relCrash} · Hangs ${relHang}`
        : '0 critical reliability events',
      offlineRel ? 'passed' : relTotal >= 4 ? 'warning' : 'passed'
    );
    if (!offlineRel && relTotal >= 4) {
      issues.push(
        makeIssue({
          id: 'app_reliability_instability',
          domain,
          severity: relTotal >= 10 ? 'critical' : 'warning',
          titleKo: `신뢰성 모니터에 최근 14일 앱 충돌·응답 없음(${relTotal}건)이 누적되었습니다`,
          titleEn: `${relTotal} reliability crash/hang events in the last 14 days`,
          evidenceKo: relSample ? `최근 기록: ${relSample} (충돌 ${relCrash} · 정지 ${relHang})` : `충돌 ${relCrash} · 정지 ${relHang}`,
          evidenceEn: relSample ? `Latest: ${relSample} (crashes ${relCrash}, hangs ${relHang})` : `Crashes ${relCrash}, hangs ${relHang}`,
          impactKo: '시스템 안정성 지수 하락 및 작업 중 프로그램 강제 종료 위험이 높습니다.',
          impactEn: 'Lowers Windows Reliability Index and risks unsaved work loss.',
          recommendedFixKey: 'clearWER'
        })
      );
    }
  } else if (domain === 'integrity_disk') {
    const srtErr = clampInt(d.srtErr);
    const srtCause = cleanSnippet(d.srtCause, 110);
    pushCheck(
      'chk_srttrail_log',
      `${prefixKo}SrtTrail.txt 시동 복구 실패 원인 문서 (심층)`,
      `${prefixEn}SrtTrail.txt Startup Repair Failure Log (Deep)`,
      srtErr > 0 ? `실패 원인 ${srtErr}건${srtCause ? ` (${srtCause})` : ''}` : '시동 복구 실패 기록 없음',
      srtErr > 0 ? `${srtErr} failure cause(s)` : 'No Startup Repair failures',
      srtErr > 0 ? 'failed' : 'passed'
    );
    if (srtErr > 0) {
      issues.push(
        makeIssue({
          id: 'int_srttrail_failure',
          domain,
          severity: 'critical',
          titleKo: `시동 복구(SrtTrail.txt)에 부팅 실패 원인(${srtErr}건)이 기록되어 있습니다`,
          titleEn: `${srtErr} Startup Repair failure root cause(s) found in SrtTrail.txt`,
          evidenceKo: srtCause || `SrtTrail.txt 실패 기록 ${srtErr}건`,
          evidenceEn: srtCause || `${srtErr} failures in SrtTrail.txt`,
          impactKo: 'Windows 자동 시동 복구가 실패한 핵심 원인 문서이므로 BCD/WinRE/SFC 점검이 필수입니다.',
          impactEn: 'Indicates a failed automatic Startup Repair; inspect BCD/WinRE/SFC immediately.',
          recommendedFixKey: 'fixWinRE',
          safeToBatch: false
        })
      );
    }

    const dismErr = clampInt(d.dismErr);
    const dismSample = cleanSnippet(d.dismSample, 110);
    pushCheck(
      'chk_dism_log_file',
      `${prefixKo}DISM dism.log 실패 코드 · 패키지 오류 로그 (심층)`,
      `${prefixEn}DISM dism.log Failure Codes & Package Errors (Deep)`,
      dismErr > 0 ? `오류 ${dismErr}건` : 'DISM 로그 오류 없음',
      dismErr > 0 ? `${dismErr} DISM log error(s)` : 'No DISM log errors',
      dismErr > 0 ? 'warning' : 'passed'
    );
    if (dismErr > 0) {
      issues.push(
        makeIssue({
          id: 'int_dism_log_errors',
          domain,
          severity: 'warning',
          titleKo: `DISM 상세 로그(dism.log)에 실패 기록(${dismErr}건)이 남아 있습니다`,
          titleEn: `${dismErr} failure line(s) recorded in Windows\\Logs\\DISM\\dism.log`,
          evidenceKo: dismSample || `dism.log 오류 ${dismErr}건`,
          evidenceEn: dismSample || `${dismErr} errors in dism.log`,
          impactKo: '이전 이미지 복구 또는 기능 설치 실패의 흔적으로 컴포넌트 저장소 재점검이 필요합니다.',
          impactEn: 'Shows prior servicing/DISM failures requiring component store repair.',
          recommendedFixKey: 'dism'
        })
      );
    }

    const kbErr = clampInt(d.kbErr);
    const kbSample = cleanSnippet(d.kbSample, 110);
    pushCheck(
      'chk_kernel_boot_log',
      `${prefixKo}Kernel-Boot/Operational 부팅 모드 · 빠른 시작 오류 (심층)`,
      `${prefixEn}Kernel-Boot/Operational Boot Mode & Fast Startup (Deep)`,
      kbErr > 0 ? `부팅 오류 ${kbErr}건` : '부팅 채널 오류 0건',
      kbErr > 0 ? `${kbErr} Kernel-Boot error(s)` : '0 Kernel-Boot errors',
      kbErr > 0 ? 'warning' : 'passed'
    );
    if (kbErr > 0) {
      issues.push(
        makeIssue({
          id: 'int_kernel_boot_errors',
          domain,
          severity: 'warning',
          titleKo: `Kernel-Boot 이벤트 채널에 부팅·빠른 시작 오류(${kbErr}건)가 기록되었습니다`,
          titleEn: `${kbErr} boot / fast-startup error(s) in Kernel-Boot/Operational`,
          evidenceKo: kbSample || `Kernel-Boot/Operational 오류 ${kbErr}건`,
          evidenceEn: kbSample || `${kbErr} Kernel-Boot errors`,
          impactKo: '빠른 시작 복귀 실패, 보안 부팅 경고 또는 간헐적 부팅 멈춤을 유발할 수 있습니다.',
          impactEn: 'Can trigger Fast Startup resume failures or boot stalls.',
          recommendedFixKey: 'fixWinRE'
        })
      );
    }

    const chkErr = clampInt(d.chkErr);
    const chkSample = cleanSnippet(d.chkSample, 110);
    pushCheck(
      'chk_wininit_chkdsk_log',
      `${prefixKo}Wininit / chkdsk 재부팅 디스크 검사 로그 (심층)`,
      `${prefixEn}Wininit / Chkdsk Boot-Time Disk Check Log (Deep)`,
      chkErr > 0 ? `검사·복구 경고 ${chkErr}건` : '파일 시스템 복구 이력 없음',
      chkErr > 0 ? `${chkErr} disk check warning(s)` : 'No Chkdsk repair alerts',
      chkErr > 0 ? 'warning' : 'passed'
    );
    if (chkErr > 0) {
      issues.push(
        makeIssue({
          id: 'int_wininit_chkdsk_findings',
          domain,
          severity: 'warning',
          titleKo: `재부팅 디스크 검사(Wininit/chkdsk)에 오류·복구 기록(${chkErr}건)이 발견되었습니다`,
          titleEn: `${chkErr} Wininit/Chkdsk disk error/repair record(s) found`,
          evidenceKo: chkSample || `Application.evtx Wininit/Chkdsk ID 1001 (${chkErr}건)`,
          evidenceEn: chkSample || `${chkErr} Wininit/Chkdsk ID 1001 event(s)`,
          impactKo: '파일 시스템 손상 또는 저장장치 불량 섹터 전조일 수 있으므로 데이터 백업을 권장합니다.',
          impactEn: 'May indicate filesystem corruption or early disk media degradation.',
          recommendedFixKey: 'sfc',
          safeToBatch: false
        })
      );
    }
  } else if (domain === 'perf_power') {
    const srumExists = Boolean(d.srumExists);
    const srumMb = clampNum(d.srumMb);
    const energyErr = clampInt(d.energyErr);
    const energyWarn = clampInt(d.energyWarn);
    const batHealth = typeof d.batHealth === 'number' && d.batHealth >= 0 ? Math.min(100, d.batHealth) : null;
    const sleepRed = clampInt(d.sleepRed);
    const hasPowerIssue = srumMb >= 500 || energyErr >= 5 || (batHealth !== null && batHealth < 70) || sleepRed >= 3;
    const parts: string[] = [];
    if (srumExists) parts.push(`SRUDB ${srumMb}MB`);
    if (batHealth !== null) parts.push(`배터리 ${batHealth}%`);
    if (energyErr > 0) parts.push(`전원오류 ${energyErr}`);
    if (sleepRed > 0) parts.push(`절전과소모 ${sleepRed}`);
    pushCheck(
      'chk_powercfg_and_srum',
      `${prefixKo}powercfg 리포트 파싱 · SRUDB.dat 자원 사용 기록 (심층)`,
      `${prefixEn}powercfg Reports & SRUDB.dat Resource Log (Deep)`,
      parts.length > 0 ? parts.join(' · ') : srumExists ? `SRUDB ${srumMb} MB` : 'SRUDB 기록 없음',
      parts.length > 0
        ? `SRUDB ${srumMb}MB${batHealth !== null ? ` · Bat ${batHealth}%` : ''}${energyErr ? ` · Err ${energyErr}` : ''}`
        : 'SRUDB clean',
      hasPowerIssue ? 'warning' : 'passed'
    );
    if (hasPowerIssue) {
      issues.push(
        makeIssue({
          id: 'perf_powercfg_srum_alert',
          domain,
          severity: 'warning',
          titleKo: '전원 진단 리포트(powercfg) 또는 SRUDB.dat에 과다 누적·소모 이상이 감지되었습니다',
          titleEn: 'Power diagnostic report (powercfg) or SRUDB.dat bloat/drain issue detected',
          evidenceKo: parts.join(' · ') || `SRUDB ${srumMb}MB · EnergyErr ${energyErr} (경고 ${energyWarn})`,
          evidenceEn: `SRUDB ${srumMb}MB · EnergyErr ${energyErr}/${energyWarn} · SleepRed ${sleepRed}`,
          impactKo: '대기 전력 누수, 노트북 배터리 급감 또는 SRUDB 비대화로 인한 CPU 점유를 유발할 수 있습니다.',
          impactEn: 'Causes battery drain, standby wake issues, or SRUDB background disk/CPU load.',
          recommendedFixKey: 'fixSleepWakeBug',
          safeToBatch: false
        })
      );
    }
  } else if (domain === 'peripherals_audio') {
    const dsmErr = clampInt(d.dsmErr);
    const pnpCfgErr = clampInt(d.pnpCfgErr);
    const total = dsmErr + pnpCfgErr;
    const sample = cleanSnippet(d.dsmSample || d.pnpCfgSample, 110);
    pushCheck(
      'chk_dsm_pnp_config_log',
      `${prefixKo}DeviceSetupManager · Kernel-PnP 장치 설치 오류 (심층)`,
      `${prefixEn}DeviceSetupManager & Kernel-PnP Config Log (Deep)`,
      total > 0 ? `DSM ${dsmErr}건 · Kernel-PnP ${pnpCfgErr}건` : '장치 설치 오류 0건',
      total > 0 ? `DSM ${dsmErr} · Kernel-PnP ${pnpCfgErr}` : '0 device setup failures',
      total > 0 ? 'warning' : 'passed'
    );
    if (total > 0) {
      issues.push(
        makeIssue({
          id: 'peri_dsm_pnp_setup_failures',
          domain,
          severity: 'warning',
          titleKo: `장치 설정(DeviceSetupManager/Kernel-PnP) 로그에 설치 오류(${total}건)가 기록되었습니다`,
          titleEn: `${total} device setup error(s) in DeviceSetupManager / Kernel-PnP logs`,
          evidenceKo: sample || `DSM ${dsmErr}건 · Kernel-PnP ${pnpCfgErr}건`,
          evidenceEn: sample || `DSM ${dsmErr} · Kernel-PnP ${pnpCfgErr}`,
          impactKo: '주변장치 드라이버 자동 다운로드 지연이나 인식 실패 원인이 됩니다.',
          impactEn: 'Delays driver staging and causes peripheral initialization failures.',
          recommendedFixKey: 'fixPnP'
        })
      );
    }
  } else if (domain === 'security_shell') {
    const defThreat = clampInt(d.defThreat);
    const defStop = clampInt(d.defStop);
    const hasDefIssue = defThreat > 0 || defStop > 0;
    pushCheck(
      'chk_defender_operational_log',
      `${prefixKo}Windows Defender/Operational 탐지 · 보호 중단 로그 (심층)`,
      `${prefixEn}Windows Defender/Operational Detection & Stops (Deep)`,
      hasDefIssue ? `탐지·격리 ${defThreat}건 · 보호 중단 ${defStop}건` : '최근 위협·보호 중단 0건',
      hasDefIssue ? `Threats ${defThreat} · Stops ${defStop}` : '0 Defender alerts',
      defStop > 0 ? 'failed' : defThreat > 0 ? 'warning' : 'passed'
    );
    if (hasDefIssue) {
      issues.push(
        makeIssue({
          id: 'sec_defender_operational_alerts',
          domain,
          severity: defStop > 0 ? 'critical' : 'warning',
          titleKo: `Defender 로그에 위협 탐지(${defThreat}건) 또는 실시간 보호 중단(${defStop}건)이 기록되었습니다`,
          titleEn: `Defender operational log shows ${defThreat} threat(s) / ${defStop} protection stop(s)`,
          evidenceKo: `Windows Defender/Operational (ID 1116/1117: ${defThreat}, ID 5001/5010/5012: ${defStop})`,
          evidenceEn: `Defender Operational IDs 1116/1117=${defThreat}, 5001/5010/5012=${defStop}`,
          impactKo: '악성 파일 흔적 또는 실시간 감시 비활성화 이력이 있으므로 정밀 검사를 권장합니다.',
          impactEn: 'Indicates malware activity or disabled real-time protection events.',
          recommendedFixKey: defStop > 0 ? 'fixDefender' : 'defenderScan',
          safeToBatch: false
        })
      );
    }

    const taskErr = clampInt(d.taskErr);
    const secFail = clampInt(d.secFail);
    const secLock = clampInt(d.secLock);
    const hasAuditIssue = taskErr >= 5 || secFail >= 10 || secLock >= 2;
    pushCheck(
      'chk_task_security_audit_log',
      `${prefixKo}TaskScheduler 실패 · Security.evtx 로그인 실패 건수 (심층)`,
      `${prefixEn}TaskScheduler Failures & Security Logon Audit Counts (Deep)`,
      `작업 실패 ${taskErr} · 로그인 실패 ${secFail} · 잠금 ${secLock}`,
      `Tasks ${taskErr} · Failed logons ${secFail} · Lockouts ${secLock}`,
      hasAuditIssue ? 'warning' : 'passed'
    );
    if (hasAuditIssue) {
      issues.push(
        makeIssue({
          id: 'sec_task_logon_audit_alert',
          domain,
          severity: secLock >= 2 || secFail >= 25 ? 'warning' : 'info',
          titleKo: `예약 작업 실패(${taskErr}건) 또는 비정상 로그인 시도(${secFail}건 · 잠금 ${secLock}건)가 감지되었습니다`,
          titleEn: `Task failures (${taskErr}) or elevated failed logons (${secFail}, lockouts ${secLock})`,
          evidenceKo: `건수 요약만 수집(계정명 비수집): Task=${taskErr}, 4625=${secFail}, 4740=${secLock}`,
          evidenceEn: `Count-only audit (no usernames): Task=${taskErr}, 4625=${secFail}, 4740=${secLock}`,
          impactKo: '반복 실패 예약 작업이나 원격 로그인 시도가 누적되고 있을 수 있습니다.',
          impactEn: 'Signals broken scheduled tasks or repeated failed logon attempts.',
          recommendedFixKey: 'repairServices',
          safeToBatch: false
        })
      );
    }
  }

  const historicalExcludedCount = clampInt(d.extExcluded);
  return {
    checks,
    issues,
    diagnosticEvents,
    historicalExcludedCount: historicalExcludedCount > 0 ? historicalExcludedCount : undefined
  };
};

export const runExtendedWindowsLogScan = async (
  domain: ScanDomainId,
  opts: {
    depth: ScanDepth;
    isOfflineTarget: boolean;
    targetDrive?: string;
    baselineCutoffIso?: string | null;
  }
): Promise<ExtendedLogScanBundle> => {
  if (opts.depth !== 'deep') {
    return { checks: [], issues: [], diagnosticEvents: [] };
  }
  const safeDrive = sanitizeWinDrivePrefix(opts.targetDrive);
  try {
    const script = opts.isOfflineTarget
      ? buildOfflineExtendedScript(domain, safeDrive, opts.baselineCutoffIso)
      : buildLiveExtendedScript(domain, opts.baselineCutoffIso);
    const res = await systemApi.runPowerShell(
      script,
      `AutoScan:ExtLogs:${opts.isOfflineTarget ? 'WinPE:' : ''}${domain}`
    );
    if (res && res.success === false) {
      throw new Error(res.error || 'PowerShell execution failed');
    }
    const parsed = safeExtractJson(res?.output);
    if (!parsed) {
      throw new Error('Extended log probe returned empty or invalid JSON');
    }
    return mapExtendedLogDataToResults(domain, parsed, opts.isOfflineTarget, safeDrive);
  } catch (err) {
    const reason = cleanSnippet((err as Error)?.message || '확장 로그 점검 실패', 120);
    return {
      checks: [
        {
          id: `chk_ext_logs_probe_status_${domain}`,
          labelKo: `확장 Windows 로그 점검 상태 (${domain})`,
          labelEn: `Extended Windows Log Probe Status (${domain})`,
          measuredKo: `점검 실패: ${reason}`,
          measuredEn: `Probe failed: ${reason}`,
          status: 'warning',
          deepOnly: true
        }
      ],
      issues: [],
      diagnosticEvents: []
    };
  }
};

/**
 * WinPE CMD-only fallback (no PowerShell) for file-based Windows logs.
 * NOTE: .evtx channels are intentionally omitted here so CMD never emits fake healthy checks.
 */
export const buildExtendedLogOfflineCmdParts = (domain: ScanDomainId, safeDrive: string): string[] => {
  const drv = sanitizeWinDrivePrefix(safeDrive);
  if (domain === 'integrity_disk') {
    return [
      `echo ==EXT_SRTTRAIL==`,
      `if exist "${drv}\\Windows\\System32\\LogFiles\\Srt\\SrtTrail.txt" (type "${drv}\\Windows\\System32\\LogFiles\\Srt\\SrtTrail.txt" 2>nul | findstr /i /c:"Root cause found" /c:"Error code =" 2>nul | findstr /v /i /r "Error.code.=.0x00*\\>" 2>nul | find /c /v "") else (echo 0)`,
      `echo ==EXT_DISMLOG==`,
      `if exist "${drv}\\Windows\\Logs\\DISM\\dism.log" (findstr /i /c:", Error " /c:"0x800" "${drv}\\Windows\\Logs\\DISM\\dism.log" 2>nul | findstr /v /i /r "HRESULT=0x00*\\>" 2>nul | find /c /v "") else (echo 0)`
    ];
  }
  if (domain === 'bsod_driver') {
    return [
      `echo ==EXT_NTBTLOG==`,
      `if exist "${drv}\\Windows\\ntbtlog.txt" (type "${drv}\\Windows\\ntbtlog.txt" 2>nul | findstr /i /c:"BOOTLOG_NOT_LOADED" 2>nul | find /c /v "") else (echo 0)`
    ];
  }
  if (domain === 'network_dns') {
    return [
      `echo ==EXT_NETSETUP==`,
      `if exist "${drv}\\Windows\\debug\\NetSetup.LOG" (findstr /i /c:"failed" /c:"error" "${drv}\\Windows\\debug\\NetSetup.LOG" 2>nul | findstr /v /i /r "status:.0x00*\\> successfully" 2>nul | find /c /v "") else (echo 0)`
    ];
  }
  if (domain === 'update_store') {
    return [
      `echo ==EXT_SETUPACT==`,
      `if exist "${drv}\\$WINDOWS.~BT\\Sources\\Panther\\setupact.log" (findstr /i /c:", Error " "${drv}\\$WINDOWS.~BT\\Sources\\Panther\\setupact.log" 2>nul | find /c /v "") else (if exist "${drv}\\Windows\\Panther\\setupact.log" (findstr /i /c:", Error " "${drv}\\Windows\\Panther\\setupact.log" 2>nul | find /c /v "") else (echo 0))`,
      `echo ==EXT_BLUEBOX==`,
      `if exist "${drv}\\Windows\\Logs\\MoSetup\\BlueBox.log" (findstr /i /c:"Error" /c:"Failed" "${drv}\\Windows\\Logs\\MoSetup\\BlueBox.log" 2>nul | find /c /v "") else (echo 0)`
    ];
  }
  if (domain === 'perf_power') {
    return [
      `echo ==EXT_SRUM==`,
      `if exist "${drv}\\Windows\\System32\\sru\\SRUDB.dat" (for %I in ("${drv}\\Windows\\System32\\sru\\SRUDB.dat") do echo %~zI) else (echo 0)`
    ];
  }
  return [];
};

export const parseExtendedLogOfflineCmdBundle = (
  domain: ScanDomainId,
  sections: Record<string, string>,
  safeDrive: string
): ExtendedLogScanBundle => {
  const num = (key: string) => {
    const m = /(\d+)/.exec(sections[key] || '');
    return m ? Number(m[1]) : 0;
  };
  const pickChecks = (bundle: ExtendedLogScanBundle, allowedIds: string[]): ExtendedLogScanBundle => ({
    checks: bundle.checks.filter((c) => allowedIds.includes(c.id)),
    issues: bundle.issues,
    diagnosticEvents: bundle.diagnosticEvents
  });
  if (domain === 'integrity_disk') {
    return pickChecks(
      mapExtendedLogDataToResults(
        domain,
        { srtErr: num('EXT_SRTTRAIL'), dismErr: num('EXT_DISMLOG'), kbErr: 0, chkErr: 0 },
        true,
        safeDrive
      ),
      ['chk_srttrail_log', 'chk_dism_log_file']
    );
  }
  if (domain === 'bsod_driver') {
    return pickChecks(
      mapExtendedLogDataToResults(domain, { ntbtCount: num('EXT_NTBTLOG'), ciErr: 0 }, true, safeDrive),
      ['chk_ntbtlog_boot_drivers']
    );
  }
  if (domain === 'network_dns') {
    return pickChecks(
      mapExtendedLogDataToResults(domain, { nsErr: num('EXT_NETSETUP'), wlanErr: 0 }, true, safeDrive),
      ['chk_netsetup_log']
    );
  }
  if (domain === 'update_store') {
    return pickChecks(
      mapExtendedLogDataToResults(
        domain,
        { setupActErr: num('EXT_SETUPACT'), blueBoxErr: num('EXT_BLUEBOX'), setupFail: 0, bitsErr: 0 },
        true,
        safeDrive
      ),
      ['chk_panther_compat_log', 'chk_mosetup_wu_etl']
    );
  }
  if (domain === 'perf_power') {
    const bytes = num('EXT_SRUM');
    return mapExtendedLogDataToResults(
      domain,
      { srumExists: bytes > 0, srumMb: Math.round((bytes / (1024 * 1024)) * 10) / 10 },
      true,
      safeDrive
    );
  }
  return { checks: [], issues: [], diagnosticEvents: [] };
};
