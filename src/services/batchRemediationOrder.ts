import {
  doesFixRequireReboot,
  isLockClearingPreRebootKey,
  isServicingFixKey
} from './rebootResumeService';

export interface BatchOrderableIssue {
  id: string;
  recommendedFixKey: string;
  needsReboot?: boolean;
  severity?: 'critical' | 'warning' | 'info';
}

export type BatchRemediationTier = 0 | 1 | 2 | 3 | 4 | 5;

const SEVERITY_RANK: Record<'critical' | 'warning' | 'info', number> = {
  critical: 0,
  warning: 1,
  info: 2
};

/**
 * Computes deterministic remediation tier for safe batch repair sequencing:
 * 0: Non-reboot regular fixes
 * 1: Reboot-required regular fixes (completed before lock-clearing checkpoints)
 * 2: Lock-clearing pre-reboot fixes (deletePendingXml, resetSecPol, disableVbs)
 * 3: DISM component store repair (must run before SFC)
 * 4: SFC system file scan
 * 5: Integrated masterRepair (runs DISM -> SFC internally)
 */
export const getBatchRemediationTier = (issue: BatchOrderableIssue): BatchRemediationTier => {
  const key = issue.recommendedFixKey;
  if (key === 'masterRepair') return 5;
  if (key === 'sfc') return 4;
  if (key === 'dism') return 3;
  if (isLockClearingPreRebootKey(key)) return 2;
  const requiresReboot = Boolean(issue.needsReboot || doesFixRequireReboot(key));
  return requiresReboot ? 1 : 0;
};

/**
 * Sorts batch remediation issues safely:
 * Non-reboot regular -> Reboot regular -> Lock-clearing -> DISM -> SFC -> Master Repair.
 * Ties inside each tier are ordered by severity (critical -> warning -> info), preserving input order.
 */
export const orderBatchIssuesForRemediation = <T extends BatchOrderableIssue>(issues: readonly T[]): T[] => {
  return issues
    .map((issue, index) => ({ issue, index }))
    .sort((a, b) => {
      const aTier = getBatchRemediationTier(a.issue);
      const bTier = getBatchRemediationTier(b.issue);
      if (aTier !== bTier) return aTier - bTier;
      const aSev = a.issue.severity ? SEVERITY_RANK[a.issue.severity] : 1;
      const bSev = b.issue.severity ? SEVERITY_RANK[b.issue.severity] : 1;
      if (aSev !== bSev) return aSev - bSev;
      return a.index - b.index;
    })
    .map((entry) => entry.issue);
};

/**
 * Determines whether batch execution should checkpoint for a reboot right after
 * a lock-clearing fix finishes and servicing fixes (DISM/SFC/masterRepair) remain queued.
 */
export const shouldCheckpointBeforeServicing = (
  completedFixKey: string,
  remainingIssues: readonly BatchOrderableIssue[]
): boolean => {
  if (!isLockClearingPreRebootKey(completedFixKey)) return false;
  return remainingIssues.some((rem) => isServicingFixKey(rem.recommendedFixKey));
};
