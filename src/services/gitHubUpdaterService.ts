/**
 * GitHub Releases Live Auto-Updater Service
 * Repository: AhBiYout/AhBiYout-all
 * Fetches latest release metadata, performs SemVer diffing, and manages update notifications.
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
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseInfo: GitHubReleaseInfo | null;
  error?: string;
  isDismissed?: boolean;
}

export const GITHUB_REPO_CONFIG = {
  owner: 'ahbiyout-all',
  repo: 'AhBiYout-Helper',
  apiUrl: 'https://api.github.com/repos/ahbiyout-all/AhBiYout-Helper/releases/latest',
  releasesUrl: 'https://github.com/ahbiyout-all/AhBiYout-Helper/releases',
  repoUrl: 'https://github.com/ahbiyout-all/AhBiYout-Helper',
};

// Current App Version (Matches package.json / SSoT)
export const CURRENT_APP_VERSION = '0.3.0';

class GitHubUpdaterService {
  private cacheKey = 'ahbiyout_github_update_cache';
  private dismissedKey = 'ahbiyout_dismissed_update_version';
  private autoCheckKey = 'ahbiyout_auto_update_check_enabled';

  /**
   * Parse SemVer string "v18.20.0" -> [18, 20, 0]
   */
  private parseSemVer(ver: string): number[] {
    const clean = ver.trim().replace(/^v/i, '');
    const parts = clean.split('.').map(p => {
      const num = parseInt(p, 10);
      return isNaN(num) ? 0 : num;
    });
    while (parts.length < 3) parts.push(0);
    return parts.slice(0, 3);
  }

  /**
   * Compare two versions: returns 1 if v1 > v2, -1 if v1 < v2, 0 if equal
   */
  public compareVersions(v1: string, v2: string): number {
    const [maj1, min1, pat1] = this.parseSemVer(v1);
    const [maj2, min2, pat2] = this.parseSemVer(v2);

    if (maj1 !== maj2) return maj1 > maj2 ? 1 : -1;
    if (min1 !== min2) return min1 > min2 ? 1 : -1;
    if (pat1 !== pat2) return pat1 > pat2 ? 1 : -1;
    return 0;
  }

  /**
   * Check if remote version is strictly newer than current version
   */
  public isNewerVersion(remoteVersion: string, currentVersion: string = CURRENT_APP_VERSION): boolean {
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

  /**
   * Check if user has dismissed this specific version notification
   */
  public isVersionDismissed(version: string): boolean {
    try {
      const dismissed = localStorage.getItem(this.dismissedKey);
      return dismissed === version.replace(/^v/i, '');
    } catch {
      return false;
    }
  }

  /**
   * Dismiss a specific version notification
   */
  public dismissVersion(version: string): void {
    try {
      localStorage.setItem(this.dismissedKey, version.replace(/^v/i, ''));
    } catch (e) {
      console.error('Failed to dismiss version', e);
    }
  }

  /**
   * Check GitHub Releases for updates
   */
  public async checkForUpdates(force = false): Promise<UpdateCheckResult> {
    const currentVer = CURRENT_APP_VERSION;

    try {
      // Check cache if not forcing (cache for 10 minutes)
      if (!force) {
        const cached = localStorage.getItem(this.cacheKey);
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            const isFresh = Date.now() - parsed.timestamp < 10 * 60 * 1000;
            if (isFresh && parsed.data) {
              const release: GitHubReleaseInfo = parsed.data;
              const hasUpdate = this.isNewerVersion(release.tag_name, currentVer);
              const isDismissed = this.isVersionDismissed(release.tag_name);

              return {
                hasUpdate,
                currentVersion: currentVer,
                latestVersion: release.tag_name.replace(/^v/i, ''),
                releaseInfo: release,
                isDismissed
              };
            }
          } catch {
            // cache parse error, continue to fetch
          }
        }
      }

      // Fetch from GitHub REST API
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(GITHUB_REPO_CONFIG.apiUrl, {
        headers: {
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'AhBiYout-Helper-Updater'
        },
        signal: controller.signal
      }).catch(err => {
        return null;
      });

      clearTimeout(timeoutId);

      if (!response || !response.ok) {
        // Fallback info if rate-limited or offline
        return {
          hasUpdate: false,
          currentVersion: currentVer,
          latestVersion: currentVer,
          releaseInfo: null,
          error: response ? `GitHub API HTTP ${response.status}` : '네트워크 연결 또는 GitHub API 응답 시간 초과'
        };
      }

      const data: GitHubReleaseInfo = await response.json();

      // Store in cache
      try {
        localStorage.setItem(this.cacheKey, JSON.stringify({
          timestamp: Date.now(),
          data
        }));
      } catch {
        // LocalStorage quota ignore
      }

      const hasUpdate = this.isNewerVersion(data.tag_name, currentVer);
      const isDismissed = this.isVersionDismissed(data.tag_name);

      return {
        hasUpdate,
        currentVersion: currentVer,
        latestVersion: data.tag_name.replace(/^v/i, ''),
        releaseInfo: data,
        isDismissed
      };
    } catch (err: any) {
      console.warn('GitHub Update check error:', err);
      return {
        hasUpdate: false,
        currentVersion: currentVer,
        latestVersion: currentVer,
        releaseInfo: null,
        error: err?.message || '업데이트 확인 중 오류가 발생했습니다.'
      };
    }
  }

  /**
   * Generates simulated update info for testing & UI demonstration
   */
  public getSimulatedReleaseInfo(): GitHubReleaseInfo {
    const [maj, min, pat] = this.parseSemVer(CURRENT_APP_VERSION);
    const nextVer = `${maj}.${min + 1}.0`;
    return {
      tag_name: `v${nextVer}`,
      name: `AhBiYout Helper v${nextVer} (Major Performance & Feature Suite)`,
      body: `## 🚀 AhBiYout Helper v${nextVer} 신규 릴리즈 안내\n\n### 🔍 주요 변경 사항\n- ⚡ **실시간 성능 대시보드 및 메모리 가속 최적화 엔진 업그레이드**\n- 🛡️ **보안 하드닝 및 취약 포트 차단 필터 고도화**\n- 🛠️ **Windows Update 정책 및 드라이버 제어 무결성 강화**\n- 💾 **WinPE 및 일반 윈도우 환경 자동 감지 정확도 100% 달성**`,
      published_at: new Date().toISOString(),
      html_url: GITHUB_REPO_CONFIG.releasesUrl,
      author: {
        login: 'AhBiYout',
        avatar_url: 'https://github.com/AhBiYout.png',
        html_url: 'https://github.com/AhBiYout'
      },
      prerelease: false,
      assets: [
        {
          name: `AhBiYout-Helper-Setup-v${nextVer}.exe`,
          browser_download_url: `${GITHUB_REPO_CONFIG.releasesUrl}/download/v${nextVer}/AhBiYout-Helper-Setup.exe`,
          size: 78500000,
          content_type: 'application/x-msdownload',
          download_count: 128
        },
        {
          name: `AhBiYout-Helper-Portable-v${nextVer}.exe`,
          browser_download_url: `${GITHUB_REPO_CONFIG.releasesUrl}/download/v${nextVer}/AhBiYout-Helper-Portable.exe`,
          size: 75200000,
          content_type: 'application/x-msdownload',
          download_count: 342
        },
        {
          name: `ahbiyout_core.exe`,
          browser_download_url: `${GITHUB_REPO_CONFIG.releasesUrl}/download/v${nextVer}/ahbiyout_core.exe`,
          size: 2400000,
          content_type: 'application/x-msdownload',
          download_count: 512
        }
      ]
    };
  }
}

export const gitHubUpdaterService = new GitHubUpdaterService();
