// Pure derivation of the vendor's Square connection state, shown next to the
// Square toggle in Store Settings and read from the LIVE connection (the
// sanitized manageSquareIntegration 'status' response) — never from the toggle.
// `environment` ('sandbox' | 'production' | null) is where the money would go,
// as reported by the status action from the app's Square credentials.
export function squareConnectionStatus(integration, environment) {
  if (!integration || integration.status !== 'connected') {
    return { connected: false, canEnable: false, label: 'Not connected', tone: 'off', reason: 'not_connected' };
  }
  const live = environment === 'production';
  const label = `Connected — ${live ? 'Live' : 'Sandbox'}`;
  const tone = live ? 'ok_live' : 'ok_sandbox';
  if (!integration.location_id) {
    return { connected: true, canEnable: false, label, tone, reason: 'no_location' };
  }
  return { connected: true, canEnable: true, label, tone, reason: null };
}

// Label + tone for the live-status line under the Square description.
export function squareStatusLabel(conn) {
  if (!conn || conn.loading) return '';
  return conn.status?.label || 'Not connected';
}

export function squareStatusTone(conn) {
  const tone = conn?.status?.tone;
  return tone === 'ok_live' ? 'text-green-700' : tone === 'ok_sandbox' ? 'text-amber-700' : 'text-gray-500';
}