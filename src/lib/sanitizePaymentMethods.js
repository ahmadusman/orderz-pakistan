// Strip only payment-gateway SECRETS before writing to the publicly-readable
// PublicVendorProfile. Everything else (enabled flags, bank-transfer display
// details, instructions) is safe by design and stays public so customer menus
// can render payment options. Secrets (Moneris api_key/store_id) live in the
// restricted VendorPaymentCredentials entity (read server-side only).
export function sanitizePaymentMethods(pm) {
  if (!pm || typeof pm !== 'object') return {};
  const result = {};
  for (const [method, m] of Object.entries(pm)) {
    if (!m || typeof m !== 'object') continue;
    const clean = { ...m };
    if (method === 'moneris') { delete clean.api_key; delete clean.store_id; }
    // PayFast carries only its enable flag publicly. The merchant id, secured key,
    // merchant name and mode are credentials and live in VendorPaymentCredentials.
    if (method === 'payfast') {
      result[method] = {
        enabled: clean.enabled === true,
        label: clean.label || 'Card / Wallet / Raast (PayFast)',
      };
      continue;
    }
    result[method] = clean;
  }
  return result;
}