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
  ArrowRight, Store, Package, Zap
} from 'lucide-react';
import LandingLayout from '@/components/landing/LandingLayout';
import { FEATURES } from '@/lib/featuresCatalog';

const STEPS = [
  { step: '01', icon: Store, title: 'Create Account', desc: 'Sign up and set up your restaurant profile in minutes' },
  { step: '02', icon: Package, title: 'Add Menu', desc: 'Upload your menu items with photos and prices' },
  { step: '03', icon: Zap, title: 'Go Live', desc: 'Share your link and start receiving orders instantly' }
];

export default function Features() {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  const { data: platformSettings } = useQuery({
    queryKey: ['features-platform-settings'],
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

  return (
    <LandingLayout>
      {/* Features Grid */}
      <section className="py-20 px-6 bg-gradient-to-br from-blue-50 via-white to-blue-50 relative overflow-hidden">
        <div className="absolute inset-0 opacity-30">
          <div className="absolute top-20 left-10 w-96 h-96 bg-blue-200 rounded-full blur-3xl"></div>
          <div className="absolute bottom-20 right-10 w-96 h-96 bg-blue-200 rounded-full blur-3xl"></div>
        </div>

        <div className="max-w-7xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <Badge className="mb-4 bg-blue-100 text-blue-600 border border-blue-200">Features</Badge>
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              <span className="bg-gradient-to-r from-gray-800 to-blue-600 bg-clip-text text-transparent">
                {platformSettings?.features_section_title || 'Everything you need to run your restaurant'}
              </span>
            </h2>
            {platformSettings?.features_section_subtitle ?
              <p className="text-xl text-gray-500">{platformSettings.features_section_subtitle}</p>
            :
              <p className="text-xl text-gray-500">Every module below is included — no add-ons, no hidden fees.</p>
            }
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {FEATURES.map((feature, i) => {
              const FeatureIcon = feature.icon;
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: (i % 4) * 0.08 }}
                  className="group p-6 rounded-2xl bg-white border border-blue-100 hover:border-blue-300 hover:shadow-lg hover:shadow-blue-100 transition-all duration-300">
                  <div className="w-14 h-14 rounded-xl bg-gradient-to-r from-blue-500 to-blue-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    <FeatureIcon className="w-7 h-7 text-white" />
                  </div>
                  <h3 className="text-lg font-bold mb-2 text-gray-800">{feature.title}</h3>
                  <p className="text-gray-500 text-sm leading-relaxed">{feature.description}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 px-6 bg-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-10 w-64 h-64 bg-blue-300 rounded-full blur-3xl"></div>
          <div className="absolute bottom-20 right-10 w-64 h-64 bg-blue-300 rounded-full blur-3xl"></div>
        </div>
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <Badge className="mb-4 bg-blue-100 text-blue-600 border border-blue-200">Simple Process</Badge>
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              <span className="bg-gradient-to-r from-gray-800 to-blue-600 bg-clip-text text-transparent">Launch in 3 Easy Steps</span>
            </h2>
          </div>
          <div className="grid md:grid-cols-3 gap-8 relative">
            {STEPS.map((item, i) => (
              <div key={i} className="relative">
                <Card className="bg-gradient-to-br from-blue-50 to-blue-50 border border-blue-100 p-8 hover:border-blue-300 transition-all group shadow-sm hover:shadow-md">
                  <div className="absolute -top-6 left-8 w-12 h-12 rounded-full bg-gradient-to-r from-blue-600 to-blue-500 flex items-center justify-center text-xl font-bold text-white shadow-lg">
                    {item.step}
                  </div>
                  <div className="w-16 h-16 rounded-xl bg-gradient-to-r from-blue-500 to-blue-400 flex items-center justify-center mb-6 mt-4 group-hover:scale-110 transition-transform">
                    <item.icon className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3 text-gray-800">{item.title}</h3>
                  <p className="text-gray-500">{item.desc}</p>
                </Card>
                {i < 2 && <div className="hidden md:block absolute top-1/2 -right-4 w-8 h-0.5 bg-gradient-to-r from-blue-500 to-blue-400"></div>}
              </div>
            ))}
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