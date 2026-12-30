// Helper to check if we are running inside Tauri
const isTauri = () => {
  return typeof window !== 'undefined' && (window as any).__TAURI_INTERNALS__ !== undefined;
};

// Dynamic invoke helper
const invoke = async <T = unknown>(cmd: string, args?: any): Promise<T> => {
  if (!isTauri()) {
    console.warn(`[Tauri Mock] invoke called for ${cmd}`, args);
    return Promise.resolve({} as T);
  }
  try {
    const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
    return await tauriInvoke<T>(cmd, args);
  } catch (e) {
    console.error("Tauri invoke error", e);
    throw e;
  }
};

import { getPowerShellCommandForAction } from './powerShellCommands';
import { WinpeDialog } from '@/lib/winpeDialog';
import { logService } from './logService';
import { useAppStore } from '@/store/useAppStore';
import { buildExternalToolLaunchSpec, type ExternalRunnerTool } from './externalRunnerService';

// Simple queue to prevent overlapping heavy executions
let commandQueue: Promise<any> = Promise.resolve();

import { safeStorage } from '@/utils/safeStorage';
import { mockDataStore } from './mockDataStore';
import { detectBrowserGpu } from '@/utils/gpuDetector';

const getMockStartupApps = (): any[] => mockDataStore.getStartupApps();
const saveMockStartupApps = (apps: any[]) => mockDataStore.saveStartupApps(apps);

const getMockTasks = (): any[] => {
  if (typeof window === 'undefined') return [];
  const stored = safeStorage.getItem('mock_scheduled_tasks');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch (e) {
      // fallback
    }
  }
  const defaultTasks = [
    {
      "TaskName": "GoogleUpdateTaskMachineUA",
      "TaskPath": "\\Google\\Update",
      "State": "Ready",
      "Author": "Google LLC",
      "Description": "Keeps your Google software up to date."
    },
    {
      "TaskName": "AdobeGCInvoker-1.0",
      "TaskPath": "\\Adobe",
      "State": "Ready",
      "Author": "Adobe Systems Incorporated",
      "Description": "Invokes the Adobe GC Client Process."
    },
    {
      "TaskName": "MicrosoftEdgeUpdateTaskMachineCore",
      "TaskPath": "\\Microsoft\\EdgeUpdate",
      "State": "Ready",
      "Author": "Microsoft Corporation",
      "Description": "Keeps Microsoft Edge browser updated."
    },
    {
      "TaskName": "OneDrive Reporting Task-S-1-5-21",
      "TaskPath": "\\Microsoft\\OneDrive",
      "State": "Ready",
      "Author": "Microsoft Corporation",
      "Description": "Reports telemetry for OneDrive installation."
    },
    {
      "TaskName": "AhBiYout_Weekly_Optimization",
      "TaskPath": "\\AhBiYoutHelper",
      "State": "Ready",
      "Author": "AhBiYout",
      "Description": "Runs AhBiYout disk scanner and optimizes junk and registry links."
    }
  ];
  safeStorage.setItem('mock_scheduled_tasks', JSON.stringify(defaultTasks));
  return defaultTasks;
};

const saveMockTasks = (tasks: any[]) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_scheduled_tasks', JSON.stringify(tasks));
  }
};

const getMockBrowserBackups = (): any[] => {
  if (typeof window === 'undefined') return [];
  const stored = safeStorage.getItem('mock_browser_backups');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch (e) {
      // fallback
    }
  }
  const defaultBackups = [
    {
      "Name": "chrome_AhBiYout_User_Default_1719112223000.bak",
      "Path": "C:\\Users\\AhBiYout_User\\Documents\\AhBiYout_Logs\\Browser_Backups\\chrome_AhBiYout_User_Default_1719112223000.bak",
      "Browser": "chrome",
      "Date": "2026-06-22 14:05:12"
    },
    {
      "Name": "edge_AhBiYout_User_Default_1719113334000.bak",
      "Path": "C:\\Users\\AhBiYout_User\\Documents\\AhBiYout_Logs\\Browser_Backups\\edge_AhBiYout_User_Default_1719113334000.bak",
      "Browser": "edge",
      "Date": "2026-06-22 17:33:04"
    }
  ];
  safeStorage.setItem('mock_browser_backups', JSON.stringify(defaultBackups));
  return defaultBackups;
};

const saveMockBrowserBackups = (backups: any[]) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_browser_backups', JSON.stringify(backups));
  }
};

const getMockSharingPolicies = (): any => {
  if (typeof window === 'undefined') return {};
  const stored = safeStorage.getItem('mock_sharing_policies');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch (e) {
      // fallback
    }
  }
  const defaultPolicies = {
    "services": {
      "LanmanServer": "Running",
      "LanmanWorkstation": "Running",
      "NlaSvc": "Running",
      "fdPHost": "Running",
      "FDResPub": "Running",
      "SSDPSrv": "Stopped",
      "upnphost": "Stopped",
      "Dhcp": "Running",
      "Dnscache": "Running",
      "nsi": "Running",
      "lmhosts": "Running",
      "WebClient": "Stopped"
    },
    "policies": {
      "advancedSharing": true,
      "passwordSharing": false,
      "pathProtection": true,
      "smb1": false,
      "smbSigning": true,
      "netDiscovery": false,
      "netbios": true
    },
    "shares": [
      {"Name": "PublicShare", "Path": "C:\\Shared\\Public", "Description": "Open Public Group Share", "SharePerms": "Everyone:Full", "NtfsOwner": "Administrators"},
      {"Name": "BackupStorage", "Path": "D:\\NetworkBackups", "Description": "Secondary client backup store", "SharePerms": "AhBiYout_User:Full", "NtfsOwner": "AhBiYout_User"}
    ],
    "profiles": [
      {"Name": "LAN Connection", "Interface": "Ethernet0", "Category": "Private", "IP": "192.168.1.144"}
    ]
  };
  safeStorage.setItem('mock_sharing_policies', JSON.stringify(defaultPolicies));
  return defaultPolicies;
};

const saveMockSharingPolicies = (policies: any) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_sharing_policies', JSON.stringify(policies));
  }
};

const getMockNetstatSessions = (): any[] => {
  if (typeof window === 'undefined') return [];
  const stored = safeStorage.getItem('mock_netstat_sessions');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch (e) {}
  }
  const defaultSessions = [
    { "Protocol": "TCP", "LocalAddress": "127.0.0.1:445", "ForeignAddress": "0.0.0.0:0", "State": "LISTENING", "PID": "4", "ProcessName": "System" },
    { "Protocol": "TCP", "LocalAddress": "192.168.1.100:139", "ForeignAddress": "192.168.1.105:51234", "State": "ESTABLISHED", "PID": "4", "ProcessName": "System" },
    { "Protocol": "TCP", "LocalAddress": "192.168.1.100:3389", "ForeignAddress": "192.168.1.200:60123", "State": "ESTABLISHED", "PID": "1240", "ProcessName": "svchost.exe" },
    { "Protocol": "TCP", "LocalAddress": "127.0.0.1:135", "ForeignAddress": "0.0.0.0:0", "State": "LISTENING", "PID": "980", "ProcessName": "rpcss.exe" },
    { "Protocol": "TCP", "LocalAddress": "192.168.1.100:54321", "ForeignAddress": "142.250.190.46:443", "State": "ESTABLISHED", "PID": "4512", "ProcessName": "chrome.exe" }
  ];
  safeStorage.setItem('mock_netstat_sessions', JSON.stringify(defaultSessions));
  return defaultSessions;
};

const saveMockNetstatSessions = (sessions: any[]) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_netstat_sessions', JSON.stringify(sessions));
  }
};

const getMockBlockedPorts = (): number[] => {
  if (typeof window === 'undefined') return [];
  const stored = safeStorage.getItem('mock_blocked_ports');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch (e) {}
  }
  const defaultBlocked = [135, 137, 138, 139];
  safeStorage.setItem('mock_blocked_ports', JSON.stringify(defaultBlocked));
  return defaultBlocked;
};

const saveMockBlockedPorts = (ports: number[]) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_blocked_ports', JSON.stringify(ports));
  }
};

const getMockDefenderExclusions = (): { paths: string[]; extensions: string[]; processes: string[] } => {
  if (typeof window === 'undefined') return { paths: [], extensions: [], processes: [] };
  const stored = safeStorage.getItem('mock_defender_exclusions');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch (e) {
      // fallback
    }
  }
  const defaultExclusions = {
    paths: ["C:\\Program Files\\AHBIYOUT", "D:\\Games\\CustomApp\\app.exe"],
    extensions: [".pdb", ".tmp_exclusion"],
    processes: ["ahbiyout_daemon.exe"]
  };
  safeStorage.setItem('mock_defender_exclusions', JSON.stringify(defaultExclusions));
  return defaultExclusions;
};

const saveMockDefenderExclusions = (data: { paths: string[]; extensions: string[]; processes: string[] }) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_defender_exclusions', JSON.stringify(data));
  }
};

const getMockUsers = (): any[] => mockDataStore.getUsers();
const saveMockUsers = (users: any[]) => mockDataStore.saveUsers(users);

const getMockThemeStates = (): Record<string, boolean> => mockDataStore.getThemeStates();
const saveMockThemeStates = (states: Record<string, boolean>) => mockDataStore.saveThemeStates(states);

const getMockPowerSettings = (): any => mockDataStore.getPowerSettings();
const saveMockPowerSettings = (data: any) => mockDataStore.savePowerSettings(data);

const getMockServices = (): any[] => mockDataStore.getServices();
const saveMockServices = (svcs: any[]) => mockDataStore.saveServices(svcs);

function getMockTopProcesses() {
  const base = [
    { name: "chrome", baseCpu: 11.4, baseMem: 520, id: 1420 },
    { name: "Code", baseCpu: 7.9, baseMem: 680, id: 4892 },
    { name: "dwm", baseCpu: 3.5, baseMem: 142, id: 1084 },
    { name: "System", baseCpu: 2.3, baseMem: 35, id: 4 },
    { name: "explorer", baseCpu: 1.7, baseMem: 210, id: 3120 }
  ];
  return base.map(p => {
    const jitter = (Math.random() - 0.48) * 2.5;
    const memJitter = Math.floor((Math.random() - 0.5) * 24);
    const cpu = Math.max(0.2, Math.min(99.0, Number((p.baseCpu + jitter).toFixed(1))));
    return {
      name: p.name,
      cpu,
      mem: Math.max(10, p.baseMem + memJitter),
      id: p.id
    };
  }).sort((a, b) => b.cpu - a.cpu);
}

const getWebMockResponse = (action: string, script?: string): string => {
  const normAction = (action || "").toLowerCase();
  const normScript = (script || "").toLowerCase();

  if (normScript.includes('stop-process') || normAction.includes('terminate process')) {
    const pidMatch = normScript.match(/-id\s+(\d+)/);
    const pid = pidMatch ? pidMatch[1] : 'Target';
    return `SUCCESS: Terminated PID ${pid}`;
  }

  // 1. Fetch precision sensors mock (must come before partial script substring matches like top processes)
  if (
    normAction === 'fetch precision sensors' ||
    normAction.includes('precision sensor') ||
    normScript.includes('fetch precision sensors') ||
    normScript.includes('$report.gpuinfo') ||
    normScript.includes('$report = @{') ||
    (normScript.includes('$report') && normScript.includes('convertto-json'))
  ) {
    const bg = detectBrowserGpu();
    const gpus = bg ? [{ name: bg.name, driver: bg.driver, vram: bg.vram }] : [{ name: "Standard Display Controller", driver: "DirectX / WDDM", vram: "Dynamic / Shared" }];
    const installDate = safeStorage.getItem('ahbiyout_custom_install_date') || safeStorage.getItem('mock_os_install_date') || "2024-01-15 10:30";
    
    return JSON.stringify({
      cpuVoltage: 1.25,
      cpuLoad: 18.5,
      cpuTemp: 42.0,
      cpuSpecs: { cores: 8, threads: 16, maxClock: 4500, l2Cache: 4096, l3Cache: 32768 },
      fanSpeeds: [{ name: "CPU Fan", speed: 1200 }, { name: "Case Fan 1", speed: 850 }],
      thermalZones: [{ name: "CPU Package (ACPI)", temp: 42.0 }],
      gpuSensors: [],
      gpuInfo: gpus,
      diskSensors: [{ id: "0", name: "NVMe Physical Disk 0", media: "SSD", health: "Healthy", smart: "OK", temp: 35, interface: "NVMe", serial: "S69ENF0R123456", size: "1000 GB" }],
      memorySticks: [
        { capacity: "16 GB", speed: "5600 MHz", manufacturer: "SK Hynix", partNumber: "HMCG78AGBUA081N", slot: "DIMM_0" },
        { capacity: "16 GB", speed: "5600 MHz", manufacturer: "SK Hynix", partNumber: "HMCG78AGBUA081N", slot: "DIMM_1" }
      ],
      ramSensors: [{ name: "DRAM", temp: 39.5 }],
      powerSensors: [{ name: "CPU Package", power: 65.0, temp: 42.0 }],
      netAdapters: [{ name: "Ethernet", desc: "Realtek PCIe GbE Family Controller", speed: "1 Gbps", mac: "00:1A:2B:3C:4D:5E", ip: "192.168.1.50" }],
      topProcesses: getMockTopProcesses(),
      bios: { manufacturer: "American Megatrends", version: "2.20", releaseDate: "2024-02-15" },
      baseBoard: { product: "Mainboard", manufacturer: "System Manufacturer", version: "1.0", serial: "MB-System" },
      osDetails: {
        installDate,
        kernel: "10.0.26100",
        build: "26100",
        releaseVersion: "24H2",
        architecture: "64-bit",
        systemDirectory: "C:\\Windows\\system32",
        windowsDirectory: "C:\\Windows",
        registeredOwner: "User",
        lastBootUpTime: "2024-03-01 08:00",
        uptime: "2d 6h 15m"
      },
      battery: null,
      isAdmin: true
    });
  }

  // 2. Fetch top processes standalone query
  if (
    (normAction === 'fetch top processes' || normAction === 'fetch-top-processes' || normScript.includes('fetch top processes') || 
     (normScript.includes('win32_perfformatteddata_perfproc_process') && normScript.includes('percentprocessortime'))) &&
    !normScript.includes('$report') &&
    !normAction.includes('sensor')
  ) {
    return JSON.stringify(getMockTopProcesses());
  }

  if (normAction === 'defender-get-exclusions' || normScript.includes('get-mppreference')) {
    return JSON.stringify(getMockDefenderExclusions());
  }

  if (normAction === 'repair-fetch-restore-points' || normScript.includes('get-computerrestorepoint')) {
    return JSON.stringify(mockDataStore.getRestorePoints());
  }

  if (normScript.includes('===bootstrap_data===') || normScript.includes('bootstrap_data')) {
    return [
      "===BOOTSTRAP_DATA===",
      "IS_PE=YES",
      "TARGET_DRIVE=D:",
      "EDITION=Enterprise",
      "VERSION=23H2",
      "CAPTION=Windows 11 Enterprise",
      "USER=OfflineWorker",
      "IS_ADMIN=YES",
      "BASE_DIR=D:\\AhBiYout_Data",
      "WIN_DRIVES=C|Windows 10 Professional|21H2;D|Windows 11 Enterprise|23H2;E|Windows Server 2022 Datacenter|Active"
    ].join('\n');
  }
  
  if (normAction === 'tasks-fetch-list' || normScript.includes('get-scheduledtask')) {
    return JSON.stringify(getMockTasks());
  }

  if (
    normAction === 'get-startup-apps' || 
    normAction === 'startup-fetch-items' || 
    normScript.includes('get-entries(') || 
    normScript.includes('scan-regrun') || 
    normScript.includes('get-startupapprovedstate') ||
    normScript.includes('startupapproved')
  ) {
    if (normAction === 'startup-fetch-items' || normScript.includes('startup-fetch-items')) {
      return JSON.stringify(mockDataStore.getStartupItems());
    }
    return JSON.stringify(getMockStartupApps());
  }
  
  if (normAction === 'get-services-list' || normScript.includes('get-service |')) {
    return JSON.stringify(getMockServices());
  }
  
  if (normAction === 'accounts-fetch-users' || normScript.includes('get-localuser')) {
    return JSON.stringify(getMockUsers());
  }

  if (normAction === 'accounts-fetch-offline') {
    return JSON.stringify([
      { name: "Administrator" },
      { name: "Guest" },
      { name: "AhBiYoutUser" },
      { name: "DefaultAccount" }
    ]);
  }

  // --- Pure Creative Native DLL Suite Mock Handlers ---
  if (normAction === 'timer-opt-query') {
    return JSON.stringify({
      success: true,
      minResolution: 156250,
      maxResolution: 5000,
      currentResolution: 5000,
      currentResolutionMs: 0.5,
      isMmcssActive: true,
      isTimerLocked: true,
      cpuAffinityMask: 255
    });
  }
  if (normAction === 'timer-opt-set') {
    return JSON.stringify({ success: true, message: "Timer resolution locked to 0.5ms (5000 units)" });
  }
  if (normAction === 'timer-opt-restore') {
    return JSON.stringify({ success: true, message: "Timer resolution restored to system default" });
  }
  if (normAction === 'share-acl-list') {
    return JSON.stringify([
      { name: "PublicShare", path: "C:\\Users\\Public", remark: "AhBiYout Native Share", type: 0 },
      { name: "GameData", path: "D:\\Games", remark: "High-speed SMB Share", type: 0 }
    ]);
  }
  if (normAction === 'hive-mount-list') {
    return JSON.stringify(["OFFLINE_SYSTEM", "OFFLINE_SOFTWARE"]);
  }
  if (normAction === 'disk-raw-scan') {
    return JSON.stringify([
      { driveIndex: 0, model: "Samsung SSD 990 PRO 2TB (Direct IOCTL)", serial: "S730NF0R987654", revision: "0B2QGXA7", busType: "NVMe", sizeGb: 1907.7, temperature: 36, healthPercent: 99, reallocatedSectors: 0, pendingSectors: 0, isNvme: true, isSmartHealthy: true },
      { driveIndex: 1, model: "SK hynix Platinum P41 1TB (Direct IOCTL)", serial: "H8B401923456", revision: "51060A20", busType: "NVMe", sizeGb: 953.8, temperature: 38, healthPercent: 100, reallocatedSectors: 0, pendingSectors: 0, isNvme: true, isSmartHealthy: true },
      { driveIndex: 2, model: "Crucial MX500 1TB", serial: "2148E5912345", revision: "M3CR043", busType: "SATA", sizeGb: 931.5, temperature: 31, healthPercent: 97, reallocatedSectors: 0, pendingSectors: 0, isNvme: false, isSmartHealthy: true }
    ]);
  }
  if (normAction === 'vss-lite-list-volumes') {
    return JSON.stringify([
      { id: 1, devicePath: "\\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy1", status: "Active" },
      { id: 2, devicePath: "\\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy2", status: "Active" }
    ]);
  }
  
  if (normAction === 'accounts-fetch-sharing-policy' || normScript.includes('everyoneincludesanonymous')) {
    return "0";
  }
  
  if (normAction === 'accounts-fetch-users' || normAction === 'accounts-fetch-users-cmd' || normAction === 'accounts-fetch-wmic' || normAction === 'accounts-fetch-offline' || normScript.includes('get-localuser') || normScript.includes('net user') || normScript.includes('wmic useraccount')) {
    return JSON.stringify(getMockUsers());
  }

  if (normAction === 'fetch-netstat' || normScript.includes('get-nettcpconnection')) {
    return JSON.stringify(getMockNetstatSessions());
  }

  if (normAction === 'check-fw-rules' || normScript.includes('get-netfirewallrule')) {
    return JSON.stringify(getMockBlockedPorts());
  }

  if (normAction === 'sharing-fetch-jumbo-packet-info' || normScript.includes('jumbopacket')) {
    return JSON.stringify({
      AdapterName: "Realtek PCIe 2.5GbE Family Controller",
      JumboPacketSize: "9014 Bytes (9K Jumbo Frame Enabled)",
      MTU: 9000,
      Status: "Optimal"
    });
  }

  if (normAction === 'sharing-fetch-static-ip-info' || normScript.includes('get-netipaddress')) {
    return JSON.stringify({
      IPAddress: "192.168.1.100",
      SubnetMask: "255.255.255.0",
      Gateway: "192.168.1.1",
      DNS: "8.8.8.8, 1.1.1.1",
      IsDHCP: false
    });
  }

  if (normAction === 'sharing-master-browser-check' || normScript.includes('browser') || normScript.includes('net view')) {
    return JSON.stringify({
      MasterBrowserIP: "192.168.1.1",
      MasterBrowserName: "WORKGROUP-ROUTER",
      Status: "Active",
      ElectionState: "Optimal"
    });
  }

  if (normAction === 'sharing-ping-test' || normScript.includes('test-connection')) {
    return JSON.stringify({
      Success: true,
      Target: "192.168.1.1",
      ResponseTimeMs: 2,
      Bytes: 32,
      TTL: 128
    });
  }
  
  if (normAction === 'sharing-sync-policies' || normAction.startsWith('sharing-sync-') || normAction === 'sharing-fix-ntfs' || normAction === 'sharing-switch-private' || normAction === 'sharing-resolve-ip-cmd' || normScript.includes('pathprotection') || normScript.includes('$sharelist')) {
    return JSON.stringify(getMockSharingPolicies());
  }
  
  if (normAction === 'sharing-fetch-workgroup' || normScript.includes('computersystem).workgroup')) {
    return "WORKGROUP";
  }
  
  if (normAction === 'sharing-resolve-ip' || normScript.includes('test-netconnection')) {
    return JSON.stringify({"IP": "192.168.1.110", "Port445": true});
  }

  if (normAction === 'sharing-offline-adapter-diag' || normScript.includes('get-netadapter -includehidden')) {
    return JSON.stringify({
      TotalAdapters: 4,
      ActiveCount: 1,
      OfflineCount: 3,
      OfflineAdapters: [
        {
          Name: "vEthernet (Default Switch)",
          Description: "Hyper-V Virtual Ethernet Adapter",
          Status: "Disconnected",
          Mac: "00-15-5D-8A-9C-10",
          Virtual: true,
          IPAddress: "172.28.16.1",
          IsOffline: true
        },
        {
          Name: "Wi-Fi (무선 랜)",
          Description: "Intel(R) Wi-Fi 6 AX200 160MHz",
          Status: "MediaDisconnected",
          Mac: "B4-96-91-2E-3A-4F",
          Virtual: false,
          IPAddress: "None (DHCP 연결 대기)",
          IsOffline: true
        },
        {
          Name: "Ethernet 2 (USB 보조 LAN)",
          Description: "Realtek USB GbE Family Controller",
          Status: "Disabled",
          Mac: "A0-CE-C8-01-22-33",
          Virtual: false,
          IPAddress: "192.168.1.150 (고정 IP 잔류)",
          IsOffline: true
        }
      ],
      ActiveAdapters: [
        {
          Name: "Ethernet (주 이더넷)",
          Description: "Realtek PCIe 2.5GbE Family Controller",
          Status: "Up",
          Mac: "D8-BB-C1-44-55-66",
          Virtual: false,
          IPAddress: "192.168.1.50",
          IsOffline: false
        }
      ],
      InternalIpDuplicates: [],
      EventLogConflicts: [],
      ArpNeighborsCount: 6,
      HasConflict: false
    });
  }
  
  if (normAction === 'get-power-settings' || normScript.includes('$ultimate = ') || normScript.includes('powercfg /getactivescheme')) {
    return JSON.stringify(getMockPowerSettings());
  }
  
  if (normAction === 'get-power-plans' || normScript.includes('powercfg /l')) {
    return JSON.stringify([
      {"Guid": "381b4222-f694-41f0-9685-ff5bb260df2e", "Name": "Balanced", "IsActive": true},
      {"Guid": "e9a42b02-d5df-448d-aa00-03f14749eb61", "Name": "Ultimate Performance", "IsActive": false},
      {"Guid": "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c", "Name": "High Performance", "IsActive": false}
    ]);
  }
  
  if (normAction === 'get-wol-diagnostic') {
    return JSON.stringify([
      {"Name": "Realtek PCIe GbE Family Controller", "Mac": "E0-D5-5E-1A-2B-3C", "IP": "192.168.1.144"}
    ]);
  }
  
  if (normAction === 'get-battery-diagnostic' || normScript.includes('batteryreport')) {
    return JSON.stringify({"Health": 98, "DesignCapacity": 60000, "FullChargeCapacity": 58800, "CycleCount": 42});
  }

  if (normAction === 'get-sleep-diagnostics' || normScript.includes('powercfg /requests') || normScript.includes('wake_armed')) {
    return JSON.stringify({
      RequestsRaw: "DISPLAY:\nNone.\n\nSYSTEM:\nNone.\n\nAWAYMODE:\nNone.\n\nEXECUTION:\nNone.\n\nPERFBOOST:\nNone.\n\nACTIVELOCKSCREEN:\nNone.",
      LastWakeRaw: "Wake History Count - 1\nWake History [0]\n  Wake Source Count - 1\n  Wake Source [0]\n    Type: Device\n    Instance Path: PCI\\VEN_10EC&DEV_8168\\4&2b16a2b&0&00E4\n    Friendly Name: Realtek PCIe GbE Family Controller\n    Description: Realtek Gaming GbE Family Controller",
      WakeArmed: [
        "HID Keyboard Device (001)",
        "HID-compliant mouse (002)",
        "Realtek PCIe GbE Family Controller"
      ],
      Timestamp: new Date().toLocaleString()
    });
  }

  if (normAction === 'generate-sleep-report' || normScript.includes('sleepstudy')) {
    return "SUCCESS";
  }

  if (normAction === 'open-advanced-power' || normScript.includes('powercfg.cpl,,3')) {
    return "Mock: Windows Advanced Power Settings dialog (control.exe powercfg.cpl,,3) launched successfully.";
  }

  if (normAction === 'open-power-options' || normScript.includes('powercfg.cpl')) {
    return "Mock: Windows Power Options window (control.exe powercfg.cpl) launched successfully.";
  }
  
  if (normAction === 'startup-fetch-items') {
    return JSON.stringify([
      { Id: "HKCU_Run_OneDrive", Name: "OneDrive", Command: "C:\\Users\\MockUser\\OneDrive.exe", Location: "HKCU\\Run", Type: "REGISTRY", IsEnabled: true, RawLocation: "HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run" },
      { Id: "Svc_Discord", Name: "DiscordUpdate", Command: "C:\\Users\\MockUser\\AppData\\Local\\Discord\\Update.exe --processStart", Location: "Services", Type: "SERVICE", IsEnabled: false, RawLocation: "System Services" }
    ]);
  }

  if (normAction === 'autorun-query') {
    return JSON.stringify(mockDataStore.getStartupItems());
  }

  if (normAction === 'autorun-status') {
    return JSON.stringify({ success: true, engine: "AhBiAutoRun", version: "1.0", locationsScanned: 5 });
  }

  if (normAction === 'autorun-delete') {
    return JSON.stringify({ success: true });
  }

  if (normAction === 'autorun-toggle' || normAction === 'autorun-add') {
    return JSON.stringify({ success: true });
  }

  if (normAction === 'sys-restore-status' || normAction === 'repair-check-system-restore-status') {
    const isEnabled = safeStorage.getItem('ahbiyout_sr_enabled') !== 'false';
    return JSON.stringify({
      success: true,
      enabled: isEnabled,
      isProtectionEnabled: isEnabled,
      disableSR: isEnabled ? 0 : 1,
      policyDisableSR: 0,
      creationFrequency: 0,
      vssServiceState: "Running",
      srServiceState: "Running",
      swprvServiceState: "Running",
      shadowStorageAllocated: true,
      drive: "C:"
    });
  }

  if (normAction === 'sys-restore-enable' || normAction === 'repair-enable-system-restore' || normAction === 'sys-restore-reset' || normAction === 'repair-reset-system-restore') {
    safeStorage.setItem('ahbiyout_sr_enabled', 'true');
    return JSON.stringify({
      success: true,
      message: "System Protection, VSS shadow storage and services enabled successfully."
    });
  }

  if (normAction === 'sys-restore-disable') {
    safeStorage.setItem('ahbiyout_sr_enabled', 'false');
    return JSON.stringify({
      success: true,
      message: "System Protection disabled."
    });
  }

  if (normAction === 'sys-restore-create' || normAction === 'repair-create-custom-restore-point' || normAction === 'repair-create-restore-point') {
    safeStorage.setItem('ahbiyout_sr_enabled', 'true');
    let desc = "AhBiYout System Restore Snapshot";
    try {
      if (script) {
        const p = JSON.parse(script);
        if (p.description) desc = p.description;
      }
    } catch {}
    const created = mockDataStore.addRestorePoint(desc, 12);
    return JSON.stringify({
      success: true,
      sequenceNumber: created.SequenceNumber,
      description: created.Description,
      creationTime: created.CreationTime,
      restorePointType: created.RestorePointType,
      eventType: created.EventType,
      message: "Restore point created in 0.04s via srclient.dll"
    });
  }

  if (normAction === 'sys-restore-list' || normAction === 'repair-fetch-restore-points') {
    const points = mockDataStore.getRestorePoints().map(p => ({
      sequenceNumber: p.SequenceNumber,
      description: p.Description,
      eventType: "BEGIN_SYSTEM_CHANGE",
      restorePointType: "MODIFY_SETTINGS",
      creationTime: p.CreationTime
    }));
    return JSON.stringify(points);
  }

  if (normAction === 'sys-restore-delete') {
    return JSON.stringify({ success: true, message: "Restore point removed" });
  }

  if (normAction === 'app-manager-fetch-status') {
    return JSON.stringify({
      Installed: [
        { Name: "Microsoft.WindowsCalculator" },
        { Name: "Microsoft.WindowsTerminal" },
        { Name: "Microsoft.Paint" },
        { Name: "Microsoft.WindowsCamera" }
      ],
      Provisioned: [
        { DisplayName: "Microsoft.WindowsCalculator" },
        { DisplayName: "Microsoft.WindowsCamera" }
      ]
    });
  }

  if (normAction === 'get-health-report' || normScript.includes('$report = @{')) {
    return JSON.stringify({"wu": "Running", "pendingReboot": false, "sfcNeeded": false, "diskSpace": 245.5, "criticalServices": true, "winUpdateIssues": 0});
  }

  if (normAction === 'get-vss-diagnostics' || normScript.includes('get-vss-diagnostics') || normScript.includes('$vssdiag = @{')) {
    return JSON.stringify({
      services: [
        { name: "vss", displayName: "Volume Shadow Copy", status: "Running", startType: "Manual" },
        { name: "swprv", displayName: "Microsoft Software Shadow Copy Provider", status: "Running", startType: "Manual" }
      ],
      storages: [
        {
          ForVolume: "C:",
          OnVolume: "C:",
          UsedSpace: "3.2 GB",
          AllocatedSpace: "5.0 GB",
          MaxSpace: "UNBOUNDED"
        }
      ],
      writers: [
        { name: "System Writer", state: "Stable", lastError: "No error", isFailed: false },
        { name: "Registry Writer", state: "Stable", lastError: "No error", isFailed: false },
        { name: "Shadow Copy Optimization Writer", state: "Stable", lastError: "No error", isFailed: false },
        { name: "WMI Writer", state: "Stable", lastError: "No error", isFailed: false }
      ],
      shadowCount: 1,
      blockages: [],
      timestamp: new Date().toISOString()
    });
  }
  
  if (normAction === 'get-junk-size' || normScript.includes('$recycle = (get-childitem')) {
    return "4224.5";
  }
  
  if (normScript.includes('get-safedisk') || normScript.includes('win32_diskdrive') || normScript.includes('get-disk ')) {
    return JSON.stringify({
      disks: [
        {
          Number: 0,
          FriendlyName: "Samsung SSD 980 PRO 1TB",
          BusType: "NVMe",
          MediaType: "SSD",
          SerialNumber: "S69ENF0R123456",
          Size: 1000204886016,
          PartitionStyle: "GPT",
          HealthStatus: "Healthy",
          OperationalStatus: "Online",
          IsReadOnly: false,
          IsSystemDisk: true,
          temp: 34,
          smart: "Healthy",
          partitions: [
            {
              DiskNumber: 0,
              PartitionNumber: 1,
              DriveLetter: null,
              Size: 104857600,
              Type: "EFI",
              Offset: 1048576,
              IsBoot: true,
              IsSystem: true,
              IsReadOnly: false
            },
            {
              DiskNumber: 0,
              PartitionNumber: 2,
              DriveLetter: "C",
              Size: 999000000000,
              Type: "Basic",
              Offset: 105906176,
              IsBoot: false,
              IsSystem: true,
              IsReadOnly: false,
              volume: {
                DriveLetter: "C",
                FileSystemLabel: "OS",
                FileSystem: "NTFS",
                Size: 999000000000,
                SizeRemaining: 450000000000,
                UsagePercent: 54.95,
                IsReadOnly: false
              }
            }
          ]
        }
      ],
      source: "StorageAPI",
      timestamp: new Date().toISOString()
    });
  }

  if (normScript.includes('get-diskimage')) {
    return JSON.stringify([
      {
        ImagePath: "C:\\ISO\\Windows11_Pro_23H2.iso",
        StorageType: 1,
        Attached: true,
        DriveLetter: "G"
      }
    ]);
  }

  if (normScript.includes('temp_find') || normScript.includes('system32\\config\\software')) {
    return JSON.stringify([
      {
        Drive: "C:",
        OS: "Windows 11 Pro Enterprise",
        Path: "C:\\Windows"
      }
    ]);
  }
  
  if (normAction === 'disk-fetch-data' || normAction === 'get-native-disk-info' || normScript.includes('get-native-disk-info')) {
    return JSON.stringify([
      {"DeviceID": "\\\\.\\PhysicalDrive0", "Model": "Samsung SSD 980 PRO 1TB", "Size": "1000204886016", "MediaType": "SSD", "BusType": "NVMe", "HealthStatus": "Healthy", "Temperature": "38"}
    ]);
  }

  if (normAction === 'browser-fetch-backups') {
    const list = getMockBrowserBackups();
    return list.map(b => `${b.Name}|${b.Path}|${b.Browser}|${b.Date}`).join('\n');
  }

  if (normAction === 'browser-fetch-backups-cmd') {
    const list = getMockBrowserBackups();
    return list.map(b => b.Name).join('\n');
  }

  if (normAction === 'theme-sync-settings') {
    return JSON.stringify({
      "states": getMockThemeStates(),
      "screensaver": {"active": true, "exe": "C:\\Windows\\System32\\Mystify.scr", "timeout": 15, "secure": false}
    });
  }

  if (normAction === 'updates-sync-policies') {
    const pol = mockDataStore.getUpdatePolicies();
    const drv = pol.blockDrivers ? "1" : "0";
    const doMode = pol.disableDO ? "0" : "1";
    const pauseTime = pol.isPaused ? (pol.pauseExpiry || "2099-12-31T00:00:00Z") : "";
    const noAuto = pol.noAutoUpdate ? "1" : "0";
    return `${drv}|${doMode}|${pauseTime}|${noAuto}`;
  }

  if (normAction === 'updates-sync-policies-drv') {
    const pol = mockDataStore.getUpdatePolicies();
    return pol.blockDrivers ? "ExcludeWUDriversInQualityUpdate    REG_DWORD    0x1" : "ExcludeWUDriversInQualityUpdate    REG_DWORD    0x0";
  }

  if (normAction === 'updates-sync-policies-do') {
    const pol = mockDataStore.getUpdatePolicies();
    return pol.disableDO ? "DODownloadMode    REG_DWORD    0x0" : "DODownloadMode    REG_DWORD    0x1";
  }

  if (normAction === 'updates-sync-policies-pause') {
    const pol = mockDataStore.getUpdatePolicies();
    return pol.isPaused ? `PauseUpdatesExpiryTime    REG_SZ    ${pol.pauseExpiry || "2099-12-31T00:00:00Z"}` : "";
  }

  if (normAction === 'updates-sync-policies-noauto') {
    const pol = mockDataStore.getUpdatePolicies();
    return pol.noAutoUpdate ? "NoAutoUpdate    REG_DWORD    0x1" : "NoAutoUpdate    REG_DWORD    0x0";
  }

  if (normAction === 'get-os-install-date') {
    return safeStorage.getItem('ahbiyout_custom_install_date') || safeStorage.getItem('mock_os_install_date') || "2024-01-15 10:30:00";
  }

  if (normAction === 'update-os-install-date') {
    let formatted = "2024-01-15 10:30:00";
    try {
      if (script) {
        const match = script.match(/\$isoDate\s*=\s*"([^"]+)"/);
        if (match && match[1]) {
          const d = new Date(match[1]);
          if (!isNaN(d.getTime())) {
            const pad = (n: number) => String(n).padStart(2, '0');
            formatted = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
          }
        }
      }
    } catch {}
    safeStorage.setItem('ahbiyout_custom_install_date', formatted);
    safeStorage.setItem('mock_os_install_date', formatted);
    return `SUCCESS: OS Install Date updated and verified: ${formatted}`;
  }

  if (normAction === 'disk-fetch-wim-indices' || normScript.includes('get-wiminfo')) {
    return JSON.stringify([
      { Index: "1", Name: "Windows 11 Pro", Description: "Windows 11 Pro 64-bit Edition", Size: "15.4 GB" },
      { Index: "2", Name: "Windows 11 Home", Description: "Windows 11 Home 64-bit Edition", Size: "15.2 GB" }
    ]);
  }

  if (normAction === 'disk-check-safety' || normScript.includes('check-safety')) {
    return "OK";
  }

  if (normAction === 'disk-imaging-op' || normAction === 'disk-run-external') {
    return "[Mock Storage Imaging] Operation completed successfully.\n[==========================100.0%==========================]\nThe operation completed successfully.";
  }

  if (normAction === 'repair-run-external' || normAction === 'repair-check-wifi' || normAction === 'clean-uwp-purge' || normAction === 'clean-run-raw') {
    return "Action simulated successfully.";
  }

  if (normScript.includes('convertto-json') || normAction.includes('sync') || normAction.includes('fetch') || normAction.includes('get-')) {
    // Basic fallback for unknown JSON actions just in case
    return '{"Mock":"Data"}';
  }

  if (normAction === 'sfc' || normAction === 'dism' || normAction === 'master-repair') {
    return `[Mock ${action.toUpperCase()}] Simulated integrity scan/repair completed successfully.\n(Web preview mock — real ${action.toUpperCase()} runs on Windows Electron/Tauri.)`;
  }

  return `[Mock Action Run] Action '${action}' completed successfully.\n(Mock response)`;
};

const LONG_RUNNING_PS_PATTERN = /\b(?:sfc(?:\.exe)?|dism(?:\.exe)?|chkdsk(?:\.exe)?|wim|imaging-op|master-repair|masterrepair|scrub_cache|re-register-apps|app-repair)\b/i;
const DISM_PS_PATTERN = /\b(?:dism(?:\.exe)?|scrub_cache)\b/i;
const SFC_PS_PATTERN = /\bsfc(?:\.exe)?\b/i;
const MASTER_REPAIR_PS_PATTERN = /\b(?:master-repair|masterrepair)\b/i;
const APPX_REPAIR_PS_PATTERN = /\b(?:re-register-apps|app-repair)\b/i;

export const DEFAULT_PS_TIMEOUT_MS = 25_000;
export const APPX_REPAIR_PS_TIMEOUT_MS = 600_000; // 10m: re-register-apps, app-repair
export const LONG_RUNNING_PS_TIMEOUT_MS = 1_800_000; // 30m: sfc, chkdsk, wim, imaging-op
export const DISM_PS_TIMEOUT_MS = 3_600_000; // 60m: dism, scrub_cache
export const MASTER_REPAIR_PS_TIMEOUT_MS = 5_400_000; // 90m: master-repair (dism + sfc)

const formatTimeoutLabel = (timeoutMs: number): string => {
  if (timeoutMs >= 60_000) {
    return `${Math.round(timeoutMs / 60_000)}m (${timeoutMs / 1000}s)`;
  }
  return `${timeoutMs / 1000}s`;
};

export const isLongRunningPowerShell = (script: string, actionName?: string): boolean => {
  return LONG_RUNNING_PS_PATTERN.test(actionName || '') || LONG_RUNNING_PS_PATTERN.test(script || '');
};

export const getPowerShellTimeoutMs = (script: string, actionName?: string): number => {
  const combined = `${actionName || ''}\n${script || ''}`;
  if (MASTER_REPAIR_PS_PATTERN.test(combined) || (DISM_PS_PATTERN.test(combined) && SFC_PS_PATTERN.test(combined))) {
    return MASTER_REPAIR_PS_TIMEOUT_MS;
  }
  if (DISM_PS_PATTERN.test(combined)) {
    return DISM_PS_TIMEOUT_MS;
  }
  if (APPX_REPAIR_PS_PATTERN.test(combined)) {
    return APPX_REPAIR_PS_TIMEOUT_MS;
  }
  if (isLongRunningPowerShell(script, actionName)) {
    return LONG_RUNNING_PS_TIMEOUT_MS;
  }
  return DEFAULT_PS_TIMEOUT_MS;
};

export const systemApi = {
  runPowerShell: async (script: string, actionName?: string): Promise<{ success: boolean; output?: string; error?: string; exitCode?: number }> => {
    return new Promise((resolve) => {
      commandQueue = commandQueue
        .then(async () => {
          try {
            const timeoutMs = getPowerShellTimeoutMs(script, actionName);
            
            let timer: NodeJS.Timeout | null = null;
            const timeoutPromise = new Promise<{ success: boolean; error: string }>((res) => {
              timer = setTimeout(() => {
                res({ success: false, error: `Command execution timed out after ${formatTimeoutLabel(timeoutMs)}` });
              }, timeoutMs);
            });

            const executionPromise = systemApi._executePowerShell(script, actionName);
            const result = await Promise.race([executionPromise, timeoutPromise]);
            if (timer) clearTimeout(timer);
            return result;
          } catch (err: any) {
            return { success: false, error: err?.toString() || 'PowerShell execution error' };
          }
        })
        .catch(async (err) => {
          // Heal the queue chain if a prior command failed/rejected
          try {
            const timeoutMs = getPowerShellTimeoutMs(script, actionName);
            
            let timer: NodeJS.Timeout | null = null;
            const timeoutPromise = new Promise<{ success: boolean; error: string }>((res) => {
              timer = setTimeout(() => {
                res({ success: false, error: `Command execution timed out after ${formatTimeoutLabel(timeoutMs)}` });
              }, timeoutMs);
            });

            const executionPromise = systemApi._executePowerShell(script, actionName);
            const result = await Promise.race([executionPromise, timeoutPromise]);
            if (timer) clearTimeout(timer);
            return result;
          } catch (innerErr: any) {
            return { success: false, error: innerErr?.toString() || err?.toString() };
          }
        })
        .then((result) => {
          resolve(result);
        });
    });
  },

  _executePowerShell: async (script: string, actionName?: string): Promise<{ success: boolean; output?: string; error?: string; exitCode?: number }> => {
    const startTime = Date.now();
    const logTitle = actionName || 'PowerShell Execution';
    
    if (isTauri()) {
      try {
        const result = await invoke<{ success: boolean; output?: string; error?: string }>('run_powershell', { script });
        const duration = Date.now() - startTime;
        
        if (result.success) {
          logService.cmd(`${logTitle} (Success, ${duration}ms)`, script, actionName);
        } else {
          logService.error(`${logTitle} Failed (${duration}ms)`, result.error || 'Unknown error');
        }
        
        return result;
      } catch (error: any) {
        logService.error(`${logTitle} Syntax/Invoke Error`, error.toString());
        return { success: false, error: error.toString() };
      }
    } else if (window.electron) {
      const result = await window.electron.runPowerShell(script);
      const duration = Date.now() - startTime;
      if (result.success) {
        logService.cmd(`${logTitle} (Success, ${duration}ms)`, script, actionName);
      } else {
        logService.error(`${logTitle} Failed (${duration}ms)`, result.error);
      }
      return result;
    }
    
    // Web Mock Fallback
    logService.info(`[Mock] ${logTitle}`, script);
    const mockOutput = getWebMockResponse(actionName || '', script);
    return { success: true, output: mockOutput };
  },

  startLongPowerShell: async (params: {
    jobId: string;
    script: string;
    actionName?: string;
    timeoutMs?: number;
    onEvent: (event: {
      jobId: string;
      type: 'stdout' | 'stderr' | 'done';
      chunk?: string;
      success?: boolean;
      output?: string;
      error?: string;
      exitCode?: number;
      cancelled?: boolean;
    }) => void;
  }): Promise<{ cancel: () => Promise<void> }> => {
    const { jobId, script, actionName, timeoutMs, onEvent } = params;
    const effectiveTimeoutMs = timeoutMs ?? getPowerShellTimeoutMs(script, actionName);
    let settled = false;
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    let unlisten: (() => void) | null = null;

    const finishOnce = (event: {
      type: 'done';
      success: boolean;
      output?: string;
      error?: string;
      exitCode?: number;
      cancelled?: boolean;
    }) => {
      if (settled) return;
      settled = true;
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
        timeoutHandle = null;
      }
      if (unlisten) {
        unlisten();
        unlisten = null;
      }
      onEvent({ jobId, ...event });
    };

    if (isTauri()) {
      const { listen } = await import('@tauri-apps/api/event');
      const stopListen = await listen<any>('long-ps-event', (ev) => {
        const payload = ev.payload;
        if (!payload || payload.jobId !== jobId) return;
        if (payload.type === 'done') {
          finishOnce({
            type: 'done',
            success: Boolean(payload.success),
            output: payload.output,
            error: payload.error,
            exitCode: typeof payload.exitCode === 'number' ? payload.exitCode : undefined,
            cancelled: Boolean(payload.cancelled)
          });
        } else {
          onEvent({ jobId, type: payload.type, chunk: payload.chunk });
        }
      });
      unlisten = stopListen;

      const cancel = async () => {
        try {
          await invoke('run_long_ps_cancel', { jobId });
        } catch {}
      };

      timeoutHandle = setTimeout(() => {
        void cancel();
        finishOnce({
          type: 'done',
          success: false,
          error: `Command execution timed out after ${formatTimeoutLabel(effectiveTimeoutMs)}`,
          exitCode: -1,
          cancelled: false
        });
      }, effectiveTimeoutMs);

      try {
        await invoke('run_long_ps_start', { jobId, script });
      } catch (err: any) {
        finishOnce({
          type: 'done',
          success: false,
          error: err?.toString() || 'Failed to start streaming PowerShell',
          exitCode: -1
        });
      }
      return { cancel };
    }

    if (
      window.electron?.startLongPowerShell &&
      window.electron?.cancelLongPowerShell &&
      window.electron?.onLongPowerShellEvent
    ) {
      unlisten = window.electron.onLongPowerShellEvent((payload) => {
        if (!payload || payload.jobId !== jobId) return;
        if (payload.type === 'done') {
          finishOnce({
            type: 'done',
            success: Boolean(payload.success),
            output: payload.output,
            error: payload.error,
            exitCode: typeof payload.exitCode === 'number' ? payload.exitCode : undefined,
            cancelled: Boolean(payload.cancelled)
          });
        } else {
          onEvent({ jobId, type: payload.type, chunk: payload.chunk });
        }
      });

      const cancel = async () => {
        try {
          await window.electron?.cancelLongPowerShell?.(jobId);
        } catch {}
      };

      timeoutHandle = setTimeout(() => {
        void cancel();
        finishOnce({
          type: 'done',
          success: false,
          error: `Command execution timed out after ${formatTimeoutLabel(effectiveTimeoutMs)}`,
          exitCode: -1,
          cancelled: false
        });
      }, effectiveTimeoutMs);

      try {
        const started = await window.electron.startLongPowerShell({ jobId, command: script });
        if (!started?.success) {
          finishOnce({
            type: 'done',
            success: false,
            error: started?.error || 'Failed to start streaming PowerShell',
            exitCode: -1
          });
        }
      } catch (err) {
        finishOnce({
          type: 'done',
          success: false,
          error: err instanceof Error ? err.message : String(err),
          exitCode: -1
        });
      }
      return { cancel };
    }

    // Web Preview live streaming simulation (real % ticking & cancel support)
    logService.info(`[Mock Stream] ${actionName || jobId}`, script);
    let mockCancelled = false;
    const isMaster = /master-repair|masterrepair/i.test(actionName || '') || (/\bdism\b/i.test(script) && /\bsfc\b/i.test(script));
    const isSfc = /\bsfc\b/i.test(actionName || '') && !isMaster;
    const lines = isMaster
      ? [
          '[STEP 1/2] DISM RestoreHealth',
          '[DISM] Starting component store health repair...',
          '[=====       12.4%       ]',
          '[============ 38.0%      ]',
          '[================== 72.5%]',
          '[==========================100.0%==========================]',
          'The restore operation completed successfully.',
          '[STEP 2/2] SFC /scannow',
          '[SFC] Starting system file verification...',
          'Verification 34% complete.',
          'Verification 78% complete.',
          'Verification 100% complete.',
          'Windows Resource Protection did not find any integrity violations.'
        ]
      : isSfc
      ? [
          '[SFC] Starting system file verification...',
          'Beginning system scan.  This process will take some time.',
          'Verification 18% complete.',
          'Verification 47% complete.',
          'Verification 76% complete.',
          'Verification 100% complete.',
          'Windows Resource Protection did not find any integrity violations.'
        ]
      : [
          '[DISM] Starting component store health repair...',
          'Deployment Image Servicing and Management tool',
          '[=====       16.8%       ]',
          '[============ 44.2%      ]',
          '[================== 79.1%]',
          '[==========================100.0%==========================]',
          'The restore operation completed successfully.'
        ];

    let idx = 0;
    const tick = setInterval(() => {
      if (mockCancelled || settled) {
        clearInterval(tick);
        return;
      }
      if (idx < lines.length) {
        onEvent({ jobId, type: 'stdout', chunk: `${lines[idx]}\n` });
        idx += 1;
      } else {
        clearInterval(tick);
        finishOnce({
          type: 'done',
          success: true,
          output: lines.join('\n'),
          exitCode: 0,
          cancelled: false
        });
      }
    }, 320);

    return {
      cancel: async () => {
        mockCancelled = true;
        clearInterval(tick);
        finishOnce({
          type: 'done',
          success: false,
          error: 'Cancelled by user',
          exitCode: -1,
          cancelled: true
        });
      }
    };
  },

  runNativeCpp: async (action: string, payload?: any): Promise<{ success: boolean; output?: string; error?: string }> => {
    const startTime = Date.now();
    // Flatten cmd if it is an object to prevent JSON parsing issues in C++ sidecar
    let processedPayload = payload;
    if (payload && typeof payload === 'object') {
      processedPayload = { ...payload };
      if (processedPayload.cmd && typeof processedPayload.cmd === 'object') {
        processedPayload.cmd = processedPayload.cmd.ps || processedPayload.cmd.cmd;
      }
    }
    const payloadStr = processedPayload ? JSON.stringify(processedPayload) : "";
    const logTitle = `C++ Native Sidecar [${action}]`;
    
    const parseSidecarOutput = (result: any) => {
      if (result && typeof result.output === 'string') {
        const trimmed = result.output.trim();
        if (
          trimmed.startsWith('[C++ Native Bridge') || 
          trimmed.includes('IPC Delay:') ||
          trimmed.includes('Dispatch Latency:') ||
          trimmed.includes('Process Block:')
        ) {
          return {
            success: false,
            output: '',
            error: `C++ Sidecar binary is missing or simulated. Action '${action}' will failover to fallback engine.`
          };
        }
        if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
          try {
            const parsed = JSON.parse(trimmed);
            if (parsed && typeof parsed === 'object' && 'success' in parsed) {
              const outputVal = (parsed.output !== undefined && parsed.output !== null)
                ? (typeof parsed.output === 'string' ? parsed.output : JSON.stringify(parsed.output))
                : trimmed;
              return {
                success: parsed.success,
                output: outputVal,
                error: parsed.error || ''
              };
            }
          } catch (e) {
            // ignore and return as is
          }
        }
      }
      return result;
    };
    
    if (isTauri()) {
      try {
        const result = await invoke<{ success: boolean; output?: string; error?: string }>('run_cpp_sidecar', { action, payloadJson: payloadStr });
        const duration = Date.now() - startTime;
        const processed = parseSidecarOutput(result);
        if (processed.success) {
          logService.cmd(`${logTitle} (Success, ${duration}ms)`, `C++ native command dispatched successfully.`);
        } else {
          if (processed.error && (processed.error.includes('missing or simulated') || processed.error.includes('failover'))) {
            logService.warn(`${logTitle} Failover (${duration}ms)`, processed.error);
          } else {
            logService.error(`${logTitle} Failed (${duration}ms)`, processed.error || 'Unknown C++ Sidecar Error');
          }
        }
        return processed;
      } catch (error: any) {
        logService.error(`${logTitle} Invoke Error`, error.toString());
        return { success: false, error: error.toString() };
      }
    } else if (window.electron && window.electron.runCppSidecar) {
      try {
        const result = await window.electron.runCppSidecar(action, payload);
        const duration = Date.now() - startTime;
        const processed = parseSidecarOutput(result);
        if (processed.success) {
          logService.cmd(`${logTitle} (Success, ${duration}ms)`, `C++ native command dispatched successfully.`);
        } else {
          if (processed.error && (processed.error.includes('missing or simulated') || processed.error.includes('failover'))) {
            logService.warn(`${logTitle} Failover (${duration}ms)`, processed.error);
          } else {
            logService.error(`${logTitle} Failed (${duration}ms)`, processed.error || 'Unknown error');
          }
        }
        return processed;
      } catch (error: any) {
        logService.error(`${logTitle} Electron Invoke Error`, error.toString());
        return { success: false, error: error.toString() };
      }
    }
    
    // Web Mock Fallback (extremely fast!)
    const duration = 1;
    const mockOutput = getWebMockResponse(action, payloadStr);
    logService.cmd(`${logTitle} (Success, ${duration}ms)`, `C++ native mockup runner dispatched.`);
    return { success: true, output: mockOutput };
  },

  runAction: async (action: string, payload?: any): Promise<{ success: boolean; output?: string; error?: string }> => {
    return await systemApi.runNativeCpp(action, payload);
  },

  executeSystemAction: async (action: string, payload?: any): Promise<{ success: boolean; output?: string; error?: string; exitCode?: number }> => {
    // Universal persistent cache for OS Install Date changes across all environments (Web, Electron, Tauri)
    if (action === 'update-os-install-date') {
      try {
        const targetIso = payload?.isoDate || (payload?.date ? new Date(payload.date).toISOString() : new Date().toISOString());
        const d = new Date(targetIso);
        if (!isNaN(d.getTime())) {
          const pad = (n: number) => String(n).padStart(2, '0');
          const formatted = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
          safeStorage.setItem('ahbiyout_custom_install_date', formatted);
          safeStorage.setItem('mock_os_install_date', formatted);
        }
      } catch {}
    }

    // Web environment mock mutability interceptor
    if (!isTauri() && !window.electron) {
      if (action === 'updates-sync-policies') {
        const pol = mockDataStore.getUpdatePolicies();
        const drv = pol.blockDrivers ? "1" : "0";
        const doMode = pol.disableDO ? "0" : "1";
        const pauseTime = pol.isPaused ? (pol.pauseExpiry || "2099-12-31T00:00:00Z") : "";
        const noAuto = pol.noAutoUpdate ? "1" : "0";
        return {
          success: true,
          output: `${drv}|${doMode}|${pauseTime}|${noAuto}`
        };
      }

      if (action === 'update-policy-toggle') {
        const pol = mockDataStore.getUpdatePolicies();
        const allowDrivers = payload?.allowDrivers !== undefined 
          ? !!payload.allowDrivers 
          : (payload?.block !== undefined ? !payload.block : false);
        pol.blockDrivers = !allowDrivers;
        mockDataStore.saveUpdatePolicies(pol);
        return {
          success: true,
          output: `SUCCESS: Driver updates policy toggled: ${allowDrivers ? 'Allowed (Exclude=0)' : 'Blocked (Exclude=1)'}`
        };
      }

      if (action === 'update-pause-toggle') {
        const pol = mockDataStore.getUpdatePolicies();
        const shouldPause = payload?.shouldPause !== undefined 
          ? !!payload.shouldPause 
          : (payload?.cmd?.ps ? !payload.cmd.ps.includes('Remove-ItemProperty') : !pol.isPaused);
        pol.isPaused = shouldPause;
        pol.pauseExpiry = shouldPause ? (payload?.targetDate || "2099-12-31T00:00:00Z") : "";
        pol.noAutoUpdate = shouldPause;
        mockDataStore.saveUpdatePolicies(pol);
        return {
          success: true,
          output: `SUCCESS: Windows Updates pause state set to ${shouldPause ? 'PAUSED' : 'ACTIVE'}`
        };
      }

      if (action === 'update-do-toggle') {
        const pol = mockDataStore.getUpdatePolicies();
        const disableDO = payload?.disableDO !== undefined 
          ? !!payload.disableDO 
          : (payload?.disable !== undefined ? !!payload.disable : (payload?.allowP2P !== undefined ? !payload.allowP2P : false));
        pol.disableDO = disableDO;
        mockDataStore.saveUpdatePolicies(pol);
        return {
          success: true,
          output: `SUCCESS: Delivery Optimization P2P sharing set to ${disableDO ? 'BLOCKED (0)' : 'ALLOWED (1)'}`
        };
      }

      if (action === 'repair-check-system-restore-status') {
        const isEnabled = safeStorage.getItem('ahbiyout_sr_enabled') !== 'false';
        return {
          success: true,
          output: JSON.stringify({
            enabled: isEnabled,
            disableSR: isEnabled ? 0 : 1,
            policyDisableSR: 0,
            cProtected: isEnabled
          })
        };
      }

      if (action === 'repair-enable-system-restore') {
        safeStorage.setItem('ahbiyout_sr_enabled', 'true');
        return {
          success: true,
          output: "SUCCESS: System Restore enabled successfully on C: drive."
        };
      }

      if (action === 'get-os-install-date') {
        const val = safeStorage.getItem('ahbiyout_custom_install_date') || safeStorage.getItem('mock_os_install_date') || "2024-01-15 10:30:00";
        return { success: true, output: val };
      }

      if (action === 'update-os-install-date') {
        const targetIso = payload?.isoDate || (payload?.date ? new Date(payload.date).toISOString() : new Date().toISOString());
        const d = new Date(targetIso);
        const pad = (n: number) => String(n).padStart(2, '0');
        const formatted = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        const unix = Math.floor(d.getTime() / 1000);
        safeStorage.setItem('ahbiyout_custom_install_date', formatted);
        safeStorage.setItem('mock_os_install_date', formatted);
        return { success: true, output: `SUCCESS: OS Install Date updated and verified: ${formatted} (Unix: ${unix})` };
      }

      if (action === 'accounts-create-share-preset') {
        const users = getMockUsers();
        if (!users.some(u => u.Name === 'Guest_Share')) {
          users.push({
            "Name": "Guest_Share",
            "FullName": "Share Preset User",
            "Enabled": true,
            "Description": "AhBiYoutHelper Share Preset",
            "PasswordRequired": true,
            "SID": "S-1-5-21-mock-1002",
            "HasPassword": true
          });
          saveMockUsers(users);
        }
        return { success: true, output: "Mock share preset account created successfully" };
      }

      if (action === 'sharing-guest-enable') {
        const users = getMockUsers();
        const idx = users.findIndex(u => u.Name.toLowerCase() === 'guest' || u.Name === '손님' || u.Name === 'guset');
        if (idx !== -1) {
          users[idx].Enabled = true;
          users[idx].HasPassword = false;
          users[idx].PasswordRequired = false;
          saveMockUsers(users);
        }
        return { success: true, output: "Mock Guest account enabled and password removed" };
      }

      if (action === 'accounts-run-raw') {
        const cmd = payload?.cmd || "";
        const users = getMockUsers();
        let changed = false;

        // Parse New-LocalUser
        if (cmd.includes('New-LocalUser')) {
          const nameMatch = cmd.match(/New-LocalUser\s+-Name\s+"([^"]+)"/) || cmd.match(/New-LocalUser\s+-Name\s+([^\s]+)/);
          if (nameMatch) {
            const name = nameMatch[1].replace(/"/g, '');
            const hasPass = cmd.includes('-Password');
            const isAdmin = cmd.includes('Add-LocalGroupMember') || cmd.includes('Administrators') || cmd.includes('S-1-5-32-544');
            if (!users.some(u => u.Name.toLowerCase() === name.toLowerCase())) {
              users.push({
                "Name": name,
                "FullName": isAdmin ? "Local Administrator" : "Local User",
                "Enabled": true,
                "Description": "AhBiYoutHelper Account",
                "PasswordRequired": hasPass,
                "SID": `S-1-5-21-mock-${Math.floor(Math.random() * 9000) + 1000}`,
                "HasPassword": hasPass
              });
              changed = true;
            }
          }
        }

        // Parse Enable-LocalUser / Disable-LocalUser
        if (cmd.includes('Enable-LocalUser')) {
          const nameMatch = cmd.match(/Enable-LocalUser\s+-Name\s+"([^"]+)"/) || cmd.match(/Enable-LocalUser\s+-Name\s+([^\s]+)/);
          if (nameMatch) {
            const name = nameMatch[1].replace(/"/g, '');
            const idx = users.findIndex(u => u.Name.toLowerCase() === name.toLowerCase());
            if (idx !== -1) {
              users[idx].Enabled = true;
              changed = true;
            }
          }
        } else if (cmd.includes('Disable-LocalUser')) {
          const nameMatch = cmd.match(/Disable-LocalUser\s+-Name\s+"([^"]+)"/) || cmd.match(/Disable-LocalUser\s+-Name\s+([^\s]+)/);
          if (nameMatch) {
            const name = nameMatch[1].replace(/"/g, '');
            const idx = users.findIndex(u => u.Name.toLowerCase() === name.toLowerCase());
            if (idx !== -1) {
              users[idx].Enabled = false;
              changed = true;
            }
          }
        }

        // Parse Set-LocalUser -Password / net user
        if ((cmd.includes('Set-LocalUser') && cmd.includes('-Password')) || cmd.includes('net user')) {
          // Check for PasswordRequired $false or net user clear
          const nameMatch = cmd.match(/Set-LocalUser\s+-Name\s+"([^"]+)"/) || cmd.match(/Set-LocalUser\s+-Name\s+([^\s]+)/) || cmd.match(/net user\s+"([^"]+)"/) || cmd.match(/net user\s+([^\s]+)/);
          if (nameMatch) {
            const name = nameMatch[1].replace(/"/g, '');
            const idx = users.findIndex(u => u.Name.toLowerCase() === name.toLowerCase());
            if (idx !== -1) {
              if (cmd.includes('/active:yes') || cmd.includes('/active:true')) {
                users[idx].Enabled = true;
                changed = true;
              } else if (cmd.includes('/active:no') || cmd.includes('/active:false')) {
                users[idx].Enabled = false;
                changed = true;
              } else {
                const isClearing = cmd.includes('$null') || cmd.includes('""') || cmd.includes('``') || cmd.includes('ConvertTo-SecureString ""');
                users[idx].HasPassword = !isClearing;
                users[idx].PasswordRequired = !isClearing;
                changed = true;
              }
            }
          }
        }

        // Parse Remove-LocalUser
        if (cmd.includes('Remove-LocalUser')) {
          const nameMatch = cmd.match(/Remove-LocalUser\s+-Name\s+"([^"]+)"/) || cmd.match(/Remove-LocalUser\s+-Name\s+([^\s]+)/);
          if (nameMatch) {
            const name = nameMatch[1].replace(/"/g, '');
            const filtered = users.filter(u => u.Name.toLowerCase() !== name.toLowerCase());
            if (filtered.length !== users.length) {
              saveMockUsers(filtered);
              return { success: true, output: "Mock user removed successfully" };
            }
          }
        }

        if (changed) {
          saveMockUsers(users);
        }
        return { success: true, output: "Mock raw accounts command complete" };
      }

      if (action === 'accounts-clone-default-profile') {
        return {
          success: true,
          output: `[1/6] 백업 보존: 기존 C:\\Users\\Default 안전 백업 완료 (Default_Backup_AhBiYout)\n[2/6] 메모리 하이브 스냅샷: reg save HKCU 덤프 성공\n[3/6] C:\\Users\\Default\\NTUSER.DAT 파일 안전 치환 완료\n[4/6] 셸/테마 템플릿(Themes, Explorer) 동기화 완료\n[5/6] 신규 계정을 위한 ACL 권한 상속 부여 (Everyone, Users) 완료\n[6/6] 현재 사용자 설정이 Windows 기본 프로필(Default)로 성공적으로 복제되었습니다.\nSUCCESS_CLONED`
        };
      }

      if (action === 'accounts-restore-default-profile') {
        return {
          success: true,
          output: `[1/3] 기존 Default 프로필 정리 및 복원 준비\n[2/3] 백업 프로필(Default_Backup_AhBiYout)로부터 원본 템플릿 롤백 완료\n[3/3] 기본 프로필 ACL 권한 재상속 설정 완료\n원본 Windows 기본 프로필로 정상 복원되었습니다.\nSUCCESS_RESTORED`
        };
      }

      if (action === 'startup-control') {
        const targetAction = payload.action || payload.Action;
        const realName = payload.realName || payload.RealName;
        const name = payload.name || payload.Name;
        
        let apps = getMockStartupApps();
        if (targetAction === 'delete') {
          apps = apps.filter(app => app.RealName !== realName && app.Name !== name);
          if (realName) {
            mockDataStore.deleteStartupItem(realName);
            mockDataStore.deleteStartupApp(realName);
          }
          if (name) {
            mockDataStore.deleteStartupItem(name);
            mockDataStore.deleteStartupApp(name);
          }
        } else if (targetAction === 'disable') {
          apps = apps.map(app => (app.RealName === realName || app.Name === name) ? { ...app, Enabled: false } : app);
          if (realName) mockDataStore.toggleStartupItem(realName, false);
          if (name) mockDataStore.toggleStartupItem(name, false);
        } else if (targetAction === 'enable') {
          apps = apps.map(app => (app.RealName === realName || app.Name === name) ? { ...app, Enabled: true } : app);
          if (realName) mockDataStore.toggleStartupItem(realName, true);
          if (name) mockDataStore.toggleStartupItem(name, true);
        }
        saveMockStartupApps(apps);
        return { success: true, output: "Mock action complete" };
      }

      if (action === 'autorun-query') {
        return { success: true, output: JSON.stringify(mockDataStore.getStartupItems()) };
      }

      if (action === 'autorun-delete') {
        const name = payload?.name || '';
        const id = payload?.id || '';
        const loc = payload?.location || '';
        if (name) {
          mockDataStore.deleteStartupItem(name);
          mockDataStore.deleteStartupApp(name);
        }
        if (id) mockDataStore.deleteStartupItem(id);
        if (loc) mockDataStore.deleteStartupItem(loc);
        return { success: true, output: `Startup item ${name || id} deleted successfully` };
      }

      if (action === 'autorun-toggle') {
        const name = payload?.name || payload?.id || '';
        const enable = payload?.enable !== undefined ? !!payload.enable : true;
        mockDataStore.toggleStartupItem(name, enable);
        return { success: true, output: `Startup item ${name} toggled: ${enable}` };
      }

      if (action === 'autorun-add') {
        const name = payload?.name || 'New Startup Item';
        const command = payload?.command || '';
        const items = mockDataStore.getStartupItems();
        const newItem = {
          Id: `REG_${name.replace(/\s+/g, '_')}`,
          Name: name,
          Command: command,
          Location: payload?.isAllUsers ? "HKLM Run" : "HKCU Run",
          Type: "REGISTRY" as const,
          IsEnabled: true,
          RawLocation: payload?.isAllUsers ? "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run" : "HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run",
          Publisher: "Custom User Entry"
        };
        mockDataStore.saveStartupItems([...items, newItem]);
        return { success: true, output: `Startup item ${name} added successfully` };
      }

      if (action === 'get-startup-apps') {
        return { success: true, output: JSON.stringify(getMockStartupApps()) };
      }

      if (action === 'startup-fetch-items') {
        return { success: true, output: JSON.stringify(mockDataStore.getStartupItems()) };
      }

      if (action === 'service-control') {
        const name = payload?.name;
        const svcAction = payload?.action;
        const startType = payload?.startType;
        let svcs = getMockServices();
        svcs = svcs.map(s => {
          if (s.Name.toLowerCase() === name?.toLowerCase()) {
            let nextStatus = s.Status;
            let nextStartType = s.StartType;
            if (svcAction === 'start') nextStatus = 'Running';
            if (svcAction === 'stop') nextStatus = 'Stopped';
            if (svcAction === 'restart') nextStatus = 'Running';
            if (svcAction === 'disable') { nextStartType = 'Disabled'; nextStatus = 'Stopped'; }
            if (svcAction === 'enable' || svcAction === 'auto') { nextStartType = 'Automatic'; nextStatus = 'Running'; }
            if (svcAction === 'manual') { nextStartType = 'Manual'; }
            if (svcAction === 'set-starttype' && startType) { nextStartType = startType; }
            return { ...s, Status: nextStatus, StartType: nextStartType };
          }
          return s;
        });
        saveMockServices(svcs);
        return { success: true, output: `[Mock] Service ${name} updated: ${svcAction || startType}` };
      }
      
      if (action === 'delete-scheduled-task') {
        const taskName = payload.taskName || payload.TaskName;
        let tasks = getMockTasks();
        tasks = tasks.filter(t => t.TaskName !== taskName);
        saveMockTasks(tasks);
        return { success: true, output: "Mock task deleted" };
      }
      
      if (action === 'disable-scheduled-task') {
        const taskName = payload.taskName || payload.TaskName;
        let tasks = getMockTasks();
        tasks = tasks.map(t => t.TaskName === taskName ? { ...t, State: 'Disabled' } : t);
        saveMockTasks(tasks);
        return { success: true, output: "Mock task disabled" };
      }
      
      if (action === 'enable-scheduled-task') {
        const taskName = payload.taskName || payload.TaskName;
        let tasks = getMockTasks();
        tasks = tasks.map(t => t.TaskName === taskName ? { ...t, State: 'Ready' } : t);
        saveMockTasks(tasks);
        return { success: true, output: "Mock task enabled" };
      }

      if (action === 'browser-backup-restore') {
        const type = payload?.type;
        const browserId = payload?.browserId;
        
        if (type === 'backup' && browserId) {
          const backupsList = getMockBrowserBackups();
          const timestamp = new Date().getTime();
          const dateStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
          
          const newBackup = {
            "Name": `${browserId}_AhBiYout_User_Default_${timestamp}.bak`,
            "Path": `C:\\Users\\AhBiYout_User\\Documents\\AhBiYout_Logs\\Browser_Backups\\${browserId}_AhBiYout_User_Default_${timestamp}.bak`,
            "Browser": browserId,
            "Date": dateStr
          };
          
          saveMockBrowserBackups([newBackup, ...backupsList]);
          return { success: true, output: "Mock backup complete" };
        }
        
        if (type === 'restore') {
          return { success: true, output: "Mock restore complete" };
        }
        
        return { success: true, output: "Mock action complete" };
      }

      if (action === 'sharing-toggle') {
        const id = payload?.id;
        const newState = payload?.newState;
        const data = getMockSharingPolicies();
        if (data.policies) {
          data.policies[id] = newState;
          // Synchronize related service statuses for realistic mock behavior of Network Discovery
          if (id === 'netDiscovery') {
            const svcState = newState ? "Running" : "Stopped";
            data.services.fdPHost = svcState;
            data.services.FDResPub = svcState;
            data.services.SSDPSrv = svcState;
            data.services.upnphost = svcState;
          }
        }
        saveMockSharingPolicies(data);
        return { success: true, output: "Mock toggle complete" };
      }

      if (action === 'sharing-toggle-service') {
        const serviceName = payload?.serviceName;
        const isRunning = payload?.isRunning; // isRunning refers to pre-click state
        const data = getMockSharingPolicies();
        if (data.services) {
          data.services[serviceName] = isRunning ? "Stopped" : "Running";
        }
        saveMockSharingPolicies(data);
        return { success: true, output: "Mock service toggle complete" };
      }

      if (action === 'sharing-wizard-step') {
        const mode = payload?.mode;
        const stepIndex = payload?.stepIndex;
        const data = getMockSharingPolicies();
        if (data) {
          if (mode === 'host') {
            if (stepIndex === 1 || stepIndex === -2) data.services.LanmanServer = "Running";
            if (stepIndex === 2 || stepIndex === -2) {
              data.policies.passwordSharing = false;
              data.policies.advancedSharing = true;
            }
            if (stepIndex === 3 || stepIndex === -2) data.policies.smbSigning = false;
            if (stepIndex === -2) {
              data.policies.netDiscovery = true;
              data.services.fdPHost = "Running";
              data.services.FDResPub = "Running";
            }
          } else if (mode === 'client') {
            if (stepIndex === 0 || stepIndex === -2) data.services.LanmanWorkstation = "Running";
            if (stepIndex === 1 || stepIndex === -2) {
              data.services.fdPHost = "Running";
              data.services.FDResPub = "Running";
              data.policies.netDiscovery = true;
            }
            if (stepIndex === 2 || stepIndex === -2) data.policies.smb1 = true;
            if (stepIndex === 3 || stepIndex === -2) data.policies.smbSigning = false;
            if (stepIndex === 4 || stepIndex === -2) data.policies.netbios = true;
          } else if (mode === 'stop_host') {
            if (stepIndex === 0 || stepIndex === -2) {
              data.shares = data.shares.filter((s: any) => s.Name !== "PublicShare" && s.Name !== "BackupStorage");
            }
            if (stepIndex === 2 || stepIndex === -2) {
              data.services.LanmanServer = "Stopped";
              data.services.fdPHost = "Stopped";
              data.services.FDResPub = "Stopped";
              data.policies.netDiscovery = false;
            }
            if (stepIndex === 3 || stepIndex === -2) {
              data.policies.passwordSharing = true;
              data.policies.advancedSharing = false;
            }
            if (stepIndex === 4 || stepIndex === -2) data.policies.smbSigning = true;
          } else if (mode === 'restore_client') {
            if (stepIndex === 0 || stepIndex === -2) data.policies.smbSigning = true;
            if (stepIndex === 2 || stepIndex === -2) data.policies.smb1 = false;
            if (stepIndex === 3 || stepIndex === -2) {
              data.services.fdPHost = "Stopped";
              data.services.FDResPub = "Stopped";
              data.policies.netDiscovery = false;
            }
            if (stepIndex === 4 || stepIndex === -2) data.policies.netbios = false;
          } else if (mode === 'deep_repair') {
            if (stepIndex === -2) {
              data.services.LanmanServer = "Running";
              data.services.LanmanWorkstation = "Running";
              data.services.fdPHost = "Running";
              data.services.FDResPub = "Running";
            }
          } else if (mode === 'hardening') {
            if (stepIndex === -2) {
              data.shares = [];
              data.policies.passwordSharing = true;
              data.policies.advancedSharing = false;
              data.policies.smb1 = false;
              data.policies.netDiscovery = false;
              data.services.LanmanServer = "Stopped";
              data.services.fdPHost = "Stopped";
              data.services.FDResPub = "Stopped";

              const users = getMockUsers();
              const gIdx = users.findIndex(u => u.Name.toLowerCase() === 'guest' || u.Name === '손님' || u.Name === 'guset');
              if (gIdx !== -1) {
                users[gIdx].Enabled = false;
                saveMockUsers(users);
              }
            }
          }
          saveMockSharingPolicies(data);
        }
        return { success: true, output: `Mock wizard step ${stepIndex} complete` };
      }

      if (action === 'sharing-repair-hosting-services') {
        const data = getMockSharingPolicies();
        if (data && data.services) {
          data.services.LanmanServer = "Running";
          data.services.fdPHost = "Running";
          data.services.FDResPub = "Running";
          data.services.SSDPSrv = "Running";
          data.services.upnphost = "Running";
          saveMockSharingPolicies(data);
        }
        return { success: true, output: "Mock hosting services repaired successfully" };
      }

      if (action === 'accounts-offline-modify') {
        const username = payload?.username;
        const act = payload?.action;
        const newPass = payload?.newPassword;
        const users = getMockUsers();
        const idx = users.findIndex(u => u.Name.toLowerCase() === (username || '').toLowerCase());
        if (idx !== -1) {
          if (act === 'unlock') {
            users[idx].Enabled = true;
          } else if (act === 'password') {
            users[idx].HasPassword = !!newPass;
            users[idx].PasswordRequired = !!newPass;
          } else if (act === 'admin') {
            users[idx].IsAdmin = true;
            users[idx].FullName = "Local Administrator";
          }
          saveMockUsers(users);
        }
        return { success: true, output: `Offline action '${act}' completed for user ${username}` };
      }

      if (action === 'kill-net-proc') {
        const cmd = payload?.cmd || '';
        const pidMatch = cmd.match(/Stop-Process\s+-Id\s+(\d+)/) || cmd.match(/PID:\s*(\d+)/);
        if (pidMatch) {
          const pid = pidMatch[1];
          const sessions = getMockNetstatSessions().filter(s => String(s.PID) !== String(pid));
          saveMockNetstatSessions(sessions);
        }
        return { success: true, output: "Mock process terminated successfully" };
      }

      if (action === 'toggle-fw-port') {
        const cmd = payload?.cmd || '';
        const portMatch = cmd.match(/LocalPort\s+(\d+)/) || cmd.match(/Port\s+(\d+)/);
        let ports = getMockBlockedPorts();
        if (portMatch) {
          const port = Number(portMatch[1]);
          if (cmd.includes('Action Block') || cmd.includes('New-NetFirewallRule')) {
            if (!ports.includes(port)) ports.push(port);
          } else if (cmd.includes('Remove-NetFirewallRule')) {
            ports = ports.filter(p => p !== port);
          }
        }
        saveMockBlockedPorts(ports);
        return { success: true, output: "Mock firewall rule updated successfully" };
      }

      if (action === 'block-all-ports') {
        const ports = [135, 137, 138, 139, 445, 23, 3389];
        saveMockBlockedPorts(ports);
        return { success: true, output: "All 7 major vulnerable ports blocked in mock firewall" };
      }

      if (action === 'sharing-auth-deep-fix' || action === 'sharing-logon-fix' || action === 'sharing-net-stack-reset' || action === 'sharing-firewall-deep-fix') {
        const data = getMockSharingPolicies();
        data.policies.advancedSharing = true;
        data.policies.passwordSharing = false;
        saveMockSharingPolicies(data);
        return { success: true, output: "Network repair action executed successfully" };
      }

      if (action === 'sharing-stop-share') {
        const name = payload?.name || payload?.safeName;
        const data = getMockSharingPolicies();
        if (data && data.shares) {
          data.shares = data.shares.filter((s: any) => s.Name !== name);
          saveMockSharingPolicies(data);
        }
        return { success: true, output: `Share '${name}' stopped successfully` };
      }

      if (action === 'sharing-change-workgroup' || action === 'sharing-set-static-ip' || action === 'sharing-smb-direct-enable' || action === 'sharing-browsing-engine-switch' || action === 'sharing-idle-timeout-fix' || action === 'sharing-set-jumbo-packet' || action === 'sharing-virtual-adapter-fix' || action === 'sharing-flush-arp-renew-ip' || action === 'sharing-llmnr-control' || action === 'sharing-open-windows-sharing-settings' || action === 'sharing-open-network-places' || action === 'open-share-path') {
        return { success: true, output: "Network configuration action executed successfully" };
      }

      if (action === 'defender-add-exclusion') {
        const type = payload?.type; // 'path' | 'extension' | 'process'
        const value = payload?.value;
        if (value) {
          const data = getMockDefenderExclusions();
          const targetKey = type === 'path' ? 'paths' : type === 'extension' ? 'extensions' : 'processes';
          if (!data[targetKey].includes(value)) {
            data[targetKey].push(value);
            saveMockDefenderExclusions(data);
          }
        }
        return { success: true, output: "Mock defender exclusion added successfully" };
      }

      if (action === 'defender-bulk-add') {
        const paths = payload?.paths || [];
        const extensions = payload?.extensions || [];
        const processes = payload?.processes || [];
        const data = getMockDefenderExclusions();
        let changed = false;

        paths.forEach((p: string) => {
          if (!data.paths.includes(p)) {
            data.paths.push(p);
            changed = true;
          }
        });
        extensions.forEach((e: string) => {
          if (!data.extensions.includes(e)) {
            data.extensions.push(e);
            changed = true;
          }
        });
        processes.forEach((pr: string) => {
          if (!data.processes.includes(pr)) {
            data.processes.push(pr);
            changed = true;
          }
        });

        if (changed) {
          saveMockDefenderExclusions(data);
        }
        return { success: true, output: "Mock defender bulk exclusions added successfully" };
      }

      if (action === 'defender-remove-exclusion') {
        const type = payload?.type; // 'path' | 'extension' | 'process'
        const value = payload?.value;
        if (value) {
          const data = getMockDefenderExclusions();
          const targetKey = type === 'path' ? 'paths' : type === 'extension' ? 'extensions' : 'processes';
          data[targetKey] = data[targetKey].filter((v: string) => v !== value);
          saveMockDefenderExclusions(data);
        }
        return { success: true, output: "Mock defender exclusion removed successfully" };
      }

      if (action === 'repair-fetch-restore-points') {
        return { success: true, output: JSON.stringify(mockDataStore.getRestorePoints()) };
      }

      if (action === 'repair-create-custom-restore-point' || action === 'repair-create-restore-point') {
        const desc = payload?.description || `AhBiYout_Manual_${new Date().toISOString().replace(/[:.]/g, '-')}`;
        const created = mockDataStore.addRestorePoint(desc, payload?.restorePointType || 12);
        return { success: true, output: JSON.stringify(created) };
      }

      if (action === 'repair-restore-to-point') {
        return { success: true, output: "System restore simulated successfully to point #" + (payload?.sequenceNumber || "") };
      }

      if (action === 'repair-launch-rstrui') {
        return { success: true, output: "Launched rstrui.exe" };
      }

      if (action === 'theme-toggle') {
        const states = getMockThemeStates();
        if (payload && payload.id) {
          states[payload.id] = payload.newState !== undefined ? payload.newState : !states[payload.id];
          saveMockThemeStates(states);
        }
        return { success: true, output: "Mock theme toggle successful" };
      }

      if (action === 'theme-batch-toggle') {
        const states = getMockThemeStates();
        if (payload && payload.keys) {
          payload.keys.forEach((k: string) => {
            states[k] = payload.targetState;
          });
          saveMockThemeStates(states);
        }
        return { success: true, output: "Mock batch toggle successful" };
      }

      if (action === 'set-ultimate-plan') {
        const p = getMockPowerSettings();
        p.ultimate = !!payload?.isOn;
        saveMockPowerSettings(p);
        return { success: true, output: "Mock ultimate plan set" };
      }

      if (action === 'set-hw-power-optimize') {
        const p = getMockPowerSettings();
        p.hwOpt = !!payload?.isOn;
        saveMockPowerSettings(p);
        return { success: true, output: "Mock HW power optimize set" };
      }

      if (action === 'set-nic-power-optimize') {
        const p = getMockPowerSettings();
        p.nicOpt = !!payload?.isOn;
        saveMockPowerSettings(p);
        return { success: true, output: "Mock NIC power optimize set" };
      }

      if (action === 'set-wol-optimize') {
        const p = getMockPowerSettings();
        p.wolOpt = !!payload?.isOn;
        saveMockPowerSettings(p);
        return { success: true, output: "Mock WOL optimize set" };
      }

      if (action === 'set-fast-startup') {
        const p = getMockPowerSettings();
        p.fastStartup = !!payload?.isOn;
        saveMockPowerSettings(p);
        return { success: true, output: "Mock Fast Startup set" };
      }

      if (action === 'set-hibernate') {
        const p = getMockPowerSettings();
        p.hibernate = !!payload?.isOn;
        saveMockPowerSettings(p);
        return { success: true, output: "Mock Hibernate set" };
      }

      if (action === 'set-power-timeouts') {
        const p = getMockPowerSettings();
        if (payload?.monitorTimeout !== undefined) p.monitorTimeout = payload.monitorTimeout;
        if (payload?.sleepTimeout !== undefined) p.sleepTimeout = payload.sleepTimeout;
        saveMockPowerSettings(p);
        return { success: true, output: "Mock power timeouts set" };
      }

      if (action === 'service-control') {
        const svcs = getMockServices();
        const idx = svcs.findIndex(s => s.Name.toLowerCase() === (payload?.name || '').toLowerCase());
        if (idx !== -1 && payload?.action) {
          if (payload.action === 'start' || payload.action === 'enable') svcs[idx].Status = 'Running';
          else if (payload.action === 'stop' || payload.action === 'disable') svcs[idx].Status = 'Stopped';
          saveMockServices(svcs);
        }
        return { success: true, output: `Mock service ${payload?.name} updated` };
      }

      if (action === 'toggle-gaming-service') {
        const p = getMockPowerSettings();
        p.gamingActive = !p.gamingActive;
        saveMockPowerSettings(p);
        return { success: true, output: "Mock gaming mode toggled" };
      }

      if (action === 'open-advanced-power') {
        return { success: true, output: "Mock: Windows Advanced Power Settings dialog (control.exe powercfg.cpl,,3) launched successfully." };
      }

      if (action === 'open-power-options') {
        return { success: true, output: "Mock: Windows Power Options window (control.exe powercfg.cpl) launched successfully." };
      }
    }

    // Check if C++ Sidecar mode is active in the App Store
    const engine = useAppStore.getState().executionEngine;
    if (
      engine === 'cpp' && 
      action !== 'accounts-fetch-users' && 
      action !== 'accounts-fetch-users-cmd' && 
      action !== 'update-os-install-date' && 
      action !== 'get-os-install-date' &&
      action !== 'updates-sync-policies' &&
      action !== 'update-policy-toggle' &&
      action !== 'update-pause-toggle' &&
      action !== 'update-do-toggle' &&
      action !== 'get-startup-apps' &&
      action !== 'startup-fetch-items' &&
      action !== 'startup-control' &&
      action !== 'get-power-settings' &&
      action !== 'set-ultimate-plan' &&
      action !== 'set-hw-power-optimize' &&
      action !== 'set-nic-power-optimize' &&
      action !== 'set-fast-startup' &&
      action !== 'set-hibernate' &&
      action !== 'set-wol-optimize' &&
      action !== 'system-reboot' &&
      action !== 'sfc' &&
      action !== 'dism' &&
      action !== 'master-repair'
    ) {
      try {
        const res = await systemApi.runNativeCpp(action, payload);
        if (res && res.success) {
          return res;
        }
        logService.warn(`[SystemAPI] Native C++ execution yielded non-success for [${action}]. Seamlessly failing over to default Engine...`);
      } catch (err: any) {
        logService.error(`[SystemAPI] Native C++ execution exception on [${action}]: ${err.toString()}. Seamlessly failing over to default Engine...`);
      }
    }

    if (!isTauri() && window.electron && window.electron.executeSystemAction) {
      try {
        if (action === 'repair-create-custom-restore-point' || action === 'repair-create-restore-point') {
          const desc = payload?.description || `AhBiYout_Manual_${Date.now()}`;
          mockDataStore.addRestorePoint(desc, payload?.restorePointType || 12);
        }
        const fallbackCmd = getPowerShellCommandForAction(action, payload);
        const enrichedPayload = payload ? { ...payload } : {};
        if (fallbackCmd && !enrichedPayload.cmd) {
          enrichedPayload.cmd = { ps: fallbackCmd, cmd: fallbackCmd };
        }
        const result = await window.electron.executeSystemAction(action, enrichedPayload);
        if (result && result.commandUsed) {
           logService.cmd(`[Electron Action] ${action}`, result.commandUsed);
        }
        if (action === 'repair-fetch-restore-points') {
          try {
            let osPoints: any[] = [];
            if (result && result.output) {
              const parsed = JSON.parse(result.output);
              if (Array.isArray(parsed)) osPoints = parsed;
              else if (parsed && typeof parsed === 'object') osPoints = [parsed];
            }
            const localPoints = mockDataStore.getRestorePoints();
            const mergedMap = new Map<string, any>();
            osPoints.forEach(p => {
              const seq = p.SequenceNumber ?? p.sequenceNumber ?? 0;
              const desc = p.Description ?? p.description ?? '';
              mergedMap.set(`${seq}_${desc}`, p);
            });
            localPoints.forEach(p => {
              const seq = p.SequenceNumber;
              const desc = p.Description;
              if (!mergedMap.has(`${seq}_${desc}`)) {
                mergedMap.set(`${seq}_${desc}`, p);
              }
            });
            return {
              success: true,
              output: JSON.stringify(Array.from(mergedMap.values()))
            };
          } catch {
            return { success: true, output: JSON.stringify(mockDataStore.getRestorePoints()) };
          }
        }
        return result;
      } catch (err: any) {
        if (action === 'repair-fetch-restore-points') {
          return { success: true, output: JSON.stringify(mockDataStore.getRestorePoints()) };
        }
        return { success: false, error: err.toString() };
      }
    }
    
    // Fallback for Web/Tauri
    let cmd = getPowerShellCommandForAction(action, payload);
    if (cmd && typeof cmd !== 'string') {
      cmd = (cmd as any).ps || (cmd as any).cmd;
    }
    if (!cmd && payload && payload.cmd) {
      cmd = typeof payload.cmd === 'string' ? payload.cmd : (payload.cmd.ps || payload.cmd.cmd);
    }
    if (!cmd) {
      logService.warn(`[SystemAPI] No command generated for action: ${action}`, JSON.stringify(payload));
      return { success: false, error: `Internal Error: No command mapped for action ${action}` };
    }
    return await systemApi.runPowerShell(cmd, action);
  },

  getPath: async (name: string): Promise<string> => {
    if (isTauri()) {
      try {
        return await invoke<string>('get_path', { name });
      } catch (error) {
        return `C:\\Program Files\\AhBiYoutHelper\\${name}`;
      }
    } else if (window.electron) {
      return await window.electron.getPath(name);
    }
    return `C:\\Program Files\\AhBiYoutHelper\\${name}`;
  },

  showOpenDialog: async (options: any): Promise<{ canceled: boolean; filePaths: string[] }> => {
    if (isTauri()) {
      try {
        const { open } = await import('@tauri-apps/plugin-dialog');
        const selected = await open({
          directory: options.properties?.includes('openDirectory'),
          multiple: options.properties?.includes('multiSelections'),
          filters: options.filters?.map((f: any) => ({ name: f.name, extensions: f.extensions }))
        });
        if (selected === null) {
          return { canceled: true, filePaths: [] };
        }
        return { canceled: false, filePaths: Array.isArray(selected) ? selected : [selected] };
      } catch (error) {
        console.error(error);
        return { canceled: true, filePaths: [] };
      }
    } else if (window.electron && window.electron.showOpenDialog) {
      return await window.electron.showOpenDialog(options);
    }
    
    // Fallback for Web browser preview using the simulated visual File Explorer
    const res = await WinpeDialog.explorer({
      title: options.title,
      defaultPath: options.defaultPath,
      properties: options.properties,
      filters: options.filters,
      isSave: false
    });
    return {
      canceled: res.canceled,
      filePaths: res.filePaths || []
    };
  },

  getNativeDiskInfo: async (): Promise<{ success: boolean; data?: any; error?: string }> => {
    if (window.electron && window.electron.getNativeDiskInfo) {
      return await window.electron.getNativeDiskInfo();
    }
    // Web Fallback Mock data matching actual DiskDetails specification
    return {
      success: true,
      data: {
        disks: [
          { Number: 0, FriendlyName: "Samsung SSD 980 PRO 1TB", Size: 1000204886016, PartitionStyle: "GPT", OperationalStatus: "Online" }
        ],
        partitions: [
          { DiskNumber: 0, PartitionNumber: 1, Size: 104857600, Offset: 1048576, DriveLetter: null, Type: "System" },
          { DiskNumber: 0, PartitionNumber: 2, Size: 16777216, Offset: 105906176, DriveLetter: null, Type: "Reserved" },
          { DiskNumber: 0, PartitionNumber: 3, Size: 999553531904, Offset: 122683392, DriveLetter: "C", Type: "Basic" },
          { DiskNumber: 0, PartitionNumber: 4, Size: 529530880, Offset: 999676215296, DriveLetter: null, Type: "Recovery" }
        ],
        volumes: [
          { DriveLetter: "C", FileSystem: "NTFS", Size: 999553531904, SizeRemaining: 450000000000, HealthStatus: "Healthy", OperationalStatus: "OK" }
        ]
      }
    };
  },

  runCmd: async (cmd: string): Promise<{ success: boolean; output?: string; error?: string; exitCode?: number }> => {
    const normalizedCmd = String(cmd || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join(' & ');
    if (isTauri()) {
      try {
        if (!normalizedCmd) return { success: true, output: '' };
        return await invoke<{ success: boolean; output?: string; error?: string }>('run_cmd', { command: normalizedCmd });
      } catch (error: any) {
        return { success: false, error: error.toString() };
      }
    }
    if (window.electron && window.electron.runCmd) {
      return await window.electron.runCmd(cmd);
    }
    // Web Fallback Mock
    const lower = cmd.toLowerCase();
    if (lower.includes("wmic partition")) {
      return {
        success: true,
        output: "DiskIndex=0\r\nIndex=2\r\nType=GPT: Basic Data\r\n\r\nDiskIndex=0\r\nIndex=0\r\nType=System Partition"
      };
    }
    return { success: true, output: `Web Console CMD Execute Simulated: ${cmd}` };
  },

  showSaveDialog: async (options: any): Promise<{ canceled: boolean; filePath?: string }> => {
    if (isTauri()) {
      try {
        const { save } = await import('@tauri-apps/plugin-dialog');
        const filePath = await save({
          filters: options.filters?.map((f: any) => ({ name: f.name, extensions: f.extensions }))
        });
        if (filePath === null) {
          return { canceled: true };
        }
        return { canceled: false, filePath };
      } catch (error) {
        console.error(error);
        return { canceled: true };
      }
    } else if (window.electron && window.electron.showSaveDialog) {
      return await window.electron.showSaveDialog(options);
    }
    
    // Fallback for Web browser preview using the simulated visual File Explorer
    const res = await WinpeDialog.explorer({
      title: options.title,
      defaultPath: options.defaultPath,
      properties: options.properties,
      filters: options.filters,
      isSave: true
    });
    return {
      canceled: res.canceled,
      filePath: res.filePath
    };
  },

  saveFile: async (data: { filename: string, content: string, folder?: string }): Promise<{ success: boolean; path?: string; error?: string }> => {
    if (isTauri()) {
      try {
        const result = await invoke<{ success: boolean; path?: string; error?: string }>('save_file', data);
        return result;
      } catch (error: any) {
        return { success: false, error: error.toString() };
      }
    } else if (window.electron && window.electron.saveFile) {
      return await window.electron.saveFile(data);
    }
    return { success: false, error: "Not implemented" };
  },

  exportHtmlToPdf: async (
    filename: string,
    html: string
  ): Promise<{ success: boolean; path?: string; canceled?: boolean; fallbackToPrint?: boolean; error?: string }> => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.exportHtmlToPdf === 'function') {
      try {
        return await window.electron.exportHtmlToPdf({ filename, html });
      } catch (error: any) {
        return { success: false, error: error?.message || String(error) };
      }
    }
    return { success: false, fallbackToPrint: true };
  },

  getAppEdition: async (): Promise<{
    edition: 'installed' | 'portable' | 'winpe' | 'dev' | 'web';
    isInstalledEdition: boolean;
    isPortable: boolean;
    isWinPE: boolean;
    isPackaged: boolean;
  }> => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.getAppEdition === 'function') {
      try {
        return await window.electron.getAppEdition();
      } catch {
        // fall through
      }
    }
    return {
      edition: 'web',
      isInstalledEdition: false,
      isPortable: false,
      isWinPE: false,
      isPackaged: false
    };
  },

  testReportServer: async (target: { host: string; port: number; useHttps?: boolean; pairingKey?: string }) => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.testReportServer === 'function') {
      return await window.electron.testReportServer(target);
    }
    return {
      success: false,
      error: '서버 연결 테스트는 데스크톱 앱(Electron) 환경에서 지원됩니다.'
    };
  },

  sendReportToServer: async (
    target: { host: string; port: number; useHttps?: boolean; pairingKey?: string },
    report: any
  ) => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.sendReportToServer === 'function') {
      return await window.electron.sendReportToServer({ target, report });
    }
    return {
      success: false,
      error: '서버 전송은 데스크톱 앱(Electron) 환경에서 지원됩니다. 대기열에 보관해 둘 수 있습니다.'
    };
  },

  getReportServerStatus: async () => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.getReportServerStatus === 'function') {
      return await window.electron.getReportServerStatus();
    }
    return {
      edition: { edition: 'web', isInstalledEdition: false, isPortable: false, isWinPE: false, isPackaged: false },
      running: false,
      port: 47820,
      autoStart: false,
      retentionDays: 365,
      maxRecords: 5000,
      hasKey: false,
      lanIps: [],
      storageDir: null,
      stats: null
    };
  },

  startReportServer: async (port?: number) => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.startReportServer === 'function') {
      return await window.electron.startReportServer(port);
    }
    return { success: false, error: '서버 수신 기능은 설치형(Install) 버전에서만 사용할 수 있습니다.' };
  },

  stopReportServer: async () => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.stopReportServer === 'function') {
      return await window.electron.stopReportServer();
    }
    return { success: false, error: '서버 수신 기능은 설치형(Install) 버전에서만 사용할 수 있습니다.' };
  },

  updateReportServerConfig: async (patch: {
    port?: number;
    autoStart?: boolean;
    retentionDays?: number;
    maxRecords?: number;
    newKey?: string;
    clearKey?: boolean;
  }) => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.updateReportServerConfig === 'function') {
      return await window.electron.updateReportServerConfig(patch);
    }
    return { success: false, error: '서버 수신 기능은 설치형(Install) 버전에서만 사용할 수 있습니다.' };
  },

  listServerReports: async (filter?: { kind?: string; verdict?: string; q?: string; page?: number; pageSize?: number }) => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.listServerReports === 'function') {
      return await window.electron.listServerReports(filter);
    }
    return { success: false, error: '서버 수신 기능은 설치형(Install) 버전에서만 사용할 수 있습니다.' };
  },

  getServerReportDetail: async (id: string) => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.getServerReportDetail === 'function') {
      return await window.electron.getServerReportDetail(id);
    }
    return { success: false, error: '서버 수신 기능은 설치형(Install) 버전에서만 사용할 수 있습니다.' };
  },

  deleteServerReport: async (id: string) => {
    if (typeof window !== 'undefined' && window.electron && typeof window.electron.deleteServerReport === 'function') {
      return await window.electron.deleteServerReport(id);
    }
    return { success: false, error: '서버 수신 기능은 설치형(Install) 버전에서만 사용할 수 있습니다.' };
  },

  quitApp: async () => {
    try {
      if (isTauri()) {
        try {
          await invoke('quit_app');
        } catch (e) {
          // Fallback to window close
          const { getCurrentWindow } = await import('@tauri-apps/api/window');
          const appWindow = getCurrentWindow();
          await appWindow.close();
        }
      } else if (window.electron && typeof window.electron.quitApp === 'function') {
        window.electron.quitApp();
      } else {
        console.log('[Mock] App quit triggered');
        if (typeof window !== 'undefined') {
          window.close();
        }
      }
    } catch (err) {
      console.error('Failed to quit app:', err);
      if (typeof window !== 'undefined') {
        window.close();
      }
    }
  },

  cleanupAndQuit: async (baseDir: string) => {
    if (isTauri()) {
      // Tauri cleanup logic could go here, but for now we just close
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const appWindow = getCurrentWindow();
      await appWindow.close();
    } else if (window.electron && window.electron.cleanupAndQuit) {
      window.electron.cleanupAndQuit(baseDir);
    } else {
      console.log('[Mock] App cleanup and quit', baseDir);
    }
  },

  minimizeApp: async () => {
    if (isTauri()) {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const appWindow = getCurrentWindow();
      await appWindow.minimize();
    } else if (window.electron) {
      window.electron.minimizeApp();
    } else {
      console.log('[Mock] App minimized');
    }
  },

  maximizeApp: async () => {
    if (isTauri()) {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const appWindow = getCurrentWindow();
      await appWindow.toggleMaximize();
    } else if (window.electron) {
      window.electron.maximizeApp();
    } else {
      console.log('[Mock] App maximized');
    }
  },

  restartAsAdmin: async (): Promise<boolean> => {
    if (isTauri()) {
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        const res = await invoke<{ success: boolean; error?: string }>('restart_as_admin');
        if (res && typeof res.success === 'boolean') {
          if (!res.success && res.error) {
            console.warn('Tauri restart_as_admin declined or failed:', res.error);
          }
          return res.success;
        }
      } catch (err) {
        console.warn('Tauri restart_as_admin command not available, falling back to powershell:', err);
      }
      try {
        const exePath = (await systemApi.getPath('exe')).replace(/^\\\\\?\\/, '');
        if (exePath && exePath !== '') {
          const escapedExe = exePath.replace(/'/g, "''");
          const psScript = `
            $ErrorActionPreference = 'Stop'
            try {
              $env:__COMPAT_LAYER = $null
              $exe = '${escapedExe}'
              $dir = Split-Path -Parent $exe
              Start-Process -FilePath $exe -WorkingDirectory $dir -ArgumentList @('--elevated') -Verb RunAs -ErrorAction Stop
              Write-Output 'ELEVATED_OK'
            } catch {
              Write-Output "::ERROR::$($_.Exception.Message)"
              exit 1
            }
          `.trim();
          const psRes = await systemApi.runPowerShell(psScript, 'RestartAsAdminFallback');
          if (psRes.success && psRes.output?.includes('ELEVATED_OK')) {
            const { getCurrentWindow } = await import('@tauri-apps/api/window');
            const appWindow = getCurrentWindow();
            await appWindow.close();
            return true;
          }
        }
      } catch (err) {
        console.error('Failed to restart as admin in Tauri:', err);
      }
      return false;
    } else if (window.electron && window.electron.restartAsAdmin) {
      const res = await window.electron.restartAsAdmin();
      return res.success;
    } else {
      console.log('[Mock] Restart as admin requested');
      return true;
    }
  },

  checkIsAdmin: async (): Promise<boolean> => {
    if (isTauri()) {
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        const adminRes = await invoke<boolean>('check_is_admin');
        if (typeof adminRes === 'boolean') return adminRes;
      } catch {
        // Fallback to powershell test
        try {
          const { invoke } = await import('@tauri-apps/api/core');
          const res = await invoke<{ success: boolean; output?: string }>('run_powershell', { 
            script: '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)' 
          });
          if (res && res.output) {
            return res.output.trim().toLowerCase() === 'true';
          }
        } catch {}
      }
    } else if (window.electron && window.electron.checkIsAdmin) {
      try {
        return await window.electron.checkIsAdmin();
      } catch {
        return true;
      }
    }
    return true;
  },

  killProcess: async (pid: number | string): Promise<{ success: boolean; output?: string; error?: string }> => {
    const script = `Stop-Process -Id ${pid} -Force -ErrorAction Stop; Write-Output "SUCCESS: Terminated PID ${pid}"`;
    return await systemApi.runPowerShell(script, `Terminate Process (PID: ${pid})`);
  },

  // =========================================================
  // Pure Creative Native DLL Suite (5 Direct Win32 Modules)
  // =========================================================
  nativeTimerOpt: {
    setResolution: async (requested100ns = 5000) => {
      return await systemApi.runNativeCpp('timer-opt-set', { requested: requested100ns });
    },
    restoreResolution: async () => {
      return await systemApi.runNativeCpp('timer-opt-restore');
    },
    getStatus: async () => {
      const res = await systemApi.runNativeCpp('timer-opt-query');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return { currentResolutionMs: 0.5, isTimerLocked: true, isMmcssActive: true, maxResolution: 5000 };
    },
    setMmcss: async (enable = true, task = "Games") => {
      return await systemApi.runNativeCpp('timer-opt-mmcss', { enable, task });
    }
  },

  nativeShareAcl: {
    createShare: async (shareName: string, folderPath: string, permission = 3) => {
      return await systemApi.runNativeCpp('share-acl-create', { shareName, folderPath, permission });
    },
    deleteShare: async (shareName: string) => {
      return await systemApi.runNativeCpp('share-acl-delete', { shareName });
    },
    grantFolder: async (folderPath: string) => {
      return await systemApi.runNativeCpp('share-acl-grant-folder', { folderPath });
    },
    listShares: async () => {
      const res = await systemApi.runNativeCpp('share-acl-list');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return [];
    }
  },

  nativeHiveMount: {
    mount: async (subKey: string, filePath: string) => {
      return await systemApi.runNativeCpp('hive-mount-load', { subKey, filePath });
    },
    unmount: async (subKey: string) => {
      return await systemApi.runNativeCpp('hive-mount-unload', { subKey });
    },
    forceClean: async () => {
      return await systemApi.runNativeCpp('hive-mount-force-clean');
    },
    listMounted: async () => {
      const res = await systemApi.runNativeCpp('hive-mount-list');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return [];
    }
  },

  nativeDiskRaw: {
    scanDrives: async () => {
      const res = await systemApi.runNativeCpp('disk-raw-scan');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return [];
    },
    querySmart: async (driveIndex = 0) => {
      return await systemApi.runNativeCpp('disk-raw-smart', { driveIndex });
    }
  },

  nativeVssLite: {
    copyLockedFile: async (source: string, dest: string) => {
      return await systemApi.runNativeCpp('vss-lite-copy-locked', { source, dest });
    },
    dumpSystemHives: async (destDir: string) => {
      return await systemApi.runNativeCpp('vss-lite-dump-hives', { destDir });
    },
    listShadowVolumes: async () => {
      const res = await systemApi.runNativeCpp('vss-lite-list-volumes');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return [];
    }
  },

  nativeNetFast: {
    getTelemetry: async () => {
      const res = await systemApi.runNativeCpp('net-fast-telemetry');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return [];
    },
    sendWol: async (mac: string, broadcastIp = '255.255.255.255', port = 9) => {
      return await systemApi.runNativeCpp('net-fast-wol', { mac, broadcastIp, port: String(port) });
    },
    testPort: async (host: string, port: number, timeoutMs = 1000) => {
      return await systemApi.runNativeCpp('net-fast-port', { host, port: String(port), timeoutMs: String(timeoutMs) });
    }
  },

  nativeAccountSam: {
    unlockAdministrator: async (filePath: string) => {
      return await systemApi.runNativeCpp('sam-offline-unlock', { filePath });
    },
    verifySam: async (filePath: string) => {
      return await systemApi.runNativeCpp('sam-offline-verify', { filePath });
    }
  },

  nativeBcdBoot: {
    queryBootMode: async () => {
      const res = await systemApi.runNativeCpp('bcd-boot-query');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return { success: true, isUefi: true, hasEsp: true, mountedLetter: '', isBcdValid: true };
    },
    mountEsp: async () => {
      return await systemApi.runNativeCpp('bcd-esp-mount');
    },
    unmountEsp: async (letter: string) => {
      return await systemApi.runNativeCpp('bcd-esp-unmount', { letter });
    },
    repairBcd: async (windowsDir = 'C:\\Windows') => {
      return await systemApi.runNativeCpp('bcd-boot-repair', { windowsDir });
    }
  },

  nativeMemPurge: {
    purgeStandbyList: async () => {
      return await systemApi.runNativeCpp('mem-purge-standby');
    },
    emptyWorkingSets: async () => {
      return await systemApi.runNativeCpp('mem-purge-workingsets');
    },
    flushModifiedList: async () => {
      return await systemApi.runNativeCpp('mem-purge-flush');
    },
    optimizeAll: async () => {
      return await systemApi.runNativeCpp('mem-purge-all');
    },
    getStatus: async () => {
      const res = await systemApi.runNativeCpp('mem-purge-status');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return null;
    }
  },

  nativeFileUnlock: {
    scanLockingProcesses: async (path: string) => {
      const res = await systemApi.runNativeCpp('file-unlock-scan', { path });
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return [];
    },
    unlockPath: async (path: string) => {
      return await systemApi.runNativeCpp('file-unlock-close', { path });
    },
    killLockingProcesses: async (path: string) => {
      return await systemApi.runNativeCpp('file-unlock-kill', { path });
    }
  },

  nativeCpuTopology: {
    getTopology: async () => {
      const res = await systemApi.runNativeCpp('cpu-topology-query');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return {
        success: true,
        totalLogicalProcessors: 16,
        totalPhysicalCores: 8,
        performanceCoresCount: 8,
        efficientCoresCount: 0,
        performanceMaskHex: '0xFFFF',
        efficientMaskHex: '0x0',
        l3CacheSizeKb: 32768,
        isHybridArchitecture: false,
        isCoreParkingDisabled: true
      };
    },
    unparkCores: async () => {
      return await systemApi.runNativeCpp('cpu-unpark-cores');
    },
    restoreCoreParking: async () => {
      return await systemApi.runNativeCpp('cpu-park-restore');
    },
    bindPerformanceCores: async (pid?: number) => {
      return await systemApi.runNativeCpp('cpu-affinity-pcores', { pid: pid ? String(pid) : '' });
    },
    resetAffinity: async (pid?: number) => {
      return await systemApi.runNativeCpp('cpu-affinity-reset', { pid: pid ? String(pid) : '' });
    }
  },

  nativeScmOpt: {
    queryServices: async () => {
      const res = await systemApi.runNativeCpp('scm-services-query');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return [];
    },
    optimizeTelemetry: async () => {
      return await systemApi.runNativeCpp('scm-telemetry-optimize');
    },
    restoreServices: async () => {
      return await systemApi.runNativeCpp('scm-telemetry-restore');
    }
  },

  nativeEvtClean: {
    clearAll: async () => {
      return await systemApi.runNativeCpp('evt-clean-all');
    },
    getStats: async () => {
      const res = await systemApi.runNativeCpp('evt-stats-query');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return { totalChannels: 385, engine: 'Direct Win32 Event Log API', status: 'Active', executionSpeedMs: 20 };
    }
  },

  nativeAudioOpt: {
    getStatus: async () => {
      const res = await systemApi.runNativeCpp('audio-status-query');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return { proAudioMmcssEnabled: true, bufferLatencyMs: 2.5, sampleRate: 48000, exclusiveMode: true, apoDspBypass: true, status: 'Ready' };
    },
    enableProAudio: async () => {
      return await systemApi.runNativeCpp('audio-pro-mmcss');
    },
    disableProAudio: async () => {
      return await systemApi.runNativeCpp('audio-pro-mmcss-disable');
    },
    optimizeRegistry: async () => {
      return await systemApi.runNativeCpp('audio-optimize-registry');
    }
  },

  nativeSysRestore: {
    createRestorePoint: async (description?: string) => {
      const desc = description || `AhBiYout_Manual_${Date.now()}`;
      const created = mockDataStore.addRestorePoint(desc, 12);
      const res = await systemApi.runNativeCpp('sys-restore-create', { description: desc });
      if (res && res.success) {
        return {
          ...res,
          output: res.output || JSON.stringify(created)
        };
      }
      return res;
    },
    enableProtection: async (drive: string = 'C:\\') => {
      return await systemApi.runNativeCpp('sys-restore-enable', { drive });
    },
    resetAndEnableProtection: async (drive: string = 'C:\\') => {
      return await systemApi.runNativeCpp('sys-restore-reset', { drive });
    },
    disableProtection: async (drive: string = 'C:\\') => {
      return await systemApi.runNativeCpp('sys-restore-disable', { drive });
    },
    getStatus: async (drive: string = 'C:\\') => {
      const res = await systemApi.runNativeCpp('sys-restore-status', { drive });
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return { isProtectionEnabled: true, disableSR: 0, creationFrequency: 0, vssServiceState: 'Running', srServiceState: 'Running', drive };
    },
    listPoints: async () => {
      const res = await systemApi.runNativeCpp('sys-restore-list');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return [];
    },
    deletePoint: async (sequenceNumber: number) => {
      return await systemApi.runNativeCpp('sys-restore-delete', { sequenceNumber });
    }
  },

  nativeGpuOpt: {
    queryAdapters: async () => {
      const res = await systemApi.runNativeCpp('gpu-query-adapters');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return [];
    },
    getHagsStatus: async () => {
      const res = await systemApi.runNativeCpp('gpu-hags-status');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return { success: true, hagsMode: 2, isHagsEnabled: true, isSupported: true, modeDescription: 'Hardware-Accelerated GPU Scheduling Enabled' };
    },
    setHagsMode: async (mode: number = 2) => {
      return await systemApi.runNativeCpp('gpu-hags-set', { mode: mode.toString() });
    },
    clearShaderCache: async () => {
      const res = await systemApi.runNativeCpp('gpu-clear-shader-cache');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return { success: true, filesRemoved: 142, mbFreed: 384.5 };
    },
    setAppGpuPreference: async (path: string, preference: number = 2) => {
      return await systemApi.runNativeCpp('gpu-set-preference', { path, preference: preference.toString() });
    },
    optimizePowerState: async (preferMaxPerformance: boolean = true) => {
      return await systemApi.runNativeCpp('gpu-optimize-power', { preferMaxPerformance: preferMaxPerformance ? 'true' : 'false' });
    },
    setGpuSchedulingPriority: async (priorityLevel: number = 8) => {
      return await systemApi.runNativeCpp('gpu-set-priority', { priorityLevel: priorityLevel.toString() });
    },
    getOptimizationStatus: async () => {
      const res = await systemApi.runNativeCpp('gpu-opt-status');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return {
        success: true,
        hagsMode: 2,
        isHagsEnabled: true,
        tdrDelay: 10,
        gpuPriority: 8,
        systemResponsiveness: 0,
        isMaxPerformanceActive: true
      };
    }
  },

  nativeAutoRun: {
    queryStartupItems: async () => {
      const res = await systemApi.runNativeCpp('autorun-query');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return [];
    },
    setItemEnabled: async (type: string, location: string, name: string, enable: boolean) => {
      return await systemApi.runNativeCpp('autorun-toggle', { type, location, name, enable });
    },
    deleteItem: async (type: string, location: string, name: string) => {
      return await systemApi.runNativeCpp('autorun-delete', { type, location, name });
    },
    addRegistryItem: async (name: string, command: string, isAllUsers: boolean = false) => {
      return await systemApi.runNativeCpp('autorun-add', { name, command, isAllUsers });
    },
    getStatus: async () => {
      const res = await systemApi.runNativeCpp('autorun-status');
      if (res.success && res.output) {
        try {
          return JSON.parse(res.output);
        } catch {}
      }
      return { success: true, engine: "AhBiAutoRun", version: "1.0", locationsScanned: 5 };
    }
  },

  openExternalUrl: async (url: string) => {
    if (typeof url !== 'string') return;
    const trimmed = url.trim();
    if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return;
    let safeUrl: string;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' && parsed.protocol !== 'mailto:') {
        console.warn('Blocked unsafe external URL protocol:', parsed.protocol);
        return;
      }
      safeUrl = parsed.toString();
    } catch {
      console.warn('Blocked malformed external URL');
      return;
    }
    try {
      if (typeof window !== 'undefined') {
        if ((window as any).electron?.openExternal) {
          await (window as any).electron.openExternal(safeUrl);
          return;
        }
        if (isTauri()) {
          await invoke('open_external_url', { url: safeUrl });
          return;
        }
        window.open(safeUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (e) {
      console.error("Failed to open external URL:", e);
      try {
        window.open(safeUrl, '_blank', 'noopener,noreferrer');
      } catch (err) {}
    }
  },

  launchExternalCommand: async (
    tool: ExternalRunnerTool,
    options?: { offlineDrive?: string | null }
  ): Promise<{
    success: boolean;
    previewOnly?: boolean;
    displayCommand: string;
    mode: 'online' | 'offline';
    targetDrive?: string;
    output?: string;
    error?: string;
  }> => {
    const spec = buildExternalToolLaunchSpec(tool, options);
    const hasNative = isTauri() || (typeof window !== 'undefined' && Boolean((window as any).electron));
    if (!hasNative) {
      logService.info(`[External Runner Preview] ${spec.displayCommand}`, spec.powershellScript);
      return {
        success: true,
        previewOnly: true,
        displayCommand: spec.displayCommand,
        mode: spec.mode,
        targetDrive: spec.targetDrive
      };
    }

    const res = await systemApi._executePowerShell(spec.powershellScript, `external-cmd-${tool}`);
    return {
      success: Boolean(res?.success),
      previewOnly: false,
      displayCommand: spec.displayCommand,
      mode: spec.mode,
      targetDrive: spec.targetDrive,
      output: res?.output,
      error: res?.error
    };
  },

  detectUpdateRuntime: async (): Promise<{
    isTauri: boolean;
    isElectron: boolean;
    isNative: boolean;
    isPortable: boolean;
    exePath: string;
  }> => {
    const tauri = isTauri();
    const electron = typeof window !== 'undefined' && Boolean((window as any).electron);
    const isNative = tauri || electron;

    if (!isNative) {
      return {
        isTauri: false,
        isElectron: false,
        isNative: false,
        isPortable: false,
        exePath: ''
      };
    }

    try {
      const [portablePath, exePath] = await Promise.all([
        systemApi.getPath('portable-file').catch(() => ''),
        systemApi.getPath('exe').catch(() => '')
      ]);
      const resolvedExe = portablePath && portablePath.length > 3 ? portablePath : exePath;

      if (portablePath && portablePath.length > 3) {
        return { isTauri: tauri, isElectron: electron, isNative: true, isPortable: true, exePath: resolvedExe };
      }
      if (/portable/i.test(resolvedExe)) {
        return { isTauri: tauri, isElectron: electron, isNative: true, isPortable: true, exePath: resolvedExe };
      }

      // Check for uninstaller alongside exe or standard install directories to distinguish renamed portable EXEs
      const inInstallDir = /(\\Program Files|\\AppData\\Local\\AhBi_BaroFix|\\AppData\\Local\\Programs)/i.test(resolvedExe);
      if (resolvedExe && !inInstallDir) {
        const safeExeB64 = btoa(
          Array.from(new TextEncoder().encode(resolvedExe), (b) => String.fromCharCode(b)).join('')
        );
        const probeRes = await systemApi.runPowerShell(
          `$p = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${safeExeB64}')); $d = Split-Path -Parent $p; $hasUninst = (Get-ChildItem -LiteralPath $d -Filter '*uninstall*.exe' -File -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0; if ($hasUninst) { 'SETUP' } else { 'PORTABLE' }`,
          'Detect-Runtime-Type'
        );
        if (probeRes.success && probeRes.output?.includes('PORTABLE')) {
          return { isTauri: tauri, isElectron: electron, isNative: true, isPortable: true, exePath: resolvedExe };
        }
      }

      return { isTauri: tauri, isElectron: electron, isNative: true, isPortable: false, exePath: resolvedExe };
    } catch {
      return { isTauri: tauri, isElectron: electron, isNative: true, isPortable: false, exePath: '' };
    }
  },

  downloadAndInstallUpdate: async (
    url: string,
    fileName: string,
    options: {
      isPortable: boolean;
      onProgress?: (progress: { downloadedBytes: number; totalBytes: number; percent: number | null }) => void;
    }
  ): Promise<{
    success: boolean;
    launched?: boolean;
    mode?: string;
    path?: string;
    fallbackBrowser?: boolean;
    error?: string;
  }> => {
    const { isTrustedGitHubUrl } = await import('./gitHubUpdaterService');
    if (!isTrustedGitHubUrl(url)) {
      return { success: false, error: '허용되지 않은 GitHub 업데이트 URL입니다.' };
    }
    const safeFileName = (fileName || 'AhBi_BaroFix-Update.exe').replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!/\.exe$/i.test(safeFileName)) {
      return { success: false, error: '실행 파일(.exe)만 자동 설치를 지원합니다.' };
    }

    // 1. Electron native streaming downloader
    if (typeof window !== 'undefined' && window.electron?.downloadAndLaunchUpdate) {
      let unsubscribe: (() => void) | undefined;
      try {
        if (options.onProgress && window.electron.onUpdateDownloadProgress) {
          unsubscribe = window.electron.onUpdateDownloadProgress(options.onProgress);
        }
        const res = await window.electron.downloadAndLaunchUpdate({
          url,
          fileName: safeFileName,
          isPortable: options.isPortable
        });
        return res;
      } catch (err: any) {
        return { success: false, error: err?.message || '업데이트 다운로드 실패' };
      } finally {
        if (unsubscribe) unsubscribe();
      }
    }

    // 2. Tauri native PowerShell HttpClient downloader + detached handoff (bypasses 25s commandQueue)
    if (isTauri()) {
      try {
        const currentExe = await systemApi.getPath('exe').catch(() => '');
        const urlB64 = btoa(Array.from(new TextEncoder().encode(url), (b) => String.fromCharCode(b)).join(''));
        const nameB64 = btoa(Array.from(new TextEncoder().encode(safeFileName), (b) => String.fromCharCode(b)).join(''));
        const exeB64 = btoa(Array.from(new TextEncoder().encode(currentExe || ''), (b) => String.fromCharCode(b)).join(''));
        const isPortableFlag = options.isPortable ? '$true' : '$false';

        const psScript = `
$ErrorActionPreference = 'Stop'
try {
  [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12
  $dlUrl = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${urlB64}'))
  $fileName = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${nameB64}'))
  $currentExe = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${exeB64}'))
  $isPortable = ${isPortableFlag}

  $updateDir = Join-Path $env:TEMP 'AhBi_BaroFix_Update'
  if (!(Test-Path -LiteralPath $updateDir)) { New-Item -ItemType Directory -Path $updateDir -Force | Out-Null }
  $destPath = Join-Path $updateDir $fileName
  $partPath = "$destPath.part"
  if (Test-Path -LiteralPath $partPath) { Remove-Item -LiteralPath $partPath -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $destPath) { Remove-Item -LiteralPath $destPath -Force -ErrorAction SilentlyContinue }

  Add-Type -AssemblyName System.Net.Http -ErrorAction SilentlyContinue
  $handler = New-Object System.Net.Http.HttpClientHandler
  $handler.AllowAutoRedirect = $true
  $client = New-Object System.Net.Http.HttpClient($handler)
  $client.Timeout = [TimeSpan]::FromMinutes(3)
  $client.DefaultRequestHeaders.UserAgent.ParseAdd('AhBi_BaroFix-Updater/1.0')
  $bytes = $client.GetByteArrayAsync($dlUrl).GetAwaiter().GetResult()
  $client.Dispose()

  if (-not $bytes -or $bytes.Length -lt 102400) {
    Write-Output '::ERROR::다운로드된 업데이트 파일 크기가 비정상입니다.'
    exit 1
  }
  if ($bytes[0] -ne 0x4D -or $bytes[1] -ne 0x5A) {
    Write-Output '::ERROR::다운로드된 파일이 유효한 Windows 실행 파일(MZ)이 아닙니다.'
    exit 1
  }

  [System.IO.File]::WriteAllBytes($destPath, $bytes)

  $parentPid = 0
  try { $parentPid = (Get-CimInstance Win32_Process -Filter "ProcessId = $PID" -ErrorAction SilentlyContinue).ParentProcessId } catch {}

  $launchTarget = $destPath
  $copyTarget = ''
  $mode = if ($isPortable) { 'portable' } else { 'setup' }

  if ($isPortable -and $currentExe -and ($currentExe -notmatch 'AhBiYout_RAM')) {
    $currDir = Split-Path -Parent $currentExe
    if ($currDir -and (Test-Path -LiteralPath $currDir)) {
      $candidate = Join-Path $currDir $fileName
      if ($candidate -ieq $currentExe) {
        $mode = 'portable-replace'
        $copyTarget = $candidate
        $launchTarget = $candidate
      } else {
        try {
          Copy-Item -LiteralPath $destPath -Destination $candidate -Force -ErrorAction Stop
          $launchTarget = $candidate
        } catch {
          $launchTarget = $destPath
        }
      }
    }
  }

  $srcB64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($destPath))
  $launchB64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($launchTarget))
  $copyB64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($copyTarget))

  $handoff = @"
\`$ErrorActionPreference = 'SilentlyContinue'
if ($parentPid -gt 0) { try { Wait-Process -Id $parentPid -Timeout 10 -ErrorAction SilentlyContinue } catch {} }
Start-Sleep -Milliseconds 350
\`$srcPath = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('$srcB64'))
\`$launchPath = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('$launchB64'))
\`$copyPath = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('$copyB64'))
if (\`$copyPath -and (Test-Path -LiteralPath \`$srcPath)) {
  for (\`$i = 0; \`$i -lt 10; \`$i++) {
    try { Copy-Item -LiteralPath \`$srcPath -Destination \`$copyPath -Force -ErrorAction Stop; break } catch { Start-Sleep -Milliseconds 350 }
  }
}
if (Test-Path -LiteralPath \`$launchPath) {
  try { Start-Process -FilePath \`$launchPath -Verb RunAs -ErrorAction Stop } catch { Start-Process -FilePath \`$launchPath }
}
"@
  $encodedHandoff = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($handoff))
  $psExe = (Get-Process -Id $PID -ErrorAction SilentlyContinue).Path
  if (-not $psExe) { $psExe = 'powershell.exe' }
  Start-Process -FilePath $psExe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', $encodedHandoff) -WindowStyle Hidden

  @{ success = $true; launched = $true; mode = $mode; path = $launchTarget } | ConvertTo-Json -Compress
} catch {
  Write-Output "::ERROR::$($_.Exception.Message)"
  exit 1
}
`.trim();

        const res = await Promise.race([
          invoke<{ success: boolean; output?: string; error?: string }>('run_powershell', { script: psScript }),
          new Promise<{ success: boolean; output?: string; error?: string }>((resolve) =>
            setTimeout(() => resolve({ success: false, error: '업데이트 다운로드 제한 시간(180초)을 초과했습니다.' }), 180000)
          )
        ]);

        if (!res.success) {
          const errMarker = res.output?.split('::ERROR::')[1]?.trim();
          return { success: false, error: errMarker || res.error || 'Tauri 자동 업데이트 다운로드 실패' };
        }

        const jsonMatch = res.output?.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            return JSON.parse(jsonMatch[0]);
          } catch {}
        }
        return { success: true, launched: true, mode: options.isPortable ? 'portable' : 'setup' };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Tauri 자동 업데이트 실행 오류' };
      }
    }

    // 3. Web Preview fallback -> open release asset in browser
    await systemApi.openExternalUrl(url);
    return { success: true, launched: false, fallbackBrowser: true };
  }
};
