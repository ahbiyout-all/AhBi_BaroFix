import defaultConfig from '../../public/config.json';

export interface AppModuleConfig {
  id: string;
  executable: string;
  name: {
    KO: string;
    EN: string;
  };
  description: {
    KO: string;
    EN: string;
  };
  icon: string;
  tabId: string;
  enabled: boolean;
  standalone: boolean;
  category: string;
  window?: {
    title: string;
    width: number;
    height: number;
  };
}

export interface AppSuiteConfig {
  appName: string;
  version: string;
  architecture: string;
  defaultApp: string;
  modules: AppModuleConfig[];
  loaderSettings: {
    allowModuleSwitching: boolean;
    showExeBadge: boolean;
    standaloneQueryParam: string;
  };
}

class ModuleLoader {
  private config: AppSuiteConfig = defaultConfig as AppSuiteConfig;
  private isLoaded: boolean = false;

  public async initialize(): Promise<AppSuiteConfig> {
    if (this.isLoaded) return this.config;

    try {
      const response = await fetch('./config.json');
      if (response.ok) {
        const remoteConfig = await response.json();
        this.config = { ...this.config, ...remoteConfig };
      }
    } catch (e) {
      console.warn('[ModuleLoader] Using bundled default config.json', e);
    }

    this.isLoaded = true;
    return this.config;
  }

  public getConfig(): AppSuiteConfig {
    return this.config;
  }

  public getEnabledModules(): AppModuleConfig[] {
    return this.config.modules.filter((m) => m.enabled);
  }

  public getAllModules(): AppModuleConfig[] {
    return this.config.modules;
  }

  public getModuleById(id: string): AppModuleConfig | undefined {
    return this.config.modules.find((m) => m.id === id);
  }

  public getCurrentModuleFromUrl(): AppModuleConfig {
    if (typeof window === 'undefined') {
      return this.getModuleById(this.config.defaultApp) || this.config.modules[0];
    }

    const params = new URLSearchParams(window.location.search);
    const appQuery = params.get('app') || params.get('tab') || params.get('module');

    if (appQuery) {
      const matched = this.getModuleById(appQuery);
      if (matched && matched.enabled) {
        return matched;
      }
    }

    return this.getModuleById(this.config.defaultApp) || this.config.modules[0];
  }

  public switchModule(moduleId: string) {
    if (typeof window === 'undefined') return;

    const matched = this.getModuleById(moduleId);
    if (!matched) return;

    const url = new URL(window.location.href);
    url.searchParams.set('app', moduleId);
    url.searchParams.set('tab', matched.tabId);
    window.location.href = url.toString();
  }
}

export const moduleLoader = new ModuleLoader();
