import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';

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
  const keyData = pemKey.replace('-----BEGIN PRIVATE KEY-----', '').replace('-----END PRIVATE KEY-----', '').replace(/\s/g, '');
  const binaryKey = Uint8Array.from(atob(keyData), c => c.charCodeAt(0));
  const cryptoKey = await crypto.subtle.importKey('pkcs8', binaryKey, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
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

async function sendVendorNotification(base44, vendorId, order) {
  const tokens = await base44.asServiceRole.entities.VendorDeviceToken.filter({ vendor_id: vendorId });
  if (!tokens || tokens.length === 0) return;

  const serviceAccountJson = Deno.env.get('FIREBASE_SERVICE_ACCOUNT_KEY');
  if (!serviceAccountJson) return;
  const serviceAccount = JSON.parse(serviceAccountJson);
  const accessToken = await getFCMAccessToken(serviceAccount);
  if (!accessToken) return;

  const projectId = serviceAccount.project_id;
  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;
  const orderNumber = order.order_number || 'N/A';
  const customerName = order.customer_name || 'Customer';

  const scheduledTime = order.scheduled_for ? new Date(order.scheduled_for).toLocaleString('en-US', {
    weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true
  }) : 'soon';

  await Promise.all(tokens.map(async (tokenRecord) => {
    const message = {
      message: {
        token: tokenRecord.fcm_token,
        notification: {
          title: '⏰ Scheduled Order Due!',
          body: `Order #${orderNumber} from ${customerName} — scheduled for ${scheduledTime}. Start preparing!`
        },
        data: {
          order_id: order.id || '',
          order_number: orderNumber,
          vendor_id: vendorId,
          type: 'scheduled_due'
        },
        webpush: { fcm_options: { link: '/KitchenDisplay' } }
      }
    };
    const res = await fetch(fcmUrl, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(message)
    });
    const result = await res.json();
    if (result.error?.code === 404 || result.error?.status === 'UNREGISTERED') {
      await base44.asServiceRole.entities.VendorDeviceToken.delete(tokenRecord.id);
    }
    return result;
  }));
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const now = Date.now();

    // Find all scheduled orders
    const scheduledOrders = await base44.asServiceRole.entities.Order.filter({
      status: 'scheduled',
      is_scheduled: true,
      scheduled_for: { $exists: true }
    }, '-created_date', 200);

    if (!scheduledOrders || scheduledOrders.length === 0) {
      return Response.json({ success: true, activated: 0, message: 'No scheduled orders found' });
    }

    // Group by vendor to fetch prep lead times
    const vendorIds = [...new Set(scheduledOrders.map(o => o.vendor_id))];
    const vendorProfiles = await Promise.all(
      vendorIds.map(vid =>
        base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: vid }).then(profiles => profiles[0] || {})
      )
    );
    const profileMap = {};
    vendorIds.forEach((vid, i) => { profileMap[vid] = vendorProfiles[i]; });

    const dueOrders = [];
    for (const order of scheduledOrders) {
      if (!order.scheduled_for) continue;
      const profile = profileMap[order.vendor_id] || {};
      const prepLeadTimeMin = profile.scheduled_orders_min_lead_time ?? 30;
      const prepLeadTimeMs = prepLeadTimeMin * 60 * 1000;
      const scheduledTime = new Date(order.scheduled_for).getTime();

      if (now >= scheduledTime - prepLeadTimeMs) {
        dueOrders.push(order);
      }
    }

    // Activate due orders and send notifications
    const results = await Promise.all(dueOrders.map(async (order) => {
      // Timer-driven transition (no staff actor): scheduled → pending when the
      // pickup window opens. Its own vendor notification follows, so the
      // writer's hooks stay off.
      await setOrderStatus({
        base44: base44.asServiceRole,
        order,
        toStatus: 'pending',
        actor: { name: 'scheduler', type: 'system' },
        reason: 'scheduled pickup window opened',
      });
      await sendVendorNotification(base44, order.vendor_id, order);
      return { order_id: order.id, order_number: order.order_number };
    }));

    return Response.json({
      success: true,
      checked: scheduledOrders.length,
      activated: results.length,
      orders: results
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}