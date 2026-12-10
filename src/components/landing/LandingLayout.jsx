import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Link, useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Menu as MenuIcon, X } from 'lucide-react';

const LOGO_URL = "https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png";

const NAV_LINKS = [
  { label: 'Home', path: '/' },
  { label: 'Features', path: '/Features' },
  { label: 'About', path: '/About' },
  { label: 'Pricing', path: '/Pricing' },
  { label: 'FAQ', path: '/FAQ' },
];

export default function LandingLayout({ children }) {
  const [user, setUser] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
    <div className="min-h-screen bg-white text-gray-800">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-gray-900 border-b border-gray-700 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <Link to="/" className="flex items-center gap-3">
              <img src={LOGO_URL} alt="OrderFlow" className="h-10 w-auto cursor-pointer hover:opacity-80 transition" />
            </Link>

            {/* Desktop Menu */}
            <div className="hidden md:flex items-center gap-8">
              {NAV_LINKS.map(link => (
                <Link key={link.path} to={link.path} className="text-gray-300 hover:text-blue-500 transition font-medium">
                  {link.label}
                </Link>
              ))}
            </div>

            <div className="hidden md:flex items-center gap-3">
              {user ? (
                <Button onClick={() => navigate(createPageUrl('VendorDashboard'))} className="bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-600 hover:to-blue-600 text-white">
                  Dashboard
                </Button>
              ) : (
                <>
                  <Button variant="ghost" onClick={() => base44.auth.redirectToLogin()} className="text-gray-200 hover:text-blue-500">
                    Sign In
                  </Button>
                  <Button onClick={handleGetStarted} className="bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-600 hover:to-blue-600 text-white shadow-md shadow-blue-200">
                    Get Started
                  </Button>
                </>
              )}
            </div>

            {/* Mobile Menu Button */}
            <button className="md:hidden text-gray-300" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <MenuIcon className="w-6 h-6" />}
            </button>
          </div>

          {/* Mobile Menu */}
          {mobileMenuOpen && (
            <div className="md:hidden mt-4 pb-4 space-y-4">
              {NAV_LINKS.map(link => (
                <Link key={link.path} to={link.path} className="block text-gray-300 hover:text-blue-500" onClick={() => setMobileMenuOpen(false)}>
                  {link.label}
                </Link>
              ))}
              <Button onClick={handleGetStarted} className="w-full bg-gradient-to-r from-blue-600 to-blue-500 text-white">
                Get Started
              </Button>
            </div>
          )}
        </div>
      </nav>

      {/* Main Content */}
      <main className="pt-20">{children}</main>

      {/* Footer */}
      <footer className="py-12 px-6 bg-gray-50 border-t border-blue-100">
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div className="md:col-span-2">
              <Link to="/">
                <div className="bg-black rounded-lg p-2 inline-block mb-4">
                  <img src={LOGO_URL} alt="OrderFlow logo" className="h-10 w-auto cursor-pointer hover:opacity-80 transition" />
                </div>
              </Link>
              <p className="text-gray-500 max-w-md">Empowering restaurants with powerful digital ordering solutions.</p>
            </div>
            <div>
              <h4 className="font-semibold mb-4 text-gray-800">Quick Links</h4>
              <div className="flex flex-col gap-2 text-gray-500">
                <Link to="/Features" className="hover:text-blue-600 transition">Features</Link>
                <Link to="/About" className="hover:text-blue-600 transition">About</Link>
                <Link to="/Pricing" className="hover:text-blue-600 transition">Pricing</Link>
                <Link to="/FAQ" className="hover:text-blue-600 transition">FAQ</Link>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-4 text-gray-800">Legal</h4>
              <div className="flex flex-col gap-2 text-gray-500">
                <Link to={createPageUrl('TermsAndConditions')} className="hover:text-blue-600 transition">Terms & Conditions</Link>
                <Link to={createPageUrl('PrivacyPolicy')} className="hover:text-blue-600 transition">Privacy Policy</Link>
                <Link to={createPageUrl('AccountDeletion')} className="hover:text-blue-600 transition">Account Deletion</Link>
                <Link to={createPageUrl('PCICompliance')} className="hover:text-blue-600 transition">PCI Compliance</Link>
              </div>
            </div>
          </div>
          <div className="border-t border-gray-200 pt-8 text-center">
            <p className="text-gray-400">© 2025 OrderFlow. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}