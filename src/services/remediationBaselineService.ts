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

export interface RemediationBaselineState {
  version: 1;
  lastRemediationAt?: string;
  lastRebootResumedAt?: string;
  domainCutoffs: Partial<Record<ScanDomainId, string>>;
  fixCutoffs: Record<string, string>;
  recentFixes: AppliedBaselineEntry[];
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

const createEmptyBaseline = (): RemediationBaselineState => ({
  version: 1,
  domainCutoffs: {},
  fixCutoffs: {},
  recentFixes: []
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
      recentFixes: Array.isArray(parsed.recentFixes) ? parsed.recentFixes : []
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
      const merged: RemediationBaselineState = {
        version: 1,
        lastRemediationAt: maxIso(disk.lastRemediationAt, local.lastRemediationAt) || undefined,
        lastRebootResumedAt: maxIso(disk.lastRebootResumedAt, local.lastRebootResumedAt) || undefined,
        domainCutoffs: mergedDomainCutoffs,
        fixCutoffs: mergedFixCutoffs,
        recentFixes: (local.recentFixes.length >= (disk.recentFixes?.length || 0)
          ? local.recentFixes
          : disk.recentFixes || []
        ).slice(0, 40)
      };
      safeStorage.setItem(REMEDIATION_BASELINE_STORAGE_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // ignore read failure
  }
  return local;
};

export const recordFixAppliedBaseline = (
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

  const nextState: RemediationBaselineState = {
    version: 1,
    lastRemediationAt: maxIso(current.lastRemediationAt, appliedAtIso) || appliedAtIso,
    lastRebootResumedAt: current.lastRebootResumedAt,
    domainCutoffs: nextDomainCutoffs,
    fixCutoffs: nextFixCutoffs,
    recentFixes: nextRecentFixes
  };

  void persistBaselineToDisk(nextState);
  return nextState;
};

export const recordPostRebootBaselineCutoff = (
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

  const nextState: RemediationBaselineState = {
    version: 1,
    lastRemediationAt: maxIso(current.lastRemediationAt, resumedAtIso) || resumedAtIso,
    lastRebootResumedAt: maxIso(current.lastRebootResumedAt, resumedAtIso) || resumedAtIso,
    domainCutoffs: nextDomainCutoffs,
    fixCutoffs: nextFixCutoffs,
    recentFixes: current.recentFixes
  };

  void persistBaselineToDisk(nextState);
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
