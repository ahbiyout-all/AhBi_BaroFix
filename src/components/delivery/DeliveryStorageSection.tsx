import React from 'react';
import { CheckCircle2, HardDrive, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type {
  DeliveryStorageDevice,
  DeliveryStorageMediaType
} from '@/services/deliveryInspectionService';

interface DeliveryStorageSectionProps {
  isKo: boolean;
  isLight: boolean;
  cardClass: string;
  mutedText: string;
  inputClass: string;
  secondaryBtnClass: string;
  sortedStorageDevices: DeliveryStorageDevice[];
  osStorageDevices: DeliveryStorageDevice[];
  extraStorageDevices: DeliveryStorageDevice[];
  excludedUsbCount: number;
  isDetectingStorage: boolean;
  onDetectStorageDevices: (silent?: boolean) => void;
  onAddStorageDevice: (isOsDisk?: boolean) => void;
  onUpdateStorageDevice: (id: string, patch: Partial<DeliveryStorageDevice>) => void;
  onSetOsDisk: (id: string) => void;
  onRemoveStorageDevice: (id: string) => void;
}

const MEDIA_TYPES: DeliveryStorageMediaType[] = [
  'NVMe SSD',
  'SATA SSD',
  'SSD',
  'HDD',
  'Unknown'
];

export const DeliveryStorageSection: React.FC<DeliveryStorageSectionProps> = ({
  isKo,
  isLight,
  cardClass,
  mutedText,
  inputClass,
  secondaryBtnClass,
  sortedStorageDevices,
  osStorageDevices,
  extraStorageDevices,
  excludedUsbCount,
  isDetectingStorage,
  onDetectStorageDevices,
  onAddStorageDevice,
  onUpdateStorageDevice,
  onSetOsDisk,
  onRemoveStorageDevice
}) => {
  const renderDriveFields = (disk: DeliveryStorageDevice, modelPlaceholder: string, letterPlaceholder: string, sizePlaceholder: string) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
      <label className="space-y-0.5 lg:col-span-2">
        <span className={`text-[10px] font-semibold ${mutedText}`}>{isKo ? '모델명' : 'Model'}</span>
        <input
          type="text"
          className={inputClass}
          value={disk.model}
          placeholder={modelPlaceholder}
          onChange={(e) => onUpdateStorageDevice(disk.id, { model: e.target.value })}
        />
      </label>
      <label className="space-y-0.5">
        <span className={`text-[10px] font-semibold ${mutedText}`}>{isKo ? '유형' : 'Type'}</span>
        <select
          className={inputClass}
          value={disk.mediaType}
          onChange={(e) =>
            onUpdateStorageDevice(disk.id, {
              mediaType: e.target.value as DeliveryStorageMediaType
            })
          }
        >
          {MEDIA_TYPES.map((mt) => (
            <option key={mt} value={mt}>{mt}</option>
          ))}
        </select>
      </label>
      <label className="space-y-0.5">
        <span className={`text-[10px] font-semibold ${mutedText}`}>{isKo ? '드라이브 문자' : 'Letters'}</span>
        <input
          type="text"
          className={`${inputClass} font-mono`}
          value={disk.driveLetters.join(', ')}
          placeholder={letterPlaceholder}
          onChange={(e) =>
            onUpdateStorageDevice(disk.id, {
              driveLetters: e.target.value
                .split(',')
                .map((s) => s.trim().toUpperCase())
                .filter(Boolean)
            })
          }
        />
      </label>
      <label className="space-y-0.5">
        <span className={`text-[10px] font-semibold ${mutedText}`}>{isKo ? '용량 / 여유 (GB)' : 'Size / Free (GB)'}</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={0}
            className={`${inputClass} font-mono tabular-nums`}
            value={disk.totalGb || ''}
            placeholder={sizePlaceholder}
            onChange={(e) =>
              onUpdateStorageDevice(disk.id, { totalGb: Number(e.target.value) || 0 })
            }
          />
          <input
            type="number"
            min={0}
            className={`${inputClass} font-mono tabular-nums`}
            value={disk.freeGb ?? ''}
            placeholder={isKo ? '여유' : 'Free'}
            onChange={(e) =>
              onUpdateStorageDevice(disk.id, {
                freeGb: e.target.value === '' ? undefined : Number(e.target.value) || 0
              })
            }
          />
        </div>
      </label>
      <label className="space-y-0.5">
        <span className={`text-[10px] font-semibold ${mutedText}`}>{isKo ? '상태 / 파티션' : 'Health / Style'}</span>
        <input
          type="text"
          className={inputClass}
          value={disk.healthStatus || ''}
          placeholder="Healthy"
          onChange={(e) => onUpdateStorageDevice(disk.id, { healthStatus: e.target.value })}
        />
      </label>
    </div>
  );

  return (
    <div
      data-testid="delivery-storage-devices-card"
      className={`p-4 rounded-2xl border space-y-3 ${cardClass}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <HardDrive className={`w-4 h-4 shrink-0 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
          <h3 className="text-sm font-bold">
            {isKo ? '저장장치 구성 · Windows 설치 디스크 별도 표시' : 'Storage Devices & OS Boot Drive'}
          </h3>
          {sortedStorageDevices.length > 0 && (
            <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
              {isKo
                ? `총 ${sortedStorageDevices.length}개 · OS ${osStorageDevices.length}개 · 추가 ${extraStorageDevices.length}개`
                : `${sortedStorageDevices.length} total · ${osStorageDevices.length} OS · ${extraStorageDevices.length} extra`}
            </span>
          )}
          <span
            data-testid="delivery-usb-excluded-badge"
            className={`text-[10px] font-semibold ${mutedText}`}
          >
            {isKo
              ? excludedUsbCount > 0
                ? `(담당자용 USB ${excludedUsbCount}개 제외됨)`
                : '(담당자용 USB 자동 제외)'
              : excludedUsbCount > 0
              ? `(${excludedUsbCount} tech USB excluded)`
              : '(Tech USB excluded)'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isDetectingStorage}
            onClick={() => onDetectStorageDevices(false)}
            className={secondaryBtnClass}
          >
            {isDetectingStorage ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{isKo ? '저장장치 자동 감지' : 'Detect Drives'}</span>
          </button>
          <button
            type="button"
            onClick={() => onAddStorageDevice(sortedStorageDevices.length === 0)}
            className={secondaryBtnClass}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isKo ? '저장장치 추가' : 'Add Drive'}</span>
          </button>
        </div>
      </div>

      {sortedStorageDevices.length === 0 ? (
        <div
          className={`p-3 rounded-xl border text-xs ${
            isLight ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-950/40 border-white/10 text-slate-400'
          }`}
        >
          {isKo
            ? '연결된 저장장치 목록이 아직 없습니다. [원클릭 검수 스캔] 또는 [저장장치 자동 감지]를 누르면 NVMe/SATA SSD/HDD가 여러 개일 때 Windows가 설치된 디스크를 별도로 구분해 표시하고 A4 보고서에 표로 출력합니다.'
            : 'No storage devices listed yet. Run Inspection Scan or click Detect Drives to highlight the Windows OS drive separately from additional data drives.'}
        </div>
      ) : (
        <div className="space-y-3">
          {osStorageDevices.length > 0 && (
            <div data-testid="delivery-os-storage-section" className="space-y-2">
              <div className={`text-[11px] font-bold flex items-center gap-1.5 ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isKo ? 'Windows 설치된 저장장치 (OS 부팅 디스크)' : 'Windows OS Boot Drive'}</span>
              </div>
              {osStorageDevices.map((disk) => (
                <div
                  key={disk.id}
                  className={`p-3 rounded-xl border space-y-2.5 ${
                    isLight
                      ? 'bg-emerald-50/55 border-emerald-400'
                      : 'bg-emerald-950/25 border-emerald-500/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`font-bold ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>
                        {isKo ? 'Windows 설치됨' : 'OS INSTALLED'}
                      </span>
                      {typeof disk.diskNumber === 'number' && (
                        <span className={`font-mono tabular-nums font-bold ${mutedText}`}>
                          · Disk {disk.diskNumber}
                        </span>
                      )}
                      {disk.hasEfiSystem && (
                        <span className={`font-mono ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                          · EFI
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveStorageDevice(disk.id)}
                      aria-label={isKo ? '저장장치 삭제' : 'Remove drive'}
                      className="p-1 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {renderDriveFields(disk, 'Samsung SSD 990 PRO 1TB', 'C:', '1000')}
                </div>
              ))}
            </div>
          )}

          {extraStorageDevices.length > 0 && (
            <div data-testid="delivery-extra-storage-section" className="space-y-2">
              <div className={`text-[11px] font-bold ${mutedText}`}>
                {isKo
                  ? `추가 저장장치 · 보조 / 데이터 디스크 (${extraStorageDevices.length}개)`
                  : `Additional Storage / Data Drives (${extraStorageDevices.length})`}
              </div>
              {extraStorageDevices.map((disk) => (
                <div
                  key={disk.id}
                  className={`p-3 rounded-xl border space-y-2.5 ${
                    isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-950/45 border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                        {isKo ? '보조 / 데이터' : 'Data / Extra'}
                      </span>
                      {typeof disk.diskNumber === 'number' && (
                        <span className={`font-mono tabular-nums font-bold ${mutedText}`}>
                          · Disk {disk.diskNumber}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSetOsDisk(disk.id)}
                        className={`px-2 py-0.5 rounded border text-[10.5px] font-semibold cursor-pointer ${
                          isLight
                            ? 'border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                            : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/40'
                        }`}
                      >
                        {isKo ? 'Windows 설치 디스크로 지정' : 'Mark as OS Drive'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveStorageDevice(disk.id)}
                        aria-label={isKo ? '저장장치 삭제' : 'Remove drive'}
                        className="p-1 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {renderDriveFields(disk, 'WD Blue 2TB HDD', 'D:', '2000')}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default DeliveryStorageSection;
