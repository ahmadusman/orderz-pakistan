// Trademark-safe naming for Design Studio templates (Part 6).
// One list, used by the admin template editor to warn when a name or
// description contains a known third-party food-delivery brand name.
// Keep entries lowercase; matching is case-insensitive on whitespace-normalised text.

export const TRADEMARK_BLOCKLIST = [
  'foodpanda', 'food panda', 'uber eats', 'ubereats', 'uber-eats',
  'doordash', 'door dash', 'zomato', 'deliveroo', 'talabat', 'grubhub', 'grub hub',
  'skip the dishes', 'skipthedishes', 'skip the dishes', 'foodhub', 'food hub',
  'glovo', 'swiggy', 'seamless', 'postmates', 'just eat', 'justeat', 'takeaway',
  'wolt', 'rappi', 'ifood', 'i-food', 'ele.me', 'ele me', 'meituan', 'keenu',
  'careem', 'instacart', 'yelp eat24', 'eat24',
];

// Phrases that imply a template copies a competitor's brand identity.
export const INSPIRED_BY_PHRASES = [
  'inspired by popular food delivery apps',
  'inspired by popular food delivery app',
  'inspired by a popular',
  'like foodpanda', 'like uber eats', 'like doordash',
];

function normalise(text) {
  return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function containsTrademark(text) {
  const t = normalise(text);
  const hit = TRADEMARK_BLOCKLIST.find((b) => t.includes(b));
  return hit || null;
}

export function containsInspiredByCopy(text) {
  const t = normalise(text);
  return INSPIRED_BY_PHRASES.find((p) => t.includes(p)) || null;
}

export function trademarkWarnings(template) {
  const out = [];
  const nameHit = containsTrademark(template?.name);
  if (nameHit) out.push(`Name contains the brand “${nameHit}” — use a descriptive name instead.`);
  const descHit = containsTrademark(template?.description);
  if (descHit) out.push(`Description contains the brand “${descHit}”.`);
  const inspired = containsInspiredByCopy(template?.description) || containsInspiredByCopy(template?.name);
  if (inspired) out.push(`Remove “inspired by” copy referencing other platforms.`);
  return out;
}