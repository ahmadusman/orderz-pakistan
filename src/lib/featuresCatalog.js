import {
  ShoppingBag, CreditCard, ChefHat, Users, Smartphone, Palette,
  BarChart3, Gift, Truck, MapPin, Boxes, UserCog, Megaphone,
  Tag, Settings, Wallet, QrCode, MessageSquare, Receipt, Landmark,
  Layout as LayoutIcon
} from 'lucide-react';

// Single source of truth for the complete OrderFlow feature catalog.
// The /Features page renders every entry; the home page renders a curated
// six-tile subset (FeatureHighlights) and links to /Features for the full list.
// Any feature removed from the home page must exist here so nothing
// becomes unfindable.
export const FEATURES = [
  { icon: ShoppingBag, title: 'Online Ordering', description: 'Accept online orders for pickup, delivery, and dine-in with real-time tracking and WhatsApp checkout.' },
  { icon: CreditCard, title: 'Square POS Integration', description: 'Ring up sales at the counter with a fast point-of-sale terminal and barcode scanning.' },
  { icon: ChefHat, title: 'Kitchen Display', description: 'Route tickets to the right kitchen sections and track preparation status in real-time.' },
  { icon: Users, title: 'Table Management', description: 'Manage tables, assign staff, and turn tables faster with live status tracking.' },
  { icon: QrCode, title: 'TableSide Ordering', description: 'QR tableside ordering lets diners browse the menu, order, and pay right from their table.' },
  { icon: Smartphone, title: 'Mobile App (PWA)', description: 'Customers install your branded app on any phone—works offline and feels native.' },
  { icon: Smartphone, title: 'iOS/Android App', description: 'Publish native apps to the Apple App Store and Google Play under your own brand.' },
  { icon: Palette, title: 'Design Studio', description: 'Customize colors, fonts, layouts, banners, and branding to match your identity.' },
  { icon: LayoutIcon, title: 'Vendor Dashboard', description: 'Manage your entire restaurant from one unified dashboard—orders, menu, staff, delivery, and analytics.' },
  { icon: BarChart3, title: 'Analytics & Reports', description: 'Detailed insights into sales, popular items, peak hours, and customer behavior.' },
  { icon: Users, title: 'Customer CRM', description: 'Build customer profiles, track order history, and grow repeat business.' },
  { icon: Gift, title: 'Loyalty Program', description: 'Reward repeat customers with points, tiers, and redeemable rewards.' },
  { icon: Truck, title: 'Delivery Management', description: 'Assign riders, track deliveries live, and calculate fees by distance or zone.' },
  { icon: MapPin, title: 'Delivery Zones', description: 'Define delivery areas by radius or custom polygon with dynamic fee rules.' },
  { icon: Boxes, title: 'Inventory Management', description: 'Track stock levels, get low-stock alerts, and auto-generate purchase orders.' },
  { icon: UserCog, title: 'Staff Management', description: 'Manage staff roles, shifts, GPS clock-in attendance, and payroll.' },
  { icon: Megaphone, title: 'Marketing', description: 'Run WhatsApp campaigns, coupons, and promotions to drive repeat orders.' },
  { icon: Tag, title: 'Coupons & Promos', description: 'Create discount codes, percentage deals, and limited-time promotions.' },
  { icon: Settings, title: 'Integrations', description: 'WhatsApp Business API, Square, Google Maps, Google Drive, and more.' },
  { icon: Wallet, title: 'Rider Cash Reconciliation', description: 'Track cash collected by riders and reconcile against orders effortlessly.' },
  { icon: QrCode, title: 'Digital Menu & QR', description: 'Beautiful QR-code menus customers scan to browse and order instantly.' },
  { icon: MessageSquare, title: 'Customer Reviews', description: 'Collect ratings and reviews to build trust and improve your service.' },
  { icon: Receipt, title: 'Invoicing & Accounting', description: 'Generate invoices, track income and expenses, and export financial reports.' },
  { icon: Landmark, title: 'FBR-Integrated POS & Tax Invoicing', description: 'Real-time, FBR-certified digital invoicing built into the POS — each vendor files under its own credentials. Provincial tax authorities supported too (PRA Punjab, with SRB, KPRA and BRA to follow).' },
  { icon: Smartphone, title: 'Kiosk Ordering', description: 'Self-service kiosk mode lets customers place their own orders and pay on-screen.' },
  { icon: Tag, title: 'Token Management & Display', description: 'Auto-generate order tokens and show a live queue display for pickup and counter orders.' },
  { icon: Gift, title: 'Gift Cards', description: 'Issue, track, and redeem digital gift cards customers apply at checkout for instant value.' }
];