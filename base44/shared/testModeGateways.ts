// Resolves which enabled payment gateways are sitting in a test / sandbox
// mode. A test-mode gateway passes every enabled-and-credentials check while
// being unusable for real customers — the required-fields guard cannot see
// it, so the vendor dashboard surfaces it as a persistent banner (the names
// are also emitted as danger alert rows via dashboardAlerts).
//
// Test modes detectable from stored data today:
//   - Square: `sandbox_mode` on an enabled square_pos connection
// (PayPal / Stripe were removed as customer gateways; Moneris / Google Pay /
// Apple Pay store no test-mode flag and are not implemented.)
//
// Pure function — no SDK, no Date.now(), deterministic and unit-tested.

export function resolveTestModeGateways(input: {
  paymentMethods?: any;
  credentials?: any;
  squareIntegration?: any;
}): string[] {
  const out: string[] = [];
  const pm = input.paymentMethods || {};
  const cred = input.credentials || {};

  const sq = input.squareIntegration;
  if (sq && sq.is_enabled === true && sq.sandbox_mode === true) out.push("Square");

  return out;
}