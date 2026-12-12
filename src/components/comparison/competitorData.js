// Shared comparison feature rows — OrderFlow column is the same for every competitor.
export const comparisonFeatures = [
  { key: 'pricing', label: 'Pricing', orderflow: 'One unified price — Rs 5,000/mo or Rs 36,000/year. Every module included, no add-ons.' },
  { key: 'online_ordering', label: 'Online Ordering', orderflow: 'Unlimited — pickup, delivery, dine-in, WhatsApp checkout.' },
  { key: 'pos', label: 'POS System', orderflow: 'Built-in POS with barcode scanning & token system.' },
  { key: 'kitchen', label: 'Kitchen Display', orderflow: 'Section-based KDS with live prep status.' },
  { key: 'tables', label: 'Table Management', orderflow: 'Live table status, staff assignment, reservations.' },
  { key: 'mobile', label: 'Mobile App (PWA)', orderflow: 'Branded installable PWA, works offline.' },
  { key: 'design', label: 'Design Studio', orderflow: 'Full visual customization of menu & branding.' },
  { key: 'kiosk', label: 'Kiosk & Token Display', orderflow: 'Self-service kiosk + live token queue display.' },
  { key: 'integrations', label: 'Integrations', orderflow: 'WhatsApp Business API, Square, Google Maps, Google Drive.' },
  { key: 'loyalty', label: 'Loyalty & CRM', orderflow: 'Points, tiers, rewards, customer profiles.' },
  { key: 'inventory', label: 'Inventory & Suppliers', orderflow: 'Stock tracking, low-stock alerts, auto purchase orders.' },
  { key: 'marketing', label: 'Marketing', orderflow: 'WhatsApp campaigns, coupons, promotions.' }
];

// Per-competitor metadata + values for each feature key.
export const competitors = [
  {
    slug: 'orderflow-vs-better-resto',
    name: 'Better Resto',
    tagline: 'Restaurant management & POS platform',
    summary: 'Better Resto focuses on POS and basic operations. OrderFlow delivers the same plus online ordering, KDS, kiosk, loyalty, inventory, and a design studio — all in one unified price.',
    competitor_pricing: 'Tiered / module-based pricing',
    values: {
      pricing: 'Tiered plans; advanced modules billed as add-ons.',
      online_ordering: 'Available on higher tiers.',
      pos: 'Included.',
      kitchen: 'Limited / add-on.',
      tables: 'Included on higher tiers.',
      mobile: 'No installable PWA.',
      design: 'Limited branding options.',
      kiosk: 'Not available.',
      integrations: 'Limited third-party integrations.',
      loyalty: 'Add-on / extra cost.',
      inventory: 'Basic.',
      marketing: 'Limited.'
    }
  },
  {
    slug: 'orderflow-vs-eatapp',
    name: 'Eatapp',
    tagline: 'Reservations & guest management',
    summary: 'Eatapp excels at reservations and waitlist management. OrderFlow adds full ordering, POS, KDS, kiosk, loyalty, and inventory — so you run the whole restaurant in one place.',
    competitor_pricing: 'Per-venue subscription + add-ons',
    values: {
      pricing: 'Per-venue subscription; ordering features extra.',
      online_ordering: 'Add-on module.',
      pos: 'Not a core focus.',
      kitchen: 'Not available.',
      tables: 'Strong reservations & waitlist.',
      mobile: 'Reservation app, not a full ordering PWA.',
      design: 'Limited.',
      kiosk: 'Not available.',
      integrations: 'Reservation-focused integrations.',
      loyalty: 'Basic guest profiles.',
      inventory: 'Not available.',
      marketing: 'Guest engagement tools.'
    }
  },
  {
    slug: 'orderflow-vs-sociavore',
    name: 'Sociavore',
    tagline: 'Restaurant website & ordering builder',
    summary: 'Sociavore builds great-looking ordering websites. OrderFlow goes further with POS, KDS, kiosk, table management, inventory, and a unified price with no add-ons.',
    competitor_pricing: 'Tiered monthly plans',
    values: {
      pricing: 'Tiered plans; some features gated by tier.',
      online_ordering: 'Included.',
      pos: 'Not available.',
      kitchen: 'Not available.',
      tables: 'Limited.',
      mobile: 'Web-based; no installable PWA.',
      design: 'Good website customization.',
      kiosk: 'Not available.',
      integrations: 'Limited.',
      loyalty: 'Add-on.',
      inventory: 'Not available.',
      marketing: 'Basic.'
    }
  },
  {
    slug: 'orderflow-vs-ordrz-pk',
    name: 'Ordrz.pk',
    tagline: 'Pakistan-based online ordering',
    summary: 'Ordrz.pk offers online ordering for Pakistani restaurants. OrderFlow adds POS, KDS, kiosk, table management, loyalty, inventory, and design studio — all for one unified price.',
    competitor_pricing: 'Local subscription plans',
    values: {
      pricing: 'Local plans; modules may be separate.',
      online_ordering: 'Included.',
      pos: 'Limited / add-on.',
      kitchen: 'Not available.',
      tables: 'Limited.',
      mobile: 'Web ordering; no installable PWA.',
      design: 'Basic.',
      kiosk: 'Not available.',
      integrations: 'Limited.',
      loyalty: 'Basic.',
      inventory: 'Not available.',
      marketing: 'Basic.'
    }
  },
  {
    slug: 'orderflow-vs-onlineorder-pk',
    name: 'onlineorder.pk',
    tagline: 'Simple online ordering in Pakistan',
    summary: 'onlineorder.pk provides straightforward online ordering. OrderFlow gives you a complete restaurant OS — POS, KDS, kiosk, tables, loyalty, inventory, and design — in one price.',
    competitor_pricing: 'Subscription plans',
    values: {
      pricing: 'Subscription; advanced features extra.',
      online_ordering: 'Included.',
      pos: 'Not available.',
      kitchen: 'Not available.',
      tables: 'Not available.',
      mobile: 'Web only.',
      design: 'Basic templates.',
      kiosk: 'Not available.',
      integrations: 'Limited.',
      loyalty: 'Not available.',
      inventory: 'Not available.',
      marketing: 'Basic.'
    }
  },
  {
    slug: 'orderflow-vs-restolab',
    name: 'Restolab',
    tagline: 'Restaurant management software',
    summary: 'Restolab covers POS and operations. OrderFlow matches that and adds online ordering, KDS, kiosk, loyalty, inventory, and a design studio — all in one unified price.',
    competitor_pricing: 'Tiered plans',
    values: {
      pricing: 'Tiered; modules billed separately.',
      online_ordering: 'Add-on.',
      pos: 'Included.',
      kitchen: 'Limited.',
      tables: 'Included on higher tiers.',
      mobile: 'No installable PWA.',
      design: 'Limited.',
      kiosk: 'Not available.',
      integrations: 'Limited.',
      loyalty: 'Add-on.',
      inventory: 'Basic.',
      marketing: 'Limited.'
    }
  },
  {
    slug: 'orderflow-vs-owner',
    name: 'Owner.com',
    tagline: 'Direct ordering & loyalty platform',
    summary: 'Owner.com focuses on direct ordering and loyalty to reduce third-party fees. OrderFlow adds POS, KDS, kiosk, table management, inventory, and design — a full restaurant OS in one price.',
    competitor_pricing: 'Higher-tier monthly + setup',
    values: {
      pricing: 'Premium monthly pricing + setup.',
      online_ordering: 'Included.',
      pos: 'Not a core focus.',
      kitchen: 'Not available.',
      tables: 'Limited.',
      mobile: 'Web ordering; no installable PWA.',
      design: 'Good branding.',
      kiosk: 'Not available.',
      integrations: 'Limited.',
      loyalty: 'Strong loyalty & CRM.',
      inventory: 'Not available.',
      marketing: 'Strong marketing automation.'
    }
  },
  {
    slug: 'orderflow-vs-olo',
    name: 'Olo.com',
    tagline: 'Enterprise digital ordering',
    summary: 'Olo is built for large enterprise chains with order routing. OrderFlow brings a complete, affordable restaurant OS — POS, KDS, kiosk, tables, loyalty, inventory — to independents at one unified price.',
    competitor_pricing: 'Enterprise pricing (high volume)',
    values: {
      pricing: 'Enterprise pricing; geared to large chains.',
      online_ordering: 'Strong, enterprise-grade.',
      pos: 'Integrates with third-party POS.',
      kitchen: 'Via integrations.',
      tables: 'Limited.',
      mobile: 'Web ordering; no branded PWA.',
      design: 'Limited.',
      kiosk: 'Via partners.',
      integrations: 'Extensive enterprise integrations.',
      loyalty: 'Via partners.',
      inventory: 'Not a core focus.',
      marketing: 'Enterprise add-ons.'
    }
  },
  {
    slug: 'orderflow-vs-menufly',
    name: 'Menufly',
    tagline: 'Online menu & ordering',
    summary: 'Menufly offers simple online menus and ordering. OrderFlow delivers the full package — POS, KDS, kiosk, tables, loyalty, inventory, and design studio — for one unified price.',
    competitor_pricing: 'Subscription plans',
    values: {
      pricing: 'Subscription; features may be tiered.',
      online_ordering: 'Included.',
      pos: 'Not available.',
      kitchen: 'Not available.',
      tables: 'Not available.',
      mobile: 'Web only.',
      design: 'Basic menu templates.',
      kiosk: 'Not available.',
      integrations: 'Limited.',
      loyalty: 'Not available.',
      inventory: 'Not available.',
      marketing: 'Basic.'
    }
  },
  {
    slug: 'orderflow-vs-square',
    name: 'Square',
    tagline: 'POS & payments platform',
    summary: 'Square is a strong POS and payment processor. OrderFlow includes a built-in POS with barcode scanning and token system, plus online ordering, KDS, kiosk, table management, loyalty, inventory, and a design studio — all for one unified price with no per-transaction POS fees.',
    competitor_pricing: 'Free POS + per-transaction payment fees',
    values: {
      pricing: 'POS is free; payment processing fees per transaction.',
      online_ordering: 'Add-on (Square Online), separate pricing.',
      pos: 'Strong POS with hardware ecosystem.',
      kitchen: 'Limited / via third-party.',
      tables: 'Add-on.',
      mobile: 'Square Online; no installable branded PWA.',
      design: 'Limited customization.',
      kiosk: 'Square Kiosk available as separate app.',
      integrations: 'Large app marketplace.',
      loyalty: 'Square Loyalty add-on.',
      inventory: 'Basic inventory included.',
      marketing: 'Square Marketing add-on.'
    }
  }
];

export const getCompetitorBySlug = (slug) => competitors.find((c) => c.slug === slug);