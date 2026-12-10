import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { readAll } from '../../shared/entityPaging.ts';

// Admin-only: duplicate an existing restaurant into a brand-new listing.
//
// The copy keeps the identity that makes it look like the same brand (logo,
// header image, description, currency, timezone, the WHOLE design_config, the
// PWA config, fulfillment options, fees/tax and every customer-facing feature
// toggle) plus the entire menu. Everything that is PHYSICALLY the new branch's
// own — address, opening hours, contact details, payment methods and delivery
// area — is left blank on purpose so the admin fills it in.
//
// Never copied: orders, customers, loyalty, delivery zones, Banner records,
// payment secrets and AvailabilitySchedules — they are branch-specific and
// their ids would dangle. Both real vendors and admin-created unclaimed
// listings are cloned the same way, since either scopes its menu by vendor_id.

const COPIED_FIELDS = [
  'vendor_logo_url',
  'vendor_header_bg_image',
  'vendor_description',
  'vendor_currency',
  'vendor_timezone',
  'vendor_order_types',
  'vendor_delivery_config',
  'vendor_tax',
  'vendor_packaging_fee',
  'vendor_other_fees',
  'design_config',
  'pwa_config',
  // Customer-facing feature toggles travel with the brand.
  'scheduled_orders_enabled',
  'scheduled_orders_min_lead_time',
  'scheduled_orders_max_days_ahead',
  'scheduled_orders_slot_interval',
  'scheduled_orders_max_per_slot',
  'reviews_enabled',
  'customer_messaging_enabled',
  'whatsapp_ordering_enabled',
  'order_status_notifications_enabled',
  'online_table_booking_enabled',
];

function slugify(name: string): string {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function generateClaimToken(): string {
  return 'clm_' + Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 10);
}

// Copies plain data, never the identity fields, so a clone can never share a
// record (or an id) with its source.
function copyValue(value: any): any {
  if (value === undefined || value === null) return value;
  return JSON.parse(JSON.stringify(value));
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const admin = await base44.auth.me().catch(() => null);
    if (!admin) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (admin.role !== 'admin') return Response.json({ error: 'Admin access required' }, { status: 403 });

    const sourceVendorId = body.source_vendor_id;
    const newName = String(body.new_name || '').trim();
    if (!sourceVendorId) return Response.json({ error: 'source_vendor_id required' }, { status: 400 });
    if (!newName) return Response.json({ error: 'new_name required' }, { status: 400 });

    const svc = base44.asServiceRole.entities;

    // 1. Load the source profile (works for real vendors and unclaimed listings).
    const sourceProfiles = await svc.PublicVendorProfile.filter({ vendor_id: sourceVendorId }, '-created_date', 1);
    const source = Array.isArray(sourceProfiles) ? sourceProfiles[0] : sourceProfiles?.items?.[0];
    if (!source) return Response.json({ error: 'Source restaurant not found' }, { status: 404 });

    // ── GROUP ───────────────────────────────────────────────────────────────
    // A clone JOINS its source's group, so the shared My Templates library and
    // the group-wide "apply to all branches" reach it from day one.
    // PublicVendorProfile.group_id is the source of truth for the scope; a
    // standalone source (no group yet) is promoted into a group whose id is its
    // own vendor id — the app's standalone-scope convention — so both stores
    // resolve to the SAME scope. Its design, menu and data are untouched.
    const sourceGroupId = String(source.group_id || '').trim();
    const groupId = sourceGroupId || String(source.vendor_id);

    if (!sourceGroupId) {
      await svc.PublicVendorProfile.update(source.id, { group_id: groupId }).catch(() => null);
      const sourceUsers = await svc.User.filter({ id: source.vendor_id }).catch(() => []);
      if (sourceUsers[0]) {
        await svc.User.update(source.vendor_id, { group_id: groupId }).catch(() => null);
      }
    }

    // The source is (and stays) the group's DESIGN MASTER: it owns the look the
    // group-wide apply pushes to every branch. Written on every clone — including
    // the first clone of a standalone store just promoted into a group — so a
    // group always has exactly one unlocked master.
    await svc.PublicVendorProfile.update(source.id, {
      design_role: 'master',
      design_locked: false,
    }).catch(() => null);

    // ── DESIGN ──────────────────────────────────────────────────────────────
    // The new branch looks identical to the source from day one: its LIVE
    // design_config is copied as-is. When the source has no design of its own,
    // the group's current template (the shared library's live look) is used so
    // the branch is never blank.
    let designConfig: Record<string, any> =
      source.design_config && typeof source.design_config === 'object'
        ? copyValue(source.design_config)
        : {};

    const currentRows = await svc.VendorTemplate
      .filter({ group_id: groupId, is_current: true }, '-created_date', 1)
      .catch(() => []);
    const currentTemplate = (Array.isArray(currentRows) ? currentRows[0] : currentRows?.items?.[0]) || null;

    let designSource = 'source';
    if (Object.keys(designConfig).length === 0 && currentTemplate?.design_config) {
      designConfig = copyValue(currentTemplate.design_config);
      designSource = 'group_template';
    }

    // 2. New identity + unique slug.
    const newVendorId = crypto.randomUUID();
    let slug = slugify(newName) || 'restaurant';
    const slugTaken = await svc.PublicVendorProfile.filter({ vendor_slug: slug }, '-created_date', 1);
    const hasSlug = Array.isArray(slugTaken) ? slugTaken.length > 0 : !!slugTaken?.items?.length;
    if (hasSlug) slug = `${slug}-${Math.random().toString(36).substring(2, 6)}`;

    // 3. Clone lineage — a display-only "store family". The family id is the
    //    ORIGINAL store's vendor id, so a clone of a clone joins the same family
    //    rather than starting a new one. The source is tagged with its own family
    //    id the first time it is cloned, so it appears as the family's main store.
    //    Nothing is merged: each store keeps its own menu, orders and money.
    const sourceFamilyId = String(source.store_family_id || '').trim() || sourceVendorId;
    if (!String(source.store_family_id || '').trim()) {
      await svc.PublicVendorProfile.update(source.id, { store_family_id: sourceFamilyId }).catch(() => null);
    }

    // 4. The new profile: brand copied, branch-specific values blank, lifecycle reset.
    const profileData: Record<string, any> = {
      vendor_id: newVendorId,
      vendor_slug: slug,
      vendor_store_name: newName,
      cloned_from_vendor_id: sourceVendorId,
      store_family_id: sourceFamilyId,
      // Same group as the source — this is what puts the branch in the group's
      // "apply to all" scope and gives it the shared template library.
      group_id: groupId,
      // Design: a branch RECEIVES the group's look (it starts with the source's
      // live design) but can never change it — only the master store can.
      design_role: 'clone',
      design_locked: true,

      // The new branch supplies these itself — left blank on purpose.
      vendor_location: {},
      vendor_operating_hours: {},
      vendor_whatsapp: '',
      vendor_phone: '',
      vendor_email: '',
      vendor_payment_methods: {},
      vendor_delivery_radius: 5,
      vendor_delivery_zone_type: 'radius',
      vendor_delivery_zone_polygon: [],
      vendor_banners: [],

      // Lifecycle: an unclaimed admin-created preview, ready to be claimed.
      claim_status: 'unclaimed',
      is_admin_created: true,
      is_preview_mode: true,
      subscription_package: 'standard',
      orders_paused_until: null,
    };

    for (const field of COPIED_FIELDS) {
      if (source[field] !== undefined && source[field] !== null) {
        profileData[field] = copyValue(source[field]);
      }
    }

    // The resolved design wins over the raw copied field (same source, plus the
    // group-template fallback when the source had none).
    profileData.design_config = designConfig;

    const profile = await svc.PublicVendorProfile.create(profileData);

    // The store's own user record must carry the SAME group id, or row-level
    // security and the group-wide apply would not see it. An unclaimed clone has
    // no user record yet — the claim path writes the mirror when it is claimed.
    const cloneUsers = await svc.User.filter({ id: newVendorId }).catch(() => []);
    if (cloneUsers[0]) {
      await svc.User.update(newVendorId, { group_id: groupId }).catch(() => null);
    }

    // 4. Claim token in the restricted entity, exactly like BulkRestaurantCreator,
    //    so the existing Claim Link flow works for the clone.
    await svc.VendorPaymentCredentials.create({
      vendor_id: newVendorId,
      claim_token: generateClaimToken(),
    });

    // 5. Copy the menu: categories first (old → new id map), then every item
    //    with its category remapped. schedule_id is dropped (schedules are not
    //    copied) and combo_suggestions is emptied (they point at item ids).
    const { items: sourceCategories } = await readAll(svc.Category, { vendor_id: sourceVendorId }, { sort: 'sort_order', max: 500 });
    const categoryMap: Record<string, string> = {};

    for (const cat of sourceCategories) {
      if (!cat?.name) continue;
      const created = await svc.Category.create({
        vendor_id: newVendorId,
        name: cat.name,
        description: cat.description || '',
        image_url: cat.image_url || '',
        sort_order: cat.sort_order ?? 0,
        is_active: cat.is_active !== false,
      });
      categoryMap[cat.id] = created.id;
    }

    const { items: sourceItems } = await readAll(svc.MenuItem, { vendor_id: sourceVendorId }, { sort: 'sort_order', max: 5000 });
    const itemPayloads: Record<string, any>[] = [];

    for (const item of sourceItems) {
      const categoryId = categoryMap[item.category_id];
      if (!categoryId || !item?.name) continue;
      const payload: Record<string, any> = {
        vendor_id: newVendorId,
        category_id: categoryId,
        name: item.name,
        description: item.description || '',
        base_price: item.base_price ?? 0,
        image_url: item.image_url || '',
        barcode: item.barcode || '',
        is_available: item.is_available !== false,
        is_featured: item.is_featured === true,
        is_halal: item.is_halal === true,
        is_vege: item.is_vege === true,
        sort_order: item.sort_order ?? 0,
        has_discount: item.has_discount === true,
        size_variations: copyValue(item.size_variations) || [],
        customization_groups: copyValue(item.customization_groups) || [],
        preferences: copyValue(item.preferences) || [],
        addons: copyValue(item.addons) || [],
        tags: copyValue(item.tags) || [],
        preparation_time: item.preparation_time ?? 15,
        serves: item.serves || '',
        ingredients: copyValue(item.ingredients) || [],
        allergens: copyValue(item.allergens) || [],
        combo_suggestions: [],
      };
      if (item.discount_type) payload.discount_type = item.discount_type;
      if (item.discount_value !== undefined && item.discount_value !== null) {
        payload.discount_value = item.discount_value;
      }
      if (item.nutritional_info) payload.nutritional_info = copyValue(item.nutritional_info);
      itemPayloads.push(payload);
    }

    let itemsCreated = 0;
    for (let i = 0; i < itemPayloads.length; i += 100) {
      const batch = itemPayloads.slice(i, i + 100);
      await svc.MenuItem.bulkCreate(batch);
      itemsCreated += batch.length;
    }

    const summary = `Cloned ${source.vendor_store_name || 'restaurant'} → ${newName} (${Object.keys(categoryMap).length} categories, ${itemsCreated} items)`;

    return Response.json({
      success: true,
      vendor_id: newVendorId,
      profile_id: profile.id,
      slug,
      store_name: newName,
      categories: Object.keys(categoryMap).length,
      items: itemsCreated,
      group_id: groupId,
      design_source: designSource,
      current_template: currentTemplate?.name || null,
      summary,
      // The created record, so the admin can open its Edit Listing dialog at once.
      profile,
    });
  } catch (error) {
    console.error('cloneVendor error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}