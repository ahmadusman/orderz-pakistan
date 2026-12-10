import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Extract text content from an HTML element string
function extractText(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#\d+;/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

// Parse price string like "11.00 USD" → 11.00
function parsePrice(text) {
  const match = text.match(/(\d+(?:\.\d+)?)/);
  return match ? parseFloat(match[1]) : 0;
}

// Directly parse the GloriaFood menu HTML — much more reliable than LLM parsing
// Uses matchAll to find every item directly, then assigns categories by proximity
function parseGloriaFoodMenu(html) {
  // Strip styles, scripts, head, svg, noscript
  let body = html.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  body = body.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  body = body.replace(/<head[\s\S]*?<\/head>/gi, ' ');
  body = body.replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  body = body.replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');

  // Find all category name positions (with their text and index)
  const catNameRegex = /<div[^>]*class="[^"]*menu-category-name(?![-\w])[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
  const catNameMatches = [...body.matchAll(catNameRegex)].map(m => ({
    index: m.index,
    name: extractText(m[1]),
  })).filter(c => c.name);

  // Find all item container start positions
  const itemContainerRegex = /<div[^>]*class="[^"]*menu-item-container(?![-\w])[^"]*"/gi;
  const itemContainerMatches = [...body.matchAll(itemContainerRegex)];

  if (itemContainerMatches.length === 0) return [];

  // For each item, extract data from the HTML between this container and the next
  const categoriesMap = new Map(); // preserves insertion order

  for (let i = 0; i < itemContainerMatches.length; i++) {
    const itemStart = itemContainerMatches[i].index;
    const itemEnd = i + 1 < itemContainerMatches.length ? itemContainerMatches[i + 1].index : body.length;
    const itemHtml = body.substring(itemStart, itemEnd);

    if (!itemHtml.includes('menu-item-name')) continue;

    // Extract item name: first menu-item-name without aria-hidden/ml-auto
    const itemNameMatches = [...itemHtml.matchAll(/<div[^>]*class="[^"]*menu-item-name(?![-\w])[^"]*"[^>]*>([\s\S]*?)<\/div>/gi)];
    let itemName = '';
    for (const match of itemNameMatches) {
      const text = extractText(match[1]);
      if (!text) continue;
      const isPrice = match[0].includes('aria-hidden') || match[0].includes('ml-auto');
      if (!isPrice) {
        itemName = text;
        break;
      }
    }

    if (!itemName) continue;

    // Extract canonical price from menu-item-price-sr (not menu-item-price-sr-parent)
    let itemPrice = 0;
    const priceSrMatch = itemHtml.match(/menu-item-price-sr(?![-\w])[^>]*>([\s\S]*?)<\/div>/i);
    if (priceSrMatch) {
      itemPrice = parsePrice(extractText(priceSrMatch[1]));
    } else {
      // Fallback: try aria-hidden menu-item-name as price
      for (const match of itemNameMatches) {
        const text = extractText(match[1]);
        if (text && (match[0].includes('aria-hidden') || match[0].includes('ml-auto'))) {
          itemPrice = parsePrice(text);
          break;
        }
      }
    }

    // Extract description
    let itemDescription = '';
    const descMatch = itemHtml.match(/menu-item-description(?![-\w])[^>]*>([\s\S]*?)<\/div>/i);
    if (descMatch) {
      itemDescription = extractText(descMatch[1]);
    }

    // Determine category: nearest preceding category name
    let categoryName = 'Menu Items';
    for (let j = catNameMatches.length - 1; j >= 0; j--) {
      if (catNameMatches[j].index <= itemStart) {
        categoryName = catNameMatches[j].name;
        break;
      }
    }

    if (!categoriesMap.has(categoryName)) {
      categoriesMap.set(categoryName, []);
    }
    categoriesMap.get(categoryName).push({
      name: itemName,
      description: itemDescription,
      price: itemPrice,
      is_available: true,
    });
  }

  return [...categoriesMap].map(([name, items]) => ({ name, items }));
}

// Extract restaurant profile from HTML
function parseRestaurantProfile(html) {
  const getText = (selector, attr) => {
    const patterns = [
      new RegExp(`meta\\s+(?:property|name)=["'](?:og:)?${selector}["']\\s+content=["']([^"']+)["']`, 'i'),
      new RegExp(`meta\\s+content=["']([^"']+)["']\\s+(?:property|name)=["'](?:og:)?${selector}["']`, 'i'),
    ];
    for (const p of patterns) {
      const m = html.match(p);
      if (m) return m[1];
    }
    return '';
  };

  const name = getText('title') || getText('site_name') || '';
  const description = getText('description') || '';
  const phone = getText('phone_number') || '';
  const email = getText('email') || '';
  const address = getText('address') || '';

  // Try to extract currency from price elements
  let currency = 'USD';
  const currencyMatch = html.match(/menu-item-price-sr(?![-\w])[^>]*>\s*(\d+(?:\.\d+)?)\s*([A-Z]{3})/i);
  if (currencyMatch) currency = currencyMatch[2].toUpperCase();

  // Check for order types
  const order_types = [];
  if (/pickup|pick-?up/i.test(html)) order_types.push('pickup');
  if (/delivery/i.test(html)) order_types.push('delivery');

  // Extract from JSON-LD if present
  let jsonLdName = '', jsonLdPhone = '', jsonLdAddress = '';
  const jsonLdMatch = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
  if (jsonLdMatch) {
    try {
      const jsonLd = JSON.parse(jsonLdMatch[1].trim());
      jsonLdName = jsonLd.name || '';
      jsonLdPhone = jsonLd.telephone || '';
      if (jsonLd.address) {
        jsonLdAddress = [jsonLd.address.streetAddress, jsonLd.address.addressLocality, jsonLd.address.addressRegion, jsonLd.address.postalCode, jsonLd.address.addressCountry]
          .filter(Boolean).join(', ');
      }
    } catch {}
  }

  return {
    name: jsonLdName || name,
    description,
    currency,
    phone: jsonLdPhone || phone,
    whatsapp: '',
    email,
    address: jsonLdAddress || address,
    order_types: order_types.length ? order_types : ['pickup', 'delivery'],
    operating_hours: {},
  };
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { restaurantUrl, restaurantName } = await req.json();

    if (!restaurantUrl && !restaurantName) {
      return Response.json({ error: 'restaurantUrl or restaurantName is required' }, { status: 400 });
    }

    let pageUrl = restaurantUrl;

    // Step 1: If only a name was given, find the page URL via web search
    if (!pageUrl && restaurantName) {
      const searchResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `Find the exact GloriaFood ordering/menu page URL for this restaurant: "${restaurantName}". Look for pages on gloriafood.com or the restaurant's own website that uses GloriaFood for online ordering. Return only the full URL.`,
        add_context_from_internet: true,
        response_json_schema: {
          type: 'object',
          properties: { url: { type: 'string' } },
        },
      });
      pageUrl = searchResult.url;
      if (!pageUrl) {
        return Response.json({ error: 'Could not find the GloriaFood page for this restaurant. Please paste the direct URL.' }, { status: 400 });
      }
    }

    // Ensure URL has protocol
    if (pageUrl && !pageUrl.startsWith('http')) {
      pageUrl = 'https://' + pageUrl;
    }

    // Step 2: Fetch the page HTML — try both the provided URL and /menu sub-page
    // We need the final URL after redirects to construct the /menu URL correctly
    const fetchPage = async (url) => {
      try {
        const response = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml',
            'Accept-Language': 'en-US,en;q=0.9',
          },
          redirect: 'follow',
        });
        const text = await response.text();
        return { text, finalUrl: response.url };
      } catch {
        return { text: '', finalUrl: url };
      }
    };

    const mainResult = await fetchPage(pageUrl);
    const mainHtml = mainResult.text;

    // Construct /menu URL from the FINAL URL (after redirects), not the original
    let menuUrl = '';
    try {
      const finalUrlObj = new URL(mainResult.finalUrl || pageUrl);
      menuUrl = `${finalUrlObj.origin}/menu`;
    } catch {}

    // Also look for menu links in the HTML itself (e.g., href="/menu")
    if (mainHtml) {
      const menuLinkMatch = mainHtml.match(/href=["']([^"']*\/menu[^"']*)["']/i);
      if (menuLinkMatch) {
        try {
          const resolved = new URL(menuLinkMatch[1], mainResult.finalUrl || pageUrl).href;
          // Use the link from the HTML if it differs from our constructed URL
          if (resolved !== menuUrl) menuUrl = resolved;
        } catch {}
      }
    }

    // Fetch the /menu page (if the URL doesn't already point to it)
    const menuHtml = pageUrl.endsWith('/menu') || !menuUrl ? '' : (await fetchPage(menuUrl)).text;

    // Try parsing the menu from both HTMLs
    const mainCategories = parseGloriaFoodMenu(mainHtml);
    const menuCategories = parseGloriaFoodMenu(menuHtml);

    // Pick whichever has more items
    let categories = menuCategories.length >= mainCategories.length ? menuCategories : mainCategories;
    let bestHtml = menuCategories.length >= mainCategories.length ? menuHtml : mainHtml;

    // If no items found yet, try alternative menu paths (some GloriaFood sites use different URLs)
    const totalSoFar = categories.reduce((sum, c) => sum + c.items.length, 0);
    if (totalSoFar === 0 && menuUrl) {
      const altPaths = ['/online-ordering', '/order', '/order-online', '/menu-card'];
      for (const altPath of altPaths) {
        try {
          const finalUrlObj = new URL(mainResult.finalUrl || pageUrl);
          const altUrl = `${finalUrlObj.origin}${altPath}`;
          const altHtml = (await fetchPage(altUrl)).text;
          const altCategories = parseGloriaFoodMenu(altHtml);
          const altTotal = altCategories.reduce((sum, c) => sum + c.items.length, 0);
          if (altTotal > totalSoFar) {
            categories = altCategories;
            bestHtml = altHtml;
            break;
          }
        } catch {}
      }
    }

    // Extract restaurant profile from whichever HTML has more data
    const profileHtml = mainHtml.length > menuHtml.length ? mainHtml : menuHtml;
    const restaurant = parseRestaurantProfile(profileHtml);

    const totalItems = categories.reduce((sum, c) => sum + c.items.length, 0);

    if (totalItems > 0) {
      // Direct parsing succeeded — return the data
      return Response.json({ success: true, data: { restaurant, categories } });
    }

    // Step 3: Fallback — check if the fetched HTML actually contains menu content
    const combinedHtml = mainHtml + ' ' + menuHtml + ' ' + bestHtml;
    const hasMenuContent = /menu-item-container|menu-category-name|menu-item-name/i.test(combinedHtml);

    if (!hasMenuContent) {
      // The fetched HTML doesn't contain a GloriaFood menu — likely a 404 or wrong page.
      // Use web search as a last resort to find and extract the menu.
      const searchResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `Find the complete restaurant menu for this URL: ${pageUrl}
This restaurant uses GloriaFood for online ordering. Search for the restaurant's online menu page and extract EVERY menu item from EVERY category.

For each item, extract: name, description (if available), and price (as a number).
Group items by their category name.

Return a JSON object:
{
  "restaurant": { "name": "", "description": "", "currency": "USD", "phone": "", "whatsapp": "", "email": "", "address": "", "order_types": ["pickup", "delivery"], "operating_hours": {} },
  "categories": [ { "name": "", "items": [ { "name": "", "description": "", "price": 0, "is_available": true } ] } ]
}

CRITICAL: Include EVERY single item. Do not summarize or truncate.`,
        add_context_from_internet: true,
        response_json_schema: {
          type: 'object',
          properties: {
            restaurant: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                description: { type: 'string' },
                currency: { type: 'string' },
                phone: { type: 'string' },
                whatsapp: { type: 'string' },
                email: { type: 'string' },
                address: { type: 'string' },
                order_types: { type: 'array', items: { type: 'string' } },
                operating_hours: { type: 'object' },
              },
            },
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
                        is_available: { type: 'boolean' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      const webTotalItems = (searchResult.categories || []).reduce((sum, c) => sum + (c.items?.length || 0), 0);
      if (webTotalItems > 0) {
        return Response.json({ success: true, data: searchResult });
      }

      // All methods failed — return a clear, actionable error
      return Response.json({
        error: 'Could not find a GloriaFood menu at this URL. The page may be private, behind a login, or the URL may be incorrect. Please paste the direct URL of your GloriaFood ordering page (the page customers see when they view your menu online).',
      }, { status: 400 });
    }

    // The HTML contains menu classes but the regex parser couldn't extract items.
    // Pass the cleaned HTML to the LLM for extraction.
    const cleanHtml = combinedHtml
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<head[\s\S]*?<\/head>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');

    // Extract just the menu-relevant portion to keep the prompt manageable
    const menuStart = cleanHtml.search(/menu-category|menu-item-container|menu-item-name/i);
    const menuEnd = cleanHtml.lastIndexOf('menu-item-container') !== -1
      ? cleanHtml.lastIndexOf('menu-item') + 500
      : cleanHtml.length;
    const menuPortion = menuStart !== -1 ? cleanHtml.substring(menuStart, Math.min(menuEnd, menuStart + 50000)) : cleanHtml.substring(0, 30000);

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `You are a restaurant menu extraction AI. Below is the HTML from a restaurant's online menu page. Extract EVERY menu item from EVERY category. Do NOT skip or truncate any items.

Restaurant URL: ${pageUrl}

HTML content (menu section):
${menuPortion}

Extract the complete menu as JSON. For each item, extract: name, description (if available), and price (as a number, no currency symbols). Group items by their category name.

Return a JSON object:
{
  "restaurant": { "name": "", "description": "", "currency": "USD", "phone": "", "whatsapp": "", "email": "", "address": "", "order_types": ["pickup", "delivery"], "operating_hours": {} },
  "categories": [ { "name": "", "items": [ { "name": "", "description": "", "price": 0, "is_available": true } ] } ]
}

CRITICAL: Include EVERY single item. Do not summarize or truncate. If there are 90+ items, include all 90+.`,
      response_json_schema: {
        type: 'object',
        properties: {
          restaurant: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              description: { type: 'string' },
              currency: { type: 'string' },
              phone: { type: 'string' },
              whatsapp: { type: 'string' },
              email: { type: 'string' },
              address: { type: 'string' },
              order_types: { type: 'array', items: { type: 'string' } },
              operating_hours: { type: 'object' },
            },
          },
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
                      is_available: { type: 'boolean' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    return Response.json({ success: true, data: result });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});