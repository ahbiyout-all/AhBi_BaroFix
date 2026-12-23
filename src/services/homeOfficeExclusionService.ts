import type { ScanDomainId, ScanIssue } from '@/services/windowsAutoScanner';
import { safeStorage } from '@/utils/safeStorage';

export type HomeOfficeExclusionCategory =
  | 'dev_diag'
  | 'cache_cleanup'
  | 'perf_tuning'
  | 'optional_service';

export type HomeOfficeExclusionScope = 'both' | 'home';

export type HomeOfficeExclusionProfile = 'off' | 'home_office' | 'home';

export interface HomeOfficeExclusionGuard {
  /** Keep visible (do NOT exclude) if any of these real fault issue IDs are also present */
  keepWhenPresent?: string[];
  /** Keep visible if any other issue ID in the report starts with one of these prefixes */
  keepWhenPrefixPresent?: string[];
  /** Maximum severity eligible for auto-exclusion (e.g. 'warning' keeps 'critical' visible) */
  maxSeverity?: 'info' | 'warning';
}

export interface HomeOfficeExclusionEntry {
  id: string;
  aliases?: string[];
  category: HomeOfficeExclusionCategory;
  scope: HomeOfficeExclusionScope;
  domain: ScanDomainId;
  titleKo: string;
  titleEn: string;
  reasonKo: string;
  reasonEn: string;
  keepIfKo: string;
  keepIfEn: string;
  isHighFalsePositive?: boolean;
  guard?: HomeOfficeExclusionGuard;
}

export interface HomeOfficeExclusionPrefs {
  profile: HomeOfficeExclusionProfile;
  enabledIds: string[];
  disabledIds: string[];
  updatedAt: string;
}

export const HOME_OFFICE_EXCLUSION_STORAGE_KEY = 'ahbi_home_office_exclusion_v1';
export const HOME_OFFICE_EXCLUSION_EVENT = 'ahbi:home-office-exclusion-change';

export const HOME_OFFICE_CATEGORY_META: Record<
  HomeOfficeExclusionCategory,
  { labelKo: string; labelEn: string; descKo: string; descEn: string }
> = {
  dev_diag: {
    labelKo: '개발 · 진단 로그',
    labelEn: 'Diagnostics & Crash Logs',
    descKo: '커널 디버깅·장애 사후 분석용 설정 및 과거 로그 항목',
    descEn: 'Crash dump logging, diagnostic traces, and historical setup logs'
  },
  cache_cleanup: {
    labelKo: '캐시 · 임시파일 정리',
    labelEn: 'Caches & Temp Cleanup',
    descKo: '디스크 공간이 충분하면 일상 사용에 지장이 없는 캐시·휴지통 항목',
    descEn: 'Optional cache and temporary file cleanup with no functional impact'
  },
  perf_tuning: {
    labelKo: '성능 · 전원 미세 설정',
    labelEn: 'Performance & Power Tuning',
    descKo: '정상 동작 중에는 변경하지 않아도 되는 절전·캐시·가상메모리 권장 항목',
    descEn: 'Optional power, pre-fetch, and tuning hints unrelated to real faults'
  },
  optional_service: {
    labelKo: '선택 기능 · 비필수 환경',
    labelEn: 'Optional Features & Services',
    descKo: '블루투스·검색 인덱싱·네트워크 프로필 등 미사용 PC가 많은 항목',
    descEn: 'Non-essential services and environment items many users do not rely on'
  }
};

/**
 * Carefully curated catalog of Windows diagnostic issues that do NOT interfere
 * with normal home or office PC usage.
 *
 * Strictly EXCLUDED from this catalog (always kept visible as real issues):
 * - BSOD crashes / Kernel-Power 41 / WHEA hardware errors
 * - Disk SMART / NVMe wear / NTFS Dirty / low C: drive free space
 * - OS corruption (DISM/WMI/pending.xml/WinRE/BCD recovery disabled)
 * - Active security risks (Defender/Firewall off, SMBv1, UAC, TaskMgr lock, TestSigning, suspicious tasks)
 * - Internet/DNS/DHCP/NLA/WLAN failures
 * - Audio, Korean IME, Start menu, Explorer crash, temp user profile
 * - Windows Update disabled/error codes, CryptSvc, EFI ESP low space
 * - Windows activation & BitLocker locked
 * - GPU controller errors & battery wear & app crashes & clock/TLS desync
 */
export const HOME_OFFICE_EXCLUSION_CATALOG: HomeOfficeExclusionEntry[] = [
  // 1. Diagnostics & Crash Logs (8 items)
  {
    id: 'bsod_dump_logging_disabled',
    category: 'dev_diag',
    scope: 'both',
    domain: 'bsod_driver',
    titleKo: 'BSOD 미니덤프 기록 꺼짐',
    titleEn: 'BSOD minidump logging disabled',
    reasonKo: '블루스크린이 잦지 않은 일반 가정·사무 PC에서는 평소 사용에 전혀 지장이 없습니다.',
    reasonEn: 'Only needed for post-crash debugging; no effect during normal daily use.',
    keepIfKo: '블루스크린이 반복 발생해 원인 분석이 필요한 경우',
    keepIfEn: 'You are actively troubleshooting recurring BSOD crashes'
  },
  {
    id: 'bsod_minidump_disabled_offline',
    category: 'dev_diag',
    scope: 'both',
    domain: 'bsod_driver',
    titleKo: '오프라인 하이브 BSOD 미니덤프 기록 꺼짐',
    titleEn: 'Offline hive BSOD minidump disabled',
    reasonKo: '사후 크래시 덤프 기록 설정으로 일반 부팅·문서·웹 사용에는 영향이 없습니다.',
    reasonEn: 'Offline crash dump recording setting does not impact everyday operation.',
    keepIfKo: '원인 불명 블루스크린의 덤프를 수집해야 하는 경우',
    keepIfEn: 'You need crash dumps from the offline OS'
  },
  {
    id: 'bsod_no_pagefile_dump',
    category: 'dev_diag',
    scope: 'both',
    domain: 'bsod_driver',
    titleKo: '페이지파일 덤프 미생성 안내',
    titleEn: 'Pagefile too small/off for crash dump',
    reasonKo: '메모리가 충분한 일반 PC에서는 덤프 미생성 안내만으로 작업 장애가 생기지 않습니다.',
    reasonEn: 'Affects crash dump capture only, not normal application stability.',
    keepIfKo: '대용량 프로그램 강제 종료나 커널 덤프가 필요한 경우',
    keepIfEn: 'You run heavy apps or need full kernel memory dumps'
  },
  {
    id: 'bsod_livekernel_reports',
    category: 'dev_diag',
    scope: 'both',
    domain: 'bsod_driver',
    titleKo: '과거 LiveKernelReports 덤프 누적',
    titleEn: 'Accumulated LiveKernelReports dumps',
    reasonKo: '이미 기록된 과거 진단용 덤프 파일로 현재 PC 사용에는 지장이 없습니다.',
    reasonEn: 'Stored diagnostic snapshots do not interfere with active usage.',
    keepIfKo: '드라이버 멈춤이 최근에도 반복되거나 용량 정리가 필요한 경우',
    keepIfEn: 'Display/driver stalls recur or drive space is tight'
  },
  {
    id: 'perf_crash_dumps',
    category: 'dev_diag',
    scope: 'both',
    domain: 'bsod_driver',
    titleKo: '과거 크래시 덤프 파일 누적',
    titleEn: 'Accumulated crash dump files',
    reasonKo: '지난 오류 시 생성된 보관 파일로, 디스크 여유가 충분하면 사용에 영향이 없습니다.',
    reasonEn: 'Archived crash dumps are harmless when disk space is healthy.',
    keepIfKo: 'C: 드라이브 여유 공간이 부족한 경우',
    keepIfEn: 'Free space on the OS drive is running low',
    guard: { keepWhenPresent: ['int_c_low_space'] }
  },
  {
    id: 'drv_setupapi_failures',
    category: 'dev_diag',
    scope: 'both',
    domain: 'bsod_driver',
    titleKo: '과거 setupapi.dev.log 드라이버 설치 실패 흔적',
    titleEn: 'Historical setupapi.dev.log failures',
    reasonKo: '과거 USB·프린터 연결 시도 중 남은 로그로, 현재 장치들이 정상이면 무관합니다.',
    reasonEn: 'Past plug-in/driver log entries do not mean current hardware is broken.',
    keepIfKo: '특정 장치가 현재 인식되지 않거나 느낌표가 뜨는 경우',
    keepIfEn: 'A specific device is currently failing to install'
  },
  {
    id: 'perf_wer_bloat',
    category: 'dev_diag',
    scope: 'both',
    domain: 'apps_runtime',
    titleKo: 'Windows 오류 보고(WER) 기록 누적',
    titleEn: 'Accumulated Windows Error Reporting logs',
    reasonKo: 'Microsoft로 보냈던 과거 오류 리포트 사본으로 일상 작업과 무관합니다.',
    reasonEn: 'Old error reporting archives do not affect running software.',
    keepIfKo: '저장 공간을 최대한 확보하려는 경우',
    keepIfEn: 'You want to reclaim every bit of disk space',
    guard: { keepWhenPresent: ['int_c_low_space'] }
  },
  {
    id: 'int_no_restore_points',
    category: 'dev_diag',
    scope: 'both',
    domain: 'integrity_disk',
    titleKo: '시스템 복원 지점 0개 안내',
    titleEn: 'No System Restore points found',
    reasonKo: '일반 가정·사무 PC에서 복원 기능을 꺼 두거나 아직 생성 전이어도 평소 사용에는 지장이 없습니다.',
    reasonEn: 'PCs operate normally without restore points until rollback is needed.',
    keepIfKo: '중요 작업 전 Windows 시점 복구 안전망을 두고 싶은 경우',
    keepIfEn: 'You want OS-level rollback snapshots before changes'
  },

  // 2. Caches & Temp Cleanup (8 items)
  {
    id: 'perf_temp_bloat',
    aliases: ['sim_temp_bloat'],
    category: 'cache_cleanup',
    scope: 'both',
    domain: 'perf_power',
    titleKo: '시스템 임시 파일(Temp) 누적',
    titleEn: 'Accumulated temporary files',
    reasonKo: '디스크 공간이 부족하지 않은 이상 일반 작업·성능에 직접적인 장애를 주지 않습니다.',
    reasonEn: 'Harmless unless the OS drive is running short of free space.',
    keepIfKo: 'SSD/C: 드라이브 여유 공간이 20GB 미만인 경우',
    keepIfEn: 'System drive free space is below 20 GB',
    guard: { keepWhenPresent: ['int_c_low_space'] }
  },
  {
    id: 'svc_wu_cache_bloat',
    category: 'cache_cleanup',
    scope: 'both',
    domain: 'update_store',
    titleKo: 'Windows Update 다운로드 캐시 누적',
    titleEn: 'Windows Update download cache buildup',
    reasonKo: '정상 업데이트 후 남아 있는 설치 캐시로, 오류 코드가 없으면 사용 지장이 없습니다.',
    reasonEn: 'Normal staging cache unless updates are actively failing.',
    keepIfKo: '업데이트가 멈추거나 디스크 공간이 부족한 경우',
    keepIfEn: 'Updates are stuck or disk space is low'
  },
  {
    id: 'perf_do_bloat',
    category: 'cache_cleanup',
    scope: 'both',
    domain: 'update_store',
    titleKo: '배달 최적화(DO) P2P 캐시 누적',
    titleEn: 'Delivery Optimization cache buildup',
    reasonKo: 'Windows가 업데이트 배포 속도를 높이기 위해 보관하는 정상 캐시입니다.',
    reasonEn: 'Standard Windows peer update cache with no functional fault.',
    keepIfKo: '사내 네트워크 대역폭이나 SSD 용량을 절약하려는 경우',
    keepIfEn: 'You want to reclaim cache storage space'
  },
  {
    id: 'perf_store_cache_bloat',
    category: 'cache_cleanup',
    scope: 'both',
    domain: 'update_store',
    titleKo: 'Microsoft Store 캐시 누적',
    titleEn: 'Microsoft Store cache buildup',
    reasonKo: '스토어 앱이 정상 실행된다면 평소 가정·사무 작업에 전혀 영향이 없습니다.',
    reasonEn: 'Normal unless Microsoft Store itself fails to open or download.',
    keepIfKo: 'Microsoft Store 다운로드 오류가 발생하는 경우',
    keepIfEn: 'Store apps fail to install or update'
  },
  {
    id: 'int_recycle_bloat',
    category: 'cache_cleanup',
    scope: 'both',
    domain: 'integrity_disk',
    titleKo: '휴지통 삭제 파일 누적',
    titleEn: 'Large Recycle Bin contents',
    reasonKo: '사용자가 실수 복구를 위해 남겨 둔 삭제 파일일 수 있어 오류로 보지 않는 것이 안전합니다.',
    reasonEn: 'Users may keep deleted files intentionally for recovery.',
    keepIfKo: '파일이 더 이상 필요 없고 디스크 공간을 확보하려는 경우',
    keepIfEn: 'You are ready to permanently empty deleted files',
    guard: { keepWhenPresent: ['int_c_low_space'] }
  },
  {
    id: 'int_windows_old',
    category: 'cache_cleanup',
    scope: 'both',
    domain: 'integrity_disk',
    titleKo: '이전 Windows 백업(Windows.old) 잔존',
    titleEn: 'Windows.old upgrade backup present',
    reasonKo: 'Windows 업그레이드 후 10일간 롤백을 위해 자동 보관되는 정상 폴더입니다.',
    reasonEn: 'Normal rollback backup kept briefly after a Windows upgrade.',
    keepIfKo: '롤백할 계획이 없고 대용량 공간을 즉시 비우려는 경우',
    keepIfEn: 'You no longer need upgrade rollback and want disk space',
    guard: { keepWhenPresent: ['int_c_low_space'] }
  },
  {
    id: 'shell_iconcache_bloat',
    aliases: ['sim_icon_cache'],
    category: 'cache_cleanup',
    scope: 'both',
    domain: 'security_shell',
    titleKo: '탐색기 아이콘 캐시 DB 비대화',
    titleEn: 'Icon cache database growth',
    reasonKo: '아이콘이 정상 표시된다면 파일 용량만으로 일상 사용에 지장이 없습니다.',
    reasonEn: 'Does not cause issues unless desktop/file icons look broken.',
    keepIfKo: '아이콘이 흰색 종이 모양으로 깨져 보이는 경우',
    keepIfEn: 'Icons appear blank or corrupted'
  },
  {
    id: 'shell_thumb_bloat',
    category: 'cache_cleanup',
    scope: 'both',
    domain: 'security_shell',
    titleKo: '탐색기 썸네일 캐시 비대화',
    titleEn: 'Thumbnail cache growth',
    reasonKo: '사진·문서 미리보기 속도를 높이기 위한 정상 캐시로 오류 항목이 아닙니다.',
    reasonEn: 'Normal preview cache that speeds up browsing image folders.',
    keepIfKo: '폴더 미리보기가 깨지거나 용량이 과도한 경우',
    keepIfEn: 'Image thumbnails fail to render properly'
  },

  // 3. Performance & Power Tuning (10 items)
  {
    id: 'perf_power_saver',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: '전원 옵션 [절전] 모드 사용 중',
    titleEn: 'Power Saver plan active',
    reasonKo: '웹·문서 작업 위주 PC나 노트북에서는 배터리·전기 절약을 위한 정상 설정입니다.',
    reasonEn: 'Often intentionally chosen for battery life, quiet fans, and office work.',
    keepIfKo: '고성능 게임·영상 편집 중 성능 저하가 느껴지는 경우',
    keepIfEn: 'You need maximum performance for heavy workloads'
  },
  {
    id: 'perf_sysmain_stopped',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: 'SysMain(Superfetch) 서비스 중지',
    titleEn: 'SysMain (Superfetch) stopped',
    reasonKo: 'SSD 환경에서는 꺼져 있어도 일반 가정·사무 작업 속도에 큰 차이가 없습니다.',
    reasonEn: 'On modern SSDs, disabling SysMain has minimal impact on daily speed.',
    keepIfKo: '구형 HDD PC에서 앱 초기 실행이 유독 느린 경우',
    keepIfEn: 'Using an older mechanical HDD with slow app launches'
  },
  {
    id: 'perf_sleep_tdr',
    aliases: ['sim_sleep_tdr'],
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: '절전 복귀 TdrDelay 가드 미설정',
    titleEn: 'Default GPU TdrDelay setting',
    reasonKo: 'Windows 기본값 상태이며, 화면 멈춤이 없으면 굳이 레지스트리를 바꿀 필요가 없습니다.',
    reasonEn: 'Standard Windows default; no change needed without display timeouts.',
    keepIfKo: '절전 복귀 시 검은 화면이나 그래픽 드라이버 응답 없음이 발생하는 경우',
    keepIfEn: 'Experiencing black screens or GPU resets after sleep'
  },
  {
    id: 'perf_usb_suspend',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: 'USB 선택적 절전 모드 켜짐',
    titleEn: 'USB selective suspend enabled',
    reasonKo: 'Windows 기본 절전 설정으로, 키보드·마우스 끊김이 없으면 정상입니다.',
    reasonEn: 'Default Windows power behavior unless USB devices keep disconnecting.',
    keepIfKo: '마우스·키보드·USB 허브가 절전 후 자주 끊기는 경우',
    keepIfEn: 'USB peripherals drop out or fail to wake'
  },
  {
    id: 'perf_sleep_wake_blocker',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: '일시적 절전 진입 방해 요청 감지',
    titleEn: 'Active sleep-blocker power requests',
    reasonKo: '유튜브·화상회의·파일 다운로드 중 정상적으로 잡히는 일시적 전원 요청입니다.',
    reasonEn: 'Normally triggered while media, calls, or downloads are active.',
    keepIfKo: '아무 작업도 없는데 PC가 절대 절전으로 가지 않는 경우',
    keepIfEn: 'The PC refuses to sleep even when completely idle'
  },
  {
    id: 'perf_hiberfil_bloat',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: '최대 절전 파일(hiberfil.sys) 용량 점유',
    titleEn: 'Hibernation file (hiberfil.sys) size',
    reasonKo: '빠른 시작과 최대 절전 기능에 쓰이는 정상 시스템 파일입니다.',
    reasonEn: 'Normal system file used by Fast Startup and Hibernate.',
    keepIfKo: '최대 절전을 전혀 쓰지 않고 SSD 용량이 부족한 경우',
    keepIfEn: 'You never hibernate and need several GB back',
    guard: { keepWhenPresent: ['int_c_low_space'] }
  },
  {
    id: 'perf_fast_startup_conflict',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: '빠른 시작 활성 + 가동 시간 누적 안내',
    titleEn: 'Fast Startup with extended uptime',
    reasonKo: '오류가 없는 상태에서는 필요할 때 [다시 시작] 한 번으로 충분합니다.',
    reasonEn: 'Usually solved by an occasional full Restart when convenient.',
    keepIfKo: '장시간 사용 후 화면·소리·USB 이상이 간헐적으로 생기는 경우',
    keepIfEn: 'Experiencing glitches after days of shutdown/boot cycles'
  },
  {
    id: 'perf_prefetch_bloat',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: 'Prefetch 캐시 파일 누적',
    titleEn: 'Prefetch cache buildup',
    reasonKo: 'Windows가 실행 기록을 바탕으로 자동 관리하는 캐시로 일반 사용에 무해합니다.',
    reasonEn: 'Self-managed Windows launch cache with no functional fault.',
    keepIfKo: '디스크 정리 점검을 세밀하게 수행하려는 경우',
    keepIfEn: 'Performing thorough manual cache cleanup'
  },
  {
    id: 'perf_dx_bloat',
    aliases: ['sim_dx_cache'],
    category: 'cache_cleanup',
    scope: 'both',
    domain: 'perf_power',
    titleKo: 'DirectX 셰이더 캐시 누적',
    titleEn: 'DirectX shader cache buildup',
    reasonKo: '일반 문서 작성·웹 검색·영상 시청에는 지장이 없으며 그래픽 앱 속도에 도움이 됩니다.',
    reasonEn: 'Harmless for office/home apps and helps graphics launch smoothly.',
    keepIfKo: '게임에서 화면 깨짐·스터터링이 발생하거나 용량이 부족한 경우',
    keepIfEn: 'Seeing game stutter/artifacts or low OS drive space',
    guard: { keepWhenPresent: ['int_c_low_space'] }
  },
  {
    id: 'net_tcp_autotuning_off',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'network_dns',
    titleKo: 'TCP Auto-Tuning 기본값 외 설정',
    titleEn: 'Non-default TCP Auto-Tuning level',
    reasonKo: '웹 브라우징·메일·일반 사무용 인터넷 연결에는 대부분 체감 지장이 없습니다.',
    reasonEn: 'Rarely affects standard web browsing or office apps.',
    keepIfKo: '대용량 파일 다운로드 속도가 비정상적으로 느린 경우',
    keepIfEn: 'Experiencing abnormally slow large-file downloads'
  },
  {
    id: 'int_boot_delay',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: '최근 부팅 소요 시간 소폭 증가 안내',
    titleEn: 'Minor boot time delay events',
    reasonKo: '업데이트 직후나 백신 검사 시 일시적으로 기록되며 정상 사용에는 문제없습니다.',
    reasonEn: 'Common right after Windows updates or startup scans.',
    keepIfKo: '부팅이 매번 수 분 이상 걸려 불편한 경우',
    keepIfEn: 'Every startup takes unusually long to reach desktop'
  },
  {
    id: 'int_pagefile_high',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: '가상 메모리 커밋 사용률 상승 안내',
    titleEn: 'High virtual memory commit usage',
    reasonKo: '브라우저 탭을 많이 열어 둘 때 자연스럽게 오를 수 있으며 오류와 직접 관련 없습니다.',
    reasonEn: 'Often caused by many browser tabs rather than an OS defect.',
    keepIfKo: '메모리 부족 경고나 프로그램 강제 종료가 반복되는 경우',
    keepIfEn: 'Apps crash or warn about running out of memory'
  },
  {
    id: 'perf_fontcache_stopped',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'apps_runtime',
    titleKo: '글꼴 캐시 서비스(FontCache) 중지',
    titleEn: 'Windows Font Cache service stopped',
    reasonKo: '수동 전환 상태에서도 대부분 프로그램은 정상 표시되며 기능 장애가 아닙니다.',
    reasonEn: 'Manual/stopped state rarely blocks everyday applications.',
    keepIfKo: '한글·문서 글꼴 표시가 느리거나 깨져 보이는 경우',
    keepIfEn: 'Seeing slow or garbled font rendering in office apps'
  },

  // 4. Optional Features & Services (6 items: 3 both, 3 home-only)
  {
    id: 'shell_search_stopped',
    category: 'optional_service',
    scope: 'both',
    domain: 'security_shell',
    titleKo: 'Windows 검색 인덱싱(WSearch) 중지',
    titleEn: 'Windows Search Indexing stopped',
    reasonKo: 'SSD 저부하·소음을 위해 의도적으로 꺼 두는 경우가 많으며 PC 사용에 지장이 없습니다.',
    reasonEn: 'Frequently turned off to reduce background CPU/SSD writes.',
    keepIfKo: '파일 탐색기나 Outlook 검색 속도가 느려 불편한 경우',
    keepIfEn: 'You rely on fast Explorer or Outlook search indexing'
  },
  {
    id: 'net_profile_conflict',
    category: 'optional_service',
    scope: 'both',
    domain: 'network_dns',
    titleKo: '네트워크 위치 프로필(공용/개인) 차이',
    titleEn: 'Network profile category mismatch',
    reasonKo: '인터넷·웹·메일 사용에는 전혀 영향이 없으며 공용(Public)이 오히려 더 안전합니다.',
    reasonEn: 'Internet works normally; Public profile is stricter and safer.',
    keepIfKo: '사내 공유 폴더나 네트워크 프린터 검색이 안 되는 경우',
    keepIfEn: 'You need local LAN file sharing or printer discovery'
  },
  {
    id: 'net_gateway_latency',
    category: 'optional_service',
    scope: 'both',
    domain: 'network_dns',
    titleKo: '공유기(게이트웨이) 응답 경미한 지연',
    titleEn: 'Minor gateway ping latency',
    reasonKo: 'Wi-Fi 환경이나 절전형 공유기에서 흔히 나타나는 일시적 수치입니다.',
    reasonEn: 'Normal variance on Wi-Fi or power-saving routers.',
    keepIfKo: '온라인 회의·원격 접속·게임 중 끊김이 심한 경우',
    keepIfEn: 'Experiencing frequent drops during calls or games'
  },
  {
    id: 'svc_bt_disabled',
    category: 'optional_service',
    scope: 'both',
    domain: 'peripherals_audio',
    titleKo: 'Bluetooth 지원 서비스(bthserv) 비활성',
    titleEn: 'Bluetooth service disabled',
    reasonKo: '유선 키보드·마우스를 쓰는 가정·사무용 데스크톱에서는 전혀 지장이 없습니다.',
    reasonEn: 'Unneeded on PCs that only use wired peripherals.',
    keepIfKo: '무선 이어폰·블루투스 마우스/키보드를 사용하는 경우',
    keepIfEn: 'You pair Bluetooth headsets, mice, or keyboards'
  },
  {
    id: 'periph_print_admin_errors',
    category: 'optional_service',
    scope: 'home',
    domain: 'peripherals_audio',
    titleKo: '과거 인쇄 오류 로그(PrintService/Admin)',
    titleEn: 'Historical PrintService error events',
    reasonKo: '프린터를 거의 쓰지 않는 가정용 PC에서는 과거 인쇄 실패 로그가 사용에 무관합니다.',
    reasonEn: 'Past print errors do not affect home PCs without regular printing.',
    keepIfKo: '사무용 PC이거나 현재 인쇄 오류가 발생 중인 경우',
    keepIfEn: 'You print regularly in an office environment'
  },
  {
    id: 'svc_spooler_stopped',
    category: 'optional_service',
    scope: 'home',
    domain: 'peripherals_audio',
    titleKo: '인쇄 스풀러(Spooler) 중지 / 대기',
    titleEn: 'Print Spooler stopped',
    reasonKo: '프린터가 없는 가정용 PC에서는 꺼져 있어도 보안상 유리하고 사용 지장이 없습니다.',
    reasonEn: 'Safe to leave off on home PCs without a printer attached.',
    keepIfKo: '사무용 PC이거나 프린터·PDF 출력이 필요한 경우',
    keepIfEn: 'You need document printing or office print queues'
  },

  // 5. High-False-Positive Rules with Corroborating Auto-Guards (9 items: 7 both, 2 home-only)
  {
    id: 'wu_cbs_panther_errors',
    category: 'dev_diag',
    scope: 'both',
    domain: 'update_store',
    titleKo: 'CBS · Panther 업그레이드 로그 과거 오류',
    titleEn: 'Historical CBS / Panther servicing log errors',
    reasonKo: '정상 누적 업데이트 후에도 CBS·Panther 로그에 경미한 경고 줄이 자주 남는 대표적인 오탐지 항목입니다.',
    reasonEn: 'Routine Windows servicing logs frequently leave harmless lines even when updates succeed.',
    keepIfKo: '실제 Windows Update 오류 코드(0x800...)나 DISM·pending.xml 손상이 함께 감지된 경우',
    keepIfEn: 'Active Windows Update failure codes, pending.xml, or DISM corruption are also present',
    isHighFalsePositive: true,
    guard: {
      keepWhenPresent: [
        'svc_wu_client_error_codes',
        'sim_wu_client_error_codes',
        'svc_wu_disabled',
        'svc_wu_disabled_offline',
        'int_pending_xml',
        'svc_wu_pending_winpe',
        'int_dism_repairable'
      ]
    }
  },
  {
    id: 'int_event_burst',
    category: 'dev_diag',
    scope: 'both',
    domain: 'bsod_driver',
    titleKo: '최근 24시간 시스템 오류 이벤트 급증 (DCOM 등 노이즈)',
    titleEn: '24h System event log spike (DCOM / post-update noise)',
    reasonKo: '업데이트·절전 복귀 직후 DCOM 10016·Schannel·서비스 재시도 등 무해한 이벤트로 급증 오탐이 매우 잦습니다.',
    reasonEn: 'Frequently inflated by benign DCOM 10016, Schannel, and post-update service retry noise.',
    keepIfKo: 'BSOD·예기치 않은 종료(41)·WHEA·디스크/NTFS·DISM 손상이 함께 감지된 경우',
    keepIfEn: 'Real BSOD, Kernel-Power 41, WHEA, disk/NTFS, or DISM issues are also detected',
    isHighFalsePositive: true,
    guard: {
      keepWhenPresent: [
        'int_kernel_power_41',
        'bsod_whea_hardware_error',
        'int_smart_warning',
        'int_ntfs_dirty_flag',
        'int_ntfs_controller_faults',
        'int_dism_repairable',
        'int_driver_lke',
        'sim_driver_lke'
      ],
      keepWhenPrefixPresent: ['bsod_code_']
    }
  },
  {
    id: 'svc_bits_errors',
    aliases: ['sim_wu_bits'],
    category: 'dev_diag',
    scope: 'both',
    domain: 'update_store',
    titleKo: '일시적 BITS 백그라운드 전송 대기 오류',
    titleEn: 'Transient BITS background transfer errors',
    reasonKo: 'Wi-Fi 전환·절전·스토어/Edge 백그라운드 다운로드 중 흔히 남는 일시 대기 큐로 실제 업데이트 장애와 무관한 경우가 많습니다.',
    reasonEn: 'Often left behind by brief sleep or Wi-Fi drops during background app downloads.',
    keepIfKo: '실제 Windows Update 실패 코드나 DNS·DHCP 인터넷 장애가 함께 감지된 경우',
    keepIfEn: 'Active Windows Update failure codes or DNS/DHCP outages are also detected',
    isHighFalsePositive: true,
    guard: {
      keepWhenPresent: [
        'svc_wu_client_error_codes',
        'sim_wu_client_error_codes',
        'svc_wu_disabled',
        'svc_wu_disabled_offline',
        'net_dns_fail',
        'svc_dhcp_stopped'
      ]
    }
  },
  {
    id: 'net_hosts_bloat',
    category: 'optional_service',
    scope: 'both',
    domain: 'network_dns',
    titleKo: 'Hosts 파일 사용자 정의 항목 다수 (광고차단·사내망)',
    titleEn: 'Large custom Hosts file (ad-blocker / intranet)',
    reasonKo: '광고 차단 도구·보안 프로그램·개발 환경·사내 인트라넷 매핑으로 정상 PC에서도 흔히 감지됩니다.',
    reasonEn: 'Commonly populated by legitimate ad-blockers, security tools, dev tools, or office intranets.',
    keepIfKo: 'DNS 이름 해석 실패나 Windows Update 오류 코드가 함께 발생한 경우',
    keepIfEn: 'DNS resolution failure or Windows Update errors are also detected',
    isHighFalsePositive: true,
    guard: {
      keepWhenPresent: [
        'net_dns_fail',
        'svc_wu_client_error_codes',
        'sim_wu_client_error_codes'
      ]
    }
  },
  {
    id: 'net_winhttp_proxy',
    category: 'optional_service',
    scope: 'both',
    domain: 'network_dns',
    titleKo: '수동 WinHTTP 프록시 설정 (사내망 · VPN 환경)',
    titleEn: 'Custom WinHTTP proxy (office / VPN)',
    reasonKo: '사무용 보안 게이트웨이·VPN·프록시 앱에서 의도적으로 설정된 경우가 많으며 정상 연결 중에는 오탐입니다.',
    reasonEn: 'Often intentionally configured by corporate proxies, VPNs, or security gateways.',
    keepIfKo: 'DNS 실패·DHCP 중단·Windows Update 오류 코드가 함께 발생한 경우',
    keepIfEn: 'DNS failure, DHCP outage, or Windows Update errors are also detected',
    isHighFalsePositive: true,
    guard: {
      keepWhenPresent: [
        'net_dns_fail',
        'svc_wu_client_error_codes',
        'sim_wu_client_error_codes',
        'svc_dhcp_stopped'
      ]
    }
  },
  {
    id: 'svc_nlasvc_stopped',
    category: 'optional_service',
    scope: 'both',
    domain: 'network_dns',
    titleKo: '네트워크 위치 인식(NlaSvc) 일시 중지',
    titleEn: 'Network Location Awareness (NlaSvc) standby',
    reasonKo: '지연 시작·VPN 전환·고정 IP 환경에서 인터넷이 정상이어도 일시 중지로 감지되어 오탐이 잦습니다.',
    reasonEn: 'May show stopped briefly on delayed-start boot, VPN switches, or static-IP office PCs.',
    keepIfKo: '실제 DNS·DHCP·Wi-Fi·네트워크 어댑터 오류가 함께 감지된 경우',
    keepIfEn: 'Real DNS, DHCP, Wi-Fi, or network adapter errors are also present',
    isHighFalsePositive: true,
    guard: {
      keepWhenPresent: [
        'net_dns_fail',
        'svc_dhcp_stopped',
        'svc_wlan_stopped',
        'net_adapter_driver_errors'
      ]
    }
  },
  {
    id: 'int_msi_stuck',
    category: 'optional_service',
    scope: 'both',
    domain: 'update_store',
    titleKo: '백그라운드 msiexec.exe 장시간 유휴 프로세스',
    titleEn: 'Long-running idle msiexec.exe installer process',
    reasonKo: 'Office·브라우저·드라이버의 백그라운드 무인 업데이트 과정에서 일시적으로 남아 있는 경우가 흔합니다.',
    reasonEn: 'Frequently left temporarily idle by background Office, browser, or driver updaters.',
    keepIfKo: 'pending.xml 잠금이나 Windows Update 실패 코드가 함께 감지된 경우',
    keepIfEn: 'pending.xml lock or Windows Update failure codes are also present',
    isHighFalsePositive: true,
    guard: {
      keepWhenPresent: [
        'int_pending_xml',
        'svc_wu_pending_winpe',
        'svc_wu_client_error_codes',
        'sim_wu_client_error_codes'
      ]
    }
  },
  {
    id: 'int_vss_disabled',
    category: 'optional_service',
    scope: 'home',
    domain: 'integrity_disk',
    titleKo: '볼륨 섀도 복사본(VSS) 서비스 비활성 (가정용 기본)',
    titleEn: 'VSS service disabled (common on home PCs)',
    reasonKo: '시스템 복원을 사용하지 않는 일반 가정용 PC에서는 기본 꺼짐 상태가 흔하며 일상 사용에 지장이 없습니다.',
    reasonEn: 'Often unused on home PCs without System Restore or enterprise backup agents.',
    keepIfKo: '사무용 백업 도구나 Windows 시스템 복원 지점을 사용하는 경우',
    keepIfEn: 'You rely on office backup agents or System Restore points',
    isHighFalsePositive: true
  },
  {
    id: 'int_driver_lke',
    aliases: ['sim_driver_lke'],
    category: 'dev_diag',
    scope: 'home',
    domain: 'bsod_driver',
    titleKo: '단발성 드라이버 응답 지연(LiveKernelEvent 경고 1건)',
    titleEn: 'Isolated LiveKernelEvent warning (single occurrence)',
    reasonKo: '전체 화면 전환·영상 재생 중 단 1회 기록된 경미한 경고는 실사용에 지장이 없는 경우가 많습니다(2회 이상 심각 등급은 자동 보호 유지).',
    reasonEn: 'A single isolated timeout warning is often harmless; repeated/critical events are always kept visible.',
    keepIfKo: '2회 이상 반복(심각)되거나 GPU 오류·BSOD·WHEA가 함께 감지된 경우',
    keepIfEn: 'Repeated (critical) or accompanied by GPU errors, BSOD, or WHEA faults',
    isHighFalsePositive: true,
    guard: {
      maxSeverity: 'warning',
      keepWhenPresent: [
        'drv_gpu_controller_error',
        'bsod_whea_hardware_error',
        'int_kernel_power_41'
      ],
      keepWhenPrefixPresent: ['bsod_code_']
    }
  }
];

const ENTRY_BY_ID = new Map<string, HomeOfficeExclusionEntry>();
for (const entry of HOME_OFFICE_EXCLUSION_CATALOG) {
  ENTRY_BY_ID.set(entry.id, entry);
  if (entry.aliases) {
    for (const alias of entry.aliases) {
      ENTRY_BY_ID.set(alias, entry);
    }
  }
}

export const getHomeOfficeExclusionMeta = (issueId: string): HomeOfficeExclusionEntry | null => {
  return ENTRY_BY_ID.get(issueId) || null;
};

export const getDefaultHomeOfficePrefs = (): HomeOfficeExclusionPrefs => ({
  profile: 'off',
  enabledIds: [],
  disabledIds: [],
  updatedAt: new Date(0).toISOString()
});

const sanitizeIdArray = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<string>();
  for (const x of raw) {
    if (typeof x === 'string' && ENTRY_BY_ID.has(x)) {
      const canonical = ENTRY_BY_ID.get(x)!.id;
      valid.add(canonical);
    }
  }
  return Array.from(valid);
};

export const loadHomeOfficeExclusionPrefs = (): HomeOfficeExclusionPrefs => {
  try {
    const raw = safeStorage.getItem(HOME_OFFICE_EXCLUSION_STORAGE_KEY);
    if (!raw) return getDefaultHomeOfficePrefs();
    const parsed = JSON.parse(raw);
    const profile: HomeOfficeExclusionProfile =
      parsed?.profile === 'home_office' || parsed?.profile === 'home' ? parsed.profile : 'off';
    return {
      profile,
      enabledIds: sanitizeIdArray(parsed?.enabledIds),
      disabledIds: sanitizeIdArray(parsed?.disabledIds),
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString()
    };
  } catch {
    return getDefaultHomeOfficePrefs();
  }
};

const emitExclusionChange = (prefs: HomeOfficeExclusionPrefs): void => {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(HOME_OFFICE_EXCLUSION_EVENT, { detail: prefs }));
    }
  } catch {
    // Ignore in non-browser unit test environments
  }
};

export const saveHomeOfficeExclusionPrefs = (
  prefs: HomeOfficeExclusionPrefs
): HomeOfficeExclusionPrefs => {
  const normalized: HomeOfficeExclusionPrefs = {
    profile:
      prefs.profile === 'home_office' || prefs.profile === 'home' ? prefs.profile : 'off',
    enabledIds: sanitizeIdArray(prefs.enabledIds),
    disabledIds: sanitizeIdArray(prefs.disabledIds),
    updatedAt: new Date().toISOString()
  };
  safeStorage.setItem(HOME_OFFICE_EXCLUSION_STORAGE_KEY, JSON.stringify(normalized));
  emitExclusionChange(normalized);
  return normalized;
};

export const setHomeOfficeProfile = (
  profile: HomeOfficeExclusionProfile
): HomeOfficeExclusionPrefs => {
  const current = loadHomeOfficeExclusionPrefs();
  return saveHomeOfficeExclusionPrefs({
    ...current,
    profile,
    enabledIds: [],
    disabledIds: []
  });
};

export const isEntryExcludedByProfile = (
  entry: HomeOfficeExclusionEntry,
  profile: HomeOfficeExclusionProfile
): boolean => {
  if (profile === 'off') return false;
  if (profile === 'home') return true;
  return entry.scope === 'both';
};

export const getEffectiveHomeOfficeExcludedIds = (
  prefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): Set<string> => {
  const result = new Set<string>();
  const disabledSet = new Set(prefs.disabledIds);
  const enabledSet = new Set(prefs.enabledIds);

  for (const entry of HOME_OFFICE_EXCLUSION_CATALOG) {
    const baseEnabled = isEntryExcludedByProfile(entry, prefs.profile);
    const active = enabledSet.has(entry.id)
      ? true
      : disabledSet.has(entry.id)
      ? false
      : baseEnabled;
    if (active) {
      result.add(entry.id);
      if (entry.aliases) {
        for (const alias of entry.aliases) {
          result.add(alias);
        }
      }
    }
  }
  return result;
};

export const isIssueExcludedByHomeOffice = (
  issueId: string,
  prefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): boolean => {
  if (!ENTRY_BY_ID.has(issueId)) return false;
  return getEffectiveHomeOfficeExcludedIds(prefs).has(issueId);
};

export const toggleHomeOfficeRule = (issueId: string): HomeOfficeExclusionPrefs => {
  const entry = ENTRY_BY_ID.get(issueId);
  if (!entry) return loadHomeOfficeExclusionPrefs();

  const current = loadHomeOfficeExclusionPrefs();
  const baseEnabled = isEntryExcludedByProfile(entry, current.profile);
  const enabledSet = new Set(current.enabledIds);
  const disabledSet = new Set(current.disabledIds);

  const currentlyActive = enabledSet.has(entry.id)
    ? true
    : disabledSet.has(entry.id)
    ? false
    : baseEnabled;

  if (currentlyActive) {
    enabledSet.delete(entry.id);
    if (baseEnabled) disabledSet.add(entry.id);
  } else {
    disabledSet.delete(entry.id);
    if (!baseEnabled) enabledSet.add(entry.id);
  }

  return saveHomeOfficeExclusionPrefs({
    ...current,
    enabledIds: Array.from(enabledSet),
    disabledIds: Array.from(disabledSet)
  });
};

export const resetHomeOfficeExclusionPrefs = (): HomeOfficeExclusionPrefs => {
  safeStorage.removeItem(HOME_OFFICE_EXCLUSION_STORAGE_KEY);
  const next = getDefaultHomeOfficePrefs();
  emitExclusionChange(next);
  return next;
};

export const subscribeHomeOfficeExclusionChange = (
  cb: (prefs: HomeOfficeExclusionPrefs) => void
): (() => void) => {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const handler = (e: Event) => {
    const custom = e as CustomEvent<HomeOfficeExclusionPrefs>;
    cb(custom?.detail || loadHomeOfficeExclusionPrefs());
  };
  window.addEventListener(HOME_OFFICE_EXCLUSION_EVENT, handler);
  return () => window.removeEventListener(HOME_OFFICE_EXCLUSION_EVENT, handler);
};

export interface HomeOfficeGuardEvaluation {
  excluded: boolean;
  blockedByGuard: boolean;
  guardReasonKo?: string;
  guardReasonEn?: string;
}

export const evaluateHomeOfficeIssueExclusion = (
  issue: ScanIssue,
  allIssues: ScanIssue[],
  prefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs(),
  precomputedExcludedIds?: Set<string>
): HomeOfficeGuardEvaluation => {
  if (issue.policyLocked) {
    return { excluded: false, blockedByGuard: false };
  }
  const entry = ENTRY_BY_ID.get(issue.id);
  if (!entry) {
    return { excluded: false, blockedByGuard: false };
  }
  const activeExcludedIds = precomputedExcludedIds ?? getEffectiveHomeOfficeExcludedIds(prefs);
  if (!activeExcludedIds.has(issue.id)) {
    return { excluded: false, blockedByGuard: false };
  }

  const guard = entry.guard;
  if (guard) {
    if (guard.maxSeverity === 'warning' && issue.severity === 'critical') {
      return {
        excluded: false,
        blockedByGuard: true,
        guardReasonKo: '심각(critical) 등급으로 자동 제외 보호됨',
        guardReasonEn: 'Kept visible due to critical severity'
      };
    }
    if (guard.maxSeverity === 'info' && issue.severity !== 'info') {
      return {
        excluded: false,
        blockedByGuard: true,
        guardReasonKo: '안내(info) 초과 등급으로 자동 제외 보호됨',
        guardReasonEn: 'Kept visible because severity exceeds info'
      };
    }

    const otherIds = allIssues.filter((other) => other.id !== issue.id).map((other) => other.id);
    const otherIdSet = new Set(otherIds);
    const matchedTriggers: string[] = [];

    if (guard.keepWhenPresent) {
      for (const triggerId of guard.keepWhenPresent) {
        if (otherIdSet.has(triggerId)) {
          matchedTriggers.push(triggerId);
        }
      }
    }
    if (guard.keepWhenPrefixPresent) {
      for (const prefix of guard.keepWhenPrefixPresent) {
        for (const otherId of otherIds) {
          if (otherId.startsWith(prefix) && !matchedTriggers.includes(otherId)) {
            matchedTriggers.push(otherId);
          }
        }
      }
    }

    if (matchedTriggers.length > 0) {
      const sample = matchedTriggers.slice(0, 2).join(', ');
      return {
        excluded: false,
        blockedByGuard: true,
        guardReasonKo: `연관 실제 오류 동반(${sample})으로 자동 유지됨`,
        guardReasonEn: `Kept visible due to corroborating fault (${sample})`
      };
    }
  }

  return { excluded: true, blockedByGuard: false };
};

export interface HomeOfficeClassificationResult {
  actionable: ScanIssue[];
  excluded: ScanIssue[];
  guarded: Array<{ issue: ScanIssue; reasonKo: string; reasonEn: string }>;
  candidatesInReport: ScanIssue[];
  categoryCounts: Record<HomeOfficeExclusionCategory, number>;
}

export const classifyIssuesForHomeOffice = (
  issues: ScanIssue[],
  prefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): HomeOfficeClassificationResult => {
  const activeExcludedIds = getEffectiveHomeOfficeExcludedIds(prefs);
  const actionable: ScanIssue[] = [];
  const excluded: ScanIssue[] = [];
  const guarded: Array<{ issue: ScanIssue; reasonKo: string; reasonEn: string }> = [];
  const candidatesInReport: ScanIssue[] = [];
  const categoryCounts: Record<HomeOfficeExclusionCategory, number> = {
    dev_diag: 0,
    cache_cleanup: 0,
    perf_tuning: 0,
    optional_service: 0
  };

  for (const issue of issues) {
    const meta = getHomeOfficeExclusionMeta(issue.id);
    if (meta) {
      candidatesInReport.push(issue);
      categoryCounts[meta.category] += 1;
    }
    const decision = evaluateHomeOfficeIssueExclusion(issue, issues, prefs, activeExcludedIds);
    if (decision.excluded) {
      excluded.push(issue);
    } else {
      actionable.push(issue);
      if (decision.blockedByGuard && decision.guardReasonKo && decision.guardReasonEn) {
        guarded.push({
          issue,
          reasonKo: decision.guardReasonKo,
          reasonEn: decision.guardReasonEn
        });
      }
    }
  }

  return {
    actionable,
    excluded,
    guarded,
    candidatesInReport,
    categoryCounts
  };
};
