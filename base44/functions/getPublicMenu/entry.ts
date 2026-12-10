import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { resolveOverlay } from '../../shared/seasonalOverlay.ts';
import { buildVendorManifest } from '../../shared/vendorManifest.ts';
import { computePopularItemIds } from '../../shared/drillinHomeBlocks.ts';
import { marketForCurrency, filterVendorPaymentMethodsForCustomer } from '../../shared/paymentGateways.ts';
import { loadTipSettings } from '../../shared/tipSettings.ts';

// In-memory cache — survives across requests within the same isolate.
// Key: vendor_slug or vendor_id → { data, expiresAt }
// Short TTL so Design Studio changes (footer style, theme, prices, etc.)
// propagate to the live menu within seconds, while still coalescing burst traffic.
const menuCache = new Map();
const CACHE_TTL = 15 * 1000; // 15 seconds

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);

    // Params may arrive via query string (GET, e.g. the manifest <link>) or
    // JSON body (POST via the SDK). Read query first, fall back to body.
    let vendor_slug = url.searchParams.get('vendor_slug');
    let vendor_id = url.searchParams.get('vendor_id') || url.searchParams.get('vendor');
    let domain = url.searchParams.get('domain');
    if (!vendor_slug && !vendor_id && !domain) {
      const body = await req.json().catch(() => ({}));
      vendor_slug = body.vendor_slug;
      vendor_id = body.vendor_id;
      domain = body.domain;
    }

    const cacheKey = vendor_slug || vendor_id || domain;
    if (!cacheKey) {
      return Response.json({ error: 'vendor_slug, vendor_id or domain required' }, { status: 400 });
    }

    // --- Per-vendor PWA manifest endpoint (GET ?manifest=1).
    // Returns a real manifest with a unique `id` per vendor so each restaurant
    // installs as a distinct app (the static global manifest at id="/" made
    // every vendor the same app). Only public profile fields are used — no
    // secrets, no menu payload. mode=root is for custom-domain vendors whose
    // menu lives at the domain root.
    if (url.searchParams.get('manifest') === '1') {
      const base44 = createClientFromRequest(req);
      let profile;
      if (vendor_slug) {
        profile = (await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_slug }))[0];
      } else if (domain) {
        // Custom-domain vendor: resolve hostname → vendor_id via DomainMapping,
        // then load the profile. Mirrors resolveVendorDomain.
        const mappings = await base44.asServiceRole.entities.DomainMapping.filter({ domain, is_active: true });
        if (mappings.length === 0) {
          return Response.json({ error: 'Domain not found or inactive' }, { status: 404 });
        }
        profile = (await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: mappings[0].vendor_id }))[0];
      } else {
        profile = (await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id }))[0];
      }
      if (!profile) {
        return Response.json({ error: 'Vendor not found' }, { status: 404 });
      }
      const mode = url.searchParams.get('mode') === 'root' ? 'root' : 'menu';
      // The manifest's start_url/id must use the PUBLIC origin (orderz.online
      // or the vendor's custom domain), not the function's internal worker URL
      // (url.origin resolves to the dispatcher host). Prefer an explicit origin
      // passed by the client; fall back to the forwarded Host header; then url.origin.
      const originParam = url.searchParams.get('origin');
      const fwdHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
      const fwdProto = req.headers.get('x-forwarded-proto') || (fwdHost && fwdHost.startsWith('localhost') ? 'http' : 'https');
      const effectiveOrigin = originParam || (fwdHost ? `${fwdProto}://${fwdHost}` : url.origin);
      // Path-exact start_url: the client passes the exact installing path+query
      // (start_path) and the path-only (menu_path, for scope).
      const startPath = url.searchParams.get('start_path');
      const menuPath = url.searchParams.get('menu_path');
      const manifest = buildVendorManifest(profile, { origin: effectiveOrigin, mode, startPath, menuPath });
      return new Response(JSON.stringify(manifest), {
        status: 200,
        headers: {
          'Content-Type': 'application/manifest+json',
          'Cache-Control': 'public, max-age=60',
        },
      });
    }

    // 1. Return cached response if still fresh
    const cached = menuCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return Response.json(cached.data, {
        headers: { 'Cache-Control': 'public, max-age=15' }
      });
    }

    // 2. Fetch fresh data using service role (public endpoint, no user auth)
    const base44 = createClientFromRequest(req);

    let profile;
    if (vendor_slug) {
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_slug });
      profile = profiles[0];
    } else {
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id });
      profile = profiles[0];
    }

    if (!profile) {
      return Response.json({ error: 'Vendor not found' }, { status: 404 });
    }

    // 2b. Strip secrets from the public projection. The customer menu needs
    // bank-transfer details (intentionally
    // public so customers can pay), but must NEVER receive secret keys, the
    // Moneris API key, the FoodHub API key, or the listing claim token.
    if (profile.vendor_payment_methods?.moneris) {
      delete profile.vendor_payment_methods.moneris.api_key;
    }
    delete profile.foodhub_api_key;
    delete profile.claim_token;

    // 2c. Hide gateways the admin has turned off for this vendor's market
    // (per-market availability, PlatformSettings.payment_gateway_availability).
    // The vendor's stored configuration is never deleted — only removed from
    // this public projection, so re-enabling restores it instantly. Checkout
    // renders options from this projection, and createOrder / vendorPayment
    // enforce the same rule server-side against crafted requests.
    const [gatewaySettings] = await base44.asServiceRole.entities.PlatformSettings.filter({ setting_key: 'main' });
    if (profile.vendor_payment_methods) {
      profile.vendor_payment_methods = filterVendorPaymentMethodsForCustomer(
        profile.vendor_payment_methods,
        gatewaySettings?.payment_gateway_availability || null,
        marketForCurrency(profile.vendor_currency)
      );
    }

    // Seasonal overlays: resolve the active overlay in the vendor's timezone and
    // layer its accent/primary/flourish/banner onto the base design_config. Out
    // of season → the base theme shows through unchanged (no vendor action).
    const overlays = await base44.asServiceRole.entities.DesignTemplate.filter(
      { published: true, template_type: 'overlay' },
      'sort_order', 50
    );
    const { design: mergedDesign, overlay: activeOverlay } = resolveOverlay(
      profile.design_config || {}, overlays, profile.vendor_timezone || 'UTC'
    );
    profile.design_config = mergedDesign;

    // 3. Fetch categories + menu items (+ availability schedules) in parallel.
    // Schedules are needed client-side to show "Available from 7:00 AM" labels;
    // the server re-evaluates at checkout as the source of truth.
    // Popular Items for the Drill-In home: aggregate menu_item_id quantities
    // across recent non-cancelled orders. Only fetched when the vendor has the
    // popular block enabled on their Drill-In home — everyone else pays no
    // extra read.
    const drillinPopularEnabled = (profile.design_config?.drillin_home_blocks || [])
      .some((b) => b?.block === 'popular' && b?.enabled === true);
    const [categories, menuItems, schedules, recentOrders, tables] = await Promise.all([
      base44.asServiceRole.entities.Category.filter(
        { vendor_id: profile.vendor_id, is_active: true },
        'sort_order'
      ),
      base44.asServiceRole.entities.MenuItem.filter(
        { vendor_id: profile.vendor_id, is_available: true },
        'sort_order'
      ),
      base44.asServiceRole.entities.AvailabilitySchedule.filter(
        { vendor_id: profile.vendor_id, is_active: true }
      ),
      drillinPopularEnabled
        ? base44.asServiceRole.entities.Order.filter(
            { vendor_id: profile.vendor_id },
            '-created_date',
            200
          )
        : Promise.resolve([]),
      base44.asServiceRole.entities.Table.filter(
        { vendor_id: profile.vendor_id, is_active: true },
        'table_number'
      )
    ]);
    const popular_item_ids = computePopularItemIds(recentOrders);

    // Public-safe table projection for dine-in QR ordering: a table QR link
    // carries ?table=<id>; the customer menu resolves the table number from
    // this list for the header badge and the order payload.
    profile.tables = tables.map(t => ({ id: t.id, table_number: t.table_number, capacity: t.capacity }));

    // Effective tip settings (plan-gated: forced off below Standard). Flattened
    // onto the public projection — the same loader the server charges with, so
    // what checkout offers is exactly what createOrder will accept.
    Object.assign(profile, await loadTipSettings(base44, profile.vendor_id, profile));

    const data = { profile, categories, menuItems, schedules, popular_item_ids, overlay: activeOverlay };

    // 4. Cache for subsequent visitors
    menuCache.set(cacheKey, { data, expiresAt: Date.now() + CACHE_TTL });

    return Response.json(data, {
      headers: { 'Cache-Control': 'public, max-age=15' }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});