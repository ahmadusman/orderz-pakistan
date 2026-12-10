import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Public (no auth) lookup for the Claim Restaurant screen. Given a claim_token,
// returns ONLY the public profile fields the claim confirmation screen needs
// (store name, logo, contact, currency, plan). The token itself is never returned.
// The token now lives in the restricted VendorPaymentCredentials entity (with a
// legacy fallback to PublicVendorProfile during migration) so it cannot be enumerated
// via public reads.
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { claim_token } = body || {};
    if (!claim_token) return Response.json({ error: 'claim_token is required' }, { status: 400 });

    let vendorId: string | null = null;
    const creds = await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ claim_token });
    if (creds.length) {
      vendorId = creds[0].vendor_id;
    } else {
      // Legacy fallback: token may still be on the public profile during migration.
      const legacy = await base44.asServiceRole.entities.PublicVendorProfile.filter({ claim_token, claim_status: 'unclaimed' });
      if (legacy.length) vendorId = legacy[0].vendor_id;
    }
    if (!vendorId) return Response.json({ error: 'Invalid claim token' }, { status: 404 });

    const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
    const p = profiles[0];
    if (!p || p.claim_status !== 'unclaimed') {
      return Response.json({ error: 'This restaurant listing has already been claimed or is no longer available.' }, { status: 404 });
    }

    return Response.json({
      vendor_id: vendorId,
      vendor_store_name: p.vendor_store_name,
      vendor_logo_url: p.vendor_logo_url,
      vendor_location: p.vendor_location,
      vendor_whatsapp: p.vendor_whatsapp,
      vendor_phone: p.vendor_phone,
      vendor_currency: p.vendor_currency,
      subscription_package: p.subscription_package,
      claim_status: p.claim_status,
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}