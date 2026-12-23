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
const ALTERNATIVE_FIX_MAP: Record<string, AlternativeFixSuggestion[]> = {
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
      fixKey: 'clearPrintQueue',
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
  const dismErr = text.match(/\b(?:Error|오류)\s*[:#]?\s*(\d{2,5})\b/i);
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

export const clearFixExecutionFailure = (fixKey: string): void => {
  failureRecords.delete(fixKey);
  attemptCounters.delete(fixKey);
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
        attemptCount
      };
    }
  }

  if (input.isAdmin === false || (input.isOfflineTarget && !isFixSupportedOffline(input.fixKey))) {
    return {
      fixKey: input.fixKey,
      verdict: 'environment_blocked',
      confidence: 'medium',
      commandFaultLikelihood: 'low',
      alternativeRecommended: false,
      matchedCode: extractedCode,
      rawEvidenceSnippet,
      headlineKo: '실행 환경 제약(비관리자 권한 또는 오프라인 대상)으로 차단됨',
      headlineEn: 'Blocked by runtime environment constraints',
      reasonKo:
        input.isAdmin === false
          ? '관리자 권한이 없는 상태에서 시스템 변경 명령을 호출했습니다.'
          : '현재 오프라인/WinPE 대상에서는 지원되지 않는 실시간 OS 전용 명령입니다.',
      reasonEn:
        input.isAdmin === false
          ? 'A system-modifying command ran without Administrator privileges.'
          : 'This fix requires a booted Windows OS and cannot modify an offline target.',
      evidencePointsKo,
      evidencePointsEn,
      nextActionKo:
        input.isAdmin === false
          ? '앱을 관리자 권한으로 재실행한 뒤 동일 명령을 다시 적용하세요.'
          : '대상 Windows로 부팅한 뒤 다시 실행하거나 오프라인 지원 복구 도구를 선택하세요.',
      nextActionEn:
        input.isAdmin === false
          ? 'Restart the app as Administrator and retry this fix.'
          : 'Boot into the target Windows installation or pick an offline-supported fix.',
      alternativeFixKeys: alternatives,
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
    attemptCount
  };
};
