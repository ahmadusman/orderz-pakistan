// Single source of truth for OrderFlow pricing plans.
// The pricing cards, the feature-grid plan badges, the FAQ pricing answer and
// the CMS package seed all read from this object so the surfaces can never
// drift apart. Editing a plan here updates every surface that references it.
//
// CURRENCY: the platform sells in Pakistani Rupees only. Every price below is
// PKR, whole rupees, and every surface formats it through formatPKR() so no
// "$", "CAD" or "C$" can ever reach the screen again.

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
].map((p) => ({
  ...p,
  // Cadence-explicit fields — the canonical names every surface should read.
  //   monthlyBillingPrice : month-to-month rate (null = yearly only / custom)
  //   annualTotal         : the yearly subscription charge (null = custom)
  // NB: the two are DIFFERENT cadences. Always label the cadence on screen —
  // planPrice() below does exactly that.
  monthlyBillingPrice: p.priceMonthly,
  annualBillingMonthlyEquivalent:
    p.annualTotal != null ? Math.round((p.annualTotal / 12) * 100) / 100 : null,
  // Legacy aliases so older markup keeps working.
  price_monthly: p.priceMonthly,
  price_yearly: p.annualTotal,
  is_popular: p.isPopular,
}));

export const PLANS_BY_ID = PLANS.reduce((acc, p) => {
  acc[p.id] = p;
  return acc;
}, {});

// The plans actually offered for sale, in display order.
export const PUBLIC_PLANS = PLANS.filter((p) => !p.hidden);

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

// Returns the effective plans list: CMS-managed packages (normalized) when
// present, otherwise the canonical public plans above. Both shapes expose the
// same fields plus legacy aliases for the existing card markup.
export function getPlans(platformSettings) {
  const cms = platformSettings?.packages;
  if (!Array.isArray(cms) || cms.length === 0) return PUBLIC_PLANS;
  return cms
    .filter((p) => !(p.is_enterprise || p.name === 'Enterprise'))
    .map((p) => {
      const id =
        p.id ||
        (p.key === 'standard_paid'
          ? 'standard'
          : p.key === 'all_in_one_package' || p.is_popular
            ? 'allinone'
            : 'starter');
      const annualTotal = p.price_yearly != null ? p.price_yearly : undefined;
      const priceMonthlyAnnual =
        p.priceMonthlyAnnual != null
          ? p.priceMonthlyAnnual
          : p.price_yearly != null
            ? Math.round((p.price_yearly / 12) * 100) / 100
            : undefined;
      const features = (p.features || [])
        .filter((f) => typeof f === 'string' || f.included)
        .map((f) => (typeof f === 'string' ? { text: f, included: true } : f));
      return {
        id,
        name: p.name,
        key: p.key || (p.name ? p.name.toLowerCase().replace(/\s+/g, '_') : id),
        // Cadence-explicit fields (see PLANS above for definitions).
        monthlyBillingPrice: p.price_monthly ?? null,
        annualBillingMonthlyEquivalent: priceMonthlyAnnual,
        annualTotal,
        priceMonthly: p.price_monthly ?? null,
        priceMonthlyAnnual,
        description: p.description,
        badge: p.badge || '',
        isCustom: p.is_custom === true,
        isPopular: !!p.is_popular,
        gradient: p.is_popular
          ? 'from-emerald-500 to-teal-600'
          : p.key === 'standard_paid'
            ? 'from-purple-600 to-indigo-600'
            : 'from-blue-600 to-cyan-500',
        features,
        // legacy aliases
        price_monthly: p.price_monthly ?? null,
        price_yearly: p.price_yearly != null ? p.price_yearly : annualTotal,
        is_popular: !!p.is_popular,
      };
    });
}

// Generates the FAQ "What pricing plans does OrderFlow offer?" answer from
// PLANS so the FAQ can never contradict the pricing cards.
export function pricingFaqAnswer() {
  const parts = PUBLIC_PLANS.map((p) => {
    const feats = p.features
      .filter((f) => f.included && !/^Everything in/.test(f.text))
      .map((f) => f.text.replace(/^\*+\s*/, ''))
      .slice(0, 5)
      .join(', ');
    const price = p.isCustom
      ? 'Custom pricing (contact us)'
      : p.monthlyBillingPrice != null
        ? `${formatPKR(p.monthlyBillingPrice)}/month or ${formatPKR(p.annualTotal)}/year`
        : `${formatPKR(p.annualTotal)}/year`;
    return `${p.name} at ${price} with ${feats}`;
  });
  return `OrderFlow offers ${PUBLIC_PLANS.length} plans: ${parts.join('; ')}. All plans include 0% commission and no hidden fees — you keep 100% of every order. Yearly billing is the best value.`;
}