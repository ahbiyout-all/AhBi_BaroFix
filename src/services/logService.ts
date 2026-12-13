
type LogEntry = {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'cmd';
  message: string;
  details?: string;
  action?: string;
};

let logs: LogEntry[] = [];
const MAX_LOGS = 500;

let isSavingLogs = false;
let pendingSaveAfterFlush = false;
let saveTimeout: any = null;

const isDesktopRuntime = (): boolean => {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).electron?.saveFile || (window as any).__TAURI_INTERNALS__);
};

const formatLogEntry = (entry: LogEntry): string => {
  const localTime = new Date(entry.timestamp).toLocaleString();
  let text = `[${localTime}] [${entry.level.toUpperCase()}] ${entry.message}\n`;
  if (entry.details) {
    text += `Details: ${entry.details}\n`;
  }
  if (entry.action) {
    text += `Action: ${entry.action}\n`;
  }
  text += `-`.repeat(80) + `\n`;
  return text;
};

const triggerSaveLogs = () => {
  if (!isDesktopRuntime()) return;

  if (isSavingLogs) {
    pendingSaveAfterFlush = true;
    return;
  }

  if (saveTimeout) {
    clearTimeout(saveTimeout);
  }

  saveTimeout = setTimeout(async () => {
    isSavingLogs = true;
    pendingSaveAfterFlush = false;
    try {
      const { systemApi } = await import('./systemApi');

      // 1. All logs
      const allText = logs.map(formatLogEntry).join('\n');
      await systemApi.saveFile({ filename: 'ahbiyout_all.log', content: allText, folder: 'documents' });

      // 2. Info logs
      const infoText = logs.filter(l => l.level === 'info').map(formatLogEntry).join('\n');
      await systemApi.saveFile({ filename: 'ahbiyout_info.log', content: infoText, folder: 'documents' });

      // 3. Warn logs
      const warnText = logs.filter(l => l.level === 'warn').map(formatLogEntry).join('\n');
      await systemApi.saveFile({ filename: 'ahbiyout_warn.log', content: warnText, folder: 'documents' });

      // 4. Error logs
      const errorText = logs.filter(l => l.level === 'error').map(formatLogEntry).join('\n');
      await systemApi.saveFile({ filename: 'ahbiyout_error.log', content: errorText, folder: 'documents' });

      // 5. Cmd logs
      const cmdText = logs.filter(l => l.level === 'cmd').map(formatLogEntry).join('\n');
      await systemApi.saveFile({ filename: 'ahbiyout_cmd.log', content: cmdText, folder: 'documents' });
    } catch (e) {
      console.error('Failed to save logs to files', e);
    } finally {
      isSavingLogs = false;
      if (pendingSaveAfterFlush) {
        pendingSaveAfterFlush = false;
        triggerSaveLogs();
      }
    }
  }, 1000); // 1s batch delay to avoid high disk write frequencies
};

export const logService = {
  getLogs: () => [...logs],
  
  clearLogs: () => {
    logs = [];
    notifyListeners();
    triggerSaveLogs();
  },

  addLog: (level: LogEntry['level'], message: string, details?: string, action?: string) => {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      details,
      action
    };
    
    logs.unshift(entry);
    if (logs.length > MAX_LOGS) {
      logs.pop();
    }
    
    console.log(`[${entry.level.toUpperCase()}] ${message}`, details || '');
    notifyListeners();
    triggerSaveLogs();
  },

  info: (msg: string, details?: string) => logService.addLog('info', msg, details),
  warn: (msg: string, details?: string) => logService.addLog('warn', msg, details),
  error: (msg: string, details?: string) => logService.addLog('error', msg, details),
  cmd: (msg: string, script: string, action?: string) => logService.addLog('cmd', msg, script, action),

  subscribe: (callback: (logs: LogEntry[]) => void) => {
    listeners.add(callback);
    return () => listeners.delete(callback);
  }
};

const listeners = new Set<(logs: LogEntry[]) => void>();
function notifyListeners() {
  const currentLogs = [...logs];
  listeners.forEach(cb => cb(currentLogs));
}
