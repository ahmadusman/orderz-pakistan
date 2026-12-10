// Client-side cuisine + region detection for the Design Studio AI video generator.
// Pure keyword + metadata matching — no paid API calls.

export const CUISINES = [
  'Pizza', 'Burgers', 'BBQ', 'Desi/Pakistani', 'Chinese', 'Italian', 'Afghan',
  'Indian', 'Middle Eastern', 'Thai', 'Seafood', 'Bakery', 'Cafe', 'Breakfast',
  'Fast Food', 'Mixed',
];

export const REGIONS = [
  'Pakistan', 'India', 'Middle East', 'North America', 'UK', 'Other',
];

export const VIDEO_STYLES = [
  { id: 'warm-rustic', label: 'Warm & rustic' },
  { id: 'bright-modern', label: 'Bright & modern' },
  { id: 'dark-premium', label: 'Dark & premium' },
  { id: 'fresh-light', label: 'Fresh & light' },
];

// ── Signal 1: currency → region (strongest, reliable) ──────────────────────────
const CURRENCY_REGION = {
  PKR: 'Pakistan',
  INR: 'India',
  AED: 'Middle East', SAR: 'Middle East', QAR: 'Middle East',
  KWD: 'Middle East', BHD: 'Middle East', OMR: 'Middle East',
  USD: 'North America', CAD: 'North America',
  GBP: 'UK',
};

// ── Signal 2: timezone → region ────────────────────────────────────────────────
const TIMEZONE_REGION = [
  [/^Asia\/Karachi/, 'Pakistan'],
  [/^Asia\/(Kolkata|Calcutta|Delhi|Mumbai|Bangalore|Chennai)/, 'India'],
  [/^Asia\/(Dubai|Riyadh|Doha|Kuwait|Bahrain|Muscat|Qatar)/, 'Middle East'],
  [/^America\/(New_York|Toronto|Chicago|Los_Angeles|Vancouver|Denver|Phoenix|Monterrey|Mexico_City|Halifax|Winnipeg|Edmonton|Vancouver)/, 'North America'],
  [/^Europe\/London/, 'UK'],
];

// ── Signal 3: phone country code → region ──────────────────────────────────────
const PHONE_REGION = [
  [/^\+92/, 'Pakistan'],
  [/^\+91/, 'India'],
  [/^\+(971|966|974|965|973|968)/, 'Middle East'],
  [/^\+1/, 'North America'],
  [/^\+44/, 'UK'],
];

// ── Signal 4: address country keywords → region ───────────────────────────────
const ADDRESS_REGION = [
  [/\bpakistan\b/i, 'Pakistan'],
  [/\bindia\b/i, 'India'],
  [/\b(dubai|uae|saudi|riyadh|qatar|doha|kuwait|bahrain|oman|muscat)\b/i, 'Middle East'],
  [/\b(canada|toronto|vancouver|calgary|montreal|usa|united states|america|new york|chicago|los angeles)\b/i, 'North America'],
  [/\b(uk|united kingdom|england|london|manchester|birmingham)\b/i, 'UK'],
];

// ── Signal 5: store-name / item-name keywords → region (South Asian / ME) ─────
const NAME_REGION_KEYWORDS = {
  // South Asian-leaning (vote Pakistan by default; India-specific signals break tie)
  pakistan: ['karahi', 'biryani', 'nihari', 'haleem', 'handi', 'desi', 'chai',
    'dhaba', 'tikka', 'paratha', 'naan', 'pulao', 'golgappa', 'samososa', 'samosa',
    'halwa', 'lassi', 'chapli', 'sajji', 'chargha', 'kheer', 'gulab jamun'],
  // Middle-Eastern-leaning
  'Middle East': ['shawarma', 'doner', 'falafel', 'hummus', 'mansaf', 'kabsa',
    'mandi', 'kunafa', 'manaqish', 'kunafeh', 'baklava', 'shish', 'kofta'],
};

// ── Cuisine keyword map (item + category + store name) ─────────────────────────
const CUISINE_KEYWORDS = {
  Pizza: ['pizza', 'calzone', 'margherita', 'pepperoni', 'diavola', 'quattro formaggi', 'garlic bread'],
  Burgers: ['burger', 'fries', 'cheeseburger', 'smash burger', 'hot dog', 'corn dog', 'nuggets', 'tender', 'wrap'],
  BBQ: ['bbq', 'barbecue', 'grill', 'ribs', 'brisket', 'kebab', 'kabab', 'shish', 'pulled pork', 'smoked', 'chargha', 'grilled chicken'],
  'Desi/Pakistani': ['karahi', 'biryani', 'nihari', 'haleem', 'handi', 'desi', 'pulao',
    'tikka', 'paratha', 'naan', 'chapli', 'sajji', 'chai', 'halwa', 'lassi', 'golgappa', 'samososa', 'kheer', 'gulab jamun', 'daal', 'karahi gosht'],
  Chinese: ['chinese', 'chow mein', 'manchurian', 'dim sum', 'wonton', 'spring roll', 'sweet and sour', 'schezwan', 'hot pot', 'dumpling'],
  Italian: ['pasta', 'lasagna', 'risotto', 'spaghetti', 'carbonara', 'alfredo', 'penne', 'fettuccine', 'ravioli', 'bruschetta', 'tiramisu'],
  Afghan: ['mantu', 'bolani', 'kabuli', 'afghan', 'borani', 'ashak', 'qabuli'],
  Indian: ['dosa', 'idli', 'sambar', 'vada', 'paneer', 'butter chicken', 'rogan josh', 'poha', 'uttapam', 'misal', 'vada pav', 'roti canai'],
  'Middle Eastern': ['shawarma', 'doner', 'falafel', 'hummus', 'mansaf', 'kabsa', 'mandi',
    'kunafa', 'manaqish', 'shish tawook', 'kofta', 'baba ghanoush', 'tabbouleh', 'fattoush'],
  Thai: ['pad thai', 'tom yum', 'green curry', 'basil fried rice', 'som tum', 'massaman', 'panang', 'satay'],
  Seafood: ['fish', 'prawns', 'lobster', 'crab', 'shrimp', 'salmon', 'calamari', 'mussels', 'oysters', 'grilled sea'],
  Bakery: ['cake', 'pastry', 'croissant', 'muffin', 'donut', 'doughnut', 'bun', 'bread', 'scone', 'cupcake', 'brownie', 'bakery'],
  Cafe: ['coffee', 'latte', 'espresso', 'cappuccino', 'frappe', 'americano', 'mocha', 'cold brew', 'affogato'],
  Breakfast: ['eggs', 'omelette', 'omelet', 'pancake', 'waffle', 'french toast', 'hash brown', 'full breakfast'],
  'Fast Food': ['fast food', 'combo meal', 'value meal', 'cheesy', 'loaded', 'crispy'],
};

const has = (text, kw) => text.toLowerCase().includes(kw.toLowerCase());

function regionFromSignal(rawText, list) {
  for (const [pattern, region] of list) {
    if (pattern.test(rawText)) return region;
  }
  return null;
}

// ── Public: detect cuisine + region from vendor metadata + menu ────────────────
export function detectCuisineRegion(vendor = {}, menuItems = [], config = {}) {
  const regionVotes = {};
  const addRegion = (r, w) => { if (r) regionVotes[r] = (regionVotes[r] || 0) + w; };

  const currency = vendor.vendor_currency || '';
  const phone = (vendor.vendor_phone || vendor.vendor_whatsapp || '').replace(/\s|-/g, '');
  const timezone = vendor.vendor_timezone || '';
  const address = vendor.vendor_location?.address || '';
  const storeName = vendor.vendor_store_name || '';
  const halalBadgeOn = config.show_halal_badge !== false && config.show_halal_badge !== undefined;

  // 1. Currency (weight 5)
  addRegion(CURRENCY_REGION[currency], 5);
  // 2. Timezone (weight 4)
  addRegion(regionFromSignal(timezone, TIMEZONE_REGION), 4);
  // 3. Phone code (weight 3)
  addRegion(regionFromSignal('+' + phone.replace(/^\+/, ''), PHONE_REGION), 3);
  // 4. Address country keywords (weight 3)
  addRegion(regionFromSignal(address, ADDRESS_REGION), 3);
  // 5. Store name region keywords (weight 2)
  const nameText = `${storeName} ${address}`.toLowerCase();
  Object.entries(NAME_REGION_KEYWORDS).forEach(([region, kws]) => {
    const hits = kws.filter(kw => nameText.includes(kw)).length;
    if (hits) addRegion(region, 2 * hits);
  });

  // Menu-name region hints (only used to reinforce South Asian / ME, never to
  // push toward North America). Lowest weight.
  const itemText = menuItems.map(i => `${i.name || ''} ${i.description || ''}`).join(' ').toLowerCase();
  Object.entries(NAME_REGION_KEYWORDS).forEach(([region, kws]) => {
    const hits = kws.filter(kw => itemText.includes(kw)).length;
    if (hits) addRegion(region, hits); // weight 1 per hit
  });

  // Halal badge → strong signal against North America / pork-forward treatment
  const hasHalalItems = /halal/i.test(itemText) || /halal/i.test(storeName);
  const isHalal = halalBadgeOn || hasHalalItems;
  if (isHalal && regionVotes['North America']) {
    regionVotes['North America'] = Math.max(0, regionVotes['North America'] - 4);
  }

  // Pick region
  let region = 'Other';
  let topRegionScore = 0;
  Object.entries(regionVotes).forEach(([r, s]) => { if (s > topRegionScore) { region = r; topRegionScore = s; } });
  if (topRegionScore === 0) region = 'Other';

  // ── Cuisine scoring ─────────────────────────────────────────────────────────
  const cuisineVotes = {};
  const addCuisine = (c, w) => { if (c) cuisineVotes[c] = (cuisineVotes[c] || 0) + w; };

  const categoryNames = menuItems.map(i => i.category_name || i.category_id || '').filter(Boolean).join(' ').toLowerCase();
  // Category names (weight 1.5)
  Object.entries(CUISINE_KEYWORDS).forEach(([c, kws]) => {
    const hits = kws.filter(kw => has(categoryNames, kw)).length;
    if (hits) addCuisine(c, 1.5 * hits);
  });
  // Menu item names (weight 1)
  Object.entries(CUISINE_KEYWORDS).forEach(([c, kws]) => {
    const hits = kws.filter(kw => itemText.includes(kw)).length;
    if (hits) addCuisine(c, hits);
  });
  // Store name (weight 2)
  const storeLower = storeName.toLowerCase();
  Object.entries(CUISINE_KEYWORDS).forEach(([c, kws]) => {
    const hits = kws.filter(kw => storeLower.includes(kw)).length;
    if (hits) addCuisine(c, 2 * hits);
  });

  // Region-constrained cuisine: if nothing scored and region is Pakistan/India → Desi/Pakistani
  const scoredCuisines = Object.entries(cuisineVotes).sort((a, b) => b[1] - a[1]);
  let cuisine = 'Mixed';
  let topCuisineScore = 0;
  let secondScore = 0;
  if (scoredCuisines.length) {
    cuisine = scoredCuisines[0][0];
    topCuisineScore = scoredCuisines[0][1];
    secondScore = scoredCuisines[1]?.[1] || 0;
  }

  // Region nudge when cuisine is empty/generic
  if ((cuisine === 'Mixed' || topCuisineScore === 0)) {
    if (region === 'Pakistan') cuisine = 'Desi/Pakistani';
    else if (region === 'India') cuisine = 'Indian';
    else if (region === 'Middle East') cuisine = 'Middle Eastern';
  }

  // Confidence: weak top score OR close tie
  const lowConfidence =
    topCuisineScore === 0 ||
    topCuisineScore < 2 ||
    (topCuisineScore - secondScore) < 1.5;

  // A representative dish for the prompt
  const dishFocus = pickDish(cuisine, menuItems);

  return { cuisine, region, style: 'warm-rustic', confidence: lowConfidence ? 'low' : 'high', dishFocus };
}

function pickDish(cuisine, menuItems) {
  const names = menuItems.map(i => i.name).filter(Boolean);
  if (!names.length) return null;
  const lower = names.map(n => n.toLowerCase());
  const find = (kw) => names[lower.findIndex(n => n.includes(kw))];
  switch (cuisine) {
    case 'Pizza': return find('pizza') || names[0];
    case 'Burgers': return find('burger') || names[0];
    case 'BBQ': return find('bbq') || find('grill') || find('tikka') || names[0];
    case 'Desi/Pakistani': return find('karahi') || find('biryani') || find('nihari') || names[0];
    case 'Chinese': return find('chow mein') || find('chinese') || names[0];
    case 'Italian': return find('pasta') || find('lasagna') || names[0];
    case 'Afghan': return find('mantu') || find('kabuli') || names[0];
    case 'Indian': return find('dosa') || find('paneer') || names[0];
    case 'Middle Eastern': return find('shawarma') || find('falafel') || names[0];
    case 'Thai': return find('pad thai') || find('tom yum') || names[0];
    case 'Seafood': return find('fish') || find('prawn') || names[0];
    case 'Bakery': return find('cake') || find('bread') || names[0];
    case 'Cafe': return find('coffee') || find('latte') || names[0];
    case 'Breakfast': return find('egg') || find('pancake') || names[0];
    case 'Fast Food': return names[0];
    default: return names[0];
  }
}

// ── Prompt builder: cuisine + region + style → vivid generation prompt ─────────
const CUISINE_CUES = {
  Pizza: 'A wood-fired pizza lifted from the oven with bubbling mozzarella and fresh basil, the chef slicing it and steam curling up from the crust',
  Burgers: 'A juicy burger patty sizzling on the flat-top, melted cheese dripping over the edges, a toasted bun closing on top, fries being salted beside it',
  BBQ: 'Skewers of chicken tikka and seekh kebab charring over open flames, smoke rising, the chef basting them, a close-up of glistening grilled meat',
  'Desi/Pakistani': 'A sizzling karahi of chicken karahi bubbling in rich red gravy, the chef tossing it with a ladle, steam rising, fresh naan being torn, a close-up of biryani being fluffed',
  Chinese: 'A blazing wok tossing noodles and vegetables mid-air, flames licking the pan, a chef plating chow mein, steam and glossy sauce',
  Italian: 'Fresh pasta being twirled on a fork, marinara drizzled over a plate, a wood-fired oven in the background, mozzarella melting, rustic Italian trattoria',
  Afghan: 'A tray of kabuli pulao with tender lamb and orange rice, mantu dumplings steaming, naan being pulled from a clay oven, warm aromatic spices',
  Indian: 'A dosa crisping on a griddle, paneer tikka sizzling, a ladle of rich curry being poured over rice, vibrant spices and fresh coriander',
  'Middle Eastern': 'A vertical shawarma spit carving thin slices onto bread, falafel frying golden, hummus being swirled and olive oil drizzled, warm mezze spread',
  Thai: 'A wok of pad thai tossing peanuts and prawns over flames, tom yum steaming with lemongrass and chillies, bright fresh herbs scattered',
  Seafood: 'A fresh salmon fillet searing in a pan, prawns grilling on a skewer, a squeeze of lemon, garlic butter bubbling, ocean-fresh glistening seafood',
  Bakery: 'A golden croissant being torn open with steam escaping, fresh bread dusted with flour, pastries being glazed, a baker shaping dough',
  Cafe: 'An espresso shot pouring into a cup, milk being steamed and poured into latte art, a barista tamping grounds, warm coffee-house counter',
  Breakfast: 'Eggs sunny-side up sizzling in butter, pancakes being stacked with syrup poured over, a close-up of a full breakfast plate',
  'Fast Food': 'A crispy chicken piece being lifted from the fryer, a loaded combo meal assembled, cheese melting over loaded fries, steam rising',
  Mixed: 'Signature dishes being plated in the kitchen, a chef garnishing the plate, steam rising, close-up of fresh appetizing food action',
};

const REGION_CUES = {
  Pakistan: 'Authentic Pakistani kitchen setting — copper karahi, clay tandoor oven, terracotta and warm earthy tones, traditional patterned cloth, hints of fresh coriander and green chillies. Avoid pork and alcohol entirely.',
  India: 'Vibrant Indian kitchen — brass thalis, steel tumblers, spice market colours, marigold and turmeric tones, banana leaf, traditional steel utensils. Avoid pork and beef where possible.',
  'Middle East': 'Warm Middle Eastern setting — brass lanterns, mosaic tiles, warm terracotta and saffron tones, Arabic patterned ceramics, dates and olives on display. No pork or alcohol.',
  'North America': 'Clean modern counter-diner setting — stainless steel, subway tiles, warm pendant lights, neutral palette, paper-lined trays.',
  UK: 'Cosy British café setting — dark wood, brass fittings, subtle warm lighting, bistro plates, high-street takeaway feel.',
  Other: 'Clean modern restaurant kitchen — warm pendant lighting, neutral tones, professional counter.',
};

const STYLE_CUES = {
  'warm-rustic': 'Warm golden lighting, rustic texture, soft shallow depth of field, natural sunlight, cosy hand-crafted feel',
  'bright-modern': 'Bright airy daylight, clean whites, crisp contrast, fresh and energetic, modern food-photography look',
  'dark-premium': 'Dark moody background, dramatic single light, glossy reflections, premium editorial food cinematography',
  'fresh-light': 'Soft diffused daylight, light tones, gentle highlights, fresh and clean, airy minimal styling',
};

export function buildVideoPrompt({ cuisine, region, style, dishFocus }) {
  const cue = CUISINE_CUES[cuisine] || CUISINE_CUES['Mixed'];
  const regionCue = REGION_CUES[region] || REGION_CUES['Other'];
  const styleCue = STYLE_CUES[style] || STYLE_CUES['warm-rustic'];
  const dishLine = dishFocus ? ` Feature ${dishFocus} as the hero dish.` : '';
  return `${cue}.${dishLine} ${regionCue} ${styleCue}. 6-second cinematic food header video, close-up appetizing action, slow-motion, no text, no logos, no people's faces.`;
}