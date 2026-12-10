import { safeStorage } from '@/utils/safeStorage';

// In-memory fallback cache in case localStorage is blocked or throws
const memoryCache: Record<string, string> = {};

/**
 * Safe JSON parser with auto-repair fallback
 */
export function safeJsonParse<T>(jsonStr: string | null, fallback: T, keyName?: string): T {
  if (!jsonStr) return fallback;
  try {
    const parsed = JSON.parse(jsonStr);
    return parsed ?? fallback;
  } catch (error) {
    console.warn(`[MockDataStore] Failed to parse stored state for ${keyName || 'unknown key'}. Auto-repairing with defaults.`, error);
    if (keyName) {
      safeStorage.removeItem(keyName);
      delete memoryCache[keyName];
    }
    return fallback;
  }
}

/**
 * Safe state reader with localStorage + memoryCache multi-layer fallback
 */
function getStoredValue<T>(key: string, defaultValue: T): T {
  const raw = safeStorage.getItem(key) ?? memoryCache[key] ?? null;
  return safeJsonParse<T>(raw, defaultValue, key);
}

/**
 * Safe state writer with localStorage + memoryCache dual persistence
 */
function setStoredValue<T>(key: string, value: T): void {
  try {
    const serialized = JSON.stringify(value);
    memoryCache[key] = serialized;
    safeStorage.setItem(key, serialized);
  } catch (error) {
    console.error(`[MockDataStore] Error saving key ${key}:`, error);
  }
}

// Default Schemas
export const DEFAULT_THEME_STATES: Record<string, boolean> = {
  darkMode: true, taskbarLeft: false, classicMenu: false, fileExt: false, hiddenFiles: false,
  bingSearch: false, thisPC: false, transparency: true, desktopIcons: false, widgets: false,
  searchBox: false, chatIcon: false, taskView: false, mouseAccel: false, mouseSnap: false,
  compactMode: false, clockSeconds: false, menuDelay: false, windowAnimation: true,
  fullPath: false, smallTaskbar: false, searchHighlights: false, noShortcutSuffix: false,
  hideRecommended: false, taskbarLabels: false, startupSound: false, lockSpotlight: false, tcpPing: false, separateWindows: false,
  sudoWin: false, recall: false, smartAppControl: false, taskbarEndTask: false, vbs: false,
  notificationsGlobal: true, hiddenNotificationTray: false, lockScreenNotifications: true,
  notificationSound: true, windowsTipNotifications: true, actionCenter: true, focusAssist: false
};

export const DEFAULT_POWER_SETTINGS = {
  ultimate: false,
  ultimatePerformance: false,
  hwOpt: true,
  hardwarePowerOptimize: true,
  nicOpt: true,
  nicPowerOptimize: true,
  wolOpt: false,
  wolOptimize: false,
  gamingActive: false,
  gamingOptimization: false,
  scheduleActive: false,
  autoShutdown: false,
  scheduleTime: "",
  scheduledTime: "",
  hibernate: false,
  fastStartup: true,
  monitor: 10,
  monitorTimeout: 10,
  sleep: 30,
  sleepTimeout: 30
};

export const DEFAULT_SERVICES = [
  // Windows 11 AI, Copilot & Modern Core
  { Name: "AIHost", DisplayName: "Windows AI Host Service (AIHost)", Status: "Running", StartType: "Manual" },
  { Name: "CopilotSvc", DisplayName: "Windows Copilot Service", Status: "Running", StartType: "Automatic" },
  { Name: "RecallSvc", DisplayName: "Windows Recall Service (Semantic AI)", Status: "Running", StartType: "Automatic" },
  { Name: "ResourcePolicyServer", DisplayName: "AI Resource Policy & NPU Governor", Status: "Running", StartType: "Automatic" },
  { Name: "PhiSilo", DisplayName: "Windows Small Language Model Silo (PhiSilo)", Status: "Stopped", StartType: "Manual" },
  { Name: "Sense", DisplayName: "Windows Defender Advanced Threat Protection (Sense)", Status: "Running", StartType: "Automatic" },
  { Name: "SmartScreen", DisplayName: "Windows Defender SmartScreen Service", Status: "Running", StartType: "Automatic" },
  
  // Windows 11 Gaming, DirectStorage & Xbox
  { Name: "GameInput", DisplayName: "GameInput Service (DirectStorage / Low-Latency)", Status: "Running", StartType: "Automatic" },
  { Name: "BcastDVRUserService", DisplayName: "GameDVR and Broadcast User Service", Status: "Running", StartType: "Manual" },
  { Name: "XblAuthManager", DisplayName: "Xbox Live Auth Manager", Status: "Running", StartType: "Manual" },
  { Name: "XblGameSave", DisplayName: "Xbox Live Game Save", Status: "Running", StartType: "Manual" },
  { Name: "XboxNetApiSvc", DisplayName: "Xbox Live Networking Service", Status: "Running", StartType: "Manual" },
  { Name: "XboxGipSvc", DisplayName: "Xbox Accessory Management Service", Status: "Stopped", StartType: "Manual" },

  // Windows 11 Developer, Virtualization & Subsystem
  { Name: "DevDriveSvc", DisplayName: "Windows 11 Dev Drive & ReFS Filter Service", Status: "Running", StartType: "Automatic" },
  { Name: "SudoSvc", DisplayName: "Windows Sudo Elevation Service", Status: "Stopped", StartType: "Manual" },
  { Name: "LxssManager", DisplayName: "Windows Subsystem for Linux (WSL2)", Status: "Running", StartType: "Manual" },
  { Name: "vmcompute", DisplayName: "Hyper-V Host Compute Service (Sandbox/WSA)", Status: "Running", StartType: "Manual" },
  { Name: "vmicguestinterface", DisplayName: "Hyper-V Guest Interface Service", Status: "Running", StartType: "Manual" },

  // Windows 11 Cloud, Phone Link & Connectivity
  { Name: "PhoneSvc", DisplayName: "Phone Service (Windows 11 Phone Link)", Status: "Running", StartType: "Manual" },
  { Name: "CDPUserSvc", DisplayName: "Connected Devices Platform User Service (Nearby Sharing)", Status: "Running", StartType: "Automatic" },
  { Name: "cbdhsvc", DisplayName: "Clipboard User Service (Cloud Clipboard Win+V)", Status: "Running", StartType: "Automatic" },
  { Name: "OneSyncSvc", DisplayName: "Sync Host (Modern Mail/Calendar/People Cloud Sync)", Status: "Running", StartType: "Automatic" },
  { Name: "CloudBackupRestoreSvc", DisplayName: "Windows Cloud Backup & Restore Service", Status: "Running", StartType: "Manual" },
  { Name: "WpnUserService", DisplayName: "Windows Push Notifications User Service", Status: "Running", StartType: "Automatic" },
  { Name: "DevicePickerUserSvc", DisplayName: "DevicePicker (Wireless Display & Cast)", Status: "Stopped", StartType: "Manual" },
  { Name: "DevicesFlowUserSvc", DisplayName: "DevicesFlow (Modern Peripheral Connection Flow)", Status: "Stopped", StartType: "Manual" },
  { Name: "CaptureService", DisplayName: "Capture Service (Snipping Tool & Screen Recorder)", Status: "Running", StartType: "Manual" },

  // Windows 11 Display, Audio & Performance
  { Name: "DispBrokerDesktopSvc", DisplayName: "Display Broker Desktop Service (Dynamic Refresh & Auto-HDR)", Status: "Running", StartType: "Automatic" },
  { Name: "VacSvc", DisplayName: "Volumetric Audio Compositor (Spatial Audio)", Status: "Running", StartType: "Manual" },
  { Name: "StorSvc", DisplayName: "Storage Service (Storage Sense & DirectStorage)", Status: "Running", StartType: "Automatic" },
  { Name: "UsoSvc", DisplayName: "Update Orchestrator Service (Windows 11 Modern Update)", Status: "Running", StartType: "Automatic" },
  { Name: "DoSvc", DisplayName: "Delivery Optimization (P2P Cloud Update Cache)", Status: "Running", StartType: "Automatic" },

  // Authentication, Security & Store
  { Name: "NgcSvc", DisplayName: "Microsoft Passport (Windows Hello PIN & Biometric)", Status: "Running", StartType: "Manual" },
  { Name: "NgcCtnrSvc", DisplayName: "Microsoft Passport Container Service", Status: "Running", StartType: "Manual" },
  { Name: "VaultSvc", DisplayName: "Credential Manager (Windows 11 Passkey Vault)", Status: "Running", StartType: "Automatic" },
  { Name: "InstallService", DisplayName: "Microsoft Store Install Service", Status: "Running", StartType: "Manual" },
  { Name: "LicenseManager", DisplayName: "Windows License Manager Service", Status: "Running", StartType: "Manual" },
  { Name: "AppXSvc", DisplayName: "AppX Deployment Service (Modern Store App Package)", Status: "Running", StartType: "Manual" },
  { Name: "ClipSVC", DisplayName: "Client License Service (ClipSVC)", Status: "Running", StartType: "Manual" },
  { Name: "AppReadiness", DisplayName: "App Readiness (Modern OOBE & App Provisioning)", Status: "Running", StartType: "Manual" },

  // Core System & Network Services
  { Name: "wuauserv", DisplayName: "Windows Update", Status: "Running", StartType: "Manual" },
  { Name: "SysMain", DisplayName: "SysMain (SuperFetch)", Status: "Running", StartType: "Automatic" },
  { Name: "WSearch", DisplayName: "Windows Search", Status: "Running", StartType: "Automatic" },
  { Name: "LanmanServer", DisplayName: "Server (LanmanServer)", Status: "Running", StartType: "Automatic" },
  { Name: "LanmanWorkstation", DisplayName: "Workstation (LanmanWorkstation)", Status: "Running", StartType: "Automatic" },
  { Name: "Spooler", DisplayName: "Print Spooler", Status: "Running", StartType: "Automatic" },
  { Name: "AudioSvc", DisplayName: "Windows Audio", Status: "Running", StartType: "Automatic" },
  { Name: "AudioEndpointBuilder", DisplayName: "Windows Audio Endpoint Builder", Status: "Running", StartType: "Automatic" },
  { Name: "bthserv", DisplayName: "Bluetooth Support Service", Status: "Running", StartType: "Manual" },
  { Name: "BITS", DisplayName: "Background Intelligent Transfer Service", Status: "Running", StartType: "Manual" },
  { Name: "WinDefend", DisplayName: "Microsoft Defender Antivirus Service", Status: "Running", StartType: "Automatic" },
  { Name: "SecurityHealthService", DisplayName: "Windows Security Service", Status: "Running", StartType: "Automatic" },
  { Name: "mpssvc", DisplayName: "Windows Defender Firewall", Status: "Running", StartType: "Automatic" },
  { Name: "DnsCache", DisplayName: "DNS Client", Status: "Running", StartType: "Automatic" },
  { Name: "Dhcp", DisplayName: "DHCP Client", Status: "Running", StartType: "Automatic" },
  { Name: "fdPHost", DisplayName: "Function Discovery Provider Host", Status: "Running", StartType: "Automatic" },
  { Name: "FDResPub", DisplayName: "Function Discovery Resource Publication", Status: "Running", StartType: "Automatic" },
  { Name: "SSDPSrv", DisplayName: "SSDP Discovery", Status: "Stopped", StartType: "Manual" },
  { Name: "upnphost", DisplayName: "UPnP Device Host", Status: "Stopped", StartType: "Manual" },
  { Name: "lmhosts", DisplayName: "TCP/IP NetBIOS Helper", Status: "Running", StartType: "Automatic" },
  { Name: "EventLog", DisplayName: "Windows Event Log", Status: "Running", StartType: "Automatic" },
  { Name: "Schedule", DisplayName: "Task Scheduler", Status: "Running", StartType: "Automatic" },
  { Name: "Themes", DisplayName: "Themes", Status: "Running", StartType: "Automatic" },
  { Name: "DiagTrack", DisplayName: "Connected User Experiences and Telemetry", Status: "Running", StartType: "Automatic" },
  { Name: "WerSvc", DisplayName: "Windows Error Reporting Service", Status: "Stopped", StartType: "Manual" },
  { Name: "PcaSvc", DisplayName: "Program Compatibility Assistant Service", Status: "Running", StartType: "Automatic" },
  { Name: "CryptSvc", DisplayName: "Cryptographic Services", Status: "Running", StartType: "Automatic" },
  { Name: "KeyIso", DisplayName: "CNG Key Isolation", Status: "Running", StartType: "Manual" },
  { Name: "SamSs", DisplayName: "Security Accounts Manager", Status: "Running", StartType: "Automatic" },
  { Name: "RpcSs", DisplayName: "Remote Procedure Call (RPC)", Status: "Running", StartType: "Automatic" },
  { Name: "RpcEptMapper", DisplayName: "RPC Endpoint Mapper", Status: "Running", StartType: "Automatic" },
  { Name: "Winmgmt", DisplayName: "Windows Management Instrumentation (WMI)", Status: "Running", StartType: "Automatic" },
  { Name: "W32Time", DisplayName: "Windows Time", Status: "Running", StartType: "Manual" },
  { Name: "PlugPlay", DisplayName: "Plug and Play", Status: "Running", StartType: "Automatic" },
  { Name: "ProfSvc", DisplayName: "User Profile Service", Status: "Running", StartType: "Automatic" },
  { Name: "ShellHWDetection", DisplayName: "Shell Hardware Detection", Status: "Running", StartType: "Automatic" },
  { Name: "FontCache", DisplayName: "Windows Presentation Foundation Font Cache 3.0.0.0", Status: "Stopped", StartType: "Manual" },
  { Name: "WlanSvc", DisplayName: "WLAN AutoConfig", Status: "Running", StartType: "Automatic" },
  { Name: "Dot3Svc", DisplayName: "Wired AutoConfig", Status: "Stopped", StartType: "Manual" },
  { Name: "TrustedInstaller", DisplayName: "Windows Modules Installer", Status: "Stopped", StartType: "Manual" },
  { Name: "vds", DisplayName: "Virtual Disk", Status: "Stopped", StartType: "Manual" },
  { Name: "VSS", DisplayName: "Volume Shadow Copy", Status: "Stopped", StartType: "Manual" },
  { Name: "TermService", DisplayName: "Remote Desktop Services", Status: "Stopped", StartType: "Manual" }
];

export const DEFAULT_USERS = [
  { Name: "Administrator", Enabled: true, LastLogon: "2026-07-21 14:22:00", Groups: "Administrators" },
  { Name: "AhBiYout_User", Enabled: true, LastLogon: "2026-07-21 22:45:00", Groups: "Administrators, Users" },
  { Name: "DefaultAccount", Enabled: false, LastLogon: "Never", Groups: "Users" },
  { Name: "Guest", Enabled: false, LastLogon: "Never", Groups: "Guests" }
];

export interface MockStartupApp {
  Name: string;
  RealName: string;
  Command: string;
  Location: string;
  Enabled: boolean;
  Path: string;
}

export const DEFAULT_STARTUP_APPS: MockStartupApp[] = [
  {
    Name: "AhBiYout Helper Daemon",
    RealName: "AhBiYoutHelper",
    Command: "C:\\Program Files\\AhBiYout\\bin\\ahbiyout_core.exe --daemon",
    Location: "HKLM Run",
    Enabled: true,
    Path: "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run"
  },
  {
    Name: "OneDrive",
    RealName: "OneDrive",
    Command: "C:\\Users\\User\\AppData\\Local\\Microsoft\\OneDrive\\OneDrive.exe /background",
    Location: "HKCU Run",
    Enabled: true,
    Path: "HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run"
  },
  {
    Name: "SecurityHealth",
    RealName: "SecurityHealth",
    Command: "C:\\Windows\\system32\\SecurityHealthSystray.exe",
    Location: "HKLM Run",
    Enabled: true,
    Path: "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run"
  },
  {
    Name: "RtkAudUService",
    RealName: "RtkAudUService",
    Command: "C:\\Windows\\System32\\RtkAudUService64.exe",
    Location: "HKLM Run (32-bit)",
    Enabled: false,
    Path: "HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run"
  },
  {
    Name: "Discord Update",
    RealName: "Discord.lnk",
    Command: "C:\\Users\\User\\AppData\\Local\\Discord\\Update.exe --processStart Discord.exe",
    Location: "User Startup Folder",
    Enabled: true,
    Path: "C:\\Users\\User\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\Discord.lnk"
  }
];

export interface MockStartupItem {
  Id: string;
  Name: string;
  Command: string;
  Args?: string;
  Location: string;
  Type: 'REGISTRY' | 'FOLDER' | 'TASK' | 'SERVICE' | 'UWP';
  IsEnabled: boolean;
  RawLocation: string;
  Publisher?: string;
}

export const DEFAULT_STARTUP_ITEMS: MockStartupItem[] = [
  { Id: "REG_OneDrive", Name: "OneDrive", Command: "C:\\Users\\User\\AppData\\Local\\Microsoft\\OneDrive\\OneDrive.exe /background", Location: "HKCU Run", Type: "REGISTRY", IsEnabled: true, RawLocation: "HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run", Publisher: "Microsoft Corporation" },
  { Id: "REG_AhBiYoutHelper", Name: "AhBiYout Helper", Command: "C:\\Program Files\\AhBiYout\\bin\\ahbiyout_core.exe --daemon", Location: "HKLM Run", Type: "REGISTRY", IsEnabled: true, RawLocation: "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run", Publisher: "CISNET" },
  { Id: "REG_SecurityHealth", Name: "Windows Security Tray", Command: "C:\\Windows\\system32\\SecurityHealthSystray.exe", Location: "HKLM Run", Type: "REGISTRY", IsEnabled: true, RawLocation: "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run", Publisher: "Microsoft Windows" },
  { Id: "FILE_Discord", Name: "Discord", Command: "C:\\Users\\User\\AppData\\Local\\Discord\\Update.exe", Location: "User Startup Folder", Type: "FOLDER", IsEnabled: true, RawLocation: "C:\\Users\\User\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\Discord.lnk", Publisher: "Discord Inc." },
  { Id: "TASK_AdobeGCInvoker", Name: "AdobeGCInvoker-1.0", Command: "C:\\Program Files (x86)\\Common Files\\Adobe\\AdobeGCClient\\AGCInvokerUtility.exe", Location: "Scheduler: \\Adobe", Type: "TASK", IsEnabled: false, RawLocation: "AdobeGCInvoker-1.0", Publisher: "Adobe Systems" },
  { Id: "SVC_SteamClientService", Name: "Steam Client Service", Command: "C:\\Program Files (x86)\\Steam\\bin\\SteamService.exe", Location: "Service: Steam Client Service", Type: "SERVICE", IsEnabled: true, RawLocation: "Steam Client Service", Publisher: "Valve Corporation" }
];

export interface MockRestorePoint {
  SequenceNumber: number;
  Description: string;
  RestorePointType: number;
  EventType: number;
  CreationTime: string;
}

export const DEFAULT_RESTORE_POINTS: MockRestorePoint[] = [
  {
    SequenceNumber: 105,
    Description: "AhBiYoutHelper_Auto_20260822_1430",
    RestorePointType: 12,
    EventType: 100,
    CreationTime: "2026-08-22 14:30:15"
  },
  {
    SequenceNumber: 104,
    Description: "AhBiYout_Pre_Repair_Checkpoint",
    RestorePointType: 12,
    EventType: 100,
    CreationTime: "2026-08-22 09:12:00"
  },
  {
    SequenceNumber: 103,
    Description: "Windows Update KB5034441 (Quality Update)",
    RestorePointType: 10,
    EventType: 100,
    CreationTime: "2026-08-20 03:22:45"
  },
  {
    SequenceNumber: 102,
    Description: "NVIDIA GeForce Game Ready Driver 555.85",
    RestorePointType: 10,
    EventType: 100,
    CreationTime: "2026-08-18 16:40:12"
  },
  {
    SequenceNumber: 101,
    Description: "AhBiYout_Gaming_Tuning_Preset",
    RestorePointType: 12,
    EventType: 100,
    CreationTime: "2026-08-15 20:10:30"
  },
  {
    SequenceNumber: 100,
    Description: "DirectX End-User Runtimes Setup",
    RestorePointType: 0,
    EventType: 100,
    CreationTime: "2026-08-10 11:05:18"
  },
  {
    SequenceNumber: 99,
    Description: "Windows Automatic Scheduled Checkpoint",
    RestorePointType: 7,
    EventType: 100,
    CreationTime: "2026-08-05 00:00:22"
  },
  {
    SequenceNumber: 98,
    Description: "Microsoft Visual C++ Redistributable Package",
    RestorePointType: 0,
    EventType: 100,
    CreationTime: "2026-07-28 15:45:00"
  },
  {
    SequenceNumber: 97,
    Description: "AhBiYout_System_Initial_Setup",
    RestorePointType: 12,
    EventType: 100,
    CreationTime: "2026-07-15 10:20:00"
  }
];

export const mockDataStore = {
  getThemeStates: (): Record<string, boolean> => ({
    ...DEFAULT_THEME_STATES,
    ...getStoredValue('mock_theme_states', DEFAULT_THEME_STATES)
  }),
  saveThemeStates: (states: Record<string, boolean>): void => setStoredValue('mock_theme_states', states),

  getPowerSettings: () => getStoredValue('mock_power_settings', DEFAULT_POWER_SETTINGS),
  savePowerSettings: (data: typeof DEFAULT_POWER_SETTINGS): void => setStoredValue('mock_power_settings', data),

  getServices: () => getStoredValue('mock_services_list', DEFAULT_SERVICES),
  saveServices: (services: typeof DEFAULT_SERVICES): void => setStoredValue('mock_services_list', services),

  getUsers: () => getStoredValue('mock_user_accounts', DEFAULT_USERS),
  saveUsers: (users: typeof DEFAULT_USERS): void => setStoredValue('mock_user_accounts', users),

  getStartupApps: (): MockStartupApp[] => {
    const raw = getStoredValue('mock_startup_apps', DEFAULT_STARTUP_APPS);
    if (!Array.isArray(raw) || raw.length === 0 || typeof raw[0]?.Enabled === 'undefined' || !raw[0]?.RealName) {
      return DEFAULT_STARTUP_APPS;
    }
    return raw;
  },
  saveStartupApps: (apps: MockStartupApp[]): void => setStoredValue('mock_startup_apps', apps),
  deleteStartupApp: (nameOrRealName: string): boolean => {
    const list = mockDataStore.getStartupApps();
    const target = (nameOrRealName || '').toLowerCase().trim();
    const updated = list.filter(a => 
      a.Name.toLowerCase().trim() !== target && 
      (a.RealName || '').toLowerCase().trim() !== target
    );
    mockDataStore.saveStartupApps(updated);
    return updated.length < list.length;
  },

  getStartupItems: (): MockStartupItem[] => {
    const raw = getStoredValue('mock_startup_items', DEFAULT_STARTUP_ITEMS);
    if (!Array.isArray(raw) || raw.length === 0) {
      return DEFAULT_STARTUP_ITEMS;
    }
    return raw;
  },
  saveStartupItems: (items: MockStartupItem[]): void => setStoredValue('mock_startup_items', items),
  deleteStartupItem: (identifier: string): boolean => {
    const list = mockDataStore.getStartupItems();
    const target = (identifier || '').toLowerCase().trim();
    const updated = list.filter(item => 
      item.Id.toLowerCase().trim() !== target && 
      item.Name.toLowerCase().trim() !== target &&
      (item.RawLocation || '').toLowerCase().trim() !== target
    );
    mockDataStore.saveStartupItems(updated);
    return updated.length < list.length;
  },
  toggleStartupItem: (identifier: string, isEnabled?: boolean): boolean => {
    const list = mockDataStore.getStartupItems();
    const target = (identifier || '').toLowerCase().trim();
    let found = false;
    const updated = list.map(item => {
      if (item.Id.toLowerCase().trim() === target || item.Name.toLowerCase().trim() === target) {
        found = true;
        return {
          ...item,
          IsEnabled: typeof isEnabled === 'boolean' ? isEnabled : !item.IsEnabled
        };
      }
      return item;
    });
    if (found) mockDataStore.saveStartupItems(updated);
    return found;
  },

  getRestorePoints: (): MockRestorePoint[] => {
    const list = getStoredValue<MockRestorePoint[]>('mock_restore_points', []);
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    const curYearMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
    const dToday = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const yesterday = new Date(now.getTime() - 86400000);
    const dYesterday = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;

    const defaultCurMonth: MockRestorePoint[] = [
      {
        SequenceNumber: 110,
        Description: "AhBiYout_Pre_Repair_Checkpoint",
        RestorePointType: 12,
        EventType: 100,
        CreationTime: `${dToday} 09:15:20`
      },
      {
        SequenceNumber: 109,
        Description: "Windows Update KB5045935 (Cumulative Update)",
        RestorePointType: 10,
        EventType: 100,
        CreationTime: `${dYesterday} 03:00:12`
      }
    ];

    if (!list || list.length === 0) {
      const initial = [...defaultCurMonth, ...DEFAULT_RESTORE_POINTS];
      setStoredValue('mock_restore_points', initial);
      return initial;
    }
    const hasCurrentMonth = list.some(p => p.CreationTime && p.CreationTime.startsWith(curYearMonth));
    if (!hasCurrentMonth) {
      const merged = [...defaultCurMonth, ...list];
      setStoredValue('mock_restore_points', merged);
      return merged;
    }
    return list;
  },
  saveRestorePoints: (points: MockRestorePoint[]): void => setStoredValue('mock_restore_points', points),
  addRestorePoint: (description: string, restorePointType: number = 12): MockRestorePoint => {
    const list = mockDataStore.getRestorePoints();
    const nextSeq = list.length > 0 ? Math.max(...list.map(p => p.SequenceNumber)) + 1 : 100;
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    const creationTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const newPoint: MockRestorePoint = {
      SequenceNumber: nextSeq,
      Description: description,
      RestorePointType: restorePointType,
      EventType: 100,
      CreationTime: creationTime
    };
    const updated = [newPoint, ...list];
    setStoredValue('mock_restore_points', updated);
    return newPoint;
  },

  getUpdatePolicies: (): MockUpdatePolicies => getStoredValue('mock_update_policies', DEFAULT_UPDATE_POLICIES),
  saveUpdatePolicies: (policies: MockUpdatePolicies): void => setStoredValue('mock_update_policies', policies)
};

export interface MockUpdatePolicies {
  blockDrivers: boolean;
  isPaused: boolean;
  pauseExpiry: string;
  disableDO: boolean;
  noAutoUpdate: boolean;
}

export const DEFAULT_UPDATE_POLICIES: MockUpdatePolicies = {
  blockDrivers: false, // false = drivers allowed (ExcludeWUDriversInQualityUpdate=0)
  isPaused: false,     // false = active (PauseUpdatesExpiryTime not set)
  pauseExpiry: '',
  disableDO: false,    // false = P2P allowed (DODownloadMode=1)
  noAutoUpdate: false
};
