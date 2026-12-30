
export interface HelpItem {
  title: string;
  description: string;
  technicalDetail: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  category: string;
  winpeReady?: boolean;
  safeModeReady?: boolean;
}

export const HELP_DATA: Record<string, HelpItem> = {
  createRestorePoint: {
    title: '시스템 복원 지점 생성',
    description: '현재 시스템의 주요 설정과 레지스트리 상태를 스냅샷으로 저장합니다.',
    technicalDetail: 'PowerShell의 Checkpoint-Computer cmdlet을 사용합니다. 시스템 복원 서비스(vss)가 비활성화된 경우 자동으로 활성화하며, C: 드라이브를 대상으로 복원 지점을 생성합니다. 작업 실패 시 시스템을 이전 상태로 되돌릴 수 있는 가장 확실한 방법입니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  netReset: {
    title: '네트워크 스택 초기화',
    description: '윈도우의 네트워크 프로토콜 설정을 공장 초기화 상태로 되돌립니다.',
    technicalDetail: 'netsh winsock reset 및 netsh int ip reset 명령을 실행합니다. TCP/IP 스택의 손상된 카탈로그를 복구하고, DNS 캐시 및 ARP 테이블을 비웁니다. 실행 후 반드시 재부팅이 필요하며, 고정 IP 설정이 초기화될 수 있습니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  masterRepair: {
    title: '마스터 시스템 복구',
    description: '윈도우 시스템 파일의 무결성을 검사하고 손상된 파일을 온라인으로 복구합니다.',
    technicalDetail: 'DISM /RestoreHealth와 SFC /Scannow를 순차적으로 실행합니다. DISM은 Windows Update 서버에서 정상 파일을 내려받아 구성 요소 저장소를 복구하며, SFC는 로컬 캐시를 사용하여 시스템 파일을 검증합니다. 부팅 불가 또는 시스템 불안정 시 가장 먼저 권장되는 작업입니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  ultimatePower: {
    title: '최고의 성능 모드',
    description: '윈도우의 숨겨진 전원 관리 옵션인 "최고의 성능" 플랜을 활성화합니다.',
    technicalDetail: 'powercfg 명령을 통해 특정 GUID(e9a42b02-d5df-448d-aa00-03f14749eb61)를 가진 전원 플랜을 추가합니다. CPU의 최소/최대 클럭을 100%로 고정하고 하드웨어 절전 기능을 모두 비활성화하여 지연 시간을 최소화합니다. 노트북의 경우 배터리 소모가 빨라질 수 있습니다.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  sysRequirements: {
    title: '시스템 진단 요약 및 하드웨어 사양',
    description: '현재 시스템의 CPU/RAM 토폴로지, 드라이브 SMART 상태, WinPE/Host 구동 모드 사양 요약 가이드입니다.',
    technicalDetail: 'Win32 GetSystemInfo, GlobalMemoryStatusEx 및 direct IOCTL_STORAGE_QUERY_PROPERTY를 활용하여 CPU 논리/물리 코어 수, 설치된 물리 메모리 및 사용량, 드라이브 SMART 상태를 실시간 진단합니다.',
    riskLevel: 'LOW',
    category: 'GENERAL'
  },
  wifiExport: {
    title: 'Wi-Fi 프로필 백업',
    description: '저장된 모든 무선 네트워크 정보를 XML 파일로 추출합니다.',
    technicalDetail: 'netsh wlan export profile 명령을 사용하여 바탕화면의 WiFi_Backups 폴더에 저장합니다. key=clear 옵션을 사용하여 비밀번호가 평문으로 포함되므로, 백업 파일 보안에 유의해야 합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  driverUpdate: {
    title: '드라이버 업데이트 차단',
    description: '윈도우 업데이트 시 하드웨어 드라이버가 자동으로 업데이트되는 것을 방지합니다.',
    technicalDetail: '레지스트리 HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate 경로에 ExcludeWUDriversInQualityUpdate 값을 1로 설정합니다. 특정 드라이버 버전 유지가 필요한 게이밍 환경이나 구형 하드웨어 시스템에서 권장됩니다.',
    riskLevel: 'LOW',
    category: 'UPDATES'
  },
  pauseUpdate: {
    title: '윈도우 업데이트 일시 중지',
    description: '윈도우 업데이트 확인 및 설치를 장기간 중지합니다.',
    technicalDetail: '레지스트리의 FlightSettings 및 WindowsUpdate\\AU 설정을 수정하여 업데이트를 최대 2099년(Pro 이상) 또는 2042년(Home)까지 연기합니다. 시스템 보안을 위해 중요한 보안 업데이트는 수동으로 확인하는 것이 좋습니다.',
    riskLevel: 'LOW',
    category: 'UPDATES'
  },
  deliveryOptimization: {
    title: '전달 최적화 비활성화',
    description: '다른 PC와의 업데이트 파일 공유 기능을 꺼서 네트워크 대역폭을 절약합니다.',
    technicalDetail: 'DODownloadMode 레지스트리 값을 0으로 설정하여 P2P 방식의 업데이트 공유를 차단합니다. 백그라운드 네트워크 사용량을 줄이고 인터넷 핑 안정성을 높이는 데 도움이 됩니다.',
    riskLevel: 'LOW',
    category: 'UPDATES'
  },
  updateReset: {
    title: '윈도우 업데이트 구성 요소 초기화',
    description: '업데이트 오류 발생 시 관련 서비스와 임시 폴더를 초기화하여 문제를 해결합니다.',
    technicalDetail: 'wuauserv, bits, cryptsvc 서비스를 중지한 후 SoftwareDistribution 및 catroot2 폴더를 초기화합니다. 업데이트 무한 로딩이나 설치 오류(0x800...) 해결에 효과적입니다.',
    riskLevel: 'MEDIUM',
    category: 'UPDATES'
  },
  darkMode: {
    title: '다크 모드 적용',
    description: '윈도우 시스템과 앱의 테마를 어두운 색상으로 변경합니다.',
    technicalDetail: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize의 AppsUseLightTheme 및 SystemUsesLightTheme 값을 0으로 설정합니다. 눈의 피로를 줄이고 OLED 디스플레이의 전력 소모를 절감할 수 있습니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  classicMenu: {
    title: '클래식 우클릭 메뉴',
    description: '윈도우 11의 간소화된 메뉴 대신 윈도우 10 스타일의 전체 메뉴를 바로 보여줍니다.',
    technicalDetail: 'CLSID {86ca1aa0-34aa-4e8b-a509-50c905bae2a2} 레지스트리 키를 생성하여 새로운 컨텍스트 메뉴 핸들러를 우회합니다. 탐색기(explorer.exe) 재시작이 필요합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  tcpPing: {
    title: 'TCP 핑 최적화 (Nagle)',
    description: '온라인 게임 등에서 네트워크 응답 지연 시간(Latency)을 최소화합니다.',
    technicalDetail: '네트워크 인터페이스 레지스트리에 TcpAckFrequency 및 TCPNoDelay 값을 1로 설정하여 Nagle 알고리즘을 비활성화합니다. 작은 패킷을 즉시 전송하게 되어 핑이 개선되지만, 전체 네트워크 대역폭 효율은 약간 낮아질 수 있습니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  winPurify: {
    title: 'WinPurify Pro 30 (용량 마스터)',
    description: '윈도우 11의 물리적 공간을 수십 GB 확보하는 30개 핵심 정화 모듈을 가동합니다.',
    technicalDetail: '임시 파일, 시스템 로그, 이전 윈도우 설치 파일(Windows.old), 배달 최적화 캐시 등을 정밀 소거합니다. 디스크 정리(cleanmgr)보다 더 깊은 수준의 정화를 수행합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  uwpPurge: {
    title: 'UWP 앱 데이터 초기화',
    description: '사용하지 않는 앱들의 내부 캐시 및 사용자 데이터를 소거하여 저장 공간을 확보합니다.',
    technicalDetail: 'Get-AppxPackage로 설치된 앱 목록을 가져와 각 패키지의 LocalState, Settings, Temp 폴더를 초기화합니다. 앱 설정이 초기화되므로 중요한 데이터가 있는 앱은 주의가 필요합니다.',
    riskLevel: 'MEDIUM',
    category: 'CLEAN'
  },
  appRepair: {
    title: '기본 앱 구조 수리',
    description: '실행되지 않는 기본 앱의 구조를 수리하고 패키지를 재등록합니다.',
    technicalDetail: 'Add-AppxPackage -Register 명령을 사용하여 윈도우 기본 앱 패키지의 매니페스트 파일을 다시 등록합니다. 계산기, 사진 앱 등이 실행되지 않을 때 효과적입니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  sfc: {
    title: '시스템 파일 검사 (SFC)',
    description: '손상된 윈도우 시스템 파일을 찾아 복구합니다.',
    technicalDetail: 'sfc /scannow 명령을 통해 시스템 파일의 무결성을 검사하고 손상된 파일을 캐시된 복사본으로 교체합니다. 시스템 불안정이나 블루스크린 발생 시 가장 먼저 수행하는 도구입니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  dism: {
    title: '배포 이미지 서비스 및 관리 (DISM)',
    description: '윈도우 이미지의 손상을 복구하여 SFC로 해결되지 않는 문제를 처리합니다.',
    technicalDetail: 'Dism /Online /Cleanup-Image /RestoreHealth 명령을 사용하여 온라인 윈도우 업데이트 서버에서 원본 파일을 가져와 시스템 이미지를 복구합니다. SFC 실행 전후에 수행하면 효과적입니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  gpedit: {
    title: '로컬 그룹 정책 편집기 설치',
    description: 'Home 에디션 등에서 기본적으로 제공되지 않는 gpedit.msc를 활성화합니다.',
    technicalDetail: 'dism 명령을 사용하여 Microsoft-Windows-GroupPolicy-ClientExtensions-Package 등을 패키지 관리자에 추가합니다. 시스템 설정을 세부적으로 제어하기 위해 필수적인 도구입니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  advancedSharing: {
    title: '고급 공유 설정 활성화',
    description: '윈도우의 간소화된 공유 마법사 대신 세부적인 공유 설정을 사용할 수 있게 합니다.',
    technicalDetail: 'SharingWizardOn 레지스트리 값을 0으로 설정하여 클래식 공유 인터페이스를 활성화합니다. 권한 설정 및 세부 옵션 제어에 유리합니다.',
    riskLevel: 'LOW',
    category: 'SHARING'
  },
  pathProtection: {
    title: '경로 노출 보호',
    description: '네트워크 공유 시 실제 물리적 경로가 노출되는 것을 방지하여 보안을 강화합니다.',
    technicalDetail: 'NoPathDisclosure 레지스트리 값을 1로 설정하여 서버의 실제 디렉토리 구조 노출을 차단합니다.',
    riskLevel: 'LOW',
    category: 'SHARING'
  },
  passwordSharing: {
    title: '암호 보호 공유 설정',
    description: '네트워크 공유 접근 시 사용자 계정과 암호를 요구할지 설정합니다.',
    technicalDetail: 'everyoneincludesanonymous 및 limitblankpassworduse 레지스트리를 수정하여 익명 접근 허용 여부를 제어합니다. 보안을 위해 켜두는 것이 권장됩니다.',
    riskLevel: 'MEDIUM',
    category: 'SHARING'
  },
  repairServices: {
    title: '공유 서비스 일괄 수리',
    description: '네트워크 공유에 필요한 핵심 서비스들을 자동으로 복구하고 시작합니다.',
    technicalDetail: 'LanmanServer, LanmanWorkstation 등 5개 핵심 서비스의 시작 유형을 자동(Automatic)으로 변경하고 즉시 시작합니다.',
    riskLevel: 'LOW',
    category: 'SHARING'
  },
  accountPreset: {
    title: '공유 전용 프리셋 계정 생성',
    description: '네트워크 공유 전용 Guest_Share 계정을 안전하게 생성합니다.',
    technicalDetail: 'ADSI(Active Directory Service Interfaces)를 사용하여 시스템에 Guest_Share 계정을 생성하고 Users 그룹에 추가합니다. 비밀번호는 1234로 설정됩니다.',
    riskLevel: 'MEDIUM',
    category: 'ACCOUNTS'
  },
  logonFix: {
    title: '로그온 지연 및 오류 수정',
    description: '네트워크 공유 접근 시 발생하는 무한 로딩이나 자격 증명 오류를 해결합니다.',
    technicalDetail: 'LSA(Local Security Authority) 관련 레지스트리를 최적화하여 인증 지연을 줄이고 자격 증명 관리자 캐시를 정리합니다.',
    riskLevel: 'LOW',
    category: 'ACCOUNTS'
  },
  msaClean: {
    title: 'MS 계정 흔적 제거',
    description: '시스템에 남아있는 Microsoft 계정의 로그인 정보와 캐시를 제거합니다.',
    technicalDetail: 'IdentityCRL 레지스트리 키를 정리하여 MS 계정 연결 정보를 삭제합니다. 로컬 계정으로의 완전한 전환 시 유용합니다.',
    riskLevel: 'MEDIUM',
    category: 'ACCOUNTS'
  },
  adminAccount: {
    title: 'Administrator 계정 활성화',
    description: '윈도우의 숨겨진 최고 관리자 계정(Administrator)을 활성화하거나 비활성화합니다.',
    technicalDetail: 'net user administrator /active 명령을 사용하여 계정 상태를 변경합니다. 시스템 복구 작업 시 유용하지만 보안을 위해 평상시에는 꺼두는 것이 좋습니다.',
    riskLevel: 'HIGH',
    category: 'ACCOUNTS'
  },
  energyRec: {
    title: '에너지 권장 사항 설정',
    description: '윈도우 11의 탄소 배출량 감소 및 에너지 효율 최적화 설정을 엽니다.',
    technicalDetail: 'ms-settings:energyrecommendations URI를 호출하여 설정 앱을 엽니다. 화면 꺼짐 시간, 절전 모드 전환 등을 효율적으로 관리할 수 있습니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  godMode: {
    title: '만능 제어판 (GodMode) 생성',
    description: '윈도우의 모든 설정 항목을 한 곳에서 볼 수 있는 특수 폴더를 바탕화면에 생성합니다.',
    technicalDetail: '바탕화면에 특정 CLSID({ED7BA470-8E54-465E-825C-99712043E01C})를 포함한 폴더를 생성합니다. 200개 이상의 제어판 항목에 즉시 접근할 수 있습니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  smartAppControl: {
    title: 'Smart App Control 설정',
    description: '신뢰할 수 없는 앱이나 서명되지 않은 앱의 실행을 차단하여 보안을 강화합니다.',
    technicalDetail: 'VerifiedAndReputablePolicyState 레지스트리 값을 수정합니다. 0은 끔, 1은 켬, 2는 평가 모드입니다. 한 번 끄면 시스템 초기화 없이는 다시 켜지지 않을 수 있으므로 주의가 필요합니다.',
    riskLevel: 'MEDIUM',
    category: 'THEMES'
  },
  notificationsGlobal: {
    title: '시스템 전역 토스트 알림',
    description: '앱 및 윈도우 시스템에서 발생하는 모든 팝업 배너 알림을 켜거나 끕니다.',
    technicalDetail: 'PushNotifications 레지스트리의 ToastEnabled 및 NoToastApplicationNotification 값을 제어합니다. 꺼둘 경우 게임이나 전체 화면 작업 시 방해를 받지 않습니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  hiddenNotificationTray: {
    title: '숨겨진 트레이 알림 아이콘 항상 표시',
    description: '작업표시줄 우측 알림 영역의 숨겨진 아이콘(^ 오버플로 메뉴)을 없애고 모든 트레이 알림을 항상 표시합니다.',
    technicalDetail: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer 경로의 EnableAutoTray 값을 0(모두 표시) 또는 1(오버플로 숨김)로 제어합니다. 탐색기(explorer.exe) 재시작 후 즉시 반영됩니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  lockScreenNotifications: {
    title: '잠금 화면 알림 표시',
    description: 'PC가 잠겨있는 동안 잠금 화면에 알림 및 세부 정보가 표시되는 것을 제어합니다.',
    technicalDetail: 'Notifications\\Settings 레지스트리의 NOC_GLOBAL_SETTING_ALLOW_TOASTS_ABOVE_LOCK 값을 설정합니다. 공공장소나 사무실에서 개인정보 유출을 방지할 수 있습니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  notificationSound: {
    title: '알림 소리 / 차임벨 재생',
    description: '새 알림이 올 때 사운드 효과를 재생하거나 무음 처리합니다.',
    technicalDetail: 'Notifications\\Settings 레지스트리의 NOC_GLOBAL_SETTING_ALLOW_CRITICAL_TOASTS_SOUND 값을 0 또는 1로 설정합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  windowsTipNotifications: {
    title: 'Windows 팁 및 맞춤 광고 제안 알림',
    description: '윈도우 설정 제안, 환영 팁, 그리고 맞춤 프로모션 알림 수신을 제어합니다. (오른쪽: 허용, 왼쪽: 차단)',
    technicalDetail: 'ContentDeliveryManager의 SubscribedContent-338389Enabled, SoftLandingEnabled, SubscribedContent-310093Enabled 값을 1(허용) 또는 0(차단)으로 설정합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  actionCenter: {
    title: '알림 센터 및 작업 센터 (사이드 패널)',
    description: '작업표시줄 우측의 알림 센터 아이콘과 알림 사이드 패널 표시를 제어합니다. (오른쪽: 허용, 왼쪽: 차단)',
    technicalDetail: 'HKCU\\Software\\Policies\\Microsoft\\Windows\\Explorer 경로의 DisableNotificationCenter 값을 0(허용/표시) 또는 1(차단/숨김)으로 설정합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  focusAssist: {
    title: '방해 금지 모드 (집중 지원)',
    description: '작업 및 게이밍 중 불필요한 알림 팝업을 차단하여 집중 환경을 유지합니다.',
    technicalDetail: 'NOC_GLOBAL_SETTING_ALLOW_NOTIFICATION_IN_FOCUS_ASSIST 값을 제어하여 방해 금지 정책을 적용합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  guestAccount: {
    title: 'Guest 계정 활성화',
    description: '윈도우의 기본 Guest 계정을 활성화하거나 비활성화합니다.',
    technicalDetail: 'net user guest /active 명령을 사용하여 계정 상태를 변경합니다. 암호 없이 로그인이 가능하므로 임시 공유 목적으로만 사용하고 평상시에는 꺼두는 것이 좋습니다.',
    riskLevel: 'MEDIUM',
    category: 'ACCOUNTS'
  },
  pingIpScan: {
    title: '실시간 핑 및 포트 445 스캔',
    description: '상대방 PC의 통신 상태와 SMB(445) 포트 개방 여부를 즉시 확인합니다.',
    technicalDetail: 'Test-NetConnection 및 Test-Connection PowerShell 명령을 사용하여 대상의 IP를 확인하고 파일 공유에 필수적인 445 포트의 응답 여부를 진단합니다.',
    riskLevel: 'LOW',
    category: 'SHARING'
  },
  disableFirstLogonAnimation: {
    title: '첫 로그인 애니메이션 비활성화',
    description: '새 계정으로 처음 로그인할 때 나타나는 "안녕하세요" 등의 긴 안내 문구를 생략합니다.',
    technicalDetail: 'EnableFirstLogonAnimation 및 DisableFirstLogonAnimation 레지스트리 값을 수정하여 OOBE(Out-of-Box Experience) 단계의 애니메이션을 건너뜜으로써 초기 진입 시간을 단축합니다.',
    riskLevel: 'LOW',
    category: 'ACCOUNTS'
  },
  captureWim: {
    title: 'WIM 이미지 생성 (Capture)',
    description: '현재 드라이브의 모든 데이터를 WIM 이미지 파일로 캡처하여 백업합니다.',
    technicalDetail: 'DISM /Capture-Image 명령을 사용합니다. 최적화된 Wimscript.ini를 자동으로 적용하여 가상 메모리 파일, 휴지통, 시스템 복원 지점 등을 제외하고, 이미 압축된 파일(ZIP, MP4 등)의 중복 압축을 방지함으로써 이미지 용량 축소와 작업 시간 단축을 실현합니다.',
    riskLevel: 'LOW',
    category: 'DISK'
  },
  applyWim: {
    title: 'WIM 이미지 복구 (Apply)',
    description: '백업된 WIM 이미지 파일을 대상 드라이브에 풀어내어 시스템을 복원합니다.',
    technicalDetail: 'DISM /Apply-Image 명령을 사용합니다. 대상 드라이브의 기존 데이터는 유지될 수 있으나, 일반적으로 포맷 후 복원하는 것이 권장됩니다. 부팅 가능한 이미지를 복원한 후에는 BCDBoot 명령으로 부팅 파일을 재구성해야 할 수 있습니다.',
    riskLevel: 'HIGH',
    category: 'DISK'
  },
  formatPartition: {
    title: '파티션 포맷 (Quick Format)',
    description: '선택한 파티션의 파일 시스템을 초기화하여 모든 데이터를 삭제합니다.',
    technicalDetail: 'format 명령을 /q (빠른 포맷) 옵션과 함께 사용하여 NTFS 파일 시스템으로 초기화합니다. WIM 이미지 복구 전에 실행하면 기존 파일과의 충돌을 방지하고 깨끗한 상태에서 복원할 수 있습니다. 시스템 드라이브 포맷 시 주의가 필요합니다.',
    riskLevel: 'HIGH',
    category: 'DISK'
  },
  defenderScan: {
    title: '윈도우 디펜더 빠른 검사 (QuickScan)',
    description: 'Windows Defender 실시간 엔진을 가동해 주요 시스템·메모리 영역을 즉시 검사합니다.',
    technicalDetail: 'WinDefend 서비스를 확인/시작한 뒤 Start-MpScan -ScanType QuickScan 명령을 실행하여 활성 위협을 신속히 스캔합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR',
    winpeReady: true
  },
  fastStartup: {
    title: '빠른 시작 켜기 비활성화',
    description: '시스템 종료 시 완전한 종료를 수행하여 부팅 오류를 줄입니다.',
    technicalDetail: '레지스트리 HiberbootEnabled 값을 0으로 설정하여 절전 모드 기반의 빠른 시작을 끕니다. SSD 환경에서는 부팅 속도 차이가 미미하며 시스템 안정성이 크게 향상됩니다.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  storeUpdateBlock: {
    title: '스토어 앱 자동 업데이트 차단',
    description: '백그라운드에서 Microsoft Store 앱이 자동으로 업데이트되는 것을 막습니다.',
    technicalDetail: '레지스트리 AutoDownload 값을 2로 설정하여 게임 중 예기치 않은 네트워크 대역폭 및 리소스 점유를 방지합니다.',
    riskLevel: 'LOW',
    category: 'UPDATES'
  },
  visualEffects: {
    title: '불필요한 시각 효과 비활성화',
    description: '창 애니메이션 및 그림자 효과를 꺼서 시스템 체감 속도를 높입니다.',
    technicalDetail: 'SystemPropertiesPerformance의 시각 효과 설정을 최적화하여 저사양 PC나 가상 머신에서의 UI 반응성을 극대화합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  clearEventLogs: {
    title: '이벤트 뷰어 로그 일괄 삭제',
    description: '시스템에 누적된 수백 개의 진단 및 오류 로그를 한 번에 비웁니다.',
    technicalDetail: 'wevtutil 명령을 사용하여 모든 이벤트 로그를 초기화합니다. 디스크 공간 확보 및 로그 분석 초기화에 유용합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    safeModeReady: true
  },
  disableSmb1: {
    title: 'SMBv1 프로토콜 비활성화',
    description: '랜섬웨어에 취약한 구형 파일 공유 프로토콜을 차단합니다.',
    technicalDetail: 'Disable-WindowsOptionalFeature를 통해 SMB1Protocol을 완전히 제거하여 네트워크 보안을 대폭 강화합니다. 구형 NAS 연결 시 주의가 필요합니다.',
    riskLevel: 'MEDIUM',
    category: 'SHARING'
  },
  skipLockScreen: {
    title: '잠금 화면 건너뛰기',
    description: '부팅 후 불필요한 풍경 사진(잠금 화면)을 생략하고 즉시 암호 입력 화면을 띄웁니다.',
    technicalDetail: '레지스트리 NoLockScreen 값을 1로 설정하여 로그인 단계를 한 단계 줄여 빠른 데스크톱 진입을 돕습니다.',
    riskLevel: 'LOW',
    category: 'ACCOUNTS'
  },
  disableIndexer: {
    title: '윈도우 검색 색인 비활성화',
    description: '백그라운드에서 디스크를 지속적으로 읽는 검색 색인 서비스를 중지합니다.',
    technicalDetail: 'WSearch 서비스를 비활성화하여 HDD 사용률 100% 문제를 해결하고 디스크 수명을 연장합니다. 파일 검색 속도는 느려질 수 있습니다.',
    riskLevel: 'MEDIUM',
    category: 'DISK'
  },
  fixPrintSpooler: {
    title: '프린터 인쇄 대기열 초기화',
    description: '인쇄가 안 되거나 대기열에 문서가 걸려 삭제되지 않을 때 스풀러 서비스를 재시작하고 임시 파일을 지웁니다.',
    technicalDetail: 'Spooler 서비스를 중지하고 %windir%\\System32\\spool\\PRINTERS 폴더 내의 모든 임시 파일을 강제로 삭제한 후 서비스를 재시작합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixWindowsUpdate: {
    title: '윈도우 업데이트 무한 로딩 복구',
    description: '업데이트 다운로드가 0%에서 멈추거나 실패할 때 SoftwareDistribution 폴더를 초기화하여 해결합니다.',
    technicalDetail: 'wuauserv, cryptSvc, bits, msiserver 서비스를 중지하고 SoftwareDistribution 및 catroot2 폴더의 이름을 변경하여 캐시를 초기화한 후 서비스를 재시작합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixIconCache: {
    title: '아이콘 깨짐 현상 복구 (캐시 초기화)',
    description: '바탕화면이나 탐색기의 아이콘이 백지 상태로 보이거나 깨져 보일 때 아이콘 캐시를 재생성합니다.',
    technicalDetail: 'ie4uinit.exe를 실행하고 explorer.exe를 강제 종료한 후, localappdata의 IconCache.db 및 Explorer 폴더 내의 iconcache 파일들을 모두 삭제하고 탐색기를 재시작합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  fixNetworkIcon: {
    title: '네트워크 아이콘 지구본(인터넷 없음) 오류 수정',
    description: '인터넷은 정상인데 작업표시줄 네트워크 아이콘이 지구본 모양(인터넷 없음)으로 뜰 때 복구합니다.',
    technicalDetail: '네트워크 위치 인식(NlaSvc) 서비스와 네트워크 목록 서비스(netprofm)를 강제로 재시작하여 네트워크 연결 상태 표시를 새로고침합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetStore: {
    title: '마이크로소프트 스토어 초기화',
    description: '스토어 앱이 열리지 않거나 앱 다운로드가 무한 대기 상태일 때 스토어 캐시를 초기화합니다.',
    technicalDetail: 'wsreset.exe를 실행하여 Microsoft Store의 캐시를 초기화하고 앱을 재시작합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  flushDNS: {
    title: 'DNS 캐시 초기화 (인터넷 접속 오류)',
    description: '인터넷은 연결되어 있으나 특정 웹사이트가 열리지 않거나 느릴 때 DNS 캐시를 지우고 IP를 갱신합니다.',
    technicalDetail: 'ipconfig /flushdns, /registerdns, /release, /renew 명령어를 순차적으로 실행하여 로컬 DNS 캐시를 비우고 DHCP에서 새 IP를 받아옵니다.',
    riskLevel: 'LOW',
    category: 'NETWORK',
    safeModeReady: true
  },
  restartAudio: {
    title: '오디오 서비스 재시작 (소리 안 남)',
    description: '갑자기 소리가 나지 않거나 오디오 장치 인식이 안 될 때 윈도우 오디오 서비스를 재시작합니다.',
    technicalDetail: 'Windows Audio(Audiosrv) 및 Windows Audio Endpoint Builder 서비스를 강제로 재시작하여 오디오 드라이버와 시스템 간의 연결을 복구합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixStartMenu: {
    title: '시작 메뉴 / 작업표시줄 먹통 복구',
    description: '시작 버튼이 안 눌리거나 작업표시줄이 멈췄을 때 관련 프로세스를 강제 종료하고 재시작합니다.',
    technicalDetail: 'explorer.exe, StartMenuExperienceHost, SearchHost 프로세스를 강제 종료(Stop-Process)한 후 explorer.exe를 다시 실행하여 UI를 새로고침합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearTemp: {
    title: '시스템 임시 파일 강제 삭제',
    description: '용량 확보 및 알 수 없는 앱 충돌을 방지하기 위해 Temp 및 Prefetch 폴더의 찌꺼기 파일을 모두 지웁니다.',
    technicalDetail: '사용자 Temp(%TEMP%), 시스템 Temp(%WINDIR%\\Temp), Prefetch(%WINDIR%\\Prefetch) 폴더 내의 모든 파일 및 하위 폴더를 강제 삭제합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  restartBluetooth: {
    title: '블루투스 서비스 재시작',
    description: '블루투스 기기가 연결되지 않거나 자꾸 끊길 때 블루투스 지원 서비스를 재시작합니다.',
    technicalDetail: 'Bluetooth 지원 서비스(bthserv)를 강제로 재시작하여 블루투스 스택의 일시적인 오류를 해결합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetNetwork: {
    title: 'TCP/IP 및 Winsock 초기화',
    description: '알 수 없는 깊은 네트워크 연결 오류나 VPN 충돌 시 네트워크 스택을 공장 초기화합니다. (재부팅 권장)',
    technicalDetail: 'netsh winsock reset 및 netsh int ip reset 명령을 실행하여 Winsock 카탈로그와 TCP/IP 레지스트리 설정을 기본값으로 복원합니다.',
    riskLevel: 'MEDIUM',
    category: 'NETWORK',
    safeModeReady: true
  },
  clearThumbnails: {
    title: '미리보기 썸네일 캐시 초기화',
    description: '사진이나 동영상 파일의 미리보기가 안 보이거나 잘못된 이미지로 뜰 때 썸네일 캐시를 지웁니다.',
    technicalDetail: 'explorer.exe를 종료한 후 %localappdata%\\Microsoft\\Windows\\Explorer 경로의 thumbcache_*.db 파일들을 삭제하고 탐색기를 재시작합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    safeModeReady: true
  },
  fixTimeSync: {
    title: '윈도우 시간 동기화 오류 복구',
    description: '윈도우 시간이 맞지 않거나 동기화 실패가 뜰 때 시간 서비스를 재등록하고 강제 동기화합니다.',
    technicalDetail: 'w32time 서비스를 중지하고, w32tm /unregister 및 /register로 서비스를 재등록한 후, 서비스를 시작하고 /resync 명령으로 즉시 동기화합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetClipboard: {
    title: '클립보드 먹통 초기화',
    description: '복사(Ctrl+C) / 붙여넣기(Ctrl+V)가 갑자기 안 될 때 클립보드 서비스와 메모리를 초기화합니다.',
    technicalDetail: '클립보드 사용자 서비스(cbdhsvc)를 재시작하고, echo off | clip 명령을 통해 현재 클립보드에 저장된 메모리 데이터를 비웁니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixIME: {
    title: '한영 전환 / 키보드 입력 먹통 복구',
    description: '갑자기 한글이 안 쳐지거나 한영 전환이 안 될 때 입력 도구(ctfmon)를 재시작합니다.',
    technicalDetail: 'ctfmon.exe(CTF Loader) 프로세스를 강제 종료하고 다시 실행하여 텍스트 입력 및 언어 전환 기능을 복구합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixSearch: {
    title: '윈도우 검색창 먹통 복구',
    description: '작업표시줄의 검색창이 열리지 않거나 검색 결과가 안 나올 때 검색 프로세스를 재시작합니다.',
    technicalDetail: 'SearchHost.exe 및 SearchUI.exe 프로세스를 종료하고 WSearch(Windows Search) 서비스를 재시작하여 검색 인덱스를 새로고침합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixDefender: {
    title: '윈도우 보안(Defender) 앱 초기화',
    description: '윈도우 디펜더 창이 백지로 뜨거나 열리지 않을 때 보안 앱 패키지를 초기화합니다.',
    technicalDetail: 'Microsoft.SecHealthUI 패키지의 LocalCache/TempState를 정리하고 Add-AppxPackage -Register 및 WinDefend 서비스를 재검증해 보안 앱을 복원합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixDisplayCache: {
    title: '다중 모니터 인식 오류 / 해상도 꼬임 초기화',
    description: '모니터를 여러 대 쓸 때 화면이 안 나오거나 해상도가 꼬였을 때 디스플레이 캐시를 지웁니다. (재부팅 권장)',
    technicalDetail: '레지스트리 HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers 하위의 Configuration, Connectivity, ScaleFactors 키를 삭제하여 모니터 연결 기록을 초기화합니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  fixInstaller: {
    title: '프로그램 설치/제거 무한 대기 복구',
    description: '프로그램 설치나 삭제가 진행되지 않고 멈춰있을 때 Windows Installer 서비스를 초기화합니다.',
    technicalDetail: 'msiserver 서비스를 중지하고 msiexec /unregister 및 /regserver 명령으로 설치 관리자를 재등록한 후 서비스를 다시 시작합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixNightLight: {
    title: '야간 모드(블루라이트 차단) 켜지지 않음 복구',
    description: '야간 모드 버튼이 회색으로 비활성화되어 있거나 작동하지 않을 때 관련 레지스트리를 초기화합니다.',
    technicalDetail: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CloudStore\\Store\\DefaultAccount\\Current 경로의 bluelightreduction 관련 레지스트리 키를 삭제하여 설정을 리셋합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  fixNotifications: {
    title: '알림 센터 먹통 복구',
    description: '우측 하단의 알림 센터가 열리지 않거나 알림이 안 뜰 때 알림 데이터베이스를 초기화합니다.',
    technicalDetail: 'explorer.exe를 종료하고 %localappdata%\\Microsoft\\Windows\\Notifications\\wpndatabase.db 파일을 삭제하여 손상된 알림 DB를 재생성합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixCamera: {
    title: '웹캠 / 카메라 인식 오류 복구',
    description: '화상 회의나 앱에서 카메라를 찾을 수 없다고 나올 때 카메라 프레임 서버를 재시작합니다.',
    technicalDetail: 'Windows Camera Frame Server (FrameServer) 서비스를 강제로 재시작하여 카메라 하드웨어와 앱 간의 연결을 복구합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixSysMain: {
    title: '디스크/CPU 점유율 100% (SysMain 재시작)',
    description: '컴퓨터가 갑자기 느려지고 작업 관리자에서 SysMain이 자원을 다 먹고 있을 때 재시작합니다.',
    technicalDetail: 'SysMain (이전 Superfetch) 서비스를 재시작하여 메모리 캐싱 프로세스의 일시적인 과부하를 해소합니다.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  fixFontCache: {
    title: '글꼴(폰트) 깨짐 / 네모 박스 출력 복구',
    description: '글씨가 네모로 나오거나 폰트가 깨져 보일 때 윈도우 폰트 캐시를 강제로 지우고 재생성합니다.',
    technicalDetail: 'FontCache 서비스를 중지하고 %windir%\\ServiceProfiles\\LocalService\\AppData\\Local\\FontCache 폴더의 모든 파일을 삭제한 후 서비스를 재시작합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  fixBiometrics: {
    title: 'Windows Hello / 생체 인식 오류 복구',
    description: '지문 인식이나 얼굴 인식이 갑자기 작동하지 않을 때 생체 인식 서비스를 재시작합니다.',
    technicalDetail: 'Windows Biometric Service (WbioSrvc)를 강제로 재시작하여 하드웨어와 시스템 간의 인증 연결을 복구합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixTaskManager: {
    title: '작업 관리자 비활성화(잠금) 해제',
    description: '악성코드나 시스템 설정 오류로 인해 작업 관리자가 열리지 않을 때 잠금을 해제합니다.',
    technicalDetail: '레지스트리 HKCU 및 HKLM의 Policies\\System 경로에서 DisableTaskMgr 값을 삭제하여 작업 관리자 실행 권한을 복구합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixDeliveryOpt: {
    title: '네트워크 과점유 (전송 최적화) 초기화',
    description: '윈도우 업데이트가 백그라운드에서 인터넷 속도를 다 잡아먹을 때 전송 최적화 캐시를 지웁니다.',
    technicalDetail: 'DoSvc(Delivery Optimization) 서비스를 중지하고 SoftwareDistribution\\DeliveryOptimization 폴더의 캐시를 삭제한 후 재시작합니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  fixQuickAccess: {
    title: '탐색기 느려짐 / 즐겨찾기(바로 가기) 초기화',
    description: '파일 탐색기가 멈추거나 우클릭 메뉴가 너무 느릴 때 최근 항목 및 바로 가기 캐시를 초기화합니다.',
    technicalDetail: 'AppData의 Recent, AutomaticDestinations, CustomDestinations 폴더 내의 캐시 파일을 모두 삭제하고 explorer.exe를 재시작합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  fixActivation: {
    title: '정품 인증 서비스 오류 복구',
    description: '정품 인증 워터마크가 갑자기 뜨거나 인증 오류가 발생할 때 소프트웨어 보호 서비스를 재시작합니다.',
    technicalDetail: 'Software Protection (sppsvc) 서비스를 강제로 재시작하여 라이선스 검증 프로세스를 새로고침합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixGameBar: {
    title: 'Xbox Game Bar 먹통 초기화',
    description: '게임 중 Win+G 키를 눌러도 게임바가 열리지 않거나 오류가 날 때 앱을 초기화합니다.',
    technicalDetail: 'GameBar 프로세스를 종료한 뒤 Microsoft.XboxGamingOverlay 패키지의 캐시 초기화 및 Add-AppxPackage 매니페스트 재등록으로 복원합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixHyperV: {
    title: '가상 머신(Hyper-V/샌드박스) 실행 오류 복구',
    description: '윈도우 샌드박스나 WSL, Hyper-V 가상 머신이 켜지지 않을 때 가상화 서비스를 재시작합니다.',
    technicalDetail: 'Hyper-V Host Compute Service (vmcompute)를 강제로 재시작하여 가상화 인스턴스 충돌을 해결합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixLocation: {
    title: '위치 서비스(GPS) 인식 오류 복구',
    description: '지도 앱이나 날씨 앱에서 현재 위치를 잡지 못할 때 위치 서비스를 재시작합니다.',
    technicalDetail: 'Geolocation Service (lfsvc)를 강제로 재시작하여 위치 센서 및 네트워크 기반 위치 추적을 복구합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixTouchpad: {
    title: '터치패드 / 터치스크린 먹통 복구',
    description: '노트북 터치패드 제스처나 화면 터치가 갑자기 먹히지 않을 때 터치 입력 서비스를 재시작합니다.',
    technicalDetail: 'Touch Keyboard and Handwriting Panel Service (TabletInputService)를 재시작하여 터치 입력 프로세스를 복구합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixFirewall: {
    title: '윈도우 방화벽 설정 공장 초기화',
    description: '방화벽 설정이 꼬여서 특정 프로그램의 인터넷이 안 되거나 공유 폴더 접속이 안 될 때 초기화합니다.',
    technicalDetail: 'netsh advfirewall reset 명령을 실행하여 모든 방화벽 규칙을 Windows 기본값으로 되돌립니다. (기존에 허용한 앱 설정이 지워질 수 있음)',
    riskLevel: 'MEDIUM',
    category: 'NETWORK'
  },
  resetPowerPlans: {
    title: '전원 관리 옵션 기본값 복원',
    description: '전원 설정이 꼬여 절전 모드가 안 되거나 성능이 저하될 때 윈도우 기본 전원 옵션으로 초기화합니다.',
    technicalDetail: 'powercfg -restoredefaultschemes 명령을 실행하여 사용자가 수정한 모든 전원 관리 옵션을 Windows 설치 초기 상태로 되돌립니다.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  fixSleepWakeBug: {
    title: '절전 모드 깨어남 불능(블랙스크린/프리징) 해결',
    description: '절전 모드 후 마우스나 키보드를 눌러도 화면이 안 켜지거나 검은 화면으로 멈추는 고질적인 버그를 일괄 해결합니다.',
    technicalDetail: '빠른 시작 끄기(Hiberboot=0), USB 선택적 절전 해제, PCIe ASPM 링크 상태 전원 관리 끄기, 하이브리드 절전 해제, TDR 그래픽 복구 지연시간 8초 확장 및 HID 입력장치 Wake 권한을 일괄 부여합니다.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  enableMinidump: {
    title: '블루스크린(BSOD) 스톱 코드·미니덤프 자동 기록 활성화',
    description: '블루스크린 발생 시 BugCheck 스톱 코드와 소형 메모리 덤프(Minidump)가 자동으로 저장되도록 CrashControl 설정을 복구합니다.',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\CrashControl의 CrashDumpEnabled=3(소형 메모리 덤프), LogEvent=1(시스템 이벤트 기록), MinidumpDir=%SystemRoot%\\Minidump 값을 설정합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixSpotlight: {
    title: '잠금화면 배경(추천 사진) 안 바뀜 복구',
    description: '잠금화면의 \'Windows 추천\' 배경화면이 매일 바뀌지 않고 멈춰있을 때 캐시를 지우고 기능을 리셋합니다.',
    technicalDetail: 'ContentDeliveryManager 패키지의 Assets 및 Settings 폴더 내 캐시 파일을 강제 삭제하고, AppxManifest.xml을 통해 패키지를 재등록합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  resetWMI: {
    title: '시스템 정보(WMI) 저장소 오류 복구',
    description: '시스템 정보가 제대로 표시되지 않거나 WMI Provider Host의 CPU 점유율이 비정상적으로 높을 때 복구합니다.',
    technicalDetail: 'winmgmt 서비스를 중지한 후 winmgmt /resetrepository 명령으로 WMI 저장소를 초기화하고 서비스를 다시 시작합니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR',
    safeModeReady: true
  },
  clearARP: {
    title: '네트워크 IP 충돌 (ARP 캐시) 초기화',
    description: '같은 네트워크 내에서 IP 충돌이 발생하거나 특정 로컬 기기에 접속이 안 될 때 ARP 테이블을 지웁니다.',
    technicalDetail: 'arp -d * 명령을 실행하여 현재 시스템에 캐시된 모든 IP-MAC 주소 매핑(ARP 테이블)을 삭제하고 새로 갱신하도록 유도합니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  resetGPO: {
    title: '로컬 그룹 정책(gpedit) 꼬임 초기화',
    description: '잘못된 레지스트리 최적화나 악성코드로 인해 그룹 정책이 꼬여 시스템 설정이 막혔을 때 기본값으로 되돌립니다.',
    technicalDetail: 'System32 하위의 GroupPolicy 및 GroupPolicyUsers 폴더를 강제 삭제한 후 gpupdate /force 명령으로 정책을 기본 상태로 강제 업데이트합니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR',
    safeModeReady: true
  },
  clearWER: {
    title: '윈도우 오류 보고(WER) 찌꺼기 파일 정리',
    description: 'C드라이브 용량이 알 수 없는 이유로 꽉 찰 때, 숨겨진 윈도우 오류 보고서 아카이브 폴더를 강제로 비웁니다.',
    technicalDetail: 'ProgramData\\Microsoft\\Windows\\WER 하위의 ReportArchive 및 ReportQueue 폴더 내 모든 덤프 및 로그 파일을 강제로 삭제합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  restartDWM: {
    title: '바탕화면 창 애니메이션 버벅임 복구',
    description: '창을 이동하거나 최소화할 때 애니메이션이 끊기고 버벅거릴 때 데스크톱 창 관리자를 재시작합니다.',
    technicalDetail: 'dwm.exe(Desktop Window Manager) 프로세스를 강제 종료합니다. Windows가 즉시 프로세스를 자동 재시작하여 그래픽 렌더링을 초기화합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  resetHosts: {
    title: 'Hosts 파일 변조(인터넷 접속 차단) 복구',
    description: '악성코드나 불법 프로그램으로 인해 특정 웹사이트 접속이 차단되거나 리다이렉트될 때 Hosts 파일을 초기화합니다.',
    technicalDetail: 'System32\\drivers\\etc\\hosts 파일의 내용을 Microsoft 기본 제공 템플릿(127.0.0.1 localhost 등)으로 덮어써 변조된 라우팅을 제거합니다.',
    riskLevel: 'LOW',
    category: 'NETWORK',
    winpeReady: true,
    safeModeReady: true
  },
  fixShellExp: {
    title: '볼륨/네트워크/배터리 팝업 먹통 복구',
    description: '작업표시줄 우측 하단의 볼륨, 와이파이, 배터리 아이콘을 눌러도 팝업 창이 열리지 않을 때 관련 프로세스를 재시작합니다.',
    technicalDetail: 'ShellExperienceHost.exe 및 StartMenuExperienceHost.exe 프로세스를 강제 종료하여 작업표시줄 플라이아웃 UI를 새로고침합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  reRegisterApps: {
    title: '기본 앱(사진, 계산기 등) 재등록',
    description: '윈도우 기본 앱들이 켜지지 않거나 바로 꺼질 때 모든 기본 앱 패키지를 다시 등록합니다.',
    technicalDetail: 'Get-AppXPackage와 Add-AppxPackage 명령어를 조합하여 현재 설치된 모든 기본 앱의 매니페스트를 다시 읽어들여 레지스트리에 재등록합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearDefenderHistory: {
    title: '윈도우 디펜더 보호 기록(위협 기록) 삭제',
    description: '이미 치료된 바이러스나 위협이 디펜더 알림에 계속 뜰 때 보호 기록 캐시를 삭제합니다.',
    technicalDetail: 'ProgramData\\Microsoft\\Windows Defender\\Scans\\History\\Service 경로의 탐지 기록 파일을 삭제하여 디펜더의 위협 기록 UI를 초기화합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  resetFolderViews: {
    title: '폴더 보기 설정(BagMRU) 초기화',
    description: '탐색기에서 폴더 보기 설정(큰 아이콘, 자세히 등)이 저장되지 않거나 폴더 로딩이 느릴 때 초기화합니다.',
    technicalDetail: '레지스트리의 HKCU\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell 하위의 BagMRU 및 Bags 키를 삭제하여 폴더 보기 캐시를 초기화합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  fixRecycleBin: {
    title: '휴지통 손상 오류 강제 복구',
    description: '\'휴지통이 손상되었습니다\' 오류가 뜨거나 휴지통이 비워지지 않을 때 강제로 복구합니다.',
    technicalDetail: '시스템 드라이브 최상단의 숨김 폴더인 $Recycle.bin을 강제로 삭제합니다. Windows가 즉시 새롭고 깨끗한 휴지통 폴더를 재생성합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR',
    winpeReady: true,
    safeModeReady: true
  },
  fixAutoTuning: {
    title: '인터넷 속도 저하 복구 (TCP 자동 튜닝)',
    description: '기가 인터넷을 쓰는데도 다운로드 속도가 비정상적으로 느릴 때 TCP 자동 튜닝 수준을 정상화합니다.',
    technicalDetail: 'netsh int tcp set global autotuninglevel=normal 명령을 실행하여 비활성화되거나 꼬여있는 TCP 수신 창 자동 튜닝 기능을 기본값으로 복원합니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  clearBitsQueue: {
    title: 'BITS 백그라운드 다운로드 대기열 초기화',
    description: '윈도우 업데이트나 스토어 앱 다운로드가 백그라운드에서 완전히 꼬여 멈췄을 때 대기열을 비웁니다.',
    technicalDetail: 'bitsadmin /reset /allusers 명령을 사용하여 Background Intelligent Transfer Service의 모든 전송 작업을 취소하고 대기열을 초기화합니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  resetNgc: {
    title: 'Windows Hello PIN(비밀번호) 오류 초기화',
    description: 'PIN 번호로 로그인이 안 되거나 PIN 변경/삭제가 불가능할 때 Ngc 폴더를 초기화하여 해결합니다.',
    technicalDetail: 'ServiceProfiles\\LocalService\\AppData\\Local\\Microsoft\\Ngc 폴더의 소유권을 가져오고 권한을 부여한 뒤 내부 파일을 삭제하여 PIN 데이터를 리셋합니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  restartVSS: {
    title: '볼륨 섀도 복사본(VSS) 서비스 재시작',
    description: '시스템 복원 지점 생성이 실패하거나 Macrium Reflect 등 백업 프로그램에서 오류가 날 때 재시작합니다.',
    technicalDetail: 'Volume Shadow Copy (vss) 서비스를 강제로 중지하고 다시 시작하여 스냅샷 생성 프로세스의 일시적인 교착 상태를 해결합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearRDPHistory: {
    title: '원격 데스크톱(RDP) 접속 기록 삭제',
    description: '원격 데스크톱 연결 창의 드롭다운에 남은 이전 IP 주소나 컴퓨터 이름 기록을 모두 지웁니다.',
    technicalDetail: '레지스트리의 Terminal Server Client 하위 키(Default, Servers)를 삭제하고 내 문서의 Default.rdp 숨김 파일을 지워 접속 기록을 초기화합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  setNetworkPrivate: {
    title: '네트워크 프로필 \'개인\'으로 강제 변경',
    description: '네트워크가 \'공용\'으로 잡혀 프린터 공유나 파일 공유가 안 될 때 \'개인(Private)\' 네트워크로 강제 전환합니다.',
    technicalDetail: 'Get-NetConnectionProfile로 현재 네트워크를 찾은 뒤 Set-NetConnectionProfile -NetworkCategory Private 명령으로 프로필을 변경합니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  fixWUPolicies: {
    title: '조직에서 관리하는 설정(업데이트) 초기화',
    description: '윈도우 업데이트 창에 \'일부 설정은 조직에서 관리합니다\' 문구가 뜨며 업데이트가 막힐 때 정책을 초기화합니다.',
    technicalDetail: '레지스트리의 HKLM 및 HKCU 하위 Policies\\Microsoft\\Windows\\WindowsUpdate 키를 삭제하여 로컬 그룹 정책에 의해 강제된 업데이트 제한을 해제합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixAudioMixer: {
    title: '앱별 볼륨(사운드 믹서) 꼬임 초기화',
    description: '시스템 소리는 나는데 특정 게임이나 앱에서만 소리가 안 날 때 볼륨 믹서 설정을 초기화합니다.',
    technicalDetail: 'HKCU\\Software\\Microsoft\\Internet Explorer\\LowRegistry\\Audio\\PolicyConfig\\PropertyStore 레지스트리를 삭제하여 앱별로 저장된 음소거 및 볼륨 캐시를 리셋합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixTrayIcons: {
    title: '작업표시줄 시스템 트레이(숨겨진 아이콘) 초기화',
    description: '우측 하단 숨겨진 아이콘 메뉴에 이미 삭제한 프로그램의 아이콘이 남아있거나 백지로 뜰 때 초기화합니다.',
    technicalDetail: 'explorer.exe를 종료하고 TrayNotify 레지스트리 키의 IconStreams 및 PastIconsStream 값을 삭제하여 트레이 아이콘 캐시를 재생성합니다.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  clearActivityHistory: {
    title: '작업 보기(타임라인) 활동 기록 삭제',
    description: 'Win+Tab을 눌렀을 때 나오는 과거 작업 기록이나 추천 활동 내역이 지워지지 않을 때 강제로 삭제합니다.',
    technicalDetail: 'localappdata\\ConnectedDevicesPlatform 폴더 내의 SQLite 데이터베이스 파일들을 강제 삭제하여 활동 기록을 완전히 비웁니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  clearRDPCache: {
    title: '원격 데스크톱(RDP) 화면 깨짐 복구',
    description: '원격 데스크톱 연결 시 화면 일부가 까맣게 나오거나 이전 화면이 잔상처럼 남을 때 비트맵 캐시를 지웁니다.',
    technicalDetail: 'localappdata\\Microsoft\\Terminal Server Client\\Cache 폴더 내의 bcache*.bmc 및 캐시 파일들을 삭제하여 RDP 그래픽 렌더링 오류를 해결합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  restartNetAdapters: {
    title: '모든 네트워크 어댑터(랜카드) 재시작',
    description: '와이파이나 이더넷 연결이 먹통이 되었을 때 재부팅 없이 모든 네트워크 장치를 껐다 켭니다.',
    technicalDetail: 'Get-NetAdapter 명령으로 모든 네트워크 인터페이스를 찾아 Restart-NetAdapter로 순차적으로 비활성화 후 다시 활성화합니다.',
    riskLevel: 'MEDIUM',
    category: 'NETWORK'
  },
  clearRunHistory: {
    title: '실행 창(Win+R) 검색 기록 삭제',
    description: 'Win+R 키를 눌렀을 때 나오는 이전 명령어 실행 기록을 모두 깔끔하게 지웁니다.',
    technicalDetail: '레지스트리 HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU 키를 삭제하여 실행 대화상자의 MRU(Most Recently Used) 목록을 지웁니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  clearExplorerSearch: {
    title: '파일 탐색기 검색 기록 삭제',
    description: '파일 탐색기 우측 상단 검색창에 남아있는 이전 검색어 기록을 모두 지웁니다.',
    technicalDetail: '레지스트리 HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\WordWheelQuery 키를 삭제하여 탐색기 검색창의 자동 완성 기록을 지웁니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  resetPerfCounters: {
    title: '작업 관리자 성능 탭(CPU/RAM) 표기 오류 복구',
    description: '작업 관리자에서 CPU, 램, 디스크 사용량이 0%로 고정되거나 성능 모니터가 튕길 때 카운터를 초기화합니다.',
    technicalDetail: 'lodctr /r 명령을 실행하여 손상된 Windows 성능 카운터(Performance Counters) 레지스트리 문자열 및 정보를 시스템 백업에서 복원합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetWinHTTPProxy: {
    title: 'WinHTTP 프록시 초기화 (앱 인터넷 오류)',
    description: '웹 브라우저는 되는데 스토어나 윈도우 기본 앱들만 인터넷 연결이 없다고 뜰 때 프록시를 초기화합니다.',
    technicalDetail: 'netsh winhttp reset proxy 명령을 실행하여 WinHTTP 프록시 설정을 Direct(직접 연결) 상태로 초기화합니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  clearWUCache: {
    title: '윈도우 업데이트 다운로드 멈춤 복구',
    description: '업데이트 다운로드가 0%나 특정 퍼센트에서 멈춰있을 때 업데이트 캐시를 지우고 다시 시작합니다.',
    technicalDetail: 'wuauserv 및 bits 서비스를 중지하고 SoftwareDistribution\\Download 폴더의 모든 파일을 삭제한 후 서비스를 재시작하여 업데이트를 처음부터 다시 받도록 유도합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetNetworkProfiles: {
    title: '저장된 모든 네트워크(Wi-Fi) 프로필 초기화',
    description: '와이파이 연결 시 "이 네트워크에 연결할 수 없습니다" 오류가 뜰 때 저장된 모든 네트워크 기록을 지웁니다.',
    technicalDetail: '레지스트리 HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\NetworkList\\Profiles 하위의 모든 키를 삭제하고 nlasvc를 재시작하여 네트워크 연결 기록을 백지화합니다.',
    riskLevel: 'MEDIUM',
    category: 'NETWORK'
  },
  killMsiExec: {
    title: '"다른 설치가 진행 중입니다" 오류 복구',
    description: '프로그램을 설치하려는데 다른 설치가 진행 중이라며 막힐 때 백그라운드 설치 프로세스를 강제 종료합니다.',
    technicalDetail: 'Stop-Process 명령을 사용하여 백그라운드에 좀비 상태로 남아있는 모든 msiexec.exe 프로세스를 강제로 종료하여 설치 잠금을 해제합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetDefenderSigs: {
    title: '윈도우 디펜더 엔진/시그니처 완전 초기화',
    description: '디펜더 업데이트가 실패하거나 바이러스 검사가 정상적으로 진행되지 않을 때 백신 엔진을 초기화합니다.',
    technicalDetail: 'MpCmdRun.exe -RemoveDefinitions -All 명령으로 기존 시그니처를 모두 지우고 -SignatureUpdate 명령으로 최신 버전을 강제로 다시 다운로드합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  restartVaultSvc: {
    title: '자격 증명 관리자(웹/앱 로그인) 먹통 복구',
    description: '웹 브라우저나 앱에서 자동 로그인이 풀리거나 비밀번호 저장이 안 될 때 자격 증명 서비스를 재시작합니다.',
    technicalDetail: 'VaultSvc(Credential Manager) 서비스를 강제로 재시작하여 암호화된 자격 증명 저장소에 대한 접근을 복구합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  restartAudioEndpoint: {
    title: '오디오 장치 인식 불가(엔드포인트) 복구',
    description: '이어폰이나 스피커를 꽂아도 인식하지 못하거나 소리 설정이 먹통일 때 오디오 엔드포인트를 재시작합니다.',
    technicalDetail: 'AudioEndpointBuilder 서비스를 강제로 재시작하여 오디오 하드웨어의 플러그 앤 플레이 인식을 새로고침합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearPrefetch: {
    title: 'Prefetch(프로그램 실행 캐시) 초기화',
    description: '프로그램 실행 속도가 오히려 느려지거나 알 수 없는 충돌이 발생할 때 실행 캐시를 비워 최적화합니다.',
    technicalDetail: 'C:\\Windows\\Prefetch 폴더 내의 모든 .pf 파일들을 삭제하여 프로그램 실행 시 로드되는 캐시 데이터를 초기화합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  deletePendingXml: {
    title: '윈도우 업데이트 "보류 중" 무한 로딩 복구',
    description: '업데이트가 "설치 대기 중" 또는 "보류 중" 상태에서 며칠째 넘어가지 않을 때 보류 파일을 강제 삭제합니다.',
    technicalDetail: 'WinSxS 폴더 내의 pending.xml 파일의 소유권을 가져오고 권한을 부여한 뒤 삭제하여 꼬여버린 업데이트 보류 작업을 취소합니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  clearStoreCache: {
    title: '마이크로소프트 스토어 로컬 캐시 완전 삭제',
    description: '스토어 초기화(WSReset)로도 앱 다운로드 오류가 해결되지 않을 때 로컬 캐시 폴더를 직접 비웁니다.',
    technicalDetail: 'localappdata\\Packages\\Microsoft.WindowsStore_8wekyb3d8bbwe\\LocalCache 폴더 내의 모든 파일을 강제 삭제하여 스토어 앱의 꼬인 상태를 해결합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  rebuildSearchIndex: {
    title: '윈도우 검색 인덱스(DB) 완전 재구축',
    description: '파일을 검색해도 나오지 않거나 검색 결과가 엉뚱할 때 검색 데이터베이스를 삭제하고 처음부터 다시 만듭니다.',
    technicalDetail: 'WSearch 서비스를 중지하고 ProgramData\\Microsoft\\Search\\Data\\Applications\\Windows 폴더의 인덱스 DB를 삭제한 후 서비스를 재시작하여 인덱싱을 처음부터 다시 시작합니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  fixOneDrive: {
    title: 'OneDrive 동기화 멈춤/오류 초기화',
    description: '원드라이브 동기화가 무한 로딩되거나 파일 업로드/다운로드가 안 될 때 원드라이브를 초기화합니다.',
    technicalDetail: 'onedrive.exe /reset 명령을 실행하여 OneDrive 동기화 캐시를 초기화하고 앱을 재시작합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearCrashDumps: {
    title: '블루스크린(BSOD) 덤프 파일 정리',
    description: '과거에 발생한 블루스크린이나 앱 크래시로 인해 생성된 대용량 덤프 파일들을 삭제하여 용량을 확보합니다.',
    technicalDetail: 'C:\\Windows\\Minidump, MEMORY.DMP 및 LocalAppData\\CrashDumps 폴더 내의 덤프 파일들을 강제로 삭제합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  clearDirectXCache: {
    title: 'DirectX 셰이더 캐시 삭제 (게임 버벅임)',
    description: '게임 중 간헐적인 끊김(스터터링)이 발생하거나 그래픽 깨짐 현상이 있을 때 셰이더 캐시를 비웁니다.',
    technicalDetail: 'D3DSCache, NVIDIA GLCache, AMD DxCache 폴더 내의 셰이더 캐시 파일들을 삭제하여 그래픽 드라이버가 캐시를 새로 생성하도록 유도합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  fixAppReadiness: {
    title: '로그인 후 검은 화면(마우스만 보임) 복구',
    description: '윈도우 로그인 후 바탕화면이 안 뜨고 검은 화면에 마우스 커서만 보일 때 App Readiness 서비스를 재시작합니다.',
    technicalDetail: 'AppReadiness 서비스를 강제로 재시작하여 로그인 후 사용자 환경 준비 과정에서 발생한 멈춤 현상을 해결합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearRecentDocs: {
    title: '최근에 사용한 파일/폴더 기록 완벽 삭제',
    description: '탐색기의 최근 항목이나 작업표시줄 점프 목록에 남은 파일 및 폴더 사용 기록을 완전히 삭제합니다.',
    technicalDetail: 'AppData\\Roaming\\Microsoft\\Windows\\Recent 폴더 및 하위의 AutomaticDestinations, CustomDestinations 폴더 내의 모든 바로가기 파일을 삭제합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  fixWLANAutoConfig: {
    title: 'Wi-Fi 목록 안 뜸 / 무선 랜 서비스 재시작',
    description: '와이파이 아이콘을 눌러도 주변 네트워크 목록이 아예 뜨지 않을 때 무선 랜 서비스를 재시작합니다.',
    technicalDetail: 'WlanSvc(WLAN AutoConfig) 서비스를 강제로 재시작하여 무선 네트워크 어댑터의 스캔 및 연결 기능을 복구합니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  clearCatroot2: {
    title: 'Cryptographic Services (Catroot2) 초기화',
    description: '윈도우 업데이트 실패나 프로그램 설치 시 서명 인증 오류가 발생할 때 암호화 서비스 캐시를 초기화합니다.',
    technicalDetail: 'cryptsvc를 중지하고 System32\\catroot2 폴더의 내용을 삭제한 후 서비스를 재시작하여 시스템 서명 데이터베이스를 초기화합니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  fixXboxLive: {
    title: 'Xbox Live 멀티플레이/로그인 오류 복구',
    description: 'Xbox 앱이나 마인크래프트, 포르자 등에서 멀티플레이 접속이 안 되거나 로그인이 풀릴 때 관련 서비스를 재시작합니다.',
    technicalDetail: 'XblAuthManager, XblGameSave, XboxNetApiSvc 등 Xbox Live 관련 핵심 서비스들을 강제로 재시작합니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  clearSystemRestore: {
    title: '시스템 복원 지점 전체 삭제 (용량 확보)',
    description: 'C드라이브 용량이 부족할 때 기존에 생성된 모든 시스템 복원 지점(섀도 복사본)을 삭제하여 수십 GB를 확보합니다.',
    technicalDetail: 'vssadmin delete shadows /all /quiet 명령을 실행하여 볼륨 섀도 복사본 서비스가 생성한 모든 복원 지점을 삭제합니다.',
    riskLevel: 'HIGH',
    category: 'CLEAN'
  },
  fixPrintQueue: {
    title: '인쇄 대기열(스풀러) 강제 삭제 및 초기화',
    description: '프린터 인쇄가 취소되지 않고 계속 대기 중 상태로 멈춰있을 때 대기열 파일을 강제로 지우고 스풀러를 재시작합니다.',
    technicalDetail: 'Spooler 서비스를 중지하고 System32\\spool\\PRINTERS 폴더 내의 대기열 파일(.shd, .spl)을 모두 삭제한 뒤 서비스를 재시작합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetTCPGlobal: {
    title: 'TCP/IP 글로벌 파라미터 초기화 (인터넷 끊김)',
    description: '인터넷 연결이 자주 끊기거나 속도가 비정상적으로 느릴 때 TCP/IP 글로벌 설정을 초기화합니다.',
    technicalDetail: 'netsh int tcp reset 명령을 실행하여 TCP/IP의 수신 창 자동 조정 등의 글로벌 파라미터를 기본값으로 되돌립니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  fixWWANAutoConfig: {
    title: 'LTE/5G 셀룰러 네트워크 연결 오류 복구',
    description: '노트북이나 태블릿에서 유심(USIM)을 통한 셀룰러 데이터 연결이 안 될 때 WWAN 서비스를 재시작합니다.',
    technicalDetail: 'WwanSvc(WWAN AutoConfig) 서비스를 강제로 재시작하여 모바일 광대역 장치의 연결 상태를 갱신합니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  clearWindowsOld: {
    title: 'Windows.old (이전 윈도우 설치 파일) 강제 삭제',
    description: '윈도우 업데이트 후 C드라이브 용량을 엄청나게 차지하는 이전 버전의 윈도우 백업 폴더를 강제로 지웁니다.',
    technicalDetail: 'cmd.exe /c "rd /s /q %SystemDrive%\\Windows.old" 명령을 통해 권한 문제로 지워지지 않는 Windows.old 폴더를 강제로 삭제합니다.',
    riskLevel: 'MEDIUM',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  resetWinsat: {
    title: 'Windows 성능 평가(WinSAT) 캐시 삭제',
    description: '시스템 성능 평가 점수가 꼬여서 게임이나 앱 실행 시 잘못된 사양으로 인식될 때 성능 캐시를 지웁니다.',
    technicalDetail: 'Windows\\Performance\\WinSAT\\DataStore 폴더 내의 모든 XML 평가 결과 파일을 삭제하여 다음 평가 시 새로 측정되도록 합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  fixPnP: {
    title: 'USB 장치 인식 실패(플러그 앤 플레이) 복구',
    description: '마우스, 키보드, USB 메모리 등을 꽂아도 아무런 반응이 없을 때 플러그 앤 플레이 서비스를 재시작합니다.',
    technicalDetail: 'PlugPlay 서비스를 재시작하여 하드웨어 변경 사항 검색 및 드라이버 로드 프로세스를 새로고침합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearBranchCache: {
    title: 'BranchCache 초기화 (네트워크 공유 캐시)',
    description: '회사나 학교 네트워크에서 공유 폴더의 파일이 최신으로 갱신되지 않거나 다운로드가 느릴 때 캐시를 비웁니다.',
    technicalDetail: 'Clear-BCCache 명령을 실행하여 로컬에 캐시된 네트워크 공유 파일 데이터를 모두 지웁니다.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  resetWinRM: {
    title: 'Windows 원격 관리(WinRM) 서비스 초기화',
    description: '다른 PC에서 원격으로 관리 명령을 내리거나 PowerShell 원격 접속이 안 될 때 WinRM 설정을 초기화합니다.',
    technicalDetail: 'winrm quickconfig -q 명령으로 WinRM 기본 설정을 구성하고 WinRM 서비스를 재시작하여 원격 관리 수신 대기 상태를 복구합니다.',
    riskLevel: 'MEDIUM',
    category: 'NETWORK'
  },
  clearSteamCache: {
    title: 'Steam 다운로드 캐시 강제 삭제',
    description: '스팀(Steam)에서 게임 다운로드가 멈추거나 업데이트 오류가 발생할 때 스팀 내부 캐시를 강제로 지웁니다.',
    technicalDetail: '레지스트리에서 Steam 설치 경로를 찾아 appcache 및 depotcache 폴더 내의 임시 파일들을 삭제합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  repairEdge: {
    title: 'Microsoft Edge 브라우저 강제 복구/초기화',
    description: '엣지 브라우저가 실행되지 않거나 켜자마자 바로 꺼질 때 윈도우 패키지 관리자를 통해 강제로 복구합니다.',
    technicalDetail: 'Get-AppXPackage와 Add-AppxPackage 명령을 조합하여 Microsoft.MicrosoftEdge 패키지를 재등록(Re-register)합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  disableHibernation: {
    title: '최대 절전 모드 끄기 (빠른 시작 켜기 오류 해결)',
    description: '컴퓨터 종료 후 다시 켤 때 부팅이 꼬이거나 장치 인식이 안 되는 "빠른 시작 켜기" 버그를 원천 차단합니다.',
    technicalDetail: 'powercfg /h off 명령을 실행하여 hiberfil.sys 파일을 삭제하고 최대 절전 모드 및 빠른 시작 켜기 기능을 비활성화합니다.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  fixMsiExecReg: {
    title: 'Windows Installer (msiexec) 재등록',
    description: '프로그램 설치/제거 시 "Windows Installer 서비스에 액세스할 수 없습니다" 오류가 발생할 때 레지스트리를 재등록합니다.',
    technicalDetail: 'msiexec /unreg 및 msiexec /regserver 명령을 실행하여 Windows Installer 서비스의 레지스트리 등록을 초기화합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearWUDataStore: {
    title: '윈도우 업데이트 기록(DataStore) 초기화',
    description: '업데이트 기록이 꼬여서 계속 실패한 업데이트가 뜨거나 무한 로딩될 때 DataStore를 비웁니다.',
    technicalDetail: 'wuauserv 서비스를 중지하고 SoftwareDistribution\\DataStore 폴더의 내용을 삭제하여 업데이트 히스토리 DB를 초기화합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR',
    winpeReady: true,
    safeModeReady: true
  },
  clearDefenderQuarantine: {
    title: '윈도우 디펜더 격리소(Quarantine) 강제 비우기',
    description: '디펜더가 오진한 파일을 복원할 수 없거나 격리소 목록이 지워지지 않을 때 강제로 비웁니다.',
    technicalDetail: 'ProgramData\\Microsoft\\Windows Defender\\Quarantine 폴더 내의 모든 파일을 강제로 삭제하여 격리된 위협 요소를 영구 제거합니다.',
    riskLevel: 'MEDIUM',
    category: 'CLEAN',
    safeModeReady: true
  },
  clearTelemetryLogs: {
    title: '원격 분석(Telemetry) 및 진단 로그 삭제',
    description: '마이크로소프트로 전송되는 진단 데이터(DiagTrack) 로그가 용량을 많이 차지할 때 삭제합니다.',
    technicalDetail: 'DiagTrack(Connected User Experiences and Telemetry) 서비스를 중지하고 ProgramData\\Microsoft\\Diagnosis\\ETLLogs 폴더의 로그를 삭제합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    safeModeReady: true
  },
  restartTaskScheduler: {
    title: '작업 스케줄러(Task Scheduler) 서비스 재시작',
    description: '예약된 작업이 실행되지 않거나 작업 스케줄러 앱이 응답하지 않을 때 서비스를 재시작합니다.',
    technicalDetail: 'Schedule 서비스를 강제로 재시작하여 예약된 백그라운드 작업들의 트리거를 새로고침합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearSetupLogs: {
    title: 'Windows 설치/업그레이드 로그(Panther) 삭제',
    description: '윈도우 메이저 업데이트나 설치 후 남은 불필요한 설치 로그 파일들을 삭제하여 용량을 확보합니다.',
    technicalDetail: 'Windows\\Panther 폴더 내의 setupact.log, setuperr.log 등 설치 및 업그레이드 관련 임시 로그 파일들을 삭제합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  clearWULogs: {
    title: 'Windows Update 텍스트 로그 삭제',
    description: 'C:\\Windows\\Logs\\WindowsUpdate 폴더에 쌓인 수많은 텍스트 로그 파일들을 지웁니다.',
    technicalDetail: 'Windows\\Logs\\WindowsUpdate 폴더 내의 .etl 및 .log 파일들을 삭제하여 디스크 공간을 확보합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  clearDWriteCache: {
    title: 'DirectWrite 폰트 캐시 삭제 (글꼴 깨짐)',
    description: '웹 브라우저나 앱에서 글꼴이 네모로 깨지거나 흐리게 보일 때 DirectWrite 캐시를 초기화합니다.',
    technicalDetail: 'LocalAppData\\Microsoft\\Windows\\DWrite 폴더 내의 폰트 캐시 파일들을 삭제하여 하드웨어 가속 폰트 렌더링을 초기화합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    safeModeReady: true
  },
  restartWscsvc: {
    title: 'Windows 보안 센터(wscsvc) 서비스 재시작',
    description: '윈도우 보안 앱이 안 열리거나 "보안 센터 서비스를 시작할 수 없습니다" 오류가 뜰 때 재시작합니다.',
    technicalDetail: 'wscsvc(Windows Security Center) 서비스를 강제로 재시작하여 백신 상태 모니터링 기능을 복구합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearDiagCache: {
    title: '문제 해결사(Diagnostics) 캐시 삭제',
    description: '윈도우 기본 문제 해결사가 작동하지 않거나 이전 진단 기록이 꼬였을 때 캐시를 비웁니다.',
    technicalDetail: 'LocalAppData\\Diagnostics 폴더 내의 문제 해결사 실행 기록 및 임시 캐시 파일들을 삭제합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    safeModeReady: true
  },
  resetTaskbarToolbars: {
    title: '작업표시줄 도구 모음(Toolbars) 초기화',
    description: '작업표시줄에 추가한 도구 모음이 꼬이거나 삭제되지 않을 때 레지스트리를 지우고 탐색기를 재시작합니다.',
    technicalDetail: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Streams\\Desktop 레지스트리 키를 삭제하고 explorer.exe를 재시작하여 도구 모음을 초기화합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearWMPCache: {
    title: 'Windows Media Player 캐시 삭제',
    description: '미디어 플레이어에서 앨범 아트가 잘못 나오거나 라이브러리 업데이트가 안 될 때 캐시를 비웁니다.',
    technicalDetail: 'LocalAppData\\Microsoft\\Media Player 폴더 내의 모든 데이터베이스 및 캐시 파일을 삭제하여 라이브러리를 재구축하도록 유도합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    safeModeReady: true
  },
  resetSearchApp: {
    title: 'Windows Search 앱(UWP) 강제 초기화',
    description: '검색창(Win+S)을 켰을 때 화면이 까맣게 나오거나 바로 꺼질 때 검색 앱 자체를 초기화합니다.',
    technicalDetail: 'SearchHost/SearchUI 프로세스를 종료한 뒤 Windows Search UWP 패키지 캐시를 비우고 Add-AppxPackage 재등록 및 WSearch 서비스를 재시작합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearDeliveryOptCache: {
    title: '전송 최적화(Delivery Optimization) 캐시 삭제',
    description: '다른 PC와 업데이트 파일을 공유하는 전송 최적화 캐시가 용량을 너무 많이 차지할 때 삭제합니다.',
    technicalDetail: 'Windows\\SoftwareDistribution\\DeliveryOptimization 폴더 내의 피어 투 피어 캐시 파일들을 강제로 삭제합니다.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  enableGameMode: {
    title: 'Windows 게임 모드(Game Mode) 강제 켜기',
    description: '설정 앱 오류로 게임 모드가 켜지지 않을 때 레지스트리를 통해 강제로 활성화합니다.',
    technicalDetail: 'HKCU\\Software\\Microsoft\\GameBar의 AutoGameModeEnabled 값을 1로 설정하여 백그라운드 프로세스 제한 및 게임 성능 최적화를 강제 적용합니다.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  resetPhotosApp: {
    title: 'Windows 사진(Photos) 앱 초기화',
    description: '기본 사진 앱으로 이미지를 열 때 너무 오래 걸리거나 앱이 튕길 때 초기화합니다.',
    technicalDetail: '사진 앱 프로세스를 종료한 뒤 Microsoft.Windows.Photos 패키지의 캐시 초기화 및 Add-AppxPackage -Register 매니페스트 재등록을 수행합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetSnippingTool: {
    title: '캡처 도구(Snipping Tool) 초기화',
    description: 'Win+Shift+S 단축키가 먹히지 않거나 캡처 후 알림이 뜨지 않을 때 캡처 도구를 초기화합니다.',
    technicalDetail: '캡처 도구 프로세스를 종료한 뒤 Microsoft.ScreenSketch 패키지의 캐시 초기화 및 Add-AppxPackage -Register 재등록을 수행합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetCalculator: {
    title: 'Windows 계산기(Calculator) 앱 초기화',
    description: '계산기 앱이 켜지지 않거나 버튼을 눌러도 반응이 없을 때 초기화합니다.',
    technicalDetail: '계산기 프로세스를 종료한 뒤 Microsoft.WindowsCalculator 패키지의 캐시 초기화 및 Add-AppxPackage -Register 재등록을 수행합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetStickyNotes: {
    title: '스티커 메모(Sticky Notes) 앱 초기화',
    description: '스티커 메모 앱이 동기화 중 멈추거나 실행되지 않을 때 앱을 초기화합니다. (주의: 동기화 안 된 메모 삭제됨)',
    technicalDetail: '스티커 메모 프로세스를 종료한 뒤 Microsoft.MicrosoftStickyNotes 패키지의 캐시 초기화 및 Add-AppxPackage -Register 재등록을 수행합니다.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  resetTerminal: {
    title: 'Windows Terminal 설정 초기화',
    description: '터미널 설정(settings.json)을 잘못 건드려서 켜지지 않을 때 설정 파일을 삭제하여 기본값으로 되돌립니다.',
    technicalDetail: 'LocalAppData\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalState\\settings.json 파일을 삭제하여 다음 실행 시 기본 설정이 생성되도록 합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  enableUltimatePerformance: {
    title: '최고의 성능 전원 옵션 활성화',
    description: '숨겨진 \'최고의 성능\' 전원 요금제를 활성화하여 PC 성능을 극대화합니다.',
    technicalDetail: 'powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61 명령을 실행하여 고성능 PC용 전원 옵션을 추가합니다.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  disableUsbSelectiveSuspend: {
    title: 'USB 선택적 절전 모드 끄기',
    description: '마우스, 키보드, 외장하드 등 USB 장치의 연결이 간헐적으로 끊기는 현상을 해결합니다.',
    technicalDetail: '현재 전원 관리 옵션에서 USB 설정의 \'선택적 절전 모드\'를 비활성화(0)로 변경합니다.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  disablePcieLspm: {
    title: 'PCIe 링크 상태 전원 관리 끄기',
    description: 'NVMe SSD나 그래픽 카드의 미세한 끊김(스터터링) 및 절전 복구 오류를 해결합니다.',
    technicalDetail: '현재 전원 관리 옵션의 PCI Express \'링크 상태 전원 관리\'를 해제(0)하여 장치에 상시 전원을 공급합니다.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  generateBatteryReport: {
    title: '배터리 수명/상태 보고서 생성',
    description: '노트북 배터리의 실제 설계 용량, 현재 최대 충전 용량 및 사이클 수를 확인합니다.',
    technicalDetail: 'powercfg /batteryreport 명령을 실행하여 C 드라이브에 HTML 보고서를 생성하고 즉시 엽니다.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  clearPagefileOnShutdown: {
    title: '종료 시 가상 메모리(Pagefile) 초기화',
    description: '시스템 종료 시 가상 메모리 파일을 안전하게 삭제하여 보안을 강화하고 메모리 꼬임을 방지합니다. (종료 시간이 길어질 수 있음)',
    technicalDetail: '레지스트리 HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management의 ClearPageFileAtShutdown 값을 1로 설정합니다.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  rebuildPerfCounters: {
    title: '성능 카운터 재구축 (작업 관리자 오류)',
    description: '작업 관리자나 성능 모니터에서 CPU, 램, 디스크 사용량이 표시되지 않거나 깨질 때 복구합니다.',
    technicalDetail: 'lodctr /R 명령을 실행하여 손상된 시스템 성능 카운터 레지스트리 문자열과 정보를 기본값으로 재구축합니다.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  disableVbs: {
    title: 'VBS 및 코어 격리 비활성화 (게임 프레임 향상)',
    description: '가상화 기반 보안(VBS)을 꺼서 고사양 게임에서 발생하는 프레임 저하 및 스터터링을 완화합니다.',
    technicalDetail: '레지스트리에서 EnableVirtualizationBasedSecurity 값을 0으로 설정하여 VBS를 비활성화합니다. (보안이 일부 저하될 수 있음)',
    riskLevel: 'MEDIUM',
    category: 'SYSTEM'
  },
  disableWebSearch: {
    title: '시작 메뉴 웹 검색(Bing) 차단',
    description: '시작 메뉴에서 검색할 때 인터넷(Bing) 검색 결과가 섞여 나와 느려지는 현상을 차단하고 로컬 검색만 빠르게 수행합니다.',
    technicalDetail: '레지스트리 정책에서 DisableSearchBoxSuggestions 값을 1로 설정하여 웹 검색 통합을 비활성화합니다.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  resetSecPol: {
    title: '로컬 보안 정책(secpol) 초기화',
    description: '권한 문제로 프로그램 실행이 막히거나 관리자 권한 관련 알 수 없는 오류가 발생할 때 보안 정책을 기본값으로 되돌립니다.',
    technicalDetail: 'secedit /configure /cfg %windir%\\inf\\defltbase.inf /db defltbase.sdb /verbose 명령으로 기본 보안 템플릿을 덮어씁니다.',
    riskLevel: 'MEDIUM',
    category: 'SYSTEM'
  },
  disableBackgroundApps: {
    title: '백그라운드 앱 실행 전체 차단',
    description: '사용하지 않는 UWP(스토어) 앱들이 백그라운드에서 실행되어 CPU와 램을 소모하는 것을 전면 차단합니다.',
    technicalDetail: '레지스트리 정책에서 LetAppsRunInBackground 값을 2(강제 거부)로 설정하여 백그라운드 앱 실행을 막습니다.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  disableTelemetry: {
    title: '윈도우 원격 분석(데이터 수집) 차단',
    description: 'Microsoft로 전송되는 윈도우 사용 기록 및 진단 데이터를 차단하여 개인정보를 보호하고 백그라운드 리소스를 절약합니다.',
    technicalDetail: '레지스트리 AllowTelemetry 값을 0으로 설정하고 DiagTrack 및 dmwappushservice 서비스를 강제 종료 및 사용 안 함 처리합니다.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  enableVerboseStatus: {
    title: '부팅/종료 상세 상태 메시지 표시',
    description: '컴퓨터가 켜지고 꺼질 때 "환영합니다" 대신 현재 백그라운드에서 진행 중인 구체적인 서비스 및 시스템 작업 상태를 화면에 표시합니다.',
    technicalDetail: '레지스트리의 Policies\\System 경로에 verbosestatus 값을 1로 설정하여 시스템 시작/종료 프로세스의 가시성을 높입니다.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  disableUac: {
    title: '사용자 계정 컨트롤(UAC) 완전 끄기',
    description: '프로그램 실행 시마다 나타나는 "이 앱이 디바이스를 변경할 수 있도록 허용하시겠어요?" 알림창을 완전히 비활성화합니다. (보안 저하 주의)',
    technicalDetail: 'EnableLUA 및 ConsentPromptBehaviorAdmin 레지스트리 값을 0으로 변경합니다. UWP(스토어) 앱 실행에 제한이 발생할 수 있습니다.',
    riskLevel: 'HIGH',
    category: 'SYSTEM'
  },
  takeOwnership: {
    title: '우클릭 "소유권 가져오기" 확장 메뉴 추가',
    description: '파일이나 폴더 권한 문제로 삭제/수정이 불가능할 때 마우스 우클릭으로 즉시 관리자 소유권을 가져오는 메뉴를 추가합니다.',
    technicalDetail: 'HKCR 레지스트리에 takeown 및 icacls 명령어를 결합한 컨텍스트 메뉴 항목을 등록하여 파일/디렉토리 소유권을 강제 탈취합니다.',
    riskLevel: 'MEDIUM',
    category: 'SYSTEM'
  },
  removeTakeOwnership: {
    title: '우클릭 "소유권 가져오기" 확장 메뉴 제거',
    description: '이전에 추가했던 권한 탈취용 우클릭 메뉴 항목을 윈도우 기본 상태로 깔끔하게 제거합니다.',
    technicalDetail: 'HKCR\\*\\shell\\runas 및 HKCR\\Directory\\shell\\runas 경로에 추가되었던 레지스트리 키를 삭제합니다.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  disableFastStartup: {
    title: '빠른 시작(Hiberboot) 비활성화',
    description: '빠른 시작 모드(HiberbootEnabled=1)로 인한 드라이버 초기화 충돌 및 이중 부팅·절전 오류를 차단합니다.',
    technicalDetail: 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power\\HiberbootEnabled 값을 0으로 설정하여 종료 시 커널 세션을 완전히 초기화합니다.',
    riskLevel: 'LOW',
    category: 'POWER',
    safeModeReady: true
  },
  fixWinRE: {
    title: 'Windows 복구 환경(WinRE) 재활성화',
    description: '비활성화된 Windows 복구 환경(WinRE) 에이전트를 다시 활성화하여 부팅 오류 복구·안전모드 진입 기능을 복구합니다.',
    technicalDetail: 'reagentc /enable 및 reagentc /info 명령을 실행하여 복구 파티션 기반 WinRE 복구 에이전트를 활성화하고 등록 상태를 확인합니다.',
    riskLevel: 'LOW',
    category: 'REPAIR',
    safeModeReady: true
  }
};

export const HELP_DATA_EN: Record<string, HelpItem> = {
  createRestorePoint: {
    title: 'Create System Restore Point',
    description: 'Saves a snapshot of current system settings and registry state.',
    technicalDetail: 'Uses PowerShell Checkpoint-Computer cmdlet. Automatically enables System Restore service (vss) if disabled. This is the most reliable way to revert changes if a task fails.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  netReset: {
    title: 'Network Stack Reset',
    description: 'Resets Windows network protocol settings to factory defaults.',
    technicalDetail: 'Executes netsh winsock reset and netsh int ip reset. Repairs corrupted TCP/IP stack catalogs and flushes DNS/ARP tables. Requires reboot and may reset static IP configurations.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  masterRepair: {
    title: 'Master System Repair',
    description: 'Checks system file integrity and repairs corrupted files online.',
    technicalDetail: 'Runs DISM /RestoreHealth followed by SFC /Scannow. DISM repairs the component store using Windows Update servers, while SFC verifies files using local cache. Recommended for system instability.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  ultimatePower: {
    title: 'Ultimate Performance Mode',
    description: 'Activates the hidden "Ultimate Performance" power plan in Windows.',
    technicalDetail: 'Adds a power plan with a specific GUID via powercfg. Fixes CPU min/max state to 100% and disables hardware power saving to minimize latency. May increase battery drain on laptops.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  sysRequirements: {
    title: 'System Diagnostics & Hardware Specs',
    description: 'Hardware summary of CPU/RAM topology, drive SMART health status, and WinPE/Host execution mode.',
    technicalDetail: 'Queries CPU physical/logical core counts, installed memory capacity, and drive SMART metrics using Win32 API and direct IOCTL queries without third-party drivers.',
    riskLevel: 'LOW',
    category: 'GENERAL'
  },
  wifiExport: {
    title: 'Wi-Fi Profile Backup',
    description: 'Extracts all saved wireless network info into XML files.',
    technicalDetail: 'Uses netsh wlan export profile to save files in the WiFi_Backups folder on the Desktop. Uses key=clear, so passwords are in plain text; handle backup files securely.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  driverUpdate: {
    title: 'Block Driver Updates',
    description: 'Prevents hardware drivers from being automatically updated via Windows Update.',
    technicalDetail: 'Sets ExcludeWUDriversInQualityUpdate to 1 in HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate. Recommended for gaming or legacy hardware where specific driver versions are required.',
    riskLevel: 'LOW',
    category: 'UPDATES'
  },
  pauseUpdate: {
    title: 'Pause Windows Updates',
    description: 'Stops Windows from checking for and installing updates for a long period.',
    technicalDetail: 'Modifies FlightSettings and WindowsUpdate\\AU registry settings to delay updates until 2099 (Pro+) or 2042 (Home). Manual security checks are recommended for system safety.',
    riskLevel: 'LOW',
    category: 'UPDATES'
  },
  deliveryOptimization: {
    title: 'Disable Delivery Optimization',
    description: 'Turns off update file sharing with other PCs to save network bandwidth.',
    technicalDetail: 'Sets DODownloadMode to 0 to block P2P update sharing. Helps reduce background network usage and improve internet ping stability.',
    riskLevel: 'LOW',
    category: 'UPDATES'
  },
  updateReset: {
    title: 'Reset Windows Update Components',
    description: 'Initializes update services and temporary folders to fix update errors.',
    technicalDetail: 'Stops wuauserv, bits, and cryptsvc services, then resets SoftwareDistribution and catroot2 folders. Effective for fixing update loops or installation errors (0x800...).',
    riskLevel: 'MEDIUM',
    category: 'UPDATES'
  },
  darkMode: {
    title: 'Apply Dark Mode',
    description: 'Changes Windows system and app themes to dark colors.',
    technicalDetail: 'Sets AppsUseLightTheme and SystemUsesLightTheme to 0 in HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize. Reduces eye strain and saves power on OLED displays.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  classicMenu: {
    title: 'Classic Context Menu',
    description: 'Shows the full Windows 10 style menu instead of the simplified Windows 11 menu.',
    technicalDetail: 'Creates CLSID {86ca1aa0-34aa-4e8b-a509-50c905bae2a2} registry key to bypass the new context menu handler. Requires explorer.exe restart.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  tcpPing: {
    title: 'TCP Ping Optimization (Nagle)',
    description: 'Minimizes network response latency in online games.',
    technicalDetail: 'Sets TcpAckFrequency and TCPNoDelay to 1 in network interface registry to disable Nagle\'s algorithm. Sends small packets immediately, improving ping at the cost of slight bandwidth efficiency.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  winPurify: {
    title: 'WinPurify Pro 30',
    description: 'Runs 30 core purification modules to reclaim dozens of GBs of space in Windows 11.',
    technicalDetail: 'Deeply cleans temporary files, system logs, previous Windows installations (Windows.old), and delivery optimization caches. Performs a much deeper cleaning than standard Disk Cleanup (cleanmgr).',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  uwpPurge: {
    title: 'UWP App Data Purge',
    description: 'Clears internal caches and user data of unused apps to reclaim storage space.',
    technicalDetail: 'Retrieves installed app lists via Get-AppxPackage and resets LocalState, Settings, and Temp folders for each package. Use caution as this resets app settings.',
    riskLevel: 'MEDIUM',
    category: 'CLEAN'
  },
  appRepair: {
    title: 'Default App Structure Repair',
    description: 'Repairs the structure of non-functional default apps and re-registers packages.',
    technicalDetail: 'Uses Add-AppxPackage -Register to re-register manifest files for Windows default app packages. Effective when apps like Calculator or Photos fail to launch.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  sfc: {
    title: 'System File Checker (SFC)',
    description: 'Scans and repairs corrupted Windows system files.',
    technicalDetail: 'Runs sfc /scannow to check system file integrity and replace corrupted files with cached copies. Primary tool for system instability or BSOD issues.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  dism: {
    title: 'Deployment Image Servicing and Management (DISM)',
    description: 'Repairs Windows image corruption to fix issues SFC cannot handle.',
    technicalDetail: 'Uses Dism /Online /Cleanup-Image /RestoreHealth to repair the system image using files from Windows Update servers. Best used before or after SFC.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  gpedit: {
    title: 'Install Local Group Policy Editor',
    description: 'Enables gpedit.msc on editions like Home where it is not available by default.',
    technicalDetail: 'Uses DISM to add GroupPolicy-ClientExtensions-Package and other related packages to the package manager. Essential for advanced system control.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  advancedSharing: {
    title: 'Enable Advanced Sharing',
    description: 'Enables detailed sharing settings instead of the simplified Windows sharing wizard.',
    technicalDetail: 'Sets SharingWizardOn to 0 to enable the classic sharing interface. Better for controlling permissions and detailed options.',
    riskLevel: 'LOW',
    category: 'SHARING'
  },
  pathProtection: {
    title: 'Path Disclosure Protection',
    description: 'Enhances security by preventing the exposure of actual physical paths during network sharing.',
    technicalDetail: 'Sets NoPathDisclosure to 1 to block the exposure of the server\'s actual directory structure.',
    riskLevel: 'LOW',
    category: 'SHARING'
  },
  passwordSharing: {
    title: 'Password Protected Sharing',
    description: 'Configures whether to require a user account and password for network share access.',
    technicalDetail: 'Modifies everyoneincludesanonymous and limitblankpassworduse registries to control anonymous access. Recommended to keep ON for security.',
    riskLevel: 'MEDIUM',
    category: 'SHARING'
  },
  repairServices: {
    title: 'Batch Repair Sharing Services',
    description: 'Automatically restores and starts core services required for network sharing.',
    technicalDetail: 'Changes the startup type of 5 core services (LanmanServer, LanmanWorkstation, etc.) to Automatic and starts them immediately.',
    riskLevel: 'LOW',
    category: 'SHARING'
  },
  accountPreset: {
    title: 'Create Sharing Preset Account',
    description: 'Safely creates a Guest_Share account dedicated to network sharing.',
    technicalDetail: 'Uses ADSI (Active Directory Service Interfaces) to create the Guest_Share account and add it to the Users group. Password is set to 1234.',
    riskLevel: 'MEDIUM',
    category: 'ACCOUNTS'
  },
  logonFix: {
    title: 'Fix Logon Delay & Errors',
    description: 'Resolves infinite loading or credential errors when accessing network shares.',
    technicalDetail: 'Optimizes LSA (Local Security Authority) registries to reduce authentication delays and clears the Credential Manager cache.',
    riskLevel: 'LOW',
    category: 'ACCOUNTS'
  },
  msaClean: {
    title: 'Remove MS Account Traces',
    description: 'Removes login information and cache of Microsoft accounts remaining on the system.',
    technicalDetail: 'Cleans the IdentityCRL registry key to delete MS account connection info. Useful when fully switching to a local account.',
    riskLevel: 'MEDIUM',
    category: 'ACCOUNTS'
  },
  adminAccount: {
    title: 'Enable Administrator Account',
    description: 'Enables or disables the hidden built-in Administrator account in Windows.',
    technicalDetail: 'Uses the net user administrator /active command to change the account status. Useful for system recovery but should be kept OFF for security.',
    riskLevel: 'HIGH',
    category: 'ACCOUNTS'
  },
  energyRec: {
    title: 'Energy Recommendations',
    description: 'Opens Windows 11 settings for reducing carbon footprint and optimizing energy efficiency.',
    technicalDetail: 'Calls ms-settings:energyrecommendations URI to open the Settings app. Allows efficient management of screen timeout and sleep mode.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  godMode: {
    title: 'GodMode (Master Control Panel)',
    description: 'Creates a special folder on the desktop that lists all Windows settings in one place.',
    technicalDetail: 'Creates a folder with a specific CLSID ({ED7BA470-8E54-465E-825C-99712043E01C}) on the desktop. Provides instant access to over 200 Control Panel items.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  smartAppControl: {
    title: 'Smart App Control',
    description: 'Enhances security by blocking untrusted or unsigned applications.',
    technicalDetail: 'Modifies the VerifiedAndReputablePolicyState registry value. 0 is Off, 1 is On, 2 is Evaluation. Note that turning it Off may prevent turning it back On without a system reset.',
    riskLevel: 'MEDIUM',
    category: 'THEMES'
  },
  notificationsGlobal: {
    title: 'Global Toast Notifications',
    description: 'Enables or disables all banner/toast popups across apps and Windows system.',
    technicalDetail: 'Controls ToastEnabled and NoToastApplicationNotification registry values under PushNotifications. Disabling helps prevent interruptions during fullscreen tasks.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  hiddenNotificationTray: {
    title: 'Always Show Hidden Tray Icons',
    description: 'Removes the tray overflow caret (^) menu and keeps all system tray notification icons always visible.',
    technicalDetail: 'Controls EnableAutoTray value under HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer (0 for show all, 1 for overflow). Takes effect immediately after explorer restart.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  lockScreenNotifications: {
    title: 'Show Notifications on Lock Screen',
    description: 'Controls whether notifications and details are displayed on the lock screen.',
    technicalDetail: 'Sets NOC_GLOBAL_SETTING_ALLOW_TOASTS_ABOVE_LOCK in Notifications\\Settings. Disabling prevents privacy leaks in public or office environments.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  notificationSound: {
    title: 'Notification Chime / Sound',
    description: 'Plays sound effects when receiving new system or app notifications.',
    technicalDetail: 'Configures NOC_GLOBAL_SETTING_ALLOW_CRITICAL_TOASTS_SOUND in Notifications\\Settings to 0 or 1.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  windowsTipNotifications: {
    title: 'Windows Tips & Suggested Notifications',
    description: 'Control welcome tips, configuration suggestions, and promotional popups. (Right: Allow, Left: Block)',
    technicalDetail: 'Sets SubscribedContent-338389Enabled and SoftLandingEnabled in ContentDeliveryManager to 1 (Allow) or 0 (Block).',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  actionCenter: {
    title: 'Action Center & Notification Side Panel',
    description: 'Control the Windows Action Center icon and side panel display. (Right: Allow, Left: Block)',
    technicalDetail: 'Sets DisableNotificationCenter in HKCU\\Software\\Policies\\Microsoft\\Windows\\Explorer to 0 (Allow/Show) or 1 (Block/Hide).',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  focusAssist: {
    title: 'Do Not Disturb (Focus Assist)',
    description: 'Suppresses distracting notification popups during gaming or focused work.',
    technicalDetail: 'Controls NOC_GLOBAL_SETTING_ALLOW_NOTIFICATION_IN_FOCUS_ASSIST and FocusAssistState.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  guestAccount: {
    title: 'Enable Guest Account',
    description: 'Enables or disables the built-in Guest account in Windows.',
    technicalDetail: 'Uses the net user guest /active command to change the account status. Allows login without a password; recommended for temporary sharing only.',
    riskLevel: 'MEDIUM',
    category: 'ACCOUNTS'
  },
  pingIpScan: {
    title: 'Real-time Ping & Port 445 Scan',
    description: 'Instantly checks the communication status and SMB (445) port availability of the target PC.',
    technicalDetail: 'Uses Test-NetConnection and Test-Connection PowerShell commands to resolve the target IP and diagnose if port 445, essential for file sharing, is reachable.',
    riskLevel: 'LOW',
    category: 'SHARING'
  },
  disableFirstLogonAnimation: {
    title: 'Disable First Sign-in Animation',
    description: 'Skips the long "Hi" and other introductory messages when logging in for the first time with a new account.',
    technicalDetail: 'Modifies EnableFirstLogonAnimation and DisableFirstLogonAnimation registry values to skip the OOBE (Out-of-Box Experience) animation phase.',
    riskLevel: 'LOW',
    category: 'ACCOUNTS'
  },
  captureWim: {
    title: 'Create WIM Image (Capture)',
    description: 'Captures all data from the current drive into a WIM image file for backup.',
    technicalDetail: 'Uses the DISM /Capture-Image command. Automatically applies an optimized Wimscript.ini to exclude virtual memory files, recycle bins, and system restore points. It also prevents redundant compression of already compressed files (ZIP, MP4, etc.), reducing image size and processing time.',
    riskLevel: 'LOW',
    category: 'DISK'
  },
  applyWim: {
    title: 'Restore WIM Image (Apply)',
    description: 'Extracts a backed-up WIM image file to a target drive to restore the system.',
    technicalDetail: 'Uses the DISM /Apply-Image command. While existing data on the target drive may remain, it is generally recommended to format before restoration. After restoring a bootable image, you may need to reconfigure boot files using BCDBoot.',
    riskLevel: 'HIGH',
    category: 'DISK'
  },
  formatPartition: {
    title: 'Format Partition (Quick Format)',
    description: 'Initializes the file system of the selected partition, deleting all data.',
    technicalDetail: 'Uses the format command with the /q (quick format) option to initialize to the NTFS file system. Running this before WIM image restoration prevents conflicts with existing files and ensures a clean state. Use caution when formatting system drives.',
    riskLevel: 'HIGH',
    category: 'DISK'
  },
  defenderScan: {
    title: 'Windows Defender Quick Scan',
    description: 'Runs an immediate malware quick scan using the active Windows Defender engine.',
    technicalDetail: 'Verifies and starts WinDefend if needed, then runs Start-MpScan -ScanType QuickScan to check critical memory and system paths.',
    riskLevel: 'LOW',
    category: 'REPAIR',
    winpeReady: true
  },
  fastStartup: {
    title: 'Disable Fast Startup',
    description: 'Performs a full shutdown to reduce boot errors.',
    technicalDetail: 'Sets HiberbootEnabled registry value to 0 to disable hibernation-based fast startup. Improves system stability with negligible boot time difference on SSDs.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  storeUpdateBlock: {
    title: 'Block Store App Auto-Updates',
    description: 'Prevents Microsoft Store apps from updating automatically in the background.',
    technicalDetail: 'Sets AutoDownload registry value to 2 to prevent unexpected network bandwidth and resource usage during gaming.',
    riskLevel: 'LOW',
    category: 'UPDATES'
  },
  visualEffects: {
    title: 'Disable Unnecessary Visual Effects',
    description: 'Turns off window animations and shadows to increase perceived system speed.',
    technicalDetail: 'Optimizes visual effects in SystemPropertiesPerformance to maximize UI responsiveness on low-end PCs or VMs.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  clearEventLogs: {
    title: 'Clear All Event Viewer Logs',
    description: 'Empties hundreds of accumulated diagnostic and error logs at once.',
    technicalDetail: 'Uses wevtutil to clear all event logs. Useful for freeing up disk space and resetting log analysis.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  disableSmb1: {
    title: 'Disable SMBv1 Protocol',
    description: 'Blocks the legacy file sharing protocol vulnerable to ransomware (e.g., WannaCry).',
    technicalDetail: 'Completely removes SMB1Protocol via Disable-WindowsOptionalFeature to significantly enhance network security. Caution needed for legacy NAS connections.',
    riskLevel: 'MEDIUM',
    category: 'SHARING'
  },
  skipLockScreen: {
    title: 'Skip Lock Screen',
    description: 'Bypasses the unnecessary landscape photo (lock screen) and goes directly to the password prompt.',
    technicalDetail: 'Sets NoLockScreen registry value to 1 to reduce login steps and help enter the desktop faster.',
    riskLevel: 'LOW',
    category: 'ACCOUNTS'
  },
  disableIndexer: {
    title: 'Disable Windows Search Indexer',
    description: 'Stops the search indexing service that continuously reads the disk in the background.',
    technicalDetail: 'Disables the WSearch service to fix 100% HDD usage issues and extend disk life. File search speed may decrease.',
    riskLevel: 'MEDIUM',
    category: 'DISK'
  },
  fixPrintSpooler: {
    title: 'Reset Print Spooler',
    description: 'Fixes stuck print jobs by clearing the spooler queue and restarting the service.',
    technicalDetail: 'Stops the Spooler service, forcefully deletes all temporary files in %windir%\\System32\\spool\\PRINTERS, and restarts the service.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixWindowsUpdate: {
    title: 'Fix Windows Update Stuck',
    description: 'Resets SoftwareDistribution folder to fix stuck or failing Windows Updates.',
    technicalDetail: 'Stops wuauserv, cryptSvc, bits, and msiserver services, renames SoftwareDistribution and catroot2 folders to clear the cache, and restarts the services.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixIconCache: {
    title: 'Rebuild Icon Cache',
    description: 'Fixes blank or corrupted icons by deleting and rebuilding the Windows icon cache. (Restarts Explorer)',
    technicalDetail: 'Runs ie4uinit.exe, kills explorer.exe, deletes IconCache.db and all iconcache files in the localappdata Explorer folder, and restarts explorer.exe.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  fixNetworkIcon: {
    title: 'Fix Network "No Internet" Globe Icon',
    description: 'Restarts NLA services to fix the false "No Internet" globe icon when internet is actually working.',
    technicalDetail: 'Forcefully restarts the Network Location Awareness (NlaSvc) and Network List Service (netprofm) to refresh the network connection status display.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetStore: {
    title: 'Reset Microsoft Store',
    description: 'Fixes Microsoft Store not opening or stuck downloads by resetting its cache.',
    technicalDetail: 'Runs wsreset.exe to clear the Microsoft Store cache and restart the app.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  flushDNS: {
    title: 'Flush DNS Cache',
    description: 'Fixes website loading issues by flushing the DNS cache and renewing IP.',
    technicalDetail: 'Executes ipconfig /flushdns, /registerdns, /release, and /renew to clear the local DNS cache and request a new IP from DHCP.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  restartAudio: {
    title: 'Restart Audio Services',
    description: 'Fixes sudden no sound or audio device recognition issues by restarting audio services.',
    technicalDetail: 'Forcefully restarts Windows Audio (Audiosrv) and Windows Audio Endpoint Builder services to restore connection between audio drivers and the system.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixStartMenu: {
    title: 'Fix Start Menu & Taskbar Freeze',
    description: 'Fixes frozen Start menu or taskbar by forcefully restarting related processes.',
    technicalDetail: 'Force kills explorer.exe, StartMenuExperienceHost, and SearchHost processes, then restarts explorer.exe to refresh the UI.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearTemp: {
    title: 'Clear System Temp Files',
    description: 'Frees up space and prevents app crashes by clearing Temp and Prefetch folders.',
    technicalDetail: 'Force deletes all files and subfolders in User Temp (%TEMP%), System Temp (%WINDIR%\\Temp), and Prefetch (%WINDIR%\\Prefetch) directories.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  restartBluetooth: {
    title: 'Restart Bluetooth Service',
    description: 'Fixes Bluetooth devices not connecting or dropping by restarting the service.',
    technicalDetail: 'Forcefully restarts the Bluetooth Support Service (bthserv) to resolve temporary errors in the Bluetooth stack.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetNetwork: {
    title: 'Reset TCP/IP & Winsock',
    description: 'Fixes deep network connection issues or VPN conflicts by resetting the network stack. (Reboot recommended)',
    technicalDetail: 'Executes netsh winsock reset and netsh int ip reset to restore the Winsock catalog and TCP/IP registry settings to defaults.',
    riskLevel: 'MEDIUM',
    category: 'NETWORK'
  },
  clearThumbnails: {
    title: 'Clear Thumbnail Cache',
    description: 'Fixes image/video thumbnails not showing or showing incorrectly by clearing the cache.',
    technicalDetail: 'Kills explorer.exe, deletes thumbcache_*.db files in %localappdata%\\Microsoft\\Windows\\Explorer, and restarts explorer.exe.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    safeModeReady: true
  },
  fixTimeSync: {
    title: 'Fix Time Sync Error',
    description: 'Fixes incorrect Windows time or sync failures by re-registering the time service and forcing sync.',
    technicalDetail: 'Stops w32time service, unregisters and registers it using w32tm, starts the service, and forces immediate sync with w32tm /resync.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetClipboard: {
    title: 'Reset Clipboard',
    description: 'Fixes copy-paste not working by restarting the clipboard service and clearing memory.',
    technicalDetail: 'Restarts the Clipboard User Service (cbdhsvc) and clears current clipboard memory data using echo off | clip.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixIME: {
    title: 'Fix Keyboard IME / Language Switch',
    description: 'Fixes issues where you cannot type or switch languages by restarting ctfmon.exe.',
    technicalDetail: 'Force kills the ctfmon.exe (CTF Loader) process and restarts it to restore text input and language switching functionality.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixSearch: {
    title: 'Fix Windows Search Not Working',
    description: 'Fixes unresponsive taskbar search by restarting SearchHost and WSearch services.',
    technicalDetail: 'Kills SearchHost.exe and SearchUI.exe processes, and restarts the WSearch (Windows Search) service to refresh the search index.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixDefender: {
    title: 'Reset Windows Security App',
    description: 'Fixes blank or crashing Windows Security app by resetting its Appx package.',
    technicalDetail: 'Clears LocalCache/TempState for Microsoft.SecHealthUI, re-registers its AppxManifest.xml via Add-AppxPackage, and verifies WinDefend service.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixDisplayCache: {
    title: 'Clear Display Cache (Multi-Monitor Fix)',
    description: 'Clears graphics registry cache to fix multi-monitor detection and resolution issues. (Reboot recommended)',
    technicalDetail: 'Deletes the Configuration, Connectivity, and ScaleFactors keys under HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers to reset monitor connection history.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  fixInstaller: {
    title: 'Fix Windows Installer Stuck',
    description: 'Fixes stuck program installations or uninstallations by resetting the msiserver service.',
    technicalDetail: 'Stops the msiserver service, unregisters and re-registers it using msiexec /unregister and /regserver, then restarts the service.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixNightLight: {
    title: 'Fix Night Light Not Working',
    description: 'Fixes greyed out or unresponsive Night Light toggle by clearing its registry settings.',
    technicalDetail: 'Deletes the bluelightreduction registry keys under HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CloudStore\\Store\\DefaultAccount\\Current to reset the settings.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  fixNotifications: {
    title: 'Fix Action Center / Notifications',
    description: 'Fixes unresponsive Action Center by deleting the corrupted notification database.',
    technicalDetail: 'Kills explorer.exe and deletes the %localappdata%\\Microsoft\\Windows\\Notifications\\wpndatabase.db file to recreate a corrupted notification DB.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixCamera: {
    title: 'Fix Camera Not Working',
    description: 'Fixes "Camera not found" errors by restarting the Windows Camera Frame Server service.',
    technicalDetail: 'Forcefully restarts the Windows Camera Frame Server (FrameServer) service to restore the connection between camera hardware and apps.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixSysMain: {
    title: 'Restart SysMain (100% Disk/CPU Fix)',
    description: 'Restarts the SysMain (Superfetch) service when it causes 100% Disk or CPU usage.',
    technicalDetail: 'Restarts the SysMain service to resolve temporary overloads in the memory caching process.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  fixFontCache: {
    title: 'Rebuild Font Cache',
    description: 'Fixes corrupted fonts or square boxes by deleting and rebuilding the Windows Font Cache.',
    technicalDetail: 'Stops the FontCache service, deletes all files in %windir%\\ServiceProfiles\\LocalService\\AppData\\Local\\FontCache, and restarts the service.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  fixBiometrics: {
    title: 'Fix Windows Hello / Biometrics',
    description: 'Fixes issues where fingerprint or facial recognition suddenly stops working.',
    technicalDetail: 'Forcefully restarts the Windows Biometric Service (WbioSrvc) to restore the authentication connection between hardware and system.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixTaskManager: {
    title: 'Unlock Task Manager',
    description: 'Unlocks the Task Manager if it has been disabled by malware or system policy errors.',
    technicalDetail: 'Deletes the DisableTaskMgr value from the Policies\\System path in both HKCU and HKLM registries to restore execution rights.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixDeliveryOpt: {
    title: 'Reset Delivery Optimization (High Network Usage)',
    description: 'Clears the delivery optimization cache when Windows Update is consuming all background bandwidth.',
    technicalDetail: 'Stops the DoSvc service, deletes the cache in the SoftwareDistribution\\DeliveryOptimization folder, and restarts the service.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  fixQuickAccess: {
    title: 'Fix Slow Explorer / Clear Quick Access',
    description: 'Clears recent items and quick access cache when File Explorer freezes or right-click menus are slow.',
    technicalDetail: 'Deletes cache files in AppData Recent, AutomaticDestinations, and CustomDestinations folders, then restarts explorer.exe.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  fixActivation: {
    title: 'Fix Windows Activation Service',
    description: 'Restarts the software protection service when activation watermarks appear or license errors occur.',
    technicalDetail: 'Forcefully restarts the Software Protection (sppsvc) service to refresh the license validation process.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixGameBar: {
    title: 'Reset Xbox Game Bar',
    description: 'Resets the Xbox Game Bar app when Win+G fails to open it or it crashes during games.',
    technicalDetail: 'Stops GameBar processes, clears package caches, and re-registers the Microsoft.XboxGamingOverlay manifest via Add-AppxPackage.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixHyperV: {
    title: 'Fix Hyper-V / Windows Sandbox',
    description: 'Restarts virtualization services when Windows Sandbox, WSL, or Hyper-V VMs fail to start.',
    technicalDetail: 'Forcefully restarts the Hyper-V Host Compute Service (vmcompute) to resolve virtualization instance conflicts.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixLocation: {
    title: 'Fix Location Services (GPS)',
    description: 'Restarts location services when map or weather apps fail to detect your current location.',
    technicalDetail: 'Forcefully restarts the Geolocation Service (lfsvc) to restore location sensors and network-based tracking.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixTouchpad: {
    title: 'Fix Touchpad / Touchscreen',
    description: 'Restarts touch input services when laptop touchpad gestures or touchscreen inputs stop responding.',
    technicalDetail: 'Restarts the Touch Keyboard and Handwriting Panel Service (TabletInputService) to recover the touch input process.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixFirewall: {
    title: 'Reset Windows Firewall',
    description: 'Resets all firewall rules to factory defaults when network access or file sharing is blocked by corrupted rules.',
    technicalDetail: 'Executes netsh advfirewall reset to revert all firewall rules to Windows defaults. (Custom allowed app settings will be lost)',
    riskLevel: 'MEDIUM',
    category: 'NETWORK'
  },
  resetPowerPlans: {
    title: 'Restore Default Power Plans',
    description: 'Restores Windows default power plans when power settings are corrupted, causing sleep issues or performance drops.',
    technicalDetail: 'Executes powercfg -restoredefaultschemes to revert all user-modified power plans to their Windows installation defaults.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  fixSleepWakeBug: {
    title: 'Fix Windows Sleep Wake Failure (Black Screen/Freeze)',
    description: 'Resolves persistent bugs where Windows fails to wake up from sleep mode, keyboard/mouse input fails, or screen stays black.',
    technicalDetail: 'Disables Fast Startup (Hiberboot=0), disables USB selective suspend, turns off PCIe ASPM link state power management, disables hybrid sleep, extends graphics TDR delay to 8s, and arms HID input devices for wake.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  enableMinidump: {
    title: 'Enable BSOD Minidump & Stop Code Logging',
    description: 'Configures Windows CrashControl to record BugCheck stop codes and small memory dumps (Minidump) automatically when a blue screen occurs.',
    technicalDetail: 'Sets CrashDumpEnabled=3 (Small memory dump), LogEvent=1, and MinidumpDir=%SystemRoot%\\Minidump under HKLM\\SYSTEM\\CurrentControlSet\\Control\\CrashControl.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixSpotlight: {
    title: 'Fix Windows Spotlight (Lock Screen)',
    description: 'Clears the cache and resets the Windows Spotlight feature when lock screen images stop updating daily.',
    technicalDetail: 'Force deletes cache files in the ContentDeliveryManager Assets and Settings folders, then re-registers the package via AppxManifest.xml.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  resetWMI: {
    title: 'Reset WMI Repository',
    description: 'Fixes missing system information or abnormally high CPU usage by WMI Provider Host by resetting the repository.',
    technicalDetail: 'Stops the winmgmt service, resets the WMI repository using winmgmt /resetrepository, and restarts the service.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  clearARP: {
    title: 'Clear ARP Cache (IP Conflict Fix)',
    description: 'Clears the ARP table to resolve IP conflicts or issues connecting to specific local devices on the network.',
    technicalDetail: 'Executes arp -d * to delete all currently cached IP-to-MAC address mappings (ARP table), forcing the system to renew them.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  resetGPO: {
    title: 'Reset Local Group Policy',
    description: 'Reverts Group Policy settings to defaults when they are corrupted by bad optimizations or malware, blocking system settings.',
    technicalDetail: 'Force deletes the GroupPolicy and GroupPolicyUsers folders under System32, then forces an update to default state using gpupdate /force.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  clearWER: {
    title: 'Clear Windows Error Reporting (WER)',
    description: 'Forcefully empties the hidden Windows Error Reporting archive folder when the C drive is inexplicably full.',
    technicalDetail: 'Force deletes all dump and log files within the ReportArchive and ReportQueue folders under ProgramData\\Microsoft\\Windows\\WER.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  restartDWM: {
    title: 'Restart Desktop Window Manager (DWM)',
    description: 'Restarts the Desktop Window Manager when window animations stutter or lag during movement or minimization.',
    technicalDetail: 'Force kills the dwm.exe process. Windows immediately auto-restarts the process, re-initializing graphics rendering.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  resetHosts: {
    title: 'Reset Hosts File',
    description: 'Resets the Hosts file to default when malware or illegal programs block or redirect access to specific websites.',
    technicalDetail: 'Overwrites the System32\\drivers\\etc\\hosts file with the default Microsoft template to remove any tampered routing entries.',
    riskLevel: 'LOW',
    category: 'NETWORK',
    winpeReady: true,
    safeModeReady: true
  },
  fixShellExp: {
    title: 'Fix Volume/Network/Battery Flyouts',
    description: 'Restarts related processes when clicking the volume, Wi-Fi, or battery icons on the taskbar fails to open their flyout menus.',
    technicalDetail: 'Force kills ShellExperienceHost.exe and StartMenuExperienceHost.exe processes to refresh the taskbar flyout UI components.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  reRegisterApps: {
    title: 'Re-register Built-in Windows Apps',
    description: 'Re-registers all built-in Windows app packages when apps like Calculator or Photos fail to open.',
    technicalDetail: 'Uses Get-AppXPackage and Add-AppxPackage to read the manifests of all installed built-in apps and re-register them in the registry.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearDefenderHistory: {
    title: 'Clear Windows Defender Protection History',
    description: 'Clears the protection history cache when Windows Defender keeps alerting about already removed threats.',
    technicalDetail: 'Deletes the detection history files in ProgramData\\Microsoft\\Windows Defender\\Scans\\History\\Service to reset the Defender threat history UI.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  resetFolderViews: {
    title: 'Reset Folder View Settings',
    description: 'Resets folder view settings when File Explorer forgets your view preferences or loads folders slowly.',
    technicalDetail: 'Deletes the BagMRU and Bags keys under HKCU\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell to clear the folder view cache.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  fixRecycleBin: {
    title: 'Fix Corrupted Recycle Bin',
    description: 'Forcefully fixes the Recycle Bin when you get a "corrupted" error or cannot empty it.',
    technicalDetail: 'Forcefully deletes the hidden $Recycle.bin folder at the root of the system drive. Windows will immediately recreate a fresh, clean Recycle Bin folder.',
    riskLevel: 'LOW',
    category: 'REPAIR',
    winpeReady: true,
    safeModeReady: true
  },
  fixAutoTuning: {
    title: 'Fix Slow Internet (TCP Auto-Tuning)',
    description: 'Normalizes the TCP auto-tuning level when download speeds are abnormally slow on fast connections.',
    technicalDetail: 'Executes netsh int tcp set global autotuninglevel=normal to restore the TCP receive window auto-tuning feature to its default state.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  clearBitsQueue: {
    title: 'Clear BITS Download Queue',
    description: 'Clears the Background Intelligent Transfer Service queue when background downloads are completely stuck.',
    technicalDetail: 'Uses bitsadmin /reset /allusers to cancel all transfer jobs in the Background Intelligent Transfer Service and clear the queue.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  resetNgc: {
    title: 'Reset Windows Hello PIN Data',
    description: 'Clears the Ngc folder to fix issues where you cannot log in with a PIN or change your PIN.',
    technicalDetail: 'Takes ownership of the ServiceProfiles\\LocalService\\AppData\\Local\\Microsoft\\Ngc folder, grants permissions, and deletes its contents to reset PIN data.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  restartVSS: {
    title: 'Restart Volume Shadow Copy (VSS)',
    description: 'Restarts the VSS service when system restore point creation fails or backup software encounters errors.',
    technicalDetail: 'Forcefully stops and restarts the Volume Shadow Copy (vss) service to resolve temporary deadlocks in the snapshot creation process.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearRDPHistory: {
    title: 'Clear Remote Desktop (RDP) History',
    description: 'Clears all previously connected IP addresses and computer names from the Remote Desktop Connection dropdown.',
    technicalDetail: 'Deletes the Terminal Server Client subkeys (Default, Servers) in the registry and the hidden Default.rdp file in Documents to clear connection history.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  setNetworkPrivate: {
    title: 'Set Network Profile to Private',
    description: 'Forcefully changes the network profile to "Private" when stuck on "Public", fixing file and printer sharing issues.',
    technicalDetail: 'Uses Get-NetConnectionProfile to find the current network, then changes its profile using Set-NetConnectionProfile -NetworkCategory Private.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  fixWUPolicies: {
    title: 'Reset Windows Update Policies',
    description: 'Fixes "Some settings are managed by your organization" in Windows Update by clearing local group policies.',
    technicalDetail: 'Deletes the Policies\\Microsoft\\Windows\\WindowsUpdate keys in HKLM and HKCU registries to remove forced update restrictions.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixAudioMixer: {
    title: 'Reset App Volume Mixer',
    description: 'Fixes issues where specific apps or games have no sound while the system audio works fine.',
    technicalDetail: 'Deletes the Audio\\PolicyConfig\\PropertyStore registry key to reset cached per-app mute and volume settings.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  fixTrayIcons: {
    title: 'Reset System Tray Icons',
    description: 'Clears ghost or blank icons of uninstalled programs from the system tray (notification area).',
    technicalDetail: 'Kills explorer.exe and deletes the IconStreams and PastIconsStream values in the TrayNotify registry key to rebuild the cache.',
    riskLevel: 'LOW',
    category: 'THEMES'
  },
  clearActivityHistory: {
    title: 'Clear Activity History (Timeline)',
    description: 'Forcefully clears the Windows Timeline and activity history when it fails to clear normally.',
    technicalDetail: 'Force deletes the SQLite database files in the localappdata\\ConnectedDevicesPlatform folder to completely empty activity history.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  clearRDPCache: {
    title: 'Clear RDP Bitmap Cache',
    description: 'Fixes black boxes or visual artifacts during Remote Desktop sessions by clearing the bitmap cache.',
    technicalDetail: 'Deletes bcache*.bmc and other cache files in the localappdata\\Microsoft\\Terminal Server Client\\Cache folder to fix RDP rendering issues.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  restartNetAdapters: {
    title: 'Restart All Network Adapters',
    description: 'Disables and re-enables all network adapters to fix stuck Wi-Fi or Ethernet without rebooting.',
    technicalDetail: 'Uses Get-NetAdapter to find all network interfaces and Restart-NetAdapter to sequentially disable and re-enable them.',
    riskLevel: 'MEDIUM',
    category: 'NETWORK'
  },
  clearRunHistory: {
    title: 'Clear Run Dialog History',
    description: 'Clears all previously typed commands from the Win+R Run dialog history.',
    technicalDetail: 'Deletes the HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU registry key to clear the Most Recently Used list.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  clearExplorerSearch: {
    title: 'Clear Explorer Search History',
    description: 'Clears all previous search terms from the File Explorer search box history.',
    technicalDetail: 'Deletes the HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\WordWheelQuery registry key to clear autocomplete history.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  resetPerfCounters: {
    title: 'Reset Performance Counters',
    description: 'Fixes Task Manager showing 0% usage or Performance Monitor crashing by rebuilding counters.',
    technicalDetail: 'Executes lodctr /r to restore corrupted Windows Performance Counters registry strings and info from the system backup.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetWinHTTPProxy: {
    title: 'Reset WinHTTP Proxy',
    description: 'Fixes issues where browsers work but Windows apps/Store report no internet connection.',
    technicalDetail: 'Executes netsh winhttp reset proxy to reset the WinHTTP proxy settings to Direct (no proxy) state.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  clearWUCache: {
    title: 'Fix Windows Update Download Stuck',
    description: 'Clears the update cache when Windows Update downloads are stuck at 0% or a specific percentage.',
    technicalDetail: 'Stops wuauserv and bits services, deletes all files in the SoftwareDistribution\\Download folder, and restarts the services to force a fresh download.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetNetworkProfiles: {
    title: 'Forget All Saved Networks',
    description: 'Forgets all saved Wi-Fi and Ethernet profiles to fix "Can\'t connect to this network" errors.',
    technicalDetail: 'Deletes all keys under HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\NetworkList\\Profiles and restarts nlasvc to wipe network connection history.',
    riskLevel: 'MEDIUM',
    category: 'NETWORK'
  },
  killMsiExec: {
    title: 'Fix "Another installation is in progress"',
    description: 'Force kills background installer processes when you get the "Another installation is in progress" error.',
    technicalDetail: 'Uses Stop-Process to forcefully terminate all zombie msiexec.exe processes running in the background, releasing the installation lock.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetDefenderSigs: {
    title: 'Reset Defender Signatures',
    description: 'Resets the antivirus engine and signatures when Defender updates fail or scans do not run properly.',
    technicalDetail: 'Runs MpCmdRun.exe -RemoveDefinitions -All to clear existing signatures, followed by -SignatureUpdate to force download the latest versions.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  restartVaultSvc: {
    title: 'Restart Credential Manager',
    description: 'Restarts the Credential Manager service when apps or browsers fail to save or retrieve passwords.',
    technicalDetail: 'Forcefully restarts the VaultSvc (Credential Manager) service to restore access to the encrypted credential storage.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  restartAudioEndpoint: {
    title: 'Restart Audio Endpoint Builder',
    description: 'Restarts the Audio Endpoint Builder when plugging in headphones or speakers is not detected.',
    technicalDetail: 'Forcefully restarts the AudioEndpointBuilder service to refresh plug-and-play detection for audio hardware.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearPrefetch: {
    title: 'Clear Prefetch Cache',
    description: 'Clears the Prefetch cache to optimize program launch speeds and fix unknown application crashes.',
    technicalDetail: 'Deletes all .pf files in the C:\\Windows\\Prefetch folder to clear cached data loaded during program execution.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  deletePendingXml: {
    title: 'Fix Update "Pending Install" Stuck',
    description: 'Force deletes the pending.xml file when Windows Update is stuck on "Pending install" for days.',
    technicalDetail: 'Takes ownership of the pending.xml file in the WinSxS folder, grants permissions, and deletes it to cancel stuck pending update tasks.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  clearStoreCache: {
    title: 'Clear Store Local Cache',
    description: 'Manually empties the Store LocalCache folder when standard WSReset fails to fix download errors.',
    technicalDetail: 'Forcefully deletes all files in the localappdata\\Packages\\Microsoft.WindowsStore_8wekyb3d8bbwe\\LocalCache folder to resolve corrupted Store states.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  rebuildSearchIndex: {
    title: 'Rebuild Windows Search Index',
    description: 'Deletes the search database and rebuilds it from scratch when file searches return missing or wrong results.',
    technicalDetail: 'Stops the WSearch service, deletes the index DB in ProgramData\\Microsoft\\Search\\Data\\Applications\\Windows, and restarts the service to begin indexing from scratch.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  fixOneDrive: {
    title: 'Reset OneDrive Sync',
    description: 'Resets OneDrive when syncing is stuck on infinite loading or files fail to upload/download.',
    technicalDetail: 'Executes onedrive.exe /reset to clear the OneDrive sync cache and restarts the application.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearCrashDumps: {
    title: 'Clear Crash Dumps',
    description: 'Deletes large dump files created by past Blue Screens of Death (BSOD) or app crashes to free up space.',
    technicalDetail: 'Forcefully deletes dump files in C:\\Windows\\Minidump, MEMORY.DMP, and LocalAppData\\CrashDumps folders.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  clearDirectXCache: {
    title: 'Clear DirectX Shader Cache',
    description: 'Clears the shader cache to fix stuttering or graphical glitches in games.',
    technicalDetail: 'Deletes shader cache files in D3DSCache, NVIDIA GLCache, and AMD DxCache folders to force graphics drivers to regenerate them.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  fixAppReadiness: {
    title: 'Restart App Readiness',
    description: 'Restarts the App Readiness service when stuck on a black screen with only a mouse cursor after login.',
    technicalDetail: 'Forcefully restarts the AppReadiness service to resolve hangs during the user environment preparation phase after login.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearRecentDocs: {
    title: 'Clear Recent Docs History',
    description: 'Completely deletes the history of recently used files and folders in Explorer and taskbar jump lists.',
    technicalDetail: 'Deletes all shortcut files in AppData\\Roaming\\Microsoft\\Windows\\Recent and its AutomaticDestinations/CustomDestinations subfolders.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  fixWLANAutoConfig: {
    title: 'Restart WLAN AutoConfig',
    description: 'Restarts the WLAN AutoConfig service when the Wi-Fi menu fails to show any available networks.',
    technicalDetail: 'Forcefully restarts the WlanSvc (WLAN AutoConfig) service to restore wireless network adapter scanning and connection capabilities.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  clearCatroot2: {
    title: 'Reset Catroot2 (Cryptographic)',
    description: 'Resets the Cryptographic Services cache when Windows Update fails or programs show signature errors.',
    technicalDetail: 'Stops cryptsvc, deletes the contents of the System32\\catroot2 folder, and restarts the service to initialize the system signature database.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  fixXboxLive: {
    title: 'Restart Xbox Services',
    description: 'Restarts Xbox networking and auth services when multiplayer or login fails in Xbox games.',
    technicalDetail: 'Forcefully restarts core Xbox Live services including XblAuthManager, XblGameSave, and XboxNetApiSvc.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  clearSystemRestore: {
    title: 'Delete All Restore Points',
    description: 'Deletes all existing system restore points (shadow copies) to free up massive amounts of disk space.',
    technicalDetail: 'Executes vssadmin delete shadows /all /quiet to delete all restore points created by the Volume Shadow Copy service.',
    riskLevel: 'HIGH',
    category: 'CLEAN'
  },
  fixPrintQueue: {
    title: 'Clear Print Queue',
    description: 'Forcefully deletes stuck print jobs in the queue and restarts the Print Spooler service.',
    technicalDetail: 'Stops the Spooler service, deletes all queue files (.shd, .spl) in the System32\\spool\\PRINTERS folder, and restarts the service.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetTCPGlobal: {
    title: 'Reset TCP Global Parameters',
    description: 'Resets TCP/IP global parameters when internet connection drops frequently or is abnormally slow.',
    technicalDetail: 'Executes netsh int tcp reset to revert TCP/IP global parameters like receive window auto-tuning to default values.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  fixWWANAutoConfig: {
    title: 'Restart WWAN AutoConfig',
    description: 'Restarts the WWAN AutoConfig service when cellular data (LTE/5G) connections fail on laptops or tablets.',
    technicalDetail: 'Forcefully restarts the WwanSvc (WWAN AutoConfig) service to refresh the connection state of mobile broadband devices.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  clearWindowsOld: {
    title: 'Delete Windows.old Folder',
    description: 'Forcefully deletes the Windows.old folder left after major updates to free up massive amounts of disk space.',
    technicalDetail: 'Uses cmd.exe /c "rd /s /q %SystemDrive%\\Windows.old" to bypass permission issues and forcefully delete the backup folder.',
    riskLevel: 'MEDIUM',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  resetWinsat: {
    title: 'Clear WinSAT Data',
    description: 'Clears the Windows System Assessment Tool (WinSAT) cache when apps misidentify your hardware capabilities.',
    technicalDetail: 'Deletes all XML assessment result files in the Windows\\Performance\\WinSAT\\DataStore folder to force a new assessment.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  fixPnP: {
    title: 'Restart Plug and Play Service',
    description: 'Restarts the Plug and Play service when newly connected USB devices (mice, keyboards, drives) are not detected.',
    technicalDetail: 'Restarts the PlugPlay service to refresh the hardware change detection and driver loading process.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearBranchCache: {
    title: 'Clear BranchCache',
    description: 'Clears the BranchCache when shared network files fail to update or download slowly in enterprise environments.',
    technicalDetail: 'Executes the Clear-BCCache command to wipe all locally cached network share file data.',
    riskLevel: 'LOW',
    category: 'NETWORK'
  },
  resetWinRM: {
    title: 'Reset WinRM Service',
    description: 'Resets Windows Remote Management settings when remote PowerShell or management connections fail.',
    technicalDetail: 'Runs winrm quickconfig -q to configure default WinRM settings and restarts the WinRM service to restore remote management listening.',
    riskLevel: 'MEDIUM',
    category: 'NETWORK'
  },
  clearSteamCache: {
    title: 'Clear Steam Download Cache',
    description: 'Forcefully clears Steam\'s internal download cache when game updates or downloads are stuck.',
    technicalDetail: 'Finds the Steam installation path from the registry and deletes temporary files in the appcache and depotcache folders.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  repairEdge: {
    title: 'Repair Microsoft Edge',
    description: 'Forcefully repairs Microsoft Edge via PowerShell when the browser fails to launch or crashes immediately.',
    technicalDetail: 'Uses Get-AppXPackage and Add-AppxPackage to re-register the Microsoft.MicrosoftEdge package.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  disableHibernation: {
    title: 'Disable Hibernation (Fix Fast Startup)',
    description: 'Disables hibernation, which also disables "Fast Startup", fixing various boot and hardware initialization bugs.',
    technicalDetail: 'Runs powercfg /h off to delete the hiberfil.sys file and disable both hibernation and Fast Startup features.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  fixMsiExecReg: {
    title: 'Re-register Windows Installer',
    description: 'Re-registers msiexec when you get "The Windows Installer Service could not be accessed" errors during installation.',
    technicalDetail: 'Runs msiexec /unreg and msiexec /regserver to reset the Windows Installer service registry registration.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearWUDataStore: {
    title: 'Clear Update DataStore',
    description: 'Clears the Windows Update DataStore when update history is corrupted or updates are stuck in a loop.',
    technicalDetail: 'Stops the wuauserv service, deletes the contents of the SoftwareDistribution\\DataStore folder, and restarts the service to reset the update history DB.',
    riskLevel: 'LOW',
    category: 'REPAIR',
    winpeReady: true,
    safeModeReady: true
  },
  clearDefenderQuarantine: {
    title: 'Clear Defender Quarantine',
    description: 'Forcefully empties the Windows Defender Quarantine folder when files cannot be restored or the list is stuck.',
    technicalDetail: 'Forcefully deletes all files in the ProgramData\\Microsoft\\Windows Defender\\Quarantine folder to permanently remove quarantined threats.',
    riskLevel: 'MEDIUM',
    category: 'CLEAN',
    safeModeReady: true
  },
  clearTelemetryLogs: {
    title: 'Clear Telemetry Logs',
    description: 'Deletes diagnostic and telemetry (DiagTrack) logs that are sent to Microsoft to free up space.',
    technicalDetail: 'Stops the DiagTrack service and deletes logs in the ProgramData\\Microsoft\\Diagnosis\\ETLLogs folder.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    safeModeReady: true
  },
  restartTaskScheduler: {
    title: 'Restart Task Scheduler',
    description: 'Restarts the Task Scheduler service when scheduled tasks fail to run or the app becomes unresponsive.',
    technicalDetail: 'Forcefully restarts the Schedule service to refresh the triggers for scheduled background tasks.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearSetupLogs: {
    title: 'Clear Setup Logs (Panther)',
    description: 'Deletes leftover setup and upgrade log files in the Panther folder to free up disk space.',
    technicalDetail: 'Deletes temporary log files like setupact.log and setuperr.log in the Windows\\Panther folder.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  clearWULogs: {
    title: 'Clear Windows Update Logs',
    description: 'Deletes the accumulated text log files in the C:\\Windows\\Logs\\WindowsUpdate folder.',
    technicalDetail: 'Deletes .etl and .log files in the Windows\\Logs\\WindowsUpdate folder to free up disk space.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  clearDWriteCache: {
    title: 'Clear DirectWrite Cache',
    description: 'Clears the DirectWrite font cache when text appears as squares or blurry in browsers and apps.',
    technicalDetail: 'Deletes font cache files in the LocalAppData\\Microsoft\\Windows\\DWrite folder to reset hardware-accelerated font rendering.',
    riskLevel: 'LOW',
    category: 'CLEAN'
  },
  restartWscsvc: {
    title: 'Restart Security Center',
    description: 'Restarts the Security Center service when the Windows Security app fails to open or shows errors.',
    technicalDetail: 'Forcefully restarts the wscsvc (Windows Security Center) service to restore antivirus status monitoring.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearDiagCache: {
    title: 'Clear Diagnostics Cache',
    description: 'Clears the Diagnostics cache when Windows Troubleshooters fail to run or show corrupted history.',
    technicalDetail: 'Deletes troubleshooter execution history and temporary cache files in the LocalAppData\\Diagnostics folder.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    safeModeReady: true
  },
  resetTaskbarToolbars: {
    title: 'Reset Taskbar Toolbars',
    description: 'Clears corrupted taskbar toolbars from the registry and restarts Windows Explorer.',
    technicalDetail: 'Deletes the HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Streams\\Desktop registry key and restarts explorer.exe.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearWMPCache: {
    title: 'Clear Media Player Cache',
    description: 'Clears the Windows Media Player cache when album art is wrong or the library fails to update.',
    technicalDetail: 'Deletes all database and cache files in the LocalAppData\\Microsoft\\Media Player folder to force a library rebuild.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    safeModeReady: true
  },
  resetSearchApp: {
    title: 'Reset Windows Search App',
    description: 'Resets the Windows Search UWP app when the search UI opens black or crashes immediately.',
    technicalDetail: 'Stops SearchHost/SearchUI, clears search Appx caches, re-registers AppxManifest.xml via Add-AppxPackage, and restarts WSearch.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  clearDeliveryOptCache: {
    title: 'Clear Delivery Optimization Cache',
    description: 'Deletes the Delivery Optimization cache to free up space used by peer-to-peer update sharing.',
    technicalDetail: 'Forcefully deletes peer-to-peer cache files in the Windows\\SoftwareDistribution\\DeliveryOptimization folder.',
    riskLevel: 'LOW',
    category: 'CLEAN',
    winpeReady: true,
    safeModeReady: true
  },
  enableGameMode: {
    title: 'Force Enable Game Mode',
    description: 'Forcefully enables Windows Game Mode via registry when the Settings app fails to toggle it.',
    technicalDetail: 'Sets AutoGameModeEnabled to 1 in HKCU\\Software\\Microsoft\\GameBar to force background process limits and game optimizations.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  resetPhotosApp: {
    title: 'Reset Photos App',
    description: 'Resets the Windows Photos app when opening images takes too long or the app crashes.',
    technicalDetail: 'Stops Photos processes, clears package caches, and re-registers the Microsoft.Windows.Photos manifest via Add-AppxPackage.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetSnippingTool: {
    title: 'Reset Snipping Tool',
    description: 'Resets the Snipping Tool when Win+Shift+S fails to work or notifications do not appear.',
    technicalDetail: 'Stops ScreenSketch processes, clears package caches, and re-registers the Microsoft.ScreenSketch manifest via Add-AppxPackage.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetCalculator: {
    title: 'Reset Calculator App',
    description: 'Resets the Windows Calculator app when it fails to launch or becomes unresponsive.',
    technicalDetail: 'Stops Calculator processes, clears package caches, and re-registers the Microsoft.WindowsCalculator manifest via Add-AppxPackage.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  resetStickyNotes: {
    title: 'Reset Sticky Notes',
    description: 'Resets Sticky Notes when it hangs on sync or fails to launch. (Warning: Unsynced notes may be lost)',
    technicalDetail: 'Stops Sticky Notes processes, clears package caches, and re-registers the Microsoft.MicrosoftStickyNotes manifest via Add-AppxPackage.',
    riskLevel: 'MEDIUM',
    category: 'REPAIR'
  },
  resetTerminal: {
    title: 'Reset Windows Terminal',
    description: 'Deletes the settings.json file for Windows Terminal to restore default settings when it fails to launch.',
    technicalDetail: 'Deletes the settings.json file in LocalAppData\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalState to force default settings on next launch.',
    riskLevel: 'LOW',
    category: 'REPAIR'
  },
  enableUltimatePerformance: {
    title: 'Enable Ultimate Performance Plan',
    description: 'Unlocks the hidden \'Ultimate Performance\' power plan to maximize PC performance.',
    technicalDetail: 'Executes powercfg -duplicatescheme to add the high-end PC power plan.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  disableUsbSelectiveSuspend: {
    title: 'Disable USB Selective Suspend',
    description: 'Fixes issues where USB devices (mouse, keyboard, drives) randomly disconnect or go to sleep.',
    technicalDetail: 'Changes the USB selective suspend setting to disabled (0) in the current power plan.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  disablePcieLspm: {
    title: 'Disable PCIe Link State Power Management',
    description: 'Fixes micro-stuttering or wake-up issues with NVMe SSDs and Graphics Cards.',
    technicalDetail: 'Disables PCIe Link State Power Management (0) in the current power plan to ensure constant power delivery.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  generateBatteryReport: {
    title: 'Generate Battery Health Report',
    description: 'Checks the actual design capacity, current full charge capacity, and cycle count of a laptop battery.',
    technicalDetail: 'Executes powercfg /batteryreport to generate an HTML report on the C drive and opens it immediately.',
    riskLevel: 'LOW',
    category: 'POWER'
  },
  clearPagefileOnShutdown: {
    title: 'Clear Pagefile at Shutdown',
    description: 'Securely clears the virtual memory file on shutdown to enhance security and prevent memory corruption. (May increase shutdown time)',
    technicalDetail: 'Sets ClearPageFileAtShutdown to 1 in the Memory Management registry key.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  rebuildPerfCounters: {
    title: 'Rebuild Performance Counters',
    description: 'Fixes issues where Task Manager or Performance Monitor fails to show CPU, RAM, or Disk usage data.',
    technicalDetail: 'Executes lodctr /R to rebuild corrupted system performance counter registry strings and info from scratch.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  disableVbs: {
    title: 'Disable VBS / Core Isolation (Gaming Perf)',
    description: 'Disables Virtualization-Based Security (VBS) to reduce frame drops and stuttering in heavy games.',
    technicalDetail: 'Sets EnableVirtualizationBasedSecurity to 0 in the registry. (May slightly reduce system security)',
    riskLevel: 'MEDIUM',
    category: 'SYSTEM'
  },
  disableWebSearch: {
    title: 'Disable Start Menu Web Search (Bing)',
    description: 'Blocks Bing web results in the Start Menu search to significantly speed up local file and app searches.',
    technicalDetail: 'Sets DisableSearchBoxSuggestions to 1 in the registry policies to disable web search integration.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  resetSecPol: {
    title: 'Reset Local Security Policy',
    description: 'Reverts security policies to defaults when permission issues block programs or cause unknown administrator errors.',
    technicalDetail: 'Uses secedit /configure to overwrite current policies with the default Windows security template.',
    riskLevel: 'MEDIUM',
    category: 'SYSTEM'
  },
  disableBackgroundApps: {
    title: 'Disable All Background Apps',
    description: 'Completely blocks unused UWP (Store) apps from running in the background and consuming CPU/RAM.',
    technicalDetail: 'Sets LetAppsRunInBackground to 2 (Force Deny) in the registry policies to prevent background app execution.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  disableTelemetry: {
    title: 'Block Windows Telemetry',
    description: 'Blocks diagnostics and usage data from being sent to Microsoft, protecting privacy and saving background resources.',
    technicalDetail: 'Sets the AllowTelemetry registry value to 0, completely stopping and disabling DiagTrack and dmwappushservice services.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  enableVerboseStatus: {
    title: 'Enable Verbose Boot/Shutdown Status',
    description: 'Shows detailed background service and system task execution status instead of the generic "Welcome" or "Shutting down" screens.',
    technicalDetail: 'Sets verbosestatus to 1 under Policies\\System registry to enhance visibility into Windows startup/shutdown processes.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  disableUac: {
    title: 'Completely Disable UAC',
    description: 'Completely disables the "Do you want to allow this app..." User Account Control prompts. (Warning: Lowers security)',
    technicalDetail: 'Modifies EnableLUA and ConsentPromptBehaviorAdmin to 0. May break some UWP apps without proper workarounds.',
    riskLevel: 'HIGH',
    category: 'SYSTEM'
  },
  takeOwnership: {
    title: 'Add "Take Ownership" Context Menu',
    description: 'Adds a right-click menu option to instantly take administrator ownership of files/folders that cannot be modified.',
    technicalDetail: 'Registers a context menu entry in HKCR chaining takeown and icacls commands to force-grant full permissions.',
    riskLevel: 'MEDIUM',
    category: 'SYSTEM'
  },
  removeTakeOwnership: {
    title: 'Remove "Take Ownership" Menu',
    description: 'Removes the "Take Ownership" context menu entry that was added previously.',
    technicalDetail: 'Deletes the custom keys added to HKCR\\*\\shell\\runas and HKCR\\Directory\\shell\\runas.',
    riskLevel: 'LOW',
    category: 'SYSTEM'
  },
  disableFastStartup: {
    title: 'Disable Fast Startup (Hiberboot)',
    description: 'Turns off Fast Startup (HiberbootEnabled=0) to perform clean kernel shutdowns and prevent driver/boot conflicts.',
    technicalDetail: 'Sets HiberbootEnabled registry value to 0 under Session Manager\\Power so hardware and kernel drivers reinitialize cleanly on every boot.',
    riskLevel: 'LOW',
    category: 'POWER',
    safeModeReady: true
  },
  fixWinRE: {
    title: 'Re-Enable Windows Recovery (WinRE)',
    description: 'Re-enables the Windows Recovery Environment (WinRE) agent so boot repair and Safe Mode tools remain available.',
    technicalDetail: 'Executes reagentc /enable and reagentc /info to re-register the Windows Recovery Environment image.',
    riskLevel: 'LOW',
    category: 'REPAIR',
    safeModeReady: true
  }
};
