import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';

export default function Pakistan() {
  const [phone, setPhone] = useState('');
  const [resto, setResto] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [spots, setSpots] = useState(59);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!phone) return;
    setLoading(true);
    await base44.entities.PakistanWaitlist.create({
      phone: '+92' + phone.replace(/^0/, ''),
      restaurant_name: resto,
      status: 'new',
    });
    setSubmitted(true);
    setLoading(false);
  };

  const tickerItems = [
    'مفت منتقلی — پہلے ۱۰۰ کلائنٹس',
    'صفر کمیشن',
    'PKR ۱,۰۰۰ ماہانہ',
    'برانڈڈ موبائل ایپ',
    'مکمل POS سسٹم',
    'کچن ڈسپلے سسٹم',
    'واٹس ایپ آرڈرنگ',
    'QR ٹیبل آرڈر',
    'لائلٹی پروگرام',
    'فوڈپنڈا متبادل',
  ];

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap');

        .pk-root {
          --blue: #2563EB;
          --blue-mid: #3B82F6;
          --blue-lite: #60A5FA;
          --blue-glow: rgba(37,99,235,0.35);
          --card: #0D1220;
          --border: rgba(59,130,246,0.15);
          --muted: rgba(255,255,255,0.5);
          --dim: rgba(255,255,255,0.22);
          --green: #4ade80;
          --red-soft: #f87171;
          background: #000;
          color: #fff;
          font-family: 'Space Grotesk', sans-serif;
          min-height: 100vh;
          direction: rtl;
          overflow-x: hidden;
          position: relative;
        }

        .pk-root .urdu { font-family: 'Noto Nastaliq Urdu', serif; }

        /* orbs */
        .pk-orb {
          position: fixed;
          border-radius: 50%;
          filter: blur(80px);
          pointer-events: none;
          z-index: 0;
        }
        .pk-orb-1 { width: 520px; height: 520px; background: rgba(37,99,235,0.18); top: -120px; right: -100px; }
        .pk-orb-2 { width: 380px; height: 380px; background: rgba(59,130,246,0.12); bottom: 10%; left: -80px; }
        .pk-orb-3 { width: 280px; height: 280px; background: rgba(96,165,250,0.08); top: 45%; right: 30%; }

        .pk-top-line {
          position: fixed; top: 0; left: 0; right: 0; height: 2px;
          background: linear-gradient(90deg, transparent, #2563EB, #60A5FA, transparent);
          z-index: 100;
        }

        /* header */
        .pk-header {
          position: sticky; top: 0; z-index: 50;
          backdrop-filter: blur(16px);
          background: rgba(0,0,0,0.7);
          border-bottom: 1px solid rgba(59,130,246,0.12);
          padding: 14px 40px;
          display: flex; align-items: center; justify-content: space-between;
        }
        .pk-logo { display: flex; align-items: center; gap: 12px; }
        .pk-logo img { height: 36px; width: auto; }
        .pk-logo-text { font-family: 'Noto Nastaliq Urdu', serif; font-size: 15px; color: rgba(255,255,255,0.7); }
        .pk-flag { font-size: 22px; }

        /* main layout */
        .pk-main {
          position: relative; z-index: 1;
          max-width: 1200px; margin: 0 auto;
          padding: 60px 40px 80px;
          display: grid; grid-template-columns: 1fr 420px; gap: 60px;
        }
        @media(max-width: 900px) {
          .pk-main { grid-template-columns: 1fr; padding: 40px 20px; gap: 40px; }
          .pk-header { padding: 12px 20px; }
        }

        /* eyebrow */
        .pk-eyebrow { display: flex; align-items: center; gap: 10px; margin-bottom: 20px; }
        .pk-ey-line { width: 28px; height: 2px; background: var(--blue-mid); }
        .pk-ey-text { font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--blue-lite); font-family: 'Space Grotesk', sans-serif; }

        /* hero headline */
        .pk-hero-headline {
          font-family: 'Noto Nastaliq Urdu', serif;
          font-size: clamp(32px, 5vw, 52px);
          font-weight: 700; line-height: 1.5;
          margin-bottom: 20px;
        }
        .pk-u-blue { color: var(--blue-mid); }
        .pk-u-outline {
          -webkit-text-stroke: 1px rgba(255,255,255,0.5);
          color: transparent;
        }

        /* sub */
        .pk-sub {
          font-family: 'Noto Nastaliq Urdu', serif;
          font-size: 15px; line-height: 2.2;
          color: var(--muted); margin-bottom: 32px; max-width: 560px;
        }
        .pk-sub strong { color: #fff; }

        /* stats */
        .pk-stats { display: flex; gap: 28px; margin-bottom: 28px; flex-wrap: wrap; }
        .pk-stat { text-align: center; }
        .pk-stat-v { font-family: 'Space Grotesk', sans-serif; font-size: 28px; font-weight: 700; }
        .pk-acc { color: var(--blue-lite); }
        .pk-stat-l { font-family: 'Noto Nastaliq Urdu', serif; font-size: 11px; color: var(--muted); margin-top: 2px; }

        /* chips */
        .pk-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 36px; }
        .pk-chip {
          background: rgba(37,99,235,0.12);
          border: 1px solid rgba(59,130,246,0.2);
          border-radius: 20px; padding: 6px 14px;
          font-family: 'Noto Nastaliq Urdu', serif; font-size: 12px;
          color: rgba(255,255,255,0.75);
        }

        /* form section */
        .pk-form-section {
          background: rgba(13,18,32,0.8);
          border: 1px solid rgba(59,130,246,0.2);
          border-radius: 16px; padding: 28px;
        }
        .pk-form-lbl {
          font-family: 'Noto Nastaliq Urdu', serif;
          font-size: 13px; color: var(--blue-lite);
          margin-bottom: 18px; line-height: 2;
        }
        .pk-form-phone {
          position: relative; margin-bottom: 12px;
          display: flex; align-items: center;
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(59,130,246,0.25);
          border-radius: 10px; overflow: hidden;
        }
        .pk-form-phone input {
          flex: 1; background: transparent; border: none; outline: none;
          color: #fff; padding: 13px 14px 13px 90px;
          font-size: 15px; direction: ltr; text-align: left;
          font-family: 'Space Grotesk', sans-serif;
        }
        .pk-phone-prefix {
          position: absolute; left: 0;
          padding: 0 14px; font-size: 14px;
          color: var(--blue-lite); border-right: 1px solid rgba(59,130,246,0.2);
          height: 100%; display: flex; align-items: center;
          font-family: 'Space Grotesk', sans-serif; white-space: nowrap;
        }
        .pk-form-text {
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(59,130,246,0.25);
          border-radius: 10px; overflow: hidden; margin-bottom: 16px;
        }
        .pk-form-text input {
          width: 100%; background: transparent; border: none; outline: none;
          color: #fff; padding: 13px 14px;
          font-family: 'Noto Nastaliq Urdu', serif; font-size: 14px;
          direction: rtl; text-align: right;
        }
        .pk-form-text input::placeholder, .pk-form-phone input::placeholder { color: rgba(255,255,255,0.25); }
        .pk-form-btn {
          width: 100%; padding: 15px;
          background: linear-gradient(135deg, #2563EB, #3B82F6);
          border: none; border-radius: 10px; cursor: pointer;
          color: #fff; font-family: 'Noto Nastaliq Urdu', serif; font-size: 16px;
          font-weight: 700; letter-spacing: 0.01em;
          transition: opacity 0.2s, transform 0.1s;
        }
        .pk-form-btn:hover { opacity: 0.9; }
        .pk-form-btn:active { transform: scale(0.99); }
        .pk-form-btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .pk-success {
          background: rgba(74,222,128,0.1);
          border: 1px solid rgba(74,222,128,0.3);
          border-radius: 10px; padding: 14px 16px; margin-top: 14px;
          font-family: 'Noto Nastaliq Urdu', serif; font-size: 13px;
          color: var(--green); line-height: 2;
        }
        .pk-form-note {
          margin-top: 12px; text-align: center;
          font-size: 11px; color: var(--dim);
          font-family: 'Noto Nastaliq Urdu', serif;
        }

        /* right column */
        .pk-right { display: flex; flex-direction: column; gap: 16px; }

        /* price card */
        .pk-price-card {
          background: var(--card);
          border: 1px solid rgba(59,130,246,0.2);
          border-radius: 16px; overflow: hidden;
        }
        .pk-pc-header {
          background: linear-gradient(135deg, rgba(37,99,235,0.3), rgba(59,130,246,0.15));
          border-bottom: 1px solid rgba(59,130,246,0.15);
          padding: 16px 20px; display: flex; align-items: center; justify-content: space-between;
        }
        .pk-pc-title { font-family: 'Noto Nastaliq Urdu', serif; font-size: 14px; font-weight: 600; }
        .pk-pc-flag { font-size: 20px; }
        .pk-pc-plans { padding: 0; }
        .pk-pc-plan {
          padding: 16px 20px; display: flex; align-items: center; justify-content: space-between;
          border-bottom: 1px solid rgba(59,130,246,0.08);
        }
        .pk-pc-plan.featured { background: rgba(37,99,235,0.08); }
        .pk-pc-plan-left { display: flex; flex-direction: column; gap: 3px; }
        .pk-pc-type { font-size: 10px; color: var(--blue-lite); text-transform: uppercase; letter-spacing: 0.1em; }
        .pk-pc-name { font-family: 'Noto Nastaliq Urdu', serif; font-size: 14px; color: #fff; }
        .pk-pc-plan-right { text-align: left; }
        .pk-pc-price { font-family: 'Space Grotesk', sans-serif; font-weight: 700; color: var(--blue-lite); }
        .pk-pc-price.big { font-size: 28px; }
        .pk-pc-price:not(.big) { font-size: 20px; color: rgba(255,255,255,0.6); }
        .pk-pc-per { font-size: 10px; color: var(--muted); font-family: 'Noto Nastaliq Urdu', serif; margin-top: 2px; }
        .pk-pc-zero {
          padding: 12px 20px; text-align: center;
          font-family: 'Noto Nastaliq Urdu', serif; font-size: 12px;
          color: var(--green); border-top: 1px solid rgba(59,130,246,0.08);
        }

        /* savings card */
        .pk-savings-card {
          background: var(--card); border: 1px solid rgba(59,130,246,0.15);
          border-radius: 16px; padding: 20px;
        }
        .pk-sc-lbl { font-family: 'Noto Nastaliq Urdu', serif; font-size: 12px; color: var(--muted); margin-bottom: 14px; }
        .pk-sc-row { display: flex; justify-content: space-between; align-items: center; padding: 7px 0; border-bottom: 1px solid rgba(255,255,255,0.04); }
        .pk-sc-n { font-family: 'Noto Nastaliq Urdu', serif; font-size: 12px; color: var(--muted); }
        .pk-sc-v { font-family: 'Space Grotesk', sans-serif; font-size: 13px; font-weight: 600; direction: ltr; }
        .pk-sc-v.neutral { color: #fff; }
        .pk-sc-v.bad { color: var(--red-soft); }
        .pk-sc-v.good { color: var(--green); }
        .pk-sc-total {
          margin-top: 14px; padding: 14px;
          background: rgba(37,99,235,0.12); border-radius: 10px;
          display: flex; justify-content: space-between; align-items: center;
        }
        .pk-sc-total-lbl { font-family: 'Noto Nastaliq Urdu', serif; font-size: 13px; color: rgba(255,255,255,0.7); }
        .pk-sc-total-val { font-family: 'Space Grotesk', sans-serif; font-size: 20px; font-weight: 700; color: var(--green); direction: ltr; }

        /* migration card */
        .pk-mig-card {
          background: linear-gradient(135deg, rgba(37,99,235,0.15), rgba(13,18,32,0.9));
          border: 1px solid rgba(59,130,246,0.3); border-radius: 16px; overflow: hidden;
        }
        .pk-mig-top {
          padding: 12px 20px; display: flex; justify-content: space-between; align-items: center;
          border-bottom: 1px solid rgba(59,130,246,0.15);
        }
        .pk-mig-badge {
          display: flex; align-items: center; gap: 6px;
          font-size: 10px; color: var(--blue-lite); text-transform: uppercase; letter-spacing: 0.1em;
        }
        .pk-mig-dot {
          width: 6px; height: 6px; border-radius: 50%;
          background: var(--blue-mid);
          animation: pulse-dot 2s infinite;
        }
        @keyframes pulse-dot {
          0%,100% { opacity:1; transform:scale(1); }
          50% { opacity:0.5; transform:scale(1.3); }
        }
        .pk-mig-spots { font-family: 'Noto Nastaliq Urdu', serif; font-size: 11px; color: var(--muted); }
        .pk-mig-spots strong { color: var(--blue-lite); }
        .pk-mig-body { padding: 20px; }
        .pk-mig-headline {
          font-family: 'Noto Nastaliq Urdu', serif; font-size: 17px;
          font-weight: 700; line-height: 1.8; margin-bottom: 10px;
        }
        .pk-hl { color: var(--blue-mid); }
        .pk-mig-text {
          font-family: 'Noto Nastaliq Urdu', serif; font-size: 12px;
          color: var(--muted); line-height: 2.2; margin-bottom: 14px;
        }
        .pk-mig-text strong { color: rgba(255,255,255,0.8); }
        .pk-mig-includes { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; }
        .pk-mig-item {
          background: rgba(37,99,235,0.15); border: 1px solid rgba(59,130,246,0.2);
          border-radius: 20px; padding: 4px 12px;
          font-family: 'Noto Nastaliq Urdu', serif; font-size: 11px;
          color: rgba(255,255,255,0.7);
        }
        .pk-mig-btn {
          display: block; width: 100%; padding: 13px;
          background: linear-gradient(135deg, #2563EB, #3B82F6);
          border: none; border-radius: 10px; cursor: pointer;
          color: #fff; font-family: 'Noto Nastaliq Urdu', serif; font-size: 14px;
          font-weight: 700; text-align: center; text-decoration: none;
          transition: opacity 0.2s; margin-bottom: 10px;
        }
        .pk-mig-btn:hover { opacity: 0.9; }
        .pk-mig-note { font-family: 'Noto Nastaliq Urdu', serif; font-size: 11px; color: var(--dim); text-align: center; }

        /* proof */
        .pk-proof {
          display: flex; align-items: center; gap: 14px;
          background: rgba(255,255,255,0.03);
          border: 1px solid rgba(255,255,255,0.06);
          border-radius: 12px; padding: 14px 18px;
        }
        .pk-proof-avs { display: flex; }
        .pk-av {
          width: 32px; height: 32px; border-radius: 50%;
          background: rgba(37,99,235,0.2); border: 2px solid rgba(37,99,235,0.3);
          display: flex; align-items: center; justify-content: center;
          font-size: 14px; margin-left: -8px;
        }
        .pk-av:first-child { margin-left: 0; }
        .pk-proof-text { font-family: 'Noto Nastaliq Urdu', serif; font-size: 12px; color: var(--muted); line-height: 1.8; }
        .pk-proof-text strong { color: #fff; }
        .pk-cities { display: block; font-size: 10px; color: var(--dim); margin-top: 3px; }

        /* ticker */
        .pk-ticker-wrap {
          position: relative; z-index: 1; overflow: hidden;
          border-top: 1px solid rgba(59,130,246,0.1);
          border-bottom: 1px solid rgba(59,130,246,0.1);
          padding: 10px 0; background: rgba(0,0,0,0.5);
        }
        .pk-ticker {
          display: flex; gap: 40px; width: max-content;
          animation: ticker-scroll 40s linear infinite;
        }
        @keyframes ticker-scroll {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        .pk-tick-item {
          display: flex; align-items: center; gap: 8px;
          font-family: 'Noto Nastaliq Urdu', serif; font-size: 12px;
          color: var(--muted); white-space: nowrap;
        }
        .pk-tick-dot { width: 4px; height: 4px; border-radius: 50%; background: var(--blue-mid); }

        /* footer */
        .pk-footer {
          position: relative; z-index: 1;
          border-top: 1px solid rgba(59,130,246,0.1);
          padding: 24px 40px; text-align: center;
          font-size: 12px; color: var(--dim);
          font-family: 'Noto Nastaliq Urdu', serif;
        }
      `}</style>

      <div className="pk-root">
        <div className="pk-top-line" />
        <div className="pk-orb pk-orb-1" />
        <div className="pk-orb pk-orb-2" />
        <div className="pk-orb pk-orb-3" />

        {/* Header */}
        <header className="pk-header">
          <div className="pk-logo">
            <img
              src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png"
              alt="OrderFlow"
            />
            <span className="pk-logo-text">آرڈر فلو</span>
          </div>
          <span className="pk-flag">🇵🇰</span>
        </header>

        {/* Main */}
        <main className="pk-main">
          {/* Left column */}
          <div>
            <div className="pk-eyebrow">
              <div className="pk-ey-line" />
              <span className="pk-ey-text">ریستوران انقلاب · پاکستان</span>
            </div>

            <div className="pk-hero-headline">
              <span className="pk-u-blue">فوڈپنڈا</span> کو<br />
              کمیشن دینا بند کریں<br />
              <span className="pk-u-outline">اپنا برانڈ، اپنا آرڈر</span>
            </div>

            <p className="pk-sub">
              فوڈپنڈا اور چیتا آپ کے ریستوران سے ہر آرڈر پر <strong>۲۸ سے ۳۰ فیصد کمیشن</strong> لے رہے ہیں۔
              آرڈر فلو آپ کو دیتا ہے اپنا برانڈڈ موبائل ایپ، مکمل POS سسٹم، کچن ڈسپلے،
              واٹس ایپ آرڈرنگ اور QR ٹیبل آرڈرنگ — صرف <strong>PKR ۱,۰۰۰ ماہانہ (سالانہ پلان)</strong>۔
              کوئی کمیشن نہیں، کبھی نہیں۔
            </p>

            <div className="pk-stats">
              {[
                { v: '0%', l: 'کمیشن' },
                { v: '1,000', l: 'PKR ماہانہ' },
                { v: '10m', l: 'سیٹ اپ کا وقت' },
              ].map((s, i) => (
                <div key={i} className="pk-stat">
                  <div className="pk-stat-v"><span className="pk-acc">{s.v}</span></div>
                  <div className="pk-stat-l">{s.l}</div>
                </div>
              ))}
            </div>

            <div className="pk-chips">
              {['📱 برانڈڈ ایپ','🖥️ مکمل POS سسٹم','📟 کچن ڈسپلے','💬 واٹس ایپ آرڈر','🔲 QR ٹیبل آرڈر','❤️ لائلٹی پروگرام'].map((c,i) => (
                <div key={i} className="pk-chip">{c}</div>
              ))}
            </div>

            {/* Form */}
            <div className="pk-form-section" id="waitlist">
              <div className="pk-form-lbl">پہلے ۱۰۰ کلائنٹس کو مفت منتقلی ملے گی — ابھی اپنی جگہ محفوظ کریں</div>

              {submitted ? (
                <div className="pk-success">
                  ✓ شکریہ! ہم ۲۴ گھنٹوں میں واٹس ایپ پر آپ سے رابطہ کریں گے اور مفت منتقلی ترتیب دیں گے۔ جزاک اللہ خیر۔
                </div>
              ) : (
                <form onSubmit={handleSubmit}>
                  <div className="pk-form-phone">
                    <input
                      type="tel"
                      id="phone"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      placeholder="300 0000000"
                      required
                    />
                    <div className="pk-phone-prefix">🇵🇰 +92</div>
                  </div>

                  <div className="pk-form-text">
                    <input
                      type="text"
                      id="resto"
                      value={resto}
                      onChange={e => setResto(e.target.value)}
                      placeholder="ریستوران کا نام — مثلاً: الفاروق ریستوران، لاہور"
                    />
                  </div>

                  <button type="submit" className="pk-form-btn" disabled={loading}>
                    {loading ? '...' : '← مفت منتقلی کا دعویٰ کریں'}
                  </button>
                </form>
              )}

              <div className="pk-form-note">کوئی کریڈٹ کارڈ نہیں · مفت منتقلی · پہلا مہینہ مفت</div>
            </div>
          </div>

          {/* Right column */}
          <div className="pk-right">

            {/* Price card */}
            <div className="pk-price-card">
              <div className="pk-pc-header">
                <div className="pk-pc-title">آرڈر فلو پاکستان</div>
                <span className="pk-pc-flag">🇵🇰</span>
              </div>
              <div className="pk-pc-plans">
                <div className="pk-pc-plan featured">
                  <div className="pk-pc-plan-left">
                    <span className="pk-pc-type">بہترین قیمت — سالانہ</span>
                    <span className="pk-pc-name">سالانہ پلان</span>
                    <span style={{fontFamily:"'Noto Nastaliq Urdu',serif",fontSize:'12px',color:'rgba(255,255,255,0.4)',direction:'ltr',textAlign:'left'}}>PKR 12,000 / سال</span>
                  </div>
                  <div className="pk-pc-plan-right">
                    <div className="pk-pc-price big">1,000<span style={{fontSize:'13px',opacity:0.6}}>/mo</span></div>
                    <div className="pk-pc-per">PKR — سالانہ ادائیگی</div>
                  </div>
                </div>
                <div className="pk-pc-plan">
                  <div className="pk-pc-plan-left">
                    <span className="pk-pc-type">لچکدار — ماہانہ</span>
                    <span className="pk-pc-name">ماہانہ پلان</span>
                    <span style={{fontFamily:"'Noto Nastaliq Urdu',serif",fontSize:'12px',color:'rgba(255,255,255,0.4)'}}>کوئی طویل وعدہ نہیں</span>
                  </div>
                  <div className="pk-pc-plan-right">
                    <div className="pk-pc-price">2,000<span style={{fontSize:'12px',opacity:0.6}}>/mo</span></div>
                    <div className="pk-pc-per">PKR — جب چاہیں منسوخ کریں</div>
                  </div>
                </div>
              </div>
              <div className="pk-pc-zero">ہر آرڈر پر صفر کمیشن</div>
            </div>

            {/* Savings card */}
            <div className="pk-savings-card">
              <div className="pk-sc-lbl">ماہانہ بچت — فوڈپنڈا بمقابلہ آرڈر فلو</div>
              <div className="pk-sc-row">
                <span className="pk-sc-n">ماہانہ ڈیلیوری آمدنی</span>
                <span className="pk-sc-v neutral">PKR 3,00,000</span>
              </div>
              <div className="pk-sc-row">
                <span className="pk-sc-n">فوڈپنڈا کا کمیشن (۲۸٪)</span>
                <span className="pk-sc-v bad">− PKR 84,000</span>
              </div>
              <div className="pk-sc-row">
                <span className="pk-sc-n">آرڈر فلو (سالانہ پلان)</span>
                <span className="pk-sc-v good">− PKR 1,000</span>
              </div>
              <div className="pk-sc-total">
                <div className="pk-sc-total-lbl">ہر مہینے آپ کی بچت</div>
                <div className="pk-sc-total-val">PKR 83,000</div>
              </div>
            </div>

            {/* Migration card */}
            <div className="pk-mig-card">
              <div className="pk-mig-top">
                <div className="pk-mig-badge">
                  <div className="pk-mig-dot" />
                  محدود پیشکش
                </div>
                <div className="pk-mig-spots">صرف <strong>{spots}</strong> جگہیں باقی</div>
              </div>
              <div className="pk-mig-body">
                <div className="pk-mig-headline">
                  <span className="pk-hl">مفت منتقلی</span> — پہلے ۱۰۰ کلائنٹس کے لیے
                </div>
                <div className="pk-mig-text">
                  GloriaFood، کسی اور پلیٹ فارم یا واٹس ایپ سے منتقل ہو رہے ہیں؟
                  ہم آپ کا <strong>پورا سیٹ اپ بالکل مفت</strong> کریں گے —
                  مینو، سیٹنگز، ڈیلیوری زونز، اسٹاف ٹریننگ اور لائیو سپورٹ — سب کچھ۔
                </div>
                <div className="pk-mig-includes">
                  {['مینو درآمد','مکمل سیٹ اپ','ڈیلیوری زونز','اسٹاف ٹریننگ','لائیو سپورٹ'].map((item,i) => (
                    <span key={i} className="pk-mig-item">{item}</span>
                  ))}
                </div>
                <a href="#waitlist" className="pk-mig-btn">← مفت منتقلی لیں</a>
                <div className="pk-mig-note">💬 واٹس ایپ پر ڈیمو بک کریں — ۱۰ منٹ میں لائیو</div>
              </div>
            </div>

            {/* Proof */}
            <div className="pk-proof">
              <div className="pk-proof-avs">
                {['🍕','🥘','☕','🍗'].map((e,i) => (
                  <div key={i} className="pk-av">{e}</div>
                ))}
              </div>
              <div className="pk-proof-text">
                <strong>۱۸۳ پاکستانی ریستوران</strong> انتظار کی فہرست میں ہیں —
                ۴۱ نے مفت منتقلی کا دعویٰ کر لیا
                <span className="pk-cities">لاہور · کراچی · اسلام آباد · ملتان</span>
              </div>
            </div>
          </div>
        </main>

        {/* Ticker */}
        <div className="pk-ticker-wrap">
          <div className="pk-ticker">
            {[...tickerItems, ...tickerItems].map((item, i) => (
              <div key={i} className="pk-tick-item">
                <div className="pk-tick-dot" />
                {item}
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <footer className="pk-footer">
          © 2024 آرڈر فلو پاکستان — تمام حقوق محفوظ ہیں
        </footer>
      </div>
    </>
  );
}