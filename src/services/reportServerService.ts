import { safeStorage } from '@/utils/safeStorage';
import { systemApi } from '@/services/systemApi';
import type { FullScanReport } from '@/services/windowsAutoScanner';
import {
  formatStorageSummaryLine,
  sanitizeShopImageDataUrl,
  type DeliveryCheckItem,
  type DeliveryInspectionRecord,
  type DeliveryLinkedScanSummary,
  type DeliveryOrderMeta,
  type DeliveryShopProfile,
  type DeliverySpecsSnapshot,
  type DeliveryStorageDevice,
  type DeliveryVerdictSummary
} from '@/services/deliveryInspectionService';

export type ServerReportKind = 'delivery' | 'diagnostic' | 'audit';

export interface ServerEndpointConfig {
  host: string;
  port: number;
  useHttps: boolean;
  senderLabel: string;
  savedAt?: string;
}

export interface ServerReportSubmissionPayload {
  schemaVersion: 2;
  kind: ServerReportKind;
  recordKey: string;
  title: string;
  certificateNo?: string;
  customerName?: string;
  technicianName?: string;
  senderLabel?: string;
  verdict: string;
  score: number | null;
  summaryLine: string;
  payload: Record<string, unknown>;
}

export interface PendingServerQueueItem {
  queueId: string;
  queuedAt: string;
  attempts: number;
  lastError: string;
  report: ServerReportSubmissionPayload;
}

export interface ServerIndexEntry {
  id: string;
  shard: string;
  kind: ServerReportKind;
  recordKey: string;
  revision: number;
  payloadHash?: string;
  receivedAt: string;
  sourceIp: string;
  senderLabel?: string;
  clientVersion?: string;
  title: string;
  certificateNo?: string;
  customerName?: string;
  technicianName?: string;
  hostname?: string;
  verdict: string;
  score: number | null;
  summaryLine: string;
  rawBytes: number;
  compressedBytes: number;
  archived?: boolean;
}

export interface ServerStatsSummary {
  totalCount: number;
  deliveryCount: number;
  diagnosticCount: number;
  auditCount: number;
  todayCount: number;
  passCount: number;
  failCount: number;
  totalRawBytes: number;
  totalCompressedBytes: number;
  savingsPercent: number;
  duplicatesSkipped: number;
}

export const SERVER_ENDPOINT_STORAGE_KEY = 'ahbi_report_server_endpoint_v1';
export const SERVER_QUEUE_STORAGE_KEY = 'ahbi_report_server_queue_v1';
export const SERVER_DEFAULT_PORT = 47820;
export const SERVER_MAX_QUEUE_ITEMS = 50;

// Optional pairing key is held strictly in JS memory for the active session
// so secrets are never written to plaintext browser localStorage.
let sessionPairingKey = '';

export const getSessionPairingKey = (): string => sessionPairingKey;
export const setSessionPairingKey = (key: string): void => {
  sessionPairingKey = String(key || '').trim().slice(0, 128);
};

export const createDefaultServerEndpoint = (): ServerEndpointConfig => ({
  host: '',
  port: SERVER_DEFAULT_PORT,
  useHttps: false,
  senderLabel: ''
});

export const validateServerHost = (rawHost: string): { valid: boolean; host: string; errorKo?: string; errorEn?: string } => {
  const host = String(rawHost || '').trim();
  if (!host) {
    return {
      valid: false,
      host: '',
      errorKo: '서버 IP 주소 또는 호스트명을 입력해 주세요.',
      errorEn: 'Please enter a server IP address or hostname.'
    };
  }
  if (/[\s/@?#\\\u0000-\u001f\u007f]/.test(host) || /^https?:/i.test(host)) {
    return {
      valid: false,
      host,
      errorKo: 'http:// 또는 경로 없이 IP 주소/호스트명만 입력해 주세요. (예: 192.168.0.10)',
      errorEn: 'Enter only an IP address or hostname without protocol/path (e.g. 192.168.0.10).'
    };
  }
  const bare = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    bare === '169.254.169.254' ||
    bare.startsWith('169.254.') ||
    bare === '0.0.0.0' ||
    bare === '::' ||
    bare === '::ffff:0.0.0.0' ||
    bare.startsWith('::ffff:169.254.') ||
    bare.startsWith('fe80:') ||
    bare === 'metadata.google.internal' ||
    bare === 'metadata'
  ) {
    return {
      valid: false,
      host,
      errorKo: '보안상 허용되지 않는 주소입니다.',
      errorEn: 'This address is not permitted.'
    };
  }
  const ipv4Match = bare.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => Number(n));
    if (octets.some((o) => o < 0 || o > 255)) {
      return {
        valid: false,
        host,
        errorKo: 'IPv4 주소의 각 숫자는 0~255 범위여야 합니다.',
        errorEn: 'Each IPv4 octet must be between 0 and 255.'
      };
    }
    return { valid: true, host };
  }
  const isHostname = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/.test(host);
  const isIpv6 = /^\[?[0-9a-fA-F:.]+\]?$/.test(host) && bare.includes(':');
  if (!isHostname && !isIpv6) {
    return {
      valid: false,
      host,
      errorKo: '올바른 IPv4/IPv6 주소 또는 호스트명 형식이 아닙니다.',
      errorEn: 'Invalid IPv4/IPv6 address or hostname format.'
    };
  }
  return { valid: true, host };
};

export const normalizeServerEndpoint = (input: Partial<ServerEndpointConfig>): ServerEndpointConfig => {
  const portNum = Number(input.port);
  return {
    host: String(input.host || '').trim().slice(0, 120),
    port: Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535 ? portNum : SERVER_DEFAULT_PORT,
    useHttps: Boolean(input.useHttps),
    senderLabel: String(input.senderLabel || '').trim().slice(0, 60),
    savedAt: input.savedAt
  };
};

export const buildServerBaseUrl = (cfg: Pick<ServerEndpointConfig, 'host' | 'port' | 'useHttps'>): string => {
  const check = validateServerHost(cfg.host);
  if (!check.valid) return '';
  const port = Number.isInteger(Number(cfg.port)) && Number(cfg.port) >= 1 && Number(cfg.port) <= 65535
    ? Number(cfg.port)
    : SERVER_DEFAULT_PORT;
  const hostFmt = check.host.includes(':') && !check.host.startsWith('[') ? `[${check.host}]` : check.host;
  return `${cfg.useHttps ? 'https' : 'http'}://${hostFmt}:${port}`;
};

export const loadServerEndpoint = (): ServerEndpointConfig => {
  try {
    const raw = safeStorage.getItem(SERVER_ENDPOINT_STORAGE_KEY);
    if (!raw) return createDefaultServerEndpoint();
    const parsed = JSON.parse(raw);
    return normalizeServerEndpoint(parsed && typeof parsed === 'object' ? parsed : {});
  } catch {
    return createDefaultServerEndpoint();
  }
};

export const saveServerEndpoint = (config: Partial<ServerEndpointConfig>): ServerEndpointConfig => {
  const normalized = normalizeServerEndpoint({
    ...config,
    savedAt: new Date().toISOString()
  });
  safeStorage.setItem(SERVER_ENDPOINT_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
};

export const loadPendingServerQueue = (): PendingServerQueueItem[] => {
  try {
    const raw = safeStorage.getItem(SERVER_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, SERVER_MAX_QUEUE_ITEMS) : [];
  } catch {
    return [];
  }
};

const savePendingServerQueue = (items: PendingServerQueueItem[]): PendingServerQueueItem[] => {
  const trimmed = items.slice(0, SERVER_MAX_QUEUE_ITEMS);
  safeStorage.setItem(SERVER_QUEUE_STORAGE_KEY, JSON.stringify(trimmed));
  return trimmed;
};

export const enqueuePendingServerReport = (
  report: ServerReportSubmissionPayload,
  lastError: string
): PendingServerQueueItem[] => {
  const current = loadPendingServerQueue();
  const existingIdx = current.findIndex(
    (item) => item.report.kind === report.kind && item.report.recordKey === report.recordKey
  );
  const entry: PendingServerQueueItem = {
    queueId: existingIdx >= 0 ? current[existingIdx].queueId : `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    queuedAt: new Date().toISOString(),
    attempts: existingIdx >= 0 ? current[existingIdx].attempts + 1 : 1,
    lastError: String(lastError || '').slice(0, 200),
    report
  };
  if (existingIdx >= 0) {
    current[existingIdx] = entry;
  } else {
    current.unshift(entry);
  }
  return savePendingServerQueue(current);
};

export const removePendingServerQueueItem = (queueId: string): PendingServerQueueItem[] => {
  const next = loadPendingServerQueue().filter((item) => item.queueId !== queueId);
  return savePendingServerQueue(next);
};

export const clearPendingServerQueue = (): void => {
  safeStorage.setItem(SERVER_QUEUE_STORAGE_KEY, '[]');
};

export const buildDeliveryServerPayload = (
  record: {
    shop: DeliveryShopProfile;
    order: DeliveryOrderMeta;
    specs: DeliverySpecsSnapshot;
    storageDevices?: DeliveryStorageDevice[];
    checklist: DeliveryCheckItem[];
    verdict: DeliveryVerdictSummary;
    linkedScan?: DeliveryLinkedScanSummary | null;
  },
  isKo: boolean = true,
  senderLabel?: string
): ServerReportSubmissionPayload => {
  const storageText =
    record.storageDevices && record.storageDevices.length > 0
      ? formatStorageSummaryLine(record.storageDevices, isKo)
      : record.specs.storageSummary || '';
  const certNo = record.order.certificateNo || `CERT_${Date.now()}`;
  const customer = record.order.customerName || '';
  return {
    schemaVersion: 2,
    kind: 'delivery',
    recordKey: `delivery:${certNo}`,
    title: isKo
      ? `출고 검수서 ${certNo}${customer ? ` (${customer})` : ''}`
      : `Delivery Report ${certNo}${customer ? ` (${customer})` : ''}`,
    certificateNo: certNo,
    customerName: customer,
    technicianName: record.shop.technicianName || '',
    senderLabel: senderLabel || record.shop.shopName || '',
    verdict: record.verdict.verdict,
    score: record.linkedScan ? record.linkedScan.overallHealthScore : null,
    summaryLine: isKo
      ? `${record.specs.cpuModel || 'PC'} · 정상 ${record.verdict.passCount}/불량 ${record.verdict.failCount}/대기 ${record.verdict.pendingCount}${storageText ? ` · ${storageText}` : ''}`
      : `${record.specs.cpuModel || 'PC'} · Pass ${record.verdict.passCount}/Fail ${record.verdict.failCount}/Pending ${record.verdict.pendingCount}`,
    payload: {
      shop: {
        ...record.shop,
        stampImageDataUrl: sanitizeShopImageDataUrl(record.shop?.stampImageDataUrl),
        signatureImageDataUrl: sanitizeShopImageDataUrl(record.shop?.signatureImageDataUrl)
      },
      order: record.order,
      specs: record.specs,
      storageDevices: record.storageDevices || [],
      checklist: record.checklist,
      verdict: record.verdict,
      linkedScan: record.linkedScan || null
    } as unknown as Record<string, unknown>
  };
};

export const buildDiagnosticServerPayload = (
  report: FullScanReport,
  isKo: boolean = true,
  senderLabel?: string
): ServerReportSubmissionPayload => {
  const criticalCount = report.issues.filter((i) => i.severity === 'critical').length;
  const warningCount = report.issues.filter((i) => i.severity === 'warning').length;
  const verdict = criticalCount > 0 ? 'fail' : warningCount > 0 ? 'pending' : 'pass';
  return {
    schemaVersion: 2,
    kind: 'diagnostic',
    recordKey: `diagnostic:${report.id}`,
    title: isKo
      ? `자동 진단 (${report.overallHealthScore}점 · 문제 ${report.issues.length}건)`
      : `Auto-Scan (${report.overallHealthScore}/100 · ${report.issues.length} issues)`,
    senderLabel: senderLabel || '',
    verdict,
    score: report.overallHealthScore,
    summaryLine: isKo
      ? `${report.telemetry?.osCaption || 'Windows'} · 위험 ${criticalCount} / 주의 ${warningCount} / 전체 ${report.totalChecks}항목`
      : `${report.telemetry?.osCaption || 'Windows'} · Critical ${criticalCount} / Warning ${warningCount} / ${report.totalChecks} checks`,
    payload: report as unknown as Record<string, unknown>
  };
};

export const submitReportToConfiguredServer = async (
  report: ServerReportSubmissionPayload,
  overrideEndpoint?: ServerEndpointConfig
): Promise<{
  success: boolean;
  status?: 'created' | 'updated' | 'duplicate';
  id?: string;
  revision?: number;
  queued?: boolean;
  error?: string;
}> => {
  const endpoint = overrideEndpoint ? normalizeServerEndpoint(overrideEndpoint) : loadServerEndpoint();
  const hostCheck = validateServerHost(endpoint.host);
  if (!hostCheck.valid) {
    return { success: false, error: hostCheck.errorKo || '서버 IP 주소가 설정되지 않았습니다.' };
  }
  const target = {
    host: hostCheck.host,
    port: endpoint.port,
    useHttps: endpoint.useHttps,
    pairingKey: getSessionPairingKey() || undefined
  };
  const enriched: ServerReportSubmissionPayload = {
    ...report,
    senderLabel: report.senderLabel || endpoint.senderLabel || ''
  };
  const res = await systemApi.sendReportToServer(target, enriched);
  if (res.success && res.data?.ok) {
    return {
      success: true,
      status: res.data.status || 'created',
      id: res.data.id,
      revision: res.data.revision
    };
  }
  const errMsg = res.error || res.data?.error || '서버 전송에 실패했습니다.';
  enqueuePendingServerReport(enriched, errMsg);
  return {
    success: false,
    queued: true,
    error: errMsg
  };
};

const escapeCsvCell = (raw: unknown): string => {
  let s = String(raw ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
};

export const formatServerRecordsCsv = (items: ServerIndexEntry[], isKo: boolean = true): string => {
  const headers = isKo
    ? ['ID', '구분', '문서번호', '제목', '고객명', '담당자', '보낸PC/IP', '판정', '점수', '개정', '원본(B)', '압축(B)', '수신시각']
    : ['ID', 'Kind', 'CertNo', 'Title', 'Customer', 'Technician', 'Source', 'Verdict', 'Score', 'Revision', 'RawBytes', 'CompressedBytes', 'ReceivedAt'];
  const rows = items.map((item) =>
    [
      item.id,
      item.kind,
      item.certificateNo || '',
      item.title,
      item.customerName || '',
      item.technicianName || '',
      item.senderLabel || item.hostname || item.sourceIp || '',
      item.verdict,
      item.score ?? '',
      item.revision,
      item.rawBytes,
      item.compressedBytes,
      item.receivedAt
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
};

export const formatBytesCompact = (bytes: number): string => {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

export const pullHomeOfficeExceptionsFromServer = async (
  overrideEndpoint?: ServerEndpointConfig
): Promise<{
  success: boolean;
  bundle?: Record<string, unknown>;
  error?: string;
}> => {
  const endpoint = overrideEndpoint ? normalizeServerEndpoint(overrideEndpoint) : loadServerEndpoint();
  const hostCheck = validateServerHost(endpoint.host);
  if (!hostCheck.valid) {
    return { success: false, error: hostCheck.errorKo || '서버 IP 주소가 설정되지 않았습니다.' };
  }
  const res = await systemApi.pullExceptionsFromServer({
    host: hostCheck.host,
    port: endpoint.port,
    useHttps: endpoint.useHttps,
    pairingKey: getSessionPairingKey() || undefined
  });
  if (res.success && res.data?.ok && res.data?.bundle) {
    return { success: true, bundle: res.data.bundle };
  }
  return {
    success: false,
    error: res.error || res.data?.error || '서버에서 예외 설정을 불러오지 못했습니다.'
  };
};

export const pushHomeOfficeExceptionsToServer = async (
  bundle: Record<string, unknown>,
  mode: 'merge' | 'replace' = 'merge',
  overrideEndpoint?: ServerEndpointConfig
): Promise<{
  success: boolean;
  bundle?: Record<string, unknown>;
  error?: string;
}> => {
  const endpoint = overrideEndpoint ? normalizeServerEndpoint(overrideEndpoint) : loadServerEndpoint();
  const hostCheck = validateServerHost(endpoint.host);
  if (!hostCheck.valid) {
    return { success: false, error: hostCheck.errorKo || '서버 IP 주소가 설정되지 않았습니다.' };
  }
  const res = await systemApi.pushExceptionsToServer(
    {
      host: hostCheck.host,
      port: endpoint.port,
      useHttps: endpoint.useHttps,
      pairingKey: getSessionPairingKey() || undefined
    },
    {
      ...bundle,
      sourceLabel: (bundle.sourceLabel as string) || endpoint.senderLabel || ''
    },
    mode
  );
  if (res.success && res.data?.ok && res.data?.bundle) {
    return { success: true, bundle: res.data.bundle };
  }
  return {
    success: false,
    error: res.error || res.data?.error || '서버로 예외 설정을 동기화하지 못했습니다.'
  };
};

export type ExceptionSyncAction = 'pull' | 'push' | 'ping';

export interface ExceptionSyncStatusRecord {
  lastAction: ExceptionSyncAction;
  lastStatus: 'ok' | 'error';
  lastSyncedAt: string;
  lastEndpoint?: string;
  lastRevision?: number;
  lastLatencyMs?: number;
  lastMode?: 'merge' | 'replace';
  lastError?: string;
  serverVersion?: string;
  authRequired?: boolean;
  addedManualCount?: number;
  addedStatsCount?: number;
  serverManualCount?: number;
  serverStatsCount?: number;
}

export const EXCEPTION_SYNC_STATUS_KEY = 'ahbi_exception_sync_status_v1';

const normalizeExceptionSyncStatus = (raw: unknown): ExceptionSyncStatusRecord | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const lastAction =
    r.lastAction === 'pull' || r.lastAction === 'push' || r.lastAction === 'ping' ? r.lastAction : null;
  const lastStatus = r.lastStatus === 'ok' || r.lastStatus === 'error' ? r.lastStatus : null;
  const lastSyncedAt = typeof r.lastSyncedAt === 'string' && r.lastSyncedAt.trim() ? r.lastSyncedAt.trim().slice(0, 40) : null;
  if (!lastAction || !lastStatus || !lastSyncedAt) return null;

  const numOrUndef = (v: unknown): number | undefined =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined;

  return {
    lastAction,
    lastStatus,
    lastSyncedAt,
    lastEndpoint: typeof r.lastEndpoint === 'string' ? r.lastEndpoint.trim().slice(0, 160) : undefined,
    lastRevision: numOrUndef(r.lastRevision),
    lastLatencyMs: numOrUndef(r.lastLatencyMs),
    lastMode: r.lastMode === 'merge' || r.lastMode === 'replace' ? r.lastMode : undefined,
    lastError: typeof r.lastError === 'string' && r.lastError.trim() ? r.lastError.trim().slice(0, 240) : undefined,
    serverVersion: typeof r.serverVersion === 'string' && r.serverVersion.trim() ? r.serverVersion.trim().slice(0, 32) : undefined,
    authRequired: typeof r.authRequired === 'boolean' ? r.authRequired : undefined,
    addedManualCount: numOrUndef(r.addedManualCount),
    addedStatsCount: numOrUndef(r.addedStatsCount),
    serverManualCount: numOrUndef(r.serverManualCount),
    serverStatsCount: numOrUndef(r.serverStatsCount)
  };
};

export const loadExceptionSyncStatus = (): ExceptionSyncStatusRecord | null => {
  try {
    const raw = safeStorage.getItem(EXCEPTION_SYNC_STATUS_KEY);
    if (!raw) return null;
    return normalizeExceptionSyncStatus(JSON.parse(raw));
  } catch {
    return null;
  }
};

export const saveExceptionSyncStatus = (
  record: Omit<ExceptionSyncStatusRecord, 'lastSyncedAt'> & { lastSyncedAt?: string }
): ExceptionSyncStatusRecord => {
  const normalized = normalizeExceptionSyncStatus({
    ...record,
    lastSyncedAt: record.lastSyncedAt || new Date().toISOString()
  });
  if (!normalized) {
    throw new Error('Invalid exception sync status record');
  }
  safeStorage.setItem(EXCEPTION_SYNC_STATUS_KEY, JSON.stringify(normalized));
  return normalized;
};

export const clearExceptionSyncStatus = (): void => {
  safeStorage.removeItem(EXCEPTION_SYNC_STATUS_KEY);
};

export const testReportServerEndpoint = async (
  overrideEndpoint?: ServerEndpointConfig
): Promise<{
  success: boolean;
  latencyMs?: number;
  version?: string;
  authRequired?: boolean;
  error?: string;
}> => {
  const endpoint = overrideEndpoint ? normalizeServerEndpoint(overrideEndpoint) : loadServerEndpoint();
  const hostCheck = validateServerHost(endpoint.host);
  if (!hostCheck.valid) {
    return { success: false, error: hostCheck.errorKo || '서버 IP 주소가 설정되지 않았습니다.' };
  }
  const res = await systemApi.testReportServer({
    host: hostCheck.host,
    port: endpoint.port,
    useHttps: endpoint.useHttps,
    pairingKey: getSessionPairingKey() || undefined
  });
  if (res.success && res.data?.ok) {
    return {
      success: true,
      latencyMs: typeof res.latencyMs === 'number' ? res.latencyMs : undefined,
      version: typeof res.data.version === 'string' ? res.data.version : undefined,
      authRequired: Boolean(res.data.authRequired)
    };
  }
  return {
    success: false,
    error: res.error || res.data?.error || '서버에 연결할 수 없습니다.'
  };
};

// Re-export type convenience for callers
export type { DeliveryInspectionRecord };
