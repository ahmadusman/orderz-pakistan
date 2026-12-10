import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { OUT_OF_AREA_MESSAGE } from '@/lib/deliveryArea';

// Amber "outside the delivery area" notice. The checkout dialogs carry the same
// message inline under the address field; this one is for the menu surfaces
// (Drill-In home location row and Drill-In menu screen) so an out-of-area
// customer sees the restriction before opening the cart.
export default function DeliveryAreaNotice({ className = '' }) {
  return (
    <div
      role="alert"
      className={`flex items-start gap-2 rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2 ${className}`}
    >
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
      <p className="text-xs font-semibold text-amber-900">
        {OUT_OF_AREA_MESSAGE} Pickup and scheduled orders are available, but must be paid online.
      </p>
    </div>
  );
}