// Shared WhatsApp Business API sender. Reads the admin's configured WhatsApp
// credentials via the service role and sends a text message or template.
// Used by:
//   - sendWhatsAppAPI  (HTTP endpoint, admin-authenticated)
//   - requestReview    (scheduled automation, service role)
// so neither duplicates the send logic. Throws on configuration/HTTP errors;
// callers decide how to surface them.
export async function sendWhatsAppMessage(base44, to, message, templateName, templateParams) {
  const adminUsers = await base44.asServiceRole.entities.User.filter({ role: 'admin' }, '', 1);
  if (!adminUsers.length || !adminUsers[0].whatsapp_api_enabled) {
    throw new Error('WhatsApp Business API is not configured. Set up credentials in Admin Dashboard → Platform Settings.');
  }
  const admin = adminUsers[0];
  const phoneNumberId = admin.whatsapp_api_phone_id;
  const accessToken = admin.whatsapp_api_token;
  if (!phoneNumberId || !accessToken) {
    throw new Error('WhatsApp API credentials incomplete. Configure them in Admin Dashboard.');
  }

  const formattedPhone = String(to).replace(/[\s+]/g, '');
  const url = `https://graph.facebook.com/v17.0/${phoneNumberId}/messages`;

  let payload;
  if (templateName) {
    payload = {
      messaging_product: 'whatsapp',
      to: formattedPhone,
      type: 'template',
      template: {
        name: templateName,
        language: { code: 'en' },
        components: templateParams || [],
      },
    };
  } else {
    payload = {
      messaging_product: 'whatsapp',
      to: formattedPhone,
      type: 'text',
      text: { body: message },
    };
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const result = await response.json();
  if (!response.ok) {
    const err = new Error('WhatsApp API error');
    err.details = result;
    throw err;
  }
  return { message_id: result.messages?.[0]?.id, response: result };
}