import React from 'react';
import { CheckCircle } from 'lucide-react';
import { getPlans } from '@/lib/plans';

const BASE_PACKAGES = [
  {
    name: 'Starter', key: 'standard', price_monthly: 29.99, price_yearly: 251.88,
    description: 'Perfect for getting started', badge: '', is_popular: false,
    features: [
      { text: '30 Days Free Trial', included: true },
      { text: 'Digital Menu with QR Code', included: true },
      { text: 'Unlimited Menu Items', included: true },
      { text: 'Unlimited Orders', included: true },
      { text: 'WhatsApp Integration', included: true },
      { text: 'Online Payments (Square)', included: true },
      { text: 'Guest Checkout', included: true },
      { text: 'Scheduled Ordering', included: true },
      { text: 'Free Menu Migration from GloriaFood to OrderFlow', included: true }],
  },
  {
    name: 'Standard', key: 'standard_paid', price_monthly: 59.99, price_yearly: 479.88,
    description: 'For restaurants ready to accept online orders', badge: '', is_popular: false,
    features: [
      { text: 'Everything in Starter', included: true },
      { text: 'Customer CRM', included: true },
      { text: 'Design Studio', included: true },
      { text: 'Branded Ordering Website', included: true },
      { text: '* PWA Mobile App', included: true },
      { text: 'Order Management System', included: true },
      { text: 'Online Payments', included: true },
      { text: 'QR tableside ordering', included: true },
      { text: 'Table booking / reservations', included: true },
      { text: 'Delivery zone management', included: true },
      { text: 'Pause Ordering with countdown timer', included: true },
      { text: 'Coupons & Promo Codes', included: true },
      { text: 'Basic order analytics (daily orders, revenue, top items)', included: true },
      { text: 'Loyalty Program', included: true },
      { text: 'Digital Gift Cards', included: true }],
  },
  {
    name: 'All in One Package', price_monthly: 99.99, price_yearly: 959.88,
    description: 'For growing businesses', badge: 'POPULAR', is_popular: true,
    features: [
      { text: 'Everything in Starter and Standard', included: true },
      { text: '** Android/iOS App', included: true },
      { text: 'POS System (Counter Sales)', included: true },
      { text: 'Kitchen Display System', included: true },
      { text: 'Floor & Table Management', included: true },
      { text: 'Staff Management & Roles', included: true },
      { text: 'Sales Analytics & Insights', included: true },
      { text: 'Delivery Management', included: true },
      { text: 'Rider Cash Reconciliation', included: true }],
  },
];

export default function EditorialPricing({ platformSettings, billingCycle, setBillingCycle, onSelect }) {
  const packages = getPlans(platformSettings) || BASE_PACKAGES.filter((p) => !(p.is_enterprise || p.name === 'Enterprise'));
  const tone = (pkg, i) => (pkg.is_popular ? 'c' : pkg.key === 'standard_paid' ? 'b' : i === 1 ? 'b' : 'a');

  return (
    <section id="pricing" className="band">
      <h2 className="sech">Simple Pricing</h2>
      <p className="sub-line">Start free, upgrade as you grow</p>

      <div className="tg">
        <button type="button" className={`btn ${billingCycle === 'monthly' ? 'pri' : ''}`} onClick={() => setBillingCycle('monthly')}>Monthly</button>
        <button type="button" className={`btn ${billingCycle === 'yearly' ? 'pri' : ''}`} onClick={() => setBillingCycle('yearly')}>
          Yearly <span className="save">Save 20%</span>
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
              {billingCycle === 'monthly' ? (
                <>
                  <span className="pr">{pkg.price_monthly === 0 ? 'Free' : `CAD$ ${pkg.price_monthly.toLocaleString()}`}</span>
                  <p className="pm">{pkg.price_monthly > 0 ? '/month' : 'forever'}</p>
                </>
              ) : (
                <>
                  <span className="pr">
                    {pkg.price_yearly === 0 ? 'Free' : `CAD$ ${pkg.price_yearly / 12 % 1 === 0 ? pkg.price_yearly / 12 : (pkg.price_yearly / 12).toFixed(2)}`}
                  </span>
                  <p className="pm" style={{ fontWeight: 700, opacity: 0.95 }}>
                    {pkg.price_yearly > 0 ? 'per month when subscribe annually' : 'forever'}
                  </p>
                  {pkg.price_yearly > 0 && <p className="pm">CAD$ {pkg.price_yearly.toLocaleString()}/year</p>}
                </>
              )}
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
              {billingCycle === 'yearly' && pkg.price_yearly > 0 && pkg.name !== 'Starter' && (
                <li style={{ fontWeight: 700, borderTop: '1px solid #E6E9F0', paddingTop: 10 }}>
                  <CheckCircle />Free Custom Domain Name Included
                </li>
              )}
            </ul>
            <button
              type="button"
              className="btn"
              onClick={() => onSelect(pkg.key || pkg.name.toLowerCase().replace(/\s+/g, '_'), pkg.price_monthly === 0)}>
              {pkg.price_monthly === 0 ? 'Get Started Free' : 'Start 30-Day Free Trial'}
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