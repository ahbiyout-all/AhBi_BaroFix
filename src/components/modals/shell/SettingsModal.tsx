import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Moon, Save, Settings, SlidersHorizontal, Store, Sun, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { THEMES } from '@/constants';
import {
  DeliveryShopProfile,
  loadShopProfile,
  saveShopProfile
} from '@/services/deliveryInspectionService';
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
  const { themeId, setThemeId, setLang, uiMode, setUiMode } = useAppStore();
  const isLight = Boolean(THEMES[themeId]?.isLight);

  const [activeTab, setActiveTab] = useState<'shop' | 'general'>(initialTab);
  const [shop, setShop] = useState<DeliveryShopProfile>(() => loadShopProfile());
  const [homeOfficePrefs, setHomeOfficePrefs] = useState<HomeOfficeExclusionPrefs>(() =>
    loadHomeOfficeExclusionPrefs()
  );
  const [showFpManager, setShowFpManager] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setShop(loadShopProfile());
    setHomeOfficePrefs(loadHomeOfficeExclusionPrefs());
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
    window.addEventListener(SHOP_PROFILE_CHANGE_EVENT, handleProfileSync);
    return () => {
      window.removeEventListener(SHOP_PROFILE_CHANGE_EVENT, handleProfileSync);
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
    emitShopProfileChange(saved);
    flash(true, isKo ? '매장 기본 정보를 저장했습니다.' : 'Shop profile saved.');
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
