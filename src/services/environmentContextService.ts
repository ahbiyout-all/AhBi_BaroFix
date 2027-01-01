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

export type EnvironmentSuppressedNoteCategory =
  | 'third_party_av'
  | 'third_party_fw'
  | 'transient_usb'
  | 'managed_policy'
  | 'laptop_power'
  | 'vm_guest'
  | 'virtual_vpn'
  | 'storage_pressure'
  | 'pending_reboot'
  | 'security_stack'
  | 'hybrid_gpu'
  | 'legacy_os'
  | 'telemetry_fallback'
  | 'corroboration_guard';

export interface EnvironmentSuppressedNote {
  id: string;
  domain: ScanDomainId;
  category: EnvironmentSuppressedNoteCategory;
  titleKo: string;
  titleEn: string;
  detailKo: string;
  detailEn: string;
}

export type EnvironmentRelationshipSeverity = 'protected' | 'advisory' | 'info';

export type EnvironmentRelationshipType =
  | 'security_handoff'
  | 'security_conflict'
  | 'policy_lock'
  | 'encryption_recovery'
  | 'hardware_formfactor'
  | 'vm_virtualization'
  | 'virtual_network'
  | 'storage_update_chain'
  | 'reboot_cascade'
  | 'uptime_memory'
  | 'device_isolation'
  | 'restore_safety'
  | 'hybrid_gpu'
  | 'legacy_platform';

export interface EnvironmentRelationship {
  id: string;
  relationType: EnvironmentRelationshipType;
  severity: EnvironmentRelationshipSeverity;
  domains: ScanDomainId[];
  causeKo: string;
  causeEn: string;
  effectKo: string;
  effectEn: string;
  guidanceKo: string;
  guidanceEn: string;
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
  relationships?: EnvironmentRelationship[];
  environmentRiskLevel?: 'normal' | 'attention' | 'managed';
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

export interface EnvironmentRelationshipInput {
  deviceFormFactor: 'desktop' | 'laptop' | 'vm' | 'unknown';
  hasBattery: boolean;
  batteryHealthPct?: number | null;
  isDomainOrMdmManaged: boolean;
  domainOrTenantName?: string;
  thirdPartyAvNames: string[];
  thirdPartyFwNames: string[];
  virtualOrVpnAdapters: string[];
  transientPnpCount: number;
  disabledPnpCount: number;
  pendingReboot?: boolean;
  uptimeHours?: number;
  ramUsedPercent?: number;
  cFreeGb?: number;
  cFreePercent?: number;
  bitLockerStatus?: string;
  secureBoot?: string;
  tpmSummary?: string;
  osBuild?: string;
  gpuSummary?: string;
  shadowCopyCount?: number | null;
  isWinPE?: boolean;
  isOfflineTarget?: boolean;
  issueDomains?: ScanDomainId[];
  issueCount?: number;
  policyLockedCount?: number;
  editionId?: string;
  isWindowsHome?: boolean;
}

export interface EnvironmentRelationshipResult {
  relationships: EnvironmentRelationship[];
  additionalNotes: EnvironmentSuppressedNote[];
  environmentRiskLevel: 'normal' | 'attention' | 'managed';
}

const isBitLockerActive = (status?: string): boolean => {
  const s = String(status || '').trim().toLowerCase();
  if (!s || s === 'unknown' || s === 'off' || s === 'fully decrypted' || s === 'disabled') return false;
  return /(on|encrypted|protection|active|locked|사용|암호화|켜짐)/i.test(s);
};

const isDualGpuSummary = (gpuSummary?: string): boolean => {
  const s = String(gpuSummary || '').trim();
  if (!s) return false;
  if (/[|+]/.test(s)) return true;
  const hasIntegrated = /(intel|radeon\(tm\)\s*graphics|amd\s*radeon\s*\d+m)/i.test(s);
  const hasDiscrete = /(nvidia|geforce|rtx|gtx|quadro|rx\s*\d{3,4})/i.test(s);
  return hasIntegrated && hasDiscrete;
};

export const evaluateEnvironmentRelationships = (
  input: EnvironmentRelationshipInput
): EnvironmentRelationshipResult => {
  const relationships: EnvironmentRelationship[] = [];
  const additionalNotes: EnvironmentSuppressedNote[] = [];
  const issueDomains = new Set<ScanDomainId>(input.issueDomains || []);
  const issueCount = input.issueCount ?? issueDomains.size;
  const orgLabel = input.domainOrTenantName?.trim() || 'Enterprise/MDM';

  // 1. Multi-AV engine conflict (2+ third-party AV products)
  if (input.thirdPartyAvNames.length >= 2) {
    const avList = input.thirdPartyAvNames.join(', ');
    relationships.push({
      id: 'rel-multi-av-conflict',
      relationType: 'security_conflict',
      severity: 'advisory',
      domains: ['security_shell', 'perf_power', 'bsod_driver'],
      causeKo: `복수 타사 백신 동시 감지 (${avList})`,
      causeEn: `Multiple third-party AV products (${avList})`,
      effectKo: '실시간 감시 충돌로 속도 저하·업데이트 실패·BSOD 위험 증가',
      effectEn: 'Competing realtime filters increase stalls, update errors, and BSOD risk',
      guidanceKo: '주력 백신 1개만 유지하고 나머지 백신의 실시간 감시 제거를 권장합니다.',
      guidanceEn: 'Keep a single primary antivirus engine and remove duplicate realtime suites.'
    });
    additionalNotes.push({
      id: 'env-note-multi-av-conflict',
      domain: 'security_shell',
      category: 'security_stack',
      titleKo: `복수 타사 백신(${avList}) 동시 활성화 충돌 위험`,
      titleEn: `Multiple third-party AV conflict (${avList})`,
      detailKo: '2개 이상의 백신 엔진이 동시에 실행 중이면 파일 잠금·부팅 지연·커널 충돌(BSOD)의 원인이 될 수 있습니다.',
      detailEn: 'Running two or more active antivirus suites can cause lockups, slow boot, and kernel crashes.'
    });
  } else if (input.thirdPartyAvNames.length === 1 || input.thirdPartyFwNames.length > 0) {
    const parts: string[] = [];
    if (input.thirdPartyAvNames.length > 0) parts.push(`AV: ${input.thirdPartyAvNames.join(', ')}`);
    if (input.thirdPartyFwNames.length > 0) parts.push(`FW: ${input.thirdPartyFwNames.join(', ')}`);
    relationships.push({
      id: 'rel-security-handoff',
      relationType: 'security_handoff',
      severity: 'protected',
      domains: ['security_shell'],
      causeKo: `타사 보안 솔루션 보호 중 (${parts.join(' · ')})`,
      causeEn: `Third-party security stack active (${parts.join(' · ')})`,
      effectKo: 'Windows Defender/방화벽 대기 상태를 정상으로 판정하고 강제 복구를 건너뜀',
      effectEn: 'Defender/Firewall standby treated as expected and excluded from forced resets',
      guidanceKo: '보안 갱신 및 차단은 설치된 타사 보안 프로그램에서 관리하세요.',
      guidanceEn: 'Manage definitions and firewall rules inside your active security suite.'
    });
  }

  // 2. Domain / MDM / Entra policy + BitLocker recovery relationship
  const bitLockerOn = isBitLockerActive(input.bitLockerStatus);
  if (input.isDomainOrMdmManaged) {
    relationships.push({
      id: 'rel-managed-policy',
      relationType: 'policy_lock',
      severity: 'protected',
      domains: ['update_store', 'security_shell'],
      causeKo: `조직 정책 관리 PC (${orgLabel})`,
      causeEn: `Policy-managed device (${orgLabel})`,
      effectKo: `중앙 정책 잠금 항목 ${input.policyLockedCount ?? 0}건 일괄 복구 자동 제외`,
      effectEn: `${input.policyLockedCount ?? 0} centrally locked item(s) auto-excluded from batch repair`,
      guidanceKo: '현장 점검 시 조직 정책 변경이 필요한 항목은 관리자 승인 후 개별 해제하세요.',
      guidanceEn: 'Obtain admin approval before overriding centrally managed policies.'
    });
  }

  const isHomeEdition =
    typeof input.isWindowsHome === 'boolean'
      ? input.isWindowsHome
      : /^(?:Core|CoreN|CoreSingleLanguage|CoreCountrySpecific|CoreConnected|CoreConnectedN|CoreConnectedSingleLanguage|Home|HomeN|HomeSingleLanguage)$/i.test(
          String(input.editionId || '').trim()
        );

  if (isHomeEdition) {
    const edLabel = input.editionId?.trim() || 'Home';
    relationships.push({
      id: 'rel-windows-home-compat',
      relationType: 'policy_lock',
      severity: 'advisory',
      domains: ['security_shell', 'update_store'],
      causeKo: `Windows Home 에디션 (${edLabel}) 호환 보호 활성`,
      causeEn: `Windows Home (${edLabel}) compatibility mode`,
      effectKo: 'Hyper-V·gpupdate·secedit·정식 BitLocker 관리 도구 미포함 환경에 맞춰 대체 복구 경로를 자동 적용',
      effectEn: 'Adapts repairs for missing Hyper-V, gpupdate, secedit, and full BitLocker UI',
      guidanceKo: 'UAC 복구는 레지스트리 직접 복원(EnableLUA=1)으로 처리되며, gpedit.msc는 .mum 패키지 존재 시에만 설치합니다.',
      guidanceEn: 'UAC recovery uses direct registry fallback (EnableLUA=1); gpedit installs only when servicing packages exist.'
    });
    additionalNotes.push({
      id: 'env-note-windows-home-compat',
      domain: 'security_shell',
      category: 'managed_policy',
      titleKo: `Windows Home(${edLabel}) 호환 대비책 자동 적용`,
      titleEn: `Windows Home (${edLabel}) safeguards active`,
      detailKo: 'Hyper-V 재시작은 사전 차단되며, 그룹 정책/보안 정책 복구는 Home 안전 폴백으로 실행됩니다.',
      detailEn: 'Hyper-V restart is blocked pre-flight and GPO/security policy repairs use Home-safe fallbacks.'
    });
  }

  if (bitLockerOn && (input.isDomainOrMdmManaged || input.isWinPE || input.isOfflineTarget || isHomeEdition)) {
    const triggerKo =
      input.isWinPE || input.isOfflineTarget
        ? isHomeEdition
          ? 'WinPE/오프라인 복구 + 장치 암호화(BitLocker) 활성'
          : 'WinPE/오프라인 복구 + BitLocker 암호화 활성'
        : isHomeEdition
        ? 'Windows Home 장치 암호화(Device Encryption) 활성'
        : `조직 관리(${orgLabel}) + BitLocker 암호화 활성`;
    const triggerEn =
      input.isWinPE || input.isOfflineTarget
        ? isHomeEdition
          ? 'WinPE/offline repair + Device Encryption (BitLocker) active'
          : 'WinPE/offline repair + BitLocker active'
        : isHomeEdition
        ? 'Windows Home Device Encryption active'
        : `Managed PC (${orgLabel}) + BitLocker active`;
    const guidanceKo = isHomeEdition
      ? 'Windows Home은 정식 BitLocker 관리 화면 대신 Microsoft 계정 연동 장치 암호화를 사용합니다. BCD·BIOS 변경 전 Microsoft 계정에서 48자리 복구 키를 확인하세요.'
      : '복구 또는 펌웨어 변경 전에 Microsoft/AD/Intune에 백업된 48자리 복구 키를 확인하세요.';
    const guidanceEn = isHomeEdition
      ? 'Windows Home uses Microsoft-account-linked Device Encryption rather than full BitLocker UI. Confirm your 48-digit recovery key online before BCD/BIOS edits.'
      : 'Verify your 48-digit BitLocker recovery key in Microsoft/AD/Intune before BCD/BIOS edits.';
    relationships.push({
      id: 'rel-bitlocker-recovery',
      relationType: 'encryption_recovery',
      severity: 'advisory',
      domains: ['integrity_disk', 'bsod_driver'],
      causeKo: triggerKo,
      causeEn: triggerEn,
      effectKo: isHomeEdition
        ? '부팅(BCD)·TPM·BIOS 작업 시 장치 암호화 복구 키 요구 가능'
        : '부팅(BCD)·TPM·BIOS 작업 시 BitLocker 복구 키 요구 가능',
      effectEn: 'BCD, TPM, or BIOS changes may prompt for the recovery key',
      guidanceKo,
      guidanceEn
    });
  }

  // 3. Pending reboot cascade across domains
  if (input.pendingReboot) {
    relationships.push({
      id: 'rel-pending-reboot-cascade',
      relationType: 'reboot_cascade',
      severity: 'advisory',
      domains: ['update_store', 'integrity_disk', 'apps_runtime', 'bsod_driver'],
      causeKo: '재부팅 대기 상태 감지 (Pending Reboot)',
      causeEn: 'Pending OS reboot detected',
      effectKo: '파일·서비스 잠금으로 업데이트/무결성/드라이버 오류가 일시 오진될 수 있음',
      effectEn: 'Locked servicing files may trigger transient update, SFC, or driver warnings',
      guidanceKo: '추가 복구 전 PC를 1회 완전히 다시 시작한 뒤 재스캔하는 것이 가장 정확합니다.',
      guidanceEn: 'Perform a full restart and re-scan before applying deeper repairs.'
    });
    additionalNotes.push({
      id: 'env-note-pending-reboot',
      domain: 'update_store',
      category: 'pending_reboot',
      titleKo: '재부팅 대기 상태와 타 영역 오류 연쇄 가능성',
      titleEn: 'Pending reboot may cascade into other domain checks',
      detailKo: '대기 중인 업데이트/설치 작업이 끝나지 않아 CBS·드라이버·앱 런타임 점검 결과가 일시적으로 낮아질 수 있습니다.',
      detailEn: 'Unfinished update/installer restarts can temporarily depress servicing, driver, and app checks.'
    });
  }

  // 4. Low OS disk space <-> Update / Integrity / Restore Point chain
  const cFreeGb = typeof input.cFreeGb === 'number' ? input.cFreeGb : undefined;
  const cFreePct = typeof input.cFreePercent === 'number' ? input.cFreePercent : undefined;
  const isLowDisk =
    (cFreeGb !== undefined && cFreeGb < 20) || (cFreePct !== undefined && cFreePct < 15);
  if (isLowDisk) {
    const sizeText =
      cFreeGb !== undefined && cFreePct !== undefined
        ? `${cFreeGb}GB (${cFreePct}%)`
        : cFreeGb !== undefined
        ? `${cFreeGb}GB`
        : `${cFreePct}%`;
    relationships.push({
      id: 'rel-storage-update-chain',
      relationType: 'storage_update_chain',
      severity: 'advisory',
      domains: ['update_store', 'integrity_disk', 'perf_power'],
      causeKo: `시스템 볼륨 여유 공간 부족 (${sizeText})`,
      causeEn: `Low system volume free space (${sizeText})`,
      effectKo: '업데이트 임시 설치 실패·DISM/복원 지점 생성 중단·가상메모리 병목 연쇄 위험',
      effectEn: 'May break Windows Update staging, DISM/restore points, and pagefile stability',
      guidanceKo: '최소 20GB 이상 여유 공간을 확보한 뒤 업데이트 및 복구 작업을 진행하세요.',
      guidanceEn: 'Free at least 20 GB on the OS drive before retrying updates or servicing repairs.'
    });
    additionalNotes.push({
      id: 'env-note-storage-pressure',
      domain: 'update_store',
      category: 'storage_pressure',
      titleKo: `시스템 드라이브 여유 부족(${sizeText}) · 업데이트/복원 연쇄 영향`,
      titleEn: `Low OS disk space (${sizeText}) affecting updates & restore points`,
      detailKo: '저장 공간 부족이 Windows Update 오류 코드, 시스템 복원 지점 누락, 디스크 성능 저하와 직접 연결됩니다.',
      detailEn: 'Disk pressure directly links to update failures, missing restore points, and paging slowdowns.'
    });
  }

  // 5. Long uptime + high memory pressure (Fast Startup accumulation)
  const uptimeHours = typeof input.uptimeHours === 'number' ? input.uptimeHours : 0;
  const ramPct = typeof input.ramUsedPercent === 'number' ? input.ramUsedPercent : 0;
  if ((uptimeHours >= 168 && ramPct >= 75) || uptimeHours >= 240) {
    const days = Math.max(1, Math.floor(uptimeHours / 24));
    relationships.push({
      id: 'rel-uptime-memory',
      relationType: 'uptime_memory',
      severity: 'advisory',
      domains: ['perf_power', 'apps_runtime'],
      causeKo: `장시간 무재부팅 (${days}일)${ramPct > 0 ? ` + 메모리 사용 ${ramPct}%` : ''}`,
      causeEn: `Extended uptime (${days}d)${ramPct > 0 ? ` + RAM ${ramPct}%` : ''}`,
      effectKo: '빠른 시작 누적으로 메모리 단편화·드라이버 핸들 누수·앱 지연 발생 가능',
      effectEn: 'Accumulated sessions/Fast Startup cause memory leaks, stale handles, and UI lag',
      guidanceKo: '종료가 아닌 [다시 시작]으로 커널 세션을 완전히 초기화해 보세요.',
      guidanceEn: 'Use Restart (not Shut down) to flush Fast Startup kernel state and reclaim memory.'
    });
  }

  // 6. Laptop / battery wear & power relationship
  if (input.deviceFormFactor === 'laptop' || input.hasBattery) {
    const health =
      typeof input.batteryHealthPct === 'number' ? input.batteryHealthPct : null;
    if (health !== null && health < 60) {
      relationships.push({
        id: 'rel-laptop-battery-wear',
        relationType: 'hardware_formfactor',
        severity: 'advisory',
        domains: ['perf_power', 'bsod_driver'],
        causeKo: `노트북 배터리 수명 저하 (${health}%)`,
        causeEn: `Degraded laptop battery health (${health}%)`,
        effectKo: '갑작스러운 전원 차단(Kernel-Power 41)·스로틀링·업데이트 중단 위험',
        effectEn: 'Increases risk of sudden power loss (Kernel-Power 41), throttling, and failed updates',
        guidanceKo: '복구 및 BIOS/Windows 업데이트 작업은 반드시 AC 어댑터 연결 상태에서 진행하세요.',
        guidanceEn: 'Always connect the AC charger during repairs, BIOS updates, or feature upgrades.'
      });
    } else {
      relationships.push({
        id: 'rel-laptop-power-context',
        relationType: 'hardware_formfactor',
        severity: 'info',
        domains: ['perf_power', 'network_dns'],
        causeKo: `노트북(배터리) 폼팩터${health !== null ? ` · 배터리 건강도 ${health}%` : ''}`,
        causeEn: `Laptop form factor${health !== null ? ` · Battery ${health}%` : ''}`,
        effectKo: '절전/덮개 닫힘 정책으로 Wi-Fi 재연결·드라이버 절전 이벤트가 흔히 발생',
        effectEn: 'Sleep/power-saving modes commonly generate Wi-Fi reconnect and wake events',
        guidanceKo: '성능/네트워크 점검은 전원 연결 후 고성능 상태에서 재측정하면 정확합니다.',
        guidanceEn: 'Re-check performance or Wi-Fi issues while plugged in on balanced/high power.'
      });
    }
    additionalNotes.push({
      id: 'env-note-laptop-power',
      domain: 'perf_power',
      category: 'laptop_power',
      titleKo:
        health !== null && health < 60
          ? `노트북 배터리 수명 저하(${health}%) · 전원/성능 관계 주의`
          : '노트북(배터리) 환경 절전·성능 기준 적용',
      titleEn:
        health !== null && health < 60
          ? `Laptop battery wear (${health}%) affecting power/performance`
          : 'Laptop power-saving context applied',
      detailKo:
        health !== null && health < 60
          ? '노후 배터리는 CPU 클럭 제한 및 비정상 종료 이벤트와 연관될 수 있어 AC 전원 연결 후 점검을 권장합니다.'
          : '절전 모드 및 배터리 전원 전환 시 발생하는 일시적인 네트워크/성능 변동은 데스크톱과 구분해 해석합니다.',
      detailEn:
        health !== null && health < 60
          ? 'Worn batteries can cause CPU throttling and unexpected shutdowns; plug in AC before servicing.'
          : 'Transient sleep/wake transitions on battery are evaluated differently from desktop faults.'
    });
  }

  // 7. Virtual Machine (VM) guest environment
  if (input.deviceFormFactor === 'vm') {
    relationships.push({
      id: 'rel-vm-guest',
      relationType: 'vm_virtualization',
      severity: 'info',
      domains: ['bsod_driver', 'perf_power', 'security_shell'],
      causeKo: '가상 머신(VM) 게스트 환경 감지',
      causeEn: 'Virtual machine (VM) guest environment detected',
      effectKo: '물리 센서·배터리·GPU·TPM/SecureBoot 누락 또는 저성능 수치가 정상일 수 있음',
      effectEn: 'Missing physical sensors, battery, GPU, or TPM/SecureBoot can be normal in VMs',
      guidanceKo: '디스플레이/네트워크 이상은 호스트 하이퍼바이저의 통합 도구(Guest Additions 등)를 점검하세요.',
      guidanceEn: 'Check guest integration tools on the host hypervisor for display or NIC issues.'
    });
    additionalNotes.push({
      id: 'env-note-vm-guest',
      domain: 'perf_power',
      category: 'vm_guest',
      titleKo: '가상 머신(VM) 게스트 환경 기준 적용',
      titleEn: 'Virtual machine (VM) guest context applied',
      detailKo: '가상 하드웨어 특성상 물리 PC와 다른 전원·그래픽·보안 장치 구성을 오류로 오진하지 않도록 표시합니다.',
      detailEn: 'Virtualized hardware differs from bare-metal PCs in power, GPU, and security telemetry.'
    });
  }

  // 8. Virtual / VPN adapters <-> Network / DNS / Update routing
  if (input.virtualOrVpnAdapters.length > 0) {
    const hasNetOrWuIssue =
      issueDomains.has('network_dns') || issueDomains.has('update_store');
    const adapterSample = input.virtualOrVpnAdapters.slice(0, 2).join(', ');
    relationships.push({
      id: 'rel-virtual-vpn-network',
      relationType: 'virtual_network',
      severity: hasNetOrWuIssue ? 'advisory' : 'info',
      domains: ['network_dns', 'update_store'],
      causeKo: `VPN/가상 어댑터 ${input.virtualOrVpnAdapters.length}개 (${adapterSample})`,
      causeEn: `${input.virtualOrVpnAdapters.length} VPN/virtual adapter(s) (${adapterSample})`,
      effectKo: hasNetOrWuIssue
        ? '네트워크/업데이트 오류가 VPN 라우팅·가상 스위치 DNS 충돌 때문일 수 있음'
        : '가상 네트워크 인터페이스 분리로 일반 NIC 오류와 구분',
      effectEn: hasNetOrWuIssue
        ? 'Network/update faults may stem from VPN routing or virtual switch DNS conflicts'
        : 'Virtual NICs isolated from physical network adapter faults',
      guidanceKo: hasNetOrWuIssue
        ? 'Winsock/네트워크 초기화 전 VPN을 잠시 해제하고 연결 상태를 재확인하세요.'
        : '업데이트나 스토어 접속 지연 시 VPN Split-Tunnel/DNS 설정을 먼저 확인하세요.',
      guidanceEn: hasNetOrWuIssue
        ? 'Disconnect VPN temporarily and re-test before resetting Winsock or NIC drivers.'
        : 'Check VPN split-tunnel or DNS settings first if Store or Update slows down.'
    });
    if (hasNetOrWuIssue) {
      additionalNotes.push({
        id: 'env-note-virtual-vpn',
        domain: 'network_dns',
        category: 'virtual_vpn',
        titleKo: `VPN/가상 어댑터(${adapterSample})와 네트워크·업데이트 라우팅 관계 주의`,
        titleEn: `VPN/virtual adapters (${adapterSample}) linked to network/update routing`,
        detailKo: 'VPN 또는 가상 스위치(Hyper-V/WSL)가 활성화되어 있으면 DNS·스토어·업데이트 연결 실패의 직접 원인이 될 수 있습니다.',
        detailEn: 'Active VPNs or virtual switches (Hyper-V/WSL) can override DNS and block Store/Update endpoints.'
      });
    }
  }

  // 9. Transient USB / user-disabled PnP device isolation
  if (input.transientPnpCount > 0 || input.disabledPnpCount > 0) {
    relationships.push({
      id: 'rel-pnp-isolation',
      relationType: 'device_isolation',
      severity: 'protected',
      domains: ['peripherals_audio', 'bsod_driver'],
      causeKo: `임시 분리 USB ${input.transientPnpCount}건 · 수동 사용 안 함 ${input.disabledPnpCount}건`,
      causeEn: `${input.transientPnpCount} transient USB · ${input.disabledPnpCount} disabled device(s)`,
      effectKo: '외장/수동 비활성 장치를 내부 드라이버 손상과 분리해 불필요한 복구 방지',
      effectEn: 'Separated external/disabled devices from persistent internal driver faults',
      guidanceKo: '특정 USB 장치만 인식이 안 될 때는 다른 포트에 연결 후 해당 드라이버만 재설치하세요.',
      guidanceEn: 'Replug flaky USB devices into a direct motherboard port before resetting drivers.'
    });
  }

  // 10. Hybrid / Dual GPU context
  if (isDualGpuSummary(input.gpuSummary)) {
    relationships.push({
      id: 'rel-hybrid-gpu',
      relationType: 'hybrid_gpu',
      severity: 'info',
      domains: ['bsod_driver', 'apps_runtime'],
      causeKo: `하이브리드/다중 GPU 환경 (${input.gpuSummary})`,
      causeEn: `Hybrid/multi-GPU configuration (${input.gpuSummary})`,
      effectKo: '내장·외장 GPU 전환 및 드라이버 버전 불일치가 화면 멈춤/TDR 오류에 영향 가능',
      effectEn: 'Switching between iGPU and dGPU can contribute to freezes or VIDEO_TDR_FAILURE',
      guidanceKo: '화면 깜빡임이나 게임 충돌 시 내장·외장 GPU 드라이버를 모두 최신 안정 버전으로 맞추세요.',
      guidanceEn: 'Update both integrated and discrete GPU drivers together if display crashes occur.'
    });
  }

  // 11. No restore point + detected issues safety guard
  if (input.shadowCopyCount === 0 && issueCount > 0) {
    relationships.push({
      id: 'rel-no-restore-point',
      relationType: 'restore_safety',
      severity: 'advisory',
      domains: ['integrity_disk'],
      causeKo: `시스템 복원 지점 없음 (0개) + 조치 대상 문제 ${issueCount}건`,
      causeEn: `No System Restore points (0) + ${issueCount} issue(s)`,
      effectKo: '복구 중 예기치 않은 변경 시 OS 시점 되돌리기가 제한될 수 있음',
      effectEn: 'OS rollback options are limited if a repair triggers unexpected side effects',
      guidanceKo: '일괄 복구 전 자동 레지스트리 백업 또는 시스템 복원 지점 생성 옵션을 유지하세요.',
      guidanceEn: 'Keep automatic registry backup or restore point creation enabled before batch repairs.'
    });
  }

  // 12. Legacy Windows 10 build context
  const buildNum = parseInt(String(input.osBuild || '').replace(/\D/g, ''), 10);
  if (!Number.isNaN(buildNum) && buildNum > 0 && buildNum < 22000) {
    const missingWin11Security =
      /off|disabled|unknown|미지원|꺼짐/i.test(String(input.secureBoot || '')) ||
      !input.tpmSummary;
    if (missingWin11Security) {
      relationships.push({
        id: 'rel-legacy-win10-security',
        relationType: 'legacy_platform',
        severity: 'info',
        domains: ['security_shell', 'update_store'],
        causeKo: `Windows 10 환경 (Build ${buildNum}) + SecureBoot/TPM 미활성`,
        causeEn: `Windows 10 (Build ${buildNum}) without active SecureBoot/TPM`,
        effectKo: 'Windows 11 기준 보안 항목 누락은 구형 플랫폼 특성으로 해석',
        effectEn: 'Missing Windows 11 security baselines reflect legacy platform specs',
        guidanceKo: '보안 유지 또는 Windows 11 업그레이드 계획 시 BIOS의 TPM 2.0/UEFI 설정을 확인하세요.',
        guidanceEn: 'Review BIOS TPM 2.0/UEFI settings if planning a Windows 11 upgrade.'
      });
    }
  }

  const hasAdvisory = relationships.some((r) => r.severity === 'advisory');
  const environmentRiskLevel: 'normal' | 'attention' | 'managed' = hasAdvisory
    ? 'attention'
    : input.isDomainOrMdmManaged
    ? 'managed'
    : 'normal';

  return {
    relationships,
    additionalNotes,
    environmentRiskLevel
  };
};

export const buildPreviewEnvironmentContext = (): EnvironmentContextSummary => {
  const base = {
    deviceFormFactor: 'desktop' as const,
    hasBattery: false,
    isDomainOrMdmManaged: false,
    thirdPartyAvNames: ['AhnLab V3 (Preview Simulation)'],
    thirdPartyFwNames: [],
    virtualOrVpnAdapters: ['Hyper-V Virtual Ethernet Adapter'],
    transientPnpCount: 1,
    disabledPnpCount: 0
  };
  const relResult = evaluateEnvironmentRelationships({
    ...base,
    issueDomains: ['network_dns', 'update_store'],
    issueCount: 2,
    pendingReboot: false,
    cFreeGb: 120,
    cFreePercent: 24,
    uptimeHours: 12,
    ramUsedPercent: 42
  });
  return {
    ...base,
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
      },
      ...relResult.additionalNotes
    ],
    relationships: relResult.relationships,
    environmentRiskLevel: relResult.environmentRiskLevel
  };
};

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
