/**
 * GitHub Releases Live Auto-Updater Service
 * Developer: AhBiYout (GitHub: AhBiYout-all)
 * Repository: https://github.com/AhBiYout-all/AhBi_BaroFix
 * Fetches latest release metadata, performs strict SemVer 2.0.0 diffing,
 * validates release/asset URLs, and manages update notifications.
 */

export interface GitHubAsset {
  name: string;
  browser_download_url: string;
  size: number;
  content_type: string;
  download_count?: number;
}

export interface GitHubReleaseInfo {
  tag_name: string;
  name: string;
  body: string;
  published_at: string;
  html_url: string;
  author: {
    login: string;
    avatar_url: string;
    html_url: string;
  };
  assets: GitHubAsset[];
  prerelease: boolean;
  draft?: boolean;
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseInfo: GitHubReleaseInfo | null;
  error?: string;
  isDismissed?: boolean;
  checkedAt?: number;
  fromCache?: boolean;
}

export interface UpdateBadgeSnapshot {
  hasUpdate: boolean;
  isDismissed: boolean;
  latestVersion: string;
  currentVersion: string;
  releaseInfo: GitHubReleaseInfo | null;
  checkedAt: number | null;
  error?: string;
}

export const GITHUB_REPO_CONFIG = {
  appName: 'AhBi_BaroFix',
  developer: 'AhBiYout',
  owner: 'AhBiYout-all',
  repo: 'AhBi_BaroFix',
  apiUrl: 'https://api.github.com/repos/AhBiYout-all/AhBi_BaroFix/releases/latest',
  releasesUrl: 'https://github.com/AhBiYout-all/AhBi_BaroFix/releases',
  repoUrl: 'https://github.com/AhBiYout-all/AhBi_BaroFix',
  blogUrl: 'https://ahbiyoutvibe.blogspot.com/',
  companyUrl: 'https://www.cisnet.co.kr',
  companyName: '(주)청운정보시스템',
};

// Current App Version (Matches package.json / SSoT)
export const CURRENT_APP_VERSION = '0.72.11';

const TRUSTED_RELEASE_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
  'codeload.github.com',
]);

/**
 * Validates that a release or asset download URL uses HTTPS and belongs to GitHub's official release hosts
 * (and when on github.com, belongs specifically to AhBiYout-all/AhBi_BaroFix).
 */
export function isTrustedGitHubUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001F\s]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!TRUSTED_RELEASE_HOSTS.has(host)) return false;
    if (host === 'github.com') {
      const repoPrefix = `/${GITHUB_REPO_CONFIG.owner}/${GITHUB_REPO_CONFIG.repo}`.toLowerCase();
      return parsed.pathname.toLowerCase().startsWith(repoPrefix);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Selects the best matching .exe release asset for the active desktop runtime and packaging type.
 */
export function selectPreferredAsset(
  assets: GitHubAsset[] | undefined,
  options: { isTauri: boolean; isPortable: boolean }
): GitHubAsset | undefined {
  const exeAssets = (assets || []).filter(
    (asset) =>
      asset &&
      typeof asset.name === 'string' &&
      /\.exe$/i.test(asset.name) &&
      isTrustedGitHubUrl(asset.browser_download_url)
  );
  if (exeAssets.length === 0) return undefined;

  const { isTauri, isPortable } = options;
  if (isTauri) {
    return (
      (isPortable
        ? exeAssets.find((a) => /tauri.*portable/i.test(a.name))
        : exeAssets.find((a) => /tauri.*setup/i.test(a.name))) ||
      exeAssets.find((a) => /tauri/i.test(a.name)) ||
      exeAssets[0]
    );
  }

  return (
    (isPortable
      ? exeAssets.find((a) => !/tauri/i.test(a.name) && /portable/i.test(a.name))
      : exeAssets.find((a) => !/tauri/i.test(a.name) && /setup/i.test(a.name))) ||
    exeAssets.find((a) => !/tauri/i.test(a.name)) ||
    exeAssets[0]
  );
}

interface ParsedSemVer {
  core: [number, number, number];
  prerelease: string[];
}

class GitHubUpdaterService {
  private cacheKey = 'ahbi_barofix_github_update_cache';
  private dismissedKey = 'ahbi_barofix_dismissed_update_version';
  private autoCheckKey = 'ahbi_barofix_auto_update_check_enabled';
  private cacheTtlMs = 10 * 60 * 1000;
  private inFlightCheck: Promise<UpdateCheckResult> | null = null;
  private listeners = new Set<(snapshot: UpdateBadgeSnapshot) => void>();
  private lastSnapshot: UpdateBadgeSnapshot = {
    hasUpdate: false,
    isDismissed: false,
    latestVersion: CURRENT_APP_VERSION,
    currentVersion: CURRENT_APP_VERSION,
    releaseInfo: null,
    checkedAt: null,
  };

  private normalizeVersionTag(ver: string): string {
    return String(ver || '')
      .trim()
      .replace(/^v/i, '')
      .split('+')[0]
      .trim();
  }

  /**
   * Parse SemVer 2.0.0 string e.g. "v0.9.1", "v1.0.0-rc.1+build2"
   */
  private parseSemVer(ver: string): ParsedSemVer {
    const withoutBuild = String(ver || '')
      .trim()
      .replace(/^v/i, '')
      .split('+')[0];
    const dashIdx = withoutBuild.indexOf('-');
    const corePart = dashIdx >= 0 ? withoutBuild.slice(0, dashIdx) : withoutBuild;
    const prePart = dashIdx >= 0 ? withoutBuild.slice(dashIdx + 1).trim() : '';

    const parts = corePart.split('.').map((p) => {
      const m = p.match(/^(\d+)/);
      return m ? parseInt(m[1], 10) : 0;
    });
    while (parts.length < 3) parts.push(0);

    const prerelease = prePart
      ? prePart
          .split('.')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    return {
      core: [parts[0] || 0, parts[1] || 0, parts[2] || 0],
      prerelease,
    };
  }

  /**
   * Compare two SemVer 2.0.0 versions: returns 1 if v1 > v2, -1 if v1 < v2, 0 if equal
   */
  public compareVersions(v1: string, v2: string): number {
    const p1 = this.parseSemVer(v1);
    const p2 = this.parseSemVer(v2);

    for (let i = 0; i < 3; i++) {
      if (p1.core[i] !== p2.core[i]) {
        return p1.core[i] > p2.core[i] ? 1 : -1;
      }
    }

    // SemVer 2.0.0 pre-release precedence: normal version > pre-release version
    if (p1.prerelease.length === 0 && p2.prerelease.length === 0) return 0;
    if (p1.prerelease.length === 0) return 1;
    if (p2.prerelease.length === 0) return -1;

    const len = Math.max(p1.prerelease.length, p2.prerelease.length);
    for (let i = 0; i < len; i++) {
      const id1 = p1.prerelease[i];
      const id2 = p2.prerelease[i];
      if (id1 === undefined) return -1;
      if (id2 === undefined) return 1;
      if (id1 === id2) continue;

      const isNum1 = /^\d+$/.test(id1);
      const isNum2 = /^\d+$/.test(id2);
      if (isNum1 && isNum2) {
        return parseInt(id1, 10) > parseInt(id2, 10) ? 1 : -1;
      }
      if (isNum1 !== isNum2) {
        return isNum1 ? -1 : 1; // Numeric identifiers always have lower precedence than non-numeric
      }
      return id1 > id2 ? 1 : -1;
    }

    return 0;
  }

  /**
   * Check if remote version is strictly newer than current version
   */
  public isNewerVersion(remoteVersion: string, currentVersion: string = CURRENT_APP_VERSION): boolean {
    if (!remoteVersion || typeof remoteVersion !== 'string') return false;
    return this.compareVersions(remoteVersion, currentVersion) > 0;
  }

  /**
   * Get whether auto-check on startup is enabled
   */
  public isAutoCheckEnabled(): boolean {
    try {
      const val = localStorage.getItem(this.autoCheckKey);
      return val === null ? true : val === 'true';
    } catch {
      return true;
    }
  }

  /**
   * Set auto-check on startup state
   */
  public setAutoCheckEnabled(enabled: boolean): void {
    try {
      localStorage.setItem(this.autoCheckKey, enabled ? 'true' : 'false');
    } catch (e) {
      console.error('Failed to save auto-check setting', e);
    }
  }

  public getDismissedVersion(): string | null {
    try {
      const raw = localStorage.getItem(this.dismissedKey);
      return raw ? this.normalizeVersionTag(raw) : null;
    } catch {
      return null;
    }
  }

  /**
   * Check if user has dismissed this specific version notification
   */
  public isVersionDismissed(version: string): boolean {
    const normalized = this.normalizeVersionTag(version);
    if (!normalized) return false;
    return this.getDismissedVersion() === normalized;
  }

  /**
   * Dismiss a specific version notification
   */
  public dismissVersion(version: string): void {
    const normalized = this.normalizeVersionTag(version);
    if (!normalized) return;
    try {
      localStorage.setItem(this.dismissedKey, normalized);
    } catch (e) {
      console.error('Failed to dismiss version', e);
    }
    if (this.lastSnapshot.latestVersion === normalized) {
      this.emitSnapshot({
        ...this.lastSnapshot,
        isDismissed: true,
      });
    }
  }

  /**
   * Clear dismissed version preference (used when unchecking "Do not show again")
   */
  public clearDismissedVersion(): void {
    try {
      localStorage.removeItem(this.dismissedKey);
    } catch (e) {
      console.error('Failed to clear dismissed version', e);
    }
    if (this.lastSnapshot.isDismissed) {
      this.emitSnapshot({
        ...this.lastSnapshot,
        isDismissed: false,
      });
    }
  }

  public getUpdateSnapshot(): UpdateBadgeSnapshot {
    return this.lastSnapshot;
  }

  public subscribeUpdateState(listener: (snapshot: UpdateBadgeSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.lastSnapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitSnapshot(next: UpdateBadgeSnapshot): void {
    this.lastSnapshot = next;
    for (const listener of this.listeners) {
      try {
        listener(next);
      } catch {
        // ignore listener failure
      }
    }
  }

  private isValidReleasePayload(data: any): data is GitHubReleaseInfo {
    return Boolean(
      data &&
      typeof data === 'object' &&
      typeof data.tag_name === 'string' &&
      data.tag_name.trim().length > 0 &&
      !data.draft
    );
  }

  private readFreshCache(): { data: GitHubReleaseInfo; timestamp: number } | null {
    try {
      const cached = localStorage.getItem(this.cacheKey);
      if (!cached) return null;
      const parsed = JSON.parse(cached);
      if (!parsed || typeof parsed.timestamp !== 'number' || !this.isValidReleasePayload(parsed.data)) {
        return null;
      }
      const isFresh = Date.now() - parsed.timestamp < this.cacheTtlMs;
      if (!isFresh) return null;
      return { data: parsed.data, timestamp: parsed.timestamp };
    } catch {
      return null;
    }
  }

  private buildResultFromRelease(
    release: GitHubReleaseInfo,
    currentVer: string,
    checkedAt: number,
    fromCache: boolean
  ): UpdateCheckResult {
    const cleanLatest = this.normalizeVersionTag(release.tag_name) || currentVer;
    const hasUpdate = !release.prerelease && this.isNewerVersion(release.tag_name, currentVer);
    const isDismissed = this.isVersionDismissed(release.tag_name);

    const safeAssets = Array.isArray(release.assets)
      ? release.assets.filter(
          (a) => a && typeof a.name === 'string' && isTrustedGitHubUrl(a.browser_download_url)
        )
      : [];
    const normalizedRelease: GitHubReleaseInfo = {
      ...release,
      html_url: isTrustedGitHubUrl(release.html_url) ? release.html_url : GITHUB_REPO_CONFIG.releasesUrl,
      assets: safeAssets,
    };

    const result: UpdateCheckResult = {
      hasUpdate,
      currentVersion: currentVer,
      latestVersion: cleanLatest,
      releaseInfo: normalizedRelease,
      isDismissed,
      checkedAt,
      fromCache,
    };

    this.emitSnapshot({
      hasUpdate,
      isDismissed,
      latestVersion: cleanLatest,
      currentVersion: currentVer,
      releaseInfo: normalizedRelease,
      checkedAt,
    });

    return result;
  }

  /**
   * Check GitHub Releases for updates
   */
  public async checkForUpdates(force = false): Promise<UpdateCheckResult> {
    const currentVer = CURRENT_APP_VERSION;

    if (!force) {
      const cached = this.readFreshCache();
      if (cached) {
        return this.buildResultFromRelease(cached.data, currentVer, cached.timestamp, true);
      }
      if (this.inFlightCheck) {
        return this.inFlightCheck;
      }
    }

    const requestPromise = this.fetchLatestRelease(currentVer);
    if (!force) {
      this.inFlightCheck = requestPromise;
    }

    try {
      return await requestPromise;
    } finally {
      if (this.inFlightCheck === requestPromise) {
        this.inFlightCheck = null;
      }
    }
  }

  private async fetchLatestRelease(currentVer: string): Promise<UpdateCheckResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 9000);

    try {
      const response = await fetch(GITHUB_REPO_CONFIG.apiUrl, {
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
        },
        signal: controller.signal,
      }).catch(() => null);

      clearTimeout(timeoutId);

      if (!response) {
        const errMsg = '네트워크 연결 실패 또는 GitHub API 응답 시간 초과';
        this.emitSnapshot({
          ...this.lastSnapshot,
          currentVersion: currentVer,
          error: errMsg,
          checkedAt: Date.now(),
        });
        return {
          hasUpdate: false,
          currentVersion: currentVer,
          latestVersion: currentVer,
          releaseInfo: null,
          error: errMsg,
          checkedAt: Date.now(),
        };
      }

      if (!response.ok) {
        const remaining = response.headers?.get?.('x-ratelimit-remaining');
        let errMsg = `GitHub API HTTP ${response.status}`;
        if ((response.status === 403 || response.status === 429) && remaining === '0') {
          errMsg = 'GitHub API 시간당 요청 한도(Rate Limit)를 초과했습니다. 잠시 후 다시 시도하거나 GitHub Releases 페이지를 직접 열어주세요.';
        } else if (response.status === 404) {
          errMsg = '게시된 GitHub Release(latest)를 아직 찾을 수 없습니다.';
        }
        this.emitSnapshot({
          ...this.lastSnapshot,
          currentVersion: currentVer,
          error: errMsg,
          checkedAt: Date.now(),
        });
        return {
          hasUpdate: false,
          currentVersion: currentVer,
          latestVersion: currentVer,
          releaseInfo: null,
          error: errMsg,
          checkedAt: Date.now(),
        };
      }

      const data = await response.json();
      if (!this.isValidReleasePayload(data)) {
        const errMsg = 'GitHub Release 응답 형식이 올바르지 않습니다.';
        return {
          hasUpdate: false,
          currentVersion: currentVer,
          latestVersion: currentVer,
          releaseInfo: null,
          error: errMsg,
          checkedAt: Date.now(),
        };
      }

      const now = Date.now();
      try {
        localStorage.setItem(
          this.cacheKey,
          JSON.stringify({
            timestamp: now,
            data,
          })
        );
      } catch {
        // LocalStorage quota ignore
      }

      return this.buildResultFromRelease(data, currentVer, now, false);
    } catch (err: any) {
      clearTimeout(timeoutId);
      console.warn('GitHub Update check error:', err);
      const errMsg = err?.name === 'AbortError'
        ? 'GitHub API 요청 시간이 초과되었습니다.'
        : (err?.message || '업데이트 확인 중 오류가 발생했습니다.');
      this.emitSnapshot({
        ...this.lastSnapshot,
        currentVersion: currentVer,
        error: errMsg,
        checkedAt: Date.now(),
      });
      return {
        hasUpdate: false,
        currentVersion: currentVer,
        latestVersion: currentVer,
        releaseInfo: null,
        error: errMsg,
        checkedAt: Date.now(),
      };
    }
  }

  /**
   * Generates simulated update info for testing & UI demonstration (Installer-only release policy)
   */
  public getSimulatedReleaseInfo(): GitHubReleaseInfo {
    const parsed = this.parseSemVer(CURRENT_APP_VERSION);
    const [maj, min, pat] = parsed.core;
    const nextVer = `${maj}.${min}.${pat + 1}`;
    return {
      tag_name: `v${nextVer}`,
      name: `AhBi_BaroFix v${nextVer}`,
      body: `## AhBi_BaroFix v${nextVer} 신규 릴리즈 안내\n\n### 주요 변경 사항\n- GitHub Releases 기반 실시간 자동 업데이트 알림 및 설치 파일 원클릭 다운로드\n- Unpacked Multi-File 설치 구조 및 방화벽 기본·버전별 규칙 자동 등록 지원\n- WinPE 및 멀티부팅 환경 자동 오류 진단 및 원클릭 복구 안정성 강화`,
      published_at: new Date().toISOString(),
      html_url: `${GITHUB_REPO_CONFIG.releasesUrl}/tag/v${nextVer}`,
      author: {
        login: GITHUB_REPO_CONFIG.owner,
        avatar_url: `https://github.com/${GITHUB_REPO_CONFIG.owner}.png`,
        html_url: `https://github.com/${GITHUB_REPO_CONFIG.owner}`,
      },
      prerelease: false,
      assets: [
        {
          name: `AhBi_BaroFix-Setup-v${nextVer}.exe`,
          browser_download_url: `${GITHUB_REPO_CONFIG.releasesUrl}/download/v${nextVer}/AhBi_BaroFix-Setup-v${nextVer}.exe`,
          size: 78500000,
          content_type: 'application/x-msdownload',
          download_count: 1,
        },
        {
          name: `AhBi_BaroFix-Portable-v${nextVer}.exe`,
          browser_download_url: `${GITHUB_REPO_CONFIG.releasesUrl}/download/v${nextVer}/AhBi_BaroFix-Portable-v${nextVer}.exe`,
          size: 76200000,
          content_type: 'application/x-msdownload',
          download_count: 1,
        },
        {
          name: `AhBi_BaroFix-Tauri-Setup-v${nextVer}.exe`,
          browser_download_url: `${GITHUB_REPO_CONFIG.releasesUrl}/download/v${nextVer}/AhBi_BaroFix-Tauri-Setup-v${nextVer}.exe`,
          size: 6800000,
          content_type: 'application/x-msdownload',
          download_count: 1,
        },
        {
          name: `AhBi_BaroFix-Tauri-Portable-v${nextVer}.exe`,
          browser_download_url: `${GITHUB_REPO_CONFIG.releasesUrl}/download/v${nextVer}/AhBi_BaroFix-Tauri-Portable-v${nextVer}.exe`,
          size: 5900000,
          content_type: 'application/x-msdownload',
          download_count: 1,
        },
      ],
    };
  }
}

export const gitHubUpdaterService = new GitHubUpdaterService();
