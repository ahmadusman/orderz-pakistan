// Statement text for WhatsApp sharing.
//
// Money arrives from the server in INTEGER MINOR UNITS (paisa/cents); this
// module only formats it — it never does arithmetic on balances. The message is
// plain text because it goes out on the vendor's own WhatsApp thread (wa.me
// click-to-chat), the same path every order-status message uses.
import { formatMoney } from '@/lib/businessDay';
import { countryForCurrency, normalizePhone } from '@/lib/statusMessages';

const TYPE_LABEL = { charge: 'Credit', payment: 'Payment', adjustment: 'Adjustment' };

// How a customer can hand money back. The SERVER validates against its own
// list (base44/shared/customerCredit.ts) — this is only the picker.
export const CREDIT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'jazzcash', label: 'JazzCash' },
  { value: 'easypaisa', label: 'EasyPaisa' },
  { value: 'raast', label: 'Raast' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'card', label: 'Card' },
];

export function formatCents(currency, cents) {
  return formatMoney(currency, Math.trunc(Number(cents) || 0) / 100);
}

export function ledgerTypeLabel(row) {
  return TYPE_LABEL[row?.type] || 'Entry';
}

export function formatLedgerDate(value) {
  if (!value) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(value));
  } catch {
    return String(value);
  }
}

/**
 * The statement the customer receives. Only the last few movements are listed
 * (a WhatsApp message is not a document) plus the running balance, which is the
 * number that matters to both sides.
 */
export function buildStatementMessage({ customer, rows, balanceCents, currency, vendorName }) {
  const name = customer?.customer_name || 'Customer';
  const lines = [];
  lines.push(`*${vendorName || 'Your account'}*`);
  lines.push(`Udhaar statement for ${name}`);
  lines.push('');

  const recent = [...(rows || [])].slice(-8);
  if (recent.length === 0) {
    lines.push('No credit activity yet.');
  } else {
    for (const row of recent) {
      const amount = formatCents(currency, Math.abs(Number(row.amount) || 0));
      const sign = row.type === 'payment' ? '−' : row.type === 'charge' ? '+' : (Number(row.amount) < 0 ? '−' : '+');
      const detail = row.type === 'charge' && row.order_number ? ` (order ${row.order_number})` : '';
      lines.push(`${formatLedgerDate(row.created_date)}  ${ledgerTypeLabel(row)} ${sign}${amount}${detail}`);
    }
  }

  lines.push('');
  lines.push(`*Balance due: ${formatCents(currency, balanceCents)}*`);
  lines.push('');
  lines.push('Thank you.');
  return lines.join('\n');
}

/** wa.me link for the statement, or null when the phone can't be trusted. */
export function statementWhatsAppLink({ phone, message, currency }) {
  const normalized = normalizePhone(phone, countryForCurrency(currency));
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}