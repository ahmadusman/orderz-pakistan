import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { action, access_token, location_name, menu_items, categories } = body;

    // Action: list_accounts — get Google Business Profile accounts
    if (action === 'list_accounts') {
      const res = await fetch('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', {
        headers: { 'Authorization': `Bearer ${access_token}` }
      });
      if (!res.ok) {
        const err = await res.json();
        return Response.json({ error: err.error?.message || 'Failed to list accounts', code: res.status }, { status: 400 });
      }
      const data = await res.json();
      return Response.json({ accounts: data.accounts || [] });
    }

    // Action: list_locations — get locations for an account
    if (action === 'list_locations') {
      const { account_name } = body;
      const res = await fetch(`https://mybusinessbusinessinformation.googleapis.com/v1/${account_name}/locations?readMask=name,title,storefrontAddress,metadata`, {
        headers: { 'Authorization': `Bearer ${access_token}` }
      });
      if (!res.ok) {
        const err = await res.json();
        return Response.json({ error: err.error?.message || 'Failed to list locations', code: res.status }, { status: 400 });
      }
      const data = await res.json();
      return Response.json({ locations: data.locations || [] });
    }

    // Action: check_eligibility — check if location can have food menus
    if (action === 'check_eligibility') {
      const { account_name, location_id } = body;
      const res = await fetch(`https://mybusinessbusinessinformation.googleapis.com/v1/${account_name}/locations/${location_id}?readMask=metadata`, {
        headers: { 'Authorization': `Bearer ${access_token}` }
      });
      if (!res.ok) {
        const err = await res.json();
        return Response.json({ error: err.error?.message || 'Failed to check eligibility', code: res.status }, { status: 400 });
      }
      const data = await res.json();
      return Response.json({ eligible: data.metadata?.canHaveFoodMenus === true, metadata: data.metadata });
    }

    // Action: push_menu — push the menu to Google Maps
    if (action === 'push_menu') {
      const { account_name, location_id, currency_code = 'USD' } = body;

      // Build the food menus payload from our categories + menu items
      const sections = categories
        .filter(cat => cat.is_active !== false)
        .map(cat => {
          const items = (menu_items || []).filter(item => item.category_id === cat.id && item.is_available !== false);
          if (items.length === 0) return null;
          return {
            labels: [{ displayName: cat.name, languageCode: 'en' }],
            items: items.map(item => ({
              labels: [{ 
                displayName: item.name, 
                description: item.description || undefined,
                languageCode: 'en'
              }],
              attributes: {
                price: {
                  currencyCode: currency_code,
                  units: Math.floor(item.base_price || 0),
                  nanos: Math.round(((item.base_price || 0) % 1) * 1e9)
                },
                ...(item.is_halal ? { dietaryRestriction: 'HALAL' } : {}),
                ...(item.is_vege ? { dietaryRestriction: 'VEGETARIAN' } : {}),
                ...(item.nutritional_info?.calories ? {
                  nutritionFacts: {
                    calories: {
                      lowerAmount: item.nutritional_info.calories,
                      upperAmount: item.nutritional_info.calories,
                      unit: 'CALORIE'
                    }
                  }
                } : {})
              }
            }))
          };
        })
        .filter(Boolean);

      if (sections.length === 0) {
        return Response.json({ error: 'No menu items to push. Make sure you have active categories with available items.' }, { status: 400 });
      }

      const menuPayload = {
        menus: [{
          cuisines: [],
          labels: [{ displayName: 'Menu', languageCode: 'en' }],
          sections
        }]
      };

      const accountPart = account_name; // e.g. accounts/123456
      const locationPart = `${accountPart}/locations/${location_id}`;

      const res = await fetch(
        `https://mybusiness.googleapis.com/v4/${locationPart}/foodMenus`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${access_token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(menuPayload)
        }
      );

      if (!res.ok) {
        const err = await res.json();
        return Response.json({ 
          error: err.error?.message || 'Failed to push menu to Google Maps',
          code: res.status,
          details: err
        }, { status: 400 });
      }

      const data = await res.json();
      return Response.json({ 
        success: true, 
        message: `Successfully pushed ${sections.reduce((a, s) => a + s.items.length, 0)} items across ${sections.length} categories to Google Maps!`,
        data 
      });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});