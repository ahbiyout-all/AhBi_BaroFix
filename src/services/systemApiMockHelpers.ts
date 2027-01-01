import { safeStorage } from '@/utils/safeStorage';
import { mockDataStore } from './mockDataStore';

export const getMockStartupApps = (): any[] => mockDataStore.getStartupApps();
export const saveMockStartupApps = (apps: any[]) => mockDataStore.saveStartupApps(apps);

export const getMockTasks = (): any[] => {
  if (typeof window === 'undefined') return [];
  const stored = safeStorage.getItem('mock_scheduled_tasks');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      // fallback
    }
  }
  const defaultTasks = [
    {
      TaskName: 'GoogleUpdateTaskMachineUA',
      TaskPath: '\\Google\\Update',
      State: 'Ready',
      Author: 'Google LLC',
      Description: 'Keeps your Google software up to date.'
    },
    {
      TaskName: 'AdobeGCInvoker-1.0',
      TaskPath: '\\Adobe',
      State: 'Ready',
      Author: 'Adobe Systems Incorporated',
      Description: 'Invokes the Adobe GC Client Process.'
    },
    {
      TaskName: 'MicrosoftEdgeUpdateTaskMachineCore',
      TaskPath: '\\Microsoft\\EdgeUpdate',
      State: 'Ready',
      Author: 'Microsoft Corporation',
      Description: 'Keeps Microsoft Edge browser updated.'
    },
    {
      TaskName: 'OneDrive Reporting Task-S-1-5-21',
      TaskPath: '\\Microsoft\\OneDrive',
      State: 'Ready',
      Author: 'Microsoft Corporation',
      Description: 'Reports telemetry for OneDrive installation.'
    },
    {
      TaskName: 'AhBiYout_Weekly_Optimization',
      TaskPath: '\\AhBiYoutHelper',
      State: 'Ready',
      Author: 'AhBiYout',
      Description: 'Runs AhBiYout disk scanner and optimizes junk and registry links.'
    }
  ];
  safeStorage.setItem('mock_scheduled_tasks', JSON.stringify(defaultTasks));
  return defaultTasks;
};

export const saveMockTasks = (tasks: any[]) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_scheduled_tasks', JSON.stringify(tasks));
  }
};

export const getMockBrowserBackups = (): any[] => {
  if (typeof window === 'undefined') return [];
  const stored = safeStorage.getItem('mock_browser_backups');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      // fallback
    }
  }
  const defaultBackups = [
    {
      Name: 'chrome_AhBiYout_User_Default_1719112223000.bak',
      Path: 'C:\\Users\\AhBiYout_User\\Documents\\AhBiYout_Logs\\Browser_Backups\\chrome_AhBiYout_User_Default_1719112223000.bak',
      Browser: 'chrome',
      Date: '2026-06-22 14:05:12'
    },
    {
      Name: 'edge_AhBiYout_User_Default_1719113334000.bak',
      Path: 'C:\\Users\\AhBiYout_User\\Documents\\AhBiYout_Logs\\Browser_Backups\\edge_AhBiYout_User_Default_1719113334000.bak',
      Browser: 'edge',
      Date: '2026-06-22 17:33:04'
    }
  ];
  safeStorage.setItem('mock_browser_backups', JSON.stringify(defaultBackups));
  return defaultBackups;
};

export const saveMockBrowserBackups = (backups: any[]) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_browser_backups', JSON.stringify(backups));
  }
};

export const getMockSharingPolicies = (): any => {
  if (typeof window === 'undefined') return {};
  const stored = safeStorage.getItem('mock_sharing_policies');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      // fallback
    }
  }
  const defaultPolicies = {
    services: {
      LanmanServer: 'Running',
      LanmanWorkstation: 'Running',
      NlaSvc: 'Running',
      fdPHost: 'Running',
      FDResPub: 'Running',
      SSDPSrv: 'Stopped',
      upnphost: 'Stopped',
      Dhcp: 'Running',
      Dnscache: 'Running',
      nsi: 'Running',
      lmhosts: 'Running',
      WebClient: 'Stopped'
    },
    policies: {
      advancedSharing: true,
      passwordSharing: false,
      pathProtection: true,
      smb1: false,
      smbSigning: true,
      netDiscovery: false,
      netbios: true
    },
    shares: [
      {
        Name: 'PublicShare',
        Path: 'C:\\Shared\\Public',
        Description: 'Open Public Group Share',
        SharePerms: 'Everyone:Full',
        NtfsOwner: 'Administrators'
      },
      {
        Name: 'BackupStorage',
        Path: 'D:\\NetworkBackups',
        Description: 'Secondary client backup store',
        SharePerms: 'AhBiYout_User:Full',
        NtfsOwner: 'AhBiYout_User'
      }
    ],
    profiles: [
      { Name: 'LAN Connection', Interface: 'Ethernet0', Category: 'Private', IP: '192.168.1.144' }
    ]
  };
  safeStorage.setItem('mock_sharing_policies', JSON.stringify(defaultPolicies));
  return defaultPolicies;
};

export const saveMockSharingPolicies = (policies: any) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_sharing_policies', JSON.stringify(policies));
  }
};

export const getMockNetstatSessions = (): any[] => {
  if (typeof window === 'undefined') return [];
  const stored = safeStorage.getItem('mock_netstat_sessions');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      // fallback
    }
  }
  const defaultSessions = [
    { Protocol: 'TCP', LocalAddress: '127.0.0.1:445', ForeignAddress: '0.0.0.0:0', State: 'LISTENING', PID: '4', ProcessName: 'System' },
    { Protocol: 'TCP', LocalAddress: '192.168.1.100:139', ForeignAddress: '192.168.1.105:51234', State: 'ESTABLISHED', PID: '4', ProcessName: 'System' },
    { Protocol: 'TCP', LocalAddress: '192.168.1.100:3389', ForeignAddress: '192.168.1.200:60123', State: 'ESTABLISHED', PID: '1240', ProcessName: 'svchost.exe' },
    { Protocol: 'TCP', LocalAddress: '127.0.0.1:135', ForeignAddress: '0.0.0.0:0', State: 'LISTENING', PID: '980', ProcessName: 'rpcss.exe' },
    { Protocol: 'TCP', LocalAddress: '192.168.1.100:54321', ForeignAddress: '142.250.190.46:443', State: 'ESTABLISHED', PID: '4512', ProcessName: 'chrome.exe' }
  ];
  safeStorage.setItem('mock_netstat_sessions', JSON.stringify(defaultSessions));
  return defaultSessions;
};

export const saveMockNetstatSessions = (sessions: any[]) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_netstat_sessions', JSON.stringify(sessions));
  }
};

export const getMockBlockedPorts = (): number[] => {
  if (typeof window === 'undefined') return [];
  const stored = safeStorage.getItem('mock_blocked_ports');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      // fallback
    }
  }
  const defaultBlocked = [135, 137, 138, 139];
  safeStorage.setItem('mock_blocked_ports', JSON.stringify(defaultBlocked));
  return defaultBlocked;
};

export const saveMockBlockedPorts = (ports: number[]) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_blocked_ports', JSON.stringify(ports));
  }
};

export const getMockDefenderExclusions = (): { paths: string[]; extensions: string[]; processes: string[] } => {
  if (typeof window === 'undefined') return { paths: [], extensions: [], processes: [] };
  const stored = safeStorage.getItem('mock_defender_exclusions');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      // fallback
    }
  }
  const defaultExclusions = {
    paths: ['C:\\Program Files\\AHBIYOUT', 'D:\\Games\\CustomApp\\app.exe'],
    extensions: ['.pdb', '.tmp_exclusion'],
    processes: ['ahbiyout_daemon.exe']
  };
  safeStorage.setItem('mock_defender_exclusions', JSON.stringify(defaultExclusions));
  return defaultExclusions;
};

export const saveMockDefenderExclusions = (data: { paths: string[]; extensions: string[]; processes: string[] }) => {
  if (typeof window !== 'undefined') {
    safeStorage.setItem('mock_defender_exclusions', JSON.stringify(data));
  }
};

export const getMockUsers = (): any[] => mockDataStore.getUsers();
export const saveMockUsers = (users: any[]) => mockDataStore.saveUsers(users);

export const getMockThemeStates = (): Record<string, boolean> => mockDataStore.getThemeStates();
export const saveMockThemeStates = (states: Record<string, boolean>) => mockDataStore.saveThemeStates(states);

export const getMockPowerSettings = (): any => mockDataStore.getPowerSettings();
export const saveMockPowerSettings = (data: any) => mockDataStore.savePowerSettings(data);

export const getMockServices = (): any[] => mockDataStore.getServices();
export const saveMockServices = (svcs: any[]) => mockDataStore.saveServices(svcs);
