/**
 * AhBiYout Helper - Central System Kernel Bus Bridge
 * (호스트-독립 모듈 간 중앙 IPC/이벤트 버스 및 전역 벤더 레지스트리)
 */

import { KernelBusEvent, KernelEventListener, MicroAppHealthStatus, MicroAppMeta } from '../types/MicroAppContract';

class SystemKernelBus {
  private listeners: Map<string, Set<KernelEventListener>> = new Map();
  private moduleHealthMap: Map<string, MicroAppHealthStatus> = new Map();
  private activeModulesMeta: Map<string, MicroAppMeta> = new Map();
  private globalVendorScopeInitialized = false;

  constructor() {
    this.initGlobalVendorScope();
  }

  /**
   * Initializes window.__AHBIYOUT_VENDOR__ so independently compiled micro-apps
   * can reuse global React, Lucide, Motion, Zustand instances without duplicating bundles.
   */
  public initGlobalVendorScope() {
    if (typeof window === 'undefined' || this.globalVendorScopeInitialized) return;

    if (!(window as any).__AHBIYOUT_VENDOR__) {
      (window as any).__AHBIYOUT_VENDOR__ = {
        version: '18.19.4',
        kernelBus: this,
        registry: new Map(),
      };
    }
    this.globalVendorScopeInitialized = true;
  }

  /**
   * Subscribe to specific kernel events or broadcast events ('*')
   */
  public subscribe(eventType: string, listener: KernelEventListener): () => void {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType)!.add(listener);

    return () => {
      const eventSet = this.listeners.get(eventType);
      if (eventSet) {
        eventSet.delete(listener);
        if (eventSet.size === 0) {
          this.listeners.delete(eventType);
        }
      }
    };
  }

  /**
   * Dispatch a message/event across the micro-app network
   */
  public dispatch(event: KernelBusEvent): void {
    // Specific event listeners
    const specificListeners = this.listeners.get(event.eventType);
    if (specificListeners) {
      specificListeners.forEach((listener) => {
        try {
          listener(event);
        } catch (err) {
          console.error(`[KernelBus] Error handling event ${event.eventType}:`, err);
        }
      });
    }

    // Wildcard '*' listeners
    const wildcardListeners = this.listeners.get('*');
    if (wildcardListeners) {
      wildcardListeners.forEach((listener) => {
        try {
          listener(event);
        } catch (err) {
          console.error(`[KernelBus] Error handling wildcard event:`, err);
        }
      });
    }
  }

  /**
   * Register active micro-app metadata & initial health
   */
  public registerModule(meta: MicroAppMeta): void {
    this.activeModulesMeta.set(meta.id, meta);
    this.moduleHealthMap.set(meta.id, {
      status: 'healthy',
      uptimeSeconds: 0,
      activeProcesses: 0,
    });

    this.dispatch({
      sourceModuleId: 'HOST_KERNEL',
      eventType: 'MODULE_REGISTERED',
      payload: meta,
      timestamp: Date.now(),
    });
  }

  /**
   * Update a module's health status in real-time
   */
  public updateHealth(moduleId: string, status: Partial<MicroAppHealthStatus>): void {
    const current = this.moduleHealthMap.get(moduleId) || { status: 'healthy' };
    const updated = { ...current, ...status };
    this.moduleHealthMap.set(moduleId, updated);

    if (updated.status === 'error') {
      this.dispatch({
        sourceModuleId: moduleId,
        eventType: 'MODULE_FAULT_DETECTED',
        payload: { moduleId, lastError: updated.lastError },
        timestamp: Date.now(),
      });
    }
  }

  /**
   * Retrieve health report for all loaded micro-apps
   */
  public getHealthReport(): Record<string, MicroAppHealthStatus> {
    const report: Record<string, MicroAppHealthStatus> = {};
    this.moduleHealthMap.forEach((val, key) => {
      report[key] = { ...val };
    });
    return report;
  }

  /**
   * Retrieve metadata for all registered micro-apps
   */
  public getRegisteredModules(): MicroAppMeta[] {
    return Array.from(this.activeModulesMeta.values());
  }
}

export const kernelBus = new SystemKernelBus();
