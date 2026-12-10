/**
 * AhBiYout Helper - MicroApp Standard Contract & Plugin Specification
 * (마이크로 앱 표준 규격 및 플러그인 인터페이스)
 */

import { Language, ThemeId, LogEntry } from '../types';

export interface MicroAppMeta {
  id: string;
  executable: string;
  bundlePath: string;
  version: string;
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
  requireAdmin: boolean;
  category: 'KERNEL_REPAIR' | 'HARDWARE_DISK' | 'NETWORK_SECURITY' | 'PERFORMANCE_TUNING' | 'UTILITY';
  sha256?: string;
  author?: string;
}

export interface MicroAppHealthStatus {
  status: 'healthy' | 'degraded' | 'error' | 'unloaded';
  memoryUsageMb?: number;
  lastError?: string;
  activeProcesses?: number;
  uptimeSeconds?: number;
}

export interface MicroAppContext {
  lang: Language;
  targetDrive: string;
  themeId: ThemeId;
  isAdmin: boolean;
  isRamAccelerated: boolean;
  addLog: (msg: string, type?: 'info' | 'success' | 'error') => void;
  runSystemAction: (action: string, payload?: any, description?: string, silence?: boolean, isHighRisk?: boolean) => Promise<{ success: boolean; output?: string; error?: string }>;
  dispatchKernelEvent: (event: string, payload?: any) => void;
}

export interface MicroAppContract {
  meta: MicroAppMeta;
  initialize: (context: MicroAppContext) => Promise<boolean>;
  mount: (container: HTMLElement, props?: any) => Promise<void>;
  unmount: () => Promise<void>;
  executeAction: (actionName: string, payload?: any) => Promise<{ success: boolean; data?: any; error?: string }>;
  getHealthStatus: () => MicroAppHealthStatus;
}

export interface KernelBusEvent {
  sourceModuleId: string;
  targetModuleId?: string; // empty means broadcast
  eventType: string;
  payload: any;
  timestamp: number;
}

export type KernelEventListener = (event: KernelBusEvent) => void;
