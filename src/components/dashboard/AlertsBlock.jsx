import React from 'react';
import { createPageUrl } from '@/utils';
import { PackageX, AlertTriangle, Clock, PauseCircle, CreditCard, ChevronRight, Lock, Bike, Wallet, Star, RotateCcw, Printer } from 'lucide-react';
import { useDashboardSummary } from '@/hooks/useDashboardSummary';
import DashboardBanner from './DashboardBanner';

// Server-resolved alert ids → icons. The summary returns resolved alert rows
// (id/tone/text/actionLabel/actionTarget); only the icon needs a client map.
const ICON_BY_ID = {
  overdue: Clock, oos: PackageX, lowstock: AlertTriangle, payment: CreditCard,
  stale_session: Lock, rider_overnight: Bike, variance: AlertTriangle, drop_threshold: Wallet,
  failed_refund: RotateCcw, open_issues: AlertTriangle, oos_stale: Clock, menu_empty: PackageX,
  printer_offline: Printer, drawer_offline: Lock, print_failed: RotateCcw,
  pos_overrides: AlertTriangle, review_low: Star, review_mid: Star,

};

// Compact alert list, one shared banner per row — warn or danger, the only
// two variants (info/warning tones map to warn). Reads the single
// server-evaluated summary — no per-alert polls. The "paused" row is added
// from the pause-control props (its resume callback can't be serialized, so
// the summary intentionally omits it).
export default function AlertsBlock({ user, isPaused, onResume, navigate }) {
  const { data: summary } = useDashboardSummary(user?.id);

  const alerts = [...(summary?.alerts || [])];
  if (isPaused) {
    alerts.unshift({
      id: 'paused', icon: PauseCircle, tone: 'info',
      text: 'Ordering is paused',
      action: { label: 'Resume now', onClick: onResume },
    });
  }

  if (alerts.length === 0) return null;
  const shown = alerts.slice(0, 4);
  const overflow = alerts.length - shown.length;

  return (
    <div className="flex flex-col gap-2">
      {shown.map(a => {
        const Icon = a.icon || ICON_BY_ID[a.id] || AlertTriangle;
        const onClick = a.action?.onClick || (() => navigate(createPageUrl(a.actionTarget)));
        const label = a.action?.label || a.actionLabel;
        return (
          <DashboardBanner
            key={a.id}
            variant={a.tone === 'danger' ? 'danger' : 'warn'}
            icon={Icon}
            action={label ? { label, onClick } : undefined}
          >
            {a.text}
          </DashboardBanner>
        );
      })}
      {overflow > 0 && (
        <button
          onClick={() => navigate(createPageUrl('OrderManagement'))}
          className="flex items-center gap-1 self-start px-1 text-xs font-semibold text-vd-meta hover:text-vd-body"
        >
          View all ({alerts.length}) <ChevronRight className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}