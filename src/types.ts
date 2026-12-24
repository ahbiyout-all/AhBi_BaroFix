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

export type TabId = 'extra';

export interface LogEntry {
  msg: string;
  type: 'info' | 'success' | 'error';
  time: string;
}

export type SystemCommand = string | { ps: string; cmd: string };

export type RunOnSystem = (cmds: SystemCommand[], silence?: boolean, needsReboot?: boolean, description?: string, isHighRisk?: boolean) => Promise<boolean>;
export type RunSystemAction = (action: string, payload?: any, description?: string, silence?: boolean, isHighRisk?: boolean) => Promise<{ success: boolean; output?: string; error?: string }>;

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
  interface Window {
    electron?: {
      runPowerShell: (command: string) => Promise<{ success: boolean; output?: string; error?: string }>;
      saveFile: (data: { filename: string, content: string, folder?: string }) => Promise<{ success: boolean; path?: string; error?: string }>;
      exportHtmlToPdf?: (data: { filename: string; html: string }) => Promise<{ success: boolean; path?: string; canceled?: boolean; error?: string }>;
      getPath: (name: string) => Promise<string>;
      showOpenDialog: (options: any) => Promise<{ canceled: boolean; filePaths: string[] }>;
      showSaveDialog: (options: any) => Promise<{ canceled: boolean; filePath?: string }>;
      quitApp: () => void;
      cleanupAndQuit: (baseDir: string) => Promise<void>;
      executeSystemAction: (action: string, payload?: any) => Promise<{ success: boolean; output?: string; error?: string; commandUsed?: string }>;
      runCppSidecar: (action: string, payload?: any) => Promise<{ success: boolean; output?: string; error?: string }>;
      checkIsAdmin?: () => Promise<boolean>;
      restartAsAdmin: () => Promise<{ success: boolean; error?: string }>;
      minimizeApp: () => void;
      maximizeApp: () => void;
      isMaximized?: () => Promise<boolean>;
      onMaximizedChange?: (callback: (isMaximized: boolean) => void) => () => void;
      getNativeDiskInfo: () => Promise<{ success: boolean; data?: any; error?: string }>;
      runCmd: (cmd: string) => Promise<{ success: boolean; output?: string; error?: string }>;
      openExternal?: (url: string) => Promise<{ success: boolean; error?: string }>;
      downloadAndLaunchUpdate?: (payload: { url: string; fileName: string; isPortable: boolean }) => Promise<{
        success: boolean;
        launched?: boolean;
        mode?: string;
        path?: string;
        error?: string;
      }>;
      onUpdateDownloadProgress?: (
        callback: (progress: { downloadedBytes: number; totalBytes: number; percent: number | null }) => void
      ) => () => void;
      getAppEdition?: () => Promise<{
        edition: 'installed' | 'portable' | 'winpe' | 'dev' | 'web';
        isInstalledEdition: boolean;
        isPortable: boolean;
        isWinPE: boolean;
        isPackaged: boolean;
      }>;
      testReportServer?: (target: { host: string; port: number; useHttps?: boolean; pairingKey?: string }) => Promise<{
        success: boolean;
        statusCode?: number;
        latencyMs?: number;
        data?: any;
        error?: string;
      }>;
      sendReportToServer?: (payload: {
        target: { host: string; port: number; useHttps?: boolean; pairingKey?: string };
        report: any;
      }) => Promise<{
        success: boolean;
        statusCode?: number;
        latencyMs?: number;
        data?: any;
        error?: string;
      }>;
      pullExceptionsFromServer?: (target: { host: string; port: number; useHttps?: boolean; pairingKey?: string }) => Promise<{
        success: boolean;
        statusCode?: number;
        latencyMs?: number;
        data?: any;
        error?: string;
      }>;
      pushExceptionsToServer?: (payload: {
        target: { host: string; port: number; useHttps?: boolean; pairingKey?: string };
        bundle: any;
        mode?: 'merge' | 'replace';
      }) => Promise<{
        success: boolean;
        statusCode?: number;
        latencyMs?: number;
        data?: any;
        error?: string;
      }>;
      getServerSharedExceptions?: () => Promise<{ success: boolean; bundle?: any; error?: string }>;
      getReportServerStatus?: () => Promise<any>;
      startReportServer?: (port?: number) => Promise<{ success: boolean; port?: number; lanIps?: string[]; alreadyRunning?: boolean; error?: string }>;
      stopReportServer?: () => Promise<{ success: boolean; error?: string }>;
      updateReportServerConfig?: (patch: {
        port?: number;
        autoStart?: boolean;
        retentionDays?: number;
        maxRecords?: number;
        newKey?: string;
        clearKey?: boolean;
        autoBackupEnabled?: boolean;
        autoBackupIntervalHours?: number;
        backupKeepCount?: number;
        backupDir?: string | null;
      }) => Promise<{
        success: boolean;
        port?: number;
        autoStart?: boolean;
        retentionDays?: number;
        maxRecords?: number;
        hasKey?: boolean;
        autoBackupEnabled?: boolean;
        autoBackupIntervalHours?: number;
        backupKeepCount?: number;
        backupDir?: string | null;
        error?: string;
      }>;
      listServerReports?: (filter?: { kind?: string; verdict?: string; q?: string; page?: number; pageSize?: number }) => Promise<any>;
      getServerReportDetail?: (id: string) => Promise<{ success: boolean; record?: any; error?: string }>;
      deleteServerReport?: (id: string) => Promise<{ success: boolean; error?: string }>;
      createServerBackup?: (reason?: 'manual' | 'auto') => Promise<{ success: boolean; backup?: any; error?: string }>;
      listServerBackups?: () => Promise<{ success: boolean; backupDir?: string; items?: any[]; totalBytes?: number; error?: string }>;
      restoreServerBackup?: (payload: { filename: string; mode: 'merge' | 'replace' }) => Promise<{ success: boolean; mode?: string; restoredCount?: number; totalCount?: number; safetyBackupFilename?: string | null; error?: string }>;
      deleteServerBackup?: (filename: string) => Promise<{ success: boolean; error?: string }>;
      exportServerBackupFile?: () => Promise<{ success: boolean; canceled?: boolean; backup?: any; error?: string }>;
      importServerBackupFile?: (mode?: 'merge' | 'replace') => Promise<{ success: boolean; canceled?: boolean; mode?: string; restoredCount?: number; totalCount?: number; safetyBackupFilename?: string | null; error?: string }>;
      chooseServerBackupDir?: () => Promise<{ success: boolean; canceled?: boolean; backupDir?: string; error?: string }>;
      platform: string;
    };
  }
}
