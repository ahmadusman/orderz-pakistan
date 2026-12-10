import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, ShieldCheck, TrendingDown } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { PLANS_BY_ID } from '@/lib/plans';

// Commission rate options the vendor selects. Five steps — 28% sits between
// the common full-service tiers so nobody is forced to over- or understate.
const RATES = [15, 20, 25, 28, 30];
const DEFAULT_RATE = 28;

// Market config. Detection is unchanged: 'of_market' localStorage → browser
// language → default Canada. The vendor can also switch manually above.
// The Standard plan's annual total is read from the shared plan definition
// object (src/lib/plans) — never hardcoded — so a price change updates this
// calculator, the pricing cards and the FAQ together. The plan object is
// CAD-only; Pakistan's own Standard price (PKR 1,000/mo → 12,000/yr, carried
// from the previous version of this calculator) lives here as market config.
const MARKETS = {
  CA: {
    code: 'CA',
    name: 'Canada',
    symbol: 'CAD$',
    orderflowAnnual: PLANS_BY_ID.standard.annualTotal,
    platformsLabel: 'Uber Eats, DoorDash or SkipTheDishes',
  },
  PK: {
    code: 'PK',
    name: 'Pakistan',
    symbol: 'PKR ',
    orderflowAnnual: 12000, // PKR — Pakistan's own Standard price
    platformsLabel: 'Foodpanda',
  },
};

const ORDERS_TICKS = [5, 25, 50, 100, 150, 200];
const AVG_TICKS = [10, 30, 50, 70, 90, 120];

function detectMarket() {
  try {
    const stored = localStorage.getItem('of_market');
    if (stored === 'CA' || stored === 'PK') return stored;
  } catch {}
  try {
    const lang = (navigator.language || (navigator.languages && navigator.languages[0]) || '').toUpperCase();
    if (lang.includes('PK') || lang.includes('UR')) return 'PK';
    if (lang.includes('CA')) return 'CA';
  } catch {}
  return 'CA';
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = () => setReduced(mq.matches);
    handler();
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);
  return reduced;
}

// Count-up animation (200ms, easeOutCubic). Snaps instantly when reduced-motion.
function useAnimatedNumber(target, reduced, duration = 200) {
  const [display, setDisplay] = useState(target);
  const fromRef = useRef(target);
  useEffect(() => {
    if (reduced) { setDisplay(target); fromRef.current = target; return; }
    const from = fromRef.current;
    if (from === target) { setDisplay(target); return; }
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (target - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else { setDisplay(target); fromRef.current = target; }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, duration]);
  return display;
}

// Whole units, market thousands separator, market currency prefix.
function formatMoney(value, market) {
  const m = MARKETS[market];
  const grouped = new Intl.NumberFormat('en-US').format(Math.max(0, Math.round(value)));
  return `${m.symbol}${grouped}`;
}

// Labelled range slider with tick marks. Native <input type="range"> is
// keyboard-operable; the live value is announced via aria-valuetext.
function SliderControl({ id, label, min, max, step, value, onChange, ticks, formatValue, ariaValueText }) {
  const pos = (t) => ((t - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <label htmlFor={id}>{label}</label>
        <span aria-hidden="true" className="val tabular-nums whitespace-nowrap">{formatValue(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={ariaValueText(value)}
      />
      <div className="tick relative h-4 mt-1 tabular-nums select-none">
        {ticks.map((t) => (
          <span
            key={t}
            className="absolute"
            style={
              pos(t) === 0 ? { left: 0 } :
              pos(t) === 100 ? { right: 0 } :
              { left: `${pos(t)}%`, transform: 'translateX(-50%)' }
            }>
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function CommissionCalculator({ onGetStarted }) {
  const [market, setMarket] = useState(detectMarket);
  const m = MARKETS[market];
  const [ordersPerDay, setOrdersPerDay] = useState(20);
  const [averageOrder, setAverageOrder] = useState(28);
  const [ratePct, setRatePct] = useState(DEFAULT_RATE);

  const reduced = usePrefersReducedMotion();

  const rate = ratePct / 100;
  const annualCommission = ordersPerDay * averageOrder * 365 * rate;
  // Floor so the saving figure never exceeds the honest arithmetic.
  const kept = Math.max(0, Math.floor(annualCommission - m.orderflowAnnual));

  const animCommission = useAnimatedNumber(annualCommission, reduced);
  const animKept = useAnimatedNumber(kept, reduced);

  // Analytics: record calculator interaction (high-intent signal).
  const mountedRef = useRef(false);
  useEffect(() => {
    if (!mountedRef.current) { mountedRef.current = true; return; }
    try {
      base44.analytics.track({
        eventName: 'commission_calculator_change',
        properties: { market, orders_per_day: ordersPerDay, average_order: averageOrder, commission_rate: ratePct },
      });
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordersPerDay, averageOrder, ratePct, market]);

  const handleMarketChange = (mk) => {
    setMarket(mk);
    try { localStorage.setItem('of_market', mk); } catch {}
  };

  const handleTrial = () => {
    try {
      base44.analytics.track({
        eventName: 'commission_calculator_trial_signup',
        properties: { market, orders_per_day: ordersPerDay, average_order: averageOrder, commission_rate: ratePct, annual_commission: annualCommission, annual_keep: kept },
      });
    } catch {}
    onGetStarted?.();
  };

  return (
    <div className="calc-card">
      <h3 className="ctitle">How much are aggregators taking from you?</h3>

      <div role="group" aria-label="Select your market" className="seg">
        {Object.values(MARKETS).map((mk) => (
          <button
            key={mk.code}
            type="button"
            onClick={() => handleMarketChange(mk.code)}
            aria-pressed={market === mk.code}>
            {mk.name} ({mk.symbol.trim()})
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-6 mb-6">
        <SliderControl
          id="orders-slider"
          label="Online orders on an average day"
          min={5}
          max={200}
          step={5}
          value={ordersPerDay}
          onChange={setOrdersPerDay}
          ticks={ORDERS_TICKS}
          formatValue={(v) => `${v} orders`}
          ariaValueText={(v) => `${v} orders a day`}
        />
        <SliderControl
          id="avg-slider"
          label="Average value of an order"
          min={10}
          max={120}
          step={1}
          value={averageOrder}
          onChange={setAverageOrder}
          ticks={AVG_TICKS}
          formatValue={(v) => `${m.symbol}${v}`}
          ariaValueText={(v) => `${m.symbol.trim()} ${v} per order`}
        />
      </div>

      <div>
        <p id="rate-label" className="rl mb-2">Commission you pay {m.platformsLabel}</p>
        <div role="group" aria-labelledby="rate-label" className="rate">
          {RATES.map((r) => (
            <button key={r} type="button" onClick={() => setRatePct(r)} aria-pressed={ratePct === r}>
              {r}%
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite" className="res">
        <div className="loss">
          <div className="rlab"><TrendingDown className="w-4 h-4" aria-hidden="true" />Delivery apps take</div>
          <p className="fig">{formatMoney(animCommission, market)}</p>
          <p className="note"><b>a year.</b> Charged on every order, forever. It rises as you grow.</p>
        </div>
        <div className="keep">
          <div className="rlab"><ShieldCheck className="w-4 h-4" aria-hidden="true" />OrderFlow costs</div>
          <p className="fig">{formatMoney(m.orderflowAnnual, market)}</p>
          <p className="note"><b>a year, Standard plan.</b> No commission, no per-order fee, no order cap. Payments go to your own account.</p>
        </div>
      </div>

      <p className="sum">You&rsquo;d keep <b>{formatMoney(animKept, market)}</b> a year</p>

      <p className="fine">
        Based on the commission rate you selected and 365 trading days. Your actual rate depends on your agreement with each platform.
      </p>

      <div style={{ textAlign: 'center', marginTop: 22 }}>
        <button type="button" onClick={handleTrial} className="btn pri">
          Start 30-Day Free Trial <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}