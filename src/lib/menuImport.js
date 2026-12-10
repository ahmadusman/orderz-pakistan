// Shared menu CSV/JSON import parsing logic.
// Used by CSVImportDialog (onboarding + menu management) and BulkRestaurantCreator (admin bulk),
// so every import path across the platform honours the same columns — including the
// `flavours` / `flavour_count` columns that auto-create a "Flavours" customization group.

// Quote-aware CSV parser → { headers (lowercased), rows[] }
export function parseCSV(text) {
  const lines = text.split('\n').filter(line => line.trim());
  if (lines.length < 2) return { headers: [], rows: [] };

  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    const values = [];
    let current = '';
    let inQuotes = false;

    for (const char of lines[i]) {
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current.trim());

    const row = {};
    headers.forEach((header, index) => {
      row[header] = values[index] || '';
    });
    rows.push(row);
  }

  return { headers, rows };
}

// Resolve a value from a row using a list of possible column-name aliases
export function getColumn(row, ...keys) {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== '') return row[k];
  }
  return '';
}

export function parseBool(val, def = false) {
  if (val === undefined || val === '') return def;
  return String(val).trim().toLowerCase() === 'true' || val === '1';
}

// Parse addons: "name:price|name:price|..."
export function parseAddons(val) {
  if (!val) return [];
  return String(val).split('|').filter(s => s.trim()).map(item => {
    const idx = item.lastIndexOf(':');
    if (idx === -1) return { name: item.trim(), price: 0 };
    return {
      name: item.substring(0, idx).trim(),
      price: parseFloat(item.substring(idx + 1).trim()) || 0
    };
  });
}

// Parse size_variations: "Small:+0|Medium:+3|Large:+6"
export function parseSizeVariations(val) {
  if (!val) return [];
  return String(val).split('|').filter(s => s.trim()).map(item => {
    const idx = item.lastIndexOf(':');
    if (idx === -1) return { name: item.trim(), price_adjustment: 0 };
    return {
      name: item.substring(0, idx).trim(),
      price_adjustment: parseFloat(item.substring(idx + 1).trim().replace('+', '')) || 0
    };
  });
}

// Parse preferences: "name|name:price|..."  or  "name:type:price|..."
export function parsePreferences(val) {
  if (!val) return [];
  return String(val).split('|').filter(s => s.trim()).map(p => {
    const idx = p.lastIndexOf(':');
    if (idx === -1) return { name: p.trim(), type: 'adjust', price_adjustment: 0 };
    const name = p.substring(0, idx).trim();
    const price = parseFloat(p.substring(idx + 1).trim()) || 0;
    return { name, type: price > 0 ? 'add' : 'adjust', price_adjustment: price };
  });
}

// Parse customization_groups:
// "Name~selection_type~max_selections~is_required~Opt1:+price;Opt2:+price|Name2~..."
export function parseCustomizationGroups(val) {
  if (!val) return [];
  return String(val).split('|').filter(s => s.trim()).map(group => {
    const parts = group.split('~');
    if (parts.length < 5) return null;
    const [name, selectionType, maxSelections, isRequired, optionsStr] = parts;
    const options = optionsStr.split(';').filter(s => s.trim()).map(opt => {
      const idx = opt.lastIndexOf(':');
      if (idx === -1) return { name: opt.trim(), price_adjustment: 0, is_default: false };
      return {
        name: opt.substring(0, idx).trim(),
        price_adjustment: parseFloat(opt.substring(idx + 1).trim().replace('+', '')) || 0,
        is_default: false
      };
    });
    return {
      id: Math.random().toString(36).slice(2),
      name: name.trim(),
      selection_type: (selectionType || 'single').trim(),
      min_selections: 0,
      max_selections: parseInt(maxSelections) || 1,
      is_required: String(isRequired).toLowerCase() === 'true',
      options
    };
  }).filter(Boolean);
}

// Parse flavours: "Chicken Tikka:+0|Pepperoni:+0|..."
// Falls back to comma/semicolon separation if no pipe is present.
export function parseFlavours(val) {
  if (!val) return [];
  let parts = String(val).split('|');
  if (parts.length <= 1) {
    const semiParts = String(val).split(';');
    parts = semiParts.length > 1 ? semiParts : String(val).split(',');
  }
  return parts.filter(s => s.trim()).map(item => {
    const idx = item.lastIndexOf(':');
    if (idx === -1) return { name: item.trim(), price_adjustment: 0, is_default: false };
    return {
      name: item.substring(0, idx).trim(),
      price_adjustment: parseFloat(item.substring(idx + 1).trim().replace('+', '')) || 0,
      is_default: false
    };
  });
}

// Build the final customization_groups array for a row, merging any explicit
// customization_groups column with the auto-created "Flavours" group from the
// flavours / flavour_count columns.
export function buildCustomizationGroupsFromRow(row) {
  const groups = parseCustomizationGroups(getColumn(row, 'customization_groups', 'groups'));
  const flavourOptions = parseFlavours(getColumn(
    row, 'flavours', 'flavour', 'flavor', 'flavors',
    'flavour_options', 'flavor_options', 'pizza_flavours', 'pizza_flavors'
  ));
  const flavourCount = parseInt(getColumn(
    row, 'flavour_count', 'flavor_count', 'flavours_count', 'flavors_count'
  )) || 1;

  if (flavourOptions.length > 0) {
    return [...groups, {
      id: Math.random().toString(36).slice(2),
      name: 'Flavours',
      selection_type: flavourCount > 1 ? 'multiple' : 'single',
      min_selections: 1,
      max_selections: flavourCount,
      is_required: true,
      options: flavourOptions
    }];
  }
  return groups;
}

// Sample CSV template (shared) — documents every supported column, including flavours.
export const SAMPLE_MENU_CSV = `category,name,price,description,image_url,is_available,is_featured,is_vege,is_halal,size_variations,addons,preferences,customization_groups,tags,ingredients,preparation_time,serves,flavours,flavour_count
Food Station Stake,Fajita Stake,1100.00,Fajita Stake (with Fries / Fried Rice),https://images.deliveryhero.io/image/fd-pk/Products/47830704.jpg,true,true,false,false,,,,,,,,,15,1-2 people,,
Exclusive Discounted Deals,Family Pizza Deal,1900.00,2 Small pizza; 4 hot wings & 1 ltr soft drink,https://images.deliveryhero.io/image/fd-pk/products/8427667.jpg,true,false,false,false,,,,,,,,"popular,deal",,25,2-3 people,Chicken Tikka:+0|Pepperoni:+0|Kabab Crust:+0|Supreme:+0|Bone Fire:+0,2
Pizza,Chicken Tikka Pizza,599.00,Best in town,https://images.deliveryhero.io/image/fd-pk/products/9580807.jpg,true,true,false,false,Small:+0|Medium:+551|Large:+1011,,,,,,,,20,2-3 people,,
Burger,Zinger Burger,540.00,Serve 1,https://images.deliveryhero.io/image/fd-pk/products/6094520.jpg,true,false,false,false,"Extra Cheese:150|Bacon:200",,,,,,,,,12,1 person,,
Wraps N Roll,Shawarma,140.00,Small/Large,https://images.deliveryhero.io/image/fd-pk/products/3890140.jpg,true,false,false,false,Small:+0|Large:+80,"No Onions|Extra Sauce",,,,,,10,1 person,,
Beverages,Cold drink 300 ml,120.00,Chilled regular drink,https://images.deliveryhero.io/image/fd-pk/products/9638960.jpg,true,false,false,false,,,,,,,,,5,1 person,,`;