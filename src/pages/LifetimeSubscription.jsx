import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useNavigate, Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import EditorialNav from '@/components/home/EditorialNav';
import FoundingOffer from '@/components/home/FoundingOffer';
import { CheckCircle } from 'lucide-react';
import '@/components/home/editorial.css';

// Lifetime Subscription page — the founding member offer, moved off the main landing page.
export default function LifetimeSubscription() {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const isAuthenticated = await base44.auth.isAuthenticated();
        if (isAuthenticated) {
          const currentUser = await base44.auth.me();
          setUser(currentUser);
        }
      } catch (error) {}
      setIsLoading(false);
    };
    checkAuth();
  }, []);

  const handleGetStarted = () => {
    if (user) {
      if (user.onboarding_completed) {
        navigate(createPageUrl('VendorDashboard'));
      } else {
        navigate(createPageUrl('VendorOnboarding'));
      }
    } else {
      base44.auth.redirectToLogin(`${window.location.origin}${createPageUrl('VendorOnboarding')}`);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#2E6BE6]"></div>
      </div>);
  }

  return (
    <div className="ed">
      <EditorialNav
        user={user}
        open={mobileMenuOpen}
        onToggle={() => setMobileMenuOpen((o) => !o)}
        onDashboard={() => navigate(createPageUrl('VendorDashboard'))}
        onSignIn={() => base44.auth.redirectToLogin(window.location.href)}
        onGetStarted={handleGetStarted}
      />

      <div className="band" style={{ paddingTop: 72 }}>
        <h2 className="sech">Lifetime Subscription</h2>
        <p className="sub-line">
          One payment, yours forever. Everything in the Standard package, with no yearly renewal.
        </p>
      </div>

      <div className="band" style={{ paddingTop: 32, display: 'flex', justifyContent: 'center' }}>
        <FoundingOffer onClaim={handleGetStarted} />
      </div>

      <section className="band" style={{ paddingBottom: 64 }}>
        <div className="grid3">
          {[
            { title: 'Every Standard feature', desc: 'Branded ordering website, PWA mobile app, online payments, QR tableside ordering and full analytics — all included.' },
            { title: 'Zero commission', desc: 'Payments go straight to your own account. 0% commission on every order, forever.' },
            { title: 'No yearly renewal', desc: 'Pay once at checkout and the Standard package stays active on your account for life.' },
          ].map((c) => (
            <div className="card" key={c.title}>
              <CheckCircle strokeWidth={1.6} />
              <h5>{c.title}</h5>
              <p>{c.desc}</p>
            </div>
          ))}
        </div>
        <p style={{ textAlign: 'center', marginTop: 36 }}>
          <Link to="/" style={{ color: '#2E6BE6', fontWeight: 600, textDecoration: 'none' }}>Back to home</Link>
        </p>
      </section>

      <footer className="ftr">
        <div className="copy">© {new Date().getFullYear()} OrderFlow. All rights reserved.</div>
      </footer>
    </div>
  );
}