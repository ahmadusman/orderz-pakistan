import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    const { searchParams } = new URL(req.url);
    let domain = searchParams.get('domain');
    let subdomain = searchParams.get('subdomain');

    // Also support JSON body params (when called via base44.functions.invoke)
    if (req.method === 'POST') {
      try {
        const body = await req.json();
        domain = domain || body.domain || null;
        subdomain = subdomain || body.subdomain || null;
      } catch { /* not JSON, ignore */ }
    }

    if (!domain && !subdomain) {
      return Response.json({ error: 'Domain or subdomain parameter is required' }, { status: 400 });
    }

    let vendorId: string | null = null;
    let mapping: any = null;

    // Subdomain resolution: look up PublicVendorProfile by vendor_slug
    if (subdomain) {
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({
        vendor_slug: subdomain.toLowerCase()
      });
      if (profiles.length === 0) {
        return Response.json({ error: 'Subdomain not found' }, { status: 404 });
      }
      vendorId = profiles[0].vendor_id;
      return Response.json({
        success: true,
        domain: `${subdomain.toLowerCase()}.orderz.online`,
        vendor_id: vendorId,
        vendor_name: profiles[0].vendor_store_name || '',
        ssl_status: 'active',
        is_verified: true,
        vendor: {
          id: vendorId,
          store_name: profiles[0].vendor_store_name || '',
        },
        profile: profiles[0]
      });
    }

    // Custom domain resolution: look up DomainMapping
    const domainMappings = await base44.asServiceRole.entities.DomainMapping.filter({
      domain: domain,
      is_active: true
    });

    if (domainMappings.length === 0) {
      return Response.json({ error: 'Domain not found or inactive' }, { status: 404 });
    }

    mapping = domainMappings[0];
    vendorId = mapping.vendor_id;

    // Fetch vendor details. An admin-created listing's vendor id is a UUID,
    // which the User collection rejects — its details live on the profile, so
    // that lookup failure must not fail the domain.
    let vendor: any = null;
    try {
      const vendors = await base44.asServiceRole.entities.User.filter({ id: vendorId });
      vendor = vendors[0] || null;
    } catch {
      vendor = null;
    }

    // Fetch public vendor profile
    const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({
      vendor_id: vendorId
    });

    if (!vendor && profiles.length === 0) {
      return Response.json({ error: 'Vendor not found' }, { status: 404 });
    }

    return Response.json({
      success: true,
      domain: mapping.domain,
      vendor_id: vendorId,
      vendor_name: mapping.vendor_name,
      ssl_status: mapping.ssl_status,
      is_verified: mapping.is_verified,
      vendor: {
        id: vendorId,
        store_name: vendor?.vendor_store_name || profiles[0]?.vendor_store_name || mapping.vendor_name,
        logo_url: vendor?.vendor_logo_url || profiles[0]?.vendor_logo_url,
        currency: vendor?.vendor_currency || profiles[0]?.vendor_currency,
        subscription_package: vendor?.subscription_package || profiles[0]?.subscription_package
      },
      profile: profiles.length > 0 ? profiles[0] : null
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});