import type { ScanCheckDetail } from './windowsAutoScanner';

export const psDateFilterPrelude = (varName: string, isoCutoff?: string | null): string => {
  if (!isoCutoff) return `${varName} = $null`;
  const safeIso = isoCutoff.replace(/[^0-9T:.\-+Zz]/g, '');
  if (!safeIso) return `${varName} = $null`;
  return `${varName} = try { [DateTimeOffset]::Parse("${safeIso}", [System.Globalization.CultureInfo]::InvariantCulture).LocalDateTime } catch { $null }`;
};

export const extractJson = (raw?: string): any | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
};

export const normalizeTargetDrive = (raw?: string): string => {
  const cleaned = String(raw || 'C:').trim().toUpperCase().replace(/[^A-Z]/g, '');
  return cleaned ? `${cleaned[0]}:` : 'C:';
};

export const computeDomainHealthPercent = (checks: ScanCheckDetail[]): number => {
  if (checks.length === 0) return 100;
  let score = 100;
  for (const c of checks) {
    if (c.status === 'failed') score -= Math.round(100 / Math.max(checks.length, 5)) + 5;
    else if (c.status === 'warning') score -= Math.round(60 / Math.max(checks.length, 5));
  }
  return Math.max(0, Math.min(100, score));
};

export const isRealCmdResult = (res?: { success?: boolean; output?: string } | null): boolean => {
  if (!res || !res.success) return false;
  const out = String(res.output || '');
  if (!out || out.startsWith('Web Console CMD Execute Simulated:')) return false;
  return true;
};

export const extractCmdSections = (output: string): Record<string, string> => {
  const sections: Record<string, string> = {};
  const lines = String(output || '').split(/\r?\n/);
  let current = '__preamble__';
  const buf: Record<string, string[]> = { __preamble__: [] };
  for (const line of lines) {
    const m = line.trim().match(/^==([A-Z0-9_]+)==$/);
    if (m) {
      current = m[1];
      if (!buf[current]) buf[current] = [];
      continue;
    }
    buf[current].push(line);
  }
  for (const [k, arr] of Object.entries(buf)) {
    sections[k] = arr.join('\n').trim();
  }
  return sections;
};

export const parseDirSummaryStats = (dirOutput: string): { fileCount: number; totalMb: number; bytes: number } => {
  if (!dirOutput) return { fileCount: 0, totalMb: 0, bytes: 0 };
  const matches = Array.from(
    dirOutput.matchAll(/(\d[\d,]*)\s*(?:File\(s\)|개\s*파일)[^\d\n]*(\d[\d,]*)\s*(?:bytes|바이트)/gi)
  );
  if (matches.length === 0) return { fileCount: 0, totalMb: 0, bytes: 0 };
  const last = matches[matches.length - 1];
  const fileCount = Number(String(last[1] || '0').replace(/,/g, '')) || 0;
  const bytes = Number(String(last[2] || '0').replace(/,/g, '')) || 0;
  return {
    fileCount,
    bytes,
    totalMb: Math.round((bytes / (1024 * 1024)) * 10) / 10
  };
};

export const parseRegStartDisabled = (sectionText: string, controlSet: string, serviceNames: string[]): string[] => {
  const disabled: string[] = [];
  if (!sectionText) return disabled;
  for (const svc of serviceNames) {
    const blockMatch = sectionText.match(
      new RegExp(`${controlSet}\\\\Services\\\\${svc}[\\s\\S]*?(?=(HKEY_LOCAL_MACHINE\\\\|$))`, 'i')
    );
    if (blockMatch && /Start\s+REG_DWORD\s+0x0*4\b/i.test(blockMatch[0])) {
      disabled.push(svc);
    }
  }
  return disabled;
};

export const resolveCmdControlSet = (sectionText: string): string => {
  const m = sectionText.match(/Current\s+REG_DWORD\s+0x([0-9a-fA-F]+)/i);
  if (m && m[1]) {
    const num = parseInt(m[1], 16);
    if (num >= 1 && num <= 99) {
      return `ControlSet${String(num).padStart(3, '0')}`;
    }
  }
  return 'ControlSet001';
};
