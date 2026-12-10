import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { motion } from 'framer-motion';

const LOGO_URL = "https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png";

const features = [
  { icon: "📱", label: "Branded App" },
  { icon: "🖥️", label: "Full POS" },
  { icon: "📟", label: "Kitchen Display" },
  { icon: "💬", label: "WhatsApp Orders" },
  { icon: "🔲", label: "QR Table Ordering" },
  { icon: "❤️", label: "Loyalty Program" },
];

const tickerItems = [
  "Free Migration — First 100 Clients",
  "Zero Commission",
  "Branded Mobile App",
  "Full POS System",
  "Kitchen Display",
  "WhatsApp Ordering",
  "QR Table Ordering",
  "Loyalty Program",
  "CAD $79 / Month",
  "GloriaFood Migration Free",
  "Setup in 10 Minutes",
];

export default function Canada() {
  const [email, setEmail] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    setError('');
    try {
      await base44.entities.CanadaWaitlist.create({
        email,
        restaurant_name: restaurantName || undefined,
        status: 'new'
      });
      setSubmitted(true);
    } catch (err) {
      setError('Something went wrong. Please try again.');
    }
    setLoading(false);
  };

  return (
    <div style={{ background: '#000', minHeight: '100vh', color: '#fff', fontFamily: "'Inter', sans-serif", overflowX: 'hidden' }}>
      {/* Glow orbs */}
      <div style={{ position: 'fixed', top: '-100px', left: '-100px', width: '400px', height: '400px', background: 'rgba(37,99,235,0.25)', borderRadius: '50%', filter: 'blur(80px)', pointerEvents: 'none', zIndex: 0 }} />
      <div style={{ position: 'fixed', bottom: '100px', right: '-80px', width: '350px', height: '350px', background: 'rgba(59,130,246,0.18)', borderRadius: '50%', filter: 'blur(90px)', pointerEvents: 'none', zIndex: 0 }} />
      <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '600px', height: '200px', background: 'rgba(37,99,235,0.08)', borderRadius: '50%', filter: 'blur(60px)', pointerEvents: 'none', zIndex: 0 }} />

      {/* Top accent line */}
      <div style={{ height: '3px', background: 'linear-gradient(90deg, transparent, #2563EB, #60A5FA, transparent)', position: 'relative', zIndex: 10 }} />

      {/* Header */}
      <header style={{ position: 'relative', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 40px', borderBottom: '1px solid rgba(59,130,246,0.12)' }}>
        <img src={LOGO_URL} alt="OrderFlow" style={{ height: '44px', objectFit: 'contain' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '13px', color: 'rgba(255,255,255,0.5)', fontWeight: 500 }}>🇨🇦</span>
          <span style={{ fontSize: '13px', color: 'rgba(255,255,255,0.5)', fontWeight: 500, letterSpacing: '0.5px' }}>Canada</span>
          <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 6px #22c55e' }} />
          <span style={{ fontSize: '12px', color: '#22c55e', fontWeight: 600 }}>Launching Soon</span>
        </div>
      </header>

      {/* Main content */}
      <main style={{ position: 'relative', zIndex: 10, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 480px), 1fr))', gap: '60px', maxWidth: '1200px', margin: '0 auto', padding: '60px 40px' }}>
        {/* Left Column */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '28px' }}>
            <div style={{ width: '32px', height: '1px', background: '#2563EB' }} />
            <span style={{ fontSize: '12px', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', color: '#60A5FA' }}>Restaurant Revolution · Canada</span>
          </div>

          <h1 style={{ fontSize: 'clamp(36px, 5vw, 58px)', fontWeight: 800, lineHeight: 1.1, marginBottom: '24px' }}>
            <span style={{ display: 'block', color: 'rgba(255,255,255,0.85)' }}>Stop Paying</span>
            <span style={{ display: 'block', background: 'linear-gradient(135deg, #2563EB, #60A5FA)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>DoorDash.</span>
            <span style={{ display: 'block', color: '#fff' }}>Own Your Flow.</span>
          </h1>

          <p style={{ fontSize: '16px', lineHeight: 1.7, color: 'rgba(255,255,255,0.6)', marginBottom: '32px', maxWidth: '480px' }}>
            Toast charges <strong style={{ color: '#fff' }}>$69/mo for POS alone</strong> — no app, no KDS.
            OrderFlow gives Canadian restaurants a branded app, full POS, kitchen display,
            QR table ordering & WhatsApp ordering for <strong style={{ color: '#60A5FA' }}>CAD $79/month flat.</strong> Zero commission. Ever.
          </p>

          {/* Stats */}
          <div style={{ display: 'flex', gap: '32px', marginBottom: '32px', flexWrap: 'wrap' }}>
            {[
              { value: '$0', suffix: '', label: 'Commission' },
              { value: '79', suffix: '$', label: 'CAD / month' },
              { value: '10', suffix: 'm', label: 'Setup time' },
            ].map((s, i) => (
              <div key={i}>
                <div style={{ fontSize: '36px', fontWeight: 800, lineHeight: 1 }}>
                  <span style={{ color: '#60A5FA' }}>{s.value}</span>
                  <span style={{ fontSize: '16px', color: '#60A5FA' }}>{s.suffix}</span>
                </div>
                <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginTop: '4px', letterSpacing: '0.5px' }}>{s.label}</div>
              </div>
            ))}
          </div>

          {/* Feature chips */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '40px' }}>
            {features.map((f, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: '50px', padding: '8px 16px', fontSize: '13px', color: 'rgba(255,255,255,0.8)', fontWeight: 500 }}>
                <span>{f.icon}</span> {f.label}
              </div>
            ))}
          </div>

          {/* Waitlist Form */}
          <div style={{ background: 'rgba(13,18,32,0.8)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: '16px', padding: '28px' }} id="waitlist">
            <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.5)', marginBottom: '16px', fontWeight: 500 }}>
              Join the waitlist — first 100 clients get <strong style={{ color: '#60A5FA' }}>free migration & forever pricing</strong>
            </p>

            {submitted ? (
              <div style={{ background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: '10px', padding: '16px', color: '#86efac', fontSize: '14px', fontWeight: 500 }}>
                ✓ You're on the list! We'll reach out within 24 hours to arrange your free migration.
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <input
                    type="text"
                    placeholder="Restaurant name (optional)"
                    value={restaurantName}
                    onChange={e => setRestaurantName(e.target.value)}
                    style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: '10px', padding: '14px 18px', fontSize: '15px', color: '#fff', outline: 'none', width: '100%', boxSizing: 'border-box' }}
                  />
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <input
                      type="email"
                      placeholder="your@restaurant.com"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      required
                      style={{ flex: 1, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: '10px', padding: '14px 18px', fontSize: '15px', color: '#fff', outline: 'none', minWidth: 0 }}
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      style={{ background: 'linear-gradient(135deg, #2563EB, #3B82F6)', border: 'none', borderRadius: '10px', padding: '14px 22px', color: '#fff', fontSize: '14px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', opacity: loading ? 0.7 : 1 }}
                    >
                      {loading ? 'Claiming...' : 'Claim Your Spot →'}
                    </button>
                  </div>
                  {error && <p style={{ color: '#f87171', fontSize: '13px' }}>{error}</p>}
                </div>
              </form>
            )}
            <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.3)', marginTop: '12px' }}>No credit card · Free migration · First month free at launch</p>
          </div>
        </div>

        {/* Right Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Price card */}
          <div style={{ background: 'linear-gradient(135deg, rgba(37,99,235,0.25), rgba(59,130,246,0.1))', border: '1px solid rgba(59,130,246,0.3)', borderRadius: '20px', padding: '32px', textAlign: 'center' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', color: '#60A5FA', marginBottom: '12px' }}>OrderFlow Canada</div>
            <div style={{ fontSize: '72px', fontWeight: 900, lineHeight: 1, color: '#fff' }}>
              <span style={{ fontSize: '28px', color: '#60A5FA', verticalAlign: 'top', marginTop: '16px', display: 'inline-block' }}>CAD </span>79
            </div>
            <div style={{ fontSize: '14px', color: 'rgba(255,255,255,0.4)', marginTop: '8px' }}>per month · flat fee</div>
            <div style={{ marginTop: '16px', background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.25)', borderRadius: '8px', padding: '10px', fontSize: '13px', fontWeight: 600, color: '#86efac' }}>
              Zero Commission on Every Order
            </div>
          </div>

          {/* Savings card */}
          <div style={{ background: 'rgba(13,18,32,0.9)', border: '1px solid rgba(59,130,246,0.15)', borderRadius: '20px', padding: '24px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'rgba(255,255,255,0.4)', marginBottom: '16px' }}>Monthly savings vs DoorDash</div>
            {[
              { label: 'Your monthly delivery revenue', value: '$20,000', type: 'neutral' },
              { label: 'DoorDash takes (28%)', value: '− $5,600', type: 'bad' },
              { label: 'Uber Eats takes (30%)', value: 'up to − $6,000', type: 'bad' },
              { label: 'OrderFlow flat fee', value: '− $79', type: 'good' },
            ].map((row, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <span style={{ fontSize: '13px', color: 'rgba(255,255,255,0.55)' }}>{row.label}</span>
                <span style={{ fontSize: '14px', fontWeight: 700, color: row.type === 'bad' ? '#f87171' : row.type === 'good' ? '#86efac' : 'rgba(255,255,255,0.8)' }}>{row.value}</span>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', background: 'rgba(37,99,235,0.15)', borderRadius: '10px', padding: '14px' }}>
              <span style={{ fontSize: '14px', fontWeight: 600, color: 'rgba(255,255,255,0.7)' }}>You save per month</span>
              <span style={{ fontSize: '22px', fontWeight: 900, color: '#60A5FA' }}>$5,521</span>
            </div>
          </div>

          {/* Free Migration Card */}
          <div style={{ background: 'linear-gradient(135deg, rgba(13,18,32,0.95), rgba(20,27,50,0.95))', border: '1px solid rgba(59,130,246,0.2)', borderRadius: '20px', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(239,68,68,0.15)', borderRadius: '50px', padding: '6px 14px', border: '1px solid rgba(239,68,68,0.25)' }}>
                <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#ef4444', animation: 'pulse 1.5s infinite' }} />
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#fca5a5', letterSpacing: '1px' }}>LIMITED OFFER</span>
              </div>
              <span style={{ fontSize: '13px', color: 'rgba(255,255,255,0.5)' }}>Only <strong style={{ color: '#60A5FA' }}>100</strong> spots left</span>
            </div>

            <h3 style={{ fontSize: '22px', fontWeight: 800, marginBottom: '12px', lineHeight: 1.3 }}>
              <span style={{ color: '#60A5FA' }}>Free Migration</span> for First 100 Clients
            </h3>
            <p style={{ fontSize: '14px', color: 'rgba(255,255,255,0.55)', lineHeight: 1.6, marginBottom: '16px' }}>
              Switching from GloriaFood or any other platform? We handle your <strong style={{ color: 'rgba(255,255,255,0.75)' }}>entire migration at zero cost</strong> — menu, settings, delivery zones, everything.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
              {['Menu import', 'Full setup', 'Delivery zones', 'Staff training', 'Go-live support'].map((item, i) => (
                <span key={i} style={{ background: 'rgba(37,99,235,0.15)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: '50px', padding: '4px 12px', fontSize: '12px', color: '#93c5fd' }}>{item}</span>
              ))}
            </div>
            <a href="#waitlist" style={{ display: 'block', textAlign: 'center', background: 'linear-gradient(135deg, #2563EB, #3B82F6)', borderRadius: '10px', padding: '14px', color: '#fff', fontSize: '14px', fontWeight: 700, textDecoration: 'none' }}>
              Claim Free Migration →
            </a>
            <p style={{ fontSize: '12px', color: '#fca5a5', textAlign: 'center', marginTop: '12px' }}>⚠ GloriaFood shuts down April 30, 2027 — migrate before it's too late</p>
          </div>

          {/* Social proof */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', background: 'rgba(13,18,32,0.6)', border: '1px solid rgba(59,130,246,0.12)', borderRadius: '12px', padding: '16px' }}>
            <div style={{ display: 'flex' }}>
              {['🍕', '🥘', '☕', '🍔'].map((em, i) => (
                <div key={i} style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#1a2035', border: '2px solid #000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', marginLeft: i > 0 ? '-10px' : 0, zIndex: 4 - i }}>{em}</div>
              ))}
            </div>
            <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.6)' }}>
              <strong style={{ color: '#fff' }}>247 Canadian restaurants</strong> on the waitlist — <span style={{ color: '#60A5FA' }}>free migration</span> claimed by 38 so far
            </p>
          </div>
        </div>
      </main>

      {/* Ticker */}
      <div style={{ overflow: 'hidden', borderTop: '1px solid rgba(59,130,246,0.1)', borderBottom: '1px solid rgba(59,130,246,0.1)', padding: '14px 0', position: 'relative', zIndex: 10 }}>
        <div style={{ display: 'flex', gap: '48px', animation: 'ticker 30s linear infinite', whiteSpace: 'nowrap' }}>
          {[...tickerItems, ...tickerItems].map((item, i) => (
            <span key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', fontWeight: 600, color: 'rgba(255,255,255,0.5)', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#2563EB', display: 'inline-block', flexShrink: 0 }} />
              {item}
            </span>
          ))}
        </div>
      </div>

      {/* Footer */}
      <footer style={{ position: 'relative', zIndex: 10, textAlign: 'center', padding: '32px 40px', borderTop: '1px solid rgba(59,130,246,0.08)', marginTop: '20px' }}>
        <img src={LOGO_URL} alt="OrderFlow" style={{ height: '32px', objectFit: 'contain', marginBottom: '12px', opacity: 0.7 }} />
        <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.3)' }}>© 2025 OrderFlow · Coming Soon to Canada · <a href="mailto:canada@orderz.online" style={{ color: '#60A5FA', textDecoration: 'none' }}>canada@orderz.online</a></p>
      </footer>

      <style>{`
        @keyframes ticker {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        input::placeholder { color: rgba(255,255,255,0.3); }
        input:focus { border-color: rgba(59,130,246,0.5) !important; }
        a:hover { opacity: 0.85; }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}