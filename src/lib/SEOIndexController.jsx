import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Per-route head metadata for marketing + legal pages, and robots control.
 *
 * Menu routes (/WebMenu, /CustomerMenu, /AppMenu) are intentionally NOT handled
 * here: their title, description, OG/Twitter tags, canonical and robots are all
 * set by the page-level vendor hooks (useVendorHeadMeta + useVendorRobotsMeta)
 * so a claimed vendor on their own custom domain carries its own name and can
 * be indexed. Setting robots here would override that hook (this parent effect
 * runs after the child page effect) and force every menu to noindex, which
 * blocks vendor menus from ranking for their own name.
 *
 * Marketing routes get a real per-page title + description (PAGE_META) instead of
 * the platform's auto-generated "<PageName> | ORDERFLOW ONLINE … manages N data
 * types" default. Add new public pages to PAGE_META so they ship a real
 * description instead of the auto-generated schema-derived one.
 */

const INDEXABLE_PATTERNS = [
  /^\/$/,                              // Landing
  /^\/Home$/i,
  /^\/landing$/i,
  /^\/Pricing$/i,
  /^\/Features$/i,
  /^\/About$/i,
  /^\/FAQ$/i,
  /^\/canada$/i,
  /^\/pakistan$/i,
  /^\/CaseStudy(Cafe|Restaurant|FoodTruck|HomeChef)$/i,
  /^\/PrivacyPolicy$/i,
  /^\/TermsAndConditions$/i,
  /^\/AccountDeletion$/i,
  /^\/ComparisonPage$/i,             // General comparison page (marketing)
  /^\/compare\//i,                    // Competitor comparison (marketing)
  /^\/gloriafood-alternative$/i,
];

// Menu routes defer head + robots to the page-level vendor hooks.
const MENU_PATTERNS = [/^\/WebMenu$/i, /^\/CustomerMenu$/i, /^\/AppMenu$/i];

const PAGE_META = {
  '/': {
    title: "OrderFlow — Your Restaurant's Own Ordering Website, App & POS | $39/mo, 0% Commission",
    description: "Your restaurant's own ordering website, app & POS. $39/month, 0% commission, unlimited orders. Online ordering, delivery, QR menus, POS, kitchen display, loyalty & WhatsApp integration. Free plan available.",
  },
  '/Pricing': {
    title: 'Pricing | OrderFlow — $39/mo, 0% Commission Restaurant Plans',
    description: 'OrderFlow pricing: Starter (digital menu + WhatsApp ordering), Standard (branded website, PWA app, CRM, coupons, loyalty program, digital gift cards), and All-in-One (POS, kitchen display, delivery management). 0% commission, unlimited orders. Free plan available.',
  },
  '/Features': {
    title: 'Features | OrderFlow — POS, Kitchen Display, Online Ordering & More',
    description: 'Every OrderFlow feature in one platform: online ordering, POS, kitchen display, table management, delivery zones, loyalty programs, gift cards, WhatsApp marketing, analytics, and multi-branch. 0% commission.',
  },
  '/FAQ': {
    title: 'FAQ | OrderFlow — Restaurant Ordering Platform Questions Answered',
    description: 'Answers to common OrderFlow questions: pricing, GloriaFood migration, POS, WhatsApp ordering, delivery management, PWA apps, and supported business types.',
  },
  '/About': {
    title: 'About OrderFlow — The Commission-Free Restaurant Platform',
    description: "OrderFlow gives restaurants their own branded ordering website, app and POS with 0% commission. Built for restaurants, cafes, food trucks, home chefs and multi-branch groups.",
  },
  '/ComparisonPage': {
    title: 'OrderFlow vs Other Ordering Platforms — Restaurant Comparison',
    description: 'Compare OrderFlow against GloriaFood, DoorDash and other ordering platforms on commission, features, branding, POS, and ownership of your customer data.',
  },
  '/gloriafood-alternative': {
    title: 'Best GloriaFood Alternative 2026 | OrderFlow — Free Menu Migration',
    description: 'OrderFlow is the full GloriaFood replacement: branded ordering website, POS, kitchen display, loyalty, gift cards and delivery — with free menu migration within 24 hours. GloriaFood shuts down April 2027.',
  },
  '/canada': {
    title: 'OrderFlow Canada — Commission-Free Restaurant Ordering for Canadian Restaurants',
    description: "Canadian restaurants' own ordering website, app and POS with 0% commission. Online ordering, delivery, QR menus, POS, kitchen display and loyalty. CAD pricing. Migrate from GloriaFood, DoorDash or SkipTheDishes.",
  },
  '/pakistan': {
    title: 'OrderFlow Pakistan — Commission-Free Restaurant Ordering for Pakistani Restaurants',
    description: "Pakistani restaurants' own ordering website, app and POS with 0% commission. WhatsApp ordering, delivery, QR menus, POS, kitchen display and loyalty. PKR pricing. Migrate from foodpanda or Foodpanda.",
  },
};

// Dynamic /compare/<slug> pages share a comparison template meta.
const COMPARE_META = {
  title: 'OrderFlow vs Competitor — Restaurant Ordering Platform Comparison',
  description: 'See how OrderFlow compares to other ordering platforms on commission, features, branding, POS, and ownership of your customer data.',
};

function upsertDescription(content) {
  let el = document.head.querySelector('meta[name="description"]');
  if (!el) {
    el = document.createElement('meta');
    el.name = 'description';
    document.head.appendChild(el);
  }
  el.content = content;
}

function setRobots(content) {
  let meta = document.querySelector('meta[name="robots"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'robots';
    document.head.appendChild(meta);
  }
  meta.content = content;
}

export default function SEOIndexController() {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname;

    // Menu routes: defer entirely to the vendor head/robots hooks.
    if (MENU_PATTERNS.some((pattern) => pattern.test(path))) return;

    const isIndexable = INDEXABLE_PATTERNS.some((pattern) => pattern.test(path));
    setRobots(isIndexable
      ? 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1'
      : 'noindex, nofollow');

    // Per-page title + description for marketing routes, replacing the
    // platform's generic "<PageName> | ORDERFLOW ONLINE … manages N data types"
    // auto-generated meta on indexable pages.
    let meta = PAGE_META[path];
    if (!meta && /^\/compare\//i.test(path)) meta = COMPARE_META;
    if (meta) {
      document.title = meta.title;
      upsertDescription(meta.description);
    }
  }, [location.pathname]);

  return null;
}