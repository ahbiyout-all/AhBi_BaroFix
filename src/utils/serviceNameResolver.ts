/**
 * AhBiYout Helper - Windows Service Localized Name & Anti-Corruption Resolver
 * 
 * Prevents Korean character corruption, strips unresolved MUI DLL resource tags (@%SystemRoot%...dll,-100),
 * and provides accurate, official Korean/English display names for Windows 10/11 & WinPE services.
 */

// Dictionary of official localized Korean names for Windows OS Services
export const KOREAN_SERVICE_DICT: Record<string, { ko: string; en: string; desc?: string }> = {
  // --- Windows 11 AI, Copilot, NPU & Modern Core ---
  aihost: { ko: 'Windows AI 호스트 런타임 (AIHost)', en: 'Windows AI Host Service (AIHost)' },
  copilotsvc: { ko: 'Windows Copilot 인공지능 보조 서비스', en: 'Windows Copilot Service' },
  recallsvc: { ko: 'Windows Recall 시맨틱 검색 서비스 (스냅샷)', en: 'Windows Recall Service (Semantic AI)' },
  resourcepolicyserver: { ko: 'AI 리소스 정책 & NPU 거버너 (ResourcePolicyServer)', en: 'Resource Policy Server (NPU Governor)' },
  phisilo: { ko: 'Windows 온디바이스 소형 언어 모델 Silo (PhiSilo)', en: 'Windows Small Language Model Silo (PhiSilo)' },
  gameinput: { ko: 'GameInput 서비스 (DirectStorage 및 초저지연 컨트롤러)', en: 'GameInput Service (DirectStorage)' },
  storsvc: { ko: '스토리지 서비스 (저장 공간 센스 및 NVMe 가속)', en: 'Storage Service' },
  dispbrokerdesktopsvc: { ko: '디스플레이 브로커 데스크톱 서비스 (VRR/Auto-HDR)', en: 'Display Broker Desktop Service' },
  devdrivesvc: { ko: 'Dev Drive & ReFS 파일시스템 가속 필터', en: 'Developer Drive Filter Service' },
  sudosvc: { ko: 'Windows Sudo 권한 상승 제어 서비스', en: 'Windows Sudo Elevation Service' },
  vacsvc: { ko: '공간 오디오 믹서 (Spatial Audio & Virtualization)', en: 'Volumetric Audio Compositor Service' },
  bcastdvruserservice: { ko: 'GameDVR 게임 브로드캐스트 캡처 사용자 서비스', en: 'GameDVR and Broadcast User Service' },

  // --- Windows 11 User & Mobile Integration Services ---
  phonesvc: { ko: '휴대폰과 연결 통신 서비스 (Phone Link)', en: 'Phone Service' },
  cdpusersvc: { ko: '연결된 디바이스 플랫폼 (주변 공유/Nearby Sharing)', en: 'Connected Devices Platform User Service' },
  cbdhsvc: { ko: '클라우드 클립보드 서비스 (Win+V 키 호스트)', en: 'Clipboard User Service' },
  onesyncsvc: { ko: '동기화 호스트 (계정 및 일정 클라우드 데이터)', en: 'Sync Host' },
  cloudbackuprestoresvc: { ko: 'Windows 클라우드 백업 및 복원 서비스', en: 'Cloud Backup and Restore Service' },
  wpnuserservice: { ko: 'Windows 푸시 알림 사용자 서비스', en: 'Windows Push Notifications User Service' },
  devicepickerusersvc: { ko: '디바이스 선택기 (무선 디스플레이/캐스트)', en: 'Device Picker User Service' },
  devicesflowusersvc: { ko: '디바이스 연결 플로우 사용자 서비스', en: 'Devices Flow User Service' },
  captureservice: { ko: '화면 캡처 서비스 (캡처 도구 및 화면 녹화)', en: 'Capture Service' },
  ngcsvc: { ko: 'Microsoft Passport (Windows Hello 생체 인증)', en: 'Microsoft Passport (NGC)' },
  ngcctnrsvc: { ko: 'Microsoft Passport 컨테이너 서비스', en: 'Microsoft Passport Container' },
  vaultsvc: { ko: '자격 증명 보관함 (Passkey 및 보안 키 보관)', en: 'Credential Manager Vault' },
  installservice: { ko: 'Microsoft Store 앱 설치 서비스', en: 'Microsoft Store Install Service' },
  licensemanager: { ko: 'Windows 스토어 라이선스 관리자', en: 'Windows License Manager Service' },
  appxsvc: { ko: 'AppX 패키지 배포 서비스 (스토어 앱 관리)', en: 'AppX Deployment Service' },
  clipsvc: { ko: '클라이언트 라이선스 서비스 (ClipSVC)', en: 'Client License Service' },
  appreadiness: { ko: '앱 준비 서비스 (사용자 프로필 초기화)', en: 'App Readiness Service' },

  // --- Security & Windows Defender ---
  windefend: { ko: 'Microsoft Defender 바이러스 백신 엔진', en: 'Microsoft Defender Antivirus Service' },
  securityhealthservice: { ko: 'Windows 보안 센터 알림 및 상태 모니터링', en: 'Windows Security Health Service' },
  mpssvc: { ko: 'Windows Defender 방화벽 코어', en: 'Windows Defender Firewall' },
  sense: { ko: 'Microsoft Defender ATP 고급 엔드포인트 보호', en: 'Windows Defender Advanced Threat Protection' },
  smartscreen: { ko: 'Windows Defender SmartScreen 악성 URL/앱 필터', en: 'Windows Defender SmartScreen Service' },
  wscsvc: { ko: '보안 센터 (Security Center)', en: 'Security Center' },
  samss: { ko: '보안 계정 관리자 (Security Accounts Manager)', en: 'Security Accounts Manager' },
  keyiso: { ko: 'CNG 키 격리 (암호화 키 보안 분리)', en: 'CNG Key Isolation' },

  // --- Windows Update & Component Store ---
  wuauserv: { ko: 'Windows 업데이트 (Windows Update)', en: 'Windows Update' },
  usosvc: { ko: '업데이트 오케스트레이터 서비스 (Update Orchestrator)', en: 'Update Orchestrator Service' },
  dosvc: { ko: '배달 최적화 (P2P 업데이트 다운로드 캐시)', en: 'Delivery Optimization' },
  bits: { ko: '백그라운드 지능형 전송 서비스 (BITS)', en: 'Background Intelligent Transfer Service' },
  trustedinstaller: { ko: 'Windows 모듈 설치 관리자 (TrustedInstaller)', en: 'Windows Modules Installer' },

  // --- System Core & Performance ---
  sysmain: { ko: 'SysMain (구 Superfetch 앱 사전 로딩 캐시)', en: 'SysMain (Superfetch)' },
  wsearch: { ko: 'Windows Search (파일 및 앱 색인 엔진)', en: 'Windows Search' },
  spooler: { ko: '인쇄 스풀러 (Print Spooler)', en: 'Print Spooler' },
  audiosvc: { ko: 'Windows 오디오 코어 엔진', en: 'Windows Audio' },
  audioendpointbuilder: { ko: 'Windows 오디오 끝점 작성기', en: 'Windows Audio Endpoint Builder' },
  themes: { ko: '테마 (시각 스타일 및 배경화면 관리)', en: 'Themes' },
  schedule: { ko: '작업 스케줄러 (Task Scheduler)', en: 'Task Scheduler' },
  eventlog: { ko: 'Windows 이벤트 로그 서비스', en: 'Windows Event Log' },
  cryptsvc: { ko: '암호화 서비스 (카탈로그 및 루트 인증서 확인)', en: 'Cryptographic Services' },
  plugplay: { ko: '플러그 앤 플레이 장치 감지 (Plug and Play)', en: 'Plug and Play' },
  profsvc: { ko: '사용자 프로필 서비스 (User Profile Service)', en: 'User Profile Service' },
  shellhwdetection: { ko: '셸 하드웨어 감지 (자동 실행 및 외장 디스크)', en: 'Shell Hardware Detection' },
  diagtrack: { ko: '연결된 사용자 환경 및 원격 분석 (Telemetry)', en: 'Connected User Experiences and Telemetry' },
  wersvc: { ko: 'Windows 오류 보고 서비스 (Error Reporting)', en: 'Windows Error Reporting Service' },
  pcasvc: { ko: '프로그램 호환성 지원 관리자 (PCA)', en: 'Program Compatibility Assistant' },
  rpcss: { ko: '원격 프로시저 호출 (RPC 코어)', en: 'Remote Procedure Call (RPC)' },
  rpceptmapper: { ko: 'RPC 끝점 매퍼 (Endpoint Mapper)', en: 'RPC Endpoint Mapper' },
  winmgmt: { ko: 'Windows 관리 계측 (WMI 코어)', en: 'Windows Management Instrumentation' },
  fontcache: { ko: 'Windows 글꼴 캐시 서비스', en: 'Windows Font Cache Service' },
  power: { ko: '전원 정책 관리자', en: 'Power' },
  defragsvc: { ko: '드라이브 최적화 및 조각 모음 (Trim)', en: 'Optimize drives' },

  // --- Network, Sharing & Remote Services ---
  lanmanserver: { ko: '서버 공유 서비스 (SMB 파일/프린터 공유)', en: 'Server (LanmanServer)' },
  lanmanworkstation: { ko: '워크스테이션 클라이언트 (SMB 네트워크 연결)', en: 'Workstation (LanmanWorkstation)' },
  dnscache: { ko: 'DNS 클라이언트 (도메인 이름 확인 캐시)', en: 'DNS Client' },
  dhcp: { ko: 'DHCP 클라이언트 (네트워크 IP 자동 할당)', en: 'DHCP Client' },
  termservice: { ko: '원격 데스크톱 서비스 (Remote Desktop)', en: 'Remote Desktop Services' },
  bthserv: { ko: 'Bluetooth 지원 서비스', en: 'Bluetooth Support Service' },
  wlansvc: { ko: 'WLAN 자동 구성 (무선 Wi-Fi 네트워크 관리)', en: 'WLAN AutoConfig' },
  dot3svc: { ko: '유선 자동 구성 (802.1X 이더넷 인증)', en: 'Wired AutoConfig' },
  w32time: { ko: 'Windows 시간 동기화 (NTP Time Service)', en: 'Windows Time' },
  fdphost: { ko: '기능 검색 공급자 호스트 (Function Discovery)', en: 'Function Discovery Provider Host' },
  fdrespub: { ko: '기능 검색 리소스 게시 (네트워크 장치 검색)', en: 'Function Discovery Resource Publication' },
  ssdpsrv: { ko: 'SSDP 검색 서비스 (UPnP 스마트 장치)', en: 'SSDP Discovery' },
  upnphost: { ko: 'UPnP 장치 호스트', en: 'UPnP Device Host' },
  lmhosts: { ko: 'TCP/IP NetBIOS 도우미 (LMHOSTS)', en: 'TCP/IP NetBIOS Helper' },
  webclient: { ko: 'WebClient (WebDAV 네트워크 폴더)', en: 'WebClient' },
  netprofm: { ko: '네트워크 목록 서비스', en: 'Network List Service' },
  nlasvc: { ko: '네트워크 위치 인식 (NLA)', en: 'Network Location Awareness' },
  nsi: { ko: '네트워크 스토어 인터페이스 서비스', en: 'Network Store Interface Service' },
  iphlpsvc: { ko: 'IP Helper (IPv6 전환 프로토콜 지원)', en: 'IP Helper' },

  // --- Storage, VSS & Virtualization ---
  vds: { ko: '가상 디스크 서비스 (Virtual Disk Service)', en: 'Virtual Disk' },
  vss: { ko: '볼륨 섀도 복사본 (Volume Shadow Copy)', en: 'Volume Shadow Copy' },
  swprv: { ko: 'Microsoft 소프트웨어 섀도 복사본 공급자', en: 'Microsoft Software Shadow Copy Provider' },
  lxssmanager: { ko: 'Linux용 Windows 하위 시스템 (WSL2)', en: 'LxssManager (WSL)' },
  vmcompute: { ko: 'Hyper-V 호스트 계산 서비스 (샌드박스)', en: 'Hyper-V Host Compute Service' },
  vmms: { ko: 'Hyper-V 가상 컴퓨터 관리', en: 'Hyper-V Virtual Machine Management' },

  // --- Gaming & Xbox Live ---
  xblauthmanager: { ko: 'Xbox Live 인증 관리자', en: 'Xbox Live Auth Manager' },
  xblgamesave: { ko: 'Xbox Live 게임 저장 클라우드 동기화', en: 'Xbox Live Game Save' },
  xboxnetapisvc: { ko: 'Xbox Live 네트워킹 서비스', en: 'Xbox Live Networking Service' },
  xboxgipsvc: { ko: 'Xbox 액세서리 관리 서비스', en: 'Xbox Accessory Management Service' }
};

/**
 * Checks whether a given string has broken or corrupted characters (e.g. U+FFFD, ???, Mojibake)
 */
export function isStringCorrupted(str: string | undefined | null): boolean {
  if (!str || typeof str !== 'string') return false;
  // Contains Unicode replacement character
  if (str.includes('\uFFFD')) return true;
  // Contains unresolved DLL MUI indirect string (@%SystemRoot%\... or @FirewallAPI.dll,-...)
  if (str.startsWith('@') && (str.includes('.dll') || str.includes('.exe'))) return true;
  // Common mojibake patterns from CP949 misread as UTF-8
  if (/[\u00C0-\u00FF]{2,}/.test(str) && !/[가-힣]/.test(str)) {
    // Suspect sequence like Ã¬Â...
    if (str.includes('Ã') || str.includes('Â') || str.includes('¼')) return true;
  }
  return false;
}

/**
 * Normalizes service name by stripping per-user random hex suffix (e.g. CDPUserSvc_1234a -> CDPUserSvc)
 */
export function normalizeServiceKey(rawName: string | undefined | null): string {
  if (!rawName) return '';
  const safeRaw = typeof rawName === 'string' ? rawName : String(rawName);
  const trimmed = safeRaw.trim();
  // Strip Windows 10/11 per-user service suffix like _38a9d
  const cleanName = trimmed.replace(/_[0-9a-fA-F]{3,}$/, '');
  return cleanName.toLowerCase();
}

/**
 * Returns a human-friendly, clean Korean or English display name for any Windows service.
 * Eliminates special characters, corruption artifacts, and unresolved indirect strings.
 */
export function resolveServiceDisplayName(
  name: string | undefined | null,
  rawDisplayName: string | undefined | null,
  lang: 'KO' | 'EN' = 'KO'
): { displayName: string; subName: string; isCorruptedFixed: boolean } {
  const safeName = typeof name === 'string' ? name : (name ? String(name) : 'UnknownService');
  const safeRawDisplayName = typeof rawDisplayName === 'string' ? rawDisplayName : (rawDisplayName ? String(rawDisplayName) : '');
  const normKey = normalizeServiceKey(safeName);
  const dictEntry = KOREAN_SERVICE_DICT[normKey];
  const isCorrupted = isStringCorrupted(safeRawDisplayName);

  // 1. If we have a verified dictionary entry
  if (dictEntry) {
    if (lang === 'KO') {
      return {
        displayName: dictEntry.ko,
        subName: safeName,
        isCorruptedFixed: isCorrupted
      };
    } else {
      return {
        displayName: dictEntry.en,
        subName: safeName,
        isCorruptedFixed: isCorrupted
      };
    }
  }

  // 2. If no dictionary entry, but rawDisplayName is clean
  if (!isCorrupted && safeRawDisplayName && safeRawDisplayName.trim().length > 0) {
    // If rawDisplayName is identical to name or just clean text, use it
    return {
      displayName: safeRawDisplayName.trim(),
      subName: safeName,
      isCorruptedFixed: false
    };
  }

  // 3. Fallback when corrupted or unresolved DLL MUI string:
  // Convert camelCase or PascalCase into spaced words
  const autoFormatted = safeName
    .replace(/_[0-9a-fA-F]{3,}$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/Svc$/i, ' Service')
    .trim();

  return {
    displayName: lang === 'KO' ? `${autoFormatted || safeName} (${safeName})` : (autoFormatted || safeName),
    subName: safeName,
    isCorruptedFixed: true
  };
}
