import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SYSTEM_ICONS } from '@/constants';
import { Language } from '@/types';
import { systemApi } from '@/services/systemApi';
import { useModalStore } from '@/store/useModalStore';
import {
  CURRENT_APP_VERSION,
  GitHubReleaseInfo,
  GITHUB_REPO_CONFIG,
  gitHubUpdaterService,
  isTrustedGitHubUrl,
  selectPreferredAsset
} from '@/services/gitHubUpdaterService';
import {
  HelpCircle,
  ArrowDown,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Download,
  RefreshCw,
  Loader2
} from 'lucide-react';

interface GitHubUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  releaseInfo?: GitHubReleaseInfo | null;
  currentVersion?: string;
  latestVersion?: string;
}

export const GitHubUpdateModal: React.FC<GitHubUpdateModalProps> = ({
  isOpen,
  onClose,
  lang,
  releaseInfo: propReleaseInfo,
  currentVersion = CURRENT_APP_VERSION,
  latestVersion: propLatestVersion
}) => {
  const isKo = lang === 'KO';

  const [activeRelease, setActiveRelease] = useState<GitHubReleaseInfo | null>(propReleaseInfo || null);
  const [resolvedLatest, setResolvedLatest] = useState<string>(
    propReleaseInfo?.tag_name?.replace(/^v/i, '') || propLatestVersion || CURRENT_APP_VERSION
  );
  const [hasUpdate, setHasUpdate] = useState<boolean>(() => {
    if (propReleaseInfo?.tag_name) {
      return !propReleaseInfo.prerelease && gitHubUpdaterService.isNewerVersion(propReleaseInfo.tag_name, currentVersion);
    }
    return false;
  });
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);

  const [dontShowAgain, setDontShowAgain] = useState<boolean>(() =>
    propReleaseInfo?.tag_name ? gitHubUpdaterService.isVersionDismissed(propReleaseInfo.tag_name) : false
  );
  const [autoCheckEnabled, setAutoCheckEnabled] = useState<boolean>(() =>
    gitHubUpdaterService.isAutoCheckEnabled()
  );

  const [runtimeInfo, setRuntimeInfo] = useState<{
    isTauri: boolean;
    isElectron: boolean;
    isNative: boolean;
    isPortable: boolean;
  }>({
    isTauri: typeof window !== 'undefined' && (window as any).__TAURI_INTERNALS__ !== undefined,
    isElectron: typeof window !== 'undefined' && Boolean((window as any).electron),
    isNative:
      typeof window !== 'undefined' &&
      ((window as any).__TAURI_INTERNALS__ !== undefined || Boolean((window as any).electron)),
    isPortable: false
  });

  const [selectedAssetUrl, setSelectedAssetUrl] = useState<string>('');
  const [downloadState, setDownloadState] = useState<'idle' | 'downloading' | 'launching' | 'error'>('idle');
  const [downloadProgress, setDownloadProgress] = useState<{
    downloadedBytes: number;
    totalBytes: number;
    percent: number | null;
  } | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const setModalCloseLocked = useModalStore((s) => s.setModalCloseLocked);

  useEffect(() => {
    setModalCloseLocked(isOpen && (downloadState === 'downloading' || downloadState === 'launching'));
    return () => setModalCloseLocked(false);
  }, [isOpen, downloadState, setModalCloseLocked]);

  const runCheck = useCallback(
    async (force: boolean) => {
      setIsChecking(true);
      setCheckError(null);
      try {
        const res = await gitHubUpdaterService.checkForUpdates(force);
        if (res.releaseInfo) {
          setActiveRelease(res.releaseInfo);
          setResolvedLatest(res.latestVersion);
          setHasUpdate(res.hasUpdate);
          setDontShowAgain(gitHubUpdaterService.isVersionDismissed(res.releaseInfo.tag_name));
        } else {
          setHasUpdate(false);
        }
        if (res.error) {
          setCheckError(res.error);
        }
        setCheckedAt(res.checkedAt || Date.now());
      } catch (err: any) {
        setCheckError(err?.message || (isKo ? '업데이트 확인 중 오류가 발생했습니다.' : 'Failed to check updates.'));
      } finally {
        setIsChecking(false);
      }
    },
    [isKo]
  );

  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    setAutoCheckEnabled(gitHubUpdaterService.isAutoCheckEnabled());
    setDownloadState('idle');
    setDownloadError(null);
    setDownloadProgress(null);

    systemApi
      .detectUpdateRuntime()
      .then((info) => {
        if (!mounted) return;
        setRuntimeInfo({
          isTauri: info.isTauri,
          isElectron: info.isElectron,
          isNative: info.isNative,
          isPortable: info.isPortable
        });
      })
      .catch(() => {});

    if (propReleaseInfo) {
      setActiveRelease(propReleaseInfo);
      const clean = propReleaseInfo.tag_name.replace(/^v/i, '');
      setResolvedLatest(clean);
      setHasUpdate(!propReleaseInfo.prerelease && gitHubUpdaterService.isNewerVersion(propReleaseInfo.tag_name, currentVersion));
      setDontShowAgain(gitHubUpdaterService.isVersionDismissed(propReleaseInfo.tag_name));
      setCheckError(null);
      setCheckedAt(Date.now());
    } else {
      void runCheck(true);
    }

    return () => {
      mounted = false;
    };
  }, [isOpen, propReleaseInfo, currentVersion, runCheck]);

  const releaseAssets = useMemo(
    () =>
      (activeRelease?.assets || []).filter(
        (asset) =>
          asset &&
          typeof asset.name === 'string' &&
          /\.exe$/i.test(asset.name) &&
          isTrustedGitHubUrl(asset.browser_download_url)
      ),
    [activeRelease]
  );

  const preferredAsset = useMemo(
    () =>
      selectPreferredAsset(releaseAssets, {
        isTauri: runtimeInfo.isTauri,
        isPortable: runtimeInfo.isPortable
      }),
    [releaseAssets, runtimeInfo.isTauri, runtimeInfo.isPortable]
  );

  useEffect(() => {
    if (preferredAsset?.browser_download_url) {
      setSelectedAssetUrl((prev) => {
        if (prev && releaseAssets.some((a) => a.browser_download_url === prev)) return prev;
        return preferredAsset.browser_download_url;
      });
    } else {
      setSelectedAssetUrl('');
    }
  }, [preferredAsset, releaseAssets]);

  if (!isOpen) return null;

  const cleanTag = resolvedLatest.replace(/^v/i, '');
  const releaseTitle = activeRelease?.name || `${GITHUB_REPO_CONFIG.appName} v${cleanTag}`;
  const releasePageUrl =
    activeRelease?.html_url && isTrustedGitHubUrl(activeRelease.html_url)
      ? activeRelease.html_url
      : GITHUB_REPO_CONFIG.releasesUrl;

  const selectedAsset =
    releaseAssets.find((a) => a.browser_download_url === selectedAssetUrl) || preferredAsset || releaseAssets[0];
  const updateActionUrl = selectedAsset?.browser_download_url || releasePageUrl;

  const publishedDate = activeRelease?.published_at
    ? new Date(activeRelease.published_at).toLocaleDateString(isKo ? 'ko-KR' : 'en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })
    : '-';

  const handleToggleDontShow = (checked: boolean) => {
    setDontShowAgain(checked);
    const targetTag = activeRelease?.tag_name || (cleanTag ? `v${cleanTag}` : '');
    if (checked && targetTag) {
      gitHubUpdaterService.dismissVersion(targetTag);
    } else {
      gitHubUpdaterService.clearDismissedVersion();
    }
  };

  const handleToggleAutoCheck = (checked: boolean) => {
    setAutoCheckEnabled(checked);
    gitHubUpdaterService.setAutoCheckEnabled(checked);
  };

  const handleClose = () => {
    if (downloadState === 'downloading' || downloadState === 'launching') return;
    onClose();
  };

  const handleDirectInstall = async () => {
    if (!selectedAsset || downloadState === 'downloading' || downloadState === 'launching') return;
    setDownloadState('downloading');
    setDownloadError(null);
    setDownloadProgress({ downloadedBytes: 0, totalBytes: selectedAsset.size || 0, percent: runtimeInfo.isElectron ? 0 : null });

    const targetIsPortable = /portable/i.test(selectedAsset.name) || runtimeInfo.isPortable;
    const res = await systemApi.downloadAndInstallUpdate(
      selectedAsset.browser_download_url,
      selectedAsset.name,
      {
        isPortable: targetIsPortable,
        onProgress: (p) => setDownloadProgress(p)
      }
    );

    if (res.fallbackBrowser) {
      setDownloadState('idle');
      handleClose();
      return;
    }

    if (!res.success) {
      setDownloadState('error');
      setDownloadError(res.error || (isKo ? '업데이트 다운로드에 실패했습니다.' : 'Update download failed.'));
      return;
    }

    if (res.launched) {
      setDownloadState('launching');
      setTimeout(() => {
        void systemApi.quitApp();
      }, 450);
    } else {
      setDownloadState('idle');
    }
  };

  const handleOpenExternal = (url: string) => {
    void systemApi.openExternalUrl(url);
  };

  const formatFileSize = (bytes: number): string => {
    if (!bytes || bytes === 0) return 'N/A';
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  };

  return (
    <div className="flex flex-col h-full max-h-[85vh] w-full bg-slate-900 text-slate-100">
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-white/10 bg-gradient-to-r from-indigo-900/40 via-purple-900/30 to-slate-900/50 flex items-start justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shadow-lg shadow-indigo-500/10 shrink-0">
            {isChecking ? (
              <Loader2 className="w-6 h-6 animate-spin text-indigo-300" />
            ) : hasUpdate ? (
              <Download className="w-6 h-6 text-emerald-300" />
            ) : (
              <CheckCircle2 className="w-6 h-6 text-sky-300" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {isChecking ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {isKo ? '릴리즈 확인 중' : 'CHECKING RELEASES'}
                </span>
              ) : checkError && !activeRelease ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  {isKo ? '조회 오류' : 'CHECK FAILED'}
                </span>
              ) : hasUpdate ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {isKo ? '새 업데이트 발견' : 'NEW UPDATE AVAILABLE'}
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  {isKo ? '최신 버전 사용 중' : 'UP TO DATE'}
                </span>
              )}
              <span className="text-xs text-slate-400 font-mono truncate">
                {GITHUB_REPO_CONFIG.owner}/{GITHUB_REPO_CONFIG.repo}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white mt-1 truncate">
              {isChecking
                ? isKo
                  ? 'GitHub Releases 확인 중...'
                  : 'Checking GitHub Releases...'
                : releaseTitle}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void runCheck(true)}
            disabled={isChecking || downloadState === 'downloading' || downloadState === 'launching'}
            title={isKo ? 'GitHub Releases 지금 다시 확인' : 'Check GitHub Releases Now'}
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isKo ? '다시 확인' : 'Recheck'}</span>
          </button>

          <button
            type="button"
            onClick={handleClose}
            disabled={downloadState === 'downloading' || downloadState === 'launching'}
            aria-label={isKo ? '닫기' : 'Close'}
            className="p-1.5 rounded-xl hover:bg-white/10 disabled:opacity-40 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <SYSTEM_ICONS.Close className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Version Comparison & GitHub Path Bar */}
      <div className="px-6 py-3 bg-black/40 border-b border-white/5 space-y-2 text-xs font-mono">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">{isKo ? '현재 버전:' : 'Current:'}</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold border border-slate-700">
                v{currentVersion}
              </span>
            </div>
            <span className="text-slate-500">➔</span>
            <div className="flex items-center gap-1.5">
              <span className="text-indigo-400 font-semibold">{isKo ? '최신 릴리즈:' : 'Latest:'}</span>
              <span
                className={`px-2 py-0.5 rounded font-extrabold border ${
                  hasUpdate
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                }`}
              >
                v{cleanTag}
              </span>
            </div>
            {runtimeInfo.isNative && (
              <span className="px-2 py-0.5 rounded bg-slate-800/80 text-slate-300 text-[10px] border border-slate-700">
                {runtimeInfo.isTauri ? 'Tauri' : 'Electron'} · {runtimeInfo.isPortable ? (isKo ? '포터블' : 'Portable') : (isKo ? '설치판' : 'Setup')}
              </span>
            )}
          </div>

          <div className="text-slate-400 text-[11px]">
            {isKo ? '게시일:' : 'Published:'} {publishedDate}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 bg-white/[0.02] px-3 py-1.5 rounded-lg border border-white/5">
          <span className="truncate">
            {isKo ? 'GitHub 경로:' : 'GitHub Path:'}{' '}
            <a
              href={releasePageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-300 hover:text-indigo-200 underline"
            >
              {GITHUB_REPO_CONFIG.repoUrl}
            </a>
          </span>
          <a
            href={releasePageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 shrink-0"
          >
            <span>Releases</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Body / Status + Release Notes */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
        {checkError && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">{isKo ? '업데이트 확인 경고' : 'Update Check Warning'}</p>
                <p className="text-amber-200/85 leading-relaxed">{checkError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void runCheck(true)}
              disabled={isChecking}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold shrink-0 cursor-pointer"
            >
              {isKo ? '재시도' : 'Retry'}
            </button>
          </div>
        )}

        {!isChecking && !checkError && !hasUpdate && (
          <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-200 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
              <span>
                {isKo
                  ? `현재 최신 버전(v${currentVersion})을 사용하고 있습니다.`
                  : `You are running the latest version (v${currentVersion}).`}
              </span>
            </div>
            {checkedAt && (
              <span className="text-[10px] font-mono text-sky-300/70 shrink-0">
                {new Date(checkedAt).toLocaleTimeString()}
              </span>
            )}
          </div>
        )}

        {(downloadState === 'downloading' || downloadState === 'launching' || downloadState === 'error') && (
          <div
            className={`p-4 rounded-xl border text-xs space-y-2 ${
              downloadState === 'error'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-100'
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-bold">
              <span className="flex items-center gap-2">
                {downloadState === 'error' ? (
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                ) : (
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-300" />
                )}
                <span>
                  {downloadState === 'downloading'
                    ? isKo
                      ? `업데이트 패키지 다운로드 중... (${selectedAsset?.name || ''})`
                      : `Downloading update package... (${selectedAsset?.name || ''})`
                    : downloadState === 'launching'
                    ? isKo
                      ? '무결성(PE) 검증 완료 · 새 버전을 실행하고 현재 앱을 종료합니다...'
                      : 'Verified PE binary · Launching installer and exiting...'
                    : isKo
                    ? '자동 업데이트 다운로드 실패'
                    : 'Auto-update download failed'}
                </span>
              </span>
              {downloadProgress?.percent !== null && downloadProgress?.percent !== undefined && (
                <span className="font-mono text-indigo-300">{downloadProgress.percent}%</span>
              )}
            </div>

            {downloadState === 'downloading' && (
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-200 ${
                    downloadProgress?.percent === null ? 'animate-pulse w-2/3' : ''
                  }`}
                  style={
                    downloadProgress?.percent !== null && downloadProgress?.percent !== undefined
                      ? { width: `${downloadProgress.percent}%` }
                      : undefined
                  }
                />
              </div>
            )}

            {downloadError && (
              <p className="text-rose-200/90 leading-relaxed">
                {downloadError}{' '}
                {isKo
                  ? '아래의 브라우저 다운로드 링크로 직접 설치 파일을 내려받으실 수 있습니다.'
                  : 'You can use the browser download link below as a fallback.'}
              </p>
            )}
          </div>
        )}

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 mb-2">
            <HelpCircle className="w-4 h-4 text-indigo-400" />
            <span>{isKo ? '릴리즈 변경 사항 (Release Notes)' : 'Release Notes & Changelog'}</span>
          </h3>

          <div className="p-4 rounded-2xl bg-slate-950/60 border border-white/5 text-sm text-slate-300 font-sans leading-relaxed whitespace-pre-wrap max-h-56 overflow-y-auto custom-scrollbar">
            {isChecking ? (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isKo ? 'GitHub Releases 릴리즈 노트를 불러오는 중...' : 'Loading release notes from GitHub...'}</span>
              </div>
            ) : activeRelease?.body ? (
              activeRelease.body
            ) : (
              <div className="space-y-2 text-xs text-slate-400">
                <p>
                  {isKo
                    ? '등록된 릴리즈 노트 본문이 없거나 아직 조회되지 않았습니다. 상단 Releases 링크에서 전체 이력을 확인할 수 있습니다.'
                    : 'No release notes body available. Check the Releases link above for full details.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Downloadable Installer & Portable Assets */}
        {releaseAssets.length > 0 && (
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 mb-2">
              <SYSTEM_ICONS.Bolt className="w-4 h-4 text-emerald-400" />
              <span>
                {isKo
                  ? '설치 및 포터블 패키지 선택 (현재 환경 자동 추천)'
                  : 'Installer & Portable Packages (Recommended Pre-selected)'}
              </span>
            </h3>

            <div className="grid grid-cols-1 gap-2">
              {releaseAssets.map((asset, idx) => {
                const isPortableAsset = /portable/i.test(asset.name);
                const isTauriAsset = /tauri/i.test(asset.name);
                const isPreferred = preferredAsset?.browser_download_url === asset.browser_download_url;
                const isSelected = selectedAsset?.browser_download_url === asset.browser_download_url;

                return (
                  <div
                    key={idx}
                    onClick={() => setSelectedAssetUrl(asset.browser_download_url)}
                    className={`p-3 rounded-xl border flex items-center justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-500/15 border-indigo-400/60 shadow-sm'
                        : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/5 hover:border-indigo-500/30'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`p-2 rounded-lg shrink-0 ${
                          isSelected ? 'bg-indigo-500/30 text-indigo-200' : 'bg-indigo-500/10 text-indigo-400'
                        }`}
                      >
                        <ArrowDown className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-200 truncate" title={asset.name}>
                            {asset.name}
                          </span>
                          {isPreferred && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              {isKo ? '현재 환경 권장' : 'Recommended'}
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                              isPortableAsset
                                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                            }`}
                          >
                            {isPortableAsset ? (isKo ? '포터블' : 'Portable') : (isKo ? '설치판' : 'Setup')}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                            {isTauriAsset ? 'Tauri' : 'Electron'}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {formatFileSize(asset.size)}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenExternal(asset.browser_download_url);
                      }}
                      className="text-[11px] font-bold text-indigo-300 hover:text-indigo-200 shrink-0 ml-2 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 cursor-pointer"
                    >
                      {isKo ? '브라우저 저장' : 'Browser'} ↗
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="p-4 sm:p-6 border-t border-white/10 bg-black/40 flex flex-col gap-3">
        {/* Official Channels Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 border-b border-white/5 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">{isKo ? '개발자 / 저작권:' : 'Developer / Copyright:'}</span>
            <span className="font-bold text-indigo-300">{GITHUB_REPO_CONFIG.developer}</span>
            <span className="opacity-40">|</span>
            <span className="text-slate-300">{GITHUB_REPO_CONFIG.companyName}</span>
          </div>
          <div className="flex items-center gap-3 font-semibold">
            <a href={GITHUB_REPO_CONFIG.blogUrl} target="_blank" rel="noopener noreferrer" className="text-orange-400 hover:text-orange-300 hover:underline">
              {isKo ? '공식 구글 블로그' : 'Google Blog'}
            </a>
            <span className="opacity-40">|</span>
            <a href={GITHUB_REPO_CONFIG.companyUrl} target="_blank" rel="noopener noreferrer" className="text-slate-300 hover:text-white hover:underline">
              CISNET
            </a>
            <span className="opacity-40">|</span>
            <a href={GITHUB_REPO_CONFIG.repoUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:text-indigo-300 hover:underline">
              GitHub
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoCheckEnabled}
                onChange={(e) => handleToggleAutoCheck(e.target.checked)}
                className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{isKo ? '시작 시 자동 업데이트 확인' : 'Auto-check on startup'}</span>
            </label>

            {hasUpdate && (
              <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dontShowAgain}
                  onChange={(e) => handleToggleDontShow(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500"
                />
                <span>{isKo ? '이 버전 알림 다시 보지 않기' : 'Do not show for this version'}</span>
              </label>
            )}
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleClose}
              disabled={downloadState === 'downloading' || downloadState === 'launching'}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 disabled:opacity-40 transition-colors cursor-pointer"
            >
              {hasUpdate ? (isKo ? '나중에 하기' : 'Remind Later') : (isKo ? '닫기' : 'Close')}
            </button>

            {runtimeInfo.isNative && selectedAsset ? (
              <>
                <button
                  type="button"
                  onClick={() => handleOpenExternal(updateActionUrl)}
                  disabled={downloadState === 'downloading' || downloadState === 'launching'}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-indigo-300 hover:text-white bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {isKo ? '브라우저 다운로드' : 'Browser'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDirectInstall()}
                  disabled={downloadState === 'downloading' || downloadState === 'launching'}
                  className="flex-1 sm:flex-none px-5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 transition-all shadow-lg shadow-indigo-600/30 active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {downloadState === 'downloading' || downloadState === 'launching' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>
                    {downloadState === 'downloading'
                      ? isKo
                        ? '다운로드 중...'
                        : 'Downloading...'
                      : downloadState === 'launching'
                      ? isKo
                        ? '설치 시작 중...'
                        : 'Launching...'
                      : hasUpdate
                      ? isKo
                        ? '자동 다운로드 및 설치'
                        : 'Download & Install'
                      : isKo
                      ? '선택 파일 재설치'
                      : 'Download Selected'}
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  handleOpenExternal(updateActionUrl);
                  handleClose();
                }}
                className="flex-1 sm:flex-none px-5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 transition-all shadow-lg shadow-indigo-600/30 active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{isKo ? 'GitHub에서 다운로드' : 'Download from GitHub'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default GitHubUpdateModal;
