import React, { useEffect, useState } from 'react';
import { SYSTEM_ICONS } from '@/constants';
import { Language } from '@/types';
import { systemApi } from '@/services/systemApi';
import {
  CURRENT_APP_VERSION,
  GitHubReleaseInfo,
  GITHUB_REPO_CONFIG,
  gitHubUpdaterService
} from '@/services/gitHubUpdaterService';
import { HelpCircle, ArrowDown, ExternalLink } from 'lucide-react';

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
  releaseInfo,
  currentVersion = CURRENT_APP_VERSION,
  latestVersion,
}) => {
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [isPortableRuntime, setIsPortableRuntime] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    Promise.all([
      systemApi.getPath('portable-file').catch(() => ''),
      systemApi.getPath('exe').catch(() => '')
    ]).then(([portablePath, exePath]) => {
      if (!mounted) return;
      const isPort =
        Boolean(portablePath && portablePath.length > 3) ||
        /portable/i.test(exePath || '');
      setIsPortableRuntime(isPort);
    });
    return () => {
      mounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const tag = releaseInfo?.tag_name || latestVersion || `v${CURRENT_APP_VERSION}`;
  const cleanTag = tag.replace(/^v/i, '');
  const releaseTitle = releaseInfo?.name || `${GITHUB_REPO_CONFIG.appName} v${cleanTag}`;
  const releasePageUrl = releaseInfo?.html_url || GITHUB_REPO_CONFIG.releasesUrl;
  const releaseAssets = (releaseInfo?.assets || []).filter((asset) =>
    /\.exe$/i.test(asset.name)
  );
  const isTauriRuntime = typeof window !== 'undefined' && (window as any).__TAURI_INTERNALS__ !== undefined;
  const preferredAsset = isTauriRuntime
    ? (isPortableRuntime
        ? releaseAssets.find((a) => /tauri.*portable/i.test(a.name))
        : releaseAssets.find((a) => /tauri.*setup/i.test(a.name))) ||
      releaseAssets.find((a) => /tauri/i.test(a.name)) ||
      releaseAssets[0]
    : (isPortableRuntime
        ? releaseAssets.find((a) => !/tauri/i.test(a.name) && /portable/i.test(a.name))
        : releaseAssets.find((a) => !/tauri/i.test(a.name) && /setup/i.test(a.name))) ||
      releaseAssets.find((a) => !/tauri/i.test(a.name)) ||
      releaseAssets[0];
  const updateActionUrl = preferredAsset?.browser_download_url || releasePageUrl;

  const publishedDate = releaseInfo?.published_at
    ? new Date(releaseInfo.published_at).toLocaleDateString(lang === 'KO' ? 'ko-KR' : 'en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })
    : new Date().toLocaleDateString();

  const handleClose = () => {
    if (dontShowAgain && releaseInfo?.tag_name) {
      gitHubUpdaterService.dismissVersion(releaseInfo.tag_name);
    }
    onClose();
  };

  const formatFileSize = (bytes: number): string => {
    if (!bytes || bytes === 0) return 'N/A';
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  };

  return (
    <div className="flex flex-col h-full max-h-[85vh] w-full text-slate-100">
      {/* Header */}
      <div className="p-6 border-b border-white/10 bg-gradient-to-r from-indigo-900/40 via-purple-900/30 to-slate-900/50 flex items-start justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shadow-lg shadow-indigo-500/10">
            <SYSTEM_ICONS.Refresh className="w-6 h-6 animate-pulse text-indigo-300" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {lang === 'KO' ? '새 업데이트 발견' : 'NEW UPDATE AVAILABLE'}
              </span>
              <span className="text-xs text-slate-400 font-mono">
                {GITHUB_REPO_CONFIG.owner}/{GITHUB_REPO_CONFIG.repo}
              </span>
            </div>
            <h2 className="text-xl font-bold text-white mt-1 flex items-center gap-2">
              {releaseTitle}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label={lang === 'KO' ? '닫기' : 'Close'}
          className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <SYSTEM_ICONS.Close className="w-5 h-5" />
        </button>
      </div>

      {/* Version Comparison & GitHub Path Bar */}
      <div className="px-6 py-3 bg-black/40 border-b border-white/5 space-y-2 text-xs font-mono">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">{lang === 'KO' ? '현재 버전:' : 'Current Version:'}</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold border border-slate-700">
                v{currentVersion}
              </span>
            </div>
            <span className="text-slate-500">➔</span>
            <div className="flex items-center gap-1.5">
              <span className="text-indigo-400 font-semibold">{lang === 'KO' ? '최신 릴리즈:' : 'Latest Release:'}</span>
              <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-extrabold border border-indigo-500/40">
                v{cleanTag}
              </span>
            </div>
          </div>

          <div className="text-slate-400 text-[11px]">
            {lang === 'KO' ? '게시일:' : 'Published:'} {publishedDate}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 bg-white/[0.02] px-3 py-1.5 rounded-lg border border-white/5">
          <span className="truncate">
            {lang === 'KO' ? 'GitHub 경로:' : 'GitHub Path:'}{' '}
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

      {/* Body / Release Notes */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 mb-2">
            <HelpCircle className="w-4 h-4 text-indigo-400" />
            <span>{lang === 'KO' ? '릴리즈 변경 사항 (Release Notes)' : 'Release Notes & Changelog'}</span>
          </h3>

          <div className="p-4 rounded-2xl bg-slate-900/60 border border-white/5 text-sm text-slate-300 font-sans leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto custom-scrollbar">
            {releaseInfo?.body ? (
              releaseInfo.body
            ) : (
              <div className="space-y-2 text-xs">
                <p className="font-semibold text-indigo-300">
                  {lang === 'KO' ? '주요 업데이트 내역:' : 'Key Update Highlights:'}
                </p>
                <ul className="list-disc list-inside space-y-1 text-slate-300">
                  <li>{lang === 'KO' ? 'GitHub Releases 기반 실시간 자동 업데이트 및 버전 동기화' : 'GitHub Releases real-time auto-update & version sync'}</li>
                  <li>{lang === 'KO' ? 'Unpacked Multi-File 설치 및 무인 설치(/S) 지원 강화' : 'Unpacked Multi-File & unattended (/S) installer enhancements'}</li>
                  <li>{lang === 'KO' ? '방화벽 기본 및 버전별 앱 규칙 자동 등록 지원' : 'Automatic base and versioned Windows Firewall rule registration'}</li>
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Downloadable Installer & Portable Assets */}
        {releaseAssets.length > 0 && (
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 mb-2">
              <SYSTEM_ICONS.Bolt className="w-4 h-4 text-emerald-400" />
              <span>{lang === 'KO' ? '설치 및 포터블 패키지 (Setup & Portable)' : 'Installer & Portable Packages'}</span>
            </h3>

            <div className="grid grid-cols-1 gap-2">
              {releaseAssets.map((asset, idx) => {
                const isPortableAsset = /portable/i.test(asset.name);
                const isTauriAsset = /tauri/i.test(asset.name);
                return (
                  <a
                    key={idx}
                    href={asset.browser_download_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-indigo-500/40 flex items-center justify-between transition-all group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500/20 group-hover:text-indigo-300">
                        <ArrowDown className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-200 truncate group-hover:text-white" title={asset.name}>
                            {asset.name}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                            isPortableAsset
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                          }`}>
                            {isPortableAsset ? (lang === 'KO' ? '포터블' : 'Portable') : (lang === 'KO' ? '설치판' : 'Setup')}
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
                    <span className="text-[11px] font-bold text-indigo-400 group-hover:text-indigo-300 shrink-0 ml-2">
                      {lang === 'KO' ? '다운로드' : 'Download'} ➔
                    </span>
                  </a>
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
            <span className="text-slate-400">{lang === 'KO' ? '개발자 / 저작권:' : 'Developer / Copyright:'}</span>
            <span className="font-bold text-indigo-300">{GITHUB_REPO_CONFIG.developer}</span>
            <span className="opacity-40">|</span>
            <span className="text-slate-300">{GITHUB_REPO_CONFIG.companyName}</span>
          </div>
          <div className="flex items-center gap-3 font-semibold">
            <a href={GITHUB_REPO_CONFIG.blogUrl} target="_blank" rel="noopener noreferrer" className="text-orange-400 hover:text-orange-300 hover:underline">
              {lang === 'KO' ? '공식 구글 블로그' : 'Google Blog'}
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

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-1">
          <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500"
            />
            <span>{lang === 'KO' ? '이 버전 알림 다시 보지 않기' : 'Do not show for this version'}</span>
          </label>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
            >
              {lang === 'KO' ? '나중에 하기' : 'Remind Later'}
            </button>

            <a
              href={updateActionUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleClose}
              className="flex-1 sm:flex-none px-5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 transition-all shadow-lg shadow-indigo-600/30 active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <SYSTEM_ICONS.Refresh className="w-4 h-4" />
              <span>{lang === 'KO' ? '업데이트 실행 (GitHub)' : 'Update Now (GitHub)'}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GitHubUpdateModal;
