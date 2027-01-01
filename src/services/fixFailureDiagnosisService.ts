import { FIX_COMMAND_CATALOG, isFixSupportedOffline } from '@/services/fixCommandCatalog';

export type FixFailureVerdict =
  | 'command_defect'
  | 'environment_blocked'
  | 'try_alternative'
  | 'indeterminate';

export type DiagnosisConfidence = 'high' | 'medium' | 'low';

export interface FixExecutionFailureRecord {
  fixKey: string;
  timestamp: string;
  error?: string;
  output?: string;
  exitCode?: number | null;
  commandText?: string;
  shell?: 'ps' | 'cmd' | 'action';
  isAdmin?: boolean | null;
  isWinPE?: boolean;
  isOfflineTarget?: boolean;
  targetDrive?: string;
  attemptCount: number;
}

export interface RawCommandFailureCapture {
  timestamp: number;
  commandText?: string;
  error?: string;
  output?: string;
  exitCode?: number | null;
  shell?: 'ps' | 'cmd' | 'action';
}

export interface AlternativeFixSuggestion {
  fixKey: string;
  reasonKo: string;
  reasonEn: string;
}

export interface FixFailureDiagnosisInput {
  fixKey: string;
  outcome?: 'failed' | 'still_detected';
  error?: string;
  output?: string;
  exitCode?: number | null;
  commandText?: string;
  shell?: 'ps' | 'cmd' | 'action';
  isAdmin?: boolean | null;
  isWinPE?: boolean;
  isOfflineTarget?: boolean;
  targetDrive?: string;
  attemptCount?: number;
  fallbackReason?: string;
}

export interface FixFailureDiagnosis {
  fixKey: string;
  verdict: FixFailureVerdict;
  confidence: DiagnosisConfidence;
  commandFaultLikelihood: 'high' | 'low' | 'unknown';
  alternativeRecommended: boolean;
  matchedCode: string | null;
  rawEvidenceSnippet: string;
  headlineKo: string;
  headlineEn: string;
  reasonKo: string;
  reasonEn: string;
  evidencePointsKo: string[];
  evidencePointsEn: string[];
  nextActionKo: string;
  nextActionEn: string;
  alternativeFixKeys: AlternativeFixSuggestion[];
  recommendedNextFixKey: string | null;
  elevationRecommended: boolean;
  attemptCount: number;
}

const RAW_FAILURE_TTL_MS = 15_000;
const failureRecords = new Map<string, FixExecutionFailureRecord>();
const attemptCounters = new Map<string, number>();
let lastRawCommandFailure: RawCommandFailureCapture | null = null;

/**
 * Curated fallback / alternative fix strategies per fixKey.
 * Every referenced key is verified to exist inside FIX_COMMAND_CATALOG.
 */
export const ALTERNATIVE_FIX_MAP: Record<string, AlternativeFixSuggestion[]> = {
  fixWindowsUpdate: [
    {
      fixKey: 'clearWUDataStore',
      reasonKo: '서비스 초기화로 해결되지 않으면 손상된 SoftwareDistribution 캐시를 직접 비워보세요.',
      reasonEn: 'If service reset fails, clear the corrupted SoftwareDistribution cache directly.'
    },
    {
      fixKey: 'clearCatroot2',
      reasonKo: '서명 검증 데이터베이스(catroot2)가 손상되었을 때 유효한 대안입니다.',
      reasonEn: 'Helpful when the signature catalog database (catroot2) is corrupted.'
    },
    {
      fixKey: 'dism',
      reasonKo: '업데이트 엔진 자체가 손상된 경우 DISM 구성 요소 저장소 복구를 선행하세요.',
      reasonEn: 'Repair the component store with DISM when the servicing stack is damaged.'
    }
  ],
  clearWUDataStore: [
    {
      fixKey: 'clearWUCache',
      reasonKo: '전체 폴더 초기화가 잠금으로 실패하면 업데이트 캐시 정리를 먼저 시도하세요.',
      reasonEn: 'Try cleaning the update cache first if full datastore reset is locked.'
    },
    {
      fixKey: 'clearBitsQueue',
      reasonKo: 'BITS 전송 대기열 충돌을 해제한 뒤 재시도하세요.',
      reasonEn: 'Clear stuck BITS transfer jobs before retrying.'
    },
    {
      fixKey: 'deletePendingXml',
      reasonKo: '보류 중인 업데이트 작업(pending.xml)이 잠금을 유발할 수 있습니다.',
      reasonEn: 'Pending update locks (pending.xml) may block datastore cleanup.'
    }
  ],
  sfc: [
    {
      fixKey: 'dism',
      reasonKo: 'SFC가 원본 손상으로 실패/미해결이면 DISM RestoreHealth로 기준 저장소를 먼저 복구하세요.',
      reasonEn: 'Run DISM RestoreHealth first when SFC cannot repair files from the local store.'
    },
    {
      fixKey: 'deletePendingXml',
      reasonKo: '대기 중인 servicing 작업(pending.xml) 때문에 SFC가 차단될 수 있습니다.',
      reasonEn: 'Pending servicing XML locks can block SFC.'
    },
    {
      fixKey: 'fixWinRE',
      reasonKo: '실행 중 OS에서 복구 불가 시 복구 환경(WinRE) 점검 후 오프라인 SFC를 권장합니다.',
      reasonEn: 'Verify WinRE and consider offline SFC when online repair fails.'
    }
  ],
  dism: [
    {
      fixKey: 'clearCatroot2',
      reasonKo: '패키지 카탈로그 손상이 동반된 경우 catroot2 재구축을 시도하세요.',
      reasonEn: 'Rebuild catroot2 if package catalog verification fails.'
    },
    {
      fixKey: 'fixWindowsUpdate',
      reasonKo: 'DISM이 온라인 원본을 받지 못할 때 Windows Update 서비스·통신을 먼저 복구하세요.',
      reasonEn: 'Reset Windows Update services when DISM cannot reach online sources.'
    },
    {
      fixKey: 'deletePendingXml',
      reasonKo: '보류 중인 재부팅/업데이트 잠금 제거 후 DISM을 다시 실행하세요.',
      reasonEn: 'Remove pending servicing locks before re-running DISM.'
    },
    {
      fixKey: 'sfc',
      reasonKo: 'DISM 저장소 복구 대신 SFC 시스템 파일 무결성 검사·복구부터 우선 적용해 보세요.',
      reasonEn: 'Run SFC system file integrity repair first when DISM online servicing is blocked.'
    }
  ],
  resetWMI: [
    {
      fixKey: 'repairServices',
      reasonKo: 'winmgmt 서비스 의존성(RPC/DCOM/Update)이 중단된 경우 필수 서비스 재정비를 먼저 실행하세요.',
      reasonEn: 'Repair core service dependencies before resetting the WMI repository.'
    },
    {
      fixKey: 'sfc',
      reasonKo: 'WMI 바이너리·MOF 손상 여부를 확인하려면 SFC 시스템 파일 복구를 병행하세요.',
      reasonEn: 'Check and restore damaged WMI binaries/MOF files using SFC.'
    },
    {
      fixKey: 'dism',
      reasonKo: '시스템 저장소 손상으로 WMI 재등록이 실패하면 DISM 구성 요소 복구를 선행하세요.',
      reasonEn: 'Repair component store corruption with DISM if WMI rebuild fails.'
    }
  ],
  masterRepair: [
    {
      fixKey: 'deletePendingXml',
      reasonKo: '마스터 복합 복구(SFC+DISM)가 보류 잠금에 막히면 pending.xml 정리를 우선 실행하세요.',
      reasonEn: 'Clear pending.xml locks first if master repair (SFC+DISM) is blocked.'
    },
    {
      fixKey: 'fixWindowsUpdate',
      reasonKo: 'DISM 복구 소스 통신이 실패할 때 Windows Update 서비스를 초기화하세요.',
      reasonEn: 'Reset Windows Update services when DISM cannot fetch repair sources.'
    },
    {
      fixKey: 'sfc',
      reasonKo: 'DISM 구간에서 실패한 경우 경량 SFC 단독 실행으로 보호 파일부터 복구하세요.',
      reasonEn: 'Run standalone SFC first if the combined DISM pass fails.'
    }
  ],
  repairServices: [
    {
      fixKey: 'fixWindowsUpdate',
      reasonKo: '서비스 복구가 부분 차단되면 Windows Update 서비스 스택을 개별 초기화하세요.',
      reasonEn: 'Reset the Windows Update service stack directly if bulk service repair fails.'
    },
    {
      fixKey: 'resetWMI',
      reasonKo: '서비스 상태 조회 자체가 실패하면 WMI 저장소 손상을 먼저 복구하세요.',
      reasonEn: 'Reset the WMI repository if service enumeration or control fails.'
    },
    {
      fixKey: 'sfc',
      reasonKo: '서비스 실행 파일/DLL 손상 시 SFC 복구를 적용하세요.',
      reasonEn: 'Run SFC if underlying service binaries are damaged.'
    }
  ],
  updateReset: [
    {
      fixKey: 'clearWUCache',
      reasonKo: '전체 업데이트 초기화가 막히면 다운로드 캐시 폴더만 안전하게 비워보세요.',
      reasonEn: 'Clear the update download cache safely if full reset fails.'
    },
    {
      fixKey: 'clearCatroot2',
      reasonKo: '카탈로그 서명 오류 시 catroot2 폴더를 초기화하세요.',
      reasonEn: 'Reset catroot2 if signature validation fails.'
    },
    {
      fixKey: 'dism',
      reasonKo: '구성 요소 저장소 손상으로 업데이트가 중단되면 DISM 복구로 전환하세요.',
      reasonEn: 'Run DISM component store repair if servicing stack corruption blocks updates.'
    }
  ],
  clearWUCache: [
    {
      fixKey: 'clearWUDataStore',
      reasonKo: '부분 캐시 삭제가 잠겨 있으면 SoftwareDistribution 전체 이름 변경·초기화를 시도하세요.',
      reasonEn: 'Try full SoftwareDistribution reset if targeted cache deletion is locked.'
    },
    {
      fixKey: 'clearBitsQueue',
      reasonKo: 'BITS 전송 작업이 파일을 점유 중인 경우 대기열을 먼저 비우세요.',
      reasonEn: 'Flush active BITS transfer jobs holding file locks.'
    },
    {
      fixKey: 'deletePendingXml',
      reasonKo: '재부팅 대기 잠금(pending.xml) 제거 후 다시 정리하세요.',
      reasonEn: 'Remove pending servicing lock before retrying.'
    }
  ],
  clearCatroot2: [
    {
      fixKey: 'fixWindowsUpdate',
      reasonKo: 'cryptsvc/wuauserv 서비스 점유로 catroot2 접근이 거부되면 서비스 스택부터 초기화하세요.',
      reasonEn: 'Reset update services first if CryptSvc locks catroot2.'
    },
    {
      fixKey: 'dism',
      reasonKo: 'CBS 패키지 손상이 동반된 경우 DISM 이미지 복구로 전환하세요.',
      reasonEn: 'Escalate to DISM component store repair for package catalog damage.'
    },
    {
      fixKey: 'sfc',
      reasonKo: '암호화 서비스 시스템 파일 손상 점검을 위해 SFC를 실행하세요.',
      reasonEn: 'Run SFC to check Cryptographic Services binaries.'
    }
  ],
  clearBitsQueue: [
    {
      fixKey: 'fixWindowsUpdate',
      reasonKo: 'BITS 서비스 재시작·초기화와 함께 업데이트 엔진을 재정비하세요.',
      reasonEn: 'Reset Windows Update services alongside BITS recovery.'
    },
    {
      fixKey: 'clearWUDataStore',
      reasonKo: 'SoftwareDistribution 저장소를 초기화해 큐 잔여 잠금을 제거하세요.',
      reasonEn: 'Reset SoftwareDistribution datastore to clear lingering queue locks.'
    }
  ],
  fixWinRE: [
    {
      fixKey: 'dism',
      reasonKo: 'WinRE 복구 이미지 연결이 실패하면 DISM 온라인 이미지 정리를 먼저 실행하세요.',
      reasonEn: 'Repair the online Windows image with DISM if WinRE provisioning fails.'
    },
    {
      fixKey: 'sfc',
      reasonKo: 'ReAgentc 관련 시스템 파일 누락·손상 여부를 SFC로 확인하세요.',
      reasonEn: 'Verify ReAgentc system files via SFC.'
    },
    {
      fixKey: 'repairServices',
      reasonKo: '디스크·볼륨 서비스 의존성을 재정비한 뒤 WinRE 등록을 다시 시도하세요.',
      reasonEn: 'Repair core services before re-registering WinRE.'
    }
  ],
  fixDeliveryOpt: [
    {
      fixKey: 'clearDeliveryOptCache',
      reasonKo: '배달 최적화 서비스 복구가 막히면 손상된 P2P 캐시 파일부터 비워보세요.',
      reasonEn: 'Clear corrupted Delivery Optimization cache files first.'
    },
    {
      fixKey: 'fixWindowsUpdate',
      reasonKo: 'Windows Update 연계 정책·서비스 스택을 함께 초기화하세요.',
      reasonEn: 'Reset linked Windows Update services.'
    },
    {
      fixKey: 'repairServices',
      reasonKo: 'dosvc/wuauserv 기본 서비스 구동 상태를 복구하세요.',
      reasonEn: 'Repair core Windows services before retrying Delivery Optimization.'
    }
  ],
  clearDeliveryOptCache: [
    {
      fixKey: 'fixDeliveryOpt',
      reasonKo: '파일 점유로 삭제가 실패하면 배달 최적화 서비스 상태부터 재설정하세요.',
      reasonEn: 'Reset Delivery Optimization configuration before clearing cache.'
    },
    {
      fixKey: 'clearWUCache',
      reasonKo: '일반 Windows Update 다운로드 캐시 정리로 전환하세요.',
      reasonEn: 'Fall back to standard Windows Update cache cleanup.'
    }
  ],
  deliveryOptimization: [
    {
      fixKey: 'fixDeliveryOpt',
      reasonKo: '배달 최적화 정책 최적화가 거부되면 서비스·레지스트리 기본 복구를 먼저 실행하세요.',
      reasonEn: 'Run Delivery Optimization service repair before applying tuning.'
    },
    {
      fixKey: 'clearDeliveryOptCache',
      reasonKo: '누적된 배달 최적화 캐시 손상을 먼저 제거하세요.',
      reasonEn: 'Clear stale Delivery Optimization cache files first.'
    }
  ],
  resetPerfCounters: [
    {
      fixKey: 'rebuildPerfCounters',
      reasonKo: '단순 카운터 초기화로 실패하면 레지스트리 기반 전체 성능 카운터 재구축(lodctr)을 실행하세요.',
      reasonEn: 'Perform a full performance counter rebuild (lodctr) when reset fails.'
    },
    {
      fixKey: 'resetWMI',
      reasonKo: 'WMI 성능 클래스 동기화 손상이 원인일 수 있으므로 WMI 저장소를 초기화하세요.',
      reasonEn: 'Reset WMI repository when performance class sync fails.'
    },
    {
      fixKey: 'sfc',
      reasonKo: '시스템 성능 라이브러리 파일 손상을 SFC로 점검하세요.',
      reasonEn: 'Check performance library binaries with SFC.'
    }
  ],
  rebuildPerfCounters: [
    {
      fixKey: 'resetPerfCounters',
      reasonKo: '전체 재구축이 차단되면 기본 성능 카운터 재동기화만 먼저 적용하세요.',
      reasonEn: 'Try lightweight counter resync when full rebuild is blocked.'
    },
    {
      fixKey: 'resetWMI',
      reasonKo: 'WMI 성능 어댑터(wmiapsrv) 연동을 초기화하세요.',
      reasonEn: 'Reset WMI repository to repair performance provider bindings.'
    },
    {
      fixKey: 'dism',
      reasonKo: '기본 성능 카운터 INI 원본이 손상된 경우 DISM으로 OS 저장소를 복구하세요.',
      reasonEn: 'Restore base OS counter templates via DISM.'
    }
  ],
  netReset: [
    {
      fixKey: 'resetNetwork',
      reasonKo: '네트워크 스택 일괄 복구가 막히면 Winsock/TCP-IP 표준 초기화를 단독 실행하세요.',
      reasonEn: 'Run focused Winsock/TCP-IP reset if composite network reset fails.'
    },
    {
      fixKey: 'flushDNS',
      reasonKo: 'DNS 해석기 캐시 정리부터 가볍게 적용해 통신 경로를 확보하세요.',
      reasonEn: 'Apply lightweight DNS resolver flush first.'
    },
    {
      fixKey: 'restartNetAdapters',
      reasonKo: '네트워크 어댑터 드라이버 일시 정지 해제를 실행하세요.',
      reasonEn: 'Restart stuck network interface adapters.'
    }
  ],
  winPurify: [
    {
      fixKey: 'clearTemp',
      reasonKo: 'Cleanmgr 실행이 막히면 사용자·시스템 Temp 임시 폴더 직접 정리로 대체하세요.',
      reasonEn: 'Clean Temp folders directly when Cleanmgr fails.'
    },
    {
      fixKey: 'clearWUCache',
      reasonKo: '대용량 업데이트 다운로드 캐시만 안전하게 비워 용량을 확보하세요.',
      reasonEn: 'Reclaim space safely via Windows Update cache cleanup.'
    },
    {
      fixKey: 'clearWER',
      reasonKo: '오류 보고서 아카이브/큐를 정리해 시스템 여유 공간을 확보하세요.',
      reasonEn: 'Purge Windows Error Reporting archives to free disk space.'
    }
  ],
  ultimatePower: [
    {
      fixKey: 'enableUltimatePerformance',
      reasonKo: '최고 성능 전원 구성표 활성화 전용 명령으로 다시 적용해 보세요.',
      reasonEn: 'Retry using the dedicated Ultimate Performance activation command.'
    },
    {
      fixKey: 'resetPowerPlans',
      reasonKo: '전원 스키마 GUID 손상 시 전원 계획을 기본값으로 초기화한 뒤 재적용하세요.',
      reasonEn: 'Reset corrupted power schemes before reapplying performance plans.'
    }
  ],
  enableUltimatePerformance: [
    {
      fixKey: 'ultimatePower',
      reasonKo: '표준 최고 성능 전원 최적화 대안 경로를 시도하세요.',
      reasonEn: 'Try the alternative Ultimate Power optimization path.'
    },
    {
      fixKey: 'resetPowerPlans',
      reasonKo: '전원 스키마 손상이나 그룹 정책 충돌을 풀기 위해 전원 계획을 초기화하세요.',
      reasonEn: 'Restore default power schemes if GUID duplication is blocked.'
    }
  ],
  resetPowerPlans: [
    {
      fixKey: 'ultimatePower',
      reasonKo: '전원 계획 재설정 후 최고 성능 전원 구성을 직접 활성화하세요.',
      reasonEn: 'Activate Ultimate Performance directly as an alternative.'
    },
    {
      fixKey: 'disableHibernation',
      reasonKo: '최대 절전 모드(hiberfil.sys) 잠금으로 전원 변경이 막힐 때 비활성화로 해제하세요.',
      reasonEn: 'Disable hibernation locks interfering with power plan changes.'
    }
  ],
  flushDNS: [
    {
      fixKey: 'resetWinHTTPProxy',
      reasonKo: 'DNS 플러시 후에도 접속이 안 되면 WinHTTP 프록시 설정 꼬임을 초기화하세요.',
      reasonEn: 'Reset WinHTTP proxy if connectivity fails after DNS flush.'
    },
    {
      fixKey: 'restartNetAdapters',
      reasonKo: '어댑터 드라이버가 일시 정지된 경우 네트워크 어댑터 재시작이 효과적입니다.',
      reasonEn: 'Restart network adapters if the NIC stack is stuck.'
    },
    {
      fixKey: 'resetNetwork',
      reasonKo: 'Winsock/TCP-IP 스택 전체 초기화로 깊은 네트워크 손상을 복구하세요.',
      reasonEn: 'Run a full Winsock/TCP-IP reset for deeper network corruption.'
    }
  ],
  resetNetwork: [
    {
      fixKey: 'resetNetworkProfiles',
      reasonKo: '네트워크 프로필(공용/개인)이 꼬인 경우 프로필 초기화를 별도 적용하세요.',
      reasonEn: 'Reset stored network profiles if interface bindings remain broken.'
    },
    {
      fixKey: 'resetTCPGlobal',
      reasonKo: 'TCP 전역 수신 창·오프로딩 파라미터를 기본값으로 되돌려보세요.',
      reasonEn: 'Restore TCP global parameters to Windows defaults.'
    },
    {
      fixKey: 'fixAutoTuning',
      reasonKo: 'TCP 자동 튜닝 비정상으로 속도가 저하·끊김이 날 때 대안으로 적용하세요.',
      reasonEn: 'Repair TCP auto-tuning if throughput drops persist.'
    }
  ],
  fixDefender: [
    {
      fixKey: 'resetDefenderSigs',
      reasonKo: '엔진 초기화가 차단되면 서명/정의 파일 초기화를 시도하세요.',
      reasonEn: 'Try resetting Defender signatures if engine reset is blocked.'
    },
    {
      fixKey: 'restartWscsvc',
      reasonKo: '보안 센터 서비스(wscsvc) 재시작으로 상태 동기화 오류를 복구하세요.',
      reasonEn: 'Restart Security Center (wscsvc) to resync protection status.'
    },
    {
      fixKey: 'fixFirewall',
      reasonKo: '방화벽 규칙 손상이 동반된 경우 방화벽 초기화를 병행하세요.',
      reasonEn: 'Reset Windows Firewall if rules appear corrupted.'
    }
  ],
  fixPrintSpooler: [
    {
      fixKey: 'fixPrintQueue',
      reasonKo: '스풀러 재시작만으로 안 될 때 손상된 인쇄 대기열 파일을 먼저 비우세요.',
      reasonEn: 'Purge stuck spool files if restarting the spooler does not clear jobs.'
    },
    {
      fixKey: 'repairServices',
      reasonKo: '핵심 서비스 의존성 문제가 의심되면 서비스 구성 복구를 시도하세요.',
      reasonEn: 'Repair core service dependencies if the spooler fails to start.'
    }
  ],
  fixSearch: [
    {
      fixKey: 'rebuildSearchIndex',
      reasonKo: '검색 UI 복구로 해결되지 않으면 인덱스 데이터베이스를 재구축하세요.',
      reasonEn: 'Rebuild the search index database if UI reset is insufficient.'
    },
    {
      fixKey: 'resetSearchApp',
      reasonKo: 'Windows Search 패키지 자체가 손상된 경우 앱 패키지 재설정을 적용하세요.',
      reasonEn: 'Reset the Search app package if the shell search host crashes.'
    }
  ],
  resetStore: [
    {
      fixKey: 'clearStoreCache',
      reasonKo: '전체 앱 재등록 전 가벼운 스토어 캐시 초기화를 먼저 실행하세요.',
      reasonEn: 'Run a lightweight Store cache reset before full re-registration.'
    },
    {
      fixKey: 'reRegisterApps',
      reasonKo: '기본 앱 전체 매니페스트 손상 시 일괄 재등록을 적용하세요.',
      reasonEn: 'Re-register all built-in app manifests for broader UWP corruption.'
    }
  ],
  fixShellExp: [
    {
      fixKey: 'fixStartMenu',
      reasonKo: '탐색기 재시작으로 풀리지 않으면 시작 메뉴 레이아웃/캐시를 초기화하세요.',
      reasonEn: 'Reset Start Menu caches if restarting Explorer is insufficient.'
    },
    {
      fixKey: 'fixIconCache',
      reasonKo: '아이콘/썸네일 깨짐이 주된 증상이면 아이콘 캐시 재구축을 선택하세요.',
      reasonEn: 'Rebuild the icon cache when visuals or shell icons remain broken.'
    }
  ],
  fixInstaller: [
    {
      fixKey: 'killMsiExec',
      reasonKo: '이전 설치 프로세스가 남아 잠금을 걸고 있을 수 있습니다.',
      reasonEn: 'Terminate hung msiexec processes holding the installer lock.'
    },
    {
      fixKey: 'fixMsiExecReg',
      reasonKo: 'Windows Installer 서비스 등록이 깨진 경우 재등록을 적용하세요.',
      reasonEn: 'Re-register Windows Installer service bindings.'
    }
  ]
};

const COMMAND_DEFECT_PATTERNS: { code: string; regex: RegExp; noteKo: string; noteEn: string }[] = [
  {
    code: 'ParserError',
    regex: /\b(ParserError|Unexpected token|Missing closing|Missing expression|Unrecognized token|The string is missing the terminator|is not a valid statement)\b/i,
    noteKo: 'PowerShell 구문 파싱 오류(따옴표·괄호·토큰 문법 이상)가 감지되었습니다.',
    noteEn: 'PowerShell parser/syntax error detected (invalid token or unclosed delimiter).'
  },
  {
    code: 'CommandNotFound',
    regex: /\b(CommandNotFoundException|is not recognized as the name of a cmdlet|is not recognized as an internal or external command|internal or external command|not recognized as an internal|용어.*인식되지 않|내부 또는 외부 명령)\b/i,
    noteKo: '명령어 또는 실행 파일 이름이 현재 환경에서 인식되지 않습니다.',
    noteEn: 'Command, cmdlet, or executable name was not recognized.'
  },
  {
    code: 'InvalidParameter',
    regex: /\b(ParameterNotFound|NamedParameterNotFound|cannot be found that accepts argument|ParameterArgumentValidationError|Invalid switch|Invalid parameter|Unknown option|The syntax of the command is incorrect|Error:\s*87|오류:\s*87|매개 변수가 틀립니다)\b/i,
    noteKo: '잘못된 명령 옵션·인수 또는 구문 오류가 보고되었습니다(Error 87 / ParameterNotFound).',
    noteEn: 'Invalid command parameter, option, or syntax reported (Error 87 / ParameterNotFound).'
  },
  {
    code: 'ScriptTypeError',
    regex: /\b(TypeNotFound|Could not load type|Cannot bind argument|MethodInvocationException|NullReferenceException|Cannot index into a null array|RuntimeException)\b/i,
    noteKo: '스크립트 내부 형식(.NET 타입)·인수 바인딩 또는 null 참조 오류가 발생했습니다.',
    noteEn: 'Script type binding, method invocation, or null-reference error occurred.'
  },
  {
    code: 'NoCommandMapped',
    regex: /No command mapped for action/i,
    noteKo: '해당 복구 항목에 연결된 실행 명령어가 매핑되어 있지 않습니다.',
    noteEn: 'No execution command is mapped for this remediation action.'
  }
];

const ENVIRONMENT_BLOCKED_PATTERNS: { code: string; regex: RegExp; noteKo: string; noteEn: string }[] = [
  {
    code: '0x80070005',
    regex: /\b(0x80070005|E_ACCESSDENIED|Access is denied|UnauthorizedAccessException|requires elevation|Error:\s*740|오류:\s*740|액세스가 거부|관리자 권한이 필요|권한 부족)\b/i,
    noteKo: '관리자 권한 부족 또는 액세스 거부(0x80070005 / Error 740)로 실행이 차단되었습니다.',
    noteEn: 'Blocked by missing Administrator elevation or Access Denied (0x80070005 / Error 740).'
  },
  {
    code: '0x800704ec',
    regex: /\b(0x800704ec|blocked by group policy|Tamper Protection|contains a virus|potentially unwanted|관리자에 의해 차단|그룹 정책에 의해|변조 방지|백신)\b/i,
    noteKo: '그룹 정책(GPO/MDM) 또는 백신/Defender 변조 방지 기능에 의해 차단되었습니다.',
    noteEn: 'Blocked by Group Policy (GPO/MDM) or antivirus/Tamper Protection.'
  },
  {
    code: '0x80070020',
    regex: /\b(0x80070020|being used by another process|sharing violation|Cannot stop service|Error:\s*1053|Error:\s*1062|다른 프로세스에서 사용|파일이 잠겨|서비스가 응답하지)\b/i,
    noteKo: '대상 파일이나 서비스가 다른 프로세스에서 사용 중(잠금 상태)이어서 변경할 수 없습니다.',
    noteEn: 'Target file or service is locked/in use by another process.'
  },
  {
    code: '0x80070bc2',
    regex: /\b(0x80070bc2|0x80240016|pending reboot|restart is required|A restart is needed|다시 시작해야|재부팅이 필요|pending\.xml)\b/i,
    noteKo: 'Windows의 보류 중인 재부팅 잠금 때문에 작업이 유보/차단되었습니다.',
    noteEn: 'Blocked by a pending Windows reboot lock.'
  },
  {
    code: 'OfflineBlocked',
    regex: /(오프라인\/WinPE 대상에서는|blocked on offline target|WinPE 환경에 PowerShell이 설치되어 있지 않)/i,
    noteKo: '현재 WinPE 또는 오프라인 대상 환경 제약으로 명령 실행이 제한되었습니다.',
    noteEn: 'Blocked due to WinPE or offline target OS runtime constraints.'
  }
];

const ALTERNATIVE_METHOD_PATTERNS: { code: string; regex: RegExp; noteKo: string; noteEn: string }[] = [
  {
    code: '0x800f081f',
    regex: /\b(0x800f081f|0x800f0906|0x800f0907|0x800f0900|source files could not be found|원본 파일을 찾을 수 없)\b/i,
    noteKo: '복구 원본 파일(CBS/WIM 소스)을 찾을 수 없어 단일 명령만으로는 복구할 수 없습니다.',
    noteEn: 'Repair source files could not be found; an alternative repair source/method is needed.'
  },
  {
    code: '0x80073712',
    regex: /\b(0x80073712|0x80073701|component store.*corrupt|Windows Resource Protection found corrupt files but was unable to fix|복구할 수 없|구성 요소 저장소가 손상)\b/i,
    noteKo: '구성 요소 저장소(CBS) 또는 보호 파일 손상이 깊어 상위/선행 복구(DISM·오프라인)가 필요합니다.',
    noteEn: 'Deeper component store corruption requires a prerequisite/alternative repair (DISM or offline).'
  },
  {
    code: '0x80072ee7',
    regex: /\b(0x80072ee7|0x80072efd|0x80072efe|0x8024402c|0x80070035|could not resolve|network path was not found|네트워크 경로를 찾을 수 없)\b/i,
    noteKo: '네트워크/DNS 또는 서버 연결 실패로 온라인 복구 명령이 동작하지 못했습니다.',
    noteEn: 'Network/DNS connectivity failure prevented online remediation.'
  },
  {
    code: '0x800701e3',
    regex: /\b(0x800701e3|0x8007045d|0x80070070|cyclic redundancy|I\/O device error|bad sector|disk full|디스크 공간이 부족|입출력 장치 오류)\b/i,
    noteKo: '디스크 공간 부족 또는 하드웨어 I/O·CRC 오류가 감지되어 소프트웨어 명령 재시도보다 디스크 점검이 우선입니다.',
    noteEn: 'Disk full or hardware I/O/CRC error detected; storage check takes priority over retrying.'
  },
  {
    code: '0x80070002',
    regex: /\b(0x80070002|0x80070003|cannot find the path specified|cannot find the file specified|Error:\s*1060|지정된 (파일|경로)을 찾을 수 없|서비스가 존재하지 않)\b/i,
    noteKo: 'Windows 시스템에서 대상 파일·경로 또는 서비스 자체가 존재하지 않아 다른 복구 경로가 필요합니다.',
    noteEn: 'Target system file, path, or service is missing; try an alternative repair path.'
  }
];

export const sanitizeEvidenceText = (raw?: string | null, maxLen = 360): string => {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/#< CLIXML[\s\S]*$/i, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen)}…`;
};

export const extractDiagnosticErrorCode = (text: string): string | null => {
  if (!text) return null;
  const hresult = text.match(/\b0x[0-9a-fA-F]{8}\b/);
  if (hresult) return hresult[0].toLowerCase();
  const dismErr = text.match(/(?:^|[^A-Za-z0-9_])(?:Error|오류)\s*[:#]?\s*([1-9]\d{0,4})\b/i);
  if (dismErr) return `Error ${dismErr[1]}`;
  const psCat = text.match(/\b(ParserError|CommandNotFoundException|UnauthorizedAccessException|ParameterNotFound|NamedParameterNotFound|MethodInvocationException|NullReferenceException|TypeNotFound)\b/i);
  if (psCat) return psCat[1];
  const exitMatch = text.match(/\bexited with code\s+(-?\d+)\b/i);
  if (exitMatch) return `Exit ${exitMatch[1]}`;
  return null;
};

export const getAlternativeFixesForKey = (
  fixKey: string,
  isOfflineTarget = false
): AlternativeFixSuggestion[] => {
  const list = ALTERNATIVE_FIX_MAP[fixKey] || [];
  return list.filter((item) => {
    if (!FIX_COMMAND_CATALOG[item.fixKey]) return false;
    if (isOfflineTarget && !isFixSupportedOffline(item.fixKey)) return false;
    return true;
  });
};

export interface AlternativeFixPlanStep extends AlternativeFixSuggestion {
  priority: number;
  labelKo: string;
  labelEn: string;
  offlineSupported: boolean;
}

/**
 * Returns an ordered step-by-step alternative remediation plan enriched with
 * catalog display labels and offline compatibility flags.
 */
export const getAlternativeFixPlan = (
  fixKey: string,
  isOfflineTarget = false
): AlternativeFixPlanStep[] => {
  return getAlternativeFixesForKey(fixKey, isOfflineTarget).map((item, idx) => {
    const spec = FIX_COMMAND_CATALOG[item.fixKey];
    return {
      ...item,
      priority: idx + 1,
      labelKo: spec ? spec.loadingKo.replace(/\.\.\.$/, '') : item.fixKey,
      labelEn: spec ? spec.loadingEn.replace(/\.\.\.$/, '') : item.fixKey,
      offlineSupported: isFixSupportedOffline(item.fixKey)
    };
  });
};

export const recordRawCommandFailure = (capture: Omit<RawCommandFailureCapture, 'timestamp'>): void => {
  lastRawCommandFailure = {
    timestamp: Date.now(),
    commandText: sanitizeEvidenceText(capture.commandText, 600),
    error: sanitizeEvidenceText(capture.error, 800),
    output: sanitizeEvidenceText(capture.output, 800),
    exitCode: typeof capture.exitCode === 'number' ? capture.exitCode : null,
    shell: capture.shell
  };
};

export const recordFixExecutionFailure = (
  input: Omit<FixExecutionFailureRecord, 'timestamp' | 'attemptCount'>
): FixExecutionFailureRecord => {
  const now = Date.now();
  const useRaw =
    lastRawCommandFailure && now - lastRawCommandFailure.timestamp <= RAW_FAILURE_TTL_MS
      ? lastRawCommandFailure
      : null;

  const prevAttempts = attemptCounters.get(input.fixKey) || 0;
  const attemptCount = prevAttempts + 1;
  attemptCounters.set(input.fixKey, attemptCount);

  const record: FixExecutionFailureRecord = {
    fixKey: input.fixKey,
    timestamp: new Date(now).toISOString(),
    error: sanitizeEvidenceText(input.error || useRaw?.error || '', 800) || undefined,
    output: sanitizeEvidenceText(input.output || useRaw?.output || '', 800) || undefined,
    exitCode:
      typeof input.exitCode === 'number'
        ? input.exitCode
        : typeof useRaw?.exitCode === 'number'
        ? useRaw.exitCode
        : null,
    commandText: sanitizeEvidenceText(input.commandText || useRaw?.commandText || '', 600) || undefined,
    shell: input.shell || useRaw?.shell,
    isAdmin: input.isAdmin ?? null,
    isWinPE: Boolean(input.isWinPE),
    isOfflineTarget: Boolean(input.isOfflineTarget),
    targetDrive: input.targetDrive,
    attemptCount
  };
  failureRecords.set(input.fixKey, record);
  lastRawCommandFailure = null;
  return record;
};

export const getFixExecutionFailure = (fixKey: string): FixExecutionFailureRecord | null => {
  return failureRecords.get(fixKey) || null;
};

export const getLatestFixExecutionFailure = (maxAgeMs?: number): FixExecutionFailureRecord | null => {
  const now = Date.now();
  let latest: FixExecutionFailureRecord | null = null;
  for (const rec of failureRecords.values()) {
    if (typeof maxAgeMs === 'number' && maxAgeMs > 0) {
      const ts = Date.parse(rec.timestamp);
      if (Number.isFinite(ts) && now - ts > maxAgeMs) {
        continue;
      }
    }
    if (!latest || rec.timestamp >= latest.timestamp) {
      latest = rec;
    }
  }
  return latest;
};

export const clearFixExecutionFailure = (fixKey: string): void => {
  failureRecords.delete(fixKey);
  attemptCounters.delete(fixKey);
  lastRawCommandFailure = null;
};

export const listFixExecutionFailures = (): FixExecutionFailureRecord[] => {
  return Array.from(failureRecords.values());
};

export const resetFixExecutionFailures = (): void => {
  failureRecords.clear();
  attemptCounters.clear();
  lastRawCommandFailure = null;
};

export const getFixFailureVerdictMeta = (verdict: FixFailureVerdict) => {
  switch (verdict) {
    case 'command_defect':
      return {
        labelKo: '명령어 오류 의심',
        labelEn: 'Command Defect',
        tone: 'rose' as const
      };
    case 'environment_blocked':
      return {
        labelKo: '환경·권한 차단 (명령어 정상)',
        labelEn: 'Blocked by Environment',
        tone: 'amber' as const
      };
    case 'try_alternative':
      return {
        labelKo: '다른 해결 방법 권장',
        labelEn: 'Try Alternative Fix',
        tone: 'indigo' as const
      };
    default:
      return {
        labelKo: '원인 미확정 · 로그 확인',
        labelEn: 'Indeterminate',
        tone: 'slate' as const
      };
  }
};

/**
 * Core forensic classifier answering:
 * "Was the fix command itself wrong/broken, was it blocked by the runtime environment,
 *  or should a different remediation method be applied?"
 */
export const diagnoseFixFailure = (input: FixFailureDiagnosisInput): FixFailureDiagnosis => {
  const errorText = sanitizeEvidenceText(input.error, 600);
  const outputText = sanitizeEvidenceText(input.output, 600);
  const combinedText = `${errorText} ${outputText} ${sanitizeEvidenceText(input.fallbackReason, 300)}`.trim();
  const attemptCount = Math.max(1, Number(input.attemptCount) || 1);
  const alternatives = getAlternativeFixesForKey(input.fixKey, Boolean(input.isOfflineTarget));
  const hasCatalogSpec = Boolean(FIX_COMMAND_CATALOG[input.fixKey]);
  const extractedCode =
    extractDiagnosticErrorCode(`${errorText} ${outputText}`) ||
    (typeof input.exitCode === 'number' && input.exitCode !== 0 ? `Exit ${input.exitCode}` : null);
  const rawEvidenceSnippet = sanitizeEvidenceText(errorText || outputText, 360);

  const evidencePointsKo: string[] = [];
  const evidencePointsEn: string[] = [];

  if (typeof input.exitCode === 'number') {
    evidencePointsKo.push(`프로세스 종료 코드: ${input.exitCode}${input.shell ? ` (${input.shell.toUpperCase()})` : ''}`);
    evidencePointsEn.push(`Process exit code: ${input.exitCode}${input.shell ? ` (${input.shell.toUpperCase()})` : ''}`);
  }
  if (!hasCatalogSpec) {
    evidencePointsKo.push(`카탈로그 검증: '${input.fixKey}' 명령 명세가 누락되어 있습니다.`);
    evidencePointsEn.push(`Catalog check: missing command spec for '${input.fixKey}'.`);
  }
  if (attemptCount >= 2) {
    evidencePointsKo.push(`반복 실패 이력: 현재 세션에서 동일 명령이 ${attemptCount}회 실패했습니다.`);
    evidencePointsEn.push(`Repeat failures: this fix failed ${attemptCount} time(s) in this session.`);
  }

  // Case 1: Command ran cleanly (no execution failure), yet verification rescan still detects the symptom
  if (input.outcome === 'still_detected') {
    evidencePointsKo.push('명령어 자체는 문법·권한 오류 없이 완료되었으나 재검증에서 동일 증상이 유지되었습니다.');
    evidencePointsEn.push('The command completed without syntax/permission errors, yet the symptom remains after rescan.');
    return {
      fixKey: input.fixKey,
      verdict: 'try_alternative',
      confidence: 'high',
      commandFaultLikelihood: 'low',
      alternativeRecommended: true,
      matchedCode: extractedCode,
      rawEvidenceSnippet,
      headlineKo: '명령어는 정상 실행되었으나 증상이 해소되지 않음 — 다른 해결 방법 적용 권장',
      headlineEn: 'Command ran cleanly but symptom persists — apply an alternative fix',
      reasonKo:
        '실행 오류 없이 완료된 상태에서 동일 증상이 다시 감지되었으므로, 해결 명령어가 잘못된 것이 아니라 근본 원인이 다른 계층에 있거나 더 깊은 복구 단계가 필요한 상황입니다.',
      reasonEn:
        'Because the fix executed cleanly and the symptom still persists on rescan, the command is unlikely broken — a deeper or alternative remediation strategy is needed.',
      evidencePointsKo,
      evidencePointsEn,
      nextActionKo:
        alternatives.length > 0
          ? '같은 명령을 반복 실행하지 말고 아래 추천 대체 복구 방법을 순서대로 적용하세요.'
          : '동일 명령 반복 대신 관련 가이드 마법사 또는 오프라인/상위 복구 절차를 적용하세요.',
      nextActionEn:
        alternatives.length > 0
          ? 'Do not repeat the same fix; try the recommended alternative fixes below.'
          : 'Instead of repeating the same command, open the troubleshooting guide or escalate to deeper repair.',
      alternativeFixKeys: alternatives,
      recommendedNextFixKey: alternatives[0]?.fixKey || null,
      elevationRecommended: false,
      attemptCount
    };
  }

  // Case 1.5: Windows Home edition missing Pro/Enterprise tools (gpedit.msc, gpupdate, secedit, Clear-BCCache, vmcompute)
  if (
    /(?:gpedit\.msc|GroupPolicy-Client|gpupdate\.exe|secedit\.exe|Clear-BCCache|Hyper-V\s*\(vmcompute\)|not included in Windows Home|Windows Home\s*\((?:Core|Home))/i.test(
      `${errorText} ${outputText}`
    )
  ) {
    evidencePointsKo.unshift(
      'Windows Home 에디션에서 기본 제외되는 고급 도구(gpedit.msc·gpupdate·secedit·BranchCache·Hyper-V) 누락이 감지되었습니다.'
    );
    evidencePointsEn.unshift(
      'A Pro/Enterprise-only Windows tool (gpedit.msc, gpupdate, secedit, BranchCache, or Hyper-V) is missing on Windows Home.'
    );
    return {
      fixKey: input.fixKey,
      verdict: 'environment_blocked',
      confidence: 'high',
      commandFaultLikelihood: 'low',
      alternativeRecommended: alternatives.length > 0,
      matchedCode: extractedCode || 'HomeEditionToolMissing',
      rawEvidenceSnippet,
      headlineKo: 'Windows Home 에디션 도구 미지원 — 레지스트리 우회 또는 대체 방법 권장',
      headlineEn: 'Tool unavailable on Windows Home — use registry bypass or alternative',
      reasonKo:
        '명령어 문법 오류가 아니라 Windows Home 에디션에 해당 관리 도구가 기본 포함되지 않아 발생한 예외입니다. 직접 레지스트리 정책 적용 또는 대체 도구를 사용하세요.',
      reasonEn:
        'This is not a command defect; the management utility is omitted from Windows Home. Use direct registry policy fallbacks or alternative tools.',
      evidencePointsKo,
      evidencePointsEn,
      nextActionKo:
        '복구 명령을 다시 실행하면 내장 레지스트리 우회 스크립트([HOME_REG_FALLBACK])가 적용되거나, 아래 대체 복구 방법을 사용할 수 있습니다.',
      nextActionEn:
        'Re-run to apply the built-in direct registry bypass ([HOME_REG_FALLBACK]), or pick an alternative fix below.',
      alternativeFixKeys: alternatives,
      recommendedNextFixKey: alternatives[0]?.fixKey || null,
      elevationRecommended: false,
      attemptCount
    };
  }

  // Case 2: Strong command defect signatures (syntax/unknown cmdlet/bad flag/missing mapping)
  for (const pat of COMMAND_DEFECT_PATTERNS) {
    if (pat.regex.test(`${errorText} ${outputText}`)) {
      evidencePointsKo.unshift(pat.noteKo);
      evidencePointsEn.unshift(pat.noteEn);
      return {
        fixKey: input.fixKey,
        verdict: 'command_defect',
        confidence: 'high',
        commandFaultLikelihood: 'high',
        alternativeRecommended: true,
        matchedCode: extractedCode || pat.code,
        rawEvidenceSnippet,
        headlineKo: '해결 명령어 자체 오류(문법·옵션·명령 누락) 가능성이 높음',
        headlineEn: 'High likelihood of a command defect (syntax, option, or missing cmdlet)',
        reasonKo:
          'Windows가 실제 복구를 시작하기 전에 문법 오류, 알 수 없는 명령어/실행 파일, 또는 잘못된 옵션 코드로 중단했습니다. 재시도해도 같은 오류가 반복됩니다.',
        reasonEn:
          'Execution failed before repair began due to invalid syntax, missing command/binary, or unrecognized parameter. Blind retries will fail identically.',
        evidencePointsKo,
        evidencePointsEn,
        nextActionKo:
          '명령어 미리보기에서 오타·옵션·경로를 점검하거나 수동으로 수정 실행하고, 아래 대체 복구 방법을 적용하세요.',
        nextActionEn:
          'Inspect and correct the script syntax/options in Preview, or switch to a recommended alternative fix.',
        alternativeFixKeys: alternatives,
        recommendedNextFixKey: alternatives[0]?.fixKey || null,
        elevationRecommended: false,
        attemptCount
      };
    }
  }

  // Case 3: Missing catalog spec with no clearer runtime error
  if (!hasCatalogSpec && !errorText) {
    return {
      fixKey: input.fixKey,
      verdict: 'command_defect',
      confidence: 'medium',
      commandFaultLikelihood: 'high',
      alternativeRecommended: true,
      matchedCode: 'NoCommandMapped',
      rawEvidenceSnippet,
      headlineKo: '명령 매핑 누락으로 자동 실행 불가',
      headlineEn: 'Command mapping missing from catalog',
      reasonKo: `카탈로그에 '${input.fixKey}' 실행 명령이 정의되어 있지 않아 명령어 결함으로 분류됩니다.`,
      reasonEn: `No catalog command exists for '${input.fixKey}', indicating a missing command definition.`,
      evidencePointsKo,
      evidencePointsEn,
      nextActionKo: '관련 가이드 마법사 또는 수동 해결 절차를 이용하세요.',
      nextActionEn: 'Use the matched troubleshooting guide or manual procedure.',
      alternativeFixKeys: alternatives,
      recommendedNextFixKey: alternatives[0]?.fixKey || null,
      elevationRecommended: false,
      attemptCount
    };
  }

  // Case 4: Deeper OS/source/hardware error -> try a different remediation method
  for (const pat of ALTERNATIVE_METHOD_PATTERNS) {
    if (pat.regex.test(`${errorText} ${outputText}`)) {
      evidencePointsKo.unshift(pat.noteKo);
      evidencePointsEn.unshift(pat.noteEn);
      return {
        fixKey: input.fixKey,
        verdict: 'try_alternative',
        confidence: 'high',
        commandFaultLikelihood: 'low',
        alternativeRecommended: true,
        matchedCode: extractedCode || pat.code,
        rawEvidenceSnippet,
        headlineKo: '명령어는 정상이나 이 방법으로 해결 불가 — 다른 해결 방법 적용 필요',
        headlineEn: 'Command appears valid, but an alternative remediation method is required',
        reasonKo:
          '구문 오류가 아니라 원본 파일 누락, 깊은 구성 요소 손상, 네트워크 실패 또는 디스크 문제 등 이 명령의 범위를 벗어난 원인이 감지되었습니다.',
        reasonEn:
          'The failure stems from a deeper OS source, store, network, or disk condition beyond the scope of this single command.',
        evidencePointsKo,
        evidencePointsEn,
        nextActionKo:
          alternatives.length > 0
            ? '아래 추천 대체/선행 복구 방법을 먼저 실행한 뒤 결과를 다시 확인하세요.'
            : '원본 미디어/WinPE 오프라인 복구 또는 하드웨어·디스크 상태 점검으로 전환하세요.',
        nextActionEn:
          alternatives.length > 0
            ? 'Run the recommended prerequisite/alternative fixes below first.'
            : 'Escalate to offline WinPE repair or storage/hardware diagnostics.',
        alternativeFixKeys: alternatives,
        recommendedNextFixKey: alternatives[0]?.fixKey || null,
        elevationRecommended: false,
        attemptCount
      };
    }
  }

  // Case 5: Environment / permission / policy / lock blocked (command itself is fine)
  if (input.isAdmin === false) {
    evidencePointsKo.unshift('현재 앱이 일반 사용자 권한(비관리자)으로 실행 중입니다.');
    evidencePointsEn.unshift('The application is currently running without Administrator elevation.');
  }
  if (input.isWinPE || input.isOfflineTarget) {
    evidencePointsKo.unshift(
      `오프라인/WinPE 대상(${input.targetDrive || '대상 드라이브'}) 환경에서 실행되어 live 서비스 변경이 제한될 수 있습니다.`
    );
    evidencePointsEn.unshift(
      `Running against offline/WinPE target (${input.targetDrive || 'target drive'}); live-only service edits may be restricted.`
    );
  }
  for (const pat of ENVIRONMENT_BLOCKED_PATTERNS) {
    if (pat.regex.test(combinedText)) {
      evidencePointsKo.unshift(pat.noteKo);
      evidencePointsEn.unshift(pat.noteEn);
      return {
        fixKey: input.fixKey,
        verdict: 'environment_blocked',
        confidence: 'high',
        commandFaultLikelihood: 'low',
        alternativeRecommended: attemptCount >= 2 && alternatives.length > 0,
        matchedCode: extractedCode || pat.code,
        rawEvidenceSnippet,
        headlineKo: '명령어는 정상 — 권한·정책·파일 잠금 등 환경 요인으로 차단됨',
        headlineEn: 'Command looks valid — blocked by permissions, policy, or locks',
        reasonKo:
          '명령 구문 자체가 잘못된 것이 아니라 관리자 권한, 보안 정책(GPO/백신), 재부팅 대기, 또는 파일/서비스 잠금 때문에 실행이 거부되었습니다.',
        reasonEn:
          'The command syntax is valid; execution was denied by permissions, security policy, pending reboot, or an active file/service lock.',
        evidencePointsKo,
        evidencePointsEn,
        nextActionKo:
          '권한·잠금·백신 차단 또는 오프라인 모드를 먼저 해제한 뒤 동일 명령을 다시 실행하세요.' +
          (attemptCount >= 2 ? ' (2회 이상 지속되면 안전 모드 또는 대체 방법 적용을 권장합니다.)' : ''),
        nextActionEn:
          'Clear the permission/lock/policy/offline blocker first, then retry the same fix.' +
          (attemptCount >= 2 ? ' (If it persists, try Safe Mode or an alternative method.)' : ''),
        alternativeFixKeys: alternatives,
        recommendedNextFixKey:
          attemptCount >= 2 && alternatives.length > 0 ? alternatives[0].fixKey : null,
        elevationRecommended:
          input.isAdmin === false ||
          pat.code === '0x80070005' ||
          /\b(Error:\s*740|오류:\s*740|requires elevation|관리자 권한이 필요)\b/i.test(combinedText),
        attemptCount
      };
    }
  }

  if (input.isAdmin === false || (input.isOfflineTarget && !isFixSupportedOffline(input.fixKey))) {
    const effectiveAlts =
      input.isOfflineTarget
        ? alternatives.filter((a) => isFixSupportedOffline(a.fixKey))
        : alternatives;
    const driveLabel = input.targetDrive ? `${input.targetDrive}: ` : '';
    return {
      fixKey: input.fixKey,
      verdict: 'environment_blocked',
      confidence: 'medium',
      commandFaultLikelihood: 'low',
      alternativeRecommended: input.isOfflineTarget ? effectiveAlts.length > 0 : false,
      matchedCode: extractedCode,
      rawEvidenceSnippet,
      headlineKo: '실행 환경 제약(비관리자 권한 또는 오프라인 대상)으로 차단됨',
      headlineEn: 'Blocked by runtime environment constraints',
      reasonKo:
        input.isAdmin === false
          ? '관리자 권한이 없는 상태에서 시스템 변경 명령을 호출했습니다.'
          : `${driveLabel}오프라인/WinPE 대상에서는 지원되지 않는 실시간 OS 전용 명령입니다.`,
      reasonEn:
        input.isAdmin === false
          ? 'A system-modifying command ran without Administrator privileges.'
          : `This fix requires a booted Windows OS and cannot modify offline target ${driveLabel || 'volume'}.`,
      evidencePointsKo,
      evidencePointsEn,
      nextActionKo:
        input.isAdmin === false
          ? '앱을 관리자 권한으로 재실행한 뒤 동일 명령을 다시 적용하세요.'
          : effectiveAlts.length > 0
          ? '대상 Windows로 부팅하거나 아래 WinPE 오프라인 호환 대안 복구를 실행하세요.'
          : '대상 Windows로 부팅한 뒤 다시 실행하거나 오프라인 지원 복구 도구를 선택하세요.',
      nextActionEn:
        input.isAdmin === false
          ? 'Restart the app as Administrator and retry this fix.'
          : effectiveAlts.length > 0
          ? 'Boot into the target Windows OS or run an offline-supported alternative below.'
          : 'Boot into the target Windows installation or pick an offline-supported fix.',
      alternativeFixKeys: effectiveAlts,
      recommendedNextFixKey: input.isOfflineTarget ? effectiveAlts[0]?.fixKey || null : null,
      elevationRecommended: input.isAdmin === false,
      attemptCount
    };
  }

  // Case 6: Repeat failure with no clear environment blocker -> escalate toward trying alternative
  if (attemptCount >= 2) {
    return {
      fixKey: input.fixKey,
      verdict: 'try_alternative',
      confidence: 'medium',
      commandFaultLikelihood: 'unknown',
      alternativeRecommended: true,
      matchedCode: extractedCode,
      rawEvidenceSnippet,
      headlineKo: `동일 명령 ${attemptCount}회 연속 실패 — 다른 해결 방법 전환 권장`,
      headlineEn: `Failed ${attemptCount} times consecutively — switch to an alternative fix`,
      reasonKo:
        '명확한 권한·잠금 차단 근거 없이 같은 오류가 반복되었습니다. 동일 명령 재시도보다 대체 복구 방법 또는 관리자 PowerShell 수동 실행으로 원인을 좁히세요.',
      reasonEn:
        'Repeated failure occurred without a confirmed permission/lock blocker. Try an alternative fix or inspect full output manually.',
      evidencePointsKo,
      evidencePointsEn,
      nextActionKo:
        alternatives.length > 0
          ? '아래 대체 복구 방법을 먼저 시도하거나 명령어를 복사해 전체 오류 메시지를 확인하세요.'
          : '명령어를 복사해 관리자 PowerShell에서 직접 실행하여 상세 오류 코드를 확인하세요.',
      nextActionEn:
        alternatives.length > 0
          ? 'Try an alternative fix below or run the script in elevated PowerShell to inspect details.'
          : 'Copy and run the script in elevated PowerShell to reveal full diagnostic output.',
      alternativeFixKeys: alternatives,
      recommendedNextFixKey: alternatives[0]?.fixKey || null,
      elevationRecommended: false,
      attemptCount
    };
  }

  // Case 7: Indeterminate — tell the user honestly what evidence is missing
  if (!rawEvidenceSnippet) {
    evidencePointsKo.push('실행 오류 메시지(stderr/stdout) 또는 종료 코드가 충분히 수집되지 않았습니다.');
    evidencePointsEn.push('Insufficient error output (stderr/stdout) or exit code was captured.');
  }
  return {
    fixKey: input.fixKey,
    verdict: 'indeterminate',
    confidence: 'low',
    commandFaultLikelihood: 'unknown',
    alternativeRecommended: alternatives.length > 0,
    matchedCode: extractedCode,
    rawEvidenceSnippet,
    headlineKo: '명령어 오류 여부 미확정 — 수동 실행으로 상세 로그 확인 필요',
    headlineEn: 'Cause indeterminate — manual inspection recommended',
    reasonKo:
      '수집된 출력만으로 명령어 결함과 환경 차단을 단정하기 어렵습니다. 명령어를 관리자 PowerShell에 직접 붙여넣어 실행하면 정확한 원인을 즉시 판별할 수 있습니다.',
    reasonEn:
      'Captured output alone cannot definitively distinguish a command defect from an environment blocker. Run the command in elevated PowerShell to inspect full output.',
    evidencePointsKo,
    evidencePointsEn,
    nextActionKo: '명령어를 복사해 관리자 PowerShell에서 테스트하거나, 아래 대체 복구/가이드를 확인하세요.',
    nextActionEn: 'Copy and test in elevated PowerShell, or review the suggested alternatives/guide.',
    alternativeFixKeys: alternatives,
    recommendedNextFixKey: alternatives[0]?.fixKey || null,
    elevationRecommended: false,
    attemptCount
  };
};

export interface OneClickRecoveryManualStep {
  titleKo: string;
  titleEn: string;
  command?: string;
  noteKo: string;
  noteEn: string;
}

export interface OneClickRecoveryGuide {
  fixKey: string;
  diagnosis: FixFailureDiagnosis;
  isPermissionError: boolean;
  isDismOrWmiTask: boolean;
  categoryLabelKo: string;
  categoryLabelEn: string;
  summaryKo: string;
  summaryEn: string;
  alternatives: AlternativeFixPlanStep[];
  manualSteps: OneClickRecoveryManualStep[];
}

const DISM_WMI_OPT_FIX_KEYS = new Set<string>([
  'dism',
  'sfc',
  'resetWMI',
  'masterRepair',
  'repairServices',
  'fixWinRE',
  'updateReset',
  'clearWUCache',
  'clearCatroot2',
  'clearWUDataStore',
  'clearBitsQueue',
  'fixDeliveryOpt',
  'clearDeliveryOptCache',
  'deliveryOptimization',
  'resetPerfCounters',
  'rebuildPerfCounters',
  'winPurify',
  'ultimatePower',
  'enableUltimatePerformance',
  'resetPowerPlans'
]);

const BATCH_FALLBACK_ALTERNATIVE_KEYS: AlternativeFixSuggestion[] = [
  {
    fixKey: 'dism',
    reasonKo: '핵심 구성 요소 저장소(DISM) 복구를 단독으로 먼저 실행해 연쇄 실패 원인을 제거하세요.',
    reasonEn: 'Run standalone DISM RestoreHealth first to resolve cascading repair errors.'
  },
  {
    fixKey: 'sfc',
    reasonKo: '시스템 보호 파일(SFC) 무결성 검사·복구를 단독 실행하세요.',
    reasonEn: 'Run standalone SFC integrity repair for damaged system files.'
  },
  {
    fixKey: 'resetWMI',
    reasonKo: '서비스·시스템 정보 조회 자체가 실패할 때 WMI 저장소를 초기화하세요.',
    reasonEn: 'Reset the WMI repository if system probing or service control fails.'
  },
  {
    fixKey: 'fixWindowsUpdate',
    reasonKo: 'Windows Update 서비스 스택과 캐시 잠금을 우선 재정비하세요.',
    reasonEn: 'Reset Windows Update services and clear servicing locks.'
  }
];

export interface BuildOneClickRecoveryGuideInput {
  fixKey?: string;
  title?: string;
  message?: string;
  error?: string;
  output?: string;
  exitCode?: number | null;
  isAdmin?: boolean | null;
  isWinPE?: boolean;
  isOfflineTarget?: boolean;
  targetDrive?: string;
  record?: FixExecutionFailureRecord | null;
}

/**
 * Builds a complete, actionable one-click recovery guide payload for global
 * error notifications (auto-repair, DISM/WMI optimization, and permission failures).
 */
export const buildOneClickRecoveryGuide = (
  input: BuildOneClickRecoveryGuideInput
): OneClickRecoveryGuide => {
  const effectiveRecord =
    input.record !== undefined
      ? input.record
      : input.fixKey
      ? getFixExecutionFailure(input.fixKey)
      : getLatestFixExecutionFailure(10 * 60 * 1000);

  const effectiveFixKey = input.fixKey || effectiveRecord?.fixKey || '';
  const mergedError = sanitizeEvidenceText(
    [input.error, effectiveRecord?.error, input.message].filter(Boolean).join(' · '),
    700
  );
  const mergedOutput = sanitizeEvidenceText(input.output || effectiveRecord?.output || '', 600);
  const effectiveIsAdmin = input.isAdmin ?? effectiveRecord?.isAdmin ?? null;
  const effectiveIsWinPE = Boolean(input.isWinPE ?? effectiveRecord?.isWinPE);
  const effectiveIsOffline = Boolean(input.isOfflineTarget ?? effectiveRecord?.isOfflineTarget);
  const effectiveDrive = input.targetDrive || effectiveRecord?.targetDrive;

  const diagnosis = diagnoseFixFailure({
    fixKey: effectiveFixKey || 'auto_repair',
    error: mergedError,
    output: mergedOutput,
    exitCode: input.exitCode ?? effectiveRecord?.exitCode ?? null,
    commandText: effectiveRecord?.commandText,
    shell: effectiveRecord?.shell,
    isAdmin: effectiveIsAdmin,
    isWinPE: effectiveIsWinPE,
    isOfflineTarget: effectiveIsOffline,
    targetDrive: effectiveDrive,
    attemptCount: effectiveRecord?.attemptCount ?? 1,
    fallbackReason: input.title
  });

  const combinedText = `${effectiveFixKey} ${input.title || ''} ${input.message || ''} ${mergedError} ${mergedOutput}`;

  const isPermissionError =
    diagnosis.elevationRecommended ||
    diagnosis.matchedCode === '0x80070005' ||
    diagnosis.matchedCode === 'Error 740' ||
    effectiveIsAdmin === false ||
    /\b(0x80070005|E_ACCESSDENIED|Access is denied|UnauthorizedAccessException|requires elevation|Error:\s*740|Error\s*740|오류:\s*740|오류\s*5|Error\s*5|액세스가 거부|관리자 권한|권한 부족)\b/i.test(
      combinedText
    );

  const isWmiRelated =
    effectiveFixKey === 'resetWMI' ||
    effectiveFixKey === 'resetPerfCounters' ||
    effectiveFixKey === 'rebuildPerfCounters' ||
    /\b(wmi|winmgmt|wbem|root\\cimv2|repository|성능 카운터|perf\s*counter|lodctr)\b/i.test(combinedText);

  const isDismRelated =
    effectiveFixKey === 'dism' ||
    effectiveFixKey === 'sfc' ||
    effectiveFixKey === 'masterRepair' ||
    effectiveFixKey === 'fixWinRE' ||
    /\b(dism|restorehealth|cleanup-image|scannow|0x800f081f|0x800f0906|0x80073712|cbs|component store|구성 요소 저장소)\b/i.test(
      combinedText
    );

  const isOptimizationRelated =
    effectiveFixKey === 'fixDeliveryOpt' ||
    effectiveFixKey === 'clearDeliveryOptCache' ||
    effectiveFixKey === 'deliveryOptimization' ||
    effectiveFixKey === 'ultimatePower' ||
    effectiveFixKey === 'enableUltimatePerformance' ||
    effectiveFixKey === 'resetPowerPlans' ||
    effectiveFixKey === 'winPurify' ||
    effectiveFixKey === 'repairServices' ||
    /\b(배달 최적화|delivery\s*opt|dosvc|전원 계획|power\s*plan|powercfg|cleanmgr|최적화)\b/i.test(
      combinedText
    );

  const isDismOrWmiTask =
    DISM_WMI_OPT_FIX_KEYS.has(effectiveFixKey) || isWmiRelated || isDismRelated || isOptimizationRelated;

  let alternatives: AlternativeFixPlanStep[] = effectiveFixKey
    ? getAlternativeFixPlan(effectiveFixKey, effectiveIsOffline)
    : [];

  if (alternatives.length === 0) {
    const fallbackPool = isWmiRelated
      ? ALTERNATIVE_FIX_MAP.resetWMI
      : isDismRelated
      ? ALTERNATIVE_FIX_MAP.dism
      : BATCH_FALLBACK_ALTERNATIVE_KEYS;
    alternatives = (fallbackPool || [])
      .filter((item) => {
        if (item.fixKey === effectiveFixKey) return false;
        if (!FIX_COMMAND_CATALOG[item.fixKey]) return false;
        if (effectiveIsOffline && !isFixSupportedOffline(item.fixKey)) return false;
        return true;
      })
      .map((item, idx) => {
        const spec = FIX_COMMAND_CATALOG[item.fixKey];
        return {
          ...item,
          priority: idx + 1,
          labelKo: spec ? spec.loadingKo.replace(/\.\.\.$/, '') : item.fixKey,
          labelEn: spec ? spec.loadingEn.replace(/\.\.\.$/, '') : item.fixKey,
          offlineSupported: isFixSupportedOffline(item.fixKey)
        };
      });
  }

  const manualSteps: OneClickRecoveryManualStep[] = [];

  if (isPermissionError) {
    manualSteps.push({
      titleKo: '1단계 · 관리자 권한으로 즉시 재실행 (UAC 승격)',
      titleEn: 'Step 1 · Restart as Administrator immediately (UAC Elevation)',
      noteKo:
        '상단 또는 알림의 [관리자 권한 재실행] 버튼을 클릭해 UAC 권한을 승인한 뒤 동일 복구·최적화 작업을 다시 실행하세요.',
      noteEn:
        'Click "Restart as Admin" and approve the UAC prompt, then re-run the blocked operation.'
    });
    manualSteps.push({
      titleKo: '보안·백신 실시간 차단 또는 그룹 정책 확인',
      titleEn: 'Verify antivirus Tamper Protection or GPO blocks',
      command: 'whoami /groups | findstr S-1-16-12288',
      noteKo:
        '관리자 권한에서도 0x80070005 오류가 반복되면 타사 백신 실시간 감시 일시 중지 또는 Defender 변조 방지를 점검하세요.',
      noteEn:
        'If 0x80070005 persists under Admin, check third-party AV blocking or Defender Tamper Protection.'
    });
  }

  if (isWmiRelated) {
    manualSteps.push({
      titleKo: 'WMI 저장소 무결성 검사 및 손상 자동 복구 (비파괴 우선)',
      titleEn: 'Verify and salvage WMI repository safely before hard reset',
      command: 'winmgmt /verifyrepository && winmgmt /salvagerepository',
      noteKo:
        'resetrepository가 서비스 잠금으로 거부될 때 먼저 무결성을 점검(/verify)하고 안전한 복구(/salvage)를 시도합니다.',
      noteEn:
        'Run non-destructive WMI repository verification and salvage before forcing a full reset.'
    });
    manualSteps.push({
      titleKo: 'WMI 서비스(winmgmt) 의존 잠금 강제 해제 후 재구축',
      titleEn: 'Stop dependent WMI lock and rebuild repository cleanly',
      command: 'net stop winmgmt /y && winmgmt /resetrepository && net start winmgmt',
      noteKo:
        '서비스 중지 확인(/y) 후 저장소를 재설정하고 WMI 서비스를 다시 시작합니다. 성능 카운터 오류 시 "lodctr /R"을 추가 실행하세요.',
      noteEn:
        'Force-stop dependent services with /y, reset repository, and restart winmgmt (append "lodctr /R" for perf counter issues).'
    });
  }

  if (isDismRelated) {
    const driveMatch = String(effectiveDrive || '')
      .trim()
      .toUpperCase()
      .match(/^([A-Z]):?\\*$/);
    const normalizedOfflineDrive = driveMatch ? `${driveMatch[1]}:` : '';
    const cleanCmd =
      effectiveIsOffline && normalizedOfflineDrive
        ? `DISM /Image:${normalizedOfflineDrive}\\ /Cleanup-Image /RestoreHealth`
        : 'DISM /Online /Cleanup-Image /StartComponentCleanup && DISM /Online /Cleanup-Image /CheckHealth';
    manualSteps.push({
      titleKo: effectiveIsOffline
        ? `오프라인 대상(${normalizedOfflineDrive || '외부 드라이브'}) DISM 이미지 복구`
        : 'DISM 구성 요소 저장소 정리 및 상태 사전 점검',
      titleEn: effectiveIsOffline
        ? `Run offline DISM repair against target (${normalizedOfflineDrive || 'external volume'})`
        : 'Clean component store and run DISM CheckHealth pre-flight',
      command: cleanCmd,
      noteKo:
        '대기 중인 패키지 정리(/StartComponentCleanup) 후 빠른 상태 검사로 CBS 저장소 응답 여부를 확인합니다.',
      noteEn:
        'Clear superseded packages first and verify CBS health before running full RestoreHealth.'
    });
    if (diagnosis.matchedCode === '0x800f081f' || /0x800f081f|0x800f0906|source/i.test(combinedText)) {
      manualSteps.push({
        titleKo: '0x800f081f 원본 누락 시 로컬 Windows ISO(install.wim/esd) 소스 지정 복구',
        titleEn: 'Supply local Windows ISO install.wim/esd source for 0x800f081f',
        command: 'DISM /Online /Cleanup-Image /RestoreHealth /Source:WIM:X:\\sources\\install.wim:1 /LimitAccess',
        noteKo:
          'Windows Update 연결이 막혀 원본을 내려받지 못할 때 마운트한 ISO 드라이브(X:)의 install.wim 경로를 지정하세요.',
        noteEn:
          'When online Windows Update source download is blocked, point /Source to mounted ISO drive X:\\sources\\install.wim.'
      });
    }
  }

  if (isOptimizationRelated && !isWmiRelated && !isDismRelated) {
    const isPowerTask =
      effectiveFixKey.includes('Power') ||
      effectiveFixKey === 'ultimatePower' ||
      effectiveFixKey === 'enableUltimatePerformance';
    const isPurifyTask = effectiveFixKey === 'winPurify';
    const isServiceRepairTask = effectiveFixKey === 'repairServices';
    const optCmd = isPowerTask
      ? 'powercfg -restoredefaultschemes && powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61'
      : isPurifyTask
      ? 'cleanmgr /sagerun:1'
      : isServiceRepairTask
      ? 'net start wuauserv & net start LanmanServer & net start LanmanWorkstation'
      : 'net stop dosvc & net start dosvc & sc queryex wuauserv';
    const optTitleKo = isPowerTask
      ? '기본 전원 프로파일 복원 및 최고 성능 구성 재등록'
      : isPurifyTask
      ? '디스크 정리 자동 프로파일(cleanmgr) 실행'
      : isServiceRepairTask
      ? 'Windows 핵심 서비스(업데이트·공유) 상태 복구'
      : '최적화 잠금 서비스 정리 및 전송 서비스 재시작';
    const optTitleEn = isPowerTask
      ? 'Restore default power schemes and re-register Ultimate Performance'
      : isPurifyTask
      ? 'Run Windows Disk Cleanup preset profile (cleanmgr)'
      : isServiceRepairTask
      ? 'Restart core Windows update and file-sharing services'
      : 'Clear optimization service locks and restart Delivery Optimization';
    manualSteps.push({
      titleKo: optTitleKo,
      titleEn: optTitleEn,
      command: optCmd,
      noteKo:
        '보안·정책 잠금으로 최적화 작업이 중단된 경우 위 복구 명령을 먼저 실행하거나 1순위 대체 복구를 실행하세요.',
      noteEn:
        'Run the recovery command above or trigger the top recommended alternative fix when optimization is blocked by policy or locks.'
    });
  }

  if (manualSteps.length === 0) {
    manualSteps.push({
      titleKo: '원클릭 1순위 대체 복구 실행 후 상태 재검증',
      titleEn: 'Run top recommended alternative fix and re-verify status',
      command: 'sfc /scannow',
      noteKo:
        '동일 명령을 반복 실행하지 말고 아래 추천 대체 복구 버튼을 클릭하거나 관리자 터미널에서 위 진단 명령을 실행하세요.',
      noteEn:
        'Avoid blind retries; click one of the recommended alternative fixes below or verify integrity in an elevated terminal.'
    });
  }

  const categoryLabelKo = isPermissionError
    ? '권한 오류 · 관리자 승격 필요'
    : isDismOrWmiTask
    ? 'DISM·WMI·최적화 복구 실패'
    : '자동 복구 실패 · 대체 복구 안내';
  const categoryLabelEn = isPermissionError
    ? 'Permission Error · Elevation Needed'
    : isDismOrWmiTask
    ? 'DISM · WMI · Optimization Failure'
    : 'Auto-Repair Failure · Recovery Guide';

  const summaryKo = isPermissionError
    ? '관리자 권한 부족 또는 보안 차단으로 작업이 중단되었습니다. [관리자 권한 재실행] 또는 아래 1순위 대체 복구를 원클릭으로 진행하세요.'
    : isDismOrWmiTask
    ? 'DISM·WMI·시스템 최적화 작업 중 환경 차단 또는 저장소 손상이 감지되었습니다. 아래 원클릭 대체 복구 순서와 수동 복구 명령을 안내합니다.'
    : diagnosis.nextActionKo;

  const summaryEn = isPermissionError
    ? 'The operation was blocked due to missing Administrator privileges or policy protection. Use one-click elevation or the top alternative fix below.'
    : isDismOrWmiTask
    ? 'An environment blocker or store issue interrupted the DISM/WMI/optimization task. Follow the ranked one-click alternatives or CLI steps below.'
    : diagnosis.nextActionEn;

  return {
    fixKey: effectiveFixKey || 'auto_repair',
    diagnosis,
    isPermissionError,
    isDismOrWmiTask,
    categoryLabelKo,
    categoryLabelEn,
    summaryKo,
    summaryEn,
    alternatives,
    manualSteps
  };
};

export interface FixExecutionRawOutcome {
  succeeded: boolean;
  errorMessage?: string;
  exitCode?: number | null;
}

/**
 * Normalizes execution results across Electron / Tauri / Web runners so that
 * masked PowerShell ::ERROR:: markers, non-zero exit codes (other than 3010 reboot-pending),
 * or fatal native tool errors never falsely register as success.
 */
export const resolveFixExecutionResult = (
  res: unknown,
  options?: { allowVoidSuccess?: boolean }
): FixExecutionRawOutcome => {
  if (typeof res === 'boolean') {
    return { succeeded: res };
  }
  if (!res || typeof res !== 'object' || !('success' in res)) {
    return { succeeded: Boolean(options?.allowVoidSuccess) };
  }

  const obj = res as {
    success?: unknown;
    error?: unknown;
    output?: unknown;
    exitCode?: unknown;
  };
  const output = typeof obj.output === 'string' ? obj.output : '';
  const errorStr = typeof obj.error === 'string' ? obj.error.trim() : '';
  const exitCode = typeof obj.exitCode === 'number' && Number.isFinite(obj.exitCode) ? obj.exitCode : null;

  const hasErrorMarker = /::ERROR::/i.test(output);
  const errorMarkerText = hasErrorMarker
    ? (output.split(/\r?\n/).find((l) => /::ERROR::/i.test(l)) || '')
        .replace(/^.*::ERROR::\s*/i, '')
        .trim()
    : '';
  const hasFatalOutput =
    /(?:Windows Resource Protection could not perform|Windows 리소스 보호에서 요청된 작업을 수행할 수 없습니다|Windows Resource Protection found corrupt files but was unable to fix|일부를 복구할 수 없습니다|must be an administrator running a console session|콘솔 세션을 실행하는 관리자|DISM failed|Error:\s*(?:87|740|5|11|0x800[0-9a-f]{5})|오류:\s*(?:87|740|5|11|0x800[0-9a-f]{5})|Access is denied|액세스가 거부되었습니다|관리자 권한이 필요)/i.test(
      output
    );
  const hasBadExitCode = exitCode !== null && exitCode !== 0 && exitCode !== 3010;

  if (!obj.success || hasErrorMarker || hasBadExitCode || hasFatalOutput) {
    const resolvedErr =
      errorStr ||
      errorMarkerText ||
      (hasFatalOutput ? output.trim().split(/\r?\n/).slice(0, 3).join(' · ') : '') ||
      (hasBadExitCode ? `Process exited with code ${exitCode}` : undefined);
    return {
      succeeded: false,
      errorMessage: resolvedErr,
      exitCode
    };
  }

  return {
    succeeded: true,
    exitCode
  };
};
