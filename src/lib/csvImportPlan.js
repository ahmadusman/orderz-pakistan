// Pure CSV import matching/planning logic — the single source of truth for
// how imported rows are matched against a vendor's live menu. A matching bug
// either duplicates the whole menu or overwrites the wrong item, so these rules
// are extracted here (unit-tested in tests/csvImportPlan.test.js) and shared
// with CSVImportDialog, which binds them to the live menu in view.

import {
  getColumn,
  parseAddons,
  parseSizeVariations,
  parsePreferences,
  buildCustomizationGroupsFromRow,
} from '@/lib/menuImport';

// Match each CSV row against the live menu. Primary key: the item id in the
// `id` column (exported by the CSV export — rename-safe). Fallback: exact
// name within category, for hand-built CSVs. Unmatched rows become creates;
// the update switch decides whether a match updates or duplicates.
export function computeRowPlan(rows, existingItems, categories) {
  const itemById = new Map(existingItems.map(i => [i.id, i]));
  const catById = new Map(categories.map(c => [c.id, c]));
  const itemByName = new Map(
    existingItems.map(i => [
      `${(catById.get(i.category_id)?.name || '').toLowerCase()}::${(i.name || '').toLowerCase()}`,
      i
    ])
  );
  return rows.map(row => {
    const id = getColumn(row, 'id').trim();
    if (id && itemById.has(id)) {
      const match = itemById.get(id);
      return { matched: true, matchId: match.id, matchName: match.name };
    }
    const key = `${getColumn(row, 'category_name', 'category').trim().toLowerCase()}::${getColumn(row, 'name').trim().toLowerCase()}`;
    const byName = itemByName.get(key);
    if (byName) return { matched: true, matchId: byName.id, matchName: byName.name };
    return { matched: false };
  });
}

// A row becomes an update only when it matched AND update mode is on.
// Append mode (update off) never matches — every row creates.
export function rowAction(planEntry, updateExisting) {
  return planEntry?.matched && updateExisting ? 'update' : 'create';
}

export function countCreates(rowPlan, updateExisting) {
  return rowPlan.filter(p => rowAction(p, updateExisting) === 'create').length;
}

export function countUpdates(rowPlan, updateExisting) {
  return rowPlan.filter(p => rowAction(p, updateExisting) === 'update').length;
}

// Build the full item payload from a row. Update mode passes this payload to
// MenuItem.update — every field is replaced from the row, never merged with
// the stored item.
export function buildItemPayloadFromRow(row, { vendorId, categoryId, sortOrder = 0 }) {
  // Parse boolean fields
  const isAvailable = getColumn(row, 'is_available').toLowerCase() !== 'false';
  const isFeatured = getColumn(row, 'is_featured').toLowerCase() === 'true';
  const hasDiscount = getColumn(row, 'has_discount').toLowerCase() === 'true';
  const isHalal = getColumn(row, 'is_halal').toLowerCase() === 'true';
  const isVege = getColumn(row, 'is_vege').toLowerCase() === 'true';

  // Parse tags, ingredients & allergens (comma-separated)
  const tags = getColumn(row, 'tags')
    .split(',').map(t => t.trim()).filter(Boolean);
  const ingredients = getColumn(row, 'ingredients')
    .split(',').map(i => i.trim()).filter(Boolean);
  const allergens = getColumn(row, 'allergens')
    .split(',').map(a => a.trim()).filter(Boolean);

  // Parse nutrition columns into the nutritional_info object
  const caloriesVal = parseFloat(getColumn(row, 'calories')) || 0;
  const nutritionalInfo = (caloriesVal || getColumn(row, 'protein') || getColumn(row, 'carbs') || getColumn(row, 'fat'))
    ? {
        calories: caloriesVal || undefined,
        protein: getColumn(row, 'protein').trim() || undefined,
        carbs: getColumn(row, 'carbs').trim() || undefined,
        fat: getColumn(row, 'fat').trim() || undefined
      }
    : undefined;

  return {
    vendor_id: vendorId,
    category_id: categoryId,
    name: getColumn(row, 'name').trim() || 'Unnamed Item',
    description: getColumn(row, 'description').trim() || '',
    base_price: parseFloat(getColumn(row, 'base_price', 'price')) || 0,
    image_url: getColumn(row, 'image_url').trim(),
    barcode: getColumn(row, 'barcode').trim(),
    is_available: isAvailable,
    is_featured: isFeatured,
    is_halal: isHalal,
    is_vege: isVege,
    has_discount: hasDiscount,
    discount_type: getColumn(row, 'discount_type') || 'percentage',
    discount_value: parseFloat(getColumn(row, 'discount_value')) || 0,
    tags,
    ingredients,
    allergens,
    nutritional_info: nutritionalInfo,
    addons: parseAddons(getColumn(row, 'addons')),
    size_variations: parseSizeVariations(getColumn(row, 'size_variations')),
    preferences: parsePreferences(getColumn(row, 'preferences')),
    // Flavours column auto-creates a "Flavours" customization group (shared logic)
    customization_groups: buildCustomizationGroupsFromRow(row),
    preparation_time: parseInt(getColumn(row, 'preparation_time')) || 15,
    serves: getColumn(row, 'serves').trim(),
    sort_order: sortOrder
  };
}