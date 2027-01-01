import type { HelpItem } from '@/constants/helpData';
import { FIX_COMMAND_CATALOG, isFixSupportedOffline } from '@/services/fixCommandCatalog';
import { doesFixRequireReboot } from '@/services/rebootResumeService';
import { getAlternativeFixPlan } from '@/services/fixFailureDiagnosisService';
import type { FullScanReport } from '@/services/windowsAutoScanner';

export type CatalogSafetyPresetId =
  | 'all'
  | 'safe_low'
  | 'non_reboot'
  | 'offline_winpe'
  | 'safemode';

export interface CatalogSafetyPresetMeta {
  id: CatalogSafetyPresetId;
  labelKo: string;
  labelEn: string;
  descKo: string;
  descEn: string;
}

export const CATALOG_SAFETY_PRESETS: CatalogSafetyPresetMeta[] = [
  {
    id: 'all',
    labelKo: '전체 도구',
    labelEn: 'All Tools',
    descKo: '등록된 모든 원클릭 복구 도구를 표시합니다.',
    descEn: 'Show all registered one-click fix tools.'
  },
  {
    id: 'safe_low',
    labelKo: '안전 우선 (LOW)',
    labelEn: 'Safe Only (LOW)',
    descKo: '위험도 LOW 및 비재부팅 계열의 안전한 점검·정리만 표시합니다.',
    descEn: 'Show LOW-risk maintenance and non-destructive tools only.'
  },
  {
    id: 'non_reboot',
    labelKo: '무재부팅 즉시 적용',
    labelEn: 'No Reboot Needed',
    descKo: '작업 완료 후 Windows 재부팅 없이 바로 반영되는 항목만 표시합니다.',
    descEn: 'Show fixes that apply immediately without rebooting Windows.'
  },
  {
    id: 'offline_winpe',
    labelKo: 'WinPE · 오프라인 지원',
    labelEn: 'WinPE / Offline Ready',
    descKo: '오프라인 Windows 드라이브 및 WinPE 부팅 환경에서 실행 가능한 도구만 표시합니다.',
    descEn: 'Show tools safe to execute against an offline drive or inside WinPE.'
  },
  {
    id: 'safemode',
    labelKo: '안전모드 호환',
    labelEn: 'Safe Mode Ready',
    descKo: 'Windows 안전모드에서도 정상 실행 가능한 복구 도구만 표시합니다.',
    descEn: 'Show tools verified to operate inside Windows Safe Mode.'
  }
];

export const matchesCatalogSafetyPreset = (
  fixKey: string,
  item: Pick<HelpItem, 'riskLevel' | 'winpeReady' | 'safeModeReady'>,
  preset: CatalogSafetyPresetId
): boolean => {
  switch (preset) {
    case 'all':
      return true;
    case 'safe_low':
      return item.riskLevel === 'LOW' && !doesFixRequireReboot(fixKey);
    case 'non_reboot':
      return !doesFixRequireReboot(fixKey);
    case 'offline_winpe':
      return Boolean(item.winpeReady || isFixSupportedOffline(fixKey));
    case 'safemode':
      return Boolean(item.safeModeReady);
  }
};

export const getCatalogPresetCounts = (
  entries: Array<[string, HelpItem]>
): Record<CatalogSafetyPresetId, number> => {
  const counts: Record<CatalogSafetyPresetId, number> = {
    all: entries.length,
    safe_low: 0,
    non_reboot: 0,
    offline_winpe: 0,
    safemode: 0
  };
  for (const [key, item] of entries) {
    if (matchesCatalogSafetyPreset(key, item, 'safe_low')) counts.safe_low += 1;
    if (matchesCatalogSafetyPreset(key, item, 'non_reboot')) counts.non_reboot += 1;
    if (matchesCatalogSafetyPreset(key, item, 'offline_winpe')) counts.offline_winpe += 1;
    if (matchesCatalogSafetyPreset(key, item, 'safemode')) counts.safemode += 1;
  }
  return counts;
};

const KEYWORD_SYNONYM_HINTS: Array<{ tokens: string[]; boostKeys: string[] }> = [
  {
    tokens: ['0x800', '업데이트', 'update', 'wu', 'wuauserv'],
    boostKeys: ['fixWindowsUpdate', 'updateReset', 'clearWUDataStore', 'clearWUCache', 'dism']
  },
  {
    tokens: ['블루스크린', 'bsod', '덤프', 'dump', '손상', 'corrupt', '시스템파일'],
    boostKeys: ['masterRepair', 'dism', 'sfc', 'deletePendingXml']
  },
  {
    tokens: ['인터넷', '네트워크', '와이파이', 'wifi', 'dns', 'ip', 'network'],
    boostKeys: ['flushDNS', 'resetNetwork', 'netReset', 'resetTCPGlobal']
  },
  {
    tokens: ['한글', '입력', 'ime', '자판', '키보드'],
    boostKeys: ['fixIME']
  },
  {
    tokens: ['부팅', 'boot', 'winre', '복구모드', 'efi', 'bcd'],
    boostKeys: ['fixWinRE', 'deletePendingXml', 'dism', 'sfc']
  },
  {
    tokens: ['용량', '임시파일', '청소', 'temp', 'clean', '디스크'],
    boostKeys: ['clearTemp', 'clearWUCache']
  }
];

export const scoreCatalogEntryMatch = (
  key: string,
  item: HelpItem,
  rawQuery: string
): number => {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return 1;
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 1;

  const keyLower = key.toLowerCase();
  const titleLower = (item.title || '').toLowerCase();
  const descLower = (item.description || '').toLowerCase();
  const techLower = (item.technicalDetail || '').toLowerCase();
  const catLower = (item.category || '').toLowerCase();
  const offlineTag = item.winpeReady || isFixSupportedOffline(key) ? 'winpe offline 오프라인' : '';
  const safeTag = item.safeModeReady ? 'safemode 안전모드' : '';
  const rebootTag = doesFixRequireReboot(key) ? 'reboot 재부팅' : 'noreboot 무재부팅';
  const haystack = `${keyLower} ${titleLower} ${descLower} ${techLower} ${catLower} ${offlineTag} ${safeTag} ${rebootTag}`;

  let synonymBoost = 0;
  for (const rule of KEYWORD_SYNONYM_HINTS) {
    const queryHitsRule = tokens.some((t) => rule.tokens.some((rt) => rt.includes(t) || t.includes(rt)));
    if (queryHitsRule && rule.boostKeys.includes(key)) {
      synonymBoost += 22;
    }
  }

  let score = 0;
  for (const token of tokens) {
    const inHaystack = haystack.includes(token);
    const inHint =
      synonymBoost > 0 &&
      KEYWORD_SYNONYM_HINTS.some(
        (rule) =>
          rule.boostKeys.includes(key) &&
          rule.tokens.some((rt) => rt.includes(token) || token.includes(rt))
      );
    if (!inHaystack && !inHint) {
      return 0;
    }
    if (keyLower === token) score += 100;
    else if (keyLower.startsWith(token)) score += 60;
    else if (keyLower.includes(token)) score += 35;

    if (titleLower.startsWith(token)) score += 50;
    else if (titleLower.includes(token)) score += 30;

    if (descLower.includes(token)) score += 14;
    if (techLower.includes(token)) score += 8;
    if (catLower === token) score += 12;
  }

  return score + synonymBoost + (item.riskLevel === 'LOW' ? 3 : 0);
};

export const filterAndRankCatalogEntries = (
  entries: Array<[string, HelpItem]>,
  options: {
    query: string;
    selectedCategory: string;
    preset?: CatalogSafetyPresetId;
  }
): Array<[string, HelpItem]> => {
  const preset = options.preset || 'all';
  const hasQuery = Boolean(options.query.trim());
  const scored: Array<{ entry: [string, HelpItem]; score: number }> = [];

  for (const entry of entries) {
    const [key, item] = entry;
    if (options.selectedCategory !== 'ALL' && item.category !== options.selectedCategory) continue;
    if (!matchesCatalogSafetyPreset(key, item, preset)) continue;
    const score = scoreCatalogEntryMatch(key, item, options.query);
    if (score <= 0) continue;
    scored.push({ entry, score });
  }

  if (hasQuery) {
    scored.sort((a, b) => b.score - a.score);
  }
  return scored.map((s) => s.entry);
};

export type CatalogRecommendationSource = 'scan' | 'offline' | 'failed_alt' | 'starter';

export interface CatalogRecommendedFix {
  fixKey: string;
  title: string;
  description: string;
  source: CatalogRecommendationSource;
  reasonKo: string;
  reasonEn: string;
  requiresReboot: boolean;
  offlineSupported: boolean;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
}

export const getRecommendedCatalogFixes = (options: {
  currentHelpData: Record<string, HelpItem>;
  latestScanReport?: FullScanReport | null;
  isOfflineTarget?: boolean;
  isWinPE?: boolean;
  failedFixKeys?: string[];
  maxItems?: number;
}): CatalogRecommendedFix[] => {
  const {
    currentHelpData,
    latestScanReport,
    isOfflineTarget = false,
    isWinPE = false,
    failedFixKeys = [],
    maxItems = 4
  } = options;
  const offlineMode = Boolean(isOfflineTarget || isWinPE);
  const picked = new Set<string>();
  const out: CatalogRecommendedFix[] = [];

  const pushKey = (
    fixKey: string,
    source: CatalogRecommendationSource,
    reasonKo: string,
    reasonEn: string
  ) => {
    if (out.length >= maxItems) return;
    if (!fixKey || picked.has(fixKey)) return;
    if (!FIX_COMMAND_CATALOG[fixKey]) return;
    const helpItem = currentHelpData[fixKey];
    if (!helpItem) return;
    const offlineSupported = Boolean(helpItem.winpeReady || isFixSupportedOffline(fixKey));
    if (offlineMode && !offlineSupported) return;
    picked.add(fixKey);
    out.push({
      fixKey,
      title: helpItem.title,
      description: helpItem.description,
      source,
      reasonKo,
      reasonEn,
      requiresReboot: doesFixRequireReboot(fixKey),
      offlineSupported,
      riskLevel: helpItem.riskLevel
    });
  };

  // 1. Alternatives for any fix that failed in the current session
  for (const failedKey of failedFixKeys) {
    const alts = getAlternativeFixPlan(failedKey, offlineMode);
    for (const alt of alts) {
      pushKey(
        alt.fixKey,
        'failed_alt',
        `직전 실패(${failedKey})에 대한 권장 대체 복구`,
        `Recommended alternative after ${failedKey} failure`
      );
      if (out.length >= maxItems) return out;
    }
  }

  // 2. Top unresolved issues from the latest auto-scan report
  if (latestScanReport && latestScanReport.issues.length > 0) {
    const sevOrder = { critical: 0, warning: 1, info: 2 };
    const sortedIssues = [...latestScanReport.issues]
      .filter((iss) => !iss.policyLocked)
      .sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
    for (const iss of sortedIssues) {
      pushKey(
        iss.recommendedFixKey,
        'scan',
        `최근 스캔 감지: ${iss.titleKo}`,
        `Detected in scan: ${iss.titleEn}`
      );
      if (out.length >= maxItems) return out;
    }
  }

  // 3. Offline / WinPE essentials when booted into offline recovery
  if (offlineMode) {
    const offlineEssentials: Array<{ key: string; ko: string; en: string }> = [
      {
        key: 'dism',
        ko: '오프라인 이미지 구성 요소 저장소(WinSxS) 복구',
        en: 'Repair offline Windows component store (WinSxS)'
      },
      {
        key: 'sfc',
        ko: '오프라인 대상 드라이브 시스템 파일 무결성 검증',
        en: 'Verify and repair offline system files'
      },
      {
        key: 'deletePendingXml',
        ko: '부팅 차단 pending.xml 보류 업데이트 잠금 해제',
        en: 'Clear pending.xml update boot lock'
      },
      {
        key: 'fixWinRE',
        ko: 'Windows 복구 환경(WinRE) 에이전트 재구성',
        en: 'Restore Windows Recovery Environment (WinRE)'
      }
    ];
    for (const item of offlineEssentials) {
      pushKey(item.key, 'offline', item.ko, item.en);
      if (out.length >= maxItems) return out;
    }
  }

  // 4. Safe baseline toolkit when idle in live Windows
  const starterTools: Array<{ key: string; ko: string; en: string }> = [
    {
      key: 'createRestorePoint',
      ko: '작업 전 안전망 · 시스템 복원 지점 선행 저장',
      en: 'Safety baseline · create System Restore checkpoint'
    },
    {
      key: 'flushDNS',
      ko: '무재부팅 · DNS 캐시 및 이름 해석 지연 즉시 해소',
      en: 'Instant · clear stale DNS cache without rebooting'
    },
    {
      key: 'clearTemp',
      ko: '안전 우선 · 누적 임시 파일 정리 및 공간 확보',
      en: 'Safe cleanup · reclaim temporary folder storage'
    },
    {
      key: 'fixWindowsUpdate',
      ko: '업데이트 엔진 · BITS/CryptSvc/WUAUSERV 기본 복구',
      en: 'Update engine · restore Windows Update services'
    }
  ];
  for (const item of starterTools) {
    pushKey(item.key, 'starter', item.ko, item.en);
    if (out.length >= maxItems) break;
  }

  return out;
};
