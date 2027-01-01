import React, { useMemo, useState } from 'react';
import { BUILTIN_CUSTOMER_REMARK_PRESETS } from '@/services/repairComparisonSummary';
import { copyTextWithFallback } from '@/utils/clipboard';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Eye,
  FileDown,
  FileText,
  Hash,
  History,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  ScanSearch,
  Send,
  Server,
  SlidersHorizontal,
  Store,
  Trash2,
  UserCheck,
  X,
  XCircle,
  AlertTriangle
} from 'lucide-react';
import {
  ALL_SCAN_DOMAIN_IDS,
  FullScanReport,
  runWindowsAutoScan
} from '@/services/windowsAutoScanner';
import {
  DELIVERY_BUILD_TYPE_META,
  DeliveryBuildType,
  DeliveryCheckItem,
  DeliveryCheckStatus,
  DeliveryChecklistPreset,
  DeliveryInspectionRecord,
  DeliveryLinkedScanSummary,
  DeliveryNumberKind,
  DeliveryNumberingRules,
  DeliveryOrderMeta,
  DeliveryShopProfile,
  DeliverySpecsSnapshot,
  DeliveryStorageDevice,
  DeliveryTextTemplate,
  DeliveryTextTemplateKind,
  HardwareSerialPartRow,
  advanceNumberIfMatches,
  applyBulkChecklistStatus,
  applyChecklistPreset,
  applyExcludedIdsToChecklist,
  applyScanReportToDeliveryDraft,
  buildDeliveryExportFilename,
  buildDeliveryPdfFilename,
  buildPartSerialRowsFromDeliveryData,
  clearDeliveryHistory,
  collectStorageDevicesForDelivery,
  computeDeliveryVerdict,
  createDefaultDeliveryChecklist,
  createDefaultDeliveryOrder,
  createDefaultDeliverySpecs,
  createDefaultShopProfile,
  createEmptyStorageDevice,
  deleteCustomChecklistPreset,
  deleteDeliveryRecord,
  deleteDeliveryTextTemplate,
  extractHardwarePartSerials,
  fillDefaultChecklistNotes,
  filterOutUsbStorageDevices,
  formatDeliveryCertificateHtml,
  formatDeliverySummaryText,
  formatStorageSummaryLine,
  getActiveChecklistItems,
  issueNextNumber,
  listCustomChecklistPresets,
  listDeliveryHistory,
  listDeliveryTextTemplates,
  loadDefaultRemarks,
  loadDeliveryNumberingRules,
  loadExcludedChecklistItemIds,
  loadShopProfile,
  previewNextNumber,
  restoreAllExcludedChecklistItems,
  sanitizeShopImageDataUrl,
  saveCustomChecklistPreset,
  saveDefaultRemarks,
  saveDeliveryRecord,
  saveDeliveryTextTemplate,
  saveExcludedChecklistItemIds,
  saveShopProfile,
  sortStorageDevicesOsFirst,
  toggleChecklistItemExcluded
} from '@/services/deliveryInspectionService';
import {
  printHtmlViaHiddenIframe,
  syncShopFieldsToCustomTemplateStorage
} from '@/services/printTemplateService';
import { DeliveryHistoryPanel } from '@/components/delivery/DeliveryHistoryPanel';
import { systemApi } from '@/services/systemApi';
import {
  buildDeliveryServerPayload,
  loadServerEndpoint,
  submitReportToConfiguredServer,
  type ServerEndpointConfig
} from '@/services/reportServerService';
import { ServerSyncModal } from '@/components/ServerSyncModal';
import { DeliveryNumberingRulesModal } from '@/components/delivery/DeliveryNumberingRulesModal';
import { CustomPrintTemplateModal } from '@/components/delivery/CustomPrintTemplateModal';
import { DeliveryStorageSection } from '@/components/delivery/DeliveryStorageSection';
import { DeliveryChecklistSection } from '@/components/delivery/DeliveryChecklistSection';
import {
  SHOP_PROFILE_CHANGE_EVENT,
  ShopStampSignatureUploader,
  emitShopProfileChange
} from '@/components/delivery/ShopStampSignatureUploader';
import { useAppStore } from '@/store/useAppStore';

interface DeliveryReportTabProps {
  lang: 'KO' | 'EN';
  isLight: boolean;
  latestScanReport?: FullScanReport | null;
}

const triggerTextDownload = (filename: string, content: string, mimeType: string) => {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // ignore download errors in restricted environments
  }
};

const DeliveryReportTab: React.FC<DeliveryReportTabProps> = ({
  lang,
  isLight,
  latestScanReport
}) => {
  const isKo = lang === 'KO';
  const targetDrive = useAppStore((s) => s.targetDrive);
  const setActiveTaskLock = useAppStore((s) => s.setActiveTaskLock);

  const [shop, setShop] = useState<DeliveryShopProfile>(() => loadShopProfile());
  const [order, setOrder] = useState<DeliveryOrderMeta>(() => ({
    ...createDefaultDeliveryOrder(),
    remarks: loadDefaultRemarks()
  }));
  const [specs, setSpecs] = useState<DeliverySpecsSnapshot>(() => createDefaultDeliverySpecs());
  const [storageDevices, setStorageDevices] = useState<DeliveryStorageDevice[]>([]);
  const [excludedUsbCount, setExcludedUsbCount] = useState(0);
  const [isDetectingStorage, setIsDetectingStorage] = useState(false);
  const [extractedPartSerials, setExtractedPartSerials] = useState<HardwareSerialPartRow[]>([]);
  const [boardSerial, setBoardSerial] = useState('');
  const [isExtractingSerials, setIsExtractingSerials] = useState(false);
  const [checklist, setChecklist] = useState<DeliveryCheckItem[]>(() =>
    applyExcludedIdsToChecklist(createDefaultDeliveryChecklist(), loadExcludedChecklistItemIds())
  );
  const [savedExcludedIds, setSavedExcludedIds] = useState<string[]>(() =>
    loadExcludedChecklistItemIds()
  );
  const [linkedScan, setLinkedScan] = useState<DeliveryLinkedScanSummary | null>(null);
  const [history, setHistory] = useState<DeliveryInspectionRecord[]>(() => listDeliveryHistory());
  const [showHistory, setShowHistory] = useState(false);
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgressPct, setScanProgressPct] = useState(0);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const noticeTimerRef = React.useRef<number | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [customPresets, setCustomPresets] = useState<DeliveryChecklistPreset[]>(() =>
    listCustomChecklistPresets()
  );
  const [presetOnlyPending, setPresetOnlyPending] = useState(false);
  const [showSavePresetForm, setShowSavePresetForm] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [bulkStatus, setBulkStatus] = useState<DeliveryCheckStatus>('pass');
  const [bulkScope, setBulkScope] = useState<'pending' | 'all'>('pending');
  const [savedDefaultRemarks, setSavedDefaultRemarks] = useState<string>(() => loadDefaultRemarks());
  const [textTemplates, setTextTemplates] = useState<DeliveryTextTemplate[]>(() =>
    listDeliveryTextTemplates()
  );
  const [saveTplKind, setSaveTplKind] = useState<DeliveryTextTemplateKind | null>(null);
  const [newTplLabel, setNewTplLabel] = useState('');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [isSendingServer, setIsSendingServer] = useState(false);
  const [showServerModal, setShowServerModal] = useState(false);
  const [serverConfig, setServerConfig] = useState<ServerEndpointConfig>(() => loadServerEndpoint());
  const [isInstalledEdition, setIsInstalledEdition] = useState(false);
  const [numberingRules, setNumberingRules] = useState<DeliveryNumberingRules>(() =>
    loadDeliveryNumberingRules()
  );
  const [showNumberingModal, setShowNumberingModal] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);

  React.useEffect(() => {
    void systemApi.getAppEdition().then((ed) => setIsInstalledEdition(Boolean(ed?.isInstalledEdition)));
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    const onProfileChange = () => setShop(loadShopProfile());
    window.addEventListener(SHOP_PROFILE_CHANGE_EVENT, onProfileChange);
    return () => window.removeEventListener(SHOP_PROFILE_CHANGE_EVENT, onProfileChange);
  }, []);

  React.useEffect(() => {
    if (!showPreviewModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPreviewModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPreviewModal]);

  const verdict = useMemo(() => computeDeliveryVerdict(checklist), [checklist]);
  const activeChecklist = useMemo(() => getActiveChecklistItems(checklist), [checklist]);
  const excludedChecklist = useMemo(
    () => checklist.filter((item) => Boolean(item.excluded)),
    [checklist]
  );
  const sortedStorageDevices = useMemo(
    () => sortStorageDevicesOsFirst(filterOutUsbStorageDevices(storageDevices)),
    [storageDevices]
  );
  const osStorageDevices = useMemo(
    () => sortedStorageDevices.filter((d) => d.isOsDisk),
    [sortedStorageDevices]
  );
  const extraStorageDevices = useMemo(
    () => sortedStorageDevices.filter((d) => !d.isOsDisk),
    [sortedStorageDevices]
  );

  const cardClass = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/75 border-white/10 text-slate-100';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const inputClass = isLight
    ? 'w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40'
    : 'w-full px-3 py-1.5 rounded-lg border border-white/15 bg-slate-950/60 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400/40';
  const secondaryBtnClass = isLight
    ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed'
    : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed';

  const flashNotice = (kind: 'ok' | 'err', text: string) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setNotice({ kind, text });
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const handleSaveShop = () => {
    const saved = saveShopProfile(shop);
    setShop(saved);
    syncShopFieldsToCustomTemplateStorage(saved);
    emitShopProfileChange(saved);
    flashNotice(
      'ok',
      isKo ? '판매점 기본 정보가 저장되고 인쇄 템플릿에도 반영되었습니다.' : 'Shop profile saved and synced to print templates.'
    );
  };

  const handleShopImageChange = (kind: 'stamp' | 'signature', nextDataUrl: string | undefined) => {
    const nextShop: DeliveryShopProfile =
      kind === 'stamp'
        ? { ...shop, stampImageDataUrl: nextDataUrl }
        : { ...shop, signatureImageDataUrl: nextDataUrl };
    const saved = saveShopProfile(nextShop);
    setShop(saved);
    emitShopProfileChange(saved);
    flashNotice(
      'ok',
      nextDataUrl
        ? kind === 'stamp'
          ? isKo
            ? '매장 도장 이미지를 등록하고 기본값으로 저장했습니다.'
            : 'Shop stamp image saved.'
          : isKo
          ? '담당자 사인 이미지를 등록하고 기본값으로 저장했습니다.'
          : 'Signature image saved.'
        : kind === 'stamp'
        ? isKo
          ? '등록된 매장 도장 이미지를 삭제했습니다.'
          : 'Removed shop stamp image.'
        : isKo
        ? '등록된 담당자 사인 이미지를 삭제했습니다.'
        : 'Removed signature image.'
    );
  };

  const handleIssueNumber = (kind: DeliveryNumberKind) => {
    const issued = issueNextNumber(kind);
    const updatedRules = loadDeliveryNumberingRules();
    setNumberingRules(updatedRules);
    setOrder((prev) =>
      kind === 'certificate' ? { ...prev, certificateNo: issued } : { ...prev, orderNo: issued }
    );
    flashNotice(
      'ok',
      kind === 'certificate'
        ? isKo
          ? `새 문서번호(${issued})를 발급했습니다.`
          : `Issued new certificate no. (${issued}).`
        : isKo
        ? `새 주문번호(${issued})를 발급했습니다.`
        : `Issued new order no. (${issued}).`
    );
  };

  const handleIssueAllNumbers = () => {
    const certNo = issueNextNumber('certificate');
    const latestRules = loadDeliveryNumberingRules();
    const orderNo = latestRules.order.enabled ? issueNextNumber('order') : order.orderNo;
    setNumberingRules(loadDeliveryNumberingRules());
    setOrder((prev) => ({
      ...prev,
      certificateNo: certNo,
      orderNo
    }));
    flashNotice(
      'ok',
      latestRules.order.enabled
        ? isKo
          ? `매장 규칙에 따라 문서번호(${certNo}) · 주문번호(${orderNo})를 재발급했습니다.`
          : `Issued certificate (${certNo}) & order (${orderNo}).`
        : isKo
        ? `매장 규칙에 따라 새 문서번호(${certNo})를 재발급했습니다.`
        : `Issued new certificate no. (${certNo}).`
    );
  };

  const handleNumberingRulesSaved = (
    savedRules: DeliveryNumberingRules,
    options?: { applyNow?: boolean }
  ) => {
    setNumberingRules(savedRules);
    if (options?.applyNow) {
      setOrder((prev) => ({
        ...prev,
        certificateNo: previewNextNumber('certificate', savedRules.certificate),
        orderNo: savedRules.order.enabled
          ? previewNextNumber('order', savedRules.order)
          : prev.orderNo
      }));
    }
    flashNotice(
      'ok',
      options?.applyNow
        ? isKo
          ? '문서번호 · 주문번호 규칙을 저장하고 현재 검수서에 적용했습니다.'
          : 'Saved numbering rules and applied them to the current draft.'
        : isKo
        ? '문서번호 · 주문번호 규칙을 저장했습니다.'
        : 'Saved numbering rules.'
    );
  };

  const syncStorageDerivedFields = (devices: DeliveryStorageDevice[]) => {
    const summaryLine = formatStorageSummaryLine(devices, isKo);
    if (summaryLine) {
      setSpecs((prev) => ({ ...prev, storageSummary: summaryLine }));
    }
    if (devices.length > 0) {
      const osDisk = devices.find((d) => d.isOsDisk);
      const extraCount = devices.filter((d) => !d.isOsDisk).length;
      const measured = osDisk
        ? isKo
          ? `OS: ${osDisk.model || osDisk.mediaType}${
              osDisk.driveLetters.length ? ` (${osDisk.driveLetters.join(',')})` : ''
            }${extraCount > 0 ? ` · 추가 ${extraCount}개` : ''}`
          : `OS: ${osDisk.model || osDisk.mediaType}${
              osDisk.driveLetters.length ? ` (${osDisk.driveLetters.join(',')})` : ''
            }${extraCount > 0 ? ` · +${extraCount} extra` : ''}`
        : isKo
        ? `총 ${devices.length}개 연결됨`
        : `${devices.length} drive(s)`;
      setChecklist((prev) =>
        prev.map((item) => (item.id === 'hw_storage' ? { ...item, autoMeasured: measured } : item))
      );
    }
  };

  const handleDetectStorageDevices = async (silent: boolean = false) => {
    if (isDetectingStorage) return;
    setIsDetectingStorage(true);
    try {
      const { devices, source, excludedUsbCount: skippedUsb } =
        await collectStorageDevicesForDelivery(targetDrive);
      setExcludedUsbCount(skippedUsb);
      if (devices.length > 0) {
        setStorageDevices(devices);
        syncStorageDerivedFields(devices);
        if (!silent) {
          const osCount = devices.filter((d) => d.isOsDisk).length;
          const usbNoteKo = skippedUsb > 0 ? ` · 담당자용 USB ${skippedUsb}개 제외` : '';
          const usbNoteEn = skippedUsb > 0 ? ` · ${skippedUsb} USB excluded` : '';
          flashNotice(
            'ok',
            isKo
              ? `저장장치 ${devices.length}개 감지 완료 (Windows 설치 디스크 ${osCount}개 구분${usbNoteKo}${
                  source === 'preview' ? ' · 미리보기' : ''
                }).`
              : `Detected ${devices.length} storage device(s) (${osCount} OS disk${usbNoteEn}${
                  source === 'preview' ? ' · preview' : ''
                }).`
          );
        }
      } else if (!silent) {
        flashNotice(
          'err',
          isKo
            ? skippedUsb > 0
              ? `내장 저장장치를 감지하지 못했습니다. (담당자용 USB ${skippedUsb}개 제외됨) [저장장치 추가]로 직접 입력해 주세요.`
              : '저장장치를 자동 감지하지 못했습니다. [저장장치 추가]로 직접 입력해 주세요.'
            : 'No internal storage devices detected. Add drives manually.'
        );
      }
    } finally {
      setIsDetectingStorage(false);
    }
  };

  const handleUpdateStorageDevice = (
    id: string,
    patch: Partial<DeliveryStorageDevice>
  ) => {
    setStorageDevices((prev) => {
      const next = prev.map((d) => (d.id === id ? { ...d, ...patch } : d));
      syncStorageDerivedFields(next);
      return next;
    });
  };

  const handleSetOsDisk = (id: string) => {
    setStorageDevices((prev) => {
      const next = prev.map((d) => ({ ...d, isOsDisk: d.id === id }));
      syncStorageDerivedFields(next);
      return next;
    });
    flashNotice(
      'ok',
      isKo ? '선택한 저장장치를 Windows 설치 디스크로 지정했습니다.' : 'Updated OS boot drive designation.'
    );
  };

  const handleAddStorageDevice = (isOsDisk: boolean = false) => {
    setStorageDevices((prev) => {
      const next = [
        ...prev.map((d) => (isOsDisk ? { ...d, isOsDisk: false } : d)),
        createEmptyStorageDevice(isOsDisk)
      ];
      return next;
    });
  };

  const handleRemoveStorageDevice = (id: string) => {
    setStorageDevices((prev) => {
      const next = prev.filter((d) => d.id !== id);
      syncStorageDerivedFields(next);
      return next;
    });
  };

  const applyReport = (report: FullScanReport) => {
    const applied = applyScanReportToDeliveryDraft(checklist, report);
    setSpecs((prev) => {
      const nextSpecs =
        storageDevices.length > 0
          ? { ...applied.specs, storageSummary: formatStorageSummaryLine(storageDevices, isKo) }
          : applied.specs;
      const effectiveBoardSerial = boardSerial || prev.boardSerial;
      return effectiveBoardSerial
        ? { ...nextSpecs, boardSerial: effectiveBoardSerial }
        : nextSpecs;
    });
    setChecklist(applied.checklist);
    setLinkedScan(applied.linkedScan);
    flashNotice(
      'ok',
      isKo
        ? `자동 진단 결과(${report.overallHealthScore}/100점)와 PC 사양을 검수서에 반영했습니다.`
        : `Imported scan result (${report.overallHealthScore}/100) and PC specifications.`
    );
  };

  const handleExtractHardwareSerials = async () => {
    if (isExtractingSerials) return;
    setIsExtractingSerials(true);
    try {
      const hw = await extractHardwarePartSerials(targetDrive, isKo);
      if (hw.parts.length > 0) {
        setExtractedPartSerials(hw.parts);
      }
      if (hw.boardSerial || hw.biosSerial) {
        setBoardSerial(hw.boardSerial || hw.biosSerial);
      }
      if (hw.storageDevices.length > 0) {
        setStorageDevices(hw.storageDevices);
        setExcludedUsbCount(hw.excludedUsbCount);
        syncStorageDerivedFields(hw.storageDevices);
      }
      setSpecs((prev) => ({
        ...prev,
        ...(hw.specsPatch.cpuModel ? { cpuModel: hw.specsPatch.cpuModel } : {}),
        ...(hw.specsPatch.boardModel ? { boardModel: hw.specsPatch.boardModel } : {}),
        ...((hw.boardSerial || hw.biosSerial) ? { boardSerial: hw.boardSerial || hw.biosSerial } : {}),
        ...(hw.specsPatch.biosVersion ? { biosVersion: hw.specsPatch.biosVersion } : {}),
        ...(hw.specsPatch.ramSummary ? { ramSummary: hw.specsPatch.ramSummary } : {}),
        ...(hw.specsPatch.gpuSummary ? { gpuSummary: hw.specsPatch.gpuSummary } : {}),
        ...(hw.specsPatch.storageSummary ? { storageSummary: hw.specsPatch.storageSummary } : {})
      }));
      const serialHits = hw.parts.filter((p) => p.serialNo.trim().length > 0).length;
      flashNotice(
        'ok',
        isKo
          ? `부품 ${hw.parts.length}종 사양 · 시리얼 ${serialHits}건(보드·RAM·SSD)을 추출했습니다.`
          : `Extracted ${hw.parts.length} specs and ${serialHits} hardware serial(s).`
      );
    } catch {
      flashNotice('err', isKo ? '하드웨어 S/N 추출에 실패했습니다.' : 'Failed to extract hardware serials.');
    } finally {
      setIsExtractingSerials(false);
    }
  };

  const handleRunQuickDeliveryScan = async () => {
    if (isScanning) return;
    setIsScanning(true);
    setScanProgressPct(5);
    setActiveTaskLock({
      source: 'diagnostics',
      labelKo: '출고 검수 자동 진단 실행 중',
      labelEn: 'Running Delivery Inspection Scan',
      detailKo: '사양·부품 S/N 수집 및 8대 영역 이상 여부를 확인하고 있습니다.',
      detailEn: 'Collecting PC specs, S/Ns, and checking all 8 domains.',
      progress: 5,
      cancellable: false
    });
    try {
      const [result, hwRes] = await Promise.all([
        runWindowsAutoScan(
          ALL_SCAN_DOMAIN_IDS,
          (prog) => {
            const pct =
              typeof prog?.percent === 'number'
                ? prog.percent
                : Math.min(95, Math.round((prog.completedCount / Math.max(1, prog.totalCount)) * 100));
            setScanProgressPct(pct);
            setActiveTaskLock({
              source: 'diagnostics',
              labelKo: '출고 검수 자동 진단 실행 중',
              labelEn: 'Running Delivery Inspection Scan',
              progress: pct,
              cancellable: false
            });
          },
          undefined,
          new Set(),
          'quick',
          undefined,
          targetDrive
        ),
        extractHardwarePartSerials(targetDrive, isKo)
      ]);
      const applied = applyScanReportToDeliveryDraft(checklist, result);
      let nextSpecs = applied.specs;
      let nextChecklist = applied.checklist;
      if (hwRes.parts.length > 0) {
        setExtractedPartSerials(hwRes.parts);
      }
      const resolvedBoardSerial = hwRes.boardSerial || hwRes.biosSerial;
      if (resolvedBoardSerial) {
        setBoardSerial(resolvedBoardSerial);
      }
      setExcludedUsbCount(hwRes.excludedUsbCount);
      if (hwRes.storageDevices.length > 0) {
        setStorageDevices(hwRes.storageDevices);
        nextSpecs = {
          ...nextSpecs,
          storageSummary: formatStorageSummaryLine(hwRes.storageDevices, isKo)
        };
        const osDisk = hwRes.storageDevices.find((d) => d.isOsDisk);
        const extraCount = hwRes.storageDevices.filter((d) => !d.isOsDisk).length;
        if (osDisk) {
          nextChecklist = applied.checklist.map((item) =>
            item.id === 'hw_storage'
              ? {
                  ...item,
                  autoMeasured: isKo
                    ? `OS: ${osDisk.model || osDisk.mediaType}${
                        osDisk.driveLetters.length ? ` (${osDisk.driveLetters.join(',')})` : ''
                      }${extraCount > 0 ? ` · 추가 ${extraCount}개` : ''}`
                    : `OS: ${osDisk.model || osDisk.mediaType}${
                        osDisk.driveLetters.length ? ` (${osDisk.driveLetters.join(',')})` : ''
                      }${extraCount > 0 ? ` · +${extraCount} extra` : ''}`
                }
              : item
          );
        }
      }
      if (resolvedBoardSerial) {
        nextSpecs = {
          ...nextSpecs,
          boardSerial: resolvedBoardSerial
        };
      }
      setSpecs(nextSpecs);
      setChecklist(nextChecklist);
      setLinkedScan(applied.linkedScan);
      flashNotice(
        'ok',
        isKo
          ? `출고 검수 스캔(${result.overallHealthScore}/100점) 및 저장장치 ${hwRes.storageDevices.length}개·시리얼 감지를 반영했습니다.${
              hwRes.excludedUsbCount > 0 ? ` (담당자용 USB ${hwRes.excludedUsbCount}개 제외)` : ''
            }`
          : `Completed inspection scan (${result.overallHealthScore}/100) and detected ${hwRes.storageDevices.length} drive(s).`
      );
    } catch {
      flashNotice(
        'err',
        isKo ? '출고 검수 스캔 중 오류가 발생했습니다.' : 'Delivery inspection scan failed.'
      );
    } finally {
      setIsScanning(false);
      setScanProgressPct(0);
      setActiveTaskLock(null);
    }
  };

  const handleSetItemStatus = (id: string, status: DeliveryCheckStatus) => {
    setChecklist((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  const handleSetItemNote = (id: string, note: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, note: note.slice(0, 140) } : item))
    );
  };

  const statusShortLabel = (status: DeliveryCheckStatus): string => {
    switch (status) {
      case 'pass':
        return isKo ? '정상' : 'PASS';
      case 'fail':
        return isKo ? '불량/조치필요' : 'FAIL';
      case 'na':
        return isKo ? '해당없음' : 'N/A';
      default:
        return isKo ? '대기(미확인)' : 'PENDING';
    }
  };

  const handleApplyBulkStatus = (
    overrideStatus?: DeliveryCheckStatus,
    overrideScope?: 'pending' | 'all'
  ) => {
    const targetStatus = overrideStatus ?? bulkStatus;
    const scope = overrideScope ?? bulkScope;
    const { checklist: next, changedCount } = applyBulkChecklistStatus(
      checklist,
      targetStatus,
      scope
    );
    setChecklist(next);
    const scopeLabel =
      scope === 'pending' ? (isKo ? '미확인 항목' : 'pending items') : isKo ? '전체 항목' : 'all items';
    if (changedCount === 0) {
      flashNotice(
        'ok',
        isKo
          ? `변경할 ${scopeLabel}이 없습니다.`
          : `No ${scopeLabel} needed updating.`
      );
      return;
    }
    flashNotice(
      'ok',
      isKo
        ? `${scopeLabel} ${changedCount}건을 '${statusShortLabel(targetStatus)}' 상태로 일괄 변경했습니다.`
        : `Updated ${changedCount} ${scopeLabel} to ${statusShortLabel(targetStatus)}.`
    );
  };

  const handleApplyPreset = (preset: DeliveryChecklistPreset) => {
    const { checklist: next, changedCount } = applyChecklistPreset(checklist, preset, {
      onlyPending: presetOnlyPending
    });
    setChecklist(next);
    if (!presetOnlyPending && preset.buildType) {
      setOrder((prev) => ({ ...prev, buildType: preset.buildType! }));
    }
    const presetName = isKo ? preset.nameKo : preset.nameEn;
    flashNotice(
      'ok',
      isKo
        ? `프리셋 [${presetName}] 적용 완료 (${changedCount}개 항목 변경${presetOnlyPending ? ' · 미확인만' : ''}).`
        : `Applied preset [${presetName}] (${changedCount} updated${presetOnlyPending ? ' · pending only' : ''}).`
    );
  };

  const handleSaveCustomPreset = () => {
    const saved = saveCustomChecklistPreset(newPresetName, checklist, order.buildType);
    if (!saved) {
      flashNotice(
        'err',
        isKo ? '프리셋 이름을 입력해 주세요.' : 'Please enter a preset name.'
      );
      return;
    }
    setCustomPresets(listCustomChecklistPresets());
    setNewPresetName('');
    setShowSavePresetForm(false);
    flashNotice(
      'ok',
      isKo
        ? `현재 체크리스트 상태를 [${saved.nameKo}] 프리셋으로 저장했습니다.`
        : `Saved custom preset [${saved.nameEn}].`
    );
  };

  const handleDeleteCustomPreset = (id: string, name: string) => {
    const next = deleteCustomChecklistPreset(id);
    setCustomPresets(next);
    flashNotice(
      'ok',
      isKo ? `사용자 프리셋 [${name}]을(를) 삭제했습니다.` : `Deleted preset [${name}].`
    );
  };

  const handleFillDefaultNotes = () => {
    const { checklist: next, filledCount } = fillDefaultChecklistNotes(checklist, isKo, true);
    setChecklist(next);
    if (filledCount === 0) {
      flashNotice(
        'ok',
        isKo
          ? '채울 빈 메모 항목이 없습니다. (불량 항목 및 기존 메모는 유지됨)'
          : 'No empty notes to fill (existing notes & FAIL items preserved).'
      );
      return;
    }
    flashNotice(
      'ok',
      isKo
        ? `빈 메모 ${filledCount}개 항목에 자주 쓰는 대표 문구를 채웠습니다.`
        : `Filled ${filledCount} empty note(s) with standard presets.`
    );
  };

  const handleSaveDefaultRemarks = () => {
    const saved = saveDefaultRemarks(order.remarks);
    setSavedDefaultRemarks(saved);
    setOrder((prev) => ({ ...prev, remarks: saved }));
    flashNotice(
      'ok',
      saved
        ? isKo
          ? '특이사항 · 고객 안내 메모를 기본 문구로 저장했습니다. (새 검수서에 자동 적용)'
          : 'Saved default remarks for future delivery drafts.'
        : isKo
        ? '저장된 기본 특이사항 문구를 비웠습니다.'
        : 'Cleared saved default remarks.'
    );
  };

  const handleSaveWarrantyTerms = () => {
    const saved = saveShopProfile(shop);
    setShop(saved);
    flashNotice(
      'ok',
      isKo
        ? '무상 보증 및 A/S 안내 문구를 기본값으로 저장했습니다.'
        : 'Saved default warranty & A/S terms.'
    );
  };

  const handleRestoreWarrantyTerms = () => {
    const defaults = createDefaultShopProfile();
    const next = isKo
      ? { ...shop, warrantyTermsKo: defaults.warrantyTermsKo }
      : { ...shop, warrantyTermsEn: defaults.warrantyTermsEn };
    setShop(next);
    flashNotice(
      'ok',
      isKo ? '기본 보증 안내 문구로 복원했습니다. 유지하려면 [기본 문구 저장]을 눌러주세요.' : 'Restored factory warranty text.'
    );
  };

  const handleSaveTextTemplate = (kind: DeliveryTextTemplateKind) => {
    const content =
      kind === 'remarks' ? order.remarks : isKo ? shop.warrantyTermsKo : shop.warrantyTermsEn;
    if (!content.trim()) {
      flashNotice(
        'err',
        isKo ? '저장할 문구를 먼저 입력해 주세요.' : 'Enter text before saving a template.'
      );
      return;
    }
    const saved = saveDeliveryTextTemplate(kind, newTplLabel, content);
    if (!saved) {
      flashNotice(
        'err',
        isKo ? '상용구 이름을 입력해 주세요.' : 'Please enter a template name.'
      );
      return;
    }
    setTextTemplates(listDeliveryTextTemplates());
    setSaveTplKind(null);
    setNewTplLabel('');
    flashNotice(
      'ok',
      isKo
        ? `상용구 [${saved.label}]을(를) 저장했습니다.`
        : `Saved template [${saved.label}].`
    );
  };

  const handleApplyTextTemplate = (tpl: DeliveryTextTemplate) => {
    if (tpl.kind === 'remarks') {
      setOrder((prev) => ({ ...prev, remarks: tpl.content }));
    } else {
      setShop((prev) =>
        isKo ? { ...prev, warrantyTermsKo: tpl.content } : { ...prev, warrantyTermsEn: tpl.content }
      );
    }
    flashNotice(
      'ok',
      isKo ? `상용구 [${tpl.label}]을(를) 적용했습니다.` : `Applied template [${tpl.label}].`
    );
  };

  const handleDeleteTextTemplate = (id: string, label: string) => {
    setTextTemplates(deleteDeliveryTextTemplate(id));
    flashNotice(
      'ok',
      isKo ? `상용구 [${label}]을(를) 삭제했습니다.` : `Deleted template [${label}].`
    );
  };

  const handleToggleItemExcluded = (id: string, label: string, excluded?: boolean) => {
    setChecklist((prev) => toggleChecklistItemExcluded(prev, id, excluded));
    flashNotice(
      'ok',
      excluded === false
        ? isKo
          ? `[${label}] 항목을 체크리스트에 다시 포함했습니다.`
          : `Restored [${label}] to the checklist.`
        : isKo
        ? `[${label}] 항목을 검수·출력 대상에서 제외했습니다.`
        : `Excluded [${label}] from inspection and printouts.`
    );
  };

  const handleRestoreAllExcluded = () => {
    setChecklist((prev) => restoreAllExcludedChecklistItems(prev));
    flashNotice(
      'ok',
      isKo ? '제외했던 모든 항목을 다시 포함했습니다.' : 'Restored all excluded checklist items.'
    );
  };

  const handleSaveExcludedDefaults = (idsOverride?: string[]) => {
    const ids = idsOverride ?? checklist.filter((i) => i.excluded).map((i) => i.id);
    const saved = saveExcludedChecklistItemIds(ids);
    setSavedExcludedIds(saved);
    flashNotice(
      'ok',
      saved.length > 0
        ? isKo
          ? `제외 항목 ${saved.length}개를 기본 설정으로 저장했습니다. (새 검수서에 자동 적용)`
          : `Saved ${saved.length} excluded item(s) as default.`
        : isKo
        ? '저장된 제외 항목 기본 설정을 해제했습니다.'
        : 'Cleared saved excluded item defaults.'
    );
  };

  const handleResetDraft = () => {
    const rules = loadDeliveryNumberingRules();
    setNumberingRules(rules);
    setOrder({
      ...createDefaultDeliveryOrder(),
      remarks: loadDefaultRemarks()
    });
    setSpecs(createDefaultDeliverySpecs());
    setStorageDevices([]);
    setExtractedPartSerials([]);
    setBoardSerial('');
    setExcludedUsbCount(0);
    setChecklist(
      applyExcludedIdsToChecklist(createDefaultDeliveryChecklist(), loadExcludedChecklistItemIds())
    );
    setLinkedScan(null);
    flashNotice('ok', isKo ? '새 출고 검수서를 초기화했습니다.' : 'Started a new delivery draft.');
  };

  const buildCurrentPayload = () => ({
    shop,
    order,
    specs,
    storageDevices: sortedStorageDevices,
    checklist,
    verdict,
    linkedScan
  });

  const handleSaveRecord = () => {
    const saved = saveDeliveryRecord({
      shop,
      order,
      specs,
      storageDevices: sortedStorageDevices,
      checklist,
      linkedScan
    });
    const advancedCert = advanceNumberIfMatches('certificate', order.certificateNo);
    const advancedOrder = advanceNumberIfMatches('order', order.orderNo);
    if (advancedCert || advancedOrder) {
      setNumberingRules(loadDeliveryNumberingRules());
    }
    setHistory(listDeliveryHistory());
    flashNotice(
      'ok',
      isKo
        ? `출고 검수서(${saved.order.certificateNo})가 이력에 저장되었습니다.`
        : `Saved delivery certificate (${saved.order.certificateNo}).`
    );
  };

  const handleLoadHistoryRecord = (rec: DeliveryInspectionRecord) => {
    setShop({
      ...rec.shop,
      stampImageDataUrl: sanitizeShopImageDataUrl(rec.shop?.stampImageDataUrl),
      signatureImageDataUrl: sanitizeShopImageDataUrl(rec.shop?.signatureImageDataUrl)
    });
    setOrder(rec.order);
    setSpecs(rec.specs);
    setStorageDevices(rec.storageDevices || []);
    setExtractedPartSerials([]);
    setBoardSerial(rec.specs?.boardSerial || '');
    setExcludedUsbCount(0);
    setChecklist(rec.checklist);
    setLinkedScan(rec.linkedScan || null);
    setShowHistory(false);
    flashNotice(
      'ok',
      isKo
        ? `이력(${rec.order.certificateNo})을 불러왔습니다.`
        : `Loaded certificate ${rec.order.certificateNo}.`
    );
  };

  const handleReprintHistoryRecord = (rec: DeliveryInspectionRecord) => {
    const html = formatDeliveryCertificateHtml(
      {
        shop: {
          ...rec.shop,
          stampImageDataUrl: sanitizeShopImageDataUrl(rec.shop?.stampImageDataUrl),
          signatureImageDataUrl: sanitizeShopImageDataUrl(rec.shop?.signatureImageDataUrl)
        },
        order: rec.order,
        specs: rec.specs,
        storageDevices: rec.storageDevices || [],
        checklist: rec.checklist,
        linkedScan: rec.linkedScan || null,
        verdict: rec.verdict
      },
      isKo
    );
    const printed = printHtmlViaHiddenIframe(html);
    if (printed) {
      flashNotice(
        'ok',
        isKo
          ? `이력(${rec.order.certificateNo}) 인쇄 창을 열었습니다.`
          : `Opened print dialog for ${rec.order.certificateNo}.`
      );
    } else {
      const filename = buildDeliveryExportFilename(
        rec.order,
        'html',
        isKo,
        { shopName: rec.shop?.shopName || shop.shopName, format: 'A4' },
        numberingRules.filenameRule
      );
      triggerTextDownload(filename, html, 'text/html;charset=utf-8');
      flashNotice(
        'ok',
        isKo
          ? `직접 인쇄를 지원하지 않아 HTML(${rec.order.certificateNo})로 저장했습니다.`
          : `Saved HTML certificate (${rec.order.certificateNo}).`
      );
    }
  };

  const handleDeleteHistoryRecord = (id: string) => {
    const next = deleteDeliveryRecord(id);
    setHistory(next);
  };

  const handleClearHistory = () => {
    clearDeliveryHistory();
    setHistory([]);
    setConfirmClearHistory(false);
    flashNotice('ok', isKo ? '출고 검수 이력을 비웠습니다.' : 'Cleared delivery history.');
  };

  const handleExportHtml = () => {
    const html = formatDeliveryCertificateHtml(buildCurrentPayload(), isKo);
    const filename = buildDeliveryExportFilename(
      order,
      'html',
      isKo,
      { shopName: shop.shopName, format: 'A4' },
      numberingRules.filenameRule
    );
    triggerTextDownload(filename, html, 'text/html;charset=utf-8');
    flashNotice('ok', isKo ? '인쇄용 HTML 출고 검수서를 저장했습니다.' : 'Saved HTML certificate.');
  };

  const handleExportText = () => {
    const txt = formatDeliverySummaryText(buildCurrentPayload(), isKo);
    const filename = buildDeliveryExportFilename(
      order,
      'txt',
      isKo,
      { shopName: shop.shopName, format: 'A4' },
      numberingRules.filenameRule
    );
    triggerTextDownload(filename, txt, 'text/plain;charset=utf-8');
    flashNotice('ok', isKo ? '고객 전달용 요약 텍스트를 저장했습니다.' : 'Saved text summary.');
  };

  const handleCopySummary = async () => {
    const txt = formatDeliverySummaryText(buildCurrentPayload(), isKo);
    const ok = await copyTextWithFallback(txt);
    if (ok) {
      flashNotice('ok', isKo ? '고객 전달용 요약을 클립보드에 복사했습니다.' : 'Summary copied.');
    } else {
      flashNotice('err', isKo ? '클립보드 복사에 실패했습니다.' : 'Clipboard copy failed.');
    }
  };

  const handlePrintCertificate = () => {
    const html = formatDeliveryCertificateHtml(buildCurrentPayload(), isKo);
    const printed = printHtmlViaHiddenIframe(html);
    if (!printed) {
      handleExportHtml();
      return;
    }
    // Automatically keep an audit copy in local history when printing
    saveDeliveryRecord({
      shop,
      order,
      specs,
      storageDevices: sortedStorageDevices,
      checklist,
      linkedScan
    });
    setHistory(listDeliveryHistory());
  };

  const handleOpenPreview = () => {
    const html = formatDeliveryCertificateHtml(buildCurrentPayload(), isKo);
    setPreviewHtml(html);
    setShowPreviewModal(true);
  };

  const handleExportPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const html = formatDeliveryCertificateHtml(buildCurrentPayload(), isKo);
      const filename = buildDeliveryPdfFilename(
        order,
        isKo,
        { shopName: shop.shopName, format: 'A4' },
        numberingRules.filenameRule
      );
      const result = await systemApi.exportHtmlToPdf(filename, html);
      if (result.canceled) {
        return;
      }
      if (result.success) {
        saveDeliveryRecord({
          shop,
          order,
          specs,
          storageDevices: sortedStorageDevices,
          checklist,
          linkedScan
        });
        setHistory(listDeliveryHistory());
        const savedLabel = result.path ? result.path.split(/[\\/]/).pop() || filename : filename;
        flashNotice(
          'ok',
          isKo
            ? `PDF 출고 검수서를 저장했습니다. (${savedLabel})`
            : `Saved PDF certificate (${savedLabel}).`
        );
        return;
      }
      if (result.fallbackToPrint) {
        handlePrintCertificate();
        flashNotice(
          'ok',
          isKo
            ? '인쇄 창이 열렸습니다. 대상 프린터에서 [PDF로 저장]을 선택해 주세요.'
            : 'Print dialog opened. Choose "Save as PDF" as the destination.'
        );
        return;
      }
      flashNotice(
        'err',
        result.error || (isKo ? 'PDF 내보내기에 실패했습니다.' : 'Failed to export PDF.')
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleSendToServer = async () => {
    const cfg = loadServerEndpoint();
    setServerConfig(cfg);
    if (!cfg.host.trim()) {
      setShowServerModal(true);
      flashNotice(
        'err',
        isKo ? '먼저 전송할 서버 IP 주소를 입력하고 저장해 주세요.' : 'Please configure and save the server IP first.'
      );
      return;
    }
    if (isSendingServer) return;
    setIsSendingServer(true);
    try {
      const payload = buildDeliveryServerPayload(buildCurrentPayload(), isKo, cfg.senderLabel);
      const res = await submitReportToConfiguredServer(payload, cfg);
      if (res.success) {
        const statusTxt =
          res.status === 'duplicate'
            ? isKo
              ? '동일 보고서가 이미 서버에 보관되어 있습니다. (중복 방지)'
              : 'Identical report already exists on server.'
            : res.status === 'updated'
            ? isKo
              ? `서버 보고서를 개정(r${res.revision ?? 2})하여 업데이트했습니다.`
              : `Updated existing report on server (r${res.revision ?? 2}).`
            : isKo
            ? `서버(${cfg.host})로 출고 검수서를 전송했습니다.`
            : `Sent delivery report to server (${cfg.host}).`;
        flashNotice('ok', statusTxt);
      } else {
        flashNotice(
          'err',
          res.queued
            ? isKo
              ? `전송 실패 — 대기열에 보관했습니다. (${res.error})`
              : `Send failed — saved to retry queue. (${res.error})`
            : res.error || (isKo ? '서버 전송에 실패했습니다.' : 'Failed to send to server.')
        );
      }
    } finally {
      setIsSendingServer(false);
    }
  };

  const verdictBadge = (() => {
    if (verdict.verdict === 'pass') {
      return {
        label: isKo ? '출고 적합 · 이상 없음' : 'PASSED · Ready',
        cls: isLight
          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
          : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300',
        icon: <CheckCircle2 className="w-4 h-4 shrink-0" />
      };
    }
    if (verdict.verdict === 'fail') {
      return {
        label: isKo ? '출고 보류 · 조치 필요' : 'HOLD · Action Needed',
        cls: isLight
          ? 'bg-rose-50 border-rose-300 text-rose-800'
          : 'bg-rose-950/50 border-rose-500/40 text-rose-300',
        icon: <XCircle className="w-4 h-4 shrink-0" />
      };
    }
    return {
      label: isKo ? `검수 중 (${verdict.pendingCount}항목 남음)` : `Pending (${verdict.pendingCount} left)`,
      cls: isLight
        ? 'bg-amber-50 border-amber-300 text-amber-800'
        : 'bg-amber-950/50 border-amber-500/40 text-amber-300',
      icon: <AlertTriangle className="w-4 h-4 shrink-0" />
    };
  })();

  const statusButtons: Array<{
    value: DeliveryCheckStatus;
    labelKo: string;
    labelEn: string;
    activeClass: string;
  }> = [
    {
      value: 'pass',
      labelKo: '정상',
      labelEn: 'Pass',
      activeClass: 'bg-emerald-600 text-white border-emerald-600'
    },
    {
      value: 'fail',
      labelKo: '불량',
      labelEn: 'Fail',
      activeClass: 'bg-rose-600 text-white border-rose-600'
    },
    {
      value: 'na',
      labelKo: '해당없음',
      labelEn: 'N/A',
      activeClass: 'bg-slate-600 text-white border-slate-600'
    },
    {
      value: 'pending',
      labelKo: '대기',
      labelEn: 'Pending',
      activeClass: 'bg-amber-600 text-white border-amber-600'
    }
  ];

  return (
    <div className="space-y-4">
      {/* Header & Action Bar */}
      <div className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 ${cardClass}`}>
        {/* Top Row: Title, Verdict & Draft/History Controls */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <ClipboardCheck className={`w-5 h-5 shrink-0 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
              <h2 className="text-base font-bold tracking-tight">
                {isKo ? 'PC 조립 · 설치 출고 검수 확인서' : 'PC Assembly & OS Delivery Certificate'}
              </h2>
              <span
                data-testid="delivery-verdict-badge"
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${verdictBadge.cls}`}
              >
                {verdictBadge.icon}
                <span>{verdictBadge.label}</span>
              </span>
            </div>
            <p className={`text-xs ${mutedText}`}>
              {isKo
                ? '조립·OS 설치 점검 후 사양·시리얼과 검수 결과를 A4 확인서·영수증으로 출력하거나 매장 PC로 전송합니다.'
                : 'Generate and print an A4 handover certificate or receipt confirming PC build specs, serials, and inspection status.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button type="button" onClick={handleSaveRecord} className={`${secondaryBtnClass} whitespace-nowrap`}>
              <Save className="w-3.5 h-3.5" />
              <span>{isKo ? '발급 이력 저장' : 'Save Record'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              className={`${secondaryBtnClass} whitespace-nowrap`}
            >
              <History className="w-3.5 h-3.5" />
              <span>{isKo ? `발급 이력 (${history.length})` : `History (${history.length})`}</span>
            </button>
            <button type="button" onClick={handleResetDraft} className={`${secondaryBtnClass} whitespace-nowrap`}>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isKo ? '새 검수서' : 'New Draft'}</span>
            </button>
          </div>
        </div>

        {/* Grouped Workflow Action Bar */}
        <div
          className={`p-2.5 rounded-xl border flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 ${
            isLight ? 'bg-slate-50/90 border-slate-200' : 'bg-slate-950/50 border-white/10'
          }`}
        >
          {/* Left: Scan, Template & Quick File/LAN Tools */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isScanning}
              onClick={handleRunQuickDeliveryScan}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-55"
            >
              {isScanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ScanSearch className="w-3.5 h-3.5" />
              )}
              <span>
                {isScanning
                  ? isKo
                    ? `검수 스캔 중 ${scanProgressPct}%`
                    : `Scanning ${scanProgressPct}%`
                  : isKo
                  ? '원클릭 검수 스캔'
                  : 'Run Inspection Scan'}
              </span>
            </button>

            {latestScanReport && (
              <button
                type="button"
                onClick={() => applyReport(latestScanReport)}
                className={`${secondaryBtnClass} whitespace-nowrap`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isKo ? '최근 진단 불러오기' : 'Import Last Scan'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowTemplateModal(true)}
              data-testid="delivery-custom-template-button"
              className={`${secondaryBtnClass} whitespace-nowrap`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" />
              <span>{isKo ? '양식 · 영수증' : 'Templates & Receipt'}</span>
            </button>

            <span
              aria-hidden="true"
              className={`hidden sm:inline-block h-5 w-px mx-1 ${isLight ? 'bg-slate-300' : 'bg-white/15'}`}
            />

            <button
              type="button"
              disabled={isSendingServer}
              onClick={() => void handleSendToServer()}
              data-testid="delivery-send-server-button"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-55 disabled:cursor-not-allowed ${
                isLight
                  ? 'border-violet-300 bg-violet-50 hover:bg-violet-100 text-violet-700'
                  : 'border-violet-400/35 bg-violet-500/15 hover:bg-violet-500/25 text-violet-200'
              }`}
            >
              {isSendingServer ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{isKo ? '서버 전송' : 'Send to Server'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowServerModal(true)}
              data-testid="delivery-server-settings-button"
              title={
                serverConfig.host
                  ? isKo
                    ? `서버 설정 (${serverConfig.host}:${serverConfig.port})`
                    : `Server (${serverConfig.host}:${serverConfig.port})`
                  : isKo
                  ? '서버 IP 주소 설정'
                  : 'Configure Server IP'
              }
              className={`${secondaryBtnClass} whitespace-nowrap`}
            >
              <Server className="w-3.5 h-3.5 text-violet-500" />
              <span>{serverConfig.host || (isKo ? '서버 IP' : 'Server IP')}</span>
            </button>

            <span
              aria-hidden="true"
              className={`hidden sm:inline-block h-5 w-px mx-1 ${isLight ? 'bg-slate-300' : 'bg-white/15'}`}
            />

            <button type="button" onClick={handleExportHtml} className={`${secondaryBtnClass} whitespace-nowrap`}>
              <Download className="w-3.5 h-3.5" />
              <span>{isKo ? 'HTML 저장' : 'Save HTML'}</span>
            </button>
            <button type="button" onClick={handleExportText} className={`${secondaryBtnClass} whitespace-nowrap`}>
              <FileText className="w-3.5 h-3.5" />
              <span>{isKo ? '요약 TXT 저장' : 'Save Summary'}</span>
            </button>
            <button type="button" onClick={handleCopySummary} className={`${secondaryBtnClass} whitespace-nowrap`}>
              <Copy className="w-3.5 h-3.5" />
              <span>{isKo ? '요약 복사' : 'Copy Summary'}</span>
            </button>
          </div>

          {/* Right: Customer Output Actions */}
          <div
            className={`flex flex-wrap items-center gap-1.5 shrink-0 pt-2 xl:pt-0 border-t xl:border-t-0 ${
              isLight ? 'border-slate-200' : 'border-white/10'
            }`}
          >
            <button
              type="button"
              onClick={handleOpenPreview}
              data-testid="delivery-preview-button"
              className={`${secondaryBtnClass} whitespace-nowrap`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{isKo ? 'A4 미리보기' : 'A4 Preview'}</span>
            </button>

            <button
              type="button"
              disabled={isExportingPdf}
              onClick={handleExportPdf}
              data-testid="delivery-export-pdf-button"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-55 disabled:cursor-not-allowed ${
                isLight
                  ? 'border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800'
                  : 'border-sky-400/35 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200'
              }`}
            >
              {isExportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span>
                {isExportingPdf
                  ? isKo
                    ? 'PDF 생성 중...'
                    : 'Exporting PDF...'
                  : isKo
                  ? 'PDF 내보내기'
                  : 'Export PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrintCertificate}
              data-testid="delivery-print-button"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isKo ? 'A4 보고서 인쇄' : 'Print A4 Report'}</span>
            </button>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className={`px-3 py-2 rounded-lg border text-xs font-semibold ${
              notice.kind === 'ok'
                ? isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                : isLight
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-950/40 border-rose-500/30 text-rose-300'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Saved Certificate History Panel */}
        {showHistory && (
          <DeliveryHistoryPanel
            isKo={isKo}
            isLight={isLight}
            mutedText={mutedText}
            history={history}
            searchQuery={historySearchQuery}
            onSearchQueryChange={setHistorySearchQuery}
            confirmClearHistory={confirmClearHistory}
            onConfirmClearChange={setConfirmClearHistory}
            onClearHistory={handleClearHistory}
            onReprintRecord={handleReprintHistoryRecord}
            onLoadRecord={handleLoadHistoryRecord}
            onDeleteRecord={handleDeleteHistoryRecord}
          />
        )}
      </div>

      {/* Shop & Customer/Order Info Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Shop Profile Card */}
        <div className={`p-4 rounded-2xl border space-y-3 ${cardClass}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Store className={`w-4 h-4 ${isLight ? 'text-slate-700' : 'text-slate-300'}`} />
              <h3 className="text-sm font-bold">{isKo ? '판매점 · 담당자 정보' : 'Shop & Technician Info'}</h3>
            </div>
            <button type="button" onClick={handleSaveShop} className={secondaryBtnClass}>
              <Save className="w-3 h-3" />
              <span>{isKo ? '매장정보 기본 저장' : 'Save Defaults'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '상호 / 매장명' : 'Shop Name'}
              </span>
              <input
                type="text"
                className={inputClass}
                value={shop.shopName}
                placeholder={isKo ? '예: 한빛컴퓨터' : 'e.g. Hanbit PC Shop'}
                onChange={(e) => setShop({ ...shop, shopName: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '대표 연락처' : 'Contact Phone'}
              </span>
              <input
                type="text"
                className={inputClass}
                value={shop.contactPhone}
                placeholder="02-0000-0000"
                onChange={(e) => setShop({ ...shop, contactPhone: e.target.value })}
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '매장 주소' : 'Address'}
              </span>
              <input
                type="text"
                className={inputClass}
                value={shop.address}
                placeholder={isKo ? '예: 서울시 용산구 ...' : 'Store address'}
                onChange={(e) => setShop({ ...shop, address: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '담당 엔지니어' : 'Technician'}
              </span>
              <input
                type="text"
                className={inputClass}
                value={shop.technicianName}
                placeholder={isKo ? '홍길동' : 'Engineer name'}
                onChange={(e) => setShop({ ...shop, technicianName: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '무상 보증 기간 (개월)' : 'Warranty (Months)'}
              </span>
              <input
                type="number"
                min={0}
                max={120}
                className={inputClass}
                value={shop.warrantyMonths}
                onChange={(e) =>
                  setShop({ ...shop, warrantyMonths: Math.max(0, Number(e.target.value) || 0) })
                }
              />
            </label>
          </div>

          {/* Shop Stamp & Signature Photo Upload (shared component) */}
          <div className={`pt-2.5 border-t ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
            <ShopStampSignatureUploader
              isLight={isLight}
              isKo={isKo}
              stampImageDataUrl={shop.stampImageDataUrl}
              signatureImageDataUrl={shop.signatureImageDataUrl}
              shopName={shop.shopName}
              engineerName={shop.technicianName}
              onChange={handleShopImageChange}
              onError={(msg) => flashNotice('err', msg)}
            />
          </div>
        </div>

        {/* Customer & Order Meta Card */}
        <div className={`p-4 rounded-2xl border space-y-3 ${cardClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className={`w-4 h-4 ${isLight ? 'text-slate-700' : 'text-slate-300'}`} />
              <h3 className="text-sm font-bold">{isKo ? '고객 · 출고 문서 정보' : 'Customer & Order Details'}</h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowNumberingModal(true)}
                data-testid="open-numbering-rules-btn"
                className={secondaryBtnClass}
              >
                <Hash className="w-3 h-3" />
                <span>{isKo ? '번호 · 파일명 규칙' : 'Rules'}</span>
              </button>
              <button
                type="button"
                onClick={handleIssueAllNumbers}
                className={secondaryBtnClass}
              >
                <RefreshCw className="w-3 h-3" />
                <span>{isKo ? '번호 재발급' : 'New No.'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className={`text-[11px] font-semibold ${mutedText}`}>
                  {isKo ? '문서번호' : 'Certificate No.'}
                </span>
                <button
                  type="button"
                  onClick={() => handleIssueNumber('certificate')}
                  className={`text-[10px] font-semibold hover:underline cursor-pointer ${
                    isLight ? 'text-indigo-600' : 'text-indigo-300'
                  }`}
                >
                  {isKo ? '새 번호 발급' : 'Next'}
                </button>
              </div>
              <input
                type="text"
                className={`${inputClass} font-mono`}
                value={order.certificateNo}
                placeholder={numberingRules.certificate.pattern}
                onChange={(e) => setOrder({ ...order, certificateNo: e.target.value })}
              />
            </div>
            <label className="space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '검수일자' : 'Inspection Date'}
              </span>
              <input
                type="date"
                className={inputClass}
                value={order.inspectionDate}
                onChange={(e) => setOrder({ ...order, inspectionDate: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '고객명 / 수령인' : 'Customer Name'}
              </span>
              <input
                type="text"
                className={inputClass}
                value={order.customerName}
                placeholder={isKo ? '예: 김철수 고객님' : 'Customer name'}
                onChange={(e) => setOrder({ ...order, customerName: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '고객 연락처' : 'Customer Phone'}
              </span>
              <input
                type="text"
                className={inputClass}
                value={order.customerPhone}
                placeholder="010-0000-0000"
                onChange={(e) => setOrder({ ...order, customerPhone: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? '작업 구분' : 'Service Type'}
              </span>
              <select
                className={inputClass}
                value={order.buildType}
                onChange={(e) =>
                  setOrder({ ...order, buildType: e.target.value as DeliveryBuildType })
                }
              >
                {(Object.keys(DELIVERY_BUILD_TYPE_META) as DeliveryBuildType[]).map((key) => (
                  <option key={key} value={key}>
                    {isKo
                      ? DELIVERY_BUILD_TYPE_META[key].labelKo
                      : DELIVERY_BUILD_TYPE_META[key].labelEn}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className={`text-[11px] font-semibold ${mutedText}`}>
                  {isKo ? '주문번호' : 'Order No.'}
                </span>
                <button
                  type="button"
                  onClick={() => handleIssueNumber('order')}
                  className={`text-[10px] font-semibold hover:underline cursor-pointer ${
                    isLight ? 'text-indigo-600' : 'text-indigo-300'
                  }`}
                >
                  {isKo ? '새 번호 발급' : 'Next'}
                </button>
              </div>
              <input
                type="text"
                className={`${inputClass} font-mono`}
                value={order.orderNo}
                placeholder={
                  numberingRules.order.enabled
                    ? numberingRules.order.pattern
                    : isKo
                    ? '선택 입력'
                    : 'Optional'
                }
                onChange={(e) => setOrder({ ...order, orderNo: e.target.value })}
              />
            </div>
          </div>
        </div>
      </div>

      {/* System Specifications Card */}
      <div className={`p-4 rounded-2xl border space-y-3 ${cardClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold">
              {isKo ? 'PC 주요 사양 (자동 스캔 연동 · 직접 수정 가능)' : 'PC Specifications (Auto-Filled & Editable)'}
            </h3>
            {boardSerial && (
              <span className={`text-[11px] font-mono ${mutedText}`}>
                S/N: {boardSerial}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {linkedScan && (
              <span className={`text-[11px] font-mono ${mutedText}`}>
                {isKo
                  ? `연동 진단: ${linkedScan.overallHealthScore}/100점 (${linkedScan.timestamp})`
                  : `Linked Scan: ${linkedScan.overallHealthScore}/100 (${linkedScan.timestamp})`}
              </span>
            )}
            <button
              type="button"
              data-testid="delivery-extract-serials-btn"
              disabled={isExtractingSerials}
              onClick={() => void handleExtractHardwareSerials()}
              className={secondaryBtnClass}
            >
              {isExtractingSerials ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{isKo ? '사양·부품 S/N 자동 추출' : 'Extract Specs & S/N'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            { key: 'osLabel' as const, labelKo: '운영체제 (OS)', labelEn: 'OS', placeholder: 'Windows 11 Pro 24H2' },
            { key: 'cpuModel' as const, labelKo: 'CPU', labelEn: 'CPU', placeholder: 'Intel / AMD Ryzen' },
            { key: 'ramSummary' as const, labelKo: '메모리 (RAM)', labelEn: 'RAM', placeholder: '32GB DDR5' },
            { key: 'gpuSummary' as const, labelKo: '그래픽 (GPU)', labelEn: 'GPU', placeholder: 'RTX 4060' },
            { key: 'boardModel' as const, labelKo: '메인보드', labelEn: 'Motherboard', placeholder: 'B650 / B760' },
            { key: 'biosVersion' as const, labelKo: 'BIOS 버전', labelEn: 'BIOS', placeholder: 'v1.20' },
            { key: 'storageSummary' as const, labelKo: '저장장치 (OS)', labelEn: 'Storage', placeholder: 'NVMe SSD 1TB' },
            { key: 'securityPosture' as const, labelKo: '보안 환경', labelEn: 'Security', placeholder: 'SecureBoot On · TPM 2.0' }
          ].map((field) => (
            <label key={field.key} className="space-y-1">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {isKo ? field.labelKo : field.labelEn}
              </span>
              <input
                type="text"
                className={inputClass}
                value={specs[field.key]}
                placeholder={field.placeholder}
                onChange={(e) => setSpecs({ ...specs, [field.key]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </div>

      {/* Multi-Storage Devices & Windows OS Boot Disk Card */}
      <DeliveryStorageSection
        isKo={isKo}
        isLight={isLight}
        cardClass={cardClass}
        mutedText={mutedText}
        inputClass={inputClass}
        secondaryBtnClass={secondaryBtnClass}
        sortedStorageDevices={sortedStorageDevices}
        osStorageDevices={osStorageDevices}
        extraStorageDevices={extraStorageDevices}
        excludedUsbCount={excludedUsbCount}
        isDetectingStorage={isDetectingStorage}
        onDetectStorageDevices={(silent) => void handleDetectStorageDevices(silent)}
        onAddStorageDevice={handleAddStorageDevice}
        onUpdateStorageDevice={handleUpdateStorageDevice}
        onSetOsDisk={handleSetOsDisk}
        onRemoveStorageDevice={handleRemoveStorageDevice}
      />

      {/* 12-Item Interactive Delivery Checklist */}
      <DeliveryChecklistSection
        isKo={isKo}
        isLight={isLight}
        cardClass={cardClass}
        mutedText={mutedText}
        secondaryBtnClass={secondaryBtnClass}
        verdict={verdict}
        activeChecklist={activeChecklist}
        excludedChecklist={excludedChecklist}
        savedExcludedIds={savedExcludedIds}
        bulkStatus={bulkStatus}
        bulkScope={bulkScope}
        onBulkStatusChange={setBulkStatus}
        onBulkScopeChange={setBulkScope}
        onApplyBulkStatus={handleApplyBulkStatus}
        customPresets={customPresets}
        presetOnlyPending={presetOnlyPending}
        onPresetOnlyPendingChange={setPresetOnlyPending}
        showSavePresetForm={showSavePresetForm}
        onToggleSavePresetForm={() => setShowSavePresetForm((prev) => !prev)}
        newPresetName={newPresetName}
        onNewPresetNameChange={setNewPresetName}
        onApplyPreset={handleApplyPreset}
        onSaveCustomPreset={handleSaveCustomPreset}
        onDeleteCustomPreset={handleDeleteCustomPreset}
        onFillDefaultNotes={handleFillDefaultNotes}
        onSetItemStatus={handleSetItemStatus}
        onSetItemNote={handleSetItemNote}
        onToggleItemExcluded={handleToggleItemExcluded}
        onSaveExcludedDefaults={() => handleSaveExcludedDefaults()}
        onRestoreAllExcluded={handleRestoreAllExcluded}
        statusButtons={statusButtons}
      />

      {/* Remarks & Warranty Preview Card */}
      <div
        data-testid="delivery-remarks-warranty-card"
        className={`p-4 rounded-2xl border space-y-3 ${cardClass}`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Remarks & Customer Notes */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-xs font-bold">
                {isKo ? '특이사항 · 고객 안내 메모' : 'Remarks & Customer Notes'}
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {savedDefaultRemarks && order.remarks !== savedDefaultRemarks && (
                  <button
                    type="button"
                    onClick={() => setOrder({ ...order, remarks: savedDefaultRemarks })}
                    className={`px-2 py-0.5 rounded border text-[10.5px] font-semibold cursor-pointer ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-800 border-white/15 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {isKo ? '기본값 불러오기' : 'Load Default'}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="delivery-save-remarks-template-toggle"
                  onClick={() => {
                    setSaveTplKind((prev) => (prev === 'remarks' ? null : 'remarks'));
                    setNewTplLabel('');
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold cursor-pointer ${
                    isLight
                      ? 'bg-white border-indigo-300 text-indigo-700 hover:bg-indigo-50'
                      : 'bg-slate-900 border-indigo-500/40 text-indigo-300 hover:bg-indigo-950/50'
                  }`}
                >
                  <Plus className="w-3 h-3" />
                  <span>{isKo ? '상용구 저장' : 'Save Template'}</span>
                </button>
                <button
                  type="button"
                  data-testid="delivery-save-remarks-default-btn"
                  onClick={handleSaveDefaultRemarks}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold cursor-pointer ${
                    isLight
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/70'
                  }`}
                >
                  <Save className="w-3 h-3" />
                  <span>{isKo ? '기본 문구 저장' : 'Save Default'}</span>
                </button>
              </div>
            </div>

            {saveTplKind === 'remarks' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  data-testid="delivery-template-label-input"
                  value={newTplLabel}
                  maxLength={40}
                  placeholder={isKo ? '상용구 이름 (예: 케이블 동봉 안내)' : 'Template name'}
                  onChange={(e) => setNewTplLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveTextTemplate('remarks');
                  }}
                  className={`flex-1 min-w-[140px] px-2.5 py-1 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                    isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
                  }`}
                />
                <button
                  type="button"
                  data-testid="delivery-template-save-confirm"
                  onClick={() => handleSaveTextTemplate('remarks')}
                  className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer"
                >
                  {isKo ? '저장' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveTplKind(null);
                    setNewTplLabel('');
                  }}
                  className={`px-2 py-1 rounded-lg border text-[11px] cursor-pointer ${
                    isLight ? 'border-slate-300 text-slate-700' : 'border-white/15 text-slate-300'
                  }`}
                >
                  {isKo ? '취소' : 'Cancel'}
                </button>
              </div>
            )}

            <textarea
              rows={3}
              aria-label={isKo ? '특이사항 · 고객 안내 메모' : 'Remarks & Customer Notes'}
              className={inputClass}
              value={order.remarks}
              placeholder={
                isKo
                  ? '예: 정품 라이선스 연동 완료, 여분 SATA 케이블 및 메인보드 매뉴얼 동봉, XMP/EXPO 기본 적용'
                  : 'e.g. Spare cables enclosed, BIOS updated, recovery instructions reviewed.'
              }
              onChange={(e) => setOrder({ ...order, remarks: e.target.value })}
            />

            <div className="flex flex-wrap items-center gap-1.5" data-testid="delivery-customer-remark-presets">
              <span className={`text-[10.5px] font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {isKo ? '추천 안내:' : 'Presets:'}
              </span>
              {BUILTIN_CUSTOMER_REMARK_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`delivery-remark-preset-${preset.id}`}
                  onClick={() => {
                    const snippet = isKo ? preset.textKo : preset.textEn;
                    const current = (order.remarks || '').trim();
                    if (current.includes(snippet)) return;
                    setOrder({ ...order, remarks: current ? `${current}\n${snippet}` : snippet });
                  }}
                  className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold cursor-pointer transition-colors ${
                    isLight
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-emerald-950/35 border-emerald-500/30 text-emerald-200 hover:bg-emerald-900/45'
                  }`}
                >
                  + {isKo ? preset.labelKo : preset.labelEn}
                </button>
              ))}
            </div>

            {textTemplates.some((t) => t.kind === 'remarks') && (
              <div className="flex flex-wrap items-center gap-1">
                {textTemplates
                  .filter((t) => t.kind === 'remarks')
                  .map((tpl) => (
                    <div
                      key={tpl.id}
                      className={`inline-flex items-center rounded border overflow-hidden ${
                        isLight
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                          : 'bg-indigo-950/40 border-indigo-500/40 text-indigo-200'
                      }`}
                    >
                      <button
                        type="button"
                        title={tpl.content}
                        onClick={() => handleApplyTextTemplate(tpl)}
                        className="px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer hover:bg-indigo-500/15"
                      >
                        {tpl.label}
                      </button>
                      <button
                        type="button"
                        aria-label={isKo ? `${tpl.label} 삭제` : `Delete ${tpl.label}`}
                        onClick={() => handleDeleteTextTemplate(tpl.id, tpl.label)}
                        className="px-1 py-0.5 border-l border-indigo-500/20 hover:bg-rose-500/20 text-rose-500 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Warranty & A/S Terms */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-xs font-bold">
                {isKo ? '무상 보증 및 A/S 안내 문구' : 'Warranty Terms'}
              </span>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  data-testid="delivery-restore-warranty-default-btn"
                  onClick={handleRestoreWarrantyTerms}
                  className={`px-2 py-0.5 rounded border text-[10.5px] font-semibold cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'bg-slate-800 border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {isKo ? '기본값 복원' : 'Reset'}
                </button>
                <button
                  type="button"
                  data-testid="delivery-save-warranty-template-toggle"
                  onClick={() => {
                    setSaveTplKind((prev) => (prev === 'warranty' ? null : 'warranty'));
                    setNewTplLabel('');
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold cursor-pointer ${
                    isLight
                      ? 'bg-white border-indigo-300 text-indigo-700 hover:bg-indigo-50'
                      : 'bg-slate-900 border-indigo-500/40 text-indigo-300 hover:bg-indigo-950/50'
                  }`}
                >
                  <Plus className="w-3 h-3" />
                  <span>{isKo ? '상용구 저장' : 'Save Template'}</span>
                </button>
                <button
                  type="button"
                  data-testid="delivery-save-warranty-default-btn"
                  onClick={handleSaveWarrantyTerms}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold cursor-pointer ${
                    isLight
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/70'
                  }`}
                >
                  <Save className="w-3 h-3" />
                  <span>{isKo ? '기본 문구 저장' : 'Save Default'}</span>
                </button>
              </div>
            </div>

            {saveTplKind === 'warranty' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  data-testid="delivery-template-label-input"
                  value={newTplLabel}
                  maxLength={40}
                  placeholder={isKo ? '상용구 이름 (예: 부품별 제조사 보증)' : 'Template name'}
                  onChange={(e) => setNewTplLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveTextTemplate('warranty');
                  }}
                  className={`flex-1 min-w-[140px] px-2.5 py-1 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                    isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-white/15 text-slate-100'
                  }`}
                />
                <button
                  type="button"
                  data-testid="delivery-template-save-confirm"
                  onClick={() => handleSaveTextTemplate('warranty')}
                  className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer"
                >
                  {isKo ? '저장' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveTplKind(null);
                    setNewTplLabel('');
                  }}
                  className={`px-2 py-1 rounded-lg border text-[11px] cursor-pointer ${
                    isLight ? 'border-slate-300 text-slate-700' : 'border-white/15 text-slate-300'
                  }`}
                >
                  {isKo ? '취소' : 'Cancel'}
                </button>
              </div>
            )}

            <textarea
              rows={3}
              aria-label={isKo ? '무상 보증 및 A/S 안내 문구' : 'Warranty Terms'}
              className={inputClass}
              value={isKo ? shop.warrantyTermsKo : shop.warrantyTermsEn}
              onChange={(e) =>
                setShop(
                  isKo
                    ? { ...shop, warrantyTermsKo: e.target.value }
                    : { ...shop, warrantyTermsEn: e.target.value }
                )
              }
            />

            {textTemplates.some((t) => t.kind === 'warranty') && (
              <div className="flex flex-wrap items-center gap-1">
                {textTemplates
                  .filter((t) => t.kind === 'warranty')
                  .map((tpl) => (
                    <div
                      key={tpl.id}
                      className={`inline-flex items-center rounded border overflow-hidden ${
                        isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                      }`}
                    >
                      <button
                        type="button"
                        title={tpl.content}
                        onClick={() => handleApplyTextTemplate(tpl)}
                        className="px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer hover:bg-emerald-500/15"
                      >
                        {tpl.label}
                      </button>
                      <button
                        type="button"
                        aria-label={isKo ? `${tpl.label} 삭제` : `Delete ${tpl.label}`}
                        onClick={() => handleDeleteTextTemplate(tpl.id, tpl.label)}
                        className="px-1 py-0.5 border-l border-emerald-500/20 hover:bg-rose-500/20 text-rose-500 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sandboxed A4 PDF / Print Preview Modal */}
      {showPreviewModal && (
        <div
          data-testid="delivery-preview-modal"
          role="dialog"
          aria-modal="true"
          aria-label={isKo ? 'A4 출고 검수 보고서 미리보기' : 'A4 Delivery Report Preview'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-5"
          onClick={() => setShowPreviewModal(false)}
        >
          <div
            className={`w-full max-w-5xl h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-slate-900 border-white/15 text-slate-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
                isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-slate-900/95'
              }`}
            >
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">
                  {isKo ? 'A4 출고 검수 보고서 미리보기' : 'A4 Delivery Certificate Preview'}
                </h3>
                <p className={`text-[11px] truncate ${mutedText}`}>
                  {buildDeliveryPdfFilename(
                    order,
                    isKo,
                    { shopName: shop.shopName, format: 'A4' },
                    numberingRules.filenameRule
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5" />
                  )}
                  <span>{isKo ? 'PDF 내보내기' : 'Export PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintCertificate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isKo ? 'A4 인쇄' : 'Print A4'}</span>
                </button>
                <button type="button" onClick={handleExportHtml} className={secondaryBtnClass}>
                  <Download className="w-3.5 h-3.5" />
                  <span>{isKo ? 'HTML 저장' : 'Save HTML'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className={secondaryBtnClass}
                  aria-label={isKo ? '미리보기 닫기' : 'Close preview'}
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{isKo ? '닫기' : 'Close'}</span>
                </button>
              </div>
            </div>

            <div
              className={`flex-1 overflow-auto p-3 sm:p-5 flex justify-center ${
                isLight ? 'bg-slate-200/80' : 'bg-slate-950/85'
              }`}
            >
              <div className="w-full max-w-[820px] min-h-[1080px] bg-white rounded-lg shadow-xl overflow-hidden border border-slate-300/80">
                <iframe
                  title={isKo ? 'A4 출고 검수 보고서 미리보기' : 'A4 Preview'}
                  sandbox=""
                  srcDoc={previewHtml}
                  className="w-full h-full min-h-[1080px] border-0 bg-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <ServerSyncModal
        isOpen={showServerModal}
        onClose={() => setShowServerModal(false)}
        isLight={isLight}
        isKo={isKo}
        isInstalledEdition={isInstalledEdition}
        onConfigSaved={(cfg) => setServerConfig(cfg)}
      />

      <DeliveryNumberingRulesModal
        isOpen={showNumberingModal}
        onClose={() => setShowNumberingModal(false)}
        isLight={isLight}
        isKo={isKo}
        rules={numberingRules}
        sampleContext={{
          shopName: shop.shopName,
          customerName: order.customerName,
          certificateNo: order.certificateNo,
          orderNo: order.orderNo,
          tag: order.serialOrTag,
          inspectionDate: order.inspectionDate
        }}
        onSaved={handleNumberingRulesSaved}
      />

      <CustomPrintTemplateModal
        isOpen={showTemplateModal}
        onClose={() => setShowTemplateModal(false)}
        isLight={isLight}
        isKo={isKo}
        initialDocType="delivery"
        seedCustomer={{
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          pcTag: order.serialOrTag || order.orderNo
        }}
        seedSerials={
          extractedPartSerials.length > 0
            ? extractedPartSerials
            : buildPartSerialRowsFromDeliveryData(specs, sortedStorageDevices, {
                isKo,
                boardSerial
              })
        }
      />
    </div>
  );
};

export default DeliveryReportTab;
