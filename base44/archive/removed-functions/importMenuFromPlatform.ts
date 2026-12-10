// Archived 2026-08-15. Original path: base44/functions/importMenuFromPlatform/entry.ts
// AI menu extraction from DoorDash/Uber Eats/Skip the Dishes/Foodpanda via InvokeLLM
// with web-search context. Backed the AI Platform Import dialog in MenuManagement.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { platform, restaurantUrl, restaurantName } = await req.json();

    if (!platform || (!restaurantUrl && !restaurantName)) {
      return Response.json({ error: 'platform and restaurantUrl or restaurantName are required' }, { status: 400 });
    }

    const platformLabels = {
      doordash: 'DoorDash',
      ubereats: 'Uber Eats',
      skipthedishes: 'Skip the Dishes',
      foodpanda: 'Foodpanda Pakistan',
    };

    const platformLabel = platformLabels[platform] || platform;
    const identifier = restaurantUrl || restaurantName;

    const prompt = `You are a menu extraction AI. Extract the complete menu from the following restaurant on ${platformLabel}.

Restaurant identifier: ${identifier}

Please search the internet for this restaurant's menu on ${platformLabel} and extract ALL menu items with their details.

Return a JSON with this exact structure:
{
  "restaurant_name": "string",
  "categories": [
    {
      "name": "Category Name",
      "items": [
        {
          "name": "Item Name",
          "description": "Item description",
          "price": 0.00,
          "is_available": true
        }
      ]
    }
  ]
}

Rules:
- Include ALL categories and items you find
- Use realistic prices from the menu (numbers only, no currency symbols)
- If price is not found, use 0
- Keep descriptions concise but accurate
- Do NOT include options/addons/variations in the items array, just the base item
- Return valid JSON only`;

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      add_context_from_internet: true,
      response_json_schema: {
        type: 'object',
        properties: {
          restaurant_name: { type: 'string' },
          categories: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      description: { type: 'string' },
                      price: { type: 'number' },
                      is_available: { type: 'boolean' }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });

    return Response.json({ success: true, data: result });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});