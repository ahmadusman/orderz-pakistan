// Single source of truth for OrderFlow pricing plans.
// The pricing cards, the feature-grid plan badges, the FAQ pricing answer and
// the CMS package seed all read from this object so the surfaces can never
// drift apart. Editing a plan here updates every surface that references it.
//
// CURRENCY: the platform sells in Pakistani Rupees only. Every price below is
// PKR, whole rupees, and every surface formats it through formatPKR() so no
// "$", "CAD" or "C$" can ever reach the screen again.

import { normalizePackage } from '@/lib/packageTier';

export const PLATFORM_CURRENCY = 'PKR';

// "Rs 36,000" — whole rupees with a thousands separator, never decimals.
export function formatPKR(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 'Custom';
  return `Rs ${Math.round(n).toLocaleString('en-US')}`;
}

export const PLANS = [
  {
    id: 'starter',
    name: 'Orderz Light',
    key: 'starter',
    // Yearly only — there is no monthly cadence for this plan.
    priceMonthly: null,
    annualTotal: 15000,
    description: 'Front-end app, Design Studio & WhatsApp ordering',
    badge: '',
    isPopular: false,
    gradient: 'from-blue-600 to-cyan-500',
    features: [
      { text: 'Front-end app (PWA + Google Play Store)', included: true },
      { text: 'Design Studio', included: true },
      { text: 'WhatsApp ordering', included: true },
      { text: 'Digital menu with QR code', included: true },
      { text: '0% commission — you keep 100% of every order', included: true },
      { text: 'No POS, order management, loyalty or gift cards', included: false },
    ],
  },
  {
    id: 'allinone',
    name: 'All-in-One',
    key: 'all_in_one_package',
    priceMonthly: 5000,
    annualTotal: 36000,
    description: 'Everything for a single restaurant',
    badge: 'BEST VALUE',
    bestValue: true,
    isPopular: true,
    gradient: 'from-emerald-500 to-teal-600',
    features: [
      { text: 'Everything in Orderz Light', included: true },
      { text: 'POS & order management', included: true },
      { text: 'Kitchen Display System', included: true },
      { text: 'Floor & table management', included: true },
      { text: 'Loyalty program & gift cards', included: true },
      { text: 'Delivery management & rider cash', included: true },
      { text: 'Staff management & roles', included: true },
      { text: 'Inventory, invoicing & accounting', included: true },
      { text: 'Sales analytics & reports', included: true },
      { text: 'Native Android/iOS app', included: true },
    ],
  },
  {
    id: 'multibranch',
    name: 'Multi-Branch & Chains',
    key: 'multi_branch',
    isCustom: true,
    priceMonthly: null,
    annualTotal: null,
    description: 'For groups running several outlets',
    badge: '',
    isPopular: false,
    gradient: 'from-purple-600 to-indigo-600',
    features: [
      { text: 'Everything in All-in-One', included: true },
      { text: 'Multiple branches & locations', included: true },
      { text: 'Central menu & pricing control', included: true },
      { text: 'Group loyalty across branches', included: true },
      { text: 'Custom onboarding & priority support', included: true },
      { text: 'Custom pricing', included: true },
    ],
  },
  {
    // No longer sold. Kept so an existing Standard subscriber's billing screen
    // still resolves a name and a price (now the All-in-One price). Hidden from
    // every pricing surface.
    id: 'standard',
    name: 'All-in-One',
    key: 'standard_paid',
    hidden: true,
    priceMonthly: 5000,
    annualTotal: 36000,
    description: 'Legacy Standard plan',
    badge: '',
    isPopular: false,
    gradient: 'from-purple-600 to-indigo-600',
    features: [],
  },
].map(normalizePlan);

// ── The ONE normalizer ───────────────────────────────────────────────────
// PlatformSettings.packages (setting_key 'main') is the source of truth. This
// function is the only place a stored row — or one of the defaults above — is
// turned into the shape the app reads, so a CMS row and a built-in default
// always expose the exact same keys. Every surface reads through getPlans().
function toNumberOrNull(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// Declared inside normalizePlan on purpose: PLANS is normalized at module load
// (below), so a module-level const here would still be in its temporal dead zone
// when the normalizer first runs.
function planIdForKey(key) {
  const ID_BY_KEY = {
    starter: 'starter',
    standard: 'standard',
    standard_paid: 'standard',
    allinone: 'allinone',
    all_in_one: 'allinone',
    all_in_one_package: 'allinone',
    multibranch: 'multibranch',
    multi_branch: 'multibranch',
  };
  return ID_BY_KEY[key];
}

export function normalizePlan(raw = {}, index = 0) {
  const key = raw.key || raw.id || `plan_${index + 1}`;
  const id = raw.id || planIdForKey(key) || String(key).toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const priceMonthly = toNumberOrNull(raw.price_monthly ?? raw.priceMonthly ?? raw.monthlyBillingPrice);
  const annualTotal = toNumberOrNull(raw.price_yearly ?? raw.annualTotal);
  const isCustom = raw.is_custom === true || raw.isCustom === true;
  const isPopular = raw.is_highlighted === true || raw.is_popular === true || raw.isPopular === true;
  const isHidden = raw.is_hidden === true || raw.hidden === true;
  const isActive = raw.is_active !== false;
  // Yearly only: explicitly flagged, or implied by having no monthly rate.
  const yearlyOnly =
    raw.yearly_only === true || raw.yearlyOnly === true ||
    (!isCustom && priceMonthly == null && annualTotal != null);
  const orderRaw = raw.display_order ?? raw.displayOrder;
  const displayOrder = Number.isFinite(Number(orderRaw)) ? Number(orderRaw) : index;
  const features = (raw.features || []).map((f) =>
    typeof f === 'string'
      ? { text: f, included: true, module_id: '' }
      : { text: f.text || '', included: f.included !== false, module_id: f.module_id || '' }
  );
  const gradient =
    raw.gradient ||
    (isPopular
      ? 'from-emerald-500 to-teal-600'
      : id === 'multibranch' || id === 'standard'
        ? 'from-purple-600 to-indigo-600'
        : 'from-blue-600 to-cyan-500');
  const monthlyEquivalent =
    annualTotal != null ? Math.round((annualTotal / 12) * 100) / 100 : null;

  return {
    id,
    key,
    name: raw.name || key,
    description: raw.description || '',
    currency: raw.currency || PLATFORM_CURRENCY,
    // Canonical cadence-explicit prices.
    priceMonthly,
    annualTotal,
    monthlyBillingPrice: priceMonthly,
    annualBillingMonthlyEquivalent: monthlyEquivalent,
    yearlyOnly,
    isCustom,
    isPopular,
    isHighlighted: isPopular,
    isActive,
    isHidden,
    bestValue: raw.bestValue === true || raw.best_value === true,
    badge: raw.badge || '',
    gradient,
    displayOrder,
    features,
    includedModules: Array.isArray(raw.included_modules) ? raw.included_modules.filter(Boolean) : [],
    // Legacy aliases — same values as the canonical fields, so the older card
    // markup and /Pricing can never read a different number.
    price_monthly: priceMonthly,
    price_yearly: annualTotal,
    priceMonthlyAnnual: monthlyEquivalent,
    is_popular: isPopular,
    is_custom: isCustom,
    is_hidden: isHidden,
    display_order: displayOrder,
  };
}

// Serializes a plan back into the stored PlatformSettings.packages shape. The
// admin Packages & Pricing editor is the only caller.
export function toStoredPackage(plan) {
  const p = normalizePlan(plan);
  return {
    key: p.key,
    name: p.name,
    description: p.description,
    price_monthly: p.priceMonthly,
    price_yearly: p.annualTotal,
    currency: p.currency,
    yearly_only: p.yearlyOnly,
    is_custom: p.isCustom,
    features: p.features,
    included_modules: p.includedModules,
    display_order: p.displayOrder,
    badge: p.badge,
    is_highlighted: p.isPopular,
    is_active: p.isActive,
    is_hidden: p.isHidden,
  };
}

// Seed rows for an install that has never saved packages — never blank.
export function seedPackages() {
  return PLANS.map((p, i) => toStoredPackage({ ...p, displayOrder: i }));
}

export const PLANS_BY_ID = PLANS.reduce((acc, p) => {
  acc[p.id] = p;
  return acc;
}, {});

// The plans actually offered for sale, in display order.
export const PUBLIC_PLANS = PLANS.filter((p) => !p.isHidden);

// Headline price, cadence and note for one plan at a billing cycle. Covers the
// three shapes the lineup has: yearly-only (Orderz Light), monthly or yearly
// (All-in-One) and custom (Multi-Branch & Chains).
export function planPrice(plan, cycle = 'yearly') {
  if (!plan) return { main: '—', period: '', note: '' };
  if (plan.isCustom) return { main: 'Custom', period: '', note: 'Contact us for a quote' };

  const monthly = plan.monthlyBillingPrice;
  const annual = plan.annualTotal;

  if (cycle === 'monthly') {
    if (monthly != null) return { main: formatPKR(monthly), period: '/month', note: '' };
    return { main: formatPKR(annual), period: '/year', note: 'Yearly billing only' };
  }
  if (annual != null) {
    return { main: formatPKR(annual), period: '/year', note: plan.bestValue ? 'Best value' : '' };
  }
  return { main: formatPKR(monthly), period: '/month', note: '' };
}

// Maps each feature-grid tile title to the LOWEST plan whose feature list
// includes it. With Standard retired, anything that used to require Standard
// now requires All-in-One (which includes all of it), while the two features
// Orderz Light actually carries stay on Light.
export const GRID_PLAN_MAP = {
  'Square POS Integration': 'allinone',
  'Kitchen Display': 'allinone',
  'Kiosk Ordering': 'allinone',
  'TableSide Ordering': 'allinone',
  'Gift Cards': 'allinone',
  'Mobile App (PWA)': 'starter',
  'Design Studio': 'starter',
  'iOS/Android App': 'allinone',
  'Token Management': 'allinone',
  'Digital Menu & QR': 'starter',
  'Online Ordering': 'starter',
  'Branded Website & App': 'allinone',
  'WhatsApp Ordering': 'starter',
  'Zero Commission': 'starter',
  'Delivery Management': 'allinone',
  'Delivery Zone': 'allinone',
  'Integrations': 'starter',
  'Rider Cash': 'allinone',
  'Customer CRM': 'allinone',
  'Loyalty Program': 'allinone',
  'Marketing': 'allinone',
  'Coupons & Promo': 'allinone',
  'Customer Reviews': 'allinone',
  'Analytics & Reports': 'allinone',
  'Staff Management': 'allinone',
  'Inventory': 'allinone',
  'Invoicing': 'allinone',
  'Vendor Dashboard': 'allinone',
};

export const UNMATCHED_GRID_FEATURES = Object.entries(GRID_PLAN_MAP)
  .filter(([, v]) => v === null)
  .map(([k]) => k);

export const PLAN_BADGE_META = {
  starter: { label: 'ORDERZ LIGHT', dot: 'bg-gray-400', text: 'text-gray-700' },
  allinone: { label: 'ALL-IN-ONE', dot: 'bg-emerald-500', text: 'text-emerald-700' },
  multibranch: { label: 'MULTI-BRANCH', dot: 'bg-purple-500', text: 'text-purple-700' },
};

export function planForGridFeature(title) {
  const id = GRID_PLAN_MAP[title];
  return id ? PLANS_BY_ID[id] : null;
}

// THE catalog: every stored package (hidden ones included, because a legacy
// subscriber's name and price must still resolve), normalized and ordered.
// getPlans() is the same list minus what a pricing surface must never show.
let LIVE_CATALOG = PLANS;

export function getPlanCatalog(platformSettings) {
  const cms = platformSettings?.packages;
  const rows = Array.isArray(cms) && cms.length > 0 ? cms : PLANS;
  const catalog = rows
    .map(normalizePlan)
    .filter((p) => p.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);
  // Keep the module-level cache current so the synchronous helpers that have no
  // settings at hand (vendorNav plan names, price deltas, plan select options)
  // read the admin's live config instead of the built-in defaults.
  LIVE_CATALOG = catalog;
  LIVE_MODULE_PLANS = deriveModulePlans(catalog);
  return catalog;
}

// The last catalog resolved anywhere in the app (defaults until settings load).
export function getLiveCatalog() {
  return LIVE_CATALOG;
}

// THE read path for pricing surfaces: active, non-hidden packages in display
// order.
export function getPlans(platformSettings) {
  return getPlanCatalog(platformSettings).filter(
    (p) => !p.isHidden && p.name !== 'Enterprise'
  );
}

// The tier id the checkout functions speak ('starter' | 'standard' |
// 'all_in_one') for a configured package — startFreeTrial and
// createStripeCheckout accept only these.
export function planCheckoutTier(plan) {
  const raw = String(plan?.key || plan?.id || '').toLowerCase();
  // The retired Standard package keeps its own stored key; it is the Standard
  // tier, not Starter.
  if (raw === 'standard_paid') return 'standard';
  return normalizePackage(raw);
}

// ── Module access derived from the config ────────────────────────────────
// Each package's included_modules[] (admin Packages & Pricing) IS the access
// definition: a module is unlocked by the CHEAPEST package that lists it. The
// hardcoded minPlan in vendorNav.js and MODULE_MIN_PLAN in planGating.ts are
// the seeded defaults, used only for a module no package lists.
const TIER_ORDER = { starter: 0, standard: 1, all_in_one: 2 };

let LIVE_MODULE_PLANS = {};

function deriveModulePlans(catalog) {
  const map = {};
  for (const p of catalog) {
    const tier = planCheckoutTier(p);
    for (const id of p.includedModules || []) {
      const prev = map[id];
      if (!prev || (TIER_ORDER[tier] ?? 0) < (TIER_ORDER[prev] ?? 0)) map[id] = tier;
    }
  }
  return map;
}

// The module→tier map for a given settings object (and the live cache).
export function getModulePlanMap(platformSettings) {
  getPlanCatalog(platformSettings);
  return LIVE_MODULE_PLANS;
}

// The last module map resolved anywhere in the app ({} until settings load, so
// every gate falls back to its hardcoded default).
export function getLiveModulePlanMap() {
  return LIVE_MODULE_PLANS;
}

// Generates the FAQ "What pricing plans does OrderFlow offer?" answer from
// PLANS so the FAQ can never contradict the pricing cards.
export function pricingFaqAnswer(platformSettings) {
  const plans = getPlans(platformSettings);
  const parts = plans.map((p) => {
    const feats = p.features
      .filter((f) => f.included && !/^Everything in/.test(f.text))
      .map((f) => f.text.replace(/^\*+\s*/, ''))
      .slice(0, 5)
      .join(', ');
    const price = p.isCustom
      ? 'Custom pricing (contact us)'
      : p.priceMonthly != null && p.annualTotal != null
        ? `${formatPKR(p.priceMonthly)}/month or ${formatPKR(p.annualTotal)}/year`
        : p.annualTotal != null
          ? `${formatPKR(p.annualTotal)}/year`
          : `${formatPKR(p.priceMonthly)}/month`;
    return `${p.name} at ${price} with ${feats}`;
  });
  return `OrderFlow offers ${plans.length} plans: ${parts.join('; ')}. All plans include 0% commission and no hidden fees — you keep 100% of every order. Yearly billing is the best value.`;
}