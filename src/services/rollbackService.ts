import { systemApi } from '@/services/systemApi';
import { safeStorage } from '@/utils/safeStorage';
import { PathManager } from '@/utils/pathManager';
import { escapePsString } from '@/services/powerShellCommands';
import {
  extractRegistryKeysFromCommand,
  FixRuntimeContext,
  getContextualFixCommandSpec
} from '@/services/fixCommandCatalog';
import { isLiveWindowsRuntime, type ScanIssue } from '@/services/windowsAutoScanner';

export const ROLLBACK_STORAGE_KEY = 'ahbi_barofix_rollback_snapshots_v1';
const MAX_STORED_SNAPSHOTS = 20;

export type ServiceStartupType = 'Automatic' | 'Auto' | 'Manual' | 'Disabled';

export interface RollbackRegBackupItem {
  regKey: string;
  filePath: string;
  exported: boolean;
}

export interface RollbackServiceSnapshotItem {
  serviceName: string;
  startMode: string;
  status: string;
}

export interface RollbackSnapshotEntry {
  id: string;
  createdAt: string;
  label: string;
  issueCount: number;
  fixKeys: string[];
  regBackups: RollbackRegBackupItem[];
  serviceSnapshots: RollbackServiceSnapshotItem[];
  isPreviewSimulated?: boolean;
  backupError?: string;
  rolledBackAt?: string;
  lastRollbackFailed?: boolean;
  rollbackResultMessage?: string;
}

export interface RollbackExecutionResult {
  success: boolean;
  snapshotId: string;
  restoredRegCount: number;
  restoredServiceCount: number;
  message: string;
}

const VALID_REG_PATH_REGEX = /^[A-Za-z]:\\[^<>|"?*\r\n]+\.reg$/i;
const VALID_REG_KEY_REGEX = /^HK(?:LM|CU|CR|U|CC)\\[^<>|"?*\r\n]+$/i;
const VALID_SERVICE_NAME_REGEX = /^[A-Za-z0-9][A-Za-z0-9_.\-]{0,79}$/;

const FIX_SERVICE_MAP: Record<string, string[]> = {
  fixWindowsUpdate: ['wuauserv', 'bits', 'cryptsvc', 'msiserver'],
  clearWUCache: ['wuauserv', 'bits', 'cryptsvc'],
  clearBitsQueue: ['bits', 'wuauserv'],
  restartNetwork: ['Dnscache', 'Dhcp', 'NlaSvc', 'netprofm'],
  fixNetworkAdapter: ['Dhcp', 'Dnscache', 'NlaSvc', 'WlanSvc'],
  fixDnsCache: ['Dnscache'],
  fixAudio: ['Audiosrv', 'AudioEndpointBuilder'],
  fixPrintSpooler: ['Spooler'],
  fixBluetooth: ['bthserv'],
  fixIME: ['TabletInputService', 'TextInputManagementService'],
  fixSearch: ['WSearch'],
  fixDefender: ['WinDefend', 'SecurityHealthService', 'wscsvc'],
  restartWscsvc: ['wscsvc'],
  fixFirewall: ['mpssvc', 'BFE'],
  fixPnP: ['PlugPlay'],
  fixStore: ['InstallService', 'ClipSVC', 'AppXSvc'],
  repairServices: [
    'Dhcp',
    'Dnscache',
    'NlaSvc',
    'EventLog',
    'LanmanServer',
    'LanmanWorkstation',
    'Audiosrv',
    'Spooler'
  ],
  fixClipboard: ['cbdhsvc'],
  fixTimeSync: ['W32Time'],
  fixTelemetry: ['DiagTrack']
};

export const sanitizeRegFilePath = (path: string): string | null => {
  const trimmed = String(path || '').trim();
  if (!trimmed || !VALID_REG_PATH_REGEX.test(trimmed)) return null;
  if (trimmed.includes('..')) return null;
  return trimmed;
};

export const sanitizeRegKeyPath = (key: string): string | null => {
  const trimmed = String(key || '').trim();
  if (!trimmed || !VALID_REG_KEY_REGEX.test(trimmed)) return null;
  return trimmed;
};

export const sanitizeServiceName = (name: string): string | null => {
  const trimmed = String(name || '').trim();
  if (!trimmed || !VALID_SERVICE_NAME_REGEX.test(trimmed)) return null;
  return trimmed;
};

export const normalizePsStartupType = (startMode: string): 'Automatic' | 'Manual' | 'Disabled' | null => {
  const lower = String(startMode || '').trim().toLowerCase();
  if (lower === 'auto' || lower === 'automatic' || lower === 'automatic (delayed start)') return 'Automatic';
  if (lower === 'manual' || lower === 'demand') return 'Manual';
  if (lower === 'disabled') return 'Disabled';
  return null;
};

export const getServiceNamesForFixKeys = (
  issues: ScanIssue[],
  ctx: FixRuntimeContext
): string[] => {
  const seen = new Set<string>();
  const ordered: string[] = [];
  const pushValid = (name: string) => {
    const clean = sanitizeServiceName(name);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      ordered.push(clean);
    }
  };

  for (const iss of issues) {
    const mapped = FIX_SERVICE_MAP[iss.recommendedFixKey];
    if (mapped) {
      mapped.forEach(pushValid);
    }
    const spec = getContextualFixCommandSpec(iss.recommendedFixKey, ctx);
    if (spec?.cmd) {
      const svcRegex = /(?:Get-Service|Set-Service|Start-Service|Stop-Service|Restart-Service|sc\.exe\s+(?:config|start|stop))\s+(?:-Name\s+)?['"]?([A-Za-z0-9_.\-]+)['"]?/gi;
      let match: RegExpExecArray | null;
      while ((match = svcRegex.exec(spec.cmd)) !== null) {
        if (match[1]) pushValid(match[1]);
      }
    }
  }
  return ordered;
};

export const collectRegKeysForIssues = (
  issues: ScanIssue[],
  ctx: FixRuntimeContext
): string[] => {
  const seen = new Set<string>();
  const regKeys: string[] = [];
  for (const iss of issues) {
    const spec = getContextualFixCommandSpec(iss.recommendedFixKey, ctx);
    if (!spec?.cmd) continue;
    for (const rawKey of extractRegistryKeysFromCommand(spec.cmd)) {
      const cleanKey = sanitizeRegKeyPath(rawKey);
      if (!cleanKey) continue;
      const upper = cleanKey.toUpperCase();
      if (!seen.has(upper)) {
        seen.add(upper);
        regKeys.push(cleanKey);
      }
    }
  }
  return regKeys;
};

export const buildPreBatchBackupScript = (
  snapshotId: string,
  registryKeys: string[],
  serviceNames: string[],
  backupRoot: string
): string => {
  const safeId = snapshotId.replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40) || `snap_${Date.now()}`;
  const cleanRoot = String(backupRoot || 'C:\\AhBiYout_Helper\\Backups\\Registry').replace(/[<>|"?*\r\n]/g, '');
  const escapedRoot = escapePsString(`${cleanRoot}\\${safeId}`);

  const lines: string[] = [
    `$ErrorActionPreference = "SilentlyContinue"`,
    `$snapDir = "${escapedRoot}"`,
    `if (-not (Test-Path $snapDir)) { New-Item -ItemType Directory -Path $snapDir -Force | Out-Null }`,
    `$regResults = @()`,
    `$svcResults = @()`
  ];

  registryKeys.forEach((rawKey, idx) => {
    const cleanKey = sanitizeRegKeyPath(rawKey);
    if (!cleanKey) return;
    const psDriveKey = cleanKey.replace(/^(HKLM|HKCU|HKCR|HKU|HKCC)\\/i, '$1:\\');
    const safeSlug =
      cleanKey
        .replace(/[^A-Za-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(-32) || `key_${idx}`;
    const escapedPsKey = escapePsString(psDriveKey);
    const escapedRawKey = escapePsString(cleanKey);
    const fileName = `${String(idx).padStart(2, '0')}_${safeSlug}.reg`;

    lines.push(
      `if (Test-Path "${escapedPsKey}") {`,
      `  $outFile = Join-Path $snapDir "${fileName}"`,
      `  & reg.exe export "${escapedRawKey}" "$outFile" /y 2>&1 | Out-Null`,
      `  $ok = ($LASTEXITCODE -eq 0 -and (Test-Path $outFile) -and ((Get-Item $outFile -ErrorAction SilentlyContinue).Length -gt 0))`,
      `  $regResults += [PSCustomObject]@{ regKey = "${escapedRawKey}"; filePath = $outFile; exported = [bool]$ok }`,
      `}`
    );
  });

  serviceNames.forEach((rawSvc) => {
    const cleanSvc = sanitizeServiceName(rawSvc);
    if (!cleanSvc) return;
    const escapedSvc = escapePsString(cleanSvc);
    lines.push(
      `$sCim = Get-CimInstance Win32_Service -Filter "Name='${escapedSvc}'" -ErrorAction SilentlyContinue`,
      `if ($sCim) {`,
      `  $svcResults += [PSCustomObject]@{ serviceName = "${escapedSvc}"; startMode = [string]$sCim.StartMode; status = [string]$sCim.State }`,
      `}`
    );
  });

  lines.push(
    `[PSCustomObject]@{ snapshotId = "${safeId}"; regBackups = @($regResults); serviceSnapshots = @($svcResults) } | ConvertTo-Json -Depth 4 -Compress`
  );

  return lines.join('\n');
};

export const buildRollbackRestoreScript = (snapshot: RollbackSnapshotEntry): string => {
  const lines: string[] = [
    `$ErrorActionPreference = "SilentlyContinue"`,
    `$regRestored = 0`,
    `$svcRestored = 0`
  ];

  for (const rb of snapshot.regBackups) {
    if (!rb.exported) continue;
    const safeFile = sanitizeRegFilePath(rb.filePath);
    if (!safeFile) continue;
    const escapedFile = escapePsString(safeFile);
    lines.push(
      `if (Test-Path "${escapedFile}") {`,
      `  & reg.exe import "${escapedFile}" 2>&1 | Out-Null`,
      `  if ($LASTEXITCODE -eq 0) { $regRestored++ }`,
      `}`
    );
  }

  for (const svc of snapshot.serviceSnapshots) {
    const cleanSvc = sanitizeServiceName(svc.serviceName);
    const startupType = normalizePsStartupType(svc.startMode);
    if (!cleanSvc) continue;
    const escapedSvc = escapePsString(cleanSvc);
    lines.push(
      `$svcObj = Get-Service -Name "${escapedSvc}" -ErrorAction SilentlyContinue`,
      `if ($svcObj) {`,
      `  $svcOk = $true`,
      `  try {`
    );
    if (startupType) {
      lines.push(`    Set-Service -Name "${escapedSvc}" -StartupType ${startupType} -ErrorAction Stop`);
    }
    if (svc.status === 'Running') {
      lines.push(`    if ($svcObj.Status -ne "Running") { Start-Service -Name "${escapedSvc}" -ErrorAction Stop }`);
    } else if (svc.status === 'Stopped') {
      lines.push(`    if ($svcObj.Status -eq "Running") { Stop-Service -Name "${escapedSvc}" -Force -ErrorAction Stop }`);
    }
    lines.push(
      `  } catch { $svcOk = $false }`,
      `  if ($svcOk) { $svcRestored++ }`,
      `}`
    );
  }

  lines.push(
    `[PSCustomObject]@{ regRestored = $regRestored; svcRestored = $svcRestored; success = $true } | ConvertTo-Json -Compress`
  );

  return lines.join('\n');
};

const extractJsonBlock = (output: string): any | null => {
  if (!output) return null;
  const lines = output.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.startsWith('{') && line.endsWith('}')) {
      try {
        return JSON.parse(line);
      } catch {
        // continue
      }
    }
  }
  const m = output.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
  return null;
};

export const listRollbackSnapshots = (): RollbackSnapshotEntry[] => {
  try {
    const raw = safeStorage.getItem(ROLLBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveRollbackSnapshots = (entries: RollbackSnapshotEntry[]) => {
  try {
    safeStorage.setItem(ROLLBACK_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_STORED_SNAPSHOTS)));
  } catch {
    // ignore storage quota errors
  }
};

export const deleteRollbackSnapshot = (snapshotId: string): RollbackSnapshotEntry[] => {
  const next = listRollbackSnapshots().filter((s) => s.id !== snapshotId);
  saveRollbackSnapshots(next);
  return next;
};

export const clearRollbackSnapshots = (): RollbackSnapshotEntry[] => {
  saveRollbackSnapshots([]);
  return [];
};

export const capturePreBatchRollbackSnapshot = async (params: {
  label: string;
  issues: ScanIssue[];
  ctx: FixRuntimeContext;
  backupRoot?: string;
}): Promise<RollbackSnapshotEntry> => {
  const { label, issues, ctx } = params;
  const id = `rb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const fixKeys = Array.from(new Set(issues.map((i) => i.recommendedFixKey)));
  const regKeys = collectRegKeysForIssues(issues, ctx);
  const serviceNames = getServiceNamesForFixKeys(issues, ctx);
  const backupRoot = params.backupRoot || PathManager.getConfig().registry || 'C:\\AhBiYout_Helper\\Backups\\Registry';

  let entry: RollbackSnapshotEntry = {
    id,
    createdAt: new Date().toISOString(),
    label,
    issueCount: issues.length,
    fixKeys,
    regBackups: [],
    serviceSnapshots: [],
    isPreviewSimulated: !isLiveWindowsRuntime()
  };

  if (ctx.isOfflineTarget || ctx.isWinPE) {
    // WinPE / Offline Hive backups operate on mounted hives; capture manifest metadata
    entry.regBackups = regKeys.map((k, idx) => ({
      regKey: k,
      filePath: `${backupRoot}\\${id}\\${String(idx).padStart(2, '0')}_offline_ref.reg`,
      exported: false
    }));
    entry.serviceSnapshots = serviceNames.map((svc) => ({
      serviceName: svc,
      startMode: 'Auto',
      status: 'Offline'
    }));
  } else if (!isLiveWindowsRuntime()) {
    entry.regBackups = regKeys.slice(0, 8).map((k, idx) => {
      const slug = k.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(-24) || `key_${idx}`;
      return {
        regKey: k,
        filePath: `${backupRoot}\\${id}\\${String(idx).padStart(2, '0')}_${slug}.reg`,
        exported: true
      };
    });
    entry.serviceSnapshots = serviceNames.slice(0, 8).map((svc) => ({
      serviceName: svc,
      startMode: svc === 'wuauserv' || svc === 'bits' ? 'Manual' : 'Auto',
      status: 'Running'
    }));
  } else if (regKeys.length > 0 || serviceNames.length > 0) {
    const psScript = buildPreBatchBackupScript(id, regKeys, serviceNames, backupRoot);
    const res = await systemApi.runPowerShell(psScript, 'AutoScan:PreBatchRollbackBackup');
    const parsed = extractJsonBlock(res.output || '');
    if (parsed) {
      const rawRegs = Array.isArray(parsed.regBackups) ? parsed.regBackups : [];
      const rawSvcs = Array.isArray(parsed.serviceSnapshots) ? parsed.serviceSnapshots : [];
      entry.regBackups = rawRegs.map((r: any) => ({
        regKey: String(r?.regKey || ''),
        filePath: String(r?.filePath || ''),
        exported: Boolean(r?.exported)
      }));
      entry.serviceSnapshots = rawSvcs.map((s: any) => ({
        serviceName: String(s?.serviceName || ''),
        startMode: String(s?.startMode || 'Manual'),
        status: String(s?.status || 'Stopped')
      }));
    } else {
      entry.backupError = res.error || 'Failed to capture live pre-batch backup snapshot.';
    }
  }

  const current = listRollbackSnapshots();
  saveRollbackSnapshots([entry, ...current]);
  return entry;
};

export const executeOneClickRollback = async (
  snapshotId: string,
  isKo = true
): Promise<RollbackExecutionResult> => {
  const snapshots = listRollbackSnapshots();
  const target = snapshots.find((s) => s.id === snapshotId);
  if (!target) {
    return {
      success: false,
      snapshotId,
      restoredRegCount: 0,
      restoredServiceCount: 0,
      message: isKo ? '선택한 롤백 스냅샷을 찾을 수 없습니다.' : 'Selected rollback snapshot not found.'
    };
  }

  const exportableRegs = target.regBackups.filter((r) => r.exported);
  const restorableServices = target.serviceSnapshots.filter((s) => s.status !== 'Offline');
  if (exportableRegs.length === 0 && restorableServices.length === 0) {
    const emptyMsg = isKo
      ? '복원할 수 있는 실제 .reg 백업 또는 라이브 서비스 스냅샷이 없습니다 (오프라인 메타데이터 전용 또는 백업 실패 스냅샷).'
      : 'No restorable .reg backups or live service snapshots found in this entry.';
    const updatedEmpty = snapshots.map((s) =>
      s.id === snapshotId
        ? { ...s, lastRollbackFailed: true, rollbackResultMessage: emptyMsg }
        : s
    );
    saveRollbackSnapshots(updatedEmpty);
    return {
      success: false,
      snapshotId,
      restoredRegCount: 0,
      restoredServiceCount: 0,
      message: emptyMsg
    };
  }

  let restoredRegCount = 0;
  let restoredServiceCount = 0;
  let success = true;
  let message = '';

  if (target.isPreviewSimulated || !isLiveWindowsRuntime()) {
    restoredRegCount = exportableRegs.length;
    restoredServiceCount = restorableServices.length;
    message = isKo
      ? `시뮬레이션 롤백 완료 (레지스트리 ${restoredRegCount}개 · 서비스 ${restoredServiceCount}개 원상 복구)`
      : `Simulated rollback completed (${restoredRegCount} registry key(s), ${restoredServiceCount} service(s) restored).`;
  } else {
    const script = buildRollbackRestoreScript(target);
    const res = await systemApi.runPowerShell(script, 'AutoScan:OneClickRollback');
    const parsed = extractJsonBlock(res.output || '');
    if (res.success && parsed) {
      restoredRegCount = Number(parsed.regRestored || 0);
      restoredServiceCount = Number(parsed.svcRestored || 0);
      success = parsed.success !== false;
      message = isKo
        ? `원클릭 롤백 완료: 레지스트리 ${restoredRegCount}개 · 서비스 상태 ${restoredServiceCount}개 복원됨`
        : `1-Click Rollback complete: ${restoredRegCount} registry key(s) & ${restoredServiceCount} service(s) restored.`;
    } else {
      success = false;
      message =
        res.error ||
        (isKo
          ? '롤백 스크립트 실행 중 오류가 발생했습니다. 관리자 권한 여부를 확인하세요.'
          : 'Failed to execute rollback script. Verify administrator privileges.');
    }
  }

  const updated = snapshots.map((s) =>
    s.id === snapshotId
      ? {
          ...s,
          ...(success ? { rolledBackAt: new Date().toISOString() } : {}),
          lastRollbackFailed: !success,
          rollbackResultMessage: message
        }
      : s
  );
  saveRollbackSnapshots(updated);

  return {
    success,
    snapshotId,
    restoredRegCount,
    restoredServiceCount,
    message
  };
};

export const launchWindowsSystemRestoreUi = async (): Promise<{ success: boolean; message: string }> => {
  if (!isLiveWindowsRuntime()) {
    return {
      success: true,
      message: 'Preview mode: rstrui.exe launch simulated.'
    };
  }
  const res = await systemApi.runPowerShell(
    `Start-Process "rstrui.exe" -ErrorAction SilentlyContinue; Write-Output "rstrui.exe launched."`,
    'AutoScan:LaunchSystemRestore'
  );
  return {
    success: Boolean(res.success),
    message: res.output || res.error || 'Launched rstrui.exe'
  };
};
