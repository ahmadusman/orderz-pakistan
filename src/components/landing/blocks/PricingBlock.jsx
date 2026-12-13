import React from 'react';
import { CheckCircle } from 'lucide-react';
import FadeIn from '@/components/landing/FadeIn';
import usePlans from '@/hooks/usePlans';
import { planPrice } from '@/lib/plans';

// `pricing` block — plan cards rendered from PlatformSettings.packages (the same
// source the Home pricing cards, /Pricing and checkout read), so the landing
// block can never show a price or feature the admin did not set. The block's own
// copy (eyebrow, heading, note) still comes from LandingContent.
const CARD_COLOR = {
  starter: '#6B7280',
  allinone: '#22C55E',
  multibranch: '#8B5CF6',
};

export default function PricingBlock({ data = {} }) {
  const { eyebrow, heading, note } = data;
  const { plans } = usePlans();

  if (plans.length === 0) return null;

  return (
    <section id="pricing" className="py-24 bg-slate-50">
      <div className="max-w-7xl mx-auto px-6">
        <FadeIn>
          <div className="text-center mb-16">
            {eyebrow && (
              <span className="inline-block px-4 py-1.5 rounded-full bg-violet-100 text-violet-700 text-sm font-semibold mb-4">{eyebrow}</span>
            )}
            {heading && <h2 className="text-4xl font-black text-gray-900 mb-4">{heading}</h2>}
            {note && <p className="text-gray-500 max-w-xl mx-auto">{note}</p>}
          </div>
        </FadeIn>

        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-6">
          {plans.map((plan, i) => {
            const color = CARD_COLOR[plan.id] || '#6366F1';
            const popular = plan.isPopular;
            const price = planPrice(plan, 'monthly');
            const cta = plan.isCustom
              ? { label: 'Contact Us', href: '/VendorOnboarding' }
              : { label: 'Start Free Trial', href: '/VendorOnboarding' };
            const features = plan.features.filter((f) => f.included).map((f) => f.text);
            return (
              <FadeIn key={plan.key || plan.id || i} delay={i * 80}>
                <div className={`relative bg-white rounded-3xl p-7 border-2 shadow-sm hover:shadow-xl transition-all flex flex-col ${popular ? 'border-blue-400 shadow-blue-100 scale-105' : 'border-gray-100'}`}>
                  {popular && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-blue-600 text-white text-xs font-bold shadow-lg">
                      {plan.badge || 'Most Popular'}
                    </div>
                  )}
                  <div className="mb-6">
                    <div className="w-12 h-12 rounded-2xl mb-4 flex items-center justify-center" style={{ backgroundColor: `${color}18` }}>
                      <div className="w-5 h-5 rounded-lg" style={{ backgroundColor: color }} />
                    </div>
                    <h3 className="font-black text-gray-900 text-lg mb-1">{plan.name}</h3>
                    <p className="text-gray-500 text-xs mb-4">{plan.description}</p>
                    <div className="flex items-end gap-1">
                      <span className="text-4xl font-black text-gray-900">{price.main}</span>
                      <span className="text-gray-400 text-sm mb-1">{price.period}</span>
                    </div>
                  </div>
                  <ul className="space-y-3 mb-8 flex-1">
                    {features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5 text-sm text-gray-600">
                        <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color }} />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <a href={cta.href}
                    className="block text-center py-3.5 rounded-2xl font-bold text-sm transition"
                    style={popular ? { backgroundColor: color, color: 'white' } : { backgroundColor: `${color}18`, color }}
                  >
                    {cta.label}
                  </a>
                </div>
              </FadeIn>
            );
          })}
        </div>
      </div>
    </section>
  );
}