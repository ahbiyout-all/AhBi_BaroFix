import type { FullScanReport, ScanDepth, ScanDomainId, ScanHistoryEntry } from '@/services/windowsAutoScanner';
import type { ScanComparisonDiff } from '@/services/scanIntelligence';
import type { PolicyLockOverrideEntry } from '@/services/environmentContextService';

export const DIAGNOSTIC_BUNDLE_SCHEMA = 'ahbi_barofix_report_v1';
const MAX_BUNDLE_BYTES = 10 * 1024 * 1024; // 10 MB safety cap

export interface PortableDiagnosticBundle {
  schema: typeof DIAGNOSTIC_BUNDLE_SCHEMA;
  appVersion: string;
  exportedAt: string;
  report: FullScanReport;
  comparisonDiff?: ScanComparisonDiff | null;
  policyOverrides?: PolicyLockOverrideEntry[];
}

export type ParsedReportBundleResult =
  | {
      ok: true;
      report: FullScanReport;
      exportedAt?: string;
      appVersion?: string;
      isLegacyFormat: boolean;
      policyOverrides?: PolicyLockOverrideEntry[];
    }
  | {
      ok: false;
      errorKo: string;
      errorEn: string;
    };

const VALID_DOMAINS = new Set<string>([
  'update_store',
  'network_dns',
  'bsod_driver',
  'apps_runtime',
  'integrity_disk',
  'perf_power',
  'peripherals_audio',
  'security_shell'
]);

export const sanitizeReportFileName = (name: string): string => {
  const cleaned = String(name || 'AhBi_BaroFix_Report')
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .replace(/\.{2,}/g, '.')
    .trim()
    .slice(0, 80);
  return cleaned || 'AhBi_BaroFix_Report';
};

export const buildPortableReportBundle = (
  report: FullScanReport,
  appVersion: string,
  comparisonDiff?: ScanComparisonDiff | null,
  policyOverrides?: PolicyLockOverrideEntry[]
): string => {
  const bundle: PortableDiagnosticBundle = {
    schema: DIAGNOSTIC_BUNDLE_SCHEMA,
    appVersion: String(appVersion || '0.21.0'),
    exportedAt: new Date().toISOString(),
    report,
    ...(comparisonDiff ? { comparisonDiff } : {}),
    ...(policyOverrides && policyOverrides.length > 0 ? { policyOverrides } : {})
  };
  return JSON.stringify(bundle, null, 2);
};

export const reportToBaselineEntry = (
  report: FullScanReport,
  label?: string
): ScanHistoryEntry => ({
  id: `imported-baseline-${report.id}-${Date.now()}`,
  timestamp: label ? `${label} (${report.timestamp})` : report.timestamp,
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
  bsodCodes: report.bsodEvents.map((b) => b.code)
});

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const clampScore = (v: unknown): number => {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
};

export const parsePortableReportBundle = (rawJson: string): ParsedReportBundleResult => {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return {
      ok: false,
      errorKo: '빈 파일이거나 읽을 수 있는 JSON 텍스트가 아닙니다.',
      errorEn: 'File is empty or does not contain valid JSON text.'
    };
  }
  if (rawJson.length > MAX_BUNDLE_BYTES) {
    return {
      ok: false,
      errorKo: '파일 크기가 제한(10MB)을 초과했습니다.',
      errorEn: 'Report file exceeds the 10 MB safety limit.'
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      errorKo: 'JSON 구문 오류가 있어 리포트를 불러올 수 없습니다.',
      errorEn: 'Invalid JSON syntax; unable to import report.'
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      errorKo: '올바른 AhBi_BaroFix 진단 리포트 객체가 아닙니다.',
      errorEn: 'JSON root must be an object matching AhBi_BaroFix report schema.'
    };
  }

  // Reject unrelated schemas explicitly
  if (typeof parsed.schema === 'string' && parsed.schema !== DIAGNOSTIC_BUNDLE_SCHEMA) {
    return {
      ok: false,
      errorKo: `지원되지 않는 리포트 스키마입니다: ${parsed.schema}`,
      errorEn: `Unsupported report schema: ${parsed.schema}`
    };
  }

  let candidate: Record<string, unknown> | null = null;
  let isLegacyFormat = false;
  let exportedAt: string | undefined;
  let appVersion: string | undefined;

  if (parsed.schema === DIAGNOSTIC_BUNDLE_SCHEMA && isPlainObject(parsed.report)) {
    candidate = parsed.report;
    exportedAt = typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined;
    appVersion = typeof parsed.appVersion === 'string' ? parsed.appVersion : undefined;
  } else if (isPlainObject(parsed.report) && isPlainObject(parsed.report.telemetry)) {
    candidate = parsed.report;
    isLegacyFormat = true;
    exportedAt = typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined;
  } else if (isPlainObject(parsed.telemetry) && Array.isArray(parsed.domainSummaries)) {
    candidate = parsed;
    isLegacyFormat = true;
  }

  if (!candidate) {
    return {
      ok: false,
      errorKo: '진단 리포트 필수 필드(telemetry, domainSummaries)를 찾을 수 없습니다.',
      errorEn: 'Missing required report fields (telemetry, domainSummaries).'
    };
  }

  const telemetry = candidate.telemetry;
  const domainSummaries = candidate.domainSummaries;
  const issues = Array.isArray(candidate.issues) ? candidate.issues : [];

  if (!isPlainObject(telemetry) || !Array.isArray(domainSummaries)) {
    return {
      ok: false,
      errorKo: '리포트 구조가 손상되었습니다 (telemetry 또는 domainSummaries 형식 오류).',
      errorEn: 'Corrupted report structure (invalid telemetry or domainSummaries).'
    };
  }

  const normalizedDomains: ScanDomainId[] = Array.isArray(candidate.selectedDomains)
    ? candidate.selectedDomains
        .map((d) => String(d))
        .filter((d): d is ScanDomainId => VALID_DOMAINS.has(d))
    : domainSummaries
        .map((ds) => (isPlainObject(ds) ? String(ds.domain || '') : ''))
        .filter((d): d is ScanDomainId => VALID_DOMAINS.has(d));

  const scanDepth: ScanDepth = candidate.scanDepth === 'deep' ? 'deep' : 'quick';
  const totalChecks = Math.max(
    0,
    Number.isFinite(Number(candidate.totalChecks))
      ? Number(candidate.totalChecks)
      : domainSummaries.reduce((acc, ds) => acc + (isPlainObject(ds) ? Number(ds.totalChecks || 0) : 0), 0)
  );
  const totalHealthy = Math.max(
    0,
    Math.min(
      totalChecks || Number.MAX_SAFE_INTEGER,
      Number.isFinite(Number(candidate.totalHealthy))
        ? Number(candidate.totalHealthy)
        : domainSummaries.reduce((acc, ds) => acc + (isPlainObject(ds) ? Number(ds.healthyCount || 0) : 0), 0)
    )
  );

  const normalizedReport: FullScanReport = {
    ...(candidate as unknown as FullScanReport),
    id:
      typeof candidate.id === 'string' && candidate.id.trim()
        ? candidate.id.trim().slice(0, 80)
        : `imported_${Date.now()}`,
    timestamp:
      typeof candidate.timestamp === 'string' && candidate.timestamp.trim()
        ? candidate.timestamp.trim()
        : new Date().toLocaleString(),
    scanDepth,
    isLiveRuntime: Boolean(candidate.isLiveRuntime),
    selectedDomains: normalizedDomains,
    overallHealthScore: clampScore(candidate.overallHealthScore),
    totalChecks,
    totalHealthy,
    issues: issues as FullScanReport['issues'],
    bsodEvents: Array.isArray(candidate.bsodEvents) ? (candidate.bsodEvents as FullScanReport['bsodEvents']) : [],
    diagnosticEvents: Array.isArray(candidate.diagnosticEvents)
      ? (candidate.diagnosticEvents as FullScanReport['diagnosticEvents'])
      : [],
    rootCauseClusters: Array.isArray(candidate.rootCauseClusters)
      ? (candidate.rootCauseClusters as FullScanReport['rootCauseClusters'])
      : [],
    domainSummaries: domainSummaries as FullScanReport['domainSummaries'],
    durationMs: Math.max(0, Number(candidate.durationMs || 0))
  };

  const rawOverrides = Array.isArray(parsed.policyOverrides)
    ? parsed.policyOverrides
    : [];
  const normalizedOverrides: PolicyLockOverrideEntry[] = rawOverrides
    .filter(
      (entry): entry is PolicyLockOverrideEntry =>
        isPlainObject(entry) &&
        typeof entry.issueId === 'string' &&
        typeof entry.unlockedAt === 'string' &&
        (entry.action === 'unlocked' || entry.action === 'relocked')
    )
    .map((entry) => {
      const note =
        typeof entry.reasonNote === 'string' && entry.reasonNote.trim()
          ? entry.reasonNote.trim().slice(0, 200)
          : undefined;
      return note ? { ...entry, reasonNote: note } : entry;
    });

  return {
    ok: true,
    report: normalizedReport,
    exportedAt,
    appVersion,
    isLegacyFormat,
    ...(normalizedOverrides.length > 0 ? { policyOverrides: normalizedOverrides } : {})
  };
};
