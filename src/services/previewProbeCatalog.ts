import type { ScanDepth, ScanDomainId, ScanIssue } from '@/services/windowsAutoScanner';
import { EXTENDED_LOG_PREVIEW_SPECS } from '@/services/windowsLogDiagnosticsService';

// Preview simulation probes (full parity across all 8 domains: 110 deep / 49 quick)
export interface PreviewProbeSpec {
  domain: ScanDomainId;
  checkId: string;
  labelKo: string;
  labelEn: string;
  healthyMeasuredKo: string;
  healthyMeasuredEn: string;
  deepOnly?: boolean;
  issue?: ScanIssue;
}

export const PREVIEW_PROBE_SPECS: PreviewProbeSpec[] = [
  // update_store (9 checks)
  {
    domain: 'update_store',
    checkId: 'chk_wu_svc',
    labelKo: 'Windows Update 서비스 (wuauserv)',
    labelEn: 'Windows Update Service (wuauserv)',
    healthyMeasuredKo: 'Running (Manual)',
    healthyMeasuredEn: 'Running (Manual)'
  },
  {
    domain: 'update_store',
    checkId: 'chk_wu_policy',
    labelKo: '업데이트 그룹 정책 잠금 (WSUS/AU)',
    labelEn: 'Windows Update Policy Lock',
    healthyMeasuredKo: '정상 (잠금 없음)',
    healthyMeasuredEn: 'Unlocked'
  },
  {
    domain: 'update_store',
    checkId: 'chk_bits_queue',
    labelKo: 'BITS 백그라운드 전송 큐',
    labelEn: 'BITS Transfer Queue',
    healthyMeasuredKo: '오류 작업 0건',
    healthyMeasuredEn: '0 stalled jobs',
    issue: {
      id: 'sim_wu_bits',
      domain: 'update_store',
      severity: 'warning',
      titleKo: '대기 오류 상태의 Windows Update 전송(BITS) 작업 2건 발견',
      titleEn: '2 stalled BITS Windows Update transfer jobs detected',
      evidenceKo: 'BITS 큐 오류 상태 감지 · SoftwareDistribution 캐시 재정비 권장',
      evidenceEn: 'BITS queue transient error state · Cache cleanup recommended',
      impactKo: '업데이트 다운로드가 0%에서 멈추거나 반복 실패하는 원인이 됩니다.',
      impactEn: 'Causes Windows Update downloads to stall at 0%.',
      recommendedFixKey: 'clearBitsQueue',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 4
    }
  },
  {
    domain: 'update_store',
    checkId: 'chk_crypt_svc',
    labelKo: '암호화 서명 및 Catroot2 서비스 (CryptSvc)',
    labelEn: 'Cryptographic Signatures Service (CryptSvc)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'update_store',
    checkId: 'chk_wu_cache',
    labelKo: 'SoftwareDistribution 다운로드 캐시',
    labelEn: 'Windows Update Download Cache',
    healthyMeasuredKo: '142.0 MB',
    healthyMeasuredEn: '142.0 MB'
  },
  {
    domain: 'update_store',
    checkId: 'chk_wu_client_errors',
    labelKo: 'Windows Update 실패 오류 코드 (0x800...)',
    labelEn: 'Windows Update Failure Codes (0x800...)',
    healthyMeasuredKo: '최근 실패 코드 없음',
    healthyMeasuredEn: 'No recent update errors',
    issue: {
      id: 'sim_wu_client_error_codes',
      domain: 'update_store',
      severity: 'warning',
      titleKo: 'Windows Update 실패 오류 코드(0x80070002) 감지됨',
      titleEn: 'Windows Update failure error code 0x80070002 detected',
      evidenceKo: 'WindowsUpdateClient 실패 2건 · 누적 업데이트 패키지 파일 누락/캐시 손상',
      evidenceEn: '2 WindowsUpdateClient failures (0x80070002) · Corrupted update download cache',
      impactKo: 'SoftwareDistribution 캐시 손상으로 누적 업데이트 설치가 반복 실패합니다.',
      impactEn: 'Corrupted update cache repeatedly blocks Windows cumulative updates.',
      recommendedFixKey: 'clearWUCache',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 6
    }
  },
  {
    domain: 'update_store',
    checkId: 'chk_msi_lock',
    labelKo: 'Windows Installer 잠금 프로세스 (msiexec)',
    labelEn: 'Windows Installer Process Lock',
    healthyMeasuredKo: '잠금 없음',
    healthyMeasuredEn: 'Clear'
  },
  {
    domain: 'update_store',
    checkId: 'chk_wu_time_sync',
    labelKo: 'Windows 시간 동기화 (W32Time · TLS 인증)',
    labelEn: 'Windows Time Sync (W32Time · TLS)',
    healthyMeasuredKo: '정상 (NTP)',
    healthyMeasuredEn: 'Synced (NTP)'
  },
  {
    domain: 'update_store',
    checkId: 'chk_do_cache',
    labelKo: '배달 최적화(DO) P2P 캐시 (심층)',
    labelEn: 'Delivery Optimization Cache (Deep)',
    healthyMeasuredKo: '12.4 MB',
    healthyMeasuredEn: '12.4 MB',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_store_cache',
    labelKo: 'Microsoft Store 로컬 캐시 (심층)',
    labelEn: 'Microsoft Store LocalCache (Deep)',
    healthyMeasuredKo: '18.2 MB',
    healthyMeasuredEn: '18.2 MB',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_cbs_panther_logs',
    labelKo: 'CBS · Panther 업그레이드 오류 로그 (심층)',
    labelEn: 'CBS.log & Panther Upgrade Error Logs (Deep)',
    healthyMeasuredKo: '오류 기록 없음',
    healthyMeasuredEn: 'No servicing errors',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_recent_hotfixes',
    labelKo: '최근 설치된 Windows 업데이트 (KB 이력, 심층)',
    labelEn: 'Recent Installed Windows KB Hotfixes (Deep)',
    healthyMeasuredKo: 'KB5046633 (2026-11-12) 외 2건',
    healthyMeasuredEn: 'KB5046633 (2026-11-12) + 2',
    deepOnly: true
  },
  {
    domain: 'update_store',
    checkId: 'chk_efi_esp_space',
    labelKo: 'EFI 시스템 파티션(ESP) 여유 공간 (심층)',
    labelEn: 'EFI System Partition (ESP) Free Space (Deep)',
    healthyMeasuredKo: '64.5 MB 여유',
    healthyMeasuredEn: '64.5 MB free',
    deepOnly: true
  },

  // network_dns (6 checks)
  {
    domain: 'network_dns',
    checkId: 'chk_nlasvc',
    labelKo: '네트워크 위치 인식 · DHCP 클라이언트',
    labelEn: 'Network Location Awareness & DHCP',
    healthyMeasuredKo: 'NlaSvc=Running · Dhcp=Running',
    healthyMeasuredEn: 'NlaSvc=Running · Dhcp=Running'
  },
  {
    domain: 'network_dns',
    checkId: 'chk_winhttp_proxy',
    labelKo: 'WinHTTP 시스템 프록시 경로',
    labelEn: 'WinHTTP System Proxy',
    healthyMeasuredKo: '직접 액세스(Direct)',
    healthyMeasuredEn: 'Direct access'
  },
  {
    domain: 'network_dns',
    checkId: 'chk_dns_query',
    labelKo: '외부 DNS 이름 해석 (dns.msftncsi.com)',
    labelEn: 'External DNS Resolution',
    healthyMeasuredKo: '정상 응답 (14ms)',
    healthyMeasuredEn: 'Resolved OK (14ms)',
    issue: {
      id: 'sim_dns_stale',
      domain: 'network_dns',
      severity: 'warning',
      titleKo: 'DNS 확인자 캐시 지연 및 네트워크 아이콘 응답 저하',
      titleEn: 'Stale DNS resolver cache & delayed NLA network check',
      evidenceKo: 'Dnscache 응답 지연(>220ms) 감지 — DNS 캐시 초기화로 즉시 개선 가능',
      evidenceEn: 'Dnscache resolution delay (>220ms) — flushDNS resolves immediately',
      impactKo: '브라우저 페이지 열림 지연 및 일부 앱의 연결 시간 초과가 발생할 수 있습니다.',
      impactEn: 'Slows down web page loads and causes app connection timeouts.',
      recommendedFixKey: 'flushDNS',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 4
    }
  },
  {
    domain: 'network_dns',
    checkId: 'chk_wlansvc',
    labelKo: 'Wi-Fi 무선 자동 구성 (WlanSvc)',
    labelEn: 'WLAN AutoConfig (WlanSvc)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'network_dns',
    checkId: 'chk_gateway_ping',
    labelKo: '기본 게이트웨이 통신 및 지연 시간',
    labelEn: 'Default Gateway Connectivity & Latency',
    healthyMeasuredKo: '192.168.0.1 (1 ms)',
    healthyMeasuredEn: '192.168.0.1 (1 ms)'
  },
  {
    domain: 'network_dns',
    checkId: 'chk_hosts_file',
    labelKo: 'Hosts 파일 변조 여부 (심층)',
    labelEn: 'Hosts File Integrity (Deep)',
    healthyMeasuredKo: '사용자 매핑 0줄',
    healthyMeasuredEn: '0 active host rules',
    deepOnly: true
  },
  {
    domain: 'network_dns',
    checkId: 'chk_net_adapter_err',
    labelKo: '네트워크 어댑터 · NDIS 드라이버 오류 (심층)',
    labelEn: 'Network Adapter & NDIS Driver Errors (Deep)',
    healthyMeasuredKo: '0건 (안정)',
    healthyMeasuredEn: '0 errors',
    deepOnly: true
  },
  {
    domain: 'network_dns',
    checkId: 'chk_net_profile',
    labelKo: '네트워크 프로필(Public/Private) 충돌 및 누적 (심층)',
    labelEn: 'Network Profile Category & Bloat (Deep)',
    healthyMeasuredKo: '정상 · 저장 프로필 2개',
    healthyMeasuredEn: 'Clean · 2 saved profiles',
    deepOnly: true
  },
  {
    domain: 'network_dns',
    checkId: 'chk_dns_servers_and_tcp',
    labelKo: '활성 DNS 서버 · TCP 자동 튜닝 수준 (심층)',
    labelEn: 'Active DNS Servers & TCP Auto-Tuning (Deep)',
    healthyMeasuredKo: '1.1.1.1, 8.8.8.8 · TCP normal',
    healthyMeasuredEn: '1.1.1.1, 8.8.8.8 · TCP normal',
    deepOnly: true
  },

  // bsod_driver (9 checks)
  {
    domain: 'bsod_driver',
    checkId: 'chk_bsod_stop_codes',
    labelKo: 'BSOD 블루스크린 스톱 코드 분석 (BugCheck · Minidump)',
    labelEn: 'BSOD BugCheck & Minidump Stop Code Inspection',
    healthyMeasuredKo: '감지된 코드 없음 (정상)',
    healthyMeasuredEn: 'No stop codes (Clean)',
    issue: {
      id: 'bsod_code_0x00000116',
      domain: 'bsod_driver',
      severity: 'critical',
      titleKo: '블루스크린(BSOD) 코드 감지: 0x00000116 (VIDEO_TDR_FAILURE)',
      titleEn: 'BSOD Stop Code detected: 0x00000116 (VIDEO_TDR_FAILURE)',
      evidenceKo: 'BugCheck 1001 (최근 기록) · 인수: 0xffffd18a..., 0xfffff803... · GPU 드라이버 타임아웃',
      evidenceEn: 'BugCheck 1001 (Recent) · Params: 0xffffd18a..., 0xfffff803... · GPU TDR timeout',
      impactKo: 'GPU 디스플레이 드라이버 응답 지연 후 타임아웃 복구(TDR) 실패. TdrDelay 타임아웃 가드 보정(절전/복귀 버그 해결) 및 GPU 캐시 정리를 권장합니다.',
      impactEn: 'Display driver failed to respond and GPU TDR recovery timed out. Apply TdrDelay guard (Sleep-Wake fix) and refresh GPU drivers.',
      recommendedFixKey: 'fixSleepWakeBug',
      needsReboot: true,
      safeToBatch: false,
      estimatedSec: 5
    }
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_driver_lke',
    labelKo: '커널 드라이버 라이브 오류 (LiveKernelEvent 141/117/144)',
    labelEn: 'Kernel Driver LiveKernelEvent (141/117/144)',
    healthyMeasuredKo: '감지된 오류 없음',
    healthyMeasuredEn: 'No LiveKernelEvent faults',
    issue: {
      id: 'sim_driver_lke',
      domain: 'bsod_driver',
      severity: 'warning',
      titleKo: '드라이버 커널 응답 지연 오류(LiveKernelEvent 141 · 2건) 감지',
      titleEn: 'Hardware driver timeout (LiveKernelEvent 141, 2x) detected',
      evidenceKo: '최근 14일 LiveKernelEvent 141 (GPU/디스플레이 TDR 타임아웃) 2회 기록',
      evidenceEn: '2 LiveKernelEvent 141 (GPU TDR) records in last 14 days',
      impactKo: '화면 깜빡임·블랙스크린·게임 중 프리징을 유발하므로 GPU 셰이더 캐시 및 드라이버 정비가 필요합니다.',
      impactEn: 'Causes brief black screens and GPU hangs; clear DirectX cache and refresh GPU driver.',
      recommendedFixKey: 'clearDirectXCache',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 5
    }
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_pnp_errors',
    labelKo: '장치 관리자 PnP 드라이버 오류',
    labelEn: 'PnP Device Driver Errors',
    healthyMeasuredKo: '오류 장치 0개',
    healthyMeasuredEn: '0 errors',
    issue: {
      id: 'sim_pnp_driver',
      domain: 'bsod_driver',
      severity: 'warning',
      titleKo: '장치 관리자 PnP 장치 구성 오류 코드(Code 43/28) 1건 감지',
      titleEn: '1 PnP device flagged with driver error code (Code 43/28)',
      evidenceKo: 'Win32_PnPEntity 오류 장치 1건 — 하드웨어 재스캔 필요',
      evidenceEn: '1 Win32_PnPEntity device with ConfigManagerErrorCode != 0',
      impactKo: '연결된 USB 또는 주변 장치가 정상 인식되지 않을 수 있습니다.',
      impactEn: 'Affected hardware peripheral may fail to initialize.',
      recommendedFixKey: 'fixPnP',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 5
    }
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_crash_dumps',
    labelKo: 'BSOD 크래시 메모리 덤프',
    labelEn: 'BSOD Crash Dumps',
    healthyMeasuredKo: '없음 (0 MB)',
    healthyMeasuredEn: 'Clean (0 MB)'
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_bsod_dump_config',
    labelKo: '블루스크린(BSOD) 코드·미니덤프 자동 기록 설정',
    labelEn: 'BSOD Stop Code & Minidump Recording Config',
    healthyMeasuredKo: '소형 메모리 덤프(3) · 정상',
    healthyMeasuredEn: 'Small Minidump (3) · Active'
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_bsod_reboot',
    labelKo: '최근 7일 비정상 종료 · BSOD 이벤트 (심층)',
    labelEn: '7-Day Kernel-Power 41 / BSOD Events (Deep)',
    healthyMeasuredKo: '0회 (안정)',
    healthyMeasuredEn: '0 crashes',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_event_burst',
    labelKo: '최근 24시간 시스템 심각/오류 이벤트 (심층)',
    labelEn: '24h System Critical/Error Events (Deep)',
    healthyMeasuredKo: '2건 (안정 범위)',
    healthyMeasuredEn: '2 events (Normal)',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_driver_sig_policy',
    labelKo: '커널 드라이버 서명 무결성 정책 (심층)',
    labelEn: 'Kernel Driver Signature Policy (Deep)',
    healthyMeasuredKo: '정상 적용됨',
    healthyMeasuredEn: 'Enforced (Secure)',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_whea_hardware',
    labelKo: '하드웨어 오류 경고 (WHEA-Logger · 0x124 전조, 심층)',
    labelEn: 'Hardware WHEA-Logger Faults (0x124 Precursor, Deep)',
    healthyMeasuredKo: '0건 (하드웨어 안정)',
    healthyMeasuredEn: '0 hardware errors',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_livekernel_dumps',
    labelKo: '실시간 커널 덤프 아카이브 (LiveKernelReports, 심층)',
    labelEn: 'LiveKernelReports Watchdog Dumps (Deep)',
    healthyMeasuredKo: '0개 (안정)',
    healthyMeasuredEn: 'Clean',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_setupapi_log',
    labelKo: 'SetupAPI 장치 드라이버 설치 오류 로그 (심층)',
    labelEn: 'SetupAPI Device Driver Install Failures (Deep)',
    healthyMeasuredKo: '실패 기록 없음',
    healthyMeasuredEn: 'Clean',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_pagefile_dump_ready',
    labelKo: '크래시 덤프용 페이지파일 할당 상태 (심층)',
    labelEn: 'Pagefile Crash Dump Readiness (Deep)',
    healthyMeasuredKo: '할당 정상 (덤프 기록 가능)',
    healthyMeasuredEn: 'Ready',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_minifilter_drivers',
    labelKo: '커널 파일시스템 미니필터 드라이버 (fltMC, 심층)',
    labelEn: 'Kernel Filesystem Minifilter Drivers (fltMC, Deep)',
    healthyMeasuredKo: '8개 활성',
    healthyMeasuredEn: '8 loaded',
    deepOnly: true
  },
  {
    domain: 'bsod_driver',
    checkId: 'chk_gpu_driver_status',
    labelKo: '디스플레이 · GPU 컨트롤러 드라이버 상태 (심층)',
    labelEn: 'Display & GPU Driver Status (Deep)',
    healthyMeasuredKo: '정상 (OK)',
    healthyMeasuredEn: 'OK',
    deepOnly: true
  },

  // apps_runtime (5 checks)
  {
    domain: 'apps_runtime',
    checkId: 'chk_app_crashes',
    labelKo: '응용프로그램 충돌 · 응답 없음 (Event 1000/1002/.NET 1026)',
    labelEn: 'Application Crashes & Hangs (Event 1000/1002/1026)',
    healthyMeasuredKo: '최근 7일 충돌 0건',
    healthyMeasuredEn: '0 crashes in 7d',
    issue: {
      id: 'sim_app_crashes',
      domain: 'apps_runtime',
      severity: 'info',
      titleKo: '최근 7일간 앱 충돌·응답 없음(explorer.exe 등 3건) 감지',
      titleEn: '3 recent app crash/hang events (explorer.exe)',
      evidenceKo: 'Application Event 1000 (0xc0000005): explorer.exe (3회)',
      evidenceEn: 'Event 1000 (0xc0000005): explorer.exe (3x)',
      impactKo: '손상된 앱 패키지 캐시나 런타임 등록 오류로 프로그램이 튕기거나 멈출 수 있습니다.',
      impactEn: 'Corrupted app registration or runtime cache can trigger unexpected crashes.',
      recommendedFixKey: 'appRepair',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 8
    }
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_wer_logs',
    labelKo: 'Windows 오류 보고(WER) 아카이브',
    labelEn: 'Windows Error Reporting (WER)',
    healthyMeasuredKo: '4.2 MB',
    healthyMeasuredEn: '4.2 MB'
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_font_cache',
    labelKo: 'Windows 글꼴 캐시 서비스 (FontCache)',
    labelEn: 'Windows Font Cache Service',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_start_pkg',
    labelKo: '시작 메뉴 셸 경험 패키지 (심층)',
    labelEn: 'Start Menu Shell Host Package (Deep)',
    healthyMeasuredKo: '정상 등록됨',
    healthyMeasuredEn: 'Registered OK',
    deepOnly: true
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_shell_crash_freq',
    labelKo: '탐색기 · 시작 메뉴 셸 충돌 빈도 (심층)',
    labelEn: 'Explorer & Shell Crash Frequency (Deep)',
    healthyMeasuredKo: '0건 (안정)',
    healthyMeasuredEn: '0 crashes',
    deepOnly: true
  },
  {
    domain: 'apps_runtime',
    checkId: 'chk_profile_list_bak',
    labelKo: '사용자 프로필(.bak) 및 임시 프로필 로그인 오류 (심층)',
    labelEn: 'User Profile (.bak) & Temp Logon Faults (Deep)',
    healthyMeasuredKo: '정상 (임시 프로필 없음)',
    healthyMeasuredEn: 'Clean',
    deepOnly: true
  },

  // integrity_disk (8 checks)
  {
    domain: 'integrity_disk',
    checkId: 'chk_pending_xml',
    labelKo: 'WinSxS 업데이트 잠금 파일 (pending.xml)',
    labelEn: 'WinSxS pending.xml Lock',
    healthyMeasuredKo: '없음 (정상)',
    healthyMeasuredEn: 'Clean'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_smart_disk',
    labelKo: '물리 디스크 SMART 하드웨어 상태',
    labelEn: 'Physical Disk SMART Health',
    healthyMeasuredKo: '정상 (2개 드라이브)',
    healthyMeasuredEn: 'Healthy (2 disks)'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_c_freespace',
    labelKo: '시스템 드라이브(C:) 여유 공간',
    labelEn: 'System Drive (C:) Free Space',
    healthyMeasuredKo: '148.5 GB 여유',
    healthyMeasuredEn: '148.5 GB free'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_windows_old',
    labelKo: '이전 버전 백업 (C:\\Windows.old)',
    labelEn: 'Previous Windows.old Folder',
    healthyMeasuredKo: '없음 (0 GB)',
    healthyMeasuredEn: 'Not present'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_vss_service',
    labelKo: '볼륨 섀도 복사본 (VSS · 시스템 복원)',
    labelEn: 'Volume Shadow Copy (VSS)',
    healthyMeasuredKo: 'Running (Manual)',
    healthyMeasuredEn: 'Running (Manual)'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_task_sched',
    labelKo: '작업 스케줄러 서비스 (Schedule)',
    labelEn: 'Task Scheduler Service',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_recycle_bin',
    labelKo: '휴지통 점유 용량 및 손상 여부 ($Recycle.Bin)',
    labelEn: 'Recycle Bin Usage & Integrity',
    healthyMeasuredKo: '124.0 MB',
    healthyMeasuredEn: '124.0 MB'
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_dism_health',
    labelKo: 'DISM 구성 요소 저장소 무결성 (심층)',
    labelEn: 'DISM Component Store Health (Deep)',
    healthyMeasuredKo: '정상 (Healthy)',
    healthyMeasuredEn: 'Healthy',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_wmi_repo',
    labelKo: 'WMI 시스템 관리 저장소 (심층)',
    labelEn: 'WMI Repository Consistency (Deep)',
    healthyMeasuredKo: '일관성 정상',
    healthyMeasuredEn: 'Consistent',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_winre_status',
    labelKo: 'Windows 복구 환경(WinRE) 활성 상태 (심층)',
    labelEn: 'Windows Recovery Environment (WinRE) (Deep)',
    healthyMeasuredKo: 'Enabled (복구 이미지 활성)',
    healthyMeasuredEn: 'Enabled',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_os_activation',
    labelKo: 'Windows 정품 인증 및 라이선스 서비스 (심층)',
    labelEn: 'Windows Activation & License Status (Deep)',
    healthyMeasuredKo: '정품 인증됨 (Licensed)',
    healthyMeasuredEn: 'Licensed',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_ntfs_dirty_bit',
    labelKo: '시스템 볼륨 NTFS Dirty 비트 상태 (심층)',
    labelEn: 'OS Volume NTFS Dirty Bit (Deep)',
    healthyMeasuredKo: 'Clean (정상)',
    healthyMeasuredEn: 'Clean',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_storage_reliability',
    labelKo: 'SSD · NVMe 수명(Wear) · 온도 · I/O 오류 카운터 (심층)',
    labelEn: 'Storage Reliability Counter (Wear · Temp · Errors, Deep)',
    healthyMeasuredKo: 'Wear 2% · 36°C · 오류 0건',
    healthyMeasuredEn: 'Wear 2% · 36°C · 0 errors',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_ntfs_controller_evts',
    labelKo: 'NTFS · Disk · NVMe 컨트롤러 I/O 오류 이벤트 (심층)',
    labelEn: 'NTFS / Disk / NVMe Controller Fault Events (Deep)',
    healthyMeasuredKo: '최근 14일 오류 0건',
    healthyMeasuredEn: '0 errors in 14d',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_bcd_boot_config',
    labelKo: 'BCD 부트로더 보안 · 자동 복구 플래그 (심층)',
    labelEn: 'BCD Boot Loader Security & Recovery Flags (Deep)',
    healthyMeasuredKo: '정상 (표준 부팅 플래그)',
    healthyMeasuredEn: 'Standard Boot Flags',
    deepOnly: true
  },
  {
    domain: 'integrity_disk',
    checkId: 'chk_shadow_restore_points',
    labelKo: '시스템 복원 지점(VSS 섀도 복사본, 심층)',
    labelEn: 'System Restore Points (Win32_ShadowCopy, Deep)',
    healthyMeasuredKo: '복원 지점 2개 확보됨',
    healthyMeasuredEn: '2 snapshots',
    deepOnly: true
  },

  // perf_power (11 checks)
  {
    domain: 'perf_power',
    checkId: 'chk_temp_mb',
    labelKo: 'Windows 임시 폴더 (%TEMP% + Temp)',
    labelEn: 'Windows Temp Folders',
    healthyMeasuredKo: '38.4 MB',
    healthyMeasuredEn: '38.4 MB',
    issue: {
      id: 'sim_temp_bloat',
      domain: 'perf_power',
      severity: 'warning',
      titleKo: '누적된 Windows 임시 파일 1,280 MB 정리 필요',
      titleEn: '1,280 MB of accumulated Windows temp files need cleanup',
      evidenceKo: '%TEMP% (840 MB) + C:\\Windows\\Temp (440 MB) — 디스크 공간 확보 가능',
      evidenceEn: '%TEMP% (840 MB) + C:\\Windows\\Temp (440 MB) reclaimable',
      impactKo: '불필요한 SSD 용량 점유와 설치 프로그램 임시 압축 해제 지연을 줄입니다.',
      impactEn: 'Frees SSD space and speeds up installer operations.',
      recommendedFixKey: 'clearTemp',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 6
    }
  },
  {
    domain: 'perf_power',
    checkId: 'chk_prefetch',
    labelKo: 'Prefetch 프리패치 캐시',
    labelEn: 'Windows Prefetch Cache',
    healthyMeasuredKo: '48.1 MB',
    healthyMeasuredEn: '48.1 MB'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_tdr_delay',
    labelKo: '절전 복귀 GPU 타임아웃 가드 (TdrDelay)',
    labelEn: 'GPU Sleep-Wake TdrDelay Guard',
    healthyMeasuredKo: '8초 (보호 적용됨)',
    healthyMeasuredEn: '8s (Guarded)',
    issue: {
      id: 'sim_sleep_tdr',
      domain: 'perf_power',
      severity: 'info',
      titleKo: '절전 모드 복귀 블랙스크린 예방용 TdrDelay 가드 미설정',
      titleEn: 'Sleep-wake black screen TdrDelay guard not applied',
      evidenceKo: 'GraphicsDrivers\\TdrDelay = 기본값(2초) — 8초 완화 및 USB 절전 버그 보정 권장',
      evidenceEn: 'GraphicsDrivers\\TdrDelay = Default(2s) — 8s sleep guard recommended',
      impactKo: '절전 해제 시 모니터 무신호 또는 화면 프리징 증상을 예방합니다.',
      impactEn: 'Prevents black screens or display driver hangs when waking from sleep.',
      recommendedFixKey: 'fixSleepWakeBug',
      needsReboot: true,
      safeToBatch: true,
      estimatedSec: 5
    }
  },
  {
    domain: 'perf_power',
    checkId: 'chk_usb_suspend',
    labelKo: 'USB 선택적 절전 전원 정책',
    labelEn: 'USB Selective Suspend Policy',
    healthyMeasuredKo: '비활성 (안정)',
    healthyMeasuredEn: 'Disabled (Stable)'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_sysmain',
    labelKo: 'SysMain 앱 실행 가속 서비스',
    labelEn: 'SysMain Prefetch Service',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_power_plan',
    labelKo: '활성 전원 관리 옵션',
    labelEn: 'Active Power Plan',
    healthyMeasuredKo: '균형/고성능 정상',
    healthyMeasuredEn: 'Balanced/Performance'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_hiberfil',
    labelKo: '최대 절전 파일 점유 (hiberfil.sys)',
    labelEn: 'Hibernation File Footprint (hiberfil.sys)',
    healthyMeasuredKo: '비활성 (0 GB)',
    healthyMeasuredEn: 'Disabled (0 GB)'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_fast_startup',
    labelKo: '빠른 시작(HiberbootEnabled) 커널 상태 유지 충돌',
    labelEn: 'Fast Startup (HiberbootEnabled) Session Check',
    healthyMeasuredKo: '비활성 (클린 부팅)',
    healthyMeasuredEn: 'Disabled (Clean Boot)'
  },
  {
    domain: 'perf_power',
    checkId: 'chk_dx_cache',
    labelKo: 'DirectX 셰이더 캐시 (심층)',
    labelEn: 'DirectX Shader Cache (Deep)',
    healthyMeasuredKo: '42.0 MB',
    healthyMeasuredEn: '42.0 MB',
    deepOnly: true,
    issue: {
      id: 'sim_dx_cache',
      domain: 'perf_power',
      severity: 'info',
      titleKo: '누적된 구형 DirectX 셰이더 캐시(684 MB) 정리 권장',
      titleEn: 'Bloated DirectX shader cache (684 MB) detected',
      evidenceKo: 'D3DSCache 폴더 크기: 684.0 MB (권장 512 MB 초과)',
      evidenceEn: 'D3DSCache size: 684.0 MB (> 512 MB threshold)',
      impactKo: '그래픽 드라이버 갱신 후 남은 셰이더 파편으로 인한 프레임 끊김을 예방합니다.',
      impactEn: 'Clears stale shader fragments to prevent frame stutters.',
      recommendedFixKey: 'clearDirectXCache',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 4
    }
  },
  {
    domain: 'perf_power',
    checkId: 'chk_startup_pressure',
    labelKo: '시작 프로그램 및 백그라운드 메모리 점유 (심층)',
    labelEn: 'Startup Apps & Memory Pressure (Deep)',
    healthyMeasuredKo: '시작 항목 6개 · RAM 46%',
    healthyMeasuredEn: '6 startup items · 46% RAM',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_pagefile_pressure',
    labelKo: '가상 메모리(Pagefile) 커밋 점유율 (심층)',
    labelEn: 'Virtual Memory Commit Load (Deep)',
    healthyMeasuredKo: '42% 사용 중',
    healthyMeasuredEn: '42% committed',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_boot_delay_evt',
    labelKo: 'Windows 부팅 성능 및 지연 이벤트 (심층)',
    labelEn: 'Boot Duration & Degradation Events (Deep)',
    healthyMeasuredKo: '최근 부팅 16.4s (정상)',
    healthyMeasuredEn: 'Last boot 16.4s (Nominal)',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_reliability_index',
    labelKo: 'Windows 안정성 모니터 지수 (Reliability Index, 심층)',
    labelEn: 'Windows Reliability Stability Index (Deep)',
    healthyMeasuredKo: '9.4 / 10.0',
    healthyMeasuredEn: '9.4 / 10.0',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_battery_health',
    labelKo: '노트북 배터리 잔여 수명 (설계 대비 충전 용량, 심층)',
    labelEn: 'Battery Health vs Design Capacity (Deep)',
    healthyMeasuredKo: '92%',
    healthyMeasuredEn: '92%',
    deepOnly: true
  },
  {
    domain: 'perf_power',
    checkId: 'chk_powercfg_wake_requests',
    labelKo: '절전 해제 원인 · 활성 절전 방해 요청 (powercfg, 심층)',
    labelEn: 'Powercfg LastWake & Sleep Blockers (Deep)',
    healthyMeasuredKo: '절전 차단 요청 0건',
    healthyMeasuredEn: '0 sleep blockers',
    deepOnly: true
  },

  // peripherals_audio (5 checks)
  {
    domain: 'peripherals_audio',
    checkId: 'chk_audio_svc',
    labelKo: 'Windows 오디오 서비스 (Audiosrv)',
    labelEn: 'Windows Audio Service (Audiosrv)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_bt_svc',
    labelKo: 'Bluetooth 지원 서비스 (bthserv)',
    labelEn: 'Bluetooth Support Service (bthserv)',
    healthyMeasuredKo: 'Running (Manual)',
    healthyMeasuredEn: 'Running (Manual)'
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_spooler',
    labelKo: '인쇄 스풀러 및 대기열 (Spooler)',
    labelEn: 'Print Spooler & Queue',
    healthyMeasuredKo: 'Running · 대기 파일 0개',
    healthyMeasuredEn: 'Running · 0 queued files'
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_time_sync',
    labelKo: 'Windows 시간 동기화 (w32time)',
    labelEn: 'Windows Time Sync (w32time)',
    healthyMeasuredKo: 'Running (Automatic)',
    healthyMeasuredEn: 'Running (Automatic)'
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_ime_svc',
    labelKo: '한글 입력기 · 터치 키보드 서비스 (IME)',
    labelEn: 'IME & Text Input Service',
    healthyMeasuredKo: '최신 Windows 입력 서비스 사용',
    healthyMeasuredEn: 'Modern TextInput Active'
  },
  {
    domain: 'peripherals_audio',
    checkId: 'chk_printservice_errors',
    labelKo: 'PrintService/Admin 인쇄 오류 이벤트 로그 (심층)',
    labelEn: 'PrintService/Admin Error Event Log (Deep)',
    healthyMeasuredKo: '0건 (정상)',
    healthyMeasuredEn: '0 errors',
    deepOnly: true
  },

  // security_shell (10 checks)
  {
    domain: 'security_shell',
    checkId: 'chk_windefend',
    labelKo: 'Windows Defender 백신 서비스',
    labelEn: 'Windows Defender Antivirus',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_wscsvc',
    labelKo: 'Windows 보안 센터 (wscsvc)',
    labelEn: 'Windows Security Center (wscsvc)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_firewall',
    labelKo: 'Windows Defender 방화벽 (mpssvc)',
    labelEn: 'Windows Defender Firewall (mpssvc)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_smb1_proto',
    labelKo: '취약한 레거시 SMBv1 프로토콜 차단',
    labelEn: 'Legacy SMBv1 Protocol Hardening',
    healthyMeasuredKo: '비활성화 (안전)',
    healthyMeasuredEn: 'Disabled (Secure)'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_taskmgr_policy',
    labelKo: '작업 관리자 실행 정책',
    labelEn: 'Task Manager Policy',
    healthyMeasuredKo: '정상 허용',
    healthyMeasuredEn: 'Allowed'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_uac_policy',
    labelKo: '사용자 계정 컨트롤(UAC) 보안 보호',
    labelEn: 'User Account Control (UAC)',
    healthyMeasuredKo: '활성 (정상)',
    healthyMeasuredEn: 'Enabled'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_wsearch',
    labelKo: 'Windows 검색 인덱싱 (WSearch)',
    labelEn: 'Windows Search Indexing (WSearch)',
    healthyMeasuredKo: 'Running',
    healthyMeasuredEn: 'Running'
  },
  {
    domain: 'security_shell',
    checkId: 'chk_icon_cache',
    labelKo: '탐색기 아이콘 캐시 (IconCache.db)',
    labelEn: 'Explorer IconCache.db',
    healthyMeasuredKo: '1.8 MB',
    healthyMeasuredEn: '1.8 MB',
    issue: {
      id: 'sim_icon_cache',
      domain: 'security_shell',
      severity: 'info',
      titleKo: '탐색기 아이콘 캐시(IconCache.db) 비대화 및 재생성 권장',
      titleEn: 'Explorer IconCache.db oversized and due for rebuild',
      evidenceKo: 'IconCache.db 용량 24.6 MB — 흰색 빈 아이콘 현상 예방 가능',
      evidenceEn: 'IconCache.db size 24.6 MB — rebuilding prevents blank icon glitches',
      impactKo: '바로가기나 실행 파일 아이콘이 깨지거나 느리게 표시되는 현상을 해결합니다.',
      impactEn: 'Resolves blank white shortcut icons and slow Explorer rendering.',
      recommendedFixKey: 'fixIconCache',
      needsReboot: false,
      safeToBatch: true,
      estimatedSec: 5
    }
  },
  {
    domain: 'security_shell',
    checkId: 'chk_defender_sigs',
    labelKo: 'Defender 실시간 보호 및 정의 최신성 (심층)',
    labelEn: 'Defender Real-Time & Signature Age (Deep)',
    healthyMeasuredKo: '실시간 활성 · 정의 0일 경과',
    healthyMeasuredEn: 'Active · Sig age 0d',
    deepOnly: true
  },
  {
    domain: 'security_shell',
    checkId: 'chk_thumb_cache',
    labelKo: '탐색기 썸네일 미리보기 캐시 (심층)',
    labelEn: 'Explorer Thumbnail Cache (Deep)',
    healthyMeasuredKo: '28.5 MB',
    healthyMeasuredEn: '28.5 MB',
    deepOnly: true
  },
  {
    domain: 'security_shell',
    checkId: 'chk_tpm_secureboot_vbs',
    labelKo: 'Secure Boot · TPM 2.0 · VBS 메모리 무결성 (심층)',
    labelEn: 'Secure Boot, TPM & VBS Posture (Deep)',
    healthyMeasuredKo: 'SecureBoot=Enabled · TPM 준비 · VBS=실행 중',
    healthyMeasuredEn: 'SecureBoot=Enabled · TPM Ready · VBS=Running',
    deepOnly: true
  },
  {
    domain: 'security_shell',
    checkId: 'chk_scheduled_tasks',
    labelKo: '비표준 스크립트 실행 예약 작업 점검 (심층)',
    labelEn: 'Suspicious Script Scheduled Tasks (Deep)',
    healthyMeasuredKo: '이상 없음',
    healthyMeasuredEn: 'Clean',
    deepOnly: true
  },
  {
    domain: 'security_shell',
    checkId: 'chk_defender_exclusions_firewall',
    labelKo: 'Defender 위험 예외 경로 · 방화벽 프로필 상태 (심층)',
    labelEn: 'Defender Broad Exclusions & Firewall Profiles (Deep)',
    healthyMeasuredKo: '위험 예외 없음 · 방화벽 전 프로필 활성',
    healthyMeasuredEn: 'No broad exclusions · Firewall active',
    deepOnly: true
  },
  ...EXTENDED_LOG_PREVIEW_SPECS
];

export const HEAVY_INTEGRITY_CHECK_IDS = new Set<string>(['chk_dism_health', 'chk_wmi_repo']);

export interface DomainProbeDescriptor {
  checkId: string;
  domain: ScanDomainId;
  labelKo: string;
  labelEn: string;
  deepOnly: boolean;
  isHeavy: boolean;
}

export const getDomainProbeSpecs = (
  domain: ScanDomainId,
  depth: ScanDepth,
  skipHeavyChecks: boolean = false
): DomainProbeDescriptor[] =>
  PREVIEW_PROBE_SPECS.filter(
    (s) =>
      s.domain === domain &&
      (depth === 'deep' || !s.deepOnly) &&
      (!skipHeavyChecks || !HEAVY_INTEGRITY_CHECK_IDS.has(s.checkId))
  ).map((s) => ({
    checkId: s.checkId,
    domain: s.domain,
    labelKo: s.labelKo,
    labelEn: s.labelEn,
    deepOnly: Boolean(s.deepOnly),
    isHeavy: HEAVY_INTEGRITY_CHECK_IDS.has(s.checkId)
  }));

export const getProbeCountSummary = (skipHeavyChecks: boolean = false) => ({
  quick: PREVIEW_PROBE_SPECS.filter((s) => !s.deepOnly).length,
  deep: PREVIEW_PROBE_SPECS.filter(
    (s) => !skipHeavyChecks || !HEAVY_INTEGRITY_CHECK_IDS.has(s.checkId)
  ).length
});
