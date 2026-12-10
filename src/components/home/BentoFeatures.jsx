import React from 'react';
import { motion } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import {
  ShoppingBag, CreditCard, ChefHat, Users, Smartphone, Palette,
  BarChart3, Gift, Truck, MapPin, Boxes, UserCog, Megaphone,
  Tag, MessageSquare, Receipt, QrCode, Layout as LayoutIcon,
  Wallet, Settings, ArrowRight
} from 'lucide-react';
import { PLANS, planForGridFeature, PLAN_BADGE_META } from '@/lib/plans';

const ROWS = [
  {
    bigOnRight: true,
    big: {
      icon: CreditCard,
      title: 'POS System',
      description: 'Ring up sales at the counter with a fast point-of-sale terminal, barcode scanning, and receipt printing built in.',
      gradient: 'from-emerald-500 to-teal-600'
    },
    smalls: [
      { icon: ChefHat, title: 'Kitchen Display', description: 'Route tickets to kitchen sections and track prep in real-time.', gradient: 'from-emerald-400 to-green-500' },
      { icon: Smartphone, title: 'Kiosk Ordering', description: 'Self-service kiosk lets customers place and pay for their own orders.', gradient: 'from-teal-400 to-emerald-500' },
      { icon: Users, title: 'TableSide Ordering', description: 'QR tableside ordering lets diners order and pay from their table.', gradient: 'from-green-400 to-teal-500' },
      { icon: Gift, title: 'Gift Cards', description: 'Issue, track, and redeem digital gift cards at checkout.', gradient: 'from-emerald-400 to-cyan-500' }
    ]
  },
  {
    bigOnRight: false,
    big: {
      icon: Smartphone,
      title: 'Mobile App (PWA)',
      description: 'Customers install your branded app on any phone — works offline, feels native, and push notifications keep them coming back.',
      gradient: 'from-purple-600 to-indigo-600'
    },
    smalls: [
      { icon: Palette, title: 'Design Studio', description: 'Customize colors, fonts, layouts, banners, and branding.', gradient: 'from-purple-500 to-violet-600' },
      { icon: Smartphone, title: 'iOS/Android App', description: 'Native apps published to the Apple App Store and Google Play.', gradient: 'from-indigo-500 to-purple-600' },
      { icon: Tag, title: 'Token Management', description: 'Auto-generate order tokens with a live queue display.', gradient: 'from-violet-500 to-indigo-500' },
      { icon: QrCode, title: 'Digital Menu & QR', description: 'Beautiful QR-code menus customers scan to order instantly.', gradient: 'from-purple-400 to-indigo-500' }
    ]
  },
  {
    bigOnRight: true,
    big: {
      icon: ShoppingBag,
      title: 'Online Ordering',
      description: 'Accept online orders for pickup, delivery, and dine-in with real-time tracking and WhatsApp checkout built right in.',
      gradient: 'from-blue-600 to-cyan-500'
    },
    smalls: [
      { icon: Truck, title: 'Delivery Management', description: 'Assign riders, track deliveries live, and calculate fees.', gradient: 'from-blue-500 to-cyan-500' },
      { icon: MapPin, title: 'Delivery Zone', description: 'Define delivery areas by radius or custom polygon.', gradient: 'from-cyan-500 to-blue-500' },
      { icon: Settings, title: 'Integrations', description: 'WhatsApp Business API, Square, Google Maps, and more.', gradient: 'from-sky-500 to-cyan-500' },
      { icon: Wallet, title: 'Rider Cash', description: 'Track cash collected by riders and reconcile against orders.', gradient: 'from-blue-400 to-sky-500' }
    ]
  },
  {
    bigOnRight: false,
    big: {
      icon: Users,
      title: 'Customer CRM',
      description: 'Build customer profiles, track order history, and grow repeat business with a customer database you fully own and control.',
      gradient: 'from-rose-500 to-pink-600'
    },
    smalls: [
      { icon: Gift, title: 'Loyalty Program', description: 'Reward repeat customers with points and redeemable rewards.', gradient: 'from-rose-400 to-pink-500' },
      { icon: Megaphone, title: 'Marketing', description: 'Run WhatsApp campaigns and promotions to drive repeat orders.', gradient: 'from-pink-500 to-rose-500' },
      { icon: Tag, title: 'Coupons & Promo', description: 'Create discount codes and limited-time promotions.', gradient: 'from-fuchsia-500 to-pink-500' },
      { icon: MessageSquare, title: 'Customer Reviews', description: 'Collect ratings and reviews to build trust.', gradient: 'from-rose-400 to-fuchsia-500' }
    ]
  },
  {
    bigOnRight: true,
    big: {
      icon: LayoutIcon,
      title: 'Vendor Dashboard',
      description: 'Manage your entire restaurant from one unified dashboard — orders, menu, staff, delivery, analytics, and more, all in one place.',
      gradient: 'from-slate-700 to-slate-900'
    },
    smalls: [
      { icon: BarChart3, title: 'Analytics & Reports', description: 'Detailed insights into sales, popular items, and peak hours.', gradient: 'from-slate-600 to-gray-700' },
      { icon: UserCog, title: 'Staff Management', description: 'Manage staff roles, shifts, GPS clock-in, and payroll.', gradient: 'from-gray-600 to-slate-700' },
      { icon: Boxes, title: 'Inventory', description: 'Track stock levels, get low-stock alerts, and auto-generate POs.', gradient: 'from-slate-500 to-gray-600' },
      { icon: Receipt, title: 'Invoicing', description: 'Generate invoices, track income, and export financial reports.', gradient: 'from-zinc-600 to-slate-700' }
    ]
  }
];

const PRIORITY_TILES = ['POS System', 'Online Ordering', 'Mobile App (PWA)', 'Design Studio'];

function PlanBadge({ title, small }) {
  const plan = planForGridFeature(title);
  const href = plan ? `#plan-${plan.id}` : '#pricing';
  const meta = plan ? PLAN_BADGE_META[plan.id] : null;
  const label = plan ? meta.label : 'See plans';
  const dotClass = plan ? meta.dot : 'bg-gray-300';
  const textClass = plan ? meta.text : 'text-gray-500';
  return (
    <a
      href={href}
      aria-label={`Included from the ${plan ? plan.name : 'pricing'} plan`}
      className={`absolute ${small ? 'top-2 right-2 px-1.5 py-0.5 text-[9px]' : 'top-4 right-4 px-2 py-1 text-[10px]'} z-20 inline-flex items-center gap-1 font-bold rounded-full bg-white/90 shadow-sm hover:bg-white hover:scale-105 transition`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
      <span className={textClass}>{label}</span>
    </a>
  );
}

function BentoRow({ row, rowIndex }) {
  const BigIcon = row.big.icon;
  const featuredBig = PRIORITY_TILES.includes(row.big.title);

  const bigBlock = (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ delay: rowIndex * 0.05, duration: 0.4 }}
      className={`relative overflow-hidden rounded-3xl ${featuredBig ? 'bg-blue-50' : 'bg-white'} border border-slate-200 p-8 lg:p-10 flex flex-col justify-center shadow-sm group hover:border-blue-600 hover:shadow-md transition-all duration-150`}
    >
      <PlanBadge title={row.big.title} />
      <div className={`w-16 h-16 ${featuredBig ? 'bg-white' : 'bg-blue-50'} rounded-2xl flex items-center justify-center relative z-10 group-hover:scale-110 transition-transform`}>
        <BigIcon className="w-10 h-10 text-blue-600" />
      </div>
      <div className="relative z-10 mt-4">
        <h3 className="text-xl md:text-2xl font-bold text-slate-900 mb-2">{row.big.title}</h3>
        <p className="text-slate-600 text-sm md:text-base leading-relaxed max-w-md">{row.big.description}</p>
      </div>
    </motion.div>
  );

  const smallsBlock = (
    <div className="flex flex-col justify-center h-full">
      <div className="grid grid-cols-2 gap-4">
        {row.smalls.map((f, i) => {
          const Icon = f.icon;
          const featuredSmall = PRIORITY_TILES.includes(f.title);
          return (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: (rowIndex * 0.05) + (i * 0.04), duration: 0.35 }}
              className={`group relative overflow-hidden rounded-2xl ${featuredSmall ? 'bg-blue-50' : 'bg-white'} border border-slate-200 p-6 flex flex-col shadow-sm hover:border-blue-600 hover:shadow-md transition-all duration-150`}
            >
              <PlanBadge title={f.title} small />
              <div className={`w-10 h-10 lg:w-11 lg:h-11 ${featuredSmall ? 'bg-white' : 'bg-blue-50'} rounded-xl flex items-center justify-center relative z-10 group-hover:scale-110 transition-transform`}>
                <Icon className="w-5 h-5 text-blue-600" />
              </div>
              <div className="relative z-10 mt-4">
                <h3 className="text-xs lg:text-sm font-bold text-slate-900 mb-2 leading-tight">{f.title}</h3>
                <p className="text-slate-600 text-[10px] lg:text-xs leading-snug">{f.description}</p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="grid lg:grid-cols-5 gap-4 items-stretch">
      <div className={`lg:col-span-3 ${row.bigOnRight ? 'lg:order-2' : 'lg:order-1'}`}>
        {bigBlock}
      </div>
      <div className={`lg:col-span-2 ${row.bigOnRight ? 'lg:order-1' : 'lg:order-2'}`}>
        {smallsBlock}
      </div>
    </div>
  );
}

export default function BentoFeatures({ platformSettings }) {
  const featuresTitle = platformSettings?.features_section_title || 'Everything you need to run your restaurant';
  const minPrice = PLANS[0].priceMonthlyAnnual;

  return (
    <section id="features" className="py-20 px-6 bg-gradient-to-br from-slate-50 via-white to-blue-50 relative overflow-hidden">
      <div className="absolute inset-0 opacity-40 pointer-events-none">
        <div className="absolute top-10 left-5 w-96 h-96 bg-blue-200/40 rounded-full blur-3xl" />
        <div className="absolute bottom-10 right-5 w-96 h-96 bg-indigo-200/40 rounded-full blur-3xl" />
      </div>

      <div className="max-w-7xl mx-auto relative z-10">
        <div className="text-center mb-10">
          <Badge className="mb-4 bg-blue-100 text-blue-600 border border-blue-200">Features</Badge>
          <h2 className="text-4xl md:text-5xl font-bold mb-3 text-slate-900">{featuresTitle}</h2>
          <p className="text-lg text-gray-500 max-w-2xl mx-auto">
            Choose the plan that fits — from CAD${minPrice}/month, billed yearly.
          </p>
          <a href="#pricing" className="inline-flex items-center gap-1 mt-3 text-blue-600 font-semibold hover:text-blue-700">
            Compare all plans <ArrowRight className="w-4 h-4" />
          </a>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 mb-8 text-xs text-gray-500">
          <span className="font-semibold text-gray-600">Lowest plan that includes each feature:</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-gray-400" />Starter</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-500" />Standard</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />All-in-One</span>
        </div>

        <div className="space-y-4">
          {ROWS.map((row, i) => (
            <BentoRow key={i} row={row} rowIndex={i} />
          ))}
        </div>
      </div>
    </section>
  );
}