import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const SQUARE_VERSION = '2024-06-04';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { action, amount, currency, vendor_id, checkout_id } = await req.json();
    const vendorId = vendor_id || user.id;

    // Load the vendor's card terminal configuration
    const configs = await base44.asServiceRole.entities.ThirdPartyIntegration.filter({
      vendor_id: vendorId,
      integration_type: 'card_terminal',
    });
    const config = configs[0];

    if (!config || !config.is_enabled) {
      return Response.json({
        success: false,
        configured: false,
        message: 'No card terminal configured. Set one up in Card Terminal settings.',
      });
    }

    const provider = config.credentials?.provider || 'square';
    const creds = config.credentials || {};

    // ── SQUARE TERMINAL ──────────────────────────────────────────
    if (provider === 'square') {
      if (!creds.access_token || !creds.device_id || !creds.location_id) {
        return Response.json({
          success: false,
          configured: false,
          message: 'Square terminal is missing access token, device ID, or location ID.',
        });
      }

      const base = creds.sandbox_mode
        ? 'https://connect.squareupsandbox.com'
        : 'https://connect.squareup.com';

      // Status check
      if (action === 'status') {
        const r = await fetch(`${base}/v2/terminals/checkouts/${checkout_id}`, {
          headers: { Authorization: `Bearer ${creds.access_token}`, 'Square-Version': SQUARE_VERSION },
        });
        const data = await r.json();
        if (!r.ok) {
          return Response.json({ success: false, message: data.errors?.[0]?.detail || 'Could not fetch terminal status.' });
        }
        const status = data.checkout?.status || 'UNKNOWN';
        return Response.json({
          success: true,
          provider: 'square',
          checkout_id,
          status,
          completed: status === 'COMPLETED',
        });
      }

      // Create terminal checkout
      const amountCents = Math.round(parseFloat(amount) * 100);
      const idempotencyKey = crypto.randomUUID();

      const r = await fetch(`${base}/v2/terminals/checkouts?location_id=${encodeURIComponent(creds.location_id)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.access_token}`,
          'Square-Version': SQUARE_VERSION,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          idempotency_key: idempotencyKey,
          checkout: {
            amount_money: { amount: amountCents, currency: currency || 'CAD' },
            reference_id: `orderflow-${Date.now()}`,
            note: 'OrderFlow POS card payment',
            device_options: { device_id: creds.device_id },
          },
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        return Response.json({ success: false, message: data.errors?.[0]?.detail || 'Square terminal request failed.' });
      }

      return Response.json({
        success: true,
        provider: 'square',
        checkout_id: data.checkout.id,
        status: data.checkout.status,
      });
    }

    // ── OTHER PROVIDERS (structured for next step) ───────────────
    return Response.json({
      success: false,
      configured: true,
      message: `${provider} terminal push is being set up. Charge on the device, then tap "Payment Received".`,
    });
  } catch (error) {
    console.error('pushToTerminal error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});