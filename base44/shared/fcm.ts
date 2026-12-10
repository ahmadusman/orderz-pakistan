// Shared FCM v1 sender for vendor device notifications. Extracted from
// sendOrderNotification so the payment-capture path (vendorPayment) can fire
// the SAME new-order alert the create-trigger workflow sends — one
// implementation, not two. Missing/invalid tokens are cleaned up; a missing
// service account or no registered devices is a silent no-op, never an error.

export interface FcmPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
  link?: string;
}

async function getFCMAccessToken(serviceAccount: any): Promise<string | null> {
  const jwtHeader = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const jwtPayload = btoa(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));
  const pemKey = serviceAccount.private_key
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s/g, '');
  const binaryKey = Uint8Array.from(atob(pemKey), c => c.charCodeAt(0));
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
  return tokenData.access_token || null;
}

// Sends to every registered device of the vendor. Returns { sent, results }.
export async function sendFcmToVendorDevices(base44: any, vendorId: string, payload: FcmPayload) {
  const tokens = await base44.asServiceRole.entities.VendorDeviceToken.filter({ vendor_id: vendorId });
  if (!tokens || tokens.length === 0) return { sent: 0, results: [] };

  const serviceAccountJson = Deno.env.get('FIREBASE_SERVICE_ACCOUNT_KEY');
  if (!serviceAccountJson) return { sent: 0, results: [] };
  const serviceAccount = JSON.parse(serviceAccountJson);
  const accessToken = await getFCMAccessToken(serviceAccount);
  if (!accessToken) return { sent: 0, results: [] };

  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`;

  const results = await Promise.all(tokens.map(async (tokenRecord: any) => {
    const message: any = {
      message: {
        token: tokenRecord.fcm_token,
        notification: { title: payload.title, body: payload.body },
        data: payload.data || {},
      }
    };
    if (payload.link) {
      message.message.webpush = { fcm_options: { link: payload.link } };
    }
    const res = await fetch(fcmUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(message)
    });
    const result = await res.json();
    // If token is invalid/expired, delete it
    if (result.error?.code === 404 || result.error?.status === 'UNREGISTERED') {
      await base44.asServiceRole.entities.VendorDeviceToken.delete(tokenRecord.id);
    }
    return result;
  }));

  return { sent: results.filter((r: any) => !r.error).length, results };
}