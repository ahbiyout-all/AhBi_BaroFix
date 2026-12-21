import type { ScanDomainId } from '@/services/windowsAutoScanner';
import { safeStorage } from '@/utils/safeStorage';

export interface PnpFaultDeviceInput {
  name: string;
  errorCode: number;
  present?: boolean;
  pnpClass?: string;
  deviceId?: string;
  manufacturer?: string;
}

export type PnpDeviceClassificationCategory =
  | 'transient_usb'
  | 'disabled_by_user'
  | 'virtual_adapter'
  | 'persistent_hardware';

export interface ClassifiedPnpDevice extends PnpFaultDeviceInput {
  category: PnpDeviceClassificationCategory;
  reasonKo: string;
  reasonEn: string;
}

export interface PnpClassificationSummary {
  totalCount: number;
  persistentErrors: ClassifiedPnpDevice[];
  transientOrDisabled: ClassifiedPnpDevice[];
  hasPersistentHardwareFault: boolean;
  summaryKo: string;
  summaryEn: string;
}

export interface EnvironmentSuppressedNote {
  id: string;
  domain: ScanDomainId;
  category: 'third_party_av' | 'third_party_fw' | 'transient_usb' | 'managed_policy' | 'laptop_power';
  titleKo: string;
  titleEn: string;
  detailKo: string;
  detailEn: string;
}

export interface EnvironmentContextSummary {
  deviceFormFactor: 'desktop' | 'laptop' | 'vm' | 'unknown';
  hasBattery: boolean;
  isDomainOrMdmManaged: boolean;
  domainOrTenantName?: string;
  thirdPartyAvNames: string[];
  thirdPartyFwNames: string[];
  virtualOrVpnAdapters: string[];
  transientPnpCount: number;
  disabledPnpCount: number;
  suppressedNotes: EnvironmentSuppressedNote[];
}

const KNOWN_AV_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /ahnlab|v3\s*(lite|internet|endpoint|365)|asdsvc|v3svc/i, label: 'AhnLab V3' },
  { regex: /alyac|알약|ayrtsrv|ayupdsrv|estsoft/i, label: 'ALYac (알약)' },
  { regex: /kaspersky|avp(?:svc)?/i, label: 'Kaspersky' },
  { regex: /bitdefender|bdagent|vsserv|gzserv/i, label: 'Bitdefender' },
  { regex: /eset|ekrn|nod32/i, label: 'ESET Security' },
  { regex: /norton|symantec|nsbu/i, label: 'Norton Security' },
  { regex: /avast/i, label: 'Avast Antivirus' },
  { regex: /avg\b/i, label: 'AVG Antivirus' },
  { regex: /mcafee|mfefire|masvc/i, label: 'McAfee' },
  { regex: /trend\s*micro|ntrtscan|tmlisten/i, label: 'Trend Micro' },
  { regex: /malwarebytes|mbamservice/i, label: 'Malwarebytes' },
  { regex: /sophos/i, label: 'Sophos' },
  { regex: /crowdstrike|csfalcon/i, label: 'CrowdStrike Falcon' },
  { regex: /sentinelone|sentinelagent/i, label: 'SentinelOne' }
];

const WINDOWS_BUILTIN_SECURITY_REGEX =
  /^(windows defender|microsoft defender antivirus|windows firewall|windows defender firewall)$/i;

export const detectKnownThirdPartyAvFromList = (
  securityCenterNames: unknown[] = [],
  activeServiceNames: unknown[] = []
): string[] => {
  const detected: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || WINDOWS_BUILTIN_SECURITY_REGEX.test(trimmed)) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      detected.push(trimmed);
    }
  };

  for (const raw of securityCenterNames) {
    const s = String(raw || '').trim();
    if (!s || WINDOWS_BUILTIN_SECURITY_REGEX.test(s)) continue;
    const known = KNOWN_AV_PATTERNS.find((p) => p.regex.test(s));
    pushUnique(known ? known.label : s);
  }

  for (const rawSvc of activeServiceNames) {
    const svc = String(rawSvc || '').trim();
    if (!svc) continue;
    const known = KNOWN_AV_PATTERNS.find((p) => p.regex.test(svc));
    if (known) {
      pushUnique(known.label);
    }
  }

  return detected;
};

export const detectKnownThirdPartyFwFromList = (
  firewallProductNames: unknown[] = [],
  activeServiceNames: unknown[] = [],
  thirdPartyAvNames: string[] = []
): string[] => {
  const detected: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || WINDOWS_BUILTIN_SECURITY_REGEX.test(trimmed)) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      detected.push(trimmed);
    }
  };

  for (const raw of firewallProductNames) {
    const s = String(raw || '').trim();
    if (!s || WINDOWS_BUILTIN_SECURITY_REGEX.test(s)) continue;
    const known = KNOWN_AV_PATTERNS.find((p) => p.regex.test(s));
    pushUnique(known ? known.label : s);
  }

  for (const rawSvc of activeServiceNames) {
    const svc = String(rawSvc || '').trim();
    if (!svc) continue;
    if (/glasswire|simplewall|comodo|zonealarm|tinywall|mfefire|v3fw|nortonfw/i.test(svc)) {
      pushUnique(svc);
    }
  }

  // Suite products such as V3 Internet Security, Kaspersky, Bitdefender, Norton, ESET often replace Windows Firewall too
  for (const av of thirdPartyAvNames) {
    if (/internet security|kaspersky|bitdefender|eset|norton|mcafee|sophos|comodo/i.test(av)) {
      pushUnique(av);
    }
  }

  return detected;
};

const VIRTUAL_OR_VPN_ADAPTER_REGEX =
  /(wireguard|wintun|tap-?windows|openvpn|zerotier|tailscale|nordlynx|protonvpn|hyper-v|vethernet|vmware|virtualbox|vboxnet|loopback|teredo|wsl)/i;

export const filterVirtualVpnAdapterNames = (names: unknown[] = []): string[] => {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of names) {
    const s = String(raw || '').trim();
    if (!s) continue;
    if (VIRTUAL_OR_VPN_ADAPTER_REGEX.test(s) && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  return out;
};

const REMOVABLE_DEVICE_ID_REGEX = /^(USB|USBSTOR|HID|BTH|BTHENUM|BTHLE|WPD|SWD\\WPDBUSENUM|SWD\\MMDEVAPI)\\/i;
const REMOVABLE_DEVICE_NAME_REGEX =
  /(usb|bluetooth|블루투스|mtp|adb|android|iphone|card\s*reader|sdhc|flash\s*disk|mass\s*storage|dongle|receiver|webcam|camera|headset|earbuds|wireless\s*controller|gamepad|hub)/i;
const CORE_INTERNAL_BUS_REGEX = /^(PCI|ACPI|SCSI|NVME|DISPLAY|INTELAUDIO|HDAUDIO)\\/i;

export const classifyPnpFaultDevices = (
  devices: PnpFaultDeviceInput[]
): PnpClassificationSummary => {
  const persistentErrors: ClassifiedPnpDevice[] = [];
  const transientOrDisabled: ClassifiedPnpDevice[] = [];

  for (const dev of devices) {
    const name = String(dev.name || 'Unknown Device').trim();
    const errorCode = Number(dev.errorCode || 0);
    if (errorCode === 0) continue;

    const deviceId = String(dev.deviceId || '').trim();
    const pnpClass = String(dev.pnpClass || '').trim();
    const isPresent = dev.present !== false;
    const isCoreInternal = CORE_INTERNAL_BUS_REGEX.test(deviceId);

    // 1. User intentionally disabled the device in Device Manager (Code 22)
    if (errorCode === 22) {
      transientOrDisabled.push({
        ...dev,
        name,
        category: 'disabled_by_user',
        reasonKo: `사용자 수동 사용 안 함 설정 (Code 22)`,
        reasonEn: `Manually disabled in Device Manager (Code 22)`
      });
      continue;
    }

    // 2. Virtual/VPN driver node (unless non-present virtual NIC needs cleanup, still non-hardware)
    if (VIRTUAL_OR_VPN_ADAPTER_REGEX.test(name) || /^ROOT\\.*(VBOX|VMWARE|VDRV|NET)/i.test(deviceId)) {
      transientOrDisabled.push({
        ...dev,
        name,
        category: 'virtual_adapter',
        reasonKo: `가상화·VPN 어댑터 임시 상태 (Code ${errorCode})`,
        reasonEn: `Virtual/VPN adapter state (Code ${errorCode})`
      });
      continue;
    }

    // 3. Disconnected / temporarily attached USB / Bluetooth / MTP / safe-removal state
    const isRemovableIdentity =
      REMOVABLE_DEVICE_ID_REGEX.test(deviceId) ||
      (!isCoreInternal &&
        (REMOVABLE_DEVICE_NAME_REGEX.test(name) ||
          /^(USB|WPD|Bluetooth|HIDClass|Camera|Image)$/i.test(pnpClass)));

    const isTransientCode =
      errorCode === 45 || // Currently not connected to computer
      errorCode === 21 || // Windows is removing this device
      errorCode === 47 || // Prepared for safe removal
      !isPresent ||
      (isRemovableIdentity && (errorCode === 28 || errorCode === 43 || errorCode === 10 || errorCode === 38));

    if (isTransientCode && (isRemovableIdentity || errorCode === 45 || !isPresent || errorCode === 47 || errorCode === 21)) {
      transientOrDisabled.push({
        ...dev,
        name,
        category: 'transient_usb',
        reasonKo:
          errorCode === 45 || !isPresent
            ? `임시 연결·분리된 USB/주변장치 (Code ${errorCode} · 현재 미연결)`
            : errorCode === 47 || errorCode === 21
            ? `안전 제거 대기 또는 일시 인식 중 (Code ${errorCode})`
            : `외장 USB/블루투스 주변장치 일시 인식 오류 (Code ${errorCode})`,
        reasonEn:
          errorCode === 45 || !isPresent
            ? `Temporarily attached or unplugged USB/peripheral (Code ${errorCode})`
            : errorCode === 47 || errorCode === 21
            ? `Device safe-removal/teardown in progress (Code ${errorCode})`
            : `Transient external USB/Bluetooth device state (Code ${errorCode})`
      });
      continue;
    }

    // 4. Persistent internal or critical hardware driver error
    persistentErrors.push({
      ...dev,
      name,
      category: 'persistent_hardware',
      reasonKo: `시스템 하드웨어 드라이버 오류 (Code ${errorCode})`,
      reasonEn: `Persistent hardware driver error (Code ${errorCode})`
    });
  }

  const totalCount = persistentErrors.length + transientOrDisabled.length;
  const hasPersistentHardwareFault = persistentErrors.length > 0;

  let summaryKo = '오류 장치 0개';
  let summaryEn = '0 errors';

  if (hasPersistentHardwareFault) {
    const names = persistentErrors
      .slice(0, 3)
      .map((d) => `${d.name} (Code ${d.errorCode})`)
      .join(', ');
    summaryKo =
      transientOrDisabled.length > 0
        ? `하드웨어 오류 ${persistentErrors.length}개 (${names}) · 임시 USB/사용중지 ${transientOrDisabled.length}건 제외`
        : `오류 장치 ${persistentErrors.length}개 (${names})`;
    summaryEn =
      transientOrDisabled.length > 0
        ? `${persistentErrors.length} persistent error(s) (${names}) · ${transientOrDisabled.length} transient excluded`
        : `${persistentErrors.length} error device(s) (${names})`;
  } else if (transientOrDisabled.length > 0) {
    const sample = transientOrDisabled
      .slice(0, 2)
      .map((d) => `${d.name} (Code ${d.errorCode})`)
      .join(', ');
    summaryKo = `내부 드라이버 정상 · 임시 USB/사용중지 ${transientOrDisabled.length}건 환경 제외 (${sample})`;
    summaryEn = `Core drivers OK · ${transientOrDisabled.length} transient USB/disabled excluded (${sample})`;
  }

  return {
    totalCount,
    persistentErrors,
    transientOrDisabled,
    hasPersistentHardwareFault,
    summaryKo,
    summaryEn
  };
};

export interface DefenderEnvironmentEvaluation {
  defenderStopSuppressed: boolean;
  defenderStaleSuppressed: boolean;
  firewallStopSuppressed: boolean;
  firewallProfileSuppressed: boolean;
  notes: EnvironmentSuppressedNote[];
}

export const evaluateSecurityEnvironment = (input: {
  winDefendStatus: string;
  defRealtimeOk?: boolean;
  sigAgeDays?: number;
  firewallStatus: string;
  disabledFwProfiles?: string[];
  thirdPartyAvNames: string[];
  thirdPartyFwNames: string[];
}): DefenderEnvironmentEvaluation => {
  const notes: EnvironmentSuppressedNote[] = [];
  const hasThirdPartyAv = input.thirdPartyAvNames.length > 0;
  const hasThirdPartyFw = input.thirdPartyFwNames.length > 0;
  const avList = input.thirdPartyAvNames.join(', ');
  const fwList = input.thirdPartyFwNames.join(', ');

  const defStopped = input.winDefendStatus === 'Stopped' || input.winDefendStatus === 'Disabled';
  const defOffOrStale = input.defRealtimeOk === false || Number(input.sigAgeDays || 0) > 7;
  const fwStopped = input.firewallStatus === 'Stopped';
  const fwProfilesDisabled = Array.isArray(input.disabledFwProfiles) && input.disabledFwProfiles.length > 0;

  const defenderStopSuppressed = defStopped && hasThirdPartyAv;
  const defenderStaleSuppressed = defOffOrStale && hasThirdPartyAv;
  const firewallStopSuppressed = fwStopped && hasThirdPartyFw;
  const firewallProfileSuppressed = fwProfilesDisabled && hasThirdPartyFw;

  if (defenderStopSuppressed || defenderStaleSuppressed) {
    notes.push({
      id: 'env-note-third-party-av',
      domain: 'security_shell',
      category: 'third_party_av',
      titleKo: `타사 백신(${avList}) 사용으로 Windows Defender 자동 대기 상태 확인`,
      titleEn: `Windows Defender standby explained by ${avList}`,
      detailKo: `사용자 PC에 ${avList} 백신이 설치·활성화되어 있어 Windows Defender 서비스가 자동 대기(중지) 상태로 전환된 정상 환경입니다. 강제 재활성화를 건너뛰었습니다.`,
      detailEn: `${avList} is actively registered in Windows Security Center; Windows Defender standby is expected and excluded from critical errors.`
    });
  }

  if (firewallStopSuppressed || firewallProfileSuppressed) {
    notes.push({
      id: 'env-note-third-party-fw',
      domain: 'security_shell',
      category: 'third_party_fw',
      titleKo: `타사 보안 방화벽(${fwList}) 제어로 Windows 방화벽 상태 제외`,
      titleEn: `Windows Firewall state managed by ${fwList}`,
      detailKo: `${fwList} 방화벽 모듈이 네트워크 보호를 담당하고 있어 Windows 방화벽 비활성 경고를 환경 맞춤 제외했습니다.`,
      detailEn: `${fwList} manages host firewall filtering; Windows Firewall state alert was contextually filtered.`
    });
  }

  return {
    defenderStopSuppressed,
    defenderStaleSuppressed,
    firewallStopSuppressed,
    firewallProfileSuppressed,
    notes
  };
};

export interface PolicyEnvironmentEvaluation {
  wuPolicySuppressed: boolean;
  telemetryPolicySuppressed: boolean;
  defenderPolicySuppressed: boolean;
  notes: EnvironmentSuppressedNote[];
}

export const evaluatePolicyEnvironment = (input: {
  isDomainOrMdmManaged: boolean;
  domainOrTenantName?: string;
  wuPolicyDisabled?: boolean;
  telemetryPolicyDisabled?: boolean;
  defenderPolicyManaged?: boolean;
}): PolicyEnvironmentEvaluation => {
  const notes: EnvironmentSuppressedNote[] = [];
  if (!input.isDomainOrMdmManaged) {
    return {
      wuPolicySuppressed: false,
      telemetryPolicySuppressed: false,
      defenderPolicySuppressed: false,
      notes
    };
  }

  const orgLabel = input.domainOrTenantName?.trim() || 'Enterprise/MDM';
  const wuPolicySuppressed = Boolean(input.wuPolicyDisabled);
  const telemetryPolicySuppressed = Boolean(input.telemetryPolicyDisabled);
  const defenderPolicySuppressed = Boolean(input.defenderPolicyManaged);

  if (wuPolicySuppressed) {
    notes.push({
      id: 'env-note-gpo-wu',
      domain: 'update_store',
      category: 'managed_policy',
      titleKo: `조직 정책(${orgLabel})에 의한 Windows Update 관리 상태 감지`,
      titleEn: `Windows Update controlled by ${orgLabel} policy`,
      detailKo: `도메인 또는 MDM(WSUS/Intune) 정책으로 자동 업데이트가 중앙 관리 중입니다. 일반 OS 손상 오류와 구분하여 안내합니다.`,
      detailEn: `Windows Update settings are managed centrally by ${orgLabel} GPO/MDM rather than damaged locally.`
    });
  }

  if (telemetryPolicySuppressed) {
    notes.push({
      id: 'env-note-gpo-telemetry',
      domain: 'security_shell',
      category: 'managed_policy',
      titleKo: `조직 정책(${orgLabel})에 의한 진단 데이터 제한 확인`,
      titleEn: `Telemetry restricted by ${orgLabel} policy`,
      detailKo: `관리자 그룹 정책(AllowTelemetry) 설정이므로 무단 변조로 판정하지 않습니다.`,
      detailEn: `Configured by organization group policy (AllowTelemetry); excluded from tampering warnings.`
    });
  }

  if (defenderPolicySuppressed) {
    notes.push({
      id: 'env-note-gpo-defender',
      domain: 'security_shell',
      category: 'managed_policy',
      titleKo: `조직 정책(${orgLabel})에 의한 보안 에이전트 제어 감지`,
      titleEn: `Endpoint security managed by ${orgLabel} policy`,
      detailKo: `기업용 보안 정책(GPO/MDM)으로 Defender 설정이 잠겨 있어 강제 변경을 건너뜁니다.`,
      detailEn: `Defender configuration is locked by organization policy; automatic override skipped.`
    });
  }

  return {
    wuPolicySuppressed,
    telemetryPolicySuppressed,
    defenderPolicySuppressed,
    notes
  };
};

export interface DomainPolicyFlags {
  wuPolicyDisabled?: boolean;
  telemetryPolicyDisabled?: boolean;
  defenderPolicyManaged?: boolean;
}

export interface PolicyLockableIssue {
  id: string;
  recommendedFixKey: string;
  safeToBatch: boolean;
  policyLocked?: boolean;
  policyLockReasonKo?: string;
  policyLockReasonEn?: string;
}

export const applyPolicyLocksToIssues = <T extends PolicyLockableIssue>(
  issues: T[],
  policyEval: PolicyEnvironmentEvaluation,
  domainOrTenantName?: string
): { issues: T[]; lockedCount: number } => {
  if (
    !policyEval.wuPolicySuppressed &&
    !policyEval.telemetryPolicySuppressed &&
    !policyEval.defenderPolicySuppressed
  ) {
    return { issues, lockedCount: 0 };
  }

  const orgLabel = domainOrTenantName?.trim() || 'Enterprise/MDM';
  let lockedCount = 0;

  const updated = issues.map((issue) => {
    const isWuLocked =
      policyEval.wuPolicySuppressed &&
      (issue.id === 'svc_wu_policy_blocked' ||
        issue.id === 'svc_wu_disabled' ||
        issue.recommendedFixKey === 'fixWUPolicies');
    const isDefenderLocked =
      policyEval.defenderPolicySuppressed &&
      (issue.id === 'sec_defender_stopped' ||
        issue.id === 'sec_defender_stale' ||
        issue.id === 'sec_defender_disabled' ||
        issue.recommendedFixKey === 'fixDefender' ||
        issue.recommendedFixKey === 'resetDefenderSigs');
    const isTelemetryLocked =
      policyEval.telemetryPolicySuppressed && /telemetry/i.test(issue.id);

    if (!isWuLocked && !isDefenderLocked && !isTelemetryLocked) {
      return issue;
    }

    lockedCount += 1;
    const areaKo = isWuLocked
      ? 'Windows Update'
      : isDefenderLocked
      ? 'Defender 보안'
      : '진단 데이터(Telemetry)';
    const areaEn = isWuLocked
      ? 'Windows Update'
      : isDefenderLocked
      ? 'Defender security'
      : 'Telemetry';

    return {
      ...issue,
      safeToBatch: false,
      policyLocked: true,
      policyLockReasonKo: `조직 정책(${orgLabel})으로 잠긴 ${areaKo} 항목 — 일괄 복구에서 자동 제외`,
      policyLockReasonEn: `${areaEn} locked by ${orgLabel} policy — auto-excluded from batch repair`
    };
  });

  return { issues: updated, lockedCount };
};

export interface EnterpriseManagementDetection {
  isManaged: boolean;
  label?: string;
  source: 'domain' | 'entra' | 'mdm' | 'none';
}

export const detectMdmOrEntraManagement = (input: {
  partOfDomain?: boolean;
  domainName?: string;
  mdmEnrolled?: boolean;
  mdmProvider?: string;
  entraJoined?: boolean;
  entraTenantHint?: string;
}): EnterpriseManagementDetection => {
  const dom = String(input.domainName || '').trim();
  if (input.partOfDomain && dom && !/^workgroup$/i.test(dom)) {
    return { isManaged: true, label: dom, source: 'domain' };
  }
  if (input.partOfDomain) {
    return { isManaged: true, label: dom || 'AD Domain', source: 'domain' };
  }
  if (input.mdmEnrolled) {
    const prov = String(input.mdmProvider || '').trim();
    const label =
      prov && !/^ms dm server$/i.test(prov) ? prov : 'Intune/MDM';
    return { isManaged: true, label, source: 'mdm' };
  }
  if (input.entraJoined) {
    const hint = String(input.entraTenantHint || '').trim();
    return { isManaged: true, label: hint || 'Entra ID / Azure AD', source: 'entra' };
  }
  return { isManaged: false, source: 'none' };
};

export const buildPreviewEnvironmentContext = (): EnvironmentContextSummary => ({
  deviceFormFactor: 'desktop',
  hasBattery: false,
  isDomainOrMdmManaged: false,
  thirdPartyAvNames: ['AhnLab V3 (Preview Simulation)'],
  thirdPartyFwNames: [],
  virtualOrVpnAdapters: ['Hyper-V Virtual Ethernet Adapter'],
  transientPnpCount: 1,
  disabledPnpCount: 0,
  suppressedNotes: [
    {
      id: 'preview-env-av',
      domain: 'security_shell',
      category: 'third_party_av',
      titleKo: '타사 백신(AhnLab V3) 보호 환경 감지 · Defender 중지 오진 방지 적용',
      titleEn: 'Third-party AV (AhnLab V3) detected · Defender false-positive suppressed',
      detailKo: 'Windows Defender가 중지되어 있어도 SecurityCenter2에 등록된 활성 타사 백신이 확인되면 정상 대기 상태로 판정합니다.',
      detailEn: 'Registered third-party antivirus puts Windows Defender in expected standby mode.'
    },
    {
      id: 'preview-env-usb',
      domain: 'bsod_driver',
      category: 'transient_usb',
      titleKo: '임시 USB 장치(Code 45) 1건 환경 필터링 · 핵심 장치 정상',
      titleEn: '1 transient disconnected USB device (Code 45) filtered',
      detailKo: '현재 연결 해제된 임시 USB/외장 장치 코드는 내부 하드웨어 드라이버 오류와 분리해 불필요한 PnP 복구를 실행하지 않습니다.',
      detailEn: 'Temporarily unplugged USB devices are separated from persistent internal hardware driver faults.'
    }
  ]
});

// ---------------------------------------------------------------------------
// Policy Lock Manual Override Audit Log (v0.20.0)
// ---------------------------------------------------------------------------

export const POLICY_OVERRIDE_STORAGE_KEY = 'ahbi_policy_override_log_v1';
const MAX_POLICY_OVERRIDE_ENTRIES = 100;

export interface PolicyLockOverrideEntry {
  issueId: string;
  titleKo: string;
  titleEn: string;
  unlockedAt: string;
  reportId?: string;
  action: 'unlocked' | 'relocked';
  policyReasonKo?: string;
  policyReasonEn?: string;
  reasonNote?: string;
}

export const listPolicyLockOverrides = (): PolicyLockOverrideEntry[] => {
  try {
    const raw = safeStorage.getItem(POLICY_OVERRIDE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PolicyLockOverrideEntry =>
        Boolean(
          item &&
            typeof item.issueId === 'string' &&
            typeof item.unlockedAt === 'string' &&
            (item.action === 'unlocked' || item.action === 'relocked')
        )
    );
  } catch {
    return [];
  }
};

export const recordPolicyLockOverride = (
  entry: Omit<PolicyLockOverrideEntry, 'unlockedAt'> & { unlockedAt?: string }
): PolicyLockOverrideEntry => {
  const cleanedNote =
    typeof entry.reasonNote === 'string' && entry.reasonNote.trim()
      ? entry.reasonNote.trim().slice(0, 200)
      : undefined;
  const fullEntry: PolicyLockOverrideEntry = {
    ...entry,
    ...(cleanedNote ? { reasonNote: cleanedNote } : {}),
    unlockedAt: entry.unlockedAt || new Date().toISOString()
  };
  if (!cleanedNote) {
    delete fullEntry.reasonNote;
  }
  const existing = listPolicyLockOverrides();
  const next = [fullEntry, ...existing].slice(0, MAX_POLICY_OVERRIDE_ENTRIES);
  safeStorage.setItem(POLICY_OVERRIDE_STORAGE_KEY, JSON.stringify(next));
  return fullEntry;
};

export const clearPolicyLockOverrides = (): void => {
  safeStorage.removeItem(POLICY_OVERRIDE_STORAGE_KEY);
};
