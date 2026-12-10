import React from 'react';
import { Landmark } from 'lucide-react';

// Shown at checkout when the customer selects Interac e-Transfer: WHERE to
// send the money. Reads only the public-safe, schema-declared fields on
// PublicVendorProfile.vendor_payment_methods.bank_transfer (email_or_phone,
// instructions) — no secrets live on this profile. Renders nothing when the
// vendor saved no destination (the order itself is still placed and the
// vendor confirms payment manually).
export default function BankTransferDetails({ bank }) {
  if (!bank || !bank.enabled) return null;
  const target = bank.email_or_phone || '';
  const instructions = bank.instructions || '';
  if (!target && !instructions) return null;
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 space-y-1">
      <p className="flex items-center gap-2 text-sm font-semibold text-blue-900">
        <Landmark className="h-4 w-4" />
        Interac e-Transfer
      </p>
      {target && (
        <p className="text-sm text-blue-900">
          Send your e-Transfer to: <strong>{target}</strong>
        </p>
      )}
      {instructions && <p className="text-xs text-blue-800">{instructions}</p>}
      <p className="text-xs text-blue-700">
        Your order is confirmed once the restaurant receives and accepts your transfer.
      </p>
    </div>
  );
}