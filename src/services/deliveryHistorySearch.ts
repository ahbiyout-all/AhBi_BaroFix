import type { DeliveryInspectionRecord } from '@/services/deliveryInspectionService';
import type { ServerIndexEntry } from '@/services/reportServerService';

/**
 * Strips all non-digit characters so phone numbers like `010-1234-5678`
 * match queries like `01012345678` or `12345678`.
 */
export const normalizeSearchDigits = (raw?: string | null): string =>
  String(raw || '').replace(/\D+/g, '');

const matchesNormalizedField = (
  queryLower: string,
  queryDigits: string,
  candidates: Array<string | undefined | null>,
  phoneCandidates: Array<string | undefined | null> = []
): boolean => {
  if (!queryLower) return true;
  for (const field of candidates) {
    if (field && field.toLowerCase().includes(queryLower)) {
      return true;
    }
  }
  if (queryDigits.length >= 3) {
    for (const phone of [...phoneCandidates, ...candidates]) {
      const digits = normalizeSearchDigits(phone);
      if (digits && digits.includes(queryDigits)) {
        return true;
      }
    }
  }
  return false;
};

/**
 * Filters saved delivery certificate history by customer name, normalized phone digits,
 * certificate/order number, PC tag, model/serial, or technician name.
 */
export const filterDeliveryHistory = (
  records: DeliveryInspectionRecord[],
  rawQuery: string
): DeliveryInspectionRecord[] => {
  const queryLower = rawQuery.trim().toLowerCase();
  if (!queryLower) return records;
  const queryDigits = normalizeSearchDigits(queryLower);

  return records.filter((rec) =>
    matchesNormalizedField(
      queryLower,
      queryDigits,
      [
        rec.order?.certificateNo,
        rec.order?.orderNo,
        rec.order?.customerName,
        rec.order?.customerPhone,
        rec.order?.serialOrTag,
        rec.order?.inspectionDate,
        rec.specs?.boardModel,
        rec.specs?.boardSerial,
        rec.specs?.cpuModel,
        rec.specs?.gpuSummary,
        rec.specs?.storageSummary,
        rec.specs?.osLabel,
        rec.shop?.shopName,
        rec.shop?.technicianName
      ],
      [rec.order?.customerPhone, rec.shop?.contactPhone]
    )
  );
};

/**
 * Client-side normalized filter for ServerInboxTab entries so phone numbers
 * without hyphens, document numbers, sender labels, and customer names always match.
 */
export const filterInboxReports = (
  entries: ServerIndexEntry[],
  rawQuery: string
): ServerIndexEntry[] => {
  const queryLower = rawQuery.trim().toLowerCase();
  if (!queryLower) return entries;
  const queryDigits = normalizeSearchDigits(queryLower);

  return entries.filter((entry) =>
    matchesNormalizedField(
      queryLower,
      queryDigits,
      [
        entry.title,
        entry.certificateNo,
        entry.customerName,
        entry.customerPhone,
        entry.summaryLine,
        entry.senderLabel,
        entry.hostname,
        entry.sourceIp,
        entry.receivedAt
      ],
      [entry.customerPhone]
    )
  );
};
