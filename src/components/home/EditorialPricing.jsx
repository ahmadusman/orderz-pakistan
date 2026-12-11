import React from 'react';
import { CheckCircle } from 'lucide-react';
import { getPlans, planPrice } from '@/lib/plans';



export default function EditorialPricing({ platformSettings, billingCycle, setBillingCycle, onSelect }) {
  const packages = getPlans(platformSettings).filter((p) => !(p.is_enterprise || p.name === 'Enterprise'));
  const tone = (pkg, i) => (pkg.is_popular ? 'c' : pkg.key === 'standard_paid' ? 'b' : i === 1 ? 'b' : 'a');

  return (
    <section id="pricing" className="band">
      <h2 className="sech">Simple Pricing</h2>
      <p className="sub-line">Start free, upgrade as you grow</p>

      <div className="tg">
        <button type="button" className={`btn ${billingCycle === 'monthly' ? 'pri' : ''}`} onClick={() => setBillingCycle('monthly')}>Monthly</button>
        <button type="button" className={`btn ${billingCycle === 'yearly' ? 'pri' : ''}`} onClick={() => setBillingCycle('yearly')}>
          Yearly <span className="save">Best value</span>
        </button>
      </div>

      <div className="pills">
        <span>0% Commission — You Keep 100% of Every Order, Paid Directly to Your Own Square Account</span>
        <span>No hidden fees — ever</span>
      </div>

      <div className="pl">
        {packages.map((pkg, index) => (
          <div key={pkg.key || index} id={`plan-${pkg.id}`} className={`plan ${tone(pkg, index)}`}>
            {pkg.badge && <span className="pop">{pkg.badge}</span>}
            <h5>{pkg.name}</h5>
            <p className="pd">{pkg.description}</p>
            <div>
              {(() => {
                const price = planPrice(pkg, billingCycle);
                return (
                  <>
                    <span className="pr">{price.main}{price.period && <span style={{ fontSize: 16, fontWeight: 600 }}>{price.period}</span>}</span>
                    {price.note && <p className="pm" style={{ fontWeight: 700, opacity: 0.95 }}>{price.note}</p>}
                  </>
                );
              })()}
            </div>
            <ul>
              {pkg.features.filter((f) => f.included).map((f, i) => (
                <li key={i}>
                  <CheckCircle />
                  <span>
                    {f.text}
                    {f.description && <span style={{ display: 'block', fontSize: 11, opacity: 0.7 }}>{f.description}</span>}
                  </span>
                </li>
              ))}
              {billingCycle === 'yearly' && pkg.price_yearly > 0 && pkg.id !== 'starter' && (
                <li style={{ fontWeight: 700, borderTop: '1px solid #E6E9F0', paddingTop: 10 }}>
                  <CheckCircle />Free Custom Domain Name Included
                </li>
              )}
            </ul>
            <button
              type="button"
              className="btn"
              onClick={() => onSelect(pkg.key || pkg.name.toLowerCase().replace(/\s+/g, '_'), pkg.is_custom)}>
              {pkg.is_custom ? 'Contact Sales' : 'Start 30-Day Free Trial'}
            </button>
          </div>
        ))}
      </div>

      <div className="foot">
        <p><b>*</b> Launch your restaurant PWA APP in under an hour, from sign-up to menu upload.</p>
        <p><b>**</b> Vendors must hold both an Apple Developer Program account and a Google Play Console account. The initial app review and approval process typically takes 3 to 6 weeks.</p>
      </div>
    </section>
  );
}