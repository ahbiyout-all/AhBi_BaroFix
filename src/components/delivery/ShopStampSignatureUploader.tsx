import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  ImagePlus,
  PenTool,
  Stamp,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { sanitizeShopImageDataUrl } from '@/services/deliveryInspectionService';

export const ALLOWED_SHOP_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;
export const SHOP_PROFILE_CHANGE_EVENT = 'ahbi:shop-profile-change';

export type ShopImageKind = 'stamp' | 'signature';

export const emitShopProfileChange = (detail?: unknown): void => {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(SHOP_PROFILE_CHANGE_EVENT, { detail }));
  } catch {
    // ignore in restricted environments
  }
};

export const estimateDataUrlBytes = (dataUrl?: string): number => {
  if (!dataUrl) return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
};

export const formatImageSizeKb = (dataUrl?: string): string => {
  const bytes = estimateDataUrlBytes(dataUrl);
  if (bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
};

export const compressShopImageFile = (
  file: File,
  kind: ShopImageKind
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: 'type' | 'size' | 'decode' }> =>
  new Promise((resolve) => {
    if (!ALLOWED_SHOP_IMAGE_MIMES.has(file.type)) {
      resolve({ ok: false, error: 'type' });
      return;
    }
    if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
      resolve({ ok: false, error: 'size' });
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => resolve({ ok: false, error: 'decode' });
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        resolve({ ok: false, error: 'decode' });
        return;
      }
      const img = new Image();
      img.onerror = () => resolve({ ok: false, error: 'decode' });
      img.onload = () => {
        try {
          const maxW = kind === 'stamp' ? 240 : 320;
          const maxH = kind === 'stamp' ? 240 : 120;
          const ratio = Math.min(1, maxW / (img.width || 1), maxH / (img.height || 1));
          const targetW = Math.max(1, Math.round((img.width || maxW) * ratio));
          const targetH = Math.max(1, Math.round((img.height || maxH) * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ ok: false, error: 'decode' });
            return;
          }
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          const candidates = [
            canvas.toDataURL('image/webp', 0.85),
            canvas.toDataURL('image/png'),
            canvas.toDataURL('image/webp', 0.65)
          ];
          const valid = candidates
            .map((c) => sanitizeShopImageDataUrl(c))
            .find((c): c is string => Boolean(c));
          if (!valid) {
            resolve({ ok: false, error: 'size' });
            return;
          }
          resolve({ ok: true, dataUrl: valid });
        } catch {
          resolve({ ok: false, error: 'decode' });
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });

export interface ShopStampSignatureUploaderProps {
  isLight: boolean;
  isKo: boolean;
  stampImageDataUrl?: string;
  signatureImageDataUrl?: string;
  shopName?: string;
  engineerName?: string;
  showPrintPreview?: boolean;
  onChange: (kind: ShopImageKind, dataUrl: string | undefined) => void;
  onError?: (message: string) => void;
}

export const ShopStampSignatureUploader: React.FC<ShopStampSignatureUploaderProps> = ({
  isLight,
  isKo,
  stampImageDataUrl,
  signatureImageDataUrl,
  shopName,
  engineerName,
  showPrintPreview = false,
  onChange,
  onError
}) => {
  const stampInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);
  const [draggingKind, setDraggingKind] = useState<ShopImageKind | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [zoomedKind, setZoomedKind] = useState<ShopImageKind | null>(null);

  useEffect(() => {
    if (!zoomedKind) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        setZoomedKind(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [zoomedKind]);

  const safeStamp = sanitizeShopImageDataUrl(stampImageDataUrl);
  const safeSignature = sanitizeShopImageDataUrl(signatureImageDataUrl);
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';

  const reportError = (msg: string) => {
    setLocalError(msg);
    onError?.(msg);
  };

  const handleFile = async (kind: ShopImageKind, file?: File | null) => {
    if (!file) return;
    setLocalError(null);
    const result = await compressShopImageFile(file, kind);
    if ('error' in result && result.error) {
      const msg =
        result.error === 'type'
          ? isKo
            ? 'PNG, JPG, WebP 이미지 파일만 등록할 수 있습니다. (SVG·기타 형식 차단)'
            : 'Only PNG, JPG, or WebP images are supported.'
          : result.error === 'size'
          ? isKo
            ? '이미지 용량이 너무 큽니다. 5MB 이하의 더 작은 사진을 선택해 주세요.'
            : 'Image is too large. Please choose a file under 5MB.'
          : isKo
          ? '이미지 파일을 불러오거나 변환하지 못했습니다.'
          : 'Failed to read or decode the image file.';
      reportError(msg);
      return;
    }
    const nextDataUrl = 'dataUrl' in result ? result.dataUrl : undefined;
    if (!nextDataUrl) return;
    onChange(kind, nextDataUrl);
  };

  const renderSlot = (kind: ShopImageKind) => {
    const isStamp = kind === 'stamp';
    const dataUrl = isStamp ? safeStamp : safeSignature;
    const inputRef = isStamp ? stampInputRef : signatureInputRef;
    const isDragging = draggingKind === kind;
    const sizeLabel = formatImageSizeKb(dataUrl);

    return (
      <div
        key={kind}
        data-testid={`shop-upload-slot-${kind}`}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDraggingKind(kind);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDraggingKind((prev) => (prev === kind ? null : prev));
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDraggingKind(null);
          const dropped = e.dataTransfer?.files?.[0];
          void handleFile(kind, dropped);
        }}
        className={`p-3 rounded-xl border transition-colors space-y-2.5 ${
          isDragging
            ? isLight
              ? 'bg-indigo-50 border-indigo-400 border-dashed'
              : 'bg-indigo-950/40 border-indigo-400 border-dashed'
            : isLight
            ? 'bg-slate-50 border-slate-200'
            : 'bg-slate-950/50 border-white/10'
        }`}
      >
        <div className="flex items-start gap-3">
          {/* Preview thumbnail */}
          <button
            type="button"
            disabled={!dataUrl}
            onClick={() => dataUrl && setZoomedKind(kind)}
            title={dataUrl ? (isKo ? '클릭하여 크게 보기' : 'Click to enlarge') : undefined}
            className={`${isStamp ? 'w-16 h-16' : 'w-24 h-16'} rounded-lg border border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0 ${
              dataUrl ? 'cursor-zoom-in hover:ring-2 hover:ring-indigo-400/50' : 'cursor-default'
            }`}
          >
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={isStamp ? (isKo ? '매장 도장 미리보기' : 'Shop stamp preview') : (isKo ? '담당자 사인 미리보기' : 'Signature preview')}
                className="w-full h-full object-contain p-1"
              />
            ) : isStamp ? (
              <Stamp className="w-6 h-6 text-slate-300" />
            ) : (
              <PenTool className="w-6 h-6 text-slate-300" />
            )}
          </button>

          {/* Info & Controls */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold truncate">
                {isStamp
                  ? isKo
                    ? '매장 도장 (직인)'
                    : 'Shop Stamp'
                  : isKo
                  ? '담당자 사인 (서명)'
                  : 'Technician Signature'}
              </div>
              {dataUrl && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500 shrink-0">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{sizeLabel || (isKo ? '등록됨' : 'Saved')}</span>
                </span>
              )}
            </div>
            <p className={`text-[10.5px] leading-snug ${mutedText}`}>
              {isStamp
                ? isKo
                  ? '자동 240×240px 압축 · 투명 배경 PNG 권장'
                  : 'Auto 240×240px · Transparent PNG recommended'
                : isKo
                ? '자동 320×120px 압축 · 가로형 서명 사진 권장'
                : 'Auto 320×120px · Wide signature recommended'}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <input
                ref={inputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                data-testid={isStamp ? 'shop-stamp-input' : 'shop-signature-input'}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handleFile(kind, file);
                }}
              />
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className={
                  isLight
                    ? 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-semibold cursor-pointer transition-colors'
                    : 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 text-slate-100 text-[11px] font-semibold cursor-pointer transition-colors'
                }
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>
                  {dataUrl ? (isKo ? '이미지 변경' : 'Change') : isKo ? '사진 선택' : 'Upload'}
                </span>
              </button>
              {dataUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => setZoomedKind(kind)}
                    className={
                      isLight
                        ? 'inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer transition-colors'
                        : 'inline-flex items-center gap-1 px-2 py-1 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 text-[11px] font-semibold cursor-pointer transition-colors'
                    }
                    aria-label={isKo ? '확대 미리보기' : 'Zoom preview'}
                  >
                    <Eye className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      onChange(kind, undefined);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{isKo ? '삭제' : 'Remove'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className={`flex items-center justify-center gap-1.5 text-[10px] py-1 rounded-md border border-dashed ${
          isLight ? 'border-slate-300/80 text-slate-500 bg-white/60' : 'border-white/10 text-slate-400 bg-slate-900/40'
        }`}>
          <Upload className="w-3 h-3" />
          <span>{isKo ? '여기로 PNG · JPG · WebP 파일을 끌어다 놓아도 됩니다' : 'Drag & drop PNG, JPG, or WebP here'}</span>
        </div>
      </div>
    );
  };

  return (
    <div data-testid="shop-stamp-signature-uploader" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Stamp className={`w-4 h-4 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
          <span className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
            {isKo ? '매장 도장 · 담당자 사인 이미지' : 'Shop Stamp & Technician Signature'}
          </span>
        </div>
        <span className={`text-[10.5px] ${mutedText}`}>
          {isKo ? 'PNG·JPG·WebP (최대 5MB) · 자동 압축 및 저장' : 'PNG/JPG/WebP (max 5MB) · Auto-compressed'}
        </span>
      </div>

      {localError && (
        <div
          role="alert"
          className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
            isLight ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{localError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {renderSlot('stamp')}
        {renderSlot('signature')}
      </div>

      {/* Live A4 Handover Signature Block Preview */}
      {showPrintPreview && (
        <div
          data-testid="shop-print-signature-preview"
          className="rounded-xl border border-slate-300 bg-white text-slate-900 p-3 space-y-1.5"
        >
          <div className="text-[10.5px] font-bold text-slate-500">
            {isKo ? 'A4 출고 검수서 서명란 인쇄 미리보기' : 'A4 Certificate Signature Block Preview'}
          </div>
          <div className="flex items-end justify-between gap-4 border-t border-slate-200 pt-2">
            <div className="text-[11px] space-y-0.5 min-w-0">
              <div className="text-slate-500">{isKo ? '판매점 / 점검 확인' : 'Verified by'}</div>
              <div className="font-bold truncate">
                {shopName || (isKo ? '매장명 미입력' : 'Shop Name')} · {engineerName || (isKo ? '담당자' : 'Technician')}
              </div>
            </div>
            <div className="relative flex items-center justify-end gap-2 min-w-[160px] h-14 pr-2">
              {safeSignature ? (
                <img
                  src={safeSignature}
                  alt={isKo ? '서명 인쇄 미리보기' : 'Signature print preview'}
                  className="max-h-11 max-w-[120px] object-contain mix-blend-multiply"
                />
              ) : (
                <span className="text-[11px] text-slate-400 border-b border-dashed border-slate-300 pb-1 px-4">
                  {isKo ? '(서명)' : '(Sign)'}
                </span>
              )}
              {safeStamp ? (
                <img
                  src={safeStamp}
                  alt={isKo ? '도장 인쇄 미리보기' : 'Stamp print preview'}
                  className="w-12 h-12 object-contain mix-blend-multiply -ml-2"
                />
              ) : (
                <span className="w-10 h-10 rounded-full border border-dashed border-rose-300 text-rose-300 flex items-center justify-center text-[10px] font-bold shrink-0">
                  {isKo ? '인' : 'SEAL'}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightweight Zoom Preview Overlay */}
      {zoomedKind && (zoomedKind === 'stamp' ? safeStamp : safeSignature) && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[260] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          onClick={() => setZoomedKind(null)}
        >
          <div
            className="bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-2xl p-4 max-w-sm w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold">
                {zoomedKind === 'stamp'
                  ? isKo
                    ? '매장 도장 확대 미리보기'
                    : 'Shop Stamp Preview'
                  : isKo
                  ? '담당자 사인 확대 미리보기'
                  : 'Signature Preview'}
              </span>
              <button
                type="button"
                onClick={() => setZoomedKind(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                aria-label={isKo ? '닫기' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-center min-h-[180px]">
              <img
                src={zoomedKind === 'stamp' ? safeStamp : safeSignature}
                alt={zoomedKind === 'stamp' ? 'Shop Stamp' : 'Signature'}
                className="max-h-56 max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShopStampSignatureUploader;
