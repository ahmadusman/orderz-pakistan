import { useQuery } from '@tanstack/react-query';

// Shared visibility-aware polling for the vendor admin. A poll runs at its
// normal interval while the tab is visible, backs off to 5 minutes when the tab
// is hidden, and refetches immediately on focus. refetchIntervalInBackground
// stays ON so the backed-off poll still runs when hidden — a background tab
// stays roughly current instead of going silent — just far less often.
//
// This is the single sanctioned way to add a vendor-admin poll. Spread
// `visibilityPollOptions(ms)` into any useQuery / useInfiniteQuery that polls;
// new polls must use it so they back off automatically when idle. A wrapper hook
// `useVisibilityPoll` is provided for the common useQuery case.
//
// MONEY-CRITICAL EXCEPTIONS — order paths where a missed order costs revenue —
// must NOT use this. They keep a fixed interval with refetchIntervalInBackground:
// true so orders still arrive promptly in a background tab:
//   • useLiveOrders  — Live Orders strip: realtime + full-rate 15s heartbeat
//   • KitchenDisplay — realtime + full-rate 15s heartbeat
//   • DiningTableManager floor plan — realtime + full-rate 30s heartbeat
//   • useOrderAlerts / useKitchenAlert — order-notification hooks (not polls)
// Those are deliberately excluded from the backoff; see each file for rationale.

export const VISIBILITY_HIDDEN_INTERVAL = 5 * 60 * 1000;

export function visibilityPollOptions(visibleMs, hiddenMs = VISIBILITY_HIDDEN_INTERVAL) {
  return {
    refetchInterval: () => (typeof document !== 'undefined' && document.visibilityState === 'visible' ? visibleMs : hiddenMs),
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  };
}

// Thin wrapper for the common useQuery case. Pass the normal (visible)
// interval as refetchIntervalVisible; the hidden interval defaults to 5 min.
export function useVisibilityPoll({ refetchIntervalVisible, refetchIntervalHidden, ...opts }) {
  return useQuery({
    ...opts,
    ...visibilityPollOptions(refetchIntervalVisible, refetchIntervalHidden),
  });
}