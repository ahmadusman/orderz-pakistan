import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const serviceAccountJson = Deno.env.get('FIREBASE_SERVICE_ACCOUNT_KEY');
    if (!serviceAccountJson) {
      return Response.json({ error: 'Firebase not configured' }, { status: 500 });
    }

    const serviceAccount = JSON.parse(serviceAccountJson);
    const webApiKey = Deno.env.get('FIREBASE_WEB_API_KEY');
    const vapidKey = Deno.env.get('FIREBASE_VAPID_KEY');

    const messagingSenderId = Deno.env.get('FIREBASE_MESSAGING_SENDER_ID') || '';
    const appId = Deno.env.get('FIREBASE_APP_ID') || '';

    return Response.json({
      apiKey: webApiKey,
      projectId: serviceAccount.project_id,
      messagingSenderId,
      appId,
      vapidKey
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});