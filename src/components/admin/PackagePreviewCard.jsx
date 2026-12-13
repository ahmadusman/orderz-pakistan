import React from 'react';
import { CheckCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { normalizePlan, planPrice } from '@/lib/plans';

// Live preview of one package, rendered from the same normalizer + price helper
// the public pricing surfaces use — so what the admin sees here is exactly what
// Home and /Pricing will show after saving.
export default function PackagePreviewCard({ plan }) {
  const p = normalizePlan(plan);
  const yearly = planPrice(p, 'yearly');
  const monthly = planPrice(p, 'monthly');
  const included = p.features.filter((f) => f.included);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="font-bold text-gray-900 leading-tight">{p.name || 'Untitled package'}</p>
        {p.badge && <Badge className="bg-emerald-600 whitespace-nowrap">{p.badge}</Badge>}
      </div>
      <p className="text-xs text-gray-500 mt-1">{p.description || 'No description'}</p>

      <div className="mt-3">
        <span className="text-2xl font-black text-gray-900">{yearly.main}</span>
        <span className="text-xs text-gray-500">{yearly.period}</span>
        {yearly.note && <p className="text-xs font-semibold text-gray-600">{yearly.note}</p>}
        {!p.yearlyOnly && !p.isCustom && monthly.main !== yearly.main && (
          <p className="text-xs text-gray-500 mt-1">
            {monthly.main}{monthly.period} billed monthly
          </p>
        )}
      </div>

      <ul className="mt-3 space-y-1">
        {included.slice(0, 6).map((f, i) => (
          <li key={i} className="flex items-start gap-1.5 text-xs text-gray-600">
            <CheckCircle className="w-3.5 h-3.5 mt-0.5 text-emerald-500 flex-shrink-0" />
            <span>{f.text}</span>
          </li>
        ))}
        {included.length > 6 && (
          <li className="text-xs text-gray-400">+{included.length - 6} more</li>
        )}
        {included.length === 0 && (
          <li className="text-xs text-gray-400">No included features yet</li>
        )}
      </ul>

      <div className="mt-3 flex flex-wrap gap-1">
        {p.isCustom && (
          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-purple-50 text-purple-700">Contact us</span>
        )}
        {p.isPopular && (
          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">Highlighted</span>
        )}
        {!p.isActive && (
          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-red-50 text-red-700">Inactive</span>
        )}
        {p.isHidden && (
          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-gray-100 text-gray-600">Hidden</span>
        )}
      </div>
    </div>
  );
}