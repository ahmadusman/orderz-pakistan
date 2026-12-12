import React from 'react';
import { CheckCircle, Zap, ArrowRight, Infinity as InfinityIcon } from 'lucide-react';
import { formatPKR, PLANS_BY_ID } from '@/lib/plans';

const OFFER_IMG = 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/551840172_generated_7d060ec8.jpg';

const LIFETIME_PRICE = 199000;
const YEARLY_PRICE = PLANS_BY_ID.allinone.annualTotal;

// Founding Member Offer — one-time PKR lifetime license for the first 50 restaurants.
// Rendered on the home page directly below the pricing cards.
export default function FoundingOffer({ onClaim }) {
  return (
    <section id="founding-offer" className="fo">
      <div className="rib">⚡ LIMITED — FIRST 50 RESTAURANTS</div>
      <span className="badge"><Zap className="w-3.5 h-3.5" />Founding Member Offer</span>
      <h2>Lifetime Access for {formatPKR(LIFETIME_PRICE)}</h2>
      <p className="lead">One payment. Yours forever. We're opening just 50 founding spots for restaurants who help us build OrderFlow.</p>

      <div className="fg">
        <div>
          <div>
            <span className="big">{formatPKR(LIFETIME_PRICE)}</span>
            <span className="old">{formatPKR(YEARLY_PRICE)}/yr</span>
          </div>
          <div className="once"><InfinityIcon className="w-5 h-5" />Paid once — never billed again</div>
          <p className="fnote">
            Regular price for the All-in-One package is {formatPKR(YEARLY_PRICE)}/year. Founding members pay once and keep every All-in-One feature, for life.
          </p>
          <div style={{ marginTop: 22 }}>
            <button type="button" className="btn pri" onClick={onClaim}>
              Claim Your Founding Spot <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <p className="fnote" style={{ fontSize: 12 }}>
            Only 50 licenses will ever be sold at this price. When they're gone, the offer closes.
          </p>
        </div>
        <div className="fbox">
          <h6>Your founding license includes, forever:</h6>
          <img src={OFFER_IMG} alt="Takeaway bag and menu on linen" style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', display: 'block' }} />
          <ul>
            {[
              'The full All-in-One package — every feature',
              'Branded ordering website & PWA mobile app',
              'Online payments & QR tableside ordering',
              'Loyalty, Gift Cards, CRM & WhatsApp Marketing',
              'Sales analytics & delivery management',
              'Zero commission — you keep 100% of every order',
            ].map((f) => (
              <li key={f}><CheckCircle />{f}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}