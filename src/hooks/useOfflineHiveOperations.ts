import { useState } from 'react';
import {
  OfflineHiveAuditReport,
  HiveFinding,
  runOfflineHiveMountDiagnostics,
  buildOfflineHiveRepairSpec,
  backupOfflineHives
} from '@/services/offlineHiveDiagnostics';
import type { HiveRepairRuntimeState } from '@/components/diagnostics/OfflineHiveAuditDrawer';
import { isLiveWindowsRuntime, RuntimeScanContext } from '@/services/windowsAutoScanner';
import { systemApi } from '@/services/systemApi';
import type { ActiveTaskLock } from '@/store/useAppStore';
import type { StatusBannerItem } from '@/types';

interface UseOfflineHiveOperationsParams {
  isKo: boolean;
  isBusy: boolean;
  isExecuting: boolean;
  targetDrive: string;
  runtimeCtx: RuntimeScanContext;
  setStatusBanner: (banner: StatusBannerItem | null) => void;
  setActiveTaskLock: (lock: ActiveTaskLock | null) => void;
}

export const useOfflineHiveOperations = ({
  isKo,
  isBusy,
  isExecuting,
  targetDrive,
  runtimeCtx,
  setStatusBanner,
  setActiveTaskLock
}: UseOfflineHiveOperationsParams) => {
  const [showHiveAudit, setShowHiveAudit] = useState<boolean>(false);
  const [isAuditingHive, setIsAuditingHive] = useState<boolean>(false);
  const [isBackingUpHives, setIsBackingUpHives] = useState<boolean>(false);
  const [isRepairingAllHives, setIsRepairingAllHives] = useState<boolean>(false);
  const [hiveBackupFeedback, setHiveBackupFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [hiveAuditReport, setHiveAuditReport] = useState<OfflineHiveAuditReport | null>(null);
  const [hiveRepairStates, setHiveRepairStates] = useState<Record<string, HiveRepairRuntimeState>>({});

  const handleRunHiveAudit = async (driveOverride?: string) => {
    if (isBusy || isExecuting || isAuditingHive || isBackingUpHives || isRepairingAllHives) return;
    const effectiveDrive = (driveOverride || targetDrive || 'C').replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    setShowHiveAudit(true);
    setIsAuditingHive(true);
    setHiveBackupFeedback(null);
    setActiveTaskLock({
      source: 'diagnostics',
      labelKo: `${effectiveDrive}: 레지스트리 하이브 마운트 진단 중`,
      labelEn: `Auditing ${effectiveDrive}: Registry Hives`,
      detailKo: `${effectiveDrive}:\\Windows\\System32\\config\\{SYSTEM,SOFTWARE,SAM} 임시 마운트 및 검증`,
      detailEn: `Inspecting ${effectiveDrive}:\\Windows\\System32\\config hives`,
      progress: null
    });
    try {
      const auditRes = await runOfflineHiveMountDiagnostics(effectiveDrive);
      setHiveAuditReport(auditRes);
      setHiveRepairStates({});
      setStatusBanner({
        id: `hive-audit-${Date.now()}`,
        title: isKo
          ? `${auditRes.targetDrive} 하이브 마운트 진단 완료`
          : `${auditRes.targetDrive} Registry Hive Audit Complete`,
        message: isKo
          ? `감지된 하이브 이상 ${auditRes.findings.length}건 · ${auditRes.osInfo.productName} (${auditRes.osInfo.activeControlSet})`
          : `${auditRes.findings.length} finding(s) · ${auditRes.osInfo.productName} (${auditRes.osInfo.activeControlSet})`,
        type: auditRes.findings.some((f) => f.severity === 'critical') ? 'error' : 'success',
        timestamp: auditRes.timestamp
      });
    } finally {
      setIsAuditingHive(false);
      setActiveTaskLock(null);
    }
  };

  const handleBackupHives = async () => {
    if (isBusy || isExecuting || isAuditingHive || isBackingUpHives || isRepairingAllHives) return;
    const effectiveDrive = (hiveAuditReport?.targetDrive || targetDrive || 'C').replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    const isOffline = hiveAuditReport ? hiveAuditReport.mode === 'offline_mount' : runtimeCtx.isOfflineTarget;
    setIsBackingUpHives(true);
    setHiveBackupFeedback(null);
    setActiveTaskLock({
      source: 'diagnostics',
      labelKo: `${effectiveDrive}: 레지스트리 하이브 안전 백업 중`,
      labelEn: `Backing up ${effectiveDrive}: Registry Hives`,
      detailKo: `${effectiveDrive}:\\Windows\\System32\\config\\{SYSTEM,SOFTWARE,SAM} 스냅샷 복사 중...`,
      detailEn: `Creating hive snapshot on ${effectiveDrive}:...`,
      progress: null
    });
    try {
      const res = await backupOfflineHives(effectiveDrive, isOffline, isLiveWindowsRuntime());
      setHiveBackupFeedback({
        ok: res.ok,
        text: isKo ? res.messageKo : res.messageEn
      });
    } finally {
      setIsBackingUpHives(false);
      setActiveTaskLock(null);
    }
  };

  const handleRunHiveRepair = async (finding: HiveFinding) => {
    if (isBusy || isExecuting || isRepairingAllHives || isBackingUpHives || !hiveAuditReport) return;
    const isOffline = hiveAuditReport.mode === 'offline_mount' || runtimeCtx.isOfflineTarget;
    const spec = buildOfflineHiveRepairSpec(finding.repairActionId, hiveAuditReport.targetDrive, isOffline);
    setHiveRepairStates((prev) => ({
      ...prev,
      [finding.id]: { status: 'running' }
    }));
    setActiveTaskLock({
      source: 'diagnostics',
      labelKo: isKo ? spec.titleKo : spec.titleEn,
      labelEn: spec.titleEn,
      detailKo: isKo ? `${hiveAuditReport.targetDrive} 레지스트리 하이브 안전 수정 및 언로드 중...` : `Updating offline hive on ${hiveAuditReport.targetDrive}...`,
      detailEn: `Updating offline hive on ${hiveAuditReport.targetDrive}...`,
      progress: null
    });
    try {
      if (!isLiveWindowsRuntime()) {
        await new Promise((r) => setTimeout(r, 350));
        setHiveRepairStates((prev) => ({
          ...prev,
          [finding.id]: {
            status: 'done',
            message: isKo ? '미리보기: 오프라인 하이브 복구가 시뮬레이션되었습니다.' : 'Preview: Offline hive repair simulated.'
          }
        }));
      } else {
        const res = await systemApi.runPowerShell(spec.cmd, `OfflineHiveRepair:${finding.repairActionId}`);
        if (res.success) {
          setHiveRepairStates((prev) => ({
            ...prev,
            [finding.id]: {
              status: 'done',
              message: isKo ? `${hiveAuditReport.targetDrive} 하이브 수정 및 언로드 완료` : `Repaired & unloaded hive on ${hiveAuditReport.targetDrive}`
            }
          }));
          const refreshed = await runOfflineHiveMountDiagnostics(hiveAuditReport.targetDrive);
          setHiveAuditReport(refreshed);
        } else {
          setHiveRepairStates((prev) => ({
            ...prev,
            [finding.id]: {
              status: 'error',
              message: res.error || (isKo ? '하이브 복구 실행 실패 (관리자 권한 확인)' : 'Hive repair failed (check Admin elevation)')
            }
          }));
        }
      }
    } finally {
      setActiveTaskLock(null);
    }
  };

  const handleRepairAllFindings = async () => {
    if (isBusy || isExecuting || isAuditingHive || isBackingUpHives || isRepairingAllHives || !hiveAuditReport) return;
    const targets = hiveAuditReport.findings.filter((f) => f.offlineRepairable);
    if (targets.length === 0) return;
    const isOffline = hiveAuditReport.mode === 'offline_mount' || runtimeCtx.isOfflineTarget;
    const liveRuntime = isLiveWindowsRuntime();

    setIsRepairingAllHives(true);
    setActiveTaskLock({
      source: 'diagnostics',
      labelKo: `${hiveAuditReport.targetDrive} 손상 레지스트리 키 일괄 복구 중`,
      labelEn: `Repairing Registry Keys on ${hiveAuditReport.targetDrive}`,
      detailKo: isKo ? '수정 전 하이브 안전 백업 생성 및 순차 복구 진행 중...' : 'Creating backup & repairing keys...',
      detailEn: 'Creating backup & repairing keys...',
      progress: 5
    });

    try {
      const bakRes = await backupOfflineHives(hiveAuditReport.targetDrive, isOffline, liveRuntime);
      setHiveBackupFeedback({
        ok: bakRes.ok,
        text: isKo ? bakRes.messageKo : bakRes.messageEn
      });

      let successCount = 0;
      for (let idx = 0; idx < targets.length; idx++) {
        const finding = targets[idx];
        const spec = buildOfflineHiveRepairSpec(finding.repairActionId, hiveAuditReport.targetDrive, isOffline);
        setHiveRepairStates((prev) => ({ ...prev, [finding.id]: { status: 'running' } }));
        setActiveTaskLock({
          source: 'diagnostics',
          labelKo: `${hiveAuditReport.targetDrive} 일괄 복구 (${idx + 1}/${targets.length})`,
          labelEn: `Bulk Repair (${idx + 1}/${targets.length})`,
          detailKo: isKo ? spec.titleKo : spec.titleEn,
          detailEn: spec.titleEn,
          progress: Math.round(((idx + 1) / (targets.length + 1)) * 100)
        });

        if (!liveRuntime) {
          await new Promise((r) => setTimeout(r, 220));
          successCount++;
          setHiveRepairStates((prev) => ({
            ...prev,
            [finding.id]: {
              status: 'done',
              message: isKo ? '미리보기: 일괄 복구 시뮬레이션 완료' : 'Preview: Simulated'
            }
          }));
        } else {
          const res = await systemApi.runPowerShell(spec.cmd, `OfflineHiveBulkRepair:${finding.repairActionId}`);
          if (res.success) {
            successCount++;
            setHiveRepairStates((prev) => ({
              ...prev,
              [finding.id]: {
                status: 'done',
                message: isKo ? `${hiveAuditReport.targetDrive} 키 복구 및 안전 언로드 완료` : 'Repaired & unloaded'
              }
            }));
          } else {
            setHiveRepairStates((prev) => ({
              ...prev,
              [finding.id]: {
                status: 'error',
                message: res.error || (isKo ? '복구 실패' : 'Failed')
              }
            }));
          }
        }
      }

      if (liveRuntime) {
        const refreshed = await runOfflineHiveMountDiagnostics(hiveAuditReport.targetDrive);
        setHiveAuditReport(refreshed);
      }

      setStatusBanner({
        id: `hive-bulk-repair-${Date.now()}`,
        title: isKo ? `${hiveAuditReport.targetDrive} 레지스트리 하이브 일괄 복구 완료` : `${hiveAuditReport.targetDrive} Hive Bulk Repair Complete`,
        message: isKo
          ? `총 ${targets.length}건 중 ${successCount}건 복구 완료${bakRes.backupPath ? ` (백업: ${bakRes.backupPath})` : ''}`
          : `Repaired ${successCount}/${targets.length} finding(s)`,
        type: successCount === targets.length ? 'success' : 'error',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
    } finally {
      setIsRepairingAllHives(false);
      setActiveTaskLock(null);
    }
  };

  const clearHiveBackupFeedback = () => setHiveBackupFeedback(null);

  return {
    showHiveAudit,
    setShowHiveAudit,
    isAuditingHive,
    isBackingUpHives,
    isRepairingAllHives,
    hiveBackupFeedback,
    clearHiveBackupFeedback,
    hiveAuditReport,
    hiveRepairStates,
    handleRunHiveAudit,
    handleBackupHives,
    handleRunHiveRepair,
    handleRepairAllFindings
  };
};
