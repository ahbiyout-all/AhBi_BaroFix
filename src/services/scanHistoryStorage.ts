import { safeStorage } from '@/utils/safeStorage';
import type { FullScanReport, ScanDomainId, ScanHistoryEntry } from './windowsAutoScanner';

export const SCAN_HISTORY_STORAGE_KEY = 'ahbiyout_autoscan_history_v1';
export const IGNORED_ISSUES_STORAGE_KEY = 'ahbiyout_autoscan_ignored_v1';

export const loadScanHistoryEntries = (
  normalizeDomains: (domains: unknown) => ScanDomainId[],
  normalizeIssueDomain: (rawDomain: string, issueId: string) => ScanDomainId
): ScanHistoryEntry[] => {
  try {
    const raw = safeStorage.getItem(SCAN_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((entry: any) => ({
      ...entry,
      selectedDomains: entry?.selectedDomains ? normalizeDomains(entry.selectedDomains) : undefined,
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

export const appendScanHistoryEntry = (
  report: FullScanReport,
  getCurrent: () => ScanHistoryEntry[]
): ScanHistoryEntry[] => {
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
  const next = [entry, ...getCurrent().filter((h) => h.id !== entry.id)].slice(0, 8);
  safeStorage.setItem(SCAN_HISTORY_STORAGE_KEY, JSON.stringify(next));
  return next;
};

export const clearScanHistoryEntries = (): ScanHistoryEntry[] => {
  safeStorage.removeItem(SCAN_HISTORY_STORAGE_KEY);
  return [];
};

export const getIgnoredScanIssueIds = (): string[] => {
  try {
    const raw = safeStorage.getItem(IGNORED_ISSUES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

export const toggleIgnoredScanIssueId = (issueId: string): string[] => {
  const current = getIgnoredScanIssueIds();
  const next = current.includes(issueId)
    ? current.filter((id) => id !== issueId)
    : [issueId, ...current];
  safeStorage.setItem(IGNORED_ISSUES_STORAGE_KEY, JSON.stringify(next));
  return next;
};

export const clearIgnoredScanIssueIds = (): string[] => {
  safeStorage.removeItem(IGNORED_ISSUES_STORAGE_KEY);
  return [];
};
