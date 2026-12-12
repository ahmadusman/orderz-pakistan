import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, Calendar, Sparkles, CheckCircle2 } from 'lucide-react';
import { formatPKR } from '@/lib/plans';

export default function CheckoutStep({ pkg, billingCycle, setBillingCycle }) {
  if (!pkg) return null;

  // Yearly-only plans (Orderz Light) have no monthly price.
  const yearlyOnly = pkg.yearly_only === true || pkg.price_monthly == null;
  const isYearly = yearlyOnly || billingCycle === 'yearly';
  const price = isYearly ? pkg.price_yearly : pkg.price_monthly;
  const cycleLabel = isYearly ? 'year' : 'month';
  const recurringNote = isYearly
    ? `${formatPKR(pkg.price_yearly)} charged once per year`
    : `${formatPKR(pkg.price_monthly)} charged every month`;

  return (
    <div className="space-y-6">
      {/* No credit card required banner */}
      <div className="bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-300 rounded-xl p-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-green-500 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-bold text-green-900 text-lg">30-day free trial — no credit card required</h3>
            <p className="text-sm text-green-800 mt-1">
              Your plan is activated instantly and free for 30 days. <strong>No payment details needed now</strong> — we'll remind you to add a payment method before the trial ends. Cancel anytime.
            </p>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Plan summary */}
        <Card className="border-2 border-blue-200">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-lg">{pkg.name}</h3>
                <p className="text-sm text-gray-500">{pkg.description}</p>
              </div>
              <Badge className="bg-blue-100 text-blue-700 border border-blue-200">Selected Plan</Badge>
            </div>

            {/* Billing cycle toggle */}
            <div className="flex items-center justify-center gap-3 py-2">
              <span className={`text-sm font-medium ${!isYearly ? 'text-blue-600' : 'text-gray-500'}`}>Monthly</span>
              <button
                type="button"
                disabled={yearlyOnly}
                onClick={() => setBillingCycle(isYearly ? 'monthly' : 'yearly')}
                className={`relative w-14 h-7 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${isYearly ? 'bg-blue-600' : 'bg-gray-300'}`}
              >
                <span className={`absolute top-1 left-1 w-5 h-5 bg-white rounded-full transition-transform ${isYearly ? 'translate-x-7' : 'translate-x-0'}`} />
              </button>
              <span className={`text-sm font-medium ${isYearly ? 'text-blue-600' : 'text-gray-500'}`}>Yearly</span>
              <Badge className="bg-green-100 text-green-700 border border-green-200 text-xs">Best value</Badge>
            </div>

            {/* Price */}
            <div className="bg-gray-50 rounded-lg p-4 space-y-2">
              <div className="flex items-baseline justify-center gap-1">
                <span className="text-4xl font-bold">{formatPKR(0)}</span>
                <span className="text-gray-500">today</span>
              </div>
              <div className="flex items-center justify-center gap-2 text-sm text-gray-600">
                <Calendar className="w-4 h-4" />
                <span>Then <strong>{formatPKR(price)}/{cycleLabel}</strong> after your free month</span>
              </div>
              <p className="text-center text-xs text-gray-500">{recurringNote}</p>
            </div>
          </CardContent>
        </Card>

        {/* Trial info */}
        <Card className="border-2 border-slate-200">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
              <h3 className="font-bold text-lg">How the trial works</h3>
            </div>

            <div className="bg-green-50 border border-green-200 rounded-lg p-4 space-y-2">
              <ul className="text-sm text-green-800 space-y-1 ml-4 list-disc">
                <li>Click <strong>Finish & Activate Trial</strong> to start your 30 days free.</li>
                <li><strong>No credit card or payment details</strong> are collected during the trial.</li>
                <li>Enjoy full access to your plan features for 30 days.</li>
                <li>Before the trial ends, add a payment method from your dashboard to keep the plan active.</li>
              </ul>
            </div>

            <div className="flex items-center justify-center gap-2 text-sm text-gray-500 pt-2">
              <ShieldCheck className="w-4 h-4 text-green-600" />
              <span>No payment details collected during your trial.</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}