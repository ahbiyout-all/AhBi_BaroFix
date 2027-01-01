
import { useState, useCallback, useEffect, useRef } from 'react';
import { safeStorage } from '@/utils/safeStorage';
import { SystemCommand, LogEntry } from '@/types';
import { PathManager } from '@/utils/pathManager';
import { systemApi } from '@/services/systemApi';
import { getPowerShellCommandForAction, escapePsString } from '@/services/powerShellCommands';

import { useAppStore } from '@/store/useAppStore';
import { WinpeDialog } from '@/lib/winpeDialog';
import { recordRawCommandFailure } from '@/services/fixFailureDiagnosisService';

export const useSystem = (lang: 'KO' | 'EN') => {
  const [executionLogs, setExecutionLogs] = useState<LogEntry[]>([]);
  const [editionId, setEditionId] = useState<string | null>(null);
  const [winVersion, setWinVersion] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState('');
  const [showRebootToast, setShowRebootToast] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const activeExecCountRef = useRef(0);
  const [hasPowerShell, setHasPowerShell] = useState<boolean | null>(null);
  const [autoRestore, setAutoRestore] = useState(() => {
    return safeStorage.getItem('ahbiyout_auto_restore') === 'true';
  });

  const verifyEnvironmentSafety = useCallback(async (description?: string) => {
    return true;
  }, []);

  useEffect(() => {
    safeStorage.setItem('ahbiyout_auto_restore', autoRestore.toString());
  }, [autoRestore]);

  const saveLogsToFile = useCallback(async (logsToSave: LogEntry[]) => {
    try {
      const today = new Date().toISOString().split('T')[0];
      const filename = `AhBiYout_Log_${today}.txt`;
      // Save logs in chronological order (oldest first) so that the log file appends down
      const sortedLogs = [...logsToSave].reverse();
      const content = sortedLogs.map(l => `[${l.time}] [${l.type.toUpperCase()}] ${l.msg}`).join('\r\n');
      
      await systemApi.saveFile({
        filename,
        content,
        folder: PathManager.getConfig().logs
      });
    } catch (e) {
      console.error("Failed to save logs to file:", e);
    }
  }, []);

  const shouldPersistLogsRef = useRef(false);

  useEffect(() => {
    if (!shouldPersistLogsRef.current) return;
    shouldPersistLogsRef.current = false;
    void saveLogsToFile(executionLogs);
  }, [executionLogs, saveLogsToFile]);

  const addLog = useCallback((msg: string, type: LogEntry['type'] = 'info') => {
    const time = new Date().toLocaleTimeString();
    shouldPersistLogsRef.current = true;
    setExecutionLogs(prev => [{
      msg,
      type,
      time
    }, ...prev.slice(0, 499)]);
  }, []);

  const loadTodayLogs = useCallback(async () => {
    try {
      const today = new Date().toISOString().split('T')[0];
      const filename = `AhBiYout_Log_${today}.txt`;
      const logPath = escapePsString(PathManager.getConfig().logs);
      const safeFilename = escapePsString(filename);
      const cmd = `
        $path = "${logPath}"
        if (!(Test-Path $path)) { New-Item -ItemType Directory -Path $path -Force | Out-Null }
        $filePath = Join-Path $path "${safeFilename}"
        if (Test-Path $filePath) {
          [System.IO.File]::ReadAllText($filePath, [System.Text.Encoding]::UTF8)
        }
      `.trim();
      const result = await systemApi.runPowerShell(cmd);
      if (result.success && result.output) {
        const lines = result.output.split(/\r?\n/).filter(line => line.trim().length > 0);
        const parsedLogs: LogEntry[] = [];
        const regex = /^\[([^\]]+)\]\s+\[([^\]]+)\]\s+(.*)$/;
        for (const line of lines) {
          const match = line.match(regex);
          if (match) {
            parsedLogs.push({
              time: match[1],
              type: match[2].toLowerCase() as LogEntry['type'],
              msg: match[3]
            });
          } else {
            parsedLogs.push({
              time: new Date().toLocaleTimeString(),
              type: 'info',
              msg: line
            });
          }
        }
        setExecutionLogs(parsedLogs.reverse());
      }
    } catch (e) {
      console.error("Failed to load today's logs:", e);
    }
  }, []);

  const getLogFilesList = useCallback(async () => {
    try {
      const logPath = escapePsString(PathManager.getConfig().logs);
      const cmd = `
        $path = "${logPath}"
        if (Test-Path $path) {
          Get-ChildItem -Path $path -Filter "AhBiYout_Log_*.txt" | Sort-Object LastWriteTime -Descending | ForEach-Object { $_.Name }
        }
      `.trim();
      const result = await systemApi.runPowerShell(cmd);
      if (result.success && result.output) {
        const files = result.output.split(/\r?\n/)
          .map(f => f.trim())
          .filter(f => f.length > 0 && f.startsWith('AhBiYout_Log_'));
        return files;
      }
    } catch (e) {
      console.error("Failed to list log files:", e);
    }
    const today = new Date().toISOString().split('T')[0];
    return [`AhBiYout_Log_${today}.txt`];
  }, []);

  const readLogFileContent = useCallback(async (filename: string): Promise<LogEntry[]> => {
    try {
      const logPath = escapePsString(PathManager.getConfig().logs);
      const safeFilename = escapePsString(filename);
      const cmd = `
        $filePath = Join-Path "${logPath}" "${safeFilename}"
        if (Test-Path $filePath) {
          [System.IO.File]::ReadAllText($filePath, [System.Text.Encoding]::UTF8)
        }
      `.trim();
      const result = await systemApi.runPowerShell(cmd);
      if (result.success && result.output) {
        const lines = result.output.split(/\r?\n/).filter(line => line.trim().length > 0);
        const parsedLogs: LogEntry[] = [];
        const regex = /^\[([^\]]+)\]\s+\[([^\]]+)\]\s+(.*)$/;
        for (const line of lines) {
          const match = line.match(regex);
          if (match) {
            parsedLogs.push({
              time: match[1],
              type: match[2].toLowerCase() as LogEntry['type'],
              msg: match[3]
            });
          } else {
            parsedLogs.push({
              time: '',
              type: 'info',
              msg: line
            });
          }
        }
        return parsedLogs.reverse();
      }
    } catch (e) {
      console.error(`Failed to read log file content for ${filename}:`, e);
    }
    return [];
  }, []);

  const createRestorePoint = useCallback(async (silent = false) => {
    if (!silent) addLog(lang === 'KO' ? "[시스템] 복원 지점 생성 중 (AhBiSysRestore 초고속 엔진)..." : "[SYSTEM] Creating restore point (AhBiSysRestore Engine)...", 'info');
    
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const autoDesc = `AhBiYoutHelper_Auto_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;

    // 1. First attempt: Direct Native Win32 C++ srclient.dll engine
    const nativeRes = await systemApi.nativeSysRestore.createRestorePoint(autoDesc);
    if (nativeRes && nativeRes.success) {
      if (!silent) {
        addLog(lang === 'KO' ? `시스템 복원 지점이 성공적으로 생성되었습니다: "${autoDesc}"` : `System restore point created successfully: "${autoDesc}"`, 'success');
      }
      return true;
    }

    // 2. If initial creation failed (e.g. disabled or VSS locked), run deep reset & auto-enable
    const rawBootDrive = useAppStore.getState().bootDrive || 'C';
    const bootLetter = String(rawBootDrive).replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 1) || 'C';
    const bootDriveRoot = `${bootLetter}:\\`;
    if (!silent) addLog(lang === 'KO' ? "[시스템 보호] 보호 활성화 및 VSS 섀도 스토리지 재구성 중..." : "[SYSTEM] Auto-enabling protection and reallocating VSS storage...", 'info');
    const resetRes = await systemApi.nativeSysRestore.resetAndEnableProtection(bootDriveRoot);
    if (!resetRes || !resetRes.success) {
      await systemApi.executeSystemAction('repair-reset-system-restore', { drive: bootDriveRoot });
    }

    // 3. Second attempt with secondary fallback
    const retryRes = await systemApi.executeSystemAction('repair-create-custom-restore-point', { description: autoDesc });
    if (retryRes && retryRes.success) {
      if (!silent) {
        addLog(lang === 'KO' ? `시스템 복원 지점이 성공적으로 생성되었습니다: "${autoDesc}"` : `System restore point created successfully: "${autoDesc}"`, 'success');
      }
      return true;
    }

    if (!silent) {
      let parsedRetryErr = '';
      if (retryRes?.output) {
        try {
          const jMatch = retryRes.output.match(/\{[\s\S]*"error"\s*:\s*"[^"]+"[\s\S]*\}/);
          if (jMatch) {
            const parsedJson = JSON.parse(jMatch[0]);
            if (typeof parsedJson?.error === 'string' && parsedJson.error.trim()) {
              parsedRetryErr = parsedJson.error.trim();
            }
          }
        } catch {
          // ignore non-JSON output
        }
      }
      const errorMsg = parsedRetryErr || retryRes?.error || nativeRes?.error || '';
      let userFriendlyError = '';
      if (errorMsg.includes('disabled') || errorMsg.includes('비활성화')) {
        userFriendlyError = lang === 'KO' 
          ? `시스템 복원이 비활성화되어 있습니다. ${bootLetter}: 드라이브의 '시스템 보호'를 활성화해 주세요.` 
          : `System Restore is disabled. Please enable 'System Protection' for drive ${bootLetter}:.`;
      } else if (errorMsg.includes('Group Policy') || errorMsg.includes('그룹 정책')) {
        userFriendlyError = lang === 'KO'
          ? "그룹 정책(Group Policy)에 의해 시스템 복원이 제한되어 있습니다."
          : "System Restore is restricted by Group Policy.";
      } else {
        userFriendlyError = lang === 'KO'
          ? `시스템 복원 지점 생성 실패: ${errorMsg || '권한 부족 또는 알 수 없는 오류'}`
          : `Failed to create system restore point: ${errorMsg || 'Insufficient permissions or unknown error'}`;
      }
      addLog(userFriendlyError, 'error');
    }
    return false;
  }, [lang, addLog]);

  const backupOfflineRegistry = useCallback(async (targetDrive: string, customBackupDir?: string) => {
    addLog(lang === 'KO' ? `[OFFLINE] ${targetDrive}: 드라이브 레지스트리 백업 중...` : `[OFFLINE] Backing up registry for drive ${targetDrive}:...`, 'info');
    
    const cleanDrive = (targetDrive || 'C').replace(/[^A-Za-z]/g, '').toUpperCase() || 'C';
    const configPath = escapePsString(`${cleanDrive}:\\Windows\\System32\\Config`);
    const backupDir = customBackupDir || PathManager.getConfig().registry;
    const safeBackupDir = escapePsString(backupDir);
    
    const cmd = `
      $backupRoot = "${safeBackupDir}"
      $configRoot = "${configPath}"
      if (!(Test-Path $backupRoot)) { New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null }
      $hives = @("SAM", "SYSTEM", "SOFTWARE", "SECURITY", "DEFAULT")
      foreach ($hive in $hives) {
        $src = Join-Path $configRoot $hive
        $dest = Join-Path $backupRoot "$hive.bak"
        if (Test-Path $src) {
          Copy-Item -Path $src -Destination $dest -Force
        }
      }
    `.trim();
    
    const result = await systemApi.runPowerShell(cmd);
    if (result.success) {
      addLog(lang === 'KO' ? `오프라인 레지스트리 백업이 완료되었습니다. (${backupDir} 폴더)` : `Offline registry backup completed. (${backupDir} folder)`, 'success');
    } else {
      addLog(lang === 'KO' ? "레지스트리 백업 실패. 드라이브 경로를 확인하세요." : "Registry backup failed. Check drive path.", 'error');
    }
    return result.success;
  }, [lang, addLog]);

  const checkPowerShell = useCallback(async () => {
    const { bootstrapSystemEnv } = await import('@/services/systemBootstrapper');
    const data = await bootstrapSystemEnv();
    setHasPowerShell(data.hasPowerShell);
    return data.hasPowerShell;
  }, []);

  const runOnSystem = useCallback(async (cmds: SystemCommand[], silence = false, needsReboot = false, description?: string, isHighRisk = false) => {
    // 0. Environment Safety Verification for High Risk Tasks
    if (isHighRisk) {
      const isSafe = await verifyEnvironmentSafety(description);
      if (!isSafe) return false;
    }

    // PowerShell 가용성 미확인 시 확인
    let psAvailable = hasPowerShell;
    if (psAvailable === null) {
      psAvailable = await checkPowerShell();
    }

    if (!silence) {
      activeExecCountRef.current += 1;
      setIsExecuting(true);
      const store = useAppStore.getState();
      if (store.activeTaskLock?.source !== 'diagnostics') {
        store.setActiveTaskLock({
          source: 'system',
          labelKo: description || '시스템 명령 실행 중',
          labelEn: description || 'Executing System Kernel',
          detailKo: '다른 작업이 제한됩니다 · 명령 처리 중...',
          detailEn: 'Other actions blocked · Processing...',
          progress: null,
          cancellable: false
        });
      }
    }

    try {
      // CMD 모드에서는 복원 지점 생성 불가 (PowerShell 전용 기능)
      if (isHighRisk && autoRestore && psAvailable) {
        await createRestorePoint(false);
      } else if (isHighRisk && autoRestore && !psAvailable) {
        addLog(lang === 'KO' ? "[경고] CMD 모드에서는 시스템 복원 지점을 생성할 수 없습니다." : "[WARN] Restore points cannot be created in CMD mode.", 'error');
      }

      if (!silence || description) {
        const modeTag = psAvailable ? '[PS KERNEL]' : '[CMD SHELL]';
        const header = description 
          ? `${modeTag} START: ${description}` 
          : `${modeTag} TASK: Initiating ${cmds.length} operation(s)...`;
        addLog(header, 'info');
      }

      let allSuccess = true;
      for (let cmdEntry of cmds) {
        let result;
        let cmdToRun = '';
        let isPs = false;

        if (typeof cmdEntry === 'string') {
          cmdToRun = cmdEntry;
          // Assume string commands are PS by default in this app's architecture
          isPs = true; 
        } else {
          cmdToRun = psAvailable ? cmdEntry.ps : cmdEntry.cmd;
          isPs = psAvailable;
        }
        
        if (isPs) {
          // PowerShell 모드
          const wrappedCmd = `
            $ErrorActionPreference = "Stop"; 
            try { 
              ${cmdToRun} 
            } catch { 
              $err = $_.Exception.Message;
              if ($_.CategoryInfo) { $err += " [Category: " + $_.CategoryInfo.Category + "]" };
              Write-Output "::ERROR::$err";
            }
          `.trim();
          result = await systemApi.runPowerShell(wrappedCmd, description || cmdToRun.slice(0, 80));
        } else {
          // CMD 모드: CMD 직접 실행 (Tauri/Electron backend should support this)
          if (systemApi.runCmd) {
            result = await systemApi.runCmd(cmdToRun);
          } else {
            // Execute via temporary .cmd file so embedded quotes, &, |, and newlines survive cleanly
            const cmdB64 = btoa(unescape(encodeURIComponent(cmdToRun)));
            const cmdFallbackPs = `
              $ErrorActionPreference = "Stop"
              $rawCmd = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String("${cmdB64}"))
              $tmpBat = Join-Path ([System.IO.Path]::GetTempPath()) ("ahbi_cmd_" + [Guid]::NewGuid().ToString("N") + ".cmd")
              try {
                [System.IO.File]::WriteAllText($tmpBat, "@echo off\`r\`n" + $rawCmd + "\`r\`n", [System.Text.Encoding]::Default)
                & cmd.exe /d /c "\`"$tmpBat\`""
              } finally {
                if (Test-Path $tmpBat) { Remove-Item -Path $tmpBat -Force -ErrorAction SilentlyContinue }
              }
            `.trim();
            result = await systemApi.runPowerShell(cmdFallbackPs, description || cmdToRun.slice(0, 80));
          }
        }
        
        let rawOutput = result.output || '';
        let displayError = result.error || '';
        let isExplicitError = rawOutput.includes('::ERROR::');

        if (isExplicitError) {
          displayError = rawOutput.split('::ERROR::')[1]?.trim();
          rawOutput = rawOutput.split('::ERROR::')[0]?.trim();
        }

        if (!silence || description) {
          const prefix = description ? `[${description}] ` : '';
          
          if (!isExplicitError && result.success) {
            const detailMsg = rawOutput 
              ? `\n>>> OUTPUT:\n${rawOutput.substring(0, 1000)}${rawOutput.length > 1000 ? '...' : ''}` 
              : ' [OK]';
            addLog(`${prefix}FINISHED SUCCESSFULLY${detailMsg}`, 'success');
          } else {
            const finalError = displayError || (lang === 'KO' ? '시스템 거부 또는 CMD 실행 실패' : 'System denial or CMD execution failed');
            addLog(`${prefix}TERMINATED WITH ERROR | MSG: ${finalError.substring(0, 1000)}`, 'error');
            allSuccess = false;
          }
        }
        if (isExplicitError || !result.success) {
          recordRawCommandFailure({
            commandText: cmdToRun,
            error: displayError,
            output: rawOutput,
            exitCode: typeof result.exitCode === 'number' ? result.exitCode : null,
            shell: isPs ? 'ps' : 'cmd'
          });
          allSuccess = false;
        }
      }
      
      if (allSuccess && needsReboot) {
        setShowRebootToast(true);
      }
      return allSuccess;
    } finally {
      if (!silence) {
        activeExecCountRef.current = Math.max(0, activeExecCountRef.current - 1);
        if (activeExecCountRef.current === 0) {
          setIsExecuting(false);
          const store = useAppStore.getState();
          if (store.activeTaskLock?.source === 'system') {
            store.setActiveTaskLock(null);
          }
        }
      }
    }
  }, [lang, addLog, hasPowerShell, checkPowerShell, autoRestore, createRestorePoint]);

  const runSystemAction = useCallback(async (action: string, payload?: any, description?: string, silence = false, isHighRisk = false) => {
    // 0. Environment Safety Verification for High Risk Tasks
    if (isHighRisk) {
      const isSafe = await verifyEnvironmentSafety(description || action);
      if (!isSafe) return { success: false, error: 'Environment check failed' };
    }

    let psAvailable = hasPowerShell;
    if (psAvailable === null) {
      psAvailable = await checkPowerShell();
    }

    if (!silence) {
      activeExecCountRef.current += 1;
      setIsExecuting(true);
      const store = useAppStore.getState();
      if (store.activeTaskLock?.source !== 'diagnostics') {
        store.setActiveTaskLock({
          source: 'system',
          labelKo: description || `${action} 실행 중`,
          labelEn: description || `Executing ${action}`,
          detailKo: '다른 작업이 제한됩니다 · 안전 복구 처리 중...',
          detailEn: 'Other actions blocked · Applying system fix...',
          progress: null,
          cancellable: false
        });
      }
    }
    
    try {
      if (isHighRisk && autoRestore && psAvailable) {
        await createRestorePoint(false);
      } else if (isHighRisk && autoRestore && !psAvailable) {
        addLog(lang === 'KO' ? "[경고] CMD 모드에서는 시스템 복원 지점을 생성할 수 없습니다." : "[WARN] Restore points cannot be created in CMD mode.", 'error');
      }

      if (!silence || description) {
        const header = description ? `[ACTION] START: ${description}` : `[ACTION] TASK: Executing ${action}...`;
        addLog(header, 'info');
      }

      const result = await systemApi.executeSystemAction(action, payload);
      
      if (!silence || description) {
        if (result.success) {
          const detailMsg = result.output ? `\n>>> OUTPUT:\n${result.output.substring(0, 1000)}` : ' [OK]';
          addLog(`ACTION COMPLETED${detailMsg}`, 'success');
        } else {
          recordRawCommandFailure({
            commandText: getPowerShellCommandForAction(action, payload) || action,
            error: result.error,
            output: result.output,
            exitCode: typeof result.exitCode === 'number' ? result.exitCode : null,
            shell: 'action'
          });
          addLog(`ACTION FAILED | MSG: ${result.error || 'Unknown error'}`, 'error');
        }
      }

      return result;
    } finally {
      if (!silence) {
        activeExecCountRef.current = Math.max(0, activeExecCountRef.current - 1);
        if (activeExecCountRef.current === 0) {
          setIsExecuting(false);
          const store = useAppStore.getState();
          if (store.activeTaskLock?.source === 'system') {
            store.setActiveTaskLock(null);
          }
        }
      }
    }
  }, [lang, addLog, hasPowerShell, checkPowerShell, autoRestore, createRestorePoint]);

  const syncIdentity = useCallback(async () => {
    const { bootstrapSystemEnv } = await import('@/services/systemBootstrapper');
    const data = await bootstrapSystemEnv();

    setHasPowerShell(data.hasPowerShell);
    
    let detectedId = data.editionId;
    if (detectedId === 'Unknown' || !detectedId) {
        const edCaption = data.caption || '';
        if (edCaption.includes('Pro')) detectedId = 'Professional';
        else if (edCaption.includes('Home')) detectedId = 'Core';
        else if (edCaption.includes('Enterprise')) detectedId = 'Enterprise';
        else if (edCaption.includes('Education')) detectedId = 'Education';
    }
    setEditionId(detectedId);
    setWinVersion(data.displayVersion || 'Unknown');
    setCurrentUser(data.user || '');
  }, []);

  const hasSynced = useRef(false);
  useEffect(() => {
    if (!hasSynced.current) {
      syncIdentity();
      hasSynced.current = true;
    }
  }, [syncIdentity]);

  return {
    executionLogs,
    setExecutionLogs,
    editionId,
    winVersion,
    currentUser,
    showRebootToast,
    setShowRebootToast,
    runOnSystem,
    runSystemAction,
    addLog,
    createRestorePoint,
    backupOfflineRegistry,
    autoRestore,
    setAutoRestore,
    syncIdentity,
    isExecuting,
    hasPowerShell,
    loadTodayLogs,
    getLogFilesList,
    readLogFileContent
  };
};
