import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Shield, ShieldCheck, CreditCard, Lock, Server, Eye, FileCheck,
  CheckCircle2, AlertTriangle, ArrowRight, KeyRound, ExternalLink
} from 'lucide-react';

const AUDIT_ROWS = [
  {
    flow: 'Stripe Checkout (subscription billing)',
    file: 'createStripeCheckout',
    status: 'pass',
    detail: 'Redirects to a Stripe-hosted payment page. Card numbers and CVVs are entered on Stripe\'s domain and never transit or touch OrderFlow servers.',
  },
  {
    flow: 'Stripe Webhook (payment confirmation)',
    file: 'stripeWebhook',
    status: 'pass',
    detail: 'Verifies the Stripe signature, then stores only the session ID, amounts, and package metadata. No cardholder data is persisted.',
  },
  {
    flow: 'POS Card Payment',
    file: 'PaymentDialog',
    status: 'pass',
    detail: 'Card transactions are processed on an external terminal reader. The app captures no PAN, CVV, or cardholder input fields.',
  },
  {
    flow: 'Manual / Offline Payments',
    file: 'processManualPayment',
    status: 'pass',
    detail: 'Records only a payment-method label (Interac e-Transfer, SadaPay, NayaPay, cash). No card data is ever requested or stored.',
  },
];

const RESPONSIBILITIES = [
  'Complete the annual PCI DSS Self-Assessment Questionnaire (SAQ A) for your organization.',
  'Restrict access to the Stripe and PayPal dashboards to authorised personnel only, using strong authentication.',
  'Rotate API keys and secrets periodically, and revoke access immediately when staff leave.',
  'Never paste card numbers, CVVs, or full Stripe/PayPal secrets into support chats, logs, or documents.',
  'Keep Stripe and PayPal webhook endpoints and IP allow-lists configured per their security guidance.',
  'Monitor Stripe Radar and PayPal fraud tools for suspicious activity.',
];

export default function PCICompliance() {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-800">
      {/* Header */}
      <header className="bg-gray-900 text-white py-14 px-6">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center">
              <ShieldCheck className="w-7 h-7 text-white" />
            </div>
            <Badge className="bg-green-500/20 text-green-300 border border-green-500/30">PCI DSS</Badge>
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold mb-4">Payment Security &amp; PCI Compliance</h1>
          <p className="text-lg text-gray-300 max-w-2xl">
            OrderFlow is designed to keep your business out of the highest-risk scope of PCI DSS by never storing, processing, or transmitting raw cardholder data on its own servers.
          </p>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12 space-y-10">
        {/* Scope summary */}
        <section>
          <Card className="border-green-200 bg-white">
            <CardContent className="p-7">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-xl bg-green-100 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6 text-green-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold mb-2">Scope: SAQ A (Lowest risk)</h2>
                  <p className="text-gray-600 leading-relaxed">
                    All card payments are handled by fully-hosted, PCI-DSS-validated third parties — <strong>Stripe</strong> and <strong>PayPal</strong>. Customers enter card details on the payment provider's own secure pages. OrderFlow only receives a token or session reference back, which means your environment falls under <strong>SAQ A</strong>, the simplest and lowest-burden PCI compliance category.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* How data flows */}
        <section>
          <h2 className="text-2xl font-bold mb-5 flex items-center gap-2">
            <Lock className="w-6 h-6 text-green-600" /> How card data flows
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              { icon: CreditCard, title: '1. Customer pays', text: 'Card details are typed on Stripe or PayPal\'s hosted checkout — never on an OrderFlow page.', color: 'bg-blue-100 text-blue-600' },
              { icon: Server, title: '2. OrderFlow receives a token', text: 'We only get a reference (e.g. Stripe session ID). No card number, no CVV, no expiry.', color: 'bg-emerald-100 text-emerald-600' },
              { icon: Eye, title: '3. Nothing sensitive stored', text: 'Our database holds amounts and a transaction reference only — nothing that could expose a card.', color: 'bg-purple-100 text-purple-600' },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <Card key={s.title} className="bg-white border-gray-200">
                  <CardContent className="p-5">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${s.color}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-bold text-sm mb-1">{s.title}</h3>
                    <p className="text-gray-500 text-sm leading-relaxed">{s.text}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Audit table */}
        <section>
          <h2 className="text-2xl font-bold mb-5 flex items-center gap-2">
            <FileCheck className="w-6 h-6 text-green-600" /> Code audit results
          </h2>
          <div className="space-y-3">
            {AUDIT_ROWS.map((row) => (
              <Card key={row.file} className="bg-white border-gray-200">
                <CardContent className="p-5">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <h3 className="font-bold text-sm">{row.flow}</h3>
                        <Badge variant="outline" className="font-mono text-xs text-gray-500">{row.file}</Badge>
                      </div>
                      <p className="text-gray-500 text-sm leading-relaxed">{row.detail}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="mt-4 flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
            <KeyRound className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-800">
              <strong>Action required:</strong> Set the <code className="font-mono bg-amber-100 px-1 rounded">STRIPE_WEBHOOK_SECRET</code> secret in your app settings so Stripe webhook signatures are verified. Without it, the webhook endpoint cannot confirm that incoming events genuinely originate from Stripe.
            </p>
          </div>
        </section>

        {/* Your responsibilities */}
        <section>
          <h2 className="text-2xl font-bold mb-5 flex items-center gap-2">
            <Shield className="w-6 h-6 text-green-600" /> Your remaining responsibilities
          </h2>
          <Card className="bg-white border-gray-200">
            <CardContent className="p-6">
              <ul className="space-y-3">
                {RESPONSIBILITIES.map((r) => (
                  <li key={r} className="flex items-start gap-3 text-sm text-gray-600">
                    <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <p className="text-xs text-gray-400 mt-3 leading-relaxed">
            PCI DSS is a standard jointly maintained by the major card brands. While OrderFlow minimises the technical scope of your compliance, formal certification (the SAQ) is an organisational responsibility completed by the merchant. Contact Base44 support for platform-level questions.
          </p>
        </section>

        {/* CTA */}
        <section className="text-center pt-4">
          <Link to={createPageUrl('Home')}>
            <Button className="bg-gray-900 hover:bg-gray-800 text-white">
              Back to Home <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </Link>
        </section>
      </main>
    </div>
  );
}