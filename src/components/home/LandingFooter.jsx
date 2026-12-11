import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, MessageCircle } from 'lucide-react';
import { competitors } from '@/components/comparison/competitorData';

const LOGO = 'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png';

const PRODUCT = [
  { label: 'Features', to: '/Features' },
  { label: 'Pricing', to: '/Pricing' },
  { label: 'Lifetime subscription', to: '/lifetime-subscription' },
  { label: 'Switch from GloriaFood', to: '/gloriafood-alternative' },
  { label: 'All comparisons', to: '/ComparisonPage' },
  { label: 'App downloads', to: '/AppDownloads' },
];

const SOLUTIONS = [
  { label: 'Canada', to: '/canada' },
  { label: 'Pakistan', to: '/pakistan' },
  { label: 'Case study — Restaurant', to: '/CaseStudyRestaurant' },
  { label: 'Case study — Cafe', to: '/CaseStudyCafe' },
  { label: 'Case study — Home chef', to: '/CaseStudyHomeChef' },
  { label: 'Case study — Food truck', to: '/CaseStudyFoodTruck' },
];

const COMPANY = [
  { label: 'About', to: '/About' },
  { label: 'FAQ', to: '/FAQ' },
  { label: 'Support Center', to: '/SupportCenter' },
  { label: 'Support Assistant', to: '/SupportAssistant' },
];

const LEGAL = [
  { label: 'Terms & Conditions', to: '/TermsAndConditions' },
  { label: 'Privacy Policy', to: '/PrivacyPolicy' },
  { label: 'Account Deletion', to: '/AccountDeletion' },
  { label: 'PCI Compliance', to: '/PCICompliance' },
];

function Column({ title, links }) {
  return (
    <div>
      <h4 className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-[#0E1F16]">{title}</h4>
      <div className="flex flex-col gap-2.5">
        {links.map((l) => (
          <Link key={l.to} to={l.to} className="text-[13px] leading-snug text-[#55655C] transition-colors hover:text-[#046A38]">
            {l.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function LandingFooter({ platformSettings }) {
  return (
    <footer className="mt-24 border-t border-[#E1EAE3] bg-[#F3F8F4] px-5 pb-7 pt-14 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-2 gap-x-8 gap-y-10 md:grid-cols-3 lg:grid-cols-7">
          {/* Brand */}
          <div className="col-span-2 lg:col-span-2">
            <Link to="/" className="inline-block rounded-[10px] bg-[#0E1F16] px-2.5 py-2">
              <img src={LOGO} alt="OrderFlow logo" className="h-9 w-auto" />
            </Link>
            <p className="mt-3 text-[13px] leading-relaxed text-[#55655C]">
              {platformSettings?.footer_description || 'Empowering restaurants with powerful digital ordering solutions.'}
            </p>
            <div className="mt-4 flex flex-col gap-2 text-[13px] text-[#55655C]">
              {platformSettings?.footer_address && (
                <span className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{platformSettings.footer_address}</span>
              )}
              {platformSettings?.footer_phone && (
                <a href={`tel:${platformSettings.footer_phone}`} className="flex items-center gap-2 hover:text-[#046A38]">
                  <Phone className="h-4 w-4 shrink-0" />{platformSettings.footer_phone}
                </a>
              )}
              {platformSettings?.whatsapp_support_number && (
                <a href={`https://wa.me/${platformSettings.whatsapp_support_number}`} className="flex items-center gap-2 hover:text-[#046A38]">
                  <MessageCircle className="h-4 w-4 shrink-0" />WhatsApp
                </a>
              )}
            </div>
          </div>

          <Column title="Product" links={PRODUCT} />
          <Column title="Solutions" links={SOLUTIONS} />
          <Column
            title="Comparisons"
            links={competitors.map((c) => ({ label: `OrderFlow vs ${c.name}`, to: `/compare/${c.slug}` }))}
          />
          <Column title="Company" links={COMPANY} />
          <Column title="Legal" links={LEGAL} />
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-[#E1EAE3] pt-5 text-center text-xs text-[#55655C] sm:flex-row sm:text-left">
          <p>© {new Date().getFullYear()} OrderFlow. All rights reserved.</p>
          <p>OrderFlow is at orderz.online</p>
        </div>
      </div>
    </footer>
  );
}