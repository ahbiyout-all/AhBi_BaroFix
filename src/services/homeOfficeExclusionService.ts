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
  /** Keep visible if this issue's own evidenceKo/evidenceEn contains any substring (case-insensitive) */
  keepWhenEvidenceIncludes?: string[];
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

export interface HomeOfficeAutoRegisteredMeta {
  registeredAt: string;
  lastSeenId: string;
}

export interface HomeOfficeCustomExclusionEntry {
  id: string;
  title: string;
  category: HomeOfficeExclusionCategory;
  scope: HomeOfficeExclusionScope;
  domain?: ScanDomainId;
  reason?: string;
  addedAt: string;
  source: 'manual';
}

export interface HomeOfficeFilterStatsSnapshot {
  scanId: string;
  recordedAt: string;
  label: string;
  counts: Record<HomeOfficeExclusionCategory, number>;
  totalFiltered: number;
  guardedCounts?: Record<HomeOfficeExclusionCategory, number>;
  totalGuarded?: number;
  itemCounts?: Record<string, number>;
}

export type StatsRangeFilter = '7' | '15' | 'all';

export interface HomeOfficeSyncBundle {
  schemaVersion: 1;
  profile: HomeOfficeExclusionProfile;
  autoRegisterHighFp: boolean;
  enabledIds: string[];
  disabledIds: string[];
  autoRegisteredIds: string[];
  autoRegisteredMeta: Record<string, HomeOfficeAutoRegisteredMeta>;
  customEntries: HomeOfficeCustomExclusionEntry[];
  filterStatsHistory: HomeOfficeFilterStatsSnapshot[];
  updatedAt: string;
  sourceLabel?: string;
}

export interface HomeOfficeExclusionPrefs {
  profile: HomeOfficeExclusionProfile;
  enabledIds: string[];
  disabledIds: string[];
  autoRegisterHighFp?: boolean;
  autoRegisteredIds?: string[];
  autoRegisteredMeta?: Record<string, HomeOfficeAutoRegisteredMeta>;
  customEntries?: HomeOfficeCustomExclusionEntry[];
  filterStatsHistory?: HomeOfficeFilterStatsSnapshot[];
  updatedAt: string;
}

export const MAX_FILTER_STATS_HISTORY = 30;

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
  },

  // 6. v0.40.0 Expanded High-False-Positive Rules with Evidence & Corroborating Auto-Guards (6 items: 4 both, 2 home-only)
  {
    id: 'sec_defender_stale',
    category: 'optional_service',
    scope: 'both',
    domain: 'security_shell',
    titleKo: 'Defender 정의 업데이트 일시 지연 (실시간 보호 정상)',
    titleEn: 'Temporarily stale Defender signatures (Real-Time ON)',
    reasonKo: '절전 복귀·오프라인 설치 직후 또는 타사 백신 사용 PC에서 정의 파일 날짜만 지연 경고되는 대표적인 오탐지입니다(실시간 보호 꺼짐은 항상 유지).',
    reasonEn: 'Common briefly after sleep, offline installs, or with 3rd-party AV; RealTime=false is always kept visible.',
    keepIfKo: '실시간 보호가 꺼져 있거나(RealTime=false) 실제 보안·DNS 장애가 동반된 경우',
    keepIfEn: 'Real-Time protection is off or active security/DNS faults exist',
    isHighFalsePositive: true,
    guard: {
      maxSeverity: 'warning',
      keepWhenEvidenceIncludes: ['realtime=false'],
      keepWhenPresent: [
        'sec_defender_stopped',
        'sec_defender_offline',
        'sec_firewall_stopped',
        'sec_suspicious_scheduled_tasks',
        'sec_defender_risky_exclusions',
        'net_dns_fail'
      ]
    }
  },
  {
    id: 'net_adapter_driver_errors',
    category: 'dev_diag',
    scope: 'both',
    domain: 'network_dns',
    titleKo: '일시적 네트워크 어댑터·NDIS 재설정 경고 (48시간 로그)',
    titleEn: 'Transient network adapter / NDIS reset warnings (48h log)',
    reasonKo: 'Wi-Fi 로밍, 공유기 재부팅, VPN 재연결, 노트북 독 절전 복귀 과정에서 정상 PC에도 자주 남는 과거 로그입니다.',
    reasonEn: 'Frequently logged during Wi-Fi roaming, router reboots, VPN reconnects, or dock wake cycles.',
    keepIfKo: '실제 DNS 해석 실패·DHCP 중단·Wi-Fi 서비스 중지가 함께 감지된 경우',
    keepIfEn: 'Active DNS failure, DHCP outage, or WLAN service stop is also detected',
    isHighFalsePositive: true,
    guard: {
      maxSeverity: 'warning',
      keepWhenPresent: ['net_dns_fail', 'svc_dhcp_stopped', 'svc_wlan_stopped']
    }
  },
  {
    id: 'hive_crashcontrol_disabled',
    category: 'dev_diag',
    scope: 'both',
    domain: 'bsod_driver',
    titleKo: '오프라인 SYSTEM 하이브 CrashControl 덤프 기록 꺼짐',
    titleEn: 'Offline SYSTEM hive CrashControl dump logging disabled',
    reasonKo: '오프라인 정밀 진단 시 일반 가정·사무 PC에서 사후 크래시 덤프 기록이 꺼진 상태를 경고하는 항목으로 실사용 지장이 없습니다.',
    reasonEn: 'Offline hive counterpart of dump logging disabled; harmless during normal home/office operation.',
    keepIfKo: '하이브 손상·부팅 드라이버 비활성 또는 BSOD 기록이 함께 감지된 경우',
    keepIfEn: 'Hive corruption, disabled boot drivers, or BSOD crashes are also present',
    isHighFalsePositive: true,
    guard: {
      maxSeverity: 'warning',
      keepWhenPresent: [
        'hive_boot_storage_disabled',
        'hive_corrupt_mount_failed',
        'hive_select_corrupted',
        'hive_bootexecute_corrupt',
        'int_kernel_power_41'
      ],
      keepWhenPrefixPresent: ['bsod_code_']
    }
  },
  {
    id: 'hive_tdr_delay',
    category: 'perf_tuning',
    scope: 'both',
    domain: 'perf_power',
    titleKo: '오프라인 SYSTEM 하이브 GPU TdrDelay 기본값(2초) 안내',
    titleEn: 'Offline SYSTEM hive default GPU TdrDelay (2s) hint',
    reasonKo: 'Windows 기본값(2초)으로 그래픽 드라이버 응답 지연이나 GPU 오류가 없으면 변경할 필요가 없습니다.',
    reasonEn: 'Default Windows value; unnecessary to modify unless GPU timeouts occur.',
    keepIfKo: '그래픽 컨트롤러 오류나 부팅 저장소 드라이버 이상이 동반된 경우',
    keepIfEn: 'GPU controller errors or boot storage faults are also present',
    isHighFalsePositive: true,
    guard: {
      maxSeverity: 'info',
      keepWhenPresent: ['drv_gpu_controller_error', 'hive_boot_storage_disabled']
    }
  },
  {
    id: 'sec_wscsvc_stopped',
    category: 'optional_service',
    scope: 'home',
    domain: 'security_shell',
    titleKo: 'Windows 보안 센터(wscsvc) 일시 중지 (가정용 · 지연 시작)',
    titleEn: 'Windows Security Center (wscsvc) standby / delayed start',
    reasonKo: '가정용 PC 부팅 직후 지연 시작이나 타사 보안 프로그램 사용 시 실제 보호가 정상이어도 자주 감지됩니다.',
    reasonEn: 'Frequently reports stopped briefly after boot or under 3rd-party security suites on home PCs.',
    keepIfKo: 'Defender·방화벽·UAC가 실제로 꺼져 있는 경우',
    keepIfEn: 'Defender, Firewall, or UAC is actually disabled',
    isHighFalsePositive: true,
    guard: {
      maxSeverity: 'warning',
      keepWhenPresent: [
        'sec_defender_stopped',
        'sec_firewall_stopped',
        'sec_defender_offline',
        'sec_firewall_profile_disabled',
        'sec_uac_disabled'
      ]
    }
  },
  {
    id: 'sim_dns_stale',
    category: 'perf_tuning',
    scope: 'home',
    domain: 'network_dns',
    titleKo: 'DNS 확인자 캐시 일시 응답 지연 (>220ms)',
    titleEn: 'Transient stale DNS resolver cache latency (>220ms)',
    reasonKo: '가정용 Wi-Fi·절전 공유기 환경에서 일시적으로 나타나는 캐시 응답 지연으로 실제 연결 실패와 무관한 경우가 많습니다.',
    reasonEn: 'Often occurs briefly on home Wi-Fi or power-saving routers without losing connectivity.',
    keepIfKo: '실제 DNS 해석 실패·DHCP 중단·Wi-Fi 서비스 중지가 함께 감지된 경우',
    keepIfEn: 'Actual DNS resolution failure, DHCP outage, or WLAN stop is present',
    isHighFalsePositive: true,
    guard: {
      maxSeverity: 'warning',
      keepWhenPresent: ['net_dns_fail', 'svc_dhcp_stopped', 'svc_wlan_stopped']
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

const VALID_CATEGORIES = new Set<HomeOfficeExclusionCategory>([
  'dev_diag',
  'cache_cleanup',
  'perf_tuning',
  'optional_service'
]);

const VALID_DOMAINS = new Set<ScanDomainId>([
  'update_store',
  'network_dns',
  'bsod_driver',
  'apps_runtime',
  'integrity_disk',
  'perf_power',
  'peripherals_audio',
  'security_shell'
]);

const CUSTOM_ID_PATTERN = /^[A-Za-z0-9_.:-]{2,100}$/;
export const MAX_CUSTOM_EXCLUSION_ENTRIES = 200;

/**
 * Core hardware, OS corruption, security, and connectivity fault IDs
 * that users must not accidentally hide via manual false-positive exceptions.
 */
const PROTECTED_CRITICAL_ISSUE_IDS = new Set<string>([
  'int_smart_warning',
  'int_ntfs_dirty_flag',
  'int_ntfs_controller_faults',
  'int_c_low_space',
  'int_dism_repairable',
  'int_pending_xml',
  'int_bcd_security_relaxed',
  'int_kernel_power_41',
  'bsod_whea_hardware_error',
  'bsod_whea_hw',
  'drv_codeintegrity_blocks',
  'int_efi_low_space',
  'int_winre_disabled',
  'sec_defender_stopped',
  'sec_defender_offline',
  'sec_defender_risky_exclusions',
  'sec_firewall_stopped',
  'sec_firewall_profile_disabled',
  'sec_smb1_enabled',
  'sec_taskmgr_locked',
  'sec_driver_testsig',
  'sec_uac_disabled',
  'sec_suspicious_scheduled_tasks',
  'net_dns_fail',
  'svc_dhcp_stopped',
  'svc_wlan_stopped',
  'svc_wu_disabled',
  'svc_wu_disabled_offline',
  'svc_wu_client_error_codes',
  'sim_wu_client_error_codes',
  'svc_wu_pending_winpe',
  'drv_gpu_controller_error',
  'hive_boot_storage_disabled',
  'hive_corrupt_mount_failed',
  'hive_select_corrupted',
  'hive_bootexecute_corrupt',
  'shell_crash_frequent'
]);

export const isProtectedCriticalIssueId = (issueId: string): boolean => {
  const trimmed = issueId.trim();
  if (!trimmed) return false;
  if (PROTECTED_CRITICAL_ISSUE_IDS.has(trimmed)) return true;
  return trimmed.startsWith('bsod_code_');
};

export const getHomeOfficeExclusionMeta = (issueId: string): HomeOfficeExclusionEntry | null => {
  return ENTRY_BY_ID.get(issueId) || null;
};

export const getCustomExclusionById = (
  issueId: string,
  prefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): HomeOfficeCustomExclusionEntry | null => {
  const entries = prefs.customEntries || [];
  return entries.find((e) => e.id === issueId) || null;
};

export const getHomeOfficeExclusionDisplayMeta = (
  issueId: string,
  prefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): HomeOfficeExclusionEntry | null => {
  const builtin = ENTRY_BY_ID.get(issueId);
  if (builtin) return builtin;
  const custom = getCustomExclusionById(issueId, prefs);
  if (!custom) return null;
  return {
    id: custom.id,
    category: custom.category,
    scope: custom.scope,
    domain: custom.domain || 'apps_runtime',
    titleKo: custom.title,
    titleEn: custom.title,
    reasonKo: custom.reason || '사용자가 직접 등록한 예외 항목입니다.',
    reasonEn: custom.reason || 'Manually added by the user.',
    keepIfKo: '필요 시 예외 관리 대화상자에서 삭제하여 다시 표시할 수 있습니다.',
    keepIfEn: 'Delete this entry in the exception manager to show it again.'
  };
};

export const getDefaultHomeOfficePrefs = (): HomeOfficeExclusionPrefs => ({
  profile: 'off',
  enabledIds: [],
  disabledIds: [],
  autoRegisterHighFp: true,
  autoRegisteredIds: [],
  autoRegisteredMeta: {},
  customEntries: [],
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

const sanitizeAutoRegisteredMeta = (
  raw: unknown,
  allowedIds: string[]
): Record<string, HomeOfficeAutoRegisteredMeta> => {
  if (!raw || typeof raw !== 'object') return {};
  const allowed = new Set(allowedIds);
  const out: Record<string, HomeOfficeAutoRegisteredMeta> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const entry = ENTRY_BY_ID.get(k);
    if (!entry || !allowed.has(entry.id) || !v || typeof v !== 'object') continue;
    const obj = v as Record<string, unknown>;
    out[entry.id] = {
      registeredAt:
        typeof obj.registeredAt === 'string' ? obj.registeredAt : new Date().toISOString(),
      lastSeenId: typeof obj.lastSeenId === 'string' ? obj.lastSeenId : entry.id
    };
  }
  return out;
};

const sanitizeCustomEntries = (raw: unknown): HomeOfficeCustomExclusionEntry[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: HomeOfficeCustomExclusionEntry[] = [];
  for (const item of raw) {
    if (out.length >= MAX_CUSTOM_EXCLUSION_ENTRIES) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!CUSTOM_ID_PATTERN.test(id)) continue;
    if (ENTRY_BY_ID.has(id) || isProtectedCriticalIssueId(id)) continue;
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const rawTitle = typeof obj.title === 'string' ? obj.title.trim() : '';
    const title = (rawTitle || id).slice(0, 120);
    const category: HomeOfficeExclusionCategory =
      typeof obj.category === 'string' && VALID_CATEGORIES.has(obj.category as HomeOfficeExclusionCategory)
        ? (obj.category as HomeOfficeExclusionCategory)
        : 'optional_service';
    const scope: HomeOfficeExclusionScope = obj.scope === 'home' ? 'home' : 'both';
    const domain: ScanDomainId | undefined =
      typeof obj.domain === 'string' && VALID_DOMAINS.has(obj.domain as ScanDomainId)
        ? (obj.domain as ScanDomainId)
        : undefined;
    const reason =
      typeof obj.reason === 'string' && obj.reason.trim().length > 0
        ? obj.reason.trim().slice(0, 300)
        : undefined;
    const addedAt =
      typeof obj.addedAt === 'string' && obj.addedAt.trim().length > 0
        ? obj.addedAt
        : new Date().toISOString();

    out.push({
      id,
      title,
      category,
      scope,
      domain,
      reason,
      addedAt,
      source: 'manual'
    });
  }
  return out;
};

const sanitizeNonNegInt = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(9999, Math.floor(n));
};

const formatStatsLabel = (iso: string): string => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (m) return `${m[2]}/${m[3]} ${m[4]}:${m[5]}`;
  return iso.slice(0, 10);
};

const sanitizeItemCounts = (raw: unknown): Record<string, number> => {
  if (!raw || typeof raw !== 'object') return {};
  const entries: Array<[string, number]> = [];
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const id = k.trim();
    if (!id || id.length > 100 || !CUSTOM_ID_PATTERN.test(id)) continue;
    const count = sanitizeNonNegInt(v);
    if (count > 0) entries.push([id, count]);
  }
  entries.sort((a, b) => b[1] - a[1]);
  const out: Record<string, number> = {};
  for (const [id, count] of entries.slice(0, 60)) {
    out[id] = count;
  }
  return out;
};

const sanitizeFilterStatsHistory = (raw: unknown): HomeOfficeFilterStatsSnapshot[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: HomeOfficeFilterStatsSnapshot[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const scanId = typeof obj.scanId === 'string' ? obj.scanId.trim().slice(0, 120) : '';
    if (!scanId || seen.has(scanId)) continue;
    seen.add(scanId);

    const rawCounts = (obj.counts && typeof obj.counts === 'object'
      ? obj.counts
      : {}) as Record<string, unknown>;
    const counts: Record<HomeOfficeExclusionCategory, number> = {
      dev_diag: sanitizeNonNegInt(rawCounts.dev_diag),
      cache_cleanup: sanitizeNonNegInt(rawCounts.cache_cleanup),
      perf_tuning: sanitizeNonNegInt(rawCounts.perf_tuning),
      optional_service: sanitizeNonNegInt(rawCounts.optional_service)
    };
    const totalFiltered =
      counts.dev_diag + counts.cache_cleanup + counts.perf_tuning + counts.optional_service;

    const rawGuarded = (obj.guardedCounts && typeof obj.guardedCounts === 'object'
      ? obj.guardedCounts
      : {}) as Record<string, unknown>;
    const guardedCounts: Record<HomeOfficeExclusionCategory, number> = {
      dev_diag: sanitizeNonNegInt(rawGuarded.dev_diag),
      cache_cleanup: sanitizeNonNegInt(rawGuarded.cache_cleanup),
      perf_tuning: sanitizeNonNegInt(rawGuarded.perf_tuning),
      optional_service: sanitizeNonNegInt(rawGuarded.optional_service)
    };
    const totalGuarded =
      guardedCounts.dev_diag +
      guardedCounts.cache_cleanup +
      guardedCounts.perf_tuning +
      guardedCounts.optional_service;

    if (totalFiltered <= 0 && totalGuarded <= 0) continue;

    const itemCounts = sanitizeItemCounts(obj.itemCounts);

    const recordedAt =
      typeof obj.recordedAt === 'string' && obj.recordedAt.trim().length > 0
        ? obj.recordedAt
        : new Date().toISOString();
    const label =
      typeof obj.label === 'string' && obj.label.trim().length > 0
        ? obj.label.trim().slice(0, 24)
        : formatStatsLabel(recordedAt);

    out.push({
      scanId,
      recordedAt,
      label,
      counts,
      totalFiltered,
      ...(totalGuarded > 0 ? { guardedCounts, totalGuarded } : {}),
      ...(Object.keys(itemCounts).length > 0 ? { itemCounts } : {})
    });
  }
  return out.slice(-MAX_FILTER_STATS_HISTORY);
};

export const loadHomeOfficeExclusionPrefs = (): HomeOfficeExclusionPrefs => {
  try {
    const raw = safeStorage.getItem(HOME_OFFICE_EXCLUSION_STORAGE_KEY);
    if (!raw) return getDefaultHomeOfficePrefs();
    const parsed = JSON.parse(raw);
    const profile: HomeOfficeExclusionProfile =
      parsed?.profile === 'home_office' || parsed?.profile === 'home' ? parsed.profile : 'off';
    const autoRegisteredIds = sanitizeIdArray(parsed?.autoRegisteredIds);
    return {
      profile,
      enabledIds: sanitizeIdArray(parsed?.enabledIds),
      disabledIds: sanitizeIdArray(parsed?.disabledIds),
      autoRegisterHighFp:
        typeof parsed?.autoRegisterHighFp === 'boolean' ? parsed.autoRegisterHighFp : true,
      autoRegisteredIds,
      autoRegisteredMeta: sanitizeAutoRegisteredMeta(parsed?.autoRegisteredMeta, autoRegisteredIds),
      customEntries: sanitizeCustomEntries(parsed?.customEntries),
      filterStatsHistory: sanitizeFilterStatsHistory(parsed?.filterStatsHistory),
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
  const autoRegisteredIds = sanitizeIdArray(prefs.autoRegisteredIds);
  const normalized: HomeOfficeExclusionPrefs = {
    profile:
      prefs.profile === 'home_office' || prefs.profile === 'home' ? prefs.profile : 'off',
    enabledIds: sanitizeIdArray(prefs.enabledIds),
    disabledIds: sanitizeIdArray(prefs.disabledIds),
    autoRegisterHighFp:
      typeof prefs.autoRegisterHighFp === 'boolean' ? prefs.autoRegisterHighFp : true,
    autoRegisteredIds,
    autoRegisteredMeta: sanitizeAutoRegisteredMeta(prefs.autoRegisteredMeta, autoRegisteredIds),
    customEntries: sanitizeCustomEntries(prefs.customEntries),
    filterStatsHistory: sanitizeFilterStatsHistory(prefs.filterStatsHistory),
    updatedAt: new Date().toISOString()
  };
  safeStorage.setItem(HOME_OFFICE_EXCLUSION_STORAGE_KEY, JSON.stringify(normalized));
  emitExclusionChange(normalized);
  return normalized;
};

export const recordFilteredExclusionStats = (
  scanId: string,
  issues: ScanIssue[],
  prefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs(),
  recordedAtIso?: string
): HomeOfficeExclusionPrefs => {
  const safeScanId = (scanId || '').trim();
  if (!safeScanId || issues.length === 0) return prefs;
  const existing = prefs.filterStatsHistory || [];
  if (existing.some((snap) => snap.scanId === safeScanId)) {
    return prefs;
  }

  const activeExcludedIds = getEffectiveHomeOfficeExcludedIds(prefs);
  const counts: Record<HomeOfficeExclusionCategory, number> = {
    dev_diag: 0,
    cache_cleanup: 0,
    perf_tuning: 0,
    optional_service: 0
  };
  const guardedCounts: Record<HomeOfficeExclusionCategory, number> = {
    dev_diag: 0,
    cache_cleanup: 0,
    perf_tuning: 0,
    optional_service: 0
  };
  const itemCounts: Record<string, number> = {};

  for (const issue of issues) {
    const decision = evaluateHomeOfficeIssueExclusion(issue, issues, prefs, activeExcludedIds);
    const meta = getHomeOfficeExclusionDisplayMeta(issue.id, prefs);
    const cat = meta?.category || 'optional_service';
    if (decision.excluded) {
      counts[cat] += 1;
      const canonicalId = meta?.id || issue.id;
      if (CUSTOM_ID_PATTERN.test(canonicalId)) {
        itemCounts[canonicalId] = (itemCounts[canonicalId] || 0) + 1;
      }
    } else if (decision.blockedByGuard) {
      guardedCounts[cat] += 1;
    }
  }

  const totalFiltered =
    counts.dev_diag + counts.cache_cleanup + counts.perf_tuning + counts.optional_service;
  const totalGuarded =
    guardedCounts.dev_diag +
    guardedCounts.cache_cleanup +
    guardedCounts.perf_tuning +
    guardedCounts.optional_service;
  if (totalFiltered === 0 && totalGuarded === 0) return prefs;

  const recordedAt = recordedAtIso || new Date().toISOString();
  const nextSnapshot: HomeOfficeFilterStatsSnapshot = {
    scanId: safeScanId,
    recordedAt,
    label: formatStatsLabel(recordedAt),
    counts,
    totalFiltered,
    ...(totalGuarded > 0 ? { guardedCounts, totalGuarded } : {}),
    ...(Object.keys(itemCounts).length > 0 ? { itemCounts } : {})
  };

  return saveHomeOfficeExclusionPrefs({
    ...prefs,
    filterStatsHistory: [...existing, nextSnapshot].slice(-MAX_FILTER_STATS_HISTORY)
  });
};

export const clearFilteredExclusionStats = (
  prefsOverride?: HomeOfficeExclusionPrefs
): HomeOfficeExclusionPrefs => {
  const current = prefsOverride ?? loadHomeOfficeExclusionPrefs();
  if ((current.filterStatsHistory || []).length === 0) return current;
  return saveHomeOfficeExclusionPrefs({
    ...current,
    filterStatsHistory: []
  });
};

export const filterStatsByRange = (
  history: HomeOfficeFilterStatsSnapshot[] = [],
  range: StatsRangeFilter = 'all'
): HomeOfficeFilterStatsSnapshot[] => {
  if (range === '7') return history.slice(-7);
  if (range === '15') return history.slice(-15);
  return history;
};

export interface CategoryRuleBreakdownDatum {
  category: HomeOfficeExclusionCategory;
  nameKo: string;
  nameEn: string;
  builtin: number;
  auto: number;
  manual: number;
  filteredNow: number;
  cumulativeFiltered: number;
  guardedNow: number;
  cumulativeGuarded: number;
  totalRules: number;
}

export interface CumulativeFilterTrendDatum {
  scanId: string;
  label: string;
  recordedAt: string;
  dev_diag: number;
  cache_cleanup: number;
  perf_tuning: number;
  optional_service: number;
  totalCumulative: number;
  scanFiltered: number;
  guardedCumulative: number;
  scanGuarded: number;
}

export interface TopFilteredItemDatum {
  id: string;
  nameKo: string;
  nameEn: string;
  category: HomeOfficeExclusionCategory;
  count: number;
  currentScanCount: number;
}

const CATEGORY_ORDER: HomeOfficeExclusionCategory[] = [
  'dev_diag',
  'cache_cleanup',
  'perf_tuning',
  'optional_service'
];

export const buildCategoryRuleBreakdownChartData = (
  prefs: HomeOfficeExclusionPrefs,
  reportIssues: ScanIssue[] = [],
  range: StatsRangeFilter = 'all'
): CategoryRuleBreakdownDatum[] => {
  const activeExcludedIds = getEffectiveHomeOfficeExcludedIds(prefs);
  const autoSet = new Set(prefs.autoRegisteredIds || []);
  const scopedHistory = filterStatsByRange(prefs.filterStatsHistory || [], range);

  const bucket: Record<HomeOfficeExclusionCategory, CategoryRuleBreakdownDatum> = {
    dev_diag: {
      category: 'dev_diag',
      nameKo: '개발·진단 로그',
      nameEn: 'Diagnostics',
      builtin: 0,
      auto: 0,
      manual: 0,
      filteredNow: 0,
      cumulativeFiltered: 0,
      guardedNow: 0,
      cumulativeGuarded: 0,
      totalRules: 0
    },
    cache_cleanup: {
      category: 'cache_cleanup',
      nameKo: '캐시·임시파일',
      nameEn: 'Caches & Temp',
      builtin: 0,
      auto: 0,
      manual: 0,
      filteredNow: 0,
      cumulativeFiltered: 0,
      guardedNow: 0,
      cumulativeGuarded: 0,
      totalRules: 0
    },
    perf_tuning: {
      category: 'perf_tuning',
      nameKo: '성능·전원 설정',
      nameEn: 'Perf & Power',
      builtin: 0,
      auto: 0,
      manual: 0,
      filteredNow: 0,
      cumulativeFiltered: 0,
      guardedNow: 0,
      cumulativeGuarded: 0,
      totalRules: 0
    },
    optional_service: {
      category: 'optional_service',
      nameKo: '선택 기능·환경',
      nameEn: 'Optional',
      builtin: 0,
      auto: 0,
      manual: 0,
      filteredNow: 0,
      cumulativeFiltered: 0,
      guardedNow: 0,
      cumulativeGuarded: 0,
      totalRules: 0
    }
  };

  for (const entry of HOME_OFFICE_EXCLUSION_CATALOG) {
    if (autoSet.has(entry.id)) {
      bucket[entry.category].auto += 1;
      bucket[entry.category].totalRules += 1;
    } else if (activeExcludedIds.has(entry.id)) {
      bucket[entry.category].builtin += 1;
      bucket[entry.category].totalRules += 1;
    }
  }

  for (const custom of prefs.customEntries || []) {
    if (isProtectedCriticalIssueId(custom.id)) continue;
    bucket[custom.category].manual += 1;
    bucket[custom.category].totalRules += 1;
  }

  for (const issue of reportIssues) {
    const decision = evaluateHomeOfficeIssueExclusion(issue, reportIssues, prefs, activeExcludedIds);
    const meta = getHomeOfficeExclusionDisplayMeta(issue.id, prefs);
    const cat = meta?.category || 'optional_service';
    if (decision.excluded) {
      bucket[cat].filteredNow += 1;
    } else if (decision.blockedByGuard) {
      bucket[cat].guardedNow += 1;
    }
  }

  for (const snap of scopedHistory) {
    bucket.dev_diag.cumulativeFiltered += snap.counts.dev_diag;
    bucket.cache_cleanup.cumulativeFiltered += snap.counts.cache_cleanup;
    bucket.perf_tuning.cumulativeFiltered += snap.counts.perf_tuning;
    bucket.optional_service.cumulativeFiltered += snap.counts.optional_service;
    if (snap.guardedCounts) {
      bucket.dev_diag.cumulativeGuarded += snap.guardedCounts.dev_diag;
      bucket.cache_cleanup.cumulativeGuarded += snap.guardedCounts.cache_cleanup;
      bucket.perf_tuning.cumulativeGuarded += snap.guardedCounts.perf_tuning;
      bucket.optional_service.cumulativeGuarded += snap.guardedCounts.optional_service;
    }
  }

  return CATEGORY_ORDER.map((cat) => bucket[cat]);
};

export const buildCumulativeFilterTrendChartData = (
  prefs: HomeOfficeExclusionPrefs,
  range: StatsRangeFilter = 'all'
): CumulativeFilterTrendDatum[] => {
  const history = filterStatsByRange(prefs.filterStatsHistory || [], range);
  let runDev = 0;
  let runCache = 0;
  let runPerf = 0;
  let runOpt = 0;
  let runGuarded = 0;

  return history.map((snap) => {
    runDev += snap.counts.dev_diag;
    runCache += snap.counts.cache_cleanup;
    runPerf += snap.counts.perf_tuning;
    runOpt += snap.counts.optional_service;
    const scanGuarded = snap.totalGuarded || 0;
    runGuarded += scanGuarded;
    return {
      scanId: snap.scanId,
      label: snap.label,
      recordedAt: snap.recordedAt,
      dev_diag: runDev,
      cache_cleanup: runCache,
      perf_tuning: runPerf,
      optional_service: runOpt,
      totalCumulative: runDev + runCache + runPerf + runOpt,
      scanFiltered: snap.totalFiltered,
      guardedCumulative: runGuarded,
      scanGuarded
    };
  });
};

export const buildTopFilteredItemsChartData = (
  prefs: HomeOfficeExclusionPrefs,
  reportIssues: ScanIssue[] = [],
  range: StatsRangeFilter = 'all',
  limit = 10
): TopFilteredItemDatum[] => {
  const scopedHistory = filterStatsByRange(prefs.filterStatsHistory || [], range);
  const cumulativeMap = new Map<string, number>();
  const currentMap = new Map<string, number>();

  for (const snap of scopedHistory) {
    if (!snap.itemCounts) continue;
    for (const [id, count] of Object.entries(snap.itemCounts)) {
      if (count > 0) {
        cumulativeMap.set(id, (cumulativeMap.get(id) || 0) + count);
      }
    }
  }

  const activeExcludedIds = getEffectiveHomeOfficeExcludedIds(prefs);
  for (const issue of reportIssues) {
    const decision = evaluateHomeOfficeIssueExclusion(issue, reportIssues, prefs, activeExcludedIds);
    if (!decision.excluded) continue;
    const meta = getHomeOfficeExclusionDisplayMeta(issue.id, prefs);
    const id = meta?.id || issue.id;
    currentMap.set(id, (currentMap.get(id) || 0) + 1);
    if (!cumulativeMap.has(id)) {
      cumulativeMap.set(id, 0);
    }
  }

  const rows: TopFilteredItemDatum[] = [];
  for (const [id, count] of cumulativeMap.entries()) {
    const currentScanCount = currentMap.get(id) || 0;
    const effectiveTotal = Math.max(count, currentScanCount);
    if (effectiveTotal <= 0) continue;
    const meta = getHomeOfficeExclusionDisplayMeta(id, prefs);
    rows.push({
      id,
      nameKo: meta?.titleKo || id,
      nameEn: meta?.titleEn || id,
      category: meta?.category || 'optional_service',
      count: effectiveTotal,
      currentScanCount
    });
  }

  rows.sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
  return rows.slice(0, Math.max(1, limit));
};

const escapeStatsCsvCell = (raw: unknown): string => {
  let s = String(raw ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
};

export const formatExceptionStatsCsv = (
  prefs: HomeOfficeExclusionPrefs,
  reportIssues: ScanIssue[] = [],
  range: StatsRangeFilter = 'all',
  isKo = true
): string => {
  const breakdown = buildCategoryRuleBreakdownChartData(prefs, reportIssues, range);
  const topItems = buildTopFilteredItemsChartData(prefs, reportIssues, range, 10);
  const trend = buildCumulativeFilterTrendChartData(prefs, range);

  const lines: string[] = [];
  lines.push(
    (isKo
      ? ['섹션', '카테고리/항목ID', '이름', '기본 활성', '자동 등록', '사용자 추가', '현재 제외', '누적 필터링', '자동 보호(Auto-Guard)']
      : ['Section', 'Category/ID', 'Name', 'Built-in', 'Auto', 'Manual', 'This Scan', 'Cumulative', 'Auto-Guard'])
      .map(escapeStatsCsvCell)
      .join(',')
  );
  for (const row of breakdown) {
    lines.push(
      [
        isKo ? '카테고리 요약' : 'Category',
        row.category,
        isKo ? row.nameKo : row.nameEn,
        row.builtin,
        row.auto,
        row.manual,
        row.filteredNow,
        row.cumulativeFiltered,
        row.cumulativeGuarded
      ]
        .map(escapeStatsCsvCell)
        .join(',')
    );
  }
  for (const item of topItems) {
    lines.push(
      [
        isKo ? 'TOP10 오탐지' : 'Top10 Item',
        item.id,
        isKo ? item.nameKo : item.nameEn,
        '',
        '',
        '',
        item.currentScanCount,
        item.count,
        ''
      ]
        .map(escapeStatsCsvCell)
        .join(',')
    );
  }
  for (const pt of trend) {
    lines.push(
      [
        isKo ? '회차별 누적' : 'Trend',
        pt.scanId,
        pt.label,
        '',
        '',
        '',
        pt.scanFiltered,
        pt.totalCumulative,
        pt.guardedCumulative
      ]
        .map(escapeStatsCsvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
};

export const exportHomeOfficeSyncBundle = (
  prefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs(),
  sourceLabel?: string
): HomeOfficeSyncBundle => ({
  schemaVersion: 1,
  profile: prefs.profile,
  autoRegisterHighFp: prefs.autoRegisterHighFp !== false,
  enabledIds: sanitizeIdArray(prefs.enabledIds),
  disabledIds: sanitizeIdArray(prefs.disabledIds),
  autoRegisteredIds: sanitizeIdArray(prefs.autoRegisteredIds),
  autoRegisteredMeta: sanitizeAutoRegisteredMeta(
    prefs.autoRegisteredMeta,
    sanitizeIdArray(prefs.autoRegisteredIds)
  ),
  customEntries: sanitizeCustomEntries(prefs.customEntries),
  filterStatsHistory: sanitizeFilterStatsHistory(prefs.filterStatsHistory),
  updatedAt: prefs.updatedAt || new Date().toISOString(),
  sourceLabel: sourceLabel ? sourceLabel.trim().slice(0, 60) : undefined
});

export const mergeSyncedHomeOfficePayload = (
  remotePayload: Partial<HomeOfficeSyncBundle> | null | undefined,
  mode: 'merge' | 'replace' = 'merge',
  prefsOverride?: HomeOfficeExclusionPrefs
): { prefs: HomeOfficeExclusionPrefs; addedManualCount: number; addedStatsCount: number } => {
  const local = prefsOverride ?? loadHomeOfficeExclusionPrefs();
  if (!remotePayload || typeof remotePayload !== 'object') {
    return { prefs: local, addedManualCount: 0, addedStatsCount: 0 };
  }

  const remoteCustom = sanitizeCustomEntries(remotePayload.customEntries);
  const remoteHistory = sanitizeFilterStatsHistory(remotePayload.filterStatsHistory);
  const remoteAutoIds = sanitizeIdArray(remotePayload.autoRegisteredIds);
  const remoteAutoMeta = sanitizeAutoRegisteredMeta(remotePayload.autoRegisteredMeta, remoteAutoIds);

  if (mode === 'replace') {
    const nextPrefs = saveHomeOfficeExclusionPrefs({
      profile:
        remotePayload.profile === 'home_office' || remotePayload.profile === 'home'
          ? remotePayload.profile
          : 'off',
      autoRegisterHighFp:
        typeof remotePayload.autoRegisterHighFp === 'boolean'
          ? remotePayload.autoRegisterHighFp
          : true,
      enabledIds: sanitizeIdArray(remotePayload.enabledIds),
      disabledIds: sanitizeIdArray(remotePayload.disabledIds),
      autoRegisteredIds: remoteAutoIds,
      autoRegisteredMeta: remoteAutoMeta,
      customEntries: remoteCustom,
      filterStatsHistory: remoteHistory,
      updatedAt: new Date().toISOString()
    });
    return {
      prefs: nextPrefs,
      addedManualCount: remoteCustom.length,
      addedStatsCount: remoteHistory.length
    };
  }

  // Merge mode: preserve local items, add missing remote custom/auto entries & stats by scanId
  const localCustomMap = new Map((local.customEntries || []).map((c) => [c.id.toLowerCase(), c]));
  let addedManualCount = 0;
  for (const rc of remoteCustom) {
    const key = rc.id.toLowerCase();
    if (!localCustomMap.has(key)) {
      localCustomMap.set(key, rc);
      addedManualCount += 1;
    }
  }

  const mergedAutoIds = Array.from(new Set([...(local.autoRegisteredIds || []), ...remoteAutoIds]));
  const mergedAutoMeta: Record<string, HomeOfficeAutoRegisteredMeta> = {
    ...remoteAutoMeta,
    ...(local.autoRegisteredMeta || {})
  };

  const localScanIds = new Set((local.filterStatsHistory || []).map((s) => s.scanId));
  const mergedHistory = [...(local.filterStatsHistory || [])];
  let addedStatsCount = 0;
  for (const rs of remoteHistory) {
    if (!localScanIds.has(rs.scanId)) {
      mergedHistory.push(rs);
      localScanIds.add(rs.scanId);
      addedStatsCount += 1;
    }
  }
  mergedHistory.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

  const mergedEnabled = Array.from(
    new Set([...(local.enabledIds || []), ...sanitizeIdArray(remotePayload.enabledIds)])
  );
  const mergedDisabled = Array.from(
    new Set([...(local.disabledIds || []), ...sanitizeIdArray(remotePayload.disabledIds)])
  ).filter((id) => !mergedEnabled.includes(id));

  const nextPrefs = saveHomeOfficeExclusionPrefs({
    ...local,
    profile:
      local.profile === 'off' &&
      (remotePayload.profile === 'home_office' || remotePayload.profile === 'home')
        ? remotePayload.profile
        : local.profile,
    enabledIds: mergedEnabled,
    disabledIds: mergedDisabled,
    autoRegisteredIds: mergedAutoIds,
    autoRegisteredMeta: mergedAutoMeta,
    customEntries: Array.from(localCustomMap.values()).slice(0, MAX_CUSTOM_EXCLUSION_ENTRIES),
    filterStatsHistory: mergedHistory.slice(-MAX_FILTER_STATS_HISTORY),
    updatedAt: new Date().toISOString()
  });

  return { prefs: nextPrefs, addedManualCount, addedStatsCount };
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

export const setAutoRegisterHighFp = (enabled: boolean): HomeOfficeExclusionPrefs => {
  const current = loadHomeOfficeExclusionPrefs();
  return saveHomeOfficeExclusionPrefs({
    ...current,
    autoRegisterHighFp: enabled
  });
};

export const clearAutoRegisteredExceptions = (): HomeOfficeExclusionPrefs => {
  const current = loadHomeOfficeExclusionPrefs();
  return saveHomeOfficeExclusionPrefs({
    ...current,
    autoRegisteredIds: [],
    autoRegisteredMeta: {}
  });
};

/**
 * Removes a single auto-registered item from autoRegisteredIds/meta and ensures
 * it stays opted out (disabled) so auto-registration does not re-add it on next render.
 */
export const removeAutoRegisteredException = (issueId: string): HomeOfficeExclusionPrefs => {
  const entry = ENTRY_BY_ID.get(issueId);
  const current = loadHomeOfficeExclusionPrefs();
  if (!entry) return current;

  const nextAutoIds = (current.autoRegisteredIds || []).filter((id) => id !== entry.id);
  const nextMeta = { ...(current.autoRegisteredMeta || {}) };
  delete nextMeta[entry.id];

  const baseEnabled = isEntryExcludedByProfile(entry, current.profile);
  const enabledSet = new Set(current.enabledIds);
  const disabledSet = new Set(current.disabledIds);
  enabledSet.delete(entry.id);
  if (baseEnabled) {
    disabledSet.add(entry.id);
  }

  return saveHomeOfficeExclusionPrefs({
    ...current,
    enabledIds: Array.from(enabledSet),
    disabledIds: Array.from(disabledSet),
    autoRegisteredIds: nextAutoIds,
    autoRegisteredMeta: nextMeta
  });
};

export interface AddCustomExclusionInput {
  id: string;
  title: string;
  category?: HomeOfficeExclusionCategory;
  scope?: HomeOfficeExclusionScope;
  domain?: ScanDomainId;
  reason?: string;
}

export interface AddCustomExclusionResult {
  ok: boolean;
  errorCode?:
    | 'invalid_id'
    | 'empty_title'
    | 'protected_critical'
    | 'duplicate_builtin'
    | 'duplicate_custom'
    | 'limit_reached';
  prefs: HomeOfficeExclusionPrefs;
  entry?: HomeOfficeCustomExclusionEntry;
}

export const addCustomExclusionEntry = (
  input: AddCustomExclusionInput,
  prefsOverride?: HomeOfficeExclusionPrefs
): AddCustomExclusionResult => {
  const current = prefsOverride ?? loadHomeOfficeExclusionPrefs();
  const id = (input.id || '').trim();
  const title = (input.title || '').trim();

  if (!CUSTOM_ID_PATTERN.test(id)) {
    return { ok: false, errorCode: 'invalid_id', prefs: current };
  }
  if (!title) {
    return { ok: false, errorCode: 'empty_title', prefs: current };
  }
  if (isProtectedCriticalIssueId(id)) {
    return { ok: false, errorCode: 'protected_critical', prefs: current };
  }
  if (ENTRY_BY_ID.has(id)) {
    return { ok: false, errorCode: 'duplicate_builtin', prefs: current };
  }

  const existing = current.customEntries || [];
  if (existing.some((e) => e.id.toLowerCase() === id.toLowerCase())) {
    return { ok: false, errorCode: 'duplicate_custom', prefs: current };
  }
  if (existing.length >= MAX_CUSTOM_EXCLUSION_ENTRIES) {
    return { ok: false, errorCode: 'limit_reached', prefs: current };
  }

  const newEntry: HomeOfficeCustomExclusionEntry = {
    id,
    title: title.slice(0, 120),
    category:
      input.category && VALID_CATEGORIES.has(input.category)
        ? input.category
        : 'optional_service',
    scope: input.scope === 'home' ? 'home' : 'both',
    domain: input.domain && VALID_DOMAINS.has(input.domain) ? input.domain : undefined,
    reason:
      input.reason && input.reason.trim().length > 0
        ? input.reason.trim().slice(0, 300)
        : undefined,
    addedAt: new Date().toISOString(),
    source: 'manual'
  };

  const saved = saveHomeOfficeExclusionPrefs({
    ...current,
    customEntries: [newEntry, ...existing]
  });

  return { ok: true, prefs: saved, entry: newEntry };
};

export const removeCustomExclusionEntry = (
  id: string,
  prefsOverride?: HomeOfficeExclusionPrefs
): HomeOfficeExclusionPrefs => {
  const current = prefsOverride ?? loadHomeOfficeExclusionPrefs();
  const target = id.trim();
  const nextCustom = (current.customEntries || []).filter((e) => e.id !== target);
  if (nextCustom.length === (current.customEntries || []).length) {
    return current;
  }
  return saveHomeOfficeExclusionPrefs({
    ...current,
    customEntries: nextCustom
  });
};

export interface DetectableExceptionIssue {
  id: string;
  titleKo: string;
  titleEn?: string;
  domain?: ScanDomainId;
  evidenceKo?: string;
  evidenceEn?: string;
  severity?: 'critical' | 'warning' | 'info' | string;
  policyLocked?: boolean;
}

export interface RegisterDetectedIssueResult {
  ok: boolean;
  mode?: 'added_manual' | 'enabled_builtin';
  errorCode?:
    | 'invalid_id'
    | 'empty_title'
    | 'protected_critical'
    | 'policy_locked'
    | 'duplicate_custom'
    | 'limit_reached';
  prefs: HomeOfficeExclusionPrefs;
  entryId?: string;
  entry?: HomeOfficeCustomExclusionEntry;
}

export const inferExclusionCategoryFromDomain = (
  domain?: ScanDomainId
): HomeOfficeExclusionCategory => {
  switch (domain) {
    case 'bsod_driver':
    case 'update_store':
      return 'dev_diag';
    case 'perf_power':
      return 'perf_tuning';
    case 'integrity_disk':
    case 'apps_runtime':
      return 'cache_cleanup';
    default:
      return 'optional_service';
  }
};

export const enableBuiltinExclusionRule = (
  issueId: string,
  prefsOverride?: HomeOfficeExclusionPrefs
): { ok: boolean; prefs: HomeOfficeExclusionPrefs; entryId?: string } => {
  const entry = ENTRY_BY_ID.get((issueId || '').trim());
  const current = prefsOverride ?? loadHomeOfficeExclusionPrefs();
  if (!entry) return { ok: false, prefs: current };

  const baseEnabled = isEntryExcludedByProfile(entry, current.profile);
  const enabledSet = new Set(current.enabledIds);
  const disabledSet = new Set(current.disabledIds);
  disabledSet.delete(entry.id);
  if (!baseEnabled) {
    enabledSet.add(entry.id);
  }
  const saved = saveHomeOfficeExclusionPrefs({
    ...current,
    enabledIds: Array.from(enabledSet),
    disabledIds: Array.from(disabledSet)
  });
  return { ok: true, prefs: saved, entryId: entry.id };
};

export const registerDetectedIssueAsManualException = (
  issue: DetectableExceptionIssue,
  options?: {
    isKo?: boolean;
    scope?: HomeOfficeExclusionScope;
    category?: HomeOfficeExclusionCategory;
  },
  prefsOverride?: HomeOfficeExclusionPrefs
): RegisterDetectedIssueResult => {
  const current = prefsOverride ?? loadHomeOfficeExclusionPrefs();
  const id = (issue.id || '').trim();
  if (!CUSTOM_ID_PATTERN.test(id)) {
    return { ok: false, errorCode: 'invalid_id', prefs: current };
  }
  if (issue.policyLocked) {
    return { ok: false, errorCode: 'policy_locked', prefs: current };
  }
  if (issue.severity === 'critical' || isProtectedCriticalIssueId(id)) {
    return { ok: false, errorCode: 'protected_critical', prefs: current };
  }

  const builtin = ENTRY_BY_ID.get(id);
  if (builtin) {
    const enabled = enableBuiltinExclusionRule(builtin.id, current);
    return {
      ok: enabled.ok,
      mode: 'enabled_builtin',
      prefs: enabled.prefs,
      entryId: builtin.id
    };
  }

  const isKo = options?.isKo !== false;
  const title = (isKo ? issue.titleKo || issue.titleEn || '' : issue.titleEn || issue.titleKo || '').trim();
  if (!title) {
    return { ok: false, errorCode: 'empty_title', prefs: current };
  }

  const evidence = (
    isKo ? issue.evidenceKo || issue.evidenceEn || '' : issue.evidenceEn || issue.evidenceKo || ''
  ).trim();
  const reason = evidence
    ? (isKo
        ? `발견된 오류 원클릭 수동등록 (${evidence})`
        : `One-click manual exclusion (${evidence})`
      ).slice(0, 300)
    : isKo
    ? '발견된 오류에서 사용자가 원클릭으로 수동 등록한 예외 항목입니다.'
    : 'Manually registered via one-click exclusion from detected errors.';

  const res = addCustomExclusionEntry(
    {
      id,
      title: title.slice(0, 120),
      category: options?.category ?? inferExclusionCategoryFromDomain(issue.domain),
      scope: options?.scope ?? 'both',
      domain: issue.domain,
      reason
    },
    current
  );

  if (!res.ok) {
    return {
      ok: false,
      errorCode: res.errorCode === 'duplicate_builtin' ? 'invalid_id' : res.errorCode,
      prefs: res.prefs
    };
  }

  return {
    ok: true,
    mode: 'added_manual',
    prefs: res.prefs,
    entryId: res.entry?.id,
    entry: res.entry
  };
};

export const registerDetectedIssuesBatch = (
  issues: DetectableExceptionIssue[],
  options?: {
    isKo?: boolean;
    scope?: HomeOfficeExclusionScope;
  },
  prefsOverride?: HomeOfficeExclusionPrefs
): {
  addedCount: number;
  enabledBuiltinCount: number;
  skippedCount: number;
  prefs: HomeOfficeExclusionPrefs;
} => {
  let workingPrefs = prefsOverride ?? loadHomeOfficeExclusionPrefs();
  let addedCount = 0;
  let enabledBuiltinCount = 0;
  let skippedCount = 0;

  for (const issue of issues) {
    const res = registerDetectedIssueAsManualException(issue, options, workingPrefs);
    workingPrefs = res.prefs;
    if (res.ok) {
      if (res.mode === 'enabled_builtin') enabledBuiltinCount++;
      else addedCount++;
    } else {
      skippedCount++;
    }
  }

  return { addedCount, enabledBuiltinCount, skippedCount, prefs: workingPrefs };
};


export const clearCustomExclusionEntries = (
  prefsOverride?: HomeOfficeExclusionPrefs
): HomeOfficeExclusionPrefs => {
  const current = prefsOverride ?? loadHomeOfficeExclusionPrefs();
  if ((current.customEntries || []).length === 0) return current;
  return saveHomeOfficeExclusionPrefs({
    ...current,
    customEntries: []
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
  for (const custom of prefs.customEntries || []) {
    if (!isProtectedCriticalIssueId(custom.id)) {
      result.add(custom.id);
    }
  }
  return result;
};

export const isIssueExcludedByHomeOffice = (
  issueId: string,
  prefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): boolean => {
  const hasCustom = Boolean(prefs.customEntries?.some((e) => e.id === issueId));
  if (!ENTRY_BY_ID.has(issueId) && !hasCustom) return false;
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
    const custom = getCustomExclusionById(issue.id, prefs);
    if (custom && !isProtectedCriticalIssueId(issue.id)) {
      const activeExcludedIds = precomputedExcludedIds ?? getEffectiveHomeOfficeExcludedIds(prefs);
      if (activeExcludedIds.has(issue.id)) {
        return { excluded: true, blockedByGuard: false };
      }
    }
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

    if (guard.keepWhenEvidenceIncludes && guard.keepWhenEvidenceIncludes.length > 0) {
      const evidenceHay = `${issue.evidenceKo || ''} ${issue.evidenceEn || ''}`.toLowerCase();
      for (const token of guard.keepWhenEvidenceIncludes) {
        if (token && evidenceHay.includes(token.toLowerCase())) {
          return {
            excluded: false,
            blockedByGuard: true,
            guardReasonKo: `실제 위험 근거(${token}) 감지로 자동 유지됨`,
            guardReasonEn: `Kept visible due to risk evidence (${token})`
          };
        }
      }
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

export interface AutoRegisterResult {
  prefs: HomeOfficeExclusionPrefs;
  newlyRegisteredIds: string[];
  skippedGuardedIds: string[];
}

/**
 * Automatically registers newly detected, unguarded high-false-positive items
 * matching the active Home/Office profile into the persisted exception list.
 * Respects user manual opt-outs (disabledIds), policyLocked, and Auto-Guard rules.
 */
export const autoRegisterFalsePositiveExceptions = (
  issues: ScanIssue[],
  prefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): AutoRegisterResult => {
  if (prefs.profile === 'off' || prefs.autoRegisterHighFp === false || issues.length === 0) {
    return { prefs, newlyRegisteredIds: [], skippedGuardedIds: [] };
  }

  const disabledSet = new Set(prefs.disabledIds);
  const existingAutoSet = new Set(prefs.autoRegisteredIds || []);
  const nextMeta: Record<string, HomeOfficeAutoRegisteredMeta> = {
    ...(prefs.autoRegisteredMeta || {})
  };
  const activeExcludedIds = getEffectiveHomeOfficeExcludedIds(prefs);
  const newlyRegisteredIds: string[] = [];
  const skippedGuardedIds: string[] = [];
  const nowIso = new Date().toISOString();

  for (const issue of issues) {
    const entry = ENTRY_BY_ID.get(issue.id);
    if (!entry || !entry.isHighFalsePositive) continue;
    if (!isEntryExcludedByProfile(entry, prefs.profile)) continue;
    if (disabledSet.has(entry.id) || issue.policyLocked) continue;

    const decision = evaluateHomeOfficeIssueExclusion(issue, issues, prefs, activeExcludedIds);
    if (decision.blockedByGuard) {
      skippedGuardedIds.push(entry.id);
      continue;
    }
    if (!decision.excluded) continue;

    if (!existingAutoSet.has(entry.id)) {
      existingAutoSet.add(entry.id);
      nextMeta[entry.id] = { registeredAt: nowIso, lastSeenId: issue.id };
      newlyRegisteredIds.push(entry.id);
    }
  }

  if (newlyRegisteredIds.length === 0) {
    return { prefs, newlyRegisteredIds, skippedGuardedIds };
  }

  const saved = saveHomeOfficeExclusionPrefs({
    ...prefs,
    autoRegisteredIds: Array.from(existingAutoSet),
    autoRegisteredMeta: nextMeta
  });
  return { prefs: saved, newlyRegisteredIds, skippedGuardedIds };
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
    const meta = getHomeOfficeExclusionDisplayMeta(issue.id, prefs);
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
