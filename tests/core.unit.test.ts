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
  formatDiagnosticReportMarkdown,
  getDomainProbeSpecs,
  getProbeCountSummary,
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
import {
  applyPolicyLocksToIssues,
  classifyPnpFaultDevices,
  detectKnownThirdPartyAvFromList,
  detectKnownThirdPartyFwFromList,
  evaluatePolicyEnvironment,
  evaluateSecurityEnvironment,
  filterVirtualVpnAdapterNames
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
  buildDriverEnumScript,
  buildEfiBcdAuditScript,
  buildEfiBcdRebuildScript,
  buildRemoveDriverScript,
  enumerateThirdPartyDrivers,
  extractBsodSuspectKeywords,
  matchSuspectDrivers,
  parseDismDriversOutput,
  parsePnpUtilDriversOutput,
  removeThirdPartyDriver,
  resetPreviewDriverState,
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





