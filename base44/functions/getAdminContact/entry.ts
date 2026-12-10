// Returns the platform admin's WhatsApp contact number so the vendor-side
// onboarding flow can open a "notify admin of new signup" WhatsApp Web window.
//
// RLS on User now restricts reads to self + admin, so a vendor client can no
// longer list admin users to discover admin_whatsapp. This function runs as the
// service role (which bypasses RLS) and exposes ONLY the public WhatsApp number
// — never emails, secrets, or any other user record.
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const admins = await base44.asServiceRole.entities.User.filter(
      { role: 'admin' },
      '-created_date',
      1
    );

    if (!admins || admins.length === 0) {
      return Response.json({ whatsapp: null });
    }

    const admin = admins[0];
    return Response.json({ whatsapp: admin.admin_whatsapp || null });
  } catch (err) {
    return Response.json(
      { error: 'failed_to_load_admin_contact', detail: String(err?.message || err) },
      { status: 500 }
    );
  }
});