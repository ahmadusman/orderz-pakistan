import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowRight } from 'lucide-react';
import LandingLayout from '@/components/landing/LandingLayout';

export default function About() {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    base44.auth.isAuthenticated().then(auth => {
      if (auth) base44.auth.me().then(setUser).catch(() => {});
    }).catch(() => {});
  }, []);

  const handleGetStarted = () => {
    if (user) {
      navigate(createPageUrl(user.onboarding_completed ? 'VendorDashboard' : 'VendorOnboarding'));
    } else {
      base44.auth.redirectToLogin(`${window.location.origin}${createPageUrl('VendorOnboarding')}`);
    }
  };

  return (
    <LandingLayout>
      {/* About OrderFlow */}
      <section className="py-20 px-6 bg-white relative overflow-hidden">
        <div className="max-w-4xl mx-auto relative z-10">
          <div className="text-center mb-12">
            <Badge className="mb-4 bg-blue-100 text-blue-600 border border-blue-200">About OrderFlow</Badge>
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              <span className="bg-gradient-to-r from-gray-800 to-blue-600 bg-clip-text text-transparent">
                The All-in-One Restaurant Ordering Platform
              </span>
            </h2>
          </div>
          <div className="space-y-6 text-lg text-gray-600 leading-relaxed">
            <p>
              <strong>OrderFlow</strong> is an all-in-one digital ordering platform designed for restaurants, cafes, food trucks, home chefs, and multi-chain restaurant groups. It replaces fragmented tools — separate POS systems, online ordering websites, delivery management apps, loyalty programs, and marketing software — with a single unified dashboard that gives food business owners complete control over their digital operations.
            </p>
            <p>
              With OrderFlow, you can <strong>build a branded restaurant app without coding</strong>. Customers browse your digital menu, place orders for pickup, delivery, or dine-in, and pay through WhatsApp, Square, or cash on delivery. The platform includes a built-in <strong>POS system</strong> with barcode scanning, a <strong>kitchen display system (KDS)</strong> for real-time ticket routing, <strong>table management</strong>, a <strong>Progressive Web App (PWA)</strong> that customers install on any phone, a <strong>design studio</strong> for full branding customization, and <strong>analytics and reports</strong> for sales insights.
            </p>
            <p>
              OrderFlow also includes a <strong>customer CRM</strong> with order history, a <strong>loyalty program</strong> with points and tiers, <strong>delivery management</strong> with rider tracking and delivery zones, <strong>inventory management</strong> with low-stock alerts, <strong>staff management</strong> with shifts and payroll, <strong>WhatsApp marketing campaigns</strong>, <strong>coupons and promotions</strong>, <strong>digital gift cards</strong>, <strong>QR code digital menus</strong>, <strong>customer reviews and ratings</strong>, <strong>invoicing and accounting</strong>, <strong>kiosk self-service ordering</strong>, and <strong>token management with queue display</strong>.
            </p>
            <p>
              OrderFlow integrates with <strong>Google Maps</strong>, <strong>Google Drive</strong>, <strong>Square</strong>, and the <strong>WhatsApp Business API</strong>. It is a direct alternative to <strong>GloriaFood</strong> (shutting down April 2027), <strong>Ordrz.pk</strong>, <strong>onlineorder.pk</strong>, <strong>Olo</strong>, <strong>Menufly</strong>, <strong>Sociavore</strong>, <strong>Eatapp</strong>, and <strong>Better Resto</strong>, offering more features at a lower price point with a free plan available.
            </p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6 bg-gradient-to-r from-blue-500 via-blue-400 to-blue-400 relative overflow-hidden">
        <div className="absolute inset-0 opacity-20">
          <div className="absolute top-0 left-0 w-96 h-96 bg-white rounded-full blur-3xl"></div>
          <div className="absolute bottom-0 right-0 w-96 h-96 bg-white rounded-full blur-3xl"></div>
        </div>
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <h2 className="text-4xl md:text-5xl font-bold mb-6 text-white">Ready to Launch Your App?</h2>
          <p className="text-xl mb-10 text-white/90">Join hundreds of restaurants already using OrderFlow</p>
          <Button size="lg" onClick={handleGetStarted} className="bg-white text-blue-600 hover:bg-blue-50 text-lg px-8 py-6 rounded-full shadow-xl font-bold">
            Start Free Trial
            <ArrowRight className="w-5 h-5 ml-2" />
          </Button>
        </div>
      </section>
    </LandingLayout>
  );
}