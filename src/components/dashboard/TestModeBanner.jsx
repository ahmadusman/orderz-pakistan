import React from 'react';
import { createPageUrl } from '@/utils';
import { FlaskConical } from 'lucide-react';
import DashboardBanner from './DashboardBanner';

// Persistent, undismissable danger banner for enabled payment gateways sitting
// in test / sandbox mode (resolved server-side by getDashboardSummary).
// Rendered at the very top of the dashboard's alert slot so it can never be
// crowded out by other alerts; it disappears only when the gateway's mode is
// live or the method is disabled.
export default function TestModeBanner({ gateways = [], navigate }) {
  if (!gateways.length) return null;
  const text = gateways.length === 1
    ? `${gateways[0]} is in test mode — customers cannot pay.`
    : `${gateways.join(' and ')} are in test mode — customers cannot pay.`;
  return (
    <DashboardBanner
      variant="danger"
      icon={FlaskConical}
      action={{ label: 'Fix in settings', onClick: () => navigate(createPageUrl('StoreSettings')) }}
    >
      {text}
    </DashboardBanner>
  );
}