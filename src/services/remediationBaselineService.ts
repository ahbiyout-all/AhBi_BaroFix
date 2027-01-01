import { safeStorage } from '@/utils/safeStorage';
import { systemApi } from '@/services/systemApi';
import type { ScanDomainId } from '@/services/windowsAutoScanner';

export const REMEDIATION_BASELINE_STORAGE_KEY = 'ahbi_barofix_remediation_baseline_v1';

export interface AppliedBaselineEntry {
  fixKey: string;
  appliedAt: string;
  domains: ScanDomainId[];
  afterReboot?: boolean;
}

export type StateTargetKind = 'registry' | 'filesystem' | 'service' | 'mixed';

export interface StateArtifactSnapshot {
  kind: 'registry' | 'filesystem';
  target: string;
  exists: boolean;
  valueHash?: string;
  lastWriteTimeIso?: string;
  sizeBytes?: number;
}

export interface RemediationStateCacheEntry {
  issueId: string;
  fixKey: string;
  domain: ScanDomainId;
  targetKind: StateTargetKind;
  evidenceFingerprint: string;
  capturedAt: string;
  targetDrive?: string;
  artifacts?: StateArtifactSnapshot[];
  ttlHours?: number;
  needsReboot?: boolean;
}

export type BaselineReconcileReason =
  | 'artifact_unchanged'
  | 'evidence_fingerprint_match'
  | 'reboot_pending_cached';

export interface BaselineReconciledIssueRecord {
  id: string;
  domain: ScanDomainId;
  fixKey: string;
  targetKind: StateTargetKind;
  reason: BaselineReconcileReason;
  capturedAt: string;
}

export interface StateCacheTargetSpec {
  kind: StateTargetKind;
  /** Registry keys (optional `|ValueName` suffix to fingerprint a single value). */
  registry?: string[];
  /** Windows-drive-relative filesystem paths (no leading backslash). */
  files?: string[];
  /** Matching check IDs to flip to passed when issue is reconciled. */
  checkIds?: string[];
  /** Default cache TTL in hours. */
  defaultTtlHours?: number;
  /** True when safe to reconcile by unchanged evidence fingerprint alone (immutable logs/artifacts). */
  allowFingerprintOnly?: boolean;
}

export interface PostRebootRecurrenceEntry {
  issueId: string;
  fixKey: string;
  domain: ScanDomainId;
  titleKo?: string;
  titleEn?: string;
  count: number;
  firstOccurredAt: string;
  lastOccurredAt: string;
  triedFixKeys: string[];
}

export interface RemediationBaselineState {
  version: 1;
  lastRemediationAt?: string;
  lastRebootResumedAt?: string;
  domainCutoffs: Partial<Record<ScanDomainId, string>>;
  fixCutoffs: Record<string, string>;
  recentFixes: AppliedBaselineEntry[];
  issueStateCache?: Record<string, RemediationStateCacheEntry>;
  postRebootRecurrences?: Record<string, PostRebootRecurrenceEntry>;
}

export interface DomainEventCutoff {
  bsodCutoffIso: string | null;
  runtimeEventCutoffIso: string | null;
  bootPerfCutoffIso: string | null;
  activeCutoffIso: string | null;
}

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

const FIX_TO_DOMAINS: Record<string, ScanDomainId[]> = {
  // Update & Store
  fixWindowsUpdate: ['update_store'],
  updateReset: ['update_store'],
  clearWUCache: ['update_store'],
  clearWUDataStore: ['update_store'],
  clearWULogs: ['update_store'],
  clearSetupLogs: ['update_store', 'integrity_disk'],
  clearCatroot2: ['update_store'],
  clearBitsQueue: ['update_store'],
  fixBITS: ['update_store'],
  resetCryptSvc: ['update_store'],
  resetStore: ['update_store'],
  clearStoreCache: ['update_store'],
  fixWUPolicies: ['update_store'],
  fixUpdatePolicies: ['update_store'],
  killMsiExec: ['update_store'],
  fixMsiExec: ['update_store'],
  fixMsiExecReg: ['update_store'],
  fixInstaller: ['update_store', 'apps_runtime'],
  clearDeliveryOptCache: ['update_store'],
  clearDoCache: ['update_store'],
  fixDeliveryOpt: ['update_store'],
  deliveryOptimization: ['update_store'],
  pauseUpdate: ['update_store'],
  storeUpdateBlock: ['update_store'],

  // Network & DNS
  netReset: ['network_dns'],
  resetNetwork: ['network_dns'],
  restartNetAdapters: ['network_dns'],
  flushDNS: ['network_dns'],
  clearARP: ['network_dns'],
  resetWinHTTPProxy: ['network_dns'],
  resetWinHttpProxy: ['network_dns'],
  resetTCPGlobal: ['network_dns'],
  fixAutoTuning: ['network_dns'],
  resetNetworkProfiles: ['network_dns'],
  setNetworkPrivate: ['network_dns'],
  fixWLANAutoConfig: ['network_dns'],
  fixWlan: ['network_dns'],
  fixWWANAutoConfig: ['network_dns'],
  resetHosts: ['network_dns'],
  clearHosts: ['network_dns'],
  clearBranchCache: ['network_dns'],
  resetWinRM: ['network_dns'],
  fixNetworkIcon: ['network_dns', 'security_shell'],
  wifiExport: ['network_dns'],
  tcpPing: ['network_dns'],
  pingIpScan: ['network_dns'],
  advancedSharing: ['network_dns', 'security_shell'],
  passwordSharing: ['network_dns', 'security_shell'],
  logonFix: ['network_dns', 'security_shell'],

  // BSOD, Kernel, GPU & Power-Crash
  fixSleepWakeBug: ['bsod_driver', 'perf_power'],
  driverUpdate: ['bsod_driver'],
  fixPnP: ['bsod_driver', 'peripherals_audio'],
  clearDirectXCache: ['bsod_driver', 'perf_power'],
  fixDisplayCache: ['bsod_driver', 'perf_power'],
  clearCrashDumps: ['bsod_driver'],
  deleteDumps: ['bsod_driver'],
  enableMinidump: ['bsod_driver'],
  resetPowerPlans: ['bsod_driver', 'perf_power'],

  // Servicing & OS Integrity (system-wide impact across OS, BSOD, Apps, Update)
  sfc: ['bsod_driver', 'integrity_disk', 'apps_runtime', 'update_store', 'security_shell'],
  dism: ['bsod_driver', 'integrity_disk', 'apps_runtime', 'update_store', 'security_shell'],
  masterRepair: [...ALL_DOMAINS],
  deletePendingXml: ['integrity_disk', 'update_store', 'bsod_driver'],
  fixWinRE: ['integrity_disk'],
  resetWMI: ['integrity_disk', 'perf_power'],
  fixRecycleBin: ['integrity_disk'],
  clearWindowsOld: ['integrity_disk'],
  clearSystemRestore: ['integrity_disk'],
  createRestorePoint: ['integrity_disk'],
  restartTaskScheduler: ['integrity_disk'],
  restartVSS: ['integrity_disk'],
  repairServices: ['integrity_disk', 'update_store'],
  captureWim: ['integrity_disk'],
  applyWim: ['integrity_disk'],
  formatPartition: ['integrity_disk'],

  // Apps, Runtime & Shell
  appRepair: ['apps_runtime', 'security_shell'],
  reRegisterApps: ['apps_runtime', 'security_shell'],
  uwpPurge: ['apps_runtime'],
  clearWER: ['apps_runtime'],
  fixFontCache: ['apps_runtime'],
  clearDWriteCache: ['apps_runtime'],
  fixAppReadiness: ['apps_runtime'],
  fixOneDrive: ['apps_runtime'],
  repairEdge: ['apps_runtime'],
  fixXboxLive: ['apps_runtime'],
  fixGameBar: ['apps_runtime'],
  clearSteamCache: ['apps_runtime'],
  clearWMPCache: ['apps_runtime'],
  resetPhotosApp: ['apps_runtime'],
  resetSnippingTool: ['apps_runtime'],
  resetCalculator: ['apps_runtime'],
  resetStickyNotes: ['apps_runtime'],
  resetTerminal: ['apps_runtime'],
  fixShellExp: ['apps_runtime', 'security_shell'],
  fixShellExperience: ['apps_runtime', 'security_shell'],
  fixExplorer: ['apps_runtime', 'security_shell'],
  restartDWM: ['apps_runtime', 'bsod_driver'],
  fixStartMenu: ['apps_runtime', 'security_shell'],
  resetStartMenu: ['apps_runtime', 'security_shell'],
  resetSearchApp: ['apps_runtime', 'security_shell'],
  fixTrayIcons: ['apps_runtime', 'security_shell'],
  fixQuickAccess: ['apps_runtime', 'security_shell'],
  clearRecentDocs: ['apps_runtime'],
  clearActivityHistory: ['apps_runtime'],
  clearRunHistory: ['apps_runtime'],
  clearExplorerSearch: ['apps_runtime'],
  resetFolderViews: ['apps_runtime'],
  resetTaskbarToolbars: ['apps_runtime'],
  resetClipboard: ['apps_runtime'],
  fixSpotlight: ['apps_runtime'],
  clearRDPCache: ['apps_runtime'],
  clearRDPHistory: ['apps_runtime'],

  // Performance, Boot & Power
  clearTemp: ['perf_power'],
  clearPrefetch: ['perf_power'],
  winPurify: ['perf_power', 'integrity_disk'],
  disableHibernation: ['perf_power'],
  disableFastStartup: ['perf_power', 'bsod_driver'],
  fastStartup: ['perf_power', 'bsod_driver'],
  clearPagefileOnShutdown: ['perf_power'],
  fixSysMain: ['perf_power'],
  disableBackgroundApps: ['perf_power'],
  enableUltimatePerformance: ['perf_power'],
  ultimatePower: ['perf_power'],
  disablePcieLspm: ['perf_power'],
  enableGameMode: ['perf_power'],
  disableIndexer: ['perf_power'],
  visualEffects: ['perf_power'],
  generateBatteryReport: ['perf_power'],
  energyRec: ['perf_power'],
  resetPerfCounters: ['perf_power'],
  rebuildPerfCounters: ['perf_power'],
  resetWinsat: ['perf_power'],
  clearDiagCache: ['perf_power'],
  clearTelemetryLogs: ['perf_power'],
  disableTelemetry: ['perf_power'],
  disableWebSearch: ['perf_power', 'security_shell'],
  disableFirstLogonAnimation: ['perf_power'],
  enableVerboseStatus: ['perf_power'],
  skipLockScreen: ['perf_power'],

  // Peripherals & Audio
  restartAudio: ['peripherals_audio'],
  restartAudioEndpoint: ['peripherals_audio'],
  fixAudioMixer: ['peripherals_audio'],
  restartBluetooth: ['peripherals_audio'],
  fixBluetooth: ['peripherals_audio'],
  fixPrintSpooler: ['peripherals_audio'],
  clearSpooler: ['peripherals_audio'],
  fixPrintQueue: ['peripherals_audio'],
  fixTimeSync: ['peripherals_audio'],
  syncTime: ['peripherals_audio'],
  fixIME: ['peripherals_audio'],
  disableUsbSelectiveSuspend: ['perf_power', 'peripherals_audio'],
  fixCamera: ['peripherals_audio'],
  fixTouchpad: ['peripherals_audio'],
  fixNightLight: ['peripherals_audio'],
  fixLocation: ['peripherals_audio'],

  // Security & Shell
  fixDefender: ['security_shell'],
  defenderScan: ['security_shell'],
  resetDefenderSigs: ['security_shell'],
  clearDefenderHistory: ['security_shell'],
  clearDefenderQuarantine: ['security_shell'],
  restartWscsvc: ['security_shell'],
  smartAppControl: ['security_shell'],
  pathProtection: ['security_shell'],
  fixFirewall: ['security_shell'],
  fixActivation: ['security_shell', 'integrity_disk'],
  fixSearch: ['security_shell'],
  rebuildSearchIndex: ['security_shell'],
  fixIconCache: ['security_shell'],
  clearIconCache: ['security_shell'],
  clearThumbnails: ['security_shell'],
  clearThumbCache: ['security_shell'],
  fixTaskManager: ['security_shell'],
  resetSecPol: ['security_shell', 'integrity_disk'],
  resetGPO: ['security_shell', 'update_store'],
  gpedit: ['security_shell'],
  disableSmb1: ['security_shell', 'network_dns'],
  disableUac: ['security_shell'],
  disableVbs: ['security_shell', 'perf_power'],
  fixBiometrics: ['security_shell'],
  resetNgc: ['security_shell'],
  restartVaultSvc: ['security_shell'],
  fixHyperV: ['security_shell', 'apps_runtime'],
  fixNotifications: ['security_shell'],
  notificationsGlobal: ['security_shell'],
  hiddenNotificationTray: ['security_shell'],
  lockScreenNotifications: ['security_shell'],
  notificationSound: ['security_shell'],
  windowsTipNotifications: ['security_shell'],
  actionCenter: ['security_shell'],
  focusAssist: ['security_shell'],
  clearEventLogs: ['security_shell', 'integrity_disk'],
  msaClean: ['security_shell'],
  adminAccount: ['security_shell'],
  guestAccount: ['security_shell'],
  accountPreset: ['security_shell'],
  darkMode: ['security_shell'],
  classicMenu: ['security_shell'],
  godMode: ['security_shell'],
  takeOwnership: ['security_shell'],
  removeTakeOwnership: ['security_shell']
};

export const getAffectedDomainsForFix = (fixKey: string): ScanDomainId[] => {
  if (!fixKey) return [];
  const mapped = FIX_TO_DOMAINS[fixKey];
  if (mapped && mapped.length > 0) {
    return [...mapped];
  }
  const lower = fixKey.toLowerCase();
  if (lower.includes('net') || lower.includes('dns') || lower.includes('wifi') || lower.includes('wlan')) {
    return ['network_dns'];
  }
  if (lower.includes('update') || lower.includes('store') || lower.includes('wu')) {
    return ['update_store'];
  }
  if (lower.includes('bsod') || lower.includes('driver') || lower.includes('gpu') || lower.includes('sleep')) {
    return ['bsod_driver', 'perf_power'];
  }
  if (lower.includes('app') || lower.includes('shell') || lower.includes('explorer') || lower.includes('wer')) {
    return ['apps_runtime', 'security_shell'];
  }
  if (lower.includes('boot') || lower.includes('power') || lower.includes('temp') || lower.includes('fast')) {
    return ['perf_power'];
  }
  return [];
};

const MAX_STATE_CACHE_ENTRIES = 120;

const createEmptyBaseline = (): RemediationBaselineState => ({
  version: 1,
  domainCutoffs: {},
  fixCutoffs: {},
  recentFixes: [],
  issueStateCache: {},
  postRebootRecurrences: {}
});

const isDesktopWindowsBridge = (): boolean => {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).electron || (window as any).__TAURI_INTERNALS__);
};

const maxIso = (a?: string | null, b?: string | null): string | null => {
  if (!a && !b) return null;
  if (!a) return b || null;
  if (!b) return a || null;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isNaN(ta)) return b;
  if (Number.isNaN(tb)) return a;
  return ta >= tb ? a : b;
};

export const readRemediationBaseline = (): RemediationBaselineState => {
  try {
    const raw = safeStorage.getItem(REMEDIATION_BASELINE_STORAGE_KEY);
    if (!raw) return createEmptyBaseline();
    const parsed = JSON.parse(raw) as RemediationBaselineState;
    if (!parsed || typeof parsed !== 'object') return createEmptyBaseline();
    return {
      version: 1,
      lastRemediationAt: parsed.lastRemediationAt,
      lastRebootResumedAt: parsed.lastRebootResumedAt,
      domainCutoffs: parsed.domainCutoffs && typeof parsed.domainCutoffs === 'object' ? parsed.domainCutoffs : {},
      fixCutoffs: parsed.fixCutoffs && typeof parsed.fixCutoffs === 'object' ? parsed.fixCutoffs : {},
      recentFixes: Array.isArray(parsed.recentFixes) ? parsed.recentFixes : [],
      issueStateCache:
        parsed.issueStateCache && typeof parsed.issueStateCache === 'object'
          ? parsed.issueStateCache
          : {},
      postRebootRecurrences:
        parsed.postRebootRecurrences && typeof parsed.postRebootRecurrences === 'object'
          ? parsed.postRebootRecurrences
          : {}
    };
  } catch {
    return createEmptyBaseline();
  }
};

const persistBaselineToDisk = async (state: RemediationBaselineState): Promise<void> => {
  safeStorage.setItem(REMEDIATION_BASELINE_STORAGE_KEY, JSON.stringify(state));
  if (!isDesktopWindowsBridge()) return;

  try {
    const jsonBase64 = btoa(unescape(encodeURIComponent(JSON.stringify(state))));
    const ps = `
      $ErrorActionPreference = 'SilentlyContinue'
      $baseDir = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } elseif ($env:ProgramData) { $env:ProgramData } else { $env:TEMP }
      if (-not $baseDir) { exit 0 }
      $dir = Join-Path $baseDir 'AhBiYout'
      if (!(Test-Path $dir)) { New-Item -Path $dir -ItemType Directory -Force | Out-Null }
      $file = Join-Path $dir 'remediation_baseline.json'
      $bytes = [Convert]::FromBase64String('${jsonBase64}')
      [System.IO.File]::WriteAllBytes($file, $bytes)
    `.trim();
    await systemApi.runPowerShell(ps, 'Baseline:SaveDisk');
  } catch {
    // non-fatal; localStorage remains source
  }
};

export const hydrateRemediationBaselineFromDisk = async (): Promise<RemediationBaselineState> => {
  const local = readRemediationBaseline();
  if (!isDesktopWindowsBridge()) return local;

  try {
    const ps = `
      $baseDir = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } elseif ($env:ProgramData) { $env:ProgramData } else { $env:TEMP }
      if (-not $baseDir) { exit 0 }
      $file = Join-Path $baseDir 'AhBiYout\\remediation_baseline.json'
      if (Test-Path $file) {
        [System.IO.File]::ReadAllText($file, [System.Text.Encoding]::UTF8)
      }
    `.trim();
    const res = await systemApi.runPowerShell(ps, 'Baseline:ReadDisk');
    if (res.success && res.output && res.output.trim().startsWith('{')) {
      const disk = JSON.parse(res.output.trim()) as RemediationBaselineState;
      const mergedDomainCutoffs: Partial<Record<ScanDomainId, string>> = { ...disk.domainCutoffs };
      for (const dom of ALL_DOMAINS) {
        const best = maxIso(disk.domainCutoffs?.[dom], local.domainCutoffs?.[dom]);
        if (best) mergedDomainCutoffs[dom] = best;
      }
      const mergedFixCutoffs: Record<string, string> = {};
      const fixKeys = new Set([
        ...Object.keys(disk.fixCutoffs || {}),
        ...Object.keys(local.fixCutoffs || {})
      ]);
      for (const fk of fixKeys) {
        const bestFix = maxIso(disk.fixCutoffs?.[fk], local.fixCutoffs?.[fk]);
        if (bestFix) mergedFixCutoffs[fk] = bestFix;
      }
      const mergedStateCache: Record<string, RemediationStateCacheEntry> = {};
      const cacheKeys = new Set([
        ...Object.keys(disk.issueStateCache || {}),
        ...Object.keys(local.issueStateCache || {})
      ]);
      for (const ck of cacheKeys) {
        const dEntry = disk.issueStateCache?.[ck];
        const lEntry = local.issueStateCache?.[ck];
        if (dEntry && !lEntry) {
          mergedStateCache[ck] = dEntry;
        } else if (lEntry && !dEntry) {
          mergedStateCache[ck] = lEntry;
        } else if (dEntry && lEntry) {
          const bestTs = maxIso(dEntry.capturedAt, lEntry.capturedAt);
          mergedStateCache[ck] = bestTs === lEntry.capturedAt ? lEntry : dEntry;
        }
      }
      const trimmedStateCache = Object.fromEntries(
        Object.entries(mergedStateCache)
          .sort((a, b) => Date.parse(b[1].capturedAt || '') - Date.parse(a[1].capturedAt || ''))
          .slice(0, MAX_STATE_CACHE_ENTRIES)
      );
      const mergedRecurrences: Record<string, PostRebootRecurrenceEntry> = {};
      const recKeys = new Set([
        ...Object.keys(disk.postRebootRecurrences || {}),
        ...Object.keys(local.postRebootRecurrences || {})
      ]);
      for (const rk of recKeys) {
        const dRec = disk.postRebootRecurrences?.[rk];
        const lRec = local.postRebootRecurrences?.[rk];
        if (dRec && !lRec) {
          mergedRecurrences[rk] = dRec;
        } else if (lRec && !dRec) {
          mergedRecurrences[rk] = lRec;
        } else if (dRec && lRec) {
          const mergedTried = Array.from(new Set([...(dRec.triedFixKeys || []), ...(lRec.triedFixKeys || [])]));
          const latest = maxIso(dRec.lastOccurredAt, lRec.lastOccurredAt) === lRec.lastOccurredAt ? lRec : dRec;
          const earliest = maxIso(dRec.firstOccurredAt, lRec.firstOccurredAt) === lRec.firstOccurredAt ? dRec : lRec;
          mergedRecurrences[rk] = {
            ...latest,
            count: Math.max(dRec.count || 0, lRec.count || 0),
            firstOccurredAt: earliest.firstOccurredAt,
            triedFixKeys: mergedTried
          };
        }
      }
      const merged: RemediationBaselineState = {
        version: 1,
        lastRemediationAt: maxIso(disk.lastRemediationAt, local.lastRemediationAt) || undefined,
        lastRebootResumedAt: maxIso(disk.lastRebootResumedAt, local.lastRebootResumedAt) || undefined,
        domainCutoffs: mergedDomainCutoffs,
        fixCutoffs: mergedFixCutoffs,
        recentFixes: (local.recentFixes.length >= (disk.recentFixes?.length || 0)
          ? local.recentFixes
          : disk.recentFixes || []
        ).slice(0, 40),
        issueStateCache: trimmedStateCache,
        postRebootRecurrences: mergedRecurrences
      };
      safeStorage.setItem(REMEDIATION_BASELINE_STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // ignore read failure
  }
  return local;
};

const computeFixAppliedBaseline = (
  fixKey: string,
  explicitDomains?: ScanDomainId[],
  appliedAtIso: string = new Date().toISOString()
): RemediationBaselineState => {
  const current = readRemediationBaseline();
  const domainSet = new Set<ScanDomainId>([
    ...getAffectedDomainsForFix(fixKey),
    ...(explicitDomains || [])
  ]);
  const domains = Array.from(domainSet);

  const nextDomainCutoffs = { ...current.domainCutoffs };
  for (const dom of domains) {
    nextDomainCutoffs[dom] = maxIso(nextDomainCutoffs[dom], appliedAtIso) || appliedAtIso;
  }

  const nextFixCutoffs = {
    ...current.fixCutoffs,
    [fixKey]: maxIso(current.fixCutoffs[fixKey], appliedAtIso) || appliedAtIso
  };

  const nextRecentFixes: AppliedBaselineEntry[] = [
    { fixKey, appliedAt: appliedAtIso, domains },
    ...current.recentFixes.filter((r) => !(r.fixKey === fixKey && r.appliedAt === appliedAtIso))
  ].slice(0, 40);

  return {
    version: 1,
    lastRemediationAt: maxIso(current.lastRemediationAt, appliedAtIso) || appliedAtIso,
    lastRebootResumedAt: current.lastRebootResumedAt,
    domainCutoffs: nextDomainCutoffs,
    fixCutoffs: nextFixCutoffs,
    recentFixes: nextRecentFixes,
    issueStateCache: current.issueStateCache || {},
    postRebootRecurrences: current.postRebootRecurrences || {}
  };
};

export const recordFixAppliedBaseline = (
  fixKey: string,
  explicitDomains?: ScanDomainId[],
  appliedAtIso: string = new Date().toISOString()
): RemediationBaselineState => {
  const nextState = computeFixAppliedBaseline(fixKey, explicitDomains, appliedAtIso);
  void persistBaselineToDisk(nextState);
  return nextState;
};

export const recordFixAppliedBaselineAndPersist = async (
  fixKey: string,
  explicitDomains?: ScanDomainId[],
  appliedAtIso: string = new Date().toISOString()
): Promise<RemediationBaselineState> => {
  const nextState = computeFixAppliedBaseline(fixKey, explicitDomains, appliedAtIso);
  await persistBaselineToDisk(nextState);
  return nextState;
};

const computePostRebootBaselineCutoff = (
  fixKeys: string[],
  domains: ScanDomainId[],
  resumedAtIso: string = new Date().toISOString()
): RemediationBaselineState => {
  const current = readRemediationBaseline();
  const domainSet = new Set<ScanDomainId>(domains);
  for (const fk of fixKeys) {
    getAffectedDomainsForFix(fk).forEach((d) => domainSet.add(d));
  }

  const nextDomainCutoffs = { ...current.domainCutoffs };
  for (const dom of domainSet) {
    nextDomainCutoffs[dom] = maxIso(nextDomainCutoffs[dom], resumedAtIso) || resumedAtIso;
  }

  const nextFixCutoffs = { ...current.fixCutoffs };
  for (const fk of fixKeys) {
    nextFixCutoffs[fk] = maxIso(nextFixCutoffs[fk], resumedAtIso) || resumedAtIso;
  }

  return {
    version: 1,
    lastRemediationAt: maxIso(current.lastRemediationAt, resumedAtIso) || resumedAtIso,
    lastRebootResumedAt: maxIso(current.lastRebootResumedAt, resumedAtIso) || resumedAtIso,
    domainCutoffs: nextDomainCutoffs,
    fixCutoffs: nextFixCutoffs,
    recentFixes: current.recentFixes,
    issueStateCache: current.issueStateCache || {},
    postRebootRecurrences: current.postRebootRecurrences || {}
  };
};

export const recordPostRebootBaselineCutoff = (
  fixKeys: string[],
  domains: ScanDomainId[],
  resumedAtIso: string = new Date().toISOString()
): RemediationBaselineState => {
  const nextState = computePostRebootBaselineCutoff(fixKeys, domains, resumedAtIso);
  void persistBaselineToDisk(nextState);
  return nextState;
};

export const recordPostRebootBaselineCutoffAndPersist = async (
  fixKeys: string[],
  domains: ScanDomainId[],
  resumedAtIso: string = new Date().toISOString()
): Promise<RemediationBaselineState> => {
  const nextState = computePostRebootBaselineCutoff(fixKeys, domains, resumedAtIso);
  await persistBaselineToDisk(nextState);
  return nextState;
};

export const getEffectiveDomainEventCutoff = (domain: ScanDomainId): DomainEventCutoff => {
  const state = readRemediationBaseline();
  const domIso = state.domainCutoffs[domain] || null;

  if (!domIso) {
    return {
      bsodCutoffIso: null,
      runtimeEventCutoffIso: null,
      bootPerfCutoffIso: null,
      activeCutoffIso: null
    };
  }

  // For BSOD / Kernel-Power 41 / LiveKernelEvent / Minidump:
  // Use the fix application time (recorded before reboot) if earlier than resumedAt,
  // OR domIso if no earlier fix timestamp exists, so any crash DURING reboot is still caught,
  // while pre-fix crashes are cleanly excluded!
  const recentFixForDomain = state.recentFixes.find((f) => f.domains.includes(domain));
  const bsodCutoffIso =
    domain === 'bsod_driver'
      ? recentFixForDomain?.appliedAt || domIso
      : domIso;

  // Use domain-scoped cutoff (already stamped with resumedAt only for participating domains)
  // so a reboot for an unrelated domain cannot suppress newer events in this domain.
  const runtimeEventCutoffIso = domIso;

  // For Diagnostics-Performance boot checks (Event 100 / 101-103):
  const bootPerfCutoffIso = domIso;

  return {
    bsodCutoffIso,
    runtimeEventCutoffIso,
    bootPerfCutoffIso,
    activeCutoffIso: runtimeEventCutoffIso || bsodCutoffIso
  };
};

export const REMEDIATION_BASELINE_RESET_EVENT = 'ahbi-remediation-baseline-reset';

export interface RemediationBaselineResetDetail {
  rescanFull?: boolean;
}

export interface RemediationBaselineSummary {
  lastRemediationAt?: string;
  domainCutoffCount: number;
  fixCutoffCount: number;
  stateCacheCount: number;
  hasAnyData: boolean;
}

export const getRemediationBaselineSummary = (
  state: RemediationBaselineState = readRemediationBaseline()
): RemediationBaselineSummary => {
  const domainCutoffCount = Object.keys(state.domainCutoffs || {}).length;
  const fixCutoffCount = Object.keys(state.fixCutoffs || {}).length;
  const stateCacheCount = Object.keys(state.issueStateCache || {}).length;
  const hasAnyData = Boolean(
    state.lastRemediationAt ||
      state.lastRebootResumedAt ||
      domainCutoffCount > 0 ||
      fixCutoffCount > 0 ||
      stateCacheCount > 0 ||
      (state.recentFixes && state.recentFixes.length > 0)
  );
  return {
    lastRemediationAt: state.lastRemediationAt,
    domainCutoffCount,
    fixCutoffCount,
    stateCacheCount,
    hasAnyData
  };
};

export const emitRemediationBaselineReset = (
  detail: RemediationBaselineResetDetail = {}
): void => {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    window.dispatchEvent(new CustomEvent(REMEDIATION_BASELINE_RESET_EVENT, { detail }));
  } catch {
    // ignore dispatch failure in constrained environments
  }
};

export const clearRemediationBaseline = async (): Promise<void> => {
  safeStorage.removeItem(REMEDIATION_BASELINE_STORAGE_KEY);
  if (!isDesktopWindowsBridge()) return;
  try {
    const ps = `
      $baseDir = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } elseif ($env:ProgramData) { $env:ProgramData } else { $env:TEMP }
      if (-not $baseDir) { exit 0 }
      $file = Join-Path $baseDir 'AhBiYout\\remediation_baseline.json'
      if (Test-Path $file) { Remove-Item -Path $file -Force -ErrorAction SilentlyContinue }
    `.trim();
    await systemApi.runPowerShell(ps, 'Baseline:ClearDisk');
  } catch {
    // ignore cleanup failure
  }
};

export const HISTORICAL_FILE_LOG_ISSUE_IDS: ReadonlySet<string> = new Set([
  'wu_cbs_panther_errors',
  'wu_panther_compat_blockers',
  'wu_mosetup_etl_errors',
  'net_netsetup_log_errors',
  'drv_ntbtlog_not_loaded',
  'app_wer_recurring_crash',
  'int_srttrail_failure',
  'int_dism_log_errors',
  'perf_powercfg_srum_alert'
]);

export const isHistoricalFileLogIssueId = (issueId: string): boolean =>
  HISTORICAL_FILE_LOG_ISSUE_IDS.has(issueId);

export type VerificationAuditOutcome =
  | 'resolved'
  | 'pending_reboot'
  | 'historical_log_only'
  | 'still_detected'
  | 'failed';

export interface VerificationAuditTarget {
  id: string;
  domain: ScanDomainId;
  titleKo: string;
  titleEn: string;
  recommendedFixKey: string;
  needsReboot?: boolean;
}

export interface VerificationCompletedFixLike {
  fixKey: string;
  succeeded: boolean;
  needsReboot?: boolean;
}

export interface VerificationReportLike {
  issues: Array<{
    id: string;
    domain: ScanDomainId;
    titleKo: string;
    titleEn: string;
    recommendedFixKey: string;
  }>;
  domainSummaries: Array<{
    domain: ScanDomainId;
    historicalExcludedCount?: number;
    checks: Array<{ historicalExcludedCount?: number }>;
  }>;
}

export interface VerificationAuditEntry {
  id: string;
  fixKey: string;
  titleKo: string;
  titleEn: string;
  domain: ScanDomainId;
  outcome: VerificationAuditOutcome;
  historicalExcludedCount: number;
  detailKo: string;
  detailEn: string;
  persistedAfterReboot?: boolean;
  recurrenceCount?: number;
  triedFixKeys?: string[];
}

export const buildVerificationAudit = (
  targets: VerificationAuditTarget[],
  completedFixes: VerificationCompletedFixLike[],
  verifiedReport: VerificationReportLike,
  opts?: {
    isPostReboot?: boolean;
    isRebootFix?: (fixKey: string) => boolean;
    baselineState?: RemediationBaselineState;
  }
): VerificationAuditEntry[] => {
  const seen = new Set<string>();
  const fixSucceededMap = new Map<string, boolean>();
  const fixRebootMap = new Map<string, boolean>();
  for (const cf of completedFixes) {
    fixSucceededMap.set(cf.fixKey, cf.succeeded);
    if (cf.needsReboot) fixRebootMap.set(cf.fixKey, true);
  }

  const domainExcludedMap = new Map<ScanDomainId, number>();
  for (const ds of verifiedReport.domainSummaries) {
    const cnt =
      ds.historicalExcludedCount ??
      ds.checks.reduce((acc, c) => acc + (c.historicalExcludedCount || 0), 0);
    domainExcludedMap.set(ds.domain, cnt);
  }

  const isPostReboot = Boolean(opts?.isPostReboot);
  const items: VerificationAuditEntry[] = [];

  for (const target of targets) {
    const dedupeKey = `${target.id}::${target.recommendedFixKey}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const fixStatus = fixSucceededMap.get(target.recommendedFixKey);
    const affectedDomains = Array.from(
      new Set<ScanDomainId>([target.domain, ...getAffectedDomainsForFix(target.recommendedFixKey)])
    );
    const histExcluded = affectedDomains.reduce(
      (acc, dom) => acc + (domainExcludedMap.get(dom) || 0),
      0
    );

    if (fixStatus === false) {
      items.push({
        id: target.id,
        fixKey: target.recommendedFixKey,
        titleKo: target.titleKo,
        titleEn: target.titleEn,
        domain: target.domain,
        outcome: 'failed',
        historicalExcludedCount: histExcluded,
        detailKo: '복구 명령 적용에 실패하여 해결 여부를 확정할 수 없습니다.',
        detailEn: 'Remediation command failed; resolution cannot be confirmed.'
      });
      continue;
    }

    const exactMatch = verifiedReport.issues.find((iss) => iss.id === target.id);
    const liveSameFixMatch = !exactMatch
      ? verifiedReport.issues.find(
          (iss) =>
            iss.recommendedFixKey === target.recommendedFixKey &&
            iss.domain === target.domain &&
            !isHistoricalFileLogIssueId(iss.id)
        )
      : undefined;
    const stillMatched = exactMatch || liveSameFixMatch;

    if (!stillMatched) {
      items.push({
        id: target.id,
        fixKey: target.recommendedFixKey,
        titleKo: target.titleKo,
        titleEn: target.titleEn,
        domain: target.domain,
        outcome: 'resolved',
        historicalExcludedCount: histExcluded,
        detailKo:
          histExcluded > 0
            ? `해결 확인 완료 · 수정 이전 과거 이벤트/로그 ${histExcluded}건 자동 제외됨`
            : '재검증 스캔에서 해당 문제가 더 이상 감지되지 않습니다.',
        detailEn:
          histExcluded > 0
            ? `Confirmed resolved · ${histExcluded} pre-fix historical event/log record(s) excluded`
            : 'Confirmed resolved; no longer detected in post-fix verification scan.'
      });
      continue;
    }

    const needsReboot = Boolean(
      target.needsReboot ||
        fixRebootMap.get(target.recommendedFixKey) ||
        opts?.isRebootFix?.(target.recommendedFixKey)
    );

    if (needsReboot && !isPostReboot) {
      items.push({
        id: target.id,
        fixKey: target.recommendedFixKey,
        titleKo: target.titleKo,
        titleEn: target.titleEn,
        domain: target.domain,
        outcome: 'pending_reboot',
        historicalExcludedCount: histExcluded,
        detailKo: `복구 적용 완료 · 재부팅 후 최종 반영됩니다 (${stillMatched.titleKo})`,
        detailEn: `Fix applied; reboot required to finalize (${stillMatched.titleEn})`
      });
      continue;
    }

    if (isHistoricalFileLogIssueId(stillMatched.id)) {
      items.push({
        id: target.id,
        fixKey: target.recommendedFixKey,
        titleKo: target.titleKo,
        titleEn: target.titleEn,
        domain: target.domain,
        outcome: 'historical_log_only',
        historicalExcludedCount: histExcluded,
        detailKo: `실제 복구 명령은 실행되었으나 과거 파일 로그가 남아 있습니다 (${stillMatched.titleKo})`,
        detailEn: `Fix completed, but leftover file-based log record remains (${stillMatched.titleEn})`
      });
      continue;
    }

    const prevRec = opts?.baselineState?.postRebootRecurrences?.[target.id];
    const recurrenceCount = isPostReboot ? (prevRec?.count || 0) + 1 : prevRec?.count;
    const triedFixKeys = isPostReboot
      ? Array.from(new Set([...(prevRec?.triedFixKeys || []), target.recommendedFixKey]))
      : prevRec?.triedFixKeys;

    items.push({
      id: target.id,
      fixKey: target.recommendedFixKey,
      titleKo: target.titleKo,
      titleEn: target.titleEn,
      domain: target.domain,
      outcome: 'still_detected',
      historicalExcludedCount: histExcluded,
      persistedAfterReboot: isPostReboot || undefined,
      recurrenceCount,
      triedFixKeys,
      detailKo: isPostReboot
        ? `재부팅 반영 후에도 동일 오류가 다시 감지됨 (${recurrenceCount}회차) · 자동 반복 대신 대안 복구를 권장합니다 (${stillMatched.titleKo})`
        : `재검증에서도 동일 증상이 감지됨 (${stillMatched.titleKo})`,
      detailEn: isPostReboot
        ? `Same error recurred after reboot (attempt #${recurrenceCount}) · Try an alternative fix instead of repeating (${stillMatched.titleEn})`
        : `Symptom still detected after verification (${stillMatched.titleEn})`
    });
  }
  return items;
};

/**
 * Pure helper to prevent infinite repair->reboot->repair loops:
 * excludes issues that persisted after reboot (by ID or same domain+fixKey).
 */
export const filterAutoSelectableIssuesAfterReboot = <
  TIssue extends { id: string; domain: ScanDomainId; recommendedFixKey: string; safeToBatch: boolean; policyLocked?: boolean }
>(
  issues: TIssue[],
  audits: Array<{ id: string; domain: ScanDomainId; fixKey: string; outcome: VerificationAuditOutcome }>
): string[] => {
  const recurringIds = new Set<string>();
  const recurringDomainFixKeys = new Set<string>();
  for (const a of audits) {
    if (a.outcome === 'still_detected') {
      recurringIds.add(a.id);
      recurringDomainFixKeys.add(`${a.domain}::${a.fixKey}`);
    }
  }
  return issues
    .filter(
      (i) =>
        i.safeToBatch &&
        !i.policyLocked &&
        !recurringIds.has(i.id) &&
        !recurringDomainFixKeys.has(`${i.domain}::${i.recommendedFixKey}`)
    )
    .map((i) => i.id);
};

/**
 * Picks the first alternative fixKey that has not already been tried across previous reboot cycles.
 */
export const pickNextUntriedAlternativeFixKey = (
  preferredFixKey: string | null | undefined,
  candidateFixKeys: string[],
  triedFixKeys?: string[]
): string | null => {
  const tried = new Set(triedFixKeys || []);
  if (preferredFixKey && !tried.has(preferredFixKey)) return preferredFixKey;
  return candidateFixKeys.find((k) => !tried.has(k)) || null;
};

export const applyPostRebootAuditToBaseline = (
  current: RemediationBaselineState,
  audits: VerificationAuditEntry[],
  targetDrive?: string,
  occurredAtIso: string = new Date().toISOString()
): RemediationBaselineState => {
  const driveLetter = normalizeTargetDriveKey(targetDrive);
  const nextCache = { ...(current.issueStateCache || {}) };
  const nextRecurrences = { ...(current.postRebootRecurrences || {}) };
  let changed = false;

  for (const audit of audits) {
    if (audit.outcome === 'still_detected') {
      const prev = nextRecurrences[audit.id];
      const triedFixKeys = Array.from(new Set([...(prev?.triedFixKeys || []), audit.fixKey]));
      nextRecurrences[audit.id] = {
        issueId: audit.id,
        fixKey: audit.fixKey,
        domain: audit.domain,
        titleKo: audit.titleKo || prev?.titleKo,
        titleEn: audit.titleEn || prev?.titleEn,
        count: (prev?.count || 0) + 1,
        firstOccurredAt: prev?.firstOccurredAt || occurredAtIso,
        lastOccurredAt: occurredAtIso,
        triedFixKeys
      };
      // Invalidate stale state cache so future scans never mask this recurring issue
      const cacheKey = buildStateCacheKey(audit.id, driveLetter);
      if (cacheKey in nextCache) {
        delete nextCache[cacheKey];
      }
      changed = true;
    } else if (audit.outcome === 'resolved' && nextRecurrences[audit.id]) {
      delete nextRecurrences[audit.id];
      changed = true;
    }
  }

  if (!changed) return current;
  return {
    ...current,
    issueStateCache: nextCache,
    postRebootRecurrences: nextRecurrences
  };
};

export const recordPostRebootAuditResultAndPersist = async (
  audits: VerificationAuditEntry[],
  targetDrive?: string,
  occurredAtIso: string = new Date().toISOString()
): Promise<RemediationBaselineState> => {
  const current = readRemediationBaseline();
  const next = applyPostRebootAuditToBaseline(current, audits, targetDrive, occurredAtIso);
  if (next !== current) {
    await persistBaselineToDisk(next);
  }
  return next;
};

/**
 * Returns post-reboot recurrence entries ordered from most recent to oldest.
 */
export const listPostRebootRecurrences = (
  baselineState?: RemediationBaselineState
): PostRebootRecurrenceEntry[] => {
  const state = baselineState || readRemediationBaseline();
  const entries = Object.values(state.postRebootRecurrences || {});
  return entries.sort((a, b) => {
    const bMs = Date.parse(b.lastOccurredAt) || 0;
    const aMs = Date.parse(a.lastOccurredAt) || 0;
    if (bMs !== aMs) return bMs - aMs;
    return (b.count || 0) - (a.count || 0);
  });
};

/**
 * Pure helper removing an individual post-reboot recurrence lock entry and any
 * stale issueStateCache snapshots for that issueId so re-remediation can proceed.
 */
export const removePostRebootRecurrenceFromBaseline = (
  current: RemediationBaselineState,
  issueId: string
): RemediationBaselineState => {
  const recurrences = current.postRebootRecurrences || {};
  const cache = current.issueStateCache || {};
  const hasRecurrence = Boolean(recurrences[issueId]);
  const matchingCacheKeys = Object.keys(cache).filter(
    (k) => cache[k]?.issueId === issueId || k.startsWith(`${issueId}::`)
  );
  if (!hasRecurrence && matchingCacheKeys.length === 0) {
    return current;
  }

  const nextRecurrences = { ...recurrences };
  delete nextRecurrences[issueId];

  const nextCache = { ...cache };
  for (const cacheKey of matchingCacheKeys) {
    delete nextCache[cacheKey];
  }

  return {
    ...current,
    issueStateCache: nextCache,
    postRebootRecurrences: nextRecurrences
  };
};

/**
 * Pure helper clearing all post-reboot recurrence lock entries and associated cache keys.
 */
export const clearAllPostRebootRecurrencesFromBaseline = (
  current: RemediationBaselineState
): RemediationBaselineState => {
  const recurrences = current.postRebootRecurrences || {};
  const lockedIds = Object.keys(recurrences);
  if (lockedIds.length === 0) {
    return current;
  }
  const lockedSet = new Set(lockedIds);
  const cache = current.issueStateCache || {};
  const nextCache = { ...cache };
  for (const [k, v] of Object.entries(nextCache)) {
    if (lockedSet.has(v.issueId) || lockedIds.some((id) => k.startsWith(`${id}::`))) {
      delete nextCache[k];
    }
  }
  return {
    ...current,
    issueStateCache: nextCache,
    postRebootRecurrences: {}
  };
};

export const clearPostRebootRecurrenceEntryAndPersist = async (
  issueId: string
): Promise<RemediationBaselineState> => {
  const current = readRemediationBaseline();
  const next = removePostRebootRecurrenceFromBaseline(current, issueId);
  if (next !== current) {
    await persistBaselineToDisk(next);
  }
  return next;
};

export const clearAllPostRebootRecurrencesAndPersist = async (): Promise<RemediationBaselineState> => {
  const current = readRemediationBaseline();
  const next = clearAllPostRebootRecurrencesFromBaseline(current);
  if (next !== current) {
    await persistBaselineToDisk(next);
  }
  return next;
};

/**
 * Pure helper appending an executed alternative fixKey onto an existing
 * post-reboot recurrence entry so subsequent UI recommendations advance to
 * remaining untried alternatives rather than repeating the same suggestion.
 */
export const appendTriedFixKeyToRecurrence = (
  current: RemediationBaselineState,
  issueId: string,
  fixKey: string
): RemediationBaselineState => {
  if (!issueId || !fixKey) return current;
  const recurrences = current.postRebootRecurrences || {};
  const existing = recurrences[issueId];
  if (!existing) return current;
  if (existing.triedFixKeys.includes(fixKey)) return current;
  return {
    ...current,
    postRebootRecurrences: {
      ...recurrences,
      [issueId]: {
        ...existing,
        triedFixKeys: [...existing.triedFixKeys, fixKey]
      }
    }
  };
};

export const recordAlternativeAttemptOnRecurrenceAndPersist = async (
  issueId: string,
  fixKey: string
): Promise<RemediationBaselineState> => {
  const current = readRemediationBaseline();
  const next = appendTriedFixKeyToRecurrence(current, issueId, fixKey);
  if (next !== current) {
    await persistBaselineToDisk(next);
  }
  return next;
};

export interface PostRebootEscalationPlan {
  shouldEscalateToAdvanced: boolean;
  shouldBlockAutoRebootLoop: boolean;
  recommendedUiMode: 'expert' | null;
  recommendedScanDepth: 'deep' | null;
  recommendedViewTab: 'details' | null;
  auditAbnormalOnly: boolean;
  openBsodLookup: boolean;
  recurringCount: number;
  maxRecurrenceCount: number;
  recurringIssueIds: string[];
  expandDomains: ScanDomainId[];
}

/**
 * Pure decision helper invoked after a post-reboot verification scan.
 * When any fix still fails after reboot, stops automatic repetition and
 * produces a plan to switch the UI into advanced diagnostic analysis mode.
 */
export const evaluatePostRebootEscalation = (
  audits: VerificationAuditEntry[],
  baselineState?: RemediationBaselineState
): PostRebootEscalationPlan => {
  const recurring = audits.filter((a) => a.outcome === 'still_detected');
  if (recurring.length === 0) {
    return {
      shouldEscalateToAdvanced: false,
      shouldBlockAutoRebootLoop: false,
      recommendedUiMode: null,
      recommendedScanDepth: null,
      recommendedViewTab: null,
      auditAbnormalOnly: false,
      openBsodLookup: false,
      recurringCount: 0,
      maxRecurrenceCount: 0,
      recurringIssueIds: [],
      expandDomains: []
    };
  }
  const maxRecurrenceCount = recurring.reduce((max, a) => {
    const persisted = baselineState?.postRebootRecurrences?.[a.id]?.count || 0;
    return Math.max(max, a.recurrenceCount || 1, persisted);
  }, 1);
  return {
    shouldEscalateToAdvanced: true,
    shouldBlockAutoRebootLoop: true,
    recommendedUiMode: 'expert',
    recommendedScanDepth: 'deep',
    recommendedViewTab: 'details',
    auditAbnormalOnly: true,
    openBsodLookup: recurring.some((a) => a.domain === 'bsod_driver'),
    recurringCount: recurring.length,
    maxRecurrenceCount,
    recurringIssueIds: Array.from(new Set(recurring.map((a) => a.id))),
    expandDomains: Array.from(new Set(recurring.map((a) => a.domain)))
  };
};

/**
 * Splits issues into runnable items vs items blocked to break repair->reboot->same-error loops.
 * Blocks an issue only when the exact same recommendedFixKey already failed across a prior reboot.
 */
export const partitionBatchIssuesForLoopGuard = <
  TIssue extends { id: string; domain: ScanDomainId; recommendedFixKey: string }
>(
  issues: TIssue[],
  baselineState?: RemediationBaselineState
): { runnableIssues: TIssue[]; blockedLoopIssues: TIssue[] } => {
  const recurrences = baselineState?.postRebootRecurrences;
  if (!recurrences || Object.keys(recurrences).length === 0) {
    return { runnableIssues: [...issues], blockedLoopIssues: [] };
  }
  const runnableIssues: TIssue[] = [];
  const blockedLoopIssues: TIssue[] = [];
  for (const issue of issues) {
    const rec = recurrences[issue.id];
    const matchedDomainFix = Object.values(recurrences).find(
      (r) => r.domain === issue.domain && r.triedFixKeys.includes(issue.recommendedFixKey)
    );
    const isSameFixAlreadyTried =
      Boolean(rec && rec.triedFixKeys.includes(issue.recommendedFixKey)) ||
      Boolean(matchedDomainFix);
    if (isSameFixAlreadyTried) {
      blockedLoopIssues.push(issue);
    } else {
      runnableIssues.push(issue);
    }
  }
  return { runnableIssues, blockedLoopIssues };
};

export const STATE_CACHE_TARGETS: Record<string, StateCacheTargetSpec> = {
  wu_cbs_panther_errors: {
    kind: 'filesystem',
    files: ['Windows\\Logs\\CBS\\CBS.log', 'Windows\\Panther\\setuperr.log'],
    checkIds: ['chk_cbs_panther_logs'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  wu_panther_compat_blockers: {
    kind: 'filesystem',
    files: ['Windows\\Panther\\compatscancache.dat', '$WINDOWS.~BT\\Sources\\Panther\\setupact.log'],
    checkIds: ['chk_panther_compat_log'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  wu_mosetup_etl_errors: {
    kind: 'filesystem',
    files: ['Windows\\Logs\\MoSetup\\BlueBox.log'],
    checkIds: ['chk_mosetup_wu_etl'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  net_hosts_bloat: {
    kind: 'filesystem',
    files: ['Windows\\System32\\drivers\\etc\\hosts'],
    checkIds: ['chk_hosts_file'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  net_netsetup_log_errors: {
    kind: 'filesystem',
    files: ['Windows\\debug\\NetSetup.LOG'],
    checkIds: ['chk_netsetup_log'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  net_winhttp_proxy: {
    kind: 'registry',
    registry: ['HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Internet Settings\\Connections|WinHttpSettings'],
    checkIds: ['chk_winhttp_proxy'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  net_tcp_autotuning_off: {
    kind: 'registry',
    registry: ['HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters'],
    checkIds: ['chk_dns_servers_and_tcp'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  drv_ntbtlog_not_loaded: {
    kind: 'filesystem',
    files: ['Windows\\ntbtlog.txt'],
    checkIds: ['chk_ntbtlog_boot_drivers'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  drv_setupapi_failures: {
    kind: 'filesystem',
    files: ['Windows\\INF\\setupapi.dev.log'],
    checkIds: ['chk_setupapi_log'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  bsod_dump_logging_disabled: {
    kind: 'registry',
    registry: ['HKLM\\SYSTEM\\CurrentControlSet\\Control\\CrashControl|CrashDumpEnabled'],
    checkIds: ['chk_bsod_dump_config'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  bsod_minidump_disabled_offline: {
    kind: 'registry',
    registry: ['HKLM\\SYSTEM\\CurrentControlSet\\Control\\CrashControl|CrashDumpEnabled'],
    checkIds: ['chk_bsod_dump_config', 'chk_boot_storage_drivers'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  perf_crash_dumps: {
    kind: 'filesystem',
    files: ['Windows\\Minidump', 'Windows\\MEMORY.DMP'],
    checkIds: ['chk_crash_dumps'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  app_wer_recurring_crash: {
    kind: 'filesystem',
    files: ['ProgramData\\Microsoft\\Windows\\WER\\ReportArchive'],
    checkIds: ['chk_wer_report_content'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  perf_wer_bloat: {
    kind: 'filesystem',
    files: ['ProgramData\\Microsoft\\Windows\\WER\\ReportArchive'],
    checkIds: ['chk_wer_logs'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  app_temp_profile_bak: {
    kind: 'registry',
    registry: ['HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\ProfileList'],
    checkIds: ['chk_profile_list_bak'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  int_pending_xml: {
    kind: 'filesystem',
    files: ['Windows\\WinSxS\\pending.xml'],
    checkIds: ['chk_pending_xml'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  int_srttrail_failure: {
    kind: 'filesystem',
    files: ['Windows\\System32\\LogFiles\\Srt\\SrtTrail.txt'],
    checkIds: ['chk_srttrail_log'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  int_dism_log_errors: {
    kind: 'filesystem',
    files: ['Windows\\Logs\\DISM\\dism.log'],
    checkIds: ['chk_dism_log_file'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  int_dism_repairable: {
    kind: 'mixed',
    files: ['Windows\\Logs\\DISM\\dism.log', 'Windows\\WinSxS\\pending.xml'],
    checkIds: ['chk_dism_health'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  int_windows_old: {
    kind: 'filesystem',
    files: ['Windows.old'],
    checkIds: ['chk_windows_old'],
    defaultTtlHours: 168,
    allowFingerprintOnly: false
  },
  int_bcd_recovery_disabled: {
    kind: 'registry',
    registry: ['HKLM\\BCD00000000'],
    checkIds: ['chk_bcd_boot_config'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  int_bcd_security_relaxed: {
    kind: 'registry',
    registry: ['HKLM\\BCD00000000'],
    checkIds: ['chk_bcd_boot_config'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  perf_fast_startup_conflict: {
    kind: 'registry',
    registry: ['HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power|HiberbootEnabled'],
    checkIds: ['chk_fast_startup'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  perf_hiberfil_bloat: {
    kind: 'filesystem',
    files: ['hiberfil.sys'],
    checkIds: ['chk_hiberfil'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  perf_temp_bloat: {
    kind: 'filesystem',
    files: ['Windows\\Temp'],
    checkIds: ['chk_temp_mb'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  perf_prefetch_bloat: {
    kind: 'filesystem',
    files: ['Windows\\Prefetch'],
    checkIds: ['chk_prefetch'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  perf_powercfg_srum_alert: {
    kind: 'filesystem',
    files: ['Windows\\System32\\sru\\SRUDB.dat'],
    checkIds: ['chk_powercfg_and_srum'],
    defaultTtlHours: 168,
    allowFingerprintOnly: true
  },
  sec_smb1_enabled: {
    kind: 'registry',
    registry: ['HKLM\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters|SMB1'],
    checkIds: ['chk_smb1_proto'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  sec_taskmgr_locked: {
    kind: 'registry',
    registry: ['HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System|DisableTaskMgr'],
    checkIds: ['chk_taskmgr_policy'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  sec_uac_disabled: {
    kind: 'registry',
    registry: ['HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System|EnableLUA'],
    checkIds: ['chk_uac_policy'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  sec_driver_testsig: {
    kind: 'registry',
    registry: ['HKLM\\SYSTEM\\CurrentControlSet\\Control\\CI\\Config'],
    checkIds: ['chk_driver_sig_policy'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  sec_defender_risky_exclusions: {
    kind: 'registry',
    registry: ['HKLM\\SOFTWARE\\Microsoft\\Windows Defender\\Exclusions\\Paths'],
    checkIds: ['chk_defender_exclusions_firewall'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  sec_firewall_profile_disabled: {
    kind: 'registry',
    registry: ['HKLM\\SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters\\FirewallPolicy'],
    checkIds: ['chk_defender_exclusions_firewall'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  },
  periph_ime_disabled: {
    kind: 'registry',
    registry: ['HKCU\\Software\\Microsoft\\CTF'],
    checkIds: ['chk_ime_svc'],
    defaultTtlHours: 24,
    allowFingerprintOnly: false
  }
};

export const normalizeTargetDriveKey = (targetDrive?: string): string => {
  const m = String(targetDrive || 'C').trim().toUpperCase().match(/^([A-Z])/);
  return m ? m[1] : 'C';
};

export const buildStateCacheKey = (issueId: string, targetDrive?: string): string =>
  `${normalizeTargetDriveKey(targetDrive)}:${String(issueId || '').trim()}`;

/** Deterministic FNV-1a 32-bit hex hash (zero Node crypto dependency). */
export const computeStableStateHash = (input: string): string => {
  let hash = 0x811c9dc5;
  const str = String(input || '');
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
};

export const buildIssueEvidenceFingerprint = (
  issue: { id: string; evidenceKo?: string; evidenceEn?: string },
  targetDrive?: string
): string => {
  const norm = (s?: string) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const payload = `${normalizeTargetDriveKey(targetDrive)}|${issue.id}|${norm(issue.evidenceKo)}|${norm(issue.evidenceEn)}`;
  return computeStableStateHash(payload);
};

const toPsRegistryPath = (regPath: string): string => {
  if (regPath.startsWith('HKLM\\')) return 'Registry::HKEY_LOCAL_MACHINE\\' + regPath.slice(5);
  if (regPath.startsWith('HKCU\\')) return 'Registry::HKEY_CURRENT_USER\\' + regPath.slice(5);
  return regPath;
};

const escapePsSingleQuoted = (val: string): string => String(val || '').replace(/'/g, "''");

/**
 * Probes live Windows registry keys & filesystem artifacts for a list of issue IDs
 * in a SINGLE batched read-only PowerShell call (returns {} when bridge is unavailable
 * or when no issue has mapped artifact paths).
 */
export const collectLiveArtifactsForIssues = async (
  issueIds: string[],
  targetDrive?: string,
  isOfflineTarget: boolean = false
): Promise<Record<string, StateArtifactSnapshot[]>> => {
  if (!isDesktopWindowsBridge()) return {};
  const uniqueIds = Array.from(new Set(issueIds.filter((id) => Boolean(STATE_CACHE_TARGETS[id]))));
  if (uniqueIds.length === 0) return {};

  const driveLetter = normalizeTargetDriveKey(targetDrive);
  const probeItems: Array<{ issueId: string; kind: 'registry' | 'filesystem'; target: string }> = [];
  for (const id of uniqueIds) {
    const spec = STATE_CACHE_TARGETS[id];
    if (!spec) continue;
    for (const rel of spec.files || []) {
      probeItems.push({ issueId: id, kind: 'filesystem', target: rel });
    }
    if (!isOfflineTarget) {
      for (const reg of spec.registry || []) {
        probeItems.push({ issueId: id, kind: 'registry', target: reg });
      }
    }
  }
  if (probeItems.length === 0) return {};

  const specJson = JSON.stringify(
    probeItems.map((p) => ({
      i: p.issueId,
      k: p.kind,
      t: p.target,
      p: p.kind === 'filesystem' ? `${driveLetter}:\\${p.target}` : toPsRegistryPath(p.target.split('|')[0]),
      v: p.kind === 'registry' && p.target.includes('|') ? p.target.split('|')[1] : ''
    }))
  );
  const safeSpec = escapePsSingleQuoted(specJson);

  const ps = `
    $ErrorActionPreference = 'SilentlyContinue'
    $specs = ConvertFrom-Json '${safeSpec}'
    $out = @()
    foreach ($s in $specs) {
      $exists = $false
      $sig = ''
      $mtime = $null
      $size = $null
      if ($s.k -eq 'filesystem') {
        $item = Get-Item -LiteralPath $s.p -Force -ErrorAction SilentlyContinue
        if ($item) {
          $exists = $true
          $mtime = $item.LastWriteTimeUtc.ToString('o')
          if (-not $item.PSIsContainer) {
            $size = [int64]$item.Length
            $sig = "$($item.Length)|$mtime"
          } else {
            $children = @(Get-ChildItem -LiteralPath $s.p -Force -ErrorAction SilentlyContinue | Select-Object -First 40)
            $size = [int64]$children.Count
            $latest = ($children | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1)
            if ($latest) { $mtime = $latest.LastWriteTimeUtc.ToString('o') }
            $sig = "DIR|$size|$mtime"
          }
        }
      } elseif ($s.k -eq 'registry') {
        if (Test-Path -LiteralPath $s.p) {
          $props = Get-ItemProperty -LiteralPath $s.p -ErrorAction SilentlyContinue
          if ($s.v) {
            if ($props -and ($props.PSObject.Properties.Name -contains $s.v)) {
              $exists = $true
              $val = $props.($s.v)
              if ($val -is [byte[]]) { $sig = [Convert]::ToBase64String($val) }
              else { $sig = [string]$val }
            }
          } else {
            $exists = $true
            if ($props) {
              $pairs = @($props.PSObject.Properties | Where-Object { $_.Name -notlike 'PS*' } | Sort-Object Name | ForEach-Object {
                $pv = $_.Value
                if ($pv -is [byte[]]) { "$($_.Name)=$([Convert]::ToBase64String($pv))" } else { "$($_.Name)=$pv" }
              })
              $sig = ($pairs -join ';')
            }
          }
        }
      }
      $out += @{
        issueId = [string]$s.i
        kind = [string]$s.k
        target = [string]$s.t
        exists = [bool]$exists
        sig = [string]$sig
        lastWriteTimeIso = $mtime
        sizeBytes = $size
      }
    }
    $out | ConvertTo-Json -Depth 4 -Compress
  `.trim();

  try {
    const res = await systemApi.runPowerShell(ps, 'Baseline:StateProbe');
    if (!res.success || !res.output) return {};
    const trimmed = res.output.trim();
    if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return {};
    const parsedRaw = JSON.parse(trimmed);
    const list: Array<{
      issueId?: string;
      kind?: 'registry' | 'filesystem';
      target?: string;
      exists?: boolean;
      sig?: string;
      lastWriteTimeIso?: string | null;
      sizeBytes?: number | null;
    }> = Array.isArray(parsedRaw) ? parsedRaw : [parsedRaw];

    const grouped: Record<string, StateArtifactSnapshot[]> = {};
    for (const row of list) {
      if (!row || !row.issueId || !row.kind || !row.target) continue;
      const snap: StateArtifactSnapshot = {
        kind: row.kind,
        target: row.target,
        exists: Boolean(row.exists),
        valueHash: row.exists && row.sig ? computeStableStateHash(row.sig) : undefined,
        lastWriteTimeIso: row.lastWriteTimeIso || undefined,
        sizeBytes: typeof row.sizeBytes === 'number' && Number.isFinite(row.sizeBytes) ? row.sizeBytes : undefined
      };
      if (!grouped[row.issueId]) grouped[row.issueId] = [];
      grouped[row.issueId].push(snap);
    }
    return grouped;
  } catch {
    return {};
  }
};

const upsertStateCacheEntries = (
  current: RemediationBaselineState,
  entries: RemediationStateCacheEntry[]
): RemediationBaselineState => {
  const nextCache: Record<string, RemediationStateCacheEntry> = {
    ...(current.issueStateCache || {})
  };
  for (const entry of entries) {
    const key = buildStateCacheKey(entry.issueId, entry.targetDrive);
    nextCache[key] = entry;
  }
  const trimmedCache = Object.fromEntries(
    Object.entries(nextCache)
      .sort((a, b) => Date.parse(b[1].capturedAt || '') - Date.parse(a[1].capturedAt || ''))
      .slice(0, MAX_STATE_CACHE_ENTRIES)
  );
  return {
    ...current,
    issueStateCache: trimmedCache
  };
};

export const recordIssueStateCacheEntryAndPersist = async (
  entry: RemediationStateCacheEntry
): Promise<RemediationBaselineState> => {
  const next = upsertStateCacheEntries(readRemediationBaseline(), [entry]);
  await persistBaselineToDisk(next);
  return next;
};

export const recordIssueStateCacheBatchAndPersist = async (
  entries: RemediationStateCacheEntry[]
): Promise<RemediationBaselineState> => {
  if (entries.length === 0) return readRemediationBaseline();
  const next = upsertStateCacheEntries(readRemediationBaseline(), entries);
  await persistBaselineToDisk(next);
  return next;
};

/**
 * Captures the post-fix registry/filesystem state snapshot (when live & mapped)
 * and persists the Remediation Baseline state cache entry to disk.
 */
export const recordIssueStateAfterFixAndPersist = async (
  issue: {
    id: string;
    domain: ScanDomainId;
    recommendedFixKey: string;
    evidenceKo?: string;
    evidenceEn?: string;
    needsReboot?: boolean;
  },
  opts?: {
    targetDrive?: string;
    isOfflineTarget?: boolean;
    capturedAtIso?: string;
    liveArtifacts?: StateArtifactSnapshot[];
  }
): Promise<RemediationBaselineState> => {
  const spec = STATE_CACHE_TARGETS[issue.id];
  const driveLetter = normalizeTargetDriveKey(opts?.targetDrive);
  const capturedAt = opts?.capturedAtIso || new Date().toISOString();
  let artifacts = opts?.liveArtifacts;
  if (!artifacts && spec) {
    const collected = await collectLiveArtifactsForIssues(
      [issue.id],
      driveLetter,
      Boolean(opts?.isOfflineTarget)
    );
    artifacts = collected[issue.id];
  }
  const entry: RemediationStateCacheEntry = {
    issueId: issue.id,
    fixKey: issue.recommendedFixKey,
    domain: issue.domain,
    targetKind: spec?.kind || 'service',
    evidenceFingerprint: buildIssueEvidenceFingerprint(issue, driveLetter),
    capturedAt,
    targetDrive: driveLetter,
    artifacts: artifacts && artifacts.length > 0 ? artifacts : undefined,
    ttlHours: spec?.defaultTtlHours ?? (issue.needsReboot ? 24 : 48),
    needsReboot: Boolean(issue.needsReboot)
  };
  return await recordIssueStateCacheEntryAndPersist(entry);
};

export interface ReconcileCheckLike {
  id: string;
  labelKo: string;
  labelEn: string;
  measuredKo: string;
  measuredEn: string;
  status: 'passed' | 'warning' | 'failed';
  deepOnly?: boolean;
  historicalExcludedCount?: number;
  baselineReconciled?: boolean;
}

export interface ReconcileIssueLike {
  id: string;
  domain: ScanDomainId;
  severity: 'critical' | 'warning' | 'info';
  titleKo: string;
  titleEn: string;
  evidenceKo: string;
  evidenceEn: string;
  recommendedFixKey: string;
  needsReboot?: boolean;
  policyLocked?: boolean;
}

export interface ReconcileDomainResultLike<
  TCheck extends ReconcileCheckLike = ReconcileCheckLike,
  TIssue extends ReconcileIssueLike = ReconcileIssueLike
> {
  domain: ScanDomainId;
  totalChecks: number;
  healthyCount: number;
  healthPercent: number;
  checks: TCheck[];
  issues: TIssue[];
  historicalExcludedCount?: number;
  baselineReconciledCount?: number;
  baselineReconciledIssues?: BaselineReconciledIssueRecord[];
}

const defaultDomainHealthPercent = (checks: ReconcileCheckLike[]): number => {
  if (checks.length === 0) return 100;
  let score = 100;
  for (const c of checks) {
    if (c.status === 'failed') score -= Math.round(100 / Math.max(checks.length, 5)) + 5;
    else if (c.status === 'warning') score -= Math.round(60 / Math.max(checks.length, 5));
  }
  return Math.max(0, Math.min(100, score));
};

const areArtifactSnapshotsUnchanged = (
  cached: StateArtifactSnapshot[],
  live: StateArtifactSnapshot[],
  capturedAtMs: number
): boolean => {
  if (cached.length === 0 || live.length === 0) return false;
  const liveMap = new Map<string, StateArtifactSnapshot>();
  for (const item of live) {
    liveMap.set(`${item.kind}::${item.target}`, item);
  }
  for (const c of cached) {
    const l = liveMap.get(`${c.kind}::${c.target}`);
    if (!l) return false;
    // File or registry key newly appeared or disappeared -> real state change
    if (c.exists !== l.exists) return false;
    if (!c.exists && !l.exists) continue;
    if (c.kind === 'registry') {
      if (c.valueHash !== l.valueHash) return false;
    } else {
      // Filesystem artifact: any newer write or size/hash change invalidates the cache
      if (l.lastWriteTimeIso) {
        const lMtimeMs = Date.parse(l.lastWriteTimeIso);
        if (!Number.isNaN(lMtimeMs) && lMtimeMs > capturedAtMs) return false;
      }
      if (c.sizeBytes !== undefined && l.sizeBytes !== undefined && c.sizeBytes !== l.sizeBytes) {
        return false;
      }
      if (c.valueHash && l.valueHash && c.valueHash !== l.valueHash) {
        return false;
      }
    }
  }
  return true;
};

/**
 * Pure post-scan reconciliation step that compares detected domain issues against
 * the persisted Remediation Baseline state cache to prevent duplicate re-detection
 * of already-fixed registry/filesystem states without hiding regressions or critical faults.
 */
export const reconcileDomainResultWithBaselineCache = <
  TResult extends ReconcileDomainResultLike<any, any>
>(
  result: TResult,
  opts?: {
    baselineState?: RemediationBaselineState;
    targetDrive?: string;
    nowMs?: number;
    isPostReboot?: boolean;
    liveArtifactsByIssue?: Record<string, StateArtifactSnapshot[]>;
    computeHealthPercent?: (checks: ReconcileCheckLike[]) => number;
  }
): Omit<TResult, 'checks'> & {
  checks: Array<TResult['checks'][number] & { baselineReconciled?: boolean }>;
  baselineReconciledCount?: number;
  baselineReconciledIssues?: BaselineReconciledIssueRecord[];
} => {
  const baseline = opts?.baselineState || readRemediationBaseline();
  const cache = baseline.issueStateCache;
  if (!cache || Object.keys(cache).length === 0 || result.issues.length === 0) {
    return result;
  }

  const driveLetter = normalizeTargetDriveKey(opts?.targetDrive);
  const nowMs = opts?.nowMs ?? Date.now();
  const reconciled: BaselineReconciledIssueRecord[] = [];
  const checkIdsToMarkPassed = new Set<string>();
  const keptIssues = [];

  for (const issue of result.issues) {
    // Never suppress policy-locked findings
    if (issue.policyLocked) {
      keptIssues.push(issue);
      continue;
    }
    const spec = STATE_CACHE_TARGETS[issue.id];
    const cacheKey = buildStateCacheKey(issue.id, driveLetter);
    const cached = cache[cacheKey];

    // Hard safety gate: only reconcile known mapped targets with a matching-drive cache entry
    if (!spec || !cached || normalizeTargetDriveKey(cached.targetDrive) !== driveLetter) {
      keptIssues.push(issue);
      continue;
    }

    // Never suppress an issue that already persisted across a completed reboot
    if (baseline.postRebootRecurrences?.[issue.id]) {
      keptIssues.push(issue);
      continue;
    }

    const capturedAtMs = Date.parse(cached.capturedAt);
    const ttlHours = cached.ttlHours ?? spec.defaultTtlHours ?? 24;
    if (Number.isNaN(capturedAtMs) || nowMs - capturedAtMs > ttlHours * 3600 * 1000) {
      keptIssues.push(issue);
      continue;
    }

    // If a reboot has already completed after this cache entry was captured,
    // NEVER mask the issue as "reboot_pending_cached" — it genuinely persisted!
    const lastRebootMs = baseline.lastRebootResumedAt ? Date.parse(baseline.lastRebootResumedAt) : NaN;
    const rebootCompletedAfterCapture =
      Boolean(opts?.isPostReboot) || (!Number.isNaN(lastRebootMs) && lastRebootMs > capturedAtMs);

    let reason: BaselineReconcileReason | null = null;
    const liveArtifacts = opts?.liveArtifactsByIssue?.[issue.id];

    if (cached.artifacts && cached.artifacts.length > 0 && liveArtifacts && liveArtifacts.length > 0) {
      const unchanged = areArtifactSnapshotsUnchanged(cached.artifacts, liveArtifacts, capturedAtMs);
      if (unchanged) {
        const isPendingReboot = Boolean(cached.needsReboot || issue.needsReboot);
        const allCleared = liveArtifacts.every((a) => !a.exists);
        if (isPendingReboot && !rebootCompletedAfterCapture) {
          reason = 'reboot_pending_cached';
        } else if (!isPendingReboot && (spec.kind === 'filesystem' || allCleared)) {
          reason = 'artifact_unchanged';
        } else if (isPendingReboot && rebootCompletedAfterCapture && allCleared) {
          reason = 'artifact_unchanged';
        }
        // For non-reboot live registry/mixed targets still detected as bad with unchanged valueHash,
        // or reboot-required targets still present after reboot, DO NOT mask the failed fix.
      }
      // If live artifacts changed/regressed, DO NOT fall back to fingerprint suppression!
    } else {
      const currentFp = buildIssueEvidenceFingerprint(issue, driveLetter);
      if (currentFp === cached.evidenceFingerprint) {
        const isPendingReboot = Boolean(cached.needsReboot || issue.needsReboot);
        if (isPendingReboot && !rebootCompletedAfterCapture) {
          reason = 'reboot_pending_cached';
        } else if (!isPendingReboot && spec.allowFingerprintOnly) {
          reason = 'evidence_fingerprint_match';
        }
      }
    }

    if (!reason) {
      keptIssues.push(issue);
      continue;
    }

    reconciled.push({
      id: issue.id,
      domain: issue.domain,
      fixKey: cached.fixKey,
      targetKind: cached.targetKind,
      reason,
      capturedAt: cached.capturedAt
    });
    for (const cid of spec.checkIds || []) {
      checkIdsToMarkPassed.add(cid);
    }
  }

  if (reconciled.length === 0) {
    return result;
  }

  // Never flip a shared check ID to passed if another unreconciled issue still maps to it
  for (const remaining of keptIssues) {
    const remSpec = STATE_CACHE_TARGETS[remaining.id];
    for (const cid of remSpec?.checkIds || []) {
      checkIdsToMarkPassed.delete(cid);
    }
  }

  const nextChecks = result.checks.map((chk) => {
    if (!checkIdsToMarkPassed.has(chk.id) || chk.status === 'passed') {
      return chk;
    }
    const suffixKo = ' (기준선 캐시 일치 · 중복 제외)';
    const suffixEn = ' (Baseline cache matched · deduped)';
    return {
      ...chk,
      status: 'passed' as const,
      baselineReconciled: true,
      measuredKo: chk.measuredKo.includes('기준선 캐시') ? chk.measuredKo : `${chk.measuredKo}${suffixKo}`,
      measuredEn: chk.measuredEn.includes('Baseline cache') ? chk.measuredEn : `${chk.measuredEn}${suffixEn}`
    };
  });

  const calcHealth = opts?.computeHealthPercent || defaultDomainHealthPercent;
  const mergedReconciledList = [
    ...(result.baselineReconciledIssues || []),
    ...reconciled
  ];
  const mergedReconciledCount = (result.baselineReconciledCount || 0) + reconciled.length;

  return {
    ...result,
    checks: nextChecks,
    issues: keptIssues,
    healthyCount: nextChecks.filter((c) => c.status === 'passed').length,
    healthPercent: calcHealth(nextChecks),
    baselineReconciledCount: mergedReconciledCount,
    baselineReconciledIssues: mergedReconciledList
  };
};


