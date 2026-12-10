/**
 * systemInfoParser.ts
 * 
 * High-precision parser and utility engine for the Windows 'systeminfo' command output.
 * Converts unstructured English/Korean localized systeminfo text or CSV output into
 * a strongly typed JSON object with granular OS metadata.
 * 
 * Features:
 * - Multilingual parsing support (English & Korean localized field labels)
 * - Strict Windows 11 vs Windows 10 disambiguation engine based on kernel build (Build >= 22000)
 * - Microsoft registry legacy ProductName correction ('Windows 10' -> 'Windows 11' when Build >= 22000)
 * - Release tagging (e.g., 24H2 for Build 26100+, 23H2, 22H2, LTSC)
 * - Architecture extraction (x64, ARM64, x86)
 * - Numeric conversion for physical and virtual memory values
 * - Array extraction for Processors, Hotfixes (KB numbers), and Network Adapters
 * - Standalone execution helper: fetchSystemInfo() via systemApi
 */

import { systemApi } from '@/services/systemApi';

export interface SystemInfoNetworkAdapter {
  name: string;
  connectionName?: string;
  dhcpEnabled?: boolean;
  ipAddresses: string[];
}

export interface SystemInfoNormalizedOS {
  isWindows11: boolean;
  isWindows10: boolean;
  isLegacyWindows: boolean;
  buildNumber: number;
  majorVersion: number;
  minorVersion: number;
  revisionNumber?: number;
  releaseName: string;
  edition: string;
  architecture: 'x64' | 'ARM64' | 'x86' | 'Unknown';
  rawOsName: string;
  normalizedOsName: string;
  displayName: string;
  fullVersionString: string;
}

export interface SystemInfoData {
  hostName: string;
  osName: string;
  osVersion: string;
  osManufacturer: string;
  osConfiguration: string;
  osBuildType: string;
  registeredOwner: string;
  registeredOrganization: string;
  productId: string;
  originalInstallDate: string;
  systemBootTime: string;
  systemManufacturer: string;
  systemModel: string;
  systemType: string;
  processors: string[];
  biosVersion: string;
  windowsDirectory: string;
  systemDirectory: string;
  bootDevice: string;
  systemLocale: string;
  inputLocale: string;
  timeZone: string;
  totalPhysicalMemoryMb: number;
  availablePhysicalMemoryMb: number;
  virtualMemoryMaxMb: number;
  virtualMemoryAvailableMb: number;
  virtualMemoryInUseMb: number;
  pageFileLocations: string[];
  domain: string;
  logonServer: string;
  hotfixes: string[];
  networkCards: SystemInfoNetworkAdapter[];
  hyperVRequirements: Record<string, string>;
  normalized: SystemInfoNormalizedOS;
  rawAttributes: Record<string, string | string[]>;
}

/**
 * Known Windows release mapping table based on build number
 */
function resolveReleaseName(build: number, isWin11: boolean): string {
  if (isWin11) {
    if (build >= 27000) return 'Insider Preview (25H2/26H1)';
    if (build >= 26100) return '24H2 (2024 Update)';
    if (build >= 22631) return '23H2 (2023 Update)';
    if (build >= 22621) return '22H2 (2022 Update)';
    if (build >= 22000) return '21H2 (Initial Release)';
    return 'Windows 11 Build ' + build;
  } else {
    if (build >= 19045) return '22H2 (2022 Update)';
    if (build >= 19044) return '21H2 (Nov 2021)';
    if (build >= 19043) return '21H1 (May 2021)';
    if (build >= 19042) return '20H2 (Oct 2020)';
    if (build >= 19041) return '2004 (May 2020)';
    if (build >= 18363) return '1909 (Nov 2019)';
    if (build >= 18362) return '1903 (May 2019)';
    if (build >= 17763) return '1809 / LTSC 2019';
    if (build >= 17134) return '1803 (April 2018)';
    if (build >= 16299) return '1709 (Fall Creators)';
    if (build >= 15063) return '1703 (Creators)';
    if (build >= 14393) return '1607 / LTSB 2016';
    if (build >= 10586) return '1511 (Nov 2015)';
    if (build >= 10240) return '1507 / LTSB 2015';
    if (build >= 9600) return 'Windows 8.1';
    if (build >= 7601) return 'Windows 7 SP1';
    if (build >= 7600) return 'Windows 7';
    return 'Legacy Build ' + build;
  }
}

/**
 * Extracts Windows edition name from product string (e.g. Pro, Home, Enterprise, Education)
 */
function extractEdition(osName: string): string {
  const lower = osName.toLowerCase();
  if (lower.includes('iot enterprise ltsc')) return 'IoT Enterprise LTSC';
  if (lower.includes('enterprise ltsc')) return 'Enterprise LTSC';
  if (lower.includes('pro for workstations')) return 'Pro for Workstations';
  if (lower.includes('pro education')) return 'Pro Education';
  if (lower.includes('pro')) return 'Pro';
  if (lower.includes('home')) return 'Home';
  if (lower.includes('enterprise')) return 'Enterprise';
  if (lower.includes('education')) return 'Education';
  if (lower.includes('server')) return 'Server';
  return 'Standard';
}

/**
 * Normalizes architecture string (x64, ARM64, x86)
 */
function resolveArchitecture(systemType: string, osName: string): 'x64' | 'ARM64' | 'x86' | 'Unknown' {
  const combined = `${systemType} ${osName}`.toLowerCase();
  if (combined.includes('arm64') || combined.includes('arm 64')) return 'ARM64';
  if (combined.includes('x64') || combined.includes('64-bit') || combined.includes('64비트')) return 'x64';
  if (combined.includes('x86') || combined.includes('32-bit') || combined.includes('32비트')) return 'x86';
  return 'Unknown';
}

/**
 * Parses memory strings (e.g. "32,580 MB", "16 GB", "24.500 MB") into numeric Megabytes
 */
function parseMemoryMb(valueStr: string): number {
  if (!valueStr) return 0;
  const cleaned = valueStr.replace(/,/g, '').trim();
  const match = cleaned.match(/([\d.]+)\s*(MB|GB|KB)?/i);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  if (isNaN(num)) return 0;
  const unit = (match[2] || 'MB').toUpperCase();
  if (unit === 'GB') return Math.round(num * 1024);
  if (unit === 'KB') return Math.round(num / 1024);
  return Math.round(num);
}

/**
 * Canonical dictionary matching English & Korean localized field names to standard keys
 */
const FIELD_MAP: Record<string, keyof SystemInfoData | 'processors_group' | 'hotfixes_group' | 'network_group' | 'hyperv_group'> = {
  // Host Name
  'host name': 'hostName',
  '호스트 이름': 'hostName',

  // OS Name
  'os name': 'osName',
  'os 이름': 'osName',

  // OS Version
  'os version': 'osVersion',
  'os 버전': 'osVersion',

  // OS Manufacturer
  'os manufacturer': 'osManufacturer',
  'os 제조업체': 'osManufacturer',

  // OS Configuration
  'os configuration': 'osConfiguration',
  'os 구성': 'osConfiguration',

  // OS Build Type
  'os build type': 'osBuildType',
  'os 빌드 종류': 'osBuildType',

  // Registered Owner
  'registered owner': 'registeredOwner',
  '등록된 소유자': 'registeredOwner',

  // Registered Organization
  'registered organization': 'registeredOrganization',
  '등록된 조직': 'registeredOrganization',

  // Product ID
  'product id': 'productId',
  '제품 id': 'productId',

  // Original Install Date
  'original install date': 'originalInstallDate',
  '원래 설치 날짜': 'originalInstallDate',

  // System Boot Time
  'system boot time': 'systemBootTime',
  '시스템 부팅 시간': 'systemBootTime',

  // System Manufacturer
  'system manufacturer': 'systemManufacturer',
  '시스템 제조업체': 'systemManufacturer',

  // System Model
  'system model': 'systemModel',
  '시스템 모델': 'systemModel',

  // System Type
  'system type': 'systemType',
  '시스템 종류': 'systemType',

  // Processors
  'processor(s)': 'processors_group',
  '프로세서': 'processors_group',

  // BIOS Version
  'bios version': 'biosVersion',
  'bios 버전': 'biosVersion',

  // Windows Directory
  'windows directory': 'windowsDirectory',
  'windows 디렉터리': 'windowsDirectory',

  // System Directory
  'system directory': 'systemDirectory',
  '시스템 디렉터리': 'systemDirectory',

  // Boot Device
  'boot device': 'bootDevice',
  '부팅 장치': 'bootDevice',

  // System Locale
  'system locale': 'systemLocale',
  '시스템 로캘': 'systemLocale',

  // Input Locale
  'input locale': 'inputLocale',
  '입력 로캘': 'inputLocale',

  // Time Zone
  'time zone': 'timeZone',
  '표준 시간대': 'timeZone',

  // Total Physical Memory
  'total physical memory': 'totalPhysicalMemoryMb',
  '총 실제 메모리': 'totalPhysicalMemoryMb',

  // Available Physical Memory
  'available physical memory': 'availablePhysicalMemoryMb',
  '사용 가능한 실제 메모리': 'availablePhysicalMemoryMb',

  // Virtual Memory: Max Size
  'virtual memory: max size': 'virtualMemoryMaxMb',
  '가상 메모리: 최대 크기': 'virtualMemoryMaxMb',

  // Virtual Memory: Available
  'virtual memory: available': 'virtualMemoryAvailableMb',
  '가상 메모리: 사용 가능': 'virtualMemoryAvailableMb',

  // Virtual Memory: In Use
  'virtual memory: in use': 'virtualMemoryInUseMb',
  '가상 메모리: 사용 중': 'virtualMemoryInUseMb',

  // Page File Location(s)
  'page file location(s)': 'pageFileLocations',
  '페이징 파일 위치': 'pageFileLocations',

  // Domain
  'domain': 'domain',
  '도메인': 'domain',

  // Logon Server
  'logon server': 'logonServer',
  '로그온 서버': 'logonServer',

  // Hotfix(s)
  'hotfix(s)': 'hotfixes_group',
  '핫픽스': 'hotfixes_group',

  // Network Card(s)
  'network card(s)': 'network_group',
  '네트워크 카드': 'network_group',

  // Hyper-V Requirements
  'hyper-v requirements': 'hyperv_group',
  'hyper-v 요구 사항': 'hyperv_group'
};

/**
 * Parses CSV formatted systeminfo output (generated via `systeminfo /fo csv`)
 */
function parseCsvOutput(csvText: string): SystemInfoData {
  const lines = csvText.trim().split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) {
    return createEmptySystemInfo();
  }

  // Simple CSV row parser considering quotes
  const parseRow = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseRow(lines[0]);
  const values = parseRow(lines[1]);

  const rawMap: Record<string, string> = {};
  for (let i = 0; i < headers.length; i++) {
    const headerKey = headers[i].toLowerCase().replace(/^"+|"+$/g, '').trim();
    const val = values[i] ? values[i].replace(/^"+|"+$/g, '').trim() : '';
    rawMap[headerKey] = val;
  }

  // Synthesize text format for consistent normalization
  let syntheticText = '';
  for (const [k, v] of Object.entries(rawMap)) {
    syntheticText += `${k}: ${v}\n`;
  }

  return parseTextOutput(syntheticText);
}

/**
 * Parses standard multi-line text output from `systeminfo` command
 */
function parseTextOutput(rawText: string): SystemInfoData {
  const lines = rawText.split(/\r?\n/);
  const rawAttributes: Record<string, string | string[]> = {};

  let currentMainKey: string | null = null;
  let currentSubLines: string[] = [];

  const flushGroup = () => {
    if (currentMainKey) {
      if (currentSubLines.length > 0) {
        rawAttributes[currentMainKey] = [...currentSubLines];
      }
      currentSubLines = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/^\uFEFF/, ''); // Strip BOM
    if (!line.trim()) continue;

    // Check if it's a top-level key: "Key Name:    Value"
    // Top-level key usually starts without leading whitespace, or with at most 1 space
    const topKeyMatch = line.match(/^([^:\t\r\n]{2,38}):\s*(.*)$/);

    if (topKeyMatch && !line.startsWith('   ') && !line.startsWith('\t')) {
      flushGroup();
      const rawKey = topKeyMatch[1].trim();
      const rawVal = topKeyMatch[2].trim();
      currentMainKey = rawKey;

      if (rawVal) {
        rawAttributes[rawKey] = rawVal;
      }
    } else if (currentMainKey) {
      // Indented sub-line (e.g. processor list, hotfix KB, network card info)
      const trimmed = line.trim();
      if (trimmed) {
        currentSubLines.push(trimmed);
      }
    }
  }
  flushGroup();

  // Create base structured object
  const data: SystemInfoData = createEmptySystemInfo();
  data.rawAttributes = rawAttributes;

  const hotfixesList: string[] = [];
  const processorsList: string[] = [];
  const networkCardsList: SystemInfoNetworkAdapter[] = [];
  const hyperVMap: Record<string, string> = {};

  let currentNic: SystemInfoNetworkAdapter | null = null;

  for (const [key, value] of Object.entries(rawAttributes)) {
    const lowerKey = key.toLowerCase().trim();
    const mapped = FIELD_MAP[lowerKey];

    if (!mapped) {
      // Check if it's a partial match for Hyper-V or others
      if (lowerKey.includes('hyper-v') || lowerKey.includes('hyperv')) {
        if (typeof value === 'string') hyperVMap[key] = value;
      }
      continue;
    }

    if (mapped === 'processors_group') {
      if (typeof value === 'string' && value && !value.includes('Installed')) {
        processorsList.push(value);
      } else if (Array.isArray(value)) {
        for (const p of value) {
          // Format e.g. [01]: Intel64 Family 6 Model 183 Stepping 1 GenuineIntel ~2200 Mhz
          const pMatch = p.match(/\[\d+\]:\s*(.*)/) || [null, p];
          if (pMatch[1] && pMatch[1].trim()) {
            processorsList.push(pMatch[1].trim());
          }
        }
      }
    } else if (mapped === 'hotfixes_group') {
      const checkHotfixStr = (str: string) => {
        const kbMatches = str.match(/KB\d+/gi);
        if (kbMatches) {
          for (const kb of kbMatches) {
            const normalizedKb = kb.toUpperCase();
            if (!hotfixesList.includes(normalizedKb)) {
              hotfixesList.push(normalizedKb);
            }
          }
        }
      };

      if (typeof value === 'string') {
        checkHotfixStr(value);
      } else if (Array.isArray(value)) {
        for (const item of value) {
          checkHotfixStr(item);
        }
      }
    } else if (mapped === 'network_group') {
      if (Array.isArray(value)) {
        for (const item of value) {
          const nicHeaderMatch = item.match(/\[\d+\]:\s*(.*)/);
          if (nicHeaderMatch) {
            if (currentNic) networkCardsList.push(currentNic);
            currentNic = {
              name: nicHeaderMatch[1].trim(),
              ipAddresses: []
            };
          } else if (currentNic) {
            if (item.toLowerCase().includes('connection name') || item.includes('연결 이름')) {
              const cnMatch = item.match(/:\s*(.*)$/);
              if (cnMatch) currentNic.connectionName = cnMatch[1].trim();
            } else if (item.toLowerCase().includes('dhcp')) {
              const dhcpMatch = item.match(/:\s*(.*)$/);
              if (dhcpMatch) currentNic.dhcpEnabled = /yes|true|예/i.test(dhcpMatch[1].trim());
            } else if (item.match(/\[\d+\]:\s*(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/)) {
              const ipMatch = item.match(/\[\d+\]:\s*(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
              if (ipMatch) currentNic.ipAddresses.push(ipMatch[1].trim());
            }
          }
        }
        if (currentNic) {
          networkCardsList.push(currentNic);
          currentNic = null;
        }
      }
    } else if (mapped === 'hyperv_group') {
      if (Array.isArray(value)) {
        for (const hv of value) {
          const parts = hv.split(':');
          if (parts.length >= 2) {
            hyperVMap[parts[0].trim()] = parts.slice(1).join(':').trim();
          }
        }
      }
    } else if (typeof mapped === 'string') {
      const valStr = Array.isArray(value) ? value.join(', ') : (value || '');

      switch (mapped) {
        case 'totalPhysicalMemoryMb':
          data.totalPhysicalMemoryMb = parseMemoryMb(valStr);
          break;
        case 'availablePhysicalMemoryMb':
          data.availablePhysicalMemoryMb = parseMemoryMb(valStr);
          break;
        case 'virtualMemoryMaxMb':
          data.virtualMemoryMaxMb = parseMemoryMb(valStr);
          break;
        case 'virtualMemoryAvailableMb':
          data.virtualMemoryAvailableMb = parseMemoryMb(valStr);
          break;
        case 'virtualMemoryInUseMb':
          data.virtualMemoryInUseMb = parseMemoryMb(valStr);
          break;
        case 'pageFileLocations':
          data.pageFileLocations = Array.isArray(value) ? value : (valStr ? [valStr] : []);
          break;
        default:
          (data as any)[mapped] = valStr;
          break;
      }
    }
  }

  data.processors = processorsList;
  data.hotfixes = hotfixesList;
  data.networkCards = networkCardsList;
  data.hyperVRequirements = hyperVMap;

  // Granular OS detection and version disambiguation
  data.normalized = normalizeOsMetadata(data.osName, data.osVersion, data.systemType);

  return data;
}

/**
 * High-accuracy OS metadata disambiguation engine
 * Specifically prevents Windows 11 (Build >= 22000) from being misdetected as Windows 10
 */
export function normalizeOsMetadata(rawOsName: string, rawOsVersion: string, rawSystemType: string): SystemInfoNormalizedOS {
  let buildNumber = 0;
  let majorVersion = 10;
  let minorVersion = 0;
  let revisionNumber = 0;

  // Extract build number from formats like:
  // "10.0.26100 N/A Build 26100"
  // "10.0.26100 N/A 빌드 26100"
  // "10.0.26100.8246"
  // "6.1.7601 N/A Build 7601"
  const fullVerMatch = rawOsVersion.match(/(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?/);
  if (fullVerMatch) {
    majorVersion = parseInt(fullVerMatch[1], 10) || 10;
    minorVersion = parseInt(fullVerMatch[2], 10) || 0;
    buildNumber = parseInt(fullVerMatch[3], 10) || 0;
    if (fullVerMatch[4]) {
      revisionNumber = parseInt(fullVerMatch[4], 10);
    }
  }

  // Backup extraction for explicit "Build xxxxx" or "빌드 xxxxx"
  if (!buildNumber) {
    const explicitBuild = rawOsVersion.match(/(?:build|빌드)\s*(\d+)/i);
    if (explicitBuild) {
      buildNumber = parseInt(explicitBuild[1], 10);
    }
  }

  // If revision was not in the 10.0.x.x part, check for .xxxx in the whole version string
  if (!revisionNumber) {
    const revMatch = rawOsVersion.match(/\.\s*(\d{3,5})(?:\s|$|\))/);
    if (revMatch) {
      const candidate = parseInt(revMatch[1], 10);
      if (candidate !== buildNumber) {
        revisionNumber = candidate;
      }
    }
  }

  // Windows 11 begins strictly at build 22000
  const isWindows11 = (buildNumber >= 22000) || (rawOsName.toLowerCase().includes('windows 11'));
  const isWindows10 = (buildNumber >= 10240 && buildNumber < 22000) || (!isWindows11 && rawOsName.toLowerCase().includes('windows 10'));
  const isLegacyWindows = buildNumber > 0 && buildNumber < 10240;

  // Correct Microsoft's backwards-compatibility quirk where ProductName in registry/systeminfo
  // can still read "Microsoft Windows 10 Pro" even on Windows 11 Build 26100.
  let normalizedOsName = rawOsName || (isWindows11 ? 'Microsoft Windows 11' : (isWindows10 ? 'Microsoft Windows 10' : 'Windows'));
  if (isWindows11) {
    if (normalizedOsName.includes('Windows 10')) {
      normalizedOsName = normalizedOsName.replace(/Windows 10/g, 'Windows 11');
    } else if (!normalizedOsName.includes('Windows 11')) {
      normalizedOsName = normalizedOsName.replace(/Windows/g, 'Windows 11');
    }
  }

  const releaseName = resolveReleaseName(buildNumber, isWindows11);
  const edition = extractEdition(normalizedOsName);
  const architecture = resolveArchitecture(rawSystemType, rawOsName);

  // Synthesize clean display name
  const buildStr = revisionNumber ? `${buildNumber}.${revisionNumber}` : `${buildNumber || 'Unknown'}`;
  const displayName = `${normalizedOsName} (${releaseName}, Build ${buildStr})`;
  const fullVersionString = `${majorVersion}.${minorVersion}.${buildStr}`;

  return {
    isWindows11,
    isWindows10,
    isLegacyWindows,
    buildNumber,
    majorVersion,
    minorVersion,
    revisionNumber: revisionNumber > 0 ? revisionNumber : undefined,
    releaseName,
    edition,
    architecture,
    rawOsName,
    normalizedOsName,
    displayName,
    fullVersionString
  };
}

/**
 * Creates a blank SystemInfoData model
 */
export function createEmptySystemInfo(): SystemInfoData {
  return {
    hostName: '',
    osName: '',
    osVersion: '',
    osManufacturer: 'Microsoft Corporation',
    osConfiguration: '',
    osBuildType: '',
    registeredOwner: '',
    registeredOrganization: '',
    productId: '',
    originalInstallDate: '',
    systemBootTime: '',
    systemManufacturer: '',
    systemModel: '',
    systemType: '',
    processors: [],
    biosVersion: '',
    windowsDirectory: 'C:\\Windows',
    systemDirectory: 'C:\\Windows\\system32',
    bootDevice: '',
    systemLocale: '',
    inputLocale: '',
    timeZone: '',
    totalPhysicalMemoryMb: 0,
    availablePhysicalMemoryMb: 0,
    virtualMemoryMaxMb: 0,
    virtualMemoryAvailableMb: 0,
    virtualMemoryInUseMb: 0,
    pageFileLocations: [],
    domain: '',
    logonServer: '',
    hotfixes: [],
    networkCards: [],
    hyperVRequirements: {},
    normalized: {
      isWindows11: false,
      isWindows10: false,
      isLegacyWindows: false,
      buildNumber: 0,
      majorVersion: 10,
      minorVersion: 0,
      releaseName: 'Unknown',
      edition: 'Unknown',
      architecture: 'Unknown',
      rawOsName: '',
      normalizedOsName: 'Windows',
      displayName: 'Windows',
      fullVersionString: ''
    },
    rawAttributes: {}
  };
}

/**
 * Public Parser Entrypoint
 * Accepts either raw multi-line string or CSV output and returns a structured SystemInfoData object.
 */
export function parseSystemInfo(rawOutput: string): SystemInfoData {
  if (!rawOutput || typeof rawOutput !== 'string') {
    return createEmptySystemInfo();
  }

  const trimmed = rawOutput.trim();
  // Check if it's CSV formatted (starts with "Host Name","OS Name" or "호스트 이름","OS 이름")
  if (trimmed.startsWith('"') && trimmed.includes('","')) {
    return parseCsvOutput(trimmed);
  }

  return parseTextOutput(trimmed);
}

/**
 * Executes the native `systeminfo` command on the host machine and parses its output into JSON.
 * @param timeoutMs Maximum execution timeout in milliseconds (default 12000ms)
 */
export async function fetchSystemInfo(timeoutMs: number = 12000): Promise<{
  success: boolean;
  data?: SystemInfoData;
  rawOutput?: string;
  error?: string;
}> {
  try {
    // Run systeminfo via systemApi
    const execPromise = systemApi.runCmd('systeminfo');
    const timeoutPromise = new Promise<{ success: boolean; output?: string; error?: string }>((_, reject) =>
      setTimeout(() => reject(new Error(`systeminfo command timed out after ${timeoutMs}ms`)), timeoutMs)
    );

    const result = await Promise.race([execPromise, timeoutPromise]);

    if (result && result.success && result.output) {
      const parsed = parseSystemInfo(result.output);
      return {
        success: true,
        data: parsed,
        rawOutput: result.output
      };
    } else {
      return {
        success: false,
        error: result?.error || 'Failed to execute systeminfo command'
      };
    }
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || String(err)
    };
  }
}
