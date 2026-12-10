// Archived 2026-08-15. Original path: base44/functions/autoSyncMenuToFoodHub/entry.ts
// Triggered by the "Auto-Sync Menu to FoodHub on Item Change" entity automation
// (MenuItem -> update) to push the full menu to FoodHub when a vendor edits an item.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();

    // This function is triggered by an entity automation (no user auth context)
    // We receive the changed MenuItem via the automation payload
    const { event, data } = body;

    const vendorId = data?.vendor_id;
    if (!vendorId) {
      return Response.json({ skipped: true, reason: 'No vendor_id on item' });
    }

    // Check if this vendor has auto-sync enabled and has stored their API key
    const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: vendorId });
    const profile = profiles[0];

    if (!profile) {
      return Response.json({ skipped: true, reason: 'No vendor profile found' });
    }

    if (!profile.foodhub_auto_sync) {
      return Response.json({ skipped: true, reason: 'Auto-sync disabled for this vendor' });
    }

    // FoodHub API key now lives in the restricted VendorPaymentCredentials entity
    // (legacy fallback to the public profile copy during migration).
    let apiKey = '';
    try {
      const credRec = await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: vendorId });
      apiKey = credRec[0]?.foodhub_api_key || '';
    } catch { /* entity may not exist yet during rollout */ }
    if (!apiKey) apiKey = profile.foodhub_api_key;
    if (!apiKey) {
      return Response.json({ skipped: true, reason: 'No FoodHub API key stored for this vendor' });
    }

    // Fetch all menu items and categories for this vendor
    const [allItems, categories] = await Promise.all([
      base44.asServiceRole.entities.MenuItem.filter({ vendor_id: vendorId }),
      base44.asServiceRole.entities.Category.filter({ vendor_id: vendorId }),
    ]);

    // Build category lookup
    const categoryMap = {};
    categories.forEach(c => { categoryMap[c.id] = c.name; });

    // Build restaurant object
    const restaurant = {
      name: profile.vendor_store_name || '',
      cuisine_type: '',
      price_range: 2,
      address: profile.vendor_location?.address || '',
      phone: profile.vendor_phone || '',
      whatsapp: profile.vendor_whatsapp || '',
      logo_url: profile.vendor_logo_url || '',
      cover_url: profile.vendor_header_bg_image || '',
      lat: profile.vendor_location?.lat || null,
      lng: profile.vendor_location?.lng || null,
      open_hours: profile.vendor_operating_hours || {},
      open_days: [0, 1, 2, 3, 4, 5, 6],
      is_halal: false,
    };

    // Map menu items
    const mapped_menu_items = allItems.map(item => {
      const variation_groups = [];

      if (item.size_variations && item.size_variations.length > 0) {
        variation_groups.push({
          id: 'size',
          name: 'Size',
          required: false,
          multi_select: false,
          options: item.size_variations.map(v => ({
            name: v.name,
            price_delta: v.price_adjustment || 0,
          })),
        });
      }

      if (item.customization_groups && item.customization_groups.length > 0) {
        item.customization_groups.forEach(group => {
          variation_groups.push({
            id: group.id || group.name,
            name: group.name,
            required: group.is_required || false,
            multi_select: group.selection_type === 'multiple',
            options: (group.options || []).map(opt => ({
              name: opt.name,
              price_delta: opt.price_adjustment || 0,
            })),
          });
        });
      }

      return {
        name: item.name,
        description: item.description || '',
        price: item.base_price,
        category: categoryMap[item.category_id] || 'General',
        photo_url: item.image_url || '',
        is_available: item.is_available !== false,
        variation_groups,
      };
    });

    const payload = {
      action: 'upsert_all',
      restaurant,
      menu_items: mapped_menu_items,
    };

    const response = await fetch(
      'https://api.base44.com/api/apps/684f50e40af10ba50b41eb20/functions/orderzPush',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      return Response.json({ error: result?.error || 'Push failed', details: result }, { status: response.status });
    }

    return Response.json({ success: true, vendor_id: vendorId, items_sent: mapped_menu_items.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});