import React from 'react';
import { SYSTEM_ICONS, THEMES } from '@/constants';
import { HELP_DATA, HELP_DATA_EN } from '@/constants/helpData';
import ActionCard from '@/components/ActionCard';
import SymptomWizardPanel from '@/components/SymptomWizardPanel';
import AutoDiagnosticsPanel from '@/components/AutoDiagnosticsPanel';
import { RunSystemAction } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { safeStorage } from '@/utils/safeStorage';
import { useKnowledgeStore } from '@/store/useKnowledgeStore';
import { useModalStore } from '@/store/useModalStore';
import { searchWizardIssues } from '@/services/wizardKnowledgeService';
import { FIX_COMMAND_CATALOG, getContextualFixCommandSpec } from '@/services/fixCommandCatalog';
import { getRuntimeScanContext, type FullScanReport } from '@/services/windowsAutoScanner';
import { Columns2, Columns3, Star, History, Globe, HelpCircle, Contrast, ScanSearch, Compass, Wrench, BookOpen, RefreshCw, Play, RotateCcw, CheckCircle2, Loader2, X, ClipboardCheck, Server } from 'lucide-react';
import DeliveryReportTab from '@/tabs/DeliveryReportTab';
import ServerInboxTab from '@/tabs/ServerInboxTab';
import { systemApi } from '@/services/systemApi';
import {
  RebootResumeSource,
  clearDiskResumeSession,
  createRebootResumeSession,
  doesFixRequireReboot,
  getFixDisplayTitles,
  persistResumeSessionToDisk
} from '@/services/rebootResumeService';
import {
  REMEDIATION_BASELINE_RESET_EVENT,
  type RemediationBaselineResetDetail,
  getAffectedDomainsForFix,
  recordFixAppliedBaselineAndPersist
} from '@/services/remediationBaselineService';
import {
  clearFixExecutionFailure,
  recordFixExecutionFailure,
  resolveFixExecutionResult
} from '@/services/fixFailureDiagnosisService';

type ExtraFeatureTab = 'auto_scan' | 'wizard' | 'catalog' | 'favorites' | 'delivery' | 'server_inbox';
type CatalogSourceFilter = 'all' | 'builtin' | 'wizard';

export interface ExecuteFixOptions {
  skipAutoRebootPrompt?: boolean;
  sourceOverride?: RebootResumeSource;
}

interface MiscTabProps {
  lang: 'KO' | 'EN';
  runSystemAction: RunSystemAction;
  createRestorePoint?: (silent?: boolean) => Promise<boolean>;
  onRebootRequired?: () => void;
  isExecuting?: boolean;
  isHelpMode?: boolean;
  onShowHelp?: (key: string, overrideTitle?: string, overrideDesc?: string) => void;
}

const AccordionSection: React.FC<{
  sectionId: string;
  title: string;
  count?: number;
  icon?: React.ReactNode;
  indicatorClass?: string;
  textClass: string;
  children: React.ReactNode;
  isExpanded: boolean;
  onToggle: () => void;
  columnLayout?: 2 | 3;
}> = ({ sectionId, title, count, icon, indicatorClass, textClass, children, isExpanded, onToggle, columnLayout = 2 }) => {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1 mb-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={sectionId}
          className="flex items-center gap-2.5 min-h-[40px] px-2 py-1 rounded-lg hover:bg-white/5 transition-colors group text-left cursor-pointer"
        >
          {indicatorClass && <div className={`w-1.5 h-4 rounded-full ${indicatorClass}`} />}
          {icon && icon}
          <h3 className={`text-sm font-bold tracking-tight ${textClass}`}>{title}</h3>
          {count !== undefined && (
            <span className="text-xs font-mono tabular-nums text-slate-400">
              · {count}
            </span>
          )}
          <div className="p-1 rounded-lg bg-white/5 group-hover:bg-white/10 transition-colors ml-1">
            <SYSTEM_ICONS.ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`} />
          </div>
        </button>
      </div>
      {isExpanded && (
        <div
          id={sectionId}
          role="region"
          aria-label={title}
          className={`grid grid-cols-1 ${columnLayout === 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'} gap-3.5`}
        >
          {children}
        </div>
      )}
    </div>
  );
};

const ExtraTab: React.FC<MiscTabProps> = ({ 
  lang, 
  runSystemAction: rawRunSystemAction,
  createRestorePoint,
  onRebootRequired,
  isExecuting, 
  isHelpMode, 
  onShowHelp 
}) => {
  const {
    themeId,
    setLang,
    highContrast,
    setHighContrast,
    setIsHelpMode,
    favoriteFixIds,
    toggleFavoriteFix,
    recentFixIds,
    fixStatusMap,
    setFixStatus,
    setStatusBanner,
    targetDrive,
    activeResumeSession,
    setActiveResumeSession,
    setPendingRebootNotice,
    postRebootContinueRequest,
    setPostRebootContinueRequest,
    postRebootCollection,
    patchPostRebootCollection,
    setPostRebootCollection,
    uiMode
  } = useAppStore();
  const isExpertMode = uiMode === 'expert';
  const {
    issues: wizardIssues,
    status: knowledgeStatus,
    sourceMode: knowledgeSourceMode,
    lastSyncedAt: knowledgeLastSyncedAt,
    pendingDeferredSync,
    deferredReason,
    nextRetryAt,
    lastSyncDelta,
    initializeKnowledge,
    syncKnowledge
  } = useKnowledgeStore();
  const openModal = useModalStore((s) => s.openModal);
  const isLight = Boolean(THEMES[themeId]?.isLight);

  React.useEffect(() => {
    void initializeKnowledge();
  }, [initializeKnowledge]);

  const pendingActionPromiseRef = React.useRef<Promise<any> | null>(null);
  const actionLockRef = React.useRef<boolean>(false);
  const runSystemAction = React.useCallback<RunSystemAction>(
    (action, payload, description, silence, isHighRisk) => {
      const p = rawRunSystemAction(action, payload, description, silence, isHighRisk);
      pendingActionPromiseRef.current = p;
      return p;
    },
    [rawRunSystemAction]
  );

  const [activeActionKey, setActiveActionKey] = React.useState<string | null>(null);
  const [latestScanReport, setLatestScanReport] = React.useState<FullScanReport | null>(null);
  const [isInstalledEdition, setIsInstalledEdition] = React.useState(false);
  React.useEffect(() => {
    let active = true;
    void systemApi.getAppEdition().then((ed) => {
      if (active) setIsInstalledEdition(Boolean(ed?.isInstalledEdition));
    });
    return () => {
      active = false;
    };
  }, []);

  const [featureTab, setFeatureTab] = React.useState<ExtraFeatureTab>(() => {
    const saved = safeStorage.getItem('ahbiyout_extra_feature_tab');
    if (
      saved === 'auto_scan' ||
      saved === 'wizard' ||
      saved === 'catalog' ||
      saved === 'favorites' ||
      saved === 'delivery' ||
      saved === 'server_inbox'
    ) {
      return saved;
    }
    return 'auto_scan';
  });
  const handleSelectFeatureTab = React.useCallback((tab: ExtraFeatureTab) => {
    setFeatureTab(tab);
    safeStorage.setItem('ahbiyout_extra_feature_tab', tab);
  }, []);

  React.useEffect(() => {
    if (!postRebootContinueRequest) return;
    handleSelectFeatureTab(
      postRebootContinueRequest.shouldVerifyRescan
        ? 'auto_scan'
        : postRebootContinueRequest.featureTab || 'auto_scan'
    );
    if (
      postRebootContinueRequest.source !== 'auto_scan' &&
      !postRebootContinueRequest.shouldVerifyRescan &&
      postRebootContinueRequest.remainingIssues.length === 0
    ) {
      const completed = {
        ...postRebootContinueRequest,
        status: 'completed' as const,
        completedAt: new Date().toISOString()
      };
      setActiveResumeSession(completed);
      setPostRebootContinueRequest(null);
      patchPostRebootCollection({
        stage: 'completed',
        scanPercent: 100,
        afterCount: 0,
        afterScore: completed.beforeScore,
        resolvedCount: completed.appliedBeforeRebootCount
      });
      void persistResumeSessionToDisk(completed);
      setStatusBanner({
        id: `resume-done-${Date.now()}`,
        title: lang === 'KO' ? '재부팅 후 작업 복귀 완료' : 'Post-Reboot Resume Completed',
        message: lang === 'KO'
          ? '재부팅 전에 적용한 수정 사항이 시스템에 반영되었습니다.'
          : 'Pre-reboot fixes have now been finalized after Windows restart.',
        type: 'success',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
    }
  }, [
    postRebootContinueRequest,
    handleSelectFeatureTab,
    setActiveResumeSession,
    setPostRebootContinueRequest,
    patchPostRebootCollection,
    setStatusBanner,
    lang
  ]);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('ALL');
  const [catalogSourceFilter, setCatalogSourceFilter] = React.useState<CatalogSourceFilter>('all');
  const [wizardCategoryFilter, setWizardCategoryFilter] = React.useState<string>('ALL');
  const [showAllWizardResults, setShowAllWizardResults] = React.useState<boolean>(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [cardColumns, setCardColumns] = React.useState<2 | 3>(() => {
    const saved = safeStorage.getItem('ahbiyout_misc_card_columns');
    return saved === '3' ? 3 : 2;
  });
  const [expandedCategories, setExpandedCategories] = React.useState<Record<string, boolean>>({
    REPAIR: true,
    NETWORK: true,
    POWER: true,
    CLEAN: false,
    SYSTEM: false,
    THEMES: false,
    UPDATES: false,
    SHARING: false,
    ACCOUNTS: false,
    DISK: false
  });

  // '/' shortcut switches to catalog tab and focuses search bar (disabled during active task lock)
  React.useEffect(() => {
    const handleKeyShortcut = (e: KeyboardEvent) => {
      if (useAppStore.getState().activeTaskLock || actionLockRef.current) return;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')) {
        e.preventDefault();
        handleSelectFeatureTab('catalog');
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', handleKeyShortcut);
    return () => window.removeEventListener('keydown', handleKeyShortcut);
  }, [handleSelectFeatureTab]);

  const handleFixPrintSpooler = () => {
    const cmd = `
      Stop-Service -Name Spooler -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\System32\\spool\\PRINTERS\\*.*" -Force -Recurse -ErrorAction SilentlyContinue
      Start-Service -Name Spooler -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-print-spooler', { cmd }, lang === 'KO' ? '프린터 스풀러 초기화 중...' : 'Resetting Print Spooler...');
  };

  const handleFixWindowsUpdate = () => {
    const cmd = `
      Stop-Service -Name wuauserv -Force -ErrorAction SilentlyContinue
      Stop-Service -Name cryptSvc -Force -ErrorAction SilentlyContinue
      Stop-Service -Name bits -Force -ErrorAction SilentlyContinue
      Stop-Service -Name msiserver -Force -ErrorAction SilentlyContinue
      Rename-Item -Path "$env:windir\\SoftwareDistribution" -NewName "SoftwareDistribution.old" -ErrorAction SilentlyContinue
      Rename-Item -Path "$env:windir\\System32\\catroot2" -NewName "catroot2.old" -ErrorAction SilentlyContinue
      Start-Service -Name wuauserv -ErrorAction SilentlyContinue
      Start-Service -Name cryptSvc -ErrorAction SilentlyContinue
      Start-Service -Name bits -ErrorAction SilentlyContinue
      Start-Service -Name msiserver -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-windows-update', { cmd }, lang === 'KO' ? '업데이트 폴더 초기화 중...' : 'Resetting Windows Update...');
  };

  const handleFixIconCache = () => {
    const cmd = `
      ie4uinit.exe -show
      taskkill /IM explorer.exe /F
      Remove-Item -Path "$env:localappdata\\IconCache.db" -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:localappdata\\Microsoft\\Windows\\Explorer\\iconcache*" -Force -ErrorAction SilentlyContinue
      Start-Process explorer.exe
    `.trim();
    runSystemAction('fix-icon-cache', { cmd }, lang === 'KO' ? '아이콘 캐시 초기화 중...' : 'Resetting Icon Cache...');
  };

  const handleFixNetworkIcon = () => {
    const cmd = `
      Restart-Service -Name NlaSvc -Force -ErrorAction SilentlyContinue
      Restart-Service -Name netprofm -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-network-icon', { cmd }, lang === 'KO' ? '네트워크 아이콘 복구 중...' : 'Fixing Network Icon...');
  };

  const handleResetStore = () => {
    const cmd = `wsreset.exe`.trim();
    runSystemAction('reset-store', { cmd }, lang === 'KO' ? '스토어 초기화 중...' : 'Resetting Windows Store...');
  };

  const handleFlushDNS = () => {
    const cmd = `
      ipconfig /flushdns
      ipconfig /registerdns
      ipconfig /release
      ipconfig /renew
    `.trim();
    runSystemAction('flush-dns', { cmd }, lang === 'KO' ? 'DNS 캐시 초기화 중...' : 'Flushing DNS Cache...');
  };

  const handleRestartAudio = () => {
    const cmd = `
      Restart-Service -Name Audiosrv -Force -ErrorAction SilentlyContinue
      Restart-Service -Name AudioEndpointBuilder -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('restart-audio', { cmd }, lang === 'KO' ? '오디오 서비스 재시작 중...' : 'Restarting Audio Services...');
  };

  const handleFixStartMenu = () => {
    const cmd = `
      Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
      Stop-Process -Name StartMenuExperienceHost -Force -ErrorAction SilentlyContinue
      Stop-Process -Name SearchHost -Force -ErrorAction SilentlyContinue
      Start-Process explorer.exe
    `.trim();
    runSystemAction('fix-start-menu', { cmd }, lang === 'KO' ? '시작 메뉴/작업표시줄 복구 중...' : 'Fixing Start Menu/Taskbar...');
  };

  const handleClearTemp = () => {
    const cmd = `
      Remove-Item -Path "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:WINDIR\\Temp\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:WINDIR\\Prefetch\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-temp', { cmd }, lang === 'KO' ? '임시 파일 정리 중...' : 'Clearing Temp Files...');
  };

  const handleRestartBluetooth = () => {
    const cmd = `
      Restart-Service -Name bthserv -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('restart-bluetooth', { cmd }, lang === 'KO' ? '블루투스 서비스 재시작 중...' : 'Restarting Bluetooth Service...');
  };

  const handleResetNetwork = () => {
    const cmd = `
      netsh winsock reset
      netsh int ip reset
    `.trim();
    runSystemAction('reset-network', { cmd }, lang === 'KO' ? 'TCP/IP 및 Winsock 초기화 중...' : 'Resetting TCP/IP & Winsock...');
  };

  const handleClearThumbnails = () => {
    const cmd = `
      Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:localappdata\\Microsoft\\Windows\\Explorer\\thumbcache_*.db" -Force -ErrorAction SilentlyContinue
      Start-Process explorer.exe
    `.trim();
    runSystemAction('clear-thumbnails', { cmd }, lang === 'KO' ? '미리보기 썸네일 캐시 초기화 중...' : 'Clearing Thumbnail Cache...');
  };

  const handleFixTimeSync = () => {
    const cmd = `
      Stop-Service w32time -ErrorAction SilentlyContinue
      w32tm /unregister
      w32tm /register
      Start-Service w32time -ErrorAction SilentlyContinue
      w32tm /resync
    `.trim();
    runSystemAction('fix-time-sync', { cmd }, lang === 'KO' ? '시간 동기화 복구 중...' : 'Fixing Time Sync...');
  };

  const handleResetClipboard = () => {
    const cmd = `
      Restart-Service -Name cbdhsvc* -Force -ErrorAction SilentlyContinue
      echo off | clip
    `.trim();
    runSystemAction('reset-clipboard', { cmd }, lang === 'KO' ? '클립보드 초기화 중...' : 'Resetting Clipboard...');
  };

  const handleFixIME = () => {
    const cmd = `
      Stop-Process -Name ctfmon -Force -ErrorAction SilentlyContinue
      Start-Process "$env:windir\\System32\\ctfmon.exe"
    `.trim();
    runSystemAction('fix-ime', { cmd }, lang === 'KO' ? '한영 전환 복구 중...' : 'Fixing IME...');
  };

  const handleFixSearch = () => {
    const cmd = `
      Stop-Process -Name SearchHost -Force -ErrorAction SilentlyContinue
      Stop-Process -Name SearchUI -Force -ErrorAction SilentlyContinue
      Restart-Service -Name WSearch -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-search', { cmd }, lang === 'KO' ? '윈도우 검색 복구 중...' : 'Fixing Windows Search...');
  };

  const handleFixDefender = () => {
    const cmd = `
      Get-AppxPackage Microsoft.SecHealthUI -AllUsers | Reset-AppxPackage -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-defender', { cmd }, lang === 'KO' ? '윈도우 보안 앱 초기화 중...' : 'Resetting Windows Security...');
  };

  const handleFixDisplayCache = () => {
    const cmd = `
      Remove-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers\\Configuration" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers\\Connectivity" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers\\ScaleFactors" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-display-cache', { cmd }, lang === 'KO' ? '디스플레이 캐시 초기화 중...' : 'Clearing Display Cache...');
  };

  const handleFixInstaller = () => {
    const cmd = `
      Stop-Service -Name msiserver -Force -ErrorAction SilentlyContinue
      msiexec /unregister
      msiexec /regserver
      Start-Service -Name msiserver -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-installer', { cmd }, lang === 'KO' ? 'Windows Installer 복구 중...' : 'Fixing Windows Installer...');
  };

  const handleFixNightLight = () => {
    const cmd = `
      Remove-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CloudStore\\Store\\DefaultAccount\\Current\\default$windows.data.bluelightreduction.bluelightreductionstate' -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CloudStore\\Store\\DefaultAccount\\Current\\default$windows.data.bluelightreduction.settings' -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-night-light', { cmd }, lang === 'KO' ? '야간 모드 복구 중...' : 'Fixing Night Light...');
  };

  const handleFixNotifications = () => {
    const cmd = `
      Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:localappdata\\Microsoft\\Windows\\Notifications\\wpndatabase.db" -Force -ErrorAction SilentlyContinue
      Start-Process explorer.exe
    `.trim();
    runSystemAction('fix-notifications', { cmd }, lang === 'KO' ? '알림 센터 초기화 중...' : 'Resetting Notifications...');
  };

  const handleFixCamera = () => {
    const cmd = `
      Restart-Service -Name FrameServer -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-camera', { cmd }, lang === 'KO' ? '카메라 서비스 재시작 중...' : 'Restarting Camera Service...');
  };

  const handleFixSysMain = () => {
    const cmd = `
      Restart-Service -Name SysMain -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-sysmain', { cmd }, lang === 'KO' ? 'SysMain 서비스 재시작 중...' : 'Restarting SysMain...');
  };

  const handleFixFontCache = () => {
    const cmd = `
      Stop-Service -Name FontCache -Force -ErrorAction SilentlyContinue
      Stop-Service -Name FontCache3.0.0.0 -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\ServiceProfiles\\LocalService\\AppData\\Local\\FontCache\\*.*" -Force -Recurse -ErrorAction SilentlyContinue
      Start-Service -Name FontCache -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-font-cache', { cmd }, lang === 'KO' ? '폰트 캐시 초기화 중...' : 'Clearing Font Cache...');
  };

  const handleFixBiometrics = () => {
    const cmd = `
      Stop-Service -Name WbioSrvc -Force -ErrorAction SilentlyContinue
      Start-Service -Name WbioSrvc -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-biometrics', { cmd }, lang === 'KO' ? '생체 인식 서비스 재시작 중...' : 'Restarting Biometric Service...');
  };

  const handleFixTaskManager = () => {
    const cmd = `
      Remove-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "DisableTaskMgr" -ErrorAction SilentlyContinue
      Remove-ItemProperty -Path "HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "DisableTaskMgr" -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-task-manager', { cmd }, lang === 'KO' ? '작업 관리자 잠금 해제 중...' : 'Unlocking Task Manager...');
  };

  const handleFixDeliveryOpt = () => {
    const cmd = `
      Stop-Service -Name DoSvc -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\SoftwareDistribution\\DeliveryOptimization\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Start-Service -Name DoSvc -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-delivery-opt', { cmd }, lang === 'KO' ? '전송 최적화 캐시 초기화 중...' : 'Clearing Delivery Optimization Cache...');
  };

  const handleFixQuickAccess = () => {
    const cmd = `
      Remove-Item -Path "$env:APPDATA\\Microsoft\\Windows\\Recent\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:APPDATA\\Microsoft\\Windows\\Recent\\AutomaticDestinations\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:APPDATA\\Microsoft\\Windows\\Recent\\CustomDestinations\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
      Start-Process explorer.exe
    `.trim();
    runSystemAction('fix-quick-access', { cmd }, lang === 'KO' ? '바로 가기/최근 항목 초기화 중...' : 'Clearing Quick Access Cache...');
  };

  const handleFixActivation = () => {
    const cmd = `
      Stop-Service -Name sppsvc -Force -ErrorAction SilentlyContinue
      Start-Service -Name sppsvc -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-activation', { cmd }, lang === 'KO' ? '정품 인증 서비스 재시작 중...' : 'Restarting Software Protection Service...');
  };

  const handleFixGameBar = () => {
    const cmd = `
      Get-AppxPackage Microsoft.XboxGamingOverlay -AllUsers | Reset-AppxPackage -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-game-bar', { cmd }, lang === 'KO' ? 'Xbox Game Bar 초기화 중...' : 'Resetting Xbox Game Bar...');
  };

  const handleFixHyperV = () => {
    const cmd = `
      Restart-Service -Name vmcompute -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-hyper-v', { cmd }, lang === 'KO' ? '가상화 서비스 재시작 중...' : 'Restarting Hyper-V Service...');
  };

  const handleFixLocation = () => {
    const cmd = `
      Restart-Service -Name lfsvc -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-location', { cmd }, lang === 'KO' ? '위치 서비스 재시작 중...' : 'Restarting Location Service...');
  };

  const handleFixTouchpad = () => {
    const cmd = `
      Restart-Service -Name TabletInputService -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-touchpad', { cmd }, lang === 'KO' ? '터치/펜 서비스 재시작 중...' : 'Restarting Touch/Pen Service...');
  };

  const handleFixFirewall = () => {
    const cmd = `
      netsh advfirewall reset
    `.trim();
    runSystemAction('fix-firewall', { cmd }, lang === 'KO' ? '방화벽 설정 초기화 중...' : 'Resetting Windows Firewall...');
  };

  const handleClearEventLogs = () => {
    const cmd = `
      wevtutil el | ForEach-Object { wevtutil cl "$_" 2>$null | Out-Null }
    `.trim();
    runSystemAction('clear-event-logs', { cmd }, lang === 'KO' ? '이벤트 로그 초기화 중...' : 'Clearing Event Logs...');
  };

  const handleResetPowerPlans = () => {
    const cmd = `
      powercfg -restoredefaultschemes
    `.trim();
    runSystemAction('reset-power-plans', { cmd }, lang === 'KO' ? '전원 관리 옵션 초기화 중...' : 'Resetting Power Plans...');
  };

  const handleFixSpotlight = () => {
    const cmd = `
      if ($env:localappdata) {
        Remove-Item -Path "$env:localappdata\\Packages\\Microsoft.Windows.ContentDeliveryManager_cw5n1h2txyewy\\LocalState\\Assets\\*" -Force -ErrorAction SilentlyContinue
        Remove-Item -Path "$env:localappdata\\Packages\\Microsoft.Windows.ContentDeliveryManager_cw5n1h2txyewy\\Settings\\*" -Force -ErrorAction SilentlyContinue
      }
      $cdmManifest = "$env:windir\\SystemApps\\Microsoft.Windows.ContentDeliveryManager_cw5n1h2txyewy\\AppxManifest.xml"
      if (Test-Path $cdmManifest) {
        Add-AppxPackage -Register $cdmManifest -DisableDevelopmentMode -ErrorAction SilentlyContinue
      }
    `.trim();
    runSystemAction('fix-spotlight', { cmd }, lang === 'KO' ? '잠금화면 배경 복구 중...' : 'Fixing Windows Spotlight...');
  };

  const handleResetWMI = () => {
    const cmd = `
      Stop-Service -Name winmgmt -Force -ErrorAction SilentlyContinue
      winmgmt /resetrepository
      Start-Service -Name winmgmt -ErrorAction SilentlyContinue
    `.trim();
    return runSystemAction('reset-wmi', { cmd }, lang === 'KO' ? 'WMI 저장소 초기화 중...' : 'Resetting WMI Repository...');
  };

  const handleClearARP = () => {
    const cmd = `
      arp -d *
    `.trim();
    runSystemAction('clear-arp', { cmd }, lang === 'KO' ? 'ARP 캐시 초기화 중...' : 'Clearing ARP Cache...');
  };

  const handleResetGPO = () => {
    const cmd = `
      Remove-Item -Path "$env:windir\\System32\\GroupPolicyUsers" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\System32\\GroupPolicy" -Recurse -Force -ErrorAction SilentlyContinue
      gpupdate /force
    `.trim();
    runSystemAction('reset-gpo', { cmd }, lang === 'KO' ? '그룹 정책 초기화 중...' : 'Resetting Group Policy...');
  };

  const handleClearWER = () => {
    const cmd = `
      Remove-Item -Path "$env:ProgramData\\Microsoft\\Windows\\WER\\ReportArchive\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:ProgramData\\Microsoft\\Windows\\WER\\ReportQueue\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-wer', { cmd }, lang === 'KO' ? '오류 보고 파일 정리 중...' : 'Clearing WER Archive...');
  };

  const handleRestartDWM = () => {
    const cmd = `
      Stop-Process -Name dwm -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('restart-dwm', { cmd }, lang === 'KO' ? '데스크톱 창 관리자 재시작 중...' : 'Restarting DWM...');
  };

  const handleResetHosts = () => {
    const cmd = `
      $etcDir = "$env:windir\\System32\\drivers\\etc"
      if (-not (Test-Path $etcDir)) { New-Item -ItemType Directory -Path $etcDir -Force | Out-Null }
      $hostsPath = Join-Path $etcDir "hosts"
      $defaultHosts = "# Copyright (c) 1993-2009 Microsoft Corp.\`r\`n#\`r\`n# This is a sample HOSTS file used by Microsoft TCP/IP for Windows.\`r\`n#\`r\`n127.0.0.1 localhost\`r\`n::1 localhost\`r\`n"
      [System.IO.File]::WriteAllText($hostsPath, $defaultHosts, [System.Text.Encoding]::ASCII)
    `.trim();
    runSystemAction('reset-hosts', { cmd }, lang === 'KO' ? 'Hosts 파일 초기화 중...' : 'Resetting Hosts File...');
  };

  const handleFixShellExp = () => {
    const cmd = `
      Stop-Process -Name ShellExperienceHost -Force -ErrorAction SilentlyContinue
      Stop-Process -Name StartMenuExperienceHost -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-shell-exp', { cmd }, lang === 'KO' ? '팝업 UI 프로세스 재시작 중...' : 'Restarting Shell Experience Host...');
  };

  const handleReRegisterApps = () => {
    const cmd = `
      Get-AppXPackage -AllUsers | Where-Object { $_.InstallLocation -and (Test-Path "$($_.InstallLocation)\\AppXManifest.xml") } | ForEach-Object { Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml" -ErrorAction SilentlyContinue }
    `.trim();
    runSystemAction('re-register-apps', { cmd }, lang === 'KO' ? '기본 앱 재등록 중...' : 'Re-registering Apps...');
  };

  const handleClearDefenderHistory = () => {
    const cmd = `
      Remove-Item -Path "$env:ProgramData\\Microsoft\\Windows Defender\\Scans\\History\\Service\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-defender-history', { cmd }, lang === 'KO' ? '디펜더 기록 삭제 중...' : 'Clearing Defender History...');
  };

  const handleResetFolderViews = () => {
    const cmd = `
      Remove-Item -Path "HKCU:\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\BagMRU" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "HKCU:\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\Bags" -Recurse -Force -ErrorAction SilentlyContinue
      Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
      Start-Process explorer.exe
    `.trim();
    runSystemAction('reset-folder-views', { cmd }, lang === 'KO' ? '폴더 보기 설정 초기화 중...' : 'Resetting Folder Views...');
  };

  const handleFixRecycleBin = () => {
    const cmd = `
      Remove-Item -Path "$env:SystemDrive\\\`$Recycle.bin" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-recycle-bin', { cmd }, lang === 'KO' ? '휴지통 복구 중...' : 'Fixing Recycle Bin...');
  };

  const handleFixAutoTuning = () => {
    const cmd = `
      netsh int tcp set global autotuninglevel=normal
    `.trim();
    runSystemAction('fix-auto-tuning', { cmd }, lang === 'KO' ? 'TCP 자동 튜닝 복구 중...' : 'Fixing TCP Auto-Tuning...');
  };

  const handleClearBitsQueue = () => {
    const cmd = `
      bitsadmin /reset /allusers
    `.trim();
    runSystemAction('clear-bits-queue', { cmd }, lang === 'KO' ? 'BITS 대기열 초기화 중...' : 'Clearing BITS Queue...');
  };

  const handleResetNgc = () => {
    const cmd = `
      $ngc = "$env:windir\\ServiceProfiles\\LocalService\\AppData\\Local\\Microsoft\\Ngc"
      if (Test-Path $ngc) {
        takeown /f $ngc /r /d y 2>$null | Out-Null
        icacls $ngc /grant "*S-1-5-32-544:F" /t /q 2>$null | Out-Null
        Remove-Item -Path "$ngc\\*" -Recurse -Force -ErrorAction SilentlyContinue
      }
    `.trim();
    runSystemAction('reset-ngc', { cmd }, lang === 'KO' ? 'PIN 데이터 초기화 중...' : 'Resetting PIN Data...');
  };

  const handleRestartVSS = () => {
    const cmd = `
      Stop-Service -Name vss -Force -ErrorAction SilentlyContinue
      Start-Service -Name vss -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('restart-vss', { cmd }, lang === 'KO' ? 'VSS 서비스 재시작 중...' : 'Restarting VSS...');
  };

  const handleClearRDPHistory = () => {
    const cmd = `
      Remove-Item -Path "HKCU:\\Software\\Microsoft\\Terminal Server Client\\Default" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "HKCU:\\Software\\Microsoft\\Terminal Server Client\\Servers" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:USERPROFILE\\Documents\\Default.rdp" -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-rdp-history', { cmd }, lang === 'KO' ? 'RDP 기록 삭제 중...' : 'Clearing RDP History...');
  };

  const handleSetNetworkPrivate = () => {
    const cmd = `
      Get-NetConnectionProfile | Set-NetConnectionProfile -NetworkCategory Private
    `.trim();
    runSystemAction('set-network-private', { cmd }, lang === 'KO' ? '네트워크 프로필 변경 중...' : 'Setting Network to Private...');
  };

  const handleFixWUPolicies = () => {
    const cmd = `
      Remove-Item -Path "HKLM:\\Software\\Policies\\Microsoft\\Windows\\WindowsUpdate" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\WindowsUpdate" -Recurse -Force -ErrorAction SilentlyContinue
      Restart-Service -Name wuauserv -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-wu-policies', { cmd }, lang === 'KO' ? '업데이트 정책 초기화 중...' : 'Resetting Update Policies...');
  };

  const handleFixAudioMixer = () => {
    const cmd = `
      Remove-Item -Path "HKCU:\\Software\\Microsoft\\Internet Explorer\\LowRegistry\\Audio\\PolicyConfig\\PropertyStore" -Recurse -Force -ErrorAction SilentlyContinue
      Restart-Service -Name Audiosrv -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-audio-mixer', { cmd }, lang === 'KO' ? '볼륨 믹서 초기화 중...' : 'Resetting Audio Mixer...');
  };

  const handleFixTrayIcons = () => {
    const cmd = `
      Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
      Remove-ItemProperty -Path "HKCU:\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\TrayNotify" -Name "IconStreams" -ErrorAction SilentlyContinue
      Remove-ItemProperty -Path "HKCU:\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\TrayNotify" -Name "PastIconsStream" -ErrorAction SilentlyContinue
      Start-Process explorer.exe
    `.trim();
    runSystemAction('fix-tray-icons', { cmd }, lang === 'KO' ? '트레이 아이콘 초기화 중...' : 'Resetting Tray Icons...');
  };

  const handleClearActivityHistory = () => {
    const cmd = `
      Remove-Item -Path "$env:localappdata\\ConnectedDevicesPlatform\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-activity-history', { cmd }, lang === 'KO' ? '활동 기록 삭제 중...' : 'Clearing Activity History...');
  };

  const handleClearRDPCache = () => {
    const cmd = `
      Remove-Item -Path "$env:localappdata\\Microsoft\\Terminal Server Client\\Cache\\*" -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-rdp-cache', { cmd }, lang === 'KO' ? 'RDP 캐시 삭제 중...' : 'Clearing RDP Cache...');
  };

  const handleRestartNetAdapters = () => {
    const cmd = `
      Get-NetAdapter | Restart-NetAdapter -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('restart-net-adapters', { cmd }, lang === 'KO' ? '네트워크 어댑터 재시작 중...' : 'Restarting Network Adapters...');
  };

  const handleClearRunHistory = () => {
    const cmd = `
      Remove-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-run-history', { cmd }, lang === 'KO' ? '실행 기록 삭제 중...' : 'Clearing Run History...');
  };

  const handleClearExplorerSearch = () => {
    const cmd = `
      Remove-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\WordWheelQuery" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-explorer-search', { cmd }, lang === 'KO' ? '탐색기 검색 기록 삭제 중...' : 'Clearing Explorer Search...');
  };

  const handleResetPerfCounters = () => {
    const cmd = `
      lodctr /r
    `.trim();
    runSystemAction('reset-perf-counters', { cmd }, lang === 'KO' ? '성능 카운터 초기화 중...' : 'Resetting Performance Counters...');
  };

  const handleResetWinHTTPProxy = () => {
    const cmd = `
      netsh winhttp reset proxy
    `.trim();
    runSystemAction('reset-winhttp-proxy', { cmd }, lang === 'KO' ? 'WinHTTP 프록시 초기화 중...' : 'Resetting WinHTTP Proxy...');
  };

  const handleClearWUCache = () => {
    const cmd = `
      Stop-Service -Name wuauserv -Force -ErrorAction SilentlyContinue
      Stop-Service -Name bits -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Start-Service -Name wuauserv -ErrorAction SilentlyContinue
      Start-Service -Name bits -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-wu-cache', { cmd }, lang === 'KO' ? '윈도우 업데이트 캐시 삭제 중...' : 'Clearing Windows Update Cache...');
  };

  const handleResetNetworkProfiles = () => {
    const cmd = `
      Remove-Item -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\NetworkList\\Profiles\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Restart-Service -Name nlasvc -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('reset-network-profiles', { cmd }, lang === 'KO' ? '네트워크 프로필 초기화 중...' : 'Resetting Network Profiles...');
  };

  const handleKillMsiExec = () => {
    const cmd = `
      Stop-Process -Name msiexec -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('kill-msiexec', { cmd }, lang === 'KO' ? '설치 프로세스 강제 종료 중...' : 'Killing Installer Processes...');
  };

  const handleResetDefenderSigs = () => {
    const cmd = `
      & "$env:ProgramFiles\\Windows Defender\\MpCmdRun.exe" -RemoveDefinitions -All
      & "$env:ProgramFiles\\Windows Defender\\MpCmdRun.exe" -SignatureUpdate
    `.trim();
    runSystemAction('reset-defender-sigs', { cmd }, lang === 'KO' ? '디펜더 엔진/시그니처 초기화 중...' : 'Resetting Defender Signatures...');
  };

  const handleRestartVaultSvc = () => {
    const cmd = `
      Restart-Service -Name VaultSvc -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('restart-vaultsvc', { cmd }, lang === 'KO' ? '자격 증명 관리자 재시작 중...' : 'Restarting Credential Manager...');
  };

  const handleRestartAudioEndpoint = () => {
    const cmd = `
      Restart-Service -Name AudioEndpointBuilder -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('restart-audio-endpoint', { cmd }, lang === 'KO' ? '오디오 엔드포인트 재시작 중...' : 'Restarting Audio Endpoint Builder...');
  };

  const handleClearPrefetch = () => {
    const cmd = `
      Remove-Item -Path "$env:windir\\Prefetch\\*" -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-prefetch', { cmd }, lang === 'KO' ? 'Prefetch 캐시 삭제 중...' : 'Clearing Prefetch Cache...');
  };

  const handleDeletePendingXml = () => {
    const cmd = `
      $pXml = "$env:windir\\WinSxS\\pending.xml"
      if (Test-Path $pXml) {
        takeown /f $pXml /a 2>$null | Out-Null
        icacls $pXml /grant "*S-1-5-32-544:F" /q 2>$null | Out-Null
        Remove-Item -Path $pXml -Force -ErrorAction SilentlyContinue
      }
    `.trim();
    runSystemAction('delete-pending-xml', { cmd }, lang === 'KO' ? '보류 중인 업데이트 파일 삭제 중...' : 'Deleting Pending Update XML...');
  };

  const handleClearStoreCache = () => {
    const cmd = `
      Remove-Item -Path "$env:localappdata\\Packages\\Microsoft.WindowsStore_8wekyb3d8bbwe\\LocalCache\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-store-cache', { cmd }, lang === 'KO' ? '스토어 로컬 캐시 삭제 중...' : 'Clearing Store Local Cache...');
  };

  const handleRebuildSearchIndex = () => {
    const cmd = `
      Stop-Service -Name WSearch -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:ProgramData\\Microsoft\\Search\\Data\\Applications\\Windows\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Start-Service -Name WSearch -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('rebuild-search-index', { cmd }, lang === 'KO' ? '검색 인덱스 재구축 중...' : 'Rebuilding Search Index...');
  };

  const handleFixOneDrive = () => {
    const cmd = `
      $onedrive = "$env:localappdata\\Microsoft\\OneDrive\\onedrive.exe"
      if (Test-Path $onedrive) {
        Start-Process $onedrive -ArgumentList "/reset" -Wait -NoNewWindow
        Start-Process $onedrive
      } else {
        $onedrive = "$env:ProgramFiles\\Microsoft OneDrive\\onedrive.exe"
        if (Test-Path $onedrive) {
          Start-Process $onedrive -ArgumentList "/reset" -Wait -NoNewWindow
          Start-Process $onedrive
        }
      }
    `.trim();
    runSystemAction('fix-onedrive', { cmd }, lang === 'KO' ? 'OneDrive 초기화 중...' : 'Resetting OneDrive...');
  };

  const handleClearCrashDumps = () => {
    const cmd = `
      Remove-Item -Path "$env:windir\\Minidump\\*" -Force -Recurse -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\MEMORY.DMP" -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:localappdata\\CrashDumps\\*" -Force -Recurse -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-crash-dumps', { cmd }, lang === 'KO' ? '크래시 덤프 삭제 중...' : 'Clearing Crash Dumps...');
  };

  const handleClearDirectXCache = () => {
    const cmd = `
      Remove-Item -Path "$env:localappdata\\D3DSCache\\*" -Force -Recurse -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:localappdata\\NVIDIA\\GLCache\\*" -Force -Recurse -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:localappdata\\AMD\\DxCache\\*" -Force -Recurse -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-directx-cache', { cmd }, lang === 'KO' ? 'DirectX 캐시 삭제 중...' : 'Clearing DirectX Cache...');
  };

  const handleFixAppReadiness = () => {
    const cmd = `
      Restart-Service -Name AppReadiness -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-app-readiness', { cmd }, lang === 'KO' ? 'App Readiness 재시작 중...' : 'Restarting App Readiness...');
  };

  const handleClearRecentDocs = () => {
    const cmd = `
      Remove-Item -Path "$env:appdata\\Microsoft\\Windows\\Recent\\*" -Force -Recurse -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:appdata\\Microsoft\\Windows\\Recent\\AutomaticDestinations\\*" -Force -Recurse -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:appdata\\Microsoft\\Windows\\Recent\\CustomDestinations\\*" -Force -Recurse -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-recent-docs', { cmd }, lang === 'KO' ? '최근 문서 기록 삭제 중...' : 'Clearing Recent Docs...');
  };

  const handleFixWLANAutoConfig = () => {
    const cmd = `
      Restart-Service -Name WlanSvc -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-wlan-autoconfig', { cmd }, lang === 'KO' ? 'WLAN AutoConfig 재시작 중...' : 'Restarting WLAN AutoConfig...');
  };

  const handleClearCatroot2 = () => {
    const cmd = `
      Stop-Service -Name cryptsvc -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\System32\\catroot2\\*" -Force -Recurse -ErrorAction SilentlyContinue
      Start-Service -Name cryptsvc -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-catroot2', { cmd }, lang === 'KO' ? 'Catroot2 초기화 중...' : 'Clearing Catroot2...');
  };

  const handleFixXboxLive = () => {
    const cmd = `
      Restart-Service -Name XblAuthManager -Force -ErrorAction SilentlyContinue
      Restart-Service -Name XblGameSave -Force -ErrorAction SilentlyContinue
      Restart-Service -Name XboxNetApiSvc -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-xbox-live', { cmd }, lang === 'KO' ? 'Xbox 서비스 재시작 중...' : 'Restarting Xbox Services...');
  };

  const handleClearSystemRestore = () => {
    const cmd = `
      vssadmin delete shadows /all /quiet
    `.trim();
    runSystemAction('clear-system-restore', { cmd }, lang === 'KO' ? '시스템 복원 지점 삭제 중...' : 'Deleting System Restore Points...');
  };

  const handleFixPrintQueue = () => {
    const cmd = `
      Stop-Service -Name Spooler -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\System32\\spool\\PRINTERS\\*" -Force -Recurse -ErrorAction SilentlyContinue
      Start-Service -Name Spooler -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-print-queue', { cmd }, lang === 'KO' ? '인쇄 대기열 삭제 중...' : 'Clearing Print Queue...');
  };

  const handleResetTCPGlobal = () => {
    const cmd = `
      netsh int tcp reset
    `.trim();
    runSystemAction('reset-tcp-global', { cmd }, lang === 'KO' ? 'TCP 글로벌 파라미터 초기화 중...' : 'Resetting TCP Global Parameters...');
  };

  const handleFixWWANAutoConfig = () => {
    const cmd = `
      Restart-Service -Name WwanSvc -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-wwan-autoconfig', { cmd }, lang === 'KO' ? 'WWAN AutoConfig 재시작 중...' : 'Restarting WWAN AutoConfig...');
  };

  const handleClearWindowsOld = () => {
    const cmd = `
      $sysDrv = if ($env:SystemDrive) { $env:SystemDrive } else { "C:" }
      if (Test-Path "$sysDrv\\Windows.old") {
        takeown /F "$sysDrv\\Windows.old" /A /R /D Y 2>$null | Out-Null
        icacls "$sysDrv\\Windows.old" /grant "*S-1-5-32-544:F" /T /C /Q 2>$null | Out-Null
        Remove-Item -Path "$sysDrv\\Windows.old" -Recurse -Force -ErrorAction SilentlyContinue
        Write-Output "Windows.old folder cleaned successfully."
      } else {
        Write-Output "Windows.old folder does not exist."
      }
    `.trim();
    return runSystemAction('clear-windows-old', { cmd }, lang === 'KO' ? 'Windows.old 폴더 권한 획득 및 삭제 중...' : 'Acquiring Ownership and Deleting Windows.old...');
  };

  const handleResetWinsat = () => {
    const cmd = `
      Remove-Item -Path "$env:windir\\Performance\\WinSAT\\DataStore\\*" -Force -Recurse -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('reset-winsat', { cmd }, lang === 'KO' ? 'WinSAT 데이터 삭제 중...' : 'Clearing WinSAT Data...');
  };

  const handleFixPnP = () => {
    const cmd = `
      Restart-Service -Name PlugPlay -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('fix-pnp', { cmd }, lang === 'KO' ? '플러그 앤 플레이 재시작 중...' : 'Restarting Plug and Play...');
  };

  const handleClearBranchCache = () => {
    const cmd = `
      Clear-BCCache -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-branchcache', { cmd }, lang === 'KO' ? 'BranchCache 초기화 중...' : 'Clearing BranchCache...');
  };

  const handleResetWinRM = () => {
    const cmd = `
      winrm quickconfig -q
      Restart-Service -Name WinRM -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('reset-winrm', { cmd }, lang === 'KO' ? 'WinRM 초기화 중...' : 'Resetting WinRM...');
  };

  const handleClearSteamCache = () => {
    const cmd = `
      $steamPath = (Get-ItemProperty -Path "HKCU:\\Software\\Valve\\Steam" -Name "SteamPath" -ErrorAction SilentlyContinue).SteamPath
      if ($steamPath) {
        $steamPath = $steamPath -replace '/', '\\'
        Remove-Item -Path "$steamPath\\appcache\\*" -Force -Recurse -ErrorAction SilentlyContinue
        Remove-Item -Path "$steamPath\\depotcache\\*" -Force -Recurse -ErrorAction SilentlyContinue
      }
    `.trim();
    runSystemAction('clear-steam-cache', { cmd }, lang === 'KO' ? 'Steam 캐시 삭제 중...' : 'Clearing Steam Cache...');
  };

  const handleRepairEdge = () => {
    const cmd = `
      Get-AppXPackage -AllUsers -Name Microsoft.MicrosoftEdge | Where-Object { $_.InstallLocation -and (Test-Path "$($_.InstallLocation)\\AppXManifest.xml") } | ForEach-Object { Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml" -ErrorAction SilentlyContinue }
    `.trim();
    runSystemAction('repair-edge', { cmd }, lang === 'KO' ? 'Edge 브라우저 복구 중...' : 'Repairing Microsoft Edge...');
  };

  const handleDisableHibernation = () => {
    const cmd = `
      powercfg /h off
    `.trim();
    runSystemAction('disable-hibernation', { cmd }, lang === 'KO' ? '최대 절전 모드 끄기 중...' : 'Disabling Hibernation...');
  };

  const handleFixMsiExecReg = () => {
    const cmd = `
      msiexec /unreg
      msiexec /regserver
    `.trim();
    runSystemAction('fix-msiexec-reg', { cmd }, lang === 'KO' ? 'Windows Installer 재등록 중...' : 'Re-registering Windows Installer...');
  };

  const handleClearWUDataStore = () => {
    const cmd = `
      Stop-Service -Name wuauserv -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\SoftwareDistribution\\DataStore\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Start-Service -Name wuauserv -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-wu-datastore', { cmd }, lang === 'KO' ? '업데이트 기록(DataStore) 삭제 중...' : 'Clearing Update DataStore...');
  };

  const handleClearDefenderQuarantine = () => {
    const cmd = `
      Remove-Item -Path "$env:ProgramData\\Microsoft\\Windows Defender\\Quarantine\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-defender-quarantine', { cmd }, lang === 'KO' ? '디펜더 격리소 비우기 중...' : 'Clearing Defender Quarantine...');
  };

  const handleClearTelemetryLogs = () => {
    const cmd = `
      Stop-Service -Name DiagTrack -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:ProgramData\\Microsoft\\Diagnosis\\ETLLogs\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Start-Service -Name DiagTrack -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-telemetry-logs', { cmd }, lang === 'KO' ? '원격 분석(Telemetry) 로그 삭제 중...' : 'Clearing Telemetry Logs...');
  };

  const handleRestartTaskScheduler = () => {
    const cmd = `
      Restart-Service -Name Schedule -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('restart-task-scheduler', { cmd }, lang === 'KO' ? '작업 스케줄러 재시작 중...' : 'Restarting Task Scheduler...');
  };

  const handleClearSetupLogs = () => {
    const cmd = `
      Remove-Item -Path "$env:windir\\Panther\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-setup-logs', { cmd }, lang === 'KO' ? 'Windows 설치 로그 삭제 중...' : 'Clearing Setup Logs...');
  };

  const handleClearWULogs = () => {
    const cmd = `
      Remove-Item -Path "$env:windir\\Logs\\WindowsUpdate\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-wu-logs', { cmd }, lang === 'KO' ? '업데이트 로그 삭제 중...' : 'Clearing Update Logs...');
  };

  const handleClearDWriteCache = () => {
    const cmd = `
      Remove-Item -Path "$env:localappdata\\Microsoft\\Windows\\DWrite\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-dwrite-cache', { cmd }, lang === 'KO' ? 'DirectWrite 폰트 캐시 삭제 중...' : 'Clearing DirectWrite Cache...');
  };

  const handleRestartWscsvc = () => {
    const cmd = `
      Restart-Service -Name wscsvc -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('restart-wscsvc', { cmd }, lang === 'KO' ? '보안 센터 서비스 재시작 중...' : 'Restarting Security Center...');
  };

  const handleClearDiagCache = () => {
    const cmd = `
      Remove-Item -Path "$env:localappdata\\Diagnostics\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-diag-cache', { cmd }, lang === 'KO' ? '문제 해결사 캐시 삭제 중...' : 'Clearing Diagnostics Cache...');
  };

  const handleResetTaskbarToolbars = () => {
    const cmd = `
      Remove-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Streams\\Desktop" -Force -ErrorAction SilentlyContinue
      Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('reset-taskbar-toolbars', { cmd }, lang === 'KO' ? '작업표시줄 도구 모음 초기화 중...' : 'Resetting Taskbar Toolbars...');
  };

  const handleClearWMPCache = () => {
    const cmd = `
      Remove-Item -Path "$env:localappdata\\Microsoft\\Media Player\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-wmp-cache', { cmd }, lang === 'KO' ? '미디어 플레이어 캐시 삭제 중...' : 'Clearing Media Player Cache...');
  };

  const handleResetSearchApp = () => {
    const cmd = `
      Get-AppxPackage Microsoft.Windows.Search | Reset-AppxPackage -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('reset-search-app', { cmd }, lang === 'KO' ? 'Windows Search 앱 초기화 중...' : 'Resetting Windows Search App...');
  };

  const handleClearDeliveryOptCache = () => {
    const cmd = `
      Remove-Item -Path "$env:windir\\SoftwareDistribution\\DeliveryOptimization\\*" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('clear-delivery-opt-cache', { cmd }, lang === 'KO' ? '전송 최적화 캐시 삭제 중...' : 'Clearing Delivery Optimization Cache...');
  };

  const handleEnableGameMode = () => {
    const cmd = `
      Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\GameBar" -Name "AutoGameModeEnabled" -Value 1 -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('enable-game-mode', { cmd }, lang === 'KO' ? '게임 모드 강제 활성화 중...' : 'Enabling Game Mode...');
  };

  const handleResetPhotosApp = () => {
    const cmd = `
      Get-AppxPackage Microsoft.Windows.Photos | Reset-AppxPackage -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('reset-photos-app', { cmd }, lang === 'KO' ? '사진 앱 초기화 중...' : 'Resetting Photos App...');
  };

  const handleResetSnippingTool = () => {
    const cmd = `
      Get-AppxPackage Microsoft.ScreenSketch | Reset-AppxPackage -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('reset-snipping-tool', { cmd }, lang === 'KO' ? '캡처 도구 초기화 중...' : 'Resetting Snipping Tool...');
  };

  const handleResetCalculator = () => {
    const cmd = `
      Get-AppxPackage Microsoft.WindowsCalculator | Reset-AppxPackage -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('reset-calculator', { cmd }, lang === 'KO' ? '계산기 앱 초기화 중...' : 'Resetting Calculator App...');
  };

  const handleResetStickyNotes = () => {
    const cmd = `
      Get-AppxPackage Microsoft.MicrosoftStickyNotes | Reset-AppxPackage -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('reset-sticky-notes', { cmd }, lang === 'KO' ? '스티커 메모 초기화 중...' : 'Resetting Sticky Notes...');
  };

  const handleResetTerminal = () => {
    const cmd = `
      Remove-Item -Path "$env:localappdata\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalState\\settings.json" -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('reset-terminal', { cmd }, lang === 'KO' ? 'Windows Terminal 설정 초기화 중...' : 'Resetting Windows Terminal...');
  };

  const handleEnableUltimatePerformance = () => {
    const cmd = `
      powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61
    `.trim();
    runSystemAction('enable-ultimate-performance', { cmd }, lang === 'KO' ? '최고의 성능 전원 옵션 활성화 중...' : 'Enabling Ultimate Performance Plan...');
  };

  const handleDisableUsbSelectiveSuspend = () => {
    const cmd = `
      powercfg /setacvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bea1222653 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0
      powercfg /setdcvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bea1222653 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0
      powercfg /setactive SCHEME_CURRENT
    `.trim();
    runSystemAction('disable-usb-selective-suspend', { cmd }, lang === 'KO' ? 'USB 선택적 절전 모드 끄는 중...' : 'Disabling USB Selective Suspend...');
  };

  const handleDisablePcieLspm = () => {
    const cmd = `
      powercfg /setacvalueindex SCHEME_CURRENT 501a4d13-42af-4429-9fd1-a8218c268e20 ee12f906-d277-404b-b6da-e5fa1a576df5 0
      powercfg /setdcvalueindex SCHEME_CURRENT 501a4d13-42af-4429-9fd1-a8218c268e20 ee12f906-d277-404b-b6da-e5fa1a576df5 0
      powercfg /setactive SCHEME_CURRENT
    `.trim();
    runSystemAction('disable-pcie-lspm', { cmd }, lang === 'KO' ? 'PCIe 링크 상태 전원 관리 끄는 중...' : 'Disabling PCIe Link State Power Management...');
  };

  const handleGenerateBatteryReport = () => {
    const cmd = `
      $sysDrv = if ($env:SystemDrive) { $env:SystemDrive } else { "C:" }
      $reportPath = "$sysDrv\\battery-report.html"
      powercfg /batteryreport /output $reportPath
      if (Test-Path $reportPath) { Invoke-Item $reportPath }
    `.trim();
    runSystemAction('generate-battery-report', { cmd }, lang === 'KO' ? '배터리 보고서 생성 중...' : 'Generating Battery Report...');
  };

  const handleClearPagefileOnShutdown = () => {
    const cmd = `
      Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management" -Name "ClearPageFileAtShutdown" -Value 1 -Type DWord -Force
    `.trim();
    runSystemAction('clear-pagefile-on-shutdown', { cmd }, lang === 'KO' ? '종료 시 Pagefile 초기화 설정 중...' : 'Setting Clear Pagefile on Shutdown...');
  };

  const handleRebuildPerfCounters = () => {
    const cmd = `
      lodctr /R
    `.trim();
    runSystemAction('rebuild-perf-counters', { cmd }, lang === 'KO' ? '성능 카운터 재구축 중...' : 'Rebuilding Performance Counters...');
  };

  const handleDisableVbs = () => {
    const cmd = `
      Set-ItemProperty -Path "HKLM:\\System\\CurrentControlSet\\Control\\DeviceGuard" -Name "EnableVirtualizationBasedSecurity" -Value 0 -Type DWord -Force
    `.trim();
    runSystemAction('disable-vbs', { cmd }, lang === 'KO' ? 'VBS 비활성화 중...' : 'Disabling VBS...');
  };

  const handleDisableWebSearch = () => {
    const cmd = `
      New-Item -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer" -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer" -Name "DisableSearchBoxSuggestions" -Value 1 -Type DWord -Force
    `.trim();
    runSystemAction('disable-web-search', { cmd }, lang === 'KO' ? '웹 검색 차단 중...' : 'Disabling Web Search...');
  };

  const handleResetSecPol = () => {
    const cmd = `
      secedit /configure /cfg $env:windir\\inf\\defltbase.inf /db defltbase.sdb /verbose
    `.trim();
    runSystemAction('reset-secpol', { cmd }, lang === 'KO' ? '보안 정책 초기화 중...' : 'Resetting Security Policy...');
  };

  const handleDisableBackgroundApps = () => {
    const cmd = `
      New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications" -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications" -Name "GlobalUserDisabled" -Value 1 -Type DWord -Force
      New-Item -Path "HKLM:\\Software\\Policies\\Microsoft\\Windows\\AppPrivacy" -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path "HKLM:\\Software\\Policies\\Microsoft\\Windows\\AppPrivacy" -Name "LetAppsRunInBackground" -Value 2 -Type DWord -Force
    `.trim();
    runSystemAction('disable-background-apps', { cmd }, lang === 'KO' ? '백그라운드 앱 차단 중...' : 'Disabling Background Apps...');
  };

    const handleDisableTelemetry = () => {
    const cmd = `
      Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection" -Name "AllowTelemetry" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
      Stop-Service -Name DiagTrack -Force -ErrorAction SilentlyContinue
      Set-Service -Name DiagTrack -StartupType Disabled -ErrorAction SilentlyContinue
      Stop-Service -Name dmwappushservice -Force -ErrorAction SilentlyContinue
      Set-Service -Name dmwappushservice -StartupType Disabled -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('disable-telemetry', { cmd }, lang === 'KO' ? '윈도우 원격 분석 차단 중...' : 'Blocking Windows Telemetry...');
  };

  const handleEnableVerboseStatus = () => {
    const cmd = `
      Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "verbosestatus" -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('enable-verbose-status', { cmd }, lang === 'KO' ? '상세 상태 표시 설정 중...' : 'Enabling Verbose Status...');
  };

  const handleDisableUac = () => {
    const cmd = `
      Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "EnableLUA" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "ConsentPromptBehaviorAdmin" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('disable-uac', { cmd }, lang === 'KO' ? 'UAC 비활성화 중...' : 'Disabling UAC...');
  };

  const handleTakeOwnership = () => {
    const cmd = `
      $path = "HKCR:\\*\\shell\\runas"
      New-Item -Path $path -Force | Out-Null
      Set-ItemProperty -Path $path -Name "(default)" -Value "Take Ownership"
      Set-ItemProperty -Path $path -Name "NoWorkingDirectory" -Value ""
      Set-ItemProperty -Path $path -Name "Position" -Value "middle"
      $cmdPath = "$path\\command"
      New-Item -Path $cmdPath -Force | Out-Null
      Set-ItemProperty -Path $cmdPath -Name "(default)" -Value 'cmd.exe /c takeown /f "%1" && icacls "%1" /grant "*S-1-5-32-544:F" /c /l & pause'
      Set-ItemProperty -Path "$path" -Name "IsolatedCommand" -Value 'cmd.exe /c takeown /f "%1" && icacls "%1" /grant "*S-1-5-32-544:F" /c /l & pause'

      $pathDir = "HKCR:\\Directory\\shell\\runas"
      New-Item -Path $pathDir -Force | Out-Null
      Set-ItemProperty -Path $pathDir -Name "(default)" -Value "Take Ownership"
      Set-ItemProperty -Path $pathDir -Name "NoWorkingDirectory" -Value ""
      Set-ItemProperty -Path $pathDir -Name "Position" -Value "middle"
      $cmdDir = "$pathDir\\command"
      New-Item -Path $cmdDir -Force | Out-Null
      Set-ItemProperty -Path $cmdDir -Name "(default)" -Value 'cmd.exe /c takeown /f "%1" /r /d y && icacls "%1" /grant "*S-1-5-32-544:F" /t /c /l /q & pause'
      Set-ItemProperty -Path "$pathDir" -Name "IsolatedCommand" -Value 'cmd.exe /c takeown /f "%1" /r /d y && icacls "%1" /grant "*S-1-5-32-544:F" /t /c /l /q & pause'
    `.trim();
    runSystemAction('take-ownership', { cmd }, lang === 'KO' ? '소유권 가져오기 메뉴 추가 중...' : 'Adding Take Ownership Menu...');
  };

  const handleRemoveTakeOwnership = () => {
    const cmd = `
      Remove-Item -Path "HKCR:\\*\\shell\\runas" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "HKCR:\\Directory\\shell\\runas" -Recurse -Force -ErrorAction SilentlyContinue
    `.trim();
    runSystemAction('remove-take-ownership', { cmd }, lang === 'KO' ? '소유권 가져오기 메뉴 제거 중...' : 'Removing Take Ownership Menu...');
  };

  const handleCreateRestorePoint = () => {
    const cmd = `
      if ((Test-Path "X:\\Windows\\System32\\winpe.bmp") -or (Test-Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\MiniNT")) {
        throw "WinPE offline environment does not support live System Restore Points."
      }
      $sysDrv = if ($env:SystemDrive) { $env:SystemDrive } else { "C:" }
      Enable-ComputerRestore -Drive $sysDrv -ErrorAction SilentlyContinue
      Checkpoint-Computer -Description "AhBiYoutHelper_Manual_$(Get-Date -Format 'yyyyMMdd_HHmm')" -RestorePointType "MODIFY_SETTINGS" -ErrorAction Stop
    `.trim();
    runSystemAction('create-restore-point', { cmd }, lang === 'KO' ? '복원 지점 생성 중...' : 'Creating Restore Point...');
  };

  const handleNetReset = () => {
    const cmd = `
      netsh winsock reset
      netsh int ip reset
      ipconfig /release
      ipconfig /renew
      ipconfig /flushdns
    `.trim();
    runSystemAction('net-reset', { cmd }, lang === 'KO' ? '네트워크 스택 초기화 중...' : 'Resetting Network Stack...');
  };

  const handleMasterRepair = () => {
    const cmd = `
      dism /online /cleanup-image /restorehealth
      sfc /scannow
    `.trim();
    runSystemAction('master-repair', { cmd }, lang === 'KO' ? '마스터 시스템 복구 중...' : 'Running Master System Repair...');
  };

  const handleUltimatePower = () => {
    const cmd = `
      powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61
    `.trim();
    runSystemAction('ultimate-power', { cmd }, lang === 'KO' ? '최고의 성능 전원 옵션 추가 중...' : 'Enabling Ultimate Performance...');
  };

  const handleWifiExport = () => {
    const cmd = `
      netsh wlan export profile folder="$env:userprofile\\Desktop" key=clear
    `.trim();
    runSystemAction('wifi-export', { cmd }, lang === 'KO' ? 'WiFi 프로필 바탕화면에 내보내는 중...' : 'Exporting WiFi Profiles to Desktop...');
  };

  const handleDriverUpdate = () => {
    const cmd = `
      pnputil /scan-devices
      $session = New-Object -ComObject Microsoft.Update.Session
      $searcher = $session.CreateUpdateSearcher()
      $searcher.Search("IsInstalled=0 and Type='Driver'") | Out-Null
      Write-Host "Driver scan completed."
    `.trim();
    return runSystemAction('driver-update', { cmd }, lang === 'KO' ? '드라이버 업데이트 수동 검색 및 동기화 중...' : 'Scanning and Triggering Driver Updates...');
  };

  const handlePauseUpdate = () => {
    const cmd = `
      $targetDate = (Get-Date).AddDays(35).ToString("yyyy-MM-ddTHH:mm:ssZ")
      $currentDate = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssZ")
      if (!(Test-Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings")) {
        New-Item -Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Force | Out-Null
      }
      Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Name "PauseFeatureUpdatesStartTime" -Value $currentDate -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Name "PauseQualityUpdatesStartTime" -Value $currentDate -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Name "PauseUpdatesExpiryTime" -Value $targetDate -Force -ErrorAction SilentlyContinue
      Write-Host "Windows Update paused for 35 days until $targetDate"
    `.trim();
    return runSystemAction('pause-update', { cmd }, lang === 'KO' ? '업데이트 35일간 일시 중지 설정 중...' : 'Pausing Windows Updates for 35 Days...');
  };

  const handleDeliveryOptimization = () => {
    const cmd = `
      Set-Service -Name DoSvc -StartupType Disabled -ErrorAction SilentlyContinue
      Stop-Service -Name DoSvc -Force -ErrorAction SilentlyContinue
    `.trim();
    return runSystemAction('delivery-optimization', { cmd }, lang === 'KO' ? '배달 최적화 비활성화 중...' : 'Disabling Delivery Optimization...');
  };

  const handleUpdateReset = () => {
    const cmd = `
      Stop-Service -Name wuauserv, bits, cryptsvc, msiserver -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\SoftwareDistribution\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Remove-Item -Path "$env:windir\\System32\\catroot2\\*" -Recurse -Force -ErrorAction SilentlyContinue
      Start-Service -Name wuauserv, bits, cryptsvc -ErrorAction SilentlyContinue
      Write-Host "Windows Update and cache reset completed."
    `.trim();
    return runSystemAction('update-reset', { cmd }, lang === 'KO' ? '윈도우 업데이트 및 캐시 완전 초기화 중...' : 'Completely Resetting Windows Update & Cache...');
  };

  const handleDarkMode = () => {
    const cmd = `
      Set-ItemProperty -Path "HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize" -Name "AppsUseLightTheme" -Value 0 -Force
      Set-ItemProperty -Path "HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize" -Name "SystemUsesLightTheme" -Value 0 -Force
    `.trim();
    return runSystemAction('dark-mode', { cmd }, lang === 'KO' ? '시스템 다크 모드 적용 중...' : 'Applying Dark Mode...');
  };

  const handleClassicMenu = () => {
    const cmd = `
      New-Item -Path "HKCU:\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32" -Force | Out-Null
      Set-ItemProperty -Path "HKCU:\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32" -Name "(default)" -Value "" -Force
      Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 500
      Start-Process explorer.exe
    `.trim();
    return runSystemAction('classic-menu', { cmd }, lang === 'KO' ? '윈도우 11 클래식 우클릭 메뉴 적용 중...' : 'Applying Windows 11 Classic Context Menu...');
  };

  const handleTcpPing = () => {
    const cmd = `
      Test-Connection -ComputerName 8.8.8.8 -Count 4
    `.trim();
    return runSystemAction('tcp-ping', { cmd }, lang === 'KO' ? '네트워크 Ping 4회 진단 중...' : 'Running 4-count Network Ping Diagnostics...');
  };

  const handleWinPurify = () => {
    const cmd = `
      Cleanmgr.exe /sagerun:1
    `.trim();
    return runSystemAction('win-purify', { cmd }, lang === 'KO' ? '시스템 용량 확보 실행 중...' : 'Running System Space Purification...');
  };

  const handleUwpPurge = () => {
    const cmd = `
      Get-AppxPackage -AllUsers | Where-Object {$_.IsFramework -eq $false} | Select-Object Name, PackageFullName
    `.trim();
    return runSystemAction('uwp-purge', { cmd }, lang === 'KO' ? '유휴 UWP 앱 목록 분석 중...' : 'Analyzing Unused UWP Apps...');
  };

  const handleAppRepair = () => {
    const cmd = `
      wsreset.exe
    `.trim();
    return runSystemAction('app-repair', { cmd }, lang === 'KO' ? '마이크로소프트 스토어 초기화 중...' : 'Resetting MS Store...');
  };

  const handleSfc = () => {
    const cmd = `
      sfc /scannow
    `.trim();
    return runSystemAction('sfc', { cmd }, lang === 'KO' ? 'SFC 시스템 파일 무결성 검사 중...' : 'Running SFC System File Scan...');
  };

  const handleDism = () => {
    const cmd = `
      dism /online /cleanup-image /restorehealth
    `.trim();
    return runSystemAction('dism', { cmd }, lang === 'KO' ? 'DISM 이미지 복구 중...' : 'Running DISM Component Restore...');
  };

  const handleGpedit = () => {
    const cmd = `
      $packages = Get-ChildItem "$env:SystemRoot\\servicing\\Packages\\Microsoft-Windows-GroupPolicy-ClientExtensions-Package~3*.mum", "$env:SystemRoot\\servicing\\Packages\\Microsoft-Windows-GroupPolicy-ClientTools-Package~3*.mum" -ErrorAction SilentlyContinue
      foreach ($pkg in $packages) {
        dism /online /norestart /add-package:"$($pkg.FullName)"
      }
      Write-Host "Group Policy Editor installation completed."
    `.trim();
    return runSystemAction('gpedit', { cmd }, lang === 'KO' ? '로컬 그룹 정책 편집기(gpedit.msc) 설치 중...' : 'Installing Group Policy Editor...');
  };

  const handleAdvancedSharing = () => {
    const cmd = `
      netsh advfirewall firewall set rule group="File and Printer Sharing" new enable=Yes
    `.trim();
    return runSystemAction('advanced-sharing', { cmd }, lang === 'KO' ? '고급 공유 방화벽 허용 중...' : 'Enabling Advanced Sharing Firewall Rules...');
  };

  const handlePathProtection = () => {
    const cmd = `
      Set-MpPreference -DisableRealtimeMonitoring $false
    `.trim();
    return runSystemAction('path-protection', { cmd }, lang === 'KO' ? '실시간 감시 활성화 중...' : 'Enabling Real-time Protection...');
  };

  const handlePasswordSharing = () => {
    const cmd = `
      Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Lsa" -Name "everyoneincludesanonymous" -Value 0 -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Lsa" -Name "limitblankpassworduse" -Value 1 -Force -ErrorAction SilentlyContinue
      Write-Host "Password protected sharing configured."
    `.trim();
    return runSystemAction('password-sharing', { cmd }, lang === 'KO' ? '암호 보호 공유 제어 중...' : 'Configuring Password Protected Sharing...');
  };

  const handleRepairServices = () => {
    const cmd = `
      net start wuauserv
      net start LanmanServer
      net start LanmanWorkstation
    `.trim();
    return runSystemAction('repair-services', { cmd }, lang === 'KO' ? '필수 서비스 재정비 중...' : 'Repairing Core System Services...');
  };

  const handleAccountPreset = () => {
    const cmd = `
      net user
    `.trim();
    return runSystemAction('account-preset', { cmd }, lang === 'KO' ? '계정 정보 분석 중...' : 'Analyzing User Accounts...');
  };

  const handleLogonFix = () => {
    const cmd = `
      reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\LanmanWorkstation\\Parameters" /v "AllowInsecureGuestAuth" /t REG_DWORD /d 1 /f
    `.trim();
    return runSystemAction('logon-fix', { cmd }, lang === 'KO' ? '안전하지 않은 게스트 로그온 수정 중...' : 'Enabling Insecure Guest Logon...');
  };

  const handleMsaClean = () => {
    const cmd = `
      if ($env:LOCALAPPDATA) {
        Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\TokenBroker\\Cache\\*" -Recurse -Force -ErrorAction SilentlyContinue
        Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\IdentityCache\\*" -Recurse -Force -ErrorAction SilentlyContinue
      }
      Write-Output "MSA TokenBroker & Identity cache cleaned."
    `.trim();
    return runSystemAction('msa-clean', { cmd }, lang === 'KO' ? 'MSA 계정 인증 토큰 캐시 정리 중...' : 'Cleaning MSA Authentication Cache...');
  };

  const handleAdminAccount = () => {
    const cmd = `
      net user administrator /active:yes
    `.trim();
    return runSystemAction('admin-account', { cmd }, lang === 'KO' ? '기본 관리자 계정 활성화 중...' : 'Activating Administrator Account...');
  };

  const handleEnergyRec = () => {
    const cmd = `
      powercfg /energy /output "$env:userprofile\\Desktop\\energy-report.html"
    `.trim();
    return runSystemAction('energy-rec', { cmd }, lang === 'KO' ? '에너지 효율 분석 보고서 생성 중...' : 'Generating Power Efficiency Report...');
  };

  const handleGodMode = () => {
    const cmd = `
      $path = Join-Path ([Environment]::GetFolderPath("Desktop")) "GodMode.{ED7BA470-8E54-465E-825C-99712043E01C}"
      if (!(Test-Path $path)) { New-Item -ItemType Directory -Path $path -Force }
    `.trim();
    return runSystemAction('god-mode', { cmd }, lang === 'KO' ? '바탕화면에 갓모드 생성 중...' : 'Creating GodMode on Desktop...');
  };

  const handleSmartAppControl = () => {
    const cmd = `
      Get-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\CI\\Policy" -Name "VerifiedAndReputablePolicyState" -ErrorAction SilentlyContinue
    `.trim();
    return runSystemAction('smart-app-control', { cmd }, lang === 'KO' ? '스마트 앱 컨트롤 상태 확인 중...' : 'Checking Smart App Control Status...');
  };

  const handleNotificationsGlobal = () => {
    const cmd = `
      if (!(Test-Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\PushNotifications")) {
        New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\PushNotifications" -Force | Out-Null
      }
      Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\PushNotifications" -Name "ToastEnabled" -Value 1 -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\CurrentVersion\\PushNotifications" -Name "NoToastApplicationNotification" -Value 0 -Force -ErrorAction SilentlyContinue
      Write-Host "Global toast notifications enabled."
    `.trim();
    return runSystemAction('notifications-global', { cmd }, lang === 'KO' ? '전역 알림 활성화 설정 중...' : 'Enabling Global Toast Notifications...');
  };

  const handleHiddenNotificationTray = () => {
    const cmd = `
      Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer" -Name "EnableAutoTray" -Value 0 -Force -ErrorAction SilentlyContinue
      Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 500
      Start-Process explorer.exe
      Write-Host "All notification tray icons set to always visible."
    `.trim();
    return runSystemAction('hidden-notification-tray', { cmd }, lang === 'KO' ? '숨겨진 트레이 아이콘 항상 표시 설정 중...' : 'Setting All Tray Icons Always Visible...');
  };

  const handleLockScreenNotifications = () => {
    const cmd = `
      if (!(Test-Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings")) {
        New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings" -Force | Out-Null
      }
      Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings" -Name "NOC_GLOBAL_SETTING_ALLOW_TOASTS_ABOVE_LOCK" -Value 1 -Force -ErrorAction SilentlyContinue
      Write-Host "Lock screen notifications configured."
    `.trim();
    return runSystemAction('lock-screen-notifications', { cmd }, lang === 'KO' ? '잠금 화면 알림 표시 허용 중...' : 'Configuring Lock Screen Notifications...');
  };

  const handleNotificationSound = () => {
    const cmd = `
      if (!(Test-Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings")) {
        New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings" -Force | Out-Null
      }
      Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings" -Name "NOC_GLOBAL_SETTING_ALLOW_CRITICAL_TOASTS_WITH_SOUND" -Value 1 -Force -ErrorAction SilentlyContinue
      Write-Host "Notification sound enabled."
    `.trim();
    return runSystemAction('notification-sound', { cmd }, lang === 'KO' ? '알림 사운드 재생 활성화 중...' : 'Enabling Notification Sound...');
  };

  const handleWindowsTipNotifications = () => {
    const cmd = `
      if (!(Test-Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager")) {
        New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager" -Force | Out-Null
      }
      Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager" -Name "SubscribedContent-338389Enabled" -Value 0 -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager" -Name "SoftLandingEnabled" -Value 0 -Force -ErrorAction SilentlyContinue
      Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager" -Name "SubscribedContent-310093Enabled" -Value 0 -Force -ErrorAction SilentlyContinue
      Write-Host "Windows tips and promotional notifications blocked."
    `.trim();
    return runSystemAction('windows-tip-notifications', { cmd }, lang === 'KO' ? '윈도우 팁 및 맞춤 프로모션 알림 차단 중...' : 'Blocking Windows Tips & Promotional Notifications...');
  };

  const handleActionCenter = () => {
    const cmd = `
      if (!(Test-Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer")) {
        New-Item -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer" -Force | Out-Null
      }
      Set-ItemProperty -Path "HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer" -Name "DisableNotificationCenter" -Value 0 -Force -ErrorAction SilentlyContinue
      Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 500
      Start-Process explorer.exe
      Write-Host "Action Center enabled."
    `.trim();
    return runSystemAction('action-center', { cmd }, lang === 'KO' ? '알림 센터 UI 활성화 중...' : 'Enabling Action Center UI...');
  };

  const handleFocusAssist = () => {
    const cmd = `
      $path = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings"
      if (!(Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
      Set-ItemProperty -Path $path -Name "NOC_GLOBAL_SETTING_ALLOW_NOTIFICATION_IN_FOCUS_ASSIST" -Value 1 -Force -ErrorAction SilentlyContinue
      Write-Host "Focus Assist policy configured."
    `.trim();
    return runSystemAction('focus-assist', { cmd }, lang === 'KO' ? '방해 금지 모드(집중 지원) 제어 중...' : 'Configuring Focus Assist...');
  };

  const handleGuestAccount = () => {
    const cmd = `
      net user guest /active:yes
    `.trim();
    return runSystemAction('guest-account', { cmd }, lang === 'KO' ? '게스트 계정 활성화 중...' : 'Enabling Guest Account...');
  };

  const handlePingIpScan = () => {
    const cmd = `
      arp -a
    `.trim();
    return runSystemAction('ping-ip-scan', { cmd }, lang === 'KO' ? '로컬 IP 대역 스캔 중...' : 'Scanning Local IP Network...');
  };

  const handleDisableFirstLogonAnimation = () => {
    const cmd = `
      reg add "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" /v "EnableFirstLogonAnimation" /t REG_DWORD /d 0 /f
    `.trim();
    return runSystemAction('disable-first-logon-animation', { cmd }, lang === 'KO' ? '최초 로그인 애니메이션 비활성화 중...' : 'Disabling First Logon Animation...');
  };

  const handleCaptureWim = () => {
    const cmd = `
      Get-Volume | Select-Object DriveLetter, FileSystemLabel, SizeRemaining, Size
      Write-Host "Ready for storage imaging capture in Disk Tab."
    `.trim();
    return runSystemAction('capture-wim', { cmd }, lang === 'KO' ? '드라이브 볼륨 현황 점검 중...' : 'Checking Drive Volume States for Capture...');
  };

  const handleApplyWim = () => {
    const cmd = `
      Get-Disk | Select-Object Number, FriendlyName, OperationalStatus, TotalSize
      Write-Host "Ready for storage imaging apply in Disk Tab."
    `.trim();
    return runSystemAction('apply-wim', { cmd }, lang === 'KO' ? '적용 대상 디스크 점검 중...' : 'Checking Target Disks for Apply...');
  };

  const handleFormatPartition = () => {
    const cmd = `
      Get-Partition | Select-Object DiskNumber, PartitionNumber, DriveLetter, Size, Type
    `.trim();
    return runSystemAction('format-partition', { cmd }, lang === 'KO' ? '파티션 레이아웃 분석 중...' : 'Analyzing Partition Layout...');
  };

  const handleDefenderScan = () => {
    const cmd = `
      Start-MpScan -ScanType QuickScan
    `.trim();
    return runSystemAction('defender-scan', { cmd }, lang === 'KO' ? '디펜더 빠른 검사 트리거 중...' : 'Triggering Defender Quick Scan...');
  };

  const handleFastStartup = () => {
    const cmd = `
      powercfg /h on
      reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" /v "HiberbootEnabled" /t REG_DWORD /d 1 /f
    `.trim();
    return runSystemAction('fast-startup', { cmd }, lang === 'KO' ? '빠른 시작 켜기 설정 중...' : 'Enabling Fast Startup...');
  };

  const handleDisableFastStartup = () => {
    const cmd = `
      reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" /v "HiberbootEnabled" /t REG_DWORD /d 0 /f
    `.trim();
    return runSystemAction('disable-fast-startup', { cmd }, lang === 'KO' ? '빠른 시작(Hiberboot) 비활성화 중...' : 'Disabling Fast Startup (Hiberboot)...');
  };

  const handleFixWinRE = () => {
    const cmd = `
      reagentc /enable
      reagentc /info
    `.trim();
    return runSystemAction('fix-winre', { cmd }, lang === 'KO' ? 'Windows 복구 환경(WinRE) 활성화 중...' : 'Enabling Windows Recovery Environment (WinRE)...');
  };

  const handleStoreUpdateBlock = () => {
    const cmd = `
      reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\WindowsStore" /v "AutoDownload" /t REG_DWORD /d 2 /f
    `.trim();
    return runSystemAction('store-update-block', { cmd }, lang === 'KO' ? '스토어 앱 자동 업데이트 비활성화 중...' : 'Blocking Store Auto-Updates...');
  };

  const handleVisualEffects = () => {
    const cmd = `
      reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects" /v "VisualFXSetting" /t REG_DWORD /d 2 /f
    `.trim();
    return runSystemAction('visual-effects', { cmd }, lang === 'KO' ? '시각 효과 성능 최적화 중...' : 'Optimizing Visual Effects for Performance...');
  };

  const handleDisableSmb1 = () => {
    const cmd = `
      Disable-WindowsOptionalFeature -Online -FeatureName "SMB1Protocol" -NoRestart
    `.trim();
    return runSystemAction('disable-smb1', { cmd }, lang === 'KO' ? 'SMBv1 구버전 프로토콜 비활성화 중...' : 'Disabling SMBv1 Protocol...');
  };

  const handleSkipLockScreen = () => {
    const cmd = `
      reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Personalization" /v "NoLockScreen" /t REG_DWORD /d 1 /f
    `.trim();
    return runSystemAction('skip-lock-screen', { cmd }, lang === 'KO' ? '잠금 화면 건너뛰기 등록 중...' : 'Configuring Lock Screen Bypass...');
  };

  const handleDisableIndexer = () => {
    const cmd = `
      Stop-Service -Name WSearch -Force -ErrorAction SilentlyContinue
      Set-Service -Name WSearch -StartupType Disabled
    `.trim();
    return runSystemAction('disable-indexer', { cmd }, lang === 'KO' ? '인덱서(검색 서비스) 비활성화 중...' : 'Disabling Windows Search Indexer...');
  };

  const handleFixSleepWakeBug = () => {
    const cmd = `
      powercfg /h off
      powercfg /setacvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bea1222653 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0
      powercfg /setdcvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bea1222653 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0
      powercfg /setacvalueindex SCHEME_CURRENT 501a4d13-42af-4429-9fd1-a8218c268e20 ee12f906-d277-404b-b6da-e5fa1a576df5 0
      powercfg /setdcvalueindex SCHEME_CURRENT 501a4d13-42af-4429-9fd1-a8218c268e20 ee12f906-d277-404b-b6da-e5fa1a576df5 0
      reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" /v "TdrDelay" /t REG_DWORD /d 8 /f
      powercfg /setactive SCHEME_CURRENT
    `.trim();
    return runSystemAction('fix-sleep-wake-bug', { cmd }, lang === 'KO' ? '절전 모드 깨어남/블랙스크린 오류 해결 중...' : 'Fixing Sleep Wake & Black Screen Issues...');
  };

  const handleEnableMinidump = () => {
    const cmd = FIX_COMMAND_CATALOG.enableMinidump.cmd;
    return runSystemAction(
      'enable-minidump',
      { cmd },
      lang === 'KO' ? FIX_COMMAND_CATALOG.enableMinidump.loadingKo : FIX_COMMAND_CATALOG.enableMinidump.loadingEn
    );
  };

  const handlers: Record<string, () => any> = {
    fixPrintSpooler: handleFixPrintSpooler,
    fixWindowsUpdate: handleFixWindowsUpdate,
    fixIconCache: handleFixIconCache,
    fixNetworkIcon: handleFixNetworkIcon,
    resetStore: handleResetStore,
    flushDNS: handleFlushDNS,
    restartAudio: handleRestartAudio,
    fixStartMenu: handleFixStartMenu,
    clearTemp: handleClearTemp,
    restartBluetooth: handleRestartBluetooth,
    resetNetwork: handleResetNetwork,
    clearThumbnails: handleClearThumbnails,
    fixTimeSync: handleFixTimeSync,
    resetClipboard: handleResetClipboard,
    fixIME: handleFixIME,
    fixSearch: handleFixSearch,
    fixDefender: handleFixDefender,
    fixDisplayCache: handleFixDisplayCache,
    fixInstaller: handleFixInstaller,
    fixNightLight: handleFixNightLight,
    fixNotifications: handleFixNotifications,
    fixCamera: handleFixCamera,
    fixSysMain: handleFixSysMain,
    fixFontCache: handleFixFontCache,
    fixBiometrics: handleFixBiometrics,
    fixTaskManager: handleFixTaskManager,
    fixDeliveryOpt: handleFixDeliveryOpt,
    fixQuickAccess: handleFixQuickAccess,
    fixActivation: handleFixActivation,
    fixGameBar: handleFixGameBar,
    fixHyperV: handleFixHyperV,
    fixLocation: handleFixLocation,
    fixTouchpad: handleFixTouchpad,
    fixFirewall: handleFixFirewall,
    clearEventLogs: handleClearEventLogs,
    resetPowerPlans: handleResetPowerPlans,
    fixSpotlight: handleFixSpotlight,
    resetWMI: handleResetWMI,
    clearARP: handleClearARP,
    resetGPO: handleResetGPO,
    clearWER: handleClearWER,
    restartDWM: handleRestartDWM,
    resetHosts: handleResetHosts,
    fixShellExp: handleFixShellExp,
    reRegisterApps: handleReRegisterApps,
    clearDefenderHistory: handleClearDefenderHistory,
    resetFolderViews: handleResetFolderViews,
    fixRecycleBin: handleFixRecycleBin,
    fixAutoTuning: handleFixAutoTuning,
    clearBitsQueue: handleClearBitsQueue,
    resetNgc: handleResetNgc,
    restartVSS: handleRestartVSS,
    clearRDPHistory: handleClearRDPHistory,
    setNetworkPrivate: handleSetNetworkPrivate,
    fixWUPolicies: handleFixWUPolicies,
    fixAudioMixer: handleFixAudioMixer,
    fixTrayIcons: handleFixTrayIcons,
    clearActivityHistory: handleClearActivityHistory,
    clearRDPCache: handleClearRDPCache,
    restartNetAdapters: handleRestartNetAdapters,
    clearRunHistory: handleClearRunHistory,
    clearExplorerSearch: handleClearExplorerSearch,
    resetPerfCounters: handleResetPerfCounters,
    resetWinHTTPProxy: handleResetWinHTTPProxy,
    clearWUCache: handleClearWUCache,
    resetNetworkProfiles: handleResetNetworkProfiles,
    killMsiExec: handleKillMsiExec,
    resetDefenderSigs: handleResetDefenderSigs,
    restartVaultSvc: handleRestartVaultSvc,
    restartAudioEndpoint: handleRestartAudioEndpoint,
    clearPrefetch: handleClearPrefetch,
    deletePendingXml: handleDeletePendingXml,
    clearStoreCache: handleClearStoreCache,
    rebuildSearchIndex: handleRebuildSearchIndex,
    fixOneDrive: handleFixOneDrive,
    clearCrashDumps: handleClearCrashDumps,
    clearDirectXCache: handleClearDirectXCache,
    fixAppReadiness: handleFixAppReadiness,
    clearRecentDocs: handleClearRecentDocs,
    fixWLANAutoConfig: handleFixWLANAutoConfig,
    clearCatroot2: handleClearCatroot2,
    fixXboxLive: handleFixXboxLive,
    clearSystemRestore: handleClearSystemRestore,
    fixPrintQueue: handleFixPrintQueue,
    resetTCPGlobal: handleResetTCPGlobal,
    fixWWANAutoConfig: handleFixWWANAutoConfig,
    clearWindowsOld: handleClearWindowsOld,
    resetWinsat: handleResetWinsat,
    fixPnP: handleFixPnP,
    clearBranchCache: handleClearBranchCache,
    resetWinRM: handleResetWinRM,
    clearSteamCache: handleClearSteamCache,
    repairEdge: handleRepairEdge,
    disableHibernation: handleDisableHibernation,
    fixMsiExecReg: handleFixMsiExecReg,
    clearWUDataStore: handleClearWUDataStore,
    clearDefenderQuarantine: handleClearDefenderQuarantine,
    clearTelemetryLogs: handleClearTelemetryLogs,
    restartTaskScheduler: handleRestartTaskScheduler,
    clearSetupLogs: handleClearSetupLogs,
    clearWULogs: handleClearWULogs,
    clearDWriteCache: handleClearDWriteCache,
    restartWscsvc: handleRestartWscsvc,
    clearDiagCache: handleClearDiagCache,
    resetTaskbarToolbars: handleResetTaskbarToolbars,
    clearWMPCache: handleClearWMPCache,
    resetSearchApp: handleResetSearchApp,
    clearDeliveryOptCache: handleClearDeliveryOptCache,
    enableGameMode: handleEnableGameMode,
    resetPhotosApp: handleResetPhotosApp,
    resetSnippingTool: handleResetSnippingTool,
    resetCalculator: handleResetCalculator,
    resetStickyNotes: handleResetStickyNotes,
    resetTerminal: handleResetTerminal,
    enableUltimatePerformance: handleEnableUltimatePerformance,
    disableUsbSelectiveSuspend: handleDisableUsbSelectiveSuspend,
    disablePcieLspm: handleDisablePcieLspm,
    generateBatteryReport: handleGenerateBatteryReport,
    clearPagefileOnShutdown: handleClearPagefileOnShutdown,
    rebuildPerfCounters: handleRebuildPerfCounters,
    disableVbs: handleDisableVbs,
    disableWebSearch: handleDisableWebSearch,
    resetSecPol: handleResetSecPol,
    disableBackgroundApps: handleDisableBackgroundApps,
    disableTelemetry: handleDisableTelemetry,
    enableVerboseStatus: handleEnableVerboseStatus,
    disableUac: handleDisableUac,
    takeOwnership: handleTakeOwnership,
    removeTakeOwnership: handleRemoveTakeOwnership,
    createRestorePoint: handleCreateRestorePoint,
    netReset: handleNetReset,
    masterRepair: handleMasterRepair,
    ultimatePower: handleUltimatePower,
    wifiExport: handleWifiExport,
    driverUpdate: handleDriverUpdate,
    pauseUpdate: handlePauseUpdate,
    deliveryOptimization: handleDeliveryOptimization,
    updateReset: handleUpdateReset,
    darkMode: handleDarkMode,
    classicMenu: handleClassicMenu,
    tcpPing: handleTcpPing,
    winPurify: handleWinPurify,
    uwpPurge: handleUwpPurge,
    appRepair: handleAppRepair,
    sfc: handleSfc,
    dism: handleDism,
    gpedit: handleGpedit,
    advancedSharing: handleAdvancedSharing,
    pathProtection: handlePathProtection,
    passwordSharing: handlePasswordSharing,
    repairServices: handleRepairServices,
    accountPreset: handleAccountPreset,
    logonFix: handleLogonFix,
    msaClean: handleMsaClean,
    adminAccount: handleAdminAccount,
    energyRec: handleEnergyRec,
    godMode: handleGodMode,
    smartAppControl: handleSmartAppControl,
    notificationsGlobal: handleNotificationsGlobal,
    hiddenNotificationTray: handleHiddenNotificationTray,
    lockScreenNotifications: handleLockScreenNotifications,
    notificationSound: handleNotificationSound,
    windowsTipNotifications: handleWindowsTipNotifications,
    actionCenter: handleActionCenter,
    focusAssist: handleFocusAssist,
    guestAccount: handleGuestAccount,
    pingIpScan: handlePingIpScan,
    disableFirstLogonAnimation: handleDisableFirstLogonAnimation,
    captureWim: handleCaptureWim,
    applyWim: handleApplyWim,
    formatPartition: handleFormatPartition,
    defenderScan: handleDefenderScan,
    fastStartup: handleFastStartup,
    disableFastStartup: handleDisableFastStartup,
    fixWinRE: handleFixWinRE,
    storeUpdateBlock: handleStoreUpdateBlock,
    visualEffects: handleVisualEffects,
    disableSmb1: handleDisableSmb1,
    skipLockScreen: handleSkipLockScreen,
    disableIndexer: handleDisableIndexer,
    fixSleepWakeBug: handleFixSleepWakeBug,
    enableMinidump: handleEnableMinidump
  };

  const currentHelpData = lang === 'KO' ? HELP_DATA : HELP_DATA_EN;

  const executeHandler = async (key: string, options?: ExecuteFixOptions): Promise<boolean> => {
    if (actionLockRef.current) return false;
    const runtimeCtx = getRuntimeScanContext(targetDrive);
    const contextualSpec = getContextualFixCommandSpec(key, runtimeCtx);
    const catalogFallback = FIX_COMMAND_CATALOG[key];

    if (runtimeCtx.isLive && runtimeCtx.isOfflineTarget && contextualSpec && !contextualSpec.offlineSupported) {
      const endTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const itemTitle = currentHelpData[key]?.title || key;
      const offlineBlockMsg =
        lang === 'KO'
          ? `${runtimeCtx.targetDrive} 오프라인/WinPE 대상에서는 실행 중인 서비스·레지스트리·시스템 정책 변경('${itemTitle}')이 제한됩니다. 해당 Windows(${runtimeCtx.targetDrive})로 부팅한 뒤 실행해 주세요.`
          : `'${itemTitle}' requires a booted Windows OS and is blocked on offline target ${runtimeCtx.targetDrive} (WinPE/Multi-Boot) to protect the active host.`;
      setFixStatus(key, { status: 'error', timestamp: endTime, message: offlineBlockMsg });
      recordFixExecutionFailure({
        fixKey: key,
        error: offlineBlockMsg,
        commandText: contextualSpec?.cmd,
        shell: 'action',
        isAdmin: useAppStore.getState().isAdmin,
        isWinPE: runtimeCtx.isWinPE,
        isOfflineTarget: runtimeCtx.isOfflineTarget,
        targetDrive: runtimeCtx.targetDrive
      });
      setStatusBanner({
        id: `${key}-${Date.now()}`,
        fixKey: key,
        title: itemTitle,
        message: offlineBlockMsg,
        type: 'error',
        timestamp: endTime
      });
      return false;
    }

    const handler =
      contextualSpec && (contextualSpec.offlineSupported || !runtimeCtx.isOfflineTarget)
        ? () =>
            runSystemAction(
              contextualSpec.actionId,
              runtimeCtx.isOfflineTarget
                ? { cmd: contextualSpec.cmd, targetDrive: runtimeCtx.targetDrive }
                : { cmd: contextualSpec.cmd },
              lang === 'KO' ? contextualSpec.loadingKo : contextualSpec.loadingEn
            )
        : handlers[key] ||
          (catalogFallback
            ? () =>
                runSystemAction(
                  catalogFallback.actionId,
                  { cmd: catalogFallback.cmd },
                  lang === 'KO' ? catalogFallback.loadingKo : catalogFallback.loadingEn
                )
            : undefined);
    if (!handler) return false;

    actionLockRef.current = true;
    const item = currentHelpData[key];
    const itemTitle = item?.title || key;
    const startTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    setActiveActionKey(key);
    setFixStatus(key, { status: 'running', timestamp: startTime });
    setStatusBanner({
      id: `${key}-${Date.now()}`,
      fixKey: key,
      title: itemTitle,
      message: lang === 'KO' ? '요청한 해결 작업을 시스템에서 실행 중입니다...' : 'Executing selected system fix...',
      type: 'running',
      timestamp: startTime
    });

    try {
      pendingActionPromiseRef.current = null;
      const directRes = await handler();
      const res = directRes ?? (pendingActionPromiseRef.current ? await pendingActionPromiseRef.current : undefined);
      const endTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const hasResultObj = res && typeof res === 'object' && 'success' in res;
      const outcome = resolveFixExecutionResult(res, {
        allowVoidSuccess: options?.sourceOverride !== 'auto_scan'
      });
      const succeeded = outcome.succeeded;
      const resOutput = hasResultObj && typeof res.output === 'string' ? res.output : undefined;

      if (succeeded) {
        if (
          typeof window !== 'undefined' &&
          ['flushDNS', 'resetNetwork', 'restartNetAdapters', 'resetWinHTTPProxy', 'resetNetworkProfiles', 'fixNetworkIcon', 'fixAutoTuning', 'setNetworkPrivate', 'clearARP'].includes(key)
        ) {
          window.dispatchEvent(new CustomEvent('ahbi-network-restored', { detail: { fixKey: key } }));
        }
        const needsReboot = doesFixRequireReboot(key, resOutput);
        clearFixExecutionFailure(key);
        await recordFixAppliedBaselineAndPersist(key);
        setFixStatus(key, { status: 'success', timestamp: endTime });
        setStatusBanner({
          id: `${key}-${Date.now()}`,
          fixKey: key,
          title: itemTitle,
          message: needsReboot
            ? (lang === 'KO'
                ? '작업이 완료되었습니다. 변경 사항을 완전히 반영하려면 시스템 재부팅이 필요합니다.'
                : 'Completed successfully. System reboot is required to finalize changes.')
            : (lang === 'KO'
                ? '작업이 정상적으로 완료되었습니다. 문제가 지속되면 기술 가이드를 확인하세요.'
                : 'Completed successfully. Open Guide if you need follow-up steps.'),
          type: needsReboot ? 'warning' : 'success',
          timestamp: endTime,
          needsReboot
        });

        if (needsReboot && !options?.skipAutoRebootPrompt) {
          const titles = getFixDisplayTitles(key);
          const source: RebootResumeSource =
            options?.sourceOverride || (featureTab === 'delivery' || featureTab === 'server_inbox' ? 'manual' : featureTab);
          const affectedDomains = getAffectedDomainsForFix(key);
          const session = createRebootResumeSession({
            source,
            featureTab:
              affectedDomains.length > 0 || featureTab === 'delivery' || featureTab === 'server_inbox'
                ? 'auto_scan'
                : featureTab,
            targetDrive,
            selectedDomains: affectedDomains.length > 0 ? affectedDomains : undefined,
            scanDepth: 'deep',
            beforeCount: affectedDomains.length > 0 ? 1 : 0,
            beforeScore: 100,
            completedFixes: [
              {
                fixKey: key,
                titleKo: titles.titleKo,
                titleEn: titles.titleEn,
                succeeded: true,
                needsReboot: true,
                finishedAt: new Date().toISOString()
              }
            ],
            beforeIssues: [
              {
                id: `catalog_${key}`,
                domain: affectedDomains[0] || 'integrity_disk',
                severity: 'warning',
                titleKo: titles.titleKo,
                titleEn: titles.titleEn,
                recommendedFixKey: key,
                needsReboot: true,
                safeToBatch: false,
                estimatedSec: 10
              }
            ],
            shouldVerifyRescan: affectedDomains.length > 0
          });
          void persistResumeSessionToDisk(session);
          setPendingRebootNotice(session);
          if (onRebootRequired) onRebootRequired();
          openModal('REBOOT_GUIDANCE', { session });
        }
        return true;
      } else {
        const errMsg =
          outcome.errorMessage ||
          res?.error ||
          (lang === 'KO' ? '권한 부족 또는 시스템 정책으로 인해 실패했습니다.' : 'Action failed due to permissions or policy.');
        recordFixExecutionFailure({
          fixKey: key,
          error: errMsg,
          output: resOutput,
          exitCode: outcome.exitCode ?? (hasResultObj && typeof (res as any).exitCode === 'number' ? (res as any).exitCode : null),
          commandText: contextualSpec?.cmd || catalogFallback?.cmd,
          isAdmin: useAppStore.getState().isAdmin,
          isWinPE: runtimeCtx.isWinPE,
          isOfflineTarget: runtimeCtx.isOfflineTarget,
          targetDrive: runtimeCtx.targetDrive
        });
        setFixStatus(key, { status: 'error', timestamp: endTime, message: errMsg });
        setStatusBanner({
          id: `${key}-${Date.now()}`,
          fixKey: key,
          title: itemTitle,
          message: errMsg,
          type: 'error',
          timestamp: endTime
        });
        return false;
      }
    } catch (err) {
      const endTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const errMsg = err instanceof Error ? err.message : String(err);
      recordFixExecutionFailure({
        fixKey: key,
        error: errMsg,
        commandText: contextualSpec?.cmd || catalogFallback?.cmd,
        isAdmin: useAppStore.getState().isAdmin,
        isWinPE: runtimeCtx.isWinPE,
        isOfflineTarget: runtimeCtx.isOfflineTarget,
        targetDrive: runtimeCtx.targetDrive
      });
      setFixStatus(key, { status: 'error', timestamp: endTime, message: errMsg });
      setStatusBanner({
        id: `${key}-${Date.now()}`,
        fixKey: key,
        title: itemTitle,
        message: errMsg,
        type: 'error',
        timestamp: endTime
      });
      return false;
    } finally {
      pendingActionPromiseRef.current = null;
      actionLockRef.current = false;
      setActiveActionKey(null);
    }
  };

  const executeHandlerRef = React.useRef(executeHandler);
  executeHandlerRef.current = executeHandler;

  React.useEffect(() => {
    const onRunBuiltinFix = (e: CustomEvent<{ fixKey?: string }>) => {
      const fixKey = e.detail?.fixKey;
      if (fixKey) {
        void executeHandlerRef.current(fixKey);
      }
    };
    const onBaselineReset = (e: CustomEvent<RemediationBaselineResetDetail>) => {
      if (e.detail?.rescanFull) {
        handleSelectFeatureTab('auto_scan');
      }
    };
    window.addEventListener('ahbi-run-builtin-fix' as any, onRunBuiltinFix);
    window.addEventListener(REMEDIATION_BASELINE_RESET_EVENT as any, onBaselineReset);
    return () => {
      window.removeEventListener('ahbi-run-builtin-fix' as any, onRunBuiltinFix);
      window.removeEventListener(REMEDIATION_BASELINE_RESET_EVENT as any, onBaselineReset);
    };
  }, [handleSelectFeatureTab]);

  const categoryMap: Record<string, string> = {
    'REPAIR': 'Shield',
    'POWER': 'Power',
    'UPDATES': 'Refresh',
    'THEMES': 'Monitor',
    'CLEAN': 'Trash',
    'SHARING': 'Globe',
    'ACCOUNTS': 'User',
    'DISK': 'HardDrive',
    'NETWORK': 'Signal',
    'SYSTEM': 'Settings'
  };

  const categoryLabels: Record<string, { KO: string; EN: string }> = {
    'REPAIR': { KO: '시스템 복구 & 진단', EN: 'System Care & Repair' },
    'NETWORK': { KO: '네트워크 & 인터넷 통신', EN: 'Network & Connectivity' },
    'POWER': { KO: '전원 & 배터리 / 절전 모드', EN: 'Power & Sleep Management' },
    'CLEAN': { KO: '캐시 & 정크 파일 청소', EN: 'Cache & Junk Cleanup' },
    'SYSTEM': { KO: '윈도우 시스템 & 셸 환경', EN: 'Windows System & Shell' },
    'THEMES': { KO: '디스플레이 & 시각 효과', EN: 'Display & Visual Effects' },
    'UPDATES': { KO: '윈도우 업데이트 제어', EN: 'Windows Updates' },
    'SHARING': { KO: '공유 & 원격 제어 권한', EN: 'Sharing & Remote Access' },
    'ACCOUNTS': { KO: '사용자 계정 & 보안 정책', EN: 'Accounts & Security' },
    'DISK': { KO: '디스크 & 드라이브 관리', EN: 'Disk & Drive Storage' }
  };

  const colorMap: Record<string, string> = {
    'REPAIR': 'emerald',
    'POWER': 'amber',
    'UPDATES': 'blue',
    'THEMES': 'purple',
    'CLEAN': 'rose',
    'SHARING': 'indigo',
    'ACCOUNTS': 'slate',
    'DISK': 'cyan',
    'NETWORK': 'blue',
    'SYSTEM': 'slate'
  };

  const categoryStyleMap: Record<string, { indicator: string; text: string }> = {
    REPAIR: { indicator: 'bg-emerald-500', text: isLight ? 'text-emerald-700' : 'text-emerald-400' },
    NETWORK: { indicator: 'bg-blue-500', text: isLight ? 'text-blue-700' : 'text-blue-400' },
    POWER: { indicator: 'bg-amber-500', text: isLight ? 'text-amber-700' : 'text-amber-400' },
    CLEAN: { indicator: 'bg-rose-500', text: isLight ? 'text-rose-700' : 'text-rose-400' },
    SYSTEM: { indicator: 'bg-slate-400', text: isLight ? 'text-slate-800' : 'text-slate-200' },
    THEMES: { indicator: 'bg-purple-500', text: isLight ? 'text-purple-700' : 'text-purple-400' },
    UPDATES: { indicator: 'bg-sky-500', text: isLight ? 'text-sky-700' : 'text-sky-400' },
    SHARING: { indicator: 'bg-indigo-500', text: isLight ? 'text-indigo-700' : 'text-indigo-400' },
    ACCOUNTS: { indicator: 'bg-teal-500', text: isLight ? 'text-teal-700' : 'text-teal-400' },
    DISK: { indicator: 'bg-cyan-500', text: isLight ? 'text-cyan-700' : 'text-cyan-400' }
  };

  const categories = ["REPAIR", "NETWORK", "POWER", "CLEAN", "SYSTEM", "THEMES", "UPDATES", "SHARING", "ACCOUNTS", "DISK"];

  const toggleCategory = (cat: string) => {
    setExpandedCategories(prev => ({
      ...prev,
      [cat]: !prev[cat]
    }));
  };

  const expandAll = () => {
    const allExpanded: Record<string, boolean> = {};
    categories.forEach(cat => { allExpanded[cat] = true; });
    setExpandedCategories(allExpanded);
  };

  const collapseAll = () => {
    const allCollapsed: Record<string, boolean> = {};
    categories.forEach(cat => { allCollapsed[cat] = false; });
    setExpandedCategories(allCollapsed);
  };

  const handleJumpToCategory = (category: string) => {
    handleSelectFeatureTab('catalog');
    setSelectedCategory(category);
    setSearchQuery('');
    setExpandedCategories(prev => ({ ...prev, [category]: true }));
    setTimeout(() => {
      const el = document.getElementById('fixes-catalog-section');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  };

  const allHelpEntries = (Object.entries(currentHelpData) as [string, any][])
    .filter(([key]) => handlers[key]);

  const filteredEntries = allHelpEntries.filter(([key, item]) => {
    if (selectedCategory !== 'ALL' && item.category !== selectedCategory) {
      return false;
    }
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const titleMatch = (item.title || '').toLowerCase().includes(q);
    const descMatch = (item.description || '').toLowerCase().includes(q);
    const techMatch = (item.technicalDetail || '').toLowerCase().includes(q);
    const catMatch = (item.category || '').toLowerCase().includes(q);
    const keyMatch = key.toLowerCase().includes(q);
    return titleMatch || descMatch || techMatch || catMatch || keyMatch;
  });

  const wizardCategories = React.useMemo(() => {
    const set = new Set<string>();
    wizardIssues.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [wizardIssues]);

  const filteredWizardIssues = React.useMemo(
    () => searchWizardIssues(wizardIssues, searchQuery, selectedCategory, wizardCategoryFilter),
    [wizardIssues, searchQuery, selectedCategory, wizardCategoryFilter]
  );

  const visibleBuiltinEntries = catalogSourceFilter === 'wizard' ? [] : filteredEntries;
  const visibleWizardEntries = catalogSourceFilter === 'builtin' ? [] : filteredWizardIssues;
  const totalVisibleCatalogCount = visibleBuiltinEntries.length + visibleWizardEntries.length;

  const validFavoriteKeys = favoriteFixIds.filter((k) => Boolean(handlers[k] && currentHelpData[k]));
  const validRecentKeys = recentFixIds.filter((k) => Boolean(handlers[k] && currentHelpData[k]) && !validFavoriteKeys.includes(k));
  const quickAccessCount = validFavoriteKeys.length + validRecentKeys.length;

  const featureTabs: {
    id: ExtraFeatureTab;
    labelKo: string;
    labelEn: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    {
      id: 'auto_scan',
      labelKo: '자동 오류 스캔',
      labelEn: 'Auto-Scan',
      icon: <ScanSearch className="w-4 h-4 shrink-0" />
    },
    {
      id: 'wizard',
      labelKo: '증상별 마법사',
      labelEn: 'Symptom Wizard',
      icon: <Compass className="w-4 h-4 shrink-0" />
    },
    {
      id: 'catalog',
      labelKo: '전체 오류 해결',
      labelEn: 'All Fixes',
      icon: <Wrench className="w-4 h-4 shrink-0" />,
      count: allHelpEntries.length + wizardIssues.length
    },
    {
      id: 'favorites',
      labelKo: '즐겨찾기 · 최근',
      labelEn: 'Favorites & Recent',
      icon: <Star className="w-4 h-4 shrink-0" />,
      count: quickAccessCount > 0 ? quickAccessCount : undefined
    },
    {
      id: 'delivery',
      labelKo: '출고 검수서',
      labelEn: 'Delivery Report',
      icon: <ClipboardCheck className="w-4 h-4 shrink-0" />
    },
    {
      id: 'server_inbox',
      labelKo: '수신함 · 인쇄',
      labelEn: 'Inbox & Print',
      icon: <Server className="w-4 h-4 shrink-0" />
    }
  ];

  return (
    <div className="space-y-5">
      {/* Feature Tabs Navigation + Persistent Quick Accessibility Controls */}
      <div
        className={`p-2.5 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 ${
          isLight ? 'bg-white border-slate-200' : 'bg-slate-900/80 border-white/10'
        }`}
      >
        <div
          role="tablist"
          aria-label={lang === 'KO' ? '기능별 작업 탭' : 'Feature Tabs'}
          className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1"
        >
          {featureTabs.map((tab) => {
            const isSelected = featureTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`feature-tab-${tab.id}`}
                aria-selected={isSelected}
                aria-controls={`feature-panel-${tab.id}`}
                onClick={() => handleSelectFeatureTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-600 text-white'
                    : isLight
                    ? 'text-slate-700 hover:bg-slate-100'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{lang === 'KO' ? tab.labelKo : tab.labelEn}</span>
                {tab.count !== undefined && (
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      isSelected ? 'text-indigo-100' : isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    · {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Always-accessible Language / Guide / Contrast Controls */}
        <div className="flex items-center gap-1.5 flex-wrap justify-end">
          <button
            type="button"
            onClick={() => setLang(lang === 'KO' ? 'EN' : 'KO')}
            aria-label={lang === 'KO' ? '언어 전환' : 'Switch language'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              isLight ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-indigo-400" />
            <span>{lang === 'KO' ? '한국어 / EN' : 'EN / 한국어'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsHelpMode((prev) => !prev)}
            aria-pressed={isHelpMode}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              isHelpMode
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : isLight
                ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{lang === 'KO' ? '도움말 모드' : 'Guide Mode'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHighContrast(!highContrast)}
            aria-pressed={highContrast}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              highContrast
                ? 'bg-amber-500 border-amber-400 text-slate-950'
                : isLight
                ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Contrast className="w-3.5 h-3.5" />
            <span>{lang === 'KO' ? '고대비' : 'Contrast'}</span>
          </button>
        </div>
      </div>

      {/* Post-Reboot Continuation Status Card */}
      {activeResumeSession && (activeResumeSession.status === 'resumed' || activeResumeSession.status === 'completed') && (
        <div
          role="status"
          aria-live="polite"
          className={`px-4 py-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
            activeResumeSession.status === 'resumed'
              ? isLight
                ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                : 'bg-indigo-950/35 border-indigo-500/35 text-indigo-100'
              : isLight
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-emerald-950/35 border-emerald-500/35 text-emerald-100'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {activeResumeSession.status === 'resumed' ? (
              <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeResumeSession.status === 'resumed'
                      ? (lang === 'KO' ? '재부팅 후 자동 복귀 · 이어서 작업 진행 중' : 'Resumed After Reboot · Continuing Workflow')
                      : (lang === 'KO' ? '재부팅 후 이어서 작업 및 검증 완료' : 'Post-Reboot Continuation Complete')}
                  </span>
                </span>
                <span className={`font-mono tabular-nums font-normal ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  · {lang === 'KO'
                    ? `사전 적용 ${activeResumeSession.appliedBeforeRebootCount}건${
                        (activeResumeSession.resumedAppliedCount || 0) > 0
                          ? ` + 후속 적용 ${activeResumeSession.resumedAppliedCount}건`
                          : ''
                      }`
                    : `Pre-reboot ${activeResumeSession.appliedBeforeRebootCount}${
                        (activeResumeSession.resumedAppliedCount || 0) > 0
                          ? ` + Resumed ${activeResumeSession.resumedAppliedCount}`
                          : ''
                      }`}
                </span>
              </div>
              {activeResumeSession.completedFixes.length > 0 && (
                <p className={`text-[11px] truncate ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  {lang === 'KO' ? '재부팅 전 반영 항목: ' : 'Finalized fixes: '}
                  {activeResumeSession.completedFixes
                    .map((f) => (lang === 'KO' ? f.titleKo : f.titleEn))
                    .join(', ')}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {postRebootCollection?.active && (
              <button
                type="button"
                onClick={() => openModal('POST_REBOOT_COLLECTION')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 min-h-[30px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-white border-indigo-300 text-indigo-800 hover:bg-indigo-50'
                    : 'bg-indigo-500/15 border-indigo-400/40 text-indigo-200 hover:bg-indigo-500/25'
                }`}
              >
                <ScanSearch className="w-3.5 h-3.5" />
                <span>{lang === 'KO' ? '오류 수집 현황 창 보기' : 'Show Collection Window'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveResumeSession(null);
                setPostRebootCollection(null);
                void clearDiskResumeSession();
              }}
              aria-label={lang === 'KO' ? '안내 닫기' : 'Dismiss'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <X className="w-3.5 h-3.5" />
              <span>{lang === 'KO' ? '닫기' : 'Dismiss'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Tab 1: Automated 4-Domain Windows Diagnostics & Self-Healing Panel (mounted to preserve scan/rescan state) */}
      <div
        role="tabpanel"
        id="feature-panel-auto_scan"
        aria-labelledby="feature-tab-auto_scan"
        hidden={featureTab !== 'auto_scan'}
      >
        <AutoDiagnosticsPanel
          lang={lang}
          isLight={isLight}
          isExecuting={isExecuting}
          onExecuteFix={executeHandler}
          onCreateRestorePoint={createRestorePoint}
          onRebootRequired={onRebootRequired}
          onShowHelp={onShowHelp}
          onReportChange={setLatestScanReport}
        />
      </div>

      {/* Tab 2: Interactive 3-Step Symptom Triage Wizard (mounted to preserve wizard progress) */}
      <div
        role="tabpanel"
        id="feature-panel-wizard"
        aria-labelledby="feature-tab-wizard"
        hidden={featureTab !== 'wizard'}
      >
        <SymptomWizardPanel
          lang={lang}
          isLight={isLight}
          isExecuting={isExecuting}
          activeActionKey={activeActionKey}
          favoriteFixIds={favoriteFixIds}
          fixStatusMap={fixStatusMap}
          onToggleFavorite={toggleFavoriteFix}
          onExecuteFix={executeHandler}
          onShowHelp={onShowHelp}
          onJumpToCategory={handleJumpToCategory}
        />
      </div>

      {/* Tab 3: Full 170+ Search & Category Catalog */}
      {featureTab === 'catalog' && (
        <div
          role="tabpanel"
          id="feature-panel-catalog"
          aria-labelledby="feature-tab-catalog"
          className="space-y-5"
        >
          {/* Search & Layout Filter Toolbar */}
          <div className={`p-5 rounded-2xl border space-y-4 ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900/75 border-white/10'}`}>
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              {/* Search Input with '/' shortcut hint */}
              <div className="relative flex-1">
                <SYSTEM_ICONS.Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && searchQuery) {
                      setSearchQuery('');
                    }
                  }}
                  aria-label={lang === 'KO' ? '오류 해결 도구 및 코드 검색' : 'Search fix tools & error codes'}
                  placeholder={lang === 'KO' ? '오류 코드(0x80070002), BSOD, 증상 키워드 검색 (단축키 /)...' : 'Search error codes, BSOD, or symptoms (Press /)...'}
                  className={`w-full pl-10 pr-10 py-2.5 min-h-[42px] rounded-xl border text-xs md:text-sm font-medium outline-none transition-colors ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white'
                      : 'bg-slate-950/70 border-white/15 text-white placeholder:text-slate-400 focus:border-indigo-400'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={lang === 'KO' ? '검색어 지우기' : 'Clear search'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
                    title={lang === 'KO' ? '검색어 지우기' : 'Clear search'}
                  >
                    <SYSTEM_ICONS.Close className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Source Filter + Layout & Sync Controls (Expert Mode) */}
              {isExpertMode && (
              <div className="flex flex-wrap items-center gap-2">
                {/* Unified Source Filter */}
                <div className={`flex items-center p-0.5 rounded-xl border ${
                  isLight ? 'bg-slate-50 border-slate-300' : 'bg-white/5 border-white/15'
                }`}>
                  {(
                    [
                      { id: 'all', ko: '전체 통합', en: 'Unified' },
                      { id: 'builtin', ko: '내장 복구', en: 'Built-in' },
                      { id: 'wizard', ko: '수집 가이드', en: 'KB Guides' }
                    ] as const
                  ).map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      aria-pressed={catalogSourceFilter === src.id}
                      onClick={() => {
                        setCatalogSourceFilter(src.id);
                        if (src.id !== 'wizard') setWizardCategoryFilter('ALL');
                      }}
                      className={`px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        catalogSourceFilter === src.id
                          ? 'bg-indigo-600 text-white'
                          : isLight
                          ? 'text-slate-700 hover:bg-slate-200/70'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      {lang === 'KO' ? src.ko : src.en}
                    </button>
                  ))}
                </div>

                {/* 2-Col / 3-Col Segmented Control */}
                <div className={`flex items-center p-0.5 rounded-xl border ${
                  isLight ? 'bg-slate-50 border-slate-300' : 'bg-white/5 border-white/15'
                }`}>
                  <button
                    type="button"
                    aria-pressed={cardColumns === 2}
                    onClick={() => {
                      setCardColumns(2);
                      safeStorage.setItem('ahbiyout_misc_card_columns', '2');
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      cardColumns === 2
                        ? 'bg-indigo-600 text-white'
                        : isLight
                        ? 'text-slate-700 hover:bg-slate-200/70'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>{lang === 'KO' ? '2열' : '2-Col'}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={cardColumns === 3}
                    onClick={() => {
                      setCardColumns(3);
                      safeStorage.setItem('ahbiyout_misc_card_columns', '3');
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      cardColumns === 3
                        ? 'bg-indigo-600 text-white'
                        : isLight
                        ? 'text-slate-700 hover:bg-slate-200/70'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Columns3 className="w-3.5 h-3.5" />
                    <span>{lang === 'KO' ? '3열' : '3-Col'}</span>
                  </button>
                </div>

                {catalogSourceFilter !== 'wizard' && (
                  <>
                    <button
                      type="button"
                      onClick={expandAll}
                      className={`px-3 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        isLight ? 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-slate-800' : 'bg-white/5 border-white/15 hover:bg-white/10 text-slate-200'
                      }`}
                    >
                      {lang === 'KO' ? '모두 펼치기' : 'Expand All'}
                    </button>
                    <button
                      type="button"
                      onClick={collapseAll}
                      className={`px-3 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        isLight ? 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-slate-800' : 'bg-white/5 border-white/15 hover:bg-white/10 text-slate-200'
                      }`}
                    >
                      {lang === 'KO' ? '모두 접기' : 'Collapse All'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={knowledgeStatus === 'syncing'}
                  onClick={() => void syncKnowledge(true)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 ${
                    isLight ? 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-slate-800' : 'bg-white/5 border-white/15 hover:bg-white/10 text-slate-200'
                  }`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${knowledgeStatus === 'syncing' ? 'animate-spin text-indigo-400' : ''}`} />
                  <span>{knowledgeStatus === 'syncing' ? (lang === 'KO' ? '동기화 중...' : 'Syncing...') : (lang === 'KO' ? '지식베이스 동기화' : 'Sync KB')}</span>
                </button>
              </div>
              )}
            </div>

            {/* Category Filter Bar + Knowledge Base Sync Metadata */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {catalogSourceFilter === 'wizard' ? (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={lang === 'KO' ? '수집 가이드 카테고리' : 'Guide category filter'}>
                  <button
                    type="button"
                    aria-pressed={wizardCategoryFilter === 'ALL'}
                    onClick={() => setWizardCategoryFilter('ALL')}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      wizardCategoryFilter === 'ALL'
                        ? 'bg-emerald-600 text-white'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {lang === 'KO' ? `전체 가이드 (${wizardIssues.length})` : `All Guides (${wizardIssues.length})`}
                  </button>
                  {wizardCategories.map((wCat) => {
                    const cnt = wizardIssues.filter((i) => i.category === wCat).length;
                    const active = wizardCategoryFilter === wCat;
                    return (
                      <button
                        key={wCat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setWizardCategoryFilter(wCat)}
                        className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : isLight
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <span>{wCat}</span>
                        <span className="ml-1.5 text-[11px] opacity-75 font-mono tabular-nums">{cnt}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={lang === 'KO' ? '카테고리 필터' : 'Category filter'}>
                  <button
                    type="button"
                    aria-pressed={selectedCategory === 'ALL'}
                    onClick={() => setSelectedCategory('ALL')}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      selectedCategory === 'ALL'
                        ? 'bg-indigo-600 text-white'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {lang === 'KO' ? `전체 (${allHelpEntries.length})` : `All (${allHelpEntries.length})`}
                  </button>
                  {categories.map(cat => {
                    const catCount = allHelpEntries.filter(([_, item]) => item.category === cat).length;
                    if (catCount === 0) return null;
                    const isSelected = selectedCategory === cat;
                    const labelObj = categoryLabels[cat];
                    const shortTitle = labelObj ? (lang === 'KO' ? labelObj.KO.split('&')[0].trim() : cat) : cat;

                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : isLight
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <span>{shortTitle}</span>
                        <span className="ml-1.5 text-[11px] opacity-75 font-mono tabular-nums">{catCount}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums whitespace-nowrap ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {isExpertMode && (
                  <>
                <span>
                  {lang === 'KO'
                    ? `지식베이스 ${wizardIssues.length}건 · ${
                        knowledgeStatus === 'syncing'
                          ? '동기화 중'
                          : knowledgeSourceMode === 'remote'
                          ? `온라인 최신${lastSyncDelta?.mirrorUsed === 'pages_mirror' ? '(미러)' : ''}${lastSyncDelta && lastSyncDelta.added > 0 ? ` (+${lastSyncDelta.added})` : ''}`
                          : pendingDeferredSync
                          ? (deferredReason === 'offline'
                              ? '오프라인 · 연결 시 자동 재시도'
                              : '대기 중 · 백그라운드 자동 재동기화')
                          : knowledgeSourceMode === 'cache'
                          ? '오프라인 캐시'
                          : '기본 시드'
                      }`
                    : `KB ${wizardIssues.length} · ${
                        knowledgeStatus === 'syncing'
                          ? 'Syncing'
                          : knowledgeSourceMode === 'remote'
                          ? `Online synced${lastSyncDelta?.mirrorUsed === 'pages_mirror' ? ' (Mirror)' : ''}${lastSyncDelta && lastSyncDelta.added > 0 ? ` (+${lastSyncDelta.added})` : ''}`
                          : pendingDeferredSync
                          ? (deferredReason === 'offline'
                              ? 'Offline · Auto-sync queued'
                              : 'Deferred · Auto-retry queued')
                          : knowledgeSourceMode === 'cache'
                          ? 'Offline cache'
                          : 'Built-in seed'
                      }`}
                </span>
                {knowledgeLastSyncedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(knowledgeLastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </>
                )}
                {pendingDeferredSync && nextRetryAt && knowledgeStatus !== 'syncing' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {lang === 'KO'
                        ? `재시도 ${new Date(nextRetryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                        : `Retry ${new Date(nextRetryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                  </>
                )}
                <span>{lang === 'KO' ? `표시 중 ${totalVisibleCatalogCount}개` : `Showing ${totalVisibleCatalogCount}`}</span>
              </div>
            </div>
          </div>

          {/* Collected Windows Fix Wizard Knowledge Base Section (visible on search, KB filter, or compact preview) */}
          {catalogSourceFilter !== 'builtin' && (visibleWizardEntries.length > 0 || catalogSourceFilter === 'wizard') && (
            <section
              aria-label={lang === 'KO' ? '수집된 오류 해결 가이드' : 'Collected Troubleshooting Guides'}
              className={`${isLight ? 'bg-white border-slate-200' : 'bg-slate-900/55 border-white/10'} border rounded-2xl p-5 sm:p-6 space-y-5 transition-colors`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${isLight ? 'bg-emerald-600 text-white' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'}`}>
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className={`text-base font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {lang === 'KO'
                        ? `수집된 오류 해결 가이드 · Windows Fix Wizard (${visibleWizardEntries.length}건)`
                        : `Collected Guides · Windows Fix Wizard (${visibleWizardEntries.length})`}
                    </h3>
                    <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {pendingDeferredSync && knowledgeStatus !== 'syncing'
                        ? (lang === 'KO'
                            ? '현재 오프라인/지연 상태로 로컬 가이드가 표시 중이며, 인터넷 연결이 감지되면 백그라운드에서 자동으로 최신 가이드를 동기화합니다.'
                            : 'Showing local cache/seed guides while offline; latest guides will sync automatically once internet connects.')
                        : (lang === 'KO'
                            ? '오류 코드·블루스크린별 해결 절차와 스크립트 미리보기를 확인하고, 연결된 내장 안전 복구를 바로 실행할 수 있습니다.'
                            : 'Inspect step-by-step guides, read-only command previews, and launch linked built-in safe fixes.')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={knowledgeStatus === 'syncing'}
                    onClick={() => void syncKnowledge(true, 'manual')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                      pendingDeferredSync
                        ? isLight
                          ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                          : 'bg-amber-500/15 border-amber-500/35 text-amber-200 hover:bg-amber-500/25'
                        : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                        : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${knowledgeStatus === 'syncing' ? 'animate-spin text-indigo-400' : ''}`} />
                    <span>
                      {knowledgeStatus === 'syncing'
                        ? (lang === 'KO' ? '동기화 중...' : 'Syncing...')
                        : pendingDeferredSync
                        ? (lang === 'KO' ? '연결 확인 및 재동기화' : 'Retry Sync')
                        : (lang === 'KO' ? '지금 동기화' : 'Sync Now')}
                    </span>
                  </button>

                  {catalogSourceFilter === 'all' && !searchQuery.trim() && selectedCategory === 'ALL' && visibleWizardEntries.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setCatalogSourceFilter('wizard')}
                      className={`px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        isLight ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {lang === 'KO' ? `수집 가이드 ${visibleWizardEntries.length}건 전체 보기` : `Browse All ${visibleWizardEntries.length} Guides`}
                    </button>
                  )}
                </div>
              </div>

              {visibleWizardEntries.length === 0 ? (
                <div className={`p-8 text-center rounded-xl border space-y-3 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'}`}>
                  <p className={`text-sm font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    {lang === 'KO' ? '조건에 일치하는 수집 해결 가이드가 없습니다.' : 'No collected guides match your current filter.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(''); setWizardCategoryFilter('ALL'); setSelectedCategory('ALL'); }}
                    className="px-4 py-2 min-h-[38px] bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'KO' ? '필터 초기화' : 'Reset Filters'}
                  </button>
                </div>
              ) : (
                <>
                  <div className={`grid grid-cols-1 ${cardColumns === 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'} gap-3.5`}>
                    {(catalogSourceFilter === 'all' && !searchQuery.trim() && selectedCategory === 'ALL'
                      ? visibleWizardEntries.slice(0, 6)
                      : showAllWizardResults
                      ? visibleWizardEntries
                      : visibleWizardEntries.slice(0, 24)
                    ).map((guide) => {
                      const primaryFixKey = guide.mappedFixKeys.find((k) => Boolean(handlers[k]));
                      const primaryFixItem = primaryFixKey ? currentHelpData[primaryFixKey] : null;
                      return (
                        <div
                          key={guide.id}
                          className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                            isLight ? 'bg-slate-50/70 border-slate-200' : 'bg-slate-950/60 border-white/10'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className={`text-xs font-mono tabular-nums truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              <span>{guide.category}</span>
                              {guide.code && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className={isLight ? 'text-indigo-700 font-semibold' : 'text-indigo-300 font-semibold'}>
                                    {guide.code}
                                  </span>
                                </>
                              )}
                              {guide.windowsVersions.length > 0 && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span>{guide.windowsVersions[guide.windowsVersions.length - 1]}</span>
                                </>
                              )}
                            </div>

                            <h4 className={`text-sm font-bold leading-snug ${isLight ? 'text-slate-900' : 'text-white'}`}>
                              {lang === 'KO' ? guide.title : guide.titleEn}
                            </h4>

                            <p className={`text-xs leading-relaxed line-clamp-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              {lang === 'KO' ? guide.symptoms : guide.symptomsEn}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className={`text-[11px] font-mono tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              {guide.script
                                ? (lang === 'KO' ? '명령 미리보기 포함' : 'Script preview')
                                : (lang === 'KO' ? `${guide.manualSteps.length}단계 가이드` : `${guide.manualStepsEn.length} steps`)}
                            </span>

                            <div className="flex items-center gap-1.5">
                              {primaryFixKey && primaryFixItem && (
                                <button
                                  type="button"
                                  disabled={isExecuting || Boolean(activeActionKey)}
                                  onClick={() => void executeHandler(primaryFixKey)}
                                  title={primaryFixItem.title}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 ${
                                    isLight
                                      ? 'bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                                      : 'bg-white/5 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
                                  }`}
                                >
                                  <Play className="w-3 h-3" />
                                  <span className="truncate max-w-[120px]">{primaryFixItem.title}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  openModal('WIZARD_GUIDE', {
                                    issue: guide,
                                    relatedIssues: [guide],
                                    onExecuteBuiltinFix: executeHandler
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                <span>{lang === 'KO' ? '상세 가이드' : 'Open Guide'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {visibleWizardEntries.length > 24 && (catalogSourceFilter === 'wizard' || searchQuery.trim() || selectedCategory !== 'ALL') && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => setShowAllWizardResults((prev) => !prev)}
                        className={`px-4 py-2 min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                          isLight ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100' : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {showAllWizardResults
                          ? (lang === 'KO' ? '처음 24건만 보기' : 'Show First 24')
                          : (lang === 'KO' ? `나머지 ${visibleWizardEntries.length - 24}건 모두 펼치기` : `Show All ${visibleWizardEntries.length} Guides`)}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* Full 170+ Built-in One-Click Catalog Section */}
          {catalogSourceFilter !== 'wizard' && (
          <section
            id="fixes-catalog-section"
            className={`${isLight ? 'bg-white border-slate-200' : 'bg-slate-900/55 border-white/10'} border rounded-2xl p-5 sm:p-6 space-y-6 transition-colors`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl ${isLight ? 'bg-indigo-600 text-white' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'}`}>
                  <SYSTEM_ICONS.Settings className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-base font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    {lang === 'KO' ? '전체 원클릭 오류 해결 목록' : 'All One-Click Misc Fixes'}
                  </h3>
                  <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    {lang === 'KO'
                      ? '각 카드에서 설명을 바로 읽고 별표(★)로 즐겨찾기에 고정하거나 원클릭으로 실행하세요.'
                      : 'Read descriptions directly on each card, pin favorites with the star button, or run with one click.'}
                  </p>
                </div>
              </div>
            </div>

            {filteredEntries.length === 0 ? (
              <div className={`p-10 text-center rounded-2xl border space-y-3 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-white/10'}`}>
                <SYSTEM_ICONS.Search className="w-9 h-9 text-slate-400 mx-auto" />
                <p className={`text-sm font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  {lang === 'KO' ? `"${searchQuery}"에 일치하는 내장 원클릭 도구가 없습니다.` : `No built-in tools found matching "${searchQuery}".`}
                </p>
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); setSelectedCategory('ALL'); setWizardCategoryFilter('ALL'); }}
                  className="px-4 py-2 min-h-[40px] bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  {lang === 'KO' ? '검색 필터 초기화' : 'Reset Search Filters'}
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                {categories.map(cat => {
                  const catItems = filteredEntries.filter(([_, item]) => item.category === cat);
                  if (catItems.length === 0) return null;

                  const iconName = categoryMap[cat] || 'Activity';
                  const Icon = SYSTEM_ICONS[iconName as keyof typeof SYSTEM_ICONS] || SYSTEM_ICONS.Activity;
                  const color = colorMap[cat] || 'blue';
                  const styleEntry = categoryStyleMap[cat] || { indicator: 'bg-blue-500', text: 'text-blue-400' };
                  const isCatExpanded = searchQuery.trim() ? true : (expandedCategories[cat] ?? true);
                  const labelObj = categoryLabels[cat];
                  const sectionTitle = labelObj ? `${labelObj[lang]} (${cat})` : cat;

                  return (
                    <AccordionSection
                      key={cat}
                      sectionId={`extra-cat-${cat.toLowerCase()}`}
                      title={sectionTitle}
                      count={catItems.length}
                      icon={<Icon className={`w-4 h-4 ${styleEntry.text}`} />}
                      indicatorClass={styleEntry.indicator}
                      textClass={styleEntry.text}
                      isExpanded={isCatExpanded}
                      columnLayout={cardColumns}
                      onToggle={() => toggleCategory(cat)}
                    >
                      {catItems.map(([key, item]) => (
                        <ActionCard
                          key={key}
                          icon={<Icon />}
                          title={item.title}
                          description={item.description}
                          colorClass={color}
                          onClick={() => executeHandler(key)}
                          isLoading={activeActionKey === key}
                          isHelpMode={isHelpMode}
                          onShowHelp={onShowHelp}
                          helpKey={key}
                          winpeReady={item.winpeReady}
                          safeModeReady={item.safeModeReady}
                          lang={lang}
                          isFavorite={favoriteFixIds.includes(key)}
                          onToggleFavorite={toggleFavoriteFix}
                          executionStatus={fixStatusMap[key]}
                          riskLevel={item.riskLevel}
                          isLight={isLight}
                        />
                      ))}
                    </AccordionSection>
                  );
                })}
              </div>
            )}
          </section>
          )}
        </div>
      )}

      {/* Tab 4: Pinned Favorites & Recently Executed Quick Access */}
      {featureTab === 'favorites' && (
        <section
          role="tabpanel"
          id="feature-panel-favorites"
          aria-labelledby="feature-tab-favorites"
          aria-label={lang === 'KO' ? '즐겨찾기 및 최근 실행 항목' : 'Favorites and Recently Run'}
          className={`border rounded-2xl p-6 space-y-6 ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900/65 border-white/10'}`}
        >
          {validFavoriteKeys.length === 0 && validRecentKeys.length === 0 ? (
            <div className={`p-10 text-center rounded-2xl border space-y-4 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/45 border-white/10'}`}>
              <Star className="w-9 h-9 text-amber-400 mx-auto" />
              <div className="space-y-1">
                <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {lang === 'KO' ? '저장된 즐겨찾기 또는 최근 실행 기록이 아직 없습니다' : 'No pinned favorites or recent fixes yet'}
                </h3>
                <p className={`text-xs max-w-md mx-auto ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {lang === 'KO'
                    ? '전체 오류 해결 탭 또는 증상별 마법사에서 별표(★)를 누르거나 작업을 실행하면 이 탭에서 바로 모아볼 수 있습니다.'
                    : 'Star any fix or run an action from All Fixes or Symptom Wizard to see quick shortcuts here.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectFeatureTab('auto_scan')}
                  className="px-4 py-2 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  {lang === 'KO' ? '자동 오류 스캔으로 이동' : 'Go to Auto-Scan'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectFeatureTab('catalog')}
                  className="px-4 py-2 min-h-[40px] bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  {lang === 'KO' ? '전체 오류 해결 둘러보기' : 'Browse All Fixes'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {validFavoriteKeys.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Star className="w-4 h-4 text-amber-500 fill-current" />
                      <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {lang === 'KO' ? '즐겨찾기 고정 항목' : 'Pinned Favorites'}
                      </h3>
                      <span className={`text-xs font-mono tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        · {validFavoriteKeys.length}
                      </span>
                    </div>
                  </div>
                  <div className={`grid grid-cols-1 ${cardColumns === 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'} gap-3.5`}>
                    {validFavoriteKeys.map((key) => {
                      const item = currentHelpData[key];
                      const cat = item.category || 'SYSTEM';
                      const iconName = categoryMap[cat] || 'Activity';
                      const Icon = SYSTEM_ICONS[iconName as keyof typeof SYSTEM_ICONS] || SYSTEM_ICONS.Activity;
                      return (
                        <ActionCard
                          key={`fav-${key}`}
                          icon={<Icon />}
                          title={item.title}
                          description={item.description}
                          colorClass={colorMap[cat] || 'blue'}
                          onClick={() => executeHandler(key)}
                          isLoading={activeActionKey === key}
                          isHelpMode={isHelpMode}
                          onShowHelp={onShowHelp}
                          helpKey={key}
                          winpeReady={item.winpeReady}
                          safeModeReady={item.safeModeReady}
                          lang={lang}
                          isFavorite={true}
                          onToggleFavorite={toggleFavoriteFix}
                          executionStatus={fixStatusMap[key]}
                          riskLevel={item.riskLevel}
                          isLight={isLight}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {validRecentKeys.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <History className={`w-4 h-4 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
                    <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {lang === 'KO' ? '최근 실행한 해결 작업' : 'Recently Run Fixes'}
                    </h3>
                    <span className={`text-xs font-mono tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      · {validRecentKeys.length}
                    </span>
                  </div>
                  <div className={`grid grid-cols-1 ${cardColumns === 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'} gap-3.5`}>
                    {validRecentKeys.map((key) => {
                      const item = currentHelpData[key];
                      const cat = item.category || 'SYSTEM';
                      const iconName = categoryMap[cat] || 'Activity';
                      const Icon = SYSTEM_ICONS[iconName as keyof typeof SYSTEM_ICONS] || SYSTEM_ICONS.Activity;
                      return (
                        <ActionCard
                          key={`recent-${key}`}
                          icon={<Icon />}
                          title={item.title}
                          description={item.description}
                          colorClass={colorMap[cat] || 'blue'}
                          onClick={() => executeHandler(key)}
                          isLoading={activeActionKey === key}
                          isHelpMode={isHelpMode}
                          onShowHelp={onShowHelp}
                          helpKey={key}
                          winpeReady={item.winpeReady}
                          safeModeReady={item.safeModeReady}
                          lang={lang}
                          isFavorite={favoriteFixIds.includes(key)}
                          onToggleFavorite={toggleFavoriteFix}
                          executionStatus={fixStatusMap[key]}
                          riskLevel={item.riskLevel}
                          isLight={isLight}
                        />
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Tab 5: PC Assembly Shop Delivery Inspection & Printable Customer Report */}
      <div
        role="tabpanel"
        id="feature-panel-delivery"
        aria-labelledby="feature-tab-delivery"
        hidden={featureTab !== 'delivery'}
      >
        <DeliveryReportTab
          lang={lang}
          isLight={isLight}
          latestScanReport={latestScanReport}
        />
      </div>

      {/* Tab 6: Streamlined HTTP Report Receiver & Direct A4 Printing */}
      {featureTab === 'server_inbox' && (
        <div
          role="tabpanel"
          id="feature-panel-server_inbox"
          aria-labelledby="feature-tab-server_inbox"
        >
          <ServerInboxTab
            lang={lang}
            isLight={isLight}
            isInstalledEdition={isInstalledEdition}
          />
        </div>
      )}
    </div>
  );
};

export default ExtraTab;

