import { FARMORA_BRAND } from '@farmora/shared';

export function formatInr(value: string | number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) {
    return `${FARMORA_BRAND.defaultCurrencySymbol}0.00`;
  }
  return `${FARMORA_BRAND.defaultCurrencySymbol}${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export type BadgeTone = 'forest' | 'sage' | 'gold' | 'danger' | 'neutral';

export function getStatusBadgeTone(status: string): BadgeTone {
  switch (status) {
    case 'DELIVERED':
    case 'PAID':
    case 'PICKED_UP':
    case 'VERIFIED':
    case 'ACTIVE':
    case 'ONLINE':
      return 'forest';
    case 'CONFIRMED':
    case 'PACKED':
    case 'READY_FOR_PICKUP':
    case 'ACCEPTED':
    case 'ARRIVED':
    case 'REFUNDED':
      return 'sage';
    case 'PENDING':
    case 'ASSIGNED':
    case 'PICKUP_IN_PROGRESS':
    case 'OUT_FOR_DELIVERY':
    case 'REFUND_PENDING':
    case 'LOW_STOCK':
      return 'gold';
    case 'FAILED':
    case 'REJECTED':
    case 'CANCELLED':
    case 'SUSPENDED':
    case 'OUT_OF_STOCK':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function downloadCsv(
  filename: string,
  rows: Array<Record<string, string | number | boolean | null | undefined>>,
): void {
  if (typeof window === 'undefined' || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (val: unknown): string => {
    const raw = val === null || val === undefined ? '' : String(val);
    const str = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(str)) {
      return `"${str.replaceAll('"', '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];
  const blob = new Blob([csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
