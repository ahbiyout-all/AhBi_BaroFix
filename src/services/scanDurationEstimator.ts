import {
  HEAVY_INTEGRITY_CHECK_IDS,
  PREVIEW_PROBE_SPECS
} from '@/services/previewProbeCatalog';
import type { ScanDepth, ScanDomainId } from '@/services/windowsAutoScanner';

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

  const concurrency = Math.max(1, Math.min(isOfflineTarget ? 2 : 3, domains.length));
  const minSec = Math.max(1, Math.round(sumMin / concurrency + 0.6));
  const maxSec = Math.max(minSec + 1, Math.ceil(sumMax / concurrency + 1.2));
  return { minSec, maxSec, probeCount };
};

export interface HeavyCheckTimeImpact {
  affectedDomainSelected: boolean;
  fullEstimate: ScanDurationEstimate;
  fastEstimate: ScanDurationEstimate;
  savedMinSec: number;
  savedMaxSec: number;
  skippedProbeCount: number;
}

/**
 * Compares full deep-scan duration vs skipping heavy DISM/WMI integrity checks
 * using the exact domain weights and probe definitions.
 */
export const estimateHeavyCheckTimeImpact = (
  domains: ScanDomainId[],
  isLive: boolean,
  isOfflineTarget: boolean
): HeavyCheckTimeImpact => {
  const fullEstimate = estimateScanDurationRange(domains, 'deep', isLive, isOfflineTarget, false);
  const fastEstimate = estimateScanDurationRange(domains, 'deep', isLive, isOfflineTarget, true);
  return {
    affectedDomainSelected: domains.includes('integrity_disk'),
    fullEstimate,
    fastEstimate,
    savedMinSec: Math.max(0, fullEstimate.minSec - fastEstimate.minSec),
    savedMaxSec: Math.max(0, fullEstimate.maxSec - fastEstimate.maxSec),
    skippedProbeCount: Math.max(0, fullEstimate.probeCount - fastEstimate.probeCount)
  };
};
