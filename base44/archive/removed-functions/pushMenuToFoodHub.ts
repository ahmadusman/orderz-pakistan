// Archived 2026-08-15. Original path: base44/functions/pushMenuToFoodHub/entry.ts
// Manually invoked by the vendor to push their full menu to FoodHub.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { categories, menuItems, vendorProfile, apiKey } = await req.json();

    if (!apiKey) {
      return Response.json({ error: 'FoodHub API key is required' }, { status: 400 });
    }

    // Map categories to a lookup map: id -> name
    const categoryMap = {};
    (categories || []).forEach(c => { categoryMap[c.id] = c.name; });

    // Build restaurant object from vendor profile
    const profile = vendorProfile || {};
    const restaurant = {
      name: profile.vendor_store_name || user.vendor_store_name || user.full_name || '',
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

    // Map menu items to FoodHub format
    const mapped_menu_items = (menuItems || []).map(item => {
      // Map customization_groups/size_variations -> variation_groups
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

    return Response.json({ success: true, result, items_sent: mapped_menu_items.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});