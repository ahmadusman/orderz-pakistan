import React from 'react';
import { Smartphone, Landmark, Wallet } from 'lucide-react';

// Shown at checkout when the customer picks a MANUAL pay-by-transfer method:
// WHERE to send the money. Reads only the public-safe, schema-declared fields on
// PublicVendorProfile.vendor_payment_methods.<method> — no secrets live there.
// Renders nothing when the vendor saved no destination (the order is still
// placed and the vendor confirms payment manually).
const METHODS = {
  raast: { name: 'Raast', Icon: Landmark, rows: [['Account title', 'account_title'], ['Raast ID', 'raast_id']] },
  jazzcash: { name: 'JazzCash', Icon: Smartphone, rows: [['Account title', 'account_title'], ['Mobile number', 'mobile_number']] },
  easypaisa: { name: 'EasyPaisa', Icon: Wallet, rows: [['Account title', 'account_title'], ['Mobile number', 'mobile_number']] },
};

export default function ManualTransferDetails({ method, data }) {
  const def = METHODS[method];
  if (!def || !data || !data.enabled) return null;

  const rows = def.rows
    .map(([label, key]) => [label, String(data[key] || '').trim()])
    .filter(([, value]) => value);
  const instructions = data.instructions || '';
  if (!rows.length && !instructions) return null;

  const { Icon } = def;
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 space-y-1">
      <p className="flex items-center gap-2 text-sm font-semibold text-blue-900">
        <Icon className="h-4 w-4" />
        {def.name}
      </p>
      {rows.map(([label, value]) => (
        <p key={label} className="text-sm text-blue-900">
          {label}: <strong>{value}</strong>
        </p>
      ))}
      {instructions && <p className="text-xs text-blue-800">{instructions}</p>}
      <p className="text-xs text-blue-700">
        Your order is confirmed once the restaurant receives and accepts your payment.
      </p>
    </div>
  );
}