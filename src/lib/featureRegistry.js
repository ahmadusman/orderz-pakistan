// Single source of truth for every toggleable module. Nothing else defines a
// feature's flag key: MODULE_ADMIN_FLAG below is DERIVED from this array, and
// src/lib/vendorNav.js re-exports it instead of hand-listing keys. Adding a
// module here is the only edit needed.
//
// flagKey = `${id}_enabled`, except the three legacy aliases whose keys are
// already live in PlatformSettings.feature_flags / vendor_feature_overrides
// (pos, kitchen, tables) — renaming them would silently switch those vendors
// back on. base44/shared/planGating.ts derives the identical map from
// MODULE_MIN_PLAN using the same rule (tests/planGating.test.js asserts parity).
//
// core modules (dashboard, orders, menu_items, settings) can never be
// admin-disabled: nobody gets locked out of their own store. toggleable = !core.
// defaultEnabled is implicitly true everywhere (today's "flag !== false" rule).

import {
  LayoutDashboard, ShoppingBag, ChefHat, Receipt, Grid2x2, ListOrdered,
  Menu as MenuIcon, Package, Users, Star, Gift, MessageSquare,
  MapPin, Truck, Bike, Wallet, Tag, MessageCircle, Tablet,
  BarChart3, FileText, ReceiptText, Calculator, UserCog,
  Palette, Smartphone, QrCode, Globe, CreditCard, Printer, Settings,
  CalendarCheck, ArrowRightLeft, ShieldAlert,
} from 'lucide-react';

export const FEATURE_REGISTRY = [
  // ── Today ────────────────────────────────────────────────────────────────
  { id: 'dashboard', flagKey: 'dashboard_enabled', label: 'Dashboard', icon: LayoutDashboard, group: 'today', minPlan: 'starter', core: true, toggleable: false, routeGated: false, serverGate: false, description: 'The vendor home: today’s numbers, live orders and shortcuts.' },
  { id: 'orders', flagKey: 'orders_enabled', label: 'Orders', icon: ShoppingBag, group: 'today', minPlan: 'starter', core: true, toggleable: false, routeGated: false, serverGate: false, description: 'Live order board with sound alerts and status control.' },
  { id: 'pending_payments', flagKey: 'pending_payments_enabled', label: 'Pending Payments', icon: Wallet, group: 'today', minPlan: 'starter', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Confirm the bank and wallet transfers customers say they have sent.' },
  { id: 'kitchen', flagKey: 'kitchen_display_enabled', label: 'Kitchen Display', icon: ChefHat, group: 'today', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Live kitchen screen that routes tickets to the right station.' },
  { id: 'pos', flagKey: 'pos_system_enabled', label: 'Point of Sale', icon: Receipt, group: 'today', minPlan: 'starter', core: false, toggleable: true, routeGated: false, serverGate: true, description: 'Ring up counter, table and kiosk sales from one screen.' },
  { id: 'tables', flagKey: 'table_management_enabled', label: 'Tables & Floor', icon: Grid2x2, group: 'today', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Visual floor plan, live table status and reservations.' },
  { id: 'token', flagKey: 'token_enabled', label: 'Token Queue', icon: ListOrdered, group: 'today', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: true, serverGate: true, description: 'Numbered tokens and a live calling queue for pickup and kiosk orders.' },
  { id: 'qr_tableside', flagKey: 'qr_tableside_enabled', label: 'QR Tableside Ordering', icon: QrCode, group: 'today', minPlan: 'standard', core: false, toggleable: true, routeGated: false, serverGate: true, description: 'Customers scan a QR at the table and order from their own phone.' },
  { id: 'waiter', flagKey: 'waiter_enabled', label: 'Waiter Ordering', icon: UserCog, group: 'today', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: false, serverGate: true, description: 'Staff ordering pad: take orders at the table with the floor plan in view.' },
  { id: 'kiosk', flagKey: 'kiosk_enabled', label: 'Kiosk & QR Ordering', icon: Tablet, group: 'today', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: true, serverGate: true, description: 'Turn any tablet into a self-service kiosk customers order from.' },

  // ── Menu ─────────────────────────────────────────────────────────────────
  { id: 'menu_items', flagKey: 'menu_items_enabled', label: 'Menu Items', icon: MenuIcon, group: 'menu', minPlan: 'starter', core: true, toggleable: false, routeGated: false, serverGate: false, description: 'Products, categories, prices and availability.' },
  { id: 'inventory', flagKey: 'inventory_enabled', label: 'Inventory', icon: Package, group: 'menu', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Track ingredient stock, reorder points and low-stock alerts.' },

  // ── Customers ────────────────────────────────────────────────────────────
  { id: 'crm', flagKey: 'crm_enabled', label: 'CRM', icon: Users, group: 'customers', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Customer book with order history, spend and contact details.' },
  { id: 'loyalty', flagKey: 'loyalty_enabled', label: 'Loyalty', icon: Star, group: 'customers', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: true, description: 'Points-based loyalty program that turns guests into regulars.' },
  { id: 'gift_cards', flagKey: 'gift_cards_enabled', label: 'Gift Cards', icon: Gift, group: 'customers', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: true, description: 'Sell and redeem digital gift cards.' },
  { id: 'credit', flagKey: 'credit_enabled', label: 'Udhaar / Credit', icon: Wallet, group: 'customers', minPlan: 'starter', core: false, toggleable: true, routeGated: true, serverGate: true, description: 'Sell on credit, track each customer balance and collect payments later.' },
  { id: 'reviews', flagKey: 'reviews_enabled', label: 'Reviews & Ratings', icon: MessageSquare, group: 'customers', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: true, description: 'Collect and respond to customer reviews and ratings.' },

  // ── Delivery ─────────────────────────────────────────────────────────────
  { id: 'delivery', flagKey: 'delivery_enabled', label: 'Delivery', icon: Truck, group: 'delivery', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Dispatch and track delivery orders assigned to your riders.' },
  { id: 'delivery_zones', flagKey: 'delivery_zones_enabled', label: 'Delivery Zones', icon: MapPin, group: 'delivery', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Draw delivery zones and set fees.' },
  { id: 'riders', flagKey: 'riders_enabled', label: 'Riders', icon: Bike, group: 'delivery', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Rider flow for accepting orders, navigating and collecting cash.' },
  { id: 'rider_cash', flagKey: 'rider_cash_enabled', label: 'Rider Cash', icon: Wallet, group: 'delivery', minPlan: 'standard', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Reconcile cash riders collect against orders.' },

  // ── Marketing ────────────────────────────────────────────────────────────
  { id: 'coupons', flagKey: 'coupons_enabled', label: 'Coupons & Promos', icon: Tag, group: 'marketing', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: true, description: 'Promo codes and discounts to drive orders.' },
  { id: 'whatsapp_campaigns', flagKey: 'whatsapp_campaigns_enabled', label: 'WhatsApp Campaigns', icon: MessageCircle, group: 'marketing', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Broadcast WhatsApp campaigns with targeting and scheduling.' },

  // ── Business ─────────────────────────────────────────────────────────────
  { id: 'money', flagKey: 'money_enabled', label: 'Money', icon: Wallet, group: 'business', minPlan: 'starter', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Today’s numbers, tills, day end, insights and audits in one place.' },
  { id: 'cash', flagKey: 'cash_enabled', label: 'Cash Management', icon: Wallet, group: 'business', minPlan: 'starter', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Tills, floats, drops and rider cash.' },
  { id: 'day_end_history', flagKey: 'day_end_history_enabled', label: 'Day End History', icon: CalendarCheck, group: 'business', minPlan: 'starter', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Frozen end-of-day reports with cash variance.' },
  { id: 'analytics', flagKey: 'analytics_enabled', label: 'Analytics', icon: BarChart3, group: 'business', minPlan: 'standard', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Daily orders, revenue and top items.' },
  { id: 'order_sources', flagKey: 'order_sources_enabled', label: 'Order Sources', icon: ArrowRightLeft, group: 'business', minPlan: 'standard', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Direct vs aggregator split and commission saved.' },
  { id: 'reports', flagKey: 'reports_enabled', label: 'Reports', icon: FileText, group: 'business', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Detailed sales and operational reports.' },
  { id: 'pos_overrides', flagKey: 'pos_overrides_enabled', label: 'POS Overrides', icon: ShieldAlert, group: 'business', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Every manual price change at the point of sale.' },
  { id: 'profit_calc', flagKey: 'profit_calc_enabled', label: 'Profit Calculator', icon: Calculator, group: 'business', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Model margins and costs per dish.' },
  { id: 'invoicing', flagKey: 'invoicing_enabled', label: 'Invoicing', icon: ReceiptText, group: 'business', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Create, send and track invoices.' },
  { id: 'staff', flagKey: 'staff_enabled', label: 'Staff & Roles', icon: UserCog, group: 'business', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Staff profiles, roles and access control.' },

  // ── Setup ────────────────────────────────────────────────────────────────
  { id: 'design_studio', flagKey: 'design_studio_enabled', label: 'Design Studio', icon: Palette, group: 'setup', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Colours, layout, fonts and banners without code.' },
  { id: 'pwa', flagKey: 'pwa_enabled', label: 'PWA App', icon: Smartphone, group: 'setup', minPlan: 'standard', core: false, toggleable: true, routeGated: true, serverGate: false, description: 'Installable mobile app from the same menu.' },
  { id: 'qr_designer', flagKey: 'qr_designer_enabled', label: 'QR Designer', icon: QrCode, group: 'setup', minPlan: 'starter', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Branded QR codes and posters.' },
  { id: 'website_channels', flagKey: 'website_channels_enabled', label: 'Integrations & Channels', icon: Globe, group: 'setup', minPlan: 'standard', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Embed the menu, connect a domain, push to Google Maps.' },
  { id: 'card_terminals', flagKey: 'card_terminals_enabled', label: 'Card Terminals', icon: CreditCard, group: 'setup', minPlan: 'all_in_one', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Card terminals and PIN pads for in-person payments.' },
  { id: 'printers', flagKey: 'printers_enabled', label: 'Printers', icon: Printer, group: 'setup', minPlan: 'starter', core: false, toggleable: true, routeGated: false, serverGate: false, description: 'Thermal printers for kitchen tickets and receipts.' },
  { id: 'settings', flagKey: 'settings_enabled', label: 'Settings', icon: Settings, group: 'setup', minPlan: 'starter', core: true, toggleable: false, routeGated: false, serverGate: false, description: 'Store profile, hours, payments and tax settings.' },
];

export const FEATURE_BY_ID = FEATURE_REGISTRY.reduce((acc, f) => {
  acc[f.id] = f;
  return acc;
}, {});

// moduleId -> PlatformSettings.feature_flags key. Derived — never hand-listed.
// Core modules are excluded on purpose: they have no flag, so nothing can turn
// the app's own furniture off for a vendor.
export const MODULE_ADMIN_FLAG = FEATURE_REGISTRY.reduce((acc, f) => {
  if (f.toggleable) acc[f.id] = f.flagKey;
  return acc;
}, {});