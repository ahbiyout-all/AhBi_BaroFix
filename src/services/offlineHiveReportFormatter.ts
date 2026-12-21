import type {
  HiveAuditMode,
  OfflineHiveAuditReport,
  OfflineHiveComparisonDiff,
  OfflineHiveHistoryEntry
} from '@/services/offlineHiveDiagnostics';

const normalizeDriveLocal = (raw?: string): string => {
  const letter = String(raw || 'C').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 1);
  return `${letter || 'C'}:`;
};

export const formatHiveAuditReportMarkdown = (
  report: OfflineHiveAuditReport,
  isKo: boolean,
  diff?: OfflineHiveComparisonDiff | null
): string => {
  const lines: string[] = [];
  const osSummary = [
    report.osInfo.productName,
    report.osInfo.displayVersion,
    report.osInfo.currentBuild
      ? `(Build ${report.osInfo.currentBuild}${report.osInfo.ubr ? `.${report.osInfo.ubr}` : ''})`
      : ''
  ]
    .filter(Boolean)
    .join(' ');

  lines.push(
    isKo
      ? `# 오프라인 레지스트리 하이브 진단 리포트 (${report.targetDrive})`
      : `# Offline Registry Hive Audit Report (${report.targetDrive})`
  );
  lines.push('');
  lines.push(`- **${isKo ? '진단 일시' : 'Timestamp'}**: ${report.timestamp}`);
  lines.push(`- **${isKo ? '대상 볼륨 / 부팅 볼륨' : 'Target / Boot Drive'}**: ${report.targetDrive} / ${report.bootDrive}`);
  lines.push(`- **${isKo ? '운영체제' : 'OS'}**: ${osSummary}`);
  lines.push(`- **${isKo ? '활성 ControlSet' : 'Active ControlSet'}**: ${report.osInfo.activeControlSet}`);
  lines.push(
    `- **${isKo ? '점검 모드' : 'Mode'}**: ${report.mode} (${
      report.mountSummary.unloadVerified
        ? isKo
          ? 'reg unload 검증 완료'
          : 'reg unload verified'
        : isKo
        ? '언로드 경고'
        : 'unload warning'
    })`
  );
  lines.push(`- **${isKo ? '소요 시간' : 'Duration'}**: ${(report.durationMs / 1000).toFixed(2)}s`);

  if (report.policyContext?.isMdmOrPolicyManaged) {
    lines.push(
      `- **${isKo ? '관리 환경' : 'Managed Environment'}**: ${
        report.policyContext.managementLabel || 'Intune/MDM · GPO'
      } (WU=${report.policyContext.wuManaged ? 'ON' : 'OFF'}, Defender=${
        report.policyContext.defenderManaged ? 'ON' : 'OFF'
      }, Telemetry=${report.policyContext.telemetryRestricted ? 'RESTRICTED' : 'DEFAULT'})`
    );
  }

  if (diff) {
    lines.push('');
    lines.push(isKo ? '## 이전 점검 대비 변화' : '## Comparison vs Baseline');
    lines.push(
      `- **${isKo ? '기준 시점' : 'Baseline'}**: ${diff.baselineDrive} · ${diff.baselineTimestamp}`
    );
    const deltaPrefix = diff.findingsDelta > 0 ? `+${diff.findingsDelta}` : `${diff.findingsDelta}`;
    lines.push(
      `- **${isKo ? '이상 항목 증감' : 'Findings Delta'}**: ${deltaPrefix} (${
        isKo
          ? `해결 ${diff.resolvedIds.length} · 신규 ${diff.newIds.length} · 지속 ${diff.recurringIds.length}`
          : `Resolved ${diff.resolvedIds.length} · New ${diff.newIds.length} · Recurring ${diff.recurringIds.length}`
      })`
    );
  }

  if (report.hiveFiles.length > 0) {
    lines.push('');
    lines.push(isKo ? '## 하이브 파일 상태' : '## Hive Files');
    lines.push(
      isKo
        ? '| 하이브 | 존재 | 크기(MB) | 상태 | LOG1/2 | RegBack |'
        : '| Hive | Exists | Size (MB) | Status | LOG1/2 | RegBack |'
    );
    lines.push('| :--- | :---: | ---: | :--- | :---: | :---: |');
    for (const hf of report.hiveFiles) {
      lines.push(
        `| ${hf.name} | ${hf.exists ? 'Y' : 'N'} | ${hf.exists ? hf.sizeMb : '-'} | ${hf.mountStatus} | ${
          hf.hasDirtyLogs ? 'Y' : 'N'
        } | ${hf.regBackExists ? 'Y' : 'N'} |`
      );
    }
  }

  lines.push('');
  lines.push(isKo ? '## 세부 점검 항목' : '## Audit Checks');
  lines.push(
    isKo
      ? '| 하이브 | 점검 항목 | 상태 | 측정값 | 레지스트리 경로 |'
      : '| Hive | Check | Status | Measured | Key Path |'
  );
  lines.push('| :--- | :--- | :---: | :--- | :--- |');
  for (const chk of report.checks) {
    const label = isKo ? chk.labelKo : chk.labelEn;
    const measured = isKo ? chk.measuredKo : chk.measuredEn;
    lines.push(`| ${chk.hive} | ${label} | ${chk.status} | ${measured} | \`${chk.keyPath}\` |`);
  }

  lines.push('');
  lines.push(
    isKo
      ? `## 감지된 손상 · 이상 키 (${report.findings.length}건)`
      : `## Detected Findings (${report.findings.length})`
  );
  if (report.findings.length === 0) {
    lines.push(isKo ? '- 감지된 이상 레지스트리 키가 없습니다.' : '- No abnormal registry keys detected.');
  } else {
    for (const f of report.findings) {
      lines.push(`### [${f.hive} · ${f.severity.toUpperCase()}] ${isKo ? f.titleKo : f.titleEn}`);
      lines.push(`- **${isKo ? '근거' : 'Evidence'}**: ${isKo ? f.evidenceKo : f.evidenceEn}`);
      lines.push(`- **${isKo ? '영향' : 'Impact'}**: ${isKo ? f.impactKo : f.impactEn}`);
      lines.push(
        `- **${isKo ? '오프라인 복구' : 'Offline Repair'}**: ${
          f.offlineRepairable ? (isKo ? f.repairLabelKo : f.repairLabelEn) : isKo ? '수동 점검 필요' : 'Manual review'
        }`
      );
      lines.push('');
    }
  }

  return lines.join('\n').trimEnd() + '\n';
};

export const HIVE_AUDIT_SCHEMA = 'ahbi-offline-hive-audit-v1';
const MAX_HIVE_JSON_BYTES = 10 * 1024 * 1024;

export interface ParsedHiveAuditBundleResult {
  ok: boolean;
  report?: OfflineHiveAuditReport;
  exportedAt?: string;
  comparisonDiff?: OfflineHiveComparisonDiff | null;
  isLegacyFormat?: boolean;
  errorKo?: string;
  errorEn?: string;
}

export const hiveReportToHistoryEntry = (
  report: OfflineHiveAuditReport,
  sourceLabel?: string
): OfflineHiveHistoryEntry => {
  const findingTitlesKo: Record<string, string> = {};
  const findingTitlesEn: Record<string, string> = {};
  for (const f of report.findings) {
    findingTitlesKo[f.id] = f.titleKo;
    findingTitlesEn[f.id] = f.titleEn;
  }

  const osParts = [
    report.osInfo.productName,
    report.osInfo.displayVersion,
    report.osInfo.currentBuild
      ? `Build ${report.osInfo.currentBuild}${report.osInfo.ubr ? `.${report.osInfo.ubr}` : ''}`
      : ''
  ].filter(Boolean);

  const safeDrv = normalizeDriveLocal(report.targetDrive).replace(':', '');
  const prefix = sourceLabel ? `imported-${safeDrv}` : `hive-${safeDrv}`;

  return {
    id: `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    targetDrive: normalizeDriveLocal(report.targetDrive),
    mode: report.mode,
    timestamp: sourceLabel ? `${sourceLabel} (${report.timestamp})` : report.timestamp,
    recordedAt: new Date().toISOString(),
    osLabel: osParts.join(' '),
    activeControlSet: report.osInfo.activeControlSet,
    unloadVerified: report.mountSummary.unloadVerified,
    totalChecks: report.checks.length,
    failedChecks: report.checks.filter((c) => c.status === 'failed').length,
    warningChecks: report.checks.filter((c) => c.status === 'warning').length,
    findingIds: report.findings.map((f) => f.id),
    findingTitlesKo,
    findingTitlesEn,
    policyManaged: Boolean(report.policyContext?.isMdmOrPolicyManaged),
    managementLabel: report.policyContext?.managementLabel
  };
};

const isValidHiveAuditReportShape = (value: unknown): value is OfflineHiveAuditReport => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const r = value as Record<string, unknown>;
  if (typeof r.targetDrive !== 'string' || typeof r.timestamp !== 'string') return false;
  if (!r.osInfo || typeof r.osInfo !== 'object' || Array.isArray(r.osInfo)) return false;
  if (!r.mountSummary || typeof r.mountSummary !== 'object' || Array.isArray(r.mountSummary)) return false;
  if (!Array.isArray(r.hiveFiles) || !Array.isArray(r.checks) || !Array.isArray(r.findings)) return false;
  const validModes: HiveAuditMode[] = ['offline_mount', 'live_direct', 'preview'];
  if (!validModes.includes(r.mode as HiveAuditMode)) return false;
  return true;
};

export const parseHiveAuditReportJson = (rawText: string): ParsedHiveAuditBundleResult => {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return {
      ok: false,
      errorKo: '빈 파일이거나 유효한 JSON 텍스트가 아닙니다.',
      errorEn: 'File is empty or does not contain valid JSON text.'
    };
  }
  if (rawText.length > MAX_HIVE_JSON_BYTES) {
    return {
      ok: false,
      errorKo: '하이브 진단 JSON 파일이 최대 허용 크기(10MB)를 초과했습니다.',
      errorEn: 'Hive audit JSON exceeds the 10 MB safety limit.'
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      errorKo: 'JSON 구문 오류로 하이브 진단 리포트를 읽을 수 없습니다.',
      errorEn: 'Invalid JSON syntax; unable to import hive audit report.'
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errorKo: '지원되지 않는 JSON 형식입니다.',
      errorEn: 'Unsupported JSON structure.'
    };
  }

  const obj = parsed as Record<string, unknown>;

  if (obj.schema !== undefined) {
    if (obj.schema !== HIVE_AUDIT_SCHEMA) {
      return {
        ok: false,
        errorKo: `지원되지 않는 스키마(${String(obj.schema)})입니다. 오프라인 하이브 진단 JSON 파일을 선택하세요.`,
        errorEn: `Unsupported schema (${String(obj.schema)}). Please select an offline hive audit JSON file.`
      };
    }
    if (!isValidHiveAuditReportShape(obj.report)) {
      return {
        ok: false,
        errorKo: '하이브 진단 리포트 본문 데이터가 손상되었거나 누락되었습니다.',
        errorEn: 'Hive audit report payload is missing or corrupted.'
      };
    }
    return {
      ok: true,
      report: obj.report,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
      comparisonDiff:
        obj.comparisonDiff && typeof obj.comparisonDiff === 'object'
          ? (obj.comparisonDiff as OfflineHiveComparisonDiff)
          : null,
      isLegacyFormat: false
    };
  }

  if (isValidHiveAuditReportShape(obj)) {
    return {
      ok: true,
      report: obj,
      isLegacyFormat: true
    };
  }

  return {
    ok: false,
    errorKo: '오프라인 하이브 진단 리포트 형식이 아닙니다.',
    errorEn: 'JSON file is not a valid offline hive audit report.'
  };
};

export const formatHiveAuditReportJson = (
  report: OfflineHiveAuditReport,
  diff?: OfflineHiveComparisonDiff | null
): string => {
  return JSON.stringify(
    {
      schema: HIVE_AUDIT_SCHEMA,
      exportedAt: new Date().toISOString(),
      report,
      comparisonDiff: diff ?? null
    },
    null,
    2
  );
};

const escapeHiveCsvCell = (value: unknown): string => {
  let str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

const escapeHiveHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const formatHiveAuditReportCsv = (
  report: OfflineHiveAuditReport,
  isKo: boolean,
  diff?: OfflineHiveComparisonDiff | null
): string => {
  const headers = isKo
    ? ['구분', '하이브', '상태/심각도', '항목', '측정값/근거', '경로/영향', '복구 가능', '비교 변화']
    : ['Type', 'Hive', 'Status/Severity', 'Item', 'Measured/Evidence', 'Path/Impact', 'Repairable', 'Baseline Diff'];
  const rows: string[][] = [headers];

  const diffTagForFinding = (id: string): string => {
    if (!diff) return '';
    if (diff.newIds.includes(id)) return isKo ? '신규' : 'NEW';
    if (diff.recurringIds.includes(id)) return isKo ? '지속' : 'RECURRING';
    return '';
  };

  for (const hf of report.hiveFiles) {
    rows.push([
      isKo ? '하이브파일' : 'HIVE_FILE',
      hf.name,
      hf.mountStatus,
      hf.exists ? `${hf.sizeMb}MB` : isKo ? '없음' : 'Missing',
      hf.hasDirtyLogs ? 'LOG1/2' : isKo ? '클린' : 'Clean',
      hf.regBackExists ? 'RegBack' : '',
      '',
      ''
    ]);
  }

  for (const chk of report.checks) {
    rows.push([
      isKo ? '점검항목' : 'CHECK',
      chk.hive,
      chk.status.toUpperCase(),
      isKo ? chk.labelKo : chk.labelEn,
      isKo ? chk.measuredKo : chk.measuredEn,
      chk.keyPath,
      '',
      ''
    ]);
  }

  for (const f of report.findings) {
    rows.push([
      isKo ? '이상키' : 'FINDING',
      f.hive,
      f.severity.toUpperCase(),
      isKo ? f.titleKo : f.titleEn,
      isKo ? f.evidenceKo : f.evidenceEn,
      isKo ? f.impactKo : f.impactEn,
      f.offlineRepairable ? (isKo ? 'Y' : 'YES') : isKo ? 'N' : 'NO',
      diffTagForFinding(f.id)
    ]);
  }

  if (diff) {
    for (const resolvedId of diff.resolvedIds) {
      rows.push([
        isKo ? '비교결과' : 'DIFF',
        '',
        isKo ? '해결됨' : 'RESOLVED',
        resolvedId,
        `${diff.baselineDrive} (${diff.baselineTimestamp})`,
        '',
        '',
        isKo ? '해결' : 'RESOLVED'
      ]);
    }
  }

  const csvBody = rows.map((row) => row.map(escapeHiveCsvCell).join(',')).join('\r\n');
  return `\uFEFF${csvBody}\r\n`;
};

export const formatHiveAuditReportHtml = (
  report: OfflineHiveAuditReport,
  isKo: boolean,
  diff?: OfflineHiveComparisonDiff | null
): string => {
  const osSummary = [
    report.osInfo.productName,
    report.osInfo.displayVersion,
    report.osInfo.currentBuild
      ? `(Build ${report.osInfo.currentBuild}${report.osInfo.ubr ? `.${report.osInfo.ubr}` : ''})`
      : ''
  ]
    .filter(Boolean)
    .join(' ');

  const title = isKo
    ? `오프라인 레지스트리 하이브 진단 리포트 (${report.targetDrive})`
    : `Offline Registry Hive Audit Report (${report.targetDrive})`;

  const hiveRowsHtml = report.hiveFiles
    .map(
      (hf) => `<tr>
        <td class="mono"><strong>${escapeHiveHtml(hf.name)}</strong></td>
        <td>${hf.exists ? 'Y' : 'N'}</td>
        <td class="num">${hf.exists ? escapeHiveHtml(hf.sizeMb) : '-'}</td>
        <td>${escapeHiveHtml(hf.mountStatus)}</td>
        <td>${hf.hasDirtyLogs ? 'LOG1/2' : isKo ? '클린' : 'Clean'}</td>
        <td>${hf.regBackExists ? 'Y' : 'N'}</td>
      </tr>`
    )
    .join('');

  const checkRowsHtml = report.checks
    .map((chk) => {
      const cls =
        chk.status === 'failed' ? 'badge-fail' : chk.status === 'warning' ? 'badge-warn' : 'badge-pass';
      return `<tr>
        <td class="mono">${escapeHiveHtml(chk.hive)}</td>
        <td>${escapeHiveHtml(isKo ? chk.labelKo : chk.labelEn)}</td>
        <td><span class="badge ${cls}">${escapeHiveHtml(chk.status.toUpperCase())}</span></td>
        <td class="mono">${escapeHiveHtml(isKo ? chk.measuredKo : chk.measuredEn)}</td>
        <td class="mono muted">${escapeHiveHtml(chk.keyPath)}</td>
      </tr>`;
    })
    .join('');

  const findingsHtml =
    report.findings.length === 0
      ? `<p class="muted">${isKo ? '감지된 이상 레지스트리 키가 없습니다.' : 'No abnormal registry keys detected.'}</p>`
      : report.findings
          .map((f) => {
            const sevCls = f.severity === 'critical' ? 'badge-fail' : 'badge-warn';
            const repairText = f.offlineRepairable
              ? isKo
                ? f.repairLabelKo
                : f.repairLabelEn
              : isKo
              ? '수동 점검 필요'
              : 'Manual review';
            return `<div class="finding">
              <div class="finding-head">
                <span class="badge ${sevCls}">${escapeHiveHtml(f.hive)} · ${escapeHiveHtml(f.severity.toUpperCase())}</span>
                <strong>${escapeHiveHtml(isKo ? f.titleKo : f.titleEn)}</strong>
              </div>
              <div class="mono small">${escapeHiveHtml(isKo ? f.evidenceKo : f.evidenceEn)}</div>
              <div class="small muted">${escapeHiveHtml(isKo ? f.impactKo : f.impactEn)}</div>
              <div class="small"><strong>${isKo ? '복구:' : 'Repair:'}</strong> ${escapeHiveHtml(repairText)}</div>
            </div>`;
          })
          .join('');

  const diffHtml = diff
    ? `<section class="card">
        <h2>${isKo ? '이전 점검 대비 변화' : 'Comparison vs Baseline'}</h2>
        <p>${escapeHiveHtml(diff.baselineDrive)} · ${escapeHiveHtml(diff.baselineTimestamp)} —
          <strong>${diff.findingsDelta > 0 ? `+${diff.findingsDelta}` : diff.findingsDelta}</strong>
          (${isKo
            ? `해결 ${diff.resolvedIds.length} · 신규 ${diff.newIds.length} · 지속 ${diff.recurringIds.length}`
            : `Resolved ${diff.resolvedIds.length} · New ${diff.newIds.length} · Recurring ${diff.recurringIds.length}`})
        </p>
      </section>`
    : '';

  const policyHtml = report.policyContext?.isMdmOrPolicyManaged
    ? `<section class="card policy">
        <strong>${isKo ? '관리 환경 감지:' : 'Managed Environment:'}</strong>
        ${escapeHiveHtml(report.policyContext.managementLabel || 'Intune/MDM · GPO')}
        (WU=${report.policyContext.wuManaged ? 'ON' : 'OFF'}, Defender=${report.policyContext.defenderManaged ? 'ON' : 'OFF'}, Telemetry=${report.policyContext.telemetryRestricted ? 'RESTRICTED' : 'DEFAULT'})
      </section>`
    : '';

  return `<!DOCTYPE html>
<html lang="${isKo ? 'ko' : 'en'}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHiveHtml(title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; line-height: 1.5; }
  .wrap { max-width: 1080px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
  h1 { font-size: 20px; margin: 0 0 8px; }
  h2 { font-size: 15px; margin: 20px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 16px; }
  .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin: 12px 0; background: #f8fafc; font-size: 13px; }
  .card.policy { background: #f0f9ff; border-color: #bae6fd; color: #0c4a6e; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 600; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { text-align: right; }
  .muted { color: #64748b; }
  .small { font-size: 12px; margin-top: 4px; }
  .badge { display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; }
  .badge-pass { background: #dcfce7; color: #166534; }
  .badge-warn { background: #fef3c7; color: #92400e; }
  .badge-fail { background: #fee2e2; color: #991b1b; }
  .finding { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; }
  .finding-head { display: flex; gap: 8px; align-items: center; font-size: 13px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>${escapeHiveHtml(title)}</h1>
  <div class="meta">
    ${isKo ? '진단 일시' : 'Timestamp'}: ${escapeHiveHtml(report.timestamp)} ·
    ${isKo ? '대상/부팅 볼륨' : 'Target/Boot'}: ${escapeHiveHtml(report.targetDrive)} / ${escapeHiveHtml(report.bootDrive)} ·
    OS: ${escapeHiveHtml(osSummary)} ·
    ${escapeHiveHtml(report.osInfo.activeControlSet)} ·
    ${(report.durationMs / 1000).toFixed(2)}s
  </div>
  ${policyHtml}
  ${diffHtml}
  ${report.hiveFiles.length > 0 ? `<h2>${isKo ? '하이브 파일 상태' : 'Hive Files'}</h2>
  <table><thead><tr>
    <th>${isKo ? '하이브' : 'Hive'}</th><th>${isKo ? '존재' : 'Exists'}</th><th>MB</th><th>${isKo ? '상태' : 'Status'}</th><th>LOG1/2</th><th>RegBack</th>
  </tr></thead><tbody>${hiveRowsHtml}</tbody></table>` : ''}
  <h2>${isKo ? '세부 점검 항목' : 'Audit Checks'}</h2>
  <table><thead><tr>
    <th>${isKo ? '하이브' : 'Hive'}</th><th>${isKo ? '점검 항목' : 'Check'}</th><th>${isKo ? '상태' : 'Status'}</th><th>${isKo ? '측정값' : 'Measured'}</th><th>${isKo ? '레지스트리 경로' : 'Key Path'}</th>
  </tr></thead><tbody>${checkRowsHtml}</tbody></table>
  <h2>${isKo ? `감지된 손상 · 이상 키 (${report.findings.length}건)` : `Detected Findings (${report.findings.length})`}</h2>
  ${findingsHtml}
</div>
</body>
</html>
`;
};
