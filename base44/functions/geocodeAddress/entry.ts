import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { address } = await req.json();
    if (!address || !address.trim()) {
      return Response.json({ error: 'Address is required' }, { status: 400 });
    }

    // Use OpenStreetMap Nominatim geocoding (free, no API key required)
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1`;
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'OrderFlow-Online/1.0 (vendor onboarding geocoding)',
        'Accept': 'application/json',
      },
    });
    const data = await response.json();

    if (Array.isArray(data) && data.length > 0) {
      return Response.json({
        success: true,
        lat: parseFloat(data[0].lat),
        lng: parseFloat(data[0].lon),
        formatted_address: data[0].display_name || address,
      });
    }

    return Response.json({
      success: false,
      error: 'Could not geocode this address. Please set the location manually on the map.',
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});