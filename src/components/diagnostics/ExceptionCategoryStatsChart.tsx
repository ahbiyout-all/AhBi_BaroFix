import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Download, Image as ImageIcon, Trash2 } from 'lucide-react';
import type { ScanIssue } from '@/services/windowsAutoScanner';
import {
  HomeOfficeExclusionCategory,
  HomeOfficeExclusionPrefs,
  StatsRangeFilter,
  buildCategoryRuleBreakdownChartData,
  buildCumulativeFilterTrendChartData,
  buildTopFilteredItemsChartData,
  clearFilteredExclusionStats,
  filterStatsByRange,
  formatExceptionStatsCsv
} from '@/services/homeOfficeExclusionService';

interface ExceptionCategoryStatsChartProps {
  isLight: boolean;
  isKo: boolean;
  prefs: HomeOfficeExclusionPrefs;
  reportIssues?: ScanIssue[];
  reportScanId?: string;
  onStatsCleared?: () => void;
  onSelectCategory?: (category: HomeOfficeExclusionCategory) => void;
  onExportNotice?: (ok: boolean, message: string) => void;
  scrollToTop10Token?: number;
}

type ChartMode = 'cumulative_bar' | 'trend_area' | 'top_items';
type BarDataset = 'rules' | 'filtered';

interface TooltipPayloadEntry {
  name?: string;
  value?: number | string;
  color?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  isLight: boolean;
  isKo: boolean;
}

const ChartTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
  isLight,
  isKo
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const total = payload.reduce((acc, item) => acc + (Number(item.value) || 0), 0);
  return (
    <div
      className={`px-3 py-2 rounded-lg border shadow-lg text-xs space-y-1 ${
        isLight
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-slate-900 border-white/15 text-slate-100'
      }`}
    >
      <div className="font-bold pb-1 border-b border-slate-500/20">{label}</div>
      {payload.map((entry, idx) => (
        <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-[11px]">
            <span
              className="w-2 h-2 rounded-xs shrink-0"
              style={{ backgroundColor: entry.color || '#0d9488' }}
            />
            <span>{entry.name}</span>
          </span>
          <span className="font-mono tabular-nums font-semibold">
            {Number(entry.value) || 0}
            {isKo ? '건' : ''}
          </span>
        </div>
      ))}
      {payload.length > 1 && (
        <div className="pt-1 border-t border-slate-500/20 flex items-center justify-between gap-4 text-[11px] font-bold">
          <span>{isKo ? '합계' : 'Total'}</span>
          <span className="font-mono tabular-nums">
            {total}
            {isKo ? '건' : ''}
          </span>
        </div>
      )}
    </div>
  );
};

const SERIES_COLORS = {
  dev_diag: '#0284c7',
  cache_cleanup: '#0d9488',
  perf_tuning: '#d97706',
  optional_service: '#7c3aed',
  builtin: '#0d9488',
  auto: '#7c3aed',
  manual: '#d97706',
  cumulativeFiltered: '#0284c7',
  filteredNow: '#10b981',
  guarded: '#e11d48'
} as const;

const downloadBlobFile = (filename: string, content: string | Blob, mimeType?: string) => {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const ExceptionCategoryStatsChart: React.FC<ExceptionCategoryStatsChartProps> = ({
  isLight,
  isKo,
  prefs,
  reportIssues = [],
  reportScanId,
  onStatsCleared,
  onSelectCategory,
  onExportNotice,
  scrollToTop10Token = 0
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('cumulative_bar');
  const [barDataset, setBarDataset] = useState<BarDataset>('filtered');
  const [range, setRange] = useState<StatsRangeFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const chartWrapperRef = useRef<HTMLDivElement | null>(null);
  const top10SectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollToTop10Token > 0 && top10SectionRef.current) {
      top10SectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [scrollToTop10Token]);

  const scopedHistory = useMemo(
    () => filterStatsByRange(prefs.filterStatsHistory || [], range),
    [prefs.filterStatsHistory, range]
  );
  const breakdownData = useMemo(
    () => buildCategoryRuleBreakdownChartData(prefs, reportIssues, range),
    [prefs, reportIssues, range]
  );
  const trendData = useMemo(
    () => buildCumulativeFilterTrendChartData(prefs, range),
    [prefs, range]
  );
  const topItemsData = useMemo(
    () =>
      buildTopFilteredItemsChartData(prefs, reportIssues, range, 10).map((item) => {
        const rawLabel = isKo ? item.nameKo : item.nameEn;
        return {
          ...item,
          shortLabel: rawLabel.length > 22 ? `${rawLabel.slice(0, 21)}…` : rawLabel
        };
      }),
    [prefs, reportIssues, range, isKo]
  );

  const isCurrentScanRecorded = useMemo(() => {
    if (!reportScanId) return false;
    return scopedHistory.some((s) => s.scanId === reportScanId);
  }, [scopedHistory, reportScanId]);

  const barChartData = useMemo(
    () =>
      breakdownData.map((d) => ({
        category: d.category,
        name: isKo ? d.nameKo : d.nameEn,
        builtin: d.builtin,
        auto: d.auto,
        manual: d.manual,
        priorFiltered: isCurrentScanRecorded
          ? Math.max(0, d.cumulativeFiltered - d.filteredNow)
          : d.cumulativeFiltered,
        cumulativeFiltered: d.cumulativeFiltered,
        filteredNow: d.filteredNow,
        cumulativeGuarded: Math.max(d.cumulativeGuarded, d.guardedNow),
        totalRules: d.totalRules
      })),
    [breakdownData, isKo, isCurrentScanRecorded]
  );

  const totals = useMemo(() => {
    let cumulativeFiltered = 0;
    let cumulativeGuarded = 0;
    let filteredNow = 0;
    let activeRules = 0;
    for (const d of breakdownData) {
      cumulativeFiltered += d.cumulativeFiltered;
      cumulativeGuarded += Math.max(d.cumulativeGuarded, d.guardedNow);
      filteredNow += d.filteredNow;
      activeRules += d.totalRules;
    }
    return {
      cumulativeFiltered,
      cumulativeGuarded,
      filteredNow,
      activeRules,
      scanCount: scopedHistory.length,
      allScanCount: prefs.filterStatsHistory?.length || 0
    };
  }, [breakdownData, scopedHistory.length, prefs.filterStatsHistory]);

  const hasFilteredData =
    totals.cumulativeFiltered > 0 || totals.filteredNow > 0 || totals.cumulativeGuarded > 0;
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const hairline = isLight ? 'border-slate-200' : 'border-white/10';
  const gridStroke = isLight ? '#e2e8f0' : 'rgba(255,255,255,0.08)';
  const axisTickColor = isLight ? '#475569' : '#94a3b8';

  const handleConfirmClearStats = () => {
    clearFilteredExclusionStats();
    setConfirmClear(false);
    onStatsCleared?.();
  };

  const handleExportCsv = () => {
    try {
      const csv = formatExceptionStatsCsv(prefs, reportIssues, range, isKo);
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadBlobFile(`AhBi_Exception_Stats_${range}_${dateStr}.csv`, csv, 'text/csv;charset=utf-8');
      onExportNotice?.(
        true,
        isKo ? '오탐지 통계 CSV 파일을 저장했습니다.' : 'Exported exception statistics CSV.'
      );
    } catch {
      onExportNotice?.(
        false,
        isKo ? 'CSV 저장에 실패했습니다.' : 'Failed to export CSV.'
      );
    }
  };

  const handleExportPng = () => {
    const svg = chartWrapperRef.current?.querySelector('svg');
    if (!svg) {
      onExportNotice?.(
        false,
        isKo ? '저장할 차트가 표시되어 있지 않습니다.' : 'No chart is currently visible to export.'
      );
      return;
    }
    try {
      const rect = svg.getBoundingClientRect();
      const width = Math.max(640, Math.round(rect.width || 720));
      const height = Math.max(270, Math.round(rect.height || 290));
      const cloned = svg.cloneNode(true) as SVGSVGElement;
      cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      cloned.setAttribute('width', String(width));
      cloned.setAttribute('height', String(height));
      const serialized = new XMLSerializer().serializeToString(cloned);
      const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);
      const img = new window.Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = width * 2;
          canvas.height = height * 2;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(svgUrl);
            onExportNotice?.(false, isKo ? '이미지 캔버스 초기화 실패' : 'Canvas init failed.');
            return;
          }
          ctx.scale(2, 2);
          ctx.fillStyle = isLight ? '#ffffff' : '#0f172a';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => {
            URL.revokeObjectURL(svgUrl);
            if (!blob) {
              onExportNotice?.(false, isKo ? 'PNG 변환에 실패했습니다.' : 'PNG conversion failed.');
              return;
            }
            const dateStr = new Date().toISOString().slice(0, 10);
            downloadBlobFile(`AhBi_Exception_Chart_${chartMode}_${dateStr}.png`, blob);
            onExportNotice?.(
              true,
              isKo ? '차트 이미지를 PNG로 저장했습니다.' : 'Saved chart image as PNG.'
            );
          }, 'image/png');
        } catch {
          URL.revokeObjectURL(svgUrl);
          onExportNotice?.(false, isKo ? '차트 이미지 저장 중 오류가 발생했습니다.' : 'Chart export failed.');
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(svgUrl);
        onExportNotice?.(false, isKo ? '차트 이미지 렌더링에 실패했습니다.' : 'Chart render failed.');
      };
      img.src = svgUrl;
    } catch {
      onExportNotice?.(false, isKo ? '차트 이미지를 저장하지 못했습니다.' : 'Could not export chart image.');
    }
  };

  const handleBarSelect = (entry: { category?: HomeOfficeExclusionCategory } | null | undefined) => {
    if (entry?.category && onSelectCategory) {
      onSelectCategory(entry.category);
    }
  };

  return (
    <div data-testid="fp-stats-chart-panel" className="px-6 py-5 space-y-4 overflow-y-auto flex-1">
      {/* Unboxed KPI Strip */}
      <div className={`grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b ${hairline}`}>
        <div className="space-y-0.5">
          <div className={`text-[11px] font-medium ${mutedText}`}>
            {isKo ? '총 누적 필터링' : 'Cumulative Filtered'}
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">
            {totals.cumulativeFiltered}
            <span className={`text-xs font-normal ml-1 ${mutedText}`}>{isKo ? '건' : ''}</span>
          </div>
        </div>
        <div className="space-y-0.5">
          <div className={`text-[11px] font-medium ${mutedText}`}>
            {isKo ? '자동 보호됨 (Auto-Guard)' : 'Auto-Guard Protected'}
          </div>
          <div className={`text-xl font-bold font-mono tabular-nums ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
            {totals.cumulativeGuarded}
            <span className={`text-xs font-normal ml-1 ${mutedText}`}>{isKo ? '건' : ''}</span>
          </div>
        </div>
        <div className="space-y-0.5">
          <div className={`text-[11px] font-medium ${mutedText}`}>
            {isKo ? '현재 진단 제외됨' : 'Filtered This Scan'}
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">
            {totals.filteredNow}
            <span className={`text-xs font-normal ml-1 ${mutedText}`}>{isKo ? '건' : ''}</span>
          </div>
        </div>
        <div className="space-y-0.5">
          <div className={`text-[11px] font-medium ${mutedText}`}>
            {isKo ? '표시 회차 / 활성 규칙' : 'Scans / Active Rules'}
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">
            {totals.scanCount}
            <span className={`text-xs font-normal mx-1 ${mutedText}`}>/</span>
            {totals.activeRules}
            <span className={`text-xs font-normal ml-1 ${mutedText}`}>{isKo ? '종' : ''}</span>
          </div>
        </div>
      </div>

      {/* Mode + Range + Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-lg ${
            isLight ? 'bg-slate-100' : 'bg-slate-950/70'
          }`}
        >
          <button
            type="button"
            data-testid="fp-stats-mode-bar"
            onClick={() => setChartMode('cumulative_bar')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              chartMode === 'cumulative_bar'
                ? isLight
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'bg-slate-800 text-white shadow-xs'
                : mutedText
            }`}
          >
            {isKo ? '카테고리별 누적 막대' : 'Stacked Category'}
          </button>
          <button
            type="button"
            data-testid="fp-stats-mode-area"
            onClick={() => setChartMode('trend_area')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              chartMode === 'trend_area'
                ? isLight
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'bg-slate-800 text-white shadow-xs'
                : mutedText
            }`}
          >
            {isKo ? '누적 추이 (영역)' : 'Cumulative Trend'}
          </button>
          <button
            type="button"
            data-testid="fp-stats-mode-top"
            onClick={() => setChartMode('top_items')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              chartMode === 'top_items'
                ? isLight
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'bg-slate-800 text-white shadow-xs'
                : mutedText
            }`}
          >
            {isKo ? 'TOP 10 오탐지' : 'Top 10 Items'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Range filter */}
          <div
            className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg border ${
              isLight ? 'bg-white border-slate-200' : 'bg-slate-950/50 border-white/10'
            }`}
          >
            {(
              [
                { id: '7', ko: '최근 7회', en: '7' },
                { id: '15', ko: '최근 15회', en: '15' },
                { id: 'all', ko: '전체', en: 'All' }
              ] as Array<{ id: StatsRangeFilter; ko: string; en: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`fp-stats-range-${opt.id}`}
                onClick={() => setRange(opt.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  range === opt.id ? 'bg-teal-600 text-white' : mutedText
                }`}
              >
                {isKo ? opt.ko : opt.en}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="fp-stats-export-csv-btn"
            onClick={handleExportCsv}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
              isLight
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Download className="w-3 h-3" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            data-testid="fp-stats-export-png-btn"
            onClick={handleExportPng}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
              isLight
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <ImageIcon className="w-3 h-3" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {/* Secondary controls (dataset switch + clear) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          {chartMode === 'cumulative_bar' && (
            <div
              className={`inline-flex items-center gap-1 p-0.5 rounded-lg border ${
                isLight ? 'bg-white border-slate-200' : 'bg-slate-950/50 border-white/10'
              }`}
            >
              <button
                type="button"
                data-testid="fp-stats-dataset-filtered"
                onClick={() => setBarDataset('filtered')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  barDataset === 'filtered' ? 'bg-teal-600 text-white' : mutedText
                }`}
              >
                {isKo ? '누적 · 현재 · 자동보호' : 'Filtered & Guarded'}
              </button>
              <button
                type="button"
                data-testid="fp-stats-dataset-rules"
                onClick={() => setBarDataset('rules')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  barDataset === 'rules' ? 'bg-teal-600 text-white' : mutedText
                }`}
              >
                {isKo ? '등록 규칙 출처별' : 'Rules by Source'}
              </button>
            </div>
          )}
          {chartMode === 'cumulative_bar' && onSelectCategory && (
            <span className={mutedText}>
              {isKo
                ? '막대를 클릭하면 해당 카테고리 예외 목록으로 이동합니다.'
                : 'Click a bar to open that category in the list.'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {totals.allScanCount > 0 && !confirmClear && (
            <button
              type="button"
              data-testid="fp-stats-clear-btn"
              onClick={() => setConfirmClear(true)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-rose-950/40 hover:text-rose-300'
              }`}
            >
              <Trash2 className="w-3 h-3" />
              <span>{isKo ? '누적 통계 초기화' : 'Reset Stats'}</span>
            </button>
          )}
          {confirmClear && (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                data-testid="fp-stats-confirm-clear-btn"
                onClick={handleConfirmClearStats}
                className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                {isKo ? '초기화 확인' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-700'
                    : 'bg-white/5 border-white/15 text-slate-200'
                }`}
              >
                {isKo ? '취소' : 'Cancel'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Chart Canvas */}
      <div ref={chartWrapperRef} className={`pt-2 border-t ${hairline}`}>
        {chartMode === 'cumulative_bar' ? (
          barDataset === 'filtered' && !hasFilteredData ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-xs font-semibold">
                {isKo
                  ? '아직 예외 규칙으로 필터링된 누적 진단 이력이 없습니다.'
                  : 'No filtered scan history recorded yet.'}
              </p>
              <p className={`text-[11px] ${mutedText}`}>
                {isKo
                  ? '제외 프로필이나 수동 예외를 활성화한 상태에서 자동 오류 스캔을 실행하면 카테고리별 누적 건수가 자동으로 쌓입니다.'
                  : 'Run an auto scan with active exclusion rules to accumulate filtered counts by category.'}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setBarDataset('rules')}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {isKo ? '등록된 규칙 출처 분포 보기' : 'View Active Rule Distribution'}
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full h-[270px] min-w-0" data-testid="fp-stats-bar-chart">
              <ResponsiveContainer width="100%" height={270} minWidth={0}>
                <BarChart
                  data={barChartData}
                  margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={{ stroke: gridStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={36}
                  />
                  <Tooltip content={<ChartTooltip isLight={isLight} isKo={isKo} />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {barDataset === 'filtered' ? (
                    <>
                      <Bar
                        dataKey="priorFiltered"
                        stackId="filtered"
                        name={isKo ? '이전 누적 필터링' : 'Prior Cumulative'}
                        fill={SERIES_COLORS.cumulativeFiltered}
                        maxBarSize={48}
                        className={onSelectCategory ? 'cursor-pointer' : undefined}
                        onClick={(data) => handleBarSelect(data as { category?: HomeOfficeExclusionCategory })}
                      />
                      <Bar
                        dataKey="filteredNow"
                        stackId="filtered"
                        name={isKo ? '현재 진단 제외' : 'This Scan Excluded'}
                        fill={SERIES_COLORS.filteredNow}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={48}
                        className={onSelectCategory ? 'cursor-pointer' : undefined}
                        onClick={(data) => handleBarSelect(data as { category?: HomeOfficeExclusionCategory })}
                      />
                      <Bar
                        dataKey="cumulativeGuarded"
                        name={isKo ? '자동 보호 차단(Auto-Guard)' : 'Auto-Guard Blocked'}
                        fill={SERIES_COLORS.guarded}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={32}
                        className={onSelectCategory ? 'cursor-pointer' : undefined}
                        onClick={(data) => handleBarSelect(data as { category?: HomeOfficeExclusionCategory })}
                      />
                    </>
                  ) : (
                    <>
                      <Bar
                        dataKey="builtin"
                        stackId="rules"
                        name={isKo ? '기본 규칙' : 'Built-in'}
                        fill={SERIES_COLORS.builtin}
                        maxBarSize={56}
                        className={onSelectCategory ? 'cursor-pointer' : undefined}
                        onClick={(data) => handleBarSelect(data as { category?: HomeOfficeExclusionCategory })}
                      />
                      <Bar
                        dataKey="auto"
                        stackId="rules"
                        name={isKo ? '자동 등록' : 'Auto-registered'}
                        fill={SERIES_COLORS.auto}
                        maxBarSize={56}
                        className={onSelectCategory ? 'cursor-pointer' : undefined}
                        onClick={(data) => handleBarSelect(data as { category?: HomeOfficeExclusionCategory })}
                      />
                      <Bar
                        dataKey="manual"
                        stackId="rules"
                        name={isKo ? '사용자 추가' : 'Manual'}
                        fill={SERIES_COLORS.manual}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={56}
                        className={onSelectCategory ? 'cursor-pointer' : undefined}
                        onClick={(data) => handleBarSelect(data as { category?: HomeOfficeExclusionCategory })}
                      />
                    </>
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )
        ) : chartMode === 'trend_area' ? (
          trendData.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-xs font-semibold">
                {isKo
                  ? '누적 추이 차트를 표시할 진단 기록이 아직 없습니다.'
                  : 'No recorded scan snapshots yet for the cumulative trend.'}
              </p>
              <p className={`text-[11px] ${mutedText}`}>
                {isKo
                  ? '제외 예외가 필터링되거나 자동 보호가 동작한 진단이 완료될 때마다 회차별 누적 곡선이 자동으로 추가됩니다.'
                  : 'Each scan with filtered or guarded items appends a point to this cumulative curve.'}
              </p>
            </div>
          ) : (
            <div className="w-full h-[270px] min-w-0" data-testid="fp-stats-area-chart">
              <ResponsiveContainer width="100%" height={270} minWidth={0}>
                <AreaChart
                  data={trendData}
                  margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={{ stroke: gridStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={36}
                  />
                  <Tooltip content={<ChartTooltip isLight={isLight} isKo={isKo} />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area
                    type="monotone"
                    dataKey="dev_diag"
                    stackId="1"
                    name={isKo ? '개발·진단 로그' : 'Diagnostics'}
                    stroke={SERIES_COLORS.dev_diag}
                    fill={SERIES_COLORS.dev_diag}
                    fillOpacity={0.35}
                  />
                  <Area
                    type="monotone"
                    dataKey="cache_cleanup"
                    stackId="1"
                    name={isKo ? '캐시·임시파일' : 'Caches & Temp'}
                    stroke={SERIES_COLORS.cache_cleanup}
                    fill={SERIES_COLORS.cache_cleanup}
                    fillOpacity={0.35}
                  />
                  <Area
                    type="monotone"
                    dataKey="perf_tuning"
                    stackId="1"
                    name={isKo ? '성능·전원 설정' : 'Perf & Power'}
                    stroke={SERIES_COLORS.perf_tuning}
                    fill={SERIES_COLORS.perf_tuning}
                    fillOpacity={0.35}
                  />
                  <Area
                    type="monotone"
                    dataKey="optional_service"
                    stackId="1"
                    name={isKo ? '선택 기능·환경' : 'Optional'}
                    stroke={SERIES_COLORS.optional_service}
                    fill={SERIES_COLORS.optional_service}
                    fillOpacity={0.35}
                  />
                  <Area
                    type="monotone"
                    dataKey="guardedCumulative"
                    name={isKo ? '자동 보호(Auto-Guard)' : 'Auto-Guard Blocked'}
                    stroke={SERIES_COLORS.guarded}
                    strokeDasharray="4 2"
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )
        ) : topItemsData.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <p className="text-xs font-semibold">
              {isKo
                ? '항목별 TOP 10 오탐지 기록이 아직 없습니다.'
                : 'No per-item Top 10 filtered counts recorded yet.'}
            </p>
            <p className={`text-[11px] ${mutedText}`}>
              {isKo
                ? 'v0.43.0 이후 실행된 자동 진단부터 개별 항목별 필터링 횟수가 자동 누적됩니다.'
                : 'Scans executed from v0.43.0 onward record individual item counts automatically.'}
            </p>
          </div>
        ) : (
          <div className="w-full h-[290px] min-w-0" data-testid="fp-stats-top-chart">
            <ResponsiveContainer width="100%" height={290} minWidth={0}>
              <BarChart
                data={topItemsData}
                layout="vertical"
                margin={{ top: 8, right: 20, left: 8, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="shortLabel"
                  width={150}
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip isLight={isLight} isKo={isKo} />} />
                <Bar
                  dataKey="count"
                  name={isKo ? '누적 필터링 횟수' : 'Filtered Count'}
                  radius={[0, 4, 4, 0]}
                  maxBarSize={22}
                  className={onSelectCategory ? 'cursor-pointer' : undefined}
                  onClick={(data) => handleBarSelect(data as { category?: HomeOfficeExclusionCategory })}
                >
                  {topItemsData.map((entry) => (
                    <Cell key={entry.id} fill={SERIES_COLORS[entry.category]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Always-Visible TOP 10 Most Frequent False-Positive Items Chart */}
      {chartMode !== 'top_items' && (
        <div
          ref={top10SectionRef}
          data-testid="fp-stats-top10-section"
          className={`border-t pt-4 space-y-3 ${hairline}`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold">
                {isKo
                  ? '가장 자주 걸린 오탐지 항목 TOP 10'
                  : 'Top 10 Most Frequently Filtered False Positives'}
              </h3>
              <p className={`text-[11px] ${mutedText}`}>
                {isKo
                  ? '선택한 기간 기준으로 누적 필터링 횟수가 높은 항목 순위입니다. 막대를 클릭하면 해당 카테고리 목록으로 이동합니다.'
                  : 'Ranked by cumulative filtered count in the selected range. Click a bar to filter that category.'}
              </p>
            </div>
            <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
              {isKo ? `${topItemsData.length}개 항목 표시` : `${topItemsData.length} item(s)`}
            </span>
          </div>

          {topItemsData.length === 0 ? (
            <div
              className={`py-6 px-4 rounded-xl border border-dashed text-center space-y-1 ${
                isLight ? 'border-slate-300 bg-slate-50/70' : 'border-white/15 bg-slate-950/30'
              }`}
            >
              <p className="text-xs font-semibold">
                {isKo
                  ? '아직 항목별 TOP 10 필터링 이력이 없습니다.'
                  : 'No per-item Top 10 filtered counts recorded yet.'}
              </p>
              <p className={`text-[11px] ${mutedText}`}>
                {isKo
                  ? '제외 예외가 적용된 자동 오류 스캔이 완료되면 가장 자주 걸린 항목 순위가 자동으로 채워집니다.'
                  : 'Run an auto scan with active exclusions to populate the most frequent false-positive ranking.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-start">
              <div className="lg:col-span-3 w-full h-[250px] min-w-0" data-testid="fp-stats-top10-inline-chart">
                <ResponsiveContainer width="100%" height={250} minWidth={0}>
                  <BarChart
                    data={topItemsData}
                    layout="vertical"
                    margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fill: axisTickColor, fontSize: 11 }}
                      axisLine={{ stroke: gridStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="shortLabel"
                      width={136}
                      tick={{ fill: axisTickColor, fontSize: 10.5 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ChartTooltip isLight={isLight} isKo={isKo} />} />
                    <Bar
                      dataKey="count"
                      name={isKo ? '누적 필터링 횟수' : 'Filtered Count'}
                      radius={[0, 4, 4, 0]}
                      maxBarSize={18}
                      className={onSelectCategory ? 'cursor-pointer' : undefined}
                      onClick={(data) => handleBarSelect(data as { category?: HomeOfficeExclusionCategory })}
                    >
                      {topItemsData.map((entry) => (
                        <Cell key={entry.id} fill={SERIES_COLORS[entry.category]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div
                className={`lg:col-span-2 divide-y border-t lg:border-t-0 lg:border-l lg:pl-4 ${
                  isLight ? 'divide-slate-200 border-slate-200' : 'divide-white/10 border-white/10'
                }`}
              >
                {topItemsData.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectCategory?.(item.category)}
                    className={`w-full py-1.5 flex items-center justify-between gap-2 text-left text-[11px] transition-colors ${
                      onSelectCategory ? 'cursor-pointer hover:bg-teal-500/5 px-1 rounded' : ''
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span className={`font-mono tabular-nums font-bold w-5 shrink-0 ${mutedText}`}>
                        #{idx + 1}
                      </span>
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: SERIES_COLORS[item.category] }}
                      />
                      <span className="truncate font-medium">
                        {isKo ? item.nameKo : item.nameEn}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums font-bold shrink-0">
                      {item.count}
                      {isKo ? '회' : ''}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Category Breakdown Summary Table (Clean Hairline Rows) */}
      <div className={`border-t pt-3 ${hairline}`}>
        <table className="w-full text-xs">
          <thead>
            <tr className={`border-b ${hairline} ${mutedText}`}>
              <th className="text-left py-2 font-semibold">{isKo ? '카테고리' : 'Category'}</th>
              <th className="text-right py-2 font-semibold">{isKo ? '기본 활성' : 'Built-in'}</th>
              <th className="text-right py-2 font-semibold">{isKo ? '자동 등록' : 'Auto'}</th>
              <th className="text-right py-2 font-semibold">{isKo ? '사용자 추가' : 'Manual'}</th>
              <th className="text-right py-2 font-semibold">{isKo ? '현재 제외' : 'This Scan'}</th>
              <th className="text-right py-2 font-semibold">{isKo ? '누적 필터링' : 'Cumulative'}</th>
              <th className="text-right py-2 font-semibold">{isKo ? '자동 보호' : 'Guarded'}</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-white/10'}`}>
            {breakdownData.map((row) => (
              <tr
                key={row.category}
                onClick={() => onSelectCategory?.(row.category)}
                className={onSelectCategory ? 'cursor-pointer hover:bg-teal-500/5 transition-colors' : undefined}
              >
                <td className="py-2 font-medium">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: SERIES_COLORS[row.category] }}
                    />
                    <span>{isKo ? row.nameKo : row.nameEn}</span>
                  </span>
                </td>
                <td className="py-2 text-right font-mono tabular-nums">{row.builtin}</td>
                <td className="py-2 text-right font-mono tabular-nums">{row.auto}</td>
                <td className="py-2 text-right font-mono tabular-nums">{row.manual}</td>
                <td className="py-2 text-right font-mono tabular-nums">{row.filteredNow}</td>
                <td className="py-2 text-right font-mono tabular-nums font-bold">
                  {row.cumulativeFiltered}
                </td>
                <td className={`py-2 text-right font-mono tabular-nums font-semibold ${row.cumulativeGuarded > 0 || row.guardedNow > 0 ? (isLight ? 'text-rose-700' : 'text-rose-400') : ''}`}>
                  {Math.max(row.cumulativeGuarded, row.guardedNow)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
