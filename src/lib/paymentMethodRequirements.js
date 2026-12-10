// A payment method must not be enableable without the fields it needs to
// actually take money. Checked on Store Settings save. `cred` is the masked
// credentials status: a secret counts
// as present when typed now OR already saved in the restricted credentials store.
const filled = (v) => typeof v === 'string' ? v.trim() !== '' : !!v;

export const PAYMENT_METHOD_REQUIREMENTS = {
  // Bank transfer is also the Canadian Interac e-Transfer path, so an existing
  // Interac-only store (email/phone, no account number) stays valid.
  bank_transfer: [
    {
      label: 'Bank account number, IBAN, or Interac e-Transfer email/phone',
      present: (m) => filled(m.account_number) || filled(m.iban) || filled(m.email_or_phone),
    },
  ],
  raast: [{ label: 'Raast ID', present: (m) => filled(m.raast_id) }],
  jazzcash: [
    { label: 'Account title', present: (m) => filled(m.account_title) },
    { label: 'Mobile number', present: (m) => filled(m.mobile_number) },
  ],
  easypaisa: [
    { label: 'Account title', present: (m) => filled(m.account_title) },
    { label: 'Mobile number', present: (m) => filled(m.mobile_number) },
  ],
  moneris: [
    { label: 'API Key', present: (m, c) => filled(m.api_key) || !!c.moneris_api_key_configured },
    { label: 'Store ID', present: (m, c) => filled(m.store_id) || !!c.moneris_store_id_configured },
  ],
  google_pay: [{ label: 'Google Pay Merchant ID', present: (m) => filled(m.merchant_id) }],
  apple_pay: [{ label: 'Apple Merchant ID', present: (m) => filled(m.merchant_id) }],
};

// Every enabled method (that `isActive` says the vendor can actually use) with
// a missing required field → [{ method, label }], in a stable order.
export function missingPaymentFields(methods = {}, cred = {}, isActive = () => true) {
  const out = [];
  for (const [method, reqs] of Object.entries(PAYMENT_METHOD_REQUIREMENTS)) {
    const m = methods[method];
    if (!m?.enabled || !isActive(method)) continue;
    for (const r of reqs) if (!r.present(m, cred)) out.push({ method, label: r.label });
  }
  return out;
}