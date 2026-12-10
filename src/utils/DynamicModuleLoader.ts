/**
 * AhBiYout Helper - Dynamic Micro-App Engine & Script Injector
 * (독립 컴파일 모듈 동적 로딩, 라이프사이클 관리 및 가비지 컬렉션 엔진)
 */

import { MicroAppContract, MicroAppContext, MicroAppMeta, MicroAppHealthStatus } from '../types/MicroAppContract';
import { kernelBus } from '../services/kernelBus';

class DynamicModuleLoaderEngine {
  private loadedModules: Map<string, MicroAppContract> = new Map();
  private loadedScripts: Map<string, HTMLScriptElement> = new Map();
  private activeModuleId: string | null = null;

  /**
   * Loads a micro-app module dynamically by script injection or window module registry
   */
  public async loadModuleBundle(meta: MicroAppMeta, context: MicroAppContext): Promise<boolean> {
    const moduleId = meta.id;

    // Check if module is already loaded in memory
    if (this.loadedModules.has(moduleId)) {
      kernelBus.updateHealth(moduleId, { status: 'healthy' });
      return true;
    }

    try {
      kernelBus.registerModule(meta);
      kernelBus.updateHealth(moduleId, { status: 'healthy' });

      // Check if global vendor registry has a compiled plugin export
      const globalRegistry = (window as any).__AHBIYOUT_VENDOR__?.registry;
      let moduleContract: MicroAppContract | undefined = globalRegistry?.get(moduleId);

      if (!moduleContract && meta.bundlePath && typeof document !== 'undefined') {
        // Attempt dynamic script loading if standalone bundle path exists
        await this.injectScript(meta.bundlePath, moduleId);
        moduleContract = globalRegistry?.get(moduleId);
      }

      if (moduleContract) {
        await moduleContract.initialize(context);
        this.loadedModules.set(moduleId, moduleContract);
        context.addLog(`[DynamicLoader] Micro-app module '${meta.name.KO}' successfully initialized.`, 'success');
        return true;
      }

      // Fallback: If bundle file is not separately hosted on disk yet, mark as active in host shell
      context.addLog(`[DynamicLoader] Running module '${meta.name.KO}' inside host container context.`, 'info');
      return true;
    } catch (err: any) {
      console.error(`[DynamicLoader] Failed to load micro-app '${moduleId}':`, err);
      kernelBus.updateHealth(moduleId, {
        status: 'error',
        lastError: err?.message || 'Failed to inject module script',
      });
      context.addLog(`[DynamicLoader] Failed to load module '${meta.name.KO}': ${err?.message}`, 'error');
      return false;
    }
  }

  /**
   * Mount a module into container DOM
   */
  public async mountModule(moduleId: string, container: HTMLElement, props?: any): Promise<boolean> {
    const module = this.loadedModules.get(moduleId);
    if (!module) return false;

    try {
      await module.mount(container, props);
      this.activeModuleId = moduleId;
      kernelBus.updateHealth(moduleId, { status: 'healthy' });
      return true;
    } catch (err: any) {
      console.error(`[DynamicLoader] Error mounting module '${moduleId}':`, err);
      kernelBus.updateHealth(moduleId, { status: 'error', lastError: err?.message });
      return false;
    }
  }

  /**
   * Unmount module and perform memory garbage collection
   */
  public async unmountModule(moduleId: string): Promise<void> {
    const module = this.loadedModules.get(moduleId);
    if (module) {
      try {
        await module.unmount();
      } catch (err) {
        console.warn(`[DynamicLoader] Exception during unmount of '${moduleId}':`, err);
      }
    }

    if (this.activeModuleId === moduleId) {
      this.activeModuleId = null;
    }

    // Explicit GC cleanup hint
    kernelBus.updateHealth(moduleId, { status: 'unloaded', memoryUsageMb: 0 });
  }

  /**
   * Inject script element into document head
   */
  private injectScript(src: string, moduleId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.loadedScripts.has(moduleId)) {
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.dataset.moduleId = moduleId;

      script.onload = () => {
        this.loadedScripts.set(moduleId, script);
        resolve();
      };

      script.onerror = (e) => {
        script.remove();
        reject(new Error(`Failed to load script '${src}'`));
      };

      document.head.appendChild(script);
    });
  }

  /**
   * Get currently active micro-app ID
   */
  public getActiveModuleId(): string | null {
    return this.activeModuleId;
  }
}

export const dynamicModuleLoader = new DynamicModuleLoaderEngine();
