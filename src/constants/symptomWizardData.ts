export interface SymptomChoice {
  id: string;
  labelKo: string;
  labelEn: string;
  hintKo: string;
  hintEn: string;
  recommendedFixKeys: string[];
  deepFixKeys: string[];
  fallbackCategory: string;
}

export interface SymptomDomain {
  id: string;
  titleKo: string;
  titleEn: string;
  subtitleKo: string;
  subtitleEn: string;
  category: string;
  symptoms: SymptomChoice[];
}

export const SYMPTOM_DOMAINS: SymptomDomain[] = [
  {
    id: 'network',
    titleKo: '인터넷 · 와이파이 · 네트워크',
    titleEn: 'Internet, Wi-Fi & Network',
    subtitleKo: '웹페이지 접속 불가, 와이파이 끊김, DNS·아이콘 오류',
    subtitleEn: 'No internet access, Wi-Fi drops, DNS or tray icon glitches',
    category: 'NETWORK',
    symptoms: [
      {
        id: 'net_no_web',
        labelKo: '와이파이/랜선은 연결되었는데 인터넷이 안 열려요',
        labelEn: 'Connected to Wi-Fi/LAN, but websites fail to load',
        hintKo: 'DNS 캐시 및 WinHTTP 프록시 충돌을 먼저 정리하는 것이 가장 안전합니다.',
        hintEn: 'Flushing DNS cache and resetting WinHTTP proxy safely clears most connection blocks.',
        recommendedFixKeys: ['flushDNS', 'resetWinHTTPProxy', 'clearARP'],
        deepFixKeys: ['resetNetwork', 'netReset', 'restartNetAdapters'],
        fallbackCategory: 'NETWORK'
      },
      {
        id: 'net_wifi_drop',
        labelKo: '와이파이가 자주 끊기거나 목록이 뜨지 않아요',
        labelEn: 'Wi-Fi keeps disconnecting or networks do not appear',
        hintKo: '무선 자동 구성 서비스와 네트워크 어댑터를 재초기화합니다.',
        hintEn: 'Restarts WLAN AutoConfig service and refreshes wireless network adapters.',
        recommendedFixKeys: ['fixWLANAutoConfig', 'restartNetAdapters', 'fixNetworkIcon'],
        deepFixKeys: ['resetNetworkProfiles', 'resetNetwork'],
        fallbackCategory: 'NETWORK'
      },
      {
        id: 'net_latency',
        labelKo: '네트워크 반응이 느리거나 트레이 아이콘 오류가 나요',
        labelEn: 'High ping latency or broken network status icon',
        hintKo: '네트워크 위치 인식 서비스와 TCP 응답 지연을 최적화합니다.',
        hintEn: 'Restores NLA status detection and tunes TCP latency.',
        recommendedFixKeys: ['fixNetworkIcon', 'tcpPing', 'setNetworkPrivate'],
        deepFixKeys: ['flushDNS', 'resetNetwork'],
        fallbackCategory: 'NETWORK'
      }
    ]
  },
  {
    id: 'audio_display',
    titleKo: '소리 · 블루투스 · 화면 표시',
    titleEn: 'Audio, Bluetooth & Display',
    subtitleKo: '무음 증상, 블루투스 페어링 먹통, 화면 깜빡임·야간모드',
    subtitleEn: 'No sound, Bluetooth stalled, flicker or display cache glitches',
    category: 'SYSTEM',
    symptoms: [
      {
        id: 'audio_silent',
        labelKo: '갑자기 소리가 나지 않거나 볼륨 조절이 먹통이에요',
        labelEn: 'No audio output or volume mixer stopped responding',
        hintKo: 'Windows 오디오 및 엔드포인트 서비스를 재시작해 즉시 복구합니다.',
        hintEn: 'Restarts Windows Audio and Endpoint Builder services without rebooting.',
        recommendedFixKeys: ['restartAudio', 'restartAudioEndpoint', 'fixAudioMixer'],
        deepFixKeys: ['fixPnP'],
        fallbackCategory: 'SYSTEM'
      },
      {
        id: 'bt_broken',
        labelKo: '블루투스 이어폰·마우스가 연결되지 않거나 목록이 사라졌어요',
        labelEn: 'Bluetooth devices fail to pair or toggle disappeared',
        hintKo: '블루투스 지원 서비스와 PnP 장치를 다시 스캔합니다.',
        hintEn: 'Restarts Bluetooth Support service and rescans PnP hardware devices.',
        recommendedFixKeys: ['restartBluetooth', 'fixPnP'],
        deepFixKeys: ['restartAudioEndpoint', 'fixTrayIcons'],
        fallbackCategory: 'SYSTEM'
      },
      {
        id: 'display_glitch',
        labelKo: '화면이 깜빡이거나 해상도·야간모드가 이상해요',
        labelEn: 'Screen flickers, display cache broken, or Night Light stuck',
        hintKo: '창 관리자(DWM)와 DirectX/디스플레이 캐시를 안전하게 재구성합니다.',
        hintEn: 'Refreshes Desktop Window Manager and clears stale display caches.',
        recommendedFixKeys: ['restartDWM', 'fixNightLight', 'fixDisplayCache', 'clearDirectXCache'],
        deepFixKeys: ['visualEffects'],
        fallbackCategory: 'THEMES'
      }
    ]
  },
  {
    id: 'power_speed',
    titleKo: '속도 저하 · 전원 · 절전 모드',
    titleEn: 'Slowdown, Power & Sleep Mode',
    subtitleKo: '절전 복귀 블랙스크린, 프리징, 임시 파일 누적',
    subtitleEn: 'Sleep wake black screen, lag, or accumulated temp clutter',
    category: 'POWER',
    symptoms: [
      {
        id: 'sleep_blackscreen',
        labelKo: '절전 모드 이후 화면이 안 켜지거나 PC가 멈춰요',
        labelEn: 'Black screen or freeze after waking from Sleep mode',
        hintKo: '절전 복귀 드라이버 타임아웃(TdrDelay) 및 USB·PCIe 절전 버그를 보정합니다.',
        hintEn: 'Patches sleep-wake TdrDelay and disables problematic link-state sleep bugs.',
        recommendedFixKeys: ['fixSleepWakeBug', 'disableUsbSelectiveSuspend', 'disablePcieLspm'],
        deepFixKeys: ['resetPowerPlans', 'fastStartup'],
        fallbackCategory: 'POWER'
      },
      {
        id: 'pc_sluggish',
        labelKo: '전반적으로 PC가 버벅거리고 디스크·메모리가 꽉 찬 느낌이에요',
        labelEn: 'PC feels sluggish with heavy temp/prefetch clutter',
        hintKo: '임시 파일·프리페치·크래시 덤프를 안전하게 비우고 SysMain을 점검합니다.',
        hintEn: 'Clears temp files, crash dumps, and stabilizes SysMain prefetching.',
        recommendedFixKeys: ['clearTemp', 'clearCrashDumps', 'fixSysMain'],
        deepFixKeys: ['clearPrefetch', 'winPurify'],
        fallbackCategory: 'CLEAN'
      },
      {
        id: 'power_throttled',
        labelKo: '최대 성능이 나오지 않거나 전원 옵션이 꼬였어요',
        labelEn: 'Performance feels throttled or power plans are missing',
        hintKo: '기본 전원 구성표를 복구하고 최고의 성능 모드를 활성화합니다.',
        hintEn: 'Restores default power schemes and unlocks Ultimate Performance.',
        recommendedFixKeys: ['enableUltimatePerformance', 'ultimatePower', 'resetPowerPlans'],
        deepFixKeys: ['generateBatteryReport'],
        fallbackCategory: 'POWER'
      }
    ]
  },
  {
    id: 'update_store',
    titleKo: '윈도우 업데이트 · 스토어 · 앱 오류',
    titleEn: 'Windows Update, Store & App Errors',
    subtitleKo: '업데이트 무한 로딩/실패, MS 스토어 및 기본 앱 실행 오류',
    subtitleEn: 'Stuck Windows Updates, Store errors, or built-in apps crashing',
    category: 'UPDATES',
    symptoms: [
      {
        id: 'wu_stuck',
        labelKo: '윈도우 업데이트가 멈추거나 0x800 오류로 실패해요',
        labelEn: 'Windows Update is stuck or fails with 0x800 errors',
        hintKo: 'BITS 큐와 업데이트 캐시를 초기화해 막힌 다운로드를 풀어줍니다.',
        hintEn: 'Clears BITS queue and resets SoftwareDistribution download cache.',
        recommendedFixKeys: ['clearBitsQueue', 'clearWUCache', 'fixWUPolicies'],
        deepFixKeys: ['fixWindowsUpdate', 'updateReset', 'deletePendingXml'],
        fallbackCategory: 'UPDATES'
      },
      {
        id: 'store_app_crash',
        labelKo: 'Microsoft Store 또는 사진·계산기 등 기본 앱이 안 열려요',
        labelEn: 'Microsoft Store or built-in UWP apps crash or fail to launch',
        hintKo: '스토어 캐시(wsreset)와 기본 앱 패키지를 다시 등록합니다.',
        hintEn: 'Resets Store cache and repairs/re-registers broken UWP app packages.',
        recommendedFixKeys: ['resetStore', 'clearStoreCache', 'appRepair'],
        deepFixKeys: ['reRegisterApps', 'resetPhotosApp', 'resetCalculator'],
        fallbackCategory: 'SYSTEM'
      },
      {
        id: 'msi_install_err',
        labelKo: '프로그램 설치(.msi/.exe)가 먹통이 되거나 중단돼요',
        labelEn: 'Software installer (.msi/.exe) hangs or fails mid-setup',
        hintKo: '멈춘 Windows Installer 프로세스를 정리하고 서비스를 재등록합니다.',
        hintEn: 'Clears stuck msiexec processes and repairs Windows Installer registration.',
        recommendedFixKeys: ['killMsiExec', 'fixInstaller', 'fixMsiExecReg'],
        deepFixKeys: ['fixAppReadiness'],
        fallbackCategory: 'SYSTEM'
      }
    ]
  },
  {
    id: 'shell_input',
    titleKo: '시작 메뉴 · 탐색기 · 입력 · 프린터',
    titleEn: 'Start Menu, Explorer, Input & Print',
    subtitleKo: '작업표시줄 먹통, 아이콘 깨짐, 한영 전환·프린터 대기열 오류',
    subtitleEn: 'Frozen taskbar, broken icons, IME input or print queue stuck',
    category: 'SYSTEM',
    symptoms: [
      {
        id: 'shell_frozen',
        labelKo: '시작 메뉴·작업표시줄·검색창이 클릭되지 않아요',
        labelEn: 'Start Menu, Taskbar, or Search bar ignores clicks',
        hintKo: '탐색기(explorer)와 셸 경험 호스트를 안전하게 재시작합니다.',
        hintEn: 'Restarts Explorer, StartMenuExperienceHost, and Windows Search.',
        recommendedFixKeys: ['fixStartMenu', 'fixShellExp', 'fixSearch'],
        deepFixKeys: ['rebuildSearchIndex', 'classicMenu'],
        fallbackCategory: 'SYSTEM'
      },
      {
        id: 'icons_broken',
        labelKo: '바탕화면 아이콘이 하얗게 깨지거나 폴더 보기가 느려요',
        labelEn: 'Desktop icons turned blank white or Explorer views glitch',
        hintKo: '아이콘 캐시와 썸네일 DB를 재구축하고 폴더 보기를 초기화합니다.',
        hintEn: 'Rebuilds IconCache.db and thumbnail cache safely.',
        recommendedFixKeys: ['fixIconCache', 'clearThumbnails', 'fixTrayIcons'],
        deepFixKeys: ['resetFolderViews', 'fixQuickAccess'],
        fallbackCategory: 'CLEAN'
      },
      {
        id: 'ime_print_time',
        labelKo: '한영 입력·클립보드·프린터·시스템 시간이 정상 동작하지 않아요',
        labelEn: 'IME typing, clipboard, printer queue, or system clock is broken',
        hintKo: '증상에 맞는 전담 서비스(CTF/스풀러/시간 동기화)를 즉시 재가동합니다.',
        hintEn: 'Restarts IME input, Print Spooler, Clipboard, or Windows Time service.',
        recommendedFixKeys: ['fixIME', 'resetClipboard', 'fixPrintSpooler', 'fixTimeSync'],
        deepFixKeys: ['fixPrintQueue'],
        fallbackCategory: 'SYSTEM'
      }
    ]
  },
  {
    id: 'system_repair',
    titleKo: '시스템 손상 · 보안 · 복구 준비',
    titleEn: 'OS Corruption, Security & Safety',
    subtitleKo: '잦은 오류/블루스크린 예방, Defender·복원 지점·시스템 파일 검사',
    subtitleEn: 'Frequent crashes, Defender glitches, restore point & SFC/DISM',
    category: 'REPAIR',
    symptoms: [
      {
        id: 'bsod_stop_code',
        labelKo: '블루스크린(BSOD) 코드가 뜨거나 갑자기 재부팅·멈춤이 발생해요',
        labelEn: 'Blue Screen (BSOD) stop code or sudden crash/reboot occurs',
        hintKo: '시스템 파일 무결성(SFC)·DISM 검사와 절전/GPU 드라이버 타임아웃(TdrDelay)·덤프 기록을 점검합니다.',
        hintEn: 'Runs SFC/DISM integrity checks, patches GPU TdrDelay, and enables minidump logging.',
        recommendedFixKeys: ['sfc', 'fixSleepWakeBug', 'enableMinidump'],
        deepFixKeys: ['dism', 'driverUpdate', 'clearPagefileOnShutdown', 'clearCrashDumps'],
        fallbackCategory: 'REPAIR'
      },
      {
        id: 'os_corrupt',
        labelKo: '원인 모를 시스템 오류·DLL 누락·잦은 튕김이 발생해요',
        labelEn: 'Unexplained OS errors, missing DLL warnings, or random crashes',
        hintKo: '복원 지점을 먼저 만든 뒤 SFC/DISM으로 시스템 파일 무결성을 복구합니다.',
        hintEn: 'Creates a safety restore point first, then runs SFC & DISM repair.',
        recommendedFixKeys: ['createRestorePoint', 'sfc', 'dism'],
        deepFixKeys: ['masterRepair', 'repairServices', 'resetWMI'],
        fallbackCategory: 'REPAIR'
      },
      {
        id: 'defender_taskmgr',
        labelKo: 'Windows Defender나 작업 관리자가 열리지 않아요',
        labelEn: 'Windows Security/Defender or Task Manager fails to open',
        hintKo: '보안 서비스와 작업 관리자 실행 정책을 정상 상태로 복구합니다.',
        hintEn: 'Restores Windows Security services and Task Manager access.',
        recommendedFixKeys: ['fixDefender', 'fixTaskManager', 'restartWscsvc'],
        deepFixKeys: ['defenderScan', 'resetSecPol'],
        fallbackCategory: 'REPAIR'
      },
      {
        id: 'recycle_disk_fix',
        labelKo: '휴지통이 손상되었거나 드라이브·장치 인식이 꼬였어요',
        labelEn: 'Corrupted Recycle Bin or drive/device recognition issues',
        hintKo: '휴지통($Recycle.Bin) 재설정 및 PnP 장치 인식을 다시 수행합니다.',
        hintEn: 'Resets corrupted Recycle Bin metadata and rescans PnP devices.',
        recommendedFixKeys: ['fixRecycleBin', 'fixPnP'],
        deepFixKeys: ['createRestorePoint', 'sfc'],
        fallbackCategory: 'DISK'
      }
    ]
  }
];
