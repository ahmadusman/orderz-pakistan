// Day End History helpers — pure functions for filtering, tone, formatting and
// export of frozen DayEndRecord rows. The history screen is read-only: these
// never recompute a figure from current order data, only read what was frozen.
import { base44 } from '@/api/base44Client';
import { formatMoney, formatDayLabel, formatWindow } from '@/lib/businessDay';

// Pass C variance tone.
//   neutral — within tolerance
//   warning — above tolerance
//   danger  — a large discrepancy (more than 2x tolerance), the signal a
//             repeated shortfall on the same shift leaves behind
export function varianceTone(cash) {
  if (!cash) return 'neutral';
  const v = Math.abs(Number(cash.variance) || 0);
  const tol = Math.abs(Number(cash.tolerance) || 0);
  if (cash.withinTolerance) return 'neutral';
  if (tol > 0 && v > tol * 2) return 'danger';
  return 'warning';
}

export function formatClosedAt(record) {
  if (!record?.closed_at) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: record.timezone || 'UTC',
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(record.closed_at));
  } catch {
    return new Date(record.closed_at).toLocaleString();
  }
}

// Client-side filter — the DB can't express "variance above tolerance", so the
// whole vendor's closed records are fetched once and filtered here.
export function filterRecords(records, { from, to, aboveToleranceOnly }) {
  return (records || []).filter((r) => {
    if (aboveToleranceOnly && r.cash_reconciliation?.withinTolerance) return false;
    if (from || to) {
      const start = r.business_day_start ? new Date(r.business_day_start).getTime() : 0;
      if (from) {
        const f = new Date(`${from}T00:00:00`).getTime();
        if (start < f) return false;
      }
      if (to) {
        const t = new Date(`${to}T23:59:59`).getTime();
        if (start > t) return false;
      }
    }
    return true;
  });
}

const COLUMNS = [
  { key: 'day', label: 'Business day' },
  { key: 'window', label: 'Window' },
  { key: 'revenue', label: 'Net revenue' },
  { key: 'orders', label: 'Orders' },
  { key: 'variance', label: 'Cash variance' },
  { key: 'over_short', label: 'Over/short' },
  { key: 'within', label: 'Within tolerance' },
  { key: 'closed_by', label: 'Closed by' },
  { key: 'closed_at', label: 'Closed at' },
];

function rowValues(r) {
  const c = r.cash_reconciliation || {};
  return {
    day: formatDayLabel(r.business_day_start, r.timezone),
    window: formatWindow(r.business_day_start, r.business_day_end, r.timezone),
    revenue: formatMoney(r.currency, r.summary?.headline?.totalRevenue),
    orders: String(r.summary?.headline?.totalOrders ?? 0),
    variance: formatMoney(r.currency, c.variance),
    over_short: c.over_short || 'none',
    within: c.withinTolerance ? 'Yes' : 'No',
    closed_by: r.closed_by_name || '—',
    closed_at: formatClosedAt(r),
  };
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function triggerDownload(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  a.remove();
}

export function downloadCsv(records) {
  const rows = (records || []).map(rowValues);
  const header = COLUMNS.map((c) => c.label).join(',');
  const body = rows.map((r) => COLUMNS.map((c) => csvCell(r[c.key])).join(',')).join('\n');
  const blob = new Blob([header + '\n' + body], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, 'day_end_history.csv');
}

// Lightweight XLSX export: an HTML table saved as .xls opens cleanly in Excel
// and Google Sheets without pulling in a spreadsheet dependency.
export function downloadXls(records) {
  const rows = (records || []).map(rowValues);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const head = COLUMNS.map((c) => `<th>${esc(c.label)}</th>`).join('');
  const body = rows.map((r) => `<tr>${COLUMNS.map((c) => `<td>${esc(r[c.key])}</td>`).join('')}</tr>`).join('');
  const html = `<table border="1"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  const blob = new Blob([`\uFEFF${html}`], { type: 'application/vnd.ms-excel' });
  triggerDownload(blob, 'day_end_history.xls');
}

// Re-download the original frozen PDF via the existing dayEndReport backend fn
// (action: 'pdf' regenerates from the stored record — never recomputes).
export async function downloadDayEndPdf(recordId) {
  const res = await base44.functions.invoke('dayEndReport', { action: 'pdf', recordId });
  const blob = new Blob([res.data], { type: 'application/pdf' });
  triggerDownload(blob, 'day_end_report.pdf');
}