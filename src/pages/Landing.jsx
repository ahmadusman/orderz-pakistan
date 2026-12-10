import React, { useState, useEffect } from 'react';
import { ShoppingBag, Menu, X } from 'lucide-react';
import BlockRenderer from '@/components/landing/BlockRenderer';
import { LANDING_SEED_BLOCKS } from '@/lib/landingSeed';
import { loadLandingBlocks } from '@/lib/landingContent';

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'Products', href: '#products' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'Case Studies', href: '/CaseStudyRestaurant' },
];

const FOOTER_COLUMNS = [
  { label: 'Product', links: ['Online Ordering', 'POS System', 'Kitchen Display', 'Loyalty Program', 'Analytics'] },
  { label: 'Company', links: ['About', 'Blog', 'Case Studies', 'Privacy Policy', 'Terms'] },
  { label: 'Support', links: ['Help Center', 'WhatsApp Support', 'Status Page', 'Contact Us'] },
];

// The public landing page is data-driven: its sections are LandingContent
// blocks, rendered in order. Until the record is edited, the seeded blocks are
// a verbatim copy of the old hardcoded sections, so nothing changes visually.
// The navbar and footer are page chrome and stay in this file.
export default function Landing() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [blocks, setBlocks] = useState(LANDING_SEED_BLOCKS);

  useEffect(() => {
    let cancelled = false;
    const preview = new URLSearchParams(window.location.search).get('preview') === '1';
    loadLandingBlocks({ preview })
      .then((next) => {
        if (!cancelled && Array.isArray(next) && next.length > 0) setBlocks(next);
      })
      .catch(() => {
        // No content available (e.g. offline): keep rendering the seeded blocks.
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="min-h-screen bg-white font-sans overflow-x-hidden">

      {/* ── NAVBAR ───────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-gray-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          {/* Logo */}
          <a href="/landing" className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center">
              <ShoppingBag className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-black text-gray-900">OrderFlow<span className="text-violet-600">.</span></span>
          </a>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-8">
            {NAV_LINKS.map(l => (
              <a key={l.label} href={l.href} className="text-sm font-medium text-gray-600 hover:text-violet-600 transition-colors">{l.label}</a>
            ))}
          </nav>

          {/* CTA */}
          <div className="hidden md:flex items-center gap-3">
            <a href="/StaffLogin" className="text-sm font-semibold text-gray-600 hover:text-violet-600 transition-colors">Login</a>
            <a href="/VendorOnboarding" className="text-sm font-bold px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white hover:opacity-90 transition shadow-lg shadow-violet-200">
              Get Started Free
            </a>
          </div>

          {/* Mobile menu toggle */}
          <button className="md:hidden p-2" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t border-gray-100 px-6 py-4 space-y-3">
            {NAV_LINKS.map(l => (
              <a key={l.label} href={l.href} className="block text-sm font-medium text-gray-700 py-2" onClick={() => setMobileMenuOpen(false)}>{l.label}</a>
            ))}
            <a href="/VendorOnboarding" className="block text-center text-sm font-bold px-5 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white mt-2">
              Get Started Free
            </a>
          </div>
        )}
      </header>

      {/* ── CONTENT BLOCKS ───────────────────────────────────────── */}
      {blocks.map((block) => (
        <BlockRenderer key={block.id} block={block} />
      ))}

      {/* ── FOOTER ───────────────────────────────────────────────── */}
      <footer className="bg-slate-900 text-gray-400 pt-16 pb-8">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid md:grid-cols-4 gap-10 mb-12">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center">
                  <ShoppingBag className="w-4 h-4 text-white" />
                </div>
                <span className="text-lg font-black text-white">OrderFlow<span className="text-violet-400">.</span></span>
              </div>
              <p className="text-sm leading-relaxed">All-in-one restaurant technology platform built for modern food businesses.</p>
            </div>
            {FOOTER_COLUMNS.map(col => (
              <div key={col.label}>
                <h4 className="text-white font-bold mb-4">{col.label}</h4>
                <ul className="space-y-2">
                  {col.links.map(l => <li key={l}><a href="#" className="text-sm hover:text-white transition-colors">{l}</a></li>)}
                </ul>
              </div>
            ))}
          </div>
          <div className="border-t border-gray-800 pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-sm">
            <p>© 2026 OrderFlow. All rights reserved.</p>
            <p>orderz.online</p>
          </div>
        </div>
      </footer>
    </div>
  );
}