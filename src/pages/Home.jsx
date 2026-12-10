import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { createPageUrl } from '@/utils';
import {
  Store, Users, Shield, CheckCircle, ArrowRight,
  Zap, Clock, Package, Headphones, TrendingUp, Phone, MapPin,
  Layout, Boxes, Megaphone, Wallet, Settings, BookOpen, HelpCircle, Mail,
  MessageCircle, Star, DollarSign } from
'lucide-react';
import CountdownTimer from '../components/home/CountdownTimer';
import IntegrationMarquee from '@/components/landing/IntegrationMarquee';
import FeatureHighlights from '@/components/home/FeatureHighlights';
import CommissionCalculator from '@/components/home/CommissionCalculator';
import EditorialNav from '@/components/home/EditorialNav';
import EditorialHero from '@/components/home/EditorialHero';
import EditorialPricing from '@/components/home/EditorialPricing';
import FaqAccordion from '@/components/home/FaqAccordion';
import VendorLogos from '@/components/home/VendorLogos';
import { pricingFaqAnswer } from '@/lib/plans';
import '@/components/home/editorial.css';

const FALLBACK_FAQS = [
{ question: "What is OrderFlow?", answer: "OrderFlow is an all-in-one digital ordering platform for restaurants, cafes, food trucks, home chefs, and multi-chain restaurant groups. It lets you build a branded restaurant app without coding — with online ordering, POS, kitchen display, delivery management, loyalty programs, gift cards, and WhatsApp integration, all from one dashboard." },
{ question: "How does OrderFlow work?", answer: "Sign up, set up your restaurant profile, add your menu items with photos and prices, and share your ordering link or QR code. Customers browse your menu, place orders for pickup, delivery, or dine-in, and pay through WhatsApp, Square, or cash on delivery. You receive orders instantly through the dashboard, POS, or WhatsApp." },
{ question: "What pricing plans does OrderFlow offer?", answer: pricingFaqAnswer() },
{ question: "Is there a free trial available?", answer: "Yes! All paid plans (Starter, Standard, and All in One Package) come with a 30-day free trial — no credit card required. You can explore every feature before committing. Yearly subscriptions also include a free custom domain name." },
{ question: "Is OrderFlow a good GloriaFood alternative?", answer: "Yes. OrderFlow is a full GloriaFood replacement with more features including POS, kitchen display, loyalty programs, gift cards, and delivery management. We migrate your entire menu for free within 24 hours. GloriaFood is shutting down April 2027." },
{ question: "Does OrderFlow include a POS system?", answer: "Yes. The All in One Package includes a built-in POS system with barcode scanning, counter sales, and receipt printing." },
{ question: "Can customers order through WhatsApp?", answer: "Yes. OrderFlow has built-in WhatsApp integration — customers can browse the menu, add items to cart, and send their order directly to your WhatsApp for instant checkout. You can also run WhatsApp marketing campaigns and bulk messages." },
{ question: "Does OrderFlow support delivery management?", answer: "Yes. The All in One Package includes delivery management with rider assignment, live tracking, delivery zones by radius or custom polygon, and dynamic fee calculation by distance." },
{ question: "Can I build a mobile app for my restaurant?", answer: "Yes. The Standard plan and above include a Progressive Web App (PWA) that customers install on any phone — it works offline, feels native, and shows your branding. The All in One Package also supports publishing native Android/iOS apps (requires your own Apple Developer and Google Play Console accounts)." },
{ question: "What types of businesses use OrderFlow?", answer: "OrderFlow is used by restaurants, cafes, food trucks, home chefs, bakeries, cloud kitchens, and multi-chain restaurant groups. It works for any food business that needs online ordering, POS, or delivery management." },
{ question: "What integrations does OrderFlow support?", answer: "OrderFlow integrates with Google Maps, Google Drive, Square, Firebase push notifications, and the WhatsApp Business API." },
{ question: "Can I cancel my subscription anytime?", answer: "Yes, you can cancel anytime with no hidden fees. You'll retain access until the end of your billing period, and you can always export your data." }];


const HOW_IT_WORKS_STEPS = [
{ step: '01', icon: Store, title: 'Create Account', desc: 'Sign up and set up your restaurant profile in minutes' },
{ step: '02', icon: Package, title: 'Add Menu', desc: 'Upload your menu items with photos and prices' },
{ step: '03', icon: Zap, title: 'Go Live', desc: 'Share your link and start receiving orders instantly' }];


const ABOUT_CARDS = [
{ icon: Boxes, span: 2, title: 'One Unified Dashboard', desc: 'Run ordering, POS, kitchen, delivery and marketing from a single screen. One system instead of four or five separate tools.' },
{ icon: Wallet, span: 1, title: 'Own Your Data', desc: "Payments go straight to your own Stripe or PayPal account. Your customer list is yours, not a marketplace's." },
{ icon: Layout, span: 2, title: 'Build & Sell Without Coding', desc: 'Launch a branded ordering website and app without a developer. Set up your menu, prices and design yourself in an afternoon.' },
{ icon: Zap, span: 1, title: 'Instant Launch', desc: "Sign up and take your first order the same day. Free menu migration if you're moving from another platform." },
{ icon: Megaphone, span: 1, title: 'Marketing Suite', desc: 'WhatsApp campaigns, coupons, gift cards and a loyalty programme, all connected to your customer database.' },
{ icon: Package, span: 2, title: 'Everything You Need to Grow', desc: "Add what you need as you grow — loyalty, gift cards, inventory, staff and delivery tools switch on when you're ready. No add-ons, no extra licences." }];


const ALT_LINK = { color: '#2E6BE6', textDecoration: 'underline' };

export default function Home() {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [billingCycle, setBillingCycle] = useState('yearly');

  const navigate = useNavigate();

  const { data: platformSettings } = useQuery({
    queryKey: ['home-platform-settings'],
    queryFn: async () => {
      const results = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return results[0] || null;
    },
    staleTime: 60 * 1000
  });

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const isAuthenticated = await base44.auth.isAuthenticated();
        if (isAuthenticated) {
          const currentUser = await base44.auth.me();
          setUser(currentUser);
        }
      } catch (error) {}
      setIsLoading(false);
    };
    checkAuth();
  }, []);

  useEffect(() => {
    const staticManifest = document.querySelector('link[rel="manifest"]:not([data-dynamic]):not([data-pwa])');
    if (staticManifest) {
      staticManifest.remove();
    }
  }, []);

  const handleGetStarted = () => {
    if (user) {
      if (user.onboarding_completed) {
        navigate(createPageUrl('VendorDashboard'));
      } else {
        navigate(createPageUrl('VendorOnboarding'));
      }
    } else {
      base44.auth.redirectToLogin(`${window.location.origin}${createPageUrl('VendorOnboarding')}`);
    }
  };

  const handlePackageSelect = (packageKey, isFree) => {
    localStorage.setItem('selected_package', packageKey);
    if (!user) {
      base44.auth.redirectToLogin(`${window.location.origin}${createPageUrl('VendorOnboarding')}`);
    } else {
      navigate(createPageUrl('VendorOnboarding'));
    }
  };

  const hero = {
    ctaSecondaryText: platformSettings?.hero_cta_secondary_text || "Watch Demo",
    stats: platformSettings?.hero_stats || [
    { value: "0%", label: "Commission on every order" },
    { value: "24 hrs", label: "Menu migrated from GloriaFood" },
    { value: "30 days", label: "Free trial, no credit card" },
    { value: "100%", label: "Payments to your own Square account" }]
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#2E6BE6]"></div>
      </div>);
  }

  return (
    <div className="ed">
      <EditorialNav
        user={user}
        open={mobileMenuOpen}
        onToggle={() => setMobileMenuOpen(!mobileMenuOpen)}
        onDashboard={() => navigate(createPageUrl('VendorDashboard'))}
        onSignIn={() => base44.auth.redirectToLogin()}
        onGetStarted={handleGetStarted} />
      

      {/* GloriaFood Shutdown Banner */}
      










      

      <EditorialHero hero={hero} onGetStarted={handleGetStarted} />

      {/* Vendor logos */}
      <VendorLogos />

      {/* No Setup Fee & Free Migration Banner */}
      <div className="band" style={{ paddingTop: 56 }}>
        <div className="nofee">
          <CheckCircle className="w-6 h-6 text-[#16A36A] flex-shrink-0" />
          <b>NO Setup or Deployment Fee</b>
          <span>We will help you migrate your whole data to OrderFlow without any fee.</span>
        </div>
      </div>

      {/* Commission Savings Calculator */}
      <section className="calc">
        <CommissionCalculator onGetStarted={handleGetStarted} />
      </section>

      {/* Integrations Marquee */}
      <IntegrationMarquee variant="editorial" />

      <FeatureHighlights platformSettings={platformSettings} />

      {/* Business Types Section */}
      {platformSettings?.business_types && platformSettings.business_types.length > 0 &&
      <section className="band">
          <h2 className="sech">
            {platformSettings.business_section_title || 'Built for Local Business'}
          </h2>
          <p className="sub-line">
            {platformSettings.business_section_subtitle || 'From restaurants to cafes, we help food businesses grow'}
          </p>
          <div className="biz">
            {platformSettings.business_types.map((business, i) =>
          <div className="bc" key={i}>
                <img src={business.image_url} alt={business.title} loading="lazy" />
                <div>
                  <h5>{business.title}</h5>
                  <p>{business.description}</p>
                </div>
              </div>
          )}
          </div>
        </section>
      }

      {/* TESTIMONIALS PLACEHOLDER — hidden until real, verifiable testimonials exist.
              Do NOT ship invented quotes. When you have 3 real customers, flip the
              flag below to `true` and fill the array (quote, restaurant, city, owner, logo). */}
      {false &&
      <section className="band">
          <h2 className="sech">What restaurants say about OrderFlow</h2>
          <div className="grid6">
            {[
            // { quote: '', restaurant: '', city: '', owner: '', logo: '' },
          ].map((t, i) =>
          <div className="card" key={i}>
                {t.logo && <img src={t.logo} alt={t.restaurant} style={{ height: 32, width: 'auto' }} />}
                <p style={{ fontStyle: 'italic' }}>"{t.quote}"</p>
                <p><b>{t.owner}</b><br />{t.restaurant} — {t.city}</p>
              </div>
          )}
          </div>
        </section>
      }

      {/* Data Ownership Section */}
      {platformSettings?.data_cards && platformSettings.data_cards.length > 0 &&
      <section className="band">
          <span className="kick">Data Ownership</span>
          <h2 className="sech">
            {platformSettings.data_section_title || 'Your Data. Your Customers.'}
          </h2>
          <p className="sub-line">
            {platformSettings.data_section_subtitle || 'Build your customer database'}
          </p>
          <div className="grid6">
            {platformSettings.data_cards.map((card, i) => {
            const iconMap = { Users, Star, MessageCircle, DollarSign, Package, TrendingUp, CheckCircle };
            const CardIcon = iconMap[card.icon] || Users;
            return (
              <div className="card" key={i}>
                  <CardIcon strokeWidth={1.6} />
                  <h5>{card.title}</h5>
                  <p>{card.description}</p>
                </div>);

          })}
          </div>
        </section>
      }

      {/* WhatsApp Section */}
      {platformSettings?.whatsapp_features && platformSettings.whatsapp_features.length > 0 &&
      <section className="band">
          <span className="kick">WhatsApp Integration</span>
          <h2 className="sech">
            {platformSettings.whatsapp_section_title || 'Connect with WhatsApp'}
          </h2>
          <p className="sub-line">
            {platformSettings.whatsapp_section_description || 'Instant customer communication'}
          </p>
          <div className="spread" style={{ alignItems: 'start' }}>
            <div className="txt">
              {platformSettings.whatsapp_features.map((feature, i) =>
            <div key={i} style={{ display: 'flex', gap: 14, padding: '14px 0', borderBottom: '1px solid #E6E9F0' }}>
                  <CheckCircle className="w-5 h-5 text-[#16A36A] flex-shrink-0 mt-1" />
                  <div>
                    <h5 style={{ fontSize: 18, fontWeight: 700 }}>{feature.title}</h5>
                    <p style={{ fontSize: 14, color: '#5B6675', marginTop: 2 }}>{feature.description}</p>
                  </div>
                </div>
            )}
            </div>
            {platformSettings.whatsapp_section_video &&
          <div>
                <video src={platformSettings.whatsapp_section_video} className="w-full" style={{ borderRadius: 22, border: '1px solid #E6E9F0', boxShadow: '0 24px 50px -24px rgba(27,36,48,.25)' }} autoPlay loop muted playsInline controls />
              </div>
          }
          </div>
        </section>
      }

      {/* Trust Badges Section */}
      {platformSettings?.show_trust_badges && platformSettings?.trust_badges && platformSettings.trust_badges.length > 0 &&
      <section className="band">
          <h3 className="sech" style={{ fontSize: 28, marginBottom: 32 }}>
            {platformSettings.trust_badges_title || 'Trusted By'}
          </h3>
          <div className="biz">
            {platformSettings.trust_badges.map((badge, i) => {
            const iconMap = { Store, Shield, Headphones, CheckCircle, Users, TrendingUp };
            const BadgeIcon = iconMap[badge.icon] || Store;
            return (
              <div className="card" key={i} style={{ alignItems: 'center', textAlign: 'center' }}>
                  <BadgeIcon strokeWidth={1.6} />
                  <h5 style={{ fontSize: 16 }}>{badge.name}</h5>
                </div>);

          })}
          </div>
        </section>
      }

      {/* Trust & Support Section */}
      {platformSettings?.show_support_section && platformSettings?.support_cards && platformSettings.support_cards.length > 0 &&
      <section className="band">
          <span className="kick">Trust &amp; Support</span>
          <h2 className="sech">
            {platformSettings.support_section_title || "We've Got Your Back"}
          </h2>
          <p className="sub-line">
            {platformSettings.support_section_subtitle || 'Your success is our priority'}
          </p>
          <div className="steps">
            {platformSettings.support_cards.map((card, i) => {
            const iconMap = { Headphones, Clock, Shield, CheckCircle };
            const CardIcon = iconMap[card.icon] || Headphones;
            return (
              <div className="card" key={i} style={{ alignItems: 'center', textAlign: 'center' }}>
                  <CardIcon strokeWidth={1.6} />
                  <h5 style={{ fontSize: 30, color: '#2E6BE6', fontWeight: 800 }}>{card.value}</h5>
                  <h5>{card.title}</h5>
                  <p>{card.description}</p>
                </div>);

          })}
          </div>
        </section>
      }

      {/* How It Works */}
      <section className="band">
        <span className="kick">Simple Process</span>
        <h2 className="sech" style={{ marginBottom: 40 }}>Launch in 3 Easy Steps</h2>
        <div className="steps">
          {HOW_IT_WORKS_STEPS.map((item, i) => {
            const Icon = item.icon;
            return (
              <div className="card" key={i}>
                <div className="num">STEP {item.step}</div>
                <Icon strokeWidth={1.6} />
                <h5>{item.title}</h5>
                <p>{item.desc}</p>
              </div>);

          })}
        </div>
      </section>

      {/* Pricing */}
      <EditorialPricing
        platformSettings={platformSettings}
        billingCycle={billingCycle}
        setBillingCycle={setBillingCycle}
        onSelect={handlePackageSelect} />
      

      {/* About OrderFlow */}
      <section id="about" aria-label="About OrderFlow" className="band">
        <span className="kick">About OrderFlow</span>
        <h2 className="sech">
          The All-in-One Restaurant Ordering Platform
        </h2>
        <p className="sub-line">
          Everything you need to run, grow, and own your restaurant's digital presence — in one place.
        </p>

        <div className="grid6">
          {ABOUT_CARDS.map((c) => {
            const Icon = c.icon;
            return (
              <div className="card" key={c.title} style={c.span === 2 ? { gridColumn: 'span 2' } : undefined}>
                <Icon strokeWidth={1.6} />
                <h5>{c.title}</h5>
                <p>{c.desc}</p>
              </div>);

          })}

          {/* Integrations & Alternatives */}
          <div className="card" style={{ gridColumn: 'span 3' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Settings strokeWidth={1.6} />
              <h5 style={{ fontSize: 20 }}>Integrations &amp; Alternatives</h5>
            </div>
            <div className="steps" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div>
                <p style={{ fontWeight: 700, color: '#1B2430', marginBottom: 6 }}>Integrations</p>
                <p>
                  Live today: <strong>Stripe</strong>, <strong>PayPal</strong>, <strong>WhatsApp Business API</strong> and <strong>Google Maps</strong>.
                </p>
              </div>
              <div>
                <p style={{ fontWeight: 700, color: '#1B2430', marginBottom: 6 }}>Alternatives</p>
                <p>
                  A modern alternative to <Link to="/gloriafood-alternative" style={ALT_LINK}>GloriaFood</Link> (shutting down April 2027), <Link to="/compare/orderflow-vs-ordrz-pk" style={ALT_LINK}>Ordrz.pk</Link>, <Link to="/compare/orderflow-vs-onlineorder-pk" style={ALT_LINK}>onlineorder.pk</Link>, <Link to="/compare/orderflow-vs-olo" style={ALT_LINK}>Olo</Link>, <Link to="/compare/orderflow-vs-menufly" style={ALT_LINK}>Menufly</Link>, <Link to="/compare/orderflow-vs-sociavore" style={ALT_LINK}>Sociavore</Link>, <Link to="/compare/orderflow-vs-eatapp" style={ALT_LINK}>Eatapp</Link> and <Link to="/compare/orderflow-vs-better-resto" style={ALT_LINK}>Better Resto</Link> — try OrderFlow with a 30-day free trial.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="faqw">
        <h2 className="sech" style={{ marginBottom: 40 }}>Common Questions</h2>
        <FaqAccordion items={platformSettings?.faq_list || FALLBACK_FAQS} />
      </section>

      {/* Support Center Section */}
      <section className="help">
        <span className="kick">We're Here to Help</span>
        <h2 className="sech">Need Assistance?</h2>
        <p className="sub-line">
          Our comprehensive support center has everything you need to get the most out of OrderFlow
        </p>
        <div className="grid3">
          {[
          { icon: BookOpen, title: 'Step-by-Step Guides', desc: 'Learn how to use every feature with detailed tutorials' },
          { icon: HelpCircle, title: 'Troubleshooting', desc: 'Find quick solutions to common issues and error messages' },
          { icon: Mail, title: 'Direct founder support', desc: 'Most replies within a few hours — no ticket queue, no offshore call centre.' }].
          map((card, i) => {
            const Icon = card.icon;
            return (
              <div className="card" key={i} style={{ alignItems: 'center', textAlign: 'center' }}>
                <Icon strokeWidth={1.6} />
                <h5>{card.title}</h5>
                <p>{card.desc}</p>
              </div>);

          })}
        </div>
        <div style={{ textAlign: 'center' }}>
          <button
            type="button"
            className="btn pri"
            onClick={() => navigate(createPageUrl('SupportCenter'))}>
            <HelpCircle className="w-4 h-4" />
            Visit Support Center
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* CTA */}
      <section className="close">
        <img src="https://media.base44.com/images/public/694db571cf9dcb239e37fc90/d5235021e_generated_0f8eb536.jpg" alt="Chef plating a dish at a restaurant pass" />
        <div className="in">
          <h2>{platformSettings?.cta_title || 'Ready to Launch Your App?'}</h2>
          <p>{platformSettings?.cta_description || 'Built for independent restaurants across Canada and Pakistan. Start free — no credit card, no contract.'}</p>
          <button type="button" className="btn pri" onClick={handleGetStarted}>
            {platformSettings?.cta_button_text || 'Start Free Trial'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="ftr">
        <div className="cols">
          <div>
            <Link to={createPageUrl('Home')}>
              <div className="logo">
                <img
                  src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png"
                  alt="OrderFlow logo — restaurant ordering platform" />
              </div>
            </Link>
            <p style={{ fontSize: 11, color: '#5B6675', marginBottom: 6 }}>OrderFlow is at orderz.online</p>
            <p className="desc">{platformSettings?.footer_description || 'Empowering restaurants with powerful digital ordering solutions.'}</p>
            {platformSettings?.footer_address &&
            <p className="desc" style={{ marginTop: 10, display: 'flex', gap: 6 }}>
                <MapPin className="w-4 h-4 mt-0.5" />
                {platformSettings.footer_address}
              </p>
            }
          </div>
          <div>
            <h4>Quick Links</h4>
            <div className="lk">
              <Link to="/Features">Features</Link>
              <Link to="/About">About</Link>
              <Link to="/Pricing">Pricing</Link>
              <Link to="/FAQ">FAQ</Link>
              <Link to={createPageUrl('SupportCenter')}>Support Center</Link>
            </div>
          </div>
          <div>
            <h4>Case Studies</h4>
            <div className="lk">
              <Link to={createPageUrl('CaseStudyRestaurant')}>Restaurant</Link>
              <Link to={createPageUrl('CaseStudyCafe')}>Cafe</Link>
              <Link to={createPageUrl('CaseStudyHomeChef')}>Home Chef</Link>
              <Link to={createPageUrl('CaseStudyFoodTruck')}>Food Truck</Link>
            </div>
          </div>
          <div>
            <h4>Comparisons</h4>
            <div className="lk">
              <Link to="/compare/orderflow-vs-better-resto">OrderFlow vs Better Resto</Link>
              <Link to="/compare/orderflow-vs-eatapp">OrderFlow vs Eatapp</Link>
              <Link to="/compare/orderflow-vs-sociavore">OrderFlow vs Sociavore</Link>
              <Link to="/compare/orderflow-vs-ordrz-pk">OrderFlow vs Ordrz.pk</Link>
              <Link to="/compare/orderflow-vs-onlineorder-pk">OrderFlow vs onlineorder.pk</Link>
              <Link to="/compare/orderflow-vs-restolab">OrderFlow vs Restolab</Link>
              <Link to="/compare/orderflow-vs-owner">OrderFlow vs Owner</Link>
              <Link to="/compare/orderflow-vs-olo">OrderFlow vs Olo.com</Link>
              <Link to="/compare/orderflow-vs-menufly">OrderFlow vs Menufly</Link>
              <Link to="/compare/orderflow-vs-square">OrderFlow vs Square</Link>
            </div>
          </div>
          <div>
            <h4>Legal</h4>
            <div className="lk">
              <Link to={createPageUrl('TermsAndConditions')}>Terms &amp; Conditions</Link>
              <Link to={createPageUrl('PrivacyPolicy')}>Privacy Policy</Link>
              <Link to={createPageUrl('AccountDeletion')}>Account Deletion</Link>
              <Link to={createPageUrl('PCICompliance')}>PCI Compliance</Link>
            </div>
          </div>
          <div>
            <h4>{platformSettings?.contact_title || 'Contact'}</h4>
            <div className="lk">
              {platformSettings?.footer_phone &&
              <a href={`tel:${platformSettings.footer_phone}`} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Phone className="w-4 h-4" />
                  {platformSettings.footer_phone}
                </a>
              }
              {platformSettings?.whatsapp_support_number &&
              <a href={`https://wa.me/${platformSettings.whatsapp_support_number}`} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp
                </a>
              }
            </div>
          </div>
        </div>
        <div className="copy">
          <p>© 2025 OrderFlow. All rights reserved.</p>
        </div>
      </footer>

      {/* Floating Support Assistant Button */}
      <Link to="/SupportAssistant" className="fab">
        <MessageCircle className="w-4 h-4" />
        <span className="hidden sm:inline">Support Assistant</span>
      </Link>
    </div>);
}