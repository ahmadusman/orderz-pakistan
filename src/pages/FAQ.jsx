import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { motion } from 'framer-motion';
import {
  ArrowRight, HelpCircle, BookOpen, Mail, Headphones
} from 'lucide-react';
import LandingLayout from '@/components/landing/LandingLayout';

const FALLBACK_FAQS = [
  { question: "What is OrderFlow?", answer: "OrderFlow is an all-in-one digital ordering platform for restaurants, cafes, and food businesses. It lets you build a branded restaurant app without coding, with online ordering, POS, kitchen display, delivery management, loyalty programs, gift cards, and WhatsApp integration — all from one dashboard." },
  { question: "How does OrderFlow work?", answer: "Sign up, set up your restaurant profile, add your menu items with photos and prices, and share your ordering link or QR code. Customers browse your menu, place orders for pickup or delivery, and you receive them instantly through the dashboard, POS, or WhatsApp." },
  { question: "Is OrderFlow free?", answer: "Every plan starts with a 30-day free trial, no card required. After that, Orderz Light is Rs 15,000/year (front-end app, Design Studio and WhatsApp ordering) and All-in-One is Rs 5,000/month or Rs 36,000/year (everything for a single restaurant). Both carry 0% commission on orders." },
  { question: "Is OrderFlow a good GloriaFood alternative?", answer: "Yes. OrderFlow is a full GloriaFood replacement with more features including POS, kitchen display, loyalty programs, gift cards, and delivery management. We migrate your entire menu for free within 24 hours. GloriaFood is shutting down April 2027." },
  { question: "Does OrderFlow include a POS system?", answer: "Yes. OrderFlow includes a built-in POS system with barcode scanning, counter sales, and receipt printing on the Standard Plus plan and above." },
  { question: "Can customers order through WhatsApp?", answer: "Yes. OrderFlow has built-in WhatsApp integration — customers can browse the menu, add items to cart, and send their order directly to your WhatsApp for instant checkout. You can also run WhatsApp marketing campaigns and bulk messages." },
  { question: "Does OrderFlow support delivery management?", answer: "Yes. OrderFlow includes delivery management with rider assignment, live tracking, delivery zones by radius or custom polygon, and dynamic fee calculation by distance." },
  { question: "Can I build a mobile app for my restaurant?", answer: "Yes. OrderFlow generates a Progressive Web App (PWA) that customers install on any phone — it works offline, feels native, and shows your branding. The PWA is included on the Standard Plus plan and above." },
  { question: "What types of businesses use OrderFlow?", answer: "OrderFlow is used by restaurants, cafes, food trucks, home chefs, bakeries, cloud kitchens, and multi-chain restaurant groups. It works for any food business that needs online ordering, POS, or delivery management." },
  { question: "What integrations does OrderFlow support?", answer: "OrderFlow integrates with Google Maps, Google Drive, Square, Firebase push notifications, and the WhatsApp Business API." }
];

export default function FAQ() {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  const { data: platformSettings } = useQuery({
    queryKey: ['faq-platform-settings'],
    queryFn: async () => {
      const results = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return results[0] || null;
    },
    staleTime: 60 * 60 * 1000
  });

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

  const faqs = platformSettings?.faq_list || FALLBACK_FAQS;

  return (
    <LandingLayout>
      {/* FAQ */}
      <section className="py-20 px-6 bg-gradient-to-br from-blue-50 to-blue-50">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-16">
            <Badge className="mb-4 bg-blue-100 text-blue-600 border border-blue-200">FAQ</Badge>
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              <span className="bg-gradient-to-r from-gray-800 to-blue-600 bg-clip-text text-transparent">Common Questions</span>
            </h2>
          </div>
          <div className="space-y-4">
            {faqs.map((faq, i) => (
              <details key={i} className="group bg-white border border-blue-100 rounded-xl overflow-hidden shadow-sm">
                <summary className="flex items-center justify-between p-6 cursor-pointer hover:bg-blue-50 transition">
                  <span className="font-semibold text-gray-800">{faq.question}</span>
                  <span className="text-blue-600 text-2xl group-open:rotate-45 transition-transform">+</span>
                </summary>
                <div className="px-6 pb-6 text-gray-500">{faq.answer}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Support Center */}
      <section className="py-20 px-6 bg-gradient-to-br from-blue-50 via-white to-blue-50 relative overflow-hidden">
        <div className="absolute inset-0 opacity-20">
          <div className="absolute top-20 left-10 w-96 h-96 bg-blue-200 rounded-full blur-3xl"></div>
          <div className="absolute bottom-20 right-10 w-96 h-96 bg-blue-200 rounded-full blur-3xl"></div>
        </div>
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center mb-12">
            <Badge className="mb-4 bg-blue-100 text-blue-600 border border-blue-200">
              <Headphones className="w-4 h-4 mr-2" />
              We're Here to Help
            </Badge>
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              <span className="bg-gradient-to-r from-gray-800 to-blue-600 bg-clip-text text-transparent">Need Assistance?</span>
            </h2>
            <p className="text-xl text-gray-500 max-w-2xl mx-auto">
              Our comprehensive support center has everything you need to get the most out of OrderFlow
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6 mb-12">
            {[
              { icon: BookOpen, title: 'Step-by-Step Guides', desc: 'Learn how to use every feature with detailed tutorials', delay: 0.1 },
              { icon: HelpCircle, title: 'Troubleshooting', desc: 'Find quick solutions to common issues and error messages', delay: 0.2 },
              { icon: Mail, title: 'Direct founder support', desc: 'Most replies within a few hours — no ticket queue', delay: 0.3 }
            ].map((card, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: card.delay }}>
                <Card className="bg-white border-blue-100 hover:border-blue-300 transition p-6 text-center h-full shadow-sm hover:shadow-md">
                  <div className="w-16 h-16 mx-auto mb-4 bg-gradient-to-r from-blue-500 to-blue-400 rounded-xl flex items-center justify-center">
                    <card.icon className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-gray-800 mb-2">{card.title}</h3>
                  <p className="text-gray-500 text-sm">{card.desc}</p>
                </Card>
              </motion.div>
            ))}
          </div>
          <div className="text-center">
            <Button size="lg" onClick={() => navigate(createPageUrl('SupportCenter'))} className="bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-600 hover:to-blue-600 text-white text-lg px-8 py-6 rounded-full shadow-lg shadow-blue-200">
              <HelpCircle className="w-5 h-5 mr-2" />
              Visit Support Center
              <ArrowRight className="w-5 h-5 ml-2" />
            </Button>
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