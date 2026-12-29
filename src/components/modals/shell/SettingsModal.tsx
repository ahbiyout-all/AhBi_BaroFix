import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Moon, RotateCcw, Save, ScanSearch, Settings, SlidersHorizontal, Store, Sun, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { THEMES } from '@/constants';
import {
  DeliveryShopProfile,
  loadShopProfile,
  saveShopProfile
} from '@/services/deliveryInspectionService';
import { syncShopFieldsToCustomTemplateStorage } from '@/services/printTemplateService';
import {
  SHOP_PROFILE_CHANGE_EVENT,
  ShopImageKind,
  ShopStampSignatureUploader,
  emitShopProfileChange
} from '@/components/delivery/ShopStampSignatureUploader';
import {
  HomeOfficeExclusionPrefs,
  loadHomeOfficeExclusionPrefs,
  subscribeHomeOfficeExclusionChange
} from '@/services/homeOfficeExclusionService';
import {
  REMEDIATION_BASELINE_RESET_EVENT,
  RemediationBaselineSummary,
  clearRemediationBaseline,
  emitRemediationBaselineReset,
  getRemediationBaselineSummary
} from '@/services/remediationBaselineService';
import { FalsePositiveExceptionManagerModal } from '@/components/diagnostics/FalsePositiveExceptionManagerModal';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: 'KO' | 'EN';
  initialTab?: 'shop' | 'general';
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  lang,
  initialTab = 'shop'
}) => {
  const isKo = lang === 'KO';
  const { themeId, setThemeId, setLang, uiMode, setUiMode, activeTaskLock } = useAppStore();
  const isLight = Boolean(THEMES[themeId]?.isLight);

  const [activeTab, setActiveTab] = useState<'shop' | 'general'>(initialTab);
  const [shop, setShop] = useState<DeliveryShopProfile>(() => loadShopProfile());
  const [homeOfficePrefs, setHomeOfficePrefs] = useState<HomeOfficeExclusionPrefs>(() =>
    loadHomeOfficeExclusionPrefs()
  );
  const [baselineSummary, setBaselineSummary] = useState<RemediationBaselineSummary>(() =>
    getRemediationBaselineSummary()
  );
  const [confirmBaselineReset, setConfirmBaselineReset] = useState(false);
  const [isResettingBaseline, setIsResettingBaseline] = useState(false);
  const [showFpManager, setShowFpManager] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setShop(loadShopProfile());
    setHomeOfficePrefs(loadHomeOfficeExclusionPrefs());
    setBaselineSummary(getRemediationBaselineSummary());
    setConfirmBaselineReset(false);
    setNotice(null);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    return subscribeHomeOfficeExclusionChange(setHomeOfficePrefs);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const handleProfileSync = () => {
      setShop(loadShopProfile());
    };
    const handleBaselineSync = () => {
      setBaselineSummary(getRemediationBaselineSummary());
    };
    window.addEventListener(SHOP_PROFILE_CHANGE_EVENT, handleProfileSync);
    window.addEventListener(REMEDIATION_BASELINE_RESET_EVENT, handleBaselineSync);
    return () => {
      window.removeEventListener(SHOP_PROFILE_CHANGE_EVENT, handleProfileSync);
      window.removeEventListener(REMEDIATION_BASELINE_RESET_EVENT, handleBaselineSync);
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const flash = (ok: boolean, text: string) => {
    setNotice({ ok, text });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
      noticeTimerRef.current = null;
    }, 3200);
  };

  const inputClass = isLight
    ? 'w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40'
    : 'w-full px-3 py-1.5 rounded-lg border border-white/15 bg-slate-950/60 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400/40';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  const handleSaveShopInfo = () => {
    const saved = saveShopProfile(shop);
    setShop(saved);
    syncShopFieldsToCustomTemplateStorage(saved);
    emitShopProfileChange(saved);
    flash(true, isKo ? '매장 기본 정보와 출력 템플릿을 함께 저장했습니다.' : 'Shop profile and print template saved.');
  };

  const handleImageChange = (kind: ShopImageKind, dataUrl: string | undefined) => {
    const nextShop: DeliveryShopProfile =
      kind === 'stamp'
        ? { ...shop, stampImageDataUrl: dataUrl }
        : { ...shop, signatureImageDataUrl: dataUrl };
    const saved = saveShopProfile(nextShop);
    setShop(saved);
    emitShopProfileChange(saved);
    if (dataUrl) {
      flash(
        true,
        kind === 'stamp'
          ? isKo
            ? '매장 도장 이미지를 등록하고 저장했습니다.'
            : 'Shop stamp image saved.'
          : isKo
          ? '담당자 사인 이미지를 등록하고 저장했습니다.'
          : 'Technician signature image saved.'
      );
    } else {
      flash(
        true,
        kind === 'stamp'
          ? isKo
            ? '등록된 매장 도장 이미지를 삭제했습니다.'
            : 'Shop stamp removed.'
          : isKo
          ? '등록된 담당자 사인 이미지를 삭제했습니다.'
          : 'Technician signature removed.'
      );
    }
  };

  const handleResetBaseline = async (rescanFull: boolean) => {
    if (isResettingBaseline || activeTaskLock) return;
    setIsResettingBaseline(true);
    try {
      await clearRemediationBaseline();
      if (!mountedRef.current) return;
      setBaselineSummary(getRemediationBaselineSummary());
      setConfirmBaselineReset(false);
      emitRemediationBaselineReset({ rescanFull });
      if (rescanFull) {
        onClose();
      } else {
        flash(
          true,
          isKo
            ? '수정 항목 베이스라인 캐시를 초기화했습니다. 다음 검사부터 전체 항목을 처음부터 점검합니다.'
            : 'Remediation baseline cache cleared. Next scan will run a fresh full check.'
        );
      }
    } catch {
      if (mountedRef.current) {
        flash(
          false,
          isKo
            ? '베이스라인 캐시 초기화 중 오류가 발생했습니다.'
            : 'Failed to reset remediation baseline cache.'
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsResettingBaseline(false);
      }
    }
  };

  return (
    <div
      data-testid="settings-modal"
      className={`rounded-2xl border overflow-hidden shadow-2xl ${
        isLight
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-slate-900 border-white/10 text-slate-100'
      }`}
    >
      {/* Header */}
      <div
        className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Settings className="w-5 h-5 text-indigo-500 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold truncate">
              {isKo ? '환경 설정 · 매장 도장/사인 관리' : 'Settings & Shop Profile'}
            </h2>
            <p className={`text-[11px] truncate ${mutedText}`}>
              {isKo
                ? '출고 검수서에 자동 인쇄되는 도장·사인 이미지와 기본 환경을 설정합니다.'
                : 'Configure shop stamp/signature images and application preferences.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={isKo ? '닫기' : 'Close'}
          className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
            isLight
              ? 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
              : 'border-white/15 bg-white/5 hover:bg-white/10 text-slate-200'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div
        className={`px-5 pt-3 border-b flex items-center gap-2 ${
          isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-slate-900'
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('shop')}
          data-testid="settings-tab-shop"
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'shop'
              ? 'border-indigo-500 text-indigo-500'
              : `border-transparent ${mutedText} hover:text-indigo-400`
          }`}
        >
          <Store className="w-3.5 h-3.5" />
          <span>{isKo ? '매장 정보 · 도장/사인' : 'Shop & Stamp/Sign'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          data-testid="settings-tab-general"
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'general'
              ? 'border-indigo-500 text-indigo-500'
              : `border-transparent ${mutedText} hover:text-indigo-400`
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{isKo ? '일반 설정' : 'General'}</span>
        </button>
      </div>

      {/* Body */}
      <div className="p-5 max-h-[72vh] overflow-y-auto space-y-4">
        {notice && (
          <div
            role={notice.ok ? 'status' : 'alert'}
            className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
              notice.ok
                ? isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                : isLight
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
            }`}
          >
            {notice.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {activeTab === 'shop' ? (
          <div className="space-y-4">
            {/* Reusable Stamp & Signature Upload/Preview Component */}
            <ShopStampSignatureUploader
              isLight={isLight}
              isKo={isKo}
              stampImageDataUrl={shop.stampImageDataUrl}
              signatureImageDataUrl={shop.signatureImageDataUrl}
              shopName={shop.shopName}
              engineerName={shop.technicianName}
              showPrintPreview={true}
              onChange={handleImageChange}
              onError={(msg) => flash(false, msg)}
            />

            {/* Shop Basic Info Form */}
            <div
              className={`pt-4 border-t space-y-3 ${
                isLight ? 'border-slate-200' : 'border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold">
                  {isKo ? '매장 기본 정보 (출고 검수서 자동 기입)' : 'Shop Profile Defaults'}
                </span>
                <button
                  type="button"
                  onClick={handleSaveShopInfo}
                  data-testid="settings-save-shop-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isKo ? '매장 정보 저장' : 'Save Shop Info'}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className={`block text-[10.5px] font-semibold ${mutedText}`}>
                    {isKo ? '상호명' : 'Shop Name'}
                  </span>
                  <input
                    type="text"
                    className={inputClass}
                    value={shop.shopName}
                    onChange={(e) => setShop({ ...shop, shopName: e.target.value })}
                    placeholder={isKo ? '예: (주)청운정보시스템' : 'e.g. Acme PC Shop'}
                  />
                </label>
                <label className="space-y-1">
                  <span className={`block text-[10.5px] font-semibold ${mutedText}`}>
                    {isKo ? '담당자 (엔지니어)' : 'Technician Name'}
                  </span>
                  <input
                    type="text"
                    className={inputClass}
                    value={shop.technicianName}
                    onChange={(e) => setShop({ ...shop, technicianName: e.target.value })}
                    placeholder={isKo ? '예: 홍길동' : 'e.g. Alex Kim'}
                  />
                </label>
                <label className="space-y-1">
                  <span className={`block text-[10.5px] font-semibold ${mutedText}`}>
                    {isKo ? '연락처' : 'Phone'}
                  </span>
                  <input
                    type="text"
                    className={inputClass}
                    value={shop.contactPhone}
                    onChange={(e) => setShop({ ...shop, contactPhone: e.target.value })}
                    placeholder="02-0000-0000"
                  />
                </label>
                <label className="space-y-1">
                  <span className={`block text-[10.5px] font-semibold ${mutedText}`}>
                    {isKo ? '기본 무상 보증 기간 (개월)' : 'Default Warranty (months)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    className={inputClass}
                    value={shop.warrantyMonths}
                    onChange={(e) =>
                      setShop({
                        ...shop,
                        warrantyMonths: Math.min(120, Math.max(0, Math.round(Number(e.target.value) || 0)))
                      })
                    }
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className={`block text-[10.5px] font-semibold ${mutedText}`}>
                    {isKo ? '매장 주소' : 'Address'}
                  </span>
                  <input
                    type="text"
                    className={inputClass}
                    value={shop.address}
                    onChange={(e) => setShop({ ...shop, address: e.target.value })}
                  />
                </label>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold">{isKo ? '표시 언어' : 'Language'}</div>
                <div className={`text-[11px] ${mutedText}`}>
                  {isKo ? '한국어 / 영문 인터페이스를 전환합니다.' : 'Switch between Korean and English.'}
                </div>
              </div>
              <div className="inline-flex rounded-lg border border-slate-500/30 p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => setLang('KO')}
                  className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    lang === 'KO' ? 'bg-indigo-600 text-white' : mutedText
                  }`}
                >
                  한국어
                </button>
                <button
                  type="button"
                  onClick={() => setLang('EN')}
                  className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    lang === 'EN' ? 'bg-indigo-600 text-white' : mutedText
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            <div className={`pt-3 border-t flex items-center justify-between gap-3 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
              <div>
                <div className="text-xs font-bold">{isKo ? '화면 테마' : 'Theme'}</div>
                <div className={`text-[11px] ${mutedText}`}>
                  {isKo ? '라이트 또는 다크 화면 모드를 선택합니다.' : 'Choose Light or Dark appearance.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setThemeId(isLight ? 'black' : 'frost')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                  isLight
                    ? 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    : 'border-white/15 bg-white/5 hover:bg-white/10 text-slate-100'
                }`}
              >
                {isLight ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-sky-400" />}
                <span>{isLight ? (isKo ? '라이트 모드' : 'Light Mode') : isKo ? '다크 모드' : 'Dark Mode'}</span>
              </button>
            </div>

            <div className={`pt-3 border-t flex items-center justify-between gap-3 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
              <div>
                <div className="text-xs font-bold">{isKo ? '사용 모드' : 'Interface Mode'}</div>
                <div className={`text-[11px] ${mutedText}`}>
                  {isKo ? '간단 모드 또는 전문가 모드를 선택합니다.' : 'Switch between Simple and Expert mode.'}
                </div>
              </div>
              <div className="inline-flex rounded-lg border border-slate-500/30 p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => setUiMode('simple')}
                  className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    uiMode === 'simple' ? 'bg-indigo-600 text-white' : mutedText
                  }`}
                >
                  {isKo ? '간단' : 'Simple'}
                </button>
                <button
                  type="button"
                  onClick={() => setUiMode('expert')}
                  className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    uiMode === 'expert' ? 'bg-indigo-600 text-white' : mutedText
                  }`}
                >
                  {isKo ? '전문가' : 'Expert'}
                </button>
              </div>
            </div>

            <div className={`pt-3 border-t flex items-center justify-between gap-3 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
              <div>
                <div className="text-xs font-bold">
                  {isKo ? '오탐지 제외 예외 목록' : 'False-Positive Exception List'}
                </div>
                <div className={`text-[11px] tabular-nums ${mutedText}`}>
                  {isKo
                    ? `사용자 추가 ${homeOfficePrefs.customEntries?.length || 0}건 · 자동 등록 ${homeOfficePrefs.autoRegisteredIds?.length || 0}건`
                    : `${homeOfficePrefs.customEntries?.length || 0} manual · ${homeOfficePrefs.autoRegisteredIds?.length || 0} auto-registered`}
                </div>
              </div>
              <button
                type="button"
                data-testid="settings-open-fp-manager-btn"
                onClick={() => setShowFpManager(true)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap ${
                  isLight
                    ? 'border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800'
                    : 'border-teal-500/40 bg-teal-950/40 hover:bg-teal-900/50 text-teal-200'
                }`}
              >
                {isKo ? '조회 · 추가/삭제' : 'Manage List'}
              </button>
            </div>

            <div
              data-testid="settings-baseline-reset-section"
              className={`pt-3 border-t space-y-2.5 ${isLight ? 'border-slate-200' : 'border-white/10'}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">
                    {isKo ? '수정 항목 베이스라인 캐시 초기화' : 'Reset Remediation Baseline Cache'}
                  </div>
                  <div
                    data-testid="settings-baseline-summary"
                    className={`text-[11px] tabular-nums ${mutedText}`}
                  >
                    {baselineSummary.hasAnyData
                      ? isKo
                        ? `${baselineSummary.lastRemediationAt ? `최근 기준: ${new Date(baselineSummary.lastRemediationAt).toLocaleString()} · ` : ''}${baselineSummary.domainCutoffCount}개 영역 · 상태 캐시 ${baselineSummary.stateCacheCount}건`
                        : `${baselineSummary.lastRemediationAt ? `Last baseline: ${new Date(baselineSummary.lastRemediationAt).toLocaleString()} · ` : ''}${baselineSummary.domainCutoffCount} domain(s) · ${baselineSummary.stateCacheCount} state cache`
                      : isKo
                      ? '저장된 수정 기준선 및 상태 캐시가 없습니다.'
                      : 'No saved remediation baseline or state cache.'}
                  </div>
                </div>
                {!confirmBaselineReset && (
                  <button
                    type="button"
                    data-testid="settings-reset-baseline-btn"
                    disabled={isResettingBaseline || Boolean(activeTaskLock)}
                    onClick={() => setConfirmBaselineReset(true)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
                      isLight
                        ? 'border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900'
                        : 'border-sky-500/40 bg-sky-950/40 hover:bg-sky-900/50 text-sky-200'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isKo ? '캐시 초기화' : 'Reset Cache'}</span>
                  </button>
                )}
              </div>

              {confirmBaselineReset && (
                <div
                  className={`p-3 rounded-lg border space-y-2 text-xs ${
                    isLight
                      ? 'bg-amber-50 border-amber-200 text-amber-950'
                      : 'bg-amber-950/35 border-amber-500/40 text-amber-100'
                  }`}
                >
                  <p className="text-[11px] leading-relaxed">
                    {isKo
                      ? '이전에 수정 완료로 기록된 기준선 시각과 레지스트리·파일 상태 캐시를 모두 삭제합니다. 이후 스캔부터 과거 기록과 전체 상태를 처음부터 다시 검사합니다.'
                      : 'This removes all saved post-fix cutoffs and registry/filesystem state cache entries so the next scan checks the entire system from scratch.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="settings-confirm-reset-and-rescan-btn"
                      disabled={isResettingBaseline || Boolean(activeTaskLock)}
                      onClick={() => void handleResetBaseline(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      <ScanSearch className="w-3.5 h-3.5" />
                      <span>{isKo ? '초기화 후 전체 검사 시작' : 'Reset & Run Full Scan'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="settings-confirm-reset-baseline-btn"
                      disabled={isResettingBaseline || Boolean(activeTaskLock)}
                      onClick={() => void handleResetBaseline(false)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                        isLight
                          ? 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100'
                          : 'bg-white/5 border-amber-400/40 text-amber-100 hover:bg-white/10'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{isKo ? '캐시만 초기화' : 'Reset Only'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="settings-cancel-reset-baseline-btn"
                      disabled={isResettingBaseline}
                      onClick={() => setConfirmBaselineReset(false)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${mutedText} hover:underline`}
                    >
                      {isKo ? '취소' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <FalsePositiveExceptionManagerModal
        isOpen={showFpManager}
        onClose={() => setShowFpManager(false)}
        isLight={isLight}
        isKo={isKo}
        prefs={homeOfficePrefs}
      />
    </div>
  );
};

export default SettingsModal;
