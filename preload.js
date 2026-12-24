
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
  runPowerShell: (command) => ipcRenderer.invoke('run-powershell', command),
  saveFile: (data) => ipcRenderer.invoke('save-file', data), // 직접 파일 저장 API
  exportHtmlToPdf: (data) => ipcRenderer.invoke('export-html-to-pdf', data),
  getPath: (name) => ipcRenderer.invoke('get-path', name),
  showOpenDialog: (options) => ipcRenderer.invoke('show-open-dialog', options),
  showSaveDialog: (options) => ipcRenderer.invoke('show-save-dialog', options),
  executeSystemAction: (action, payload) => ipcRenderer.invoke('execute-system-action', { action, payload }),
  runCppSidecar: (action, payload) => ipcRenderer.invoke('run-cpp-sidecar', { action, payload }),
  checkIsAdmin: () => ipcRenderer.invoke('check-is-admin'),
  restartAsAdmin: () => ipcRenderer.invoke('restart-as-admin'),
  quitApp: () => ipcRenderer.send('app-quit'),
  cleanupAndQuit: (baseDir) => ipcRenderer.send('cleanup-and-quit', baseDir),
  minimizeApp: () => ipcRenderer.send('app-minimize'),
  maximizeApp: () => ipcRenderer.send('app-toggle-maximize'),
  isMaximized: () => ipcRenderer.invoke('is-maximized'),
  onMaximizedChange: (callback) => {
    const listener = (_event, state) => callback(Boolean(state));
    ipcRenderer.on('window-maximized-changed', listener);
    return () => ipcRenderer.removeListener('window-maximized-changed', listener);
  },
  getNativeDiskInfo: () => ipcRenderer.invoke('get-native-disk-info'),
  runCmd: (cmd) => ipcRenderer.invoke('run-cmd', cmd),
  openExternal: (url) => ipcRenderer.invoke('open-external-url', url),
  downloadAndLaunchUpdate: (payload) => ipcRenderer.invoke('download-and-launch-update', payload),
  onUpdateDownloadProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on('update-download-progress', listener);
    return () => ipcRenderer.removeListener('update-download-progress', listener);
  },
  getAppEdition: () => ipcRenderer.invoke('get-app-edition'),
  testReportServer: (target) => ipcRenderer.invoke('test-report-server', target),
  sendReportToServer: (payload) => ipcRenderer.invoke('send-report-to-server', payload),
  pullExceptionsFromServer: (target) => ipcRenderer.invoke('pull-exceptions-from-server', target),
  pushExceptionsToServer: (payload) => ipcRenderer.invoke('push-exceptions-to-server', payload),
  getServerSharedExceptions: () => ipcRenderer.invoke('get-server-shared-exceptions'),
  getReportServerStatus: () => ipcRenderer.invoke('get-report-server-status'),
  startReportServer: (port) => ipcRenderer.invoke('start-report-server', port),
  stopReportServer: () => ipcRenderer.invoke('stop-report-server'),
  updateReportServerConfig: (patch) => ipcRenderer.invoke('update-report-server-config', patch),
  listServerReports: (filter) => ipcRenderer.invoke('list-server-reports', filter),
  getServerReportDetail: (id) => ipcRenderer.invoke('get-server-report-detail', id),
  deleteServerReport: (id) => ipcRenderer.invoke('delete-server-report', id),
  createServerBackup: (reason) => ipcRenderer.invoke('create-server-backup', reason),
  listServerBackups: () => ipcRenderer.invoke('list-server-backups'),
  restoreServerBackup: (payload) => ipcRenderer.invoke('restore-server-backup', payload),
  deleteServerBackup: (filename) => ipcRenderer.invoke('delete-server-backup', filename),
  exportServerBackupFile: () => ipcRenderer.invoke('export-server-backup-file'),
  importServerBackupFile: (mode) => ipcRenderer.invoke('import-server-backup-file', mode),
  chooseServerBackupDir: () => ipcRenderer.invoke('choose-server-backup-dir'),
  platform: process.platform
});
