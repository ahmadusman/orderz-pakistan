import React from 'react';
import { WifiOff } from 'lucide-react';
import DashboardBanner from './DashboardBanner';

// Danger banner shown when no live data has arrived for > 60s. The vendor
// cannot dismiss it while disconnected — the only way out is to reconnect
// (manually Retry, or restore the network, which auto-recovers). Same
// handler; presentation is the shared one-row banner shape.
export default function ConnectionBanner({ onRetry, isRetrying }) {
  return (
    <DashboardBanner
      variant="danger"
      icon={WifiOff}
      action={{ label: isRetrying ? 'Retrying…' : 'Retry', onClick: onRetry, disabled: isRetrying }}
    >
      Not receiving live orders — new orders won't appear until you reconnect.
    </DashboardBanner>
  );
}