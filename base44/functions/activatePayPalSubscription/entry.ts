import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

function paypalBase(mode) {
  return mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { subscription_id } = await req.json();
    if (!subscription_id) return Response.json({ error: 'Missing subscription_id' }, { status: 400 });

    const clientId = secrets.get('PAYPAL_CLIENT_ID');
    const clientSecret = secrets.get('PAYPAL_CLIENT_SECRET');
    const mode = secrets.get('PAYPAL_MODE') || 'sandbox';
    const base = paypalBase(mode);

    // PayPal access token
    const tokenRes = await fetch(`${base}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + btoa(`${clientId}:${clientSecret}`),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    if (!tokenRes.ok) return Response.json({ error: 'PayPal auth failed' }, { status: 500 });
    const accessToken = (await tokenRes.json()).access_token;

    // Look up the subscription and read back the custom_id we set on creation
    const subRes = await fetch(`${base}/v1/billing/subscriptions/${subscription_id}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!subRes.ok) return Response.json({ error: 'PayPal subscription lookup failed' }, { status: 500 });
    const sub = await subRes.json();

    // custom_id = vendor_id|package_type|billing_cycle
    const parts = (sub.custom_id || '').split('|');
    const [vendorId, packageType, billingCycle] = parts;
    if (vendorId !== user.id) return Response.json({ error: 'Subscription mismatch' }, { status: 403 });

    const trialEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    await base44.auth.updateMe({
      subscription_package: packageType,
      subscription_expires: trialEnd,
      payment_method: 'paypal',
      paypal_subscription_id: subscription_id,
      onboarding_completed: true,
    });

    return Response.json({ ok: true, status: sub.status, package_type: packageType, billing_cycle: billingCycle });
  } catch (error) {
    console.error('PayPal activate error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}