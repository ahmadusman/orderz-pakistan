// Single source of truth for the vendor sidebar: the module list, the plan tier
// each module requires, and the helpers that decide whether a module is locked
// for a given vendor. Gating tiers map directly onto the canonical PLANS object
// from src/lib/plans.js (starter / standard / all_in_one) — no plan logic is
// duplicated in the sidebar components themselves.

import {
  LayoutDashboard, ShoppingBag, ChefHat, Receipt, Grid2x2, ListOrdered,
  Menu as MenuIcon, Package, Users, Star, Gift, MessageSquare,
  MapPin, Truck, Bike, Wallet, Tag, MessageCircle, Tablet,
  BarChart3, FileText, ReceiptText, Calculator, UserCog,
  Palette, Smartphone, QrCode, Globe, CreditCard, ExternalLink, Settings,
  CalendarCheck, ArrowRightLeft, Printer, ShieldAlert,
} from 'lucide-react';
import { getLiveCatalog, getLiveModulePlanMap } from '@/lib/plans';
import { MODULE_ADMIN_FLAG } from '@/lib/featureRegistry';

// Matches normalizePackage() output from src/lib/packageTier.js.
export const TIER_RANK = { starter: 0, standard: 1, all_in_one: 2 };

const planIdByTier = { starter: 'starter', standard: 'standard', all_in_one: 'allinone' };

// Resolves a tier against the LIVE package catalog (PlatformSettings.packages
// through getPlans/getPlanCatalog). `catalog` may be passed explicitly by a
// component that already holds the settings; otherwise the last resolved
// catalog is used, so no caller falls back to a hardcoded plan table.
export function getPlanByTier(tier, catalog) {
  const list = catalog || getLiveCatalog();
  if (!Array.isArray(list) || list.length === 0) return null;
  const id = planIdByTier[tier] || 'starter';
  return (
    list.find((p) => p.id === id) ||
    list.find((p) => p.key === tier) ||
    list.find((p) => p.id === 'allinone') ||
    list[0] ||
    null
  );
}

export function planLabel(tier, catalog) {
  const p = getPlanByTier(tier, catalog);
  return p ? p.name : '';
}

// The tier that unlocks a module RIGHT NOW: the admin's package config
// (included_modules, via getPlans) first, the hardcoded minPlan otherwise. So
// ticking a module onto Orderz Light in Packages & Pricing really unlocks it.
export function minPlanFor(item) {
  if (!item) return 'all_in_one';
  return getLiveModulePlanMap()[item.id] || item.minPlan;
}

export function isItemLocked(item, tier) {
  return TIER_RANK[minPlanFor(item)] > TIER_RANK[tier];
}

// moduleId -> PlatformSettings.feature_flags key. DERIVED in
// src/lib/featureRegistry.js (the single registry of toggleable modules) and
// re-exported here so every existing importer keeps working unchanged.
export { MODULE_ADMIN_FLAG };

// Monthly price gap from the vendor's current tier up to the tier that unlocks
// `item`. Always positive for locked items, 0 when already included.
export function priceDeltaFrom(currentTier, targetTier, catalog) {
  const cur = getPlanByTier(currentTier, catalog);
  const tgt = getPlanByTier(targetTier, catalog);
  if (!cur || !tgt) return 0;
  // Compare on a monthly footing: a yearly-only plan has no monthly price, so
  // its yearly total is divided down instead of reading as "no price".
  const monthlyOf = (p) =>
    p.priceMonthly != null ? p.priceMonthly : p.annualTotal != null ? p.annualTotal / 12 : 0;
  return Math.max(0, Math.round((monthlyOf(tgt) - monthlyOf(cur)) * 100) / 100);
}

// Label for the collapsed "locked items" sub-section within a group.
export function lockedSectionLabel(currentTier) {
  if (currentTier === 'starter') return 'More in Standard & All-in-One';
  if (currentTier === 'standard') return 'More in All-in-One';
  return '';
}

// The navigation tree. `minPlan` is the lowest tier that includes the module.
// `badge` keys map to counts supplied by the dashboard. `synonyms` power search.
export const NAV_GROUPS = [
  {
    id: 'today',
    label: 'Today',
    alwaysOpen: true,
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, path: 'VendorDashboard', minPlan: 'starter', synonyms: ['home', 'main', 'overview'] },
      { id: 'orders', label: 'Orders', icon: ShoppingBag, path: 'OrderManagement', minPlan: 'starter', synonyms: ['order management', 'sales', 'tickets'], badge: 'orders',
        description: 'See every order in one place, accept and advance it through the kitchen, and never miss one.',
        benefits: ['Live order board with sound alerts', 'Advance orders through every status', 'Filter by pickup, delivery and dine-in'] },
      { id: 'pending_payments', label: 'Pending Payments', icon: Wallet, path: 'PendingPayments', minPlan: 'starter', synonyms: ['bank transfer', 'raast', 'jazzcash', 'easypaisa', 'interac', 'unpaid', 'verify payment', 'manual payment', 'transfer'], badge: 'pending_payments',
        description: 'Confirm the bank and wallet transfers customers say they have sent.',
        benefits: ['See every transfer order in one queue', 'Confirm the money and release it to the kitchen', 'Reject a transfer that never arrived'] },
      { id: 'kitchen', label: 'Kitchen Display', icon: ChefHat, path: 'KitchenDisplay', minPlan: 'all_in_one', synonyms: ['kds', 'kitchen screen', 'kots'],
        description: 'A live kitchen screen that routes tickets to the right station and tracks prep times.',
        benefits: ['Route tickets to kitchen, bar or grill', 'See prep time per ticket', 'Bump orders when ready'] },
      { id: 'pos', label: 'Point of Sale', icon: Receipt, path: 'StandardPOS', minPlan: 'starter', synonyms: ['till', 'cash register', 'counter sales', 'pos system'],
        description: 'Ring up counter, table and kiosk sales from one screen with built-in payments.',
        benefits: ['Counter, table and kiosk sales', 'Card and cash payments', 'Open tabs and split bills'] },
      { id: 'tables', label: 'Tables & Floor', icon: Grid2x2, path: 'DiningTableManager', minPlan: 'all_in_one', synonyms: ['floor', 'table management', 'dine in', 'reservations'],
        description: 'Lay out your floor, track table status and turn tables over faster.',
        benefits: ['Visual floor plan', 'Live table status', 'Take reservations online'] },
      { id: 'token', label: 'Token Queue', icon: ListOrdered, path: 'TokenQueueDisplay', minPlan: 'all_in_one', synonyms: ['queue', 'token display', 'number', 'calling'],
        description: 'Issue numbered tokens and display a live calling queue for pickup and kiosk orders.',
        benefits: ['Numbered tokens for pickup & kiosk', 'Live calling display', 'Less crowding at the counter'] },
    ],
  },
  {
    id: 'menu',
    label: 'Menu',
    alwaysOpen: false,
    items: [
      { id: 'menu_items', label: 'Menu Items', icon: MenuIcon, path: 'MenuManagement', minPlan: 'starter', synonyms: ['products', 'dishes', 'food', 'items'], badge: 'out_of_stock' },
      { id: 'inventory', label: 'Inventory', icon: Package, path: 'InventoryManagement', minPlan: 'all_in_one', synonyms: ['stock', 'supplies', 'ingredients'], badge: 'low_stock',
        description: 'Track ingredient stock, set reorder points and get low-stock alerts.',
        benefits: ['Track stock by ingredient', 'Low-stock alerts', 'Auto reorder points'] },
    ],
  },
  {
    id: 'customers',
    label: 'Customers',
    alwaysOpen: false,
    items: [
      { id: 'crm', label: 'CRM', icon: Users, path: 'CRM', minPlan: 'standard', synonyms: ['customers', 'contacts', 'guests'],
        description: 'A customer book with order history, spend and contact details in one place.',
        benefits: ['Customer profiles & order history', 'See total spend', 'Reach out on WhatsApp'] },
      { id: 'loyalty', label: 'Loyalty', icon: Star, path: 'LoyaltyManagement', minPlan: 'standard', synonyms: ['points', 'rewards', 'program'],
        description: 'Run a points-based loyalty program that turns first-time guests into regulars.',
        benefits: ['Points per order', 'Automatic rewards', 'Repeat visits'] },
      { id: 'credit', label: 'Udhaar / Credit', icon: Wallet, path: 'CustomerCredit', minPlan: 'starter', synonyms: ['udhaar', 'credit', 'khata', 'ledger', 'receivables', 'customer balance', 'pay later', 'tab'],
        description: 'Track who owes you money, record payments and see how old each debt is.',
        benefits: ['Sell on credit at the till', 'Running balance per customer', 'Receivables & aging report'] },
      { id: 'gift_cards', label: 'Gift Cards', icon: Gift, path: 'GiftCardManagement', minPlan: 'standard', synonyms: ['vouchers', 'gift card', 'credit'],
        description: 'Sell and redeem digital gift cards that customers load and spend in your menu.',
        benefits: ['Sell digital gift cards', 'Customers redeem at checkout', 'New revenue upfront'] },
      { id: 'reviews', label: 'Reviews & Ratings', icon: MessageSquare, path: 'Reviews', minPlan: 'standard', synonyms: ['feedback', 'ratings', 'comments'], badge: 'reviews',
        description: 'Collect and respond to customer reviews and ratings from one inbox.',
        benefits: ['Collect ratings & reviews', 'Reply from one inbox', 'Spot trends fast'] },
    ],
  },
  {
    id: 'delivery',
    label: 'Delivery',
    alwaysOpen: false,
    items: [
      { id: 'delivery_zones', label: 'Delivery Zones', icon: MapPin, path: 'DeliveryZoneManagement', minPlan: 'standard', synonyms: ['area', 'radius', 'zone'],
        description: 'Draw delivery zones and set fees so customers only order where you can deliver.',
        benefits: ['Radius or custom zones', 'Distance-based fees', 'Stop out-of-range orders'] },
      { id: 'riders', label: 'Riders', icon: Bike, path: 'DeliveryRiderFlow', minPlan: 'standard', synonyms: ['driver', 'rider flow', 'courier'],
        description: 'A rider-facing flow for accepting orders, navigating and collecting cash.',
        benefits: ['Riders accept & navigate', 'Cash collection tracking', 'Per-rider delivery stats'] },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    alwaysOpen: false,
    items: [
      { id: 'coupons', label: 'Coupons & Promos', icon: Tag, path: 'CouponManagement', minPlan: 'standard', synonyms: ['discount', 'promo code', 'voucher', 'deals'],
        description: 'Create promo codes and discounts to drive orders and reward customers.',
        benefits: ['Percentage or fixed discounts', 'Usage limits & expiry', 'Track redemptions'] },
      { id: 'whatsapp_campaigns', label: 'WhatsApp Campaigns', icon: MessageCircle, path: 'VendorMarketing', minPlan: 'standard', synonyms: ['broadcast', 'campaigns', 'marketing messages'],
        description: 'Send broadcast WhatsApp campaigns to your customers with targeting and scheduling.',
        benefits: ['Broadcast to segments', 'Schedule campaigns', 'See open & response rates'] },
      { id: 'kiosk', label: 'Kiosk & QR Ordering', icon: Tablet, path: 'KioskView', minPlan: 'all_in_one', synonyms: ['self service', 'kiosk', 'qr ordering', 'self-order'],
        description: 'Turn any tablet into a self-service kiosk customers order from directly.',
        benefits: ['Self-service on a tablet', 'Fewer staff at the counter', 'Token numbers for pickup'] },
    ],
  },
  {
    id: 'business',
    label: 'Business',
    alwaysOpen: false,
    items: [
      { id: 'money', label: 'Money', icon: Wallet, path: 'Money', minPlan: 'starter', synonyms: ['cash', 'cash management', 'till', 'float', 'cash drawer', 'rider cash', 'deposits', 'cash reconciliation', 'day end', 'day end history', 'z reading', 'close out', 'reports', 'analytics', 'order sources', 'insights', 'refunds', 'cancellations', 'pos overrides', 'audits', 'finance', 'money'],
        description: 'Everything about your money in one place — today’s numbers, tills and rider cash, day end, insights and audits.',
        benefits: ['Today, Cash, Day End, Insights & Audits in one place', 'One business-day window everywhere', 'Frozen day-end close-outs'] },
      { id: 'staff', label: 'Staff & Roles', icon: UserCog, path: 'StaffManagement', minPlan: 'all_in_one', synonyms: ['employees', 'roles', 'team', 'permissions'],
        description: 'Manage staff, assign roles and control who can access what.',
        benefits: ['Staff profiles & shifts', 'Role-based access', 'Activity logging'] },
    ],
  },
  {
    id: 'setup',
    label: 'Setup',
    alwaysOpen: false,
    items: [
      { id: 'design_studio', label: 'Design Studio', icon: Palette, path: 'DesignStudio', minPlan: 'standard', synonyms: ['theme', 'branding', 'customize menu'],
        description: 'Customize your menu’s colours, layout, fonts and banners without code.',
        benefits: ['Colours & fonts', 'Layout & banner control', 'Live preview'] },
      { id: 'pwa', label: 'PWA App', icon: Smartphone, path: 'PWASettings', minPlan: 'standard', synonyms: ['mobile app', 'app', 'installable'],
        description: 'Publish an installable mobile app from the same menu — no app store needed.',
        benefits: ['Installable on phones', 'Your own app icon', 'Offline-ready'] },
      { id: 'qr_designer', label: 'QR Designer', icon: QrCode, path: 'QRCodeDesigner', minPlan: 'starter', synonyms: ['qr code', 'scan', 'poster'] },
      { id: 'website_channels', label: 'Integrations & Channels', icon: Globe, path: 'WebsiteChannels', minPlan: 'standard', synonyms: ['embed', 'domain', 'google maps', 'integrations', 'website', 'channels', 'pos integrations'],
        description: 'Embed your menu, connect a custom domain and push to Google Maps.',
        benefits: ['Embed on your site', 'Custom domain', 'Google Maps sync'] },
      { id: 'card_terminals', label: 'Card Terminals', icon: CreditCard, path: 'CardTerminalSettings', minPlan: 'all_in_one', synonyms: ['terminal', 'tap', 'pin pad'],
        description: 'Set up card terminals and PIN pads for in-person payments.',
        benefits: ['Tap & chip payments', 'POS terminal pairing', 'In-person checkout'] },
      { id: 'printers', label: 'Printers', icon: Printer, path: 'Printers', minPlan: 'starter', synonyms: ['thermal', 'receipt printer', 'kitchen ticket', 'escpos', 'esc/pos'],
        description: 'Thermal printers for kitchen tickets, customer receipts and rider slips.',
        benefits: ['Kitchen tickets, receipts, rider slips', 'Browser print fallback', 'Print queue with alerts'] },
      { id: 'settings', label: 'Settings', icon: Settings, path: 'StoreSettings', minPlan: 'starter', synonyms: ['store settings', 'profile', 'config'] },
    ],
  },
];

// Flat lookup by id — used by the feature-preview route and the route guard
// (resolveModuleGate). Built from NAV_GROUPS, then extended with modules that
// exist for gating/attribution but have no sidebar tile (their surface is a
// public customer flow or a shared tool). Registering them here keeps a single
// source of truth for minPlan so isItemLocked / tests resolve them.
export const NAV_ITEMS_BY_ID = NAV_GROUPS.reduce((acc, g) => {
  g.items.forEach((it) => { acc[it.id] = it; });
  return acc;
}, {});

// Money-section consolidation: these financial modules no longer have their
// own sidebar tiles — they live as tabs inside Money (/Money?tab=…). They stay
// registered here (same pattern as qr_tableside below) so plan gating inside
// Money, the FeaturePreview route, and module tests keep resolving minPlan.
// Delivery Management console — the old Delivery Management screen is now the
// "Delivery board" view of the consolidated Orders screen (OrderManagement;
// /DeliveryManagement redirects there). The Delivery group keeps Delivery
// Zones and Riders; no sidebar tile, but the module stays registered here so
// the redirect route's gate, FeaturePreview and module tests keep resolving
// minPlan.
NAV_ITEMS_BY_ID.delivery = {
  id: 'delivery', label: 'Delivery', icon: Truck, path: 'DeliveryManagement', minPlan: 'standard',
  synonyms: ['dispatch', 'delivery management', 'orders delivery', 'delivery board'],
  description: 'Dispatch and track delivery orders assigned to your riders.',
  benefits: ['Assign orders to riders', 'Live delivery tracking', 'Status updates to customers'],
};
NAV_ITEMS_BY_ID.analytics = {
  id: 'analytics', label: 'Analytics', icon: BarChart3, path: 'Analytics', minPlan: 'standard',
  synonyms: ['insights', 'stats', 'metrics'],
  description: 'Daily orders, revenue and top items so you know how the business is doing.',
  benefits: ['Revenue & order trends', 'Top-selling items', 'Compare periods'],
};
NAV_ITEMS_BY_ID.order_sources = {
  id: 'order_sources', label: 'Order Sources', icon: ArrowRightLeft, path: 'OrderSources', minPlan: 'standard',
  synonyms: ['attribution', 'direct vs aggregator', 'commission saved', 'channels'],
  description: 'See where orders come from — direct vs aggregator — and what you keep by going direct.',
  benefits: ['Direct vs aggregator split', 'Commission-saved estimate', 'New vs returning by channel'],
};
NAV_ITEMS_BY_ID.reports = {
  id: 'reports', label: 'Reports', icon: FileText, path: 'ReportsDashboard', minPlan: 'all_in_one',
  synonyms: ['sales report', 'export', 'statements'],
  description: 'Generate and export detailed sales and operational reports.',
  benefits: ['Detailed sales reports', 'Export to CSV / PDF', 'Schedule exports'],
};
NAV_ITEMS_BY_ID.cash = {
  id: 'cash', label: 'Cash Management', icon: Wallet, path: 'CashManagement', minPlan: 'starter',
  synonyms: ['till', 'cash drawer', 'float', 'rider cash', 'cash management', 'reconciliation'],
  description: 'Track tills, floats, drops and rider cash so nothing goes missing between customer, rider and owner.',
  benefits: ['Multi-till sessions & drops', 'Rider COD float tracking', 'Immutable audit trail'],
};
NAV_ITEMS_BY_ID.day_end_history = {
  id: 'day_end_history', label: 'Day End History', icon: CalendarCheck, path: 'DayEndHistory', minPlan: 'starter',
  synonyms: ['day end', 'close out', 'z reading', 'daily close'],
  description: 'Frozen end-of-day reports: revenue, cash variance and who closed each day.',
  benefits: ['Frozen daily close-out', 'Cash variance tracking', 'Export a range to CSV'],
};
NAV_ITEMS_BY_ID.pos_overrides = {
  id: 'pos_overrides', label: 'POS Overrides', icon: ShieldAlert, path: 'POSOverrideReport', minPlan: 'all_in_one',
  synonyms: ['price override', 'manual pricing', 'pos audit', 'override report'],
  description: 'Every manual price change at the point of sale — by staff, terminal, item and shift.',
  benefits: ['Append-only override log', 'Staff / item / shift breakdown', 'Alert when value exceeds a threshold'],
};
NAV_ITEMS_BY_ID.rider_cash = {
  id: 'rider_cash', label: 'Rider Cash', icon: Wallet, path: 'RiderCashReconciliation', minPlan: 'standard',
  synonyms: ['cash reconciliation', 'rider settlement', 'float'],
  description: 'Reconcile cash riders collect against orders so your books stay accurate.',
  benefits: ['Match cash to orders', 'Rider balances at a glance', 'Clean books at day end'],
};
NAV_ITEMS_BY_ID.profit_calc = {
  id: 'profit_calc', label: 'Profit Calculator', icon: Calculator, path: 'ProfitCalculator', minPlan: 'all_in_one',
  synonyms: ['margins', 'profitability', 'costs'],
  description: 'Model margins and costs per dish to price your menu profitably.',
  benefits: ['Cost per dish', 'Margin per item', 'Smarter menu pricing'],
};
// Admin-only module (InvoiceManagement bounces vendors to their dashboard;
// admins reach it from the Admin Dashboard "Invoices" button). Kept registered
// for gating metadata only — no vendor sidebar tile.
NAV_ITEMS_BY_ID.invoicing = {
  id: 'invoicing', label: 'Invoicing', icon: ReceiptText, path: 'InvoiceManagement', minPlan: 'all_in_one',
  synonyms: ['invoices', 'accounting', 'bills'],
  description: 'Create, send and track invoices and keep your accounting in one place.',
  benefits: ['Create & send invoices', 'Track what’s paid', 'Branded invoice templates'],
};

// QR tableside ordering — CUSTOMER scans a QR at the table and orders from
// their own phone. No staff device. Standard plan (per the pricing page). The
// vendor-facing tool is the QR Designer (table QR generation); the customer
// ordering flow (CustomerMenu) is intentionally NOT gated.
NAV_ITEMS_BY_ID.qr_tableside = {
  id: 'qr_tableside',
  label: 'QR Tableside Ordering',
  icon: QrCode,
  path: 'QRCodeDesigner',
  minPlan: 'standard',
  synonyms: ['table qr', 'scan to order', 'tableside', 'dine in qr'],
  description: 'Customers scan a QR code at their table and order from their own phone — no staff device needed.',
  benefits: ['Scan-to-order at the table', 'No app download for guests', 'Orders land straight in your dashboard'],
};

// Waiter / staff ordering interface — a staff member takes orders on a device
// at the table (All-in-One). Distinct from qr_tableside (customer-driven) and
// from tables (floor-plan / table-state management).
NAV_ITEMS_BY_ID.waiter = {
  id: 'waiter',
  label: 'Waiter Ordering',
  icon: UserCog,
  path: 'WaiterInterface',
  minPlan: 'all_in_one',
  synonyms: ['staff ordering', 'waiter pad', 'server order', 'tableside staff'],
  description: 'A staff ordering pad: take orders on a device at the table with the floor plan in view.',
  benefits: ['Take orders tableside', 'Send straight to the kitchen', 'Split and transfer bills'],
};

// The public Web Menu link is appended to the Store module at render time only
// when the vendor has a slug. It opens the customer-facing web menu (the same
// surface the top bar's "View menu" opens), not the marketing landing page.
export function publicPageItem(vendorSlug) {
  if (!vendorSlug) return null;
  return {
    id: 'public_page',
    label: 'Web Menu',
    icon: ExternalLink,
    href: `/WebMenu?slug=${encodeURIComponent(vendorSlug)}`,
    minPlan: 'starter',
    synonyms: ['storefront', 'public menu', 'public page', 'link'],
    external: true,
  };
}