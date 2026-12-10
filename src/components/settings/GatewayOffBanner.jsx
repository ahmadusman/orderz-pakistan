import React from 'react';
import { AlertTriangle } from 'lucide-react';

// Shown on a payment-gateway card in Store Settings when OrderFlow has turned
// that gateway off for the vendor's market. The vendor's stored configuration
// is kept — this explains the outage instead of the gateway silently vanishing.
export default function GatewayOffBanner() {
  return (
    <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-900">
      <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
      <p>
        OrderFlow has turned this payment method off for your market. Your
        configuration is saved and will be restored as soon as it&apos;s turned
        back on.
      </p>
    </div>
  );
}