import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';
import { sendWhatsAppMessage } from '../../shared/sendWhatsApp.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Sending WhatsApp messages costs money and uses the admin's API
    // credentials. Only authenticated admins may invoke this endpoint directly.
    // The scheduled request-review automation uses the shared helper instead
    // of this HTTP endpoint, so it is unaffected by this auth requirement.
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { to, message, template_name, template_params } = await req.json();

    if (!to || (!message && !template_name)) {
      return Response.json({
        error: 'Phone number and either message or template_name required'
      }, { status: 400 });
    }

    const result = await sendWhatsAppMessage(base44, to, message, template_name, template_params);
    return Response.json({ success: true, ...result });
  } catch (error) {
    return Response.json({ error: error.message, details: error.details }, { status: 500 });
  }
});