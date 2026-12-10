// Photo menu extraction: uploads already happen in the dialog; this module
// holds the structured prompt, the InvokeLLM vision call (ONE multi-image
// request per import — verified to read every page and preserve order) and
// the normalization into flat editable rows.
//
// Option groups (sizes, required choices, optional extras) are extracted as
// first-class structure, never flattened into descriptions: the prompt names
// the three printed shapes explicitly and every choice carries price_type
// "absolute" (replaces the base price) or "add" (adds to it) — or null when
// the model can't tell, which blocks import until the vendor decides.

import { base44 } from '@/api/base44Client';

// Rows below this confidence are flagged in the review table.
export const LOW_CONFIDENCE = 0.7;

const NUMBER_OR_NULL = { anyOf: [{ type: 'number' }, { type: 'null' }] };
const PRICE_TYPE_OR_NULL = {
  anyOf: [{ type: 'string', enum: ['absolute', 'add'] }, { type: 'null' }],
};

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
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
                price: { ...NUMBER_OR_NULL, description: "The item's own single printed price. null when the item is priced only through a size grid or category price list." },
                confidence: { type: 'number' },
                option_groups: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      type: { type: 'string', enum: ['single', 'multi'] },
                      required: { type: 'boolean' },
                      choices: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            name: { type: 'string' },
                            price_type: { ...PRICE_TYPE_OR_NULL, description: 'absolute = this price REPLACES the item price; add = this price ADDS to it; null = cannot tell from the print.' },
                            price: NUMBER_OR_NULL,
                          },
                          required: ['name', 'price_type'],
                        },
                      },
                    },
                    required: ['name', 'type', 'required', 'choices'],
                  },
                },
              },
              required: ['name'],
            },
          },
        },
        required: ['name', 'items'],
      },
    },
  },
  required: ['categories'],
};

const EXTRACTION_PROMPT = `You are reading photographs of a printed restaurant menu — one or more pages, given in order. Extract the entire menu across all pages into JSON.

STRICT RULES:
1. Extract ONLY what is visibly printed on the page. Never invent a description, a price, or an item that is not on the page. If a description is not printed, return an empty string.
2. Preserve the menu's own category names and their printed order.
3. If a price is unclear, partially cut off or unreadable, return null for that price. A missing price the owner fills in is better than a wrong one they do not notice. Never guess or average prices.
4. Preserve the original language exactly as printed — Urdu, Arabic, French, English or anything else. NEVER translate or transliterate anything.
5. Give every item a confidence score from 0 to 1 for how clearly you could read its name and price.
6. If the photo does not show a menu (e.g. a photo of a room, a receipt, a hand), return an empty categories array.

ITEM PRICE ("price"): the item's own single printed price. Return null when the item has no single price of its own — e.g. it is priced only through a size grid or through a category price list.

OPTION GROUPS — printed menus encode structure through layout, so apply these three shapes:

A. SIZE VARIANT — the same dish at different prices, where choosing one is required. Printed as several prices on one line ("Chicken Karahi ..... Half 850 / Full 1500") or as a small grid / column headers ("Pizza    S 900    M 1400    L 1900").
  → ONE item, ONE option group, type "single", required true, named for what varies (e.g. "Size", "Portion"). Every choice has price_type "absolute": its price REPLACES the item price.

B. REQUIRED CHOICE — a selection the customer must make that does not change the price, or changes it slightly ("Served with rice or naan", "Choose your protein: chicken / beef / paneer").
  → ONE item, ONE group, type "single", required true. Choices have price_type "add" — price is the printed extra cost, or null when no price is printed (a free choice).
  SIGNAL: a line beneath a dish reading "served with X or Y", "comes with X or Y", "choice of X or Y" or "includes X or Y" is a REQUIRED single-choice group, NOT a description — the word "or" between two nouns is the signal. Use the connecting phrase as the group name where sensible (e.g. "Served with"), and set every choice to price_type "add" with price null when no prices are printed.

C. OPTIONAL EXTRA — an add-on the customer may or may not take, almost always with a plus price ("Add cheese +$2", "Extra chicken +250", "Toppings $1.50 each").
  → ONE item, ONE group, type "multi", required false. Choices have price_type "add" with the printed additional price.

THE CRITICAL DISTINCTION: a size price REPLACES the base price ("absolute"); an extra price ADDS to it ("add"). Getting this backwards produces wrong checkout totals. If you cannot determine whether a printed price replaces or adds, set that choice's price_type to null and price to the number as printed — never guess.

PATTERNS:
- A dish name followed by two or more prices on one line is almost always sizes of one dish, not separate dishes.
- A price with a plus sign, or the words "extra", "add" or "additional", is an add-on.
- A line with no price directly under a dish is usually a description, not a separate item.
- A price list at the bottom of a category ("All curries: chicken 900, beef 1100, prawn 1400") applies to every item in that category — attach it as a required single-choice group on each affected item.
- Column headers like S / M / L or Small / Medium / Large define sizes for everything beneath them.

Never put variant prices (e.g. "Half 850 / Full 1500") inside the description field — the description carries only descriptive text.

Return JSON only.`;

// ONE vision request for all pages of an import (multi-image verified).
// Throws on failure so the caller can show a clear retry message.
export async function extractMenuFromImages(fileUrls) {
  const result = await base44.integrations.Core.InvokeLLM({
    prompt: EXTRACTION_PROMPT,
    file_urls: fileUrls,
    response_json_schema: EXTRACTION_SCHEMA,
  });
  return Array.isArray(result?.categories) ? result.categories : [];
}

const asPrice = (v) =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;
const asPriceType = (v) => (v === 'absolute' || v === 'add' ? v : null);

function normalizeGroups(rawGroups) {
  return (Array.isArray(rawGroups) ? rawGroups : [])
    .map((g) => {
      const choices = (Array.isArray(g?.choices) ? g.choices : [])
        .filter((c) => c?.name && String(c.name).trim())
        .map((c) => ({
          name: String(c.name).trim(),
          price_type: asPriceType(c.price_type),
          price: asPrice(c.price),
        }));
      return {
        name: (g?.name && String(g.name).trim()) || 'Options',
        type: g?.type === 'multi' ? 'multi' : 'single',
        required: g?.required === true,
        choices,
      };
    })
    .filter((g) => g.choices.length > 0);
}

// LLM categories → flat review rows, each carrying its source image URL so
// the review table can show the original alongside for comparison.
export function normalizeRows(categories, sourceUrl) {
  const rows = [];
  (categories || []).forEach((cat, ci) => {
    const categoryName = (cat?.name || 'Menu Items').trim() || 'Menu Items';
    (cat?.items || []).forEach((it, ii) => {
      if (!it?.name || !String(it.name).trim()) return;
      const option_groups = normalizeGroups(it.option_groups);
      let price = asPrice(it.price);
      // Items priced only through a size grid: prefill the item price with the
      // smallest printed absolute price so the review price field is editable
      // and rowToMenuShape can derive adjustments from it.
      if (price === null) {
        const absolutePrices = option_groups.flatMap((g) =>
          g.choices
            .filter((c) => c.price_type === 'absolute' && c.price !== null)
            .map((c) => c.price)
        );
        if (absolutePrices.length) price = Math.min(...absolutePrices);
      }
      rows.push({
        uid: `${ci}-${ii}-${rows.length}`,
        categoryName,
        name: String(it.name).trim(),
        description: it.description ? String(it.description).trim() : '',
        price,
        confidence:
          typeof it.confidence === 'number'
            ? Math.max(0, Math.min(1, it.confidence))
            : 1,
        option_groups,
        sourceUrl,
        order: rows.length,
      });
    });
  });
  return rows;
}

// A choice the vendor must resolve in review: undetermined replace/add, or an
// "absolute" price with no number (an adjustment can't be derived from it).
// An "add" choice with no printed price is fine — it means a free add-on.
export const choiceNeedsDecision = (c) =>
  !c || !c.price_type || (c.price_type === 'absolute' && typeof c.price !== 'number');

export const rowNeedsDecision = (row) =>
  (row.option_groups || []).some((g) => (g.choices || []).some(choiceNeedsDecision));

// Blank group appended by the review step's "Add option group" control —
// the vendor fills in name and choices inline. Empty choice names are
// dropped at save time (rowToMenuShape filters them).
export const newOptionGroup = () => ({
  name: '',
  type: 'single',
  required: true,
  choices: [{ name: '', price_type: 'add', price: null }],
});

export const isRowFlagged = (row) =>
  rowNeedsDecision(row) ||
  row.price === null ||
  row.price === '' ||
  row.confidence < LOW_CONFIDENCE;