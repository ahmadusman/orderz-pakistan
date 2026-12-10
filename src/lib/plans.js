// Single source of truth for OrderFlow pricing plans.
// The pricing cards, the feature-grid plan badges, and the FAQ pricing answer
// all read from this object so the three surfaces can never drift apart.
// Editing a plan here updates every surface that references it.

export const PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    key: 'standard',
    priceMonthly: 29.99,
    priceMonthlyAnnual: 20.99,
    annualTotal: 251.88, // 20.99 × 12
    description: 'Perfect for getting started',
    badge: '',
    isPopular: false,
    gradient: 'from-blue-600 to-cyan-500',
    features: [
      { text: '30 Days Free Trial', included: true },
      { text: 'Digital Menu with QR Code', included: true },
      { text: 'Unlimited Menu Items', included: true },
      { text: 'Unlimited Orders', included: true },
      { text: 'WhatsApp Integration', included: true },
      { text: 'Online Payments (Square)', included: true },
      { text: 'Guest Checkout', included: true },
      { text: 'Scheduled Ordering', included: true },
      { text: 'Order Management System', included: true },
      { text: 'Square POS Integration', included: true },
      { text: 'Free Menu Migration from GloriaFood to OrderFlow', included: true },
    ],
  },
  {
    id: 'standard',
    name: 'Standard',
    key: 'standard_paid',
    priceMonthly: 59.99,
    priceMonthlyAnnual: 39.99,
    annualTotal: 479.88, // 39.99 × 12
    description: 'For restaurants ready to accept online orders',
    badge: '',
    isPopular: false,
    gradient: 'from-purple-600 to-indigo-600',
    features: [
      { text: 'Everything in Starter', included: true },
      { text: 'Customer CRM', included: true },
      { text: 'Design Studio', included: true },
      { text: 'Branded Ordering Website', included: true },
      { text: '* PWA Mobile App', included: true },
      { text: 'Square POS Integration', included: true },
      { text: 'Online Payments', included: true },
      { text: 'QR tableside ordering', included: true },
      { text: 'Table booking / reservations', included: true },
      { text: 'Delivery zone management', included: true },
      { text: 'Pause Ordering with countdown timer', included: true },
      { text: 'Coupons & Promo Codes', included: true },
      { text: 'Basic order analytics (daily orders, revenue, top items)', included: true },
      { text: 'Loyalty Program', included: true },
      { text: 'Sales Analytics & Insights', included: true },
      { text: 'Delivery Management', included: true },
      { text: 'Rider Cash Reconciliation', included: true },
      { text: 'Digital Gift Cards', included: true },
      { text: 'WhatsApp Marketing Campaigns', included: true },
      { text: 'Customer Reviews & Ratings', included: true },
    ],
  },
  {
    id: 'allinone',
    name: 'All-in-One',
    key: 'all_in_one_package',
    priceMonthly: 99.99,
    priceMonthlyAnnual: 79.99,
    annualTotal: 959.88, // 79.99 × 12
    description: 'For growing businesses',
    badge: 'POPULAR',
    isPopular: true,
    gradient: 'from-emerald-500 to-teal-600',
    features: [
      { text: 'Everything in Starter and Standard', included: true },
      { text: '** Android/iOS App', included: true },
      { text: 'Square POS Integration', included: true },
      { text: 'Kitchen Display System', included: true },
      { text: 'Floor & Table Management', included: true },
      { text: 'Staff Management & Roles', included: true },
      { text: 'Token Management & Queue Display', included: true },
      { text: 'Kiosk Self-Service Ordering', included: true },
      { text: 'Inventory Management', included: true },
      { text: 'Invoicing & Accounting', included: true },
    ],
  },
].map((p) => ({
  ...p,
  // Cadence-explicit fields — the canonical names every surface should read.
  //   monthlyBillingPrice            : month-to-month (billed monthly) rate
  //   annualBillingMonthlyEquivalent  : per-month price when committed to a year
  //   annualTotal                     : the yearly subscription charge
  //                                     (= annualBillingMonthlyEquivalent × 12)
  // NB: monthlyBillingPrice and annualTotal are DIFFERENT cadences.
  // annualTotal is the discounted yearly commitment, NOT monthlyBillingPrice × 12.
  // Never display them side by side as if they correspond — always label the
  // cadence (e.g. "/mo billed monthly" vs "/yr billed yearly (≈ $X/mo)").
  monthlyBillingPrice: p.priceMonthly,
  annualBillingMonthlyEquivalent: p.priceMonthlyAnnual,
  annualTotal: p.annualTotal,
  // Legacy aliases so the existing pricing-card markup (which reads
  // price_monthly / price_yearly / is_popular) keeps working unchanged.
  price_monthly: p.priceMonthly,
  price_yearly: p.annualTotal,
  is_popular: p.isPopular,
}));

export const PLANS_BY_ID = PLANS.reduce((acc, p) => {
  acc[p.id] = p;
  return acc;
}, {});

// Maps each feature-grid tile title to the LOWEST plan whose feature list
// includes it. Derived from PLANS above. `null` means the feature is not
// priced in any plan — those tiles show a neutral "See plans" badge and are
// exported in UNMATCHED_GRID_FEATURES for review.
export const GRID_PLAN_MAP = {
  'Square POS Integration': 'starter',
  'Kitchen Display': 'allinone',
  'Kiosk Ordering': 'allinone',
  'TableSide Ordering': 'standard',
  'Gift Cards': 'standard',
  'Mobile App (PWA)': 'standard',
  'Design Studio': 'standard',
  'iOS/Android App': 'allinone',
  'Token Management': 'allinone',
  'Digital Menu & QR': 'starter',
  'Online Ordering': 'starter',
  'Branded Website & App': 'standard',
  'WhatsApp Ordering': 'starter',
  'Zero Commission': 'starter',
  'Delivery Management': 'standard',
  'Delivery Zone': 'standard',
  'Integrations': 'starter',
  'Rider Cash': 'standard',
  'Customer CRM': 'standard',
  'Loyalty Program': 'standard',
  'Marketing': 'standard',
  'Coupons & Promo': 'standard',
  'Customer Reviews': 'standard',
  'Analytics & Reports': 'standard',
  'Staff Management': 'allinone',
  'Inventory': 'allinone',
  'Invoicing': 'allinone',
  'Vendor Dashboard': 'allinone',
};

export const UNMATCHED_GRID_FEATURES = Object.entries(GRID_PLAN_MAP)
  .filter(([, v]) => v === null)
  .map(([k]) => k);

export const PLAN_BADGE_META = {
  starter: { label: 'STARTER', dot: 'bg-gray-400', text: 'text-gray-700' },
  standard: { label: 'STANDARD', dot: 'bg-blue-500', text: 'text-blue-700' },
  allinone: { label: 'ALL-IN-ONE', dot: 'bg-emerald-500', text: 'text-emerald-700' },
};

export function planForGridFeature(title) {
  const id = GRID_PLAN_MAP[title];
  return id ? PLANS_BY_ID[id] : null;
}

// Returns the effective plans list: CMS-managed packages (normalized) when
// present, otherwise the canonical PLANS above. Both shapes expose the same
// fields plus legacy aliases for the existing card markup.
export function getPlans(platformSettings) {
  const cms = platformSettings?.packages;
  if (!Array.isArray(cms) || cms.length === 0) return PLANS;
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
      const annualTotal =
        p.price_yearly != null
          ? p.price_yearly
          : p.priceMonthlyAnnual != null
            ? Math.round(p.priceMonthlyAnnual * 12 * 100) / 100
            : undefined;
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
        monthlyBillingPrice: p.price_monthly,
        annualBillingMonthlyEquivalent: priceMonthlyAnnual,
        annualTotal,
        priceMonthly: p.price_monthly,
        priceMonthlyAnnual,
        description: p.description,
        badge: p.badge || '',
        isPopular: !!p.is_popular,
        gradient: p.is_popular
          ? 'from-emerald-500 to-teal-600'
          : p.key === 'standard_paid'
            ? 'from-purple-600 to-indigo-600'
            : 'from-blue-600 to-cyan-500',
        features,
        // legacy aliases
        price_monthly: p.price_monthly,
        price_yearly: p.price_yearly != null ? p.price_yearly : annualTotal,
        is_popular: !!p.is_popular,
      };
    });
}

// Generates the FAQ "What pricing plans does OrderFlow offer?" answer from
// PLANS so the FAQ can never contradict the pricing cards.
export function pricingFaqAnswer() {
  const parts = PLANS.map((p) => {
    const feats = p.features
      .filter((f) => f.included && !/^Everything in/.test(f.text))
      .map((f) => f.text.replace(/^\*+\s*/, ''))
      .slice(0, 5)
      .join(', ');
    return `${p.name} at CAD$${p.priceMonthlyAnnual}/month billed yearly (CAD$${p.annualTotal}/year) with ${feats}`;
  });
  return `OrderFlow offers three plans: ${parts.join('; ')}. All plans include 0% commission and no hidden fees — you keep 100% of every order, paid directly to your own Square account. Yearly subscriptions also include a free custom domain name.`;
}