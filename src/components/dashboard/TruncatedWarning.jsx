import React from 'react';
import { AlertTriangle } from 'lucide-react';

// Visible warning shown when a vendor's order window exceeds the 5,000-row
// platform query cap, so an understated revenue / order figure can never pass
// silently. Rendered by every order-aggregation consumer (TodayMetrics via the
// dashboard summary, OrderSources, OrderSourceSplit, CommissionSavingsCard)
// whenever the upstream `truncated` flag is true.
export default function TruncatedWarning({ truncated, className = '' }) {
  if (!truncated) return null;
  return (
    <div className={`flex items-start gap-2 rounded-vd-control border border-vd-warnBorder bg-vd-warnBg px-3 py-2 text-xs text-vd-warnText ${className}`}>
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
      <p>
        These figures are <span className="font-semibold">incomplete</span> — this store has more orders than the platform returns in one load (5,000-row cap), so the numbers shown are understated. Use the period filter or export for an accurate total.
      </p>
    </div>
  );
}