import type { FullScanReport, ScanDomainId } from './windowsAutoScanner';
import type { ScanComparisonDiff } from './scanIntelligence';
import {
  pickNextUntriedAlternativeFixKey,
  type PostRebootRecurrenceEntry,
  type VerificationAuditOutcome
} from './remediationBaselineService';
import {
  diagnoseFixFailure,
  getAlternativeFixPlan,
  getFixExecutionFailure,
  getFixFailureVerdictMeta
} from './fixFailureDiagnosisService';
import { HELP_DATA, HELP_DATA_EN } from '@/constants/helpData';

export interface CustomerRepairSummary {
  headline: string;
  scoreLine: string;
  resolvedCount: number;
  remainingCount: number;
  newCount: number;
  guidanceLines: string[];
  plainText: string;
}

export interface CustomerRemarkPreset {
  id: string;
  labelKo: string;
  labelEn: string;
  textKo: string;
  textEn: string;
}

export const BUILTIN_CUSTOMER_REMARK_PRESETS: readonly CustomerRemarkPreset[] = [
  {
    id: 'system_integrity_done',
    labelKo: '시스템 복구 완료',
    labelEn: 'Integrity Repaired',
    textKo: 'Windows 핵심 시스템 파일(DISM/SFC) 점검 및 복구를 완료하여 주요 오류와 불안정 증상을 정리했습니다.',
    textEn: 'Completed Windows core file integrity checks (DISM/SFC) and resolved key stability issues.'
  },
  {
    id: 'reboot_guidance',
    labelKo: '재부팅 안내',
    labelEn: 'Reboot Guidance',
    textKo: '복구 설정이 완전히 반영되도록 1회 정상 재부팅 후 사용해 주세요. 초기 부팅은 평소보다 잠시 걸릴 수 있습니다.',
    textEn: 'Please restart once so all repair changes apply completely. The first boot may take slightly longer.'
  },
  {
    id: 'backup_care',
    labelKo: '백업 · 관리 권장',
    labelEn: 'Backup & Care',
    textKo: '중요 문서와 사진은 주기적으로 외장 저장장치 또는 클라우드에 백업하시고, Windows 업데이트를 최신으로 유지해 주세요.',
    textEn: 'Back up important files regularly to external or cloud storage and keep Windows Update current.'
  },
  {
    id: 'followup_check',
    labelKo: '출고 안정화 완료',
    labelEn: 'Ready for Handover',
    textKo: '출고 전 재검사를 통해 핵심 항목 정상 동작을 확인했습니다. 동일 증상이 재발하면 작업 일시를 메모해 재문의해 주세요.',
    textEn: 'Verified core stability via post-repair rescan. Contact us with the timestamp if any issue recurs.'
  }
];

export const buildCustomerRepairSummary = (
  report: FullScanReport,
  diff: ScanComparisonDiff,
  isKo: boolean,
  options?: { remainingCountOverride?: number; recurringCount?: number }
): CustomerRepairSummary => {
  const beforeScore = diff.baselineScore;
  const afterScore = report.overallHealthScore;
  const delta = diff.scoreDelta;
  const resolvedCount = diff.resolvedIssues.length;
  const newCount = diff.newIssueIds.length;
  const remainingCount =
    typeof options?.remainingCountOverride === 'number'
      ? Math.max(0, options.remainingCountOverride)
      : report.issues.length;
  const recurringCount = Math.max(0, options?.recurringCount || 0);
  const deltaLabel = delta > 0 ? `+${delta}` : `${delta}`;

  const headline = isKo
    ? delta > 0
      ? `수리 후 PC 상태 점수가 ${delta}점 개선되었습니다.`
      : remainingCount === 0
      ? '모든 주요 점검 항목이 정상 상태로 확인되었습니다.'
      : '수리 전후 진단 비교 결과가 준비되었습니다.'
    : delta > 0
    ? `System health improved by ${delta} point(s) after repair.`
    : remainingCount === 0
    ? 'All primary diagnostic checks passed cleanly.'
    : 'Before-and-after diagnostic comparison is ready.';

  const scoreLine = isKo
    ? `상태 점수: ${beforeScore}점 → ${afterScore}점 (${deltaLabel}점) · 해소 ${resolvedCount}건 · 남은 항목 ${remainingCount}건${newCount > 0 ? ` · 신규 확인 ${newCount}건` : ''}`
    : `Health score: ${beforeScore} → ${afterScore} (${deltaLabel}) · ${resolvedCount} resolved · ${remainingCount} remaining${newCount > 0 ? ` · ${newCount} new` : ''}`;

  const guidanceLines: string[] = [];
  if (isKo) {
    if (resolvedCount > 0) {
      guidanceLines.push(`기존에 감지된 문제 ${resolvedCount}건이 정상 복구되어 안정성이 개선되었습니다.`);
    }
    if (remainingCount === 0) {
      guidanceLines.push('추가로 즉시 조치할 필수 오류는 확인되지 않았습니다. 안심하고 사용하실 수 있습니다.');
    } else {
      guidanceLines.push(`현재 ${remainingCount}건의 참고/확인 항목이 남아 있습니다. 재부팅 후 지속 여부를 확인해 주세요.`);
    }
    if (recurringCount > 0) {
      guidanceLines.push(
        `재부팅 후에도 반복 감지된 ${recurringCount}건은 무한 재부팅 방지를 위해 자동 적용을 중단하고 상세 점검 대상으로 분리했습니다.`
      );
    }
    if (report.issues.some((iss) => iss.needsReboot)) {
      guidanceLines.push('일부 복구 항목은 정상 재부팅 이후 완전히 적용됩니다.');
    }
    guidanceLines.push('중요 자료는 주기적으로 백업하시고 Windows 업데이트를 최신 상태로 유지해 주세요.');
  } else {
    if (resolvedCount > 0) {
      guidanceLines.push(`${resolvedCount} previously detected issue(s) have been resolved.`);
    }
    if (remainingCount === 0) {
      guidanceLines.push('No urgent remaining faults were detected. The PC is ready for normal use.');
    } else {
      guidanceLines.push(`${remainingCount} item(s) remain for review. Verify behavior after a normal reboot.`);
    }
    if (recurringCount > 0) {
      guidanceLines.push(
        `${recurringCount} issue(s) recurred after reboot and were isolated from automatic retry to prevent reboot loops.`
      );
    }
    if (report.issues.some((iss) => iss.needsReboot)) {
      guidanceLines.push('Some applied repairs take full effect after restarting Windows.');
    }
    guidanceLines.push('Keep important files backed up and install regular Windows updates.');
  }

  const plainText = [
    isKo ? '[수리 전후 진단 요약 · 고객 안내]' : '[Before & After Repair Summary]',
    headline,
    scoreLine,
    ...guidanceLines.map((line) => `- ${line}`)
  ].join('\n');

  return {
    headline,
    scoreLine,
    resolvedCount,
    remainingCount,
    newCount,
    guidanceLines,
    plainText
  };
};

export interface PostRebootRecurrenceReportAuditInput {
  id: string;
  fixKey: string;
  titleKo: string;
  titleEn: string;
  domain: ScanDomainId;
  outcome: VerificationAuditOutcome;
  detailKo: string;
  detailEn: string;
  persistedAfterReboot?: boolean;
  recurrenceCount?: number;
  triedFixKeys?: string[];
}

export interface BuildPostRebootRecurrenceReportOptions {
  mode: 'customer' | 'engineer';
  isKo: boolean;
  recurrences: PostRebootRecurrenceEntry[];
  audits?: PostRebootRecurrenceReportAuditInput[];
  osSummary?: string;
  targetDrive?: string;
  getFixTitle?: (fixKey: string) => string;
  generatedAt?: string;
}

const formatTimestampShort = (iso?: string): string => {
  if (!iso) return '-';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString();
};

export const buildPostRebootRecurrenceReportText = ({
  mode,
  isKo,
  recurrences,
  audits = [],
  osSummary,
  targetDrive,
  getFixTitle,
  generatedAt
}: BuildPostRebootRecurrenceReportOptions): string => {
  const resolveTitle = (fixKey: string): string => {
    const custom = getFixTitle?.(fixKey);
    if (custom) return custom;
    const map = isKo ? HELP_DATA : HELP_DATA_EN;
    return map[fixKey]?.title || HELP_DATA[fixKey]?.title || fixKey;
  };

  const auditMap = new Map<string, PostRebootRecurrenceReportAuditInput>();
  for (const audit of audits) {
    auditMap.set(audit.id, audit);
  }

  // Merge persisted recurrences + any recurring post-reboot still_detected audits not yet present
  const mergedItems: Array<{
    issueId: string;
    fixKey: string;
    domain: ScanDomainId;
    title: string;
    count: number;
    firstOccurredAt?: string;
    lastOccurredAt?: string;
    triedFixKeys: string[];
    detail?: string;
  }> = [];
  const seenIds = new Set<string>();

  for (const rec of recurrences) {
    const audit = auditMap.get(rec.issueId);
    const title = isKo
      ? rec.titleKo || audit?.titleKo || resolveTitle(rec.fixKey)
      : rec.titleEn || audit?.titleEn || resolveTitle(rec.fixKey);
    mergedItems.push({
      issueId: rec.issueId,
      fixKey: rec.fixKey,
      domain: rec.domain,
      title,
      count: Math.max(1, rec.count || audit?.recurrenceCount || 1),
      firstOccurredAt: rec.firstOccurredAt,
      lastOccurredAt: rec.lastOccurredAt,
      triedFixKeys:
        rec.triedFixKeys && rec.triedFixKeys.length > 0
          ? rec.triedFixKeys
          : audit?.triedFixKeys && audit.triedFixKeys.length > 0
          ? audit.triedFixKeys
          : [rec.fixKey],
      detail: isKo ? audit?.detailKo : audit?.detailEn
    });
    seenIds.add(rec.issueId);
  }

  for (const audit of audits) {
    if (seenIds.has(audit.id)) continue;
    if (audit.outcome === 'still_detected' && audit.persistedAfterReboot) {
      mergedItems.push({
        issueId: audit.id,
        fixKey: audit.fixKey,
        domain: audit.domain,
        title: isKo ? audit.titleKo : audit.titleEn,
        count: Math.max(1, audit.recurrenceCount || 1),
        triedFixKeys:
          audit.triedFixKeys && audit.triedFixKeys.length > 0
            ? audit.triedFixKeys
            : [audit.fixKey],
        detail: isKo ? audit.detailKo : audit.detailEn
      });
      seenIds.add(audit.id);
    }
  }

  const stampText = generatedAt || new Date().toLocaleString();
  const envLine = [
    osSummary ? `${isKo ? '환경' : 'System'}: ${osSummary}` : null,
    targetDrive ? `${isKo ? '대상 드라이브' : 'Target Drive'}: ${targetDrive}:` : null
  ]
    .filter(Boolean)
    .join(' · ');

  if (mergedItems.length === 0) {
    if (mode === 'customer') {
      return isKo
        ? '[재부팅 후 재발 점검 안내 · 고객용 요약]\n현재 재부팅 후 반복 재발로 차단된 항목이 없습니다.'
        : '[Post-Reboot Recurrence Notice · Customer Summary]\nNo post-reboot recurring issues are currently blocked.';
    }
    return isKo
      ? '[재부팅 후 재발 정밀 분석 리포트 · 엔지니어용]\n누적 재발 차단 항목 없음 (0건).'
      : '[Post-Reboot Recurrence Technical Report · Engineer]\nNo blocked post-reboot recurrence entries (0).';
  }

  if (mode === 'customer') {
    const lines: string[] = [];
    lines.push(
      isKo
        ? '[재부팅 후 재발 점검 안내 · 고객용 요약]'
        : '[Post-Reboot Recurrence Notice · Customer Summary]'
    );
    lines.push(isKo ? `작성 시각: ${stampText}` : `Generated: ${stampText}`);
    if (envLine) lines.push(envLine);
    lines.push('');
    lines.push(
      isKo
        ? `총 ${mergedItems.length}개 항목이 재부팅 이후에도 다시 감지되어, 불필요한 반복 재부팅을 막기 위해 자동 수리를 일시 중지했습니다.`
        : `${mergedItems.length} item(s) persisted after reboot. Automatic retries were paused to prevent a reboot loop.`
    );
    lines.push(
      isKo
        ? '주요 원인: 드라이버/하드웨어 호환 문제, 보안 정책·권한 보호, 또는 오프라인(WinRE) 정밀 복구가 필요한 상태입니다.'
        : 'Typical causes: driver/hardware conflict, protected permissions/policies, or deep system state requiring offline repair.'
    );
    lines.push('');
    lines.push(isKo ? '■ 상세 내역 및 시도 이력' : '■ Recurring Items & Tried Actions');

    mergedItems.forEach((item, index) => {
      const lastRec = getFixExecutionFailure(item.fixKey);
      const diagnosis = diagnoseFixFailure({
        fixKey: item.fixKey,
        outcome: 'still_detected',
        error: lastRec?.error,
        output: lastRec?.output,
        exitCode: lastRec?.exitCode,
        commandText: lastRec?.commandText,
        shell: lastRec?.shell,
        isAdmin: lastRec?.isAdmin,
        isWinPE: lastRec?.isWinPE,
        isOfflineTarget: lastRec?.isOfflineTarget,
        targetDrive: lastRec?.targetDrive || targetDrive,
        attemptCount: Math.max(lastRec?.attemptCount || 0, item.count + 1)
      });
      const triedLabels = item.triedFixKeys.map((fk) => resolveTitle(fk)).join(', ');
      lines.push(
        `${index + 1}. ${item.title} (${
          isKo ? `재부팅 후 ${item.count}회 재감지` : `${item.count} post-reboot recurrence(s)`
        })`
      );
      lines.push(
        `   - ${isKo ? '시도한 복구 조치' : 'Tried repairs'}: ${triedLabels}`
      );
      lines.push(
        `   - ${isKo ? '권장 안내' : 'Guidance'}: ${isKo ? diagnosis.nextActionKo : diagnosis.nextActionEn}`
      );
    });

    lines.push('');
    lines.push(isKo ? '■ 고객 안내 사항' : '■ Next Steps');
    if (isKo) {
      lines.push('- 동일 증상으로 반복 재부팅하지 마시고 위 내역을 담당 엔지니어에게 전달해 주세요.');
      lines.push('- 중요한 문서나 사진이 있다면 추가 점검 전 백업을 권장합니다.');
    } else {
      lines.push('- Avoid repeated forced reboots and share this summary with your support technician.');
      lines.push('- Back up critical files before proceeding with deeper offline or driver repairs.');
    }
    return lines.join('\n');
  }

  // Engineer technical report
  const lines: string[] = [];
  lines.push(
    isKo
      ? '[재부팅 후 재발 정밀 분석 리포트 · 엔지니어용]'
      : '[Post-Reboot Recurrence Technical Report · Engineer]'
  );
  lines.push(
    `${isKo ? '생성 시각' : 'Timestamp'}: ${stampText} | ${
      isKo ? `차단 항목: ${mergedItems.length}건` : `Blocked Entries: ${mergedItems.length}`
    }`
  );
  if (envLine) lines.push(envLine);
  lines.push('');

  mergedItems.forEach((item, index) => {
    const lastRec = getFixExecutionFailure(item.fixKey);
    const diagnosis = diagnoseFixFailure({
      fixKey: item.fixKey,
      outcome: 'still_detected',
      error: lastRec?.error,
      output: lastRec?.output,
      exitCode: lastRec?.exitCode,
      commandText: lastRec?.commandText,
      shell: lastRec?.shell,
      isAdmin: lastRec?.isAdmin,
      isWinPE: lastRec?.isWinPE,
      isOfflineTarget: lastRec?.isOfflineTarget,
      targetDrive: lastRec?.targetDrive || targetDrive,
      attemptCount: Math.max(lastRec?.attemptCount || 0, item.count + 1)
    });
    const verdictMeta = getFixFailureVerdictMeta(diagnosis.verdict);
    const altCandidates = getAlternativeFixPlan(item.fixKey);
    const nextAltKey = pickNextUntriedAlternativeFixKey(
      diagnosis.recommendedNextFixKey,
      altCandidates.map((c) => c.fixKey),
      item.triedFixKeys
    );
    const untriedKeys = altCandidates
      .map((c) => c.fixKey)
      .filter((k) => !item.triedFixKeys.includes(k));

    lines.push(
      `[${index + 1}] ${item.title} (issueId=${item.issueId} | domain=${item.domain})`
    );
    lines.push(
      `    - ${isKo ? '재발 횟수' : 'Recurrence Count'}: ${item.count} | ${
        isKo ? '최초' : 'First'
      }: ${formatTimestampShort(item.firstOccurredAt)} | ${
        isKo ? '최근' : 'Last'
      }: ${formatTimestampShort(item.lastOccurredAt)}`
    );
    lines.push(
      `    - ${isKo ? '시도한 fixKey 이력' : 'Tried Fix Keys'}: [${item.triedFixKeys.join(', ')}]`
    );
    lines.push(
      `    - ${isKo ? '진단 판정' : 'Verdict'}: ${
        isKo ? verdictMeta.labelKo : verdictMeta.labelEn
      } (${diagnosis.verdict})${diagnosis.matchedCode ? ` [${diagnosis.matchedCode}]` : ''}`
    );
    lines.push(
      `    - ${isKo ? '다음 권장 조치' : 'Recommended Next Action'}: ${
        isKo ? diagnosis.nextActionKo : diagnosis.nextActionEn
      }`
    );
    if (nextAltKey) {
      lines.push(
        `    - ${isKo ? '미시도 대안 fixKey' : 'Untried Alternatives'}: ${nextAltKey}${
          untriedKeys.length > 1 ? ` (+${untriedKeys.filter((k) => k !== nextAltKey).join(', ')})` : ''
        }`
      );
    } else if (altCandidates.length > 0) {
      lines.push(
        `    - ${isKo ? '대안 상태' : 'Alternative Status'}: ${
          isKo ? '등록된 자동 대안 모두 시도 완료 (WinRE/수동 점검 필요)' : 'All built-in alternatives exhausted (WinRE/manual needed)'
        }`
      );
    }
    if (item.detail) {
      lines.push(`    - ${isKo ? '검증 상세' : 'Audit Detail'}: ${item.detail}`);
    }
    if (lastRec?.error || typeof lastRec?.exitCode === 'number') {
      lines.push(
        `    - ${isKo ? '최근 실행 오류' : 'Last Execution Error'}: exitCode=${
          lastRec?.exitCode ?? '-'
        } ${lastRec?.error ? `| ${lastRec.error}` : ''}`
      );
    }
  });

  return lines.join('\n');
};

