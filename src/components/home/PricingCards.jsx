import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckCircle, Star, ArrowRight } from 'lucide-react';
import { getPlans } from '@/lib/plans';

// Reusable pricing cards. Reads the three plans from the shared plan object
// (src/lib/plans.js) so pricing data is never duplicated. Reuses the existing
// card design from the homepage pricing section.
export default function PricingCards({ platformSettings, billingCycle = 'yearly', onSelect }) {
  const plans = getPlans(platformSettings);

  return (
    <div className="grid gap-8 max-w-6xl mx-auto md:grid-cols-3">
      {plans.map((pkg, index) => {
        const pkgGradient = pkg.is_popular
          ? 'from-emerald-500 to-teal-600'
          : pkg.key === 'standard_paid'
            ? 'from-purple-600 to-indigo-600'
            : 'from-blue-600 to-cyan-500';
        return (
          <Card
            key={pkg.key || index}
            id={`plan-${pkg.id}`}
            className={`relative overflow-hidden border-0 bg-gradient-to-br ${pkgGradient} transition-all shadow-lg hover:shadow-2xl hover:-translate-y-1 duration-300`}>
            <div className="absolute -top-16 -right-16 w-56 h-56 bg-white/10 rounded-full blur-3xl" />
            {pkg.badge && (
              <div className="absolute top-4 right-4 z-20">
                <Badge className="bg-white text-emerald-700 border-0 font-bold">{pkg.badge}</Badge>
              </div>
            )}
            <CardContent className="p-8 relative z-10">
              <div className="w-14 h-14 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center mb-6">
                <Star className="w-7 h-7 text-white" />
              </div>
              <h3 className="text-2xl font-bold mb-2 text-white">{pkg.name}</h3>
              <p className="mb-6 text-white/80">{pkg.description}</p>
              <div className="mb-6">
                {billingCycle === 'monthly' ? (
                  <>
                    <span className="text-5xl font-bold text-white">
                      {pkg.price_monthly === 0 ? 'Free' : `CAD$ ${pkg.price_monthly.toLocaleString()}`}
                    </span>
                    <span className="text-white/70">{pkg.price_monthly > 0 ? '/month' : ' forever'}</span>
                  </>
                ) : (
                  <div>
                    <span className="text-5xl font-bold text-white">
                      {pkg.price_yearly === 0
                        ? 'Free'
                        : `CAD$ ${pkg.price_yearly / 12 % 1 === 0 ? pkg.price_yearly / 12 : (pkg.price_yearly / 12).toFixed(2)}`}
                    </span>
                    <span className="text-white/90 font-bold block mt-2">
                      {pkg.price_yearly > 0 ? 'per month when subscribe annually' : ' forever'}
                    </span>
                    {pkg.price_yearly > 0 && (
                      <p className="text-white/60 text-sm mt-1">CAD$ {pkg.price_yearly.toLocaleString()}/year</p>
                    )}
                  </div>
                )}
              </div>
              <div className="space-y-3 mb-8">
                {pkg.features.filter((f) => f.included).map((feature, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <CheckCircle className="w-5 h-5 mt-0.5 flex-shrink-0 text-white" />
                    <div>
                      <span className="text-white/90">{feature.text}</span>
                      {feature.description && (
                        <p className="text-xs text-white/60 mt-0.5 leading-relaxed">{feature.description}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <Button
                onClick={() => onSelect && onSelect(pkg.key, pkg.price_monthly === 0)}
                className="w-full bg-white text-slate-900 hover:bg-white/90 font-semibold rounded-full">
                Choose {pkg.name}
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}