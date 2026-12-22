import './setupEnv';
import { resetTestEnvironment } from './setupEnv';

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { escapePsString, getPowerShellCommandForAction } from '@/services/powerShellCommands';
import {
  getEffectiveDomainEventCutoff,
  hydrateRemediationBaselineFromDisk,
  readRemediationBaseline,
  recordFixAppliedBaseline,
  recordPostRebootBaselineCutoff
} from '@/services/remediationBaselineService';
import {
  ALL_SCAN_DOMAIN_IDS,
  buildFullScanReport,
  estimateScanDurationRange,
  formatDiagnosticReportCsv,
  formatDiagnosticReportMarkdown,
  getDomainProbeSpecs,
  getProbeCountSummary,
  BSOD_STOP_CODE_CATALOG,
  PREVIEW_PROBE_SPECS,
  normalizeScanDomainList,
  runWindowsAutoScan,
  summarizeProbeFailures,
  type FullScanReport,
  type ScanIssue
} from '@/services/windowsAutoScanner';
import {
  buildRootCauseClusters,
  computeScanComparisonDiff,
  deleteCustomScanProfile,
  getScanProfiles,
  saveCustomScanProfile
} from '@/services/scanIntelligence';
import {
  gitHubUpdaterService,
  isTrustedGitHubUrl,
  selectPreferredAsset,
  type GitHubAsset
} from '@/services/gitHubUpdaterService';
import {
  OFFLINE_SUPPORTED_FIX_KEYS,
  FIX_COMMAND_CATALOG,
  buildRegistryBackupScript,
  extractRegistryKeysFromCommand,
  getContextualFixCommandSpec,
  isFixSupportedOffline
} from '@/services/fixCommandCatalog';
import {
  bootstrapSystemEnv,
  clearCachedBootstrapData,
  refreshDetectedWindowsDrives
} from '@/services/systemBootstrapper';
import {
  REBOOT_RESUME_STORAGE_KEY,
  createFallbackPostRebootResumeSession,
  getStartupPostRebootCandidate,
  normalizeRebootResumeSession,
  readLocalResumeSession
} from '@/services/rebootResumeService';
import { useAppStore } from '@/store/useAppStore';
import { useModalStore } from '@/store/useModalStore';
import { safeStorage } from '@/utils/safeStorage';
import {
  applyPolicyLocksToIssues,
  classifyPnpFaultDevices,
  clearPolicyLockOverrides,
  detectKnownThirdPartyAvFromList,
  detectKnownThirdPartyFwFromList,
  detectMdmOrEntraManagement,
  evaluateEnvironmentRelationships,
  evaluatePolicyEnvironment,
  evaluateSecurityEnvironment,
  filterVirtualVpnAdapterNames,
  listPolicyLockOverrides,
  recordPolicyLockOverride
} from '@/services/environmentContextService';
import {
  ROLLBACK_STORAGE_KEY,
  buildPreBatchBackupScript,
  buildRollbackRestoreScript,
  capturePreBatchRollbackSnapshot,
  clearRollbackSnapshots,
  collectRegKeysForIssues,
  deleteRollbackSnapshot,
  executeOneClickRollback,
  getServiceNamesForFixKeys,
  listRollbackSnapshots,
  sanitizeRegFilePath,
  sanitizeRegKeyPath,
  sanitizeServiceName
} from '@/services/rollbackService';
import {
  backupThirdPartyDriver,
  buildBackupDriverScript,
  buildDriverEnumScript,
  buildEfiBcdAuditScript,
  buildEfiBcdRebuildScript,
  buildRemoveDriverScript,
  buildRestoreDriverScript,
  clearDriverBackups,
  deleteDriverBackup,
  enumerateThirdPartyDrivers,
  extractBsodSuspectKeywords,
  listDriverBackups,
  matchSuspectDrivers,
  parseDismDriversOutput,
  parsePnpUtilDriversOutput,
  removeThirdPartyDriver,
  removeThirdPartyDriversBatch,
  resetPreviewDriverState,
  restoreDriverBackup,
  sanitizeBackupDirPath,
  sanitizeDriveLetter,
  sanitizeDriverInfName
} from '@/services/winpeBootRecoveryService';
import {
  DIAGNOSTIC_BUNDLE_SCHEMA,
  buildPortableReportBundle,
  parsePortableReportBundle,
  reportToBaselineEntry,
  sanitizeReportFileName
} from '@/services/reportBundleService';
import {
  HIVE_AUDIT_SCHEMA,
  clearHiveAuditHistory,
  computeHiveAuditDiff,
  deleteHiveAuditHistoryEntry,
  formatHiveAuditReportCsv,
  formatHiveAuditReportHtml,
  formatHiveAuditReportJson,
  formatHiveAuditReportMarkdown,
  hiveReportToHistoryEntry,
  listHiveAuditHistory,
  parseHiveAuditReportJson,
  recordHiveAuditHistory,
  type OfflineHiveAuditReport
} from '@/services/offlineHiveDiagnostics';
import {
  formatDiagnosticReportHtml,
  formatDiagnosticSummaryText
} from '@/services/diagnosticReportFormatter';
import {
  DELIVERY_CHECKLIST_PRESETS,
  applyBulkChecklistStatus,
  applyChecklistPreset,
  applyExcludedIdsToChecklist,
  applyScanReportToDeliveryDraft,
  buildPreviewStorageDevices,
  buildDeliveryPdfFilename,
  clearDeliveryHistory,
  computeDeliveryVerdict,
  createDefaultDeliveryChecklist,
  createDefaultDeliveryOrder,
  createDefaultShopProfile,
  deleteCustomChecklistPreset,
  deleteDeliveryRecord,
  deleteDeliveryTextTemplate,
  fillDefaultChecklistNotes,
  formatDeliveryCertificateHtml,
  formatDeliverySummaryText,
  formatStorageSummaryLine,
  getActiveChecklistItems,
  getChecklistItemNotePresets,
  listCustomChecklistPresets,
  listDeliveryHistory,
  listDeliveryTextTemplates,
  loadDefaultRemarks,
  loadExcludedChecklistItemIds,
  loadShopProfile,
  parseStorageDevicesPayload,
  restoreAllExcludedChecklistItems,
  saveCustomChecklistPreset,
  saveDefaultRemarks,
  saveDeliveryRecord,
  saveDeliveryTextTemplate,
  saveExcludedChecklistItemIds,
  saveShopProfile,
  toggleChecklistItemExcluded
} from '@/services/deliveryInspectionService';

const ROOT_DIR = process.cwd();

describe('TS-01: PowerShell Command Generator & Input Validation', () => {
  it('TS-01-1: escapePsString escapes backticks, quotes, and dollar signs', () => {
    const dirty = 'C:\\Path\\"$env:TEMP"`whoami';
    const escaped = escapePsString(dirty);
    assert.equal(escaped, 'C:\\Path\\`"`$env:TEMP`"``whoami');
    assert.equal(escapePsString(undefined), '');
    assert.equal(escapePsString(null), '');
  });

  it('TS-01-2: handles missing/null/primitive payloads without throwing', () => {
    const actions = [
      'theme-toggle',
      'create-godmode-fixed',
      'service-control',
      'defender-add-exclusion',
      'set-power-timeouts',
      'set-active-power-plan',
      'register-daily-shutdown',
      'update-os-install-date',
      'update-pause-toggle',
      'unknown-action'
    ];
    for (const act of actions) {
      assert.doesNotThrow(() => getPowerShellCommandForAction(act));
      assert.doesNotThrow(() => getPowerShellCommandForAction(act, null));
      assert.doesNotThrow(() => getPowerShellCommandForAction(act, 'invalid-string'));
    }
    assert.equal(getPowerShellCommandForAction(''), null);
  });

  it('TS-01-3: clamps integer bounds and rejects malformed GUID / schedule strings', () => {
    const powerLow = getPowerShellCommandForAction('set-power-timeouts', {
      monitorTimeout: -50,
      sleepTimeout: 1200000
    });
    assert.equal(
      powerLow,
      'powercfg -change -monitor-timeout-ac 0; powercfg -change -standby-timeout-ac 99999; Start-Sleep -Milliseconds 500'
    );

    const cpuClamped = getPowerShellCommandForAction('set-cpu-power-policy', {
      cpuMin: -10,
      cpuMax: 250
    });
    assert.ok(cpuClamped?.includes('PROCTHROTTLEMIN 0'));
    assert.ok(cpuClamped?.includes('PROCTHROTTLEMAX 100'));

    const timerClamped = getPowerShellCommandForAction('shutdown-timer-start', {
      seconds: 9999999999
    });
    assert.equal(timerClamped, 'shutdown -s -t 315360000');

    assert.equal(
      getPowerShellCommandForAction('set-active-power-plan', { guid: 'not-a-guid; calc.exe' }),
      null
    );
    const validGuidCmd = getPowerShellCommandForAction('set-active-power-plan', {
      guid: '381b4222-f694-41f0-9685-ff5bb260df2e'
    });
    assert.equal(validGuidCmd, 'powercfg -setactive 381b4222-f694-41f0-9685-ff5bb260df2e; Start-Sleep -Milliseconds 500');

    assert.equal(
      getPowerShellCommandForAction('register-daily-shutdown', { timeStr: '23:00"; calc' }),
      null
    );
    const validSched = getPowerShellCommandForAction('register-daily-shutdown', { timeStr: '23:30' });
    assert.ok(validSched?.includes('-At "23:30"'));
  });

  it('TS-01-4: validates date inputs in update-pause-toggle & update-os-install-date', () => {
    const fallbackPause = getPowerShellCommandForAction('update-pause-toggle', {
      shouldPause: true,
      targetDate: 'invalid-date"; rm -rf'
    });
    assert.ok(fallbackPause?.includes('$targetDate = "2099-12-31T00:00:00Z"'));

    const validPause = getPowerShellCommandForAction('update-pause-toggle', {
      shouldPause: true,
      targetDate: '2026-12-31T00:00:00Z'
    });
    assert.ok(validPause?.includes('$targetDate = "2026-12-31T00:00:00Z"'));

    const invalidInstallDt = getPowerShellCommandForAction('update-os-install-date', {
      isoDate: 'not-a-real-date'
    });
    assert.ok(invalidInstallDt && !invalidInstallDt.includes('not-a-real-date'));
    assert.match(invalidInstallDt, /\$isoDate = "\d{4}-\d{2}-\d{2}T/);
  });

  it('TS-01-5: safely escapes Defender exclusions and restricts service-control startType', () => {
    const defCmd = getPowerShellCommandForAction('defender-add-exclusion', {
      type: 'path',
      value: 'C:\\Test"$dir'
    });
    assert.equal(defCmd, 'Add-MpPreference -ExclusionPath "C:\\Test`"`$dir" -ErrorAction Stop');

    const svcSafe = getPowerShellCommandForAction('service-control', {
      name: 'wuauserv',
      action: 'set-starttype',
      startType: 'Automatic; calc.exe'
    });
    assert.equal(svcSafe, 'Set-Service -Name "wuauserv" -StartupType Automatic');
  });
});

describe('TS-02: Remediation Baseline Domain Isolation & Disk Hydration', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-02-1: post-reboot cutoff only applies to participating domains (no global contamination)', () => {
    const tReboot = '2026-12-17T01:10:00.000Z';
    recordPostRebootBaselineCutoff(['resetNetwork'], ['network_dns'], tReboot);

    const netCutoff = getEffectiveDomainEventCutoff('network_dns');
    assert.equal(netCutoff.runtimeEventCutoffIso, tReboot);
    assert.equal(netCutoff.bootPerfCutoffIso, tReboot);

    const unrelatedPerf = getEffectiveDomainEventCutoff('perf_power');
    assert.equal(unrelatedPerf.runtimeEventCutoffIso, null);
    assert.equal(unrelatedPerf.bootPerfCutoffIso, null);
    assert.equal(unrelatedPerf.bsodCutoffIso, null);
  });

  it('TS-02-2: bsod_driver retains earlier pre-reboot fix time to catch crashes occurring during reboot', () => {
    const tFix = '2026-12-17T01:00:00.000Z';
    const tResumed = '2026-12-17T01:05:00.000Z';
    recordFixAppliedBaseline('enableMinidump', ['bsod_driver'], tFix);
    recordPostRebootBaselineCutoff(['enableMinidump'], ['bsod_driver'], tResumed);

    const cutoff = getEffectiveDomainEventCutoff('bsod_driver');
    assert.equal(cutoff.bsodCutoffIso, tFix);
    assert.equal(cutoff.runtimeEventCutoffIso, tResumed);
  });

  it('TS-02-3: hydrateRemediationBaselineFromDisk merges fixCutoffs & domainCutoffs using maxIso', async () => {
    const tOlder = '2026-12-17T00:10:00.000Z';
    const tNewer = '2026-12-17T00:30:00.000Z';

    // Seed local with newer dism, older sfc
    recordFixAppliedBaseline('dism', ['integrity_disk'], tNewer);
    recordFixAppliedBaseline('sfc', ['integrity_disk'], tOlder);

    // Mock desktop bridge reading disk baseline with newer sfc, older dism
    (globalThis as any).window.electron = {
      runPowerShell: async () => ({
        success: true,
        output: JSON.stringify({
          version: 1,
          lastRemediationAt: tNewer,
          domainCutoffs: { integrity_disk: tOlder, network_dns: tNewer },
          fixCutoffs: { sfc: tNewer, dism: tOlder, flushDNS: tNewer },
          recentFixes: []
        })
      })
    };

    const hydrated = await hydrateRemediationBaselineFromDisk();
    assert.equal(hydrated.fixCutoffs.dism, tNewer);
    assert.equal(hydrated.fixCutoffs.sfc, tNewer);
    assert.equal(hydrated.fixCutoffs.flushDNS, tNewer);
    assert.equal(hydrated.domainCutoffs.integrity_disk, tNewer);
    assert.equal(hydrated.domainCutoffs.network_dns, tNewer);

    const stored = readRemediationBaseline();
    assert.equal(stored.fixCutoffs.sfc, tNewer);
  });
});

describe('TS-03: Windows Auto Scanner Probe Parity & Domain Normalization', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-03-1: probe counts strictly match 49 quick / 92 deep / 90 skipHeavy', () => {
    assert.deepEqual(getProbeCountSummary(false), { quick: 49, deep: 92 });
    assert.deepEqual(getProbeCountSummary(true), { quick: 49, deep: 90 });
  });

  it('TS-03-2: chk_livekernel_dumps & chk_ntfs_dirty_bit are deepOnly and live code uses dynamic sysDrv', () => {
    const bsodQuick = getDomainProbeSpecs('bsod_driver', 'quick');
    const bsodDeep = getDomainProbeSpecs('bsod_driver', 'deep');
    assert.equal(bsodQuick.some((p) => p.checkId === 'chk_livekernel_dumps'), false);
    assert.equal(bsodDeep.some((p) => p.checkId === 'chk_livekernel_dumps' && p.deepOnly), true);

    const diskQuick = getDomainProbeSpecs('integrity_disk', 'quick');
    const diskDeep = getDomainProbeSpecs('integrity_disk', 'deep');
    assert.equal(diskQuick.some((p) => p.checkId === 'chk_ntfs_dirty_bit'), false);
    assert.equal(diskDeep.some((p) => p.checkId === 'chk_ntfs_dirty_bit' && p.deepOnly), true);

    const scannerSource = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'),
      'utf8'
    );
    assert.equal(scannerSource.includes('C:\\\\hiberfil.sys'), false);
    assert.ok(scannerSource.includes('$sysDrv\\\\hiberfil.sys'));
  });

  it('TS-03-3: normalizeScanDomainList expands legacy domains cleanly without duplicates', () => {
    const expanded = normalizeScanDomainList([
      'service_net',
      'integrity_boot',
      'update_store',
      'non_existent'
    ]);
    assert.deepEqual(expanded, [
      'update_store',
      'network_dns',
      'peripherals_audio',
      'bsod_driver',
      'integrity_disk'
    ]);
  });

  it('TS-03-4: estimateScanDurationRange scales cleanly across modes', () => {
    assert.deepEqual(estimateScanDurationRange([], 'deep', true, false), {
      minSec: 0,
      maxSec: 0,
      probeCount: 0
    });
    const quickEst = estimateScanDurationRange(ALL_SCAN_DOMAIN_IDS, 'quick', true, false);
    const deepEst = estimateScanDurationRange(ALL_SCAN_DOMAIN_IDS, 'deep', true, false, false);
    const skipHeavyEst = estimateScanDurationRange(ALL_SCAN_DOMAIN_IDS, 'deep', true, false, true);

    assert.equal(quickEst.probeCount, 49);
    assert.equal(deepEst.probeCount, 92);
    assert.equal(skipHeavyEst.probeCount, 90);
    assert.ok(quickEst.maxSec <= deepEst.maxSec);
    assert.ok(skipHeavyEst.maxSec < deepEst.maxSec);
    assert.ok(deepEst.minSec <= deepEst.maxSec);
  });

  it('TS-03-5: preview auto scan completes 49/92 probes and suppresses resolved keys', async () => {
    const quickReport = await runWindowsAutoScan(ALL_SCAN_DOMAIN_IDS, undefined, undefined, new Set(), 'quick');
    assert.ok(quickReport);
    assert.equal(quickReport.totalChecks, 49);
    assert.equal(quickReport.domainSummaries.length, 8);

    const deepReport = await runWindowsAutoScan(
      ALL_SCAN_DOMAIN_IDS,
      undefined,
      undefined,
      new Set(['clearBitsQueue']),
      'deep'
    );
    assert.ok(deepReport);
    assert.equal(deepReport.totalChecks, 92);
    assert.equal(
      deepReport.issues.some((i) => i.recommendedFixKey === 'clearBitsQueue'),
      false
    );
  });
});

describe('TS-04: Scan Intelligence Clustering, Diff & Profiles', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  const makeIssue = (overrides: Partial<ScanIssue>): ScanIssue => ({
    id: 'test_id',
    domain: 'security_shell',
    severity: 'warning',
    titleKo: '테스트',
    titleEn: 'Test',
    evidenceKo: '증거',
    evidenceEn: 'Evidence',
    impactKo: '영향',
    impactEn: 'Impact',
    recommendedFixKey: 'fixDefender',
    needsReboot: false,
    safeToBatch: true,
    estimatedSec: 5,
    ...overrides
  });

  it('TS-04-1: prevents firewall/temp-profile issues from misclassifying into network_dns', () => {
    const issues: ScanIssue[] = [
      makeIssue({
        id: 'sec_firewall_profile_disabled',
        domain: 'security_shell',
        recommendedFixKey: 'fixFirewall'
      }),
      makeIssue({
        id: 'app_temp_profile',
        domain: 'apps_runtime',
        recommendedFixKey: 'sfc',
        needsReboot: true,
        safeToBatch: false
      }),
      makeIssue({
        id: 'chk_net_profile',
        domain: 'network_dns',
        recommendedFixKey: 'resetNetworkProfiles',
        needsReboot: true
      })
    ];

    const clusters = buildRootCauseClusters(issues, [], []);
    const netCluster = clusters.find((c) => c.categoryKey === 'network_dns');
    const secCluster = clusters.find((c) => c.categoryKey === 'security_policy');

    assert.deepEqual(netCluster?.issueIds, ['chk_net_profile']);
    assert.deepEqual(secCluster?.issueIds, ['sec_firewall_profile_disabled']);
  });

  it('TS-04-2: orders remediation steps into Stages 1 (<=6s safe), 2 (>6s safe), and 3 (reboot/manual)', () => {
    const issues: ScanIssue[] = [
      makeIssue({ id: 'a3', domain: 'integrity_disk', recommendedFixKey: 'dism', needsReboot: true, safeToBatch: false, estimatedSec: 30 }),
      makeIssue({ id: 'a2', domain: 'bsod_driver', recommendedFixKey: 'appRepair', needsReboot: false, safeToBatch: true, estimatedSec: 12 }),
      makeIssue({ id: 'a1', domain: 'bsod_driver', recommendedFixKey: 'clearCrashDumps', needsReboot: false, safeToBatch: true, estimatedSec: 3 })
    ];

    const clusters = buildRootCauseClusters(issues, [], []);
    const osCluster = clusters.find((c) => c.categoryKey === 'os_driver_crash');
    assert.ok(osCluster);
    assert.deepEqual(
      osCluster.orderedFixSteps.map((s) => ({ key: s.fixKey, stage: s.stage })),
      [
        { key: 'clearCrashDumps', stage: 1 },
        { key: 'appRepair', stage: 2 },
        { key: 'dism', stage: 3 }
      ]
    );
  });

  it('TS-04-3: computes accurate resolved/new/recurring diff across overlapping domains', () => {
    const report: FullScanReport = {
      id: 'scan-new',
      timestamp: '12:00:00',
      scanDepth: 'deep',
      isLiveRuntime: false,
      selectedDomains: ['network_dns', 'update_store'],
      telemetry: {
        osCaption: 'Windows 11',
        osBuild: '22631',
        uptimeHours: 1,
        ramTotalGb: 16,
        ramUsedPercent: 40,
        cFreeGb: 100,
        cTotalGb: 256,
        cFreePercent: 39
      },
      overallHealthScore: 85,
      totalChecks: 20,
      totalHealthy: 18,
      issues: [
        makeIssue({ id: 'net_dns_fail', domain: 'network_dns', recommendedFixKey: 'flushDNS' }),
        makeIssue({ id: 'wu_new', domain: 'update_store', recommendedFixKey: 'clearWUCache' })
      ],
      bsodEvents: [],
      diagnosticEvents: [],
      rootCauseClusters: [],
      domainSummaries: [],
      durationMs: 1000
    };

    const diff = computeScanComparisonDiff(report, {
      id: 'scan-old',
      timestamp: '11:00:00',
      scanDepth: 'deep',
      overallHealthScore: 70,
      totalChecks: 20,
      issueCount: 3,
      criticalCount: 1,
      durationMs: 1200,
      selectedDomains: ['network_dns', 'update_store'],
      issueSummaries: [
        { id: 'net_dns_fail', domain: 'network_dns', severity: 'warning', titleKo: 'A', titleEn: 'A', recommendedFixKey: 'flushDNS' },
        { id: 'wu_resolved', domain: 'update_store', severity: 'critical', titleKo: 'B', titleEn: 'B', recommendedFixKey: 'fixWindowsUpdate' }
      ]
    });

    assert.ok(diff);
    assert.equal(diff.scoreDelta, 15);
    assert.deepEqual(diff.resolvedIssues.map((i) => i.id), ['wu_resolved']);
    assert.deepEqual(diff.recurringIssueIds, ['net_dns_fail']);
    assert.deepEqual(diff.newIssueIds, ['wu_new']);
  });

  it('TS-04-4: saves and deletes custom scan profiles while protecting presets', () => {
    const emptySave = saveCustomScanProfile('   ', 'quick', ['network_dns']);
    assert.equal(emptySave.created, null);

    const saved = saveCustomScanProfile('내 네트워크 점검', 'quick', ['network_dns']);
    assert.ok(saved.created);
    assert.ok(getScanProfiles().some((p) => p.id === saved.created!.id));

    const afterDelete = deleteCustomScanProfile(saved.created!.id);
    assert.equal(afterDelete.some((p) => p.id === saved.created!.id), false);
    assert.ok(afterDelete.some((p) => p.isPreset));
  });
});

describe('TS-05: GitHub Releases Auto-Updater Validation', () => {
  it('TS-05-1: enforces HTTPS and GitHub repo/CDN host allowlist', () => {
    assert.equal(
      isTrustedGitHubUrl('https://github.com/AhBiYout-all/AhBi_BaroFix/releases/tag/v0.12.4'),
      true
    );
    assert.equal(
      isTrustedGitHubUrl('https://release-assets.githubusercontent.com/some-asset.exe'),
      true
    );
    assert.equal(isTrustedGitHubUrl('http://github.com/AhBiYout-all/AhBi_BaroFix'), false);
    assert.equal(isTrustedGitHubUrl('https://github.com/attacker/malware/releases'), false);
    assert.equal(isTrustedGitHubUrl('https://evil.com/AhBi_BaroFix.exe'), false);
    assert.equal(isTrustedGitHubUrl('https://github.com/AhBiYout-all\n/AhBi_BaroFix'), false);
    assert.equal(isTrustedGitHubUrl('https://github.com/AhBiYout-all/AhBi _BaroFix'), false);
  });

  it('TS-05-2: selects right Electron/Tauri Setup/Portable .exe and drops untrusted URLs', () => {
    const base = 'https://github.com/AhBiYout-all/AhBi_BaroFix/releases/download/v0.12.4';
    const assets: GitHubAsset[] = [
      { name: 'AhBi_BaroFix-Setup-v0.12.4.exe', browser_download_url: `${base}/AhBi_BaroFix-Setup-v0.12.4.exe`, size: 1, content_type: 'app' },
      { name: 'AhBi_BaroFix-Portable-v0.12.4.exe', browser_download_url: `${base}/AhBi_BaroFix-Portable-v0.12.4.exe`, size: 1, content_type: 'app' },
      { name: 'AhBi_BaroFix-Tauri-Setup-v0.12.4.exe', browser_download_url: `${base}/AhBi_BaroFix-Tauri-Setup-v0.12.4.exe`, size: 1, content_type: 'app' },
      { name: 'AhBi_BaroFix-Tauri-Portable-v0.12.4.exe', browser_download_url: `${base}/AhBi_BaroFix-Tauri-Portable-v0.12.4.exe`, size: 1, content_type: 'app' },
      { name: 'Hijacked-Portable.exe', browser_download_url: 'https://evil.example/a.exe', size: 1, content_type: 'app' },
      { name: 'notes.txt', browser_download_url: `${base}/notes.txt`, size: 1, content_type: 'text/plain' }
    ];

    assert.equal(selectPreferredAsset(assets, { isTauri: false, isPortable: false })?.name, 'AhBi_BaroFix-Setup-v0.12.4.exe');
    assert.equal(selectPreferredAsset(assets, { isTauri: false, isPortable: true })?.name, 'AhBi_BaroFix-Portable-v0.12.4.exe');
    assert.equal(selectPreferredAsset(assets, { isTauri: true, isPortable: false })?.name, 'AhBi_BaroFix-Tauri-Setup-v0.12.4.exe');
    assert.equal(selectPreferredAsset(assets, { isTauri: true, isPortable: true })?.name, 'AhBi_BaroFix-Tauri-Portable-v0.12.4.exe');
  });

  it('TS-05-3: compares SemVer 2.0.0 core and pre-release versions accurately', () => {
    assert.equal(gitHubUpdaterService.compareVersions('v0.12.4', '0.12.3'), 1);
    assert.equal(gitHubUpdaterService.compareVersions('v1.0.0', '1.0.0-rc.2'), 1);
    assert.equal(gitHubUpdaterService.compareVersions('1.0.0-rc.2', '1.0.0-rc.1'), 1);
    assert.equal(gitHubUpdaterService.compareVersions('1.0.0-alpha', '1.0.0-1'), 1);
    assert.equal(gitHubUpdaterService.compareVersions('0.12.4+build123', 'v0.12.4'), 0);
    assert.equal(gitHubUpdaterService.isNewerVersion('0.12.4', '0.12.3'), true);
    assert.equal(gitHubUpdaterService.isNewerVersion('0.12.3', '0.12.3'), false);
  });
});

describe('TS-06: Fix Command Catalog & Offline 27 Parity', () => {
  it('TS-06-1: OFFLINE_SUPPORTED_FIX_KEYS has 27 valid keys adapted for targetDrive', () => {
    assert.equal(OFFLINE_SUPPORTED_FIX_KEYS.size, 27);
    for (const key of OFFLINE_SUPPORTED_FIX_KEYS) {
      assert.ok(FIX_COMMAND_CATALOG[key], `Missing catalog entry for offline key ${key}`);
      assert.equal(isFixSupportedOffline(key), true);

      const offlineSpec = getContextualFixCommandSpec(key, {
        isOfflineTarget: true,
        targetDrive: 'd:'
      });
      assert.ok(offlineSpec);
      assert.equal(offlineSpec.offlineSupported, true);
      assert.equal(offlineSpec.isOfflineAdapted, true);
      assert.equal(offlineSpec.targetDrive, 'D:');
      assert.ok(offlineSpec.cmd.trim().length > 10);
    }
  });

  it('TS-06-2: non-offline fix keys flag offlineSupported=false in offline mode', () => {
    const netOffline = getContextualFixCommandSpec('netReset', {
      isOfflineTarget: true,
      targetDrive: 'D:'
    });
    assert.ok(netOffline);
    assert.equal(netOffline.offlineSupported, false);
    assert.equal(netOffline.isOfflineAdapted, false);
  });

  it('TS-06-3: extractRegistryKeysFromCommand skips interpolated vars and escapes backup single quotes', () => {
    const sample = `
      Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate" -Name "A" -Value 1
      Remove-Item -Path "HKLM:\\$mKey\\DynamicPath" -Force
    `;
    const keys = extractRegistryKeysFromCommand(sample);
    assert.deepEqual(keys, ['HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate']);

    const script = buildRegistryBackupScript(keys, "C:\\AhBi's\\Backups");
    assert.ok(script.includes("$backupRoot = 'C:\\AhBi''s\\Backups'"));
    assert.ok(script.includes("reg export 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate'"));
  });
});

describe('TS-07: System Bootstrapper CMD Fallback Parsing', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-07-1: parses WinPE IS_PE=YES and EditionID REG_SZ from CMD fallback without regex loss', async () => {
    (globalThis as any).window.electron = {
      runPowerShell: async () => ({ success: false, output: '' }),
      runCmd: async () => ({
        success: true,
        output: [
          'IS_PE=YES',
          'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion',
          '    EditionID    REG_SZ    Enterprise',
          'USER=SYSTEM',
          'IS_ADMIN=NO'
        ].join('\r\n')
      }),
      checkIsAdmin: async () => false
    };

    const bootstrapped = await bootstrapSystemEnv();
    assert.equal(bootstrapped.isWinPE, true);
    assert.equal(bootstrapped.bootDrive, 'X:');
    assert.equal(bootstrapped.editionId, 'Enterprise');
    assert.equal(bootstrapped.user, 'SYSTEM');
    assert.equal(bootstrapped.isAdmin, true);
    assert.equal(bootstrapped.basePath, 'C:\\AhBiYout_Data');
  });
});

describe('TS-08: Audited Security & Path Handling Regressions', () => {
  it('TS-08-1: main.js enforces save-file basename sanitization and zero unguarded payload.* access', () => {
    const mainJs = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainJs.includes('path.basename(String(filename ||'));
    assert.ok(mainJs.includes("cleanName === '..'"));
    const matches = mainJs.match(/(^|[^a-zA-Z0-9_])payload\./g);
    assert.equal(matches, null);
  });

  it('TS-08-2: src-tauri/src/lib.rs cleans verbatim exe paths and sanitizes save_file filename', () => {
    const libRs = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'src', 'lib.rs'), 'utf8');
    assert.ok(libRs.includes('clean_win_path(&p)'));
    assert.ok(libRs.includes('.file_name()'));
    assert.ok(libRs.includes('C:\\\\AhBiYout_Data'));
  });

  it('TS-08-3: winpeDialog.ts uses autofocus attribute and escapes file filter name/extensions', () => {
    const winpeDialog = fs.readFileSync(path.join(ROOT_DIR, 'src', 'lib', 'winpeDialog.ts'), 'utf8');
    assert.ok(winpeDialog.includes("autofocus'"));
    assert.ok(winpeDialog.includes('escapeHtml(options.filters[0].name)'));
    assert.ok(winpeDialog.includes('escapeHtml(ext)'));
  });
});

describe('TS-09: WinPE CMD Fallback, Probe-Failure Guard & Multi-Drive Discovery', () => {
  beforeEach(() => {
    resetTestEnvironment();
    useAppStore.setState({
      isWinPE: false,
      hasPowerShell: true,
      bootDrive: 'C:',
      targetDrive: 'C:',
      isBootstrapReady: true,
      isAdmin: true,
      detectedDrives: []
    });
  });

  it('TS-09-1: runs WinPE CMD offline scan without invoking PowerShell when hasPowerShell=false and detects pending/BSOD issues', async () => {
    let psCalls = 0;
    let cmdCalls = 0;
    useAppStore.setState({
      isWinPE: true,
      hasPowerShell: false,
      bootDrive: 'X:',
      targetDrive: 'D:',
      isBootstrapReady: true,
      isAdmin: true
    });

    (globalThis as any).window.electron = {
      runPowerShell: async () => {
        psCalls++;
        return { success: false, output: '', error: 'PowerShell should not be invoked' };
      },
      runCmd: async (cmd: string) => {
        cmdCalls++;
        if (cmd.includes('==SW_REG==')) {
          return {
            success: true,
            output: [
              '==SW_REG==',
              '    ProductName    REG_SZ    Windows 10 Pro',
              '    DisplayVersion    REG_SZ    24H2',
              '    CurrentBuild    REG_SZ    26100',
              '    UBR    REG_DWORD    0x000006d8',
              '==DISKFREE==',
              'Total free bytes        : 64424509440',
              'Total bytes             : 256000000000',
              '==PENDING==',
              'YES',
              '==MEM=='
            ].join('\r\n')
          };
        }
        if (cmd.includes('==WUDIR==')) {
          return {
            success: true,
            output: [
              '==WIN_EXISTS==',
              'YES',
              '==PENDING==',
              'YES',
              '==CATROOT==',
              'YES',
              '==WUDIR==',
              '    12 File(s)   104857600 bytes',
              '==SYS_HIVE==',
              'LOADED=1',
              '    Current    REG_DWORD    0x1',
              'HKEY_LOCAL_MACHINE\\x\\ControlSet001\\Services\\wuauserv',
              '    Start    REG_DWORD    0x4',
              '==SW_HIVE==',
              'LOADED=1'
            ].join('\r\n')
          };
        }
        if (cmd.includes('==WEVT_BSOD==')) {
          return {
            success: true,
            output: [
              '==WIN_EXISTS==',
              'YES',
              '==MINIDUMP_DIR==',
              '    1 File(s)   1048576 bytes',
              '==MEMDMP==',
              '==SYS_HIVE==',
              'LOADED=1',
              '    Current    REG_DWORD    0x1',
              '    CrashDumpEnabled    REG_DWORD    0x0',
              '==WEVT_BSOD==',
              'Event[0]:',
              '  The computer has rebooted from a bugcheck. The bugcheck was: 0x0000007b (0xffff, 0x0, 0x0, 0x0).'
            ].join('\r\n')
          };
        }
        return {
          success: true,
          output: ['==WIN_EXISTS==', 'YES', '==DISKFREE==', 'Total free bytes : 64424509440', '==SYS_HIVE==', 'LOADED=1', '==SW_HIVE==', 'LOADED=1'].join('\r\n')
        };
      },
      checkIsAdmin: async () => true
    };

    const report = await runWindowsAutoScan(['update_store', 'bsod_driver', 'integrity_disk'], undefined, undefined, undefined, 'quick', undefined, 'D:');
    assert.ok(report);
    assert.equal(psCalls, 0);
    assert.ok(cmdCalls >= 4);
    assert.equal(report.isWinPE, true);
    assert.equal(report.targetDrive, 'D:');
    assert.ok(report.totalChecks >= 9);
    assert.ok(report.issues.some((i) => i.id === 'svc_wu_pending_winpe'));
    assert.ok(report.issues.some((i) => i.id === 'svc_wu_disabled_offline'));
    assert.ok(report.issues.some((i) => i.id === 'bsod_code_0x0000007b'));
    assert.equal(summarizeProbeFailures(report).allProbesFailed, false);
  });

  it('TS-09-2: seamlessly falls back from failed WinPE PowerShell probe to CMD scanner instead of returning 0-issue success', async () => {
    useAppStore.setState({
      isWinPE: true,
      hasPowerShell: true,
      bootDrive: 'X:',
      targetDrive: 'D:',
      isBootstrapReady: true,
      isAdmin: true
    });

    (globalThis as any).window.electron = {
      runPowerShell: async () => ({ success: false, output: '', error: 'ENOENT spawn powershell.exe' }),
      runCmd: async (cmd: string) => {
        if (cmd.includes('==SW_REG==')) {
          return {
            success: true,
            output: '==SW_REG==\r\nProductName REG_SZ Windows 10 Pro\r\nCurrentBuild REG_SZ 22631\r\n==DISKFREE==\r\nTotal free bytes : 53687091200\r\n==PENDING==\r\nNO'
          };
        }
        return {
          success: true,
          output: '==WIN_EXISTS==\r\nYES\r\n==PENDING==\r\nNO\r\n==CATROOT==\r\nYES\r\n==SYS_HIVE==\r\nLOADED=1\r\n==SW_HIVE==\r\nLOADED=1'
        };
      },
      checkIsAdmin: async () => true
    };

    const report = await runWindowsAutoScan(['update_store', 'security_shell'], undefined, undefined, undefined, 'quick', undefined, 'D:');
    assert.ok(report);
    assert.ok(report.totalChecks >= 4);
    assert.ok(report.telemetry.osCaption.includes('Windows 11 Pro'));
    const probeSummary = summarizeProbeFailures(report);
    assert.equal(probeSummary.allProbesFailed, false);
    assert.equal(probeSummary.anyProbeFailed, false);
  });

  it('TS-09-3: flags wrong WinPE target drive missing \\Windows\\System32 and triggers allProbesFailed', async () => {
    useAppStore.setState({
      isWinPE: true,
      hasPowerShell: false,
      bootDrive: 'X:',
      targetDrive: 'C:',
      isBootstrapReady: true,
      isAdmin: true
    });

    (globalThis as any).window.electron = {
      runPowerShell: async () => ({ success: false, output: '' }),
      runCmd: async (cmd: string) => {
        if (cmd.includes('==SW_REG==')) {
          return { success: true, output: '==SW_REG==\r\n==DISKFREE==\r\n==PENDING==\r\nNO' };
        }
        return { success: true, output: '==WIN_EXISTS==\r\nNO' };
      },
      checkIsAdmin: async () => true
    };

    const report = await runWindowsAutoScan(['update_store', 'integrity_disk'], undefined, undefined, undefined, 'quick', undefined, 'C:');
    assert.ok(report);
    assert.ok(report.issues.some((i) => i.id.startsWith('winpe_no_os_on_drive_')));
    assert.ok(report.domainSummaries.every((d) => d.checks.some((c) => c.id === 'chk_winpe_target_missing')));
    const probeSummary = summarizeProbeFailures(report);
    assert.equal(probeSummary.allProbesFailed, true);
  });

  it('TS-09-4: summarizeProbeFailures flags total PS+CMD failure so UI never displays false normal completion', async () => {
    useAppStore.setState({
      isWinPE: true,
      hasPowerShell: true,
      bootDrive: 'X:',
      targetDrive: 'D:',
      isBootstrapReady: true,
      isAdmin: true
    });

    (globalThis as any).window.electron = {
      runPowerShell: async () => ({ success: false, output: '', error: 'PS blocked in WinPE' }),
      runCmd: async () => ({ success: false, output: '', error: 'CMD temp dir unavailable' }),
      checkIsAdmin: async () => true
    };

    const report = await runWindowsAutoScan(['update_store', 'network_dns'], undefined, undefined, undefined, 'quick', undefined, 'D:');
    assert.ok(report);
    const probeSummary = summarizeProbeFailures(report);
    assert.equal(probeSummary.allProbesFailed, true);
    assert.equal(probeSummary.anyProbeFailed, true);
    assert.equal(probeSummary.failedDomainCount, 2);
    assert.ok(probeSummary.firstErrorKo.includes('PS blocked in WinPE'));
  });

  it('TS-09-5: refreshDetectedWindowsDrives discovers offline Windows partition via CMD fallback when PowerShell fails', async () => {
    useAppStore.setState({ isWinPE: true, hasPowerShell: false, bootDrive: 'X:' });
    (globalThis as any).window.electron = {
      runPowerShell: async () => ({ success: false, output: '' }),
      runCmd: async (cmd: string) => {
        if (cmd.includes('WINDRV=')) {
          return { success: true, output: 'WINDRV=D|1\r\n' };
        }
        if (cmd.includes('reg load')) {
          return {
            success: true,
            output: [
              '    ProductName    REG_SZ    Windows 10 Enterprise',
              '    DisplayVersion    REG_SZ    24H2',
              '    CurrentBuild    REG_SZ    26100'
            ].join('\r\n')
          };
        }
        return { success: true, output: '' };
      },
      checkIsAdmin: async () => true
    };

    const drives = await refreshDetectedWindowsDrives();
    assert.equal(drives.length, 1);
    assert.equal(drives[0].drive, 'D');
    assert.equal(drives[0].hiveReady, true);
    assert.equal(drives[0].name, 'Windows 11 Enterprise');
    assert.equal(drives[0].version, '24H2');
  });

  it('TS-09-6: WinPE runtime bridges verify writable temp probing (main.js) and native Tauri run_cmd execution', () => {
    const mainJs = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    const libRs = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'src', 'lib.rs'), 'utf8');
    const sysApi = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');

    assert.ok(mainJs.includes('isWritableDir'));
    assert.ok(mainJs.includes('X:\\\\Windows\\\\Temp'));
    assert.ok(libRs.includes('async fn run_cmd'));
    assert.ok(libRs.includes('run_cmd,'));
    assert.ok(sysApi.includes("('run_cmd', { command: normalizedCmd })"));
  });

  it('TS-09-7: statically bundles RebootGuidanceModal in ModalRenderer and normalizes partial resume sessions', () => {
    const renderer = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'modals', 'ModalRenderer.tsx'), 'utf8');
    assert.ok(renderer.includes("import RebootGuidanceModal from './shell/RebootGuidanceModal'"));
    assert.equal(renderer.includes('React.lazy'), false);

    window.localStorage.setItem(
      REBOOT_RESUME_STORAGE_KEY,
      JSON.stringify({ sessionId: 'legacy_partial_1', targetDrive: 'd:' })
    );
    const parsed = readLocalResumeSession();
    assert.ok(parsed);
    assert.equal(parsed.targetDrive, 'D');
    assert.deepEqual(parsed.completedFixes, []);
    assert.deepEqual(parsed.remainingIssues, []);
    assert.equal(parsed.selectedDomains.length, ALL_SCAN_DOMAIN_IDS.length);

    const normalized = normalizeRebootResumeSession(undefined, 'e:');
    assert.equal(normalized.targetDrive, 'E');
    assert.equal(normalized.autoRebootDelaySec, 15);
  });
});

describe('TS-10: Post-Reboot Error Collection Startup Popup & Telemetry State', () => {
  beforeEach(() => {
    resetTestEnvironment();
    useAppStore.getState().setPostRebootCollection(null);
    useModalStore.getState().closeModal();
  });

  it('TS-10-1: synchronously detects startup post-reboot triggers (?resumeReboot=1, Tauri flag, rebooting session) and builds fallback session', () => {
    assert.equal(getStartupPostRebootCandidate().shouldShowPopupOnBoot, false);

    (globalThis as any).window.location.search = '?resumeReboot=1';
    const urlCand = getStartupPostRebootCandidate();
    assert.equal(urlCand.shouldShowPopupOnBoot, true);
    assert.equal(urlCand.launchedWithResumeArg, true);
    assert.equal(urlCand.localSession, null);

    resetTestEnvironment();
    (globalThis as any).window.__TAURI_RESUME_REBOOT__ = true;
    const tauriCand = getStartupPostRebootCandidate();
    assert.equal(tauriCand.shouldShowPopupOnBoot, true);
    assert.equal(tauriCand.launchedWithResumeArg, true);

    resetTestEnvironment();
    window.localStorage.setItem(
      REBOOT_RESUME_STORAGE_KEY,
      JSON.stringify({
        sessionId: 'boot_sess_1',
        status: 'rebooting',
        sourceTab: 'extra',
        targetDrive: 'd:',
        queuedFixes: ['dism', 'sfc'],
        beforeScore: 72
      })
    );
    const localCand = getStartupPostRebootCandidate();
    assert.equal(localCand.shouldShowPopupOnBoot, true);
    assert.equal(localCand.launchedWithResumeArg, false);
    assert.equal(localCand.localSession?.sessionId, 'boot_sess_1');
    assert.equal(localCand.localSession?.featureTab, 'auto_scan');

    const fallback = createFallbackPostRebootResumeSession('d:');
    assert.equal(fallback.status, 'resumed');
    assert.equal(fallback.shouldVerifyRescan, true);
    assert.equal(fallback.targetDrive, 'D');
    assert.equal(fallback.selectedDomains.length, ALL_SCAN_DOMAIN_IDS.length);
  });

  it('TS-10-2: statically bundles PostRebootCollectionModal and transitions postRebootCollection telemetry lifecycle cleanly', () => {
    const renderer = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'modals', 'ModalRenderer.tsx'), 'utf8');
    assert.ok(renderer.includes("import PostRebootCollectionModal from './shell/PostRebootCollectionModal'"));
    assert.ok(renderer.includes("activeModal === 'POST_REBOOT_COLLECTION'"));
    assert.equal(renderer.includes('React.lazy'), false);

    useModalStore.getState().openModal('POST_REBOOT_COLLECTION');
    assert.equal(useModalStore.getState().activeModal, 'POST_REBOOT_COLLECTION');

    useAppStore.getState().setPostRebootCollection({
      active: true,
      sessionId: 'rb_test_1',
      stage: 'initializing',
      targetDrive: 'C:',
      startedAt: '2026-12-17T03:00:00.000Z',
      appliedBeforeRebootCount: 2,
      queuedFixTotal: 1,
      queuedFixIndex: 0,
      resumedAppliedCount: 0,
      resumedFailedCount: 0,
      selectedDomains: [...ALL_SCAN_DOMAIN_IDS],
      scanPercent: 0,
      completedDomains: 0,
      totalDomains: ALL_SCAN_DOMAIN_IDS.length,
      activeDomainTitles: [],
      collectedIssueCount: 0,
      domainStatuses: {
        update_store: 'pending',
        network_dns: 'pending',
        bsod_driver: 'pending',
        apps_runtime: 'pending',
        integrity_disk: 'pending',
        perf_power: 'pending',
        peripherals_audio: 'pending',
        security_shell: 'pending'
      },
      beforeCount: 5,
      beforeScore: 68
    });

    useAppStore.getState().patchPostRebootCollection({
      stage: 'stabilizing',
      stabilizeTotalSec: 12,
      stabilizeRemainingSec: 8,
      uptimeSec: 14,
      trustedInstallerRunning: true
    });
    assert.equal(useAppStore.getState().postRebootCollection?.stage, 'stabilizing');
    assert.equal(useAppStore.getState().postRebootCollection?.stabilizeRemainingSec, 8);

    useAppStore.getState().patchPostRebootCollection({
      stage: 'collecting',
      scanPercent: 68,
      completedDomains: 5,
      activeDomainTitles: ['네트워크 · DNS'],
      collectedIssueCount: 3,
      domainStatuses: {
        ...useAppStore.getState().postRebootCollection!.domainStatuses,
        update_store: 'done',
        network_dns: 'running'
      }
    });
    assert.equal(useAppStore.getState().postRebootCollection?.collectedIssueCount, 3);
    assert.equal(useAppStore.getState().postRebootCollection?.domainStatuses.update_store, 'done');

    useAppStore.getState().patchPostRebootCollection({
      active: false,
      stage: 'completed',
      scanPercent: 100,
      completedDomains: 8,
      afterCount: 1,
      resolvedCount: 4,
      historicalExcludedCount: 6,
      afterScore: 95
    });
    const completed = useAppStore.getState().postRebootCollection;
    assert.equal(completed?.active, false);
    assert.equal(completed?.stage, 'completed');
    assert.equal(completed?.resolvedCount, 4);
    assert.equal(completed?.afterScore, 95);
  });
});

describe('TS-11: Advanced Post-Reboot Collection & Background Resilience', () => {
  beforeEach(() => {
    resetTestEnvironment();
    useAppStore.getState().setPostRebootCollection(null);
    useModalStore.getState().closeModal();
  });

  it('TS-11-1: PostRebootCollectionModal source contains background hiding and continue in background copy', () => {
    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'shell', 'PostRebootCollectionModal.tsx'),
      'utf8'
    );
    assert.ok(modalCode.includes('창 숨기기'));
    assert.ok(modalCode.includes('백그라운드 계속'));
    assert.ok(modalCode.includes('Hide (Continue in Background)'));
  });

  it('TS-11-2: app store handles post-reboot collection error stage and errorMessage cleanly', () => {
    useAppStore.getState().setPostRebootCollection({
      active: true,
      sessionId: 'rb_err_1',
      stage: 'collecting',
      targetDrive: 'C:',
      startedAt: '2026-12-17T03:00:00.000Z',
      appliedBeforeRebootCount: 1,
      queuedFixTotal: 1,
      queuedFixIndex: 1,
      resumedAppliedCount: 0,
      resumedFailedCount: 1,
      selectedDomains: [...ALL_SCAN_DOMAIN_IDS],
      scanPercent: 45,
      completedDomains: 3,
      totalDomains: ALL_SCAN_DOMAIN_IDS.length,
      activeDomainTitles: ['업데이트'],
      collectedIssueCount: 2,
      domainStatuses: {},
      beforeCount: 3,
      beforeScore: 70
    });

    useAppStore.getState().patchPostRebootCollection({
      stage: 'error',
      errorMessage: 'PowerShell execution failed in WinPE'
    });

    const current = useAppStore.getState().postRebootCollection;
    assert.equal(current?.stage, 'error');
    assert.equal(current?.errorMessage, 'PowerShell execution failed in WinPE');
  });
});

describe('TS-12: Environment-Aware Diagnostics (Third-Party AV/FW & Transient USB PnP)', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-12-1: detects third-party AV/FW (AhnLab V3, ALYac, Kaspersky, Bitdefender, etc.) and excludes Windows built-ins', () => {
    const avs = detectKnownThirdPartyAvFromList(
      ['Windows Defender', 'AhnLab V3 Lite', '알약(ALYac)'],
      ['avpsvc', 'WSearch']
    );
    assert.deepEqual(avs, ['AhnLab V3', 'ALYac (알약)', 'Kaspersky']);

    const fws = detectKnownThirdPartyFwFromList(
      ['Windows Firewall', 'Bitdefender Firewall'],
      ['glasswire'],
      ['Kaspersky']
    );
    assert.ok(fws.includes('Bitdefender'));
    assert.ok(fws.includes('glasswire'));
    assert.ok(fws.includes('Kaspersky'));

    const vpns = filterVirtualVpnAdapterNames([
      'Realtek Gaming 2.5GbE Family Controller',
      'WireGuard Tunnel',
      'Tailscale Tunnel',
      'vEthernet (Default Switch)'
    ]);
    assert.deepEqual(vpns, ['WireGuard Tunnel', 'Tailscale Tunnel', 'vEthernet (Default Switch)']);
  });

  it('TS-12-2: suppresses Defender/Firewall false positives when third-party security suite is active', () => {
    const evalActive = evaluateSecurityEnvironment({
      winDefendStatus: 'Stopped',
      defRealtimeOk: false,
      sigAgeDays: 45,
      firewallStatus: 'Stopped',
      disabledFwProfiles: ['Private', 'Public'],
      thirdPartyAvNames: ['AhnLab V3'],
      thirdPartyFwNames: ['AhnLab V3 Firewall']
    });
    assert.equal(evalActive.defenderStopSuppressed, true);
    assert.equal(evalActive.defenderStaleSuppressed, true);
    assert.equal(evalActive.firewallStopSuppressed, true);
    assert.equal(evalActive.firewallProfileSuppressed, true);
    assert.equal(evalActive.notes.length, 2);

    const evalNone = evaluateSecurityEnvironment({
      winDefendStatus: 'Stopped',
      defRealtimeOk: false,
      firewallStatus: 'Stopped',
      disabledFwProfiles: ['Public'],
      thirdPartyAvNames: [],
      thirdPartyFwNames: []
    });
    assert.equal(evalNone.defenderStopSuppressed, false);
    assert.equal(evalNone.firewallStopSuppressed, false);
    assert.equal(evalNone.notes.length, 0);
  });

  it('TS-12-3: classifies disconnected USB (Code 45), disabled devices (Code 22), and virtual adapters separately from persistent hardware errors', () => {
    const onlyTransient = classifyPnpFaultDevices([
      {
        name: 'USB Mass Storage Device',
        errorCode: 45,
        present: false,
        pnpClass: 'USB',
        deviceId: 'USB\\VID_0781&PID_5583\\1234'
      },
      {
        name: 'Built-in Camera',
        errorCode: 22,
        present: true,
        pnpClass: 'Camera',
        deviceId: 'ACPI\\CAM001\\0'
      },
      {
        name: 'OpenVPN TAP-Windows Adapter',
        errorCode: 31,
        present: true,
        pnpClass: 'Net',
        deviceId: 'ROOT\\NET\\0001'
      }
    ]);
    assert.equal(onlyTransient.hasPersistentHardwareFault, false);
    assert.equal(onlyTransient.persistentErrors.length, 0);
    assert.equal(onlyTransient.transientOrDisabled.length, 3);

    const mixed = classifyPnpFaultDevices([
      {
        name: 'USB Receiver',
        errorCode: 45,
        present: false,
        deviceId: 'USB\\VID_046D&PID_C52B\\5&123'
      },
      {
        name: 'Realtek PCIe GbE Controller',
        errorCode: 43,
        present: true,
        pnpClass: 'Net',
        deviceId: 'PCI\\VEN_10EC&DEV_8168\\4&222'
      }
    ]);
    assert.equal(mixed.hasPersistentHardwareFault, true);
    assert.equal(mixed.persistentErrors.length, 1);
    assert.equal(mixed.persistentErrors[0].name, 'Realtek PCIe GbE Controller');
    assert.equal(mixed.transientOrDisabled.length, 1);
  });

  it('TS-12-4: live Windows auto scan suppresses WinDefend/PnP alerts in report.environmentContext when third-party AV and USB Code 45 exist', async () => {
    clearCachedBootstrapData();
    useAppStore.setState({
      isWinPE: false,
      hasPowerShell: true,
      bootDrive: 'C',
      targetDrive: 'C',
      isBootstrapReady: true
    });
    (globalThis as any).window.electron = {
      checkIsAdmin: async () => true,
      runPowerShell: async (script: string) => {
        if (script.includes('scAvNames') || script.includes('osCaption')) {
          return {
            success: true,
            output: JSON.stringify({
              osCaption: 'Microsoft Windows 11 Pro',
              osBuild: '26100',
              uptimeHours: 3.5,
              ramTotalGb: 32,
              ramUsedPercent: 40,
              cFreeGb: 200,
              cTotalGb: 500,
              cFreePercent: 40,
              pendingReboot: false,
              scAvNames: ['AhnLab V3 Lite'],
              scFwNames: ['AhnLab V3 Firewall'],
              avSvcNames: ['V3Svc'],
              virtAdps: ['WireGuard Tunnel']
            })
          };
        }
        if (script.includes('pnpDetails')) {
          return {
            success: true,
            output: JSON.stringify({
              bsodCount: 0,
              bsodCodes: [],
              bsodEvents: [],
              kp41Count: 0,
              dmpCount: 0,
              dmpEvents: [],
              liveKernelDmpCount: 0,
              crashDumpEnabled: 3,
              crashLogEvent: 1,
              pnpErrors: 2,
              pnpNames: ['SanDisk USB 3.2 (Code 45)', 'Integrated Camera (Code 22)'],
              pnpDetails: [
                {
                  name: 'SanDisk USB 3.2',
                  errorCode: 45,
                  present: false,
                  pnpClass: 'USB',
                  deviceId: 'USBSTOR\\DISK&VEN_SANDISK\\123'
                },
                {
                  name: 'Integrated Camera',
                  errorCode: 22,
                  present: true,
                  pnpClass: 'Camera',
                  deviceId: 'ACPI\\CAM001\\0'
                }
              ],
              minifilterCount: 6,
              unrecognizedMinifilters: [],
              gpuFaultCount: 0,
              gpuFaultNames: [],
              setupApiErrorCount: 0,
              wheaCount: 0
            })
          };
        }
        if (script.includes('avProducts') || script.includes('runningSecSvcs')) {
          return {
            success: true,
            output: JSON.stringify({
              winDefend: 'Stopped',
              wscsvc: 'Running',
              defRealtimeOk: false,
              sigAgeDays: 30,
              riskyExclusionPaths: [],
              firewall: 'Stopped',
              disabledFwProfiles: ['Private'],
              avProducts: ['AhnLab V3 Lite'],
              fwProducts: ['AhnLab V3 Firewall'],
              runningSecSvcs: ['V3Svc'],
              uacEnabled: 1,
              disableTaskMgr: 0,
              smb1Enabled: false,
              winlogonShellOk: true,
              iconCacheOk: true,
              secureBootState: 'On',
              tpmReady: true,
              vbsStatus: 'Running',
              suspiciousTasks: []
            })
          };
        }
        return { success: true, output: '{}' };
      }
    };

    const report = await runWindowsAutoScan(
      ['bsod_driver', 'security_shell'],
      () => {},
      undefined,
      undefined,
      'quick'
    );
    assert.equal(report.issues.some((i) => i.id === 'sec_defender_stopped'), false);
    assert.equal(report.issues.some((i) => i.id === 'sec_firewall_stopped'), false);
    assert.equal(report.issues.some((i) => i.id === 'int_pnp_errors'), false);
    assert.ok(report.environmentContext);
    assert.deepEqual(report.environmentContext?.thirdPartyAvNames, ['AhnLab V3']);
    assert.equal(report.environmentContext?.transientPnpCount, 1);
    assert.equal(report.environmentContext?.disabledPnpCount, 1);
    assert.ok((report.environmentContext?.suppressedNotes.length || 0) >= 2);
  });
});

describe('TS-13: Pre-Batch Automatic Backup & 1-Click Rollback Engine', () => {
  beforeEach(() => {
    resetTestEnvironment();
    clearRollbackSnapshots();
  });

  it('TS-13-1: rejects malicious reg paths, key paths, and service names while extracting safe targets', () => {
    assert.equal(sanitizeRegFilePath('C:\\AhBiYout\\bak.reg'), 'C:\\AhBiYout\\bak.reg');
    assert.equal(sanitizeRegFilePath('C:\\AhBiYout\\..\\evil.reg'), null);
    assert.equal(sanitizeRegFilePath('C:\\AhBiYout\\script.ps1'), null);

    assert.equal(sanitizeRegKeyPath('HKLM\\SYSTEM\\CurrentControlSet\\Services\\wuauserv'), 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\wuauserv');
    assert.equal(sanitizeRegKeyPath('HKLM\\Test" & whoami'), null);

    assert.equal(sanitizeServiceName('wuauserv'), 'wuauserv');
    assert.equal(sanitizeServiceName('bad;calc.exe'), null);

    const sampleIssues: ScanIssue[] = [
      {
        id: 'wu_stopped',
        domain: 'update_store',
        severity: 'critical',
        titleKo: '업데이트 서비스 중지',
        titleEn: 'WU Stopped',
        evidenceKo: '',
        evidenceEn: '',
        impactKo: '',
        impactEn: '',
        recommendedFixKey: 'fixWindowsUpdate',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 5
      },
      {
        id: 'bsod_dump_disabled',
        domain: 'bsod_driver',
        severity: 'warning',
        titleKo: '덤프 꺼짐',
        titleEn: 'Minidump off',
        evidenceKo: '',
        evidenceEn: '',
        impactKo: '',
        impactEn: '',
        recommendedFixKey: 'enableMinidump',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 2
      }
    ];
    const svcs = getServiceNamesForFixKeys(sampleIssues, { isOfflineTarget: false, targetDrive: 'C:' });
    assert.ok(svcs.includes('wuauserv'));
    assert.ok(svcs.includes('bits'));

    const regs = collectRegKeysForIssues(sampleIssues, { isOfflineTarget: false, targetDrive: 'C:' });
    assert.ok(regs.some((k) => k.toUpperCase().includes('CRASHCONTROL')));

    const backupPs = buildPreBatchBackupScript('snap_1', regs, svcs, 'C:\\AhBiYout_Helper\\Backups\\Registry');
    assert.ok(backupPs.includes('reg.exe export'));
    assert.ok(backupPs.includes('Win32_Service'));
  });

  it('TS-13-2: captures pre-batch snapshot, builds reg import/Set-Service rollback script, and executes 1-click rollback cleanly', async () => {
    const issue: ScanIssue = {
      id: 'sec_dump',
      domain: 'bsod_driver',
      severity: 'warning',
      titleKo: 'CrashControl',
      titleEn: 'CrashControl',
      evidenceKo: '',
      evidenceEn: '',
      impactKo: '',
      impactEn: '',
      recommendedFixKey: 'enableMinidump',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 2
    };

    const snap = await capturePreBatchRollbackSnapshot({
      label: 'Test Batch',
      issues: [issue],
      ctx: { isOfflineTarget: false, targetDrive: 'C:' }
    });
    assert.equal(listRollbackSnapshots().length, 1);
    assert.ok(snap.regBackups.length >= 1);

    const restoreScript = buildRollbackRestoreScript({
      ...snap,
      serviceSnapshots: [{ serviceName: 'wuauserv', startMode: 'Manual', status: 'Running' }]
    });
    assert.ok(restoreScript.includes('reg.exe import'));
    assert.ok(restoreScript.includes('Set-Service -Name "wuauserv" -StartupType Manual'));

    const rbRes = await executeOneClickRollback(snap.id, true);
    assert.equal(rbRes.success, true);
    assert.ok(listRollbackSnapshots()[0].rolledBackAt);

    const afterDelete = deleteRollbackSnapshot(snap.id);
    assert.equal(afterDelete.length, 0);
    assert.equal(window.localStorage.getItem(ROLLBACK_STORAGE_KEY), '[]');
  });

  it('TS-13-3: verifies .reg export exit/size, tracks service restore errors, rejects empty offline rollbacks, and enforces Clear All confirm UI', async () => {
    const backupPs = buildPreBatchBackupScript('snap_chk', ['HKLM\\SYSTEM\\CurrentControlSet\\Control\\CrashControl'], ['wuauserv'], 'C:\\Backups');
    assert.ok(backupPs.includes('$LASTEXITCODE -eq 0'));
    assert.ok(backupPs.includes('.Length -gt 0'));

    const restorePs = buildRollbackRestoreScript({
      id: 'snap_svc',
      createdAt: new Date().toISOString(),
      label: 'Service Check',
      issueCount: 1,
      fixKeys: ['fixWindowsUpdate'],
      regBackups: [],
      serviceSnapshots: [{ serviceName: 'wuauserv', startMode: 'Manual', status: 'Running' }]
    });
    assert.ok(restorePs.includes('-ErrorAction Stop'));
    assert.ok(restorePs.includes('catch { $svcOk = $false }'));

    const offlineOnlySnap = {
      id: 'snap_offline_meta',
      createdAt: new Date().toISOString(),
      label: 'Offline Metadata',
      issueCount: 1,
      fixKeys: ['fixWindowsUpdate'],
      regBackups: [{ regKey: 'HKLM\\SOFTWARE\\Test', filePath: 'C:\\Backups\\00_offline_ref.reg', exported: false }],
      serviceSnapshots: [{ serviceName: 'wuauserv', startMode: 'Auto', status: 'Offline' }],
      isPreviewSimulated: true
    };
    window.localStorage.setItem(ROLLBACK_STORAGE_KEY, JSON.stringify([offlineOnlySnap]));
    const emptyRes = await executeOneClickRollback('snap_offline_meta', true);
    assert.equal(emptyRes.success, false);
    const persisted = listRollbackSnapshots()[0];
    assert.equal(persisted.rolledBackAt, undefined);
    assert.equal(persisted.lastRollbackFailed, true);

    const rollbackDrawer = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'RollbackManagerDrawer.tsx'),
      'utf8'
    );
    assert.ok(rollbackDrawer.includes('confirmClearAll'));
    assert.ok(rollbackDrawer.includes('backupError'));
    assert.ok(rollbackDrawer.includes('lastRollbackFailed'));
  });
});

describe('TS-14: WinPE EFI/BCD Bootloader Rebuild, Third-Party Driver Removal & Modular Summary-First UI', () => {
  beforeEach(() => {
    resetTestEnvironment();
    resetPreviewDriverState();
  });

  it('TS-14-1: strictly validates drive letters and oem*.inf names while blocking injection inputs', () => {
    assert.equal(sanitizeDriveLetter('d:'), 'D');
    assert.equal(sanitizeDriveLetter('invalid123'), 'I');
    assert.equal(sanitizeDriverInfName('OEM14.INF'), 'oem14.inf');
    assert.equal(sanitizeDriverInfName('acpi.inf'), null);
    assert.equal(sanitizeDriverInfName('oem1.inf & whoami'), null);
    assert.equal(buildRemoveDriverScript('malicious.inf;calc', 'D', true), null);

    const auditPs = buildEfiBcdAuditScript('D:');
    assert.ok(auditPs.includes('{c12a7328-f81f-11d2-ba4b-00a0c93bc93b}'));
    assert.ok(auditPs.includes('Remove-PartitionAccessPath'));

    const rebuildPs = buildEfiBcdRebuildScript('D:', 'ALL');
    assert.ok(rebuildPs.includes('bcdedit.exe /export'));
    assert.ok(rebuildPs.includes('bcdboot.exe'));
    assert.ok(rebuildPs.includes('bootsect.exe /nt60'));
    assert.ok(rebuildPs.includes('finally {'));

    assert.ok(buildDriverEnumScript('D:', true).includes('dism.exe /Image:D:\\ /Get-Drivers'));
    assert.ok(buildDriverEnumScript('C:', false).includes('pnputil.exe /enum-drivers'));
  });

  it('TS-14-2: parses English/Korean DISM and pnputil driver outputs and removes preview drivers cleanly', async () => {
    const dismOut = [
      '게시된 이름 : oem12.inf',
      '원래 파일 이름 : nv_dispi.inf',
      '공급자 이름 : NVIDIA',
      '클래스 이름 : Display',
      '버전 : 32.0.15.6590',
      '',
      'Published Name : acpi.inf',
      'Original File Name : acpi.inf'
    ].join('\n');
    const dismParsed = parseDismDriversOutput(dismOut);
    assert.equal(dismParsed.length, 1);
    assert.equal(dismParsed[0].publishedName, 'oem12.inf');
    assert.equal(dismParsed[0].provider, 'NVIDIA');

    const pnpOut = [
      'Published Name:     oem27.inf',
      'Original Name:      vgkbootstatus.inf',
      'Provider Name:      Riot Games',
      'Class Name:         System',
      'Driver Version:     02/01/2026 1.14.0.2'
    ].join('\n');
    const pnpParsed = parsePnpUtilDriversOutput(pnpOut);
    assert.equal(pnpParsed.length, 1);
    assert.equal(pnpParsed[0].publishedName, 'oem27.inf');
    assert.equal(pnpParsed[0].version, '1.14.0.2');

    const beforeList = await enumerateThirdPartyDrivers('D:', true);
    assert.ok(beforeList.some((d) => d.publishedName === 'oem27.inf'));

    const badRemoval = await removeThirdPartyDriver('bad.inf', 'D:', true, true);
    assert.equal(badRemoval.success, false);

    const okRemoval = await removeThirdPartyDriver('oem27.inf', 'D:', true, true);
    assert.equal(okRemoval.success, true);

    const afterList = await enumerateThirdPartyDrivers('D:', true);
    assert.equal(afterList.some((d) => d.publishedName === 'oem27.inf'), false);
  });

  it('TS-14-3: AutoDiagnosticsPanel composes extracted modules and defaults scan results to summary view', () => {
    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes("useState<'summary' | 'details' | 'recovery'>('summary')"));
    assert.ok(panelCode.includes("import { DiagnosticResultsSummaryView } from '@/components/diagnostics/DiagnosticResultsSummaryView'"));
    assert.ok(panelCode.includes("import { DiagnosticIssuesAuditView } from '@/components/diagnostics/DiagnosticIssuesAuditView'"));
    assert.ok(panelCode.includes("import { RollbackManagerDrawer } from '@/components/diagnostics/RollbackManagerDrawer'"));
    assert.ok(panelCode.includes("import { WinpeBootDriverDrawer } from '@/components/diagnostics/WinpeBootDriverDrawer'"));
  });

  it('TS-14-4: enforces PS 5.1 safe drive-colon interpolation, independent bcd/bootsect exit codes, and safe/accessible drawers', () => {
    const auditPs = buildEfiBcdAuditScript('D:');
    const rebuildPs = buildEfiBcdRebuildScript('D:', 'ALL');
    const rawVarColonPattern = /\$(?:drv|espLetter):\\/;
    assert.equal(rawVarColonPattern.test(auditPs), false);
    assert.equal(rawVarColonPattern.test(rebuildPs), false);
    assert.ok(auditPs.includes('$($drv):\\Windows\\System32\\ntoskrnl.exe'));
    assert.ok(rebuildPs.includes('$($espLetter):\\EFI\\Microsoft\\Boot\\BCD'));
    assert.ok(rebuildPs.includes('$bcdExit'));
    assert.ok(rebuildPs.includes('$bsExit'));

    const rollbackDrawer = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'RollbackManagerDrawer.tsx'),
      'utf8'
    );
    assert.ok(rollbackDrawer.includes('listRollbackSnapshots()'));
    assert.equal(rollbackDrawer.includes('localStorage.getItem('), false);
    assert.equal(rollbackDrawer.includes('JSON.parse('), false);
    assert.ok(rollbackDrawer.includes('isLight'));
    assert.ok(rollbackDrawer.includes('role="dialog"'));

    const winpeDrawer = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'WinpeBootDriverDrawer.tsx'),
      'utf8'
    );
    assert.ok(winpeDrawer.includes('isLight'));
    assert.ok(winpeDrawer.includes('role="dialog"'));
    assert.ok(winpeDrawer.includes('requestIdRef'));
  });

  it('TS-14-5: prefers target OS-disk ESP on multi-disk setups, rejects missing UEFI ESP, uses Promise.allSettled, and localizes summary labels', () => {
    const auditPs = buildEfiBcdAuditScript('D:');
    const rebuildPs = buildEfiBcdRebuildScript('D:', 'UEFI');
    assert.ok(auditPs.includes('Get-Partition -DriveLetter $drv'));
    assert.ok(auditPs.includes('$_.DiskNumber -eq $targetPartObj.DiskNumber'));
    assert.ok(rebuildPs.includes('Get-Partition -DriveLetter $drv'));
    assert.ok(rebuildPs.includes('$_.DiskNumber -eq $targetPartObj.DiskNumber'));
    assert.ok(rebuildPs.includes('if ($mode -eq "UEFI" -and -not $espLetter)'));

    const winpeDrawer = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'WinpeBootDriverDrawer.tsx'),
      'utf8'
    );
    assert.ok(winpeDrawer.includes('Promise.allSettled'));
    assert.ok(winpeDrawer.includes('aria-label={isKo ? \'타사 드라이버 검색\' : \'Filter third-party drivers\'}'));

    const summaryView = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'),
      'utf8'
    );
    assert.ok(summaryView.includes("VPN/virtual adapter(s)"));
    assert.ok(summaryView.includes("${cand.issueCount} issue(s)"));
  });
});

describe('TS-15: BSOD-to-Driver Suspect Matching & WinPE Drawer Highlighting', () => {
  it('TS-15-1: matches direct .sys crash stems and GPU/anticheat/0x7B signatures while ignoring OS core stems', () => {
    const sampleDrivers = [
      { publishedName: 'oem12.inf', originalFileName: 'nv_dispi.inf', provider: 'NVIDIA', className: 'Display' },
      { publishedName: 'oem27.inf', originalFileName: 'vgkbootstatus.inf', provider: 'Riot Games', className: 'System' },
      { publishedName: 'oem30.inf', originalFileName: 'customaudio.inf', provider: 'Acme Audio', className: 'Media' }
    ];

    const hints = extractBsodSuspectKeywords(
      [
        {
          code: '0x00000116',
          symbol: 'VIDEO_TDR_FAILURE',
          source: 'nvlddmkm.sys',
          parameters: 'ntoskrnl.exe customaudio.sys'
        }
      ],
      [
        {
          id: 'bsod_minifilter_suspect',
          titleKo: '커널 안티치트(vgk.sys) 충돌 의심',
          evidenceKo: 'vgkbootstatus loaded'
        }
      ]
    );

    const matched = matchSuspectDrivers(sampleDrivers, hints);
    assert.equal(matched['oem12.inf']?.severity, 'high');
    assert.equal(matched['oem27.inf']?.severity, 'high');
    assert.equal(matched['oem30.inf']?.severity, 'high');
    assert.ok(matched['oem30.inf']?.reasonKo.includes('customaudio'));

    const emptyMatch = matchSuspectDrivers(sampleDrivers, []);
    assert.deepEqual(emptyMatch, {});
  });

  it('TS-15-2: wires suspectHints from AutoDiagnosticsPanel into WinpeBootDriverDrawer with Suspects Only filter', () => {
    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'WinpeBootDriverDrawer.tsx'),
      'utf8'
    );
    assert.ok(drawerCode.includes('matchSuspectDrivers(drivers, suspectHints)'));
    assert.ok(drawerCode.includes('suspectOnly'));
    assert.ok(drawerCode.includes('BSOD 의심만'));

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('extractBsodSuspectKeywords(report.bsodEvents, report.issues)'));
  });
});

describe('TS-16: Portable JSON Report Bundle & Domain/GPO Policy Context Evaluator', () => {
  it('TS-16-1: exports and validates wrapped/legacy report bundles while rejecting invalid or unrelated schemas', () => {
    assert.equal(sanitizeReportFileName('bad/name:*?report..json'), 'bad_name_report.json');

    const sampleReport: FullScanReport = {
      id: 'rpt_bundle_1',
      timestamp: '2026-12-20 15:00:00',
      scanDepth: 'quick',
      isLiveRuntime: false,
      selectedDomains: ['update_store'],
      telemetry: {
        osCaption: 'Windows 11 Pro',
        osBuild: '26100',
        uptimeHours: 2,
        ramTotalGb: 16,
        ramUsedPercent: 35,
        cFreeGb: 120,
        cTotalGb: 500,
        cFreePercent: 24,
        pendingReboot: false
      },
      overallHealthScore: 92,
      totalChecks: 6,
      totalHealthy: 6,
      issues: [],
      bsodEvents: [],
      diagnosticEvents: [],
      rootCauseClusters: [],
      domainSummaries: [
        {
          domain: 'update_store',
          totalChecks: 6,
          healthyCount: 6,
          healthPercent: 100,
          checks: [],
          issues: [],
          durationMs: 120
        }
      ],
      durationMs: 120
    };

    const bundleJson = buildPortableReportBundle(sampleReport, '0.15.0');
    const parsed = parsePortableReportBundle(bundleJson);
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.isLegacyFormat, false);
      assert.equal(parsed.appVersion, '0.15.0');
      assert.equal(parsed.report.overallHealthScore, 92);
      assert.equal(parsed.report.id, 'rpt_bundle_1');
    }

    const legacyParsed = parsePortableReportBundle(JSON.stringify({ ...sampleReport, overallHealthScore: 150 }));
    assert.equal(legacyParsed.ok, true);
    if (legacyParsed.ok) {
      assert.equal(legacyParsed.isLegacyFormat, true);
      assert.equal(legacyParsed.report.overallHealthScore, 100);
    }

    assert.equal(parsePortableReportBundle('').ok, false);
    assert.equal(parsePortableReportBundle('{invalid').ok, false);
    assert.equal(parsePortableReportBundle(JSON.stringify({ schema: 'other_app_v9', report: sampleReport })).ok, false);
    assert.equal(parsePortableReportBundle(JSON.stringify({ schema: DIAGNOSTIC_BUNDLE_SCHEMA, report: {} })).ok, false);
  });

  it('TS-16-2: explains enterprise GPO/MDM managed states only on domain/MDM-managed PCs', () => {
    const unmanaged = evaluatePolicyEnvironment({
      isDomainOrMdmManaged: false,
      wuPolicyDisabled: true,
      telemetryPolicyDisabled: true,
      defenderPolicyManaged: true
    });
    assert.equal(unmanaged.wuPolicySuppressed, false);
    assert.equal(unmanaged.notes.length, 0);

    const managed = evaluatePolicyEnvironment({
      isDomainOrMdmManaged: true,
      domainOrTenantName: 'CONTOSO.CORP',
      wuPolicyDisabled: true,
      telemetryPolicyDisabled: true,
      defenderPolicyManaged: true
    });
    assert.equal(managed.wuPolicySuppressed, true);
    assert.equal(managed.telemetryPolicySuppressed, true);
    assert.equal(managed.defenderPolicySuppressed, true);
    assert.equal(managed.notes.length, 3);
    assert.ok(managed.notes.every((n) => n.category === 'managed_policy'));
    assert.ok(managed.notes[0].titleKo.includes('CONTOSO.CORP'));
  });
});

describe('TS-17: GPO/MDM Policy Auto-Locking & Batch Repair Exclusion', () => {
  it('TS-17-1: locks policy-controlled WU/Defender issues and excludes them from safe batching & clusters', () => {
    const baseIssues: ScanIssue[] = [
      {
        id: 'svc_wu_policy_blocked',
        domain: 'update_store',
        severity: 'warning',
        titleKo: '업데이트 차단 정책',
        titleEn: 'WU Policy Blocked',
        evidenceKo: 'WUServer=https://wsus.corp',
        evidenceEn: 'WUServer=https://wsus.corp',
        impactKo: '',
        impactEn: '',
        recommendedFixKey: 'fixWUPolicies',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 4
      },
      {
        id: 'sec_defender_stopped',
        domain: 'security_shell',
        severity: 'critical',
        titleKo: 'Defender 중지',
        titleEn: 'Defender Stopped',
        evidenceKo: 'Stopped',
        evidenceEn: 'Stopped',
        impactKo: '',
        impactEn: '',
        recommendedFixKey: 'fixDefender',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 6
      },
      {
        id: 'net_dns_stale',
        domain: 'network_dns',
        severity: 'info',
        titleKo: 'DNS 캐시',
        titleEn: 'DNS Cache',
        evidenceKo: '',
        evidenceEn: '',
        impactKo: '',
        impactEn: '',
        recommendedFixKey: 'flushDNS',
        needsReboot: false,
        safeToBatch: true,
        estimatedSec: 2
      }
    ];

    const report = buildFullScanReport(
      ['update_store', 'security_shell', 'network_dns'],
      [
        {
          domain: 'update_store',
          totalChecks: 2,
          healthyCount: 1,
          healthPercent: 50,
          checks: [],
          issues: [baseIssues[0]],
          envPolicyFlags: { wuPolicyDisabled: true },
          durationMs: 10
        },
        {
          domain: 'security_shell',
          totalChecks: 2,
          healthyCount: 1,
          healthPercent: 50,
          checks: [],
          issues: [baseIssues[1]],
          envPolicyFlags: { defenderPolicyManaged: true },
          durationMs: 10
        },
        {
          domain: 'network_dns',
          totalChecks: 2,
          healthyCount: 1,
          healthPercent: 50,
          checks: [],
          issues: [baseIssues[2]],
          durationMs: 10
        }
      ],
      {
        osCaption: 'Windows 11 Enterprise',
        osBuild: '26100',
        uptimeHours: 2,
        ramTotalGb: 16,
        ramUsedPercent: 40,
        cFreeGb: 120,
        cTotalGb: 256,
        cFreePercent: 47,
        isDomainJoined: true,
        domainName: 'ACME.LOCAL'
      },
      'quick',
      true,
      30
    );

    const wuIssue = report.issues.find((i) => i.id === 'svc_wu_policy_blocked');
    const defIssue = report.issues.find((i) => i.id === 'sec_defender_stopped');
    const dnsIssue = report.issues.find((i) => i.id === 'net_dns_stale');

    assert.equal(wuIssue?.policyLocked, true);
    assert.equal(wuIssue?.safeToBatch, false);
    assert.ok(wuIssue?.policyLockReasonKo?.includes('ACME.LOCAL'));
    assert.equal(defIssue?.policyLocked, true);
    assert.equal(defIssue?.safeToBatch, false);
    assert.equal(dnsIssue?.policyLocked, undefined);
    assert.equal(dnsIssue?.safeToBatch, true);

    assert.ok(report.environmentContext?.suppressedNotes.some((n) => n.id === 'env-note-gpo-wu'));
    assert.ok(report.environmentContext?.suppressedNotes.some((n) => n.id === 'env-note-gpo-defender'));
    assert.equal(
      report.rootCauseClusters.some((c) => c.safeBatchIssueIds.includes('svc_wu_policy_blocked')),
      false
    );
    assert.equal(
      report.rootCauseClusters.some((c) => c.safeBatchIssueIds.includes('sec_defender_stopped')),
      false
    );

    const unmanagedEval = evaluatePolicyEnvironment({ isDomainOrMdmManaged: false, wuPolicyDisabled: true });
    assert.equal(applyPolicyLocksToIssues(baseIssues, unmanagedEval).lockedCount, 0);
  });

  it('TS-17-2: marks policy-locked items clearly in Markdown report and Audit UI', () => {
    const sampleReport: FullScanReport = {
      id: 'rpt_pol_md',
      timestamp: '2026-12-20 12:00:00',
      scanDepth: 'quick',
      isLiveRuntime: true,
      selectedDomains: ['update_store'],
      telemetry: {
        osCaption: 'Windows 11 Enterprise',
        osBuild: '26100',
        uptimeHours: 1,
        ramTotalGb: 16,
        ramUsedPercent: 30,
        cFreeGb: 100,
        cTotalGb: 256,
        cFreePercent: 39
      },
      overallHealthScore: 80,
      totalChecks: 5,
      totalHealthy: 4,
      issues: [
        {
          id: 'svc_wu_policy_blocked',
          domain: 'update_store',
          severity: 'warning',
          titleKo: '업데이트 차단 정책',
          titleEn: 'WU Policy Blocked',
          evidenceKo: 'WUServer',
          evidenceEn: 'WUServer',
          impactKo: '',
          impactEn: '',
          recommendedFixKey: 'fixWUPolicies',
          needsReboot: false,
          safeToBatch: false,
          policyLocked: true,
          policyLockReasonKo: '조직 정책(ACME.LOCAL)으로 잠긴 Windows Update 항목 — 일괄 복구에서 자동 제외',
          policyLockReasonEn: 'Windows Update locked by ACME.LOCAL policy — auto-excluded from batch repair'
        }
      ],
      bsodEvents: [],
      diagnosticEvents: [],
      rootCauseClusters: [],
      domainSummaries: [],
      durationMs: 10
    };
    const md = formatDiagnosticReportMarkdown(sampleReport, true);
    assert.ok(md.includes('[POLICY LOCKED]'));
    assert.ok(md.includes('ACME.LOCAL'));

    const auditView = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticIssuesAuditView.tsx'),
      'utf8'
    );
    assert.ok(auditView.includes('policyLocked'));
    assert.ok(auditView.includes('정책 잠금 (자동 제외)'));
  });
});

describe('TS-18: Imported Report Auto-Comparison & Extracted Formatter/Banner Modules', () => {
  it('TS-18-1: converts imported report to baseline entry and computes resolved/new/recurring diff', () => {
    const importedReport: FullScanReport = {
      id: 'rpt_old',
      timestamp: '2026-12-19 09:00:00',
      scanDepth: 'deep',
      isLiveRuntime: true,
      selectedDomains: ['network_dns', 'update_store'],
      telemetry: {
        osCaption: 'Windows 11 Pro',
        osBuild: '26100',
        uptimeHours: 10,
        ramTotalGb: 16,
        ramUsedPercent: 55,
        cFreeGb: 80,
        cTotalGb: 256,
        cFreePercent: 31
      },
      overallHealthScore: 68,
      totalChecks: 20,
      totalHealthy: 15,
      issues: [
        {
          id: 'net_dns_stale',
          domain: 'network_dns',
          severity: 'warning',
          titleKo: 'DNS 지연',
          titleEn: 'DNS Stale',
          evidenceKo: '',
          evidenceEn: '',
          impactKo: '',
          impactEn: '',
          recommendedFixKey: 'flushDNS',
          needsReboot: false,
          safeToBatch: true
        },
        {
          id: 'svc_bits_errors',
          domain: 'update_store',
          severity: 'warning',
          titleKo: 'BITS 정체',
          titleEn: 'BITS Stuck',
          evidenceKo: '',
          evidenceEn: '',
          impactKo: '',
          impactEn: '',
          recommendedFixKey: 'clearBitsQueue',
          needsReboot: false,
          safeToBatch: true
        }
      ],
      bsodEvents: [],
      diagnosticEvents: [],
      rootCauseClusters: [],
      domainSummaries: [],
      durationMs: 250
    };

    const currentReport: FullScanReport = {
      ...importedReport,
      id: 'rpt_now',
      timestamp: '2026-12-20 15:00:00',
      overallHealthScore: 88,
      totalHealthy: 18,
      issues: [
        importedReport.issues[1],
        {
          id: 'wu_time_desync',
          domain: 'update_store',
          severity: 'warning',
          titleKo: '시간 동기화 오류',
          titleEn: 'Time Desync',
          evidenceKo: '',
          evidenceEn: '',
          impactKo: '',
          impactEn: '',
          recommendedFixKey: 'fixTimeSync',
          needsReboot: false,
          safeToBatch: true
        }
      ]
    };

    const baseline = reportToBaselineEntry(importedReport, 'Imported: prev.json');
    assert.ok(baseline.id.startsWith('imported-baseline-rpt_old-'));
    assert.ok(baseline.timestamp.includes('Imported: prev.json'));
    assert.equal(baseline.issueSummaries?.length, 2);

    const diff = computeScanComparisonDiff(currentReport, baseline);
    assert.ok(diff);
    assert.equal(diff?.scoreDelta, 20);
    assert.equal(diff?.resolvedIssues.length, 1);
    assert.equal(diff?.resolvedIssues[0].id, 'net_dns_stale');
    assert.deepEqual(diff?.recurringIssueIds, ['svc_bits_errors']);
    assert.deepEqual(diff?.newIssueIds, ['wu_time_desync']);
  });

  it('TS-18-2: confirms diagnosticReportFormatter extraction and ImportedReportBanner wiring', () => {
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, 'src', 'services', 'diagnosticReportFormatter.ts'))
    );
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'ImportedReportBanner.tsx'))
    );
    const scannerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'),
      'utf8'
    );
    assert.ok(scannerCode.includes("from '@/services/diagnosticReportFormatter'"));

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('ImportedReportBanner'));
    assert.ok(panelCode.includes('reportToBaselineEntry'));
    assert.ok(panelCode.includes('!i.policyLocked'));
  });
});

describe('TS-19: Pre-removal driver backup and batch suspect removal', () => {
  beforeEach(() => {
    resetTestEnvironment();
    resetPreviewDriverState();
  });

  it('TS-19-1: builds safe backup scripts, backs up & batch removes in preview, and aborts live removal on backup failure', async () => {
    assert.equal(buildBackupDriverScript('oem1.inf; whoami', 'C', false), null);
    assert.equal(buildBackupDriverScript('acpi.inf', 'C', false), null);

    const liveScript = buildBackupDriverScript('oem14.inf', 'C', false);
    assert.ok(liveScript && liveScript.includes('pnputil.exe'));
    assert.ok(liveScript && liveScript.includes('/export-driver'));
    assert.ok(liveScript && !liveScript.includes('$drv:\\'));

    const offlineScript = buildBackupDriverScript('oem14.inf', 'D', true);
    assert.ok(offlineScript && offlineScript.includes('$($drv):\\Windows\\INF'));
    assert.ok(offlineScript && offlineScript.includes('FileRepository'));
    assert.ok(offlineScript && !offlineScript.includes('$drv:\\'));

    const backupRes = await backupThirdPartyDriver('oem14.inf', 'C', false, true);
    assert.equal(backupRes.success, true);
    assert.ok(backupRes.backupPath && backupRes.backupPath.includes('oem14'));

    const initial = await enumerateThirdPartyDrivers('C', false);
    assert.ok(initial.length >= 2);
    const firstTwo = initial.slice(0, 2).map((d) => d.publishedName);
    const progressEvents: number[] = [];
    const batch = await removeThirdPartyDriversBatch(firstTwo, 'C', false, true, {
      backupBeforeRemove: true,
      onProgress: (cur) => progressEvents.push(cur)
    });
    assert.equal(batch.total, 2);
    assert.equal(batch.removed, 2);
    assert.equal(batch.failed, 0);
    assert.deepEqual(
      batch.results.filter((r) => r.success).map((r) => r.publishedName),
      firstTwo
    );
    assert.equal(batch.backupCount, 2);
    assert.deepEqual(progressEvents, [1, 2]);

    const remaining = await enumerateThirdPartyDrivers('C', false);
    assert.equal(remaining.some((d) => firstTwo.includes(d.publishedName)), false);

    // Live backup failure must abort driver deletion
    let deleteInvoked = false;
    (globalThis as any).window.electron = {
      isAdmin: async () => true,
      runPowerShell: async (script: string) => {
        if (script.includes('/export-driver')) {
          return { success: false, output: 'Export failed' };
        }
        if (script.includes('/delete-driver')) {
          deleteInvoked = true;
          return { success: true, output: 'Deleted' };
        }
        return { success: true, output: '' };
      }
    };
    const abortRes = await removeThirdPartyDriver('oem14.inf', 'C', false, true, {
      backupBeforeRemove: true
    });
    assert.equal(abortRes.success, false);
    assert.equal(abortRes.backupSuccess, false);
    assert.equal(deleteInvoked, false);
  });

  it('TS-19-2: wires backup toggle, select-all-suspects, and batch removal into WinpeBootDriverDrawer', () => {
    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'WinpeBootDriverDrawer.tsx'),
      'utf8'
    );
    assert.ok(drawerCode.includes('backupBeforeRemove'));
    assert.ok(drawerCode.includes('removeThirdPartyDriversBatch'));
    assert.ok(drawerCode.includes('handleSelectAllSuspects'));
    assert.ok(drawerCode.includes('selectedInfs'));
    assert.ok(drawerCode.includes('type="checkbox"'));
  });
});

describe('TS-20: Intune/MDM & Entra ID detection, offline hive policy linkage, and catalog extractions', () => {
  it('TS-20-1: accurately detects AD domain, Intune/MDM, Entra ID / Azure AD, and ignores WORKGROUP', () => {
    const wg = detectMdmOrEntraManagement({ partOfDomain: false, domainName: 'WORKGROUP' });
    assert.equal(wg.isManaged, false);
    assert.equal(wg.source, 'none');

    const ad = detectMdmOrEntraManagement({ partOfDomain: true, domainName: 'corp.contoso.com' });
    assert.equal(ad.isManaged, true);
    assert.equal(ad.source, 'domain');
    assert.equal(ad.label, 'corp.contoso.com');

    const mdm = detectMdmOrEntraManagement({
      partOfDomain: false,
      domainName: 'WORKGROUP',
      mdmEnrolled: true,
      mdmProvider: 'MS DM Server'
    });
    assert.equal(mdm.isManaged, true);
    assert.equal(mdm.source, 'mdm');
    assert.equal(mdm.label, 'Intune/MDM');

    const entra = detectMdmOrEntraManagement({
      partOfDomain: false,
      entraJoined: true,
      entraTenantHint: 'Entra ID (school.edu)'
    });
    assert.equal(entra.isManaged, true);
    assert.equal(entra.source, 'entra');
    assert.equal(entra.label, 'Entra ID (school.edu)');
  });

  it('TS-20-2: wires MDM/Entra registry checks in live scanner & offline hive diagnostics and renders policyContext banner', () => {
    const scannerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'),
      'utf8'
    );
    assert.ok(scannerCode.includes('detectMdmOrEntraManagement'));
    assert.ok(scannerCode.includes('CloudDomainJoin'));
    assert.ok(scannerCode.includes('Microsoft\\\\Enrollments'));

    const hiveCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'offlineHiveDiagnostics.ts'),
      'utf8'
    );
    assert.ok(hiveCode.includes('Enrollments'));
    assert.ok(hiveCode.includes('WUServer'));
    assert.ok(hiveCode.includes('AllowTelemetry'));
    assert.ok(hiveCode.includes('policyContext'));

    const hiveDrawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'OfflineHiveAuditDrawer.tsx'),
      'utf8'
    );
    assert.ok(hiveDrawerCode.includes('displayedReport.policyContext?.isMdmOrPolicyManaged'));
  });

  it('TS-20-3: confirms bsodStopCodeCatalog and previewProbeCatalog extractions preserve re-exports and 49/92 counts', () => {
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, 'src', 'services', 'bsodStopCodeCatalog.ts'))
    );
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, 'src', 'services', 'previewProbeCatalog.ts'))
    );
    assert.ok(Object.keys(BSOD_STOP_CODE_CATALOG).length >= 30);
    assert.equal(PREVIEW_PROBE_SPECS.filter((s) => !s.deepOnly).length, 49);
    assert.equal(PREVIEW_PROBE_SPECS.length, 92);
    assert.deepEqual(getProbeCountSummary(false), { quick: 49, deep: 92 });

    const scannerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'),
      'utf8'
    );
    assert.ok(scannerCode.includes("from '@/services/bsodStopCodeCatalog'"));
    assert.ok(scannerCode.includes("from '@/services/previewProbeCatalog'"));
  });
});

describe('TS-21: Driver backup history persistence and 1-click restore', () => {
  beforeEach(() => {
    resetTestEnvironment();
    resetPreviewDriverState();
    clearDriverBackups();
  });

  it('TS-21-1: sanitizes backup paths, builds live/offline restore scripts, and persists full backup->remove->restore lifecycle', async () => {
    assert.equal(sanitizeBackupDirPath('..\\evil'), null);
    assert.equal(sanitizeBackupDirPath('C:\\Backups;whoami'), null);
    assert.equal(sanitizeBackupDirPath('/unix/path'), null);
    assert.equal(
      sanitizeBackupDirPath('C:\\AhBiYout_Helper\\Backups\\Drivers\\oem12_preview'),
      'C:\\AhBiYout_Helper\\Backups\\Drivers\\oem12_preview'
    );

    assert.equal(buildRestoreDriverScript('C:\\bad;dir', 'C', false), null);
    const liveRestore = buildRestoreDriverScript(
      'C:\\AhBiYout_Helper\\Backups\\Drivers\\oem12',
      'C',
      false
    );
    assert.ok(liveRestore && liveRestore.includes('pnputil.exe'));
    assert.ok(liveRestore && liveRestore.includes('/add-driver'));

    const offlineRestore = buildRestoreDriverScript(
      'D:\\AhBiYout_Helper\\Backups\\Drivers\\oem12',
      'D',
      true
    );
    assert.ok(offlineRestore && offlineRestore.includes('dism.exe'));
    assert.ok(offlineRestore && offlineRestore.includes('/Add-Driver'));
    assert.ok(offlineRestore && !offlineRestore.includes('$drv:\\'));

    const initial = await enumerateThirdPartyDrivers('C', false);
    const target = initial[0];
    const remRes = await removeThirdPartyDriver(target.publishedName, 'C', false, true, {
      backupBeforeRemove: true,
      meta: {
        originalFileName: target.originalFileName,
        provider: target.provider,
        className: target.className,
        version: target.version
      }
    });
    assert.equal(remRes.success, true);
    assert.equal(remRes.backupSuccess, true);

    const saved = listDriverBackups();
    assert.equal(saved.length, 1);
    assert.equal(saved[0].publishedName, target.publishedName);
    assert.equal(saved[0].provider, target.provider);

    const restoreRes = await restoreDriverBackup(saved[0].id, 'C', false, true);
    assert.equal(restoreRes.success, true);
    const afterRestoreList = listDriverBackups();
    assert.ok(afterRestoreList[0].restoredAt);

    const afterDrivers = await enumerateThirdPartyDrivers('C', false);
    assert.equal(afterDrivers.some((d) => d.publishedName === target.publishedName), true);

    const remainingBackups = deleteDriverBackup(saved[0].id);
    assert.equal(remainingBackups.length, 0);
  });

  it('TS-21-2: wires backup list and 1-click restore controls into WinpeBootDriverDrawer', () => {
    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'WinpeBootDriverDrawer.tsx'),
      'utf8'
    );
    assert.ok(drawerCode.includes('listDriverBackups'));
    assert.ok(drawerCode.includes('restoreDriverBackup'));
    assert.ok(drawerCode.includes('deleteDriverBackup'));
    assert.ok(drawerCode.includes('driverBackups.map'));
  });
});

describe('TS-22: CSV report export, summary policy badge, and DiagnosticPresetsBar extraction', () => {
  it('TS-22-1: exports Excel-safe UTF-8 BOM CSV with formula-injection neutralization and policyLocked column', () => {
    const report: FullScanReport = {
      id: 'rpt_csv',
      timestamp: '2026-12-21T00:00:00.000Z',
      scanDepth: 'quick',
      selectedDomains: ['update_store'],
      isLiveRuntime: false,
      overallHealthScore: 80,
      totalChecks: 1,
      totalHealthy: 0,
      durationMs: 120,
      telemetry: {
        osCaption: 'Windows 11',
        osBuild: '26100',
        uptimeHours: 1,
        ramTotalGb: 16,
        ramUsedPercent: 40,
        cFreeGb: 100,
        cTotalGb: 500,
        cFreePercent: 20,
        pendingReboot: false
      },
      domainSummaries: [
        {
          domain: 'update_store',
          healthPercent: 50,
          totalChecks: 1,
          healthyCount: 0,
          issues: [],
          checks: [
            {
              id: 'chk_wu',
              labelKo: 'Windows Update',
              labelEn: 'Windows Update',
              status: 'warning',
              measuredKo: '=CMD|"calc"',
              measuredEn: '=CMD|"calc"'
            }
          ],
          durationMs: 100
        }
      ],
      bsodEvents: [],
      diagnosticEvents: [],
      rootCauseClusters: [],
      issues: [
        {
          id: 'svc_wu_policy_blocked',
          domain: 'update_store',
          severity: 'info',
          titleKo: 'WSUS 정책 잠금',
          titleEn: 'WSUS Policy Locked',
          evidenceKo: '=SUM(A1:A2)',
          evidenceEn: '=SUM(A1:A2)',
          impactKo: '',
          impactEn: '',
          recommendedFixKey: 'fixWuReset',
          needsReboot: false,
          safeToBatch: false,
          policyLocked: true
        }
      ]
    };

    const csv = formatDiagnosticReportCsv(report, true);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('"\'=SUM(A1:A2)"'));
    assert.ok(csv.includes('"\'=CMD|""calc"""'));
    assert.ok(csv.includes('"ISSUE"'));
    assert.ok(csv.includes('"YES"'));
    assert.ok(csv.includes('"CHECK"'));
  });

  it('TS-22-2: renders managed-policy badge in DiagnosticResultsSummaryView and extracts DiagnosticPresetsBar', () => {
    const summaryCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'),
      'utf8'
    );
    assert.ok(summaryCode.includes('managed-policy-summary-badge'));
    assert.ok(summaryCode.includes('env.isDomainOrMdmManaged'));

    assert.ok(
      fs.existsSync(
        path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticPresetsBar.tsx')
      )
    );
    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('DiagnosticPresetsBar'));
    assert.ok(panelCode.includes('handleExportCsv'));
    assert.ok(panelCode.includes('formatDiagnosticReportCsv'));
  });
});

describe('TS-23: Offline hive audit history, comparison diff & Markdown/JSON export', () => {
  it('TS-23-1: persists hive audit history, computes diffs, and exports Markdown & JSON reports', () => {
    clearHiveAuditHistory();

    const baselineReport: OfflineHiveAuditReport = {
      targetDrive: 'D:',
      bootDrive: 'X:',
      mode: 'offline_mount',
      isWinPE: true,
      timestamp: '2026-12-20 10:00:00',
      durationMs: 1450,
      osInfo: {
        productName: 'Windows 11 Pro',
        displayVersion: '24H2',
        currentBuild: '26100',
        ubr: '2605',
        editionId: 'Professional',
        activeControlSet: 'ControlSet001'
      },
      mountSummary: {
        systemMounted: true,
        softwareMounted: true,
        samProbed: true,
        unloadVerified: true
      },
      hiveFiles: [
        {
          name: 'SYSTEM',
          exists: true,
          sizeMb: 18.4,
          hasDirtyLogs: false,
          regBackExists: true,
          mountStatus: 'mounted_ok'
        }
      ],
      checks: [
        {
          id: 'chk_boot',
          hive: 'SYSTEM',
          labelKo: '저장소 드라이버',
          labelEn: 'Boot Storage Drivers',
          keyPath: 'SYSTEM\\CurrentControlSet\\Services\\storahci',
          measuredKo: '정상',
          measuredEn: 'OK',
          status: 'passed'
        }
      ],
      findings: [
        {
          id: 'hive_safeboot_lock',
          hive: 'SYSTEM',
          severity: 'critical',
          titleKo: 'SafeBoot 잠금',
          titleEn: 'SafeBoot Lock',
          evidenceKo: 'Minimal',
          evidenceEn: 'Minimal',
          impactKo: '부팅 제한',
          impactEn: 'Boot restricted',
          repairActionId: 'fixSafeBootLock',
          repairLabelKo: '잠금 해제',
          repairLabelEn: 'Clear lock',
          offlineRepairable: true
        },
        {
          id: 'hive_wu_policy',
          hive: 'SOFTWARE',
          severity: 'info',
          titleKo: 'WU 정책 잠금',
          titleEn: 'WU Policy Lock',
          evidenceKo: 'WUServer set',
          evidenceEn: 'WUServer set',
          impactKo: '정책 관리',
          impactEn: 'Managed policy',
          repairActionId: 'fixWUPolicies',
          repairLabelKo: '정책 제거',
          repairLabelEn: 'Clear policy',
          offlineRepairable: true
        }
      ],
      policyContext: {
        isMdmOrPolicyManaged: true,
        managementLabel: 'Intune / MDM',
        wuManaged: true,
        defenderManaged: false,
        telemetryRestricted: true
      }
    };

    const firstSaved = recordHiveAuditHistory(baselineReport);
    // Deduplicating exact same drive+timestamp should keep length at 1
    recordHiveAuditHistory(baselineReport);
    assert.equal(listHiveAuditHistory().length, 1);

    const followupReport: OfflineHiveAuditReport = {
      ...baselineReport,
      timestamp: '2026-12-21 11:30:00',
      findings: [
        baselineReport.findings[1],
        {
          id: 'hive_pending_xml',
          hive: 'SOFTWARE',
          severity: 'warning',
          titleKo: 'pending.xml 잠금',
          titleEn: 'pending.xml Lock',
          evidenceKo: 'Exists',
          evidenceEn: 'Exists',
          impactKo: '업데이트 지연',
          impactEn: 'Update stalled',
          repairActionId: 'deletePendingXml',
          repairLabelKo: '잠금 제거',
          repairLabelEn: 'Remove lock',
          offlineRepairable: true
        }
      ]
    };

    recordHiveAuditHistory(followupReport);
    const history = listHiveAuditHistory();
    assert.equal(history.length, 2);
    assert.equal(history[0].timestamp, '2026-12-21 11:30:00');

    const diff = computeHiveAuditDiff(followupReport, firstSaved);
    assert.equal(diff.findingsDelta, 0);
    assert.deepEqual(diff.resolvedIds, ['hive_safeboot_lock']);
    assert.deepEqual(diff.newIds, ['hive_pending_xml']);
    assert.deepEqual(diff.recurringIds, ['hive_wu_policy']);

    const md = formatHiveAuditReportMarkdown(followupReport, true, diff);
    assert.ok(md.includes('Windows 11 Pro 24H2'));
    assert.ok(md.includes('Intune / MDM'));
    assert.ok(md.includes('해결 1 · 신규 1 · 지속 1'));
    assert.ok(md.includes('pending.xml 잠금'));

    const jsonText = formatHiveAuditReportJson(followupReport, diff);
    const parsed = JSON.parse(jsonText);
    assert.equal(parsed.schema, 'ahbi-offline-hive-audit-v1');
    assert.equal(parsed.report.targetDrive, 'D:');
    assert.equal(parsed.comparisonDiff.resolvedIds[0], 'hive_safeboot_lock');

    clearHiveAuditHistory();
    assert.equal(listHiveAuditHistory().length, 0);
  });

  it('TS-23-2: wires history/diff strip and Markdown/JSON export buttons into OfflineHiveAuditDrawer', () => {
    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'OfflineHiveAuditDrawer.tsx'),
      'utf8'
    );
    assert.ok(drawerCode.includes('recordHiveAuditHistory'));
    assert.ok(drawerCode.includes('computeHiveAuditDiff'));
    assert.ok(drawerCode.includes('formatHiveAuditReportMarkdown'));
    assert.ok(drawerCode.includes('formatHiveAuditReportJson'));
    assert.ok(drawerCode.includes('handleExportHiveMarkdown'));
    assert.ok(drawerCode.includes('handleExportHiveJson'));
  });
});

describe('TS-24: Confirmed policy lock override & DiagnosticScopeConfigSection extraction', () => {
  it('TS-24-1: supports 2-step confirmed per-issue policy lock override while keeping default batch exclusion', () => {
    const auditCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticIssuesAuditView.tsx'),
      'utf8'
    );
    assert.ok(auditCode.includes('confirmUnlockIssueId'));
    assert.ok(auditCode.includes('isEffectivelyLocked'));
    assert.ok(auditCode.includes('onUnlockPolicyIssue'));
    assert.ok(auditCode.includes('onRelockPolicyIssue'));
    assert.ok(auditCode.includes('현장 수동 해제 확인'));

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('unlockedPolicyIssueIds'));
    assert.ok(panelCode.includes('handleUnlockPolicyIssue'));
    assert.ok(panelCode.includes('handleRelockPolicyIssue'));
    // Default auto-selection and Select All / Safe must still exclude policyLocked items
    assert.ok(panelCode.includes('activeReportIssues.filter((i) => !i.policyLocked)'));
    assert.ok(panelCode.includes('activeReportIssues.filter((i) => i.safeToBatch && !i.policyLocked)'));
  });

  it('TS-24-2: extracts Scan Profiles & 8-Domain Scope Selector into DiagnosticScopeConfigSection', () => {
    const scopePath = path.join(
      ROOT_DIR,
      'src',
      'components',
      'diagnostics',
      'DiagnosticScopeConfigSection.tsx'
    );
    assert.ok(fs.existsSync(scopePath));
    const scopeCode = fs.readFileSync(scopePath, 'utf8');
    assert.ok(scopeCode.includes('SCAN_DOMAINS_META'));
    assert.ok(scopeCode.includes('getDomainProbeSpecs'));
    assert.ok(scopeCode.includes('BookmarkPlus'));

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('<DiagnosticScopeConfigSection'));
    assert.ok(!panelCode.includes('getDomainProbeSpecs('));
    assert.ok(panelCode.split('\n').length < 4050);
  });
});

describe('TS-25: Offline hive JSON import & baseline comparison', () => {
  it('TS-25-1: validates wrapped/legacy hive JSON bundles, rejects bad inputs, and converts to baseline entry', () => {
    const sampleReport: OfflineHiveAuditReport = {
      targetDrive: 'D:',
      bootDrive: 'X:',
      mode: 'offline_mount',
      isWinPE: true,
      timestamp: '2026-12-20 09:00:00',
      durationMs: 980,
      osInfo: {
        productName: 'Windows 11 Enterprise',
        displayVersion: '24H2',
        currentBuild: '26100',
        ubr: '2605',
        editionId: 'Enterprise',
        activeControlSet: 'ControlSet001'
      },
      mountSummary: {
        systemMounted: true,
        softwareMounted: true,
        samProbed: true,
        unloadVerified: true
      },
      hiveFiles: [],
      checks: [
        {
          id: 'chk_wu',
          hive: 'SOFTWARE',
          labelKo: 'WU 정책',
          labelEn: 'WU Policy',
          keyPath: 'SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate',
          measuredKo: '잠금',
          measuredEn: 'Locked',
          status: 'warning'
        }
      ],
      findings: [
        {
          id: 'hive_safeboot_lock',
          hive: 'SYSTEM',
          severity: 'critical',
          titleKo: 'SafeBoot 잠금',
          titleEn: 'SafeBoot Lock',
          evidenceKo: 'Minimal',
          evidenceEn: 'Minimal',
          impactKo: '부팅 제한',
          impactEn: 'Restricted boot',
          repairActionId: 'fixSafeBootLock',
          repairLabelKo: '잠금 해제',
          repairLabelEn: 'Clear lock',
          offlineRepairable: true
        }
      ]
    };

    const wrappedJson = formatHiveAuditReportJson(sampleReport);
    const wrappedParsed = parseHiveAuditReportJson(wrappedJson);
    assert.equal(wrappedParsed.ok, true);
    assert.equal(wrappedParsed.isLegacyFormat, false);
    assert.equal(wrappedParsed.report?.targetDrive, 'D:');

    const legacyParsed = parseHiveAuditReportJson(JSON.stringify(sampleReport));
    assert.equal(legacyParsed.ok, true);
    assert.equal(legacyParsed.isLegacyFormat, true);

    assert.equal(parseHiveAuditReportJson('').ok, false);
    assert.equal(parseHiveAuditReportJson('{bad json').ok, false);
    assert.equal(
      parseHiveAuditReportJson(JSON.stringify({ schema: 'wrong-schema-v9', report: sampleReport })).ok,
      false
    );
    assert.equal(
      parseHiveAuditReportJson(JSON.stringify({ schema: HIVE_AUDIT_SCHEMA, report: {} })).ok,
      false
    );

    const baselineEntry = hiveReportToHistoryEntry(wrappedParsed.report!, 'Imported: D.json');
    assert.ok(baselineEntry.id.startsWith('imported-D-'));
    assert.ok(baselineEntry.timestamp.includes('Imported: D.json'));
    assert.deepEqual(baselineEntry.findingIds, ['hive_safeboot_lock']);

    const followup: OfflineHiveAuditReport = {
      ...sampleReport,
      timestamp: '2026-12-21 12:00:00',
      findings: []
    };
    const diff = computeHiveAuditDiff(followup, baselineEntry);
    assert.equal(diff.findingsDelta, -1);
    assert.deepEqual(diff.resolvedIds, ['hive_safeboot_lock']);
  });

  it('TS-25-2: wires JSON import controls and view/compare toggle into OfflineHiveAuditDrawer', () => {
    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'OfflineHiveAuditDrawer.tsx'),
      'utf8'
    );
    assert.ok(drawerCode.includes('parseHiveAuditReportJson'));
    assert.ok(drawerCode.includes('hiveReportToHistoryEntry'));
    assert.ok(drawerCode.includes('handleImportHiveJsonFile'));
    assert.ok(drawerCode.includes('JSON 불러오기'));
    assert.ok(drawerCode.includes('displayedReport'));
  });
});

describe('TS-26: Policy override audit trail in reports & RecoveryTab/PreviewModal extractions', () => {
  it('TS-26-1: persists policy override entries and annotates Markdown, HTML, CSV, and JSON exports', () => {
    clearPolicyLockOverrides();

    const unlocked = recordPolicyLockOverride({
      issueId: 'svc_wu_policy_blocked',
      titleKo: 'WSUS 정책 잠금',
      titleEn: 'WSUS Policy Locked',
      reportId: 'rpt_ov',
      action: 'unlocked',
      unlockedAt: '2026-12-21T09:15:30.000Z'
    });
    assert.equal(listPolicyLockOverrides().length, 1);

    const report: FullScanReport = {
      id: 'rpt_ov',
      timestamp: '2026-12-21T09:10:00.000Z',
      scanDepth: 'quick',
      selectedDomains: ['update_store'],
      isLiveRuntime: false,
      overallHealthScore: 85,
      totalChecks: 1,
      totalHealthy: 0,
      durationMs: 100,
      telemetry: {
        osCaption: 'Windows 11 Pro',
        osBuild: '26100',
        uptimeHours: 2,
        ramTotalGb: 16,
        ramUsedPercent: 35,
        cFreeGb: 120,
        cTotalGb: 500,
        cFreePercent: 24,
        pendingReboot: false
      },
      domainSummaries: [],
      bsodEvents: [],
      diagnosticEvents: [],
      rootCauseClusters: [],
      issues: [
        {
          id: 'svc_wu_policy_blocked',
          domain: 'update_store',
          severity: 'info',
          titleKo: 'WSUS 정책 잠금',
          titleEn: 'WSUS Policy Locked',
          evidenceKo: 'WUServer set',
          evidenceEn: 'WUServer set',
          impactKo: '관리 정책',
          impactEn: 'Managed policy',
          recommendedFixKey: 'fixWuReset',
          needsReboot: false,
          safeToBatch: false,
          policyLocked: true,
          policyLockReasonKo: '조직 GPO 관리 중',
          policyLockReasonEn: 'Managed by org GPO'
        }
      ]
    };

    const overrides = [unlocked];
    const md = formatDiagnosticReportMarkdown(report, true, null, overrides);
    assert.ok(md.includes('[POLICY OVERRIDDEN]'));
    assert.ok(md.includes('정책 잠금 수동 해제 감사 이력'));
    assert.ok(md.includes('2026-12-21 09:15:30'));

    const html = formatDiagnosticReportHtml(report, true, null, undefined, overrides);
    assert.ok(html.includes('정책 수동 해제됨'));
    assert.ok(html.includes('2026-12-21 09:15:30'));

    const csv = formatDiagnosticReportCsv(report, true, overrides);
    assert.ok(csv.includes('OVERRIDDEN (2026-12-21 09:15:30)'));

    const bundle = JSON.parse(buildPortableReportBundle(report, '0.20.0', null, overrides));
    assert.equal(bundle.policyOverrides.length, 1);
    assert.equal(bundle.policyOverrides[0].issueId, 'svc_wu_policy_blocked');

    clearPolicyLockOverrides();
    assert.equal(listPolicyLockOverrides().length, 0);
  });

  it('TS-26-2: extracts DiagnosticRecoveryTab and DiagnosticCommandPreviewModal from AutoDiagnosticsPanel', () => {
    const recoveryPath = path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticRecoveryTab.tsx');
    const modalPath = path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticCommandPreviewModal.tsx');
    assert.ok(fs.existsSync(recoveryPath));
    assert.ok(fs.existsSync(modalPath));

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('<DiagnosticRecoveryTab'));
    assert.ok(panelCode.includes('<DiagnosticCommandPreviewModal'));
    assert.ok(panelCode.includes('recordPolicyLockOverride'));
    assert.ok(panelCode.split('\n').length < 3850);
  });
});

describe('TS-27: Policy override audit log drawer & imported bundle override linkage', () => {
  it('TS-27-1: preserves policyOverrides when parsing wrapped JSON report bundles and filters invalid entries', () => {
    const sampleReport: FullScanReport = {
      id: 'rep-override-import',
      timestamp: '2026-12-21 10:00:00',
      scanDepth: 'quick',
      isLiveRuntime: false,
      selectedDomains: ['update_store'],
      overallHealthScore: 88,
      totalChecks: 5,
      totalHealthy: 4,
      durationMs: 900,
      telemetry: {
        osCaption: 'Windows 11 Pro',
        osBuild: '26100',
        uptimeHours: 2,
        ramTotalGb: 16,
        ramUsedPercent: 35,
        cFreeGb: 100,
        cTotalGb: 500,
        cFreePercent: 20,
        pendingReboot: false
      },
      domainSummaries: [],
      bsodEvents: [],
      diagnosticEvents: [],
      rootCauseClusters: [],
      issues: [
        {
          id: 'svc_wu_policy_blocked',
          domain: 'update_store',
          severity: 'info',
          titleKo: 'WSUS 정책 잠금',
          titleEn: 'WSUS Policy Locked',
          evidenceKo: 'WUServer set',
          evidenceEn: 'WUServer set',
          impactKo: '관리 정책',
          impactEn: 'Managed policy',
          recommendedFixKey: 'fixWuReset',
          needsReboot: false,
          safeToBatch: false,
          policyLocked: true,
          policyLockReasonKo: '조직 GPO 관리 중',
          policyLockReasonEn: 'Managed by org GPO'
        }
      ]
    };

    const validOverride = {
      issueId: 'svc_wu_policy_blocked',
      titleKo: 'WSUS 정책 잠금',
      titleEn: 'WSUS Policy Locked',
      unlockedAt: '2026-12-21 09:50:00',
      reportId: 'rep-override-import',
      action: 'unlocked' as const,
      policyReasonKo: '조직 GPO 관리 중',
      policyReasonEn: 'Managed by org GPO'
    };

    const raw = buildPortableReportBundle(sampleReport, '0.21.0', null, [validOverride]);
    const parsedObj = JSON.parse(raw);
    parsedObj.policyOverrides.push({ invalid: true });
    const parsed = parsePortableReportBundle(JSON.stringify(parsedObj));

    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.policyOverrides?.length, 1);
      assert.equal(parsed.policyOverrides?.[0].issueId, 'svc_wu_policy_blocked');
      assert.equal(parsed.policyOverrides?.[0].action, 'unlocked');
    }
  });

  it('TS-27-2: wires DiagnosticPolicyOverrideDrawer and imported override badge into UI', () => {
    const drawerPath = path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticPolicyOverrideDrawer.tsx');
    assert.ok(fs.existsSync(drawerPath));

    const drawerCode = fs.readFileSync(drawerPath, 'utf8');
    assert.ok(drawerCode.includes('actionFilter'));
    assert.ok(drawerCode.includes('sourceFilter'));
    assert.ok(drawerCode.includes('confirmClear'));
    assert.ok(drawerCode.includes('downloadOverrideCsv'));

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('<DiagnosticPolicyOverrideDrawer'));
    assert.ok(panelCode.includes('clearPolicyLockOverrides'));
    assert.ok(panelCode.includes('parsed.policyOverrides'));

    const auditViewCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticIssuesAuditView.tsx'),
      'utf8'
    );
    assert.ok(auditViewCode.includes('이전/리포트 해제 이력'));
  });
});

describe('TS-28: Offline hive CSV/HTML exports, history deletion & panel extractions', () => {
  it('TS-28-1: exports formula-safe UTF-8 BOM CSV and escaped HTML and deletes individual hive history entries', () => {
    clearHiveAuditHistory();
    const baseReport: OfflineHiveAuditReport = {
      targetDrive: 'D:',
      bootDrive: 'C:',
      mode: 'preview',
      isWinPE: false,
      timestamp: '2026-12-21 10:00:00',
      durationMs: 1200,
      osInfo: {
        productName: 'Windows 11 Pro',
        displayVersion: '24H2',
        currentBuild: '26100',
        ubr: '2033',
        editionId: 'Professional',
        activeControlSet: 'ControlSet001'
      },
      mountSummary: {
        systemMounted: true,
        softwareMounted: true,
        samProbed: true,
        unloadVerified: true
      },
      hiveFiles: [
        {
          name: 'SYSTEM',
          exists: true,
          sizeMb: 18.4,
          mountStatus: 'mounted_ok',
          hasDirtyLogs: false,
          regBackExists: true
        }
      ],
      checks: [
        {
          id: 'chk-1',
          hive: 'SYSTEM',
          labelKo: '=1+1 테스트',
          labelEn: '=1+1 Check',
          status: 'failed',
          measuredKo: '<script>alert(1)</script>',
          measuredEn: '<script>alert(1)</script>',
          keyPath: 'HKLM\\SYSTEM\\Test'
        }
      ],
      findings: [
        {
          id: 'f-hive-1',
          hive: 'SYSTEM',
          severity: 'critical',
          titleKo: '부팅 스토리지 비활성',
          titleEn: 'Boot storage disabled',
          evidenceKo: 'Start=4',
          evidenceEn: 'Start=4',
          impactKo: 'BSOD 0x7B 위험',
          impactEn: 'BSOD 0x7B risk',
          offlineRepairable: true,
          repairActionId: 'fixSafeBootLock',
          repairLabelKo: 'Start=0 복구',
          repairLabelEn: 'Restore Start=0'
        }
      ]
    };

    const e1 = recordHiveAuditHistory(baseReport);
    const e2 = recordHiveAuditHistory({ ...baseReport, timestamp: '2026-12-21 11:00:00', findings: [] });
    assert.equal(listHiveAuditHistory().length, 2);

    const diff = computeHiveAuditDiff({ ...baseReport, timestamp: '2026-12-21 11:00:00', findings: [] }, e1);
    const csvKo = formatHiveAuditReportCsv(baseReport, true, diff);
    assert.ok(csvKo.startsWith('\uFEFF'));
    assert.ok(csvKo.includes("'=1+1 테스트"));
    assert.ok(csvKo.includes('해결'));

    const csvEn = formatHiveAuditReportCsv(baseReport, false, diff);
    assert.ok(csvEn.includes('RESOLVED'));

    const html = formatHiveAuditReportHtml(baseReport, true, diff);
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('이전 점검 대비 변화'));

    const remaining = deleteHiveAuditHistoryEntry(e1.id);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, e2.id);

    clearHiveAuditHistory();
    assert.equal(listHiveAuditHistory().length, 0);
  });

  it('TS-28-2: wires CSV/HTML exports, history delete/clear confirm, and PreFlightBar/VerificationSummary extractions', () => {
    const hiveDrawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'OfflineHiveAuditDrawer.tsx'),
      'utf8'
    );
    assert.ok(hiveDrawerCode.includes('handleExportHiveCsv'));
    assert.ok(hiveDrawerCode.includes('handleExportHiveHtml'));
    assert.ok(hiveDrawerCode.includes('handleDeleteSelectedHiveBaseline'));
    assert.ok(hiveDrawerCode.includes('confirmClearHistory'));

    const preFlightPath = path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticPreFlightBar.tsx');
    const verifyPath = path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticVerificationSummary.tsx');
    assert.ok(fs.existsSync(preFlightPath));
    assert.ok(fs.existsSync(verifyPath));

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('<DiagnosticPreFlightBar'));
    assert.ok(panelCode.includes('<DiagnosticVerificationSummary'));
    assert.ok(panelCode.split('\n').length < 3650);
  });
});

describe('TS-29: Hive report formatter extraction, hive drawer filters & scan progress panel extraction', () => {
  it('TS-29-1: confirms offlineHiveReportFormatter extraction preserves re-exports and shrinks offlineHiveDiagnostics', () => {
    const formatterPath = path.join(ROOT_DIR, 'src', 'services', 'offlineHiveReportFormatter.ts');
    const hivePath = path.join(ROOT_DIR, 'src', 'services', 'offlineHiveDiagnostics.ts');
    assert.ok(fs.existsSync(formatterPath));

    const hiveCode = fs.readFileSync(hivePath, 'utf8');
    assert.ok(hiveCode.includes("from '@/services/offlineHiveReportFormatter'"));
    assert.ok(hiveCode.split('\n').length < 1950);
    assert.equal(HIVE_AUDIT_SCHEMA, 'ahbi-offline-hive-audit-v1');
    assert.equal(typeof formatHiveAuditReportMarkdown, 'function');
    assert.equal(typeof formatHiveAuditReportJson, 'function');
    assert.equal(typeof formatHiveAuditReportCsv, 'function');
    assert.equal(typeof formatHiveAuditReportHtml, 'function');
    assert.equal(typeof parseHiveAuditReportJson, 'function');
  });

  it('TS-29-2: wires hive search/status/abnormal-only filters and extracts DiagnosticScanProgressPanel', () => {
    const hiveDrawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'OfflineHiveAuditDrawer.tsx'),
      'utf8'
    );
    assert.ok(hiveDrawerCode.includes('hiveSearchQuery'));
    assert.ok(hiveDrawerCode.includes('hiveStatusFilter'));
    assert.ok(hiveDrawerCode.includes('abnormalOnly'));
    assert.ok(hiveDrawerCode.includes('filteredHiveChecks'));
    assert.ok(hiveDrawerCode.includes('filteredHiveFindings'));

    const progressPath = path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticScanProgressPanel.tsx');
    assert.ok(fs.existsSync(progressPath));

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('<DiagnosticScanProgressPanel'));
    assert.ok(panelCode.split('\n').length < 3500);
  });
});

describe('TS-30: Optional operator reason note for policy lock manual overrides', () => {
  it('TS-30-1: trims/clamps reasonNote, persists it, and includes it across MD, HTML, CSV, and JSON bundle exports', () => {
    clearPolicyLockOverrides();
    const longNote = `  긴급 보안 패치 확인 ${'x'.repeat(250)}`;
    const saved = recordPolicyLockOverride({
      issueId: 'svc_wu_policy_blocked',
      titleKo: 'WSUS 정책 잠금',
      titleEn: 'WSUS Policy Locked',
      reportId: 'rep-note-1',
      action: 'unlocked',
      reasonNote: longNote
    });

    assert.ok(saved.reasonNote);
    assert.equal(saved.reasonNote!.length, 200);
    assert.ok(saved.reasonNote!.startsWith('긴급 보안 패치 확인'));

    const report: FullScanReport = {
      id: 'rep-note-1',
      timestamp: '2026-12-21T10:30:00.000Z',
      scanDepth: 'quick',
      selectedDomains: ['update_store'],
      isLiveRuntime: false,
      overallHealthScore: 84,
      totalChecks: 1,
      totalHealthy: 0,
      durationMs: 100,
      telemetry: {
        osCaption: 'Windows 11 Pro',
        osBuild: '26100',
        uptimeHours: 2,
        ramTotalGb: 16,
        ramUsedPercent: 35,
        cFreeGb: 120,
        cTotalGb: 500,
        cFreePercent: 24,
        pendingReboot: false
      },
      domainSummaries: [],
      bsodEvents: [],
      diagnosticEvents: [],
      rootCauseClusters: [],
      issues: [
        {
          id: 'svc_wu_policy_blocked',
          domain: 'update_store',
          severity: 'info',
          titleKo: 'WSUS 정책 잠금',
          titleEn: 'WSUS Policy Locked',
          evidenceKo: 'WUServer set',
          evidenceEn: 'WUServer set',
          impactKo: '관리 정책',
          impactEn: 'Managed policy',
          recommendedFixKey: 'fixWuReset',
          needsReboot: false,
          safeToBatch: false,
          policyLocked: true,
          policyLockReasonKo: '조직 GPO 관리 중',
          policyLockReasonEn: 'Managed by org GPO'
        }
      ]
    };

    const md = formatDiagnosticReportMarkdown(report, true, null, [saved]);
    assert.ok(md.includes('긴급 보안 패치 확인'));

    const html = formatDiagnosticReportHtml(report, true, null, undefined, [saved]);
    assert.ok(html.includes('긴급 보안 패치 확인'));

    const csv = formatDiagnosticReportCsv(report, true, [saved]);
    assert.ok(csv.includes('긴급 보안 패치 확인'));

    const parsed = parsePortableReportBundle(buildPortableReportBundle(report, '0.22.0', null, [saved]));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.ok(parsed.policyOverrides?.[0].reasonNote?.startsWith('긴급 보안 패치 확인'));
    }

    clearPolicyLockOverrides();
  });

  it('TS-30-2: wires unlockReasonNote input and drawer search/CSV column', () => {
    const auditViewCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticIssuesAuditView.tsx'),
      'utf8'
    );
    assert.ok(auditViewCode.includes('unlockReasonNote'));
    assert.ok(auditViewCode.includes('사유 메모 (선택)'));

    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticPolicyOverrideDrawer.tsx'),
      'utf8'
    );
    assert.ok(drawerCode.includes('점검자 메모'));
    assert.ok(drawerCode.includes('entry.reasonNote'));
  });
});

describe('TS-31: Simple Mode default & Expert Mode toggle', () => {
  it('TS-31-1: defaults uiMode to simple, persists expert/simple switches, and normalizes invalid input', () => {
    const store = useAppStore.getState();
    assert.equal(store.uiMode, 'simple');

    store.setUiMode('expert');
    assert.equal(useAppStore.getState().uiMode, 'expert');
    assert.equal(safeStorage.getItem('ahbiyout_ui_mode'), 'expert');

    store.setUiMode('invalid' as 'simple');
    assert.equal(useAppStore.getState().uiMode, 'simple');
    assert.equal(safeStorage.getItem('ahbiyout_ui_mode'), 'simple');
  });

  it('TS-31-2: wires Simple/Expert toggle in header and gates expert controls across shell and panels', () => {
    const headerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'EngineerMenuBar.tsx'),
      'utf8'
    );
    assert.ok(headerCode.includes("setUiMode('simple')"));
    assert.ok(headerCode.includes("setUiMode('expert')"));
    assert.ok(headerCode.includes('간단'));
    assert.ok(headerCode.includes('전문가'));

    const appCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'App.tsx'), 'utf8');
    assert.ok(appCode.includes("uiMode === 'expert'"));
    assert.ok(appCode.includes('<CommandTerminal'));

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('isExpertMode'));
    assert.ok(panelCode.includes("resultsViewTab === 'recovery'"));
    assert.ok(panelCode.split('\n').length < 3250);

    const toolbarCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticHeaderToolbar.tsx'),
      'utf8'
    );
    assert.ok(toolbarCode.includes('전문가 도구 열기'));

    const extraCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'),
      'utf8'
    );
    assert.ok(extraCode.includes('isExpertMode'));
  });
});

describe('TS-32: Easy summary save, one-click print & HeaderToolbar/StabilizeCard extractions', () => {
  it('TS-32-1: formats readable plain-text summary including policy notes, diff, and no raw markdown headings', () => {
    const sampleReport: FullScanReport = {
      id: 'rep-easy-1',
      timestamp: '2026-12-22 10:00:00',
      scanDepth: 'quick',
      selectedDomains: ['update_store'],
      isLiveRuntime: true,
      overallHealthScore: 82,
      totalChecks: 10,
      totalHealthy: 9,
      durationMs: 420,
      telemetry: {
        osCaption: 'Windows 11 Home',
        osBuild: '26100',
        uptimeHours: 3,
        ramTotalGb: 16,
        ramUsedPercent: 41,
        cFreeGb: 150,
        cTotalGb: 500,
        cFreePercent: 30,
        pendingReboot: false
      },
      domainSummaries: [],
      bsodEvents: [],
      diagnosticEvents: [],
      rootCauseClusters: [],
      issues: [
        {
          id: 'wu_cache_dirty',
          domain: 'update_store',
          severity: 'warning',
          titleKo: '업데이트 캐시 정리 필요',
          titleEn: 'Update cache cleanup needed',
          evidenceKo: 'cache 420MB',
          evidenceEn: 'cache 420MB',
          impactKo: '업데이트 속도가 느려질 수 있습니다.',
          impactEn: 'Windows Updates may slow down.',
          recommendedFixKey: 'fixWuReset',
          needsReboot: true,
          safeToBatch: true,
          policyLocked: true
        }
      ]
    };

    const summaryKo = formatDiagnosticSummaryText(
      sampleReport,
      true,
      {
        baselineId: 'b1',
        baselineTimestamp: '2026-12-21 10:00:00',
        baselineScore: 76,
        scoreDelta: 6,
        issueDelta: 0,
        hasDetailedBaseline: true,
        resolvedIssues: [],
        newIssueIds: [],
        recurringIssueIds: ['wu_cache_dirty']
      },
      [
        {
          issueId: 'wu_cache_dirty',
          titleKo: '업데이트 캐시 정리 필요',
          titleEn: 'Update cache cleanup needed',
          reportId: 'rep-easy-1',
          action: 'unlocked',
          unlockedAt: '2026-12-22 10:05:00',
          reasonNote: '담당자 확인 완료'
        }
      ]
    );

    assert.ok(summaryKo.includes('AhBi_BaroFix PC 진단 쉬운 요약 보고서'));
    assert.ok(summaryKo.includes('82 / 100'));
    assert.ok(summaryKo.includes('업데이트 캐시 정리 필요'));
    assert.ok(summaryKo.includes('정책 수동 해제됨'));
    assert.ok(summaryKo.includes('담당자 확인 완료'));
    assert.ok(summaryKo.includes('점수 변화: +6점'));
    assert.ok(!summaryKo.includes('## '));
  });

  it('TS-32-2: extracts DiagnosticHeaderToolbar and DiagnosticStabilizeCard and wires easy save/print', () => {
    const toolbarPath = path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticHeaderToolbar.tsx');
    const stabilizePath = path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticStabilizeCard.tsx');
    assert.ok(fs.existsSync(toolbarPath));
    assert.ok(fs.existsSync(stabilizePath));

    const toolbarCode = fs.readFileSync(toolbarPath, 'utf8');
    assert.ok(toolbarCode.includes('쉬운 요약 저장'));
    assert.ok(toolbarCode.includes('onSaveEasySummary'));
    assert.ok(toolbarCode.includes('onPrintReport'));
    assert.ok(toolbarCode.includes('인쇄'));

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.includes('<DiagnosticHeaderToolbar'));
    assert.ok(panelCode.includes('<DiagnosticStabilizeCard'));
    assert.ok(panelCode.includes('handleSaveEasySummary'));
    assert.ok(panelCode.includes('handlePrintReport'));
    assert.ok(!panelCode.includes('window.open('));
    assert.ok(panelCode.split('\n').length < 3250);
  });
});

describe('TS-33: Enhanced multi-factor PC environment relationship engine', () => {
  it('TS-33-1: evaluates multi-AV conflict, BitLocker+managed/WinPE, reboot/disk/uptime cascades, hardware/VM/VPN/GPU/restore/legacy rules', () => {
    const complex = evaluateEnvironmentRelationships({
      deviceFormFactor: 'laptop',
      hasBattery: true,
      batteryHealthPct: 48,
      isDomainOrMdmManaged: true,
      domainOrTenantName: 'CORP.LOCAL',
      thirdPartyAvNames: ['AhnLab V3', 'ALYac (알약)'],
      thirdPartyFwNames: ['GlassWire'],
      virtualOrVpnAdapters: ['WireGuard Tunnel'],
      transientPnpCount: 2,
      disabledPnpCount: 1,
      pendingReboot: true,
      uptimeHours: 200,
      ramUsedPercent: 82,
      cFreeGb: 12,
      cFreePercent: 8,
      bitLockerStatus: 'On (Encrypted)',
      secureBoot: 'Off',
      tpmSummary: '',
      osBuild: '19045',
      gpuSummary: 'Intel Iris Xe Graphics | NVIDIA GeForce RTX 4060',
      shadowCopyCount: 0,
      isWinPE: true,
      isOfflineTarget: true,
      issueDomains: ['network_dns', 'update_store'],
      issueCount: 3,
      policyLockedCount: 1
    });

    const ids = new Set(complex.relationships.map((r) => r.id));
    assert.equal(complex.environmentRiskLevel, 'attention');
    assert.ok(ids.has('rel-multi-av-conflict'));
    assert.ok(!ids.has('rel-security-handoff'));
    assert.ok(ids.has('rel-managed-policy'));
    assert.ok(ids.has('rel-bitlocker-recovery'));
    assert.ok(ids.has('rel-pending-reboot-cascade'));
    assert.ok(ids.has('rel-storage-update-chain'));
    assert.ok(ids.has('rel-uptime-memory'));
    assert.ok(ids.has('rel-laptop-battery-wear'));
    assert.ok(ids.has('rel-virtual-vpn-network'));
    assert.ok(ids.has('rel-pnp-isolation'));
    assert.ok(ids.has('rel-hybrid-gpu'));
    assert.ok(ids.has('rel-no-restore-point'));
    assert.ok(ids.has('rel-legacy-win10-security'));
    assert.ok(complex.additionalNotes.some((n) => n.id === 'env-note-multi-av-conflict'));
    assert.ok(complex.additionalNotes.some((n) => n.id === 'env-note-storage-pressure'));
    assert.ok(complex.additionalNotes.some((n) => n.id === 'env-note-virtual-vpn'));

    const singleAvManaged = evaluateEnvironmentRelationships({
      deviceFormFactor: 'vm',
      hasBattery: false,
      isDomainOrMdmManaged: true,
      domainOrTenantName: 'Intune/MDM',
      thirdPartyAvNames: ['Bitdefender'],
      thirdPartyFwNames: [],
      virtualOrVpnAdapters: [],
      transientPnpCount: 0,
      disabledPnpCount: 0,
      cFreeGb: 180,
      cFreePercent: 60,
      uptimeHours: 8,
      ramUsedPercent: 35,
      shadowCopyCount: 2,
      issueDomains: [],
      issueCount: 0
    });
    assert.equal(singleAvManaged.environmentRiskLevel, 'managed');
    assert.ok(singleAvManaged.relationships.some((r) => r.id === 'rel-security-handoff'));
    assert.ok(singleAvManaged.relationships.some((r) => r.id === 'rel-vm-guest'));
    assert.ok(!singleAvManaged.relationships.some((r) => r.id === 'rel-no-restore-point'));
  });

  it('TS-33-2: wires relationships into live scanner, MD/HTML/Easy Summary formatters, and DiagnosticResultsSummaryView', () => {
    const report = buildFullScanReport(
      ['network_dns'],
      [
        {
          domain: 'network_dns',
          totalChecks: 2,
          healthyCount: 1,
          healthPercent: 50,
          checks: [],
          issues: [
            {
              id: 'net_dns_stale',
              domain: 'network_dns',
              severity: 'warning',
              titleKo: 'DNS 지연',
              titleEn: 'DNS Stale',
              evidenceKo: 'timeout',
              evidenceEn: 'timeout',
              impactKo: '웹 접속 지연',
              impactEn: 'Slow browsing',
              recommendedFixKey: 'flushDNS',
              needsReboot: false,
              safeToBatch: true
            }
          ],
          durationMs: 25
        }
      ],
      {
        osCaption: 'Windows 11 Pro',
        osBuild: '26100',
        uptimeHours: 250,
        ramTotalGb: 16,
        ramUsedPercent: 80,
        cFreeGb: 15,
        cTotalGb: 256,
        cFreePercent: 6,
        pendingReboot: true,
        boardModel: 'ASUS TUF',
        thirdPartyAvNames: ['AhnLab V3', 'McAfee'],
        virtualAdapters: ['WireGuard Tunnel'],
        shadowCopyCount: 0
      },
      'quick',
      true,
      50
    );

    assert.equal(report.environmentContext?.environmentRiskLevel, 'attention');
    assert.ok(report.environmentContext?.relationships && report.environmentContext.relationships.length >= 5);

    const md = formatDiagnosticReportMarkdown(report, true);
    assert.ok(md.includes('환경 관계 판정'));
    assert.ok(md.includes('복수 타사 백신 동시 감지'));

    const html = formatDiagnosticReportHtml(report, true);
    assert.ok(html.includes('PC 환경 관계 판정'));
    assert.ok(html.includes('재부팅 대기 상태 감지'));

    const summaryTxt = formatDiagnosticSummaryText(report, true);
    assert.ok(summaryTxt.includes('[PC 환경 관계 안내]'));
    assert.ok(summaryTxt.includes('시스템 볼륨 여유 공간 부족'));

    const scannerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'),
      'utf8'
    );
    assert.ok(scannerCode.includes('evaluateEnvironmentRelationships'));

    const summaryViewCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'),
      'utf8'
    );
    assert.ok(summaryViewCode.includes('environment-relationships-list'));
    assert.ok(summaryViewCode.includes('environment-risk-level-badge'));
  });
});

describe('TS-34: PC shop delivery inspection tab & printable customer handover certificate', () => {
  beforeEach(() => {
    resetTestEnvironment();
    clearDeliveryHistory();
  });

  it('TS-34-1: auto-fills specs & checklist from scan report, computes verdicts, persists shop profile & history', () => {
    const sampleReport = buildFullScanReport(
      ['network_dns'],
      [
        {
          domain: 'network_dns',
          totalChecks: 4,
          healthyCount: 4,
          healthPercent: 100,
          checks: [],
          issues: [],
          durationMs: 20
        }
      ],
      {
        osCaption: 'Windows 11 Pro',
        osDisplayVersion: '24H2',
        osBuild: '26100',
        osUbr: '2605',
        uptimeHours: 2,
        ramTotalGb: 32,
        ramUsedPercent: 22,
        ramSummary: '32GB DDR5',
        cFreeGb: 850,
        cTotalGb: 1000,
        cFreePercent: 85,
        cpuModel: 'AMD Ryzen 7 7800X3D',
        gpuSummary: 'NVIDIA GeForce RTX 4070 SUPER',
        boardModel: 'B650 TOMAHAWK',
        biosVersion: '1.A0',
        secureBoot: 'On',
        tpmSummary: 'TPM 2.0',
        shadowCopyCount: 1,
        pendingReboot: false
      },
      'quick',
      true,
      30
    );

    const baseChecklist = createDefaultDeliveryChecklist();
    const applied = applyScanReportToDeliveryDraft(baseChecklist, sampleReport);
    assert.ok(applied.specs.osLabel.includes('Windows 11 Pro'));
    assert.ok(applied.specs.cpuModel.includes('7800X3D'));
    assert.ok(applied.specs.storageSummary.includes('850 GB'));
    assert.equal(applied.linkedScan.overallHealthScore, 100);

    // Remaining pending items -> conditional until confirmed
    const partialVerdict = computeDeliveryVerdict(applied.checklist);
    assert.equal(partialVerdict.verdict, 'conditional');
    assert.ok(partialVerdict.pendingCount > 0);

    // Mark remaining as pass -> pass verdict
    const allPassChecklist = applied.checklist.map((item) => ({
      ...item,
      status: 'pass' as const
    }));
    const passVerdict = computeDeliveryVerdict(allPassChecklist);
    assert.equal(passVerdict.verdict, 'pass');
    assert.equal(passVerdict.passCount, 12);

    // Any fail item -> fail verdict
    const withFail = allPassChecklist.map((item, idx) =>
      idx === 0 ? { ...item, status: 'fail' as const } : item
    );
    assert.equal(computeDeliveryVerdict(withFail).verdict, 'fail');

    // Shop profile persistence
    saveShopProfile({
      ...createDefaultShopProfile(),
      shopName: '한빛컴퓨터 용산점',
      contactPhone: '02-1234-5678',
      technicianName: '김엔지니어',
      warrantyMonths: 24
    });
    const loadedShop = loadShopProfile();
    assert.equal(loadedShop.shopName, '한빛컴퓨터 용산점');
    assert.equal(loadedShop.warrantyMonths, 24);

    // History persistence & deletion
    const order = {
      ...createDefaultDeliveryOrder(),
      certificateNo: 'BF-20261222-TEST',
      customerName: '홍길동',
      remarks: '조립 및 설치 정상 완료 <script>alert(1)</script>'
    };
    const savedRec = saveDeliveryRecord({
      shop: loadedShop,
      order,
      specs: applied.specs,
      checklist: allPassChecklist,
      linkedScan: applied.linkedScan
    });
    assert.equal(listDeliveryHistory().length, 1);

    // Printable A4 HTML must escape XSS and include key certificate sections
    const html = formatDeliveryCertificateHtml(savedRec, true);
    assert.ok(html.includes('PC 조립 · 설치 출고 검수 확인서'));
    assert.ok(html.includes('출고 적합 · 이상 없음'));
    assert.ok(html.includes('한빛컴퓨터 용산점'));
    assert.ok(html.includes('홍길동'));
    assert.ok(html.includes('BF-20261222-TEST'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('@page { size: A4 portrait;'));

    // Plain-text summary
    const txt = formatDeliverySummaryText(savedRec, true);
    assert.ok(txt.includes('출고 적합 (이상 없음)'));
    assert.ok(txt.includes('AMD Ryzen 7 7800X3D'));
    assert.ok(txt.includes('24개월'));

    deleteDeliveryRecord(savedRec.id);
    assert.equal(listDeliveryHistory().length, 0);
  });

  it('TS-34-2: registers DeliveryReportTab in ExtraTab without window.open', () => {
    const tabCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'),
      'utf8'
    );
    assert.ok(tabCode.includes('formatDeliveryCertificateHtml'));
    assert.ok(tabCode.includes('formatDeliverySummaryText'));
    assert.ok(tabCode.includes('delivery-print-button'));
    assert.ok(!tabCode.includes('window.open('));

    const extraCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'),
      'utf8'
    );
    assert.ok(extraCode.includes("id: 'delivery'"));
    assert.ok(extraCode.includes('출고 검수서'));
    assert.ok(extraCode.includes('<DeliveryReportTab'));
    assert.ok(extraCode.includes('onReportChange={setLatestScanReport}'));
  });
});

describe('TS-35: Multi-storage device listing & Windows OS boot drive separation', () => {
  it('TS-35-1: parses multi-disk PowerShell JSON, flags & sorts OS disk first, and renders OS vs data drives in A4 HTML & TXT', () => {
    const rawPsOutput = JSON.stringify({
      disks: [
        {
          Number: 1,
          FriendlyName: 'Seagate BarraCuda 4TB',
          BusType: 'SATA',
          MediaType: 'HDD',
          PartitionStyle: 'GPT',
          Size: 4000787030016,
          IsBoot: false,
          HealthStatus: 'Healthy',
          SerialNumber: 'ST4000-001'
        },
        {
          Number: 0,
          FriendlyName: 'Samsung SSD 990 PRO 1TB',
          BusType: 'NVMe',
          MediaType: 'SSD',
          PartitionStyle: 'GPT',
          Size: 1000204886016,
          IsBoot: true,
          IsSystem: true,
          HealthStatus: 'Healthy',
          SerialNumber: 'S790-990PRO'
        },
        {
          Number: 2,
          FriendlyName: 'SK hynix P41 2TB',
          BusType: 'NVMe',
          MediaType: 'SSD',
          PartitionStyle: 'GPT',
          Size: 2000398934016,
          IsBoot: false,
          HealthStatus: 'Warning',
          SerialNumber: 'P41-002'
        }
      ],
      partitions: [
        { DiskNumber: 0, DriveLetter: null, Type: 'System', IsSystem: true },
        { DiskNumber: 0, DriveLetter: 'C', Type: 'Basic', IsBoot: true },
        { DiskNumber: 1, DriveLetter: 'D', Type: 'Basic', IsBoot: false },
        { DiskNumber: 2, DriveLetter: 'E', Type: 'Basic', IsBoot: false }
      ],
      volumes: [
        { DriveLetter: 'C', SizeRemaining: 700000000000 },
        { DriveLetter: 'D', SizeRemaining: 3800000000000 },
        { DriveLetter: 'E', SizeRemaining: 1900000000000 }
      ]
    });

    const parsed = parseStorageDevicesPayload(rawPsOutput, 'C:');
    assert.equal(parsed.length, 3);
    assert.equal(parsed[0].isOsDisk, true);
    assert.equal(parsed[0].model, 'Samsung SSD 990 PRO 1TB');
    assert.equal(parsed[0].mediaType, 'NVMe SSD');
    assert.equal(parsed[0].hasEfiSystem, true);
    assert.deepEqual(parsed[0].driveLetters, ['C:']);
    assert.equal(parsed[1].isOsDisk, false);
    assert.equal(parsed[1].mediaType, 'HDD');
    assert.deepEqual(parsed[1].driveLetters, ['D:']);
    assert.equal(parsed[2].mediaType, 'NVMe SSD');
    assert.equal(parsed[2].healthStatus, 'Warning');

    const summaryLine = formatStorageSummaryLine(parsed, true);
    assert.ok(summaryLine.includes('[Windows 설치]'));
    assert.ok(summaryLine.includes('추가 저장장치 2개'));

    const html = formatDeliveryCertificateHtml(
      {
        shop: createDefaultShopProfile(),
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'BF-MULTI-01' },
        specs: {
          osLabel: 'Windows 11 Pro',
          cpuModel: 'Ryzen 9',
          ramSummary: '64GB',
          gpuSummary: 'RTX 4090',
          boardModel: 'X670E',
          biosVersion: '1.0',
          storageSummary: summaryLine,
          securityPosture: 'SecureBoot On'
        },
        storageDevices: parsed,
        checklist: createDefaultDeliveryChecklist().map((c) => ({ ...c, status: 'pass' })),
        verdict: computeDeliveryVerdict(
          createDefaultDeliveryChecklist().map((c) => ({ ...c, status: 'pass' }))
        )
      },
      true
    );
    assert.ok(html.includes('저장장치 구성 및 Windows 설치 디스크 (3개 연결'));
    assert.ok(html.includes('Windows 설치됨'));
    assert.ok(html.includes('보조 / 데이터'));
    assert.ok(html.includes('Seagate BarraCuda 4TB'));
    assert.ok(html.includes('SK hynix P41 2TB'));

    const txt = formatDeliverySummaryText(
      {
        shop: createDefaultShopProfile(),
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'BF-MULTI-01' },
        specs: {
          osLabel: 'Windows 11 Pro',
          cpuModel: '',
          ramSummary: '',
          gpuSummary: '',
          boardModel: '',
          biosVersion: '',
          storageSummary: summaryLine,
          securityPosture: ''
        },
        storageDevices: buildPreviewStorageDevices(),
        checklist: createDefaultDeliveryChecklist(),
        verdict: computeDeliveryVerdict(createDefaultDeliveryChecklist())
      },
      true
    );
    assert.ok(txt.includes('[저장장치 상세 구성 (2개 · Windows 설치 디스크 별도 표시)]'));
    assert.ok(txt.includes('[★ Windows 설치됨]'));
    assert.ok(txt.includes('[보조 / 데이터]'));
  });

  it('TS-35-2: renders separate OS and additional storage sections in DeliveryReportTab', () => {
    const tabCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'),
      'utf8'
    );
    assert.ok(tabCode.includes('delivery-storage-devices-card'));
    assert.ok(tabCode.includes('delivery-os-storage-section'));
    assert.ok(tabCode.includes('delivery-extra-storage-section'));
    assert.ok(tabCode.includes('collectStorageDevicesForDelivery'));
    assert.ok(tabCode.includes('Windows 설치 디스크로 지정'));
  });
});

describe('TS-36: Delivery checklist presets & multi-status bulk actions', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-36-1: applies built-in presets, respects onlyPending, saves/deletes custom presets, and bulk updates statuses', () => {
    assert.equal(DELIVERY_CHECKLIST_PRESETS.length, 6);
    const base = createDefaultDeliveryChecklist().map((item) => ({
      ...item,
      autoMeasured: `measured:${item.id}`,
      note: item.id === 'hw_cpu_ram' ? '듀얼채널 확인' : undefined
    }));

    const osPreset = DELIVERY_CHECKLIST_PRESETS.find((p) => p.id === 'preset_os_reinstall')!;
    const afterOs = applyChecklistPreset(base, osPreset);
    assert.equal(afterOs.changedCount, 12);
    assert.equal(afterOs.checklist.find((i) => i.id === 'hw_cooling_bios')?.status, 'na');
    assert.equal(afterOs.checklist.find((i) => i.id === 'os_activation')?.status, 'pass');
    assert.equal(afterOs.checklist.find((i) => i.id === 'hw_cpu_ram')?.note, '듀얼채널 확인');
    assert.equal(afterOs.checklist.find((i) => i.id === 'os_activation')?.autoMeasured, 'measured:os_activation');

    const partial = base.map((item) =>
      item.id === 'net_lan_wifi' ? { ...item, status: 'fail' as const } : item
    );
    const noOsPreset = DELIVERY_CHECKLIST_PRESETS.find((p) => p.id === 'preset_no_os')!;
    const afterPartial = applyChecklistPreset(partial, noOsPreset, { onlyPending: true });
    assert.equal(afterPartial.checklist.find((i) => i.id === 'net_lan_wifi')?.status, 'fail');
    assert.equal(afterPartial.checklist.find((i) => i.id === 'hw_cpu_ram')?.status, 'pass');
    assert.equal(afterPartial.checklist.find((i) => i.id === 'os_install_clean')?.status, 'na');

    const withOnePass = base.map((item) =>
      item.id === 'hw_cpu_ram' ? { ...item, status: 'pass' as const } : item
    );
    const bulkNa = applyBulkChecklistStatus(withOnePass, 'na', 'pending');
    assert.equal(bulkNa.changedCount, 11);
    assert.equal(bulkNa.checklist.find((i) => i.id === 'hw_cpu_ram')?.status, 'pass');
    assert.equal(bulkNa.checklist.filter((i) => i.status === 'na').length, 11);

    const bulkFail = applyBulkChecklistStatus(withOnePass, 'fail', 'pending');
    assert.equal(bulkFail.changedCount, 11);
    assert.equal(computeDeliveryVerdict(bulkFail.checklist).verdict, 'fail');

    const bulkReset = applyBulkChecklistStatus(bulkFail.checklist, 'pending', 'all');
    assert.equal(bulkReset.changedCount, 12);
    assert.equal(bulkReset.checklist.every((i) => i.status === 'pending'), true);

    assert.equal(saveCustomChecklistPreset('   ', base), null);
    const saved = saveCustomChecklistPreset('게이밍 출고 표준', afterOs.checklist, 'new_build');
    assert.ok(saved);
    const listed = listCustomChecklistPresets();
    assert.equal(listed.length, 1);
    assert.equal(listed[0].nameKo, '게이밍 출고 표준');
    assert.equal(listed[0].statuses.hw_cooling_bios, 'na');
    assert.equal(deleteCustomChecklistPreset(saved!.id).length, 0);
  });

  it('TS-36-2: wires presets bar and multi-status bulk controls into DeliveryReportTab', () => {
    const tabCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'),
      'utf8'
    );
    assert.ok(tabCode.includes('delivery-bulk-action-bar'));
    assert.ok(tabCode.includes('delivery-bulk-status-select'));
    assert.ok(tabCode.includes('delivery-bulk-scope-select'));
    assert.ok(tabCode.includes('delivery-bulk-apply-button'));
    assert.ok(tabCode.includes('delivery-checklist-presets-bar'));
    assert.ok(tabCode.includes('DELIVERY_CHECKLIST_PRESETS'));
    assert.ok(tabCode.includes('applyBulkChecklistStatus'));
    assert.ok(tabCode.includes('saveCustomChecklistPreset'));
  });
});

describe('TS-37: Delivery checklist per-item note presets & smart default note filler', () => {
  it('TS-37-1: provides KO/EN presets for all 12 checklist items and fills empty notes without touching FAIL or custom notes', () => {
    const items = createDefaultDeliveryChecklist();
    assert.equal(items.length, 12);
    for (const item of items) {
      const ko = getChecklistItemNotePresets(item.id, true);
      const en = getChecklistItemNotePresets(item.id, false);
      assert.ok(ko.length >= 4, `Expected >=4 KO presets for ${item.id}`);
      assert.ok(en.length >= 4, `Expected >=4 EN presets for ${item.id}`);
    }
    assert.deepEqual(getChecklistItemNotePresets('non_existent', true), []);

    const draft = items.map((item) => {
      if (item.id === 'hw_cpu_ram') return { ...item, status: 'pass' as const, note: '직접 작성한 메모' };
      if (item.id === 'net_lan_wifi') return { ...item, status: 'fail' as const };
      if (item.id === 'hw_cooling_bios') return { ...item, status: 'na' as const };
      return { ...item, status: 'pass' as const };
    });

    const filled = fillDefaultChecklistNotes(draft, true, true);
    assert.equal(filled.filledCount, 10);
    assert.equal(filled.checklist.find((i) => i.id === 'hw_cpu_ram')?.note, '직접 작성한 메모');
    assert.equal(filled.checklist.find((i) => i.id === 'net_lan_wifi')?.note, undefined);
    assert.equal(filled.checklist.find((i) => i.id === 'hw_cooling_bios')?.note, '작업 대상 아님 (해당없음)');
    assert.equal(
      filled.checklist.find((i) => i.id === 'hw_storage')?.note,
      getChecklistItemNotePresets('hw_storage', true)[0]
    );
  });

  it('TS-37-2: wires per-item preset select, datalist autocomplete, and fill-default button in DeliveryReportTab', () => {
    const tabCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'),
      'utf8'
    );
    assert.ok(tabCode.includes('getChecklistItemNotePresets'));
    assert.ok(tabCode.includes('fillDefaultChecklistNotes'));
    assert.ok(tabCode.includes('note-preset-select-'));
    assert.ok(tabCode.includes('delivery-fill-default-notes-btn'));
    assert.ok(tabCode.includes('<datalist id={datalistId}>'));
  });
});

describe('TS-38: Remarks & warranty terms default save and reusable template library', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-38-1: saves/clears default remarks, persists long warranty terms (up to 1000 chars), and manages templates per kind', () => {
    assert.equal(loadDefaultRemarks(), '');
    assert.equal(saveDefaultRemarks('여분 케이블 및 매뉴얼 동봉'), '여분 케이블 및 매뉴얼 동봉');
    assert.equal(loadDefaultRemarks(), '여분 케이블 및 매뉴얼 동봉');
    assert.equal(saveDefaultRemarks('   '), '');
    assert.equal(loadDefaultRemarks(), '');

    const longWarranty = '보증'.repeat(320); // 640 chars (> old 500 cap)
    saveShopProfile({
      ...createDefaultShopProfile(),
      warrantyTermsKo: longWarranty
    });
    assert.equal(loadShopProfile().warrantyTermsKo.length, 640);

    assert.equal(saveDeliveryTextTemplate('remarks', '', '내용'), null);
    assert.equal(saveDeliveryTextTemplate('remarks', '라벨', '  '), null);

    const r1 = saveDeliveryTextTemplate('remarks', '케이블 동봉', '여분 SATA 케이블 동봉');
    const w1 = saveDeliveryTextTemplate('warranty', '부품별 제조사 보증', '출고 후 각 부품 제조사 규정 보증');
    assert.ok(r1 && w1);
    assert.equal(listDeliveryTextTemplates('remarks').length, 1);
    assert.equal(listDeliveryTextTemplates('warranty').length, 1);
    assert.equal(listDeliveryTextTemplates().length, 2);

    // Overwriting same label replaces instead of duplicating
    saveDeliveryTextTemplate('remarks', '케이블 동봉', 'SATA + 전원 케이블 동봉');
    assert.equal(listDeliveryTextTemplates('remarks').length, 1);
    assert.equal(listDeliveryTextTemplates('remarks')[0].content, 'SATA + 전원 케이블 동봉');

    deleteDeliveryTextTemplate(r1!.id);
    // Original r1 id was replaced by overwrite, deleting w1 leaves 1 remarks template
    assert.equal(deleteDeliveryTextTemplate(w1!.id).length, 1);
  });

  it('TS-38-2: wires save-default, template save/apply/delete, and reset prefill into DeliveryReportTab', () => {
    const tabCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'),
      'utf8'
    );
    assert.ok(tabCode.includes('delivery-remarks-warranty-card'));
    assert.ok(tabCode.includes('delivery-save-remarks-default-btn'));
    assert.ok(tabCode.includes('delivery-save-warranty-default-btn'));
    assert.ok(tabCode.includes('delivery-save-remarks-template-toggle'));
    assert.ok(tabCode.includes('delivery-save-warranty-template-toggle'));
    assert.ok(tabCode.includes('loadDefaultRemarks()'));
    assert.ok(tabCode.includes('saveDeliveryTextTemplate'));
  });
});

describe('TS-39: Delivery checklist item exclusion, restore & printout omission', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-39-1: excludes items from verdict, bulk actions, note fill, HTML & TXT reports, and persists defaults/presets', () => {
    const base = createDefaultDeliveryChecklist().map((item) => ({
      ...item,
      status: item.id === 'net_lan_wifi' ? ('fail' as const) : ('pass' as const)
    }));
    // Before excluding the failing item, verdict is fail
    assert.equal(computeDeliveryVerdict(base).verdict, 'fail');
    assert.equal(computeDeliveryVerdict(base).totalCount, 12);

    const excluded = toggleChecklistItemExcluded(base, 'net_lan_wifi', true);
    assert.equal(getActiveChecklistItems(excluded).length, 11);
    const v = computeDeliveryVerdict(excluded);
    assert.equal(v.verdict, 'pass');
    assert.equal(v.totalCount, 11);
    assert.equal(v.failCount, 0);

    // Bulk status & default note fill skip excluded items
    const bulk = applyBulkChecklistStatus(excluded, 'na', 'all');
    assert.equal(bulk.changedCount, 11);
    assert.equal(bulk.checklist.find((i) => i.id === 'net_lan_wifi')?.status, 'fail');

    const filled = fillDefaultChecklistNotes(excluded, true, true);
    assert.equal(filled.filledCount, 11);
    assert.equal(filled.checklist.find((i) => i.id === 'net_lan_wifi')?.note, undefined);

    // HTML & TXT omit excluded item
    const html = formatDeliveryCertificateHtml(
      {
        shop: createDefaultShopProfile(),
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'BF-EXC-01' },
        specs: {
          osLabel: 'Win 11',
          cpuModel: '',
          ramSummary: '',
          gpuSummary: '',
          boardModel: '',
          biosVersion: '',
          storageSummary: '',
          securityPosture: ''
        },
        checklist: excluded,
        verdict: v
      },
      true
    );
    assert.ok(!html.includes('유선 LAN / Wi-Fi 인터넷 연결 정상'));
    assert.ok(html.includes('CPU · RAM · 메인보드 정상 인식'));

    const txt = formatDeliverySummaryText(
      {
        shop: createDefaultShopProfile(),
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'BF-EXC-01' },
        specs: {
          osLabel: 'Win 11',
          cpuModel: '',
          ramSummary: '',
          gpuSummary: '',
          boardModel: '',
          biosVersion: '',
          storageSummary: '',
          securityPosture: ''
        },
        checklist: excluded,
        verdict: v
      },
      true
    );
    assert.ok(!txt.includes('유선 LAN / Wi-Fi 인터넷 연결 정상'));

    // Persist excluded defaults & restore all
    assert.deepEqual(saveExcludedChecklistItemIds(['net_lan_wifi', 'invalid_id']), ['net_lan_wifi']);
    assert.deepEqual(loadExcludedChecklistItemIds(), ['net_lan_wifi']);
    const applied = applyExcludedIdsToChecklist(createDefaultDeliveryChecklist(), loadExcludedChecklistItemIds());
    assert.equal(applied.find((i) => i.id === 'net_lan_wifi')?.excluded, true);
    assert.equal(getActiveChecklistItems(restoreAllExcludedChecklistItems(applied)).length, 12);

    // Custom preset captures excludedIds and restores them
    const preset = saveCustomChecklistPreset('유선 제외 출고', excluded, 'new_build');
    assert.deepEqual(preset?.excludedIds, ['net_lan_wifi']);
    const reloadedPreset = listCustomChecklistPresets()[0];
    const reapplied = applyChecklistPreset(createDefaultDeliveryChecklist(), reloadedPreset);
    assert.equal(reapplied.checklist.find((i) => i.id === 'net_lan_wifi')?.excluded, true);
  });

  it('TS-39-2: wires exclude buttons, recovery bar, and default-exclusion persistence into DeliveryReportTab', () => {
    const tabCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'),
      'utf8'
    );
    assert.ok(tabCode.includes('delivery-excluded-items-bar'));
    assert.ok(tabCode.includes('exclude-item-btn-'));
    assert.ok(tabCode.includes('restore-item-btn-'));
    assert.ok(tabCode.includes('delivery-restore-all-excluded-btn'));
    assert.ok(tabCode.includes('delivery-save-excluded-btn'));
    assert.ok(tabCode.includes('loadExcludedChecklistItemIds'));
  });
});

describe('TS-40: Delivery certificate PDF export, A4 print CSS & sandboxed preview modal', () => {
  it('TS-40-1: sanitizes PDF filenames and emits crisp A4 print CSS in formatDeliveryCertificateHtml', () => {
    const koName = buildDeliveryPdfFilename(
      {
        inspectionDate: '2026-12-22',
        customerName: '홍길동 / A:B*?"<>|',
        certificateNo: 'BF-20261222-001'
      },
      true
    );
    assert.ok(koName.startsWith('출고검수서_20261222_'));
    assert.ok(koName.endsWith('.pdf'));
    assert.ok(!/[\\/:*?"<>|]/.test(koName));
    assert.ok(koName.includes('BF-20261222-001'));

    const enName = buildDeliveryPdfFilename(
      {
        inspectionDate: '2026-12-22',
        customerName: 'Alice Kim',
        certificateNo: 'BF-EN-99'
      },
      false
    );
    assert.equal(enName, 'PC_Delivery_Report_20261222_Alice_Kim_BF-EN-99.pdf');

    const checklist = createDefaultDeliveryChecklist();
    const html = formatDeliveryCertificateHtml(
      {
        shop: { ...createDefaultShopProfile(), warrantyTermsKo: '1년 무상\n소모품 제외' },
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'BF-PDF-01' },
        specs: {
          osLabel: 'Windows 11 Pro',
          cpuModel: 'Core i5',
          ramSummary: '32GB',
          gpuSummary: 'RTX 4060',
          boardModel: 'B760',
          biosVersion: 'F1',
          storageSummary: '1TB NVMe',
          securityPosture: 'Secure Boot / TPM 2.0'
        },
        checklist,
        verdict: computeDeliveryVerdict(checklist)
      },
      true
    );

    assert.ok(html.includes('@page { size: A4 portrait;'));
    assert.ok(html.includes('print-color-adjust: exact;'));
    assert.ok(html.includes('-webkit-print-color-adjust: exact;'));
    assert.ok(html.includes('break-inside: avoid;'));
    assert.ok(html.includes('thead { display: table-header-group; }'));
    assert.ok(html.includes('white-space: pre-wrap;'));
  });

  it('TS-40-2: wires secure Electron printToPDF IPC, systemApi fallback, and sandboxed preview modal in DeliveryReportTab', () => {
    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainCode.includes("ipcMain.handle('export-html-to-pdf'"));
    assert.ok(mainCode.includes('printToPDF('));
    assert.ok(mainCode.includes('javascript: false'));
    assert.ok(mainCode.includes("pageSize: 'A4'"));

    const preloadCode = fs.readFileSync(path.join(ROOT_DIR, 'preload.js'), 'utf8');
    assert.ok(preloadCode.includes("exportHtmlToPdf: (data) => ipcRenderer.invoke('export-html-to-pdf', data)"));

    const apiCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    assert.ok(apiCode.includes('exportHtmlToPdf: async'));
    assert.ok(apiCode.includes('fallbackToPrint: true'));

    const tabCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    assert.ok(tabCode.includes('delivery-preview-button'));
    assert.ok(tabCode.includes('delivery-export-pdf-button'));
    assert.ok(tabCode.includes('delivery-preview-modal'));
    assert.ok(tabCode.includes('sandbox=""'));
    assert.ok(!tabCode.includes('window.open'));
  });
});



