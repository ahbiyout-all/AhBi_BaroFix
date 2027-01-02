import './setupEnv';
import { resetTestEnvironment } from './setupEnv';

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { escapePsString, getPowerShellCommandForAction } from '@/services/powerShellCommands';
import {
  analyzeLongTaskFailure,
  appendLiveLogLines,
  buildStreamingDismScript,
  buildStreamingMasterRepairScript,
  buildStreamingScriptForFix,
  buildStreamingSfcScript,
  detectStepMarker,
  extractProgressPercent,
  formatElapsedDuration,
  isLongStreamingFixKey
} from '@/services/longTaskProgressService';
import {
  filterDeliveryHistory,
  filterInboxReports,
  normalizeSearchDigits
} from '@/services/deliveryHistorySearch';
import {
  estimateHeavyCheckTimeImpact as estimateHeavyCheckTimeImpactDirect,
  estimateScanDurationRange as estimateScanDurationRangeDirect
} from '@/services/scanDurationEstimator';
import {
  DEFAULT_REPAIR_PRICE_PRESETS,
  applyRepairPricePresetToItems,
  buildCustomPrintPdfFilename,
  buildTemplateDraftFromReceivedReport,
  calculateRepairTotal,
  createDefaultCustomPrintTemplate,
  createDefaultRepairPricePresets,
  createPricePresetFromRepairItem,
  formatCustomDeliveryCertificateHtml,
  formatCustomRepairReceiptHtml,
  loadCustomPrintTemplate,
  normalizeCustomPrintTemplate,
  saveCustomPrintTemplate,
  summarizeRepairTotals,
  syncShopFieldsToCustomTemplateStorage
} from '@/services/printTemplateService';
import {
  ALTERNATIVE_FIX_MAP,
  buildOneClickRecoveryGuide,
  clearFixExecutionFailure,
  diagnoseFixFailure,
  extractDiagnosticErrorCode,
  getAlternativeFixPlan,
  getAlternativeFixesForKey,
  getFixExecutionFailure,
  getLatestFixExecutionFailure,
  recordFixExecutionFailure,
  recordRawCommandFailure,
  resetFixExecutionFailures,
  resolveFixExecutionResult
} from '@/services/fixFailureDiagnosisService';
import {
  HISTORICAL_FILE_LOG_ISSUE_IDS,
  REMEDIATION_BASELINE_RESET_EVENT,
  STATE_CACHE_TARGETS,
  appendTriedFixKeyToRecurrence,
  applyPostRebootAuditToBaseline,
  buildIssueEvidenceFingerprint,
  buildStateCacheKey,
  buildVerificationAudit,
  clearAllPostRebootRecurrencesFromBaseline,
  clearRemediationBaseline,
  computeStableStateHash,
  emitRemediationBaselineReset,
  evaluatePostRebootEscalation,
  filterAutoSelectableIssuesAfterReboot,
  listPostRebootRecurrences,
  partitionBatchIssuesForLoopGuard,
  getEffectiveDomainEventCutoff,
  getRemediationBaselineSummary,
  hydrateRemediationBaselineFromDisk,
  isHistoricalFileLogIssueId,
  pickNextUntriedAlternativeFixKey,
  readRemediationBaseline,
  reconcileDomainResultWithBaselineCache,
  recordFixAppliedBaseline,
  recordFixAppliedBaselineAndPersist,
  recordIssueStateAfterFixAndPersist,
  recordPostRebootBaselineCutoff,
  recordPostRebootBaselineCutoffAndPersist,
  removePostRebootRecurrenceFromBaseline
} from '@/services/remediationBaselineService';
import {
  ALL_SCAN_DOMAIN_IDS,
  DOMAIN_SCAN_TIMEOUT_MS,
  applyCrossDomainFalsePositiveGuards,
  buildDetailedErrorSummaryText,
  buildFullScanReport,
  computeScanWorkerConcurrency,
  createDomainTimeoutResult,
  deduplicateScanIssues,
  estimateHeavyCheckTimeImpact,
  estimateScanDurationRange,
  formatDiagnosticReportCsv,
  formatDiagnosticReportMarkdown,
  getDomainProbeSpecs,
  getProbeCountSummary,
  BSOD_STOP_CODE_CATALOG,
  PREVIEW_PROBE_SPECS,
  normalizeScanDomainList,
  orderScanDomainsForThroughput,
  runWindowsAutoScan,
  summarizeProbeFailures,
  type FullScanReport,
  type ScanIssue
} from '@/services/windowsAutoScanner';
import {
  CATALOG_SAFETY_PRESETS,
  filterAndRankCatalogEntries,
  getCatalogPresetCounts,
  getRecommendedCatalogFixes,
  matchesCatalogSafetyPreset,
  scoreCatalogEntryMatch
} from '@/services/fixCatalogIntelligence';
import {
  EXTENDED_LOG_PREVIEW_SPECS,
  EXTENDED_LOG_PROBES,
  buildExtendedLogOfflineCmdParts,
  mapExtendedLogDataToResults,
  parseBlueBoxLogText,
  parseCompatDataXml,
  parseDismLogText,
  parseExtendedLogOfflineCmdBundle,
  parseNetSetupLogText,
  parseNtbtlogText,
  parsePowerCfgReportHtml,
  parseReportWerText,
  parseSetupActLogText,
  parseSrtTrailText,
  sanitizeWinDrivePrefix
} from '@/services/windowsLogDiagnosticsService';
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
  HOME_TOOL_FALLBACK_CATALOG,
  buildHardenedDismScript,
  buildHardenedSfcScript,
  buildRegistryBackupScript,
  detectHomeToolFallback,
  evaluateFixPreflight,
  extractRegistryKeysFromCommand,
  getContextualFixCommandSpec,
  isFixSupportedOffline
} from '@/services/fixCommandCatalog';
import {
  bootstrapSystemEnv,
  clearCachedBootstrapData,
  isWindowsHomeEditionId,
  isWindowsHomeFromCaption,
  refreshDetectedWindowsDrives
} from '@/services/systemBootstrapper';
import {
  REBOOT_RESUME_RUNONCE_NAME,
  REBOOT_RESUME_STARTUP_SHIM_NAME,
  REBOOT_RESUME_STORAGE_KEY,
  REBOOT_RESUME_TASK_NAME,
  createFallbackPostRebootResumeSession,
  getStartupPostRebootCandidate,
  normalizeRebootResumeSession,
  readLocalResumeSession,
  registerPostRebootAutoLaunch,
  unregisterPostRebootAutoLaunch,
  doesFixRequireReboot
} from '@/services/rebootResumeService';
import { HELP_DATA } from '@/constants/helpData';
import {
  APPX_REPAIR_PS_TIMEOUT_MS,
  LONG_RUNNING_PS_TIMEOUT_MS,
  DISM_PS_TIMEOUT_MS,
  MASTER_REPAIR_PS_TIMEOUT_MS,
  getPowerShellTimeoutMs
} from '@/services/systemApi';
import {
  orderBatchIssuesForRemediation,
  shouldCheckpointBeforeServicing
} from '@/services/batchRemediationOrder';
import {
  WIZARD_SYNC_HISTORY_STORAGE_KEY,
  WIZARD_SYNC_HISTORY_LIMIT,
  BUILTIN_WIZARD_SEED_ISSUES,
  loadWizardSyncHistory,
  appendWizardSyncHistory,
  clearWizardSyncHistory,
  filterWizardSyncHistory,
  exportWizardSyncHistoryCsv,
  exportWizardSyncHistoryJson,
  getWizardKnowledgeStats,
  matchWizardIssuesForFixKey
} from '@/services/wizardKnowledgeService';
import {
  buildCustomerRepairSummary,
  buildPostRebootRecurrenceReportText,
  BUILTIN_CUSTOMER_REMARK_PRESETS
} from '@/services/repairComparisonSummary';
import {
  AUTO_RESCAN_AFTER_LONG_TASK_KEY,
  loadAutoRescanPreference,
  saveAutoRescanPreference
} from '@/services/longTaskProgressService';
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
  buildOfflineHiveRepairSpec,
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
  HOME_OFFICE_EXCLUSION_CATALOG,
  MAX_FILTER_STATS_HISTORY,
  addCustomExclusionEntry,
  autoRegisterFalsePositiveExceptions,
  buildCategoryRuleBreakdownChartData,
  buildCumulativeFilterTrendChartData,
  buildTopFilteredItemsChartData,
  classifyIssuesForHomeOffice,
  clearAutoRegisteredExceptions,
  clearCustomExclusionEntries,
  clearFilteredExclusionStats,
  evaluateHomeOfficeIssueExclusion,
  exportHomeOfficeSyncBundle,
  filterStatsByRange,
  formatExceptionStatsCsv,
  getEffectiveHomeOfficeExcludedIds,
  getHomeOfficeExclusionDisplayMeta,
  getHomeOfficeExclusionMeta,
  inferExclusionCategoryFromDomain,
  isProtectedCriticalIssueId,
  loadHomeOfficeExclusionPrefs,
  mergeSyncedHomeOfficePayload,
  recordFilteredExclusionStats,
  registerDetectedIssueAsManualException,
  registerDetectedIssuesBatch,
  removeAutoRegisteredException,
  removeCustomExclusionEntry,
  resetHomeOfficeExclusionPrefs,
  setAutoRegisterHighFp,
  setHomeOfficeProfile,
  toggleHomeOfficeRule
} from '@/services/homeOfficeExclusionService';
import {
  DELIVERY_CHECKLIST_PRESETS,
  DeliveryNumberRule,
  advanceNumberIfMatches,
  applyBulkChecklistStatus,
  applyChecklistPreset,
  applyExcludedIdsToChecklist,
  applyScanReportToDeliveryDraft,
  buildPartSerialRowsFromDeliveryData,
  buildPreviewHardwarePartSerials,
  buildPreviewStorageDevices,
  buildDeliveryExportFilename,
  buildDeliveryPdfFilename,
  createDefaultFilenameRule,
  formatDeliveryFilenameByRule,
  loadDeliveryFilenameRule,
  parseHardwarePartSerialsPayload,
  previewDeliveryFilename,
  clearDeliveryHistory,
  computeDeliveryVerdict,
  createDefaultDeliveryChecklist,
  createDefaultDeliveryOrder,
  createDefaultNumberingRules,
  createDefaultShopProfile,
  deleteCustomChecklistPreset,
  deleteDeliveryRecord,
  deleteDeliveryTextTemplate,
  fillDefaultChecklistNotes,
  filterOutUsbStorageDevices,
  formatDeliveryCertificateHtml,
  formatDeliverySummaryText,
  formatNumberByRule,
  formatStorageSummaryLine,
  getActiveChecklistItems,
  getChecklistItemNotePresets,
  isUsbStorageDevice,
  issueNextNumber,
  listCustomChecklistPresets,
  listDeliveryHistory,
  listDeliveryTextTemplates,
  loadDefaultRemarks,
  loadDeliveryNumberingRules,
  loadExcludedChecklistItemIds,
  loadShopProfile,
  parseStorageDevicesPayload,
  previewNextNumber,
  resetDeliveryNumberingRules,
  restoreAllExcludedChecklistItems,
  sanitizeHardwareSerial,
  sanitizeShopImageDataUrl,
  saveCustomChecklistPreset,
  saveDefaultRemarks,
  saveDeliveryNumberingRules,
  saveDeliveryRecord,
  saveDeliveryTextTemplate,
  saveExcludedChecklistItemIds,
  saveShopProfile,
  toggleChecklistItemExcluded
} from '@/services/deliveryInspectionService';
import {
  buildDeliveryServerPayload,
  buildDiagnosticServerPayload,
  buildServerBaseUrl,
  clearPendingServerQueue,
  enqueuePendingServerReport,
  formatServerRecordsCsv,
  getSessionPairingKey,
  loadPendingServerQueue,
  loadServerEndpoint,
  removePendingServerQueueItem,
  saveServerEndpoint,
  setSessionPairingKey,
  testReportServerEndpoint,
  validateServerHost
} from '@/services/reportServerService';
import {
  buildExternalToolLaunchSpec,
  normalizeOfflineDrive
} from '@/services/externalRunnerService';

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

  it('TS-03-1: probe counts strictly match 49 quick / 110 deep / 108 skipHeavy', () => {
    assert.deepEqual(getProbeCountSummary(false), { quick: 49, deep: 110 });
    assert.deepEqual(getProbeCountSummary(true), { quick: 49, deep: 108 });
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
    assert.equal(deepEst.probeCount, 110);
    assert.equal(skipHeavyEst.probeCount, 108);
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
    assert.equal(deepReport.totalChecks, 110);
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
    assert.ok(rebuildPs.includes('bcdedit.exe /store "$existingBcd" /export'));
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

  it('TS-20-3: confirms bsodStopCodeCatalog and previewProbeCatalog extractions preserve re-exports and 49/110 counts', () => {
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, 'src', 'services', 'bsodStopCodeCatalog.ts'))
    );
    assert.ok(
      fs.existsSync(path.join(ROOT_DIR, 'src', 'services', 'previewProbeCatalog.ts'))
    );
    assert.ok(Object.keys(BSOD_STOP_CODE_CATALOG).length >= 30);
    assert.equal(PREVIEW_PROBE_SPECS.filter((s) => !s.deepOnly).length, 49);
    assert.equal(PREVIEW_PROBE_SPECS.length, 110);
    assert.deepEqual(getProbeCountSummary(false), { quick: 49, deep: 110 });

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
    assert.equal(appCode.includes('CommandTerminal'), false);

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
    const tabsBarCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'extra', 'ExtraFeatureTabsBar.tsx'),
      'utf8'
    );
    assert.ok(extraCode.includes('ExtraFeatureTabsBar'));
    assert.ok(tabsBarCode.includes("id: 'delivery'"));
    assert.ok(tabsBarCode.includes('출고 검수서'));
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

  it('TS-35-2: renders separate OS and additional storage sections in DeliveryReportTab & DeliveryStorageSection', () => {
    const tabCode =
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'delivery', 'DeliveryStorageSection.tsx'), 'utf8');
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

  it('TS-36-2: wires presets bar and multi-status bulk controls into DeliveryReportTab & DeliveryChecklistSection', () => {
    const tabCode =
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'delivery', 'DeliveryChecklistSection.tsx'), 'utf8');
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

  it('TS-37-2: wires per-item preset select, datalist autocomplete, and fill-default button in DeliveryReportTab & DeliveryChecklistSection', () => {
    const tabCode =
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'delivery', 'DeliveryChecklistSection.tsx'), 'utf8');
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

  it('TS-39-2: wires exclude buttons, recovery bar, and default-exclusion persistence into DeliveryReportTab & DeliveryChecklistSection', () => {
    const tabCode =
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'delivery', 'DeliveryChecklistSection.tsx'), 'utf8');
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

describe('TS-41: Report server IP settings, client sender queue & install-only sharded gzip receiver', () => {
  beforeEach(() => {
    resetTestEnvironment();
    clearPendingServerQueue();
    setSessionPairingKey('');
  });

  it('TS-41-1: validates server IP/host, persists endpoint without storing pairing key in localStorage, manages queue, and builds formula-safe CSV', () => {
    assert.equal(validateServerHost('192.168.0.10').valid, true);
    assert.equal(validateServerHost('shop-server.local').valid, true);
    assert.equal(validateServerHost('http://192.168.0.10').valid, false);
    assert.equal(validateServerHost('169.254.169.254').valid, false);
    assert.equal(validateServerHost('999.0.0.1').valid, false);

    const saved = saveServerEndpoint({ host: '192.168.10.25', port: 47820, senderLabel: 'Bench 1' });
    assert.equal(buildServerBaseUrl(saved), 'http://192.168.10.25:47820');
    assert.equal(loadServerEndpoint().host, '192.168.10.25');

    setSessionPairingKey('shop-secret-key');
    assert.equal(getSessionPairingKey(), 'shop-secret-key');
    const rawStored = safeStorage.getItem('ahbi_report_server_endpoint_v1') || '';
    assert.ok(!rawStored.includes('shop-secret-key'));

    const checklist = createDefaultDeliveryChecklist();
    const deliveryPayload = buildDeliveryServerPayload(
      {
        shop: createDefaultShopProfile(),
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'BF-SRV-01', customerName: '김고객' },
        specs: {
          osLabel: 'Win 11',
          cpuModel: 'i5-14600K',
          ramSummary: '32GB',
          gpuSummary: 'RTX 4070',
          boardModel: 'B760',
          biosVersion: 'F2',
          storageSummary: '1TB NVMe',
          securityPosture: 'TPM 2.0'
        },
        checklist,
        verdict: computeDeliveryVerdict(checklist)
      },
      true,
      'Bench 1'
    );
    assert.equal(deliveryPayload.kind, 'delivery');
    assert.equal(deliveryPayload.recordKey, 'delivery:BF-SRV-01');

    // Enqueue deduplicates by kind+recordKey
    enqueuePendingServerReport(deliveryPayload, 'offline');
    const q = enqueuePendingServerReport(deliveryPayload, 'timeout');
    assert.equal(q.length, 1);
    assert.equal(q[0].attempts, 2);
    assert.equal(removePendingServerQueueItem(q[0].queueId).length, 0);
    assert.equal(loadPendingServerQueue().length, 0);

    const diagPayload = buildDiagnosticServerPayload(
      {
        id: 'scan_srv_1',
        timestamp: '2026-12-22T00:00:00.000Z',
        scanDepth: 'quick',
        selectedDomains: ['update_store'],
        isLiveRuntime: false,
        overallHealthScore: 92,
        totalChecks: 10,
        totalHealthy: 9,
        durationMs: 250,
        telemetry: {
          osCaption: 'Windows 11 Pro',
          osBuild: '26100',
          uptimeHours: 2,
          ramTotalGb: 32,
          ramUsedPercent: 30,
          cFreeGb: 200,
          cTotalGb: 500,
          cFreePercent: 40,
          pendingReboot: false
        },
        domainSummaries: [],
        bsodEvents: [],
        diagnosticEvents: [],
        rootCauseClusters: [],
        issues: []
      },
      true
    );
    assert.equal(diagPayload.kind, 'diagnostic');
    assert.equal(diagPayload.verdict, 'pass');

    const csv = formatServerRecordsCsv(
      [
        {
          id: 'r_1',
          shard: '2026-12',
          kind: 'delivery',
          recordKey: 'delivery:BF-1',
          revision: 1,
          receivedAt: '2026-12-22T02:00:00.000Z',
          sourceIp: '192.168.0.5',
          title: '=SUM(A1:A2)',
          verdict: 'pass',
          score: 95,
          summaryLine: 'ok',
          rawBytes: 1000,
          compressedBytes: 250
        }
      ],
      true
    );
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('"\'=SUM(A1:A2)"'));
  });

  it('TS-41-2: gates report receiver server strictly to install edition and uses sharded gzip + scrypt auth + atomic writes', () => {
    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainCode.includes('function detectAppEdition()'));
    assert.ok(mainCode.includes('install.mode'));
    assert.ok(mainCode.includes('zlib.gzipSync'));
    assert.ok(mainCode.includes('writeAtomicFileSync'));
    assert.ok(mainCode.includes('crypto.scryptSync'));
    assert.ok(mainCode.includes('crypto.timingSafeEqual'));
    assert.ok(mainCode.includes("status: 'duplicate'"));
    assert.ok(mainCode.includes('resolveSafeRecordPath'));
    assert.ok(mainCode.includes('startsWith(baseResolved + path.sep)'));

    const nshCode = fs.readFileSync(path.join(ROOT_DIR, 'installer.nsh'), 'utf8');
    assert.ok(nshCode.includes('$INSTDIR\\install.mode'));

    const extraCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    assert.ok(extraCode.includes('server_inbox'));
    assert.ok(extraCode.includes('ServerInboxTab'));
    assert.ok(fs.existsSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx')));

    const deliveryCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    assert.ok(deliveryCode.includes('delivery-send-server-button'));
    assert.ok(deliveryCode.includes('delivery-server-settings-button'));

    const toolbarCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticHeaderToolbar.tsx'), 'utf8');
    assert.ok(toolbarCode.includes('diagnostics-send-server-button'));
  });
});

describe('TS-42: Multi-tier post-reboot auto-launch hardening across Windows Update restarts', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-42-1: registers SID-based ScheduledTask + WorkingDirectory + PT6S delay, schtasks.exe fallback, UTF-16LE UAC Startup VBS shim, and cleans up all hooks', async () => {
    const scriptsExecuted: string[] = [];
    let mockMode: 'task' | 'schtasks' | 'shim' = 'task';

    (globalThis as any).window.electron = {
      getPath: async (name: string) =>
        name === 'portable-file' ? '' : 'C:\\Program Files\\AhBi_BaroFix\\AhBi_BaroFix.exe',
      runPowerShell: async (script: string) => {
        scriptsExecuted.push(script);
        if (script.includes('REGISTERED:ScheduledTask')) {
          if (mockMode === 'task') return { success: true, output: 'REGISTERED:ScheduledTask|SHIM=1' };
          if (mockMode === 'schtasks') return { success: true, output: 'REGISTERED:Schtasks|SHIM=1' };
          return { success: true, output: 'REGISTERED:StartupShim|SHIM=1' };
        }
        return { success: true, output: '' };
      }
    };

    const resTask = await registerPostRebootAutoLaunch();
    assert.equal(resTask.success, true);
    assert.equal(resTask.method, 'scheduled_task');
    assert.equal(resTask.backupShimArmed, true);
    assert.equal(resTask.exePath, 'C:\\Program Files\\AhBi_BaroFix\\AhBi_BaroFix.exe');

    const regScript = scriptsExecuted[0];
    assert.ok(!regScript.includes('$args ='), 'must not shadow PowerShell automatic $args variable');
    assert.ok(regScript.includes('$launchArgs = "--resume-after-reboot"'));
    assert.ok(regScript.includes('-WorkingDirectory $workDir'));
    assert.ok(regScript.includes("Delay = 'PT6S'"));
    assert.ok(regScript.includes('[System.Security.Principal.WindowsIdentity]::GetCurrent()'));
    assert.ok(regScript.includes('$identity.User.Value'));
    assert.ok(regScript.includes('schtasks.exe /Create /F /TN'));
    assert.ok(regScript.includes('/RL HIGHEST'));
    assert.ok(regScript.includes('[System.Text.Encoding]::Unicode'));
    assert.ok(regScript.includes('sh.ShellExecute exePath, "--resume-after-reboot", workDir, "runas", 1'));
    assert.ok(regScript.includes('wscript.exe //B'));
    assert.ok(!regScript.includes('? $taskError :'), 'must remain PowerShell 5.1 compatible');

    mockMode = 'schtasks';
    const resSchtasks = await registerPostRebootAutoLaunch();
    assert.equal(resSchtasks.success, true);
    assert.equal(resSchtasks.method, 'schtasks');
    assert.equal(resSchtasks.backupShimArmed, true);

    mockMode = 'shim';
    const resShim = await registerPostRebootAutoLaunch();
    assert.equal(resShim.success, true);
    assert.equal(resShim.method, 'startup_shim');
    assert.equal(resShim.backupShimArmed, true);

    await unregisterPostRebootAutoLaunch();
    const unregScript = scriptsExecuted[scriptsExecuted.length - 1];
    assert.ok(unregScript.includes(REBOOT_RESUME_TASK_NAME));
    assert.ok(unregScript.includes(REBOOT_RESUME_RUNONCE_NAME));
    assert.ok(unregScript.includes(REBOOT_RESUME_STARTUP_SHIM_NAME));
    assert.ok(unregScript.includes('schtasks.exe /Delete /TN'));
  });

  it('TS-42-2: preserves resume args across UAC elevation, clears 1190 shutdown timer, persists disk state before hooks, and wires failure cleanup', () => {
    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainCode.includes('cleanupPostRebootStartupHooksOnBoot'));
    assert.ok(mainCode.includes("process.argv.includes('--resume-after-reboot')"));
    assert.ok(mainCode.includes('$env:__COMPAT_LAYER = $null'));
    assert.ok(mainCode.includes('if ($sdCode -eq 1190) { & shutdown.exe /a'));

    const guidanceCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'shell', 'RebootGuidanceModal.tsx'),
      'utf8'
    );
    const guidancePersistIdx = guidanceCode.indexOf('await persistResumeSessionToDisk(updatedSession)');
    const guidanceRegisterIdx = guidanceCode.indexOf('await registerPostRebootAutoLaunch()');
    assert.ok(guidancePersistIdx > 0 && guidanceRegisterIdx > guidancePersistIdx);
    assert.ok(guidanceCode.includes('await triggerSystemOsReboot(3)'));
    assert.ok(guidanceCode.includes('await unregisterPostRebootAutoLaunch()'));
    assert.ok(guidanceCode.includes('initialError'));

    const toastCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'RebootToast.tsx'), 'utf8');
    const toastPersistIdx = toastCode.indexOf('await persistResumeSessionToDisk(session)');
    const toastRegisterIdx = toastCode.indexOf('await registerPostRebootAutoLaunch()');
    assert.ok(toastPersistIdx > 0 && toastRegisterIdx > toastPersistIdx);
    assert.ok(toastCode.includes('await triggerSystemOsReboot(3)'));
    assert.ok(toastCode.includes('await unregisterPostRebootAutoLaunch()'));

    const rendererCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'ModalRenderer.tsx'),
      'utf8'
    );
    assert.ok(rendererCode.includes('initialError={modalData?.initialError || null}'));
  });

  it('TS-42-3: exposes per-step progress rails and live status messages across reboot, scan, remediation, and post-reboot collection UIs', () => {
    const guidanceCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'shell', 'RebootGuidanceModal.tsx'),
      'utf8'
    );
    assert.ok(guidanceCode.includes('reboot-step-progress-rail'));
    assert.ok(guidanceCode.includes("setRebootStep('saving_session')"));
    assert.ok(guidanceCode.includes("setRebootStep('registering_hook')"));
    assert.ok(guidanceCode.includes("setRebootStep('triggering_reboot')"));

    const toastCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'RebootToast.tsx'), 'utf8');
    assert.ok(toastCode.includes('reboot-toast-step-status'));
    assert.ok(toastCode.includes('[1/3]'));
    assert.ok(toastCode.includes('[2/3]'));
    assert.ok(toastCode.includes('[3/3]'));

    const progressPanelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticScanProgressPanel.tsx'),
      'utf8'
    );
    assert.ok(progressPanelCode.includes('diagnostic-step-progress-rail'));
    assert.ok(progressPanelCode.includes('scanStageHint'));
    assert.ok(progressPanelCode.includes('applySteps'));

    const collectionCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'shell', 'PostRebootCollectionModal.tsx'),
      'utf8'
    );
    assert.ok(collectionCode.includes('post-reboot-step-rail'));
    assert.ok(collectionCode.includes('확인 필요'));
  });
});

describe('TS-43: Deep audit hardening (VBS WMI guard, atomic/live port server fixes & modal UX/A11y)', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-43-1: uses quote-safe Win32_Process iteration in Tier 3 VBS and cleans all 4 post-reboot shim paths on boot', () => {
    const rebootCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'rebootResumeService.ts'), 'utf8');
    assert.ok(rebootCode.includes('wmi.ExecQuery("SELECT Name FROM Win32_Process")'));
    assert.ok(rebootCode.includes('procName = LCase(Trim(p.Name & ""))'));
    assert.ok(rebootCode.includes('procName = LCase(exeLeaf) Or procName = "ahbi_barofix.exe" Or procName = "ahbi_barofix-tauri.exe"'));
    assert.ok(!rebootCode.includes("SELECT ProcessId FROM Win32_Process WHERE Name = ''"));

    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainCode.includes("path.join(getTempPath(), 'AhBiYout', 'post_reboot_resume.vbs')"));
  });

  it('TS-43-2: cleans failed atomic temp files and validates retention/maxRecords with live server port rebind', () => {
    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainCode.includes('writeAtomicFileSync'));
    assert.ok(mainCode.includes('if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);'));
    assert.ok(mainCode.includes("ipcMain.handle('update-report-server-config', async"));
    assert.ok(mainCode.includes('보존 일수는 7~3650일 사이여야 합니다.'));
    assert.ok(mainCode.includes('최대 보관 건수는 50~50000건 사이여야 합니다.'));
    assert.ok(mainCode.includes('if (reportServerHttp && reportServerPort !== cfg.port)'));
    assert.ok(mainCode.includes('await startReportServerInstance(cfg.port)'));
  });

  it('TS-43-3: syncs ServerSyncModal on open, handles Escape, and pauses briefly before closing reboot UI', () => {
    const syncModalCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'ServerSyncModal.tsx'), 'utf8');
    assert.ok(syncModalCode.includes('setQueue(loadPendingServerQueue())'));
    assert.ok(syncModalCode.includes("if (e.key === 'Escape') onClose()"));

    const inboxCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx'), 'utf8');
    assert.ok(inboxCode.includes("if (e.key === 'Escape') setPreviewDoc(null)"));
    assert.ok(inboxCode.includes('sandbox=""'));

    const deliveryCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    assert.ok(deliveryCode.includes('if (!showPreviewModal) return;'));
    assert.ok(deliveryCode.includes("if (e.key === 'Escape') setShowPreviewModal(false)"));

    const guidanceCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'shell', 'RebootGuidanceModal.tsx'),
      'utf8'
    );
    assert.ok(guidanceCode.includes('setTimeout(r, 1100)'));

    const toastCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'RebootToast.tsx'), 'utf8');
    assert.ok(toastCode.includes('setTimeout(r, 1100)'));
  });
});

describe('TS-44: Home & Office benign Windows error exclusion classification', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-44-1: curates 50 unique benign items with zero critical/essential IDs, separates office printing/home-only guards, and respects policyLocked', () => {
    assert.equal(HOME_OFFICE_EXCLUSION_CATALOG.length, 50);
    const seenIds = new Set<string>();
    for (const entry of HOME_OFFICE_EXCLUSION_CATALOG) {
      assert.equal(seenIds.has(entry.id), false, `Duplicate catalog id: ${entry.id}`);
      seenIds.add(entry.id);
      if (entry.aliases) {
        for (const alias of entry.aliases) {
          assert.equal(seenIds.has(alias), false, `Duplicate catalog alias: ${alias}`);
          seenIds.add(alias);
        }
      }
    }

    const forbiddenCriticalIds = [
      'bsod_bugcheck',
      'bsod_kp41',
      'bsod_whea_hw',
      'sec_defender_stopped',
      'sec_firewall_stopped',
      'sec_smb1_enabled',
      'sec_uac_disabled',
      'sec_taskmgr_locked',
      'sec_testsigning_on',
      'disk_smart_fail',
      'disk_c_low_space',
      'int_ntfs_dirty',
      'int_winre_disabled',
      'net_dns_fail',
      'net_no_internet',
      'svc_audio_stopped',
      'periph_ime_disabled',
      'svc_wu_client_error_codes',
      'wu_time_desync',
      'svc_time_disabled',
      'perf_battery_wear',
      'perf_startup_pressure',
      'perf_app_crashes',
      'sim_app_crashes',
      'sim_wu_client_error_codes'
    ];
    for (const badId of forbiddenCriticalIds) {
      assert.equal(getHomeOfficeExclusionMeta(badId), null, `Critical/essential id must never be excluded: ${badId}`);
    }

    // Default profile is 'off' for backward compatibility
    assert.equal(loadHomeOfficeExclusionPrefs().profile, 'off');
    assert.equal(getEffectiveHomeOfficeExcludedIds().size, 0);

    // Home & Office keeps printing & home-only items active (44 canonical excluded)
    const hoPrefs = setHomeOfficeProfile('home_office');
    const hoIds = getEffectiveHomeOfficeExcludedIds(hoPrefs);
    assert.equal(HOME_OFFICE_EXCLUSION_CATALOG.filter((e) => hoIds.has(e.id)).length, 44);
    assert.equal(hoIds.has('svc_spooler_stopped'), false);
    assert.equal(hoIds.has('periph_print_admin_errors'), false);
    assert.equal(hoIds.has('int_vss_disabled'), false);
    assert.equal(hoIds.has('int_driver_lke'), false);
    assert.equal(hoIds.has('sec_wscsvc_stopped'), false);
    assert.equal(hoIds.has('sim_dns_stale'), false);
    assert.equal(hoIds.has('perf_temp_bloat'), true);
    assert.equal(hoIds.has('sim_temp_bloat'), true);

    // Home PC excludes all 50 canonical entries including print & home-only items
    const homePrefs = setHomeOfficeProfile('home');
    const homeIds = getEffectiveHomeOfficeExcludedIds(homePrefs);
    assert.equal(HOME_OFFICE_EXCLUSION_CATALOG.filter((e) => homeIds.has(e.id)).length, 50);
    assert.equal(homeIds.has('svc_spooler_stopped'), true);
    assert.equal(homeIds.has('periph_print_admin_errors'), true);
    assert.equal(homeIds.has('int_vss_disabled'), true);
    assert.equal(homeIds.has('int_driver_lke'), true);
    assert.equal(homeIds.has('sec_wscsvc_stopped'), true);
    assert.equal(homeIds.has('sim_dns_stale'), true);

    // Per-item toggle & policyLocked precedence
    const toggled = toggleHomeOfficeRule('perf_temp_bloat');
    assert.equal(getEffectiveHomeOfficeExcludedIds(toggled).has('perf_temp_bloat'), false);
    assert.equal(getEffectiveHomeOfficeExcludedIds(toggled).has('sim_temp_bloat'), false);

    const sampleIssues: ScanIssue[] = [
      {
        id: 'svc_spooler_stopped',
        domain: 'peripherals_audio',
        severity: 'warning',
        titleKo: '인쇄 스풀러 중지',
        titleEn: 'Print Spooler stopped',
        evidenceKo: 'Stopped',
        evidenceEn: 'Stopped',
        impactKo: '인쇄 불가',
        impactEn: 'Cannot print',
        recommendedFixKey: 'repairServices',
        safeToBatch: true,
        needsReboot: false
      },
      {
        id: 'perf_wer_bloat',
        domain: 'apps_runtime',
        severity: 'info',
        titleKo: 'WER 누적',
        titleEn: 'WER logs',
        evidenceKo: '1.2GB',
        evidenceEn: '1.2GB',
        impactKo: '로그 보관',
        impactEn: 'Log storage',
        recommendedFixKey: 'cleanTemp',
        safeToBatch: true,
        needsReboot: false,
        policyLocked: true
      },
      {
        id: 'sec_defender_stopped',
        domain: 'security_shell',
        severity: 'critical',
        titleKo: 'Defender 중지',
        titleEn: 'Defender stopped',
        evidenceKo: 'Stopped',
        evidenceEn: 'Stopped',
        impactKo: '보안 위험',
        impactEn: 'Security risk',
        recommendedFixKey: 'fixDefender',
        safeToBatch: false,
        needsReboot: false
      }
    ];

    const classified = classifyIssuesForHomeOffice(sampleIssues, homePrefs);
    assert.deepEqual(classified.excluded.map((i) => i.id), ['svc_spooler_stopped']);
    assert.deepEqual(
      classified.actionable.map((i) => i.id).sort(),
      ['perf_wer_bloat', 'sec_defender_stopped']
    );

    const resetPrefs = resetHomeOfficeExclusionPrefs();
    assert.equal(resetPrefs.profile, 'off');
  });

  it('TS-44-2: annotates MD, HTML, CSV, and Easy Summary exports only when home/office exclusion is enabled', () => {
    const report: FullScanReport = {
      id: 'scan_ts44_2',
      timestamp: '2026-12-23 10:00:00',
      scanDepth: 'quick',
      selectedDomains: ['peripherals_audio', 'perf_power'],
      durationMs: 1200,
      isLiveRuntime: false,
      targetDrive: 'C:',
      isOfflineTarget: false,
      isWinPE: false,
      overallHealthScore: 84,
      totalChecks: 10,
      totalHealthy: 8,
      telemetry: {
        osCaption: 'Windows 11 Pro',
        osBuild: '26100',
        uptimeHours: 5,
        ramTotalGb: 16,
        ramUsedPercent: 40,
        cFreeGb: 200,
        cTotalGb: 500,
        cFreePercent: 40,
        pendingReboot: false
      },
      domainSummaries: [],
      rootCauseClusters: [],
      diagnosticEvents: [],
      bsodEvents: [],
      issues: [
        {
          id: 'perf_temp_bloat',
          domain: 'perf_power',
          severity: 'info',
          titleKo: '임시 파일 누적',
          titleEn: 'Temp bloat',
          evidenceKo: '3GB',
          evidenceEn: '3GB',
          impactKo: '디스크 공간 점유',
          impactEn: 'Uses disk space',
          recommendedFixKey: 'cleanTemp',
          safeToBatch: true,
          needsReboot: false
        },
        {
          id: 'svc_spooler_stopped',
          domain: 'peripherals_audio',
          severity: 'warning',
          titleKo: '인쇄 스풀러 중지',
          titleEn: 'Print Spooler stopped',
          evidenceKo: 'Stopped',
          evidenceEn: 'Stopped',
          impactKo: '사무용 인쇄 불가',
          impactEn: 'Printing unavailable',
          recommendedFixKey: 'repairServices',
          safeToBatch: true,
          needsReboot: false
        }
      ]
    };

    // Default 'off' preserves clean unmodified output
    const mdOff = formatDiagnosticReportMarkdown(report, true);
    assert.equal(mdOff.includes('[HOME/OFFICE BENIGN]'), false);
    const htmlOff = formatDiagnosticReportHtml(report, true);
    assert.equal(htmlOff.includes('class="tag tag-benign"'), false);
    const txtOff = formatDiagnosticSummaryText(report, true);
    assert.equal(txtOff.includes('[가정·사무용 무영향]'), false);

    // Home & Office marks temp bloat benign, keeps spooler active
    const hoPrefs = setHomeOfficeProfile('home_office');
    const mdHo = formatDiagnosticReportMarkdown(report, true, null, undefined, hoPrefs);
    assert.ok(mdHo.includes('가정·사무용 무영향 제외: 1건'));
    assert.ok(mdHo.includes('[HOME/OFFICE BENIGN]'));

    const htmlHo = formatDiagnosticReportHtml(report, true, null, undefined, undefined, hoPrefs);
    assert.ok(htmlHo.includes('class="tag tag-benign"'));
    assert.ok(htmlHo.includes('가정·사무용 무영향'));

    const csvHo = formatDiagnosticReportCsv(report, true, undefined, hoPrefs);
    assert.ok(csvHo.includes('"가정·사무용 무영향"'));
    assert.ok(csvHo.includes('"YES"'));

    const txtHo = formatDiagnosticSummaryText(report, true, null, undefined, hoPrefs);
    assert.ok(txtHo.includes('[가정·사무용 무영향]'));
  });

  it('TS-44-3: wires HomeOfficeExclusionDrawer into summary/audit views with zero window.open and keeps AutoDiagnosticsPanel under 3250 lines', () => {
    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'HomeOfficeExclusionDrawer.tsx'),
      'utf8'
    );
    assert.ok(drawerCode.includes('role="dialog"'));
    assert.ok(drawerCode.includes("if (e.key === 'Escape') onClose()"));
    assert.equal(drawerCode.includes('window.open'), false);

    const summaryCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'),
      'utf8'
    );
    assert.ok(summaryCode.includes('home-office-exclusion-strip'));
    assert.ok(summaryCode.includes('open-home-office-drawer-btn'));
    assert.ok(summaryCode.includes('HomeOfficeExclusionDrawer'));
    assert.equal(summaryCode.includes('window.open'), false);

    const auditCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticIssuesAuditView.tsx'),
      'utf8'
    );
    assert.ok(auditCode.includes('home-office-audit-filter'));
    assert.ok(auditCode.includes('audit-move-benign-ignored-btn'));
    assert.ok(auditCode.includes('HomeOfficeExclusionDrawer'));
    assert.equal(auditCode.includes('window.open'), false);

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.split('\n').length < 3250);
  });
});

describe('TS-45: Delivery Shop Stamp/Signature Images & Custom Document/Order Numbering Rules', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-45-1: validates stamp/signature image data URLs, persists safely, renders in A4 HTML, and omits raw base64 in plain text', () => {
    const validPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const validWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

    assert.equal(sanitizeShopImageDataUrl(validPng), validPng);
    assert.equal(sanitizeShopImageDataUrl(validWebp), validWebp);
    assert.equal(sanitizeShopImageDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), undefined);
    assert.equal(sanitizeShopImageDataUrl('javascript:alert(1)'), undefined);
    assert.equal(sanitizeShopImageDataUrl('https://evil.example/stamp.png'), undefined);
    assert.equal(
      sanitizeShopImageDataUrl(`data:image/png;base64,${'A'.repeat(170_000)}`),
      undefined
    );

    const saved = saveShopProfile({
      ...createDefaultShopProfile(),
      shopName: '성수컴퓨터',
      technicianName: '이엔지',
      stampImageDataUrl: validPng,
      signatureImageDataUrl: 'data:image/svg+xml;base64,PHNjcmlwdD48L3NjcmlwdD4='
    });
    assert.equal(saved.stampImageDataUrl, validPng);
    assert.equal(saved.signatureImageDataUrl, undefined);

    const loaded = loadShopProfile();
    assert.equal(loaded.stampImageDataUrl, validPng);
    assert.equal(loaded.signatureImageDataUrl, undefined);

    const html = formatDeliveryCertificateHtml(
      {
        shop: { ...loaded, signatureImageDataUrl: validWebp },
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'SS-20261223-001', orderNo: 'PO-261223-001' },
        specs: {
          osLabel: 'Windows 11 Pro',
          cpuModel: 'Ryzen 5',
          ramSummary: '32GB',
          gpuSummary: 'RTX',
          boardModel: 'B650',
          biosVersion: '1.0',
          storageSummary: '1TB NVMe',
          securityPosture: 'OK'
        },
        checklist: createDefaultDeliveryChecklist(),
        verdict: computeDeliveryVerdict(createDefaultDeliveryChecklist())
      },
      true
    );
    assert.ok(html.includes('class="stamp-image"'));
    assert.ok(html.includes('class="sig-image"'));
    assert.ok(html.includes(validPng));
    assert.ok(html.includes(validWebp));
    assert.equal(html.includes('image/svg+xml'), false);

    // Reject malicious image URL even if passed straight to HTML formatter
    const xssHtml = formatDeliveryCertificateHtml(
      {
        shop: { ...loaded, stampImageDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' },
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'SS-XSS-01' },
        specs: {
          osLabel: 'Win11',
          cpuModel: 'CPU',
          ramSummary: '16GB',
          gpuSummary: 'GPU',
          boardModel: 'MB',
          biosVersion: '1.0',
          storageSummary: 'SSD',
          securityPosture: 'OK'
        },
        checklist: createDefaultDeliveryChecklist(),
        verdict: computeDeliveryVerdict(createDefaultDeliveryChecklist())
      },
      true
    );
    assert.equal(xssHtml.includes('class="stamp-image"'), false);

    const summary = formatDeliverySummaryText(
      {
        shop: { ...loaded, signatureImageDataUrl: validWebp },
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'SS-20261223-001', orderNo: 'PO-261223-001' },
        specs: {
          osLabel: 'Win11',
          cpuModel: 'CPU',
          ramSummary: '16GB',
          gpuSummary: 'GPU',
          boardModel: 'MB',
          biosVersion: '1.0',
          storageSummary: 'SSD',
          securityPosture: 'OK'
        },
        checklist: createDefaultDeliveryChecklist(),
        verdict: computeDeliveryVerdict(createDefaultDeliveryChecklist())
      },
      true
    );
    assert.ok(summary.includes('주문번호: PO-261223-001'));
    assert.ok(summary.includes('서명 등록됨'));
    assert.ok(summary.includes('도장 등록됨'));
    assert.equal(summary.includes('data:image/'), false);

    // Server payload also sanitizes image URLs
    const serverPayload = buildDeliveryServerPayload(
      {
        shop: {
          ...loaded,
          stampImageDataUrl: validPng,
          signatureImageDataUrl: 'data:image/svg+xml;base64,PHN2Zz4='
        },
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'SS-SRV-01' },
        specs: {
          osLabel: 'Win11',
          cpuModel: 'CPU',
          ramSummary: '16GB',
          gpuSummary: 'GPU',
          boardModel: 'MB',
          biosVersion: '1.0',
          storageSummary: 'SSD',
          securityPosture: 'OK'
        },
        checklist: createDefaultDeliveryChecklist(),
        verdict: computeDeliveryVerdict(createDefaultDeliveryChecklist())
      },
      true
    );
    const serverShop = (serverPayload.payload as { shop: { stampImageDataUrl?: string; signatureImageDataUrl?: string } }).shop;
    assert.equal(serverShop.stampImageDataUrl, validPng);
    assert.equal(serverShop.signatureImageDataUrl, undefined);
  });

  it('TS-45-2: supports shop-customizable certificate & order numbering rules, tokens, daily reset, and sequence auto-increment', () => {
    const fixedNow = new Date(2026, 11, 23, 14, 35, 0); // 2026-12-23 14:35
    const defaults = createDefaultNumberingRules();
    assert.equal(formatNumberByRule(defaults.certificate, fixedNow, 1), 'BF-20261223-001');
    assert.equal(formatNumberByRule(defaults.order, fixedNow, 7), 'ORD-261223-007');

    const customCert: DeliveryNumberRule = {
      enabled: true,
      prefix: 'HS<PC>!',
      pattern: '{PREFIX}/{YYYY}-{MM}-{DD}/{HHMM}-{SEQ}',
      nextSeq: 12,
      seqDigits: 4,
      autoIncrement: true,
      resetSeqDaily: false
    };
    const customOrder: DeliveryNumberRule = {
      enabled: true,
      prefix: 'SO',
      pattern: '{PREFIX}-{YY}{MM}{DD}-{SEQ}',
      nextSeq: 5,
      seqDigits: 3,
      autoIncrement: true,
      resetSeqDaily: true,
      lastSeqDate: '2026-12-22'
    };
    const saved = saveDeliveryNumberingRules({ certificate: customCert, order: customOrder });
    assert.equal(saved.certificate.prefix, 'HSPC');

    // Preview does not mutate nextSeq
    assert.equal(previewNextNumber('certificate', undefined, fixedNow), 'HSPC/2026-12-23/1435-0012');
    assert.equal(loadDeliveryNumberingRules().certificate.nextSeq, 12);

    // Issue advances certificate sequence
    const issuedCert1 = issueNextNumber('certificate', fixedNow);
    assert.equal(issuedCert1, 'HSPC/2026-12-23/1435-0012');
    assert.equal(loadDeliveryNumberingRules().certificate.nextSeq, 13);

    // Daily reset rolls order sequence back to 1 when date changes
    const issuedOrder1 = issueNextNumber('order', fixedNow);
    assert.equal(issuedOrder1, 'SO-261223-001');
    assert.equal(loadDeliveryNumberingRules().order.nextSeq, 2);
    assert.equal(loadDeliveryNumberingRules().order.lastSeqDate, '2026-12-23');

    // advanceNumberIfMatches only advances when matching expected next number
    assert.equal(advanceNumberIfMatches('order', 'MANUAL-999', fixedNow), false);
    assert.equal(loadDeliveryNumberingRules().order.nextSeq, 2);
    assert.equal(advanceNumberIfMatches('order', 'SO-261223-002', fixedNow), true);
    assert.equal(loadDeliveryNumberingRules().order.nextSeq, 3);

    // Reset restores factory defaults
    const restored = resetDeliveryNumberingRules();
    assert.equal(restored.certificate.prefix, 'BF');
    assert.equal(restored.order.prefix, 'ORD');
    assert.equal(restored.order.nextSeq, 1);

    // Random token emits 4-digit suffix
    const withRand = formatNumberByRule(
      { ...restored.certificate, pattern: '{PREFIX}-{RAND}' },
      fixedNow,
      1
    );
    assert.match(withRand, /^BF-\d{4}$/);
  });

  it('TS-45-3: wires DeliveryNumberingRulesModal and stamp/signature upload UI safely in DeliveryReportTab', () => {
    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'delivery', 'DeliveryNumberingRulesModal.tsx'),
      'utf8'
    );
    assert.ok(modalCode.includes('role="dialog"'));
    assert.ok(modalCode.includes("if (e.key === 'Escape') onClose()"));
    assert.equal(modalCode.includes('window.open'), false);

    const tabCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'),
      'utf8'
    );
    const uploaderCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'delivery', 'ShopStampSignatureUploader.tsx'),
      'utf8'
    );
    assert.ok(tabCode.includes('ShopStampSignatureUploader'));
    assert.ok(uploaderCode.includes('shop-stamp-input'));
    assert.ok(uploaderCode.includes('shop-signature-input'));
    assert.ok(tabCode.includes('open-numbering-rules-btn'));
    assert.ok(tabCode.includes('DeliveryNumberingRulesModal'));
    assert.ok(tabCode.includes('sanitizeShopImageDataUrl'));
    assert.equal(tabCode.includes('window.open'), false);
    assert.equal(uploaderCode.includes('window.open'), false);

    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(panelCode.split('\n').length < 3250);
  });

  it('TS-45-4: automatically excludes technician USB storage devices (BusType USB/7, USB-NVMe enclosure, flash drive) from detection and reports', () => {
    const rawPsOutput = JSON.stringify({
      disks: [
        {
          Number: 0,
          FriendlyName: 'Samsung SSD 990 PRO 1TB',
          BusType: 'NVMe',
          MediaType: 'SSD',
          PartitionStyle: 'GPT',
          Size: 1000204886016,
          IsBoot: true,
          HealthStatus: 'Healthy'
        },
        {
          Number: 1,
          FriendlyName: 'SanDisk Ultra USB 3.2',
          BusType: 'USB',
          MediaType: 'Unspecified',
          PartitionStyle: 'MBR',
          Size: 64000000000,
          IsBoot: false,
          HealthStatus: 'Healthy'
        },
        {
          Number: 2,
          FriendlyName: 'Samsung 990 PRO Portable NVMe',
          BusType: 7,
          MediaType: 'SSD',
          PartitionStyle: 'GPT',
          Size: 2000000000000,
          IsBoot: false,
          HealthStatus: 'Healthy'
        },
        {
          Number: 3,
          FriendlyName: 'Generic Flash Disk',
          BusType: '',
          MediaType: 'Unspecified',
          PartitionStyle: 'MBR',
          Size: 32000000000,
          IsBoot: false,
          HealthStatus: 'Healthy'
        },
        {
          Number: 4,
          FriendlyName: 'WD Blue 2TB',
          BusType: 'SATA',
          MediaType: 'HDD',
          PartitionStyle: 'GPT',
          Size: 2000398934016,
          IsBoot: false,
          HealthStatus: 'Healthy'
        }
      ],
      partitions: [
        { DiskNumber: 0, DriveLetter: 'C', Type: 'Basic', IsBoot: true },
        { DiskNumber: 1, DriveLetter: 'E', Type: 'Basic', IsBoot: false },
        { DiskNumber: 2, DriveLetter: 'F', Type: 'Basic', IsBoot: false },
        { DiskNumber: 3, DriveLetter: 'G', Type: 'Basic', IsBoot: false },
        { DiskNumber: 4, DriveLetter: 'D', Type: 'Basic', IsBoot: false }
      ],
      volumes: []
    });

    const filtered = parseStorageDevicesPayload(rawPsOutput, 'C:');
    assert.equal(filtered.length, 2);
    assert.deepEqual(
      filtered.map((d) => d.model),
      ['Samsung SSD 990 PRO 1TB', 'WD Blue 2TB']
    );

    const allWithUsb = parseStorageDevicesPayload(rawPsOutput, 'C:', { includeUsb: true });
    assert.equal(allWithUsb.length, 5);
    assert.equal(allWithUsb.filter((d) => isUsbStorageDevice(d)).length, 3);
    assert.equal(filterOutUsbStorageDevices(allWithUsb).length, 2);

    // Even if legacy records contain USB entries, formatters omit them cleanly
    const summaryLine = formatStorageSummaryLine(allWithUsb, true);
    assert.ok(summaryLine.includes('Samsung SSD 990 PRO 1TB'));
    assert.ok(summaryLine.includes('추가 저장장치 1개'));
    assert.equal(summaryLine.includes('SanDisk'), false);

    const html = formatDeliveryCertificateHtml(
      {
        shop: createDefaultShopProfile(),
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'BF-NOUSB-01' },
        specs: {
          osLabel: 'Win11',
          cpuModel: 'CPU',
          ramSummary: '16GB',
          gpuSummary: 'GPU',
          boardModel: 'MB',
          biosVersion: '1.0',
          storageSummary: summaryLine,
          securityPosture: 'OK'
        },
        storageDevices: allWithUsb,
        checklist: createDefaultDeliveryChecklist(),
        verdict: computeDeliveryVerdict(createDefaultDeliveryChecklist())
      },
      true
    );
    assert.ok(html.includes('2개 연결'));
    assert.equal(html.includes('SanDisk Ultra USB'), false);
    assert.equal(html.includes('Generic Flash Disk'), false);
    assert.equal(html.includes('Portable NVMe'), false);

    const txt = formatDeliverySummaryText(
      {
        shop: createDefaultShopProfile(),
        order: { ...createDefaultDeliveryOrder(), certificateNo: 'BF-NOUSB-01' },
        specs: {
          osLabel: 'Win11',
          cpuModel: 'CPU',
          ramSummary: '16GB',
          gpuSummary: 'GPU',
          boardModel: 'MB',
          biosVersion: '1.0',
          storageSummary: summaryLine,
          securityPosture: 'OK'
        },
        storageDevices: allWithUsb,
        checklist: createDefaultDeliveryChecklist(),
        verdict: computeDeliveryVerdict(createDefaultDeliveryChecklist())
      },
      true
    );
    assert.ok(txt.includes('(2개 · Windows 설치 디스크 별도 표시)'));
    assert.equal(txt.includes('SanDisk'), false);

    const tabCode =
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'delivery', 'DeliveryStorageSection.tsx'), 'utf8');
    assert.ok(tabCode.includes('filterOutUsbStorageDevices'));
    assert.ok(tabCode.includes('delivery-usb-excluded-badge'));
  });
});

describe('TS-46. Single-Port Report Server Receiver Integrity & Retired Backup Cleanup', () => {
  it('TS-46-1: main.js retains single-port HTTP receiver routes/IPCs while removing unused backup engine', () => {
    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');

    // Core HTTP receiver routes and install-only IPCs remain intact
    assert.ok(mainCode.includes("reqUrl.pathname === '/api/health'"));
    assert.ok(mainCode.includes("reqUrl.pathname === '/api/reports'"));
    const receiverChannels = [
      'get-report-server-status',
      'start-report-server',
      'stop-report-server',
      'update-report-server-config',
      'list-server-reports',
      'get-server-report-detail',
      'delete-server-report'
    ];
    for (const ch of receiverChannels) {
      assert.ok(mainCode.includes(`ipcMain.handle('${ch}'`), `Missing receiver IPC handler: ${ch}`);
    }

    // Unused .ahbibak.gz backup engine and 7 backup IPCs are cleanly removed
    assert.equal(mainCode.includes('ahbi_report_server_backup_v1'), false);
    assert.equal(mainCode.includes('startReportServerBackupScheduler'), false);
    const removedBackupChannels = [
      'create-server-backup',
      'list-server-backups',
      'restore-server-backup',
      'delete-server-backup',
      'export-server-backup-file',
      'import-server-backup-file',
      'choose-server-backup-dir'
    ];
    for (const ch of removedBackupChannels) {
      assert.equal(mainCode.includes(`'${ch}'`), false, `Retired backup IPC should be removed: ${ch}`);
    }
  });

  it('TS-46-2: preload, systemApi, and types stay synced with retired backup methods removed and ServerInboxTab active', () => {
    const preloadCode = fs.readFileSync(path.join(ROOT_DIR, 'preload.js'), 'utf8');
    const apiCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    const typesCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'types.ts'), 'utf8');

    const retiredMethods = [
      'createServerBackup',
      'listServerBackups',
      'restoreServerBackup',
      'deleteServerBackup',
      'exportServerBackupFile',
      'importServerBackupFile',
      'chooseServerBackupDir'
    ];
    for (const m of retiredMethods) {
      assert.equal(preloadCode.includes(`${m}:`), false, `preload should not expose ${m}`);
      assert.equal(apiCode.includes(`${m}:`), false, `systemApi should not expose ${m}`);
      assert.equal(typesCode.includes(`${m}?:`), false, `types should not declare ${m}`);
    }

    assert.equal(
      fs.existsSync(path.join(ROOT_DIR, 'src', 'components', 'server', 'ServerBackupCard.tsx')),
      false
    );
    assert.equal(fs.existsSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx')), true);

    // Ensure AutoDiagnosticsPanel stays below its line limit
    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-47. Fix Failure Root-Cause Diagnosis & Evidence Engine', () => {
  beforeEach(() => {
    resetFixExecutionFailures();
  });

  it('TS-47-1: accurately separates command_defect, environment_blocked, try_alternative (including still_detected), repeat failures, and indeterminate', () => {
    // 1. Command syntax / unknown cmdlet / invalid parameter -> command_defect
    const syntax = diagnoseFixFailure({
      fixKey: 'fixWindowsUpdate',
      error: "ParserError: Unexpected token '}' in expression or statement",
      exitCode: 1,
      shell: 'ps'
    });
    assert.equal(syntax.verdict, 'command_defect');
    assert.equal(syntax.commandFaultLikelihood, 'high');
    assert.equal(syntax.alternativeRecommended, true);
    assert.equal(syntax.matchedCode, 'ParserError');

    const badParam = diagnoseFixFailure({
      fixKey: 'dism',
      error: 'Error: 87 The parameter is incorrect.',
      exitCode: 87,
      shell: 'cmd'
    });
    assert.equal(badParam.verdict, 'command_defect');
    assert.equal(badParam.matchedCode, 'Error 87');

    // 2. Access denied / GPO / lock / pending reboot / offline -> environment_blocked
    const accessDenied = diagnoseFixFailure({
      fixKey: 'fixDefender',
      error: '0x80070005 Access is denied.',
      exitCode: 5,
      isAdmin: false
    });
    assert.equal(accessDenied.verdict, 'environment_blocked');
    assert.equal(accessDenied.commandFaultLikelihood, 'low');
    assert.equal(accessDenied.matchedCode, '0x80070005');

    const pendingLock = diagnoseFixFailure({
      fixKey: 'clearWUDataStore',
      error: '0x80070bc2 pending reboot required'
    });
    assert.equal(pendingLock.verdict, 'environment_blocked');

    // 3. Deeper source / store / disk failure -> try_alternative
    const sourceMissing = diagnoseFixFailure({
      fixKey: 'dism',
      error: 'Error: 0x800f081f The source files could not be found.'
    });
    assert.equal(sourceMissing.verdict, 'try_alternative');
    assert.equal(sourceMissing.commandFaultLikelihood, 'low');
    assert.equal(sourceMissing.alternativeRecommended, true);
    assert.equal(sourceMissing.matchedCode, '0x800f081f');
    assert.ok(sourceMissing.alternativeFixKeys.length > 0);

    // 4. Clean run but symptom still detected on rescan -> try_alternative
    const stillDetected = diagnoseFixFailure({
      fixKey: 'flushDNS',
      outcome: 'still_detected'
    });
    assert.equal(stillDetected.verdict, 'try_alternative');
    assert.equal(stillDetected.commandFaultLikelihood, 'low');
    assert.equal(stillDetected.alternativeRecommended, true);
    assert.ok(stillDetected.alternativeFixKeys.some((a) => a.fixKey === 'resetNetwork'));

    // 5. Repeat failure with no clear env blocker -> escalates to try_alternative
    const repeated = diagnoseFixFailure({
      fixKey: 'sfc',
      error: 'Generic failure occurred',
      attemptCount: 2
    });
    assert.equal(repeated.verdict, 'try_alternative');
    assert.equal(repeated.alternativeRecommended, true);

    // 6. Single unexplained failure without error details -> indeterminate
    const unknown = diagnoseFixFailure({
      fixKey: 'fixIconCache'
    });
    assert.equal(unknown.verdict, 'indeterminate');
    assert.equal(unknown.confidence, 'low');
    assert.equal(extractDiagnosticErrorCode('Process exited with code 2'), 'Exit 2');
  });

  it('TS-47-2: verifies raw failure capture bridge, per-fix attempt counting, clear-on-success, and catalog-valid alternative suggestions', () => {
    // Capture raw error inside useSystem, then merge when ExtraTab records the fix key failure
    recordRawCommandFailure({
      commandText: 'DISM /Online /Cleanup-Image /RestoreHealth',
      error: 'Error: 0x800f081f source files could not be found',
      output: 'DISM failed',
      exitCode: 0x800f081f,
      shell: 'ps'
    });
    const rec1 = recordFixExecutionFailure({
      fixKey: 'dism',
      isAdmin: true
    });
    assert.equal(rec1.attemptCount, 1);
    assert.equal(rec1.exitCode, 0x800f081f);
    assert.ok(rec1.error?.includes('0x800f081f'));
    assert.equal(getFixExecutionFailure('dism')?.attemptCount, 1);

    const rec2 = recordFixExecutionFailure({ fixKey: 'dism', error: 'Still failing' });
    assert.equal(rec2.attemptCount, 2);

    clearFixExecutionFailure('dism');
    assert.equal(getFixExecutionFailure('dism'), null);

    // Ensure every suggested alternative key actually exists in FIX_COMMAND_CATALOG
    for (const key of Object.keys(FIX_COMMAND_CATALOG)) {
      const alts = getAlternativeFixesForKey(key, false);
      for (const alt of alts) {
        assert.ok(Boolean(FIX_COMMAND_CATALOG[alt.fixKey]), `Missing catalog key for alt: ${alt.fixKey}`);
      }
      const offlineAlts = getAlternativeFixesForKey(key, true);
      assert.ok(offlineAlts.length <= alts.length);
    }
  });

  it('TS-47-3: wires exitCode in main.js, raw/key failure capture in useSystem/ExtraTab, and diagnosis UI without bloating AutoDiagnosticsPanel', () => {
    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    const useSysCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useSystem.ts'), 'utf8');
    const extraCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    const auditCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticIssuesAuditView.tsx'),
      'utf8'
    );
    const verifyCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticVerificationSummary.tsx'),
      'utf8'
    );
    const cardCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'FixFailureDiagnosisCard.tsx'),
      'utf8'
    );

    assert.ok(mainCode.includes("exitCode: typeof code === 'number' ? code : -1"));
    assert.ok(useSysCode.includes('recordRawCommandFailure('));
    assert.ok(extraCode.includes('recordFixExecutionFailure('));
    assert.ok(extraCode.includes('clearFixExecutionFailure('));
    assert.ok(auditCode.includes('<FixFailureDiagnosisCard'));
    assert.ok(verifyCode.includes('verify-item-diagnosis-badge'));
    assert.ok(cardCode.includes('fix-failure-diagnosis-card'));
    assert.equal(cardCode.includes('dangerouslySetInnerHTML'), false);
    assert.equal(cardCode.includes('window.open'), false);

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-48. Settings Modal & Reusable Shop Stamp/Signature Uploader', () => {
  it('TS-48-1: validates image MIME allowlist, size limit, data URL byte helpers, and uploader security', async () => {
    const mod = await import('../src/components/delivery/ShopStampSignatureUploader');
    assert.equal(mod.ALLOWED_SHOP_IMAGE_MIMES.has('image/png'), true);
    assert.equal(mod.ALLOWED_SHOP_IMAGE_MIMES.has('image/jpeg'), true);
    assert.equal(mod.ALLOWED_SHOP_IMAGE_MIMES.has('image/webp'), true);
    assert.equal(mod.ALLOWED_SHOP_IMAGE_MIMES.has('image/svg+xml'), false);
    assert.equal(mod.MAX_UPLOAD_IMAGE_BYTES, 5 * 1024 * 1024);
    assert.equal(mod.SHOP_PROFILE_CHANGE_EVENT, 'ahbi:shop-profile-change');

    assert.equal(mod.estimateDataUrlBytes(''), 0);
    assert.equal(mod.estimateDataUrlBytes('invalid'), 0);
    const tinyPng = 'data:image/png;base64,AAAA';
    assert.equal(mod.estimateDataUrlBytes(tinyPng), 3);
    assert.equal(mod.formatImageSizeKb(tinyPng), '3 B');
    const kbPng = `data:image/png;base64,${'A'.repeat(2048)}`;
    assert.equal(mod.formatImageSizeKb(kbPng), '1.5 KB');

    const uploaderCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'delivery', 'ShopStampSignatureUploader.tsx'),
      'utf8'
    );
    assert.ok(uploaderCode.includes('sanitizeShopImageDataUrl'));
    assert.ok(uploaderCode.includes('shop-stamp-input'));
    assert.ok(uploaderCode.includes('shop-signature-input'));
    assert.ok(uploaderCode.includes('shop-print-signature-preview'));
    assert.ok(uploaderCode.includes("e.key === 'Escape'"));
    assert.equal(uploaderCode.includes('dangerouslySetInnerHTML'), false);
    assert.equal(uploaderCode.includes('window.open'), false);
    assert.equal(uploaderCode.includes('window.alert'), false);
    assert.equal(uploaderCode.includes('window.confirm'), false);
  });

  it('TS-48-2: registers SETTINGS modal across store/renderer/launcher/header and syncs with DeliveryReportTab', () => {
    const settingsCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'shell', 'SettingsModal.tsx'),
      'utf8'
    );
    const storeCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'store', 'useModalStore.ts'),
      'utf8'
    );
    const rendererCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'ModalRenderer.tsx'),
      'utf8'
    );
    const launcherCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'QuickModalLauncher.tsx'),
      'utf8'
    );
    const menuBarCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'EngineerMenuBar.tsx'),
      'utf8'
    );
    const deliveryCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'),
      'utf8'
    );

    assert.ok(settingsCode.includes('<ShopStampSignatureUploader'));
    assert.ok(settingsCode.includes('showPrintPreview={true}'));
    assert.ok(settingsCode.includes('saveShopProfile('));
    assert.ok(settingsCode.includes('emitShopProfileChange('));
    assert.ok(settingsCode.includes('settings-save-shop-btn'));
    assert.equal(settingsCode.includes('dangerouslySetInnerHTML'), false);
    assert.equal(settingsCode.includes('window.open'), false);
    assert.equal(settingsCode.includes('window.alert'), false);
    assert.equal(settingsCode.includes('window.confirm'), false);

    assert.ok(storeCode.includes("'SETTINGS'"));
    assert.ok(rendererCode.includes('SettingsModal'));
    assert.ok(rendererCode.includes("case 'SETTINGS':") || rendererCode.includes("'SETTINGS'"));
    assert.ok(launcherCode.includes("'SETTINGS'"));
    assert.ok(menuBarCode.includes('open-settings-modal-btn'));
    assert.ok(menuBarCode.includes("openModal('SETTINGS'"));

    assert.ok(deliveryCode.includes('<ShopStampSignatureUploader'));
    assert.ok(deliveryCode.includes('SHOP_PROFILE_CHANGE_EVENT'));
    assert.ok(deliveryCode.includes('emitShopProfileChange('));

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-49. Extended High-False-Positive Home/Office Auto-Filter & Corroborating Guards', () => {
  const mkIssue = (
    id: string,
    severity: 'critical' | 'warning' | 'info' = 'warning',
    domain: ScanIssue['domain'] = 'update_store'
  ): ScanIssue => ({
    id,
    domain,
    severity,
    titleKo: id,
    titleEn: id,
    evidenceKo: 'evidence',
    evidenceEn: 'evidence',
    impactKo: 'impact',
    impactEn: 'impact',
    recommendedFixKey: 'cleanTemp',
    safeToBatch: true,
    needsReboot: false
  });

  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-49-1: includes 9 new high-false-positive rules with proper scopes and zero critical leaks', () => {
    const newBothIds = [
      'wu_cbs_panther_errors',
      'int_event_burst',
      'svc_bits_errors',
      'net_hosts_bloat',
      'net_winhttp_proxy',
      'svc_nlasvc_stopped',
      'int_msi_stuck'
    ];
    for (const id of newBothIds) {
      const meta = getHomeOfficeExclusionMeta(id);
      assert.ok(meta, `Missing catalog entry: ${id}`);
      assert.equal(meta.scope, 'both');
      assert.equal(meta.isHighFalsePositive, true);
      assert.ok(meta.guard && (meta.guard.keepWhenPresent?.length || meta.guard.keepWhenPrefixPresent?.length));
    }

    assert.equal(getHomeOfficeExclusionMeta('sim_wu_bits')?.id, 'svc_bits_errors');
    assert.equal(getHomeOfficeExclusionMeta('sim_driver_lke')?.id, 'int_driver_lke');
    assert.equal(getHomeOfficeExclusionMeta('int_vss_disabled')?.scope, 'home');
    assert.equal(getHomeOfficeExclusionMeta('int_driver_lke')?.scope, 'home');
    assert.equal(getHomeOfficeExclusionMeta('int_driver_lke')?.guard?.maxSeverity, 'warning');
  });

  it('TS-49-2: auto-excludes isolated false positives and automatically keeps them visible when real corroborating faults exist', () => {
    const hoPrefs = setHomeOfficeProfile('home_office');
    const homePrefs = setHomeOfficeProfile('home');

    // 1. Isolated high-FP items are cleanly excluded
    const isolatedIssues: ScanIssue[] = [
      mkIssue('wu_cbs_panther_errors', 'warning', 'update_store'),
      mkIssue('int_event_burst', 'warning', 'bsod_driver'),
      mkIssue('svc_bits_errors', 'warning', 'update_store'),
      mkIssue('net_hosts_bloat', 'warning', 'network_dns'),
      mkIssue('net_winhttp_proxy', 'warning', 'network_dns'),
      mkIssue('svc_nlasvc_stopped', 'warning', 'network_dns'),
      mkIssue('int_msi_stuck', 'warning', 'update_store'),
      mkIssue('perf_temp_bloat', 'info', 'perf_power')
    ];
    const isoRes = classifyIssuesForHomeOffice(isolatedIssues, hoPrefs);
    assert.equal(isoRes.excluded.length, 8);
    assert.equal(isoRes.actionable.length, 0);
    assert.equal(isoRes.guarded.length, 0);

    // 2. Real corroborating WU error keeps CBS/BITS/hosts/proxy/msiexec visible
    const wuCorroborated: ScanIssue[] = [
      mkIssue('svc_wu_client_error_codes', 'warning', 'update_store'),
      mkIssue('wu_cbs_panther_errors', 'warning', 'update_store'),
      mkIssue('svc_bits_errors', 'warning', 'update_store'),
      mkIssue('net_hosts_bloat', 'warning', 'network_dns'),
      mkIssue('net_winhttp_proxy', 'warning', 'network_dns'),
      mkIssue('int_msi_stuck', 'warning', 'update_store')
    ];
    const wuRes = classifyIssuesForHomeOffice(wuCorroborated, hoPrefs);
    assert.equal(wuRes.excluded.length, 0);
    assert.equal(wuRes.guarded.length, 5);

    // 3. Real BSOD keeps int_event_burst visible
    const bsodCorroborated: ScanIssue[] = [
      mkIssue('bsod_code_0x00000116', 'critical', 'bsod_driver'),
      mkIssue('int_event_burst', 'warning', 'bsod_driver')
    ];
    const eventEval = evaluateHomeOfficeIssueExclusion(bsodCorroborated[1], bsodCorroborated, hoPrefs);
    assert.equal(eventEval.excluded, false);
    assert.equal(eventEval.blockedByGuard, true);

    // 4. Low C: space keeps bloat/cache/dump items visible
    const diskCorroborated: ScanIssue[] = [
      mkIssue('int_c_low_space', 'critical', 'integrity_disk'),
      mkIssue('perf_temp_bloat', 'info', 'perf_power'),
      mkIssue('perf_crash_dumps', 'info', 'bsod_driver'),
      mkIssue('int_windows_old', 'info', 'integrity_disk')
    ];
    const diskRes = classifyIssuesForHomeOffice(diskCorroborated, hoPrefs);
    assert.equal(diskRes.excluded.length, 0);
    assert.equal(diskRes.guarded.length, 3);

    // 5. int_driver_lke: excluded at isolated warning in home mode, kept when critical or GPU error exists
    const singleLke = [mkIssue('int_driver_lke', 'warning', 'bsod_driver')];
    assert.equal(evaluateHomeOfficeIssueExclusion(singleLke[0], singleLke, homePrefs).excluded, true);

    const repeatedLke = [mkIssue('int_driver_lke', 'critical', 'bsod_driver')];
    const critEval = evaluateHomeOfficeIssueExclusion(repeatedLke[0], repeatedLke, homePrefs);
    assert.equal(critEval.excluded, false);
    assert.equal(critEval.blockedByGuard, true);

    const gpuLke = [
      mkIssue('int_driver_lke', 'warning', 'bsod_driver'),
      mkIssue('drv_gpu_controller_error', 'warning', 'bsod_driver')
    ];
    assert.equal(evaluateHomeOfficeIssueExclusion(gpuLke[0], gpuLke, homePrefs).blockedByGuard, true);
  });

  it('TS-49-3: wires guard-aware evaluation into CSV/MD/HTML/TXT formatters and UI without bloating AutoDiagnosticsPanel', () => {
    const hoPrefs = setHomeOfficeProfile('home_office');
    const report: FullScanReport = {
      id: 'scan_ts49_3',
      timestamp: '2026-12-23 11:00:00',
      scanDepth: 'deep',
      selectedDomains: ['network_dns'],
      durationMs: 900,
      isLiveRuntime: false,
      targetDrive: 'C:',
      isOfflineTarget: false,
      isWinPE: false,
      overallHealthScore: 70,
      totalChecks: 20,
      totalHealthy: 18,
      telemetry: {
        osCaption: 'Windows 11 Pro',
        osBuild: '26100',
        uptimeHours: 4,
        ramTotalGb: 16,
        ramUsedPercent: 35,
        cFreeGb: 180,
        cTotalGb: 500,
        cFreePercent: 36,
        pendingReboot: false
      },
      domainSummaries: [],
      rootCauseClusters: [],
      diagnosticEvents: [],
      bsodEvents: [],
      issues: [
        mkIssue('net_dns_fail', 'critical', 'network_dns'),
        mkIssue('svc_nlasvc_stopped', 'warning', 'network_dns')
      ]
    };

    const csv = formatDiagnosticReportCsv(report, true, undefined, hoPrefs);
    assert.ok(csv.includes('"GUARDED"'));
    const txt = formatDiagnosticSummaryText(report, true, null, undefined, hoPrefs);
    assert.equal(txt.includes('[가정·사무용 무영향]'), false);

    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'HomeOfficeExclusionDrawer.tsx'),
      'utf8'
    );
    const auditCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticIssuesAuditView.tsx'),
      'utf8'
    );
    assert.ok(drawerCode.includes('evaluateHomeOfficeIssueExclusion'));
    assert.ok(drawerCode.includes('연관 오류 자동 보호'));
    assert.ok(auditCode.includes('evaluateHomeOfficeIssueExclusion'));
    assert.ok(auditCode.includes('blockedByGuard'));

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-50: v0.39.1 deep audit fixes (failure diagnosis isolation, backup shard integrity, settings/backup modal hardening)', () => {
  it('TS-50-1: clears stale raw command failure on fix success and extracts single-digit Win32 error codes', () => {
    resetFixExecutionFailures();

    // Single-digit Win32 codes (Access Denied, File Not Found, Path Not Found) are captured; Error 0 is skipped
    assert.equal(extractDiagnosticErrorCode('DISM failed: Error 5 Access denied'), 'Error 5');
    assert.equal(extractDiagnosticErrorCode('System Error: 2 cannot find file'), 'Error 2');
    assert.equal(extractDiagnosticErrorCode('작업 실패 오류: 3'), 'Error 3');
    assert.equal(extractDiagnosticErrorCode('Operation completed with Error 0'), null);

    // Fix A captures a raw failure then succeeds (clearFixExecutionFailure must also clear lastRawCommandFailure)
    recordRawCommandFailure({
      commandText: 'Get-BrokenCmdlet -BadFlag',
      error: 'ParserError: Unexpected token',
      output: '',
      exitCode: 1,
      shell: 'ps'
    });
    clearFixExecutionFailure('fixA');

    // Fix B fails immediately without its own stderr; it must NOT inherit Fix A's ParserError
    const recB = recordFixExecutionFailure({
      fixKey: 'fixB',
      isAdmin: true,
      isWinPE: false,
      isOfflineTarget: false
    });
    assert.equal(recB.error, undefined);
    assert.equal(recB.commandText, undefined);
    assert.equal(recB.exitCode, null);
    resetFixExecutionFailures();
  });

  it('TS-50-2: computes padded base64 sizes accurately and retains safe main.js sharded report ingestion', async () => {
    const uploader = await import('../src/components/delivery/ShopStampSignatureUploader');
    assert.equal(uploader.estimateDataUrlBytes('data:image/png;base64,AAAA'), 3);
    assert.equal(uploader.estimateDataUrlBytes('data:image/png;base64,AAA='), 2);
    assert.equal(uploader.estimateDataUrlBytes('data:image/png;base64,AA=='), 1);

    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainCode.includes('ingestServerReport'));
    assert.ok(mainCode.includes('resolveSafeRecordPath'));
    assert.ok(mainCode.includes("ipcMain.handle('delete-server-report'"));
  });

  it('TS-50-3: verifies SettingsModal and ServerBackupCard audit hardening and AutoDiagnosticsPanel line guard', () => {
    const settingsCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'shell', 'SettingsModal.tsx'),
      'utf8'
    );
    assert.ok(settingsCode.includes('SHOP_PROFILE_CHANGE_EVENT'));
    assert.ok(settingsCode.includes('noticeTimerRef'));
    assert.ok(settingsCode.includes('<AlertCircle'));
    assert.ok(settingsCode.includes("role={notice.ok ? 'status' : 'alert'}"));
    assert.ok(settingsCode.includes('Math.min(120, Math.max(0,'));
    assert.equal(settingsCode.includes('window.open('), false);
    assert.equal(settingsCode.includes('window.alert('), false);
    assert.equal(settingsCode.includes('window.confirm('), false);

    assert.equal(
      fs.existsSync(path.join(ROOT_DIR, 'src', 'components', 'server', 'ServerBackupCard.tsx')),
      false
    );

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-51. Expanded High-FP Auto-Registration & Evidence-Aware Auto-Guard (v0.40.0)', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  const mkIssue = (
    id: string,
    severity: 'info' | 'warning' | 'critical',
    domain: ScanIssue['domain'],
    overrides: Partial<ScanIssue> = {}
  ): ScanIssue => ({
    id,
    domain,
    severity,
    titleKo: id,
    titleEn: id,
    evidenceKo: id,
    evidenceEn: id,
    impactKo: id,
    impactEn: id,
    recommendedFixKey: 'cleanTemp',
    safeToBatch: true,
    needsReboot: false,
    ...overrides
  });

  it('TS-51-1: registers 6 new verified high-FP entries (total 50: 44 home_office / 50 home) with zero critical leaks', () => {
    const newBoth = [
      'sec_defender_stale',
      'net_adapter_driver_errors',
      'hive_crashcontrol_disabled',
      'hive_tdr_delay'
    ];
    const newHomeOnly = ['sec_wscsvc_stopped', 'sim_dns_stale'];
    for (const id of newBoth) {
      const meta = getHomeOfficeExclusionMeta(id);
      assert.ok(meta, `Missing rule: ${id}`);
      assert.equal(meta.scope, 'both');
      assert.equal(meta.isHighFalsePositive, true);
      assert.ok(meta.guard);
    }
    for (const id of newHomeOnly) {
      const meta = getHomeOfficeExclusionMeta(id);
      assert.ok(meta, `Missing rule: ${id}`);
      assert.equal(meta.scope, 'home');
      assert.equal(meta.isHighFalsePositive, true);
      assert.ok(meta.guard);
    }
    assert.equal(HOME_OFFICE_EXCLUSION_CATALOG.length, 50);
    assert.equal(getHomeOfficeExclusionMeta('sec_defender_stopped'), null);
    assert.equal(getHomeOfficeExclusionMeta('sec_suspicious_scheduled_tasks'), null);
    assert.equal(getHomeOfficeExclusionMeta('int_bcd_security_relaxed'), null);
  });

  it('TS-51-2: protects RealTime=false via evidence guard and keeps real corroborating faults visible', () => {
    const hoPrefs = setHomeOfficeProfile('home_office');
    const homePrefs = setHomeOfficeProfile('home');

    // Defender stale with RealTime=true alone is excluded
    const staleRtOn = mkIssue('sec_defender_stale', 'warning', 'security_shell', {
      evidenceKo: 'RealTime=true · SignatureAge=10일',
      evidenceEn: 'RealTime=true · SignatureAge=10d'
    });
    assert.equal(evaluateHomeOfficeIssueExclusion(staleRtOn, [staleRtOn], hoPrefs).excluded, true);

    // Defender stale with RealTime=false MUST stay visible (evidence guard)
    const staleRtOff = mkIssue('sec_defender_stale', 'warning', 'security_shell', {
      evidenceKo: 'RealTime=false · SignatureAge=10일',
      evidenceEn: 'RealTime=false · SignatureAge=10d'
    });
    const rtOffEval = evaluateHomeOfficeIssueExclusion(staleRtOff, [staleRtOff], hoPrefs);
    assert.equal(rtOffEval.excluded, false);
    assert.equal(rtOffEval.blockedByGuard, true);

    // Network adapter warnings kept when real DNS outage exists
    const netPair = [
      mkIssue('net_adapter_driver_errors', 'warning', 'network_dns'),
      mkIssue('net_dns_fail', 'critical', 'network_dns')
    ];
    assert.equal(evaluateHomeOfficeIssueExclusion(netPair[0], netPair, hoPrefs).blockedByGuard, true);

    // Offline hive crashcontrol kept when BSOD exists, excluded alone
    const hiveOnly = [mkIssue('hive_crashcontrol_disabled', 'warning', 'bsod_driver')];
    assert.equal(evaluateHomeOfficeIssueExclusion(hiveOnly[0], hiveOnly, hoPrefs).excluded, true);
    const hiveWithBsod = [
      hiveOnly[0],
      mkIssue('bsod_code_0x000000ef', 'critical', 'bsod_driver')
    ];
    assert.equal(
      evaluateHomeOfficeIssueExclusion(hiveWithBsod[0], hiveWithBsod, hoPrefs).blockedByGuard,
      true
    );

    // hive_tdr_delay info excluded alone, warning kept visible
    assert.equal(
      evaluateHomeOfficeIssueExclusion(
        mkIssue('hive_tdr_delay', 'info', 'perf_power'),
        [],
        hoPrefs
      ).excluded,
      true
    );
    assert.equal(
      evaluateHomeOfficeIssueExclusion(
        mkIssue('hive_tdr_delay', 'warning', 'perf_power'),
        [],
        hoPrefs
      ).blockedByGuard,
      true
    );

    // Home-only sec_wscsvc_stopped & sim_dns_stale excluded alone in home mode, guarded when real fault exists
    const wscAlone = [mkIssue('sec_wscsvc_stopped', 'warning', 'security_shell')];
    assert.equal(evaluateHomeOfficeIssueExclusion(wscAlone[0], wscAlone, homePrefs).excluded, true);
    const wscGuarded = [
      wscAlone[0],
      mkIssue('sec_firewall_stopped', 'critical', 'security_shell')
    ];
    assert.equal(
      evaluateHomeOfficeIssueExclusion(wscGuarded[0], wscGuarded, homePrefs).blockedByGuard,
      true
    );

    const dnsStale = [mkIssue('sim_dns_stale', 'warning', 'network_dns')];
    assert.equal(evaluateHomeOfficeIssueExclusion(dnsStale[0], dnsStale, homePrefs).excluded, true);
  });

  it('TS-51-3: auto-registers safe high-FP detections into persisted exception list while skipping guarded/disabled/policyLocked items', () => {
    // Off profile must NOT auto-register anything
    const offRes = autoRegisterFalsePositiveExceptions([
      mkIssue('net_adapter_driver_errors', 'warning', 'network_dns')
    ]);
    assert.equal(offRes.newlyRegisteredIds.length, 0);

    // Home & Office profile auto-registers unguarded both-scope high-FP items only
    let prefs = setHomeOfficeProfile('home_office');
    // Manually opt out of wu_cbs_panther_errors
    prefs = toggleHomeOfficeRule('wu_cbs_panther_errors');
    const scanIssues: ScanIssue[] = [
      mkIssue('net_adapter_driver_errors', 'warning', 'network_dns'),
      mkIssue('sec_defender_stale', 'warning', 'security_shell', {
        evidenceKo: 'RealTime=false · SignatureAge=12일'
      }),
      mkIssue('wu_cbs_panther_errors', 'info', 'update_store'),
      mkIssue('sec_wscsvc_stopped', 'warning', 'security_shell'),
      mkIssue('int_msi_stuck', 'info', 'update_store', { policyLocked: true })
    ];

    const res = autoRegisterFalsePositiveExceptions(scanIssues, prefs);
    assert.deepEqual(res.newlyRegisteredIds, ['net_adapter_driver_errors']);
    assert.ok(res.skippedGuardedIds.includes('sec_defender_stale'));
    assert.equal(res.prefs.autoRegisteredIds?.includes('net_adapter_driver_errors'), true);
    assert.equal(res.prefs.autoRegisteredIds?.includes('wu_cbs_panther_errors'), false);
    assert.equal(res.prefs.autoRegisteredIds?.includes('sec_wscsvc_stopped'), false);
    assert.equal(res.prefs.autoRegisteredIds?.includes('int_msi_stuck'), false);
    assert.ok(res.prefs.autoRegisteredMeta?.net_adapter_driver_errors?.registeredAt);

    // Toggle off auto-registration and clear records
    const disabledAuto = setAutoRegisterHighFp(false);
    assert.equal(disabledAuto.autoRegisterHighFp, false);
    const blockedRes = autoRegisterFalsePositiveExceptions(
      [mkIssue('hive_crashcontrol_disabled', 'warning', 'bsod_driver')],
      disabledAuto
    );
    assert.equal(blockedRes.newlyRegisteredIds.length, 0);

    const cleared = clearAutoRegisteredExceptions();
    assert.deepEqual(cleared.autoRegisteredIds, []);

    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'HomeOfficeExclusionDrawer.tsx'),
      'utf8'
    );
    const summaryCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'),
      'utf8'
    );
    assert.ok(drawerCode.includes('home-office-auto-register-toggle'));
    assert.ok(drawerCode.includes('home-office-clear-auto-btn'));
    assert.ok(drawerCode.includes('자동 등록됨'));
    assert.ok(summaryCode.includes('autoRegisterFalsePositiveExceptions'));

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-52. Manual False-Positive Exception Manager Dialog & CRUD Service (v0.41.0)', () => {
  const mkCustomIssue = (
    id: string,
    severity: ScanIssue['severity'],
    domain: ScanIssue['domain'],
    overrides: Partial<ScanIssue> = {}
  ): ScanIssue => ({
    id,
    domain,
    severity,
    titleKo: `테스트 ${id}`,
    titleEn: `Test ${id}`,
    evidenceKo: '테스트 근거',
    evidenceEn: 'Test evidence',
    impactKo: '테스트 영향',
    impactEn: 'Test impact',
    recommendedFixKey: '',
    safeToBatch: false,
    needsReboot: false,
    ...overrides
  });

  beforeEach(() => {
    resetHomeOfficeExclusionPrefs();
  });

  it('TS-52-1: supports manual add/remove/clear with ID validation, duplicate rejection, and protected critical ID blocking', () => {
    // Reject invalid ID & empty title
    assert.equal(addCustomExclusionEntry({ id: 'a', title: 'Too short' }).errorCode, 'invalid_id');
    assert.equal(addCustomExclusionEntry({ id: 'bad id!', title: 'Invalid chars' }).errorCode, 'invalid_id');
    assert.equal(addCustomExclusionEntry({ id: 'custom_ok', title: '   ' }).errorCode, 'empty_title');

    // Block protected critical hardware/security/BSOD IDs
    assert.equal(isProtectedCriticalIssueId('int_smart_warning'), true);
    assert.equal(isProtectedCriticalIssueId('sec_defender_stopped'), true);
    assert.equal(isProtectedCriticalIssueId('bsod_code_0x0000007e'), true);
    assert.equal(
      addCustomExclusionEntry({ id: 'sec_defender_stopped', title: 'Hide defender' }).errorCode,
      'protected_critical'
    );
    assert.equal(
      addCustomExclusionEntry({ id: 'bsod_code_0x000000ef', title: 'Hide bsod' }).errorCode,
      'protected_critical'
    );

    // Block duplicates against built-in catalog
    assert.equal(
      addCustomExclusionEntry({ id: 'perf_temp_bloat', title: 'Temp' }).errorCode,
      'duplicate_builtin'
    );

    // Add valid manual entry
    const added = addCustomExclusionEntry({
      id: 'custom_pos_agent_notice',
      title: '매장 POS 에이전트 지연 안내',
      category: 'optional_service',
      scope: 'both',
      domain: 'apps_runtime',
      reason: '매장 전용 프로그램 상시 실행으로 정상'
    });
    assert.equal(added.ok, true);
    assert.equal(added.prefs.customEntries?.length, 1);
    assert.equal(loadHomeOfficeExclusionPrefs().customEntries?.[0].id, 'custom_pos_agent_notice');

    // Duplicate custom ID rejected case-insensitively
    assert.equal(
      addCustomExclusionEntry({ id: 'CUSTOM_POS_AGENT_NOTICE', title: 'Dup' }).errorCode,
      'duplicate_custom'
    );

    // Display metadata resolves custom entry
    const meta = getHomeOfficeExclusionDisplayMeta('custom_pos_agent_notice', added.prefs);
    assert.ok(meta);
    assert.equal(meta?.titleKo, '매장 POS 에이전트 지연 안내');
    assert.equal(meta?.reasonKo, '매장 전용 프로그램 상시 실행으로 정상');

    // Remove single & clear all
    const afterRemove = removeCustomExclusionEntry('custom_pos_agent_notice');
    assert.equal(afterRemove.customEntries?.length, 0);

    addCustomExclusionEntry({ id: 'custom_item_1', title: 'One' });
    addCustomExclusionEntry({ id: 'custom_item_2', title: 'Two' });
    const cleared = clearCustomExclusionEntries();
    assert.equal(cleared.customEntries?.length, 0);
  });

  it('TS-52-2: opts out single auto-registered item, applies custom entries even when profile is off, and annotates reports', () => {
    // 1. Single auto-registered removal opts out so it does not immediately re-register
    let prefs = setHomeOfficeProfile('home_office');
    const autoScan = [mkCustomIssue('net_adapter_driver_errors', 'warning', 'network_dns')];
    const autoRes = autoRegisterFalsePositiveExceptions(autoScan, prefs);
    assert.deepEqual(autoRes.newlyRegisteredIds, ['net_adapter_driver_errors']);

    const afterSingleRemove = removeAutoRegisteredException('net_adapter_driver_errors');
    assert.equal(afterSingleRemove.autoRegisteredIds?.includes('net_adapter_driver_errors'), false);
    assert.equal(afterSingleRemove.disabledIds.includes('net_adapter_driver_errors'), true);

    const retryAuto = autoRegisterFalsePositiveExceptions(autoScan, afterSingleRemove);
    assert.equal(retryAuto.newlyRegisteredIds.length, 0);

    // 2. Manual custom entry excludes matching issue even when profile === 'off', but respects policyLocked
    resetHomeOfficeExclusionPrefs();
    const added = addCustomExclusionEntry({
      id: 'custom_intranet_proxy_warn',
      title: '사내 인트라넷 프록시 경고',
      reason: '사내망 정상 구성'
    });
    assert.equal(added.prefs.profile, 'off');
    assert.equal(getEffectiveHomeOfficeExcludedIds(added.prefs).has('custom_intranet_proxy_warn'), true);

    const normalIssue = mkCustomIssue('custom_intranet_proxy_warn', 'warning', 'network_dns');
    const lockedIssue = mkCustomIssue('custom_intranet_proxy_warn', 'warning', 'network_dns', {
      policyLocked: true
    });
    assert.equal(evaluateHomeOfficeIssueExclusion(normalIssue, [normalIssue], added.prefs).excluded, true);
    assert.equal(evaluateHomeOfficeIssueExclusion(lockedIssue, [lockedIssue], added.prefs).excluded, false);

    // 3. Report formatters render custom entry reason
    const report: FullScanReport = {
      id: 'ts52-report',
      timestamp: '2026-12-24 00:00:00',
      scanDepth: 'deep',
      selectedDomains: ['network_dns'],
      durationMs: 10000,
      isLiveRuntime: false,
      targetDrive: 'C:',
      isOfflineTarget: false,
      isWinPE: false,
      overallHealthScore: 95,
      totalChecks: 11,
      totalHealthy: 10,
      telemetry: {
        osCaption: 'Windows 11 Pro',
        osBuild: '26100',
        uptimeHours: 3,
        ramTotalGb: 16,
        ramUsedPercent: 35,
        cFreeGb: 200,
        cTotalGb: 500,
        cFreePercent: 40,
        pendingReboot: false
      },
      domainSummaries: [],
      rootCauseClusters: [],
      diagnosticEvents: [],
      bsodEvents: [],
      issues: [normalIssue]
    };
    const md = formatDiagnosticReportMarkdown(report, true, null, [], added.prefs);
    const html = formatDiagnosticReportHtml(report, true, null, undefined, [], added.prefs);
    const csv = formatDiagnosticReportCsv(report, true, [], added.prefs);
    assert.ok(md.includes('사내망 정상 구성'));
    assert.ok(html.includes('HOME/OFFICE') || html.includes('무영향'));
    assert.ok(csv.includes('"YES"'));
  });

  it('TS-52-3: wires FalsePositiveExceptionManagerModal safely across summary, drawer, audit, and settings with zero native popups', () => {
    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'FalsePositiveExceptionManagerModal.tsx'),
      'utf8'
    );
    const summaryCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'),
      'utf8'
    );
    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'HomeOfficeExclusionDrawer.tsx'),
      'utf8'
    );
    const auditCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticIssuesAuditView.tsx'),
      'utf8'
    );
    const settingsCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'shell', 'SettingsModal.tsx'),
      'utf8'
    );

    // Zero unsafe browser popups / raw HTML injection
    assert.ok(!/\bwindow\.(open|alert|confirm)\s*\(/.test(modalCode));
    assert.ok(!modalCode.includes('dangerouslySetInnerHTML'));
    assert.ok(modalCode.includes("e.key !== 'Escape'"));
    assert.ok(modalCode.includes('fp-exception-manager-modal'));
    assert.ok(modalCode.includes('fp-manager-add-form'));
    assert.ok(modalCode.includes('fp-manager-delete-'));
    assert.ok(modalCode.includes('removeAutoRegisteredException'));

    // Wired entry points
    assert.ok(summaryCode.includes('FalsePositiveExceptionManagerModal'));
    assert.ok(summaryCode.includes('open-fp-manager-modal-btn'));
    assert.ok(drawerCode.includes('open-fp-manager-from-drawer-btn'));
    assert.ok(auditCode.includes('getHomeOfficeExclusionDisplayMeta'));
    assert.ok(settingsCode.includes('settings-open-fp-manager-btn'));
    assert.ok(settingsCode.includes('FalsePositiveExceptionManagerModal'));

    // AutoDiagnosticsPanel strictly remains under 3250 lines
    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-53: Cumulative false-positive category statistics & Recharts visualization', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  const makeIssue = (
    id: string,
    severity: ScanIssue['severity'] = 'warning',
    domain: ScanIssue['domain'] = 'perf_power',
    overrides: Partial<ScanIssue> = {}
  ): ScanIssue => ({
    id,
    domain,
    severity,
    titleKo: id,
    titleEn: id,
    evidenceKo: 'RealTime=true',
    evidenceEn: 'RealTime=true',
    impactKo: 'impact',
    impactEn: 'impact',
    recommendedFixKey: 'cleanTemp',
    safeToBatch: true,
    needsReboot: false,
    ...overrides
  });

  it('TS-53-1: records only excluded items per category, deduplicates by scanId, caps history at 30, and clears cleanly', () => {
    let prefs = setHomeOfficeProfile('home_office');
    const devEntry = HOME_OFFICE_EXCLUSION_CATALOG.find(
      (e) => e.category === 'dev_diag' && e.scope === 'both'
    );
    const cacheEntry = HOME_OFFICE_EXCLUSION_CATALOG.find(
      (e) => e.category === 'cache_cleanup' && e.scope === 'both'
    );
    assert.ok(devEntry && cacheEntry);

    const added = addCustomExclusionEntry(
      {
        id: 'custom_ts53_opt',
        title: 'TS53 optional service',
        category: 'optional_service',
        scope: 'both'
      },
      prefs
    );
    assert.equal(added.ok, true);
    prefs = added.prefs;

    const issues: ScanIssue[] = [
      makeIssue(devEntry.id, 'info', 'apps_runtime'),
      makeIssue(cacheEntry.id, 'info', 'perf_power'),
      makeIssue('custom_ts53_opt', 'warning', 'apps_runtime'),
      makeIssue('sec_defender_stopped', 'critical', 'security_shell')
    ];

    // Record first scan
    prefs = recordFilteredExclusionStats('scan-ts53-1', issues, prefs, '2026-12-24T01:00:00Z');
    assert.equal(prefs.filterStatsHistory?.length, 1);
    const first = prefs.filterStatsHistory![0];
    assert.equal(first.scanId, 'scan-ts53-1');
    assert.equal(first.counts.dev_diag, 1);
    assert.equal(first.counts.cache_cleanup, 1);
    assert.equal(first.counts.optional_service, 1);
    assert.equal(first.counts.perf_tuning, 0);
    assert.equal(first.totalFiltered, 3);

    // Duplicate scanId must not double-record
    const dedup = recordFilteredExclusionStats('scan-ts53-1', issues, prefs, '2026-12-24T01:05:00Z');
    assert.equal(dedup.filterStatsHistory?.length, 1);

    // Zero-filtered scan must be skipped
    const zeroSkipped = recordFilteredExclusionStats(
      'scan-ts53-zero',
      [makeIssue('sec_defender_stopped', 'critical', 'security_shell')],
      prefs,
      '2026-12-24T01:10:00Z'
    );
    assert.equal(zeroSkipped.filterStatsHistory?.length, 1);

    // History cap enforcement (MAX_FILTER_STATS_HISTORY = 30)
    assert.equal(MAX_FILTER_STATS_HISTORY, 30);
    let capped = prefs;
    for (let i = 2; i <= 35; i++) {
      capped = recordFilteredExclusionStats(
        `scan-ts53-${i}`,
        [makeIssue(devEntry.id, 'info', 'apps_runtime')],
        capped,
        `2026-12-24T02:${String(i).padStart(2, '0')}:00Z`
      );
    }
    assert.equal(capped.filterStatsHistory?.length, 30);
    assert.equal(capped.filterStatsHistory?.[0].scanId, 'scan-ts53-6');
    assert.equal(capped.filterStatsHistory?.[29].scanId, 'scan-ts53-35');

    // Persisted reload & clear
    const reloaded = loadHomeOfficeExclusionPrefs();
    assert.equal(reloaded.filterStatsHistory?.length, 30);
    const cleared = clearFilteredExclusionStats();
    assert.equal(cleared.filterStatsHistory?.length, 0);
    assert.equal(loadHomeOfficeExclusionPrefs().filterStatsHistory?.length, 0);
  });

  it('TS-53-2: builds accurate rule source breakdowns and running cumulative area trend totals', () => {
    let prefs = setHomeOfficeProfile('home_office');
    const devEntry = HOME_OFFICE_EXCLUSION_CATALOG.find(
      (e) => e.category === 'dev_diag' && e.scope === 'both'
    )!;
    const perfEntry = HOME_OFFICE_EXCLUSION_CATALOG.find(
      (e) => e.category === 'perf_tuning' && e.scope === 'both'
    )!;

    // Auto-register one safe high-FP item
    const autoRes = autoRegisterFalsePositiveExceptions(
      [makeIssue('net_adapter_driver_errors', 'warning', 'network_dns')],
      prefs
    );
    prefs = autoRes.prefs;

    // Add one manual custom entry
    const manualRes = addCustomExclusionEntry(
      {
        id: 'custom_ts53_trend_item',
        title: 'Trend item',
        category: 'cache_cleanup',
        scope: 'both'
      },
      prefs
    );
    prefs = manualRes.prefs;

    const scan1 = [
      makeIssue(devEntry.id, 'info', 'apps_runtime'),
      makeIssue('custom_ts53_trend_item', 'info', 'perf_power')
    ];
    const scan2 = [
      makeIssue(devEntry.id, 'info', 'apps_runtime'),
      makeIssue(perfEntry.id, 'info', 'perf_power')
    ];

    prefs = recordFilteredExclusionStats('trend-1', scan1, prefs, '2026-12-24T03:00:00Z');
    prefs = recordFilteredExclusionStats('trend-2', scan2, prefs, '2026-12-24T04:00:00Z');

    const breakdown = buildCategoryRuleBreakdownChartData(prefs, scan2);
    assert.equal(breakdown.length, 4);

    const devRow = breakdown.find((d) => d.category === 'dev_diag')!;
    const cacheRow = breakdown.find((d) => d.category === 'cache_cleanup')!;
    const perfRow = breakdown.find((d) => d.category === 'perf_tuning')!;
    assert.equal(devRow.cumulativeFiltered, 2);
    assert.equal(devRow.filteredNow, 1);
    assert.equal(cacheRow.manual, 1);
    assert.equal(cacheRow.cumulativeFiltered, 1);
    assert.equal(cacheRow.filteredNow, 0);
    assert.equal(perfRow.cumulativeFiltered, 1);
    assert.equal(perfRow.filteredNow, 1);

    const totalAuto = breakdown.reduce((sum, r) => sum + r.auto, 0);
    assert.equal(totalAuto, 1);

    const trend = buildCumulativeFilterTrendChartData(prefs);
    assert.equal(trend.length, 2);
    assert.equal(trend[0].dev_diag, 1);
    assert.equal(trend[0].cache_cleanup, 1);
    assert.equal(trend[0].perf_tuning, 0);
    assert.equal(trend[0].totalCumulative, 2);
    assert.equal(trend[1].dev_diag, 2);
    assert.equal(trend[1].cache_cleanup, 1);
    assert.equal(trend[1].perf_tuning, 1);
    assert.equal(trend[1].totalCumulative, 4);
  });

  it('TS-53-3: preserves summary stats recording and streamlined exception manager without heavy Recharts UI', () => {
    assert.equal(
      fs.existsSync(
        path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'ExceptionCategoryStatsChart.tsx')
      ),
      false
    );
    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'FalsePositiveExceptionManagerModal.tsx'),
      'utf8'
    );
    const summaryCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'),
      'utf8'
    );
    const drawerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'HomeOfficeExclusionDrawer.tsx'),
      'utf8'
    );

    assert.equal(modalCode.includes('fp-manager-tab-stats'), false);
    assert.equal(modalCode.includes('ExceptionCategoryStatsChart'), false);
    assert.ok(modalCode.includes("activeTab === 'add' && ("));
    assert.ok(summaryCode.includes('recordFilteredExclusionStats'));
    assert.ok(summaryCode.includes('reportScanId={report.id}'));
    assert.ok(drawerCode.includes('reportScanId'));

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-54: Auto-fix elevation/alternatives, upgraded exception charts & report server exception sync', () => {
  beforeEach(() => {
    resetTestEnvironment();
    resetFixExecutionFailures();
  });

  const makeIssue = (
    id: string,
    severity: ScanIssue['severity'],
    domain: ScanIssue['domain'],
    evidenceKo = 'evidence',
    evidenceEn = 'evidence'
  ): ScanIssue => ({
    id,
    severity,
    domain,
    titleKo: `제목 ${id}`,
    titleEn: `Title ${id}`,
    evidenceKo,
    evidenceEn,
    impactKo: '영향',
    impactEn: 'Impact',
    recommendedFixKey: 'cleanTemp',
    safeToBatch: true,
    needsReboot: false
  });

  it('TS-54-1: recommends admin elevation & prioritized alternative fixes with catalog labels and wires one-click UI buttons', () => {
    // Non-admin access denied should recommend elevation & pick first alternative
    const blocked = diagnoseFixFailure({
      fixKey: 'dism',
      isAdmin: false,
      isOfflineTarget: false,
      error: 'Error 0x80070005 Access is denied'
    });
    assert.equal(blocked.elevationRecommended, true);
    assert.ok(blocked.recommendedNextFixKey === null || typeof blocked.recommendedNextFixKey === 'string');

    const error740 = diagnoseFixFailure({
      fixKey: 'sfc',
      isAdmin: false,
      isOfflineTarget: false,
      error: 'CreateProcess failed; Error 740: elevation required'
    });
    assert.equal(error740.elevationRecommended, true);

    const plan = getAlternativeFixPlan('dism', false);
    assert.ok(plan.length > 0);
    assert.equal(plan[0].priority, 1);
    assert.ok(plan[0].labelKo.length > 0 && plan[0].labelEn.length > 0);
    assert.equal(typeof plan[0].offlineSupported, 'boolean');

    // Static checks for one-click elevation, #1 alternative & evidence copy controls
    const cardCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'FixFailureDiagnosisCard.tsx'),
      'utf8'
    );
    assert.ok(cardCode.includes('fix-failure-elevate-btn'));
    assert.ok(cardCode.includes('fix-failure-primary-alt-btn'));
    assert.ok(cardCode.includes('fix-failure-copy-evidence-btn'));
    assert.ok(cardCode.includes('fix-failure-alt-btn-'));

    const verifyCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticVerificationSummary.tsx'),
      'utf8'
    );
    assert.ok(verifyCode.includes('verify-item-elevate-btn'));
    assert.ok(verifyCode.includes('verify-item-alt-btn'));
    assert.ok(!/\bwindow\.(open|alert|confirm)\s*\(/.test(cardCode));
    assert.ok(!/\bwindow\.(open|alert|confirm)\s*\(/.test(verifyCode));
  });

  it('TS-54-2: tracks Auto-Guard & itemCounts, slices ranges, ranks TOP 10, exports BOM/formula-safe CSV, and wires drill-down UI', () => {
    let prefs = setHomeOfficeProfile('home_office');
    const devEntry = HOME_OFFICE_EXCLUSION_CATALOG.find(
      (e) => e.category === 'dev_diag' && e.scope === 'both'
    )!;
    const customFormula = addCustomExclusionEntry(
      {
        id: 'custom_ts54_formula',
        title: '=SUM(A1:A2)',
        category: 'optional_service',
        scope: 'both'
      },
      prefs
    );
    assert.equal(customFormula.ok, true);
    prefs = customFormula.prefs;

    // Scan with one excluded dev item, one formula-titled custom item, and one guarded Defender stale item
    const scanIssues: ScanIssue[] = [
      makeIssue(devEntry.id, 'info', 'apps_runtime'),
      makeIssue('custom_ts54_formula', 'info', 'apps_runtime'),
      makeIssue('sec_defender_stale', 'warning', 'security_shell', 'RealTime=false', 'RealTime=false')
    ];

    prefs = recordFilteredExclusionStats('ts54-scan-1', scanIssues, prefs, '2026-12-24T05:00:00Z');
    assert.equal(prefs.filterStatsHistory?.length, 1);
    const snap = prefs.filterStatsHistory![0];
    assert.equal(snap.totalFiltered, 2);
    assert.equal(snap.totalGuarded, 1);
    assert.ok((snap.itemCounts?.[devEntry.id] || 0) === 1);
    assert.ok((snap.itemCounts?.['custom_ts54_formula'] || 0) === 1);

    // Range slicer across 20 snapshots
    let many = prefs;
    for (let i = 2; i <= 20; i++) {
      many = recordFilteredExclusionStats(
        `ts54-scan-${i}`,
        [makeIssue(devEntry.id, 'info', 'apps_runtime')],
        many,
        `2026-12-24T06:${String(i).padStart(2, '0')}:00Z`
      );
    }
    assert.equal(filterStatsByRange(many.filterStatsHistory || [], '7').length, 7);
    assert.equal(filterStatsByRange(many.filterStatsHistory || [], '15').length, 15);
    assert.equal(filterStatsByRange(many.filterStatsHistory || [], 'all').length, 20);

    // TOP 10 ranking puts most-frequent devEntry first
    const top10 = buildTopFilteredItemsChartData(many, [], 'all', 10);
    assert.ok(top10.length >= 2);
    assert.equal(top10[0].id, devEntry.id);
    assert.equal(top10[0].count, 20);

    // CSV export emits UTF-8 BOM and formula-escaped title
    const csv = formatExceptionStatsCsv(many, scanIssues, 'all', true);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('"\'=SUM(A1:A2)"'));
    assert.ok(csv.includes('TOP10 오탐지'));
    assert.ok(csv.includes('자동 보호(Auto-Guard)'));

    // Verify retired Recharts stats UI file stays removed
    assert.equal(
      fs.existsSync(
        path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'ExceptionCategoryStatsChart.tsx')
      ),
      false
    );
  });

  it('TS-54-3: exports/merges exception sync bundles cleanly while dead server exception sync stays removed', () => {
    const reportSrvCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'reportServerService.ts'),
      'utf8'
    );
    assert.equal(reportSrvCode.includes('pullHomeOfficeExceptionsFromServer'), false);
    assert.equal(reportSrvCode.includes('pushHomeOfficeExceptionsToServer'), false);

    let local = setHomeOfficeProfile('home_office');
    local = addCustomExclusionEntry(
      {
        id: 'custom_ts54_local',
        title: 'Local rule',
        category: 'dev_diag',
        scope: 'both'
      },
      local
    ).prefs;
    local = recordFilteredExclusionStats(
      'sync-scan-1',
      [makeIssue('custom_ts54_local', 'info', 'apps_runtime')],
      local,
      '2026-12-24T07:00:00Z'
    );

    const bundle = exportHomeOfficeSyncBundle(local, 'Bench A');
    assert.equal(bundle.schemaVersion, 1);
    assert.equal(bundle.sourceLabel, 'Bench A');
    assert.equal(bundle.customEntries.length, 1);

    // Remote bundle has case-duplicate of local + 1 new rule + 1 new scan + 1 duplicate scanId
    const remote = {
      schemaVersion: 1 as const,
      profile: 'home' as const,
      customEntries: [
        {
          id: 'CUSTOM_TS54_LOCAL',
          title: 'Dup local',
          category: 'dev_diag' as const,
          scope: 'both' as const,
          addedAt: '2026-12-24T07:10:00Z',
          source: 'manual' as const
        },
        {
          id: 'custom_ts54_remote',
          title: 'Remote rule',
          category: 'cache_cleanup' as const,
          scope: 'both' as const,
          addedAt: '2026-12-24T07:11:00Z',
          source: 'manual' as const
        }
      ],
      filterStatsHistory: [
        ...bundle.filterStatsHistory,
        {
          scanId: 'sync-scan-2',
          label: '12/24 07:20',
          recordedAt: '2026-12-24T07:20:00Z',
          counts: { dev_diag: 0, cache_cleanup: 1, perf_tuning: 0, optional_service: 0 },
          totalFiltered: 1
        }
      ]
    };

    const merged = mergeSyncedHomeOfficePayload(remote, 'merge', local);
    assert.equal(merged.addedManualCount, 1);
    assert.equal(merged.addedStatsCount, 1);
    assert.equal(merged.prefs.customEntries?.length, 2);
    assert.equal(merged.prefs.filterStatsHistory?.length, 2);

    const replaced = mergeSyncedHomeOfficePayload(remote, 'replace', local);
    assert.equal(replaced.prefs.profile, 'home');
    assert.equal(replaced.prefs.customEntries?.length, 2);

    // Static wiring: local JSON sync helper stays active while dead server /api/exceptions backend stays removed
    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.equal(mainCode.includes("'/api/exceptions'"), false);
    assert.equal(mainCode.includes('exception_sync.json'), false);
    assert.equal(mainCode.includes("ipcMain.handle('pull-exceptions-from-server'"), false);
    assert.equal(mainCode.includes("ipcMain.handle('push-exceptions-to-server'"), false);
    assert.equal(mainCode.includes("ipcMain.handle('get-server-shared-exceptions'"), false);

    const preloadCode = fs.readFileSync(path.join(ROOT_DIR, 'preload.js'), 'utf8');
    assert.equal(preloadCode.includes('pullExceptionsFromServer'), false);
    assert.equal(preloadCode.includes('pushExceptionsToServer'), false);
    assert.equal(preloadCode.includes('getServerSharedExceptions'), false);

    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'FalsePositiveExceptionManagerModal.tsx'),
      'utf8'
    );
    assert.ok(modalCode.includes('fp-manager-category-filter'));
    assert.equal(modalCode.includes('fp-manager-sync-pull-btn'), false);
    assert.equal(modalCode.includes('fp-manager-sync-push-btn'), false);
    assert.ok(!/\bwindow\.(open|alert|confirm)\s*\(/.test(modalCode));
    assert.ok(!modalCode.includes('dangerouslySetInnerHTML'));

    const inboxCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx'), 'utf8');
    assert.equal(inboxCode.includes('pullExceptionsFromServer'), false);
    assert.equal(inboxCode.includes('pushExceptionsToServer'), false);

    // AutoDiagnosticsPanel strictly remains under 3250 lines
    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-55: Exception manager live Auto-Guard summary card & always-visible TOP 10 chart', () => {
  it('TS-55-1: renders live Auto-Guard blocked summary card with expandable guard reasons and no retired TOP 10 chart jump', () => {
    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'FalsePositiveExceptionManagerModal.tsx'),
      'utf8'
    );
    assert.ok(modalCode.includes('fp-manager-auto-guard-card'));
    assert.ok(modalCode.includes('fp-manager-auto-guard-live-count'));
    assert.ok(modalCode.includes('fp-manager-auto-guard-total-count'));
    assert.ok(modalCode.includes('fp-manager-auto-guard-toggle-btn'));
    assert.ok(modalCode.includes('fp-manager-auto-guard-details'));
    assert.equal(modalCode.includes('fp-manager-open-top10-btn'), false);
    assert.ok(modalCode.includes('evaluateHomeOfficeIssueExclusion'));
    assert.ok(!/\bwindow\.(open|alert|confirm)\s*\(/.test(modalCode));
    assert.ok(!modalCode.includes('dangerouslySetInnerHTML'));
  });

  it('TS-55-2: confirms retired ExceptionCategoryStatsChart file is removed and AutoDiagnosticsPanel stays within line limit', () => {
    assert.equal(
      fs.existsSync(
        path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'ExceptionCategoryStatsChart.tsx')
      ),
      false
    );

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-56: DISM/WMI fast-skip live progress & estimated duration reporting', () => {
  it('TS-56-1: calculates exact DISM/WMI time savings and skipped probe count for selected domains', () => {
    const liveAll = estimateHeavyCheckTimeImpact(ALL_SCAN_DOMAIN_IDS, true, false);
    assert.equal(liveAll.affectedDomainSelected, true);
    assert.ok(liveAll.skippedProbeCount > 0);
    assert.ok(liveAll.fullEstimate.maxSec >= liveAll.fastEstimate.maxSec);
    assert.ok(liveAll.savedMaxSec >= 0);

    const noIntegrity = estimateHeavyCheckTimeImpact(['update_store', 'network_dns'], true, false);
    assert.equal(noIntegrity.affectedDomainSelected, false);
    assert.equal(noIntegrity.skippedProbeCount, 0);
    assert.equal(noIntegrity.savedMaxSec, 0);
  });

  it('TS-56-2: emits skipHeavyChecks/ETA in ScanProgressPayload and displays progress & ETA banners cleanly without bloating AutoDiagnosticsPanel', () => {
    const scannerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'),
      'utf8'
    );
    assert.ok(scannerCode.includes('estimatedMinSec?: number'));
    assert.ok(scannerCode.includes('estimatedMaxSec?: number'));
    assert.ok(scannerCode.includes('skipHeavyChecks?: boolean'));
    assert.ok(scannerCode.includes('estimatedMinSec: progressEstimate.minSec'));

    const scopeCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticScopeConfigSection.tsx'),
      'utf8'
    );
    assert.ok(scopeCode.includes('skip-heavy-checks-toggle'));
    assert.ok(scopeCode.includes('skip-heavy-estimate-banner'));
    assert.ok(scopeCode.includes('estimateHeavyCheckTimeImpact'));

    const progressCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticScanProgressPanel.tsx'),
      'utf8'
    );
    assert.ok(progressCode.includes('scan-eta-indicator'));
    assert.ok(progressCode.includes('scan-heavy-mode-banner'));
    assert.ok(progressCode.includes('estimateHeavyCheckTimeImpact'));
    assert.ok(progressCode.includes('DISM·WMI 고속 제외 진행 중'));

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-57: Exception Sync Cleanup & Pairing Key Security', () => {
  it('TS-57-1: keeps pairing keys non-persistent while ensuring dead server exception-sync storage/APIs are removed', () => {
    setSessionPairingKey('top-secret-bench-key-123');
    assert.equal(getSessionPairingKey(), 'top-secret-bench-key-123');

    saveServerEndpoint({
      host: '192.168.0.10',
      port: 47820,
      useHttps: false,
      senderLabel: 'Bench-1'
    });
    const loadedEndpoint = loadServerEndpoint();
    assert.equal(loadedEndpoint.host, '192.168.0.10');

    const rawStored = localStorage.getItem('ahbi_report_server_endpoint_v1') || '';
    assert.ok(!rawStored.includes('top-secret-bench-key-123'));

    const reportSrvCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'reportServerService.ts'),
      'utf8'
    );
    assert.equal(reportSrvCode.includes('EXCEPTION_SYNC_STATUS_KEY'), false);
    assert.equal(reportSrvCode.includes('pullHomeOfficeExceptionsFromServer'), false);
    assert.equal(reportSrvCode.includes('pushHomeOfficeExceptionsToServer'), false);

    setSessionPairingKey('');
    assert.equal(typeof testReportServerEndpoint, 'function');
  });

  it('TS-57-2: confirms ExceptionServerSyncPanel is removed and FalsePositiveExceptionManagerModal has no sync tab bloat', () => {
    assert.equal(
      fs.existsSync(
        path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'ExceptionServerSyncPanel.tsx')
      ),
      false
    );

    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'FalsePositiveExceptionManagerModal.tsx'),
      'utf8'
    );
    assert.equal(modalCode.includes('fp-manager-tab-sync'), false);
    assert.equal(modalCode.includes('fp-manager-footer-sync-status'), false);
    assert.equal(modalCode.includes('ExceptionServerSyncPanel'), false);
    assert.equal(modalCode.includes('saveExceptionSyncStatus'), false);
    assert.ok(!modalCode.includes('dangerouslySetInnerHTML'));
    assert.ok(!modalCode.includes('window.open('));
    assert.ok(!modalCode.includes('window.alert('));
    assert.ok(!modalCode.includes('window.confirm('));

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-58: Auto-Repair & DISM/WMI Permission/Failure One-Click Recovery Alert UI', () => {
  beforeEach(() => {
    resetTestEnvironment();
    resetFixExecutionFailures();
  });

  it('TS-58-1: validates expanded DISM/WMI/optimization ALTERNATIVE_FIX_MAP, latest-failure lookup, and buildOneClickRecoveryGuide', () => {
    for (const [sourceKey, suggestions] of Object.entries(ALTERNATIVE_FIX_MAP)) {
      assert.ok(FIX_COMMAND_CATALOG[sourceKey], `Source key missing in catalog: ${sourceKey}`);
      assert.ok(suggestions.length > 0, `Empty suggestions for ${sourceKey}`);
      for (const s of suggestions) {
        assert.ok(FIX_COMMAND_CATALOG[s.fixKey], `Alternative fixKey missing in catalog: ${s.fixKey}`);
      }
    }

    // 1. Permission error on DISM optimization task
    const permGuide = buildOneClickRecoveryGuide({
      fixKey: 'resetWMI',
      title: 'WMI 저장소 초기화',
      message: '권한 부족',
      error: 'Error 0x80070005 Access is denied.',
      isAdmin: false
    });
    assert.equal(permGuide.isPermissionError, true);
    assert.equal(permGuide.isDismOrWmiTask, true);
    assert.equal(permGuide.alternatives[0]?.fixKey, 'repairServices');
    assert.ok(permGuide.manualSteps.some((step) => step.command?.includes('winmgmt /verifyrepository')));

    // 2. DISM 0x800f081f source-missing failure
    const dismGuide = buildOneClickRecoveryGuide({
      fixKey: 'dism',
      title: 'DISM 구성 요소 복구',
      error: 'Error: 0x800f081f The source files could not be found.',
      isAdmin: true
    });
    assert.equal(dismGuide.isDismOrWmiTask, true);
    assert.equal(dismGuide.diagnosis.matchedCode, '0x800f081f');
    assert.ok(dismGuide.alternatives.some((alt) => alt.fixKey === 'sfc'));
    assert.ok(dismGuide.manualSteps.some((step) => step.command?.includes('/Source:WIM:')));

    // 3. Batch failure fallback picks up latest recorded failure automatically
    recordFixExecutionFailure({
      fixKey: 'masterRepair',
      error: 'Error 740 requires elevation during DISM step',
      isAdmin: false
    });
    const latest = getLatestFixExecutionFailure();
    assert.equal(latest?.fixKey, 'masterRepair');

    const batchGuide = buildOneClickRecoveryGuide({
      title: '일괄 자동 복구 실패',
      message: '선택한 복구 작업이 모두 실패했습니다.',
      isAdmin: false
    });
    assert.equal(batchGuide.fixKey, 'masterRepair');
    assert.equal(batchGuide.isPermissionError, true);
    assert.equal(batchGuide.isDismOrWmiTask, true);
    assert.ok(batchGuide.alternatives.some((alt) => alt.fixKey === 'deletePendingXml'));

    // 4. Explicit fixKey lookup does not inherit failure record from a different fixKey
    const explicitOther = buildOneClickRecoveryGuide({
      fixKey: 'fixPrintSpooler',
      title: '인쇄 스풀러 복구 실패',
      isAdmin: true
    });
    assert.equal(explicitOther.fixKey, 'fixPrintSpooler');
    assert.equal(explicitOther.isPermissionError, false);
    assert.equal(explicitOther.alternatives[0]?.fixKey, 'fixPrintQueue');

    resetFixExecutionFailures();
    assert.equal(getLatestFixExecutionFailure(), null);
  });

  it('TS-58-2: verifies RecoveryGuidanceAlertPanel & AccessibleStatusBanner one-click recovery wiring and safety constraints', () => {
    const panelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'RecoveryGuidanceAlertPanel.tsx'),
      'utf8'
    );
    const requiredPanelTokens = [
      'recovery-guidance-alert-panel',
      'recovery-alert-error-code',
      'recovery-alert-elevate-btn',
      'recovery-alert-primary-alt-btn',
      'recovery-alert-help-btn',
      'recovery-alert-collapse-btn',
      'recovery-alert-steps',
      'recovery-alert-alt-btn-',
      'recovery-alert-copy-cmd-btn'
    ];
    for (const token of requiredPanelTokens) {
      assert.ok(panelCode.includes(token), `RecoveryGuidanceAlertPanel missing ${token}`);
    }
    assert.ok(!/\bwindow\.(open|alert|confirm)\s*\(/.test(panelCode));
    assert.ok(!panelCode.includes('dangerouslySetInnerHTML'));
    assert.ok(!panelCode.includes('border-l-4'));
    assert.ok(!panelCode.includes('border-l-2'));

    const bannerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AccessibleStatusBanner.tsx'),
      'utf8'
    );
    const requiredBannerTokens = [
      'accessible-status-banner',
      'status-banner-elevate-btn',
      'status-banner-primary-alt-btn',
      'status-banner-guide-toggle-btn',
      'buildOneClickRecoveryGuide',
      'getLatestFixExecutionFailure',
      'RecoveryGuidanceAlertPanel',
      'ahbi-run-builtin-fix',
      'systemApi.restartAsAdmin',
      "e.key === 'Escape'"
    ];
    for (const token of requiredBannerTokens) {
      assert.ok(bannerCode.includes(token), `AccessibleStatusBanner missing ${token}`);
    }
    assert.ok(!/\bwindow\.(open|alert|confirm)\s*\(/.test(bannerCode));
    assert.ok(!bannerCode.includes('dangerouslySetInnerHTML'));

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-59: v0.47.1 Self-Reflection Audit, URL/Host/Prototype Hardening & Recovery Accuracy', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-59-1: emits accurate recovery CLI commands for optimization keys and normalizes offline drive safely', () => {
    const powerGuide = buildOneClickRecoveryGuide({
      fixKey: 'enableUltimatePerformance',
      title: '최고 성능 전원 관리 옵션 활성화 실패',
      error: 'Access denied',
      isAdmin: true
    });
    assert.ok(
      powerGuide.manualSteps.some((step) => step.command?.includes('powercfg -restoredefaultschemes')),
      'enableUltimatePerformance must emit powercfg command'
    );
    assert.ok(
      !powerGuide.manualSteps.some((step) => step.command?.includes('dosvc')),
      'enableUltimatePerformance must not fall back to dosvc'
    );

    const purifyGuide = buildOneClickRecoveryGuide({
      fixKey: 'winPurify',
      title: '윈도우 정밀 청소 실패',
      error: 'Blocked by policy',
      isAdmin: true
    });
    assert.ok(purifyGuide.manualSteps.some((step) => step.command === 'cleanmgr /sagerun:1'));

    const serviceGuide = buildOneClickRecoveryGuide({
      fixKey: 'repairServices',
      title: '핵심 서비스 복구 실패',
      error: 'Service locked',
      isAdmin: true
    });
    assert.ok(serviceGuide.manualSteps.some((step) => step.command?.includes('LanmanServer')));

    // Trailing slash normalized without producing double backslash
    const offlineClean = buildOneClickRecoveryGuide({
      fixKey: 'dism',
      title: 'DISM 복구 실패',
      error: '0x800f081f',
      isOfflineTarget: true,
      targetDrive: 'd:\\\\'
    });
    assert.ok(offlineClean.manualSteps.some((step) => step.command?.startsWith('DISM /Image:D:\\ /Cleanup-Image')));

    // Malformed drive string must not be interpolated into DISM /Image:
    const offlineInjected = buildOneClickRecoveryGuide({
      fixKey: 'dism',
      title: 'DISM 복구 실패',
      error: '0x800f081f',
      isOfflineTarget: true,
      targetDrive: 'D:& calc.exe'
    });
    assert.ok(!offlineInjected.manualSteps.some((step) => step.command?.includes('calc.exe')));
    assert.ok(offlineInjected.manualSteps.some((step) => step.command?.includes('DISM /Online')));
  });

  it('TS-59-2: hardens external URL schemes, metadata/link-local host validation, and server autoRegisteredMeta sanitization', () => {
    // Client-side host validator blocks link-local, unspecified, mapped metadata, and accepts LAN/loopback
    assert.equal(validateServerHost('169.254.170.2').valid, false);
    assert.equal(validateServerHost('::').valid, false);
    assert.equal(validateServerHost('[::]').valid, false);
    assert.equal(validateServerHost('::ffff:169.254.169.254').valid, false);
    assert.equal(validateServerHost('fe80::1').valid, false);
    assert.equal(validateServerHost('metadata').valid, false);
    assert.equal(validateServerHost('192.168.0.25').valid, true);
    assert.equal(validateServerHost('127.0.0.1').valid, true);
    assert.equal(validateServerHost('::1').valid, true);
    assert.equal(validateServerHost('shop-server.local').valid, true);

    const systemApiCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    const openUrlBlock = systemApiCode.slice(systemApiCode.indexOf('openExternalUrl: async'));
    assert.ok(openUrlBlock.includes('new URL(trimmed)'));
    assert.ok(openUrlBlock.includes("parsed.protocol !== 'mailto:'"));
    assert.ok(openUrlBlock.includes('window.open(safeUrl'));

    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.equal(mainCode.includes('sanitizeServerAutoRegisteredMeta'), false);
    assert.ok(mainCode.includes("bare.startsWith('169.254.')"));
    assert.ok(mainCode.includes("bare.startsWith('::ffff:169.254.')"));
    assert.ok(mainCode.includes("bare.startsWith('fe80:')"));
    assert.ok(mainCode.includes("parsed = new URL(trimmed);"));
  });

  it('TS-59-3: verifies Multi-Boot offline banner handling, copy error feedback, and sync concurrency/unmount guards', () => {
    const bannerCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AccessibleStatusBanner.tsx'), 'utf8');
    assert.ok(bannerCode.includes('getRuntimeScanContext(targetDrive)'));
    assert.ok(bannerCode.includes('elevateSeqRef'));
    assert.ok(bannerCode.includes('mountedRef'));
    assert.ok(bannerCode.includes('setCopyError('));
    assert.ok(bannerCode.includes('copyError={copyError}'));
    assert.ok(!bannerCode.includes('recoveryGuide.manualSteps.length > 0'));

    const recoveryPanelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'RecoveryGuidanceAlertPanel.tsx'),
      'utf8'
    );
    assert.ok(recoveryPanelCode.includes('recovery-alert-copy-error'));
    assert.ok(recoveryPanelCode.includes('copyError?: string | null'));

    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'FalsePositiveExceptionManagerModal.tsx'),
      'utf8'
    );
    assert.equal(modalCode.includes('syncBusyRef.current'), false);
    assert.equal(modalCode.includes('handleServerPull'), false);

    const progressPanelCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticScanProgressPanel.tsx'),
      'utf8'
    );
    assert.ok(progressPanelCode.includes('getRuntimeScanContext(targetDrive)'));

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-60: v0.48.0 Extended Windows Log & Artifact Diagnostics (18 New Deep Probes)', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-60-1: parses SrtTrail, ntbtlog, dism.log, CompatData XML, setupact, BlueBox, Report.wer, NetSetup, and powercfg HTML cleanly', () => {
    const srt = parseSrtTrailText(
      'Root cause found: Boot critical file ci.dll is corrupt.\nError code = 0x490\nError code = 0x0'
    );
    assert.equal(srt.errorCount, 2);
    assert.equal(srt.errorCode, '0x490');
    assert.ok(srt.rootCause.includes('ci.dll'));

    const ntbt = parseNtbtlogText(
      'BOOTLOG_LOADED \\SystemRoot\\System32\\drivers\\acpi.sys\nBOOTLOG_NOT_LOADED @oem12.inf,%desc%\nBOOTLOG_NOT_LOADED dxgkrnl.sys'
    );
    assert.equal(ntbt.notLoadedCount, 2);
    assert.ok(ntbt.sampleDrivers.includes('dxgkrnl.sys'));

    const dism = parseDismLogText(
      '2026-12-28 01:00:00, Error DISM DISM Package Manager: HRESULT=0x800f081f\n2026-12-28 01:00:01, Info HRESULT=0x00000000'
    );
    assert.equal(dism.errorCount, 1);
    assert.equal(dism.lastErrorCode, '0x800f081f');

    const compat = parseCompatDataXml(
      '<CompatReport><Program Name="LegacyAntivirus" BlockingType="Hard" /><DriverPackage Name="olddrv.inf" BlockingType="None" /></CompatReport>'
    );
    assert.equal(compat.blockerCount, 1);
    assert.deepEqual(compat.sampleBlockers, ['LegacyAntivirus']);

    const setupAct = parseSetupActLogText('2026-12-28 01:00:00, Error MOUPG Failed 0xc1900101');
    assert.equal(setupAct.errorCount, 1);
    assert.equal(setupAct.lastErrorCode, '0xc1900101');

    const blueBox = parseBlueBoxLogText('SetupBox hr=0x80070070 Error: Disk full');
    assert.equal(blueBox.errorCount, 1);
    assert.equal(blueBox.lastErrorCode, '0x80070070');

    const wer = parseReportWerText(
      'EventType=APPCRASH\nAppName=chrome.exe\nSig[3].Value=ntdll.dll\nSig[6].Value=c0000005'
    );
    assert.equal(wer.appName, 'chrome.exe');
    assert.equal(wer.faultModule, 'ntdll.dll');
    assert.equal(wer.exceptionCode, 'c0000005');

    const netSetup = parseNetSetupLogText(
      'NetpJoinDomainOnDs: status: 0x0\nNetpDoDomainJoin: failed with error 0x54b'
    );
    assert.equal(netSetup.errorCount, 1);
    assert.equal(netSetup.lastErrorCode, '0x54b');

    const energy = parsePowerCfgReportHtml('<div>7 Errors, 12 Warnings</div>', 'energy');
    assert.equal(energy.energyErrors, 7);
    assert.equal(energy.energyWarnings, 12);

    const bat = parsePowerCfgReportHtml(
      '<table><tr><td>DESIGN CAPACITY</td><td>50,000 mWh</td></tr><tr><td>FULL CHARGE CAPACITY</td><td>35,000 mWh</td></tr></table>',
      'battery'
    );
    assert.equal(bat.batteryHealthPct, 70);

    const sleep = parsePowerCfgReportHtml('<tr class="sleep-state-red"></tr><tr class="excessive-drain"></tr>', 'sleepstudy');
    assert.equal(sleep.sleepRedSessions, 2);
  });

  it('TS-60-2: registers all 18 extended deep probes with valid catalog fixKeys and safe drive normalization', () => {
    assert.equal(EXTENDED_LOG_PROBES.length, 18);
    assert.equal(EXTENDED_LOG_PREVIEW_SPECS.length, 18);
    const seen = new Set<string>();
    for (const probe of EXTENDED_LOG_PROBES) {
      assert.ok(!seen.has(probe.checkId), `Duplicate checkId: ${probe.checkId}`);
      seen.add(probe.checkId);
      assert.ok(
        probe.recommendedFixKey in FIX_COMMAND_CATALOG,
        `Missing fixKey in catalog: ${probe.recommendedFixKey}`
      );
    }
    assert.equal(sanitizeWinDrivePrefix('d:\\\\'), 'D:');
    assert.equal(sanitizeWinDrivePrefix('D:& calc.exe'), 'C:');
    assert.equal(sanitizeWinDrivePrefix('e'), 'E:');

    const mapped = mapExtendedLogDataToResults(
      'security_shell',
      { defThreat: 1, defStop: 1, taskErr: 6, secFail: 12, secLock: 2 },
      false,
      'C:'
    );
    assert.equal(mapped.checks.length, 2);
    assert.equal(mapped.issues.length, 2);
    assert.ok(mapped.issues.some((i) => i.evidenceEn.includes('no usernames')));
  });

  it('TS-60-3: supports WinPE CMD fallback for file-based logs and keeps AutoDiagnosticsPanel under 3250 lines', () => {
    const srtParts = buildExtendedLogOfflineCmdParts('integrity_disk', 'D:');
    assert.ok(srtParts.some((p) => p.includes('SrtTrail.txt') && p.includes('Error.code.=.0x00*\\>')));
    assert.ok(srtParts.some((p) => p.includes('dism.log') && p.includes('HRESULT=0x00*\\>')));

    const ntbtParts = buildExtendedLogOfflineCmdParts('bsod_driver', 'D:');
    assert.ok(ntbtParts.some((p) => p.includes('type "D:\\Windows\\ntbtlog.txt"')));

    const wuParts = buildExtendedLogOfflineCmdParts('update_store', 'D:');
    assert.ok(wuParts.some((p) => p.includes('$WINDOWS.~BT\\Sources\\Panther\\setupact.log')));

    const parsed = parseExtendedLogOfflineCmdBundle(
      'integrity_disk',
      { EXT_SRTTRAIL: '2', EXT_DISMLOG: '3' },
      'D:'
    );
    assert.deepEqual(
      parsed.checks.map((c) => c.id),
      ['chk_srttrail_log', 'chk_dism_log_file']
    );
    assert.ok(parsed.checks.some((c) => c.id === 'chk_srttrail_log' && c.status === 'failed'));
    assert.ok(parsed.checks.some((c) => c.id === 'chk_dism_log_file' && c.status === 'warning'));
    assert.ok(parsed.issues.some((i) => i.id === 'int_srttrail_failure'));
    assert.ok(parsed.issues.some((i) => i.id === 'int_dism_log_errors'));

    const bsodCmd = parseExtendedLogOfflineCmdBundle('bsod_driver', { EXT_NTBTLOG: '0' }, 'D:');
    assert.deepEqual(bsodCmd.checks.map((c) => c.id), ['chk_ntbtlog_boot_drivers']);

    const netCmd = parseExtendedLogOfflineCmdBundle('network_dns', { EXT_NETSETUP: '0' }, 'D:');
    assert.deepEqual(netCmd.checks.map((c) => c.id), ['chk_netsetup_log']);

    const wuCmd = parseExtendedLogOfflineCmdBundle('update_store', { EXT_SETUPACT: '0', EXT_BLUEBOX: '0' }, 'D:');
    assert.deepEqual(wuCmd.checks.map((c) => c.id), ['chk_panther_compat_log', 'chk_mosetup_wu_etl']);

    const koBat = parsePowerCfgReportHtml(
      '<table><tr><td>설계 용량</td><td>60,000 mWh</td></tr><tr><td>전체 충전 용량</td><td>45,000 mWh</td></tr></table>',
      'battery'
    );
    assert.equal(koBat.batteryHealthPct, 75);

    const extSrc = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsLogDiagnosticsService.ts'),
      'utf8'
    );
    assert.ok(!extSrc.includes('(?!0x0+\\\\b)(0x[0-9a-fA-F]+)'), 'Backtracking regex must not remain in PS scripts');
    assert.ok(extSrc.includes('chk_ext_logs_probe_status_'), 'PS failure must report warning instead of fake green');

    const scannerSrc = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'),
      'utf8'
    );
    assert.ok(scannerSrc.includes("c.id === 'chk_winpe_target_missing'"), 'Missing OS drive must skip extended PS scan');

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-61: v0.49.0 Top-Bar Windows System Restore Point Button & CI Lockfile Sync', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-61-1: wires top-bar Restore Point button safely with task lock, offline guard, and status banner feedback', () => {
    const menuCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'EngineerMenuBar.tsx'),
      'utf8'
    );
    assert.ok(menuCode.includes('header-create-restore-point-btn'));
    assert.ok(menuCode.includes('createRestorePoint(false)'));
    assert.ok(menuCode.includes('getRuntimeScanContext(targetDrive)'));
    assert.ok(menuCode.includes('setActiveTaskLock('));
    assert.ok(menuCode.includes("fixKey: 'createRestorePoint'"));
    assert.ok(menuCode.includes('restoreBusyRef'));
    assert.ok(menuCode.includes('mountedRef'));
    assert.equal(menuCode.includes('window.alert'), false);
    assert.equal(menuCode.includes('window.confirm'), false);
    assert.equal(menuCode.includes('window.open'), false);
    assert.equal(menuCode.includes('dangerouslySetInnerHTML'), false);

    const appCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'App.tsx'), 'utf8');
    assert.ok(appCode.includes('createRestorePoint={createRestorePoint}'));

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });

  it('TS-61-2: reports real Checkpoint-Computer failures instead of fake success and keeps package-lock synced', () => {
    const psCode = getPowerShellCommandForAction('repair-create-custom-restore-point', {
      description: 'AhBi_Test_Point'
    });
    assert.ok(psCode && psCode.includes('-ErrorAction Stop'));
    assert.ok(psCode && psCode.includes('success = $false'));
    assert.ok(psCode && psCode.includes('exit 1'));

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    const lock = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package-lock.json'), 'utf8'));
    assert.equal(lock.version, pkg.version);
    assert.equal(Boolean(pkg.dependencies?.recharts), false, 'recharts should remain removed after v0.56.0 cleanup');
    assert.equal(Boolean(lock.packages?.['node_modules/recharts']), false, 'recharts must not linger in package-lock.json');
  });
});

describe('TS-62: v0.50.0 Preview Host Fix, Fault-Isolated Auto-Scan, Real-Time Progress & Detailed Error Reporting', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-62-1: isolates telemetry failures cleanly in runWindowsAutoScan and flags chk_domain_exception_* in summarizeProbeFailures', async () => {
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
        if (script.includes('scAvNames') || script.includes('TotalVisibleMemorySize')) {
          throw new Error('Telemetry IPC timeout');
        }
        return { success: true, output: '{}' };
      }
    };

    const streamingCallbacks: number[] = [];
    const report = await runWindowsAutoScan(
      ['network_dns'],
      () => {},
      undefined,
      undefined,
      'quick',
      (_doneDom, allSoFar) => {
        streamingCallbacks.push(allSoFar.length);
      }
    );

    assert.ok(report, 'runWindowsAutoScan must complete cleanly even when telemetry throws');
    assert.equal(report.telemetry.osBuild, 'Unknown');
    assert.ok(streamingCallbacks.includes(1), 'onDomainComplete must stream partial domain results');
    const fallbackNote = report.environmentContext?.suppressedNotes.find(
      (n) => n.id === 'telemetry_fetch_fallback'
    );
    assert.ok(fallbackNote, 'telemetry_fetch_fallback note must be recorded on telemetry failure');
    assert.ok(fallbackNote.detailEn.includes('Telemetry IPC timeout'));

    const probeSummary = summarizeProbeFailures([
      {
        domain: 'update_store',
        totalChecks: 1,
        healthyCount: 0,
        healthPercent: 0,
        checks: [
          {
            id: 'chk_domain_exception_update_store',
            labelKo: '업데이트 진단 엔진 실행',
            labelEn: 'Windows Update Scanner Execution',
            measuredKo: '예기치 않은 런타임 오류',
            measuredEn: 'Unexpected scanner exception: Disk handle lost',
            status: 'failed'
          }
        ],
        issues: [],
        durationMs: 12
      }
    ]);
    assert.equal(probeSummary.failedDomainCount, 1);
    assert.equal(probeSummary.anyProbeFailed, true);
    assert.equal(probeSummary.allProbesFailed, true);
    assert.ok(probeSummary.firstErrorEn.includes('Disk handle lost'));
  });

  it('TS-62-2: formats detailed error reports cleanly for both healthy and error-laden scans', () => {
    const cleanReport = buildFullScanReport(
      ['network_dns'],
      [
        {
          domain: 'network_dns',
          totalChecks: 1,
          healthyCount: 1,
          healthPercent: 100,
          checks: [
            {
              id: 'chk_dns_ok',
              labelKo: 'DNS 응답 확인',
              labelEn: 'DNS Resolution Check',
              measuredKo: '정상 응답',
              measuredEn: 'Healthy',
              status: 'passed'
            }
          ],
          issues: [],
          durationMs: 15
        }
      ],
      {
        osCaption: 'Microsoft Windows 11 Pro',
        osBuild: '26100',
        osDisplayVersion: '24H2',
        osUbr: '1742',
        uptimeHours: 2.0,
        ramTotalGb: 32,
        ramUsedPercent: 35,
        cFreeGb: 250,
        cTotalGb: 500,
        cFreePercent: 50,
        pendingReboot: false
      },
      'quick',
      true,
      15,
      false,
      'C:',
      false
    );

    const cleanTxtEn = buildDetailedErrorSummaryText(cleanReport, cleanReport.issues, false);
    assert.ok(cleanTxtEn.includes('Critical 0 · Warning 0 · Info 0 · Failed Probes 0 · Warning Probes 0'));
    assert.ok(cleanTxtEn.includes('No errors found. All inspected diagnostic areas passed cleanly.'));

    const criticalIssue: ScanIssue = {
      id: 'iss_dism_corrupt',
      domain: 'integrity_disk',
      severity: 'critical',
      titleKo: '시스템 파일 손상 감지',
      titleEn: 'System File Corruption Detected',
      evidenceKo: 'CBS 손상 로그 발견',
      evidenceEn: 'CBS corruption entries found',
      impactKo: '시스템 업데이트 실패 유발',
      impactEn: 'Causes Windows Update failures',
      recommendedFixKey: 'dism',
      needsReboot: true,
      safeToBatch: true,
      estimatedSec: 60
    };
    const infoIssue: ScanIssue = {
      id: 'iss_dns_info',
      domain: 'network_dns',
      severity: 'info',
      titleKo: 'DNS 캐시 안내',
      titleEn: 'DNS Cache Info',
      evidenceKo: '오래된 캐시 항목',
      evidenceEn: 'Stale cache entries',
      impactKo: '경미한 지연 가능',
      impactEn: 'Minor lookup delay possible',
      recommendedFixKey: 'dnsFlush',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 5
    };

    const errorReport = buildFullScanReport(
      ['network_dns', 'integrity_disk'],
      [
        {
          domain: 'network_dns',
          totalChecks: 1,
          healthyCount: 0,
          healthPercent: 50,
          checks: [
            {
              id: 'chk_dns_warn',
              labelKo: 'DNS 응답 지연',
              labelEn: 'DNS Latency',
              measuredKo: '180ms',
              measuredEn: '180ms',
              status: 'warning'
            }
          ],
          issues: [infoIssue],
          durationMs: 20
        },
        {
          domain: 'integrity_disk',
          totalChecks: 1,
          healthyCount: 0,
          healthPercent: 0,
          checks: [
            {
              id: 'chk_sfc_fail',
              labelKo: '시스템 파일 검사',
              labelEn: 'SFC Integrity',
              measuredKo: '손상 발견',
              measuredEn: 'Corruption detected',
              status: 'failed'
            }
          ],
          issues: [criticalIssue],
          durationMs: 30
        }
      ],
      cleanReport.telemetry,
      'deep',
      true,
      50,
      false,
      'C:',
      false
    );

    const errTxtKo = buildDetailedErrorSummaryText(errorReport, errorReport.issues, true);
    assert.ok(errTxtKo.includes('Critical 1 · Warning 0 · Info 1 · 실패 프로브 1 · 경고 프로브 1'));
    assert.ok(errTxtKo.includes('[1. 비정상 / 실패 진단 프로브]'));
    assert.ok(errTxtKo.includes('[2. 상세 오류 및 권장 조치 내역]'));
    assert.ok(errTxtKo.includes('시스템 파일 손상 감지'));
    assert.ok(errTxtKo.includes('dism (재부팅 필요)'));
    assert.ok(
      errTxtKo.indexOf('[CRITICAL]') < errTxtKo.indexOf('[INFO]'),
      'Critical issues must be sorted ahead of Info issues'
    );
  });

  it('TS-62-3: fixes preview host blocking & circular chunks, streams live errors, adds summary error report export, and preserves line limit', () => {
    const viteCfg = fs.readFileSync(path.join(ROOT_DIR, 'vite.config.ts'), 'utf8');
    assert.ok(viteCfg.includes('allowedHosts: true'), 'vite server must allow preview hosts');
    assert.ok(
      viteCfg.includes('/\\/node_modules\\/(react|react-dom|scheduler)\\//.test(norm)'),
      'vendor-react chunk rule must match exact react/react-dom/scheduler paths to avoid circular chunk cycles'
    );

    const progressPanel = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticScanProgressPanel.tsx'),
      'utf8'
    );
    assert.ok(progressPanel.includes('scan-live-metrics-strip'));
    assert.ok(progressPanel.includes('live-diagnostic-findings-feed'));
    assert.equal(progressPanel.includes('window.alert'), false);
    assert.equal(progressPanel.includes('window.confirm'), false);
    assert.equal(progressPanel.includes('window.open'), false);
    assert.equal(progressPanel.includes('dangerouslySetInnerHTML'), false);
    assert.equal(progressPanel.includes('border-l-4'), false);

    const summaryView = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'),
      'utf8'
    );
    assert.ok(summaryView.includes('summary-severity-breakdown'));
    assert.ok(summaryView.includes('summary-copy-error-report-btn'));
    assert.ok(summaryView.includes('buildDetailedErrorSummaryText'));
    assert.ok(summaryView.includes('mountedRef'));
    assert.equal(summaryView.includes('window.alert'), false);
    assert.equal(summaryView.includes('window.confirm'), false);
    assert.equal(summaryView.includes('window.open'), false);
    assert.equal(summaryView.includes('dangerouslySetInnerHTML'), false);
    assert.equal(summaryView.includes('border-l-4'), false);

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-63: v0.51.0 post-fix verification hardening (cutoff logs, awaited persistence, 4-state audit)', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-63-1: classifies exact-match 4-state verification outcomes and awaits disk baseline persistence', async () => {
    assert.ok(HISTORICAL_FILE_LOG_ISSUE_IDS.has('int_dism_log_errors'));
    assert.ok(HISTORICAL_FILE_LOG_ISSUE_IDS.has('wu_cbs_panther_errors'));
    assert.equal(isHistoricalFileLogIssueId('int_dism_log_errors'), true);
    assert.equal(isHistoricalFileLogIssueId('int_sfc_corrupt'), false);

    const targets = [
      {
        id: 'int_sfc_corrupt',
        domain: 'integrity_disk' as const,
        titleKo: '시스템 파일 손상',
        titleEn: 'System file corruption',
        recommendedFixKey: 'dism'
      },
      {
        id: 'int_dism_log_errors',
        domain: 'integrity_disk' as const,
        titleKo: 'DISM 로그 오류',
        titleEn: 'DISM log errors',
        recommendedFixKey: 'sfc'
      },
      {
        id: 'net_dns_stale',
        domain: 'network_dns' as const,
        titleKo: 'DNS 지연',
        titleEn: 'DNS stale',
        recommendedFixKey: 'flushDNS'
      },
      {
        id: 'wu_service_stopped',
        domain: 'update_store' as const,
        titleKo: '업데이트 서비스 중지',
        titleEn: 'Update service stopped',
        recommendedFixKey: 'fixUpdate'
      },
      {
        id: 'drv_unsigned',
        domain: 'bsod_driver' as const,
        titleKo: '드라이버 오류',
        titleEn: 'Driver error',
        recommendedFixKey: 'fixDriver'
      }
    ];

    const completedFixes = [
      { fixKey: 'dism', succeeded: true, needsReboot: true },
      { fixKey: 'sfc', succeeded: true, needsReboot: false },
      { fixKey: 'flushDNS', succeeded: true, needsReboot: false },
      { fixKey: 'fixUpdate', succeeded: true, needsReboot: false },
      { fixKey: 'fixDriver', succeeded: false, needsReboot: false }
    ];

    const verifiedReport = {
      issues: [
        // Exact match for reboot-requiring fix -> pending_reboot (before reboot) / still_detected (after reboot)
        {
          id: 'int_sfc_corrupt',
          domain: 'integrity_disk' as const,
          titleKo: '시스템 파일 손상',
          titleEn: 'System file corruption',
          recommendedFixKey: 'dism'
        },
        // Unrelated historical file log sharing same recommendedFixKey MUST NOT mark net_dns_stale as still_detected
        {
          id: 'wu_cbs_panther_errors',
          domain: 'update_store' as const,
          titleKo: 'CBS 과거 로그',
          titleEn: 'CBS historical log',
          recommendedFixKey: 'flushDNS'
        },
        // Leftover historical file log exact match -> historical_log_only
        {
          id: 'int_dism_log_errors',
          domain: 'integrity_disk' as const,
          titleKo: 'DISM 로그 오류',
          titleEn: 'DISM log errors',
          recommendedFixKey: 'sfc'
        },
        // Live fault remaining -> still_detected
        {
          id: 'wu_service_stopped',
          domain: 'update_store' as const,
          titleKo: '업데이트 서비스 중지',
          titleEn: 'Update service stopped',
          recommendedFixKey: 'fixUpdate'
        }
      ],
      domainSummaries: [
        { domain: 'integrity_disk' as const, historicalExcludedCount: 3, checks: [] },
        { domain: 'network_dns' as const, historicalExcludedCount: 1, checks: [] },
        { domain: 'update_store' as const, historicalExcludedCount: 2, checks: [] },
        { domain: 'bsod_driver' as const, historicalExcludedCount: 0, checks: [] }
      ]
    };

    const preRebootAudits = buildVerificationAudit(targets, completedFixes, verifiedReport, {
      isPostReboot: false,
      isRebootFix: (fk) => fk === 'dism'
    });
    const byIdPre = new Map(preRebootAudits.map((a) => [a.id, a]));
    assert.equal(byIdPre.get('int_sfc_corrupt')?.outcome, 'pending_reboot');
    assert.equal(byIdPre.get('int_dism_log_errors')?.outcome, 'historical_log_only');
    assert.equal(byIdPre.get('net_dns_stale')?.outcome, 'resolved');
    assert.equal(byIdPre.get('wu_service_stopped')?.outcome, 'still_detected');
    assert.equal(byIdPre.get('drv_unsigned')?.outcome, 'failed');

    const postRebootAudits = buildVerificationAudit(targets, completedFixes, verifiedReport, {
      isPostReboot: true,
      isRebootFix: (fk) => fk === 'dism'
    });
    const byIdPost = new Map(postRebootAudits.map((a) => [a.id, a]));
    assert.equal(byIdPost.get('int_sfc_corrupt')?.outcome, 'still_detected');
    assert.equal(byIdPost.get('int_dism_log_errors')?.outcome, 'historical_log_only');

    let diskWrites = 0;
    (globalThis as any).window.electron = {
      runPowerShell: async (script: string) => {
        if (script.includes('remediation_baseline.json')) {
          diskWrites += 1;
        }
        return { success: true, output: '' };
      }
    };
    const t1 = '2026-12-29T00:00:00.000Z';
    const t2 = '2026-12-29T00:05:00.000Z';
    const appliedState = await recordFixAppliedBaselineAndPersist('dism', ['integrity_disk'], t1);
    assert.equal(appliedState.fixCutoffs.dism, t1);
    assert.equal(diskWrites, 1);

    const postState = await recordPostRebootBaselineCutoffAndPersist(['dism'], ['integrity_disk'], t2);
    assert.equal(postState.domainCutoffs.integrity_disk, t2);
    assert.equal(diskWrites, 2);
  });

  it('TS-63-2: applies baseline cutoff filtering to uncovered event/file logs across live and offline scanners', () => {
    const scannerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'),
      'utf8'
    );
    assert.ok(scannerCode.includes('$cbsFile.LastWriteTime -le $wuCutoff'));
    assert.ok(scannerCode.includes('$pFile.LastWriteTime -le $wuCutoff'));
    assert.ok(scannerCode.includes('$profEvtsAll'));
    assert.ok(scannerCode.includes('$diskCutoff'));
    assert.ok(scannerCode.includes('diskExcludedCount = $diskExcludedCount'));
    assert.ok(scannerCode.includes('$periphCutoff'));
    assert.ok(scannerCode.includes('printExcludedCount = $printExcludedCount'));
    assert.ok(scannerCode.includes('ext.historicalExcludedCount'));

    const extCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsLogDiagnosticsService.ts'),
      'utf8'
    );
    assert.ok(extCode.includes('$extExcluded'));
    assert.ok(extCode.includes('LastWriteTime -le $cutoff'));
    assert.ok(extCode.includes('opts.baselineCutoffIso'));
    assert.ok(extCode.includes("historicalExcludedCount: historicalExcludedCount > 0 ? historicalExcludedCount : undefined"));
  });

  it('TS-63-3: enforces explicit auto_scan fix success, renders 4-state verification breakdown, and keeps AutoDiagnosticsPanel within line limit', () => {
    const extraCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'),
      'utf8'
    );
    assert.ok(extraCode.includes('await recordFixAppliedBaselineAndPersist('));
    assert.ok(extraCode.includes('resolveFixExecutionResult(res, {'));
    assert.ok(extraCode.includes("allowVoidSuccess: options?.sourceOverride !== 'auto_scan'"));

    const verifyCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticVerificationSummary.tsx'),
      'utf8'
    );
    assert.ok(verifyCode.includes('verify-audit-breakdown'));
    assert.ok(verifyCode.includes('verify-item-outcome-'));
    assert.ok(verifyCode.includes('pending_reboot'));
    assert.ok(verifyCode.includes('historical_log_only'));
    assert.equal(verifyCode.includes('window.alert'), false);
    assert.equal(verifyCode.includes('window.confirm'), false);
    assert.equal(verifyCode.includes('window.open'), false);
    assert.equal(verifyCode.includes('dangerouslySetInnerHTML'), false);
    assert.equal(verifyCode.includes('border-l-4'), false);

    const resumeCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'rebootResumeService.ts'),
      'utf8'
    );
    assert.ok(resumeCode.includes('await recordPostRebootBaselineCutoffAndPersist('));

    const diagCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(diagCode.includes('await recordFixAppliedBaselineAndPersist('));
    assert.ok(diagCode.includes('await recordPostRebootBaselineCutoffAndPersist('));
    assert.ok(diagCode.includes('isRebootFix: doesFixRequireReboot'));
    assert.ok(diagCode.split(/\r?\n/).length < 3250);
  });
});

describe('TS-64: v0.52.0 Remediation Baseline state cache reconciliation for registry & filesystem checks', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-64-1: computes stable fingerprints, persists issueStateCache, and merges newest entries on disk hydration', async () => {
    assert.equal(computeStableStateHash('HKLM\\Test|1'), computeStableStateHash('HKLM\\Test|1'));
    assert.notEqual(computeStableStateHash('HKLM\\Test|1'), computeStableStateHash('HKLM\\Test|0'));
    assert.equal(buildStateCacheKey('int_dism_log_errors', 'D:\\'), 'D:int_dism_log_errors');
    assert.ok(STATE_CACHE_TARGETS.int_dism_log_errors.checkIds?.includes('chk_dism_log_file'));
    assert.ok(STATE_CACHE_TARGETS.sec_smb1_enabled.checkIds?.includes('chk_smb1_proto'));

    const fp1 = buildIssueEvidenceFingerprint(
      { id: 'int_dism_log_errors', evidenceKo: 'DISM  오류 2건', evidenceEn: 'DISM 2 errors' },
      'C:'
    );
    const fp2 = buildIssueEvidenceFingerprint(
      { id: 'int_dism_log_errors', evidenceKo: 'dism 오류 2건', evidenceEn: 'dism 2 errors' },
      'C:'
    );
    assert.equal(fp1, fp2);

    const tOld = '2026-12-29T00:00:00.000Z';
    const tNew = '2026-12-29T01:00:00.000Z';

    let savedJson = '';
    (globalThis as any).window.electron = {
      runPowerShell: async (script: string) => {
        if (script.includes('Baseline:SaveDisk') || script.includes('WriteAllBytes')) {
          const m = script.match(/FromBase64String\('([^']+)'\)/);
          if (m) {
            savedJson = Buffer.from(m[1], 'base64').toString('utf8');
          }
          return { success: true, output: '' };
        }
        if (script.includes('ReadAllText')) {
          return {
            success: true,
            output: JSON.stringify({
              version: 1,
              domainCutoffs: {},
              fixCutoffs: {},
              recentFixes: [],
              issueStateCache: {
                'C:int_dism_log_errors': {
                  issueId: 'int_dism_log_errors',
                  fixKey: 'dism',
                  domain: 'integrity_disk',
                  targetKind: 'filesystem',
                  evidenceFingerprint: 'disk-newer',
                  capturedAt: tNew,
                  targetDrive: 'C'
                },
                'C:net_hosts_bloat': {
                  issueId: 'net_hosts_bloat',
                  fixKey: 'resetHosts',
                  domain: 'network_dns',
                  targetKind: 'filesystem',
                  evidenceFingerprint: 'disk-only',
                  capturedAt: tOld,
                  targetDrive: 'C'
                }
              }
            })
          };
        }
        return { success: true, output: '' };
      }
    };

    await recordIssueStateAfterFixAndPersist(
      {
        id: 'int_dism_log_errors',
        domain: 'integrity_disk',
        recommendedFixKey: 'dism',
        evidenceKo: 'DISM 오류 2건',
        evidenceEn: 'DISM 2 errors'
      },
      {
        targetDrive: 'C:',
        capturedAtIso: tOld,
        liveArtifacts: [
          {
            kind: 'filesystem',
            target: 'Windows\\Logs\\DISM\\dism.log',
            exists: true,
            sizeBytes: 1024,
            lastWriteTimeIso: tOld,
            valueHash: 'aaaa1111'
          }
        ]
      }
    );
    assert.ok(savedJson.includes('int_dism_log_errors'));

    const hydrated = await hydrateRemediationBaselineFromDisk();
    assert.equal(hydrated.issueStateCache?.['C:int_dism_log_errors']?.evidenceFingerprint, 'disk-newer');
    assert.equal(hydrated.issueStateCache?.['C:net_hosts_bloat']?.evidenceFingerprint, 'disk-only');
  });

  it('TS-64-2: reconciles unchanged duplicates while blocking suppression on drift, new writes, TTL expiry, policyLocked, wrong drive, or non-reboot registry failure', () => {
    const tFix = '2026-12-29T00:00:00.000Z';
    const tWithin = Date.parse('2026-12-29T02:00:00.000Z');
    const tExpired = Date.parse('2027-01-20T00:00:00.000Z');

    const baseIssue = {
      id: 'int_dism_log_errors',
      domain: 'integrity_disk' as const,
      severity: 'warning' as const,
      titleKo: 'DISM 로그 오류',
      titleEn: 'DISM log errors',
      evidenceKo: 'DISM 오류 2건',
      evidenceEn: 'DISM 2 errors',
      recommendedFixKey: 'dism',
      needsReboot: false
    };

    const regIssue = {
      id: 'sec_smb1_enabled',
      domain: 'security_shell' as const,
      severity: 'warning' as const,
      titleKo: 'SMBv1 활성',
      titleEn: 'SMBv1 enabled',
      evidenceKo: 'SMB1=1',
      evidenceEn: 'SMB1=1',
      recommendedFixKey: 'disableSmb1',
      needsReboot: false
    };

    const rebootRegIssue = {
      id: 'perf_fast_startup_conflict',
      domain: 'perf_power' as const,
      severity: 'warning' as const,
      titleKo: '빠른 시작 충돌',
      titleEn: 'Fast startup conflict',
      evidenceKo: 'HiberbootEnabled=1',
      evidenceEn: 'HiberbootEnabled=1',
      recommendedFixKey: 'disableFastStartup',
      needsReboot: true
    };

    const baselineState = {
      version: 1 as const,
      domainCutoffs: {},
      fixCutoffs: {},
      recentFixes: [],
      issueStateCache: {
        'C:int_dism_log_errors': {
          issueId: 'int_dism_log_errors',
          fixKey: 'dism',
          domain: 'integrity_disk' as const,
          targetKind: 'filesystem' as const,
          evidenceFingerprint: buildIssueEvidenceFingerprint(baseIssue, 'C'),
          capturedAt: tFix,
          targetDrive: 'C',
          ttlHours: 168,
          artifacts: [
            {
              kind: 'filesystem' as const,
              target: 'Windows\\Logs\\DISM\\dism.log',
              exists: true,
              sizeBytes: 512,
              lastWriteTimeIso: tFix,
              valueHash: '1111aaaa'
            }
          ]
        },
        'C:sec_smb1_enabled': {
          issueId: 'sec_smb1_enabled',
          fixKey: 'disableSmb1',
          domain: 'security_shell' as const,
          targetKind: 'registry' as const,
          evidenceFingerprint: buildIssueEvidenceFingerprint(regIssue, 'C'),
          capturedAt: tFix,
          targetDrive: 'C',
          ttlHours: 24,
          needsReboot: false,
          artifacts: [
            {
              kind: 'registry' as const,
              target: 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters|SMB1',
              exists: true,
              valueHash: 'bad10001'
            }
          ]
        },
        'C:perf_fast_startup_conflict': {
          issueId: 'perf_fast_startup_conflict',
          fixKey: 'disableFastStartup',
          domain: 'perf_power' as const,
          targetKind: 'registry' as const,
          evidenceFingerprint: buildIssueEvidenceFingerprint(rebootRegIssue, 'C'),
          capturedAt: tFix,
          targetDrive: 'C',
          ttlHours: 24,
          needsReboot: true,
          artifacts: [
            {
              kind: 'registry' as const,
              target: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power|HiberbootEnabled',
              exists: true,
              valueHash: 'hiber001'
            }
          ]
        }
      }
    };

    const domainResult = {
      domain: 'integrity_disk' as const,
      totalChecks: 2,
      healthyCount: 0,
      healthPercent: 40,
      checks: [
        {
          id: 'chk_dism_log_file',
          labelKo: 'DISM 로그',
          labelEn: 'DISM log',
          measuredKo: '오류 2건',
          measuredEn: '2 errors',
          status: 'warning' as const
        },
        {
          id: 'chk_smart',
          labelKo: 'SMART',
          labelEn: 'SMART',
          measuredKo: '경고',
          measuredEn: 'Warning',
          status: 'failed' as const
        }
      ],
      issues: [
        baseIssue,
        {
          id: 'int_smart_warning',
          domain: 'integrity_disk' as const,
          severity: 'critical' as const,
          titleKo: 'SMART 경고',
          titleEn: 'SMART warning',
          evidenceKo: 'SMART bad',
          evidenceEn: 'SMART bad',
          recommendedFixKey: 'dism',
          needsReboot: false
        }
      ]
    };

    // 1. Unchanged file artifact reconciles duplicate while keeping critical SMART warning
    const reconciled = reconcileDomainResultWithBaselineCache(domainResult, {
      baselineState,
      targetDrive: 'C',
      nowMs: tWithin,
      liveArtifactsByIssue: {
        int_dism_log_errors: [
          {
            kind: 'filesystem',
            target: 'Windows\\Logs\\DISM\\dism.log',
            exists: true,
            sizeBytes: 512,
            lastWriteTimeIso: tFix,
            valueHash: '1111aaaa'
          }
        ]
      }
    });
    assert.equal(reconciled.baselineReconciledCount, 1);
    assert.equal(reconciled.issues.length, 1);
    assert.equal(reconciled.issues[0].id, 'int_smart_warning');
    assert.equal(reconciled.checks.find((c) => c.id === 'chk_dism_log_file')?.baselineReconciled, true);
    assert.equal(reconciled.checks.find((c) => c.id === 'chk_dism_log_file')?.status, 'passed');

    // 2. Modified file (newer mtime) MUST NOT be suppressed
    const regressed = reconcileDomainResultWithBaselineCache(domainResult, {
      baselineState,
      targetDrive: 'C',
      nowMs: tWithin,
      liveArtifactsByIssue: {
        int_dism_log_errors: [
          {
            kind: 'filesystem',
            target: 'Windows\\Logs\\DISM\\dism.log',
            exists: true,
            sizeBytes: 900,
            lastWriteTimeIso: '2026-12-29T01:30:00.000Z',
            valueHash: '9999bbbb'
          }
        ]
      }
    });
    assert.equal(regressed.issues.length, 2);
    assert.equal(regressed.baselineReconciledCount, undefined);

    // 3. TTL expiry, wrong drive, and policyLocked MUST NOT be suppressed
    assert.equal(
      reconcileDomainResultWithBaselineCache(domainResult, {
        baselineState,
        targetDrive: 'C',
        nowMs: tExpired
      }).issues.length,
      2
    );
    assert.equal(
      reconcileDomainResultWithBaselineCache(domainResult, {
        baselineState,
        targetDrive: 'D',
        nowMs: tWithin
      }).issues.length,
      2
    );
    assert.equal(
      reconcileDomainResultWithBaselineCache(
        {
          ...domainResult,
          issues: [{ ...baseIssue, policyLocked: true }]
        },
        { baselineState, targetDrive: 'C', nowMs: tWithin }
      ).issues.length,
      1
    );

    // 4. Non-reboot live registry still detected as bad MUST NOT be masked
    const nonRebootReg = reconcileDomainResultWithBaselineCache(
      {
        domain: 'security_shell' as const,
        totalChecks: 1,
        healthyCount: 0,
        healthPercent: 50,
        checks: [
          {
            id: 'chk_smb1_proto',
            labelKo: 'SMBv1',
            labelEn: 'SMBv1',
            measuredKo: '활성',
            measuredEn: 'Enabled',
            status: 'warning' as const
          }
        ],
        issues: [regIssue]
      },
      {
        baselineState,
        targetDrive: 'C',
        nowMs: tWithin,
        liveArtifactsByIssue: {
          sec_smb1_enabled: [
            {
              kind: 'registry',
              target: 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters|SMB1',
              exists: true,
              valueHash: 'bad10001'
            }
          ]
        }
      }
    );
    assert.equal(nonRebootReg.issues.length, 1);

    // 5. Pending-reboot registry state with unchanged valueHash reconciles cleanly within TTL
    const rebootReg = reconcileDomainResultWithBaselineCache(
      {
        domain: 'perf_power' as const,
        totalChecks: 1,
        healthyCount: 0,
        healthPercent: 50,
        checks: [
          {
            id: 'chk_fast_startup',
            labelKo: '빠른 시작',
            labelEn: 'Fast startup',
            measuredKo: '활성',
            measuredEn: 'Enabled',
            status: 'warning' as const
          }
        ],
        issues: [rebootRegIssue]
      },
      {
        baselineState,
        targetDrive: 'C',
        nowMs: tWithin,
        liveArtifactsByIssue: {
          perf_fast_startup_conflict: [
            {
              kind: 'registry',
              target: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power|HiberbootEnabled',
              exists: true,
              valueHash: 'hiber001'
            }
          ]
        }
      }
    );
    assert.equal(rebootReg.baselineReconciledCount, 1);
    assert.equal(rebootReg.issues.length, 0);
    assert.equal(rebootReg.baselineReconciledIssues?.[0].reason, 'reboot_pending_cached');
  });

  it('TS-64-3: wires state cache reconciliation into scanner, post-fix capture, and verification summary without violating safety limits', () => {
    const scannerCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'),
      'utf8'
    );
    assert.ok(scannerCode.includes('collectLiveArtifactsForIssues'));
    assert.ok(scannerCode.includes('reconcileDomainResultWithBaselineCache'));
    assert.ok(scannerCode.includes('baselineReconciledCount'));
    assert.ok(scannerCode.includes('baselineReconciledIssues'));

    const verifyCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticVerificationSummary.tsx'),
      'utf8'
    );
    assert.ok(verifyCode.includes('verify-baseline-protection-note'));
    assert.ok(verifyCode.includes('baselineReconciledCount'));
    assert.equal(verifyCode.includes('window.alert'), false);
    assert.equal(verifyCode.includes('dangerouslySetInnerHTML'), false);
    assert.equal(verifyCode.includes('border-l-4'), false);

    const diagCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(diagCode.includes('await recordIssueStateAfterFixAndPersist('));
    assert.ok(diagCode.includes('baselineReconciledCount'));
    assert.ok(diagCode.includes('issueStateCache'));
    assert.ok(diagCode.split(/\r?\n/).length < 3250);
  });
});

describe('TS-65: Manual Remediation Baseline cache reset & full rescan sync (v0.53.0)', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-65-1: computes empty/populated baseline summaries and dispatches reset events safely', async () => {
    const empty = getRemediationBaselineSummary();
    assert.equal(empty.hasAnyData, false);
    assert.equal(empty.domainCutoffCount, 0);
    assert.equal(empty.fixCutoffCount, 0);
    assert.equal(empty.stateCacheCount, 0);

    recordFixAppliedBaseline('resetDns', ['network_dns'], '2026-12-29T00:00:00.000Z');
    await recordIssueStateAfterFixAndPersist(
      {
        id: 'int_cbs_panther_errors',
        domain: 'integrity_disk',
        recommendedFixKey: 'sfc',
        evidenceKo: 'C:\\Windows\\Logs\\CBS\\CBS.log 오류 감지',
        evidenceEn: 'CBS.log errors'
      },
      { targetDrive: 'C', capturedAtIso: '2026-12-29T00:01:00.000Z' }
    );

    const populated = getRemediationBaselineSummary();
    assert.equal(populated.hasAnyData, true);
    assert.equal(populated.domainCutoffCount, 1);
    assert.equal(populated.fixCutoffCount, 1);
    assert.equal(populated.stateCacheCount, 1);
    assert.ok(Boolean(populated.lastRemediationAt));

    const prevWindow = (globalThis as { window?: unknown }).window;
    const dispatched: Array<{ type: string; detail?: { rescanFull?: boolean } }> = [];
    (globalThis as { window?: unknown }).window = {
      dispatchEvent(ev: { type: string; detail?: { rescanFull?: boolean } }) {
        dispatched.push({ type: ev.type, detail: ev.detail });
        return true;
      }
    };
    try {
      emitRemediationBaselineReset({ rescanFull: false });
      emitRemediationBaselineReset({ rescanFull: true });
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }

    assert.equal(dispatched.length, 2);
    assert.equal(dispatched[0].type, REMEDIATION_BASELINE_RESET_EVENT);
    assert.equal(dispatched[0].detail?.rescanFull, false);
    assert.equal(dispatched[1].type, REMEDIATION_BASELINE_RESET_EVENT);
    assert.equal(dispatched[1].detail?.rescanFull, true);

    await clearRemediationBaseline();
    const afterClear = getRemediationBaselineSummary();
    assert.equal(afterClear.hasAnyData, false);
    assert.equal(afterClear.stateCacheCount, 0);
  });

  it('TS-65-2: exposes safe 2-step reset UI in SettingsModal and syncs ExtraTab/AutoDiagnosticsPanel', () => {
    const settingsCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'shell', 'SettingsModal.tsx'),
      'utf8'
    );
    assert.ok(settingsCode.includes('settings-baseline-reset-section'));
    assert.ok(settingsCode.includes('settings-baseline-summary'));
    assert.ok(settingsCode.includes('settings-reset-baseline-btn'));
    assert.ok(settingsCode.includes('settings-confirm-reset-and-rescan-btn'));
    assert.ok(settingsCode.includes('settings-confirm-reset-baseline-btn'));
    assert.ok(settingsCode.includes('settings-cancel-reset-baseline-btn'));
    assert.ok(settingsCode.includes('activeTaskLock'));
    assert.ok(settingsCode.includes('mountedRef'));
    assert.ok(settingsCode.includes('clearRemediationBaseline'));
    assert.ok(settingsCode.includes('emitRemediationBaselineReset'));
    assert.equal(settingsCode.includes('window.alert'), false);
    assert.equal(settingsCode.includes('window.confirm'), false);
    assert.equal(settingsCode.includes('window.open'), false);
    assert.equal(settingsCode.includes('dangerouslySetInnerHTML'), false);
    assert.equal(settingsCode.includes('border-l-4'), false);

    const extraCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    assert.ok(extraCode.includes('REMEDIATION_BASELINE_RESET_EVENT'));
    assert.ok(extraCode.includes("handleSelectFeatureTab('auto_scan')"));

    const diagCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'),
      'utf8'
    );
    assert.ok(diagCode.includes('REMEDIATION_BASELINE_RESET_EVENT'));
    assert.ok(diagCode.includes('baseline-reset-btn'));
    assert.ok(diagCode.includes('baseline-reset-and-rescan-btn'));
    assert.ok(diagCode.includes('emitRemediationBaselineReset'));
    assert.ok(diagCode.split(/\r?\n/).length < 3250);
  });
});

describe('TS-66: Low-value fake terminal & daemon mock cleanup (v0.54.0)', () => {
  it('TS-66-1: completely removes CommandTerminal viewer and lastCommands plumbing from app shell and hooks', () => {
    assert.equal(
      fs.existsSync(path.join(ROOT_DIR, 'src', 'components', 'CommandTerminal.tsx')),
      false
    );
    const appCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'App.tsx'), 'utf8');
    const hookCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useSystem.ts'), 'utf8');
    assert.equal(appCode.includes('CommandTerminal'), false);
    assert.equal(appCode.includes('lastCommands'), false);
    assert.equal(hookCode.includes('lastCommands'), false);
    assert.equal(hookCode.includes('setLastCommands'), false);
  });

  it('TS-66-2: removes misleading fake AhBiYout Helper Daemon startup entries from mock stores', () => {
    const mockCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'mockDataStore.ts'),
      'utf8'
    );
    const apiCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'),
      'utf8'
    );
    assert.equal(mockCode.includes('ahbiyout_core.exe --daemon'), false);
    assert.equal(mockCode.includes('AhBiYout Helper Daemon'), false);
    assert.equal(apiCode.includes('HKLM_Run_AhBiYout'), false);
    assert.equal(apiCode.includes('ahbiyout_core.exe --daemon'), false);
  });
});

describe('TS-67: Exception stats chart, central sync UI, and recharts removal (v0.56.0)', () => {
  it('TS-67-1: removes ExceptionCategoryStatsChart, ExceptionServerSyncPanel, and recharts while keeping exception CRUD intact', () => {
    assert.equal(
      fs.existsSync(
        path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'ExceptionCategoryStatsChart.tsx')
      ),
      false
    );
    assert.equal(
      fs.existsSync(
        path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'ExceptionServerSyncPanel.tsx')
      ),
      false
    );
    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'FalsePositiveExceptionManagerModal.tsx'),
      'utf8'
    );
    assert.ok(modalCode.includes('fp-manager-tab-list'));
    assert.ok(modalCode.includes('fp-manager-tab-add'));
    assert.equal(modalCode.includes('fp-manager-tab-stats'), false);
    assert.equal(modalCode.includes('fp-manager-tab-sync'), false);
    assert.equal(modalCode.includes('recharts'), false);
  });
});

describe('TS-68: Streamlined HTTP receive-and-print ServerInboxTab without backup/sync bloat (v0.58.0)', () => {
  it('TS-68-1: restores minimal ServerInboxTab for receive-and-print while keeping ServerBackupCard and sync bloat removed', () => {
    const inboxPath = path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx');
    assert.equal(fs.existsSync(inboxPath), true);
    assert.equal(
      fs.existsSync(path.join(ROOT_DIR, 'src', 'components', 'server', 'ServerBackupCard.tsx')),
      false
    );
    const inboxCode = fs.readFileSync(inboxPath, 'utf8');
    assert.ok(inboxCode.includes('startReportServer'));
    assert.ok(inboxCode.includes('formatDeliveryCertificateHtml'));
    assert.ok(inboxCode.includes('printHtmlViaHiddenIframe'));
    assert.ok(inboxCode.includes('sandbox=""'));
    assert.equal(inboxCode.includes('ServerBackupCard'), false);
    assert.equal(inboxCode.includes('createServerBackup'), false);
    assert.equal(inboxCode.includes('pullExceptionsFromServer'), false);
    assert.equal(inboxCode.includes('dangerouslySetInnerHTML'), false);
    assert.equal(/\bwindow\.(open|alert|confirm)\s*\(/.test(inboxCode), false);
    assert.equal(inboxCode.includes('border-l-4'), false);

    const extraCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    assert.ok(extraCode.includes('ServerInboxTab'));
    assert.ok(extraCode.includes('server_inbox'));
    assert.ok(extraCode.includes('isInstalledEdition'));
  });
});

describe('TS-69: Custom shop delivery report & repair receipt template modal (v0.59.0)', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-69-1: persists custom shop/checklist/serial/repair templates, computes totals, escapes HTML, and renders A4/80mm outputs', () => {
    const base = createDefaultCustomPrintTemplate();
    const saved = saveCustomPrintTemplate({
      ...base,
      shopName: '청운PC <script>alert(1)</script>',
      contactPhone: '02-1234-5678',
      paperFormat: 'receipt_80mm',
      customerName: '김철수',
      pcTag: 'PC-12',
      partSerials: [
        { id: 'p1', partName: 'SSD', model: 'Samsung 990 Pro', serialNo: 'SN-ABC-999' }
      ],
      repairItems: [
        { id: 'r1', name: 'SSD 교체 공임', qty: 1, unitPrice: 30000, note: '초기세팅' },
        { id: 'r2', name: '서멀 구리스 도포', qty: 2, unitPrice: 15000, note: '' }
      ]
    });

    const reloaded = loadCustomPrintTemplate();
    assert.equal(reloaded.shopName, saved.shopName);
    assert.equal(reloaded.paperFormat, 'receipt_80mm');
    assert.equal(reloaded.partSerials[0].serialNo, 'SN-ABC-999');
    assert.equal(calculateRepairTotal(reloaded.repairItems), 60000);

    const receiptHtml = formatCustomRepairReceiptHtml(reloaded, true);
    assert.ok(receiptHtml.includes('80mm auto'));
    assert.ok(receiptHtml.includes('60,000원'));
    assert.ok(receiptHtml.includes('SN-ABC-999'));
    assert.equal(receiptHtml.includes('<script>alert(1)</script>'), false);
    assert.ok(receiptHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

    const deliveryA4Html = formatCustomDeliveryCertificateHtml({ ...reloaded, paperFormat: 'a4' }, true);
    assert.ok(deliveryA4Html.includes('size: A4;'));
    assert.ok(deliveryA4Html.includes('Samsung 990 Pro'));
    assert.ok(deliveryA4Html.includes('PC-12'));

    const pdfName = buildCustomPrintPdfFilename('receipt', reloaded, true);
    assert.ok(pdfName.endsWith('_80mm.pdf'));
    assert.ok(pdfName.includes('수리영수증'));
    assert.equal(/[<>:"/\\|?*]/.test(pdfName), false);
  });

  it('TS-69-2: wires CustomPrintTemplateModal securely into ServerInboxTab and DeliveryReportTab', () => {
    const modalPath = path.join(ROOT_DIR, 'src', 'components', 'delivery', 'CustomPrintTemplateModal.tsx');
    assert.equal(fs.existsSync(modalPath), true);
    const modalCode = fs.readFileSync(modalPath, 'utf8');
    assert.ok(modalCode.includes('sandbox=""'));
    assert.ok(modalCode.includes("if (e.key === 'Escape') onClose()"));
    assert.ok(modalCode.includes('printHtmlViaHiddenIframe'));
    assert.equal(modalCode.includes('dangerouslySetInnerHTML'), false);
    assert.equal(/\bwindow\.(open|alert|confirm)\s*\(/.test(modalCode), false);
    assert.equal(modalCode.includes('border-l-4'), false);

    const inboxCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx'), 'utf8');
    assert.ok(inboxCode.includes('CustomPrintTemplateModal'));
    assert.ok(inboxCode.includes('inbox-template-settings-btn'));

    const deliveryCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    assert.ok(deliveryCode.includes('CustomPrintTemplateModal'));
    assert.ok(deliveryCode.includes('delivery-custom-template-button'));
  });
});

describe('TS-70: Preset delivery report generated filename rules (v0.60.0)', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-70-1: formats preset patterns, collapses empty tokens, switches separators, and guards Windows reserved names/traversal', () => {
    const base = createDefaultNumberingRules();
    const saved = saveDeliveryNumberingRules({
      ...base,
      filenameRule: {
        prefix: '청운출고',
        pattern: '{PREFIX}-{SHOP}-{TAG}-{DATE}-{CUSTOMER}-{CERT}',
        separator: '-'
      }
    });
    assert.equal(saved.filenameRule?.prefix, '청운출고');
    assert.equal(loadDeliveryFilenameRule(true).separator, '-');

    const withAll = formatDeliveryFilenameByRule(
      saved.filenameRule,
      {
        shopName: '청운PC',
        tag: 'PC-12',
        inspectionDate: '2026-12-29',
        customerName: '홍길동',
        certificateNo: 'BF-20261229-007'
      },
      'pdf',
      true
    );
    assert.ok(withAll.startsWith('청운출고-청운PC-PC-12-20261229-홍길동-BF-20261229-007'));
    assert.ok(withAll.endsWith('.pdf'));

    // Empty customer and tag should collapse cleanly without double separators
    const collapsed = formatDeliveryFilenameByRule(
      { prefix: '출고', pattern: '{PREFIX}_{DATE}_{CUSTOMER}_{TAG}_{CERT}', separator: '_' },
      { inspectionDate: '2026-12-29', customerName: '', tag: '', certificateNo: 'BF-01' },
      'html',
      true
    );
    assert.equal(collapsed, '출고_20261229_BF-01.html');

    // Reserved Windows device name and path traversal should be neutralized
    const safeReserved = formatDeliveryFilenameByRule(
      { prefix: 'CON', pattern: '{PREFIX}', separator: '_' },
      {},
      'pdf',
      true
    );
    assert.equal(safeReserved, '_CON.pdf');

    const safeTraversal = formatDeliveryFilenameByRule(
      { prefix: '../bad', pattern: '{PREFIX}_{CUSTOMER}', separator: '_' },
      { customerName: '..\\evil:name*' },
      'pdf',
      true
    );
    assert.equal(safeTraversal.includes('..'), false);
    assert.equal(/[\\/:*?"<>|]/.test(safeTraversal), false);

    // Default helper honors saved rule across PDF/HTML/custom receipt
    const htmlExport = buildDeliveryExportFilename(
      { inspectionDate: '2026-12-29', customerName: '이영희', certificateNo: 'BF-09', serialOrTag: 'PC-03' },
      'html',
      true,
      { shopName: '청운PC' }
    );
    assert.ok(htmlExport.startsWith('청운출고-청운PC-PC-03-20261229-이영희-BF-09'));
    assert.ok(htmlExport.endsWith('.html'));

    const preview = previewDeliveryFilename(createDefaultFilenameRule(true), { customerName: '박민수' }, 'pdf', true);
    assert.ok(preview.includes('박민수'));
    assert.ok(preview.endsWith('.pdf'));
  });

  it('TS-70-2: wires filename rule editor into DeliveryNumberingRulesModal and export paths cleanly', () => {
    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'delivery', 'DeliveryNumberingRulesModal.tsx'),
      'utf8'
    );
    assert.ok(modalCode.includes('filename-rule-editor'));
    assert.ok(modalCode.includes('filename-rule-preview'));
    assert.ok(modalCode.includes('filename-rule-prefix-input'));
    assert.ok(modalCode.includes('filename-rule-pattern-input'));
    assert.ok(modalCode.includes('DELIVERY_FILENAME_PRESETS'));

    const tabCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    assert.ok(tabCode.includes('buildDeliveryExportFilename'));
    assert.ok(tabCode.includes('numberingRules.filenameRule'));
    assert.ok(tabCode.includes('번호 · 파일명 규칙'));

    const tplCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'printTemplateService.ts'), 'utf8');
    assert.ok(tplCode.includes('formatDeliveryFilenameByRule'));
    assert.ok(tplCode.includes('loadDeliveryFilenameRule'));
  });
});

describe('TS-71: Repair accuracy, hardware S/N extraction, inbox edit-and-print, and template/backend cleanup (v0.61.0)', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-71-1: prevents false-success reporting via resolveFixExecutionResult, ::ERROR:: propagation, and hardened fix catalog commands', () => {
    // 1. ::ERROR:: marker hidden inside success:true output must fail cleanly
    const maskedErr = resolveFixExecutionResult({
      success: true,
      output: 'Stopping wuauserv...\n::ERROR:: Access denied while renaming SoftwareDistribution'
    });
    assert.equal(maskedErr.succeeded, false);
    assert.ok(maskedErr.errorMessage?.includes('Access denied'));

    // 2. Non-zero exit code (other than 3010 reboot-pending) must fail
    const sfcFail = resolveFixExecutionResult({
      success: true,
      exitCode: 1,
      output: 'Windows Resource Protection could not perform the requested operation.'
    });
    assert.equal(sfcFail.succeeded, false);
    assert.equal(sfcFail.exitCode, 1);

    // 3. Exit code 3010 (reboot required) succeeds cleanly
    const rebootPendingOk = resolveFixExecutionResult({
      success: true,
      exitCode: 3010,
      output: 'The operation completed successfully.'
    });
    assert.equal(rebootPendingOk.succeeded, true);

    // 4. Hardened catalog scripts & ExtraTab wiring
    assert.ok(FIX_COMMAND_CATALOG.sfc.cmd.includes('$sfcCode -ne 0 -and $sfcCode -ne 3010'));
    assert.ok(FIX_COMMAND_CATALOG.dism.cmd.includes('$dismCode -ne 0 -and $dismCode -ne 3010'));
    assert.ok(FIX_COMMAND_CATALOG.fixWindowsUpdate.cmd.includes('SoftwareDistribution.old_$ts'));
    assert.ok(FIX_COMMAND_CATALOG.fixWindowsUpdate.cmd.includes('-StartupType Manual'));
    assert.ok(FIX_COMMAND_CATALOG.fixPrintSpooler.cmd.includes('Start-Service -Name Spooler -ErrorAction Stop'));

    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainCode.includes('::ERROR::'));

    const extraCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    assert.ok(extraCode.includes('resolveFixExecutionResult'));
    assert.ok(extraCode.includes('evaluateFixPreflight('));
  });

  it('TS-71-2: sanitizes OEM placeholder serials and extracts CPU/Board/RAM/Storage/GPU specs while excluding USB drives', () => {
    assert.equal(sanitizeHardwareSerial('To be filled by O.E.M.'), '');
    assert.equal(sanitizeHardwareSerial('Default string'), '');
    assert.equal(sanitizeHardwareSerial('None'), '');
    assert.equal(sanitizeHardwareSerial('00000000'), '');
    assert.equal(sanitizeHardwareSerial('  S69ENX0T801234  '), 'S69ENX0T801234');

    const payload = JSON.stringify({
      cpu: { Name: 'Intel Core i5-14400F', NumberOfCores: 10, NumberOfLogicalProcessors: 16, ProcessorId: 'Default string' },
      board: { Manufacturer: 'ASUS', Product: 'PRIME B760M-A', SerialNumber: 'To be filled by O.E.M.' },
      bios: { SMBIOSBIOSVersion: '1602', ReleaseDate: '2025-05', SerialNumber: 'BIOS-SN-9988' },
      rams: [
        { Manufacturer: 'SK Hynix', PartNumber: 'HMCG78AEBUA', SerialNumber: 'HYN-DIMM-01', Capacity: 17179869184, Speed: 5600 },
        { Manufacturer: 'SK Hynix', PartNumber: 'HMCG78AEBUA', SerialNumber: 'HYN-DIMM-02', Capacity: 17179869184, Speed: 5600 }
      ],
      gpus: ['NVIDIA GeForce RTX 4060'],
      disks: [
        { Number: 0, FriendlyName: 'Samsung SSD 990 PRO 1TB', BusType: 'NVMe', MediaType: 'SSD', Size: 1000204886016, IsBoot: true, IsSystem: true, HealthStatus: 'Healthy', SerialNumber: 'S7HDNJ0X123456' },
        { Number: 1, FriendlyName: 'SanDisk Extreme USB', BusType: 'USB', MediaType: 'Unspecified', Size: 64000000000, IsBoot: false, IsSystem: false, HealthStatus: 'Healthy', SerialNumber: 'USB-999' }
      ],
      partitions: [{ DiskNumber: 0, DriveLetter: 'C', Type: 'Basic', IsBoot: true, IsSystem: true }],
      volumes: [{ DriveLetter: 'C', Size: 999000000000, SizeRemaining: 700000000000, HealthStatus: 'Healthy' }]
    });

    const parsed = parseHardwarePartSerialsPayload(payload, 'C:', true);
    assert.equal(parsed.excludedUsbCount, 1);
    assert.equal(parsed.storageDevices.length, 1);
    assert.equal(parsed.specsPatch.cpuModel, 'Intel Core i5-14400F (10C/16T)');
    assert.equal(parsed.specsPatch.boardModel, 'ASUS PRIME B760M-A');
    assert.equal(parsed.specsPatch.ramSummary, '32GB · 2 DIMM · 5600MT/s');
    assert.equal(parsed.biosSerial, 'BIOS-SN-9988');

    const boardRow = parsed.parts.find((p) => p.partName === '메인보드');
    assert.equal(boardRow?.serialNo, 'BIOS-SN-9988');
    const ramRows = parsed.parts.filter((p) => p.partName.startsWith('메모리'));
    assert.equal(ramRows.length, 2);
    assert.equal(ramRows[0].serialNo, 'HYN-DIMM-01');
    const ssdRow = parsed.parts.find((p) => p.partName.includes('(OS)'));
    assert.equal(ssdRow?.serialNo, 'S7HDNJ0X123456');
    assert.equal(parsed.parts.some((p) => p.serialNo === 'USB-999'), false);

    const preview = buildPreviewHardwarePartSerials(true);
    assert.ok(preview.parts.length >= 4);
    const derived = buildPartSerialRowsFromDeliveryData(parsed.specsPatch, parsed.storageDevices, {
      isKo: true,
      boardSerial: 'MB-CUSTOM-77'
    });
    assert.equal(derived.find((d) => d.partName === '메인보드')?.serialNo, 'MB-CUSTOM-77');
  });

  it('TS-71-3: syncs shop profile & custom print template bidirectionally and opens received inbox reports in edit-and-print mode', () => {
    // 1. Custom template save syncs back to shop profile
    const tpl = createDefaultCustomPrintTemplate();
    saveCustomPrintTemplate({
      ...tpl,
      shopName: '청운 통합매장',
      contactPhone: '02-777-8888',
      address: '서울 마포구 100',
      technicianName: '김기사',
      warrantyNotice: '무상 A/S 90일'
    });
    const syncedShop = loadShopProfile();
    assert.equal(syncedShop.shopName, '청운 통합매장');
    assert.equal(syncedShop.contactPhone, '02-777-8888');
    assert.equal(syncedShop.warrantyTermsKo, '무상 A/S 90일');

    // 2. Shop profile save updates stored custom template without overwriting template's receipt/checklist items
    const updatedShop = saveShopProfile({
      ...syncedShop,
      shopName: '청운 리뉴얼 <PC>',
      contactPhone: '02-999-0000'
    });
    const syncedTpl = syncShopFieldsToCustomTemplateStorage(updatedShop);
    assert.equal(syncedTpl?.shopName, '청운 리뉴얼 <PC>');
    assert.equal(syncedTpl?.contactPhone, '02-999-0000');

    // 3. Build editable template draft from received delivery report (with XSS payload & serials)
    const builtDelivery = buildTemplateDraftFromReceivedReport(
      {
        id: 'rep_del_01',
        kind: 'delivery',
        certificateNo: 'BF-20261229-001',
        receivedAt: '2026-12-29T10:15:00Z',
        payload: {
          shop: { shopName: '작업실 1호 <img onerror=alert(1)>', contactPhone: '010-1111-2222' },
          order: {
            certificateNo: 'BF-20261229-001',
            customerName: '이영희',
            customerPhone: '010-3333-4444',
            serialOrTag: 'PC-21',
            remarks: '신규 조립 출고'
          },
          specs: { cpuModel: 'Ryzen 7 7800X3D', boardModel: 'MSI B650', boardSerial: 'MB-SN-001' },
          storageDevices: [
            {
              index: 0,
              model: 'WD Black SN850X',
              busType: 'NVMe',
              mediaType: 'SSD',
              totalGb: 1000,
              driveLetters: ['C:'],
              isOsDisk: true,
              serialNumber: 'WDS100T-9911'
            }
          ],
          checklist: [
            { id: 'c1', labelKo: '부팅 속도 점검', labelEn: 'Boot Check', status: 'pass', note: '', excluded: false },
            { id: 'c2', labelKo: '제외 항목', labelEn: 'Excluded', status: 'fail', note: '', excluded: true }
          ]
        }
      },
      undefined,
      true
    );
    assert.equal(builtDelivery.docType, 'delivery');
    assert.equal(builtDelivery.draft.customerName, '이영희');
    assert.equal(builtDelivery.draft.pcTag, 'PC-21');
    assert.equal(builtDelivery.draft.checklistItems.length, 1);
    assert.equal(builtDelivery.draft.partSerials.find((p) => p.partName === '메인보드')?.serialNo, 'MB-SN-001');
    assert.equal(builtDelivery.draft.partSerials.find((p) => p.partName.includes('(OS)'))?.serialNo, 'WDS100T-9911');

    // 4. Static UI wiring checks across ServerInboxTab, CustomPrintTemplateModal, DeliveryReportTab, SettingsModal
    const inboxCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx'), 'utf8');
    assert.ok(inboxCode.includes('inbox-edit-print-btn'));
    assert.ok(inboxCode.includes('handleEditAndPrintEntry'));
    assert.ok(inboxCode.includes("editMode={editReportSession ? 'report_edit' : 'template'}"));

    const modalCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'delivery', 'CustomPrintTemplateModal.tsx'),
      'utf8'
    );
    assert.ok(modalCode.includes('tpl-extract-serials-btn'));
    assert.ok(modalCode.includes("if (editMode !== 'report_edit')"));
    assert.ok(modalCode.includes('CUSTOM_PRINT_TEMPLATE_CHANGE_EVENT'));

    const deliveryCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    assert.ok(deliveryCode.includes('delivery-extract-serials-btn'));
    assert.ok(deliveryCode.includes('syncShopFieldsToCustomTemplateStorage'));

    const settingsCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'modals', 'shell', 'SettingsModal.tsx'),
      'utf8'
    );
    assert.ok(settingsCode.includes('syncShopFieldsToCustomTemplateStorage'));
  });

  it('TS-71-4: verifies complete removal of backup/exception-sync backend while AutoDiagnosticsPanel stays within line limit', () => {
    const mainCode = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    const reportSrvCode = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'reportServerService.ts'), 'utf8');
    assert.equal(mainCode.includes('/api/exceptions'), false);
    assert.equal(mainCode.includes('ahbibak'), false);
    assert.equal(reportSrvCode.includes('pullHomeOfficeExceptionsFromServer'), false);
    assert.ok(mainCode.includes("reqUrl.pathname === '/api/reports'"));

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `AutoDiagnosticsPanel exceeded limit: ${diagLines}`);
  });
});

describe('TS-72: v0.61.1 deep self-reflection audit regressions', () => {
  it('TS-72-1: verifies buildCustomPrintPdfFilename uses seedOverrides tokens and renders escaped stamp/signature URLs', () => {
    const baseTpl = createDefaultCustomPrintTemplate();
    baseTpl.customerName = '기존고객';
    baseTpl.pcTag = 'OLD-TAG';
    const filename = buildCustomPrintPdfFilename('delivery', baseTpl, true, {
      certificateNo: 'DEL-2026-099',
      inspectionDate: '2026-12-29',
      customerName: '홍길동',
      pcTag: 'PC-99'
    });
    assert.ok(filename.includes('홍길동'), `expected overridden customerName in ${filename}`);
    assert.ok(filename.includes('DEL-2026-099'), `expected overridden certificateNo in ${filename}`);
    assert.equal(filename.includes('기존고객'), false);

    const tplSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'printTemplateService.ts'), 'utf8');
    assert.ok(tplSrc.includes('escapePrintHtml(safeStamp)'));
    assert.ok(tplSrc.includes('escapePrintHtml(safeSig)'));
  });

  it('TS-72-2: verifies CustomPrintTemplateModal and ServerInboxTab isolate report_edit state and clean up timers', () => {
    const modalSrc = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'delivery', 'CustomPrintTemplateModal.tsx'),
      'utf8'
    );
    assert.ok(modalSrc.includes("if (editMode === 'report_edit' && seedDraftOverride)"));
    assert.ok(modalSrc.includes("setEditorTab('shop')"));
    assert.ok(modalSrc.includes("editMode !== 'report_edit'"));
    assert.ok(modalSrc.includes('buildCustomPrintPdfFilename(previewDocType, draft, isKo, {'));
    assert.ok(modalSrc.includes('customerName: draft.customerName'));

    const inboxSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx'), 'utf8');
    assert.ok(inboxSrc.includes('setEditReportSession(null);'));
    assert.ok(inboxSrc.includes('mountedRef.current'));
    assert.ok(inboxSrc.includes('localShop.stampImageDataUrl'));
    assert.ok(inboxSrc.includes('localShop.signatureImageDataUrl'));
  });

  it('TS-72-3: verifies boardSerial persistence in specsPatch and DeliveryReportTab draft reset/history/timer cleanup', () => {
    const parsed = parseHardwarePartSerialsPayload(
      JSON.stringify({
        board: { Manufacturer: 'ASUS', Product: 'PRIME B650M', SerialNumber: 'SN-BOARD-777' },
        bios: { SMBIOSBIOSVersion: '3024', SerialNumber: '' }
      }),
      'C:',
      true
    );
    assert.equal(parsed.specsPatch.boardSerial, 'SN-BOARD-777');

    const preview = buildPreviewHardwarePartSerials(true);
    assert.equal(preview.specsPatch.boardSerial, '2409MB884120K');

    const deliverySrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    assert.ok(deliverySrc.includes('noticeTimerRef'));
    assert.ok(deliverySrc.includes("setBoardSerial(rec.specs?.boardSerial || '')"));
    assert.ok(deliverySrc.includes('setExtractedPartSerials([])'));
    assert.ok(deliverySrc.includes('setExcludedUsbCount(0)'));
  });

  it('TS-72-4: verifies fixCommandCatalog hardens resetDefenderSigs and repairServices exit checks', () => {
    const catalogSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'fixCommandCatalog.ts'), 'utf8');
    assert.ok(catalogSrc.includes('MpCmdRun.exe not found on this system.'));
    assert.ok(catalogSrc.includes('Platform\\\\*\\\\MpCmdRun.exe'));
    assert.ok(catalogSrc.includes('$LASTEXITCODE -ne 0'));
    assert.ok(catalogSrc.includes("Get-Service -Name $svcName -ErrorAction SilentlyContinue"));
    assert.equal(catalogSrc.includes('net start wuauserv; net start LanmanServer'), false);
  });
});

describe('TS-73: v0.61.2 deep self-reflection audit regressions', () => {
  it('TS-73-1: ExtraTab eliminates duplicate inline handleRepairServices and routes all fixes through evaluateFixPreflight + FIX_COMMAND_CATALOG', () => {
    const extraSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    assert.equal(extraSrc.includes('const handleRepairServices ='), false);
    assert.equal(extraSrc.includes('net start wuauserv'), false);
    assert.ok(extraSrc.includes('evaluateFixPreflight('));
    assert.ok(extraSrc.includes('FIX_COMMAND_CATALOG'));
    assert.equal(FIX_COMMAND_CATALOG.repairServices.cmd.includes('net start wuauserv; net start LanmanServer'), false);
  });

  it('TS-73-2: CustomPrintTemplateModal merges live customer/tag edits into PDF filename and guards async unmount', () => {
    const modalSrc = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'delivery', 'CustomPrintTemplateModal.tsx'),
      'utf8'
    );
    assert.ok(modalSrc.includes('const mountedRef = React.useRef(true);'));
    assert.ok(modalSrc.includes('mountedRef.current = false;'));
    assert.ok(modalSrc.includes('if (!mountedRef.current) return;'));
    assert.ok(modalSrc.includes('if (!mountedRef.current || res?.canceled) return;'));
    assert.ok(modalSrc.includes('customerName: draft.customerName'));
    assert.ok(modalSrc.includes('customerPhone: draft.customerPhone'));
    assert.ok(modalSrc.includes('pcTag: draft.pcTag'));

    const draft = createDefaultCustomPrintTemplate();
    draft.customerName = '사장님수정고객';
    draft.pcTag = 'SEAT-42';
    const pdfName = buildCustomPrintPdfFilename('delivery', draft, true, {
      certificateNo: 'DEL-2026-777',
      customerName: draft.customerName,
      customerPhone: draft.customerPhone,
      pcTag: draft.pcTag
    });
    assert.ok(pdfName.includes('사장님수정고객'), `expected live draft customerName in ${pdfName}`);
    assert.ok(pdfName.includes('DEL-2026-777'));
  });

  it('TS-73-3: DeliveryReportTab applyReport preserves boardSerial across diagnostic scan imports', () => {
    const deliverySrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    const fnStart = deliverySrc.indexOf('const applyReport =');
    const fnEnd = deliverySrc.indexOf('const handleExtractHardwareSerials =', fnStart);
    assert.ok(fnStart > 0 && fnEnd > fnStart);
    const body = deliverySrc.slice(fnStart, fnEnd);
    assert.ok(body.includes('const effectiveBoardSerial = boardSerial || prev.boardSerial;'));
    assert.ok(body.includes('boardSerial: effectiveBoardSerial'));
  });

  it('TS-73-4: ServerInboxTab sanitizes remote shop image URLs before fallback and main.js enforces JSON object payload', () => {
    const inboxSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx'), 'utf8');
    assert.ok(inboxSrc.includes('sanitizeShopImageDataUrl(record.payload.shop.stampImageDataUrl)'));
    assert.ok(inboxSrc.includes('sanitizeShopImageDataUrl(record.payload.shop.signatureImageDataUrl)'));

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    const fnStart = mainSrc.indexOf('function ingestServerReport(');
    const fnEnd = mainSrc.indexOf('const rawJson = JSON.stringify(body);', fnStart);
    assert.ok(fnStart > 0 && fnEnd > fnStart);
    const headerGuard = mainSrc.slice(fnStart, fnEnd);
    assert.ok(headerGuard.includes('!body.payload || typeof body.payload !== \'object\' || Array.isArray(body.payload)'));
    assert.ok(headerGuard.includes('Report payload must be a JSON object.'));
  });
});

describe('TS-74: v0.62.0 modularization, preflight unification & repair price presets', () => {
  it('TS-74-1: hardens catalog scripts, unifies evaluateFixPreflight, and shrinks ExtraTab with zero inline handle* wrappers', () => {
    // Hardened scripts merged into FIX_COMMAND_CATALOG
    assert.ok(FIX_COMMAND_CATALOG.fixSpotlight.cmd.includes('$env:localappdata'));
    assert.ok(FIX_COMMAND_CATALOG.msaClean.cmd.includes('$env:LOCALAPPDATA'));
    assert.ok(FIX_COMMAND_CATALOG.msaClean.cmd.includes('Write-Output'));
    assert.ok(FIX_COMMAND_CATALOG.generateBatteryReport.cmd.includes('$LASTEXITCODE'));
    assert.ok(FIX_COMMAND_CATALOG.generateBatteryReport.cmd.includes('Test-Path $reportPath'));
    assert.ok(FIX_COMMAND_CATALOG.takeOwnership.cmd.includes('"*S-1-5-32-544:F"'));
    assert.ok(FIX_COMMAND_CATALOG.createRestorePoint.cmd.includes('winpe.bmp'));
    assert.ok(FIX_COMMAND_CATALOG.createRestorePoint.cmd.includes('MiniNT'));

    // Unified preflight checks
    const unknownRes = evaluateFixPreflight('__no_such_fix__', {
      isLive: true,
      isWinPE: false,
      isOfflineTarget: false,
      targetDrive: 'C:'
    });
    assert.equal(unknownRes.ok, false);
    assert.equal(unknownRes.reasonCode, 'unknown_fix');

    const winpeRestoreRes = evaluateFixPreflight('createRestorePoint', {
      isLive: true,
      isWinPE: true,
      isOfflineTarget: true,
      targetDrive: 'D:'
    });
    assert.equal(winpeRestoreRes.ok, false);
    assert.equal(winpeRestoreRes.reasonCode, 'winpe_restore_point_unsupported');

    const offlineBlocked = evaluateFixPreflight('fixSpotlight', {
      isLive: true,
      isWinPE: true,
      isOfflineTarget: true,
      targetDrive: 'D:'
    });
    assert.equal(offlineBlocked.ok, false);
    assert.equal(offlineBlocked.reasonCode, 'offline_unsupported');

    const offlineSupported = evaluateFixPreflight('fixPrintSpooler', {
      isLive: true,
      isWinPE: true,
      isOfflineTarget: true,
      targetDrive: 'D:'
    });
    assert.equal(offlineSupported.ok, true);

    const liveAllowed = evaluateFixPreflight('fixSpotlight', {
      isLive: true,
      isWinPE: false,
      isOfflineTarget: false,
      targetDrive: 'C:'
    });
    assert.equal(liveAllowed.ok, true);
    assert.ok(liveAllowed.spec);

    // ExtraTab modularization & boilerplate removal
    const extraSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    const extraLines = extraSrc.split(/\r?\n/).length;
    assert.ok(extraLines < 1050, `Expected ExtraTab.tsx < 1050 lines, got ${extraLines}`);
    assert.ok(extraSrc.includes('FixCatalogPanel'));
    assert.ok(extraSrc.includes('FavoritesRecentPanel'));
    assert.equal(extraSrc.includes('const handleFixPrintSpooler ='), false);
    assert.equal(extraSrc.includes('const handleRepairServices ='), false);
  });

  it('TS-74-2: manages reusable labor/part price presets, auto-totals, VAT breakdown, and backward-compatible template normalization', () => {
    assert.equal(DEFAULT_REPAIR_PRICE_PRESETS.length, 8);
    const presets = createDefaultRepairPricePresets();
    assert.equal(presets.length, 8);

    // Append new preset item, then re-apply to merge by incrementing qty
    const step1 = applyRepairPricePresetToItems([], presets[0], () => 'rep_1');
    assert.equal(step1.length, 1);
    assert.equal(step1[0].qty, 1);
    assert.equal(step1[0].unitPrice, 30000);

    const step2 = applyRepairPricePresetToItems(step1, presets[0], () => 'rep_2');
    assert.equal(step2.length, 1);
    assert.equal(step2[0].qty, 2);

    const step3 = applyRepairPricePresetToItems(step2, presets[4], () => 'rep_3');
    assert.equal(step3.length, 2);

    // Exact totals & VAT breakdown (10% VAT included)
    const totals = summarizeRepairTotals(step3);
    assert.equal(totals.itemCount, 2);
    assert.equal(totals.totalQty, 3);
    assert.equal(totals.grandTotal, 190000);
    assert.equal(totals.supplyValue + totals.vatAmount, totals.grandTotal);
    assert.equal(totals.supplyValue, Math.round(190000 / 1.1));

    // Create preset from row validation & clamping
    assert.equal(
      createPricePresetFromRepairItem({ id: 'x', name: '   ', qty: 1, unitPrice: 1000, note: '' }),
      null
    );
    const customPreset = createPricePresetFromRepairItem(
      { id: 'x', name: '  보드 수리  ', qty: 1, unitPrice: -500, note: '  테스트  ' },
      'part',
      () => 'preset_custom_1'
    );
    assert.ok(customPreset);
    assert.equal(customPreset!.name, '보드 수리');
    assert.equal(customPreset!.unitPrice, 0);
    assert.equal(customPreset!.category, 'part');

    // Backward-compatible normalization fills defaults when fields omitted
    const legacyNormalized = normalizeCustomPrintTemplate({ shopName: '레거시 매장' });
    assert.equal(legacyNormalized.includeVatBreakdown, true);
    assert.equal(legacyNormalized.pricePresets?.length, 8);

    // HTML rendering toggles VAT breakdown cleanly on both A4 and 80mm receipt
    const tplWithVat = normalizeCustomPrintTemplate({
      ...createDefaultCustomPrintTemplate(),
      repairItems: step3,
      includeVatBreakdown: true
    });
    const htmlA4Vat = formatCustomRepairReceiptHtml({ ...tplWithVat, paperFormat: 'a4' }, true);
    const html80Vat = formatCustomRepairReceiptHtml({ ...tplWithVat, paperFormat: 'receipt_80mm' }, true);
    assert.ok(htmlA4Vat.includes('공급가'));
    assert.ok(htmlA4Vat.includes('부가세(10%)'));
    assert.ok(htmlA4Vat.includes('품목 2종 · 총 3개'));
    assert.ok(html80Vat.includes('공급가'));
    assert.ok(html80Vat.includes('2종 · 3개'));

    const tplNoVat = { ...tplWithVat, includeVatBreakdown: false };
    const htmlA4NoVat = formatCustomRepairReceiptHtml({ ...tplNoVat, paperFormat: 'a4' }, true);
    const html80NoVat = formatCustomRepairReceiptHtml({ ...tplNoVat, paperFormat: 'receipt_80mm' }, true);
    assert.equal(htmlA4NoVat.includes('부가세(10%)'), false);
    assert.equal(html80NoVat.includes('부가세(10%)'), false);
  });

  it('TS-74-3: verifies extracted components exist, file sizes stay modular, and zero forbidden APIs or border-l-4 are used', () => {
    const filesToCheck = [
      'src/tabs/ExtraTab.tsx',
      'src/tabs/DeliveryReportTab.tsx',
      'src/components/delivery/CustomPrintTemplateModal.tsx',
      'src/components/extra/FixCatalogPanel.tsx',
      'src/components/extra/FavoritesRecentPanel.tsx',
      'src/components/delivery/DeliveryStorageSection.tsx',
      'src/components/delivery/DeliveryChecklistSection.tsx',
      'src/components/delivery/ReceiptPricingTab.tsx'
    ];
    for (const rel of filesToCheck) {
      const full = path.join(ROOT_DIR, rel);
      assert.equal(fs.existsSync(full), true, `Missing modular file: ${rel}`);
      const code = fs.readFileSync(full, 'utf8');
      assert.equal(/window\.(open|alert|confirm)\s*\(/.test(code), false, `Forbidden window API in ${rel}`);
      assert.equal(code.includes('dangerouslySetInnerHTML'), false, `Forbidden dangerouslySetInnerHTML in ${rel}`);
      assert.equal(code.includes('border-l-4'), false, `Forbidden border-l-4 in ${rel}`);
    }

    const deliveryLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(deliveryLines < 2400, `Expected DeliveryReportTab.tsx < 2400 lines, got ${deliveryLines}`);

    const diagLines = fs
      .readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8')
      .split(/\r?\n/).length;
    assert.ok(diagLines < 3250, `Expected AutoDiagnosticsPanel.tsx < 3250 lines, got ${diagLines}`);

    const receiptCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'delivery', 'ReceiptPricingTab.tsx'),
      'utf8'
    );
    assert.ok(receiptCode.includes('receipt-price-presets-section'));
    assert.ok(receiptCode.includes('receipt-vat-toggle'));
    assert.ok(receiptCode.includes('receipt-totals-summary'));
  });
});

describe('TS-75: v0.63.0 Windows Home edition safeguards & fallbacks', () => {
  it('TS-75-1: accurately detects Windows Home edition IDs and captions without false positives on Pro/Enterprise', () => {
    for (const ed of ['Core', 'CoreN', 'CoreSingleLanguage', 'CoreCountrySpecific', 'Home', 'HomeN', 'HomeSingleLanguage']) {
      assert.equal(isWindowsHomeEditionId(ed), true, `Expected Home for ${ed}`);
    }
    for (const ed of ['Professional', 'Enterprise', 'Education', 'ServerStandard', '', undefined]) {
      assert.equal(isWindowsHomeEditionId(ed), false, `Expected non-Home for ${String(ed)}`);
    }

    assert.equal(isWindowsHomeFromCaption('Microsoft Windows 11 Home'), true);
    assert.equal(isWindowsHomeFromCaption('Microsoft Windows 10 Home Single Language'), true);
    assert.equal(isWindowsHomeFromCaption('Microsoft Windows 11 Pro'), false);
    assert.equal(isWindowsHomeFromCaption('Microsoft Windows 11 Enterprise'), false);
  });

  it('TS-75-2: blocks Hyper-V pre-flight on Home, warns on adapted GPO/SecPol/gpedit commands, and hardens catalog scripts', () => {
    const homeCtx = {
      isLive: true,
      isWinPE: false,
      isOfflineTarget: false,
      targetDrive: 'C:',
      editionId: 'CoreSingleLanguage',
      isWindowsHome: true
    };
    const proCtx = {
      isLive: true,
      isWinPE: false,
      isOfflineTarget: false,
      targetDrive: 'C:',
      editionId: 'Professional',
      isWindowsHome: false
    };

    const hvHome = evaluateFixPreflight('fixHyperV', homeCtx);
    assert.equal(hvHome.ok, false);
    assert.equal(hvHome.reasonCode, 'home_edition_unsupported');
    assert.ok(hvHome.messageKo?.includes('Hyper-V'));

    const hvPro = evaluateFixPreflight('fixHyperV', proCtx);
    assert.equal(hvPro.ok, true);

    for (const key of ['resetSecPol', 'resetGPO', 'gpedit']) {
      const resHome = evaluateFixPreflight(key, homeCtx);
      assert.equal(resHome.ok, true, `Expected ${key} allowed with Home fallback`);
      assert.ok(resHome.warningKo && resHome.warningKo.includes('Windows Home'));
      const resPro = evaluateFixPreflight(key, proCtx);
      assert.equal(resPro.warningKo, undefined);
    }

    assert.ok(FIX_COMMAND_CATALOG.fixHyperV.cmd.includes('Get-Service -Name vmcompute'));
    assert.ok(FIX_COMMAND_CATALOG.fixHyperV.cmd.includes('throw "Hyper-V (vmcompute) is not included in Windows Home'));
    assert.ok(FIX_COMMAND_CATALOG.resetGPO.cmd.includes('Get-Command gpupdate.exe'));
    assert.ok(FIX_COMMAND_CATALOG.resetSecPol.cmd.includes('Set-ItemProperty -Path $uacKey -Name "EnableLUA" -Value 1'));
    assert.ok(FIX_COMMAND_CATALOG.resetSecPol.cmd.includes('$isHomeEd'));
    assert.ok(FIX_COMMAND_CATALOG.gpedit.cmd.includes('if ($packages.Count -eq 0)'));
    assert.ok(FIX_COMMAND_CATALOG.gpedit.cmd.includes('$LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 3010'));
  });

  it('TS-75-3: emits Windows Home compatibility & Device Encryption guidance and wires preflight/banner UI safely', () => {
    const relRes = evaluateEnvironmentRelationships({
      deviceFormFactor: 'laptop',
      hasBattery: true,
      isDomainOrMdmManaged: false,
      thirdPartyAvNames: [],
      thirdPartyFwNames: [],
      virtualOrVpnAdapters: [],
      transientPnpCount: 0,
      disabledPnpCount: 0,
      bitLockerStatus: 'On (Encrypted)',
      editionId: 'Core',
      isWindowsHome: true
    });
    const homeRel = relRes.relationships.find((r) => r.id === 'rel-windows-home-compat');
    assert.ok(homeRel, 'Expected rel-windows-home-compat relationship');
    const encRel = relRes.relationships.find((r) => r.id === 'rel-bitlocker-recovery');
    assert.ok(encRel, 'Expected Device Encryption guidance on Home');
    assert.ok(encRel!.guidanceKo.includes('장치 암호화'));

    const preflightBar = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticPreFlightBar.tsx'),
      'utf8'
    );
    assert.ok(preflightBar.includes('preflight-windows-home-notice'));
    assert.ok(preflightBar.includes('runtimeCtx.isWindowsHome'));

    const extraSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    assert.ok(extraSrc.includes('preflight.warningKo'));

    const scannerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'), 'utf8');
    assert.ok(scannerSrc.includes('EnableLUA=1 레지스트리 직접 복원'));
  });
});

describe('TS-76: v0.63.1 SFC & DISM timeout, Sysnative, UTF-16LE decoding, and script hardening', () => {
  it('TS-76-1: hardens online/offline sfc, dism, masterRepair, and scrub_cache scripts with Sysnative, handle-safe ExitCode, and UTF-16LE decoding', () => {
    const sfcOnline = buildHardenedSfcScript();
    const dismOnline = buildHardenedDismScript();
    assert.equal(FIX_COMMAND_CATALOG.sfc.cmd, sfcOnline);
    assert.equal(FIX_COMMAND_CATALOG.dism.cmd, dismOnline);
    assert.ok(FIX_COMMAND_CATALOG.masterRepair.cmd.includes(dismOnline));
    assert.ok(FIX_COMMAND_CATALOG.masterRepair.cmd.includes(sfcOnline));

    for (const script of [sfcOnline, dismOnline]) {
      assert.ok(script.includes('Sysnative\\'));
      assert.ok(script.includes('System32\\'));
      assert.ok(script.includes('Start-Process'));
      assert.ok(script.includes('.Handle'));
      assert.ok(script.includes('.WaitForExit()'));
      assert.ok(script.includes('[System.Text.Encoding]::Unicode.GetString'));
    }
    assert.ok(sfcOnline.includes('$sfcCode -ne 0 -and $sfcCode -ne 3010'));
    assert.ok(sfcOnline.includes('CBS.log'));
    assert.ok(sfcOnline.includes('일부를 복구할 수 없습니다'));
    assert.ok(dismOnline.includes('$dismCode -ne 0 -and $dismCode -ne 3010'));
    assert.ok(dismOnline.includes('[0-9.]+%'));

    const offlineCtx = { isLive: true, isWinPE: true, isOfflineTarget: true, targetDrive: 'D:' };
    const offSfc = getContextualFixCommandSpec('sfc', offlineCtx);
    const offDism = getContextualFixCommandSpec('dism', offlineCtx);
    assert.ok(offSfc && offSfc.cmd.includes('/OFFBOOTDIR=D:\\') && offSfc.cmd.includes('/OFFWINDIR=D:\\Windows'));
    assert.ok(offDism && offDism.cmd.includes('/Image:D:\\') && offDism.cmd.includes('/ScratchDir:$scratch'));
    assert.ok(!offDism!.cmd.includes('/ScratchDir:"$scratch"'), 'Avoid trailing backslash quote issues in DISM args');

    const scrubCmd = getPowerShellCommandForAction('clean-app-repair-step', { stepId: 'scrub_cache' });
    assert.ok(scrubCmd && scrubCmd.includes('Sysnative\\dism.exe') && scrubCmd.includes('Start-Process'));
  });

  it('TS-76-2: wires tiered 2h/3h/4h timeouts, actionName propagation, Sysnative PowerShell, closed stdin, and UTF-16LE decoding across runtimes', () => {
    const sysApiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    assert.ok(sysApiSrc.includes('export const LONG_RUNNING_PS_TIMEOUT_MS = 7_200_000;'));
    assert.ok(sysApiSrc.includes('export const DISM_PS_TIMEOUT_MS = 10_800_000;'));
    assert.ok(sysApiSrc.includes('export const MASTER_REPAIR_PS_TIMEOUT_MS = 14_400_000;'));
    assert.ok(sysApiSrc.includes('formatTimeoutLabel(timeoutMs)'));
    assert.ok(sysApiSrc.includes('sfc(?:\\.exe)?|dism(?:\\.exe)?|chkdsk'));
    assert.ok(sysApiSrc.includes('getPowerShellTimeoutMs(script, actionName)'));
    assert.ok(sysApiSrc.includes("action !== 'sfc'"));
    assert.ok(sysApiSrc.includes("action !== 'dism'"));
    assert.ok(sysApiSrc.includes("action !== 'master-repair'"));
    assert.ok(sysApiSrc.includes('[Mock ${action.toUpperCase()}]'));

    const useSystemSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useSystem.ts'), 'utf8');
    assert.ok(useSystemSrc.includes('systemApi.runPowerShell(wrappedCmd, description || cmdToRun.slice(0, 80))'));

    const mainJsSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainJsSrc.includes('C:\\\\Windows\\\\Sysnative\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe'));
    assert.ok(mainJsSrc.includes("stdio: ['ignore', 'pipe', 'pipe']"));
    assert.ok(mainJsSrc.includes("encoding: 'buffer', maxBuffer: 16 * 1024 * 1024"));

    const tauriSrc = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'src', 'lib.rs'), 'utf8');
    assert.ok(tauriSrc.includes('fn decode_windows_output(bytes: &[u8]) -> String'));
    assert.ok(tauriSrc.includes('Sysnative\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe'));
    assert.ok(tauriSrc.includes('std::process::Stdio::null()'));
    assert.ok(tauriSrc.includes('let marker_line = if has_error_marker'));
  });

  it('TS-76-3: detects Korean/English SFC & DISM failure signatures and Error 11 without breaking clean 0/3010 exits', () => {
    const koBlocked = resolveFixExecutionResult({
      success: true,
      output: 'Windows 리소스 보호에서 요청된 작업을 수행할 수 없습니다.',
      exitCode: 0
    });
    assert.equal(koBlocked.succeeded, false);

    const koUnrepaired = resolveFixExecutionResult({
      success: true,
      output: 'Windows 리소스 보호에서 손상된 파일을 찾았지만 그 중 일부를 복구할 수 없습니다.',
      exitCode: 0
    });
    assert.equal(koUnrepaired.succeeded, false);

    const koAdmin = resolveFixExecutionResult({
      success: true,
      output: 'sfc 유틸리티를 사용하려면 콘솔 세션을 실행하는 관리자여야 합니다.',
      exitCode: 0
    });
    assert.equal(koAdmin.succeeded, false);

    const err11 = resolveFixExecutionResult({
      success: true,
      output: 'Error: 11 You cannot service a running 64-bit operating system with a 32-bit version of DISM.',
      exitCode: 0
    });
    assert.equal(err11.succeeded, false);

    const okZero = resolveFixExecutionResult({
      success: true,
      output: 'Windows Resource Protection did not find any integrity violations.',
      exitCode: 0
    });
    assert.equal(okZero.succeeded, true);

    const okReboot = resolveFixExecutionResult({
      success: true,
      output: 'The restore operation completed successfully.',
      exitCode: 3010
    });
    assert.equal(okReboot.succeeded, true);
  });
});

describe('TS-77: v0.64.0 Windows Home missing-tool auto-detection & direct registry bypass fallbacks', () => {
  it('TS-77-1: maps Home fallback catalog entries and warns on all 5 registry-bypass tools while blocking Hyper-V', () => {
    const homeCtx = {
      isLive: true,
      isWinPE: false,
      isOfflineTarget: false,
      targetDrive: 'C:',
      editionId: 'Core',
      isWindowsHome: true
    };
    const proCtx = {
      isLive: true,
      isWinPE: false,
      isOfflineTarget: false,
      targetDrive: 'C:',
      editionId: 'Professional',
      isWindowsHome: false
    };

    const bypassKeys = ['resetSecPol', 'resetGPO', 'gpedit', 'clearBranchCache', 'resetWinRM'];
    for (const key of bypassKeys) {
      const fb = detectHomeToolFallback(key, homeCtx);
      assert.ok(fb, `Expected Home fallback metadata for ${key}`);
      assert.equal(fb!.strategy, 'registry_bypass');
      assert.ok(fb!.registryKeys.length > 0, `Expected registryKeys for ${key}`);
      assert.equal(detectHomeToolFallback(key, proCtx), null, `Expected null fallback metadata on Pro for ${key}`);

      const pf = evaluateFixPreflight(key, homeCtx);
      assert.equal(pf.ok, true);
      assert.ok(pf.warningKo?.includes('Windows Home'));
      assert.ok(FIX_COMMAND_CATALOG[key].cmd.includes('[HOME_REG_FALLBACK]'), `Expected [HOME_REG_FALLBACK] marker in ${key}`);
    }

    const hvFb = detectHomeToolFallback('fixHyperV', homeCtx);
    assert.ok(hvFb && hvFb.strategy === 'unsupported_block');
    assert.equal(Object.keys(HOME_TOOL_FALLBACK_CATALOG).length, 6);
  });

  it('TS-77-2: verifies direct registry fallback keys and Sysnative checks inside hardened scripts', () => {
    assert.ok(FIX_COMMAND_CATALOG.gpedit.cmd.includes('Sysnative\\gpedit.msc'));
    assert.ok(FIX_COMMAND_CATALOG.gpedit.cmd.includes('Sysnative\\dism.exe'));
    assert.ok(FIX_COMMAND_CATALOG.gpedit.cmd.includes('HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows'));
    assert.ok(FIX_COMMAND_CATALOG.gpedit.cmd.includes('HKCU:\\Software\\Policies\\Microsoft\\Windows'));

    assert.ok(FIX_COMMAND_CATALOG.resetGPO.cmd.includes('NoAutoUpdate'));
    assert.ok(FIX_COMMAND_CATALOG.resetGPO.cmd.includes('DisableCMD'));
    assert.ok(FIX_COMMAND_CATALOG.resetGPO.cmd.includes('DisableTaskMgr'));
    assert.ok(FIX_COMMAND_CATALOG.resetGPO.cmd.includes('EnableLUA'));

    assert.ok(FIX_COMMAND_CATALOG.resetSecPol.cmd.includes('Sysnative\\secedit.exe'));
    assert.ok(FIX_COMMAND_CATALOG.resetSecPol.cmd.includes('LimitBlankPasswordUse'));
    assert.ok(FIX_COMMAND_CATALOG.resetSecPol.cmd.includes('EveryoneIncludesAnonymous'));

    assert.ok(FIX_COMMAND_CATALOG.clearBranchCache.cmd.includes('Get-Command Clear-BCCache'));
    assert.ok(FIX_COMMAND_CATALOG.clearBranchCache.cmd.includes('DeliveryOptimization\\Cache'));

    assert.ok(FIX_COMMAND_CATALOG.resetWinRM.cmd.includes('WSMAN\\Service'));
    assert.ok(FIX_COMMAND_CATALOG.resetWinRM.cmd.includes('AllowAutoConfig'));
  });

  it('TS-77-3: classifies missing Home tools as environment_blocked (not command_defect) and surfaces [HOME_REG_FALLBACK] in ExtraTab banner', () => {
    for (const [fixKey, sampleErr] of [
      ['gpedit', 'gpedit.msc cannot be found; GroupPolicy-Client packages missing'],
      ['resetGPO', "The term 'gpupdate.exe' is not recognized as the name of a cmdlet"],
      ['resetSecPol', "The term 'secedit.exe' is not recognized"],
      ['clearBranchCache', "The term 'Clear-BCCache' is not recognized as the name of a cmdlet"],
      ['fixHyperV', 'Hyper-V (vmcompute) is not included in Windows Home (Core).']
    ] as const) {
      const diag = diagnoseFixFailure({ fixKey, error: sampleErr, isAdmin: true });
      assert.equal(diag.verdict, 'environment_blocked', `Expected environment_blocked for ${fixKey}`);
      assert.equal(diag.commandFaultLikelihood, 'low');
    }

    const extraSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    assert.ok(extraSrc.includes('[HOME_REG_FALLBACK]'));
    assert.ok(extraSrc.includes('Windows Home 우회 적용 완료'));
  });
});

describe('TS-78: v0.65.0 Long-running streaming progress/cancel, history search & reprint, and core modularization', () => {
  it('TS-78-1: parses DISM/SFC progress %, master-repair steps, elapsed timer, log deduplication, and streaming scripts', () => {
    assert.equal(isLongStreamingFixKey('sfc'), true);
    assert.equal(isLongStreamingFixKey('dism'), true);
    assert.equal(isLongStreamingFixKey('masterRepair'), true);
    assert.equal(isLongStreamingFixKey('flushDNS'), false);

    assert.equal(formatElapsedDuration(0), '00:00');
    assert.equal(formatElapsedDuration(65_000), '01:05');
    assert.equal(formatElapsedDuration(3_725_000), '01:02:05');

    assert.equal(extractProgressPercent('[=====       42.3%       ]'), 42.3);
    assert.equal(extractProgressPercent('Verification 56% complete.'), 56);
    assert.equal(extractProgressPercent('확인 88% 완료.'), 88);
    assert.equal(extractProgressPercent('No percent here'), null);

    // Master repair maps DISM 0..100% -> 0..65%, SFC 0..100% -> 65..100%
    assert.equal(extractProgressPercent('[===== 100.0% =====]', { isMasterRepair: true, currentStep: 1 }), 65);
    assert.equal(extractProgressPercent('Verification 50% complete.', { isMasterRepair: true, currentStep: 2 }), 82.5);

    assert.equal(detectStepMarker('[STEP 1/2] DISM RestoreHealth', true)?.step, 1);
    assert.equal(detectStepMarker('[STEP 2/2] SFC /scannow', false)?.step, 2);
    assert.equal(detectStepMarker('normal line', true), null);

    // Progress-bar noise lines collapse in place rather than spamming the log buffer
    let logs = appendLiveLogLines([], 'Starting...\n[==== 10.0% ====]\n');
    logs = appendLiveLogLines(logs, '[==== 25.5% ====]\n');
    assert.deepEqual(logs, ['Starting...', '[==== 25.5% ====]']);

    const sfcScript = buildStreamingSfcScript();
    assert.ok(sfcScript.includes('Sysnative'));
    assert.ok(sfcScript.includes('FileShare]::ReadWrite'));
    assert.ok(sfcScript.includes('Flush()'));

    const dismScript = buildStreamingDismScript({ offlineDrive: 'D:' });
    assert.ok(dismScript.includes('/Image:D:\\'));
    assert.ok(dismScript.includes('/ScratchDir:$scratch'));

    const masterScript = buildStreamingMasterRepairScript();
    assert.ok(masterScript.includes('[STEP 1/2]'));
    assert.ok(masterScript.includes('[STEP 2/2]'));
    assert.equal(buildStreamingScriptForFix('flushDNS'), null);
  });

  it('TS-78-2: exposes streaming start/cancel IPC across Electron, Preload, Tauri, and ExtraTab without window.confirm', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    const preloadSrc = fs.readFileSync(path.join(ROOT_DIR, 'preload.js'), 'utf8');
    const tauriSrc = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'src', 'lib.rs'), 'utf8');
    const extraSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    const cardSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'LongTaskProgressCard.tsx'), 'utf8');

    assert.ok(mainSrc.includes("'run-long-ps-start'"));
    assert.ok(mainSrc.includes("'run-long-ps-cancel'"));
    assert.ok(mainSrc.includes("'long-ps-event'"));
    assert.ok(mainSrc.includes('taskkill'));

    assert.ok(preloadSrc.includes('startLongPowerShell'));
    assert.ok(preloadSrc.includes('cancelLongPowerShell'));
    assert.ok(preloadSrc.includes('onLongPowerShellEvent'));

    assert.ok(tauriSrc.includes('run_long_ps_start'));
    assert.ok(tauriSrc.includes('run_long_ps_cancel'));
    assert.ok(tauriSrc.includes('long-ps-event'));
    assert.ok(tauriSrc.includes('taskkill'));

    const hookSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useLongTaskRunner.ts'), 'utf8');
    assert.ok(extraSrc.includes('LongTaskProgressCard'));
    assert.ok(extraSrc.includes('useLongTaskRunner'));
    assert.ok(hookSrc.includes('startLongPowerShell'));
    assert.ok(cardSrc.includes('long-task-cancel-btn'));
    assert.ok(cardSrc.includes('long-task-cancel-confirm-btn'));
    assert.ok(!/window\.(confirm|alert|open)/.test(cardSrc));
    assert.ok(!cardSrc.includes('border-l-4'));
  });

  it('TS-78-3: filters delivery history and inbox reports by customer, normalized phone digits, and document number', () => {
    assert.equal(normalizeSearchDigits('010-1234-5678'), '01012345678');

    const records: any[] = [
      {
        id: 'r1',
        shop: { shopName: '한빛컴퓨터', contactPhone: '02-123-4567', technicianName: '박엔지니어' },
        order: {
          certificateNo: 'DEL-2026-001',
          orderNo: 'ORD-9001',
          customerName: '김민수',
          customerPhone: '010-9876-5432',
          serialOrTag: 'PC-A1',
          inspectionDate: '2026-12-30'
        },
        specs: { boardModel: 'ASUS PRIME B760M', boardSerial: 'SN123456' }
      },
      {
        id: 'r2',
        shop: { shopName: '한빛컴퓨터', contactPhone: '02-123-4567', technicianName: '최엔지니어' },
        order: {
          certificateNo: 'DEL-2026-002',
          orderNo: 'ORD-9002',
          customerName: '이서연',
          customerPhone: '010-5555-1212',
          serialOrTag: 'PC-B2',
          inspectionDate: '2026-12-30'
        },
        specs: { boardModel: 'LG Gram 16', boardSerial: 'GRAM999' }
      }
    ];

    assert.equal(filterDeliveryHistory(records, '').length, 2);
    assert.equal(filterDeliveryHistory(records, '김민수')[0]?.id, 'r1');
    assert.equal(filterDeliveryHistory(records, '01098765432')[0]?.id, 'r1');
    assert.equal(filterDeliveryHistory(records, '55551212')[0]?.id, 'r2');
    assert.equal(filterDeliveryHistory(records, 'DEL-2026-002')[0]?.id, 'r2');
    assert.equal(filterDeliveryHistory(records, 'GRAM999')[0]?.id, 'r2');
    assert.equal(filterDeliveryHistory(records, '존재하지않음').length, 0);

    const inbox: any[] = [
      {
        id: 'i1',
        title: 'DEL-2026-001 · 김민수',
        certificateNo: 'DEL-2026-001',
        customerName: '김민수',
        summaryLine: '010-9876-5432 · 합격',
        senderLabel: '작업대-1'
      },
      {
        id: 'i2',
        title: '자동 진단 보고서',
        senderLabel: '데스크톱-2',
        summaryLine: '점수 92'
      }
    ];
    assert.equal(filterInboxReports(inbox, '01098765432')[0]?.id, 'i1');
    assert.equal(filterInboxReports(inbox, '작업대-1')[0]?.id, 'i1');
    assert.equal(filterInboxReports(inbox, '데스크톱-2')[0]?.id, 'i2');

    const deliverySrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    const historyPanelSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'delivery', 'DeliveryHistoryPanel.tsx'), 'utf8');
    const inboxSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx'), 'utf8');
    assert.ok(deliverySrc.includes('DeliveryHistoryPanel'));
    assert.ok(deliverySrc.includes('printHtmlViaHiddenIframe'));
    assert.ok(historyPanelSrc.includes('delivery-history-search-input'));
    assert.ok(historyPanelSrc.includes('delivery-history-reprint-btn'));
    assert.ok(inboxSrc.includes('inbox-search-clear-btn'));
    assert.ok(inboxSrc.includes('filterInboxReports'));
  });

  it('TS-78-4: extracts scanDurationEstimator and DiagnosticStatusStrips with full re-export compatibility', () => {
    assert.equal(estimateScanDurationRange, estimateScanDurationRangeDirect);
    assert.equal(estimateHeavyCheckTimeImpact, estimateHeavyCheckTimeImpactDirect);

    const statusStripsPath = path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticStatusStrips.tsx');
    assert.ok(fs.existsSync(statusStripsPath));
    const diagSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8');
    assert.ok(diagSrc.includes('DiagnosticRebootGuidanceBanner'));
    assert.ok(diagSrc.includes('DiagnosticResultsTabSwitcher'));
    const diagLines = diagSrc.split(/\r?\n/).length;
    assert.ok(diagLines < 3150, `Expected AutoDiagnosticsPanel.tsx < 3150 lines after extraction, got ${diagLines}`);
  });
});

describe('TS-79: v0.65.1 audit bug fixes (inbox phone search, streaming encoding, global lock, cancel race)', () => {
  it('TS-79-1: includes customerPhone in delivery server payload, main.js index/query, and filterInboxReports', () => {
    const payload = buildDeliveryServerPayload(
      {
        shop: { shopName: '한빛컴퓨터', contactPhone: '02-111-2222', technicianName: '김기사' } as any,
        order: {
          certificateNo: 'DEL-2026-790',
          orderNo: 'ORD-790',
          customerName: '홍길동',
          customerPhone: '010-2222-3333',
          inspectionDate: '2026-12-30'
        } as any,
        specs: { cpuModel: 'i5-13400', storageSummary: 'NVMe 1TB' } as any,
        checklist: [],
        verdict: { verdict: 'pass', passCount: 1, failCount: 0, pendingCount: 0 } as any
      },
      true
    );
    assert.equal(payload.customerPhone, '010-2222-3333');

    const matches = filterInboxReports(
      [
        {
          id: 'p1',
          shard: '2026-12',
          kind: 'delivery',
          recordKey: 'delivery:DEL-2026-790',
          revision: 1,
          receivedAt: '2026-12-30T00:00:00Z',
          sourceIp: '127.0.0.1',
          title: '출고 검수서 DEL-2026-790',
          customerName: '홍길동',
          customerPhone: '010-2222-3333',
          verdict: 'pass',
          score: 95,
          summaryLine: 'i5-13400 · 정상',
          rawBytes: 100,
          compressedBytes: 50
        }
      ],
      '01022223333'
    );
    assert.equal(matches.length, 1);

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainSrc.includes('customerPhone: sanitizeText('));
    assert.ok(mainSrc.includes('const qDigits = q.replace(/\\D+/g, \'\');'));
    assert.ok(mainSrc.includes('digitHay.includes(qDigits)'));

    const inboxSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx'), 'utf8');
    assert.ok(inboxSrc.includes('debouncedSearchQuery'));
    assert.ok(inboxSrc.includes('loadSeqRef'));
    assert.ok(inboxSrc.includes('displayTotal'));
  });

  it('TS-79-2: hardens Tauri/Electron/PowerShell streaming decoding and IPC failure cleanup', () => {
    const rustSrc = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'src', 'lib.rs'), 'utf8');
    assert.ok(!rustSrc.includes('reader.lines().map_while(Result::ok)'));
    assert.ok(rustSrc.includes('fn stream_child_pipe'));
    assert.ok(rustSrc.includes('decode_windows_output(raw)'));

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainSrc.includes("require('string_decoder')"));
    assert.ok(mainSrc.includes('createStreamDecoder'));
    assert.ok(mainSrc.includes('combined.length & ~1'));

    const psSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'longTaskProgressService.ts'), 'utf8');
    assert.ok(psSrc.includes('$read -band (-bnot 1)'));
    assert.ok(psSrc.includes('System.Text.UTF8Encoding($false, $true)'));
    assert.ok(psSrc.includes('[System.Text.Encoding]::Default.GetString'));

    const sysApiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    const startIdx = sysApiSrc.indexOf('window.electron.startLongPowerShell(');
    assert.ok(startIdx > 0);
    const aroundStart = sysApiSrc.slice(Math.max(0, startIdx - 80), startIdx + 360);
    assert.ok(aroundStart.includes('try {'));
    assert.ok(aroundStart.includes('} catch (err) {'));
    assert.ok(aroundStart.includes('finishOnce('));
  });

  it('TS-79-3: manages global activeTaskLock, monotonic percent, and cancel races in useLongTaskRunner', () => {
    const hookSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useLongTaskRunner.ts'), 'utf8');
    assert.ok(hookSrc.includes('setActiveTaskLock('));
    assert.ok(hookSrc.includes('releaseGlobalLock'));
    assert.ok(hookSrc.includes('cancelRequestedRef'));
    assert.ok(hookSrc.includes('jobDoneRef'));
    assert.ok(hookSrc.includes('nextPercent = nextPercent !== null ? Math.max(nextPercent, pct) : pct;'));
    assert.ok(!hookSrc.includes('nextPercent = prev.percent !== null ? Math.max(prev.percent, pct) : pct;'));
  });
});

describe('TS-80: Header external SFC & DISM CMD runner quick-launch buttons', () => {
  it('TS-80-1: builds online/offline Sysnative CMD launcher scripts with drive sanitization', () => {
    assert.equal(normalizeOfflineDrive('d'), 'D:');
    assert.equal(normalizeOfflineDrive('D:\\'), 'D:');
    assert.equal(normalizeOfflineDrive('D:; calc.exe'), undefined);

    const onlineSfc = buildExternalToolLaunchSpec('sfc');
    assert.equal(onlineSfc.mode, 'online');
    assert.equal(onlineSfc.displayCommand, 'sfc /scannow');
    assert.ok(onlineSfc.cmdArgumentString.startsWith('/k title '));
    assert.ok(onlineSfc.powershellScript.includes('Sysnative\\cmd.exe'));
    assert.ok(onlineSfc.powershellScript.includes('Start-Process -FilePath $cmdExe'));

    const offlineSfc = buildExternalToolLaunchSpec('sfc', { offlineDrive: 'e:\\' });
    assert.equal(offlineSfc.mode, 'offline');
    assert.equal(offlineSfc.targetDrive, 'E:');
    assert.equal(offlineSfc.displayCommand, 'sfc /SCANNOW /OFFBOOTDIR=E:\\ /OFFWINDIR=E:\\Windows');
    assert.ok(offlineSfc.powershellScript.includes("Test-Path 'E:\\Windows'"));

    const onlineDism = buildExternalToolLaunchSpec('dism');
    assert.equal(onlineDism.displayCommand, 'dism /Online /Cleanup-Image /RestoreHealth');

    const offlineDism = buildExternalToolLaunchSpec('dism', { offlineDrive: 'F:' });
    assert.equal(
      offlineDism.displayCommand,
      'dism /Image:F:\\ /ScratchDir:F:\\Windows\\Temp /Cleanup-Image /RestoreHealth'
    );
    assert.ok(offlineDism.powershellScript.includes("New-Item -ItemType Directory -Path $scratchDir -Force"));
  });

  it('TS-80-2: wires launchExternalCommand into systemApi and EngineerMenuBar header buttons cleanly', async () => {
    const sysApiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    assert.ok(sysApiSrc.includes('launchExternalCommand:'));
    assert.ok(sysApiSrc.includes('buildExternalToolLaunchSpec(tool, options)'));

    const menuSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'EngineerMenuBar.tsx'), 'utf8');
    assert.ok(menuSrc.includes('header-external-sfc-btn'));
    assert.ok(menuSrc.includes('header-external-dism-btn'));
    assert.ok(menuSrc.includes('handleLaunchExternalTool'));
    assert.ok(menuSrc.includes('externalResetTimerRef'));
    assert.ok(!menuSrc.includes('window.open'));
    assert.ok(!menuSrc.includes('window.alert'));
    assert.ok(!menuSrc.includes('window.confirm'));
  });
});

describe('TS-81: v0.66.1 Full One-Click Fix Catalog (182 items) Audit Fixes', () => {
  it('TS-81-1: removes nonexistent Reset-AppxPackage and invalid msiexec /unreg across all 182 catalog commands', () => {
    const keys = Object.keys(FIX_COMMAND_CATALOG);
    assert.equal(keys.length, 182);

    for (const key of keys) {
      const cmd = FIX_COMMAND_CATALOG[key].cmd;
      assert.ok(!/\bReset-AppxPackage\b/i.test(cmd), `${key} must not call nonexistent Reset-AppxPackage`);
      assert.ok(!/\bmsiexec\s+\/unreg(?:\s|$)/i.test(cmd), `${key} must not call invalid msiexec /unreg flag`);
    }

    for (const uwpKey of ['fixDefender', 'fixGameBar', 'resetSearchApp', 'resetPhotosApp', 'resetSnippingTool', 'resetCalculator', 'resetStickyNotes']) {
      const cmd = FIX_COMMAND_CATALOG[uwpKey].cmd;
      assert.ok(cmd.includes('Get-AppxPackage'), `${uwpKey} must probe Get-AppxPackage`);
      assert.ok(cmd.includes('Add-AppxPackage -DisableDevelopmentMode -Register'), `${uwpKey} must re-register AppxManifest.xml`);
    }

    assert.ok(FIX_COMMAND_CATALOG.resetSearchApp.cmd.includes('MicrosoftWindows.Client.CBS*'));
    assert.ok(FIX_COMMAND_CATALOG.fixTouchpad.cmd.includes('TextInputManagementService'));
    assert.ok(FIX_COMMAND_CATALOG.fixTouchpad.cmd.includes('TabletInputService'));
    assert.ok(FIX_COMMAND_CATALOG.fixMsiExecReg.cmd.includes('/unregister'));
    assert.ok(FIX_COMMAND_CATALOG.fixInstaller.cmd.includes('/unregister'));
  });

  it('TS-81-2: repairs reversed/stub catalog commands (fastStartup, pathProtection, advancedSharing, driverUpdate, tcpPing, accountPreset, logonFix, energyRec, smartAppControl, pingIpScan, winPurify, uwpPurge, appRepair)', () => {
    assert.ok(FIX_COMMAND_CATALOG.fastStartup.cmd.includes('"HiberbootEnabled" -Value 0'));
    assert.ok(!FIX_COMMAND_CATALOG.fastStartup.cmd.includes('/d 1'));

    assert.ok(FIX_COMMAND_CATALOG.pathProtection.cmd.includes('"NoPathDisclosure" -Value 1'));
    assert.ok(!FIX_COMMAND_CATALOG.pathProtection.cmd.includes('DisableRealtimeMonitoring'));

    assert.ok(FIX_COMMAND_CATALOG.advancedSharing.cmd.includes('"SharingWizardOn" -Value 0'));
    assert.ok(FIX_COMMAND_CATALOG.advancedSharing.cmd.includes('@FirewallAPI.dll,-28502'));

    assert.ok(FIX_COMMAND_CATALOG.driverUpdate.cmd.includes('"ExcludeWUDriversInQualityUpdate" -Value 1'));
    assert.ok(!FIX_COMMAND_CATALOG.driverUpdate.cmd.includes('pnputil /scan-devices'));

    assert.ok(FIX_COMMAND_CATALOG.tcpPing.cmd.includes('TcpAckFrequency'));
    assert.ok(FIX_COMMAND_CATALOG.tcpPing.cmd.includes('TCPNoDelay'));

    assert.ok(FIX_COMMAND_CATALOG.accountPreset.cmd.includes('Guest_Share'));
    assert.ok(FIX_COMMAND_CATALOG.logonFix.cmd.includes('AllowInsecureGuestAuth'));
    assert.ok(FIX_COMMAND_CATALOG.energyRec.cmd.includes('ms-settings:energyrecommendations'));
    assert.ok(FIX_COMMAND_CATALOG.smartAppControl.cmd.includes('VerifiedAndReputablePolicyState'));
    assert.ok(FIX_COMMAND_CATALOG.pingIpScan.cmd.includes('TcpClient') && FIX_COMMAND_CATALOG.pingIpScan.cmd.includes('445'));
    assert.ok(FIX_COMMAND_CATALOG.winPurify.cmd.includes('freedMb'));
    assert.ok(FIX_COMMAND_CATALOG.uwpPurge.cmd.includes('LocalCache') && FIX_COMMAND_CATALOG.uwpPurge.cmd.includes('Remove-Item'));
    assert.ok(FIX_COMMAND_CATALOG.appRepair.cmd.includes('Add-AppxPackage -DisableDevelopmentMode -Register'));
  });

  it('TS-81-3: enforces Sysnative resolution, service/registry error guards, Appx 10m timeout, and WinPE badge parity', () => {
    for (const sysKey of ['clearSystemRestore', 'resetPerfCounters', 'rebuildPerfCounters', 'fixWinRE', 'resetWMI', 'fixMsiExecReg']) {
      assert.ok(FIX_COMMAND_CATALOG[sysKey].cmd.includes('Sysnative\\'), `${sysKey} must prefer Sysnative on WOW64 hosts`);
    }

    for (const svcKey of ['fixNetworkIcon', 'restartAudio', 'restartBluetooth', 'fixCamera', 'fixSysMain', 'fixBiometrics', 'fixActivation', 'restartTaskScheduler', 'restartWscsvc', 'fixWWANAutoConfig', 'fixPnP']) {
      assert.ok(
        FIX_COMMAND_CATALOG[svcKey].cmd.includes('Get-Service') && FIX_COMMAND_CATALOG[svcKey].cmd.includes('-ErrorAction Stop'),
        `${svcKey} must verify service existence and fail loudly on Stop`
      );
    }

    for (const regKey of ['clearPagefileOnShutdown', 'disableVbs', 'disableTelemetry', 'enableVerboseStatus', 'disableUac', 'darkMode', 'notificationsGlobal', 'hiddenNotificationTray', 'enableGameMode']) {
      assert.ok(FIX_COMMAND_CATALOG[regKey].cmd.includes('New-Item -Path'), `${regKey} must ensure registry parent key exists`);
    }

    assert.equal(getPowerShellTimeoutMs(FIX_COMMAND_CATALOG.reRegisterApps.cmd, FIX_COMMAND_CATALOG.reRegisterApps.actionId), APPX_REPAIR_PS_TIMEOUT_MS);
    assert.equal(getPowerShellTimeoutMs(FIX_COMMAND_CATALOG.appRepair.cmd, FIX_COMMAND_CATALOG.appRepair.actionId), APPX_REPAIR_PS_TIMEOUT_MS);
    assert.equal(doesFixRequireReboot('defenderScan'), false);

    // Every HELP_DATA entry marked winpeReady must actually be supported in OFFLINE_SUPPORTED_FIX_KEYS
    for (const [key, item] of Object.entries(HELP_DATA)) {
      if (item.winpeReady) {
        assert.ok(OFFLINE_SUPPORTED_FIX_KEYS.has(key), `HELP_DATA.${key}.winpeReady=true must exist in OFFLINE_SUPPORTED_FIX_KEYS`);
      }
    }
  });
});

describe('TS-82: v0.67.0 Extended Repair Timeouts, Wizard Sync History, Batch Ordering & Modularization', () => {
  beforeEach(() => {
    resetTestEnvironment();
    clearWizardSyncHistory();
  });

  it('TS-82-1: extends SFC/DISM/Master Repair timeouts to 2h/3h/4h and keeps Appx at 10m', () => {
    assert.equal(LONG_RUNNING_PS_TIMEOUT_MS, 7_200_000);
    assert.equal(DISM_PS_TIMEOUT_MS, 10_800_000);
    assert.equal(MASTER_REPAIR_PS_TIMEOUT_MS, 14_400_000);
    assert.equal(APPX_REPAIR_PS_TIMEOUT_MS, 600_000);

    assert.equal(getPowerShellTimeoutMs('sfc /scannow', 'sfc'), 7_200_000);
    assert.equal(getPowerShellTimeoutMs('dism /Online /Cleanup-Image /RestoreHealth', 'dism'), 10_800_000);
    assert.equal(getPowerShellTimeoutMs(FIX_COMMAND_CATALOG.masterRepair.cmd, 'master-repair'), 14_400_000);
  });

  it('TS-82-2: persists Windows Fix Wizard sync history across launches and wires App log + modal UI', () => {
    for (let i = 0; i < WIZARD_SYNC_HISTORY_LIMIT + 5; i++) {
      appendWizardSyncHistory({
        id: `entry-${i}`,
        syncedAt: new Date(1_700_000_000_000 + i * 1000).toISOString(),
        origin: i % 3 === 0 ? 'startup' : i % 3 === 1 ? 'manual' : 'deferred',
        status: i === 2 ? 'error' : 'success',
        mirrorUsed: i === 2 ? null : i % 2 === 0 ? 'primary' : 'pages_mirror',
        totalIssues: 217,
        addedCount: i % 4,
        updatedCount: 1,
        errorMessage: i === 2 ? 'OFFLINE' : undefined
      });
    }

    const loaded = loadWizardSyncHistory();
    assert.equal(loaded.length, WIZARD_SYNC_HISTORY_LIMIT);
    assert.equal(loaded[0].id, `entry-${WIZARD_SYNC_HISTORY_LIMIT + 4}`);
    assert.ok(safeStorage.getItem(WIZARD_SYNC_HISTORY_STORAGE_KEY));

    clearWizardSyncHistory();
    assert.equal(loadWizardSyncHistory().length, 0);

    const storeSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'store', 'useKnowledgeStore.ts'), 'utf8');
    assert.ok(storeSrc.includes('syncKnowledge(true, \'startup\')'));
    assert.ok(storeSrc.includes('appendWizardSyncHistory('));
    assert.ok(storeSrc.includes('clearSyncHistory'));

    const appSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'App.tsx'), 'utf8');
    assert.ok(appSrc.includes('state.lastSyncAttemptId'));
    assert.ok(appSrc.includes('[지식베이스·'));

    const panelSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'FixCatalogPanel.tsx'), 'utf8');
    assert.ok(panelSrc.includes('WizardSyncHistoryModal'));
    assert.ok(panelSrc.includes('wizard-sync-history-btn'));

    const modalSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'WizardSyncHistoryModal.tsx'), 'utf8');
    assert.ok(modalSrc.includes('WIZARD_SYNC_HISTORY_STORAGE_KEY'));
    assert.equal(modalSrc.includes('window.alert'), false);
    assert.equal(modalSrc.includes('window.confirm'), false);
    assert.equal(modalSrc.includes('dangerouslySetInnerHTML'), false);
  });

  it('TS-82-3: orders batch fixes regular -> reboot -> lock-clear -> DISM -> SFC -> masterRepair and keeps extracted modules intact', () => {
    const ordered = orderBatchIssuesForRemediation([
      { id: 'master', recommendedFixKey: 'masterRepair', severity: 'critical' },
      { id: 'sfc', recommendedFixKey: 'sfc', severity: 'critical' },
      { id: 'lock', recommendedFixKey: 'deletePendingXml', severity: 'warning' },
      { id: 'reb_warn', recommendedFixKey: 'resetNetwork', needsReboot: true, severity: 'warning' },
      { id: 'reb_crit', recommendedFixKey: 'fixDefender', needsReboot: true, severity: 'critical' },
      { id: 'dism', recommendedFixKey: 'dism', severity: 'warning' },
      { id: 'norm_info', recommendedFixKey: 'flushDNS', severity: 'info' },
      { id: 'norm_crit', recommendedFixKey: 'clearWUCache', severity: 'critical' }
    ]);

    assert.deepEqual(
      ordered.map((x) => x.id),
      ['norm_crit', 'norm_info', 'reb_crit', 'reb_warn', 'lock', 'dism', 'sfc', 'master']
    );

    assert.equal(shouldCheckpointBeforeServicing('deletePendingXml', [{ id: 'd', recommendedFixKey: 'dism' }]), true);
    assert.equal(shouldCheckpointBeforeServicing('deletePendingXml', [{ id: 'f', recommendedFixKey: 'flushDNS' }]), false);
    assert.equal(shouldCheckpointBeforeServicing('resetNetwork', [{ id: 'd', recommendedFixKey: 'dism' }]), false);

    assert.ok(fs.existsSync(path.join(ROOT_DIR, 'src', 'services', 'systemApiMockHelpers.ts')));
    assert.ok(fs.existsSync(path.join(ROOT_DIR, 'src', 'services', 'scanHistoryStorage.ts')));
    assert.ok(fs.existsSync(path.join(ROOT_DIR, 'src', 'services', 'batchRemediationOrder.ts')));

    const diagSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8');
    assert.ok(diagSrc.includes('orderBatchIssuesForRemediation(issuesToApply)'));
    assert.ok(diagSrc.includes('shouldCheckpointBeforeServicing(issue.recommendedFixKey, remainingTail)'));
    assert.ok(diagSrc.split(/\r?\n/).length < 3250);
  });
});

describe('TS-83: v0.67.1 audit fixes (process cleanup, Tauri safety, incremental polling, sync log hygiene)', () => {
  it('TS-83-1: tracks sync PowerShell jobs, kills active jobs on will-quit, hides window, and cleans tmpFile on spawn error', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainSrc.includes('const activeSyncPsJobs = new Set();'));
    assert.ok(mainSrc.includes("app.on('will-quit', () => {"));
    assert.ok(mainSrc.includes("execFileSync('taskkill', ['/PID', String(pid), '/T', '/F']"));
    assert.ok(mainSrc.includes('for (const job of activeSyncPsJobs.values())'));
    assert.ok(mainSrc.includes('activeSyncPsJobs.clear();'));
    assert.ok(mainSrc.includes('activeSyncPsJobs.add(syncJob);'));
    assert.ok(mainSrc.includes('activeSyncPsJobs.delete(syncJob);'));
    assert.ok(mainSrc.includes('windowsHide: true'));
    assert.ok(mainSrc.includes('} catch (spawnErr) {'));
    assert.ok(mainSrc.includes('fs.unlinkSync(tmpFile)'));
  });

  it('TS-83-2: guards Tauri streaming listener setup and uses incremental byte-offset polling in longTaskProgressService', () => {
    const sysApiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    const fnIdx = sysApiSrc.indexOf('startLongPowerShell: async (');
    assert.ok(fnIdx > -1);
    const tauriBlockIdx = sysApiSrc.indexOf('if (isTauri()) {', fnIdx);
    assert.ok(tauriBlockIdx > -1);
    const tauriSlice = sysApiSrc.slice(tauriBlockIdx, tauriBlockIdx + 1400);
    assert.ok(tauriSlice.includes("await import('@tauri-apps/api/event')"));
    assert.ok(tauriSlice.includes("await listen<any>('long-ps-event'"));
    assert.ok(tauriSlice.includes('finishOnce({'));
    assert.ok(tauriSlice.includes("return { cancel: async () => {} };"));

    const pollSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'longTaskProgressService.ts'), 'utf8');
    assert.ok(pollSrc.includes('function Read-IncrementalChunk($filePath, [ref]$offsetRef, [ref]$utf16Ref)'));
    assert.ok(pollSrc.includes('$fs.Seek($offsetRef.Value, [System.IO.SeekOrigin]::Begin)'));
    assert.ok(pollSrc.includes('BytePos = 0L'));
    assert.ok(pollSrc.includes('IsUtf16 = $null'));
  });

  it('TS-83-3: deduplicates offline startup logs, suppresses deferred error spam, tags manual syncs, and exposes inline history button', () => {
    const appSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'App.tsx'), 'utf8');
    assert.ok(appSrc.includes("latestEntry?.status === 'error' && latestEntry.origin !== 'deferred'"));
    assert.ok(appSrc.includes('!state.lastSyncAttemptId &&'));

    const panelSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'FixCatalogPanel.tsx'), 'utf8');
    assert.equal(panelSrc.includes('onSyncKnowledge(true)'), false);
    assert.ok(panelSrc.includes("onClick={() => onSyncKnowledge(true, 'manual')}"));
    const expertCloseIdx = panelSrc.indexOf('</>', panelSrc.indexOf('{isExpertMode && (', 10000));
    const inlineBtnIdx = panelSrc.indexOf('data-testid="wizard-sync-history-inline-btn"');
    assert.ok(expertCloseIdx > -1 && inlineBtnIdx > expertCloseIdx);
  });
});

describe('TS-84: v0.68.0 Wizard KB upgrades, sleep guard + auto-rescan, scanner split, and customer repair summary', () => {
  it('TS-84-1: filters/exports sync history safely, computes KB stats, and matches guides by fixKey', () => {
    const sampleHistory = [
      {
        id: 'h1',
        syncedAt: '2026-12-31T01:00:00.000Z',
        origin: 'startup' as const,
        status: 'success' as const,
        mirrorUsed: 'primary' as const,
        totalIssues: 40,
        addedCount: 2,
        updatedCount: 1
      },
      {
        id: 'h2',
        syncedAt: '2026-12-31T02:00:00.000Z',
        origin: 'manual' as const,
        status: 'error' as const,
        mirrorUsed: null,
        totalIssues: 40,
        addedCount: 0,
        updatedCount: 0,
        errorMessage: '=FORMULA_TEST'
      }
    ];

    assert.equal(filterWizardSyncHistory(sampleHistory, { status: 'error' }).length, 1);
    assert.equal(filterWizardSyncHistory(sampleHistory, { origin: 'startup' }).length, 1);
    assert.equal(filterWizardSyncHistory(sampleHistory, { query: 'formula' }).length, 1);

    const json = exportWizardSyncHistoryJson(sampleHistory);
    assert.ok(json.includes('"totalCount": 2'));
    assert.ok(json.includes(WIZARD_SYNC_HISTORY_STORAGE_KEY));

    const csv = exportWizardSyncHistoryCsv(sampleHistory);
    assert.ok(csv.includes('"\'=FORMULA_TEST"'));

    const stats = getWizardKnowledgeStats(BUILTIN_WIZARD_SEED_ISSUES);
    assert.equal(stats.totalIssues, BUILTIN_WIZARD_SEED_ISSUES.length);
    assert.ok(stats.linkedToFixCount > 0);

    const linkedMatches = matchWizardIssuesForFixKey(BUILTIN_WIZARD_SEED_ISSUES, 'sfc', 5);
    assert.ok(Array.isArray(linkedMatches));

    const modalSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'WizardSyncHistoryModal.tsx'), 'utf8');
    assert.ok(modalSrc.includes('wizard-history-export-csv-btn'));
    assert.ok(modalSrc.includes('wizard-history-export-json-btn'));
    assert.ok(modalSrc.includes('wizard-history-search-input'));

    const panelSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'FixCatalogPanel.tsx'), 'utf8');
    assert.ok(panelSrc.includes('wizard-only-linked-btn'));
  });

  it('TS-84-2: wires powerSaveBlocker across main/preload/systemApi/hook and persists auto-rescan preference', () => {
    saveAutoRescanPreference(true);
    assert.equal(loadAutoRescanPreference(), true);
    assert.ok(safeStorage.getItem(AUTO_RESCAN_AFTER_LONG_TASK_KEY) === '1');
    saveAutoRescanPreference(false);
    assert.equal(loadAutoRescanPreference(), false);

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainSrc.includes('powerSaveBlocker'));
    assert.ok(mainSrc.includes("ipcMain.handle('set-power-save-blocker'"));
    assert.ok(mainSrc.includes("powerSaveBlocker.start('prevent-app-suspension')"));
    assert.ok(mainSrc.includes('powerSaveBlocker.stop(activePowerSaveBlockerId)'));

    const preloadSrc = fs.readFileSync(path.join(ROOT_DIR, 'preload.js'), 'utf8');
    assert.ok(preloadSrc.includes("setPowerSaveBlocker: (enabled, reason) => ipcRenderer.invoke('set-power-save-blocker'"));

    const sysApiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    assert.ok(sysApiSrc.includes('setPowerSaveBlocker: async'));
    assert.ok(sysApiSrc.includes('wakeLock'));

    const hookSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useLongTaskRunner.ts'), 'utf8');
    assert.ok(hookSrc.includes('systemApi.setPowerSaveBlocker(true, fixKey)'));
    assert.ok(hookSrc.includes('systemApi.setPowerSaveBlocker(false)'));
    assert.ok(hookSrc.includes('lastCompletedRescanToken'));

    const cardSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'LongTaskProgressCard.tsx'), 'utf8');
    assert.ok(cardSrc.includes('long-task-sleep-guard-badge'));
    assert.ok(cardSrc.includes('long-task-auto-rescan-toggle'));
    assert.ok(cardSrc.includes('long-task-rescan-btn'));
  });

  it('TS-84-3: splits windowsAutoScanner.ts into windowsScannerUtils.ts and winpeOfflineScanner.ts cleanly', () => {
    const scannerPath = path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts');
    const utilsPath = path.join(ROOT_DIR, 'src', 'services', 'windowsScannerUtils.ts');
    const winpePath = path.join(ROOT_DIR, 'src', 'services', 'winpeOfflineScanner.ts');

    assert.ok(fs.existsSync(utilsPath));
    assert.ok(fs.existsSync(winpePath));
    const scannerLines = fs.readFileSync(scannerPath, 'utf8').split(/\r?\n/).length;
    assert.ok(scannerLines < 6500, `Expected windowsAutoScanner.ts < 6500 lines, got ${scannerLines}`);
    const scannerSrc = fs.readFileSync(scannerPath, 'utf8');
    assert.ok(scannerSrc.includes("from './windowsScannerUtils'"));
    assert.ok(scannerSrc.includes("from './winpeOfflineScanner'"));
  });

  it('TS-84-4: generates customer-friendly before/after repair summary and handover remark presets', () => {
    const summary = buildCustomerRepairSummary(
      {
        id: 'after',
        timestamp: '2026-12-31T10:00:00.000Z',
        depth: 'quick',
        selectedDomains: ['integrity_disk'],
        overallHealthScore: 94,
        totalChecks: 10,
        healthyCount: 10,
        domains: [],
        issues: [],
        durationMs: 1000
      } as any,
      {
        baselineId: 'before',
        baselineTimestamp: '2026-12-31T09:00:00.000Z',
        baselineScore: 68,
        scoreDelta: 26,
        issueDelta: -2,
        hasDetailedBaseline: true,
        resolvedIssues: [
          {
            id: 'i1',
            domain: 'integrity_disk',
            severity: 'critical',
            titleKo: '시스템 파일 손상',
            titleEn: 'Corrupted system files',
            recommendedFixKey: 'sfc'
          }
        ],
        newIssueIds: [],
        recurringIssueIds: []
      },
      true
    );

    assert.ok(summary.headline.includes('26점 개선'));
    assert.ok(summary.scoreLine.includes('68점 → 94점'));
    assert.ok(summary.plainText.includes('고객 안내'));
    assert.ok(BUILTIN_CUSTOMER_REMARK_PRESETS.length >= 4);

    const viewSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'), 'utf8');
    assert.ok(viewSrc.includes('customer-repair-summary-card'));
    assert.ok(viewSrc.includes('copy-customer-repair-summary-btn'));

    const deliverySrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    assert.ok(deliverySrc.includes('delivery-customer-remark-presets'));
  });
});

describe('TS-85: v0.68.1 audit fixes (sleep-guard race, Tauri native blocker, filtered copy counts, remainingCountOverride, safeStorage, linked count parity)', () => {
  it('TS-85-1: guards sleep blocker against stale enable races and adds native Windows SetThreadExecutionState command in Tauri', () => {
    const sysApiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    assert.ok(sysApiSrc.includes('__ahbiPowerSaveSeq'));
    assert.ok(sysApiSrc.includes("invoke<boolean>('set_power_save_blocker', { enabled })"));
    assert.ok(sysApiSrc.includes('await sentinel?.release?.();'));

    const hookSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useLongTaskRunner.ts'), 'utf8');
    assert.ok(hookSrc.includes('} else if (active) {'));

    const tauriSrc = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'src', 'lib.rs'), 'utf8');
    assert.ok(tauriSrc.includes('fn set_power_save_blocker(enabled: bool) -> bool'));
    assert.ok(tauriSrc.includes('SetThreadExecutionState'));
    assert.ok(tauriSrc.includes('tauri::RunEvent::Exit'));
  });

  it('TS-85-2: computes filtered copy counts, handles clipboard fallback/error feedback, cleans up timer, and uses safeStorage', () => {
    const modalSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'WizardSyncHistoryModal.tsx'), 'utf8');
    assert.ok(modalSrc.includes('const filteredSuccessCount = filteredHistory.filter'));
    assert.ok(modalSrc.includes('const filteredErrorCount = filteredHistory.length - filteredSuccessCount'));
    assert.ok(modalSrc.includes('copyTimerRef'));
    assert.ok(modalSrc.includes('복사 실패'));
    assert.ok(modalSrc.includes("execCommand('copy')"));

    const pollSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'longTaskProgressService.ts'), 'utf8');
    assert.ok(pollSrc.includes("import { safeStorage } from '@/utils/safeStorage';"));
    assert.equal(pollSrc.includes('localStorage.getItem'), false);
    assert.equal(pollSrc.includes('localStorage.setItem'), false);
  });

  it('TS-85-3: respects remainingCountOverride, aligns linked guide count with catalog, and wires matchWizardIssuesForFixKey into UI', () => {
    const summary = buildCustomerRepairSummary(
      {
        id: 'after-ignored',
        timestamp: '2026-12-31T10:00:00.000Z',
        depth: 'quick',
        selectedDomains: ['integrity_disk'],
        overallHealthScore: 98,
        totalChecks: 10,
        healthyCount: 10,
        domains: [],
        issues: [{ id: 'ignored-1', domain: 'integrity_disk', severity: 'info', titleKo: '무시', titleEn: 'Ignored', recommendedFixKey: 'flushDNS' }],
        durationMs: 500
      } as any,
      {
        baselineId: 'before',
        baselineTimestamp: '2026-12-31T09:00:00.000Z',
        baselineScore: 80,
        scoreDelta: 18,
        issueDelta: -1,
        hasDetailedBaseline: true,
        resolvedIssues: [],
        newIssueIds: [],
        recurringIssueIds: []
      },
      true,
      { remainingCountOverride: 0 }
    );
    assert.equal(summary.remainingCount, 0);
    assert.ok(summary.scoreLine.includes('남은 항목 0건'));

    const viewSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'), 'utf8');
    assert.ok(viewSrc.includes('remainingCountOverride: displayedIssueCount'));
    assert.ok(viewSrc.includes('복사 실패'));

    const panelSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'FixCatalogPanel.tsx'), 'utf8');
    assert.ok(panelSrc.includes('linkedVisibleEntries.length'));
    assert.ok(panelSrc.includes('matchWizardIssuesForFixKey(wizardIssues, fixKey, 2)'));
    assert.ok(panelSrc.includes('catalog-matched-kb-guides'));
  });
});

describe('TS-86: v0.68.2 audit fixes (Tauri exit taskkill, afterprint iframe teardown, DeliveryReportTab reuse, preview print notice, modal/filter resets)', () => {
  it('TS-86-1: terminates active long-running PowerShell PIDs on Tauri exit before releasing power-save blocker', () => {
    const libRs = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'src', 'lib.rs'), 'utf8');
    const exitIdx = libRs.indexOf('tauri::RunEvent::Exit');
    assert.ok(exitIdx > 0, 'Expected RunEvent::Exit handler');
    const exitBlock = libRs.slice(exitIdx, exitIdx + 600);
    assert.ok(exitBlock.includes('active_long_ps_pids()'));
    assert.ok(exitBlock.includes('map.drain()'));
    assert.ok(exitBlock.includes('taskkill'));
    assert.ok(exitBlock.includes('CREATE_NO_WINDOW'));
    assert.ok(exitBlock.includes('set_power_save_blocker(false)'));
    assert.ok(exitBlock.indexOf('taskkill') < exitBlock.indexOf('set_power_save_blocker(false)'));
  });

  it('TS-86-2: cleans up hidden print iframe on afterprint with fallback timer, reuses helper in DeliveryReportTab, and reports preview print errors', () => {
    const printSvc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'printTemplateService.ts'), 'utf8');
    assert.ok(printSvc.includes("win.addEventListener('afterprint', removeIframe, { once: true })"));
    assert.ok(printSvc.includes('scheduleFallbackCleanup(60000)'));
    assert.equal(printSvc.includes('}, 1500);'), false);

    const deliverySrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'DeliveryReportTab.tsx'), 'utf8');
    const certFnIdx = deliverySrc.indexOf('const handlePrintCertificate = () => {');
    assert.ok(certFnIdx > 0);
    const certFnBody = deliverySrc.slice(certFnIdx, certFnIdx + 700);
    assert.ok(certFnBody.includes('printHtmlViaHiddenIframe(html)'));
    assert.equal(certFnBody.includes('iframe.remove(), 1200'), false);

    const inboxSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ServerInboxTab.tsx'), 'utf8');
    assert.ok(inboxSrc.includes('const started = printHtmlViaHiddenIframe(previewDoc.html);'));
    assert.ok(inboxSrc.includes('인쇄 창을 열지 못했습니다.'));
  });

  it('TS-86-3: resets WizardSyncHistoryModal copy state on close and resets showAllWizardResults on filter change', () => {
    const modalSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'WizardSyncHistoryModal.tsx'), 'utf8');
    assert.ok(modalSrc.includes('if (!isOpen) {'));
    assert.ok(modalSrc.includes("setCopyState('idle');"));

    const panelSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'FixCatalogPanel.tsx'), 'utf8');
    assert.ok(panelSrc.includes('onResetShowAllWizardResults?: () => void;'));
    assert.ok(panelSrc.includes('prevFilterResetKeyRef.current !== filterResetKey'));
    assert.ok(panelSrc.includes('onlyLinkedFixes'));

    const extraSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    assert.ok(extraSrc.includes('onResetShowAllWizardResults={() => setShowAllWizardResults(false)}'));
  });
});

describe('TS-87: v0.69.0 post-reboot recurring issue handling (disable stale reboot cache, recurrence tracking, loop prevention, untried alternatives)', () => {
  it('TS-87-1: does NOT mask reboot-required issues via reboot_pending_cached after reboot completed or recurrence recorded', () => {
    const capturedAt = '2026-12-31T10:00:00.000Z';
    const resumedAt = '2026-12-31T10:05:00.000Z';
    const nowMs = Date.parse('2026-12-31T10:10:00.000Z');
    const rebootRegIssue = {
      id: 'perf_fast_startup_conflict',
      domain: 'perf_power' as const,
      severity: 'warning' as const,
      titleKo: '빠른 시작 충돌',
      titleEn: 'Fast startup conflict',
      evidenceKo: 'HiberbootEnabled=1',
      evidenceEn: 'HiberbootEnabled=1',
      recommendedFixKey: 'disableFastStartup',
      needsReboot: true
    };
    const cacheKey = buildStateCacheKey('perf_fast_startup_conflict', 'C');
    const fp = buildIssueEvidenceFingerprint(rebootRegIssue, 'C');
    const baseState = {
      version: 1 as const,
      lastRebootResumedAt: resumedAt,
      domainCutoffs: {},
      fixCutoffs: {},
      recentFixes: [],
      issueStateCache: {
        [cacheKey]: {
          issueId: 'perf_fast_startup_conflict',
          fixKey: 'disableFastStartup',
          domain: 'perf_power' as const,
          targetKind: 'registry' as const,
          evidenceFingerprint: fp,
          capturedAt,
          targetDrive: 'C',
          artifacts: [
            {
              kind: 'registry' as const,
              target: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power|HiberbootEnabled',
              exists: true,
              valueHash: 'hiber001'
            }
          ],
          ttlHours: 24,
          needsReboot: true
        }
      },
      postRebootRecurrences: {}
    };
    const result = reconcileDomainResultWithBaselineCache(
      {
        domain: 'perf_power' as const,
        totalChecks: 1,
        healthyCount: 0,
        healthPercent: 50,
        checks: [
          {
            id: 'chk_fast_startup',
            labelKo: '빠른 시작',
            labelEn: 'Fast startup',
            measuredKo: '활성',
            measuredEn: 'Enabled',
            status: 'warning' as const
          }
        ],
        issues: [rebootRegIssue]
      },
      {
        baselineState: baseState,
        targetDrive: 'C',
        nowMs,
        liveArtifactsByIssue: {
          perf_fast_startup_conflict: [
            {
              kind: 'registry',
              target: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power|HiberbootEnabled',
              exists: true,
              valueHash: 'hiber001'
            }
          ]
        }
      }
    );
    assert.equal(result.issues.length, 1);
    assert.equal(result.baselineReconciledCount || 0, 0);
  });

  it('TS-87-2: enriches post-reboot audit with recurrenceCount/triedFixKeys, invalidates cache, clears on resolve, and picks untried alternatives', () => {
    const targets = [
      {
        id: 'int_sfc_corrupt',
        domain: 'integrity_disk' as const,
        titleKo: '시스템 파일 손상',
        titleEn: 'Corrupt system files',
        recommendedFixKey: 'sfc',
        needsReboot: true
      }
    ];
    const verifiedReport = {
      issues: [
        {
          id: 'int_sfc_corrupt',
          domain: 'integrity_disk' as const,
          titleKo: '시스템 파일 손상',
          titleEn: 'Corrupt system files',
          recommendedFixKey: 'sfc'
        }
      ],
      domainSummaries: [
        {
          domain: 'integrity_disk' as const,
          historicalExcludedCount: 0,
          checks: []
        }
      ]
    };
    const audits1 = buildVerificationAudit(targets, [{ fixKey: 'sfc', succeeded: true, needsReboot: true }], verifiedReport, {
      isPostReboot: true
    });
    assert.equal(audits1[0].outcome, 'still_detected');
    assert.equal(audits1[0].persistedAfterReboot, true);
    assert.equal(audits1[0].recurrenceCount, 1);
    assert.deepEqual(audits1[0].triedFixKeys, ['sfc']);
    assert.ok(audits1[0].detailKo.includes('1회차'));

    const cacheKey = buildStateCacheKey('int_sfc_corrupt', 'C');
    const updated1 = applyPostRebootAuditToBaseline(
      {
        version: 1,
        domainCutoffs: {},
        fixCutoffs: {},
        recentFixes: [],
        issueStateCache: {
          [cacheKey]: {
            issueId: 'int_sfc_corrupt',
            fixKey: 'sfc',
            domain: 'integrity_disk',
            targetKind: 'filesystem',
            evidenceFingerprint: 'fp1',
            capturedAt: '2026-12-31T10:00:00.000Z',
            targetDrive: 'C'
          }
        },
        postRebootRecurrences: {}
      },
      audits1,
      'C',
      '2026-12-31T10:05:00.000Z'
    );
    assert.equal(updated1.issueStateCache?.[cacheKey], undefined);
    assert.equal(updated1.postRebootRecurrences?.['int_sfc_corrupt']?.count, 1);

    const audits2 = buildVerificationAudit(
      [{ ...targets[0], recommendedFixKey: 'dism' }],
      [{ fixKey: 'dism', succeeded: true, needsReboot: true }],
      verifiedReport,
      { isPostReboot: true, baselineState: updated1 }
    );
    assert.equal(audits2[0].recurrenceCount, 2);
    assert.deepEqual(audits2[0].triedFixKeys, ['sfc', 'dism']);

    const nextAlt = pickNextUntriedAlternativeFixKey('sfc', ['sfc', 'dism', 'deletePendingXml'], audits2[0].triedFixKeys);
    assert.equal(nextAlt, 'deletePendingXml');

    const cleared = applyPostRebootAuditToBaseline(
      updated1,
      [{ ...audits1[0], outcome: 'resolved' }],
      'C',
      '2026-12-31T10:15:00.000Z'
    );
    assert.equal(cleared.postRebootRecurrences?.['int_sfc_corrupt'], undefined);
  });

  it('TS-87-3: excludes post-reboot recurring issues from auto-selection and wires onApplyAlternative + recurrence UI cleanly', () => {
    const selected = filterAutoSelectableIssuesAfterReboot(
      [
        { id: 'int_sfc_corrupt', domain: 'integrity_disk', recommendedFixKey: 'sfc', safeToBatch: true },
        { id: 'net_dns_stale', domain: 'network_dns', recommendedFixKey: 'flushDNS', safeToBatch: true },
        { id: 'int_sfc_dup', domain: 'integrity_disk', recommendedFixKey: 'sfc', safeToBatch: true }
      ],
      [
        { id: 'int_sfc_corrupt', domain: 'integrity_disk', fixKey: 'sfc', outcome: 'still_detected' }
      ]
    );
    assert.deepEqual(selected, ['net_dns_stale']);

    const diagSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8');
    const diagLines = diagSrc.split(/\r?\n/).length;
    assert.ok(diagLines < 3150, `Expected AutoDiagnosticsPanel.tsx < 3150 lines, got ${diagLines}`);
    assert.ok(diagSrc.includes('filterAutoSelectableIssuesAfterReboot(afterActiveIssues, itemAudits)'));
    assert.ok(diagSrc.includes('recordPostRebootAuditResultAndPersist(itemAudits, effectiveDrive)'));
    assert.ok(diagSrc.includes('resolvedPreviewKeysRef.current.delete(a.fixKey)'));
    assert.ok(diagSrc.includes('onApplyAlternative={(altFixKey) =>'));

    const summarySrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticVerificationSummary.tsx'), 'utf8');
    assert.ok(summarySrc.includes('verify-post-reboot-recurrence-note'));
    assert.ok(summarySrc.includes('verify-item-post-reboot-recurrence-badge'));
    assert.ok(summarySrc.includes('pickNextUntriedAlternativeFixKey'));
    assert.ok(summarySrc.includes('verify-item-alternatives-exhausted'));
  });
});

describe('TS-88: v0.70.0 post-reboot infinite loop guard & automatic switch to advanced diagnostic analysis mode', () => {
  it('TS-88-1: evaluatePostRebootEscalation triggers expert/deep/details/abnormal-only and BSOD lookup for recurring bsod_driver faults', () => {
    const cleanPlan = evaluatePostRebootEscalation([]);
    assert.equal(cleanPlan.shouldEscalateToAdvanced, false);
    assert.equal(cleanPlan.shouldBlockAutoRebootLoop, false);

    const plan = evaluatePostRebootEscalation([
      {
        id: 'bsod_ntoskrnl_crash',
        fixKey: 'sfc',
        titleKo: '커널 BSOD 크래시',
        titleEn: 'Kernel BSOD crash',
        domain: 'bsod_driver',
        outcome: 'still_detected',
        historicalExcludedCount: 0,
        persistedAfterReboot: true,
        recurrenceCount: 2,
        detailKo: '재발',
        detailEn: 'Recurred'
      }
    ]);
    assert.equal(plan.shouldEscalateToAdvanced, true);
    assert.equal(plan.shouldBlockAutoRebootLoop, true);
    assert.equal(plan.recommendedUiMode, 'expert');
    assert.equal(plan.recommendedScanDepth, 'deep');
    assert.equal(plan.recommendedViewTab, 'details');
    assert.equal(plan.auditAbnormalOnly, true);
    assert.equal(plan.openBsodLookup, true);
    assert.equal(plan.maxRecurrenceCount, 2);
    assert.deepEqual(plan.expandDomains, ['bsod_driver']);
    assert.deepEqual(plan.recurringIssueIds, ['bsod_ntoskrnl_crash']);
  });

  it('TS-88-2: partitionBatchIssuesForLoopGuard blocks repeated tried fixKeys while allowing untried alternatives', () => {
    const baseline = {
      version: 1 as const,
      domainCutoffs: {},
      fixCutoffs: {},
      recentFixes: [],
      postRebootRecurrences: {
        int_sfc_corrupt: {
          issueId: 'int_sfc_corrupt',
          fixKey: 'sfc',
          domain: 'integrity_disk' as const,
          count: 1,
          firstOccurredAt: '2026-12-31T10:00:00.000Z',
          lastOccurredAt: '2026-12-31T10:05:00.000Z',
          triedFixKeys: ['sfc']
        }
      }
    };
    const { runnableIssues, blockedLoopIssues } = partitionBatchIssuesForLoopGuard(
      [
        { id: 'int_sfc_corrupt', domain: 'integrity_disk', recommendedFixKey: 'sfc' },
        { id: 'int_sfc_dup', domain: 'integrity_disk', recommendedFixKey: 'sfc' },
        { id: 'int_sfc_corrupt', domain: 'integrity_disk', recommendedFixKey: 'dism' },
        { id: 'net_dns_stale', domain: 'network_dns', recommendedFixKey: 'flushDNS' }
      ],
      baseline
    );
    assert.equal(blockedLoopIssues.length, 2);
    assert.deepEqual(
      runnableIssues.map((i) => i.recommendedFixKey),
      ['dism', 'flushDNS']
    );
  });

  it('TS-88-3: wires loop guard into fresh scans & batch execution, escalates UI to advanced mode, and keeps AutoDiagnosticsPanel < 3150 lines', () => {
    const diagSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8');
    const diagLines = diagSrc.split(/\r?\n/).length;
    assert.ok(diagLines < 3150, `Expected AutoDiagnosticsPanel.tsx < 3150 lines, got ${diagLines}`);
    assert.ok(diagSrc.includes('partitionBatchIssuesForLoopGuard(activeIssues, readRemediationBaseline())'));
    assert.ok(diagSrc.includes('partitionBatchIssuesForLoopGuard(issuesToApply, readRemediationBaseline())'));
    assert.ok(diagSrc.includes('evaluatePostRebootEscalation(itemAudits, updatedBaseline)'));
    assert.ok(diagSrc.includes("setUiMode('expert'); setScanDepth('deep'); setResultsViewTab('details'); setAuditAbnormalOnly(true);"));
    assert.ok(diagSrc.includes('escalatedToAdvanced: escalation.shouldEscalateToAdvanced'));
    assert.ok(diagSrc.includes('onOpenAdvancedAnalysis={'));

    const summarySrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticVerificationSummary.tsx'), 'utf8');
    assert.ok(summarySrc.includes('verify-advanced-mode-badge'));
    assert.ok(summarySrc.includes('verify-open-advanced-btn'));
  });
});

describe('TS-89: v0.71.0 post-reboot recurrence unlock controls, customer/engineer report builders & ExtraTab/AutoDiagnosticsPanel modularization', () => {
  it('TS-89-1: lists recurrences newest-first and unlocks individual or all recurrence entries with cache cleanup', () => {
    const state = {
      version: 1 as const,
      domainCutoffs: {},
      fixCutoffs: {},
      recentFixes: [],
      issueStateCache: {
        'int_sfc_corrupt::C': {
          issueId: 'int_sfc_corrupt',
          fixKey: 'sfc',
          domain: 'integrity_disk' as const,
          targetKind: 'filesystem' as const,
          evidenceFingerprint: 'fp1',
          capturedAt: '2026-12-31T08:00:00.000Z'
        },
        'net_dns_stale::C': {
          issueId: 'net_dns_stale',
          fixKey: 'flushDNS',
          domain: 'network_dns' as const,
          targetKind: 'service' as const,
          evidenceFingerprint: 'fp2',
          capturedAt: '2026-12-31T08:00:00.000Z'
        }
      },
      postRebootRecurrences: {
        int_sfc_corrupt: {
          issueId: 'int_sfc_corrupt',
          fixKey: 'sfc',
          domain: 'integrity_disk' as const,
          titleKo: '시스템 파일 손상',
          titleEn: 'System file corruption',
          count: 1,
          firstOccurredAt: '2026-12-31T09:00:00.000Z',
          lastOccurredAt: '2026-12-31T09:10:00.000Z',
          triedFixKeys: ['sfc']
        },
        net_dns_stale: {
          issueId: 'net_dns_stale',
          fixKey: 'flushDNS',
          domain: 'network_dns' as const,
          titleKo: 'DNS 캐시 오류',
          titleEn: 'DNS cache error',
          count: 2,
          firstOccurredAt: '2026-12-31T08:30:00.000Z',
          lastOccurredAt: '2026-12-31T10:15:00.000Z',
          triedFixKeys: ['flushDNS', 'resetNetwork']
        }
      }
    };

    const ordered = listPostRebootRecurrences(state);
    assert.deepEqual(
      ordered.map((e) => e.issueId),
      ['net_dns_stale', 'int_sfc_corrupt']
    );

    // Individual unlock clears only net_dns_stale and its cache entry
    const afterSingleUnlock = removePostRebootRecurrenceFromBaseline(state, 'net_dns_stale');
    assert.equal(afterSingleUnlock.postRebootRecurrences?.net_dns_stale, undefined);
    assert.ok(afterSingleUnlock.postRebootRecurrences?.int_sfc_corrupt);
    assert.equal(afterSingleUnlock.issueStateCache?.['net_dns_stale::C'], undefined);
    assert.ok(afterSingleUnlock.issueStateCache?.['int_sfc_corrupt::C']);

    // Unlocked issue can be executed again in batch partition, while remaining locked item stays blocked
    const guardCheck = partitionBatchIssuesForLoopGuard(
      [
        { id: 'net_dns_stale', domain: 'network_dns', recommendedFixKey: 'flushDNS' },
        { id: 'int_sfc_corrupt', domain: 'integrity_disk', recommendedFixKey: 'sfc' }
      ],
      afterSingleUnlock
    );
    assert.deepEqual(
      guardCheck.runnableIssues.map((i) => i.id),
      ['net_dns_stale']
    );
    assert.deepEqual(
      guardCheck.blockedLoopIssues.map((i) => i.id),
      ['int_sfc_corrupt']
    );

    // Bulk unlock clears all entries and matching cache keys
    const afterAllUnlock = clearAllPostRebootRecurrencesFromBaseline(state);
    assert.deepEqual(afterAllUnlock.postRebootRecurrences, {});
    assert.deepEqual(afterAllUnlock.issueStateCache, {});
  });

  it('TS-89-2: buildPostRebootRecurrenceReportText generates customer guidance and engineer technical reports', () => {
    const emptyCustomer = buildPostRebootRecurrenceReportText({
      mode: 'customer',
      isKo: true,
      recurrences: []
    });
    assert.ok(emptyCustomer.includes('차단된 항목이 없습니다'));

    const recurrences = [
      {
        issueId: 'int_sfc_corrupt',
        fixKey: 'sfc',
        domain: 'integrity_disk' as const,
        titleKo: 'Windows 시스템 파일 손상',
        titleEn: 'Windows system file corruption',
        count: 2,
        firstOccurredAt: '2026-12-31T09:00:00.000Z',
        lastOccurredAt: '2026-12-31T10:00:00.000Z',
        triedFixKeys: ['sfc']
      }
    ];

    const customerKo = buildPostRebootRecurrenceReportText({
      mode: 'customer',
      isKo: true,
      recurrences,
      osSummary: 'Windows 11 Pro · Build 26100',
      targetDrive: 'C',
      generatedAt: '2026-12-31 19:00'
    });
    assert.ok(customerKo.includes('고객용 요약'));
    assert.ok(customerKo.includes('Windows 시스템 파일 손상'));
    assert.ok(customerKo.includes('재부팅 후 2회 재감지'));
    assert.ok(customerKo.includes('시도한 복구 조치'));
    assert.ok(customerKo.includes('권장 안내'));

    const engineerEn = buildPostRebootRecurrenceReportText({
      mode: 'engineer',
      isKo: false,
      recurrences,
      audits: [
        {
          id: 'int_sfc_corrupt',
          fixKey: 'sfc',
          titleKo: 'Windows 시스템 파일 손상',
          titleEn: 'Windows system file corruption',
          domain: 'integrity_disk',
          outcome: 'still_detected',
          detailKo: '손상 잔존',
          detailEn: 'Corruption persisted after reboot',
          persistedAfterReboot: true,
          recurrenceCount: 2,
          triedFixKeys: ['sfc']
        }
      ],
      targetDrive: 'C',
      generatedAt: '2026-12-31 19:00'
    });
    assert.ok(engineerEn.includes('Engineer'));
    assert.ok(engineerEn.includes('issueId=int_sfc_corrupt'));
    assert.ok(engineerEn.includes('[sfc]'));
    assert.ok(engineerEn.includes('Corruption persisted after reboot'));
  });

  it('TS-89-3: shrinks ExtraTab & AutoDiagnosticsPanel via clean module extraction and wires PostRebootRecurrencePanel + copy/unlock controls', () => {
    const extraSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    const extraLines = extraSrc.split(/\r?\n/).length;
    assert.ok(extraLines < 900, `Expected ExtraTab.tsx < 900 lines after extraction, got ${extraLines}`);
    assert.ok(extraSrc.includes('ExtraFeatureTabsBar'));
    assert.ok(extraSrc.includes('PostRebootResumeBanner'));

    const diagSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8');
    const diagLines = diagSrc.split(/\r?\n/).length;
    assert.ok(diagLines < 2950, `Expected AutoDiagnosticsPanel.tsx < 2950 lines after extraction, got ${diagLines}`);
    assert.ok(diagSrc.includes('useOfflineHiveOperations'));
    assert.ok(diagSrc.includes('useDiagnosticReportActions'));
    assert.ok(diagSrc.includes('PostRebootRecurrencePanel'));
    assert.ok(diagSrc.includes('onUnlockRecurrence={'));

    const panelSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'PostRebootRecurrencePanel.tsx'), 'utf8');
    assert.ok(panelSrc.includes('post-reboot-recurrence-panel'));
    assert.ok(panelSrc.includes('recurrence-unlock-btn-'));
    assert.ok(panelSrc.includes('recurrence-unlock-all-btn'));
    assert.ok(panelSrc.includes('recurrence-copy-customer-btn'));
    assert.ok(panelSrc.includes('recurrence-copy-engineer-btn'));
    assert.ok(panelSrc.includes("execCommand('copy')"));
    assert.ok(!/window\.(confirm|alert|open)/.test(panelSrc));
    assert.ok(!panelSrc.includes('border-l-4'));

    const summarySrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticVerificationSummary.tsx'), 'utf8');
    assert.ok(summarySrc.includes('verify-copy-customer-btn'));
    assert.ok(summarySrc.includes('verify-copy-engineer-btn'));
    assert.ok(summarySrc.includes('verify-item-unlock-btn-'));

    const reportHookSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useDiagnosticReportActions.ts'), 'utf8');
    assert.ok(reportHookSrc.includes('printHtmlViaHiddenIframe'));
  });
});

describe('TS-90: v0.71.1 patch fixes for hive drive feedback reset, live unlock transition, and alternative fix tracking', () => {
  it('TS-90-1: appendTriedFixKeyToRecurrence records alternative fixKeys idempotently and advances next untried suggestion', () => {
    const initial = {
      version: 1 as const,
      lastRemediationAt: '2026-12-31T09:00:00.000Z',
      domainCutoffs: {},
      fixCutoffs: {},
      recentFixes: [],
      postRebootRecurrences: {
        int_sfc_corrupt: {
          issueId: 'int_sfc_corrupt',
          fixKey: 'sfc',
          domain: 'integrity_disk' as const,
          titleKo: 'Windows 시스템 파일 손상',
          titleEn: 'Windows system file corruption',
          count: 2,
          firstOccurredAt: '2026-12-31T09:00:00.000Z',
          lastOccurredAt: '2026-12-31T10:00:00.000Z',
          triedFixKeys: ['sfc']
        }
      }
    };

    // Unknown issueId or duplicate fixKey returns identical reference
    assert.equal(appendTriedFixKeyToRecurrence(initial, 'nonexistent', 'dism'), initial);
    assert.equal(appendTriedFixKeyToRecurrence(initial, 'int_sfc_corrupt', 'sfc'), initial);

    // Appending dism preserves metadata and unlocks next alternative
    const afterDism = appendTriedFixKeyToRecurrence(initial, 'int_sfc_corrupt', 'dism');
    assert.notEqual(afterDism, initial);
    assert.equal(afterDism.postRebootRecurrences?.int_sfc_corrupt?.count, 2);
    assert.deepEqual(afterDism.postRebootRecurrences?.int_sfc_corrupt?.triedFixKeys, ['sfc', 'dism']);
    assert.equal(
      pickNextUntriedAlternativeFixKey(
        'dism',
        ['sfc', 'dism', 'deletePendingXml'],
        afterDism.postRebootRecurrences?.int_sfc_corrupt?.triedFixKeys
      ),
      'deletePendingXml'
    );

    const afterAll = appendTriedFixKeyToRecurrence(afterDism, 'int_sfc_corrupt', 'deletePendingXml');
    assert.equal(
      pickNextUntriedAlternativeFixKey(
        'dism',
        ['sfc', 'dism', 'deletePendingXml'],
        afterAll.postRebootRecurrences?.int_sfc_corrupt?.triedFixKeys
      ),
      null
    );
  });

  it('TS-90-2: wires clearHiveBackupFeedback on drive change, live unlock badge transition, and alternative execution with issueId preservation', () => {
    const hiveHookSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useOfflineHiveOperations.ts'), 'utf8');
    assert.ok(hiveHookSrc.includes('clearHiveBackupFeedback'));

    const diagSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8');
    const diagLines = diagSrc.split(/\r?\n/).length;
    assert.ok(diagLines < 2950, `Expected AutoDiagnosticsPanel.tsx < 2950 lines, got ${diagLines}`);
    assert.ok(diagSrc.includes('clearHiveBackupFeedback();'));
    assert.ok(diagSrc.includes('handleApplyAlternativeForRecurrence'));
    assert.ok(diagSrc.includes('recordAlternativeAttemptOnRecurrenceAndPersist(issueId, altFixKey)'));
    assert.ok(diagSrc.includes('onApplyAlternativeForAudit={(altFixKey, issueId) =>'));
    assert.ok(diagSrc.includes('beforeIssues: [beforeItem]'));

    const panelSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'PostRebootRecurrencePanel.tsx'), 'utf8');
    assert.ok(panelSrc.includes('onApplyAlternative(altStep.fixKey, entry.issueId)'));

    const summarySrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticVerificationSummary.tsx'), 'utf8');
    assert.ok(summarySrc.includes('verify-item-unlocked-badge-'));
    assert.ok(summarySrc.includes('isStillLockedInBaseline'));
    assert.ok(summarySrc.includes('liveTriedKeys'));
    assert.ok(summarySrc.includes('onApplyAlternativeForAudit'));
  });
});

describe('TS-91: v0.72.0 scan speed/accuracy, fix catalog intelligence, and long-task/offline error guidance', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-91-1: orders heavy domains first, computes worker concurrency, bounds domain timeouts, deduplicates issues, and guards uncorroborated false positives', () => {
    const ordered = orderScanDomainsForThroughput([
      'peripherals_audio',
      'network_dns',
      'integrity_disk',
      'bsod_driver'
    ]);
    assert.deepEqual(ordered, ['integrity_disk', 'bsod_driver', 'network_dns', 'peripherals_audio']);

    assert.equal(computeScanWorkerConcurrency(true, 8, false), 3);
    assert.equal(computeScanWorkerConcurrency(true, 8, true), 2);
    assert.equal(computeScanWorkerConcurrency(false, 8, false), 4);
    assert.equal(computeScanWorkerConcurrency(true, 1, false), 1);

    assert.equal(DOMAIN_SCAN_TIMEOUT_MS.quick, 45_000);
    assert.equal(DOMAIN_SCAN_TIMEOUT_MS.deep, 120_000);

    const netTimeout = createDomainTimeoutResult('network_dns', 45_000);
    assert.equal(netTimeout.issues[0]?.id, 'domain_timeout_network_dns');
    assert.equal(netTimeout.issues[0]?.recommendedFixKey, 'flushDNS');
    assert.equal(netTimeout.checks[0]?.id, 'chk_domain_timeout_network_dns');

    const baseIssue: ScanIssue = {
      id: 'svc_wu_stopped',
      domain: 'update_store',
      severity: 'warning',
      titleKo: 'Windows Update 중단',
      titleEn: 'Windows Update stopped',
      evidenceKo: 'wuauserv stopped',
      evidenceEn: 'wuauserv stopped',
      impactKo: '업데이트 불가',
      impactEn: 'Cannot update',
      recommendedFixKey: 'fixWindowsUpdate',
      needsReboot: false,
      safeToBatch: true
    };
    const deduped = deduplicateScanIssues([
      baseIssue,
      { ...baseIssue, severity: 'critical' },
      { ...baseIssue, id: 'net_dns_fail', domain: 'network_dns', severity: 'info' }
    ]);
    assert.equal(deduped.length, 2);
    assert.equal(deduped[0]?.id, 'svc_wu_stopped');
    assert.equal(deduped[0]?.severity, 'critical');

    const spaciousTelemetry = {
      osCaption: 'Windows 11 Pro',
      osBuild: '22631',
      uptimeHours: 3,
      ramTotalGb: 16,
      ramUsedPercent: 45,
      cFreeGb: 140,
      cTotalGb: 500,
      cFreePercent: 28,
      thirdPartyAvNames: ['AhnLab V3 Lite']
    };
    const noisyIssues: ScanIssue[] = [
      { ...baseIssue, id: 'drv_ntbtlog_not_loaded', domain: 'bsod_driver', severity: 'warning' },
      { ...baseIssue, id: 'net_netsetup_log_errors', domain: 'network_dns', severity: 'warning' },
      { ...baseIssue, id: 'sec_defender_stale', domain: 'security_shell', severity: 'warning', evidenceEn: 'Signature age 14d' },
      { ...baseIssue, id: 'perf_dx_bloat', domain: 'perf_power', severity: 'info' }
    ];

    // Preview mode must stay unmodified
    const previewRes = applyCrossDomainFalsePositiveGuards(noisyIssues, spaciousTelemetry, { isLive: false });
    assert.equal(previewRes.issues.length, 4);
    assert.equal(previewRes.suppressedNotes.length, 0);

    // Live mode suppresses uncorroborated noise with corroboration_guard notes
    const liveRes = applyCrossDomainFalsePositiveGuards(noisyIssues, spaciousTelemetry, { isLive: true });
    assert.equal(liveRes.issues.length, 0);
    assert.equal(liveRes.suppressedNotes.length, 4);
    assert.ok(liveRes.suppressedNotes.every((n) => n.category === 'corroboration_guard'));

    // Corroborated fault or RealTime=false preserves real issues
    const corroboratedRes = applyCrossDomainFalsePositiveGuards(
      [
        { ...baseIssue, id: 'drv_ntbtlog_not_loaded', domain: 'bsod_driver', severity: 'warning' },
        { ...baseIssue, id: 'bsod_code_0x00000116', domain: 'bsod_driver', severity: 'critical' },
        { ...baseIssue, id: 'sec_defender_stale', domain: 'security_shell', severity: 'warning', evidenceEn: 'RealTime=false' }
      ],
      spaciousTelemetry,
      { isLive: true }
    );
    assert.deepEqual(
      corroboratedRes.issues.map((i) => i.id),
      ['drv_ntbtlog_not_loaded', 'bsod_code_0x00000116', 'sec_defender_stale']
    );

    // Extended critical issue protections keep HOME_OFFICE_EXCLUSION_CATALOG untouched at 50 entries
    assert.equal(HOME_OFFICE_EXCLUSION_CATALOG.length, 50);
    for (const criticalId of [
      'bsod_whea_hw',
      'drv_codeintegrity_blocks',
      'int_efi_low_space',
      'int_winre_disabled',
      'sec_smb1_enabled',
      'sec_taskmgr_locked',
      'sec_driver_testsig'
    ]) {
      assert.equal(isProtectedCriticalIssueId(criticalId), true, `Expected ${criticalId} to stay protected`);
    }
  });

  it('TS-91-2: ranks multi-token catalog queries, enforces safety presets, recommends contextual fixes, and wires FixCatalogPanel/ExtraTab', () => {
    assert.equal(CATALOG_SAFETY_PRESETS.length, 5);
    const allEntries = Object.entries(HELP_DATA);
    const counts = getCatalogPresetCounts(allEntries);
    assert.equal(counts.all, allEntries.length);
    assert.ok(counts.safe_low > 0 && counts.safe_low < counts.all);
    assert.ok(counts.non_reboot > 0 && counts.non_reboot <= counts.all);
    assert.ok(counts.offline_winpe >= 27);
    assert.ok(counts.safemode > 0);

    assert.equal(matchesCatalogSafetyPreset('flushDNS', HELP_DATA.flushDNS, 'non_reboot'), true);
    assert.equal(matchesCatalogSafetyPreset('dism', HELP_DATA.dism, 'offline_winpe'), true);

    assert.ok(
      scoreCatalogEntryMatch('flushDNS', HELP_DATA.flushDNS, 'flushDNS') >
        scoreCatalogEntryMatch('flushDNS', HELP_DATA.flushDNS, 'dns')
    );

    const dnsRanked = filterAndRankCatalogEntries(allEntries, {
      query: 'dns flush',
      selectedCategory: 'ALL',
      preset: 'safe_low'
    });
    assert.ok(dnsRanked.length >= 1);
    assert.equal(dnsRanked[0]?.[0], 'flushDNS');

    const wuSynonym = filterAndRankCatalogEntries(allEntries, {
      query: '0x80070002',
      selectedCategory: 'ALL',
      preset: 'all'
    });
    assert.ok(wuSynonym.some(([k]) => k === 'fixWindowsUpdate' || k === 'updateReset'));

    assert.deepEqual(
      filterAndRankCatalogEntries(allEntries, {
        query: 'nonexistent_xyz_token_999',
        selectedCategory: 'ALL',
        preset: 'all'
      }),
      []
    );

    // Offline WinPE recommendations must only contain offline-supported tools
    const offlineRecs = getRecommendedCatalogFixes({
      currentHelpData: HELP_DATA,
      isOfflineTarget: true,
      isWinPE: true,
      maxItems: 4
    });
    assert.ok(offlineRecs.length >= 3);
    assert.ok(offlineRecs.every((r) => r.offlineSupported));
    assert.ok(offlineRecs.some((r) => r.fixKey === 'dism'));

    // Scan issue recommendation prioritizes detected fixes
    const mockReport = {
      id: 'rep-rec-1',
      timestamp: '2026-12-31T10:00:00.000Z',
      scanDepth: 'quick' as const,
      isLiveRuntime: false,
      selectedDomains: ['network_dns' as const],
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
      overallHealthScore: 80,
      totalChecks: 5,
      totalHealthy: 4,
      issues: [
        {
          id: 'net_dns_fail',
          domain: 'network_dns' as const,
          severity: 'critical' as const,
          titleKo: 'DNS 응답 실패',
          titleEn: 'DNS resolution failed',
          evidenceKo: 'fail',
          evidenceEn: 'fail',
          impactKo: '인터넷 지연',
          impactEn: 'Internet stall',
          recommendedFixKey: 'flushDNS',
          needsReboot: false,
          safeToBatch: true
        }
      ],
      bsodEvents: [],
      diagnosticEvents: [],
      rootCauseClusters: [],
      domainSummaries: [],
      durationMs: 100
    };
    const scanRecs = getRecommendedCatalogFixes({
      currentHelpData: HELP_DATA,
      latestScanReport: mockReport,
      isOfflineTarget: false,
      maxItems: 4
    });
    assert.equal(scanRecs[0]?.fixKey, 'flushDNS');
    assert.equal(scanRecs[0]?.source, 'scan');

    const failedAltRecs = getRecommendedCatalogFixes({
      currentHelpData: HELP_DATA,
      failedFixKeys: ['dism'],
      isOfflineTarget: true,
      maxItems: 4
    });
    assert.equal(failedAltRecs[0]?.source, 'failed_alt');
    assert.ok(failedAltRecs[0]?.offlineSupported);

    const catalogPanelSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'FixCatalogPanel.tsx'), 'utf8');
    assert.ok(catalogPanelSrc.includes('data-testid="catalog-safe-preset-bar"'));
    assert.ok(catalogPanelSrc.includes('catalog-preset-${preset.id}'));
    assert.ok(catalogPanelSrc.includes('data-testid="catalog-recommended-strip"'));
    assert.ok(catalogPanelSrc.includes('catalog-rec-card-${rec.fixKey}'));

    const extraTabSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    const extraTabLines = extraTabSrc.split(/\r?\n/).length;
    assert.ok(extraTabLines < 900, `Expected ExtraTab.tsx < 900 lines, got ${extraTabLines}`);
    assert.ok(extraTabSrc.includes('filterAndRankCatalogEntries'));
    assert.ok(extraTabSrc.includes('getCatalogPresetCounts'));
  });

  it('TS-91-3: classifies long-task/offline failures safely without recommending online-only fixes offline and wires UI recovery controls', () => {
    const cancelled = analyzeLongTaskFailure({
      fixKey: 'dism',
      phase: 'cancelled',
      isOfflineTarget: true,
      targetDrive: 'D:'
    });
    assert.equal(cancelled.category, 'cancelled_midway');
    assert.equal(cancelled.retryRecommended, true);
    assert.equal(cancelled.cbsLogPathHint, 'D:\\Windows\\Logs\\CBS\\CBS.log');

    // Offline 0x800f081f must NOT recommend online-only clearWUDataStore
    const offlineMissingSrc = analyzeLongTaskFailure({
      fixKey: 'dism',
      phase: 'error',
      errorMessage: 'Error: 0x800f081f The source files could not be found.',
      isOfflineTarget: true,
      targetDrive: 'D'
    });
    assert.equal(offlineMissingSrc.category, 'offline_source_missing');
    assert.notEqual(offlineMissingSrc.suggestedFixKey, 'clearWUDataStore');
    assert.equal(offlineMissingSrc.suggestedFixKey, 'sfc');

    // Online 0x800f081f recommends clearWUDataStore
    const onlineMissingSrc = analyzeLongTaskFailure({
      fixKey: 'dism',
      phase: 'error',
      errorMessage: 'Error: 0x800f081f',
      isOfflineTarget: false
    });
    assert.equal(onlineMissingSrc.category, 'offline_source_missing');
    assert.equal(onlineMissingSrc.suggestedFixKey, 'clearWUDataStore');

    const targetMissing = analyzeLongTaskFailure({
      fixKey: 'sfc',
      phase: 'error',
      errorMessage: 'Offline Windows folder not found on E:.',
      isOfflineTarget: true,
      targetDrive: 'e:'
    });
    assert.equal(targetMissing.category, 'offline_target_missing');
    assert.ok(targetMissing.headlineEn.includes('E:'));

    const sfcNeedsDism = analyzeLongTaskFailure({
      fixKey: 'sfc',
      phase: 'error',
      logs: ['Windows Resource Protection found corrupt files but was unable to fix some of them.'],
      exitCode: 1
    });
    assert.equal(sfcNeedsDism.category, 'sfc_unrepaired_run_dism');
    assert.equal(sfcNeedsDism.suggestedFixKey, 'dism');

    const pendingLock = analyzeLongTaskFailure({
      fixKey: 'dism',
      phase: 'error',
      errorMessage: 'Error 0x800f0922 pending.xml active'
    });
    assert.equal(pendingLock.category, 'pending_reboot_lock');
    assert.equal(pendingLock.suggestedFixKey, 'deletePendingXml');

    const timedOut = analyzeLongTaskFailure({
      fixKey: 'masterRepair',
      phase: 'error',
      elapsedMs: 14_400_000,
      timeoutMs: 14_400_000
    });
    assert.equal(timedOut.category, 'timeout');

    // diagnoseFixFailure recommends only offline-supported alternatives in offline mode
    const diagOffline = diagnoseFixFailure({
      fixKey: 'updateReset',
      outcome: 'failed',
      error: 'Offline target unsupported',
      isOfflineTarget: true,
      targetDrive: 'D'
    });
    assert.equal(diagOffline.verdict, 'environment_blocked');
    assert.equal(diagOffline.alternativeRecommended, true);
    assert.ok(diagOffline.recommendedNextFixKey);
    assert.equal(isFixSupportedOffline(diagOffline.recommendedNextFixKey!), true);

    const cardSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'LongTaskProgressCard.tsx'), 'utf8');
    assert.ok(cardSrc.includes('data-testid="long-task-silence-badge"'));
    assert.ok(cardSrc.includes('data-testid="long-task-recovery-guide"'));
    assert.ok(cardSrc.includes('data-testid="long-task-suggested-fix-btn"'));
    assert.ok(cardSrc.includes('data-testid="long-task-retry-btn"'));
    assert.ok(cardSrc.includes('data-testid="long-task-copy-log-btn"'));

    const runnerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useLongTaskRunner.ts'), 'utf8');
    assert.ok(runnerSrc.includes('lastOutputAt'));
    assert.ok(runnerSrc.includes('isOfflineTarget'));
  });
});

describe('TS-92: v0.72.1 audit bug fixes (domainSummaries FP sync, post-timeout catch, catalog & long-task UI guards)', () => {
  beforeEach(() => {
    resetTestEnvironment();
  });

  it('TS-92-1: syncs suppressed false positives back into domainSummaries checks/issues/healthPercent and overallHealthScore', () => {
    const telemetry = {
      osCaption: 'Windows 11 Pro',
      osBuild: '22631',
      uptimeHours: 4,
      ramTotalGb: 16,
      ramUsedPercent: 40,
      cFreeGb: 120,
      cTotalGb: 500,
      cFreePercent: 24
    };
    const domainSummary = {
      domain: 'bsod_driver' as const,
      totalChecks: 2,
      healthyCount: 1,
      healthPercent: 88,
      checks: [
        {
          id: 'chk_kernel_dumps',
          labelKo: '커널 덤프',
          labelEn: 'Kernel dumps',
          measuredKo: '정상',
          measuredEn: 'OK',
          status: 'passed' as const
        },
        {
          id: 'chk_ntbtlog_boot_drivers',
          labelKo: 'ntbtlog.txt',
          labelEn: 'ntbtlog.txt',
          measuredKo: '미로드 1건',
          measuredEn: '1 unloaded',
          status: 'warning' as const
        }
      ],
      issues: [
        {
          id: 'drv_ntbtlog_not_loaded',
          domain: 'bsod_driver' as const,
          severity: 'warning' as const,
          titleKo: 'ntbtlog 미로드',
          titleEn: 'ntbtlog unloaded',
          evidenceKo: 'BOOTLOG_NOT_LOADED',
          evidenceEn: 'BOOTLOG_NOT_LOADED',
          impactKo: '없음',
          impactEn: 'None',
          recommendedFixKey: 'sfc',
          needsReboot: true,
          safeToBatch: false
        }
      ],
      durationMs: 120
    };

    const report = buildFullScanReport(
      ['bsod_driver'],
      [domainSummary],
      telemetry,
      'deep',
      true,
      120
    );

    assert.equal(report.issues.length, 0);
    assert.equal(report.domainSummaries[0]?.issues.length, 0);
    assert.equal(report.domainSummaries[0]?.healthyCount, 2);
    assert.equal(report.domainSummaries[0]?.healthPercent, 100);
    assert.equal(report.overallHealthScore, 100);
    assert.equal(
      report.domainSummaries[0]?.checks.find((c) => c.id === 'chk_ntbtlog_boot_drivers')?.status,
      'passed'
    );
  });

  it('TS-92-2: wires timeout promise safety catch, synced rescan issue selection, memoized catalog counts, and busy/empty UI guards', () => {
    const scannerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'), 'utf8');
    assert.ok(scannerSrc.includes('void scanPromise.catch(() => undefined);'));

    const diagSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8');
    assert.ok(diagSrc.includes('syncedUpdatedDom.issues'));

    const extraSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'tabs', 'ExtraTab.tsx'), 'utf8');
    const extraLines = extraSrc.split(/\r?\n/).length;
    assert.ok(extraLines < 900, `Expected ExtraTab.tsx < 900 lines, got ${extraLines}`);
    assert.ok(extraSrc.includes('isBusy={Boolean(isExecuting || activeActionKey)}'));

    const catalogSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'FixCatalogPanel.tsx'), 'utf8');
    assert.ok(catalogSrc.includes("fixStatusMap[rec.fixKey]?.status === 'success'"));
    assert.ok(catalogSrc.includes('searchQuery.trim()'));

    const cardSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'extra', 'LongTaskProgressCard.tsx'), 'utf8');
    assert.ok(cardSrc.includes('disabled={isBusy}'));
  });
});

describe('TS-93: v0.72.2 runtime audit fixes (external popup isolation, targetDrive ETA, executionEngine hydration, clipboard fallback, CMD findstr boundaries)', () => {
  it('TS-93-1: restricts Electron setWindowOpenHandler preload injection to local app windows and delegates external URLs', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainSrc.includes('win.webContents.setWindowOpenHandler'));
    assert.ok(mainSrc.includes('if (isLocalFile || isLocalDevServer)'));
    assert.ok(mainSrc.includes("parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'mailto:'"));
    assert.ok(mainSrc.includes('shell.openExternal(parsedUrl.toString())'));
    assert.ok(mainSrc.includes("return { action: 'deny' };"));
  });

  it('TS-93-2: passes targetDrive to getRuntimeScanContext, hydrates executionEngine, forwards recurringCount, and uses shared clipboard fallback', () => {
    const scopeSrc = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticScopeConfigSection.tsx'),
      'utf8'
    );
    assert.ok(scopeSrc.includes('const targetDrive = useAppStore((state) => state.targetDrive);'));
    assert.ok(scopeSrc.includes('getRuntimeScanContext(targetDrive)'));

    const storeSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'store', 'useAppStore.ts'), 'utf8');
    assert.ok(storeSrc.includes('const getInitialExecutionEngine'));
    assert.ok(storeSrc.includes("safeStorage.getItem('ahbiyout_execution_engine')"));
    assert.ok(storeSrc.includes('executionEngine: getInitialExecutionEngine(),'));

    const diagSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'AutoDiagnosticsPanel.tsx'), 'utf8');
    const diagLines = diagSrc.split(/\r?\n/).length;
    assert.ok(diagLines < 2950, `Expected AutoDiagnosticsPanel.tsx < 2950 lines, got ${diagLines}`);
    assert.ok(diagSrc.includes('recurringCount={recurrenceEntries.length}'));

    const summarySrc = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticResultsSummaryView.tsx'),
      'utf8'
    );
    assert.ok(summarySrc.includes('copyTextWithFallback'));
    assert.ok(summarySrc.includes('recurringCount'));

    for (const rel of [
      'src/components/diagnostics/FixFailureDiagnosisCard.tsx',
      'src/components/AccessibleStatusBanner.tsx',
      'src/components/modals/shell/WizardGuideModal.tsx',
      'src/tabs/DeliveryReportTab.tsx',
      'src/tabs/ServerInboxTab.tsx'
    ]) {
      const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      assert.ok(content.includes('copyTextWithFallback'), `Expected ${rel} to use copyTextWithFallback`);
    }

    const netParts = buildExtendedLogOfflineCmdParts('network_dns', 'D:');
    assert.ok(netParts.some((p) => p.includes('status:.0x00*\\> successfully')));
    const srtParts = buildExtendedLogOfflineCmdParts('integrity_disk', 'D:');
    assert.ok(srtParts.some((p) => p.includes('Error.code.=.0x00*\\>')));
    assert.ok(srtParts.some((p) => p.includes('HRESULT=0x00*\\>')));
  });
});

describe('TS-94: v0.72.3 deep audit fixes (Win10 caption detection, PowerShell param & WinPE SAM unlock, live Defender policy, service name guard, dynamic bootDrive)', () => {
  it('TS-94-1: removes displayVersion 21H/22H Windows 11 rewrite in systemBootstrapper and uses build-number detection only', () => {
    const bootSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemBootstrapper.ts'), 'utf8');
    assert.ok(!bootSrc.includes("data.displayVersion?.includes('21H')"));
    assert.ok(!bootSrc.includes("data.displayVersion?.includes('22H')"));
    assert.ok(bootSrc.includes('$curBuildNum -ge 22000'));
  });

  it('TS-94-2: fixes PowerShell Set-ItemProperty -Type, parenthesized ([int]$unix), and real WinPE offline SAM RID unlock', () => {
    const psSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'powerShellCommands.ts'), 'utf8');
    assert.ok(!/Set-ItemProperty[^\n]*-PropertyType/i.test(psSrc));
    assert.ok(psSrc.includes('-Value ([int]$unix) -Type DWord'));

    const unlockScript = getPowerShellCommandForAction('accounts-offline-modify', {
      samPath: 'D:\\Windows\\System32\\config\\SAM',
      username: 'Administrator',
      action: 'unlock'
    });
    assert.ok(unlockScript);
    assert.ok(!unlockScript.includes(".('(default)')"));
    assert.ok(!unlockScript.includes('$val.Type'));
    assert.ok(unlockScript.includes('reg.exe query'));
    assert.ok(unlockScript.includes('[gc]::Collect();'));
    assert.ok(unlockScript.includes('$LASTEXITCODE -eq 0'));
    assert.ok(unlockScript.includes('throw "Failed to apply account action'));

    const enableSrScript = getPowerShellCommandForAction('repair-enable-system-restore');
    assert.ok(enableSrScript && enableSrScript.includes('-Type DWord'));
    assert.ok(enableSrScript && !enableSrScript.includes('-PropertyType'));
  });

  it('TS-94-3: clears DisableRealtimeMonitoring policy in live fixDefender, tightens sanitizeServiceName, and uses store bootDrive for restore protection', () => {
    const liveDefSpec = buildOfflineHiveRepairSpec('fixDefender', 'C:', false);
    assert.ok(liveDefSpec.cmd.includes('DisableAntiSpyware'));
    assert.ok(liveDefSpec.cmd.includes('Real-Time Protection'));
    assert.ok(liveDefSpec.cmd.includes('DisableRealtimeMonitoring'));

    assert.equal(sanitizeServiceName('wuauserv'), 'wuauserv');
    assert.equal(sanitizeServiceName('My.Svc_1-2'), 'My.Svc_1-2');
    assert.equal(sanitizeServiceName('-ErrorAction'), null);
    assert.equal(sanitizeServiceName('.hidden'), null);

    const hookSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useSystem.ts'), 'utf8');
    assert.ok(hookSrc.includes('useAppStore.getState().bootDrive'));
    assert.ok(hookSrc.includes('resetAndEnableProtection(bootDriveRoot)'));
    assert.ok(!hookSrc.includes("resetAndEnableProtection('C:\\\\')"));
  });
});

describe('TS-95: v0.72.4 locale & runtime audit fixes (Korean bcdedit/netsh/cmdkey parsing, Invoke-CimMethod workgroup, FirewallAPI resource IDs, BIOS bcdboot /s, Footer timer cleanup)', () => {
  it('TS-95-1: parses Korean & English bcdedit flags in WinPE boot audit and scanners, targets BIOS bcdboot with /s drive, and backs up BCD under Backups\\Boot', () => {
    const auditPs = buildEfiBcdAuditScript('D:');
    assert.ok(auditPs.includes('(?:identifier|식별자)\\s+'));
    assert.ok(auditPs.includes('recoveryenabled\\s+(?:No|아니요)'));
    assert.ok(auditPs.includes('testsigning\\s+(?:Yes|예)'));

    const rebuildBiosPs = buildEfiBcdRebuildScript('D:', 'BIOS');
    assert.ok(rebuildBiosPs.includes('bcdboot.exe "$winPath" /s "$($drv):" /f $mode'));
    assert.ok(rebuildBiosPs.includes('Backups\\\\Boot') || rebuildBiosPs.includes('Backups\\Boot'));

    const autoScanSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'), 'utf8');
    assert.ok(autoScanSrc.includes('testsigning\\\\s+(?:Yes|예)'));
    assert.ok(autoScanSrc.includes('nointegritychecks\\\\s+(?:Yes|예)'));
    assert.ok(autoScanSrc.includes('recoveryenabled\\\\s+(?:No|아니요)'));

    const offlineScanSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'winpeOfflineScanner.ts'), 'utf8');
    assert.ok(offlineScanSrc.includes('/testsigning\\s+(?:Yes|예)/i'));
    assert.ok(offlineScanSrc.includes('/nointegritychecks\\s+(?:Yes|예)/i'));
    assert.ok(offlineScanSrc.includes('/recoveryenabled\\s+(?:No|아니요)/i'));
    assert.ok(offlineScanSrc.includes('recoveryenabled\\\\s+(?:No|아니요)'));
  });

  it('TS-95-2: fixes Korean-locale Wi-Fi/cmdkey/firewall commands, CIM JoinDomainOrWorkgroup invocation, DWORD typing, and Footer countdown cleanup', () => {
    const wifiScript = getPowerShellCommandForAction('repair-check-wifi');
    assert.ok(wifiScript && wifiScript.includes('All User Profile|모든 사용자 프로필'));

    const wgScript = getPowerShellCommandForAction('sharing-change-workgroup', { safeName: 'WORKGROUP' });
    assert.ok(wgScript && wgScript.includes('Invoke-CimMethod'));
    assert.ok(wgScript && wgScript.includes('-MethodName JoinDomainOrWorkgroup'));
    assert.ok(wgScript && !wgScript.includes(').JoinDomainOrWorkgroup('));

    const idleScript = getPowerShellCommandForAction('sharing-idle-timeout-fix');
    assert.ok(idleScript && idleScript.includes('-Value ([int]-1) -Type DWord -Force'));

    const authFixScript = getPowerShellCommandForAction('sharing-auth-deep-fix');
    assert.ok(authFixScript && authFixScript.includes('(?:Target|대상):'));

    const hostStep0 = getPowerShellCommandForAction('sharing-wizard-step', { mode: 'host', stepIndex: 0 });
    const deepStep2 = getPowerShellCommandForAction('sharing-wizard-step', { mode: 'deep_repair', stepIndex: 2 });
    const hardenStep3 = getPowerShellCommandForAction('sharing-wizard-step', { mode: 'hardening', stepIndex: 3 });
    const stopHostStep1 = getPowerShellCommandForAction('sharing-wizard-step', { mode: 'stop_host', stepIndex: 1 });
    const restoreClientStep3 = getPowerShellCommandForAction('sharing-wizard-step', { mode: 'restore_client', stepIndex: 3 });
    assert.ok(hostStep0 && hostStep0.includes('@FirewallAPI.dll,-28502'));
    assert.ok(deepStep2 && deepStep2.includes('(?:Target|대상):'));
    assert.ok(hardenStep3 && hardenStep3.includes('@FirewallAPI.dll,-28502'));
    assert.ok(stopHostStep1 && stopHostStep1.includes('@FirewallAPI.dll,-28502'));
    assert.ok(restoreClientStep3 && restoreClientStep3.includes('@FirewallAPI.dll,-32752'));

    const footerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'components', 'Footer.tsx'), 'utf8');
    assert.ok(footerSrc.includes('countdownTimerRef'));
    assert.ok(footerSrc.includes('clearInterval(countdownTimerRef.current)'));
  });
});

describe('TS-96: v0.72.5 powercfg GUIDs, StartupApproved path, SAM GC unload, AC index parsing, battery diagnostic & update pause key fixes', () => {
  it('TS-96-1: removes all invalid/hallucinated powercfg GUIDs and aliases across powerShellCommands, fixCommandCatalog, windowsAutoScanner, and main.js', () => {
    const invalidGuids = [
      '2a737441-1930-4402-8d77-b2bea1222653',
      '48e6b7a6-50f5-4782-a5d4-53bb8f07e226',
      '501a4d13-42af-4429-9fd1-a8218c268e20',
      '94acb274-0d22-4730-b4a8-47e9e3949029',
      '48951235-aec4-463d-a412-f1784f354c57',
      'ee3b2fe0-9e8c-45ae-996a-4648b71d8033',
      'SLEEPIDLE'
    ];
    const files = [
      path.join(ROOT_DIR, 'src', 'services', 'powerShellCommands.ts'),
      path.join(ROOT_DIR, 'src', 'services', 'fixCommandCatalog.ts'),
      path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'),
      path.join(ROOT_DIR, 'main.js')
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const bad of invalidGuids) {
        assert.ok(!content.includes(bad), `Unexpected invalid powercfg token ${bad} in ${path.basename(file)}`);
      }
    }

    const sleepFix = getPowerShellCommandForAction('fix-sleep-wake-bug') || '';
    assert.ok(sleepFix.includes('2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477'));
    assert.ok(sleepFix.includes('501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5'));
    assert.ok(sleepFix.includes('238c9fa8-0aad-41ed-83f4-97be242c8f20 94ac6d29-73ce-41a6-809f-6363ba21b47e'));

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainSrc.includes('2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477'));
    assert.ok(mainSrc.includes('238c9fa8-0aad-41ed-83f4-97be242c8f20 29f6c1db-86da-48c5-9fdb-f2b67b1f44da'));
    assert.ok(mainSrc.includes('(?:Current AC Power Setting Index|현재 AC 전원 설정 인덱스):'));

    const scannerSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'), 'utf8');
    assert.ok(scannerSrc.includes('(?m)(?:Current AC Power Setting Index|현재 AC 전원 설정 인덱스):'));
  });

  it('TS-96-2: fixes StartupApproved path & Run32 mapping, offline SAM GC unload, AhBiYoutDailyShutdown name, real battery diagnostics, and PauseFeature/QualityUpdatesEndTime keys', () => {
    const startupList = getPowerShellCommandForAction('get-startup-apps') || '';
    assert.ok(startupList.includes('CurrentVersion\\Explorer\\StartupApproved\\Run32'));
    assert.ok(startupList.includes('CurrentVersion\\Explorer\\StartupApproved\\Run'));

    const startupDel = getPowerShellCommandForAction('startup-control', {
      action: 'delete',
      name: 'TestApp',
      location: 'HKLM Run (32-bit)',
      path: 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run'
    }) || '';
    assert.ok(startupDel.includes('CurrentVersion\\Explorer\\StartupApproved\\Run32'));
    assert.ok(startupDel.includes('CurrentVersion\\Explorer\\StartupApproved\\Run'));

    const samRepair = getPowerShellCommandForAction('accounts-offline-repair', { samPath: 'D:\\Windows\\System32\\config\\SAM' }) || '';
    const gcIdx = samRepair.indexOf('[gc]::Collect()');
    const unloadIdx = samRepair.lastIndexOf('reg.exe unload');
    assert.ok(gcIdx > -1 && unloadIdx > gcIdx);

    const powerSettings = getPowerShellCommandForAction('get-power-settings') || '';
    assert.ok(powerSettings.includes('AhBiYoutDailyShutdown'));
    assert.ok(!powerSettings.includes('AhBiYoutShutdownTimer'));
    assert.ok(powerSettings.includes('(?:Current AC Power Setting Index|현재 AC 전원 설정 인덱스):'));

    const batteryDiag = getPowerShellCommandForAction('get-battery-diagnostic') || '';
    assert.ok(batteryDiag.includes('Win32_Battery'));
    assert.ok(!batteryDiag.includes('"CycleCount": 150'));

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainSrc.includes('Set-ItemProperty -Path $regPath -Name "PauseFeatureUpdatesEndTime"'));
    assert.ok(mainSrc.includes('Set-ItemProperty -Path $regPath -Name "PauseQualityUpdatesEndTime"'));
    assert.ok(!mainSrc.includes('Set-ItemProperty -Path $regPath -Name "PauseFeatureUpdatesExpiryTime"'));
    assert.ok(!mainSrc.includes('Set-ItemProperty -Path $regPath -Name "PauseQualityUpdatesExpiryTime"'));
  });
});

describe('TS-97: v0.72.6 offline SAM RID regex fix and main.js accounts/sharing/power/install-date parity fixes', () => {
  it('TS-97-1: double-escapes whitespace and CRLF in accounts-offline-modify reg query RID regex', () => {
    const script = getPowerShellCommandForAction('accounts-offline-modify', {
      username: 'TestUser',
      action: 'unlock',
      samPath: 'D:\\Windows\\System32\\config\\SAM'
    }) || '';
    const match = script.match(/if \(\$regOut -match '([^']+)'\)/);
    assert.ok(match, 'Expected $regOut regex check in accounts-offline-modify');
    const psRegex = new RegExp(match[1].replace('(?m)', ''), 'm');
    const sampleOut = 'HKEY_LOCAL_MACHINE\\OFFLINE_SAM\\SAM\\Domains\\Account\\Users\\Names\\TestUser\r\n    (Default)    REG_NONE    0x3ea\r\n';
    const hit = sampleOut.match(psRegex);
    assert.ok(hit && hit[1] === '3ea', `Expected RID 3ea match, got: ${hit}`);
  });

  it('TS-97-2: fixes main.js gaming restore setactive, offline LimitBlankPasswordUse /v flag, SAM GC unload, Korean cmdkey & FirewallAPI IDs, Invoke-CimMethod workgroup, physical adapter priority, passwordSharing polarity, and ([int]$unix)', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainSrc.includes('PROCTHROTTLEMAX 100; powercfg /setactive SCHEME_CURRENT'));
    assert.ok(mainSrc.includes('reg.exe delete "HKLM\\\\OFFLINE_SYSTEM\\\\ControlSet001\\\\Control\\\\Lsa" /v LimitBlankPasswordUse /f'));
    assert.ok(!mainSrc.includes('Control\\\\Lsa\\\\LimitBlankPasswordUse" /f'));
    assert.ok(mainSrc.includes('[gc]::Collect()\n          [gc]::WaitForPendingFinalizers()\n          & reg.exe unload HKLM\\\\OFFLINE_SAM'));
    assert.ok(!mainSrc.includes('Select-String "Target: "'));
    assert.ok(!mainSrc.includes('group="File and Printer Sharing"'));
    assert.ok(!mainSrc.includes('Rename-Computer -Workgroup'));
    assert.ok(mainSrc.includes('Invoke-CimMethod -InputObject (Get-CimInstance Win32_ComputerSystem) -MethodName JoinDomainOrWorkgroup'));
    assert.ok(mainSrc.includes('($_.PhysicalMediaType -eq "Native 802.11" -or $_.PhysicalMediaType -eq "802.3") -and -not $_.Virtual -and $_.Status -eq "Up"'));
    assert.ok(mainSrc.includes("case 'passwordSharing':\n          command = `reg add \"HKLM\\\\SYSTEM\\\\CurrentControlSet\\\\Control\\\\Lsa\" /v everyoneincludesanonymous /t REG_DWORD /d ${safePayload.newState ? 0 : 1} /f`;"));
    assert.ok(mainSrc.includes('-Value ([int]$unix) -Type DWord'));
    assert.ok(!mainSrc.includes('-Value [int]$unix -Type DWord'));
  });
});

describe('TS-98: v0.72.7 Win11 24H2 disk info CIM fallback, Korean diskpart parsing & Korean BitLocker detection', () => {
  it('TS-98-1: adds PowerShell CIM disk fallback, writable temp path, and Korean/English diskpart parsing in main.js', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainSrc.includes('Get-CimInstance Win32_DiskDrive'));
    assert.ok(mainSrc.includes('Get-CimInstance Win32_LogicalDiskToPartition'));
    assert.ok(mainSrc.includes("const tempPath = path.join(tempDir, `dp_tmp_${Date.now()}.txt`)"));
    assert.ok(mainSrc.includes("line.includes('Disk ###') || line.includes('디스크 ###')"));
    assert.ok(mainSrc.includes("line.includes('Volume ###') || line.includes('볼륨 ###')"));
    assert.ok(mainSrc.includes('(?:Disk|디스크)\\s+(\\d+)'));
    assert.ok(mainSrc.includes('(?:Volume|볼륨)\\s+(\\d+)'));
  });

  it('TS-98-2: parses both English and Korean manage-bde BitLocker status outputs in live and offline scanners', () => {
    const autoSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'), 'utf8');
    assert.ok(autoSrc.includes('(?:Conversion Status|변환 상태):'));
    assert.ok(autoSrc.includes('(?:Protection Status|보호 상태):'));
    assert.ok(autoSrc.includes('Fully Decrypted|완전히?'));

    const offlineSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'winpeOfflineScanner.ts'), 'utf8');
    assert.ok(offlineSrc.includes('/(?:Lock Status|잠금 상태):\\s*(?:Locked|잠김)/i'));
    assert.ok(offlineSrc.includes('(?:Lock Status|잠금 상태):\\\\s*(?:Locked|잠김)'));
    assert.ok(offlineSrc.includes('(?:Protection Status|보호 상태):'));
    assert.ok(offlineSrc.includes('Fully Decrypted|완전히?'));
  });
});

describe('TS-99: v0.72.8 Tauri cancel race, saveFile mapping, HKCR/HKU PSDrive fixes & Korean CLI parsing', () => {
  it('TS-99-1: fixes Tauri early-cancel race, saveFile output->path mapping, and null parentPid guard in update handoff', () => {
    const libRs = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'src', 'lib.rs'), 'utf8');
    assert.ok(libRs.includes('let cancelled_early = cancelled_long_ps_jobs()'));
    assert.ok(libRs.includes('if cancelled_early {'));

    const apiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    assert.ok(apiSrc.includes('path: result.path ?? result.output'));
    assert.ok(apiSrc.includes('if ($null -ne $rawParentPid) { $parentPid = [int]$rawParentPid }'));
  });

  it('TS-99-2: replaces unmounted HKCR:/HKU: PSDrives, adds GC before offline hive unload, and fixes Korean netsh/arp/w32tm/winmgmt/reagentc parsing', () => {
    const catalogSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'fixCommandCatalog.ts'), 'utf8');
    assert.ok(!catalogSrc.includes('HKCR:\\\\'));
    assert.ok(catalogSrc.includes('HKLM:\\\\SOFTWARE\\\\Classes\\\\*\\\\shell\\\\runas'));
    assert.ok(catalogSrc.includes('HKLM:\\\\SOFTWARE\\\\Classes\\\\Directory\\\\shell\\\\runas'));
    assert.ok(catalogSrc.includes('$ipResetOut -match "Resetting|재설정"'));
    assert.ok(catalogSrc.includes('(dynamic|static|동적|정적)'));
    assert.ok(catalogSrc.includes('PauseFeatureUpdatesEndTime'));
    assert.ok(catalogSrc.includes('PauseQualityUpdatesEndTime'));
    assert.ok(catalogSrc.includes('Failed to set recoveryenabled=Yes in offline BCD store'));

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(!mainSrc.includes('HKU:\\\\.DEFAULT'));
    assert.ok(mainSrc.includes('Registry::HKEY_USERS\\\\.DEFAULT\\\\Software\\\\Microsoft\\\\IdentityCRL'));
    assert.ok(mainSrc.includes('[gc]::Collect()\n            [gc]::WaitForPendingFinalizers()\n            if ($swLoaded) { & reg.exe unload HKLM\\\\OFFLINE_SOFTWARE'));
    assert.ok(mainSrc.includes('[gc]::Collect()\n            [gc]::WaitForPendingFinalizers()\n            & reg.exe unload HKLM\\\\OFFLINE_SOFTWARE'));

    const autoSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'windowsAutoScanner.ts'), 'utf8');
    assert.ok(autoSrc.includes('(?:Source|원본):\\\\s*(.+)'));
    assert.ok(autoSrc.includes('Local CMOS Clock|Free-running|로컬 CMOS 시계|자유 실행'));
    assert.ok(autoSrc.includes('(?:Phase Offset|단계 오프셋|위상 오프셋):'));
    assert.ok(autoSrc.includes('Direct access|직접 액세스|프록시 서버 없음'));
    assert.ok(autoSrc.includes('inconsistent|일치하지|일관되지'));
    assert.ok(autoSrc.includes('Disabled|사용 안 함|비활성'));
  });
});

describe('TS-100: v0.72.9 MDM enrollment detection, unloadVerified reporting, WinPE CMD DISM exit code, bcdedit/GPT guard & Tauri disk query', () => {
  it('TS-100-1: fixes offlineHiveDiagnostics MDM Enrollments registry lookup and serializes unloadVerified after finally unload', () => {
    const hiveSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'offlineHiveDiagnostics.ts'), 'utf8');
    assert.ok(!hiveSrc.includes('Get-RegValueSafe $ek.PSPath'));
    assert.ok(!hiveSrc.includes('$enrPath = "$swSubRoot\\\\Microsoft\\\\Enrollments"'));
    assert.ok(hiveSrc.includes('OpenSubKey("$swSubRoot\\\\Microsoft\\\\Enrollments", $false)'));
    assert.ok(hiveSrc.includes('$enrRoot.GetSubKeyNames()'));
    assert.ok(hiveSrc.includes('$reportObj = @{'));
    const finallyIdx = hiveSrc.indexOf('} finally {', hiveSrc.indexOf('$reportObj = @{'));
    const convertIdx = hiveSrc.indexOf('$reportObj | ConvertTo-Json -Depth 4 -Compress');
    assert.ok(finallyIdx > -1 && convertIdx > finallyIdx, 'Expected ConvertTo-Json after finally hive unload block');
  });

  it('TS-100-2: fixes WinPE CMD DISM CheckHealth parse-time %ERRORLEVEL% bug, bcdedit /store /export order & GPT bootsect guard, and Tauri getNativeDiskInfo', () => {
    const offlineSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'winpeOfflineScanner.ts'), 'utf8');
    assert.ok(!offlineSrc.includes('echo DISM_EXIT=%ERRORLEVEL%'));
    assert.ok(offlineSrc.includes('&& echo DISM_EXIT=0 || echo DISM_EXIT=FAIL'));
    assert.ok(offlineSrc.includes('/DISM_EXIT=FAIL\\b/i'));

    const bootSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'winpeBootRecoveryService.ts'), 'utf8');
    assert.ok(!bootSrc.includes('bcdedit.exe /export "$backupPath" /store "$existingBcd"'));
    assert.ok(bootSrc.includes('bcdedit.exe /store "$existingBcd" /export "$backupPath"'));
    assert.ok(bootSrc.includes('if ($LASTEXITCODE -eq 0 -and (Test-Path $backupPath))'));
    assert.ok(bootSrc.includes('($mode -eq "ALL" -and $targetDiskStyle -ne "GPT")'));

    const apiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    const diskFnStart = apiSrc.indexOf('getNativeDiskInfo: async');
    const diskFnSlice = apiSrc.slice(diskFnStart, diskFnStart + 1800);
    assert.ok(diskFnSlice.includes('if (isTauri()) {'), 'Expected isTauri() real disk query before mock fallback');
    assert.ok(diskFnSlice.includes('Get-CimInstance Win32_DiskDrive'));
  });
});

describe('TS-101: v0.72.10 useSystem PowerShell quoting, NIC power OFF toggle, cmdkey prefix stripping & sharing-fix-ntfs array support', () => {
  it('TS-101-1: useSystem wraps escapePsString variables in PowerShell double quotes instead of single quotes', () => {
    const hookSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useSystem.ts'), 'utf8');
    assert.ok(hookSrc.includes('$path = "${logPath}"'));
    assert.ok(hookSrc.includes('$filePath = Join-Path $path "${safeFilename}"'));
    assert.ok(hookSrc.includes('$filePath = Join-Path "${logPath}" "${safeFilename}"'));
    assert.ok(hookSrc.includes('$backupRoot = "${safeBackupDir}"'));
    assert.ok(hookSrc.includes('$configRoot = "${configPath}"'));
    assert.ok(!hookSrc.includes("'${logPath}'"));
    assert.ok(!hookSrc.includes("'${safeFilename}'"));
    assert.ok(!hookSrc.includes("'${safeBackupDir}'"));
    assert.ok(!hookSrc.includes("'${configPath}'"));
  });

  it('TS-101-2: main.js set-nic-power-optimize enables adapter power management on OFF and powerShellCommands sharing-fix-ntfs accepts path arrays', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    const nicBlockStart = mainSrc.indexOf("case 'set-nic-power-optimize':");
    const nicBlock = mainSrc.slice(nicBlockStart, nicBlockStart + 650);
    assert.ok(nicBlock.includes('Disable-NetAdapterPowerManagement'));
    assert.ok(nicBlock.includes('Enable-NetAdapterPowerManagement'));

    const ntfsArrCmd = getPowerShellCommandForAction('sharing-fix-ntfs', {
      safePaths: ['D:\\ShareOne', 'E:\\ShareTwo'],
      mode: 'WRITE'
    }) || '';
    assert.ok(ntfsArrCmd.includes('icacls "D:\\ShareOne" /grant "*S-1-1-0:(M)"'));
    assert.ok(ntfsArrCmd.includes('icacls "E:\\ShareTwo" /grant "Guest:(M)"'));
    const ntfsEmptyCmd = getPowerShellCommandForAction('sharing-fix-ntfs', { safePaths: [] }) || '';
    assert.ok(ntfsEmptyCmd.includes('No target paths'));
  });

  it('TS-101-3: cmdkey /list target extraction strips Domain/LegacyGeneric:target= prefixes in both powerShellCommands and main.js', () => {
    const authFix = getPowerShellCommandForAction('sharing-auth-deep-fix') || '';
    const deepStep2 = getPowerShellCommandForAction('sharing-wizard-step', { mode: 'deep_repair', stepIndex: 2 }) || '';
    assert.ok(authFix.includes('(?:Target|대상):'));
    assert.ok(authFix.includes('target=(.+)$'));
    assert.ok(deepStep2.includes('target=(.+)$'));

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    const authMatches = mainSrc.match(/target=\(\.\+\)\$/g) || [];
    assert.ok(authMatches.length >= 2, 'Expected both main.js cmdkey loops to strip :target= wrapper');

    const outerRe = /(?:Target|대상):\s*(.+)$/i;
    const innerRe = /^(?:[^\s:]+:)?target=(.+)$/i;
    const samples = [
      { line: '    Target: LegacyGeneric:target=TERMSRV/192.168.1.10', expected: 'TERMSRV/192.168.1.10' },
      { line: '    대상: Domain:target=192.168.1.50', expected: '192.168.1.50' },
      { line: '    Target: WindowsLive:target=virtualapp/didlogical', expected: 'virtualapp/didlogical' },
      { line: '    Target: 10.0.0.5', expected: '10.0.0.5' }
    ];
    for (const s of samples) {
      const m1 = s.line.match(outerRe);
      assert.ok(m1);
      let extracted = m1[1].trim();
      const m2 = extracted.match(innerRe);
      if (m2) extracted = m2[1].trim();
      assert.equal(extracted, s.expected);
    }
  });
});

describe('TS-102: v0.72.11 Tauri/Electron reboot 1190 parity, restore point error & PS fallback, SAM GC unload, and Storage CIM fallbacks', () => {
  it('TS-102-1: aligns Tauri system-reboot 3s default & 1190 abort/reschedule and emits ::ERROR:: on restore point failure', () => {
    const defaultReboot = getPowerShellCommandForAction('system-reboot') || '';
    assert.ok(defaultReboot.includes('shutdown.exe /r /t 3 /f'));
    assert.ok(defaultReboot.includes('if ($sdCode -eq 1190)'));
    assert.ok(defaultReboot.includes('shutdown.exe /a'));

    const delayedReboot = getPowerShellCommandForAction('system-reboot', { delaySec: 12 }) || '';
    assert.ok(delayedReboot.includes('shutdown.exe /r /t 12 /f'));

    const rpScript = getPowerShellCommandForAction('repair-create-custom-restore-point', {
      description: 'TestSnapshot'
    }) || '';
    assert.ok(rpScript.includes('Write-Output ("::ERROR::" + $rpError)'));
  });

  it('TS-102-2: falls back to repair-reset-system-restore in useSystem, parses JSON output errors, and defers mock restore point cache until Electron success', () => {
    const hookSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'hooks', 'useSystem.ts'), 'utf8');
    assert.ok(hookSrc.includes('const resetRes = await systemApi.nativeSysRestore.resetAndEnableProtection(bootDriveRoot);'));
    assert.ok(hookSrc.includes("await systemApi.executeSystemAction('repair-reset-system-restore', { drive: bootDriveRoot });"));
    assert.ok(hookSrc.includes('parsedRetryErr || retryRes?.error || nativeRes?.error'));

    const apiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    const electronBlockStart = apiSrc.indexOf('if (!isTauri() && window.electron && window.electron.executeSystemAction)');
    const electronBlock = apiSrc.slice(electronBlockStart, electronBlockStart + 900);
    const execIdx = electronBlock.indexOf('await window.electron.executeSystemAction');
    const mockAddIdx = electronBlock.indexOf('mockDataStore.addRestorePoint');
    assert.ok(execIdx > -1 && mockAddIdx > execIdx, 'Expected mockDataStore.addRestorePoint only after Electron executeSystemAction');
    assert.ok(electronBlock.includes('result && result.success &&'));
  });

  it('TS-102-3: runs GC before unloading OFFLINE_SAM in accounts-toggle-offline and adds CIM fallbacks for Storage cmdlets', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    const toggleStart = mainSrc.indexOf("case 'accounts-toggle-offline':");
    const toggleEnd = mainSrc.indexOf("case 'accounts-toggle':", toggleStart);
    const toggleSlice = mainSrc.slice(toggleStart, toggleEnd);
    const gcIdx = toggleSlice.indexOf('[gc]::Collect()');
    const unloadIdx = toggleSlice.lastIndexOf('reg.exe unload HKLM\\\\OFFLINE_SAM');
    assert.ok(gcIdx > -1 && unloadIdx > gcIdx);

    const catSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'fixCommandCatalog.ts'), 'utf8');
    assert.ok(catSrc.includes('Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3"'));
    assert.ok(catSrc.includes('Get-CimInstance Win32_DiskDrive -ErrorAction Stop'));
    assert.ok(catSrc.includes('Get-CimInstance Win32_DiskPartition -ErrorAction Stop'));

    const offlineSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'winpeOfflineScanner.ts'), 'utf8');
    assert.ok(offlineSrc.includes('Get-CimInstance Win32_DiskDrive -ErrorAction SilentlyContinue'));
  });
});

describe('TS-103: v0.72.12 Tauri/Electron sidecar failure honesty, UTF-16LE streaming, error priority, early cancel, dialog/PID parity, and Reset-AppxPackage/SAM fixes', () => {
  it('TS-103-1: returns success: false when ahbiyout_core.exe is missing and avoids locking UTF-16LE off on chunk 1 in both Tauri and Electron', () => {
    const libSrc = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'src', 'lib.rs'), 'utf8');
    assert.ok(!libSrc.includes('Dispatch Latency: 0.85ms'));
    assert.ok(libSrc.includes('C++ Sidecar binary (ahbiyout_core.exe) is missing or failed to start.'));
    assert.ok(libSrc.includes('if utf16_mode != Some(true) && chunk.contains(&0)'));
    assert.ok(libSrc.includes('Some("Cancellation queued".into())'));

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(!mainSrc.includes('IPC Delay: 0.12ms'));
    assert.ok(mainSrc.includes('C++ Sidecar binary (ahbiyout_core.exe) is missing.'));
    assert.ok(mainSrc.includes('if (utf16Mode !== true && buf.includes(0x00))'));
  });

  it('TS-103-2: clears error when succeeded and prioritizes ::ERROR:: marker over noisy stderr in Tauri and Electron PowerShell runners', () => {
    const libSrc = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'src', 'lib.rs'), 'utf8');
    const runPsStart = libSrc.indexOf('async fn run_powershell(');
    const runPsEnd = libSrc.indexOf('async fn run_cmd(', runPsStart);
    const runPsSlice = libSrc.slice(runPsStart, runPsEnd);
    assert.ok(runPsSlice.includes('if succeeded {\n                None\n            } else if !marker_line.is_empty()'));

    const longStart = libSrc.indexOf('async fn run_long_ps_start(');
    const longEnd = libSrc.indexOf('async fn run_long_ps_cancel(', longStart);
    const longSlice = libSrc.slice(longStart, longEnd);
    assert.ok(longSlice.includes('else if succeeded {\n            None\n        } else if has_error_marker'));

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    assert.ok(mainSrc.includes("succeeded\n        ? ''\n        : markerLine || cleanStderr"));
  });

  it('TS-103-3: aligns systemApi sidecar payload, Tauri dialog options, Electron multiline runCmd, killProcess PID validation, Reset-AppxPackage guard, and SAM reg.exe add', () => {
    const apiSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'services', 'systemApi.ts'), 'utf8');
    assert.ok(apiSrc.includes('window.electron.runCppSidecar(action, processedPayload)'));
    assert.ok(apiSrc.includes('title: options?.title,\n          defaultPath: options?.defaultPath,\n          directory:'));
    assert.ok(apiSrc.includes('title: options?.title,\n          defaultPath: options?.defaultPath,\n          filters:'));
    assert.ok(apiSrc.includes('return await window.electron.runCmd(normalizedCmd);'));
    assert.ok(apiSrc.includes('if (!Number.isInteger(numericPid) || numericPid <= 0)'));

    const wsresetCmd = getPowerShellCommandForAction('clean-app-repair-step', { stepId: 'wsreset' }) || '';
    const coreAppsCmd = getPowerShellCommandForAction('clean-app-repair-step', { stepId: 'core_apps' }) || '';
    assert.ok(wsresetCmd.includes('Get-Command Reset-AppxPackage -ErrorAction SilentlyContinue'));
    assert.ok(coreAppsCmd.includes('Get-Command Reset-AppxPackage -ErrorAction SilentlyContinue'));

    const offlineRepair = getPowerShellCommandForAction('accounts-offline-repair', { samPath: 'D:\\Windows\\System32\\config\\SAM' }) || '';
    assert.ok(offlineRepair.includes('reg.exe add "HKLM\\OFFLINE_SAM\\SAM\\Domains\\Account\\Users\\000001F4" /v F /t REG_BINARY /d $newVal /f'));
    assert.ok(offlineRepair.includes('if ($LASTEXITCODE -ne 0)'));

    const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'main.js'), 'utf8');
    const repairStart = mainSrc.indexOf("case 'accounts-offline-repair':");
    const repairEnd = mainSrc.indexOf("case 'sharing-switch-private':", repairStart);
    const repairSlice = mainSrc.slice(repairStart, repairEnd);
    assert.ok(repairSlice.includes('reg.exe add "HKLM\\\\OFFLINE_SAM\\\\SAM\\\\Domains\\\\Account\\\\Users\\\\000001F4" /v F /t REG_BINARY /d $newVal /f'));
    assert.ok(repairSlice.includes('if ($LASTEXITCODE -ne 0)'));
  });
});

describe('TS-104: v0.73.0 one-click manual registration for detected false-positive errors', () => {
  it('TS-104-1: infers exclusion category from diagnostic domain', () => {
    assert.equal(inferExclusionCategoryFromDomain('bsod_driver'), 'dev_diag');
    assert.equal(inferExclusionCategoryFromDomain('update_store'), 'dev_diag');
    assert.equal(inferExclusionCategoryFromDomain('perf_power'), 'perf_tuning');
    assert.equal(inferExclusionCategoryFromDomain('integrity_disk'), 'cache_cleanup');
    assert.equal(inferExclusionCategoryFromDomain('apps_runtime'), 'cache_cleanup');
    assert.equal(inferExclusionCategoryFromDomain('network_dns'), 'optional_service');
    assert.equal(inferExclusionCategoryFromDomain(undefined), 'optional_service');
  });

  it('TS-104-2: registers custom errors, activates inactive built-in alias rules, and blocks protected/locked/duplicate items', () => {
    const basePrefs = resetHomeOfficeExclusionPrefs();
    try {
      const offPrefs = setHomeOfficeProfile('off');

      // Blocks policy-locked, critical severity, and protected critical IDs
      assert.equal(
        registerDetectedIssueAsManualException(
          {
            id: 'custom_locked_err',
            titleKo: '정책 잠금 오류',
            policyLocked: true
          },
          { isKo: true },
          offPrefs
        ).errorCode,
        'policy_locked'
      );
      assert.equal(
        registerDetectedIssueAsManualException(
          {
            id: 'custom_crit_err',
            titleKo: '치명적 오류',
            severity: 'critical'
          },
          { isKo: true },
          offPrefs
        ).errorCode,
        'protected_critical'
      );
      assert.equal(
        registerDetectedIssueAsManualException(
          {
            id: 'sec_defender_stopped',
            titleKo: '디펜더 중지'
          },
          { isKo: true },
          offPrefs
        ).errorCode,
        'protected_critical'
      );

      // Activates inactive built-in rule via alias when profile is off
      const builtinRes = registerDetectedIssueAsManualException(
        {
          id: 'sim_temp_bloat',
          titleKo: '임시 파일 누적',
          domain: 'perf_power',
          severity: 'warning'
        },
        { isKo: true },
        offPrefs
      );
      assert.equal(builtinRes.ok, true);
      assert.equal(builtinRes.mode, 'enabled_builtin');
      assert.equal(builtinRes.entryId, 'perf_temp_bloat');
      assert.equal(getEffectiveHomeOfficeExcludedIds(builtinRes.prefs).has('perf_temp_bloat'), true);
      assert.equal(getEffectiveHomeOfficeExcludedIds(builtinRes.prefs).has('sim_temp_bloat'), true);

      // Registers new custom error and rejects duplicates
      const customRes = registerDetectedIssueAsManualException(
        {
          id: 'custom_erp_notice',
          titleKo: '사내 ERP 점검 알림',
          domain: 'network_dns',
          evidenceKo: '포트 8443 대기',
          severity: 'warning'
        },
        { isKo: true },
        builtinRes.prefs
      );
      assert.equal(customRes.ok, true);
      assert.equal(customRes.mode, 'added_manual');
      assert.equal(customRes.entryId, 'custom_erp_notice');
      assert.equal(customRes.entry?.category, 'optional_service');
      assert.ok(customRes.entry?.reason.includes('포트 8443 대기'));
      assert.equal(getEffectiveHomeOfficeExcludedIds(customRes.prefs).has('custom_erp_notice'), true);

      const dupRes = registerDetectedIssueAsManualException(
        {
          id: 'custom_erp_notice',
          titleKo: '사내 ERP 점검 알림 중복'
        },
        { isKo: true },
        customRes.prefs
      );
      assert.equal(dupRes.ok, false);
      assert.equal(dupRes.errorCode, 'duplicate_custom');

      // Batch registration tallies added, enabled built-in, and skipped counts
      resetHomeOfficeExclusionPrefs();
      const batchOff = setHomeOfficeProfile('off');
      const batchRes = registerDetectedIssuesBatch(
        [
          { id: 'sim_temp_bloat', titleKo: '임시 파일 누적', domain: 'perf_power', severity: 'warning' },
          { id: 'custom_batch_a', titleKo: '배치 항목 A', domain: 'update_store', severity: 'info' },
          { id: 'custom_batch_b', titleKo: '배치 항목 B', domain: 'apps_runtime', severity: 'warning' },
          { id: 'custom_batch_a', titleKo: '배치 항목 A 중복', domain: 'update_store', severity: 'info' },
          { id: 'bsod_code_0x0000007e', titleKo: 'BSOD', severity: 'critical' },
          { id: 'custom_batch_locked', titleKo: '잠김', policyLocked: true }
        ],
        { isKo: true },
        batchOff
      );
      assert.equal(batchRes.enabledBuiltinCount, 1);
      assert.equal(batchRes.addedCount, 2);
      assert.equal(batchRes.skippedCount, 3);
      assert.equal(batchRes.prefs.customEntries.length, 2);
    } finally {
      saveHomeOfficeRestore(basePrefs);
    }

    function saveHomeOfficeRestore(orig: ReturnType<typeof loadHomeOfficeExclusionPrefs>) {
      resetHomeOfficeExclusionPrefs();
      if (orig.profile !== loadHomeOfficeExclusionPrefs().profile) {
        setHomeOfficeProfile(orig.profile);
      }
    }
  });

  it('TS-104-3: wires one-click manual registration UI in FalsePositiveExceptionManagerModal and DiagnosticIssuesAuditView', () => {
    const modalSrc = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'FalsePositiveExceptionManagerModal.tsx'),
      'utf8'
    );
    assert.ok(modalSrc.includes('getScanHistory'));
    assert.ok(modalSrc.includes('registerDetectedIssueAsManualException'));
    assert.ok(modalSrc.includes('registerDetectedIssuesBatch'));
    assert.ok(modalSrc.includes('fp-manager-quick-register-panel'));
    assert.ok(modalSrc.includes('fp-manager-quick-register-all-btn'));
    assert.ok(modalSrc.includes('fp-manager-candidate-quickadd-'));

    const auditSrc = fs.readFileSync(
      path.join(ROOT_DIR, 'src', 'components', 'diagnostics', 'DiagnosticIssuesAuditView.tsx'),
      'utf8'
    );
    assert.ok(auditSrc.includes('ShieldPlus'));
    assert.ok(auditSrc.includes('registerDetectedIssueAsManualException'));
    assert.ok(auditSrc.includes('audit-fp-register-'));
    assert.ok(auditSrc.includes('audit-fp-quick-notice'));
  });
});
