import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Public endpoint — no auth. Captures GloriaFood migration demo requests from
// the /gloriafood-alternative landing page so anonymous visitors can submit.
// Stored as a SalesLead for the outreach campaign.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { gloriafood_url, email, restaurant, utm, ref } = body;

    if (!gloriafood_url || !gloriafood_url.trim()) {
      return Response.json({ error: 'GloriaFood link is required' }, { status: 400 });
    }
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return Response.json({ error: 'A valid email is required' }, { status: 400 });
    }

    const noteBits = [
      `GloriaFood link: ${gloriafood_url.trim()}`,
      restaurant ? `Restaurant: ${restaurant}` : null,
      ref ? `Ref: ${ref}` : null,
      utm && Object.keys(utm).length ? `UTM: ${JSON.stringify(utm)}` : null,
    ].filter(Boolean);

    const record = await base44.asServiceRole.entities.SalesLead.create({
      name: (restaurant && restaurant.trim()) || 'GloriaFood Migration Lead',
      email: email.trim(),
      website: gloriafood_url.trim(),
      source: 'website',
      status: 'new',
      priority: 'high',
      interested_package: 'undecided',
      notes: noteBits.join('\n'),
    });

    return Response.json({ ok: true, id: record.id });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}