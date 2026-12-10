import { describe, it, expect } from 'vitest';

import {
  computeRowPlan,
  rowAction,
  countCreates,
  countUpdates,
  buildItemPayloadFromRow,
} from '@/lib/csvImportPlan';

const categories = [
  { id: 'cat-burgers', name: 'Burgers' },
  { id: 'cat-desserts', name: 'Desserts' },
];

const existingItems = [
  { id: 'item-1', category_id: 'cat-burgers', name: 'Zinger Burger' },
  { id: 'item-2', category_id: 'cat-burgers', name: 'Fajita Stake' },
  { id: 'item-3', category_id: 'cat-desserts', name: 'Brownie' },
  { id: 'item-4', category_id: 'cat-burgers', name: 'Brownie' },
];

describe('CSV import matching', () => {
  it('a row with an id matches that item, even when the name has changed', () => {
    const plan = computeRowPlan(
      [{ id: 'item-1', category: 'Burgers', name: 'Zinger Deluxe', price: '600' }],
      existingItems,
      categories
    );
    expect(plan[0]).toEqual({ matched: true, matchId: 'item-1', matchName: 'Zinger Burger' });
  });

  it('a row with no id matches by exact name within category', () => {
    const plan = computeRowPlan(
      [{ category: 'burgers', name: 'fajita stake', price: '1100' }],
      existingItems,
      categories
    );
    expect(plan[0].matched).toBe(true);
    expect(plan[0].matchId).toBe('item-2');
  });

  it('a row with no id and a changed name is classified New, not silently merged', () => {
    const plan = computeRowPlan(
      [{ category: 'Burgers', name: 'Fajita Steak', price: '1100' }],
      existingItems,
      categories
    );
    expect(plan[0]).toEqual({ matched: false });
    // Even with update mode on, an unmatched row must create — never merge.
    expect(rowAction(plan[0], true)).toBe('create');
  });

  it('two items with the same name in different categories do not cross-match', () => {
    const plan = computeRowPlan(
      [
        { category: 'Desserts', name: 'Brownie', price: '250' },
        { category: 'Burgers', name: 'Brownie', price: '550' },
        { category: 'Sides', name: 'Brownie', price: '300' },
      ],
      existingItems,
      categories
    );
    expect(plan[0].matchId).toBe('item-3');
    expect(plan[1].matchId).toBe('item-4');
    expect(plan[2].matched).toBe(false);
  });

  it('a row matching nothing is New', () => {
    const plan = computeRowPlan(
      [{ category: 'Wraps', name: 'Shawarma', price: '140' }],
      existingItems,
      categories
    );
    expect(plan[0]).toEqual({ matched: false });
  });
});

describe('CSV import update vs append mode', () => {
  const fullRow = {
    category: 'Burgers',
    name: 'Zinger Burger',
    price: '650.50',
    description: 'Crispy fillet',
    image_url: 'https://example.com/img.jpg',
    barcode: '123',
    is_available: 'false',
    is_featured: 'true',
    is_vege: 'true',
    is_halal: 'false',
    tags: 'crispy, spicy',
    ingredients: 'chicken, flour',
    allergens: 'gluten',
    addons: 'Extra Cheese:150',
    size_variations: 'Small:+0|Large:+80',
    preferences: 'No Onions',
    flavours: 'Chicken Tikka:+0|Pepperoni:+0',
    flavour_count: '2',
    preparation_time: '12',
    serves: '1 person',
  };

  it('update mode replaces every field from the row', () => {
    const payload = buildItemPayloadFromRow(fullRow, {
      vendorId: 'v1',
      categoryId: 'cat-burgers',
      sortOrder: 3,
    });

    expect(payload).toEqual({
      vendor_id: 'v1',
      category_id: 'cat-burgers',
      name: 'Zinger Burger',
      description: 'Crispy fillet',
      base_price: 650.5,
      image_url: 'https://example.com/img.jpg',
      barcode: '123',
      is_available: false,
      is_featured: true,
      is_halal: false,
      is_vege: true,
      has_discount: false,
      discount_type: 'percentage',
      discount_value: 0,
      tags: ['crispy', 'spicy'],
      ingredients: ['chicken', 'flour'],
      allergens: ['gluten'],
      nutritional_info: undefined,
      addons: [{ name: 'Extra Cheese', price: 150 }],
      size_variations: [
        { name: 'Small', price_adjustment: 0 },
        { name: 'Large', price_adjustment: 80 },
      ],
      preferences: [{ name: 'No Onions', type: 'adjust', price_adjustment: 0 }],
      customization_groups: [
        expect.objectContaining({
          name: 'Flavours',
          selection_type: 'multiple',
          max_selections: 2,
          is_required: true,
        }),
      ],
      preparation_time: 12,
      serves: '1 person',
      sort_order: 3,
    });

    // A matched row in update mode routes to MenuItem.update with this payload
    const plan = computeRowPlan([{ id: 'item-1', ...fullRow }], existingItems, categories);
    expect(rowAction(plan[0], true)).toBe('update');
  });

  it('empty columns replace with empty values — nothing is merged from the stored item', () => {
    const payload = buildItemPayloadFromRow(
      { category: 'Burgers', name: 'Zinger Burger', price: '500' },
      { vendorId: 'v1', categoryId: 'cat-burgers' }
    );
    expect(payload.description).toBe('');
    expect(payload.image_url).toBe('');
    expect(payload.barcode).toBe('');
    expect(payload.tags).toEqual([]);
    expect(payload.addons).toEqual([]);
    expect(payload.customization_groups).toEqual([]);
    expect(payload.sort_order).toBe(0);
  });

  it('append mode never matches, always creates', () => {
    const rows = [
      { id: 'item-1', category: 'Burgers', name: 'Zinger Burger', price: '1' },
      { category: 'Burgers', name: 'Fajita Stake', price: '2' },
      { category: 'Wraps', name: 'Shawarma', price: '3' },
    ];
    const plan = computeRowPlan(rows, existingItems, categories);

    // Update off: every row creates, even the id/name matches.
    expect(plan.map(p => rowAction(p, false))).toEqual(['create', 'create', 'create']);
    expect(countCreates(plan, false)).toBe(3);
    expect(countUpdates(plan, false)).toBe(0);

    // Update on: only the matched rows become updates.
    expect(countCreates(plan, true)).toBe(1);
    expect(countUpdates(plan, true)).toBe(2);
  });

  it('the Starter 10-item cap counts only genuinely new rows', () => {
    // 9 live items, 3 rows: 2 match live items, 1 is new.
    const nineItems = Array.from({ length: 9 }, (_, i) => ({
      id: `i${i}`,
      category_id: 'cat-burgers',
      name: `Item ${i}`,
    }));
    const rows = [
      { id: 'i0', category: 'Burgers', name: 'Renamed 0', price: '1' }, // id match → update
      { category: 'Burgers', name: 'Item 1', price: '2' },              // name match → update
      { category: 'Wraps', name: 'Shawarma', price: '3' },             // new
    ];
    const plan = computeRowPlan(rows, nineItems, categories);

    // Update mode: only 1 create → 9 + 1 = 10, at the cap, allowed.
    expect(nineItems.length + countCreates(plan, true)).toBe(10);
    // Append mode: 3 creates → 9 + 3 = 12, over the cap, blocked.
    expect(nineItems.length + countCreates(plan, false)).toBe(12);
  });
});