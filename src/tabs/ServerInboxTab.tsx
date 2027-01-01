import React from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  FileDown,
  FileEdit,
  Loader2,
  Play,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Server,
  Square,
  Stethoscope,
  Trash2,
  X,
  AlertCircle
} from 'lucide-react';
import { systemApi } from '@/services/systemApi';
import { copyTextWithFallback } from '@/utils/clipboard';
import {
  SERVER_DEFAULT_PORT,
  type ServerIndexEntry,
  type ServerReportKind
} from '@/services/reportServerService';
import {
  buildDeliveryPdfFilename,
  formatDeliveryCertificateHtml,
  loadShopProfile,
  sanitizeShopImageDataUrl,
  type DeliveryCheckItem,
  type DeliveryLinkedScanSummary,
  type DeliveryOrderMeta,
  type DeliveryShopProfile,
  type DeliverySpecsSnapshot,
  type DeliveryStorageDevice,
  type DeliveryVerdictSummary
} from '@/services/deliveryInspectionService';
import { formatDiagnosticReportHtml } from '@/services/diagnosticReportFormatter';
import type { FullScanReport } from '@/services/windowsAutoScanner';
import {
  buildTemplateDraftFromReceivedReport,
  escapePrintHtml,
  loadCustomPrintTemplate,
  printHtmlViaHiddenIframe,
  sanitizePrintFilenamePart,
  type CustomPrintOverrides,
  type CustomPrintTemplateConfig,
  type PrintDocumentType
} from '@/services/printTemplateService';
import { CustomPrintTemplateModal } from '@/components/delivery/CustomPrintTemplateModal';
import { filterInboxReports } from '@/services/deliveryHistorySearch';

interface ServerInboxTabProps {
  lang: 'KO' | 'EN';
  isLight: boolean;
  isInstalledEdition: boolean;
}

interface ReportServerStatusLite {
  running: boolean;
  port: number;
  autoStart: boolean;
  hasKey: boolean;
  lastError: string | null;
  lanIps: string[];
}

interface ReceivedReportEnvelope {
  id: string;
  kind: ServerReportKind;
  title?: string;
  certificateNo?: string;
  customerName?: string;
  technicianName?: string;
  senderLabel?: string;
  sourceIp?: string;
  receivedAt?: string;
  verdict?: string;
  score?: number | null;
  summaryLine?: string;
  payload?: Record<string, unknown>;
}

const escapeHtml = escapePrintHtml;
const sanitizeFilenamePart = sanitizePrintFilenamePart;

const isDeliveryPayload = (
  payload: unknown
): payload is {
  shop: DeliveryShopProfile;
  order: DeliveryOrderMeta;
  specs: DeliverySpecsSnapshot;
  storageDevices?: DeliveryStorageDevice[];
  checklist: DeliveryCheckItem[];
  verdict: DeliveryVerdictSummary;
  linkedScan?: DeliveryLinkedScanSummary | null;
} => {
  if (!payload || typeof payload !== 'object') return false;
  const p = payload as Record<string, unknown>;
  return Boolean(
    p.shop &&
      typeof p.shop === 'object' &&
      p.order &&
      typeof p.order === 'object' &&
      p.specs &&
      typeof p.specs === 'object' &&
      Array.isArray(p.checklist) &&
      p.verdict &&
      typeof p.verdict === 'object'
  );
};

const isDiagnosticPayload = (payload: unknown): payload is FullScanReport => {
  if (!payload || typeof payload !== 'object') return false;
  const p = payload as Record<string, unknown>;
  return Array.isArray(p.issues) && typeof p.overallHealthScore === 'number';
};

const formatFallbackPrintHtml = (record: ReceivedReportEnvelope, isKo: boolean): string => {
  const verdictLabel =
    record.verdict === 'pass'
      ? isKo ? '합격' : 'PASS'
      : record.verdict === 'fail'
      ? isKo ? '불량/주의' : 'FAIL'
      : isKo ? '대기' : 'PENDING';
  const rows: Array<[string, string]> = [
    [isKo ? '문서 제목' : 'Title', record.title || '-'],
    [isKo ? '문서 번호' : 'Certificate No', record.certificateNo || '-'],
    [isKo ? '고객명' : 'Customer', record.customerName || '-'],
    [isKo ? '담당 기사' : 'Technician', record.technicianName || '-'],
    [isKo ? '보낸 PC / IP' : 'Sender / IP', [record.senderLabel, record.sourceIp].filter(Boolean).join(' · ') || '-'],
    [isKo ? '수신 시각' : 'Received At', record.receivedAt ? new Date(record.receivedAt).toLocaleString() : '-'],
    [isKo ? '판정 / 점수' : 'Verdict / Score', `${verdictLabel}${typeof record.score === 'number' ? ` (${record.score})` : ''}`],
    [isKo ? '요약' : 'Summary', record.summaryLine || '-']
  ];

  return `<!DOCTYPE html>
<html lang="${isKo ? 'ko' : 'en'}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(record.title || (isKo ? '수신 보고서' : 'Received Report'))}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: "Malgun Gothic", "Noto Sans KR", sans-serif; color: #0f172a; margin: 0; padding: 0; }
  h1 { font-size: 20px; margin: 0 0 12px; border-bottom: 2px solid #0f172a; padding-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 10px 12px; font-size: 13px; text-align: left; }
  th { width: 28%; background: #f8fafc; font-weight: 700; }
</style>
</head>
<body>
  <h1>${escapeHtml(record.title || (isKo ? '수신 보고서' : 'Received Report'))}</h1>
  <table>
    <tbody>
      ${rows
        .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
        .join('')}
    </tbody>
  </table>
</body>
</html>`;
};

const buildPrintableDocument = (
  record: ReceivedReportEnvelope,
  isKo: boolean
): { html: string; filename: string } => {
  if (record.kind === 'delivery' && isDeliveryPayload(record.payload)) {
    const customTpl = loadCustomPrintTemplate();
    const localShop = loadShopProfile();
    const mergedShop: DeliveryShopProfile = {
      ...record.payload.shop,
      shopName: record.payload.shop.shopName || customTpl.shopName,
      contactPhone: record.payload.shop.contactPhone || customTpl.contactPhone,
      address: record.payload.shop.address || customTpl.address,
      technicianName: record.payload.shop.technicianName || customTpl.technicianName,
      warrantyTermsKo: record.payload.shop.warrantyTermsKo || customTpl.warrantyNotice,
      stampImageDataUrl:
        sanitizeShopImageDataUrl(record.payload.shop.stampImageDataUrl) ||
        sanitizeShopImageDataUrl(localShop.stampImageDataUrl),
      signatureImageDataUrl:
        sanitizeShopImageDataUrl(record.payload.shop.signatureImageDataUrl) ||
        sanitizeShopImageDataUrl(localShop.signatureImageDataUrl)
    };
    return {
      html: formatDeliveryCertificateHtml(
        {
          ...record.payload,
          shop: mergedShop,
          storageDevices: Array.isArray(record.payload.storageDevices)
            ? record.payload.storageDevices
            : [],
          linkedScan: record.payload.linkedScan ?? null
        },
        isKo
      ),
      filename: buildDeliveryPdfFilename(record.payload.order, isKo, {
        shopName: mergedShop.shopName,
        format: 'A4'
      })
    };
  }
  if (record.kind === 'diagnostic' && isDiagnosticPayload(record.payload)) {
    const safeId = sanitizeFilenamePart(record.id, 32) || 'scan';
    return {
      html: formatDiagnosticReportHtml(record.payload, isKo),
      filename: `${isKo ? '진단보고서' : 'Diagnostic_Report'}_${safeId}.pdf`
    };
  }
  const safeName = sanitizeFilenamePart(record.certificateNo || record.id, 36) || 'report';
  return {
    html: formatFallbackPrintHtml(record, isKo),
    filename: `${isKo ? '수신보고서' : 'Received_Report'}_${safeName}.pdf`
  };
};

const formatReceivedTime = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || '-';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const ServerInboxTab: React.FC<ServerInboxTabProps> = ({ lang, isLight, isInstalledEdition }) => {
  const isKo = lang === 'KO';
  const [status, setStatus] = React.useState<ReportServerStatusLite>({
    running: false,
    port: SERVER_DEFAULT_PORT,
    autoStart: false,
    hasKey: false,
    lastError: null,
    lanIps: []
  });
  const [portInput, setPortInput] = React.useState(String(SERVER_DEFAULT_PORT));
  const [items, setItems] = React.useState<ServerIndexEntry[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [kindFilter, setKindFilter] = React.useState<'all' | 'delivery' | 'diagnostic'>('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = React.useState('');
  const [isLoading, setIsLoading] = React.useState(false);
  const [isTogglingServer, setIsTogglingServer] = React.useState(false);
  const [busyItemId, setBusyItemId] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewDoc, setPreviewDoc] = React.useState<{
    id: string;
    title: string;
    html: string;
    filename: string;
  } | null>(null);
  const [isSavingPdf, setIsSavingPdf] = React.useState(false);
  const [showTemplateModal, setShowTemplateModal] = React.useState(false);
  const [editReportSession, setEditReportSession] = React.useState<{
    title: string;
    docType: PrintDocumentType;
    draft: CustomPrintTemplateConfig;
    overrides: CustomPrintOverrides;
  } | null>(null);

  const noticeTimerRef = React.useRef<number | null>(null);
  const deleteConfirmTimerRef = React.useRef<number | null>(null);
  const loadSeqRef = React.useRef(0);
  const mountedRef = React.useRef(true);

  const flashNotice = React.useCallback((type: 'ok' | 'err', text: string) => {
    if (!mountedRef.current) return;
    setNotice({ type, text });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setNotice(null);
    }, 4000);
  }, []);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (deleteConfirmTimerRef.current) window.clearTimeout(deleteConfirmTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (!previewDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewDoc(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewDoc]);

  const loadStatus = React.useCallback(async () => {
    try {
      const res = await systemApi.getReportServerStatus();
      if (!mountedRef.current) return;
      const nextPort = Number(res?.port) || SERVER_DEFAULT_PORT;
      setStatus({
        running: Boolean(res?.running),
        port: nextPort,
        autoStart: Boolean(res?.autoStart),
        hasKey: Boolean(res?.hasKey),
        lastError: typeof res?.lastError === 'string' && res.lastError ? res.lastError : null,
        lanIps: Array.isArray(res?.lanIps) ? res.lanIps : []
      });
      setPortInput((prev) => (prev === '' || Number(prev) === SERVER_DEFAULT_PORT ? String(nextPort) : prev));
    } catch {
      // ignore transient IPC error
    }
  }, []);

  React.useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(trimmed);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const loadReports = React.useCallback(
    async (opts?: { silent?: boolean; targetPage?: number }) => {
      if (!isInstalledEdition) return;
      const seq = ++loadSeqRef.current;
      if (!opts?.silent && mountedRef.current) setIsLoading(true);
      try {
        const res = await systemApi.listServerReports({
          kind: kindFilter,
          q: debouncedSearchQuery || undefined,
          page: opts?.targetPage ?? page,
          pageSize: 20
        });
        if (!mountedRef.current || seq !== loadSeqRef.current) return;
        if (res?.success) {
          setItems(Array.isArray(res.items) ? res.items : []);
          setTotal(typeof res.total === 'number' ? res.total : 0);
          setPage(typeof res.page === 'number' ? res.page : 1);
          setTotalPages(typeof res.totalPages === 'number' ? res.totalPages : 1);
        }
      } finally {
        if (!opts?.silent && mountedRef.current && seq === loadSeqRef.current) setIsLoading(false);
      }
    },
    [isInstalledEdition, kindFilter, debouncedSearchQuery, page]
  );

  const visibleItems = React.useMemo(
    () => filterInboxReports(items, searchQuery),
    [items, searchQuery]
  );
  const displayTotal =
    searchQuery.trim() && visibleItems.length !== items.length ? visibleItems.length : total;

  React.useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  React.useEffect(() => {
    if (!isInstalledEdition) return;
    void loadReports();
  }, [isInstalledEdition, loadReports]);

  // Auto-poll every 5 seconds while server is running so newly received reports appear immediately
  React.useEffect(() => {
    if (!isInstalledEdition || !status.running) return;
    const timer = window.setInterval(() => {
      void loadReports({ silent: true });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isInstalledEdition, status.running, loadReports]);

  const handleStartServer = async () => {
    if (isTogglingServer) return;
    const parsedPort = Number(portInput.trim());
    if (!Number.isInteger(parsedPort) || parsedPort < 1024 || parsedPort > 65535) {
      flashNotice('err', isKo ? '포트는 1024~65535 사이의 숫자여야 합니다.' : 'Port must be between 1024 and 65535.');
      return;
    }
    setIsTogglingServer(true);
    try {
      await systemApi.updateReportServerConfig({ port: parsedPort });
      const res = await systemApi.startReportServer(parsedPort);
      if (!mountedRef.current) return;
      if (res?.success) {
        await loadStatus();
        await loadReports({ silent: true });
        flashNotice('ok', isKo ? `수신 서버를 시작했습니다 (포트 ${parsedPort}).` : `Receiver started on port ${parsedPort}.`);
      } else {
        flashNotice('err', res?.error || (isKo ? '수신 서버 시작에 실패했습니다.' : 'Failed to start receiver.'));
      }
    } finally {
      if (mountedRef.current) setIsTogglingServer(false);
    }
  };

  const handleStopServer = async () => {
    if (isTogglingServer) return;
    setIsTogglingServer(true);
    try {
      const res = await systemApi.stopReportServer();
      if (!mountedRef.current) return;
      if (res?.success) {
        await loadStatus();
        flashNotice('ok', isKo ? '수신 서버를 중지했습니다.' : 'Receiver stopped.');
      } else {
        flashNotice('err', res?.error || (isKo ? '수신 서버 중지에 실패했습니다.' : 'Failed to stop receiver.'));
      }
    } finally {
      if (mountedRef.current) setIsTogglingServer(false);
    }
  };

  const handleToggleAutoStart = async () => {
    const next = !status.autoStart;
    const res = await systemApi.updateReportServerConfig({ autoStart: next });
    if (!mountedRef.current) return;
    if (res?.success) {
      setStatus((prev) => ({ ...prev, autoStart: next }));
      flashNotice(
        'ok',
        next
          ? isKo ? '앱 실행 시 수신 서버가 자동으로 시작됩니다.' : 'Auto-start enabled.'
          : isKo ? '자동 시작을 해제했습니다.' : 'Auto-start disabled.'
      );
    } else {
      flashNotice('err', res?.error || (isKo ? '설정 변경에 실패했습니다.' : 'Failed to update setting.'));
    }
  };

  const handleClearExistingKey = async () => {
    const res = await systemApi.updateReportServerConfig({ clearKey: true });
    if (!mountedRef.current) return;
    if (res?.success) {
      setStatus((prev) => ({ ...prev, hasKey: false }));
      flashNotice('ok', isKo ? '이전 연결 키를 해제했습니다. 이제 LAN에서 바로 전송할 수 있습니다.' : 'Pairing key cleared.');
    } else {
      flashNotice('err', res?.error || (isKo ? '연결 키 해제에 실패했습니다.' : 'Failed to clear pairing key.'));
    }
  };

  const handleCopyAddress = async (addr: string) => {
    const ok = await copyTextWithFallback(addr);
    if (ok) {
      flashNotice('ok', isKo ? `주소를 복사했습니다: ${addr}` : `Copied: ${addr}`);
    } else {
      flashNotice('err', isKo ? '주소 복사에 실패했습니다.' : 'Failed to copy address.');
    }
  };

  const fetchPrintableDoc = async (entry: ServerIndexEntry) => {
    const detail = await systemApi.getServerReportDetail(entry.id);
    if (!detail?.success || !detail.record) {
      throw new Error(detail?.error || (isKo ? '보고서 상세 데이터를 불러오지 못했습니다.' : 'Failed to load report detail.'));
    }
    const envelope = detail.record as ReceivedReportEnvelope;
    return buildPrintableDocument(envelope, isKo);
  };

  const handlePrintEntry = async (entry: ServerIndexEntry) => {
    if (busyItemId) return;
    setBusyItemId(entry.id);
    try {
      const doc = await fetchPrintableDoc(entry);
      if (!mountedRef.current) return;
      const started = printHtmlViaHiddenIframe(doc.html);
      if (started) {
        flashNotice('ok', isKo ? `'${entry.title}' 인쇄 창을 열었습니다.` : `Opened print dialog for '${entry.title}'.`);
      } else {
        setPreviewDoc({ id: entry.id, title: entry.title, html: doc.html, filename: doc.filename });
        flashNotice('err', isKo ? '바로 인쇄를 열 수 없어 미리보기로 전환했습니다.' : 'Opened preview instead.');
      }
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current) setBusyItemId(null);
    }
  };

  const handlePreviewEntry = async (entry: ServerIndexEntry) => {
    if (busyItemId) return;
    setBusyItemId(entry.id);
    try {
      const doc = await fetchPrintableDoc(entry);
      if (!mountedRef.current) return;
      setPreviewDoc({ id: entry.id, title: entry.title, html: doc.html, filename: doc.filename });
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current) setBusyItemId(null);
    }
  };

  const handleEditAndPrintEntry = async (entry: ServerIndexEntry) => {
    if (busyItemId) return;
    setBusyItemId(entry.id);
    try {
      const detail = await systemApi.getServerReportDetail(entry.id);
      if (!mountedRef.current) return;
      if (!detail?.success || !detail.record) {
        throw new Error(detail?.error || (isKo ? '보고서 상세 데이터를 불러오지 못했습니다.' : 'Failed to load report detail.'));
      }
      const envelope = detail.record as ReceivedReportEnvelope;
      const mapped = buildTemplateDraftFromReceivedReport(envelope, loadCustomPrintTemplate(), isKo);
      setEditReportSession({
        title: entry.title,
        docType: mapped.docType,
        draft: mapped.draft,
        overrides: mapped.overrides
      });
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current) setBusyItemId(null);
    }
  };

  const handleExportPreviewPdf = async () => {
    if (!previewDoc || isSavingPdf) return;
    setIsSavingPdf(true);
    try {
      const res = await systemApi.exportHtmlToPdf(previewDoc.filename, previewDoc.html);
      if (!mountedRef.current || res?.canceled) return;
      if (res?.success) {
        flashNotice('ok', isKo ? 'PDF 파일로 저장했습니다.' : 'Saved as PDF.');
      } else {
        flashNotice('err', res?.error || (isKo ? 'PDF 저장에 실패했습니다.' : 'Failed to save PDF.'));
      }
    } finally {
      if (mountedRef.current) setIsSavingPdf(false);
    }
  };

  const handleDeleteEntry = async (entry: ServerIndexEntry) => {
    if (confirmDeleteId !== entry.id) {
      setConfirmDeleteId(entry.id);
      if (deleteConfirmTimerRef.current) window.clearTimeout(deleteConfirmTimerRef.current);
      deleteConfirmTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setConfirmDeleteId(null);
      }, 3500);
      return;
    }
    setConfirmDeleteId(null);
    setBusyItemId(entry.id);
    try {
      const res = await systemApi.deleteServerReport(entry.id);
      if (!mountedRef.current) return;
      if (res?.success) {
        if (previewDoc?.id === entry.id) setPreviewDoc(null);
        await loadReports({ silent: true });
        flashNotice('ok', isKo ? '보고서를 삭제했습니다.' : 'Report deleted.');
      } else {
        flashNotice('err', res?.error || (isKo ? '보고서 삭제에 실패했습니다.' : 'Failed to delete report.'));
      }
    } finally {
      if (mountedRef.current) setBusyItemId(null);
    }
  };

  const panelClass = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/80 border-white/10 text-slate-100';
  const subTextClass = isLight ? 'text-slate-600' : 'text-slate-400';

  const primaryLanUrls = status.lanIps.map((ip) => `http://${ip}:${status.port}`);

  return (
    <div className="space-y-4">
      {/* Compact HTTP Receiver Control Header */}
      <section className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${panelClass}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <Server className={`w-5 h-5 shrink-0 ${status.running ? 'text-emerald-500' : subTextClass}`} />
              <h2 className="text-base font-bold tracking-tight">
                {isKo ? '출고 검수서 수신 · 바로 인쇄' : 'Report Receiver & Direct Print'}
              </h2>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                  status.running
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : isLight
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-white/10 text-slate-400'
                }`}
              >
                {status.running
                  ? isKo ? '수신 대기 중' : 'Listening'
                  : isKo ? '중지됨' : 'Stopped'}
              </span>
            </div>
            <p className={`text-xs ${subTextClass}`}>
              {isKo
                ? '작업장 PC에서 전송한 출고 검수서를 단일 HTTP 포트로 받아 사장님 자리에서 바로 확인·인쇄합니다.'
                : 'Receives delivery inspection reports over a single HTTP port for immediate local printing.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className={`inline-flex items-center gap-1.5 text-xs font-semibold ${subTextClass}`}>
              <span>{isKo ? '포트' : 'Port'}</span>
              <input
                id="inbox-port-input"
                type="number"
                min={1024}
                max={65535}
                value={portInput}
                disabled={status.running || !isInstalledEdition || isTogglingServer}
                onChange={(e) => setPortInput(e.target.value)}
                className={`w-24 px-2.5 py-2 rounded-lg border text-xs font-mono tabular-nums ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-900 disabled:bg-slate-100'
                    : 'bg-slate-950/60 border-white/15 text-white disabled:opacity-60'
                }`}
              />
            </label>

            {status.running ? (
              <button
                id="inbox-stop-server-btn"
                type="button"
                disabled={isTogglingServer || !isInstalledEdition}
                onClick={() => void handleStopServer()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isTogglingServer ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3.5 h-3.5" />}
                {isKo ? '수신 중지' : 'Stop'}
              </button>
            ) : (
              <button
                id="inbox-start-server-btn"
                type="button"
                disabled={isTogglingServer || !isInstalledEdition}
                onClick={() => void handleStartServer()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isTogglingServer ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                {isKo ? '수신 시작' : 'Start'}
              </button>
            )}

            <button
              id="inbox-autostart-toggle-btn"
              type="button"
              disabled={!isInstalledEdition}
              onClick={() => void handleToggleAutoStart()}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                status.autoStart
                  ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-400'
                  : isLight
                  ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'border-white/15 text-slate-300 hover:bg-white/5'
              }`}
            >
              {isKo ? `자동 시작 ${status.autoStart ? 'ON' : 'OFF'}` : `Auto-Start ${status.autoStart ? 'ON' : 'OFF'}`}
            </button>

            <button
              id="inbox-template-settings-btn"
              type="button"
              onClick={() => {
                setEditReportSession(null);
                setShowTemplateModal(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                isLight
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              {isKo ? '템플릿 · 영수증' : 'Templates & Receipt'}
            </button>

            <button
              id="inbox-refresh-btn"
              type="button"
              disabled={isLoading || !isInstalledEdition}
              onClick={() => {
                void loadStatus();
                void loadReports();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                isLight
                  ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'border-white/15 text-slate-200 hover:bg-white/5'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              {isKo ? '새로고침' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* LAN Endpoint Quick-Copy Bar */}
        {isInstalledEdition && (
          <div className={`flex flex-wrap items-center gap-2 pt-3 border-t text-xs ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
            <span className={`font-semibold ${subTextClass}`}>
              {isKo ? '작업장 PC 입력 주소:' : 'LAN Receiver Address:'}
            </span>
            {primaryLanUrls.length > 0 ? (
              primaryLanUrls.map((url) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => void handleCopyAddress(url)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-xs transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                      : 'bg-slate-950/60 border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <span>{url}</span>
                  <Copy className="w-3 h-3 opacity-70" />
                </button>
              ))
            ) : (
              <span className={`font-mono ${subTextClass}`}>http://127.0.0.1:{status.port}</span>
            )}

            {status.hasKey && (
              <div className="inline-flex items-center gap-2 ml-auto">
                <span className="text-amber-500 font-semibold">
                  {isKo ? '기존 연결 키 적용됨' : 'Pairing key active'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleClearExistingKey()}
                  className="px-2 py-1 rounded-md border border-amber-500/40 text-amber-500 hover:bg-amber-500/10 font-bold cursor-pointer"
                >
                  {isKo ? '키 해제' : 'Clear Key'}
                </button>
              </div>
            )}
          </div>
        )}

        {!isInstalledEdition && (
          <div className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            isLight
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}>
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              {isKo
                ? 'HTTP 수신 서버는 설치형(Install) Windows 앱에서만 실행할 수 있습니다. 작업장 PC에서 보낼 때는 출고 검수서 탭의 ‘서버 전송’을 사용하세요.'
                : 'The HTTP receiver runs only on the installed Windows edition.'}
            </span>
          </div>
        )}

        {status.lastError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{status.lastError}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              notice.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
            }`}
          >
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}
      </section>

      {/* Search & Simple Kind Filter */}
      {isInstalledEdition && (
        <section className={`rounded-2xl border p-4 space-y-4 ${panelClass}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${subTextClass}`} />
              <input
                id="inbox-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  isKo
                    ? '고객명, 연락처(하이픈 제외), 문서번호, 보낸 PC 검색...'
                    : 'Search customer, phone, cert no, sender...'
                }
                className={`w-full pl-9 pr-8 py-2 rounded-xl border text-xs ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
                    : 'bg-slate-950/60 border-white/15 text-white placeholder:text-slate-500'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  data-testid="inbox-search-clear-btn"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  aria-label={isKo ? '검색어 지우기' : 'Clear search'}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-slate-500/20 cursor-pointer ${subTextClass}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  ['all', isKo ? '전체' : 'All'],
                  ['delivery', isKo ? '출고 검수서' : 'Delivery'],
                  ['diagnostic', isKo ? '자동 진단' : 'Diagnostic']
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setKindFilter(value);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    kindFilter === value
                      ? 'bg-indigo-600 text-white'
                      : isLight
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
              <span className={`ml-2 text-xs font-mono tabular-nums ${subTextClass}`}>
                {isKo ? `총 ${displayTotal}건` : `${displayTotal} total`}
              </span>
            </div>
          </div>

          {/* Received List */}
          {visibleItems.length === 0 ? (
            <div className={`py-12 text-center space-y-2 ${subTextClass}`}>
              <Printer className="w-8 h-8 mx-auto opacity-40" />
              <p className="text-sm font-semibold">
                {isLoading
                  ? isKo ? '수신 목록을 불러오는 중...' : 'Loading received reports...'
                  : isKo ? '아직 수신된 보고서가 없습니다.' : 'No reports received yet.'}
              </p>
              <p className="text-xs opacity-80">
                {status.running
                  ? isKo
                    ? '작업장 PC에서 검수서를 전송하면 5초 안에 자동으로 여기에 표시됩니다.'
                    : 'Reports sent from workshop PCs appear here automatically within 5 seconds.'
                  : isKo
                  ? '상단의 ‘수신 시작’ 버튼을 눌러 대기를 시작하세요.'
                  : 'Click Start above to begin listening.'}
              </p>
            </div>
          ) : (
            <div className={`divide-y rounded-xl border ${isLight ? 'divide-slate-200 border-slate-200' : 'divide-white/10 border-white/10'}`}>
              {visibleItems.map((entry) => {
                const isBusy = busyItemId === entry.id;
                const isConfirmDelete = confirmDeleteId === entry.id;
                const verdictText =
                  entry.verdict === 'pass'
                    ? isKo ? '합격' : 'PASS'
                    : entry.verdict === 'fail'
                    ? isKo ? '불량' : 'FAIL'
                    : isKo ? '대기' : 'PENDING';
                const verdictClass =
                  entry.verdict === 'pass'
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : entry.verdict === 'fail'
                    ? 'bg-rose-500/15 text-rose-500'
                    : 'bg-amber-500/15 text-amber-500';
                return (
                  <div
                    key={entry.id}
                    className={`p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                      isLight ? 'hover:bg-slate-50' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                            entry.kind === 'delivery'
                              ? 'bg-indigo-500/15 text-indigo-400'
                              : isLight
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {entry.kind === 'delivery' ? (
                            <ClipboardCheck className="w-3 h-3" />
                          ) : (
                            <Stethoscope className="w-3 h-3" />
                          )}
                          {entry.kind === 'delivery'
                            ? isKo ? '출고 검수서' : 'Delivery'
                            : entry.kind === 'diagnostic'
                            ? isKo ? '자동 진단' : 'Diagnostic'
                            : isKo ? '감사' : 'Audit'}
                        </span>
                        <span className="text-sm font-bold truncate">{entry.title}</span>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${verdictClass}`}>
                          {verdictText}
                        </span>
                      </div>
                      <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs ${subTextClass}`}>
                        <span className="font-mono tabular-nums">{formatReceivedTime(entry.receivedAt)}</span>
                        <span>
                          {[entry.senderLabel || entry.hostname, entry.sourceIp].filter(Boolean).join(' · ') || '-'}
                        </span>
                        {entry.summaryLine && <span className="truncate max-w-md">{entry.summaryLine}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handlePrintEntry(entry)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
                        {isKo ? '바로 인쇄' : 'Print'}
                      </button>
                      <button
                        type="button"
                        data-testid="inbox-edit-print-btn"
                        disabled={isBusy}
                        onClick={() => void handleEditAndPrintEntry(entry)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                          isLight
                            ? 'border-indigo-300 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100'
                            : 'border-indigo-500/40 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20'
                        }`}
                      >
                        <FileEdit className="w-3.5 h-3.5" />
                        {isKo ? '편집 후 인쇄' : 'Edit & Print'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handlePreviewEntry(entry)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                          isLight
                            ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'border-white/15 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {isKo ? '미리보기' : 'Preview'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteEntry(entry)}
                        className={`inline-flex items-center gap-1 px-2.5 py-2 min-h-[36px] rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                          isConfirmDelete
                            ? 'border-rose-500 bg-rose-600 text-white'
                            : isLight
                            ? 'border-slate-300 text-slate-600 hover:text-rose-600 hover:border-rose-300'
                            : 'border-white/15 text-slate-400 hover:text-rose-400 hover:border-rose-500/40'
                        }`}
                        title={isKo ? '삭제' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {isConfirmDelete ? (isKo ? '삭제 확인' : 'Confirm') : null}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold disabled:opacity-40 cursor-pointer ${
                  isLight ? 'border-slate-300 text-slate-700' : 'border-white/15 text-slate-200'
                }`}
              >
                {isKo ? '이전' : 'Prev'}
              </button>
              <span className={`text-xs font-mono tabular-nums ${subTextClass}`}>
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || isLoading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold disabled:opacity-40 cursor-pointer ${
                  isLight ? 'border-slate-300 text-slate-700' : 'border-white/15 text-slate-200'
                }`}
              >
                {isKo ? '다음' : 'Next'}
              </button>
            </div>
          )}
        </section>
      )}

      {/* A4 Sandboxed Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70"
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.title}
        >
          <div className={`w-full max-w-4xl h-[90vh] rounded-2xl border flex flex-col overflow-hidden ${panelClass}`}>
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
              <h3 className="text-sm font-bold truncate">{previewDoc.title}</h3>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const started = printHtmlViaHiddenIframe(previewDoc.html);
                    if (started) {
                      flashNotice('ok', isKo ? `'${previewDoc.title}' 인쇄 창을 열었습니다.` : `Opened print dialog for '${previewDoc.title}'.`);
                    } else {
                      flashNotice('err', isKo ? '인쇄 창을 열지 못했습니다. PDF 저장을 이용해 주세요.' : 'Could not open print dialog. Try saving as PDF.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {isKo ? '인쇄' : 'Print'}
                </button>
                <button
                  type="button"
                  disabled={isSavingPdf}
                  onClick={() => void handleExportPreviewPdf()}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer disabled:opacity-50 ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {isSavingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                  {isKo ? 'PDF 저장' : 'Save PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  aria-label={isKo ? '닫기' : 'Close'}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    isLight ? 'hover:bg-slate-100 text-slate-600' : 'hover:bg-white/10 text-slate-300'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className={`flex-1 overflow-auto p-3 flex justify-center ${isLight ? 'bg-slate-200/80' : 'bg-slate-950/85'}`}>
              <div className="w-full max-w-[820px] min-h-[1080px] bg-white rounded-lg shadow-xl overflow-hidden border border-slate-300/80">
                <iframe
                  title={previewDoc.title}
                  sandbox=""
                  srcDoc={previewDoc.html}
                  className="w-full h-full min-h-[1080px] border-0 bg-white"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <CustomPrintTemplateModal
        isOpen={showTemplateModal || Boolean(editReportSession)}
        onClose={() => {
          setShowTemplateModal(false);
          setEditReportSession(null);
        }}
        isLight={isLight}
        isKo={isKo}
        initialDocType={editReportSession ? editReportSession.docType : 'receipt'}
        seedDraftOverride={editReportSession?.draft ?? null}
        seedOverrides={editReportSession?.overrides}
        editMode={editReportSession ? 'report_edit' : 'template'}
        sessionTitle={editReportSession ? `${isKo ? '수신 보고서 편집' : 'Edit Report'} — ${editReportSession.title}` : undefined}
      />
    </div>
  );
};

export default ServerInboxTab;
