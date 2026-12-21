import React from 'react';
import { Database, HardDrive, RotateCcw } from 'lucide-react';

interface DiagnosticRecoveryTabProps {
  isLight: boolean;
  isKo: boolean;
  mutedText: string;
  rollbackCount: number;
  targetDrive: string;
  onOpenRollbackDrawer: () => void;
  onOpenWinpeBootDrawer: () => void;
  onRunHiveAudit: () => Promise<void>;
}

export const DiagnosticRecoveryTab: React.FC<DiagnosticRecoveryTabProps> = ({
  isLight,
  isKo,
  mutedText,
  rollbackCount,
  targetDrive,
  onOpenRollbackDrawer,
  onOpenWinpeBootDrawer,
  onRunHiveAudit
}) => {
  const normalizedDrive = targetDrive || 'C:';

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div
        className={`p-4 rounded-xl border space-y-2.5 ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-bold">
          <RotateCcw className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{isKo ? '자동 백업 · 원클릭 롤백' : 'Pre-Batch Rollback'}</span>
        </div>
        <p className={`text-xs leading-relaxed ${mutedText}`}>
          {isKo
            ? `보관된 스냅샷 ${rollbackCount}건 · 일괄 복구 직전 레지스트리(.reg)와 서비스 시작유형을 안전하게 되돌릴 수 있습니다.`
            : `${rollbackCount} snapshot(s) stored · Revert .reg keys & service states in one click.`}
        </p>
        <button
          type="button"
          onClick={onOpenRollbackDrawer}
          className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition-colors"
        >
          {isKo ? '롤백 관리자 열기' : 'Open Rollback Manager'}
        </button>
      </div>

      <div
        className={`p-4 rounded-xl border space-y-2.5 ${
          isLight ? 'bg-amber-50/50 border-amber-200' : 'bg-amber-950/20 border-amber-500/30'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-bold">
          <HardDrive className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{isKo ? 'WinPE EFI/BCD · 드라이버 제거' : 'WinPE EFI/BCD & Drivers'}</span>
        </div>
        <p className={`text-xs leading-relaxed ${mutedText}`}>
          {isKo
            ? `대상 ${normalizedDrive} 기준 GPT EFI 파티션 마운트·BCD 재구축 및 문제 oem*.inf 드라이버 제거를 수행합니다.`
            : `Rebuild UEFI/BIOS BCD bootloader on ${normalizedDrive} and remove problematic oem*.inf drivers.`}
        </p>
        <button
          type="button"
          onClick={onOpenWinpeBootDrawer}
          className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white cursor-pointer transition-colors"
        >
          {isKo ? '부트 · 드라이버 복구 열기' : 'Open Boot & Driver Tools'}
        </button>
      </div>

      <div
        className={`p-4 rounded-xl border space-y-2.5 ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-bold">
          <Database className="w-4 h-4 text-indigo-500 shrink-0" />
          <span>{isKo ? '오프라인 하이브 마운트 점검' : 'Offline Hive Mount Audit'}</span>
        </div>
        <p className={`text-xs leading-relaxed ${mutedText}`}>
          {isKo
            ? 'SYSTEM·SOFTWARE 오프라인 하이브를 마운트해 잠긴 부팅 설정과 손상 키를 직접 복구합니다.'
            : 'Mount offline SYSTEM/SOFTWARE registry hives to audit and repair unbootable OS keys.'}
        </p>
        <button
          type="button"
          onClick={() => void onRunHiveAudit()}
          className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer transition-colors"
        >
          {isKo ? '하이브 마운트 점검 실행' : 'Run Offline Hive Audit'}
        </button>
      </div>
    </div>
  );
};
