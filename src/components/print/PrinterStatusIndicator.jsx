import React from 'react';
import { Printer } from 'lucide-react';
import { useDashboardSummary } from '@/hooks/useDashboardSummary';

// Small indicator for the dashboard header. Reads the shared summary instead
// of its own printer poll. Green when every configured network printer is
// connected, red when any is offline, amber when status is unknown. Browser
// printers never affect this (they can't report status).
export default function PrinterStatusIndicator({ user }) {
  const { data: summary } = useDashboardSummary(user?.id);
  const total = summary?.printers?.total || 0;
  const networkCount = summary?.printers?.networkCount || 0;
  const offlineCount = summary?.printers?.offlineCount || 0;
  const allConnected = summary?.printers?.allConnected;

  if (total === 0) return null;

  let color = 'bg-gray-400', label = 'Printers';
  if (networkCount > 0) {
    if (offlineCount > 0) { color = 'bg-red-500'; label = `${offlineCount} printer${offlineCount === 1 ? '' : 's'} offline`; }
    else if (allConnected) { color = 'bg-green-500'; label = 'Printers connected'; }
    else { color = 'bg-amber-400'; label = 'Printer status unknown'; }
  } else {
    label = `${total} browser printer${total === 1 ? '' : 's'}`;
  }

  return (
    <div className="flex items-center gap-1.5 text-xs text-gray-600" title={label}>
      <span className={`w-2 h-2 rounded-full ${color}`} />
      <Printer className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">{label}</span>
    </div>
  );
}