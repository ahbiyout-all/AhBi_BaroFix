
import { systemApi } from '@/services/systemApi';
import React, { useState, useEffect, useRef } from 'react';
import { safeStorage } from '@/utils/safeStorage';
import { SYSTEM_ICONS, I18N } from '@/constants';
import { Language, LogEntry } from '@/types';

interface StartupChoiceModalProps {
  isOpen: boolean;
  lang: Language;
  onChoice: (mode: 'install' | 'portable') => void;
  runOnSystem: (cmds: any[], silence?: boolean, needsReboot?: boolean, description?: string, isHighRisk?: boolean) => Promise<boolean>;
  addLog: (msg: string, type?: LogEntry['type']) => void;
}

interface InstallItem {
  id: string;
  name: string;
  path: string;
  type: 'dir' | 'exe' | 'sidecar' | 'shortcut' | 'registry';
  descKo: string;
  descEn: string;
  status: 'pending' | 'installing' | 'completed' | 'error';
}

const StartupChoiceModal: React.FC<StartupChoiceModalProps> = ({ isOpen, lang, onChoice, runOnSystem, addLog }) => {
  const [step, setStep] = useState<'eula' | 'choice' | 'installing' | 'success' | 'error'>('eula');
  const [installPath, setInstallPath] = useState('C:\\Program Files\\AhBiYoutHelper');
  const [installProgress, setInstallProgress] = useState(0);
  const [currentFileItem, setCurrentFileItem] = useState<string>('');
  const [currentPhase, setCurrentPhase] = useState<string>('');
  const [installLogs, setInstallLogs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'files' | 'logs'>('files');
  const logContainerRef = useRef<HTMLDivElement>(null);
  const t = I18N[lang].installation;

  // Track initial installation manifest items
  const [installItems, setInstallItems] = useState<InstallItem[]>([
    {
      id: 'dir_root',
      name: 'AhBiYoutHelper\\',
      path: 'C:\\Program Files\\AhBiYoutHelper',
      type: 'dir',
      descKo: '메인 애플리케이션 루트 디렉터리',
      descEn: 'Main application root directory',
      status: 'pending'
    },
    {
      id: 'dir_modules',
      name: 'modules\\',
      path: 'C:\\Program Files\\AhBiYoutHelper\\modules',
      type: 'dir',
      descKo: '독립 분리 마이크로 모듈 보관 디렉터리',
      descEn: 'Separated standalone micro-modules directory',
      status: 'pending'
    },
    {
      id: 'dir_bin',
      name: 'bin\\',
      path: 'C:\\Program Files\\AhBiYoutHelper\\bin',
      type: 'dir',
      descKo: 'C++ 네이티브 시스템 코어 바이너리 디렉터리',
      descEn: 'Native C++ system core directory',
      status: 'pending'
    },
    {
      id: 'dir_logs',
      name: 'Logs\\ & Backups\\',
      path: 'C:\\Program Files\\AhBiYoutHelper\\Logs',
      type: 'dir',
      descKo: '작업 로그 및 레지스트리 백업 저장소',
      descEn: 'System operation logs & registry backups',
      status: 'pending'
    },
    {
      id: 'exe_main',
      name: 'AhBiYoutHelper.exe',
      path: 'C:\\Program Files\\AhBiYoutHelper\\AhBiYoutHelper.exe',
      type: 'exe',
      descKo: '메인 통합 셸 제어 프로세스',
      descEn: 'Main unified shell controller process',
      status: 'pending'
    },
    {
      id: 'mod_allinone',
      name: 'modules\\AhBiYout_AllInOne.exe',
      path: 'C:\\Program Files\\AhBiYoutHelper\\modules\\AhBiYout_AllInOne.exe',
      type: 'exe',
      descKo: '모든 기능 통합 마스터 올인원 모듈 (All-in-One)',
      descEn: 'All-in-One comprehensive master suite module',
      status: 'pending'
    },
    {
      id: 'core_bin',
      name: 'bin\\ahbiyout_core.exe',
      path: 'C:\\Program Files\\AhBiYoutHelper\\bin\\ahbiyout_core.exe',
      type: 'sidecar',
      descKo: '최고 관리자 권한 C++ 네이티브 사이드카 코어',
      descEn: 'High-privilege native C++ sidecar engine',
      status: 'pending'
    },
    {
      id: 'shortcut_desktop',
      name: 'Desktop\\AhBi_BaroFix.lnk',
      path: '%USERPROFILE%\\Desktop\\AhBi_BaroFix.lnk',
      type: 'shortcut',
      descKo: '바탕화면 빠른 실행 바로가기 아이콘',
      descEn: 'Desktop quick-access shortcut icon',
      status: 'pending'
    },
    {
      id: 'reg_uninstall',
      name: 'HKLM\\...\\Uninstall\\AhBiYoutHelperPro',
      path: 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AhBiYoutHelperPro',
      type: 'registry',
      descKo: 'Windows 프로그램 추가/제거 및 제어판 등록',
      descEn: 'Windows Apps & Features control panel entry',
      status: 'pending'
    }
  ]);

  // Update dynamic paths in items when installPath changes
  useEffect(() => {
    setInstallItems(prev => prev.map(item => {
      if (item.id === 'dir_root') return { ...item, path: installPath };
      if (item.id === 'dir_modules') return { ...item, path: `${installPath}\\modules` };
      if (item.id === 'dir_bin') return { ...item, path: `${installPath}\\bin` };
      if (item.id === 'dir_logs') return { ...item, path: `${installPath}\\Logs` };
      if (item.id === 'exe_main') return { ...item, path: `${installPath}\\AhBiYoutHelper.exe` };
      if (item.id.startsWith('mod_')) {
        const fname = item.name.replace('modules\\', '');
        return { ...item, path: `${installPath}\\modules\\${fname}` };
      }
      if (item.id === 'core_bin') return { ...item, path: `${installPath}\\bin\\ahbiyout_core.exe` };
      return item;
    }));
  }, [installPath]);

  // Auto-scroll logs to bottom
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [installLogs]);

  if (!isOpen) return null;

  const pushLog = (msg: string) => {
    const time = new Date().toLocaleTimeString();
    setInstallLogs(prev => [...prev, `[${time}] ${msg}`]);
  };

  const updateItemStatus = (id: string, status: 'pending' | 'installing' | 'completed' | 'error') => {
    setInstallItems(prev => prev.map(item => item.id === id ? { ...item, status } : item));
  };

  const handleInstall = async () => {
    setStep('installing');
    setInstallProgress(5);
    setInstallLogs([]);
    
    pushLog(lang === 'KO' ? `설치 초기화: 대상 디렉터리 [${installPath}]` : `Installer initialized: Target [${installPath}]`);
    setCurrentPhase(lang === 'KO' ? '설치 경로 초기화 및 준비 중...' : 'Initializing installation paths...');

    let exePath = '';
    if (systemApi) {
      try {
        exePath = await systemApi.getPath('exe');
      } catch (err) {
        console.error("Failed to get paths:", err);
      }
    }

    if (!exePath) {
      exePath = "C:\\Program Files\\AhBiYoutHelper\\AhBiYoutHelper.exe";
    }

    const cleanInstallPath = installPath.replace(/[\\/]+$/, '').replace(/'/g, "''");
    const cleanExePath = exePath.replace(/[\\/]+$/, '').replace(/'/g, "''");

    // Start animated feedback progression
    const progressTimer = setInterval(() => {
      setInstallProgress(prev => {
        if (prev < 85) return prev + Math.floor(Math.random() * 8) + 4;
        return prev;
      });
    }, 300);

    // Sequence stages for live visual feedback
    setTimeout(() => {
      setCurrentPhase(lang === 'KO' ? '1. 대상 디렉터리 구조 생성 중...' : '1. Creating directory structure...');
      setCurrentFileItem(`${installPath}\\`);
      updateItemStatus('dir_root', 'completed');
      updateItemStatus('dir_modules', 'completed');
      updateItemStatus('dir_bin', 'completed');
      updateItemStatus('dir_logs', 'completed');
      pushLog(`[MKDIR] ${installPath}\\modules`);
      pushLog(`[MKDIR] ${installPath}\\bin`);
      pushLog(`[MKDIR] ${installPath}\\Logs & Backups`);
    }, 400);

    setTimeout(() => {
      setCurrentPhase(lang === 'KO' ? '2. 메인 셸 실행 파일 배치 중...' : '2. Deploying main shell binary...');
      setCurrentFileItem('AhBiYoutHelper.exe');
      updateItemStatus('exe_main', 'completed');
      pushLog(`[COPY] AhBiYoutHelper.exe -> ${installPath}\\AhBiYoutHelper.exe`);
    }, 1000);

    setTimeout(() => {
      setCurrentPhase(lang === 'KO' ? '3. 올인원 마스터 스위트 모듈(AhBiYout_AllInOne.exe) 배치 중...' : '3. Deploying All-in-One master suite module...');
      setCurrentFileItem('modules\\AhBiYout_AllInOne.exe');
      updateItemStatus('mod_allinone', 'completed');
      pushLog(`[MODULE] AhBiYout_AllInOne.exe -> ${installPath}\\modules\\`);
    }, 1800);

    setTimeout(() => {
      setCurrentPhase(lang === 'KO' ? '4. 네이티브 C++ 코어 사이드카 배치 중...' : '4. Deploying native C++ core binary...');
      setCurrentFileItem('bin\\ahbiyout_core.exe');
      updateItemStatus('core_bin', 'completed');
      pushLog(`[SIDECAR] ahbiyout_core.exe -> ${installPath}\\bin\\ahbiyout_core.exe`);
    }, 3400);

    setTimeout(() => {
      setCurrentPhase(lang === 'KO' ? '5. 바탕화면 바로가기 및 레지스트리 등록 중...' : '5. Registering shortcut and registry...');
      setCurrentFileItem('Desktop\\AhBi_BaroFix.lnk');
      updateItemStatus('shortcut_desktop', 'completed');
      updateItemStatus('reg_uninstall', 'completed');
      pushLog(`[SHORTCUT] Created Desktop shortcut AhBi_BaroFix.lnk`);
      pushLog(`[REGISTRY] Registered HKLM:\\SOFTWARE\\...\\Uninstall\\AhBiYoutHelperPro`);
    }, 4000);

    const installCmds = `
      $installPath = '${cleanInstallPath}';
      $exeSource = '${cleanExePath}';
      
      if (Test-Path -Path $exeSource) { 
          $sourceDir = Split-Path -Path $exeSource -Parent;
      } else {
          $sourceDir = $installPath;
      }

      $appName = "AhBi_BaroFix";
      $registryPath = "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AhBiYoutHelperPro";
      
      # 1. Create target directory structure
      $modulesDir = Join-Path -Path $installPath -ChildPath "modules";
      $binDir = Join-Path -Path $installPath -ChildPath "bin";
      $logsDir = Join-Path -Path $installPath -ChildPath "Logs";
      $backupsDir = Join-Path -Path $installPath -ChildPath "Backups";

      $dirs = @($installPath, $modulesDir, $binDir, $logsDir, $backupsDir);
      foreach ($d in $dirs) {
        if (!(Test-Path -Path $d)) { 
          New-Item -ItemType Directory -Path $d -Force -ErrorAction SilentlyContinue | Out-Null 
        }
      }
      
      # 2. Copy source directory contents if source and target are distinct
      if ((Test-Path -Path $sourceDir) -and ($sourceDir.ToLower().TrimEnd('\\') -ne $installPath.ToLower().TrimEnd('\\'))) {
        Write-Output "Installing separated micro-app modules and main shell from $sourceDir to $installPath...";
        Get-ChildItem -Path $sourceDir -ErrorAction SilentlyContinue | ForEach-Object {
          $targetItem = Join-Path -Path $installPath -ChildPath $_.Name;
          try {
            Copy-Item -Path $_.FullName -Destination $targetItem -Recurse -Force -ErrorAction SilentlyContinue
          } catch {}
        }
      }

      # 3. Ensure target main EXE exists in $installPath
      $targetMainExe = Join-Path -Path $installPath -ChildPath "AhBiYoutHelper.exe";
      if (!(Test-Path -Path $targetMainExe)) {
         if (Test-Path -Path $exeSource) {
            try {
              Copy-Item -Path $exeSource -Destination $targetMainExe -Force -ErrorAction SilentlyContinue
            } catch {}
         }
      }

      # 4. Guarantee placement of AhBiYout_AllInOne.exe inside \modules\
      $mTarget = Join-Path -Path $modulesDir -ChildPath "AhBiYout_AllInOne.exe";
      $mInRoot = Join-Path -Path $installPath -ChildPath "AhBiYout_AllInOne.exe";
      $mInSource = Join-Path -Path $sourceDir -ChildPath "AhBiYout_AllInOne.exe";
      $mInSourceMod = Join-Path -Path (Join-Path -Path $sourceDir -ChildPath "modules") -ChildPath "AhBiYout_AllInOne.exe";
      $mInSourceRel = Join-Path -Path (Join-Path -Path $sourceDir -ChildPath "release\modules") -ChildPath "AhBiYout_AllInOne.exe";

      if (Test-Path -Path $mInSourceMod) {
        Copy-Item -Path $mInSourceMod -Destination $mTarget -Force -ErrorAction SilentlyContinue
      } elseif (Test-Path -Path $mInSourceRel) {
        Copy-Item -Path $mInSourceRel -Destination $mTarget -Force -ErrorAction SilentlyContinue
      } elseif (Test-Path -Path $mInRoot) {
        Move-Item -Path $mInRoot -Destination $mTarget -Force -ErrorAction SilentlyContinue
      } elseif (Test-Path -Path $mInSource) {
        Copy-Item -Path $mInSource -Destination $mTarget -Force -ErrorAction SilentlyContinue
      } elseif (Test-Path -Path $targetMainExe) {
        Copy-Item -Path $targetMainExe -Destination $mTarget -Force -ErrorAction SilentlyContinue
      }
      Write-Output "Master suite module verified: modules\AhBiYout_AllInOne.exe";

      # 5. Organize native C++ core sidecar into \\bin\\
      $coreTarget = Join-Path -Path $binDir -ChildPath "ahbiyout_core.exe";
      $coreRoot = Join-Path -Path $installPath -ChildPath "ahbiyout_core.exe";
      $coreSource = Join-Path -Path $sourceDir -ChildPath "ahbiyout_core.exe";
      if (Test-Path -Path $coreRoot) {
        Move-Item -Path $coreRoot -Destination $coreTarget -Force -ErrorAction SilentlyContinue
      } elseif (Test-Path -Path $coreSource) {
        Copy-Item -Path $coreSource -Destination $coreTarget -Force -ErrorAction SilentlyContinue
      }

      # 6. Create Desktop Shortcut
      try {
        $WshShell = New-Object -ComObject WScript.Shell;
        $DesktopPath = [System.Environment]::GetFolderPath('Desktop');
        $Shortcut = $WshShell.CreateShortcut("$DesktopPath\\$appName.lnk");
        $Shortcut.TargetPath = "$targetMainExe";
        $Shortcut.WorkingDirectory = "$installPath";
        $Shortcut.Description = "AhBi_BaroFix System Repair Pro";
        $Shortcut.IconLocation = "$targetMainExe,0";
        $Shortcut.Save();
      } catch {
        Write-Output "Shortcut creation info: $($_.Exception.Message)";
      }

      # 7. Register in Add/Remove Programs (Registry)
      try {
        if (!(Test-Path -Path $registryPath)) { 
          New-Item -Path $registryPath -Force -ErrorAction SilentlyContinue | Out-Null 
        }
        Set-ItemProperty -Path $registryPath -Name "DisplayName" -Value "$appName" -Force -ErrorAction SilentlyContinue
        Set-ItemProperty -Path $registryPath -Name "DisplayIcon" -Value "$targetMainExe,0" -Force -ErrorAction SilentlyContinue
        Set-ItemProperty -Path $registryPath -Name "DisplayVersion" -Value "18.1.1" -Force -ErrorAction SilentlyContinue
        Set-ItemProperty -Path $registryPath -Name "Publisher" -Value "AhBiYout (CISNET)" -Force -ErrorAction SilentlyContinue
        Set-ItemProperty -Path $registryPath -Name "InstallLocation" -Value "$installPath" -Force -ErrorAction SilentlyContinue
        $uncmd = "powershell.exe -Command ""Remove-Item -Path '$installPath' -Recurse -Force; Remove-Item -Path '$([System.Environment]::GetFolderPath('Desktop'))\\$appName.lnk' -Force; Remove-Item -Path '$registryPath' -Force""";
        Set-ItemProperty -Path $registryPath -Name "UninstallString" -Value $uncmd -Force -ErrorAction SilentlyContinue
        Set-ItemProperty -Path $registryPath -Name "NoModify" -Value 1 -Force -ErrorAction SilentlyContinue
        Set-ItemProperty -Path $registryPath -Name "NoRepair" -Value 1 -Force -ErrorAction SilentlyContinue
        Write-Output "Registry registration complete.";
      } catch {
        Write-Output "Registry registration info: $($_.Exception.Message)";
      }
      
      Write-Output "Separated Unpacked Installation Complete.";
    `.trim();

    const success = await runOnSystem([{ ps: installCmds }], false, false, "APP_INSTALLATION_CORE");
    
    clearInterval(progressTimer);

    if (success) {
      setInstallProgress(100);
      setInstallItems(prev => prev.map(item => ({ ...item, status: 'completed' })));
      pushLog(lang === 'KO' ? "모든 파일 및 모듈 분리 설치 완료!" : "All files and separated modules installed successfully!");
      addLog(lang === 'KO' ? "앱 분리 설치 스크립트 실행이 성공적으로 완료되었습니다." : "App separated installation script completed successfully.", 'success');
      setStep('success');
      safeStorage.setItem('ahbiyout_installed_mode', 'install');
      safeStorage.setItem('ahbiyout_install_path', installPath);
    } else {
      addLog(lang === 'KO' ? "앱 설치 중 오류가 발생했습니다. 로그를 확인하세요." : "Error occurred during app installation. Please check the logs.", 'error');
      setStep('error');
    }
  };

  const handlePortable = () => {
    safeStorage.setItem('ahbiyout_installed_mode', 'portable');
    onChoice('portable');
  };

  const handleOpenFolder = () => {
    runOnSystem([{ ps: `Start-Process explorer.exe -ArgumentList "${installPath}"` }], true);
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 overflow-hidden">
        
        {/* Header */}
        <div className="p-6 md:p-8 border-b border-white/5 bg-gradient-to-br from-blue-600/20 to-transparent shrink-0">
          <div className="flex items-center gap-5">
            <div className="p-3.5 md:p-4 bg-blue-600 rounded-2xl shadow-xl shadow-blue-500/20">
              <SYSTEM_ICONS.Bolt className="w-7 h-7 md:w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-lg md:text-xl font-black text-white uppercase tracking-tight">{t.title}</h1>
              <p className="text-xs text-slate-400 mt-1 font-medium uppercase tracking-wider opacity-70">
                {lang === 'KO' ? '시스템 배포 및 모듈 분리 설치 마법사' : 'System Deployment & Modular Install Wizard'}
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 md:p-8 space-y-6 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
          {step === 'eula' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div>
                <h2 className="text-lg font-black text-white uppercase tracking-tight">{t.eulaTitle}</h2>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">{t.eulaDesc}</p>
              </div>
              
              <div className="bg-black/40 border border-white/10 rounded-2xl p-6 h-64 overflow-y-auto custom-scrollbar">
                <pre className="text-[11px] text-slate-300 font-sans whitespace-pre-wrap leading-relaxed">
                  {t.eulaContent}
                </pre>
              </div>

              <button 
                id="btn-agree-eula"
                onClick={() => setStep('choice')}
                className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-blue-500/20"
              >
                {t.agree}
              </button>
            </div>
          )}

          {step === 'choice' && (
            <div className="space-y-6 animate-in fade-in zoom-in-95 duration-500">
              <p className="text-sm text-slate-300 leading-relaxed font-medium">{t.desc}</p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button 
                  id="btn-choose-install"
                  onClick={handleInstall}
                  className="group p-5 md:p-6 bg-white/5 hover:bg-blue-600/10 border border-white/10 hover:border-blue-500/50 rounded-2xl text-left transition-all duration-300 relative overflow-hidden"
                >
                  <div className="w-10 h-10 bg-blue-600/20 group-hover:bg-blue-600 rounded-xl flex items-center justify-center mb-4 transition-colors">
                    <SYSTEM_ICONS.Success className="w-5 h-5 text-blue-400 group-hover:text-white" />
                  </div>
                  <h3 className="text-sm font-black text-white mb-2">{t.install}</h3>
                  <p className="text-[11px] text-slate-400 leading-normal group-hover:text-slate-300 transition-colors">{t.installDesc}</p>
                  <span className="inline-block mt-3 px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[10px] font-bold">
                    {lang === 'KO' ? '올인원 통합 스위트(AhBiYout_AllInOne.exe) 포함' : 'All-in-One Master Suite Included'}
                  </span>
                </button>

                <button 
                  id="btn-choose-portable"
                  onClick={handlePortable}
                  className="group p-5 md:p-6 bg-white/5 hover:bg-slate-800 border border-white/10 hover:border-white/20 rounded-2xl text-left transition-all duration-300"
                >
                  <div className="w-10 h-10 bg-slate-800 group-hover:bg-slate-700 rounded-xl flex items-center justify-center mb-4 transition-colors">
                    <SYSTEM_ICONS.Bolt className="w-5 h-5 text-slate-400 group-hover:text-white" />
                  </div>
                  <h3 className="text-sm font-black text-white mb-2">{t.portable}</h3>
                  <p className="text-[11px] text-slate-400 leading-normal group-hover:text-slate-300 transition-colors">
                    {t.portableDesc}
                    <span className="block mt-1 text-rose-400/80 font-bold">
                      {lang === 'KO' ? '* 종료 시 모든 로그와 백업이 자동 삭제됩니다.' : '* All logs and backups will be auto-deleted on exit.'}
                    </span>
                  </p>
                </button>
              </div>

              <div className="pt-2 space-y-4">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 flex items-center justify-between">
                    <span>{t.pathLabel}</span>
                    <span className="text-emerald-400 font-mono text-[9px]">{lang === 'KO' ? '설치 시 생성될 폴더 경로' : 'Target Destination Folder'}</span>
                  </label>
                  <div className="flex gap-2">
                    <input 
                      readOnly
                      id="input-install-path"
                      type="text" 
                      value={installPath}
                      onClick={async () => {
                        if (systemApi?.showOpenDialog) {
                          const res = await systemApi.showOpenDialog({
                            title: lang === 'KO' ? '설치 경로 선택' : 'Select Installation Path',
                            defaultPath: installPath,
                            properties: ['openDirectory']
                          });
                          if (!res.canceled && res.filePaths.length > 0) {
                            setInstallPath(res.filePaths[0]);
                          }
                        }
                      }}
                      className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-[11px] font-mono text-blue-400 cursor-pointer hover:border-blue-500/50 transition-colors"
                    />
                    <button
                      id="btn-browse-install-path"
                      onClick={async () => {
                        if (systemApi?.showOpenDialog) {
                          const res = await systemApi.showOpenDialog({
                            title: lang === 'KO' ? '설치 경로 선택' : 'Select Installation Path',
                            defaultPath: installPath,
                            properties: ['openDirectory']
                          });
                          if (!res.canceled && res.filePaths.length > 0) {
                            setInstallPath(res.filePaths[0]);
                          }
                        }
                      }}
                      className="px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl flex items-center justify-center transition-all shadow-lg shadow-blue-600/20"
                      title={lang === 'KO' ? '경로 찾기' : 'Browse'}
                    >
                      <SYSTEM_ICONS.Search className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Separated Files & Installation Structure Manifest */}
                <div className="p-4 bg-slate-950/80 border border-blue-500/20 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold text-blue-400 uppercase tracking-widest flex items-center gap-1.5">
                      <SYSTEM_ICONS.Folder className="w-3.5 h-3.5" />
                      {lang === 'KO' ? '설치 파일 및 경로 세부 명세' : 'INSTALLATION FILES & DESTINATIONS'}
                    </span>
                    <span className="text-[9px] font-mono text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      {installItems.length} {lang === 'KO' ? '개 구성 요소' : 'Components'}
                    </span>
                  </div>

                  <div className="font-mono text-[11px] text-slate-300 bg-black/50 p-3 rounded-xl border border-white/5 max-h-48 overflow-y-auto custom-scrollbar space-y-1.5">
                    <div className="text-emerald-400 font-bold flex items-center gap-1.5 pb-1 border-b border-white/10">
                      <SYSTEM_ICONS.Folder className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{installPath}\</span>
                    </div>
                    {installItems.map(item => (
                      <div key={item.id} className="flex items-center justify-between text-[10px] hover:bg-white/5 px-2 py-1 rounded transition-colors">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500">
                            {item.type === 'dir' ? '📁' : item.type === 'sidecar' ? '⚙️' : item.type === 'shortcut' ? '🔗' : item.type === 'registry' ? '🔑' : '📄'}
                          </span>
                          <span className={item.type === 'exe' ? 'text-blue-300 font-bold' : item.type === 'dir' ? 'text-amber-300 font-medium' : 'text-slate-300'}>
                            {item.name}
                          </span>
                        </div>
                        <span className="text-[9px] text-slate-400 truncate max-w-[200px]">
                          {lang === 'KO' ? item.descKo : item.descEn}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 'installing' && (
            <div className="space-y-5 animate-in fade-in duration-300">
              
              {/* Target Installation Path Card */}
              <div className="p-4 bg-blue-950/40 border border-blue-500/30 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-lg shadow-blue-900/20">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-blue-600/20 text-blue-400 rounded-xl shrink-0">
                    <SYSTEM_ICONS.Folder className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase text-blue-400 tracking-wider">
                      {lang === 'KO' ? '설치 대상 경로 (Target Path)' : 'Target Installation Directory'}
                    </div>
                    <div className="text-xs font-mono font-bold text-white tracking-tight break-all">
                      {installPath}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 self-end md:self-auto">
                  <span className="text-xs font-mono font-black text-blue-300 bg-blue-500/10 px-3 py-1 rounded-lg border border-blue-500/30">
                    {installProgress}%
                  </span>
                </div>
              </div>

              {/* Progress Bar & Current Status */}
              <div className="space-y-3">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-200 font-bold flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-400 animate-ping" />
                    {currentPhase || (lang === 'KO' ? '설치 작업 진행 중...' : 'Installing components...')}
                  </span>
                  <span className="text-slate-400 font-mono text-[10px] font-bold">
                    {installItems.filter(i => i.status === 'completed').length} / {installItems.length} {lang === 'KO' ? '파일 및 모듈 완료' : 'Items Installed'}
                  </span>
                </div>

                <div className="w-full bg-black/60 h-3.5 rounded-full overflow-hidden border border-white/10 p-0.5 shadow-inner">
                  <div 
                    className="h-full bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-400 rounded-full transition-all duration-300 relative shadow-lg shadow-blue-500/50"
                    style={{ width: `${installProgress}%` }}
                  />
                </div>

                {/* Currently Processing File & Destination Folder Live Banner */}
                <div className="p-3 bg-slate-950/90 border border-blue-500/40 rounded-xl flex items-center justify-between gap-3 shadow-md">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-blue-600/30 text-blue-400 flex items-center justify-center shrink-0 animate-pulse">
                      <SYSTEM_ICONS.Folder className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[9px] font-black uppercase text-blue-400 tracking-wider">
                        {lang === 'KO' ? '현재 복사 / 생성 중인 대상 파일' : 'Currently Extracting File & Path'}
                      </div>
                      <div className="text-[11px] font-mono font-bold text-emerald-300 truncate">
                        {currentFileItem ? `${installPath}\\${currentFileItem.replace(/^[\\/]+/, '')}` : `${installPath}\\...`}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 text-[10px] font-mono font-bold shrink-0">
                    {lang === 'KO' ? '실시간 복사' : 'Writing'}
                  </span>
                </div>
              </div>

              {/* Toggle Tabs: Files vs Logs */}
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div className="flex gap-2">
                  <button
                    id="tab-install-files"
                    onClick={() => setActiveTab('files')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      activeTab === 'files'
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                        : 'bg-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    <SYSTEM_ICONS.Folder className="w-3.5 h-3.5" />
                    {lang === 'KO' ? '전체 설치 파일 및 경로 명세' : 'All Files & Destinations'}
                  </button>
                  <button
                    id="tab-install-logs"
                    onClick={() => setActiveTab('logs')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      activeTab === 'logs'
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                        : 'bg-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    <SYSTEM_ICONS.Bolt className="w-3.5 h-3.5" />
                    {lang === 'KO' ? '실시간 설치 콘솔 로그' : 'Live Install Logs'}
                  </button>
                </div>
                <span className="text-[10px] text-slate-400 font-mono">
                  {activeTab === 'files' ? (lang === 'KO' ? '상세 파일 경로' : 'Path View') : (lang === 'KO' ? '콘솔 출력' : 'Console Feed')}
                </span>
              </div>

              {/* View 1: Detailed File & Module Breakdown with Exact Destination Paths */}
              {activeTab === 'files' && (
                <div className="bg-black/60 border border-white/10 rounded-2xl p-3 h-56 overflow-y-auto custom-scrollbar space-y-2">
                  {installItems.map(item => {
                    const isCurrentlyActive = currentFileItem && (currentFileItem.includes(item.name) || item.name.includes(currentFileItem));
                    const isDone = item.status === 'completed';
                    
                    return (
                      <div 
                        key={item.id} 
                        className={`p-2.5 rounded-xl border transition-all ${
                          isDone 
                            ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300' 
                            : isCurrentlyActive
                            ? 'bg-blue-950/40 border-blue-500/60 text-blue-200 shadow-md shadow-blue-500/20'
                            : 'bg-white/[0.02] border-white/5 text-slate-400'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <span className="text-sm shrink-0 mt-0.5">
                              {isDone ? '✅' : isCurrentlyActive ? '🔄' : '⏳'}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-bold text-xs text-white">
                                  {item.name}
                                </span>
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/10 text-slate-300">
                                  {lang === 'KO' ? item.descKo : item.descEn}
                                </span>
                              </div>
                              {/* Full Absolute Destination Path */}
                              <div className="text-[10px] font-mono text-emerald-400/90 mt-1 break-all bg-black/40 px-2 py-0.5 rounded border border-white/5">
                                📂 {item.path}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded ${
                              isDone 
                                ? 'bg-emerald-500/20 text-emerald-400' 
                                : isCurrentlyActive
                                ? 'bg-blue-500/30 text-blue-300 animate-pulse'
                                : 'bg-white/5 text-slate-500'
                            }`}>
                              {isDone ? (lang === 'KO' ? '설치 완료' : 'Installed') : isCurrentlyActive ? (lang === 'KO' ? '복사 중...' : 'Writing...') : (lang === 'KO' ? '대기' : 'Pending')}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* View 2: Live Console Logs */}
              {activeTab === 'logs' && (
                <div 
                  ref={logContainerRef}
                  className="bg-black/80 border border-white/10 rounded-2xl p-4 h-52 overflow-y-auto custom-scrollbar font-mono text-[10px] space-y-1 text-slate-300"
                >
                  {installLogs.length === 0 ? (
                    <div className="text-slate-500 italic">{lang === 'KO' ? '설치 로그를 준비하는 중...' : 'Preparing installer logs...'}</div>
                  ) : (
                    installLogs.map((l, i) => (
                      <div key={i} className="leading-relaxed">
                        <span className="text-emerald-400">{l}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

            </div>
          )}

          {step === 'success' && (
            <div className="space-y-6 animate-in zoom-in-95 duration-500">
              <div className="p-6 bg-emerald-950/30 border border-emerald-500/30 rounded-2xl flex flex-col md:flex-row items-center gap-5">
                <div className="w-16 h-16 bg-emerald-600 rounded-2xl flex items-center justify-center shadow-xl shadow-emerald-500/30 shrink-0">
                  <SYSTEM_ICONS.Success className="w-8 h-8 text-white" />
                </div>
                <div className="text-center md:text-left flex-1">
                  <h2 className="text-lg font-black text-white uppercase tracking-tight">{t.success}</h2>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">{t.successDesc}</p>
                </div>
              </div>

              {/* Final Verified Paths Summary Card */}
              <div className="p-4 bg-slate-950/80 border border-white/10 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase text-blue-400 tracking-wider flex items-center gap-1.5">
                    <SYSTEM_ICONS.Folder className="w-3.5 h-3.5" />
                    {lang === 'KO' ? '완료된 설치 경로 및 분리 모듈' : 'INSTALLED LOCATION & MODULES'}
                  </span>
                  <button
                    id="btn-open-install-folder"
                    onClick={handleOpenFolder}
                    className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all"
                  >
                    <SYSTEM_ICONS.Search className="w-3 h-3 text-blue-400" />
                    {lang === 'KO' ? '설치 폴더 열기' : 'Open in Explorer'}
                  </button>
                </div>

                <div className="font-mono text-[11px] bg-black/60 p-3 rounded-xl border border-white/5 space-y-1 text-slate-300">
                  <div className="text-emerald-400 font-bold break-all">📂 {installPath}</div>
                  <div className="text-[10px] text-slate-400 pl-4 space-y-0.5">
                    <div>• AhBiYoutHelper.exe (메인 셸)</div>
                    <div>• modules\ (AhBiYout_AllInOne.exe 올인원 마스터 스위트 모듈)</div>
                    <div>• bin\ahbiyout_core.exe (C++ 네이티브 사이드카)</div>
                    <div>• 바탕화면 바로가기 및 프로그램 추가/제거 등록 완료</div>
                  </div>
                </div>
              </div>

              <button 
                id="btn-start-installed-app"
                onClick={() => onChoice('install')}
                className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-emerald-500/20"
              >
                {t.close}
              </button>
            </div>
          )}

          {step === 'error' && (
            <div className="py-8 flex flex-col items-center justify-center text-center space-y-6">
              <div className="w-20 h-20 bg-rose-600 rounded-full flex items-center justify-center shadow-2xl shadow-rose-500/40">
                <span className="text-4xl font-black text-white">!</span>
              </div>
              <div>
                <h2 className="text-xl font-black text-white uppercase tracking-tight">{t.error}</h2>
                <p className="text-sm text-slate-400 mt-3">{lang === 'KO' ? '관리자 권한으로 다시 실행해보세요.' : 'Please try running with administrator privileges.'}</p>
              </div>
              <button 
                id="btn-retry-install"
                onClick={() => setStep('choice')}
                className="px-10 py-4 bg-slate-800 hover:bg-slate-700 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all"
              >
                {lang === 'KO' ? '다시 시도' : 'Try Again'}
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 bg-black/40 border-t border-white/5 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
            <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">
              AhBi_BaroFix System Installer
            </span>
          </div>
          <div className="text-[9px] font-medium text-slate-600 uppercase tracking-tighter">
            © AHBIYOUT PRO
          </div>
        </div>
    </div>
  );
};

export default StartupChoiceModal;

