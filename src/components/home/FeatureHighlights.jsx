import React from 'react';
import { Link } from 'react-router-dom';
import { Smartphone, TabletSmartphone, QrCode, Palette, MessageCircle, DollarSign, ArrowRight } from 'lucide-react';
import { PUBLIC_PLANS, planForGridFeature, PLAN_BADGE_META, formatPKR } from '@/lib/plans';
import { FEATURES } from '@/lib/featuresCatalog';

const IMG_ORDERING = 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/cdee0fed2_generated_e5403e70.jpg';
const IMG_POS = 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/c71f7dd42_generated_ca4094dd.jpg';

// The two lead features get full editorial spreads; the other four sit in a card grid.
const SPREADS = [
  {
    title: 'Online Ordering',
    description: 'Accept orders for pickup, delivery, and dine-in with real-time tracking and WhatsApp checkout built right in.',
    image: IMG_ORDERING,
    alt: 'Cafe table with phone and pastries',
  },
  {
    title: 'POS System',
    description: 'Ring up sales at the counter with a fast point-of-sale terminal, barcode scanning, and receipt printing built in.',
    image: IMG_POS,
    alt: 'Restaurant owner at counter with POS terminal',
  },
];

const CARDS = [
  { icon: Smartphone, color: '#0E7A46', title: 'Branded Website & App', description: 'Your own branded ordering website plus an installable mobile app (PWA) — works offline, feels native, carries your brand.' },
  { icon: Palette, color: '#2C6B4F', title: 'Design Studio', description: 'Colors, fonts, layouts, and templates you control — design your mobile app yourself and update it in seconds. Make the menu yours without touching a line of code.' },
  { icon: MessageCircle, color: '#0E7A46', title: 'WhatsApp Ordering', description: 'Customers browse your menu, place their order, and check out entirely over WhatsApp — no app download needed.' },
  { icon: DollarSign, color: '#2C6B4F', title: 'Zero Commission', description: '0% commission on every order — payments go straight to your own Square account.' },
];

const BIG_BLOCKS = [
  { icon: Smartphone, color: '#046A38', title: 'Mobile App (PWA)', description: 'A branded app customers install from your ordering link — works offline, feels native, and carries your brand everywhere they go.' },
  { icon: TabletSmartphone, color: '#16A36A', title: 'iOS/Android App', description: 'Publish real native apps to the Apple App Store and Google Play under your restaurant name, with your logo and your colors.' },
  { icon: QrCode, color: '#0E7A46', title: 'TableSide Ordering', description: 'A QR code on every table — guests browse, order, and pay from their phone without waiting for a server.' },
];

const DOT_COLORS = { starter: '#9ca3af', allinone: '#16A36A' };

function PlanTag({ title }) {
  const plan = planForGridFeature(title);
  const href = plan ? `#plan-${plan.id}` : '#pricing';
  const label = plan ? PLAN_BADGE_META[plan.id].label : 'See plans';
  return (
    <a href={href} className="tier" aria-label={`Included from the ${plan ? plan.name : 'pricing'} plan`}>
      <i style={{ background: plan ? (DOT_COLORS[plan.id] || '#046A38') : '#CBD8D0' }} />
      {label}
    </a>
  );
}

export default function FeatureHighlights({ platformSettings }) {
  const featuresTitle = platformSettings?.features_section_title || 'Everything you need to run your restaurant';
  const minPrice = PUBLIC_PLANS[0].annualTotal;

  // Everything else from the shared catalog that isn't already spotlighted in the
  // spreads / big blocks / cards above — so the main landing showcases the FULL
  // product, not just the nine highlights. Catalog-driven, so it stays in sync
  // with the /Features page automatically.
  const SHOWN_ABOVE = new Set([
    'Online Ordering', 'POS System', 'Square POS Integration',
    'Branded Website & App', 'Mobile App (PWA)', 'iOS/Android App',
    'Design Studio', 'WhatsApp Ordering', 'Zero Commission', 'TableSide Ordering',
  ]);
  // Pakistan localisation: the shared catalog still carries some Canada-era wording.
  const PK_DESC = {
    'Integrations': 'WhatsApp, Google Maps, Google Drive and Firebase push notifications — plus local payment rails (JazzCash, EasyPaisa, Raast).',
  };
  const moreFeatures = FEATURES
    .filter((f) => !SHOWN_ABOVE.has(f.title))
    .map((f) => ({ ...f, description: PK_DESC[f.title] || f.description }));

  return (
    <section id="features" className="feat">
      <h2 className="sech">{featuresTitle}</h2>
      <p className="sub-line">
        Choose the plan that fits — from {formatPKR(minPrice)}/year.{' '}
        <a href="#pricing">Compare all plans →</a>
      </p>
      <div className="legend">
        <span style={{ fontWeight: 700 }}>Lowest plan that includes each feature:</span>
        <span className="i"><i style={{ background: '#9ca3af' }} />Orderz Light</span>
        <span className="i"><i style={{ background: '#16A36A' }} />All-in-One</span>
      </div>

      <div className="bigblocks">
        {BIG_BLOCKS.map((b) => {
          const Icon = b.icon;
          return (
            <div className="block" key={b.title}>
              <div className="bicon" style={{ background: b.color }}><Icon strokeWidth={1.8} /></div>
              <h4>{b.title}</h4>
              <p>{b.description}</p>
              <PlanTag title={b.title} />
            </div>
          );
        })}
      </div>

      {SPREADS.map((s, i) => (
        <div key={s.title} className={`spread ${i % 2 ? 'rev' : ''}`}>
          <div className="txt">
            <div className="num">{String(i + 1).padStart(2, '0')}</div>
            <h4>{s.title}</h4>
            <p>{s.description}</p>
            <div style={{ marginTop: 16 }}><PlanTag title={s.title} /></div>
          </div>
          <img src={s.image} alt={s.alt} />
        </div>
      ))}

      <div className="grid6">
        {CARDS.map((c) => {
          const Icon = c.icon;
          return (
            <div className="card" key={c.title}>
              <Icon style={{ color: c.color }} strokeWidth={1.6} />
              <h5>{c.title}</h5>
              <p>{c.description}</p>
              <PlanTag title={c.title} />
            </div>
          );
        })}
      </div>

      <div className="grid6">
        {moreFeatures.map((f) => {
          const Icon = f.icon;
          return (
            <div className="card" key={f.title}>
              <Icon style={{ color: '#0E7A46' }} strokeWidth={1.6} />
              <h5>{f.title}</h5>
              <p>{f.description}</p>
              <PlanTag title={f.title} />
            </div>
          );
        })}
      </div>

      <Link to="/Features" className="btn more">
        See all {FEATURES.length} features <ArrowRight className="w-4 h-4" />
      </Link>
    </section>
  );
}