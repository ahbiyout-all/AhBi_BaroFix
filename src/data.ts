import { AppMetadata } from './types';

export const PS_MANIFEST_FINDER = `
function Get-SafeManifestPath {
    param($loc)
    if ([string]::IsNullOrWhiteSpace($loc)) { return $null }
    if (Test-Path $loc -PathType Leaf) { $loc = Split-Path $loc }
    $current = $loc
    for ($i=0; $i -lt 5; $i++) {
        $candidate = Join-Path $current "AppXManifest.xml"
        if (Test-Path $candidate) { return $candidate }
        $parent = Split-Path $current
        if ($parent -eq $current -or $parent -match "^C:\\\\$") { break }
        $current = $parent
    }
    $sub = Get-ChildItem -Path $loc -Filter "AppXManifest.xml" -Recurse -Depth 1 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($sub) { return $sub.FullName }
    return $null
}
`.trim();

const S_AUTO = '"AppInfo","AppReadiness","BITS","BFE","CapBios","KeyIso","EventSystem","CDPSvc","DiagTrack","CoreMessaging","VaultSvc","CryptSvc","DsSvc","DcomLaunch","DoSvc","DeviceAssociationService","DeviceInstall","DsmSvc","Dhcp","DPS","WdiServiceHost","WdiSystemHost","TrkWks","Dnscache","EapHost","fdPHost","FDResPub","lfsvc","hidserv","IKEEXT","iphlpsvc","PolicyAgent","LSM","wlidsvc","NcdAutoSetup","netprofm","NlaSvc","nsi","PlugPlay","Power","Spooler","PcaSvc","QWAVE","RasMan","RpcSs","SamSs","LanmanServer","ShellHWDetection","sppsvc","SpatialDataService","SSDPSrv","StateRepository","StorSvc","SENS","lmhosts","TapiSrv","Themes","TimeBrokerSvc","TabletInputService","UsoSvc","UserDataSvc","UnistoreSvc","UserManager","vds","WalletService","TokenBroker","WebClient","AudioSvc","AudioEndpointBuilder","FrameServer","WcnCsvc","WinDefend","mpssvc","wscsvc","EventLog","FontCache","stisvc","LicenseManager","Winmgmt","icssvc","TrustedInstaller","WpnService","PushToInstall","WinRM","WinHttpAutoProxySvc","WlanSvc","LanmanWorkstation","WwanSvc"';
const S_MANUAL = '"BthA2dpSvc","bthserv","CertPropSvc","COMSysApp","MSDTC","MapsBroker","Fax","fhsvc","KtmRm","lltdsvc","ssh-agent","sshd","pla","PNRPAutoReg","WPDBusEnum","RasAuto","SCardSvr","ScDeviceEnum","SCPolicySvc","SNMPTRAP","VSS","WbioSrvc","msiserver","WMPNetworkSvc","wmiApSrv"';
const S_DELAYED = '"SysMain","WSearch","w32time"';
const S_DISABLED = '"RemoteRegistry","seclogon"';
const S_PRO_ENT_AUTO = '"BDESVC","DmEnrollmentSvc","EFS","gpsvc","vmicguestinterface","vmictimesync","vmms","CscService","SessionEnv","TermService","UmRdpService","RemoteAccess"';
const S_ENT_ONLY_AUTO = '"AppVClient","EntAppMgmtSvc","SpatialGraphFilter"';

export const EDITION_PROFILES: Record<string, { label: string, color: string, cmds: string[] }> = {
  "Core": {
    label: "Home",
    color: "from-blue-500 to-cyan-400",
    cmds: [
      `@(${S_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`,
      `@(${S_DELAYED}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_DISABLED}) | ForEach-Object { Set-Service -Name $_ -StartupType Disabled -ErrorAction SilentlyContinue }`
    ]
  },
  "Professional": {
    label: "Pro",
    color: "from-indigo-600 to-blue-500",
    cmds: [
      `@(${S_AUTO}, ${S_PRO_ENT_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`,
      `@(${S_DELAYED}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_DISABLED}) | ForEach-Object { Set-Service -Name $_ -StartupType Disabled -ErrorAction SilentlyContinue }`
    ]
  },
  "Enterprise": {
    label: "Enterprise",
    color: "from-purple-600 to-indigo-600",
    cmds: [
      `@(${S_AUTO}, ${S_PRO_ENT_AUTO}, ${S_ENT_ONLY_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`,
      `@(${S_DELAYED}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_DISABLED}) | ForEach-Object { Set-Service -Name $_ -StartupType Disabled -ErrorAction SilentlyContinue }`
    ]
  },
  "Education": { 
    label: "Education", 
    color: "from-emerald-500 to-teal-400", 
    cmds: [
      `@(${S_AUTO}, ${S_PRO_ENT_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`,
      `@(${S_DELAYED}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_DISABLED}) | ForEach-Object { Set-Service -Name $_ -StartupType Disabled -ErrorAction SilentlyContinue }`
    ] 
  },
  "ProfessionalWorkstation": { 
    label: "Workstation", 
    color: "from-amber-500 to-orange-400", 
    cmds: [
      `@(${S_AUTO}, ${S_PRO_ENT_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`,
      `@(${S_DELAYED}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_DISABLED}) | ForEach-Object { Set-Service -Name $_ -StartupType Disabled -ErrorAction SilentlyContinue }`
    ] 
  },
  "EnterpriseS": { 
    label: "LTSC", 
    color: "from-slate-600 to-slate-400", 
    cmds: [
      `@(${S_AUTO}, ${S_PRO_ENT_AUTO}, ${S_ENT_ONLY_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`,
      `@(${S_DELAYED}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`,
      `@(${S_DISABLED}) | ForEach-Object { Set-Service -Name $_ -StartupType Disabled -ErrorAction SilentlyContinue }`
    ] 
  }
};

export const getServiceRecoveryCmds = (editionId: string | null, winVersion: string | null): string[] => {
  const base = EDITION_PROFILES[editionId || 'Professional'] || EDITION_PROFILES['Professional'];
  let cmds = [...base.cmds];

  // Windows 11 Version-specific additions & detailed service tuning (21H2, 22H2, 23H2, 24H2, 25H2)
  const version = (winVersion || '').toUpperCase();

  if (version === '21H2') {
    // Windows 11 Initial Release (Build 22000)
    const V21H2_AUTO = '"SecurityHealthService","wscsvc","AppXDeploymentServer"';
    cmds.push(`@(${V21H2_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`);
  } 
  else if (version === '22H2') {
    // Windows 11 2022 Update (Build 22621) - Enhanced Security & Diagnostics Core
    const V22H2_AUTO = '"SecurityHealthService","wscsvc","AppXDeploymentServer","WpnService"';
    const V22H2_MANUAL = '"diagsvc","WaaSMedicSvc","ClipSVC"';
    cmds.push(`@(${V22H2_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`);
    cmds.push(`@(${V22H2_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`);
  } 
  else if (version === '23H2') {
    // Windows 11 2023 Update (Build 22631) - Copilot, Cloud Backup, DevDrive, GameInput integration
    const V23H2_AUTO = '"SecurityHealthService","wscsvc","AppXDeploymentServer","WpnService","DevDriveSvc","GameInput","StorSvc","DispBrokerDesktopSvc"';
    const V23H2_MANUAL = '"CopilotSvc","UevAgentService","MstscSvc","DevQueryBroker","TaskFlowSvc","CloudBackupRestoreSvc","PhoneSvc","BcastDVRUserService","XblAuthManager"';
    cmds.push(`@(${V23H2_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`);
    cmds.push(`@(${V23H2_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`);
  } 
  else if (version === '24H2' || version === '25H2' || version.startsWith('24H') || version.startsWith('25H')) {
    // Windows 11 2024/2025 Update (Build 26100+) - AI (Recall/AIHost/PhiSilo), Sudo, Resource Policies, DirectStorage
    const V24H2_AUTO = '"SecurityHealthService","wscsvc","AppXDeploymentServer","WpnService","DevDriveSvc","RecallSvc","ResourcePolicyServer","GameInput","StorSvc","DispBrokerDesktopSvc","Sense","SmartScreen"';
    const V24H2_MANUAL = '"AIHost","CopilotSvc","PhiSilo","UevAgentService","MstscSvc","DevQueryBroker","SudoSvc","CloudBackupRestoreSvc","PrintWorkflowUserSvc","PhoneSvc","BcastDVRUserService","XblAuthManager","XblGameSave","XboxNetApiSvc"';
    cmds.push(`@(${V24H2_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`);
    cmds.push(`@(${V24H2_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`);
  } 
  else if (version === '26H1' || version.startsWith('26H') || version.startsWith('280')) {
    // Windows 11 Next-Gen Silicon & AI Platform Update (Build 28000+ / 26H1)
    // Qualcomm Snapdragon X2, Nvidia N1, DirectStorage Ultra, Neural Silo (PhiSilo/AIHost), NPU Governor
    const V26H1_AUTO = '"SecurityHealthService","wscsvc","AppXDeploymentServer","WpnService","DevDriveSvc","RecallSvc","ResourcePolicyServer","GameInput","StorSvc","DispBrokerDesktopSvc","Sense","SmartScreen","VaultSvc"';
    const V26H1_MANUAL = '"AIHost","CopilotSvc","PhiSilo","UevAgentService","MstscSvc","DevQueryBroker","SudoSvc","CloudBackupRestoreSvc","PrintWorkflowUserSvc","PhoneSvc","BcastDVRUserService","XblAuthManager","XblGameSave","XboxNetApiSvc","LxssManager","vmcompute"';
    cmds.push(`@(${V26H1_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`);
    cmds.push(`@(${V26H1_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`);
  } 
  else {
    // Fallback or Generic Modern Windows 11 Update setup
    const FALLBACK_AUTO = '"SecurityHealthService","wscsvc","AppXDeploymentServer","WpnService","DevDriveSvc","RecallSvc","ResourcePolicyServer","GameInput","StorSvc","DispBrokerDesktopSvc","Sense"';
    const FALLBACK_MANUAL = '"AIHost","CopilotSvc","PhiSilo","UevAgentService","MstscSvc","DevQueryBroker","SudoSvc","CloudBackupRestoreSvc","PhoneSvc","BcastDVRUserService","XblAuthManager"';
    cmds.push(`@(${FALLBACK_AUTO}) | ForEach-Object { Set-Service -Name $_ -StartupType Automatic -ErrorAction SilentlyContinue }`);
    cmds.push(`@(${FALLBACK_MANUAL}) | ForEach-Object { Set-Service -Name $_ -StartupType Manual -ErrorAction SilentlyContinue }`);
  }

  return cmds;
};

export const REPRESENTATIVE_APPS: AppMetadata[] = [
  // CORE APPS (Undeletable)
  {
    name: 'Microsoft.MicrosoftEdge',
    category: 'CORE',
    friendlyNames: { ko: 'Microsoft Edge (기본 브라우저)', en: 'Microsoft Edge' },
    restoreCmd: 'Get-AppXPackage *MicrosoftEdge* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Microsoft Edge" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Write-Host "Core app cannot be removed."'
  },
  {
    name: 'Microsoft.Windows.SecHealthUI',
    category: 'CORE',
    friendlyNames: { ko: 'Windows 보안', en: 'Windows Security' },
    restoreCmd: 'Get-AppXPackage *SecHealthUI* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'Get-AppXPackage *SecHealthUI* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    removeCmd: 'Write-Host "Core app cannot be removed."'
  },
  {
    name: 'windows.immersivecontrolpanel',
    category: 'CORE',
    friendlyNames: { ko: '설정', en: 'Settings' },
    restoreCmd: 'Get-AppXPackage *immersivecontrolpanel* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'Get-AppXPackage *immersivecontrolpanel* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    removeCmd: 'Write-Host "Core app cannot be removed."'
  },
  {
    name: 'Microsoft.Windows.Explorer',
    category: 'CORE',
    friendlyNames: { ko: '파일 탐색기', en: 'File Explorer' },
    restoreCmd: 'Write-Host "File Explorer cannot be restored via Appx."',
    installCmd: 'Write-Host "File Explorer cannot be installed via Appx."',
    removeCmd: 'Write-Host "Core app cannot be removed."'
  },
  {
    name: 'Microsoft.WindowsStore',
    category: 'CORE',
    friendlyNames: { ko: 'Microsoft 스토어', en: 'Microsoft Store' },
    restoreCmd: 'Get-AppXPackage *WindowsStore* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'wsreset -i',
    removeCmd: 'Write-Host "Core app cannot be removed."'
  },
  {
    name: 'Microsoft.Windows.TaskManager',
    category: 'CORE',
    friendlyNames: { ko: '작업 관리자', en: 'Task Manager' },
    restoreCmd: 'Write-Host "Task Manager cannot be restored via Appx."',
    installCmd: 'Write-Host "Task Manager cannot be installed via Appx."',
    removeCmd: 'Write-Host "Core app cannot be removed."'
  },

  // CONSUMER APPS (Removable)
  {
    name: 'microsoft.windowscommunicationsapps',
    category: 'CONSUMER',
    friendlyNames: { ko: '메일 & 캘린더', en: 'Mail & Calendar' },
    restoreCmd: 'Get-AppXPackage *windowscommunicationsapps* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Mail and Calendar" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *windowscommunicationsapps* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "windowscommunicationsapps"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.WindowsPhotos',
    category: 'CONSUMER',
    friendlyNames: { ko: '사진', en: 'Photos' },
    restoreCmd: 'Get-AppXPackage *Photos* -AllUsers | ForEach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Microsoft Photos" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *Photos* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "Photos"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.ZuneVideo',
    category: 'CONSUMER',
    friendlyNames: { ko: '미디어 플레이어', en: 'Media Player' },
    restoreCmd: 'Get-AppXPackage *ZuneVideo* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Windows Media Player" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *ZuneVideo* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "ZuneVideo"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.Paint',
    category: 'CONSUMER',
    friendlyNames: { ko: '그림판', en: 'Paint' },
    restoreCmd: 'Get-AppXPackage *Paint* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Paint" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *Paint* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "Paint"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.WindowsNotepad',
    category: 'CONSUMER',
    friendlyNames: { ko: '메모장', en: 'Notepad' },
    restoreCmd: 'Get-AppXPackage *Notepad* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Windows Notepad" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *Notepad* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "Notepad"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.WindowsCalculator',
    category: 'UTILITY',
    friendlyNames: { ko: '계산기', en: 'Calculator' },
    restoreCmd: 'Get-AppXPackage *Calculator* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Windows Calculator" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *Calculator* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "Calculator"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.XboxApp',
    category: 'UTILITY',
    friendlyNames: { ko: 'Xbox 앱', en: 'Xbox App' },
    restoreCmd: 'Get-AppXPackage *XboxApp* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Xbox" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *XboxApp* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "XboxApp"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.Microsoft3DViewer',
    category: 'CONSUMER',
    friendlyNames: { ko: '3D 뷰어', en: '3D Viewer' },
    restoreCmd: 'Get-AppXPackage *3DViewer* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "3D Viewer" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *3DViewer* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "3DViewer"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.MixedReality.Portal',
    category: 'CONSUMER',
    friendlyNames: { ko: 'Mixed Reality 포털', en: 'Mixed Reality Portal' },
    restoreCmd: 'Get-AppXPackage *MixedReality* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Mixed Reality Portal" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *MixedReality* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "MixedReality"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.BingWeather',
    category: 'CONSUMER',
    friendlyNames: { ko: 'MSN 날씨', en: 'MSN Weather' },
    restoreCmd: 'Get-AppXPackage *BingWeather* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "MSN Weather" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *BingWeather* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "BingWeather"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.BingNews',
    category: 'CONSUMER',
    friendlyNames: { ko: 'MSN 뉴스', en: 'MSN News' },
    restoreCmd: 'Get-AppXPackage *BingNews* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "MSN News" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *BingNews* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "BingNews"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.BingSports',
    category: 'CONSUMER',
    friendlyNames: { ko: 'MSN 스포츠', en: 'MSN Sports' },
    restoreCmd: 'Get-AppXPackage *BingSports* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "MSN Sports" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *BingSports* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "BingSports"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.BingFinance',
    category: 'CONSUMER',
    friendlyNames: { ko: 'MSN 금융', en: 'MSN Finance' },
    restoreCmd: 'Get-AppXPackage *BingFinance* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "MSN Finance" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *BingFinance* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "BingFinance"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.YourPhone',
    category: 'CONSUMER',
    friendlyNames: { ko: '휴대폰과 연결', en: 'Phone Link' },
    restoreCmd: 'Get-AppXPackage *YourPhone* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Phone Link" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *YourPhone* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "YourPhone"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.GetHelp',
    category: 'CONSUMER',
    friendlyNames: { ko: '도움말 보기', en: 'Get Help' },
    restoreCmd: 'Get-AppXPackage *GetHelp* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Get Help" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *GetHelp* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "GetHelp"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.WindowsFeedbackHub',
    category: 'CONSUMER',
    friendlyNames: { ko: '피드백 허브', en: 'Feedback Hub' },
    restoreCmd: 'Get-AppXPackage *FeedbackHub* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Feedback Hub" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *FeedbackHub* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "FeedbackHub"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.WindowsMaps',
    category: 'CONSUMER',
    friendlyNames: { ko: '지도', en: 'Maps' },
    restoreCmd: 'Get-AppXPackage *WindowsMaps* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Windows Maps" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *WindowsMaps* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "WindowsMaps"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.WindowsCamera',
    category: 'CONSUMER',
    friendlyNames: { ko: '카메라', en: 'Camera' },
    restoreCmd: 'Get-AppXPackage *WindowsCamera* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Windows Camera" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *WindowsCamera* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "WindowsCamera"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  
  // AI / NEW APPS
  {
    name: 'Microsoft.OutlookForWindows',
    category: 'AI_NEW',
    friendlyNames: { ko: '윈도우용 아웃룩', en: 'Outlook for Windows' },
    restoreCmd: 'Get-AppXPackage *OutlookForWindows* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Outlook for Windows" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *OutlookForWindows* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "OutlookForWindows"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Clipchamp.Clipchamp',
    category: 'AI_NEW',
    friendlyNames: { ko: '클립챔프', en: 'Clipchamp' },
    restoreCmd: 'Get-AppXPackage *Clipchamp* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Clipchamp" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *Clipchamp* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "Clipchamp"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'MicrosoftTeams',
    category: 'AI_NEW',
    friendlyNames: { ko: '마이크로소프트 팀즈', en: 'Microsoft Teams' },
    restoreCmd: 'Get-AppXPackage *MicrosoftTeams* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Microsoft Teams" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *MicrosoftTeams* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "MicrosoftTeams"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.549981C3F5F10',
    category: 'AI_NEW',
    friendlyNames: { ko: 'Cortana (코타나)', en: 'Cortana' },
    restoreCmd: 'Get-AppXPackage *549981C3F5F10* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Cortana" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *549981C3F5F10* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "549981C3F5F10"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },

  // UTILITY
  {
    name: 'Microsoft.WindowsSoundRecorder',
    category: 'UTILITY',
    friendlyNames: { ko: '녹음기', en: 'Sound Recorder' },
    restoreCmd: 'Get-AppXPackage *SoundRecorder* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Windows Voice Recorder" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *SoundRecorder* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "SoundRecorder"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.MicrosoftStickyNotes',
    category: 'UTILITY',
    friendlyNames: { ko: '스티키 노트', en: 'Sticky Notes' },
    restoreCmd: 'Get-AppXPackage *StickyNotes* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Microsoft Sticky Notes" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *StickyNotes* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "StickyNotes"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.ScreenSketch',
    category: 'UTILITY',
    friendlyNames: { ko: '화면 캡처 도구', en: 'Snipping Tool' },
    restoreCmd: 'Get-AppXPackage *ScreenSketch* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Snipping Tool" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *ScreenSketch* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "ScreenSketch"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.WindowsAlarms',
    category: 'UTILITY',
    friendlyNames: { ko: '시계/알람', en: 'Clock' },
    restoreCmd: 'Get-AppXPackage *Alarms* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Windows Alarms & Clock" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *Alarms* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "Alarms"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  },
  {
    name: 'Microsoft.WindowsTerminal',
    category: 'UTILITY',
    friendlyNames: { ko: '윈도우 터미널', en: 'Windows Terminal' },
    restoreCmd: 'Get-AppXPackage *WindowsTerminal* -AllUsers | Foreach {Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml"}',
    installCmd: 'winget install "Windows Terminal" --accept-source-agreements --accept-package-agreements',
    removeCmd: 'Get-AppxPackage *WindowsTerminal* -AllUsers | Remove-AppxPackage -AllUsers; Get-AppxProvisionedPackage -Online | Where-Object {$_.PackageName -match "WindowsTerminal"} | Remove-AppxProvisionedPackage -Online -AllUsers'
  }
];
