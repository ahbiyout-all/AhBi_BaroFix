
export enum ServiceStatus {
  ACTIVE = '활성화',
  INACTIVE = '비활성화',
  PENDING = '확인중'
}

export enum WindowsEdition {
  HOME = 'Home',
  PRO = 'Pro',
  ENTERPRISE = 'Enterprise',
  EDUCATION = 'Education',
  WORKSTATION = 'Pro for Workstations',
  LTSC = 'LTSC'
}

export type Language = 'KO' | 'EN';

export interface EnvironmentFilter {
  activeOs: boolean;   // 일반 윈도우 (Active OS)
  winPe: boolean;      // 윈도우 PE (WinPE Rescue)
  universal: boolean;  // 양쪽 공통 지원 (Universal)
}

export type ThemeId = 'black' | 'grey' | 'beige' | 'emerald' | 'nebula' | 'cyberpunk' | 'ocean' | 'amber' | 'frost' | 'sakura' | 'steel' | 'bamboo' | 'velvet';

export interface ThemeConfig {
  name: string;
  primary: string;
  accent: string;
  bgFrom: string;
  bgTo: string;
  text: string;
  card: string;
  border: string;
  terminal: string;
  isLight?: boolean;
}

export type AppCategory = 'CORE' | 'CONSUMER' | 'AI_NEW' | 'UTILITY';

export interface AppMetadata {
  name: string;
  category: AppCategory;
  friendlyNames: { ko: string; en: string };
  restoreCmd: string;
  installCmd: string;
  removeCmd: string;
}

export interface NetworkService {
  id: string;
  name: string;
  description: string;
  required: '필수' | '권장' | '선택';
  status: ServiceStatus;
  group: '핵심' | '탐색' | '지원' | '시스템';
}

export interface SystemConfig {
  guestLogon: boolean;
  smbClientSigning: boolean;
  smbServerSigning: boolean;
}

export interface LocalUser {
  Name: string;
  Enabled: boolean;
  Description: string;
}

export interface ExecutionLog {
  id: string;
  command: string;
  output: string;
  error?: string;
  success: boolean;
  timestamp: Date;
}

export type TabId = 'extra';

export interface LogEntry {
  msg: string;
  type: 'info' | 'success' | 'error';
  time: string;
}

export type SystemCommand = string | { ps: string; cmd: string };

export type RunOnSystem = (cmds: SystemCommand[], silence?: boolean, needsReboot?: boolean, description?: string, isHighRisk?: boolean) => Promise<boolean>;
export type RunSystemAction = (action: string, payload?: any, description?: string, silence?: boolean, isHighRisk?: boolean) => Promise<{ success: boolean; output?: string; error?: string }>;

export interface SystemState {
  isPending: boolean;
  lastError?: string;
  edition?: string;
}

export interface RestorePointItem {
  sequenceNumber: number;
  description: string;
  creationTime: string; // "yyyy-MM-dd HH:mm:ss" or ISO string
  restorePointType: number | string;
  eventType?: number;
  isAuto?: boolean;
}

export interface FixExecutionStatus {
  status: 'idle' | 'running' | 'success' | 'error';
  timestamp?: string;
  message?: string;
}

export interface StatusBannerItem {
  id: string;
  fixKey?: string;
  title: string;
  message: string;
  type: 'info' | 'running' | 'success' | 'error' | 'warning';
  timestamp: string;
  needsReboot?: boolean;
}

declare global {
  interface AIStudio {
    hasSelectedApiKey: () => Promise<boolean>;
    openSelectKey: () => Promise<void>;
  }

  interface Window {
    electron?: {
      runPowerShell: (command: string) => Promise<{ success: boolean; output?: string; error?: string }>;
      saveFile: (data: { filename: string, content: string, folder?: string }) => Promise<{ success: boolean; path?: string; error?: string }>;
      getPath: (name: string) => Promise<string>;
      showOpenDialog: (options: any) => Promise<{ canceled: boolean; filePaths: string[] }>;
      showSaveDialog: (options: any) => Promise<{ canceled: boolean; filePath?: string }>;
      quitApp: () => void;
      cleanupAndQuit: (baseDir: string) => Promise<void>;
      executeSystemAction: (action: string, payload?: any) => Promise<{ success: boolean; output?: string; error?: string; commandUsed?: string }>;
      runCppSidecar: (action: string, payload?: any) => Promise<{ success: boolean; output?: string; error?: string }>;
      checkIsAdmin?: () => Promise<boolean>;
      restartAsAdmin: () => Promise<{ success: boolean; error?: string }>;
      // Added missing minimizeApp and maximizeApp to fix TypeScript errors in App.tsx
      minimizeApp: () => void;
      maximizeApp: () => void;
      getNativeDiskInfo: () => Promise<{ success: boolean; data?: any; error?: string }>;
      runCmd: (cmd: string) => Promise<{ success: boolean; output?: string; error?: string }>;
      platform: string;
    };
    // Consolidated aistudio into types.ts and made it optional to resolve modifier mismatch errors
    aistudio?: AIStudio;
  }
}
