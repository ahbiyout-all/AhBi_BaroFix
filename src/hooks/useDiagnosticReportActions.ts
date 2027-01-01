import { useEffect, useRef, useState } from 'react';
import {
  formatDiagnosticReportCsv,
  formatDiagnosticReportHtml,
  formatDiagnosticReportMarkdown,
  type FullScanReport,
  type ScanIssue
} from '@/services/windowsAutoScanner';
import { formatDiagnosticSummaryText } from '@/services/diagnosticReportFormatter';
import { buildPortableReportBundle } from '@/services/reportBundleService';
import {
  buildDiagnosticServerPayload,
  loadServerEndpoint,
  submitReportToConfiguredServer
} from '@/services/reportServerService';
import { printHtmlViaHiddenIframe } from '@/services/printTemplateService';
import { CURRENT_APP_VERSION } from '@/services/gitHubUpdaterService';
import type { ScanComparisonDiff } from '@/services/scanIntelligence';
import type { PolicyLockOverrideEntry } from '@/services/environmentContextService';
import type { StatusBannerItem } from '@/types';

interface UseDiagnosticReportActionsParams {
  report: FullScanReport | null;
  isKo: boolean;
  activeReportIssues: ScanIssue[];
  issueStates: Record<string, string>;
  activeComparisonDiff: ScanComparisonDiff | null;
  activePolicyOverrides: PolicyLockOverrideEntry[];
  setStatusBanner: (banner: StatusBannerItem | null) => void;
  setShowServerModal: (open: boolean) => void;
}

const triggerDownload = (content: string, filename: string, mimeType: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const useDiagnosticReportActions = ({
  report,
  isKo,
  activeReportIssues,
  issueStates,
  activeComparisonDiff,
  activePolicyOverrides,
  setStatusBanner,
  setShowServerModal
}: UseDiagnosticReportActionsParams) => {
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [isSendingServer, setIsSendingServer] = useState<boolean>(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const exportMarkdown = () => {
    if (!report) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      formatDiagnosticReportMarkdown(report, isKo, activeComparisonDiff, activePolicyOverrides),
      `AhBi_BaroFix_Diagnostic_Report_${dateStamp}.md`,
      'text/markdown;charset=utf-8'
    );
    setStatusBanner({
      id: `autoscan-export-md-${Date.now()}`,
      title: isKo ? 'Markdown 리포트 저장됨' : 'Markdown Report Exported',
      message: isKo
        ? `상세 점검 내역(${report.totalChecks}개 항목)을 .md 파일로 다운로드했습니다.`
        : `Downloaded Markdown diagnostic report covering ${report.totalChecks} checks.`,
      type: 'success',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  };

  const exportJson = () => {
    if (!report) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      buildPortableReportBundle(report, CURRENT_APP_VERSION, activeComparisonDiff, activePolicyOverrides),
      `AhBi_BaroFix_Diagnostic_Data_${dateStamp}.json`,
      'application/json;charset=utf-8'
    );
    setStatusBanner({
      id: `autoscan-export-json-${Date.now()}`,
      title: isKo ? 'JSON 진단 번들 저장됨' : 'JSON Report Bundle Exported',
      message: isKo
        ? `구조화된 진단 결과(${report.totalChecks}개 항목)를 이동식 .json 파일로 다운로드했습니다.`
        : `Downloaded portable JSON diagnostic bundle (${report.totalChecks} checks).`,
      type: 'success',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  };

  const exportHtml = () => {
    if (!report) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const remediationSummary = activeReportIssues
      .filter((iss) => issueStates[iss.id])
      .map((iss) => ({
        title: isKo ? iss.titleKo : iss.titleEn,
        fixKey: iss.recommendedFixKey,
        state: issueStates[iss.id]
      }));
    triggerDownload(
      formatDiagnosticReportHtml(report, isKo, activeComparisonDiff, remediationSummary, activePolicyOverrides),
      `AhBi_BaroFix_Diagnostic_Report_${dateStamp}.html`,
      'text/html;charset=utf-8'
    );
    setStatusBanner({
      id: `autoscan-export-html-${Date.now()}`,
      title: isKo ? 'HTML 인쇄용 리포트 저장됨' : 'HTML Report Exported',
      message: isKo
        ? `브라우저 인쇄/PDF 변환이 가능한 HTML 진단 리포트(${report.totalChecks}개 항목)를 다운로드했습니다.`
        : `Downloaded standalone printable HTML report covering ${report.totalChecks} checks.`,
      type: 'success',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  };

  const exportCsv = (customFormatter: typeof formatDiagnosticReportCsv = formatDiagnosticReportCsv) => {
    if (!report) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      customFormatter(report, isKo, activePolicyOverrides),
      `AhBi_BaroFix_Diagnostic_Report_${dateStamp}.csv`,
      'text/csv;charset=utf-8'
    );
    setStatusBanner({
      id: `autoscan-export-csv-${Date.now()}`,
      title: isKo ? 'CSV 진단 리포트 저장됨' : 'CSV Report Exported',
      message: isKo
        ? `엑셀·스프레드시트 호환 CSV 리포트(${report.issues.length}건 이슈 · ${report.totalChecks}개 항목)를 다운로드했습니다.`
        : `Downloaded Excel-compatible CSV report (${report.issues.length} issues, ${report.totalChecks} checks).`,
      type: 'success',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  };

  const saveEasySummary = () => {
    if (!report) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      '\uFEFF' + formatDiagnosticSummaryText(report, isKo, activeComparisonDiff, activePolicyOverrides),
      `AhBi_BaroFix_Easy_Summary_${dateStamp}.txt`,
      'text/plain;charset=utf-8'
    );
    setStatusBanner({
      id: `autoscan-export-summary-txt-${Date.now()}`,
      title: isKo ? '쉬운 요약 보고서 저장됨' : 'Easy Summary Saved',
      message: isKo
        ? `누구나 읽기 쉬운 텍스트 요약 보고서(${report.issues.length}건)를 저장했습니다.`
        : `Saved plain-language text summary (${report.issues.length} issues).`,
      type: 'success',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
  };

  const sendReportToServer = async () => {
    if (!report || isSendingServer) return;
    const cfg = loadServerEndpoint();
    const ts = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (!cfg.host.trim()) {
      setShowServerModal(true);
      setStatusBanner({
        id: `autoscan-srv-cfg-${Date.now()}`,
        title: isKo ? '서버 IP 설정 필요' : 'Server IP Required',
        message: isKo ? '전송할 서버 IP 주소를 먼저 입력하고 저장해 주세요.' : 'Enter and save a server IP address first.',
        type: 'warning',
        timestamp: ts()
      });
      return;
    }
    setIsSendingServer(true);
    try {
      const res = await submitReportToConfiguredServer(
        buildDiagnosticServerPayload(report, isKo, cfg.senderLabel),
        cfg
      );
      const message = res.success
        ? res.status === 'duplicate'
          ? isKo
            ? '동일 진단 보고서가 이미 서버에 보관되어 있습니다.'
            : 'Identical diagnostic report already stored on server.'
          : isKo
          ? `서버(${cfg.host})로 자동 진단 보고서를 전송했습니다.`
          : `Sent diagnostic report to ${cfg.host}.`
        : res.queued
        ? isKo
          ? `대기열에 보관했습니다. (${res.error})`
          : `Queued for retry. (${res.error})`
        : res.error || '';
      setStatusBanner({
        id: `autoscan-srv-${Date.now()}`,
        title: res.success ? (isKo ? '서버 전송 완료' : 'Sent to Server') : isKo ? '서버 전송 실패' : 'Server Send Failed',
        message,
        type: res.success ? 'success' : 'warning',
        timestamp: ts()
      });
    } finally {
      setIsSendingServer(false);
    }
  };

  const printReport = () => {
    if (!report) return;
    const remediationSummary = activeReportIssues
      .filter((iss) => issueStates[iss.id])
      .map((iss) => ({
        title: isKo ? iss.titleKo : iss.titleEn,
        fixKey: iss.recommendedFixKey,
        state: issueStates[iss.id]
      }));
    const html = formatDiagnosticReportHtml(
      report,
      isKo,
      activeComparisonDiff,
      remediationSummary,
      activePolicyOverrides
    );
    const printed = printHtmlViaHiddenIframe(html);
    if (printed) {
      setStatusBanner({
        id: `autoscan-print-${Date.now()}`,
        title: isKo ? '인쇄 창 열림' : 'Print Dialog Opened',
        message: isKo
          ? '진단 결과 리포트의 인쇄 또는 PDF 저장을 진행할 수 있습니다.'
          : 'Ready to print or save the diagnostic report as PDF.',
        type: 'info',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
    } else {
      exportHtml();
    }
  };

  const copySummary = async () => {
    if (!report) return;
    const md = formatDiagnosticReportMarkdown(report, isKo, activeComparisonDiff, activePolicyOverrides);
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = md;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedSummary(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedSummary(false), 2000);
      setStatusBanner({
        id: `autoscan-copy-${Date.now()}`,
        title: isKo ? '진단 요약 복사됨' : 'Report Copied to Clipboard',
        message: isKo
          ? '전체 진단 리포트 요약을 클립보드에 복사했습니다.'
          : 'Copied full diagnostic summary to clipboard.',
        type: 'success',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
    } else {
      exportMarkdown();
    }
  };

  return {
    copiedSummary,
    isSendingServer,
    exportMarkdown,
    exportJson,
    exportHtml,
    exportCsv,
    saveEasySummary,
    sendReportToServer,
    printReport,
    copySummary
  };
};
