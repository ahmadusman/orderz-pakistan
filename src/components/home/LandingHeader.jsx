import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X, ChevronDown } from 'lucide-react';

const LOGO = 'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png';

const MAIN_LINKS = [
  { label: 'Features', to: '/Features' },
  { label: 'Pricing', to: '/Pricing' },
  { label: 'FAQ', to: '/FAQ' },
  { label: 'About', to: '/About' },
];

// Everything else the site publishes, grouped so the header carries the full
// link set without a 20-item bar.
export const MORE_GROUPS = [
  {
    title: 'Product',
    links: [
      { label: 'Switch from GloriaFood', to: '/gloriafood-alternative' },
      { label: 'Lifetime subscription', to: '/lifetime-subscription' },
      { label: 'All comparisons', to: '/ComparisonPage' },
      { label: 'App downloads', to: '/AppDownloads' },
    ],
  },
  {
    title: 'Case studies',
    links: [
      { label: 'Restaurant', to: '/CaseStudyRestaurant' },
      { label: 'Cafe', to: '/CaseStudyCafe' },
      { label: 'Home chef', to: '/CaseStudyHomeChef' },
      { label: 'Food truck', to: '/CaseStudyFoodTruck' },
    ],
  },
  {
    title: 'Regions & help',
    links: [
      { label: 'Canada', to: '/canada' },
      { label: 'Pakistan', to: '/pakistan' },
      { label: 'Support Center', to: '/SupportCenter' },
      { label: 'Support Assistant', to: '/SupportAssistant' },
    ],
  },
];

export default function LandingHeader({ user, onDashboard, onSignIn, onGetStarted }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const moreRef = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) setMoreOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const linkCls = 'text-sm font-medium text-slate-300 hover:text-white transition-colors';
  const close = () => { setMoreOpen(false); setMobileOpen(false); };

  return (
    <header className="sticky top-0 z-50 bg-[#1B2430] shadow-[0_2px_12px_rgba(27,36,48,0.25)]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-3 lg:px-8">
        <Link to="/" onClick={close} className="shrink-0">
          <img src={LOGO} alt="OrderFlow logo — restaurant ordering platform" className="h-9 w-auto" />
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Main navigation" className="hidden items-center gap-7 lg:flex">
          {MAIN_LINKS.map((l) => (
            <Link key={l.to} to={l.to} className={linkCls}>{l.label}</Link>
          ))}

          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className={`flex items-center gap-1.5 ${linkCls}`}
            >
              More
              <ChevronDown className={`h-4 w-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>
            {moreOpen && (
              <div className="absolute right-0 mt-3 w-[640px] rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
                <div className="grid grid-cols-3 gap-6">
                  {MORE_GROUPS.map((group) => (
                    <div key={group.title}>
                      <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{group.title}</p>
                      <div className="flex flex-col gap-2.5">
                        {group.links.map((l) => (
                          <Link
                            key={l.to}
                            to={l.to}
                            onClick={close}
                            className="text-sm font-medium text-[#1B2430] hover:text-[#2E6BE6]"
                          >
                            {l.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {user ? (
            <button type="button" onClick={onDashboard} className="rounded-full bg-[#2E6BE6] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#2E6BE6]/30 hover:bg-[#2455BC]">
              Dashboard
            </button>
          ) : (
            <>
              <button type="button" onClick={onSignIn} className={linkCls}>Sign in</button>
              <button type="button" onClick={onGetStarted} className="rounded-full bg-[#2E6BE6] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#2E6BE6]/30 hover:bg-[#2455BC]">
                Get started
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle menu"
          aria-expanded={mobileOpen}
          className="text-white lg:hidden"
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile panel — the same complete link set */}
      {mobileOpen && (
        <div className="max-h-[80vh] overflow-y-auto border-t border-white/10 bg-[#1B2430] px-5 pb-8 pt-4 lg:hidden">
          <div className="flex flex-col gap-3">
            {MAIN_LINKS.map((l) => (
              <Link key={l.to} to={l.to} onClick={close} className="text-base font-semibold text-white">
                {l.label}
              </Link>
            ))}
          </div>
          {MORE_GROUPS.map((group) => (
            <div key={group.title} className="mt-6">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">{group.title}</p>
              <div className="flex flex-col gap-2.5">
                {group.links.map((l) => (
                  <Link key={l.to} to={l.to} onClick={close} className="text-sm text-slate-200">
                    {l.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
          <div className="mt-7 flex flex-col gap-3">
            {user ? (
              <button type="button" onClick={onDashboard} className="rounded-full bg-[#2E6BE6] px-5 py-3 text-sm font-semibold text-white">
                Dashboard
              </button>
            ) : (
              <>
                <button type="button" onClick={onSignIn} className="rounded-full border border-white/25 px-5 py-3 text-sm font-semibold text-white">
                  Sign in
                </button>
                <button type="button" onClick={onGetStarted} className="rounded-full bg-[#2E6BE6] px-5 py-3 text-sm font-semibold text-white">
                  Get started
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}