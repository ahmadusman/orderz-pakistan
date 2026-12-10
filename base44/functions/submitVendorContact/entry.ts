import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { vendor_id, customer_name, customer_phone, customer_email, message } = body;

    if (!vendor_id) {
      return Response.json({ error: 'vendor_id is required' }, { status: 400 });
    }
    if (!customer_name || !customer_name.trim()) {
      return Response.json({ error: 'Name is required' }, { status: 400 });
    }
    if (!message || !message.trim()) {
      return Response.json({ error: 'Message is required' }, { status: 400 });
    }

    // Public endpoint — no auth. Use service role so anonymous visitors can submit.
    const record = await base44.asServiceRole.entities.Feedback.create({
      vendor_id,
      customer_name: customer_name.trim(),
      customer_phone: (customer_phone || '').trim(),
      customer_email: (customer_email || '').trim(),
      message: message.trim(),
      feedback_type: 'general',
      status: 'new'
    });

    return Response.json({ ok: true, id: record.id });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}