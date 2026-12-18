import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
// The status copy lives in ONE place: base44/shared/statusMessages.ts. This
// function sends it as a push notification; the WhatsApp status-update
// prompt derives its default templates from the same copy.
import { resolveStatusMessage } from '../../shared/statusMessages.ts';

// Helper: get FCM OAuth access token from service account
async function getFCMAccessToken(serviceAccount) {
  const jwtHeader = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const jwtPayload = btoa(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));

  const pemKey = serviceAccount.private_key;
  const keyData = pemKey
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s/g, '');

  const binaryKey = Uint8Array.from(atob(keyData), c => c.charCodeAt(0));
  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8', binaryKey,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false, ['sign']
  );

  const signingInput = `${jwtHeader}.${jwtPayload}`;
  const encoder = new TextEncoder();
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cryptoKey, encoder.encode(signingInput));
  const jwtSignature = btoa(String.fromCharCode(...new Uint8Array(signature)));
  const jwt = `${signingInput}.${jwtSignature}`;

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`
  });
  const tokenData = await tokenResponse.json();
  return tokenData.access_token;
}

// Called by the "Send Customer Order Status Notification" workflow with explicit
// args (order_id + old_status). The authoritative order record is re-fetched by
// id so the notification always reflects the current stored state.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { order_id, old_status } = body;

    if (!order_id) {
      return Response.json({ skipped: true, reason: 'missing order_id' });
    }

    const order = await base44.asServiceRole.entities.Order.get(order_id);
    if (!order) {
      return Response.json({ skipped: true, reason: 'order not found' });
    }

    const newStatus = order.status;

    // Skip if status didn't change since the trigger fired
    if (!newStatus || newStatus === old_status) {
      return Response.json({ skipped: true, reason: 'status unchanged' });
    }

    // Skip if no customer FCM token
    if (!order.customer_fcm_token) {
      return Response.json({ skipped: true, reason: 'no customer_fcm_token on order' });
    }

    // Respect vendor's order status notification preference, and load the same
    // WhatsAppStatusConfig the WhatsApp channel uses so the vendor's own
    // wording (Urdu / Roman Urdu) reaches the push too.
    let vendorProfile = null;
    let waConfig = null;
    if (order.vendor_id) {
      const [profiles, configs] = await Promise.all([
        base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: order.vendor_id }),
        base44.asServiceRole.entities.WhatsAppStatusConfig.filter({ vendor_id: order.vendor_id }),
      ]);
      vendorProfile = profiles?.[0] || null;
      waConfig = configs?.[0] || null;
      if (vendorProfile && vendorProfile.order_status_notifications_enabled === false) {
        return Response.json({ skipped: true, reason: 'vendor disabled order status notifications' });
      }
    }

    const notification = resolveStatusMessage({
      order, vendor: vendorProfile, config: waConfig, status: newStatus,
    });
    if (!notification) {
      return Response.json({ skipped: true, reason: `no notification template for status: ${newStatus}` });
    }

    const serviceAccountJson = Deno.env.get('FIREBASE_SERVICE_ACCOUNT_KEY');
    if (!serviceAccountJson) {
      return Response.json({ error: 'FIREBASE_SERVICE_ACCOUNT_KEY not set' }, { status: 500 });
    }

    const serviceAccount = JSON.parse(serviceAccountJson);
    const accessToken = await getFCMAccessToken(serviceAccount);

    if (!accessToken) {
      return Response.json({ error: 'Failed to get FCM access token' }, { status: 500 });
    }

    const projectId = serviceAccount.project_id;
    const fcmUrl = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

    const message = {
      message: {
        token: order.customer_fcm_token,
        notification: {
          title: `${notification.title} — #${order.order_number}`,
          body: notification.body
        },
        data: {
          order_id: order.id || '',
          order_number: order.order_number || '',
          status: newStatus
        },
        webpush: {
          fcm_options: {
            link: `/WebMenu?vendor=${order.vendor_id}`
          }
        }
      }
    };

    const res = await fetch(fcmUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(message)
    });

    const result = await res.json();

    // Clean up invalid token
    if (result.error?.code === 404 || result.error?.status === 'UNREGISTERED') {
      await base44.asServiceRole.entities.Order.update(order.id, { customer_fcm_token: null });
    }

    return Response.json({ success: true, status: newStatus, result });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});