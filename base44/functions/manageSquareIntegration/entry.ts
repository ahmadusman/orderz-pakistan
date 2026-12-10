/**
 * Square integration management — v1.
 * OrderFlow authoritative, Square as a reporting mirror.
 *
 * Vendor-facing actions (all require a logged-in vendor):
 *   - oauth_url        → Square OAuth authorize URL (HMAC-signed state)
 *   - oauth_exchange   → complete the OAuth flow (signed-in user MUST match the
 *                        signed state's vendor), store tokens, wake parked jobs
 *   - status           → connection state + selectable Square locations
 *   - set_location     → choose which Square location orders mirror into
 *   - disconnect       → drop tokens (configuration preserved)
 *   - import_preview   → diff the Square catalog against the vendor menu — NO writes
 *   - import_apply     → execute the previewed import (create/update by name match)
 */
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { secrets } from 'base44:runtime';
import {
  getSquareEnv, squareConfigured, signState, verifyState, squareTokenRequest,
  getAccessToken, fetchCatalogAllPages, squareApi, fromMinor, SQUARE_CALLBACK_URI,
} from '../../shared/squareClient.ts';

const SCOPES = 'MERCHANT_PROFILE_READ ITEMS_READ ORDERS_READ ORDERS_WRITE PAYMENTS_WRITE';

function norm(s) {
  return String(s || '').toLowerCase().trim();
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    // auth.me() THROWS for anonymous callers rather than returning null.
    // EVERY action requires the logged-in vendor — including oauth_exchange,
    // which additionally binds that session to the vendor in the signed state.
    let user = null;
    try { user = await base44.auth.me(); } catch (_) { user = null; }

    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    if (!user) {
      // login_required lets the Square callback page send the vendor through
      // sign-in and retry the exchange with the same (still-valid) code.
      return Response.json({ error: 'Sign in to finish connecting Square.', code: 'login_required' }, { status: 401 });
    }

    const getIntegration = async () =>
      (await base44.entities.ThirdPartyIntegration.filter({ vendor_id: user.id, integration_type: 'square_pos' }))[0] || null;

    // ── OAuth ────────────────────────────────────────────────────────────────
    if (action === 'oauth_url') {
      if (!squareConfigured()) {
        return Response.json({ error: 'Square app credentials are not configured (SQUARE_CLIENT_ID / SQUARE_CLIENT_SECRET secrets).' }, { status: 500 });
      }
      const { host, isSandbox } = getSquareEnv();
      // The origin the vendor is actually on (client-supplied — PWA start_url
      // pattern). Square only ever sees the ONE registered canonical callback;
      // this origin is signed into the state so the sessionless exchange can
      // return the vendor to their own dashboard afterwards. Never derive it
      // from req.url — that is the internal worker host, which Square rejects.
      let returnOrigin = null;
      try {
        const u = new URL(String(body?.origin || ''));
        returnOrigin = /^https?:$/.test(u.protocol) ? u.origin : null;
      } catch (_) {
        returnOrigin = null;
      }
      if (!returnOrigin) {
        return Response.json({ error: 'Could not determine your store domain — reload the page and try again.' }, { status: 400 });
      }
      const state = await signState(user.id, returnOrigin);
      // session=false forces an explicit sign-in, which Square recommends in
      // production — but Square's docs state it is NOT supported in the Sandbox,
      // so it is omitted there.
      const sessionParam = isSandbox ? '' : '&session=false';
      const url = `${host}/oauth2/authorize?client_id=${encodeURIComponent(secrets.get('SQUARE_CLIENT_ID'))}`
        + `&scope=${encodeURIComponent(SCOPES)}${sessionParam}`
        + `&state=${encodeURIComponent(state)}&redirect_uri=${encodeURIComponent(SQUARE_CALLBACK_URI)}`;
      return Response.json({ success: true, url, environment: isSandbox ? 'sandbox' : 'production' });
    }

    if (action === 'oauth_exchange') {
      // Two independent checks, both required:
      //   1. the HMAC-signed state (vendor id + 15-minute window + origin)
      //      proves OrderFlow issued this link;
      //   2. the LOGGED-IN user must be the vendor the state was issued to.
      // Without (2), anyone holding a vendor's connect link could approve it
      // with THEIR OWN Square account and receive that restaurant's card
      // payments. The account check runs BEFORE the Square code is exchanged,
      // so a refused attempt never touches Square or the vendor's record.
      const parsed = await verifyState(body?.state);
      if (!parsed) {
        return Response.json({ error: 'This connection link is invalid or expired. Start the Square connection again.' }, { status: 400 });
      }
      if (parsed.vendorId !== user.id) {
        console.warn(`[square oauth_exchange] refused: signed-in user ${user.id} != state vendor ${parsed.vendorId}`);
        return Response.json({
          error: 'This Square connection was started from a different OrderFlow account. Sign in as that restaurant and start the connection again.',
          code: 'account_mismatch',
        }, { status: 403 });
      }
      if (!body?.code) return Response.json({ error: 'Missing authorization code from Square.' }, { status: 400 });
      const tok = await squareTokenRequest({
        grant_type: 'authorization_code',
        code: body.code,
        redirect_uri: SQUARE_CALLBACK_URI,
      });
      const { isSandbox } = getSquareEnv();
      const svc = base44.asServiceRole;
      const existing = (await svc.entities.ThirdPartyIntegration.filter({
        vendor_id: parsed.vendorId, integration_type: 'square_pos',
      }))[0] || null;
      const credentials = {
        access_token: tok.access_token,
        refresh_token: tok.refresh_token || null,
        token_expires_at: tok.expires_at || null,
        merchant_id: tok.merchant_id || '',
        location_id: existing?.credentials?.location_id || '',
        sandbox_mode: isSandbox,
      };
      if (existing) {
        await svc.entities.ThirdPartyIntegration.update(existing.id, {
          credentials, status: 'connected', is_enabled: true, error_message: null,
        });
      } else {
        await svc.entities.ThirdPartyIntegration.create({
          vendor_id: parsed.vendorId, integration_type: 'square_pos', credentials,
          is_enabled: true, status: 'connected',
        });
      }
      // Wake jobs that were parked while the connection was down.
      await svc.entities.SquareSyncJob.updateMany(
        { vendor_id: parsed.vendorId, status: 'disconnected' },
        { $set: { status: 'queued', next_attempt_at: new Date().toISOString() } }
      );
      return Response.json({
        success: true,
        merchant_id: tok.merchant_id || null,
        environment: isSandbox ? 'sandbox' : 'production',
        // Absolute path back to the origin the vendor started on.
        redirect: `${parsed.origin}/SquarePOSIntegration`,
      });
    }

    // ── Connection state ──────────────────────────────────────────────────────
    if (action === 'status') {
      const integration = await getIntegration();
      const creds = integration?.credentials || {};
      let locations = null;
      let authError = null;
      if (integration && creds.access_token) {
        try {
          const token = await getAccessToken(base44, integration);
          const data = await squareApi(token, '/v2/locations');
          locations = (data.locations || []).map(l => ({ id: l.id, name: l.name, status: l.status }));
        } catch (e) {
          authError = e.message;
        }
      }
      return Response.json({
        success: true,
        environment: creds.sandbox_mode ? 'sandbox' : (creds.access_token ? 'production' : null),
        integration: integration ? {
          status: integration.status,
          is_enabled: integration.is_enabled,
          location_id: creds.location_id || null,
          merchant_id: creds.merchant_id || null,
          sandbox_mode: !!creds.sandbox_mode,
          last_sync: integration.last_sync || null,
          orders_synced: integration.stats?.orders_synced || 0,
          error_message: integration.error_message || authError,
        } : null,
        locations,
      });
    }

    if (action === 'set_location') {
      const integration = await getIntegration();
      if (!integration) return Response.json({ error: 'Connect Square first.' }, { status: 404 });
      const locationId = String(body?.location_id || '');
      if (!locationId) return Response.json({ error: 'location_id required' }, { status: 400 });
      await base44.entities.ThirdPartyIntegration.update(integration.id, {
        credentials: { ...integration.credentials, location_id: locationId },
      });
      return Response.json({ success: true });
    }

    if (action === 'disconnect') {
      const integration = await getIntegration();
      if (integration) {
        await base44.entities.ThirdPartyIntegration.update(integration.id, {
          credentials: { ...integration.credentials, access_token: null, refresh_token: null, token_expires_at: null },
          status: 'not_connected',
          is_enabled: false,
        });
      }
      return Response.json({ success: true });
    }

    // ── One-time menu import (Square → OrderFlow) ────────────────────────────
    async function buildImportPlan() {
      const integration = await getIntegration();
      if (!integration || integration.status !== 'connected') {
        throw new Error('Connect Square before importing a menu.');
      }
      const locationId = integration.credentials?.location_id;
      if (!locationId) throw new Error('Select the Square location to import from.');

      const token = await getAccessToken(base44, integration);
      const objects = await fetchCatalogAllPages(token, 'ITEM,CATEGORY,MODIFIER_LIST,IMAGE');

      const categoriesById = {};
      const modifierListsById = {};
      const imagesById = {};
      const squareItems = [];
      for (const obj of objects || []) {
        if (obj.type === 'CATEGORY' && obj.category_data?.name) {
          categoriesById[obj.id] = obj.category_data.name;
        } else if (obj.type === 'MODIFIER_LIST') {
          modifierListsById[obj.id] = obj.modifier_list_data || {};
        } else if (obj.type === 'IMAGE' && obj.image_data?.url) {
          imagesById[obj.id] = obj.image_data.url;
        } else if (obj.type === 'ITEM' && !obj.item_data?.is_archived) {
          squareItems.push(obj);
        }
      }

      const mapped = [];
      const skipped = [];
      for (const obj of squareItems) {
        const d = obj.item_data || {};
        const present = obj.present_at_all_locations
          || (obj.present_at_location_ids || []).includes(locationId);
        if (!present) { skipped.push({ name: d.name || 'Unnamed item', reason: 'not available at this location' }); continue; }
        const variations = (d.variations || []).filter(v =>
          v.item_variation_data?.pricing_type === 'FIXED_PRICING'
          && v.item_variation_data?.price_money?.amount != null);
        if (!variations.length) { skipped.push({ name: d.name || 'Unnamed item', reason: 'no priced variations' }); continue; }

        const baseVar = variations.find(v => /regular/i.test(v.item_variation_data?.name || '')) || variations[0];
        const basePrice = fromMinor(baseVar.item_variation_data.price_money.amount, baseVar.item_variation_data.price_money.currency);
        const sizeVariations = variations.filter(v => v !== baseVar).map(v => ({
          name: v.item_variation_data.name || 'Option',
          price_adjustment: fromMinor(v.item_variation_data.price_money.amount, v.item_variation_data.price_money.currency) - basePrice,
        }));

        const groups = (d.modifier_list_info || []).filter(info => info.enabled !== false).map(info => {
          const ml = modifierListsById[info.modifier_list_id] || {};
          return {
            id: 'sq-' + info.modifier_list_id,
            name: ml.name || 'Options',
            is_required: (info.min_modifiers || 0) > 0,
            selection_type: ml.selection_type === 'SINGLE' ? 'single' : 'multiple',
            min_selections: info.min_modifiers || 0,
            max_selections: info.max_modifiers || 1,
            options: (ml.modifiers || []).map(m => ({
              name: m.modifier_data?.name || 'Option',
              price_adjustment: m.modifier_data?.price_money
                ? fromMinor(m.modifier_data.price_money.amount, m.modifier_data.price_money.currency)
                : 0,
            })),
          };
        });

        const categoryNames = [];
        for (const c of (d.categories || [])) if (categoriesById[c.id]) categoryNames.push(categoriesById[c.id]);
        if (d.category_id && categoriesById[d.category_id]) categoryNames.push(categoriesById[d.category_id]);
        const imageId = (d.image_ids || [])[0];

        mapped.push({
          name: d.name || 'Unnamed item',
          description: d.description || d.description_plaintext || '',
          base_price: basePrice,
          size_variations: sizeVariations,
          customization_groups: groups,
          image_url: imageId && imagesById[imageId] ? imagesById[imageId] : null,
          categories: [...new Set(categoryNames)],
        });
      }

      const existingCategories = await base44.entities.Category.filter({ vendor_id: user.id }, '-created_date', 1000);
      const existingItems = await base44.entities.MenuItem.filter({ vendor_id: user.id }, '-created_date', 1000);
      const itemByNorm = {};
      existingItems.forEach(i => { itemByNorm[norm(i.name)] = i; });
      const catByNorm = {};
      existingCategories.forEach(c => { catByNorm[norm(c.name)] = c; });

      const plan = { categories: { create: [], reuse: [] }, items: { create: [], update: [], skip: skipped } };
      const seenItem = new Set();
      const seenCat = new Set();
      for (const m of mapped) {
        const key = norm(m.name);
        const existing = itemByNorm[key];
        if (seenItem.has(key)) continue;
        seenItem.add(key);
        if (existing) plan.items.update.push({ mapped: m, existing });
        else plan.items.create.push({ mapped: m });
        for (const cn of m.categories) {
          const ck = norm(cn);
          if (seenCat.has(ck)) continue;
          seenCat.add(ck);
          if (catByNorm[ck]) plan.categories.reuse.push(cn);
          else plan.categories.create.push(cn);
        }
      }
      return plan;
    }

    if (action === 'import_preview') {
      const plan = await buildImportPlan();
      const cap = (arr, n = 300) => arr.slice(0, n).map(p => ({
        name: p.mapped ? p.mapped.name : p.name,
        base_price: p.mapped ? p.mapped.base_price : undefined,
        reason: p.reason || undefined,
      }));
      return Response.json({
        success: true,
        counts: {
          categories_create: plan.categories.create.length,
          categories_reuse: plan.categories.reuse.length,
          items_create: plan.items.create.length,
          items_update: plan.items.update.length,
          items_skip: plan.items.skip.length,
        },
        categories_create: plan.categories.create.slice(0, 50),
        items_create: cap(plan.items.create),
        items_update: cap(plan.items.update),
        items_skip: cap(plan.items.skip),
      });
    }

    if (action === 'import_apply') {
      // Never trust a client-supplied list — recompute the plan server-side,
      // then execute exactly what the preview showed.
      const plan = await buildImportPlan();
      const existingCategories = await base44.entities.Category.filter({ vendor_id: user.id }, '-created_date', 1000);
      const existingItems = await base44.entities.MenuItem.filter({ vendor_id: user.id }, '-created_date', 1000);
      const catIdByNorm = {};
      existingCategories.forEach(c => { catIdByNorm[norm(c.name)] = c.id; });
      const itemByNorm = {};
      existingItems.forEach(i => { itemByNorm[norm(i.name)] = i; });

      // Ensure categories (create ones are exactly the preview's create list).
      for (const cn of plan.categories.create) {
        if (!catIdByNorm[norm(cn)]) {
          const rows = await base44.entities.Category.bulkCreate([{ vendor_id: user.id, name: cn }]);
          rows?.forEach(r => { catIdByNorm[norm(r.name)] = r.id; });
        }
      }

      const resolveCategory = async (names) => {
        for (const cn of names || []) {
          const id = catIdByNorm[norm(cn)];
          if (id) return id;
        }
        const fallback = 'Imported items';
        if (!catIdByNorm[norm(fallback)]) {
          const rows = await base44.entities.Category.bulkCreate([{ vendor_id: user.id, name: fallback }]);
          rows?.forEach(r => { catIdByNorm[norm(r.name)] = r.id; });
        }
        return catIdByNorm[norm(fallback)];
      };

      const createPayloads = [];
      const updatePayloads = [];
      for (const p of plan.items.create) {
        const m = p.mapped;
        createPayloads.push({
          vendor_id: user.id,
          category_id: await resolveCategory(m.categories),
          name: m.name,
          base_price: m.base_price,
          size_variations: m.size_variations,
          customization_groups: m.customization_groups,
          ...(m.description ? { description: m.description } : {}),
          ...(m.image_url ? { image_url: m.image_url } : {}),
        });
      }
      for (const p of plan.items.update) {
        const m = p.mapped;
        const existing = itemByNorm[norm(m.name)];
        if (!existing) continue;
        updatePayloads.push({
          id: existing.id,
          category_id: await resolveCategory(m.categories),
          base_price: m.base_price,
          size_variations: m.size_variations,
          customization_groups: m.customization_groups,
          ...(m.description ? { description: m.description } : {}),
          // Never clobber an image the vendor already chose in OrderFlow.
          ...(m.image_url && !existing.image_url ? { image_url: m.image_url } : {}),
        });
      }

      let createdItems = 0;
      for (let i = 0; i < createPayloads.length; i += 50) {
        const rows = await base44.entities.MenuItem.bulkCreate(createPayloads.slice(i, i + 50));
        createdItems += rows?.length || 0;
      }
      for (let i = 0; i < updatePayloads.length; i += 50) {
        await base44.entities.MenuItem.bulkUpdate(updatePayloads.slice(i, i + 50));
      }

      return Response.json({
        success: true,
        created_categories: plan.categories.create.length,
        created_items: createdItems,
        updated_items: updatePayloads.length,
      });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}