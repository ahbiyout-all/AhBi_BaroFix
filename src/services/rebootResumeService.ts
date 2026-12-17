import { safeStorage } from '@/utils/safeStorage';
import { ALL_SCAN_DOMAIN_IDS, ScanDepth, ScanDomainId, ScanIssue, ScanSeverity } from '@/services/windowsAutoScanner';
import { HELP_DATA, HELP_DATA_EN } from '@/constants/helpData';
import { systemApi } from '@/services/systemApi';
import { escapePsString } from '@/services/powerShellCommands';
import {
  getAffectedDomainsForFix,
  hydrateRemediationBaselineFromDisk,
  recordPostRebootBaselineCutoff
} from '@/services/remediationBaselineService';

export const REBOOT_RESUME_STORAGE_KEY = 'ahbi_barofix_reboot_resume_v1';
export const REBOOT_RESUME_TASK_NAME = 'AhBiBaroFixPostRebootResume';
export const REBOOT_RESUME_RUNONCE_NAME = 'AhBi_BaroFix_Resume';

export type ResumeFeatureTab = 'auto_scan' | 'wizard' | 'catalog' | 'favorites';
export type RebootResumeSource = 'auto_scan' | 'catalog' | 'wizard' | 'favorites' | 'manual';
export type RebootResumeStatus = 'pending_reboot' | 'rebooting' | 'resumed' | 'completed' | 'cancelled';

export interface SerializedResumeIssue {
  id: string;
  domain: ScanDomainId;
  severity: ScanSeverity;
  titleKo: string;
  titleEn: string;
  recommendedFixKey: string;
  needsReboot: boolean;
  safeToBatch: boolean;
  estimatedSec: number;
  evidenceKo?: string;
  evidenceEn?: string;
  impactKo?: string;
  impactEn?: string;
}

export interface CompletedRebootFixItem {
  fixKey: string;
  titleKo: string;
  titleEn: string;
  succeeded: boolean;
  needsReboot: boolean;
  finishedAt: string;
}

export interface RebootResumeSession {
  sessionId: string;
  createdAt: string;
  source: RebootResumeSource;
  featureTab: ResumeFeatureTab;
  targetDrive: string;
  scanDepth: ScanDepth;
  selectedDomains: ScanDomainId[];
  beforeCount: number;
  beforeScore: number;
  appliedBeforeRebootCount: number;
  failedBeforeRebootCount: number;
  completedFixes: CompletedRebootFixItem[];
  beforeIssues?: SerializedResumeIssue[];
  remainingIssues: SerializedResumeIssue[];
  shouldVerifyRescan: boolean;
  autoLaunchEnabled: boolean;
  autoRebootDelaySec: number;
  status: RebootResumeStatus;
  resumedAt?: string;
  completedAt?: string;
  resumedAppliedCount?: number;
  resumedFailedCount?: number;
}

/**
 * Curated set of built-in remediation keys that require a Windows reboot
 * to finalize registry/servicing/stack changes.
 */
export const REBOOT_REQUIRED_FIX_KEYS = new Set<string>([
  'resetNetwork',
  'netReset',
  'resetTCPGlobal',
  'resetNetworkProfiles',
  'sfc',
  'dism',
  'masterRepair',
  'deletePendingXml',
  'fixWinRE',
  'resetWMI',
  'clearPagefileOnShutdown',
  'disableSmb1',
  'resetSecPol',
  'disableUac',
  'disableVbs',
  'disableFirstLogonAnimation',
  'disableHibernation',
  'fastStartup',
  'disableFastStartup',
  'fixSleepWakeBug',
  'fixDisplayCache',
  'fixActivation',
  'fixDefender',
  'skipLockScreen',
  'enableVerboseStatus',
  'defenderScan',
  'gpedit',
  'resetNgc',
  'resetGPO'
]);

const REBOOT_OUTPUT_PATTERN =
  /restart the computer|reboot required|system must be restarted|you must restart|changes will take effect after.*restart|다시 시작해야|재부팅이 필요|재부팅 후|3010/i;

export const doesFixRequireReboot = (fixKey?: string, commandOutput?: string): boolean => {
  if (fixKey && REBOOT_REQUIRED_FIX_KEYS.has(fixKey)) {
    return true;
  }
  if (commandOutput && REBOOT_OUTPUT_PATTERN.test(commandOutput)) {
    return true;
  }
  return false;
};

export const isServicingFixKey = (fixKey?: string): boolean => {
  return fixKey === 'dism' || fixKey === 'sfc' || fixKey === 'masterRepair';
};

export const isLockClearingPreRebootKey = (fixKey?: string): boolean => {
  return fixKey === 'deletePendingXml' || fixKey === 'resetSecPol' || fixKey === 'disableVbs';
};

export const serializeScanIssue = (issue: ScanIssue): SerializedResumeIssue => ({
  id: issue.id,
  domain: issue.domain,
  severity: issue.severity,
  titleKo: issue.titleKo,
  titleEn: issue.titleEn,
  recommendedFixKey: issue.recommendedFixKey,
  needsReboot: Boolean(issue.needsReboot),
  safeToBatch: Boolean(issue.safeToBatch),
  estimatedSec: issue.estimatedSec || 5,
  evidenceKo: issue.evidenceKo,
  evidenceEn: issue.evidenceEn,
  impactKo: issue.impactKo,
  impactEn: issue.impactEn
});

export const getFixDisplayTitles = (fixKey: string): { titleKo: string; titleEn: string } => ({
  titleKo: HELP_DATA[fixKey]?.title || fixKey,
  titleEn: HELP_DATA_EN[fixKey]?.title || HELP_DATA[fixKey]?.title || fixKey
});

export const isDesktopWindowsBridge = (): boolean => {
  if (typeof window === 'undefined') return false;
  return Boolean(window.electron || (window as any).__TAURI_INTERNALS__);
};

export const isLaunchedWithResumeArg = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('resumeReboot') === '1') {
      return true;
    }
    if ((window as any).__TAURI_RESUME_REBOOT__ === true) {
      return true;
    }
  } catch {
    // ignore URL parse errors
  }
  return false;
};

export interface StartupPostRebootCandidate {
  launchedWithResumeArg: boolean;
  localSession: RebootResumeSession | null;
  shouldShowPopupOnBoot: boolean;
}

/**
 * Synchronously checks before async OS bootstrap finishes whether this launch
 * originated from a post-reboot auto-resume trigger so the app can immediately
 * show the "collecting errors after reboot" popup window.
 */
export const getStartupPostRebootCandidate = (): StartupPostRebootCandidate => {
  const launchedWithResumeArg = isLaunchedWithResumeArg();
  const localSession = readLocalResumeSession();
  const shouldShowPopupOnBoot =
    launchedWithResumeArg || localSession?.status === 'rebooting';
  return {
    launchedWithResumeArg,
    localSession,
    shouldShowPopupOnBoot
  };
};

export const createFallbackPostRebootResumeSession = (
  targetDrive: string = 'C'
): RebootResumeSession => ({
  ...createRebootResumeSession({
    source: 'auto_scan',
    featureTab: 'auto_scan',
    targetDrive,
    scanDepth: 'quick',
    selectedDomains: [...ALL_SCAN_DOMAIN_IDS],
    beforeCount: 0,
    beforeScore: 100,
    completedFixes: [],
    beforeIssues: [],
    remainingIssues: [],
    shouldVerifyRescan: true,
    autoLaunchEnabled: true
  }),
  status: 'resumed',
  resumedAt: new Date().toISOString()
});

export const createRebootResumeSession = (params: {
  source: RebootResumeSource;
  featureTab: ResumeFeatureTab;
  targetDrive?: string;
  scanDepth?: ScanDepth;
  selectedDomains?: ScanDomainId[];
  beforeCount?: number;
  beforeScore?: number;
  appliedBeforeRebootCount?: number;
  failedBeforeRebootCount?: number;
  completedFixes: CompletedRebootFixItem[];
  beforeIssues?: SerializedResumeIssue[];
  remainingIssues?: SerializedResumeIssue[];
  shouldVerifyRescan?: boolean;
  autoLaunchEnabled?: boolean;
  autoRebootDelaySec?: number;
}): RebootResumeSession => ({
  sessionId: `reboot_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  createdAt: new Date().toISOString(),
  source: params.source,
  featureTab: params.featureTab,
  targetDrive: (params.targetDrive || 'C').replace(/[^A-Za-z]/g, '').toUpperCase() || 'C',
  scanDepth: params.scanDepth || 'deep',
  selectedDomains: params.selectedDomains && params.selectedDomains.length > 0
    ? [...params.selectedDomains]
    : [...ALL_SCAN_DOMAIN_IDS],
  beforeCount: params.beforeCount ?? 0,
  beforeScore: params.beforeScore ?? 100,
  appliedBeforeRebootCount: params.appliedBeforeRebootCount ?? params.completedFixes.filter((f) => f.succeeded).length,
  failedBeforeRebootCount: params.failedBeforeRebootCount ?? params.completedFixes.filter((f) => !f.succeeded).length,
  completedFixes: params.completedFixes,
  beforeIssues: params.beforeIssues || [],
  remainingIssues: params.remainingIssues || [],
  shouldVerifyRescan: Boolean(params.shouldVerifyRescan),
  autoLaunchEnabled: params.autoLaunchEnabled ?? true,
  autoRebootDelaySec: params.autoRebootDelaySec ?? 15,
  status: 'pending_reboot'
});

export const normalizeRebootResumeSession = (
  raw: Partial<RebootResumeSession> | null | undefined,
  fallbackDrive: string = 'C'
): RebootResumeSession => {
  const cleanDrive = (raw?.targetDrive || fallbackDrive || 'C')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 1) || 'C';
  const completedFixes = Array.isArray(raw?.completedFixes) ? raw.completedFixes.filter(Boolean) : [];
  const beforeIssues = Array.isArray(raw?.beforeIssues) ? raw.beforeIssues.filter(Boolean) : [];
  const remainingIssues = Array.isArray(raw?.remainingIssues) ? raw.remainingIssues.filter(Boolean) : [];
  const selectedDomains =
    Array.isArray(raw?.selectedDomains) && raw.selectedDomains.length > 0
      ? [...raw.selectedDomains]
      : [...ALL_SCAN_DOMAIN_IDS];

  return {
    sessionId:
      typeof raw?.sessionId === 'string' && raw.sessionId.trim()
        ? raw.sessionId
        : `reboot_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt:
      typeof raw?.createdAt === 'string' && raw.createdAt.trim()
        ? raw.createdAt
        : new Date().toISOString(),
    source: raw?.source || 'manual',
    featureTab: raw?.featureTab || 'auto_scan',
    targetDrive: cleanDrive,
    scanDepth: raw?.scanDepth === 'quick' ? 'quick' : 'deep',
    selectedDomains,
    beforeCount: Number.isFinite(Number(raw?.beforeCount)) ? Number(raw?.beforeCount) : 0,
    beforeScore: Number.isFinite(Number(raw?.beforeScore)) ? Number(raw?.beforeScore) : 100,
    appliedBeforeRebootCount: Number.isFinite(Number(raw?.appliedBeforeRebootCount))
      ? Number(raw?.appliedBeforeRebootCount)
      : completedFixes.filter((f) => f.succeeded).length,
    failedBeforeRebootCount: Number.isFinite(Number(raw?.failedBeforeRebootCount))
      ? Number(raw?.failedBeforeRebootCount)
      : completedFixes.filter((f) => !f.succeeded).length,
    completedFixes,
    beforeIssues,
    remainingIssues,
    shouldVerifyRescan: Boolean(raw?.shouldVerifyRescan),
    autoLaunchEnabled: typeof raw?.autoLaunchEnabled === 'boolean' ? raw.autoLaunchEnabled : true,
    autoRebootDelaySec:
      Number.isFinite(Number(raw?.autoRebootDelaySec)) && Number(raw?.autoRebootDelaySec) > 0
        ? Math.round(Number(raw?.autoRebootDelaySec))
        : 15,
    status: raw?.status || 'pending_reboot',
    resumedAt: raw?.resumedAt,
    completedAt: raw?.completedAt,
    resumedAppliedCount: raw?.resumedAppliedCount,
    resumedFailedCount: raw?.resumedFailedCount
  };
};

export const readLocalResumeSession = (): RebootResumeSession | null => {
  try {
    const raw = safeStorage.getItem(REBOOT_RESUME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RebootResumeSession>;
    if (!parsed || typeof parsed !== 'object' || !parsed.sessionId) return null;
    return normalizeRebootResumeSession(parsed);
  } catch {
    return null;
  }
};

export const saveLocalResumeSession = (session: RebootResumeSession | null): void => {
  if (!session) {
    safeStorage.removeItem(REBOOT_RESUME_STORAGE_KEY);
    return;
  }
  safeStorage.setItem(REBOOT_RESUME_STORAGE_KEY, JSON.stringify(session));
};

export const persistResumeSessionToDisk = async (session: RebootResumeSession): Promise<void> => {
  saveLocalResumeSession(session);
  if (!isDesktopWindowsBridge()) return;

  try {
    const jsonBase64 = btoa(unescape(encodeURIComponent(JSON.stringify(session))));
    const ps = `
      $ErrorActionPreference = 'SilentlyContinue'
      $baseDir = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } elseif ($env:ProgramData) { $env:ProgramData } else { $env:TEMP }
      if (-not $baseDir) { exit 0 }
      $dir = Join-Path $baseDir 'AhBiYout'
      if (!(Test-Path $dir)) { New-Item -Path $dir -ItemType Directory -Force | Out-Null }
      $file = Join-Path $dir 'reboot_resume.json'
      $bytes = [Convert]::FromBase64String('${jsonBase64}')
      [System.IO.File]::WriteAllBytes($file, $bytes)
    `.trim();
    await systemApi.runPowerShell(ps, 'RebootResume:SaveDisk');
  } catch {
    // non-fatal; localStorage copy remains intact
  }
};

export const clearDiskResumeSession = async (): Promise<void> => {
  saveLocalResumeSession(null);
  if (!isDesktopWindowsBridge()) return;

  try {
    const ps = `
      $baseDir = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } elseif ($env:ProgramData) { $env:ProgramData } else { $env:TEMP }
      if (-not $baseDir) { exit 0 }
      $file = Join-Path $baseDir 'AhBiYout\\reboot_resume.json'
      if (Test-Path $file) { Remove-Item -Path $file -Force -ErrorAction SilentlyContinue }
    `.trim();
    await systemApi.runPowerShell(ps, 'RebootResume:ClearDisk');
  } catch {
    // ignore cleanup failure
  }
};

export const readDiskResumeSession = async (): Promise<RebootResumeSession | null> => {
  const local = readLocalResumeSession();
  if (local) return local;
  if (!isDesktopWindowsBridge()) return null;

  try {
    const ps = `
      $baseDir = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } elseif ($env:ProgramData) { $env:ProgramData } else { $env:TEMP }
      if (-not $baseDir) { exit 0 }
      $file = Join-Path $baseDir 'AhBiYout\\reboot_resume.json'
      if (Test-Path $file) {
        [System.IO.File]::ReadAllText($file, [System.Text.Encoding]::UTF8)
      }
    `.trim();
    const res = await systemApi.runPowerShell(ps, 'RebootResume:ReadDisk');
    if (res.success && res.output && res.output.trim().startsWith('{')) {
      const parsed = JSON.parse(res.output.trim()) as Partial<RebootResumeSession>;
      if (parsed && parsed.sessionId) {
        const normalized = normalizeRebootResumeSession(parsed);
        saveLocalResumeSession(normalized);
        return normalized;
      }
    }
  } catch {
    // ignore read failure
  }
  return null;
};

export const resolveAppExecutablePath = async (): Promise<string> => {
  if (!isDesktopWindowsBridge()) return '';
  try {
    const portable = await systemApi.getPath('portable-file').catch(() => '');
    if (portable && portable.trim().length > 3 && /\.exe$/i.test(portable.trim())) {
      return portable.trim();
    }
    const exe = await systemApi.getPath('exe').catch(() => '');
    if (exe && exe.trim().length > 3) {
      return exe.trim();
    }
  } catch {
    // ignore
  }
  return '';
};

export const registerPostRebootAutoLaunch = async (): Promise<{
  success: boolean;
  method: 'scheduled_task' | 'run_once' | 'web_preview' | 'failed';
  exePath?: string;
  error?: string;
}> => {
  if (!isDesktopWindowsBridge()) {
    return { success: true, method: 'web_preview' };
  }

  const exePath = await resolveAppExecutablePath();
  if (!exePath) {
    return {
      success: false,
      method: 'failed',
      error: 'Executable path could not be resolved for auto-launch registration.'
    };
  }

  const safeExe = escapePsString(exePath);
  const ps = `
    $ErrorActionPreference = 'Stop'
    $exe = "${safeExe}"
    $args = "--resume-after-reboot"
    $taskName = "${REBOOT_RESUME_TASK_NAME}"
    try {
      Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
      $action = New-ScheduledTaskAction -Execute $exe -Argument $args
      $userId = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
      $trigger = New-ScheduledTaskTrigger -AtLogOn -User $userId
      $principal = New-ScheduledTaskPrincipal -UserId $userId -LogonType Interactive -RunLevel Highest
      $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
      Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
      Write-Output "REGISTERED:ScheduledTask"
    } catch {
      try {
        $runOncePath = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce"
        if (!(Test-Path $runOncePath)) { New-Item -Path $runOncePath -Force | Out-Null }
        Set-ItemProperty -Path $runOncePath -Name "${REBOOT_RESUME_RUNONCE_NAME}" -Value ('"' + $exe + '" ' + $args) -Force
        Write-Output "REGISTERED:RunOnce"
      } catch {
        Write-Output ("::ERROR::" + $_.Exception.Message)
      }
    }
  `.trim();

  const res = await systemApi.runPowerShell(ps, 'RebootResume:RegisterAutoLaunch');
  if (res.success && res.output?.includes('REGISTERED:ScheduledTask')) {
    return { success: true, method: 'scheduled_task', exePath };
  }
  if (res.success && res.output?.includes('REGISTERED:RunOnce')) {
    return { success: true, method: 'run_once', exePath };
  }
  return {
    success: false,
    method: 'failed',
    exePath,
    error: res.error || res.output || 'Failed to register post-reboot auto-launch.'
  };
};

export const unregisterPostRebootAutoLaunch = async (): Promise<void> => {
  if (!isDesktopWindowsBridge()) return;
  try {
    const ps = `
      $ErrorActionPreference = 'SilentlyContinue'
      Unregister-ScheduledTask -TaskName "${REBOOT_RESUME_TASK_NAME}" -Confirm:$false -ErrorAction SilentlyContinue
      $runOncePath = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce"
      if (Test-Path $runOncePath) {
        Remove-ItemProperty -Path $runOncePath -Name "${REBOOT_RESUME_RUNONCE_NAME}" -Force -ErrorAction SilentlyContinue
      }
    `.trim();
    await systemApi.runPowerShell(ps, 'RebootResume:UnregisterAutoLaunch');
  } catch {
    // non-fatal
  }
};

export const detectAndConsumeRebootResumeSession = async (): Promise<RebootResumeSession | null> => {
  const session = await readDiskResumeSession();
  const launchedWithResumeArg = isLaunchedWithResumeArg();

  if (!session) {
    if (launchedWithResumeArg) {
      await unregisterPostRebootAutoLaunch();
    }
    return null;
  }

  // Only auto-resume if OS reboot was actually initiated or CLI resume arg is present
  const shouldResume = session.status === 'rebooting' || launchedWithResumeArg;
  if (!shouldResume) {
    return null;
  }

  // Immediately disarm one-shot boot hooks so the next normal boot won't loop
  await unregisterPostRebootAutoLaunch();
  await hydrateRemediationBaselineFromDisk();

  const resumedAtIso = new Date().toISOString();
  const succeededFixKeys = session.completedFixes
    .filter((f) => f.succeeded)
    .map((f) => f.fixKey);
  const coveredDomains = new Set<ScanDomainId>();
  succeededFixKeys.forEach((fk) => {
    getAffectedDomainsForFix(fk).forEach((d) => coveredDomains.add(d));
  });
  (session.beforeIssues || []).forEach((bi) => {
    if (succeededFixKeys.includes(bi.recommendedFixKey)) {
      coveredDomains.add(bi.domain);
    }
  });
  recordPostRebootBaselineCutoff(succeededFixKeys, Array.from(coveredDomains), resumedAtIso);

  const resumedSession: RebootResumeSession = {
    ...session,
    status: 'resumed',
    resumedAt: resumedAtIso
  };

  await persistResumeSessionToDisk(resumedSession);
  return resumedSession;
};

export const triggerSystemOsReboot = async (delaySec = 2): Promise<{ success: boolean; error?: string }> => {
  if (!isDesktopWindowsBridge()) {
    return { success: true };
  }
  const safeDelay = Math.max(0, Math.min(300, Math.floor(delaySec)));
  return await systemApi.executeSystemAction('system-reboot', { delaySec: safeDelay });
};

export interface PostRebootStabilizationInfo {
  waitSec: number;
  uptimeSec: number | null;
  trustedInstallerRunning: boolean;
}

/**
 * Probes current OS boot uptime and TrustedInstaller servicing activity after reboot
 * so verification scans wait only as long as needed for Windows services & logs to settle.
 */
export const probePostRebootStabilizationNeed = async (): Promise<PostRebootStabilizationInfo> => {
  if (!isDesktopWindowsBridge()) {
    return {
      waitSec: 3,
      uptimeSec: 18,
      trustedInstallerRunning: false
    };
  }

  try {
    const ps = `
      $ErrorActionPreference = 'SilentlyContinue'
      $uptimeSec = -1
      try {
        $os = Get-CimInstance -ClassName Win32_OperatingSystem -ErrorAction Stop
        if ($os -and $os.LastBootUpTime) {
          $uptimeSec = [int][Math]::Max(0, ((Get-Date) - $os.LastBootUpTime).TotalSeconds)
        }
      } catch {}
      $tiRunning = 0
      try {
        $svc = Get-Service -Name 'TrustedInstaller' -ErrorAction SilentlyContinue
        if ($svc -and $svc.Status -eq 'Running') { $tiRunning = 1 }
      } catch {}
      Write-Output ("BOOTPROBE|UPTIME={0}|TI={1}" -f $uptimeSec, $tiRunning)
    `.trim();
    const res = await systemApi.runPowerShell(ps, 'RebootResume:ProbeStabilization');
    const match = res.output?.match(/BOOTPROBE\|UPTIME=(-?\d+)\|TI=([01])/i);
    if (match) {
      const parsedUptime = Number(match[1]);
      const uptimeSec = Number.isFinite(parsedUptime) && parsedUptime >= 0 ? parsedUptime : null;
      const trustedInstallerRunning = match[2] === '1';

      let waitSec = 0;
      if (uptimeSec !== null) {
        if (uptimeSec < 35) {
          waitSec = Math.min(18, Math.max(5, Math.ceil(35 - uptimeSec)));
        }
      } else {
        waitSec = 10;
      }
      if (trustedInstallerRunning) {
        waitSec = Math.min(18, Math.max(waitSec, 10));
      }
      return { waitSec, uptimeSec, trustedInstallerRunning };
    }
  } catch {
    // Fall back to a conservative stabilization window if the OS probe fails
  }

  return { waitSec: 10, uptimeSec: null, trustedInstallerRunning: false };
};

