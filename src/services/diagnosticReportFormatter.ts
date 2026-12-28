import type { FullScanReport, ScanIssue, ScanSeverity } from '@/services/windowsAutoScanner';
import { SCAN_DOMAINS_META } from '@/services/windowsAutoScanner';
import type { ScanComparisonDiff } from '@/services/scanIntelligence';
import type { PolicyLockOverrideEntry } from '@/services/environmentContextService';
import {
  type HomeOfficeExclusionPrefs,
  evaluateHomeOfficeIssueExclusion,
  getEffectiveHomeOfficeExcludedIds,
  getHomeOfficeExclusionDisplayMeta,
  loadHomeOfficeExclusionPrefs
} from '@/services/homeOfficeExclusionService';

const formatOverrideTime = (iso: string): string => {
  try {
    return iso.replace('T', ' ').slice(0, 19);
  } catch {
    return iso;
  }
};

const getActiveOverrideMap = (
  overrides?: PolicyLockOverrideEntry[]
): Map<string, PolicyLockOverrideEntry> => {
  const map = new Map<string, PolicyLockOverrideEntry>();
  if (!overrides || overrides.length === 0) return map;
  for (const entry of overrides) {
    if (!map.has(entry.issueId)) {
      map.set(entry.issueId, entry);
    }
  }
  return map;
};

export const formatDiagnosticReportMarkdown = (
  report: FullScanReport,
  isKo: boolean,
  comparisonDiff?: ScanComparisonDiff | null,
  policyOverrides?: PolicyLockOverrideEntry[],
  homeOfficePrefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): string => {
  const homeOfficeExcludedIds = getEffectiveHomeOfficeExcludedIds(homeOfficePrefs);
  const benignExcludedIssues = report.issues.filter(
    (i) => evaluateHomeOfficeIssueExclusion(i, report.issues, homeOfficePrefs, homeOfficeExcludedIds).excluded
  );
  const lines: string[] = [];
  lines.push(`# ${isKo ? 'AhBi_BaroFix Windows 자동 진단 리포트' : 'AhBi_BaroFix Windows Diagnostic Report'}`);
  lines.push(`- ${isKo ? '진단 시각' : 'Timestamp'}: ${report.timestamp}`);
  lines.push(
    `- ${isKo ? '스캔 모드' : 'Scan Depth'}: ${report.scanDepth.toUpperCase()} (${
      report.isWinPE
        ? `WinPE Offline ${report.targetDrive || 'C:'}`
        : report.isOfflineTarget
        ? `Multi-Boot Offline ${report.targetDrive || 'C:'}`
        : report.isLiveRuntime
        ? `LIVE ${report.targetDrive || 'C:'}`
        : `PREVIEW ${report.targetDrive || 'C:'}`
    })`
  );
  const buildLabel = `${report.telemetry.osBuild}${report.telemetry.osUbr ? `.${report.telemetry.osUbr}` : ''}`;
  const verSuffix = report.telemetry.osDisplayVersion ? ` ${report.telemetry.osDisplayVersion}` : '';
  lines.push(`- ${isKo ? '시스템 정보' : 'System'}: ${report.telemetry.osCaption}${verSuffix} (Build ${buildLabel})`);
  lines.push(`- ${isKo ? '가동 시간 / 메모리 / C: 여유' : 'Uptime / RAM / C: Free'}: ${report.telemetry.uptimeHours}h · ${report.telemetry.ramUsedPercent}% RAM · ${report.telemetry.cFreeGb}/${report.telemetry.cTotalGb} GB`);
  const hwDetails: string[] = [];
  if (report.telemetry.cpuModel) hwDetails.push(report.telemetry.cpuModel);
  if (report.telemetry.gpuSummary) hwDetails.push(report.telemetry.gpuSummary);
  if (report.telemetry.boardModel) hwDetails.push(report.telemetry.boardModel);
  if (report.telemetry.biosVersion) hwDetails.push(`BIOS ${report.telemetry.biosVersion}${report.telemetry.biosDate ? ` (${report.telemetry.biosDate})` : ''}`);
  if (report.telemetry.ramSummary) hwDetails.push(report.telemetry.ramSummary);
  if (report.telemetry.recentHotfixes && report.telemetry.recentHotfixes.length > 0) hwDetails.push(`KB ${report.telemetry.recentHotfixes[0]}`);
  if (report.telemetry.shadowCopyCount !== null && report.telemetry.shadowCopyCount !== undefined) hwDetails.push(`${isKo ? '복원 지점' : 'Restore Points'} ${report.telemetry.shadowCopyCount}`);
  if (report.telemetry.secureBoot && report.telemetry.secureBoot !== 'Unknown') hwDetails.push(`SecureBoot ${report.telemetry.secureBoot}`);
  if (report.telemetry.tpmSummary) hwDetails.push(report.telemetry.tpmSummary);
  if (report.telemetry.bitLockerStatus && report.telemetry.bitLockerStatus !== 'Unknown') hwDetails.push(`BitLocker ${report.telemetry.bitLockerStatus}`);
  if (report.telemetry.vbsStatus) hwDetails.push(`VBS ${report.telemetry.vbsStatus}`);
  if (report.telemetry.reliabilityScore !== null && report.telemetry.reliabilityScore !== undefined) hwDetails.push(`${isKo ? '안정성' : 'Reliability'} ${report.telemetry.reliabilityScore}/10`);
  if (report.telemetry.batteryHealthPct !== null && report.telemetry.batteryHealthPct !== undefined) hwDetails.push(`${isKo ? '배터리 수명' : 'Battery'} ${report.telemetry.batteryHealthPct}%`);
  if (hwDetails.length > 0) {
    lines.push(`- ${isKo ? '하드웨어 · 보안 자세' : 'Hardware & Security Posture'}: ${hwDetails.join(' · ')}`);
  }
  if (report.telemetry.pendingReboot) {
    lines.push(`- ${isKo ? '재부팅 대기' : 'Pending Reboot'}: YES`);
  }
  lines.push(`- ${isKo ? '종합 건강 점수' : 'Overall Health Score'}: ${report.overallHealthScore}/100 (${report.totalHealthy}/${report.totalChecks} ${isKo ? '정상' : 'healthy'})`);
  if (report.environmentContext && report.environmentContext.suppressedNotes.length > 0) {
    lines.push(
      `- ${isKo ? '환경 맞춤 오진 방지' : 'Environment Context Filters'}: ${report.environmentContext.suppressedNotes
        .map((n) => (isKo ? n.titleKo : n.titleEn))
        .join(' · ')}`
    );
  }
  if (report.environmentContext?.relationships && report.environmentContext.relationships.length > 0) {
    lines.push(`- ${isKo ? '환경 관계 판정' : 'Environment Relationships'}:`);
    report.environmentContext.relationships.forEach((rel) => {
      const sevLabel =
        rel.severity === 'advisory'
          ? isKo
            ? '주의'
            : 'Advisory'
          : rel.severity === 'protected'
          ? isKo
            ? '보호'
            : 'Protected'
          : isKo
          ? '참고'
          : 'Info';
      lines.push(
        `  - [${sevLabel}] ${isKo ? rel.causeKo : rel.causeEn} -> ${isKo ? rel.effectKo : rel.effectEn} (${
          isKo ? rel.guidanceKo : rel.guidanceEn
        })`
      );
    });
  }
  const policyLockedIssues = report.issues.filter((i) => i.policyLocked);
  const overrideMap = getActiveOverrideMap(policyOverrides);
  const activeUnlockedOverrides = Array.from(overrideMap.values()).filter(
    (o) => o.action === 'unlocked'
  );
  if (policyLockedIssues.length > 0) {
    lines.push(
      `- ${isKo ? '정책 잠금(일괄 복구 자동 제외)' : 'Policy-Locked (Auto-Excluded)'}: ${policyLockedIssues.length}${isKo ? '건' : ''}${
        activeUnlockedOverrides.length > 0
          ? isKo
            ? ` (수동 해제 기록 ${activeUnlockedOverrides.length}건)`
            : ` (${activeUnlockedOverrides.length} manually overridden)`
          : ''
      }`
    );
  }
  if (benignExcludedIssues.length > 0) {
    lines.push(
      `- ${isKo ? '가정·사무용 무영향 제외' : 'Home/Office Benign Excluded'}: ${benignExcludedIssues.length}${isKo ? '건' : ''} (${
        homeOfficePrefs.profile === 'home'
          ? isKo
            ? '가정용 전용'
            : 'Home PC'
          : isKo
          ? '가정·사무용 권장'
          : 'Home & Office'
      })`
    );
  }
  if (comparisonDiff) {
    const scoreSign = comparisonDiff.scoreDelta >= 0 ? `+${comparisonDiff.scoreDelta}` : `${comparisonDiff.scoreDelta}`;
    lines.push(
      `- ${isKo ? '이전 스캔 대비 변화' : 'Comparison vs Baseline'} (${comparisonDiff.baselineTimestamp}): ${
        isKo
          ? `건강도 ${scoreSign}점 · 해소 ${comparisonDiff.resolvedIssues.length}건 · 신규 ${comparisonDiff.newIssueIds.length}건 · 지속/재발 ${comparisonDiff.recurringIssueIds.length}건`
          : `Score ${scoreSign} · ${comparisonDiff.resolvedIssues.length} resolved · ${comparisonDiff.newIssueIds.length} new · ${comparisonDiff.recurringIssueIds.length} recurring`
      }`
    );
  }
  lines.push('');

  if (report.rootCauseClusters.length > 0) {
    lines.push(`## ${isKo ? '1. 근본 원인 묶음 & 우선순위 복구 로드맵' : '1. Root-Cause Clusters & Repair Order'} (${report.rootCauseClusters.length})`);
    report.rootCauseClusters.forEach((cl, idx) => {
      lines.push(`### ${idx + 1}. [${cl.severity.toUpperCase()}] ${isKo ? cl.titleKo : cl.titleEn}`);
      lines.push(`- ${isKo ? '연관 분석' : 'Correlation'}: ${isKo ? cl.reasonKo : cl.reasonEn}`);
      cl.orderedFixSteps.forEach((step) => {
        lines.push(
          `  - ${step.order}. [Stage ${step.stage}] ${isKo ? step.labelKo : step.labelEn} (\`${step.fixKey}\`, ~${step.estimatedSec}s${
            step.needsReboot ? (isKo ? ', 재부팅 권장' : ', Reboot recommended') : ''
          })`
        );
      });
      lines.push('');
    });
  }

  lines.push(`## ${isKo ? '2. 추출된 이벤트 · 업데이트 · 앱 · 드라이버 오류 코드' : '2. Extracted Update, App & Driver Fault Events'} (${report.diagnosticEvents.length})`);
  if (report.diagnosticEvents.length === 0) {
    lines.push(isKo ? '- 추출된 업데이트/앱 충돌/드라이버 이벤트 오류가 없습니다.' : '- No extracted update, app crash, or driver fault events.');
  } else {
    report.diagnosticEvents.forEach((ev, idx) => {
      lines.push(`- ${idx + 1}. [${ev.kind.toUpperCase()}] **${ev.code}** · ${ev.source} (${ev.occurrenceCount}x · ${ev.timestamp})`);
      lines.push(`  - ${isKo ? ev.detailKo : ev.detailEn} (\`${ev.recommendedFixKey}\`)`);
    });
  }
  lines.push('');

  lines.push(`## ${isKo ? '3. 발견된 문제 목록' : '3. Detected Issues'} (${report.issues.length})`);
  if (report.issues.length === 0) {
    lines.push(isKo ? '- 발견된 오류가 없습니다.' : '- No issues detected.');
  } else {
    report.issues.forEach((issue, idx) => {
      const latestOverride = overrideMap.get(issue.id);
      const isOverridden = Boolean(issue.policyLocked && latestOverride?.action === 'unlocked');
      const lockTag = isOverridden
        ? ` [POLICY OVERRIDDEN]`
        : issue.policyLocked
        ? ` [POLICY LOCKED]`
        : '';
      const isBenignExcluded = evaluateHomeOfficeIssueExclusion(
        issue,
        report.issues,
        homeOfficePrefs,
        homeOfficeExcludedIds
      ).excluded;
      const benignMeta = isBenignExcluded
        ? getHomeOfficeExclusionDisplayMeta(issue.id, homeOfficePrefs)
        : null;
      const benignTag = isBenignExcluded ? ` [HOME/OFFICE BENIGN]` : '';
      lines.push(`### ${idx + 1}. [${issue.severity.toUpperCase()}]${lockTag}${benignTag} ${isKo ? issue.titleKo : issue.titleEn}`);
      lines.push(`- ${isKo ? '감지 근거' : 'Evidence'}: ${isKo ? issue.evidenceKo : issue.evidenceEn}`);
      lines.push(`- ${isKo ? '영향' : 'Impact'}: ${isKo ? issue.impactKo : issue.impactEn}`);
      if (benignMeta) {
        lines.push(
          `- ${isKo ? '가정·사무용 제외 사유' : 'Benign Exclusion Reason'}: ${
            isKo ? benignMeta.reasonKo : benignMeta.reasonEn
          }`
        );
      }
      if (issue.policyLocked && (issue.policyLockReasonKo || issue.policyLockReasonEn)) {
        lines.push(`- ${isKo ? '정책 제외 사유' : 'Policy Lock'}: ${isKo ? issue.policyLockReasonKo : issue.policyLockReasonEn}`);
      }
      if (isOverridden && latestOverride) {
        lines.push(
          `- ${isKo ? '수동 해제 일시' : 'Manual Override At'}: ${formatOverrideTime(latestOverride.unlockedAt)}${
            latestOverride.reasonNote ? ` · ${isKo ? '사유' : 'Reason'}: ${latestOverride.reasonNote}` : ''
          }`
        );
      }
      lines.push(`- ${isKo ? '연결 해결 키' : 'Recommended Fix Key'}: \`${issue.recommendedFixKey}\``);
      lines.push('');
    });
  }

  if (policyOverrides && policyOverrides.length > 0) {
    lines.push(`## ${isKo ? '정책 잠금 수동 해제 감사 이력' : 'Policy Lock Override Audit Log'} (${policyOverrides.length})`);
    policyOverrides.forEach((ov, idx) => {
      const actionLabel =
        ov.action === 'unlocked'
          ? isKo
            ? '수동 해제'
            : 'UNLOCKED'
          : isKo
          ? '다시 잠금'
          : 'RELOCKED';
      lines.push(
        `- ${idx + 1}. [${actionLabel}] ${isKo ? ov.titleKo : ov.titleEn} (\`${ov.issueId}\`) · ${formatOverrideTime(ov.unlockedAt)}${
          ov.reasonNote ? ` · ${isKo ? '메모' : 'Note'}: ${ov.reasonNote}` : ''
        }`
      );
    });
    lines.push('');
  }

  lines.push(`## ${isKo ? '4. BSOD 블루스크린 스톱 코드 분석' : '4. BSOD BugCheck Stop Codes'} (${report.bsodEvents.length})`);
  if (report.bsodEvents.length === 0) {
    lines.push(isKo ? '- 최근 감지된 블루스크린(BugCheck) 스톱 코드가 없습니다.' : '- No BSOD BugCheck stop codes recorded.');
  } else {
    report.bsodEvents.forEach((ev, idx) => {
      lines.push(`- ${idx + 1}. **${ev.code} (${ev.symbol})** · ${ev.source} · ${ev.timestamp}`);
      lines.push(`  - ${isKo ? '원인' : 'Cause'}: ${isKo ? ev.causeKo : ev.causeEn}`);
      lines.push(`  - ${isKo ? '권장 조치' : 'Action'}: ${isKo ? ev.actionKo : ev.actionEn} (\`${ev.recommendedFixKey}\`)`);
      if (ev.parameters) lines.push(`  - ${isKo ? '인수(Params)' : 'Parameters'}: \`${ev.parameters}\``);
      if (ev.dumpFile) lines.push(`  - ${isKo ? '덤프 파일' : 'Dump File'}: \`${ev.dumpFile}\``);
    });
  }
  lines.push('');

  lines.push(`## ${isKo ? '5. 영역별 세부 점검 내역' : '5. Domain Probe Audit'}`);
  report.domainSummaries.forEach((dom) => {
    const meta = SCAN_DOMAINS_META.find((m) => m.id === dom.domain);
    lines.push(`### ${meta ? (isKo ? meta.titleKo : meta.titleEn) : dom.domain} (${dom.healthPercent}/100 · ${dom.healthyCount}/${dom.totalChecks})`);
    dom.checks.forEach((chk) => {
      lines.push(`- [${chk.status.toUpperCase()}] ${isKo ? chk.labelKo : chk.labelEn}: ${isKo ? chk.measuredKo : chk.measuredEn}`);
    });
    lines.push('');
  });

  return lines.join('\n');
};

const escapeHtml = (input: unknown): string =>
  String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const formatDiagnosticReportHtml = (
  report: FullScanReport,
  isKo: boolean,
  comparisonDiff?: ScanComparisonDiff | null,
  remediationSummary?: Array<{ title: string; fixKey: string; state: string }>,
  policyOverrides?: PolicyLockOverrideEntry[],
  homeOfficePrefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): string => {
  const overrideMap = getActiveOverrideMap(policyOverrides);
  const homeOfficeExcludedIds = getEffectiveHomeOfficeExcludedIds(homeOfficePrefs);
  const benignCount = report.issues.filter(
    (i) => evaluateHomeOfficeIssueExclusion(i, report.issues, homeOfficePrefs, homeOfficeExcludedIds).excluded
  ).length;
  const modeLabel = report.isWinPE
    ? `WinPE Offline (${report.targetDrive || 'C:'})`
    : report.isOfflineTarget
    ? `Multi-Boot Offline (${report.targetDrive || 'C:'})`
    : report.isLiveRuntime
    ? `LIVE OS (${report.targetDrive || 'C:'})`
    : 'PREVIEW';
  const scoreColor =
    report.overallHealthScore >= 85
      ? '#059669'
      : report.overallHealthScore >= 60
      ? '#d97706'
      : '#e11d48';

  const clusterRows = report.rootCauseClusters
    .map(
      (cl, idx) => `
      <div class="card">
        <div class="card-head">
          <span class="tag tag-${escapeHtml(cl.severity)}">${escapeHtml(cl.severity.toUpperCase())}</span>
          <strong>${idx + 1}. ${escapeHtml(isKo ? cl.titleKo : cl.titleEn)}</strong>
        </div>
        <p class="muted">${escapeHtml(isKo ? cl.reasonKo : cl.reasonEn)}</p>
        <ul class="step-list">
          ${cl.orderedFixSteps
            .map(
              (s) =>
                `<li><strong>[${s.order}] Stage ${s.stage}</strong> · ${escapeHtml(
                  isKo ? s.labelKo : s.labelEn
                )} <code>${escapeHtml(s.fixKey)}</code> (~${s.estimatedSec}s${
                  s.needsReboot ? (isKo ? ', 재부팅 권장' : ', Reboot') : ''
                })</li>`
            )
            .join('')}
        </ul>
      </div>`
    )
    .join('');

  const issueRows =
    report.issues.length === 0
      ? `<tr><td colspan="5" class="muted">${escapeHtml(isKo ? '발견된 오류가 없습니다.' : 'No issues detected.')}</td></tr>`
      : report.issues
          .map(
            (i, idx) => {
              const latestOverride = overrideMap.get(i.id);
              const isOverridden = Boolean(i.policyLocked && latestOverride?.action === 'unlocked');
              const isBenignExcluded = evaluateHomeOfficeIssueExclusion(
                i,
                report.issues,
                homeOfficePrefs,
                homeOfficeExcludedIds
              ).excluded;
              const benignMeta = isBenignExcluded
                ? getHomeOfficeExclusionDisplayMeta(i.id, homeOfficePrefs)
                : null;
              return `
          <tr>
            <td>${idx + 1}</td>
            <td><span class="tag tag-${escapeHtml(i.severity)}">${escapeHtml(i.severity.toUpperCase())}</span>${
                isOverridden
                  ? `<div class="sub"><strong>${escapeHtml(isKo ? '정책 수동 해제됨' : 'POLICY OVERRIDDEN')}</strong> (${escapeHtml(formatOverrideTime(latestOverride!.unlockedAt))}${
                      latestOverride!.reasonNote ? ` · ${escapeHtml(latestOverride!.reasonNote)}` : ''
                    })</div>`
                  : i.policyLocked
                  ? `<div class="sub"><strong>${escapeHtml(isKo ? '정책 잠금 제외' : 'POLICY LOCKED')}</strong></div>`
                  : isBenignExcluded
                  ? `<div class="sub"><span class="tag tag-benign">${escapeHtml(
                      benignMeta?.scope === 'home'
                        ? isKo
                          ? '가정용 무영향'
                          : 'Home Benign'
                        : isKo
                        ? '가정·사무용 무영향'
                        : 'Home/Office Benign'
                    )}</span></div>`
                  : ''
              }</td>
            <td><strong>${escapeHtml(isKo ? i.titleKo : i.titleEn)}</strong><div class="sub">${escapeHtml(isKo ? i.impactKo : i.impactEn)}</div>${
                benignMeta
                  ? `<div class="sub">${escapeHtml(isKo ? `제외 사유: ${benignMeta.reasonKo}` : `Exclusion reason: ${benignMeta.reasonEn}`)}</div>`
                  : ''
              }${
                i.policyLocked && (i.policyLockReasonKo || i.policyLockReasonEn)
                  ? `<div class="sub">${escapeHtml(isKo ? i.policyLockReasonKo : i.policyLockReasonEn)}</div>`
                  : ''
              }</td>
            <td>${escapeHtml(isKo ? i.evidenceKo : i.evidenceEn)}</td>
            <td><code>${escapeHtml(i.recommendedFixKey)}</code></td>
          </tr>`;
            }
          )
          .join('');

  const eventRows =
    report.diagnosticEvents.length === 0
      ? ''
      : `<h2>${escapeHtml(isKo ? '추출된 오류 코드 및 BSOD 기록' : 'Extracted Fault Codes & BSOD History')}</h2>
         <table><thead><tr><th>Kind</th><th>Code</th><th>Source</th><th>Count</th><th>Fix Key</th></tr></thead><tbody>
         ${report.diagnosticEvents
           .map(
             (ev) =>
               `<tr><td>${escapeHtml(ev.kind)}</td><td><code>${escapeHtml(ev.code)}</code></td><td>${escapeHtml(
                 ev.source
               )}</td><td>${ev.occurrenceCount}x</td><td><code>${escapeHtml(ev.recommendedFixKey)}</code></td></tr>`
           )
           .join('')}
         ${report.bsodEvents
           .map(
             (b) =>
               `<tr><td>BSOD</td><td><code>${escapeHtml(b.code)} (${escapeHtml(b.symbol)})</code></td><td>${escapeHtml(
                 b.source
               )}</td><td>1</td><td><code>${escapeHtml(b.recommendedFixKey)}</code></td></tr>`
           )
           .join('')}
         </tbody></table>`;

  const remediationHtml =
    remediationSummary && remediationSummary.length > 0
      ? `<h2>${escapeHtml(isKo ? '적용된 복구 실행 결과' : 'Applied Remediation Results')}</h2>
         <table><thead><tr><th>Task</th><th>Fix Key</th><th>Result</th></tr></thead><tbody>
         ${remediationSummary
           .map(
             (r) =>
               `<tr><td>${escapeHtml(r.title)}</td><td><code>${escapeHtml(r.fixKey)}</code></td><td><strong>${escapeHtml(
                 r.state.toUpperCase()
               )}</strong></td></tr>`
           )
           .join('')}
         </tbody></table>`
      : '';

  const domainHtml = report.domainSummaries
    .map((dom) => {
      const meta = SCAN_DOMAINS_META.find((m) => m.id === dom.domain);
      const title = meta ? (isKo ? meta.titleKo : meta.titleEn) : dom.domain;
      return `
        <div class="domain-block">
          <div class="domain-head">
            <span>${escapeHtml(title)}</span>
            <span>${dom.healthPercent}/100 · ${dom.healthyCount}/${dom.totalChecks}</span>
          </div>
          <table>
            <tbody>
              ${dom.checks
                .map(
                  (c) => `<tr>
                    <td style="width:90px"><span class="st-${escapeHtml(c.status)}">${escapeHtml(c.status.toUpperCase())}</span></td>
                    <td>${escapeHtml(isKo ? c.labelKo : c.labelEn)}</td>
                    <td class="mono">${escapeHtml(isKo ? c.measuredKo : c.measuredEn)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`;
    })
    .join('');

  return `<!doctype html>
<html lang="${isKo ? 'ko' : 'en'}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(isKo ? 'AhBi_BaroFix Windows 진단 리포트' : 'AhBi_BaroFix Diagnostic Report')}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 28px; line-height: 1.5; }
  .wrap { max-width: 1020px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 28px 32px; }
  header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 20px; }
  h2 { font-size: 15px; margin: 22px 0 10px; border-left: 3px solid #4f46e5; padding-left: 10px; }
  .score { font-size: 28px; font-weight: 800; color: ${scoreColor}; text-align: right; }
  .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
  .meta-box { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; font-size: 12px; }
  .meta-label { color: #64748b; font-size: 11px; margin-bottom: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 14px; }
  th, td { border: 1px solid #e2e8f0; padding: 7px 9px; text-align: left; vertical-align: top; }
  th { background: #f8fafc; color: #475569; font-weight: 700; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; background: #f1f5f9; padding: 1px 5px; border-radius: 4px; }
  .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; margin-bottom: 10px; background: #fcfcfd; }
  .card-head { display: flex; align-items: center; gap: 8px; font-size: 13px; }
  .muted { color: #475569; font-size: 12px; margin: 5px 0; }
  .sub { color: #64748b; font-size: 11px; margin-top: 3px; }
  .step-list { margin: 6px 0 0 18px; padding: 0; font-size: 12px; }
  .tag { display: inline-block; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; }
  .tag-critical { background: #ffe4e6; color: #be123c; }
  .tag-warning { background: #fef3c7; color: #b45309; }
  .tag-info { background: #e0f2fe; color: #0369a1; }
  .tag-benign { background: #ccfbf1; color: #0f766e; }
  .st-passed { color: #059669; font-weight: 700; }
  .st-warning { color: #d97706; font-weight: 700; }
  .st-failed { color: #dc2626; font-weight: 700; }
  .domain-block { margin-bottom: 12px; page-break-inside: avoid; }
  .domain-head { display: flex; justify-content: space-between; font-size: 12.5px; font-weight: 700; background: #f1f5f9; padding: 6px 10px; border: 1px solid #e2e8f0; border-bottom: none; border-radius: 6px 6px 0 0; }
  .mono { font-family: ui-monospace, monospace; font-size: 11px; }
  @media print {
    body { background: #fff; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .wrap { border: none; padding: 12px; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>${escapeHtml(isKo ? 'AhBi_BaroFix Windows 자동 정밀 진단 리포트' : 'AhBi_BaroFix Windows Diagnostic Inspection Report')}</h1>
      <div class="muted">${escapeHtml(report.timestamp)} · ${escapeHtml(report.scanDepth.toUpperCase())} · ${escapeHtml(modeLabel)} · ${report.durationMs} ms</div>
    </div>
    <div class="score">${report.overallHealthScore}/100<div class="sub">${report.totalHealthy}/${report.totalChecks} ${escapeHtml(isKo ? '항목 정상' : 'Passed')}</div></div>
  </header>

  <div class="meta-grid">
    <div class="meta-box"><div class="meta-label">OS</div><strong>${escapeHtml(report.telemetry.osCaption)}${report.telemetry.osDisplayVersion ? ` ${escapeHtml(report.telemetry.osDisplayVersion)}` : ''}</strong><div>Build ${escapeHtml(report.telemetry.osBuild)}${report.telemetry.osUbr ? `.${escapeHtml(report.telemetry.osUbr)}` : ''}</div></div>
    <div class="meta-box"><div class="meta-label">${escapeHtml(isKo ? '메모리 / 가동' : 'RAM / Uptime')}</div><strong>${report.telemetry.ramTotalGb} GB (${report.telemetry.ramUsedPercent}%)</strong><div>${report.telemetry.uptimeHours}h${report.telemetry.ramSummary ? ` · ${escapeHtml(report.telemetry.ramSummary)}` : ''}</div></div>
    <div class="meta-box"><div class="meta-label">${escapeHtml(isKo ? '시스템 볼륨 여유' : 'OS Volume Free')}</div><strong>${report.telemetry.cFreeGb} / ${report.telemetry.cTotalGb} GB</strong><div>${report.telemetry.cFreePercent}% free</div></div>
    <div class="meta-box"><div class="meta-label">${escapeHtml(isKo ? '감지 문제 / 재부팅' : 'Issues / Reboot')}</div><strong>${report.issues.length} ${escapeHtml(isKo ? '건' : 'issues')}${
      benignCount > 0 ? ` <span class="sub">(${escapeHtml(isKo ? `무영향 제외 ${benignCount}` : `${benignCount} benign`)})</span>` : ''
    }</strong><div>${report.telemetry.pendingReboot ? (isKo ? '재부팅 대기 중' : 'Pending Reboot') : (isKo ? '대기 없음' : 'Clear')}</div></div>
  </div>
  ${
    report.telemetry.cpuModel || report.telemetry.gpuSummary || report.telemetry.boardModel || report.telemetry.secureBoot || report.telemetry.tpmSummary || report.telemetry.bitLockerStatus
      ? `<div class="muted" style="margin-bottom:14px;"><strong>${escapeHtml(isKo ? '하드웨어 · 보안:' : 'Hardware & Security:')}</strong> ${escapeHtml(
          [
            report.telemetry.cpuModel,
            report.telemetry.gpuSummary,
            report.telemetry.boardModel,
            report.telemetry.biosVersion ? `BIOS ${report.telemetry.biosVersion}${report.telemetry.biosDate ? ` (${report.telemetry.biosDate})` : ''}` : '',
            report.telemetry.recentHotfixes && report.telemetry.recentHotfixes.length > 0 ? `KB ${report.telemetry.recentHotfixes[0]}` : '',
            report.telemetry.shadowCopyCount !== null && report.telemetry.shadowCopyCount !== undefined ? `${isKo ? '복원 지점' : 'Restore Points'} ${report.telemetry.shadowCopyCount}` : '',
            report.telemetry.secureBoot && report.telemetry.secureBoot !== 'Unknown' ? `SecureBoot ${report.telemetry.secureBoot}` : '',
            report.telemetry.tpmSummary,
            report.telemetry.bitLockerStatus && report.telemetry.bitLockerStatus !== 'Unknown' ? `BitLocker ${report.telemetry.bitLockerStatus}` : '',
            report.telemetry.vbsStatus ? `VBS ${report.telemetry.vbsStatus}` : '',
            report.telemetry.reliabilityScore !== null && report.telemetry.reliabilityScore !== undefined ? `${isKo ? '안정성' : 'Reliability'} ${report.telemetry.reliabilityScore}/10` : '',
            report.telemetry.batteryHealthPct !== null && report.telemetry.batteryHealthPct !== undefined ? `${isKo ? '배터리' : 'Battery'} ${report.telemetry.batteryHealthPct}%` : ''
          ]
            .filter(Boolean)
            .join(' · ')
        )}</div>`
      : ''
  }

  ${
    report.environmentContext && report.environmentContext.suppressedNotes.length > 0
      ? `<div class="card"><strong>${escapeHtml(
          isKo ? 'PC 환경 맞춤 진단 필터 (오진 방지)' : 'Environment-Aware Diagnostic Filters'
        )}</strong><ul class="step-list">${report.environmentContext.suppressedNotes
          .map(
            (n) =>
              `<li><strong>${escapeHtml(isKo ? n.titleKo : n.titleEn)}</strong> — ${escapeHtml(
                isKo ? n.detailKo : n.detailEn
              )}</li>`
          )
          .join('')}</ul></div>`
      : ''
  }

  ${
    report.environmentContext?.relationships && report.environmentContext.relationships.length > 0
      ? `<div class="card"><strong>${escapeHtml(
          isKo ? 'PC 환경 관계 판정 (원인 → 영향)' : 'Environment Relationship Analysis (Cause → Effect)'
        )}</strong><ul class="step-list">${report.environmentContext.relationships
          .map((rel) => {
            const sevLabel =
              rel.severity === 'advisory'
                ? isKo
                  ? '주의'
                  : 'Advisory'
                : rel.severity === 'protected'
                ? isKo
                  ? '보호'
                  : 'Protected'
                : isKo
                ? '참고'
                : 'Info';
            return `<li><strong>[${escapeHtml(sevLabel)}] ${escapeHtml(
              isKo ? rel.causeKo : rel.causeEn
            )}</strong> → ${escapeHtml(isKo ? rel.effectKo : rel.effectEn)}<div class="meta">${escapeHtml(
              isKo ? rel.guidanceKo : rel.guidanceEn
            )}</div></li>`;
          })
          .join('')}</ul></div>`
      : ''
  }

  ${
    comparisonDiff
      ? `<div class="card"><strong>${escapeHtml(
          isKo ? `이전 스캔(${comparisonDiff.baselineTimestamp}) 대비 변화` : `Delta vs Baseline (${comparisonDiff.baselineTimestamp})`
        )}</strong>: ${comparisonDiff.scoreDelta >= 0 ? `+${comparisonDiff.scoreDelta}` : comparisonDiff.scoreDelta} pts · ${
          isKo
            ? `해소 ${comparisonDiff.resolvedIssues.length}건 · 신규 ${comparisonDiff.newIssueIds.length}건 · 지속/재발 ${comparisonDiff.recurringIssueIds.length}건`
            : `${comparisonDiff.resolvedIssues.length} resolved · ${comparisonDiff.newIssueIds.length} new · ${comparisonDiff.recurringIssueIds.length} recurring`
        }</div>`
      : ''
  }

  ${report.rootCauseClusters.length > 0 ? `<h2>${escapeHtml(isKo ? '근본 원인 묶음 & 우선순위 복구 순서' : 'Root-Cause Clusters & Repair Order')}</h2>${clusterRows}` : ''}

  <h2>${escapeHtml(isKo ? '발견된 문제 상세' : 'Detected Issues')} (${report.issues.length})</h2>
  <table><thead><tr><th>#</th><th>Severity</th><th>${escapeHtml(isKo ? '문제 및 영향' : 'Issue & Impact')}</th><th>${escapeHtml(isKo ? '근거' : 'Evidence')}</th><th>Fix Key</th></tr></thead><tbody>${issueRows}</tbody></table>

  ${eventRows}
  ${remediationHtml}

  <h2>${escapeHtml(isKo ? '영역별 세부 프로브 결과' : 'Domain Probe Audit')}</h2>
  ${domainHtml}
</div>
</body>
</html>`;
};

export const formatDiagnosticReportJson = (
  report: FullScanReport,
  comparisonDiff?: ScanComparisonDiff | null
): string => {
  return JSON.stringify(
    comparisonDiff ? { ...report, comparisonDiff } : report,
    null,
    2
  );
};

const csvEscapeCell = (value: unknown): string => {
  let str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

export const formatDiagnosticReportCsv = (
  report: FullScanReport,
  isKo: boolean,
  policyOverrides?: PolicyLockOverrideEntry[],
  homeOfficePrefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): string => {
  const overrideMap = getActiveOverrideMap(policyOverrides);
  const homeOfficeExcludedIds = getEffectiveHomeOfficeExcludedIds(homeOfficePrefs);
  const headers = isKo
    ? ['유형', '영역', '심각도/상태', '제목/항목', '근거/측정값', '권장 조치 키', '정책 잠금', '일괄 복구 안전', '가정·사무용 무영향']
    : ['Type', 'Domain', 'Severity/Status', 'Title/Check', 'Evidence/Measured', 'Fix Key', 'Policy Locked', 'Safe To Batch', 'Home/Office Benign'];

  const rows: string[][] = [headers];

  report.issues.forEach((issue) => {
    const latestOverride = overrideMap.get(issue.id);
    const policyCell =
      issue.policyLocked && latestOverride?.action === 'unlocked'
        ? `OVERRIDDEN (${formatOverrideTime(latestOverride.unlockedAt)})${
            latestOverride.reasonNote ? ` - ${latestOverride.reasonNote}` : ''
          }`
        : issue.policyLocked
        ? 'YES'
        : 'NO';
    const benignDecision = evaluateHomeOfficeIssueExclusion(
      issue,
      report.issues,
      homeOfficePrefs,
      homeOfficeExcludedIds
    );
    const isBenignExcluded = benignDecision.excluded;
    const benignMeta = isBenignExcluded
      ? getHomeOfficeExclusionDisplayMeta(issue.id, homeOfficePrefs)
      : null;
    rows.push([
      'ISSUE',
      issue.domain,
      issue.severity.toUpperCase(),
      isKo ? issue.titleKo : issue.titleEn,
      isKo ? issue.evidenceKo : issue.evidenceEn,
      issue.recommendedFixKey || '',
      policyCell,
      issue.safeToBatch ? 'YES' : 'NO',
      isBenignExcluded
        ? benignMeta?.scope === 'home'
          ? 'YES (HOME)'
          : 'YES'
        : benignDecision.blockedByGuard
        ? 'GUARDED'
        : 'NO'
    ]);
  });

  report.bsodEvents.forEach((ev) => {
    rows.push([
      'BSOD',
      'bsod_driver',
      'CRITICAL',
      `${ev.code} (${ev.symbol})`,
      `${ev.source} · ${ev.timestamp}${ev.dumpFile ? ` · ${ev.dumpFile}` : ''}`,
      ev.recommendedFixKey || '',
      'NO',
      'NO',
      'NO'
    ]);
  });

  report.diagnosticEvents.forEach((ev) => {
    rows.push([
      `EVENT:${ev.kind.toUpperCase()}`,
      'apps_runtime',
      'WARNING',
      `${ev.code} · ${ev.source}`,
      `${ev.occurrenceCount}x · ${isKo ? ev.detailKo : ev.detailEn}`,
      ev.recommendedFixKey || '',
      'NO',
      'NO',
      'NO'
    ]);
  });

  report.domainSummaries.forEach((dom) => {
    dom.checks.forEach((chk) => {
      rows.push([
        'CHECK',
        dom.domain,
        chk.status.toUpperCase(),
        isKo ? chk.labelKo : chk.labelEn,
        isKo ? chk.measuredKo : chk.measuredEn,
        '',
        'NO',
        '',
        'NO'
      ]);
    });
  });

  return '\uFEFF' + rows.map((r) => r.map(csvEscapeCell).join(',')).join('\r\n');
};

export const formatDiagnosticSummaryText = (
  report: FullScanReport,
  isKo: boolean,
  comparisonDiff?: ScanComparisonDiff | null,
  policyOverrides?: PolicyLockOverrideEntry[],
  homeOfficePrefs: HomeOfficeExclusionPrefs = loadHomeOfficeExclusionPrefs()
): string => {
  const homeOfficeExcludedIds = getEffectiveHomeOfficeExcludedIds(homeOfficePrefs);
  const benignCount = report.issues.filter(
    (i) => evaluateHomeOfficeIssueExclusion(i, report.issues, homeOfficePrefs, homeOfficeExcludedIds).excluded
  ).length;
  const divider = '==================================================';
  const subDivider = '--------------------------------------------------';
  const healthLabel =
    report.overallHealthScore >= 90
      ? (isKo ? '매우 양호' : 'Excellent')
      : report.overallHealthScore >= 75
      ? (isKo ? '양호 (일부 점검 권장)' : 'Good (minor items)')
      : report.overallHealthScore >= 50
      ? (isKo ? '주의 필요' : 'Needs Attention')
      : (isKo ? '점검 및 복구 권장' : 'Action Recommended');

  const modeLabel = report.isWinPE
    ? (isKo ? `WinPE 오프라인 (${report.targetDrive || 'C:'})` : `WinPE Offline (${report.targetDrive || 'C:'})`)
    : report.isOfflineTarget
    ? (isKo ? `보조 OS 오프라인 (${report.targetDrive || 'C:'})` : `Offline OS (${report.targetDrive || 'C:'})`)
    : report.isLiveRuntime
    ? (isKo ? `실시간 Windows (${report.targetDrive || 'C:'})` : `Live Windows (${report.targetDrive || 'C:'})`)
    : (isKo ? '미리보기 진단' : 'Preview Simulation');

  const lines: string[] = [
    divider,
    isKo ? 'AhBi_BaroFix PC 진단 쉬운 요약 보고서' : 'AhBi_BaroFix Easy PC Diagnostic Summary',
    divider,
    `${isKo ? '점검 일시' : 'Scanned At'}: ${report.timestamp}`,
    `${isKo ? '점검 환경' : 'Mode'}: ${modeLabel} (${report.scanDepth === 'deep' ? (isKo ? '정밀 점검' : 'Deep Audit') : (isKo ? '빠른 점검' : 'Quick Scan')})`,
    `${isKo ? '종합 점수' : 'Health Score'}: ${report.overallHealthScore} / 100 (${healthLabel})`,
    `${isKo ? '정상 항목' : 'Passed Checks'}: ${report.totalHealthy} / ${report.totalChecks}`,
    `${isKo ? '발견된 문제' : 'Detected Issues'}: ${report.issues.length}${isKo ? '건' : ''}${
      benignCount > 0
        ? isKo
          ? ` (가정·사무용 무영향 제외 ${benignCount}건)`
          : ` (${benignCount} home/office benign excluded)`
        : ''
    }`,
    '',
    isKo ? '[PC 기본 정보]' : '[PC Overview]',
    subDivider,
    `OS: ${report.telemetry.osCaption}${report.telemetry.osDisplayVersion ? ` ${report.telemetry.osDisplayVersion}` : ''} (Build ${report.telemetry.osBuild}${report.telemetry.osUbr ? `.${report.telemetry.osUbr}` : ''})`,
    `${isKo ? '메모리 사용량' : 'Memory Usage'}: ${report.telemetry.ramTotalGb} GB (${report.telemetry.ramUsedPercent}%)`,
    `${isKo ? '시스템 드라이브 여유' : 'System Drive Free'}: ${report.telemetry.cFreeGb} / ${report.telemetry.cTotalGb} GB (${report.telemetry.cFreePercent}%)`,
    `${isKo ? '재부팅 필요 여부' : 'Pending Reboot'}: ${report.telemetry.pendingReboot ? (isKo ? '예 (재부팅 권장)' : 'Yes (reboot recommended)') : (isKo ? '아니오' : 'No')}`,
  ];

  if (report.environmentContext?.relationships && report.environmentContext.relationships.length > 0) {
    lines.push(
      '',
      isKo ? '[PC 환경 관계 안내]' : '[PC Environment Relationships]',
      subDivider
    );
    report.environmentContext.relationships.forEach((rel, idx) => {
      const sevLabel =
        rel.severity === 'advisory'
          ? isKo
            ? '주의'
            : 'Advisory'
          : rel.severity === 'protected'
          ? isKo
            ? '보호'
            : 'Protected'
          : isKo
          ? '참고'
          : 'Info';
      lines.push(
        `${idx + 1}. [${sevLabel}] ${isKo ? rel.causeKo : rel.causeEn} -> ${isKo ? rel.effectKo : rel.effectEn}`
      );
      lines.push(`   - ${isKo ? '권장 조치' : 'Guidance'}: ${isKo ? rel.guidanceKo : rel.guidanceEn}`);
    });
  }

  if (comparisonDiff) {
    lines.push(
      '',
      isKo ? `[이전 점검(${comparisonDiff.baselineTimestamp}) 대비 변화]` : `[Changes vs Previous Scan (${comparisonDiff.baselineTimestamp})]`,
      subDivider,
      isKo
        ? `점수 변화: ${comparisonDiff.scoreDelta >= 0 ? `+${comparisonDiff.scoreDelta}` : comparisonDiff.scoreDelta}점 | 해결 ${comparisonDiff.resolvedIssues.length}건 | 신규 ${comparisonDiff.newIssueIds.length}건 | 지속 ${comparisonDiff.recurringIssueIds.length}건`
        : `Score Delta: ${comparisonDiff.scoreDelta >= 0 ? `+${comparisonDiff.scoreDelta}` : comparisonDiff.scoreDelta} pts | Resolved ${comparisonDiff.resolvedIssues.length} | New ${comparisonDiff.newIssueIds.length} | Recurring ${comparisonDiff.recurringIssueIds.length}`
    );
  }

  lines.push('', isKo ? '[발견된 문제 요약]' : '[Detected Issues Summary]', subDivider);
  if (report.issues.length === 0) {
    lines.push(
      isKo
        ? '중대한 문제가 발견되지 않았습니다. 현재 PC 상태가 양호합니다.'
        : 'No significant issues were detected. Your PC looks healthy.'
    );
  } else {
    const overrideMap = new Map<string, PolicyLockOverrideEntry>();
    (policyOverrides || []).forEach((o) => {
      if (o.action === 'unlocked') overrideMap.set(o.issueId, o);
    });
    report.issues.forEach((issue, idx) => {
      const sevLabel =
        issue.severity === 'critical'
          ? (isKo ? '심각' : 'Critical')
          : issue.severity === 'warning'
          ? (isKo ? '주의' : 'Warning')
          : (isKo ? '안내' : 'Info');
      const title = isKo ? issue.titleKo : issue.titleEn;
      const impact = isKo ? issue.impactKo : issue.impactEn;
      const lockSuffix = issue.policyLocked
        ? overrideMap.has(issue.id)
          ? (isKo ? ' [정책 수동 해제됨]' : ' [Policy Manually Unlocked]')
          : (isKo ? ' [조직 정책 보호]' : ' [Managed by Policy]')
        : '';
      const isBenignExcluded = evaluateHomeOfficeIssueExclusion(
        issue,
        report.issues,
        homeOfficePrefs,
        homeOfficeExcludedIds
      ).excluded;
      const benignSuffix = isBenignExcluded
        ? isKo
          ? ' [가정·사무용 무영향]'
          : ' [Home/Office Benign]'
        : '';
      lines.push(`${idx + 1}. [${sevLabel}] ${title}${lockSuffix}${benignSuffix}`);
      lines.push(`   - ${isKo ? '설명' : 'Details'}: ${impact}`);
      const override = overrideMap.get(issue.id);
      if (override?.reasonNote) {
        lines.push(`   - ${isKo ? '점검 메모' : 'Note'}: ${override.reasonNote}`);
      }
      if (issue.needsReboot) {
        lines.push(`   - ${isKo ? '조치 후 재부팅이 필요할 수 있습니다.' : 'A reboot may be required after applying this fix.'}`);
      }
    });
  }

  lines.push(
    '',
    subDivider,
    isKo
      ? '※ 이 문서는 일반 사용자 확인 및 점검 기록 보관용 쉬운 요약본입니다.'
      : '※ This plain-text summary is formatted for easy reading and record keeping.',
    divider
  );
  return lines.join('\r\n');
};

export const buildDetailedErrorSummaryText = (
  report: FullScanReport,
  issues: ScanIssue[] = report.issues,
  isKo: boolean = false
): string => {
  const divider = '============================================================';
  const subDivider = '------------------------------------------------------------';
  const modeLabel = report.isWinPE
    ? `WinPE Offline (${report.targetDrive || 'C:'})`
    : report.isOfflineTarget
    ? `Multi-Boot Offline (${report.targetDrive || 'C:'})`
    : report.isLiveRuntime
    ? `LIVE OS (${report.targetDrive || 'C:'})`
    : `PREVIEW (${report.targetDrive || 'C:'})`;
  const buildStr = `${report.telemetry.osBuild}${report.telemetry.osUbr ? `.${report.telemetry.osUbr}` : ''}`;
  const verStr = report.telemetry.osDisplayVersion ? ` ${report.telemetry.osDisplayVersion}` : '';

  const severityOrder: Record<ScanSeverity, number> = { critical: 0, warning: 1, info: 2 };
  const sortedIssues = [...issues].sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
  const criticalCount = sortedIssues.filter((i) => i.severity === 'critical').length;
  const warningCount = sortedIssues.filter((i) => i.severity === 'warning').length;
  const infoCount = sortedIssues.filter((i) => i.severity === 'info').length;

  const abnormalChecks: Array<{
    domainTitle: string;
    status: 'failed' | 'warning';
    label: string;
    measured: string;
  }> = [];
  for (const dom of report.domainSummaries) {
    const meta = SCAN_DOMAINS_META.find((m) => m.id === dom.domain);
    const domainTitle = meta
      ? (isKo ? meta.titleKo.split('·')[0].trim() : meta.titleEn.split(',')[0].trim())
      : dom.domain;
    for (const chk of dom.checks || []) {
      if (chk.status === 'failed' || chk.status === 'warning') {
        abnormalChecks.push({
          domainTitle,
          status: chk.status,
          label: isKo ? chk.labelKo : chk.labelEn,
          measured: isKo ? chk.measuredKo : chk.measuredEn
        });
      }
    }
  }

  const failedProbeCount = abnormalChecks.filter((c) => c.status === 'failed').length;
  const warningProbeCount = abnormalChecks.filter((c) => c.status === 'warning').length;

  const lines: string[] = [
    divider,
    isKo ? 'AhBi_BaroFix 상세 시스템 오류 리포트' : 'AhBi_BaroFix Detailed System Error Report',
    divider,
    `${isKo ? '점검 시각' : 'Timestamp'}: ${report.timestamp}`,
    `${isKo ? '스캔 환경' : 'Runtime Mode'}: ${modeLabel} · ${report.scanDepth.toUpperCase()} · ${(report.durationMs / 1000).toFixed(1)}s`,
    `${isKo ? '운영체제' : 'OS Build'}: ${report.telemetry.osCaption}${verStr} (Build ${buildStr})`,
    `${isKo ? '시스템 리소스' : 'Telemetry'}: RAM ${report.telemetry.ramUsedPercent}% (${report.telemetry.ramTotalGb}GB) · ${report.targetDrive || 'C:'} Free ${report.telemetry.cFreeGb}/${report.telemetry.cTotalGb}GB (${report.telemetry.cFreePercent}%) · ${isKo ? '재부팅 대기' : 'Pending Reboot'}: ${report.telemetry.pendingReboot ? 'YES' : 'NO'}`,
    `${isKo ? '종합 점수' : 'Health Score'}: ${report.overallHealthScore}/100 (${report.totalHealthy}/${report.totalChecks} ${isKo ? '정상 통과' : 'passed'})`,
    `${isKo ? '심각도 분포' : 'Severity Breakdown'}: Critical ${criticalCount} · Warning ${warningCount} · Info ${infoCount} · ${isKo ? '실패 프로브' : 'Failed Probes'} ${failedProbeCount} · ${isKo ? '경고 프로브' : 'Warning Probes'} ${warningProbeCount}`
  ];

  lines.push('', isKo ? '[1. 비정상 / 실패 진단 프로브]' : '[1. Failed & Warning Probes]', subDivider);
  if (abnormalChecks.length === 0) {
    lines.push(isKo ? '- 실패하거나 경고로 기록된 프로브가 없습니다.' : '- No failed or warning probes recorded.');
  } else {
    abnormalChecks.forEach((chk, idx) => {
      lines.push(`${idx + 1}. [${chk.status.toUpperCase()}] [${chk.domainTitle}] ${chk.label}`);
      lines.push(`   ${isKo ? '측정값' : 'Measured'}: ${chk.measured}`);
    });
  }

  lines.push('', isKo ? '[2. 상세 오류 및 권장 조치 내역]' : '[2. Detailed Issues & Remediation]', subDivider);
  if (sortedIssues.length === 0) {
    lines.push(
      isKo
        ? '- 감지된 활성 오류가 없습니다. 모든 점검 항목이 정상 상태입니다.'
        : '- No errors found. All inspected diagnostic areas passed cleanly.'
    );
  } else {
    sortedIssues.forEach((iss, idx) => {
      const meta = SCAN_DOMAINS_META.find((m) => m.id === iss.domain);
      const domTitle = meta
        ? (isKo ? meta.titleKo.split('·')[0].trim() : meta.titleEn.split(',')[0].trim())
        : iss.domain;
      lines.push(`${idx + 1}. [${iss.severity.toUpperCase()}] [${domTitle}] ${isKo ? iss.titleKo : iss.titleEn}`);
      lines.push(`   ${isKo ? '근거' : 'Evidence'}: ${isKo ? iss.evidenceKo : iss.evidenceEn}`);
      lines.push(`   ${isKo ? '영향' : 'Impact'}: ${isKo ? iss.impactKo : iss.impactEn}`);
      lines.push(
        `   ${isKo ? '권장 조치 키' : 'Recommended Fix'}: ${iss.recommendedFixKey}${
          iss.needsReboot ? (isKo ? ' (재부팅 필요)' : ' (Reboot required)') : ''
        }`
      );
    });
  }

  lines.push('', divider);
  return lines.join('\r\n');
};
