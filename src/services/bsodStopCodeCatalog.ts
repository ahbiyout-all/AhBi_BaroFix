import type { ScanSeverity } from '@/services/windowsAutoScanner';

export interface BsodCatalogEntry {
  symbol: string;
  causeKo: string;
  causeEn: string;
  actionKo: string;
  actionEn: string;
  recommendedFixKey: string;
  severity: ScanSeverity;
}

export const BSOD_STOP_CODE_CATALOG: Record<string, BsodCatalogEntry> = {
  '0x00000001': {
    symbol: 'APC_INDEX_MISMATCH',
    causeKo: '커널 비동기 프로시저 호출(APC) 인덱스 불일치(커널 드라이버·보안 모듈 충돌)',
    causeEn: 'Kernel APC index mismatch triggered by faulty driver or filesystem filter',
    actionKo: 'SFC 무결성 검사 및 최근 설치한 보안/오디오/가상 드라이버 점검을 권장합니다.',
    actionEn: 'Run SFC integrity scan and verify recent audio/security filter drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x0000000A': {
    symbol: 'IRQL_NOT_LESS_OR_EQUAL',
    causeKo: '커널 모드 드라이버 또는 잘못된 메모리 주소 접근(IRQL 충돌)',
    causeEn: 'Kernel driver or invalid memory address access at elevated IRQL',
    actionKo: 'PnP 드라이버 상태 복구 및 손상된 장치 드라이버 재점검이 필요합니다.',
    actionEn: 'Reset faulty PnP hardware flags and update device drivers.',
    recommendedFixKey: 'fixPnP',
    severity: 'critical'
  },
  '0x00000019': {
    symbol: 'BAD_POOL_HEADER',
    causeKo: '커널 메모리 풀 헤더 손상(저장소·네트워크·USB 드라이버 메모리 덮어쓰기)',
    causeEn: 'Kernel pool header corruption caused by a buggy driver',
    actionKo: 'PnP 장치 드라이버 재점검 및 손상된 주변장치 드라이버 업데이트를 권장합니다.',
    actionEn: 'Reset PnP device state and update storage/network/USB drivers.',
    recommendedFixKey: 'fixPnP',
    severity: 'critical'
  },
  '0x0000001A': {
    symbol: 'MEMORY_MANAGEMENT',
    causeKo: '메모리 관리 오류(가상 메모리/페이지파일 또는 RAM 불안정)',
    causeEn: 'Serious memory management fault (Pagefile or RAM instability)',
    actionKo: '종료 시 페이지파일 정리 활성화 및 메모리/XMP 안정성 점검을 권장합니다.',
    actionEn: 'Enable pagefile clearing on shutdown and check RAM stability.',
    recommendedFixKey: 'clearPagefileOnShutdown',
    severity: 'critical'
  },
  '0x0000001E': {
    symbol: 'KMODE_EXCEPTION_NOT_HANDLED',
    causeKo: '커널 모드 프로그램에서 처리되지 않은 예외 발생',
    causeEn: 'Unhandled exception thrown by a kernel-mode driver or system module',
    actionKo: 'SFC 시스템 파일 무결성 검사 및 최근 설치 드라이버 점검이 필요합니다.',
    actionEn: 'Run SFC system file integrity scan and audit recent drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x00000024': {
    symbol: 'NTFS_FILE_SYSTEM',
    causeKo: 'NTFS 파일 시스템 드라이버 또는 디스크 저장소 손상',
    causeEn: 'NTFS file system driver fault or disk volume corruption',
    actionKo: 'DISM 저장소 복구 및 파일 시스템/디스크 점검이 필요합니다.',
    actionEn: 'Repair OS component store with DISM and check NTFS volume health.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x0000002E': {
    symbol: 'DATA_BUS_ERROR',
    causeKo: '시스템 메모리 패리티 오류 또는 L2 캐시/VRAM/RAM 데이터 버스 손상',
    causeEn: 'Parity error in system memory or hardware bus fault',
    actionKo: '페이지파일 초기화 설정 및 RAM 모듈/슬롯·BIOS XMP 안정성 점검을 권장합니다.',
    actionEn: 'Clear pagefile on shutdown and verify RAM modules/XMP stability.',
    recommendedFixKey: 'clearPagefileOnShutdown',
    severity: 'critical'
  },
  '0x0000003B': {
    symbol: 'SYSTEM_SERVICE_EXCEPTION',
    causeKo: '시스템 서비스 루틴 실행 중 예외 발생(그래픽·보안 드라이버 충돌 등)',
    causeEn: 'Exception in privileged system service routine or display/AV driver',
    actionKo: 'SFC 무결성 검사 및 그래픽·시스템 드라이버 업데이트를 권장합니다.',
    actionEn: 'Run SFC scan and verify GPU or security drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x0000004E': {
    symbol: 'PFN_LIST_CORRUPT',
    causeKo: '메모리 페이지 프레임 번호(PFN) 리스트 손상(드라이버·RAM 불량)',
    causeEn: 'Page Frame Number (PFN) list corrupted by driver or faulty RAM',
    actionKo: '페이지파일 정리 설정 활성화 및 Windows 메모리 진단을 권장합니다.',
    actionEn: 'Enable pagefile clearing on shutdown and test physical RAM.',
    recommendedFixKey: 'clearPagefileOnShutdown',
    severity: 'critical'
  },
  '0x00000050': {
    symbol: 'PAGE_FAULT_IN_NONPAGED_AREA',
    causeKo: '비페이징 메모리 영역에서 유효하지 않은 시스템 메모리 참조',
    causeEn: 'Invalid system memory referenced in non-paged pool',
    actionKo: '페이지파일 초기화 설정 및 시스템 파일/메모리 진단을 권장합니다.',
    actionEn: 'Reset pagefile on shutdown and verify RAM/system files.',
    recommendedFixKey: 'clearPagefileOnShutdown',
    severity: 'critical'
  },
  '0x0000007A': {
    symbol: 'KERNEL_DATA_INPAGE_ERROR',
    causeKo: '디스크 페이지 파일에서 커널 데이터를 메모리로 읽어오는 데 실패',
    causeEn: 'Requested kernel data from paging file could not be read from disk',
    actionKo: 'DISM 복구 및 SSD/케이블·SMART 상태를 즉시 점검하세요.',
    actionEn: 'Run DISM health repair and check SSD/cable SMART status.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x0000007B': {
    symbol: 'INACCESSIBLE_BOOT_DEVICE',
    causeKo: '부팅 중 시스템 볼륨 또는 저장소 컨트롤러(NVMe/AHCI/VMD) 접근 불가',
    causeEn: 'OS lost access to boot partition or storage controller during startup',
    actionKo: 'DISM 이미지 복구 및 BIOS SATA/NVMe/VMD 모드·BCD 부팅 구성을 점검하세요.',
    actionEn: 'Run DISM repair and check BIOS storage mode (AHCI/RAID) & BCD config.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x0000007E': {
    symbol: 'SYSTEM_THREAD_EXCEPTION_NOT_HANDLED',
    causeKo: '시스템 스레드에서 처리되지 않은 예외(드라이버·BIOS 호환성)',
    causeEn: 'System thread generated an unhandled driver/firmware exception',
    actionKo: '드라이버 업데이트 점검 및 장치 충돌 해소를 권장합니다.',
    actionEn: 'Check Windows device driver updates and firmware patches.',
    recommendedFixKey: 'driverUpdate',
    severity: 'critical'
  },
  '0x0000007F': {
    symbol: 'UNEXPECTED_KERNEL_MODE_TRAP',
    causeKo: 'CPU 커널 트랩 발생(스택 오버플로우, 커널 파일 손상 또는 오버클럭)',
    causeEn: 'Unexpected CPU trap in kernel mode (corruption or hardware fault)',
    actionKo: 'SFC 무결성 복구 및 오버클럭/전압 설정 원복을 권장합니다.',
    actionEn: 'Run SFC integrity repair and revert any CPU/RAM overclock.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x0000009F': {
    symbol: 'DRIVER_POWER_STATE_FAILURE',
    causeKo: '절전·종료·최대절전 전환 중 드라이버 전원 상태 응답 지연',
    causeEn: 'Driver failed to transition power state during sleep/wake/shutdown',
    actionKo: '절전 모드 깨어남/전원 버그 보정(TdrDelay 및 USB 절전 완화) 적용 권장',
    actionEn: 'Apply Sleep-Wake TdrDelay & power state guard fix.',
    recommendedFixKey: 'fixSleepWakeBug',
    severity: 'critical'
  },
  '0x000000C2': {
    symbol: 'BAD_POOL_CALLER',
    causeKo: '드라이버가 잘못된 커널 풀 메모리 할당/해제 요청을 수행함',
    causeEn: 'Faulty driver made an invalid kernel pool memory request',
    actionKo: 'PnP 장치 드라이버 재점검 및 문제 주변장치 드라이버 교체가 필요합니다.',
    actionEn: 'Rescan PnP devices and update problematic kernel drivers.',
    recommendedFixKey: 'fixPnP',
    severity: 'critical'
  },
  '0x000000D1': {
    symbol: 'DRIVER_IRQL_NOT_LESS_OR_EQUAL',
    causeKo: '네트워크(ndis.sys/tcpip.sys) 또는 저장장치 드라이버 IRQL 메모리 위반',
    causeEn: 'Driver accessed pageable memory at high IRQL (often network/storage)',
    actionKo: '네트워크 스택(Winsock/TCP) 초기화 및 NIC 드라이버 점검을 권장합니다.',
    actionEn: 'Reset network stack and verify NIC/storage drivers.',
    recommendedFixKey: 'resetNetwork',
    severity: 'critical'
  },
  '0x000000D8': {
    symbol: 'DRIVER_USED_EXCESSIVE_PTES',
    causeKo: '커널 드라이버가 시스템 페이지 테이블 엔트리(PTE)를 과도하게 고갈시킴',
    causeEn: 'Kernel driver exhausted available system Page Table Entries (PTEs)',
    actionKo: '장치 드라이버 업데이트 확인 및 구버전 그래픽/캡처 드라이버 교체를 권장합니다.',
    actionEn: 'Run driver update check and replace legacy kernel drivers.',
    recommendedFixKey: 'driverUpdate',
    severity: 'critical'
  },
  '0x000000EA': {
    symbol: 'THREAD_STUCK_IN_DEVICE_DRIVER',
    causeKo: '장치 드라이버(주로 디스플레이 GPU) 스레드가 무한 루프에 빠져 응답 중단됨',
    causeEn: 'Device driver (usually GPU) thread stuck in an infinite wait loop',
    actionKo: '절전/TDR 타임아웃 가드 보정(TdrDelay) 적용 및 그래픽 드라이버 재설치를 권장합니다.',
    actionEn: 'Apply TdrDelay guard (Sleep-Wake fix) and reinstall GPU driver.',
    recommendedFixKey: 'fixSleepWakeBug',
    severity: 'critical'
  },
  '0x000000ED': {
    symbol: 'UNMOUNTABLE_BOOT_VOLUME',
    causeKo: '부팅 볼륨(OS 파티션) 마운트 실패 또는 시스템 저장소 손상',
    causeEn: 'Windows boot volume mount error or filesystem corruption',
    actionKo: 'DISM 저장소 복구 및 디스크 무결성 검사가 시급합니다.',
    actionEn: 'Run DISM repair and check disk integrity immediately.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x000000EF': {
    symbol: 'CRITICAL_PROCESS_DIED',
    causeKo: 'Windows 핵심 시스템 프로세스(csrss/wininit 등) 예기치 않은 종료',
    causeEn: 'Critical Windows system process terminated unexpectedly',
    actionKo: 'SFC /scannow 시스템 파일 복구 및 DISM 이미지 검사를 실행하세요.',
    actionEn: 'Run SFC /scannow to restore corrupted critical OS files.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x000000F4': {
    symbol: 'CRITICAL_OBJECT_TERMINATION',
    causeKo: '필수 시스템 프로세스/스레드 강제 종료 또는 SSD 응답 끊김',
    causeEn: 'Essential system object terminated (often storage controller drop)',
    actionKo: 'DISM 이미지 복구 및 스토리지/전원 설정 점검이 필요합니다.',
    actionEn: 'Run DISM repair and verify storage link stability.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x000000F7': {
    symbol: 'DRIVER_OVERRAN_STACK_BUFFER',
    causeKo: '커널 드라이버의 스택 버퍼 오버런 감지(/GS 보안 쿠키 손상)',
    causeEn: 'Driver overran a kernel stack-based buffer (/GS cookie failure)',
    actionKo: 'SFC 시스템 파일 무결성 검사 및 최근 설치한 타사 커널 드라이버 점검이 필요합니다.',
    actionEn: 'Run SFC scan and inspect recently updated third-party drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x00000101': {
    symbol: 'CLOCK_WATCHDOG_TIMEOUT',
    causeKo: '멀티코어 CPU 코어 간 클럭 인터럽트 응답 시간 초과',
    causeEn: 'Secondary processor failed to respond to clock interrupt in time',
    actionKo: '전원 계획 표준 복원 및 CPU 발열·전압(BIOS) 안정화가 필요합니다.',
    actionEn: 'Restore Windows power plans and check CPU thermals/BIOS voltage.',
    recommendedFixKey: 'resetPowerPlans',
    severity: 'critical'
  },
  '0x00000109': {
    symbol: 'CRITICAL_STRUCTURE_CORRUPTION',
    causeKo: '커널 핵심 코드 또는 데이터 구조 변조 감지(드라이버/시스템 손상)',
    causeEn: 'Kernel detected modification of critical kernel code or data',
    actionKo: 'SFC 무결성 검사로 변조·손상된 시스템 파일을 복구하세요.',
    actionEn: 'Run SFC integrity check to restore critical system modules.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x0000010D': {
    symbol: 'WDF_VIOLATION',
    causeKo: 'Windows 드라이버 프레임워크(WDF/KMDF) 위반 오류(USB/키보드/터치패드 등)',
    causeEn: 'Windows Driver Framework (WDF) detected a driver protocol violation',
    actionKo: '장치 드라이버 업데이트 점검 및 문제 USB/주변장치 드라이버 재설치가 필요합니다.',
    actionEn: 'Run driver update check and reinstall conflicting WDF drivers.',
    recommendedFixKey: 'driverUpdate',
    severity: 'critical'
  },
  '0x0000010E': {
    symbol: 'VIDEO_MEMORY_MANAGEMENT_INTERNAL',
    causeKo: '비디오 메모리 관리자(VRAM) 내부 구조 위반 또는 DirectX 캐시 충돌',
    causeEn: 'Video memory manager encountered a fatal internal violation',
    actionKo: 'DirectX 셰이더 캐시 초기화 및 GPU 드라이버 클린 설치를 권장합니다.',
    actionEn: 'Clear DirectX shader cache and refresh GPU driver.',
    recommendedFixKey: 'clearDirectXCache',
    severity: 'critical'
  },
  '0x00000113': {
    symbol: 'VIDEO_DXGKRNL_FATAL_ERROR',
    causeKo: 'DirectX 그래픽 커널 서브시스템(dxgkrnl.sys) 치명적 오류',
    causeEn: 'DirectX Graphics Kernel subsystem encountered a fatal error',
    actionKo: 'DirectX 셰이더 캐시 초기화 및 GPU 드라이버 재설치가 권장됩니다.',
    actionEn: 'Clear DirectX shader cache and update display drivers.',
    recommendedFixKey: 'clearDirectXCache',
    severity: 'critical'
  },
  '0x00000116': {
    symbol: 'VIDEO_TDR_FAILURE',
    causeKo: 'GPU 디스플레이 드라이버 응답 지연 후 타임아웃 복구(TDR) 실패',
    causeEn: 'Display driver failed to respond and GPU TDR recovery timed out',
    actionKo: 'TdrDelay 타임아웃 가드 보정(절전/복귀 버그 해결) 및 GPU 캐시 정리를 권장합니다.',
    actionEn: 'Apply TdrDelay guard (Sleep-Wake fix) and refresh GPU drivers.',
    recommendedFixKey: 'fixSleepWakeBug',
    severity: 'critical'
  },
  '0x00000117': {
    symbol: 'VIDEO_TDR_TIMEOUT_DETECTED',
    causeKo: '디스플레이 드라이버가 정해진 시간 내 응답하지 않아 TDR 재설정 발생',
    causeEn: 'Display driver failed to respond in time (TDR timeout)',
    actionKo: 'TdrDelay 타임아웃 가드 보정(절전/복귀 버그 해결) 및 GPU 드라이버 업데이트를 권장합니다.',
    actionEn: 'Apply TdrDelay guard (Sleep-Wake fix) and update GPU drivers.',
    recommendedFixKey: 'fixSleepWakeBug',
    severity: 'critical'
  },
  '0x00000119': {
    symbol: 'VIDEO_SCHEDULER_INTERNAL_ERROR',
    causeKo: '비디오 스케줄러 내부 오류 또는 손상된 GPU 셰이더/드라이버 명령',
    causeEn: 'Video scheduler detected fatal violation in GPU command queue',
    actionKo: 'DirectX 셰이더 캐시 정리 및 디스플레이 드라이버 점검을 실행하세요.',
    actionEn: 'Clear DirectX shader cache and verify display drivers.',
    recommendedFixKey: 'clearDirectXCache',
    severity: 'critical'
  },
  '0x00000124': {
    symbol: 'WHEA_UNCORRECTABLE_ERROR',
    causeKo: '치명적 하드웨어 오류(CPU·전원·메모리·PCIe 버스) 감지',
    causeEn: 'Fatal hardware error reported by CPU/PCIe/memory (WHEA)',
    actionKo: '전원 관리 옵션 초기화 및 하드웨어 온도·전원·오버클럭 해제 점검이 필요합니다.',
    actionEn: 'Reset Windows power plans and check CPU/RAM thermals & defaults.',
    recommendedFixKey: 'resetPowerPlans',
    severity: 'critical'
  },
  '0x00000133': {
    symbol: 'DPC_WATCHDOG_VIOLATION',
    causeKo: 'DPC(지연 프로시저 호출)가 허용 시간 이상 CPU를 점유(SSD·Wi-Fi·USB 드라이버)',
    causeEn: 'DPC ran longer than allowed timeout (storage, network, or USB driver)',
    actionKo: '장치 드라이버 업데이트 확인 및 USB/전원 절전 충돌 완화를 권장합니다.',
    actionEn: 'Run driver update check and audit storage/USB/Wi-Fi drivers.',
    recommendedFixKey: 'driverUpdate',
    severity: 'critical'
  },
  '0x00000139': {
    symbol: 'KERNEL_SECURITY_CHECK_FAILURE',
    causeKo: '커널 보안 쿠키/데이터 구조 손상 감지(시스템 파일 또는 드라이버 결함)',
    causeEn: 'Kernel detected corruption of a critical security data structure',
    actionKo: 'SFC /scannow 시스템 파일 복구 및 드라이버 업데이트를 실행하세요.',
    actionEn: 'Run SFC system file check and update kernel drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x0000013A': {
    symbol: 'KERNEL_MODE_HEAP_CORRUPTION',
    causeKo: '커널 모드 힙 메모리 손상(타사 필터·오디오·네트워크 드라이버 버그)',
    causeEn: 'Kernel mode heap corruption detected by OS memory allocator',
    actionKo: '장치 드라이버 업데이트 확인 및 최근 설치한 드라이버 롤백을 권장합니다.',
    actionEn: 'Run driver update check and inspect recent kernel drivers.',
    recommendedFixKey: 'driverUpdate',
    severity: 'critical'
  },
  '0x0000014A': {
    symbol: 'IRQL_GT_ZERO_AT_SYSTEM_SERVICE',
    causeKo: '시스템 서비스 호출 종료 시 IRQL이 0으로 복귀하지 않음(드라이버 락 누수)',
    causeEn: 'Driver failed to release spinlock / lower IRQL before returning',
    actionKo: 'SFC 무결성 검사 및 커널 드라이버 업데이트 점검을 권장합니다.',
    actionEn: 'Run SFC check and update third-party kernel drivers.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0x00000154': {
    symbol: 'UNEXPECTED_STORE_EXCEPTION',
    causeKo: '커널 메모리 압축 저장소(Store) 또는 SSD I/O 읽기 예외 발생',
    causeEn: 'Kernel memory store exception (often SSD I/O or OS store corruption)',
    actionKo: 'DISM 저장소 복구 실행 및 SSD/스토리지 드라이버 상태 점검을 권장합니다.',
    actionEn: 'Run DISM repair and inspect SSD/storage health.',
    recommendedFixKey: 'dism',
    severity: 'critical'
  },
  '0x0000019C': {
    symbol: 'WIN32K_POWER_WATCHDOG_TIMEOUT',
    causeKo: '절전/모니터 전환 중 Win32k 그래픽 전원 응답 시간 초과',
    causeEn: 'Win32k power watchdog timeout during display sleep/wake transition',
    actionKo: '절전 깨어남 버그 해결(TdrDelay 및 전원 충돌 완화) 적용을 권장합니다.',
    actionEn: 'Apply Sleep-Wake TdrDelay fix and review display power settings.',
    recommendedFixKey: 'fixSleepWakeBug',
    severity: 'critical'
  },
  '0xC000021A': {
    symbol: 'WINLOGON_FATAL_ERROR',
    causeKo: '핵심 사용자 모드 서브시스템(winlogon.exe 또는 csrss.exe) 손상으로 부팅/세션 중단',
    causeEn: 'Critical user-mode subsystem (winlogon/csrss) terminated abnormally',
    actionKo: 'SFC /scannow 및 DISM 복구(부팅 불가 시 WinPE 오프라인 스캔)가 시급합니다.',
    actionEn: 'Run SFC & DISM repair immediately (or offline WinPE scan if unbootable).',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  },
  '0xC0000221': {
    symbol: 'STATUS_IMAGE_CHECKSUM_MISMATCH',
    causeKo: '핵심 시스템 DLL 또는 드라이버 파일의 체크섬 불일치(파일 손상)',
    causeEn: 'Header checksum mismatch on critical system DLL or kernel driver',
    actionKo: 'SFC 시스템 파일 무결성 검사 및 손상 파일 자동 복원을 실행하세요.',
    actionEn: 'Run SFC /scannow to replace corrupted system binaries.',
    recommendedFixKey: 'sfc',
    severity: 'critical'
  }
};

export const normalizeBugCheckCode = (raw: string): string => {
  const cleaned = String(raw || '').trim().replace(/^0x/i, '');
  if (!cleaned || !/^[0-9a-fA-F]+$/.test(cleaned)) return '0x00000000';
  return `0x${cleaned.toUpperCase().padStart(8, '0')}`;
};

export const resolveBsodCatalogEntry = (code: string): BsodCatalogEntry => {
  const norm = normalizeBugCheckCode(code);
  return (
    BSOD_STOP_CODE_CATALOG[norm] || {
      symbol: 'KERNEL_BUGCHECK',
      causeKo: `Windows 커널 정지 오류(${norm})가 시스템 이벤트/덤프에 기록되었습니다`,
      causeEn: `Windows kernel stop error (${norm}) recorded in System EventLog/dump`,
      actionKo: 'SFC 무결성 검사로 손상된 시스템 파일과 드라이버 상태를 점검하세요.',
      actionEn: 'Run SFC integrity scan to verify OS files and system stability.',
      recommendedFixKey: 'sfc',
      severity: 'warning'
    }
  );
};

export interface BsodCatalogSearchItem extends BsodCatalogEntry {
  code: string;
}

export const lookupBsodStopCodes = (query: string): BsodCatalogSearchItem[] => {
  const entries = Object.entries(BSOD_STOP_CODE_CATALOG).map(([code, entry]) => ({
    code,
    ...entry
  }));
  const trimmed = String(query || '').trim();
  if (!trimmed) {
    return entries;
  }
  const qLower = trimmed.toLowerCase();
  const maybeHex = trimmed.replace(/^0x/i, '');
  const normalizedQuery =
    /^[0-9a-fA-F]{1,8}$/.test(maybeHex) ? normalizeBugCheckCode(maybeHex).toLowerCase() : null;

  const matched = entries.filter((item) => {
    if (normalizedQuery && item.code.toLowerCase() === normalizedQuery) return true;
    const hay = `${item.code} ${item.symbol} ${item.causeKo} ${item.causeEn} ${item.actionKo} ${item.actionEn}`.toLowerCase();
    return hay.includes(qLower);
  });

  if (matched.length === 0 && normalizedQuery) {
    const fallback = resolveBsodCatalogEntry(normalizedQuery);
    return [{ code: normalizeBugCheckCode(normalizedQuery), ...fallback }];
  }
  return matched;
};
