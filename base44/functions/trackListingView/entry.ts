import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { waitUntil } from 'base44:runtime';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { vendor_id, vendor_name, profile_id, source, referrer, is_owner } = body;
    if (!vendor_id) {
      return Response.json({ error: 'vendor_id is required' }, { status: 400 });
    }

    // Best-effort client IP from common forwarded headers.
    const headers = req.headers;
    const fwd = headers.get('x-forwarded-for') || '';
    const ip = (fwd.split(',')[0]?.trim()) ||
      headers.get('x-real-ip') ||
      headers.get('cf-connecting-ip') ||
      headers.get('true-client-ip') ||
      '';
    const userAgent = headers.get('user-agent') || '';

    // Geocode the IP (free ip-api, no key). Runs after we respond so the
    // customer's menu load isn't blocked.
    waitUntil((async () => {
      let geo = {};
      try {
        if (ip) {
          const url = `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,message,country,countryCode,region,regionName,city,lat,lon,query`;
          const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
          const data = await res.json();
          if (data && data.status === 'success') {
            geo = {
              city: data.city || '',
              region: data.regionName || data.region || '',
              country: data.country || '',
              country_code: data.countryCode || '',
              lat: typeof data.lat === 'number' ? data.lat : null,
              lng: typeof data.lon === 'number' ? data.lon : null
            };
          }
        }
      } catch (e) {
        // geolocation failed — still record the visit without geo
      }

      try {
        await base44.asServiceRole.entities.ListingVisit.create({
          vendor_id,
          vendor_name: vendor_name || '',
          profile_id: profile_id || '',
          source: source || 'web_menu',
          is_owner: is_owner === true,
          ip: ip || '',
          referrer: referrer || '',
          user_agent: userAgent || '',
          ...geo
        });
      } catch (e) {
        // entity write failed — silently ignore so the menu still works
      }
    })());

    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}