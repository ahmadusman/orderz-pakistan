// Maps a reviewed photo-import row onto MenuItem's storage shape.
//
// MenuItem CANNOT express "replaces vs adds" directly: size_variations and
// customization options store only a price_adjustment that is ADDED to
// base_price (the server pricing engine computes unit = discountedBase +
// variation + customizations + addons + preferences). So an "absolute"
// (replaces) price is converted at import time instead: base_price holds the
// smallest printed absolute price, and each choice's adjustment is its
// printed price minus that base. Checkout then rings base + adjustment = the
// printed price exactly.

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// A required single-choice group of absolute prices is a size/portion picker
// when the menu names it that way (Size, Portion, Half/Full, S/M/L, …).
const SIZE_GROUP_HINT = /(size|portion|half|full|small|medium|large|regular|family)/i;

export function rowToMenuShape(row) {
  const base =
    typeof row.price === 'number' && Number.isFinite(row.price) ? row.price : 0;
  let size_variations = [];
  const customization_groups = [];

  (row.option_groups || []).forEach((g, gi) => {
    const choices = (g.choices || []).filter((c) => c?.name && String(c.name).trim());
    if (!choices.length) return;
    const name = String(g.name || 'Options').trim();
    const allAbsolute = choices.every(
      (c) => c.price_type === 'absolute' && typeof c.price === 'number'
    );

    // The first single-required absolute-price group named like a size list
    // becomes the item's size variations (the size picker). Absolute groups
    // that aren't size-like (e.g. "choose your protein" price lists) become
    // required customization groups with the same arithmetic.
    if (
      allAbsolute &&
      g.type === 'single' &&
      g.required &&
      size_variations.length === 0 &&
      SIZE_GROUP_HINT.test(name)
    ) {
      size_variations = choices.map((c) => ({
        name: String(c.name).trim(),
        price_adjustment: round2(c.price - base),
      }));
      return;
    }

    customization_groups.push({
      id: `og_${row.uid}_${gi}`,
      name,
      is_required: g.required === true,
      selection_type: g.type === 'multi' ? 'multiple' : 'single',
      min_selections: g.required ? 1 : 0,
      max_selections: g.type === 'multi' ? choices.length : 1,
      options: choices.map((c) => ({
        name: String(c.name).trim(),
        price_adjustment:
          c.price_type === 'absolute' && typeof c.price === 'number'
            ? round2(c.price - base)
            : typeof c.price === 'number'
              ? round2(c.price)
              : 0,
        is_default: false,
      })),
    });
  });

  return { base_price: base, size_variations, customization_groups, addons: [] };
}