import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, X, ArrowRight, Menu as MenuIcon, Clock, Link2, ClipboardList, Rocket } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import CountdownTimer from '@/components/home/CountdownTimer';
import FaqAccordion from '@/components/home/ClassicFaqAccordion';
import PricingCards from '@/components/home/PricingCards';
import MigrationDemoForm from '@/components/home/MigrationDemoForm';
import { createPageUrl } from '@/utils';

const SHUTDOWN_DATE = '2027-04-01T00:00:00Z';
const OG_IMAGE = 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/b5b0d445f_generated_image.png';

const MIGRATION_FAQS = [
  { question: 'Will I lose my menu?', answer: 'No. We import your full menu — categories, items, sizes, add-ons and prices — directly from your GloriaFood link. You review everything before going live, so your menu, your prices and your branding are rebuilt exactly.' },
  { question: 'Do I need a developer?', answer: 'No. Send us your GloriaFood link, we build the menu, and you go live from your dashboard. No code and no setup fees.' },
  { question: 'What happens to my existing customers?', answer: 'Your GloriaFood page goes offline in April 2027, so your customers will need your new OrderFlow link or QR code. We help you share the new link, and your customer data lives in your own CRM — not on a third-party marketplace.' },
  { question: 'Can I keep my domain?', answer: 'Yes. You can point a custom domain at your OrderFlow menu, or use a free orderz.online subdomain. Yearly plans include a free custom domain name.' },
  { question: 'How long does it take?', answer: 'Most menus are rebuilt and ready for you to review within 24 hours of you sending your GloriaFood link.' },
  { question: 'What does it cost?', answer: 'Migration is free. After that, OrderFlow plans start at Rs 15,000/year (Orderz Light) or Rs 5,000/month (All-in-One), with 0% commission on orders. See the plans below.' },
  { question: 'What if I want to leave later?', answer: 'Your data is yours. You can export your menu and customer data at any time. We do not lock you in — a menu export is always available to you.' },
  { question: 'Is there a free trial?', answer: 'Yes. Every plan starts with a 30-day free trial and no credit card is required.' },
];

// Comparison data — only GloriaFood capabilities that are publicly documented.
// 'yes' / 'no' render icons; 'text' renders a neutral label so we never overstate.
const COMPARISON = [
  { feature: 'Online ordering', gf: { type: 'yes' }, of: { type: 'yes' } },
  { feature: 'Own branded app (PWA)', gf: { type: 'text', text: 'Web ordering widget' }, of: { type: 'yes' } },
  { feature: 'POS system', gf: { type: 'no' }, of: { type: 'yes' } },
  { feature: 'Kitchen display', gf: { type: 'no' }, of: { type: 'yes' } },
  { feature: 'WhatsApp ordering', gf: { type: 'no' }, of: { type: 'yes' } },
  { feature: 'QR table ordering', gf: { type: 'text', text: 'Menu QR link' }, of: { type: 'yes' } },
  { feature: 'Loyalty programme', gf: { type: 'no' }, of: { type: 'yes' } },
  { feature: 'Gift cards', gf: { type: 'no' }, of: { type: 'yes' } },
  { feature: 'Customer CRM', gf: { type: 'text', text: 'Customer data on orders' }, of: { type: 'text', text: 'Full CRM + segments' } },
  { feature: 'Delivery management', gf: { type: 'no' }, of: { type: 'yes' } },
  { feature: 'Marketing tools', gf: { type: 'text', text: 'Promo codes' }, of: { type: 'text', text: 'WhatsApp campaigns + promos' } },
  { feature: 'Commission on orders', gf: { type: 'text', text: '0%' }, of: { type: 'text', text: '0%' } },
  { feature: 'Payments paid to', gf: { type: 'text', text: 'Your own gateway' }, of: { type: 'text', text: 'Your own Square account' } },
  { feature: 'Available after April 2027', gf: { type: 'no' }, of: { type: 'yes' } },
];

function detectMarket() {
  try { const s = localStorage.getItem('of_market'); if (s === 'CA' || s === 'PK') return s; } catch {}
  try {
    const lang = (navigator.language || (navigator.languages && navigator.languages[0]) || '').toUpperCase();
    if (lang.includes('PK') || lang.includes('UR')) return 'PK';
    if (lang.includes('CA')) return 'CA';
  } catch {}
  return 'CA';
}

function setMeta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', content);
}

function Cell({ value }) {
  if (value.type === 'yes') return <Check className="w-5 h-5 text-blue-600 mx-auto" aria-label="Yes" />;
  if (value.type === 'no') return <X className="w-5 h-5 text-slate-400 mx-auto" aria-label="No" />;
  return <span className="text-slate-600 text-sm text-center block">{value.text}</span>;
}

export default function GloriaFoodAlternative() {
  const [billingCycle, setBillingCycle] = useState('yearly');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [restaurant, setRestaurant] = useState('');
  const [ref, setRef] = useState('');
  const [market] = useState(detectMarket);

  const countdownRef = useRef(null);
  const comparisonRef = useRef(null);
  const seenCountdown = useRef(false);
  const seenComparison = useRef(false);

  const currency = 'PKR ';

  // SEO + campaign capture (runs once)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const utm = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach((k) => {
      const v = params.get(k);
      if (v) utm[k] = v;
    });
    const refVal = params.get('ref');
    const restaurantVal = params.get('restaurant');

    try {
      if (Object.keys(utm).length) localStorage.setItem('of_utm', JSON.stringify(utm));
      if (refVal) localStorage.setItem('of_ref', refVal);
    } catch {}
    if (restaurantVal) setRestaurant(restaurantVal);
    if (refVal) setRef(refVal);

    // SEO meta
    document.title = 'GloriaFood Alternative — Migrate Free Before April 2027 | OrderFlow';
    const desc = 'GloriaFood shuts down April 2027. OrderFlow migrates your entire menu for free in 24 hours — your own branded ordering app and website, zero commission.';
    setMeta('name', 'description', desc);
    setMeta('property', 'og:title', 'GloriaFood shuts down April 2027 — Move free with OrderFlow');
    setMeta('property', 'og:description', 'Free 24-hour menu migration. Zero commission, your own branded ordering app and website.');
    setMeta('property', 'og:image', OG_IMAGE);
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:url', window.location.href);
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', 'GloriaFood shuts down April 2027 — Move free with OrderFlow');
    setMeta('name', 'twitter:description', 'Free 24-hour menu migration. Zero commission, your own branded ordering app.');
    setMeta('name', 'twitter:image', OG_IMAGE);
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement('link'); canonical.setAttribute('rel', 'canonical'); document.head.appendChild(canonical); }
    canonical.setAttribute('href', window.location.origin + '/gloriafood-alternative');

    // JSON-LD: SoftwareApplication + FAQPage
    const ld = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'SoftwareApplication',
          name: 'OrderFlow',
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web, Android, iOS',
          offers: { '@type': 'Offer', price: '15000', priceCurrency: 'PKR' },
          description: 'All-in-one digital ordering platform: online ordering, POS, kitchen display, delivery management, loyalty, gift cards and WhatsApp integration.',
        },
        {
          '@type': 'FAQPage',
          mainEntity: MIGRATION_FAQS.map((f) => ({
            '@type': 'Question',
            name: f.question,
            acceptedAnswer: { '@type': 'Answer', text: f.answer },
          })),
        },
      ],
    };
    let ldScript = document.getElementById('gloriafood-ld-json');
    if (!ldScript) { ldScript = document.createElement('script'); ldScript.id = 'gloriafood-ld-json'; ldScript.setAttribute('type', 'application/ld+json'); document.head.appendChild(ldScript); }
    ldScript.textContent = JSON.stringify(ld);

    try {
      base44.analytics.track({
        eventName: 'gloriafood_page_view',
        properties: { ref: refVal || null, market, restaurant: restaurantVal || null, ...utm },
      });
    } catch {}
  }, []);

  // Track engagement via IntersectionObserver
  useEffect(() => {
    const opts = { threshold: 0.5 };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          if (e.target === countdownRef.current && !seenCountdown.current) {
            seenCountdown.current = true;
            try { base44.analytics.track({ eventName: 'gloriafood_countdown_seen', properties: { ref: ref || null } }); } catch {}
          }
          if (e.target === comparisonRef.current && !seenComparison.current) {
            seenComparison.current = true;
            try { base44.analytics.track({ eventName: 'gloriafood_comparison_viewed', properties: { ref: ref || null } }); } catch {}
          }
        }
      });
    }, opts);
    if (countdownRef.current) io.observe(countdownRef.current);
    if (comparisonRef.current) io.observe(comparisonRef.current);
    return () => io.disconnect();
  }, [ref]);

  const startMigration = () => {
    try { base44.analytics.track({ eventName: 'gloriafood_trial_started', properties: { ref: ref || null, market } }); } catch {}
    // Persist UTM + ref through to signup so outreach emails can be attributed.
    const params = new URLSearchParams();
    if (ref) params.set('ref', ref);
    try {
      const raw = localStorage.getItem('of_utm');
      if (raw) {
        const utm = JSON.parse(raw);
        Object.entries(utm).forEach(([k, v]) => params.set(k, v));
      }
    } catch {}
    const q = params.toString();
    base44.auth.redirectToLogin(`${window.location.origin}${createPageUrl('VendorOnboarding')}${q ? `?${q}` : ''}`);
  };

  const handlePackageSelect = (packageKey) => {
    try { localStorage.setItem('selected_package', packageKey); } catch {}
    startMigration();
  };

  const scrollToDemo = () => {
    document.getElementById('demo-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const navLinks = (
    <>
      <Link to="/Features" className="text-gray-300 hover:text-blue-500 transition font-medium">Features</Link>
      <Link to="/gloriafood-alternative" className="text-white font-medium flex items-center gap-2">
        <span className="relative">
          Switch from GloriaFood
          <span className="ml-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-red-300 bg-red-500/20 border border-red-500/40 rounded-full px-2 py-0.5 align-middle">
            <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />Ends Apr 2027
          </span>
        </span>
      </Link>
      <Link to="/Pricing" className="text-gray-300 hover:text-blue-500 transition font-medium">Pricing</Link>
      <Link to="/FAQ" className="text-gray-300 hover:text-blue-500 transition font-medium">FAQ</Link>
    </>
  );

  return (
    <div className="min-h-screen bg-white text-gray-800">
      {/* Top nav (matches homepage) */}
      <nav aria-label="Main navigation" className="sticky top-0 left-0 right-0 z-50 bg-gray-900 border-b border-gray-700 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <Link to={createPageUrl('Home')} className="flex items-center gap-3">
              <img
                src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png"
                alt="OrderFlow"
                className="h-10 w-auto cursor-pointer hover:opacity-80 transition" />
            </Link>
            <div className="hidden md:flex items-center gap-6">{navLinks}</div>
            <div className="hidden md:flex items-center gap-3">
              <Button onClick={startMigration} className="bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-600 hover:to-blue-600 text-white shadow-md shadow-blue-200">
                Start Free Migration
              </Button>
            </div>
            <button className="md:hidden text-gray-300" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <MenuIcon className="w-6 h-6" />}
            </button>
          </div>
          {mobileMenuOpen && (
            <div className="md:hidden mt-4 pb-4 space-y-4">
              {navLinks}
              <Button onClick={startMigration} className="w-full bg-blue-600 text-white">Start Free Migration</Button>
            </div>
          )}
        </div>
      </nav>

      {/* HERO */}
      <section className="relative pt-16 pb-20 px-6 overflow-hidden bg-slate-50">
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="grid lg:grid-cols-2 gap-12 lg:items-center">
            <div className="text-center lg:text-left">
              {restaurant ? (
                <div className="mb-6 inline-flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-full px-4 py-2">
                  <span className="w-2 h-2 bg-blue-600 rounded-full" />
                  <span className="text-blue-700 text-sm font-medium">Hi {restaurant} — here&rsquo;s your menu on OrderFlow</span>
                </div>
              ) : (
                <div className="mb-6 inline-flex items-center gap-2 bg-red-50 border border-red-200 rounded-full px-4 py-2">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  <span className="text-red-700 text-sm font-semibold uppercase tracking-wide">Urgent notice for GloriaFood users</span>
                </div>
              )}
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-slate-900 mb-6 leading-tight">
                GloriaFood shuts down April 2027. Move your restaurant in 24 hours.
              </h1>
              <p className="text-xl text-slate-600 mb-8 max-w-xl mx-auto lg:mx-0">
                We migrate your entire menu for free. Zero commission, your own branded ordering app and website.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
                <Button size="lg" onClick={startMigration} className="bg-blue-600 hover:bg-blue-700 text-white text-lg px-8 py-6 rounded-full shadow-lg shadow-blue-200">
                  Start Free Migration <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
                <Button size="lg" variant="outline" onClick={scrollToDemo} className="border-slate-300 text-slate-700 hover:bg-slate-100 text-lg px-8 py-6 rounded-full">
                  See Your Menu on OrderFlow
                </Button>
              </div>
              <p className="text-slate-500 text-sm mt-4">No credit card required · Menu migrated within 24 hours</p>
            </div>

            <div ref={countdownRef} className="flex justify-center lg:justify-end">
              <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center shadow-lg w-full max-w-sm">
                <p className="text-red-600 text-sm font-semibold uppercase tracking-widest mb-6">Time until GloriaFood shuts down</p>
                <CountdownTimer targetDate={SHUTDOWN_DATE} variant="section" />
                <p className="text-slate-500 text-xs mt-6">April 1, 2027 — GloriaFood goes offline</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WHAT HAPPENS TO YOUR MENU */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4 text-center">What happens to your menu</h2>
          <p className="text-slate-600 text-center mb-12 max-w-2xl mx-auto">
            GloriaFood has been a popular free ordering tool, and many restaurants built their online presence with it. When it shuts down in April 2027, here&rsquo;s what changes — and how we help you land somewhere.
          </p>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              { icon: X, title: 'Your ordering page stops working', body: 'The GloriaFood menu link your customers use will no longer load. Orders sent through it will stop arriving.' },
              { icon: ClipboardList, title: 'Your menu data needs exporting', body: 'Categories, items, sizes and add-ons live inside GloriaFood. We rebuild all of it from your link so nothing is lost.' },
              { icon: Link2, title: 'Your customers lose the link', body: 'Anyone who bookmarked or scanned your old QR code needs your new link. We give you a fresh QR code and shareable URL.' },
            ].map((c, i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center mb-4">
                  <c.icon className="w-6 h-6 text-blue-600" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">{c.title}</h3>
                <p className="text-slate-600 text-sm leading-relaxed">{c.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MIGRATION IN 3 STEPS */}
      <section className="py-20 px-6 bg-slate-50">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4 text-center">Migration in 3 steps</h2>
          <p className="text-slate-600 text-center mb-12 max-w-2xl mx-auto">Your menu, your prices, your branding — rebuilt exactly.</p>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              { step: '01', icon: Link2, title: 'Send us your GloriaFood link', body: 'That is all we need. Paste the link to your current menu.' },
              { step: '02', icon: ClipboardList, title: 'We import your full menu', body: 'Categories, items, sizes, add-ons and prices — all rebuilt in OrderFlow.' },
              { step: '03', icon: Rocket, title: 'Review and go live', body: 'Check your live menu in your dashboard and publish — usually within 24 hours.' },
            ].map((s, i) => (
              <div key={i} className="relative">
                <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm h-full">
                  <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center mb-5 text-blue-600 font-bold">{s.step}</div>
                  <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center mb-5">
                    <s.icon className="w-6 h-6 text-blue-600" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 mb-2">{s.title}</h3>
                  <p className="text-slate-600 text-sm">{s.body}</p>
                </div>
                {i < 2 && <div className="hidden md:block absolute top-1/2 -right-4 w-8 h-0.5 bg-slate-200" />}
              </div>
            ))}
          </div>
          <p className="text-center text-slate-500 text-sm mt-10">Your menu, your prices, your branding — rebuilt exactly.</p>
        </div>
      </section>

      {/* SIDE-BY-SIDE COMPARISON */}
      <section ref={comparisonRef} className="py-20 px-6 bg-white">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4 text-center">GloriaFood vs OrderFlow</h2>
          <p className="text-slate-600 text-center mb-12 max-w-2xl mx-auto">
            An honest comparison. The shutdown date is the reason to move — not exaggeration about what GloriaFood did or didn&rsquo;t offer.
          </p>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-sm">
            <table className="w-full text-sm md:text-base">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="text-left p-4 font-semibold text-slate-900">Capability</th>
                  <th className="text-center p-4 font-semibold text-slate-700 w-32 md:w-40">GloriaFood</th>
                  <th className="text-center p-4 font-semibold text-blue-700 w-32 md:w-40">OrderFlow</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((row, i) => (
                  <tr key={i} className={i % 2 ? 'bg-slate-50/50' : 'bg-white'}>
                    <td className="p-4 text-slate-900 font-medium border-t border-slate-100">{row.feature}</td>
                    <td className="p-4 text-center border-t border-slate-100"><Cell value={row.gf} /></td>
                    <td className="p-4 text-center border-t border-slate-100"><Cell value={row.of} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-400 mt-4 text-center">
            GloriaFood capabilities reflect publicly documented features. Where we were unsure, we omitted the row rather than guess.
          </p>
        </div>
      </section>

      {/* DEMO HOOK (mid-page) */}
      <section id="demo-form" className="py-20 px-6 bg-slate-50">
        <div className="max-w-2xl mx-auto">
          <MigrationDemoForm context="mid" restaurant={restaurant} />
        </div>
      </section>

      {/* PRICING */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <Badge className="mb-4 bg-blue-50 text-blue-600 border border-blue-200">Pricing</Badge>
            <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">Simple pricing, zero commission</h2>
            <div className="flex items-center justify-center gap-3 mb-2">
              <button onClick={() => setBillingCycle('monthly')} className={`px-5 py-2 rounded-full font-semibold transition ${billingCycle === 'monthly' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>Monthly</button>
              <button onClick={() => setBillingCycle('yearly')} className={`px-5 py-2 rounded-full font-semibold transition ${billingCycle === 'yearly' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>Yearly <span className="text-xs">Save 20%</span></button>
            </div>
            <p className="text-slate-500 text-sm mt-2">Prices in {currency.trim()}. Migration is free on every plan.</p>
          </div>
          <PricingCards billingCycle={billingCycle} onSelect={handlePackageSelect} />
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 px-6 bg-slate-50">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <Badge className="mb-4 bg-blue-50 text-blue-600 border border-blue-200">FAQ</Badge>
            <h2 className="text-3xl md:text-4xl font-bold text-slate-900">Migration questions</h2>
          </div>
          <FaqAccordion items={MIGRATION_FAQS} />
        </div>
      </section>

      {/* CLOSING CTA */}
      <section className="py-20 px-6 bg-gray-900 text-white">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-red-300 text-sm font-semibold uppercase tracking-widest mb-4">Time is running out</p>
          <h2 className="text-3xl md:text-4xl font-bold mb-8">Move before April 2027</h2>
          <div className="flex justify-center mb-8">
            <CountdownTimer targetDate={SHUTDOWN_DATE} variant="section" />
          </div>
          <Button size="lg" onClick={startMigration} className="bg-blue-600 hover:bg-blue-700 text-white text-lg px-8 py-6 rounded-full shadow-lg">
            Start Free Migration <ArrowRight className="w-5 h-5 ml-2" />
          </Button>
          <p className="text-slate-400 text-sm mt-4">No credit card required · Menu migrated within 24 hours</p>
          <p className="text-slate-500 text-xs mt-8">
            <Link to={createPageUrl('Home')} className="hover:text-blue-400">Back to home</Link> ·{' '}
            <Link to="/Pricing" className="hover:text-blue-400">Pricing</Link> ·{' '}
            <Link to="/FAQ" className="hover:text-blue-400">FAQ</Link>
          </p>
        </div>
      </section>

      {/* DEMO HOOK (bottom) */}
      <section className="py-20 px-6 bg-slate-50">
        <div className="max-w-2xl mx-auto">
          <MigrationDemoForm context="bottom" restaurant={restaurant} />
        </div>
      </section>

      <footer className="py-10 px-6 bg-white border-t border-slate-200 text-center">
        <p className="text-slate-500 text-sm">OrderFlow — your own branded ordering app and website. OrderFlow is at orderz.online.</p>
      </footer>
    </div>
  );
}