import { toast } from '@/lib/dialogs';
import React, { useMemo, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { getSubdomainFromHostname, getCustomDomain } from '@/lib/subdomain-config';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Mail, Phone, MapPin, MessageCircle, AlertTriangle } from 'lucide-react';

const ID_PATTERN = /^([0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

// Resolves the current vendor the same way the Web Menu does (subdomain,
// custom domain, or ?vendor=/?slug= query params) and loads its public profile.
function useVendorProfile() {
  const [searchParams] = useSearchParams();
  const vendorIdFromQuery = searchParams.get('vendor');
  const slugFromQuery = searchParams.get('slug');
  const subdomain = useMemo(() => getSubdomainFromHostname(), []);
  const customDomain = useMemo(() => getCustomDomain(), []);

  const vendorParamIsId = vendorIdFromQuery && ID_PATTERN.test(vendorIdFromQuery);
  const vendorSlugFromParam = vendorIdFromQuery && !vendorParamIsId ? vendorIdFromQuery : null;

  const { data: domainResolution } = useQuery({
    queryKey: ['domain-resolution', customDomain],
    queryFn: async () => {
      const res = await base44.functions.invoke('resolveVendorDomain', { domain: customDomain });
      return res.data;
    },
    enabled: !!customDomain && !vendorIdFromQuery,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  const resolvedVendorId = (vendorIdFromQuery && vendorParamIsId) ? vendorIdFromQuery : (domainResolution?.vendor_id || null);
  const effectiveSlug = subdomain || slugFromQuery || vendorSlugFromParam || null;

  const { data: menuData, isLoading } = useQuery({
    queryKey: ['public-menu', resolvedVendorId || effectiveSlug],
    queryFn: async () => {
      const payload = resolvedVendorId ? { vendor_id: resolvedVendorId } : { vendor_slug: effectiveSlug };
      const res = await base44.functions.invoke('getPublicMenu', payload);
      return res.data;
    },
    enabled: !!resolvedVendorId || !!effectiveSlug,
    staleTime: 2 * 60 * 1000,
  });

  return {
    profile: menuData?.profile || null,
    isLoading,
    hasContext: !!resolvedVendorId || !!effectiveSlug,
    search: searchParams.toString() ? `?${searchParams.toString()}` : '',
  };
}

function BackButton({ onClick, storeName }) {
  return (
    <Button variant="ghost" className="text-gray-600 mb-6 hover:bg-gray-100" onClick={onClick}>
      <ArrowLeft className="w-4 h-4 mr-2" />
      Back to {storeName}
    </Button>
  );
}

function ContactBlock({ storeName, email, phone, address }) {
  return (
    <div className="rounded-lg bg-gray-50 border border-gray-200 p-5 space-y-2 text-sm text-gray-700">
      <p className="font-semibold text-gray-900">{storeName}</p>
      {email && (
        <p className="flex items-center gap-2"><Mail className="w-4 h-4 text-gray-400" /> {email}</p>
      )}
      {phone && (
        <p className="flex items-center gap-2"><Phone className="w-4 h-4 text-gray-400" /> {phone}</p>
      )}
      {address && (
        <p className="flex items-center gap-2"><MapPin className="w-4 h-4 text-gray-400" /> {address}</p>
      )}
    </div>
  );
}

function TermsContent({ storeName, email, phone, address }) {
  const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  return (
    <CardContent className="prose prose-gray max-w-none space-y-6">
      <p className="text-gray-600">Last Updated: {today}</p>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">1. Acceptance of Terms</h2>
        <p className="text-gray-700">By accessing and using {storeName}'s online ordering menu, you accept and agree to be bound by these Terms and Conditions. If you do not agree, please do not place an order.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">2. Orders &amp; Pricing</h2>
        <p className="text-gray-700 mb-2">When placing an order with {storeName} you agree that:</p>
        <ul className="list-disc list-inside text-gray-700 space-y-1">
          <li>All prices are listed in the restaurant's selected currency and include applicable taxes where stated.</li>
          <li>{storeName} reserves the right to refuse or cancel any order, including after confirmation.</li>
          <li>Menu items, pricing, and availability may change without notice.</li>
          <li>Estimated preparation and delivery times are approximate and not guaranteed.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">3. Pickup &amp; Delivery</h2>
        <p className="text-gray-700">For delivery orders, you must provide a valid delivery address within {storeName}'s service area. For pickup orders, you are responsible for collecting your order at the agreed time. Advance/scheduled orders are subject to {storeName}'s available time slots.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">4. Payment</h2>
        <p className="text-gray-700">Payment is made through the methods enabled by {storeName}. Where cash on delivery or card on delivery is offered, payment is due upon receipt of the order. For online payments, your payment is processed securely by the chosen payment provider.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">5. Cancellations &amp; Refunds</h2>
        <p className="text-gray-700">Orders may be cancelled before preparation begins. Once {storeName} has started preparing your order, cancellation may not be possible. Refunds, where applicable, are issued at the sole discretion of {storeName} in line with applicable law.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">6. Conduct</h2>
        <p className="text-gray-700">You agree not to abuse the ordering system, provide false information, or act in a way that disrupts {storeName}'s service or staff.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">7. Limitation of Liability</h2>
        <p className="text-gray-700">{storeName} is not liable for indirect or consequential damages arising from your use of the online menu. Our liability is limited to the value of the order in question.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">8. Changes to Terms</h2>
        <p className="text-gray-700">{storeName} may update these Terms from time to time. Continued use of the online menu after changes constitutes acceptance.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">9. Contact</h2>
        <p className="text-gray-700 mb-3">For questions about these Terms and Conditions, please contact {storeName}:</p>
        <ContactBlock storeName={storeName} email={email} phone={phone} address={address} />
      </section>
    </CardContent>
  );
}

function PrivacyContent({ storeName, email, phone, address }) {
  const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  return (
    <CardContent className="prose prose-gray max-w-none space-y-6">
      <p className="text-gray-600">Last Updated: {today}</p>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">1. Introduction</h2>
        <p className="text-gray-700">{storeName} ("we," "us," or "our") respects your privacy. This Privacy Policy explains how we collect, use, and protect your information when you order from us through our online menu.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">2. Information We Collect</h2>
        <p className="text-gray-700 mb-2">When you place an order we may collect:</p>
        <ul className="list-disc list-inside text-gray-700 space-y-1">
          <li>Name, phone number, and delivery address</li>
          <li>Order details and order history</li>
          <li>Payment information (processed securely by our payment providers; we do not store full card details)</li>
          <li>Device and approximate location data needed to fulfil delivery orders</li>
        </ul>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">3. How We Use Your Information</h2>
        <p className="text-gray-700 mb-2">We use your information to:</p>
        <ul className="list-disc list-inside text-gray-700 space-y-1">
          <li>Prepare and deliver your orders</li>
          <li>Confirm orders and send status updates</li>
          <li>Respond to your questions and resolve issues</li>
          <li>Improve our menu and service</li>
          <li>Comply with legal obligations</li>
        </ul>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">4. Sharing</h2>
        <p className="text-gray-700">We only share your information with the delivery riders, payment providers, and messaging services needed to fulfil your order. We do not sell your personal information.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">5. Data Retention</h2>
        <p className="text-gray-700">We keep your order information for as long as needed to provide our service and meet legal record-keeping requirements.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">6. Your Rights</h2>
        <p className="text-gray-700 mb-2">You may request to access, correct, or delete the personal information {storeName} holds about you. See our Account Deletion page for details.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">7. Security</h2>
        <p className="text-gray-700">We take reasonable measures to protect your information, but no system is perfectly secure.</p>
      </section>
      <section>
        <h2 className="text-2xl font-bold text-gray-900 mb-3">8. Contact</h2>
        <p className="text-gray-700 mb-3">For privacy questions or to exercise your rights, contact {storeName}:</p>
        <ContactBlock storeName={storeName} email={email} phone={phone} address={address} />
      </section>
    </CardContent>
  );
}

function DeletionContent({ storeName, email, phone, address, whatsapp, search }) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', reason: '' });

  const submit = (e) => {
    e.preventDefault();
    const lines = [
      `Account Deletion Request — ${storeName}`,
      `Name: ${form.name}`,
      `Phone: ${form.phone}`,
      `Email: ${form.email}`,
      `Reason: ${form.reason || '—'}`,
    ].join('\n');
    if (whatsapp) {
      const wa = `https://wa.me/${whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(lines)}`;
      window.open(wa, '_blank');
    } else if (email) {
      window.location.href = `mailto:${email}?subject=${encodeURIComponent(`Account Deletion Request — ${storeName}`)}&body=${encodeURIComponent(lines)}`;
    } else {
      toast.info('Please contact ' + storeName + ' directly to request account deletion.');
    }
  };

  return (
    <CardContent className="space-y-6 pt-6">
      <div className="rounded-lg bg-red-50 border border-red-200 p-5 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
        <div className="text-sm text-red-800">
          <strong>Account &amp; Data Deletion.</strong> Use this page to request that {storeName} delete the customer account and personal data they hold about you. This only affects your data with {storeName}.
        </div>
      </div>

      <div className="bg-gray-50 p-5 rounded-lg border border-gray-200 space-y-2 text-sm text-gray-700">
        <h3 className="font-bold text-gray-900 text-base">What will be deleted:</h3>
        <ul className="space-y-1">
          <li className="flex items-start gap-2"><span className="text-red-600">•</span> Your customer profile and contact details</li>
          <li className="flex items-start gap-2"><span className="text-red-600">•</span> Your saved addresses and order history</li>
          <li className="flex items-start gap-2"><span className="text-red-600">•</span> Loyalty points and gift card balances</li>
        </ul>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Full Name *</Label>
            <Input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Your name" />
          </div>
          <div className="space-y-1.5">
            <Label>Phone *</Label>
            <Input required value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="Your phone" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Email</Label>
          <Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="Your email (optional)" />
        </div>
        <div className="space-y-1.5">
          <Label>Reason / Details</Label>
          <Textarea value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} rows={3} placeholder="Anything you'd like us to know" />
        </div>
        <Button type="submit" className="bg-red-600 hover:bg-red-700 text-white">
          {whatsapp ? <><MessageCircle className="w-4 h-4 mr-2" /> Request Deletion via WhatsApp</> : email ? <><Mail className="w-4 h-4 mr-2" /> Request Deletion via Email</> : 'Submit Request'}
        </Button>
      </form>

      <div className="pt-2">
        <p className="text-sm text-gray-600 mb-2">Prefer to reach out directly? Contact {storeName}:</p>
        <ContactBlock storeName={storeName} email={email} phone={phone} address={address} />
      </div>
    </CardContent>
  );
}

export default function VendorLegal({ docType }) {
  const { profile, isLoading, hasContext, search } = useVendorProfile();
  const navigate = useNavigate();

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-screen"><div className="w-10 h-10 border-4 border-gray-200 border-t-gray-800 rounded-full animate-spin" /></div>;
  }
  if (!hasContext) {
    return <div className="flex items-center justify-center min-h-screen"><p className="text-gray-500">No vendor specified.</p></div>;
  }
  if (!profile) {
    return <div className="flex items-center justify-center min-h-screen"><p className="text-gray-500">Vendor not found.</p></div>;
  }

  const storeName = profile.vendor_store_name || 'this restaurant';
  const email = profile.vendor_email || '';
  const phone = profile.vendor_phone || profile.vendor_whatsapp || '';
  const address = profile.vendor_location?.address || '';
  const whatsapp = profile.vendor_whatsapp || '';

  const config = {
    terms: { title: 'Terms & Conditions', desc: `The terms for ordering from ${storeName}.`, gradient: 'from-gray-50 to-gray-100', header: 'bg-white', border: 'border-gray-200' },
    privacy: { title: 'Privacy Policy', desc: `How ${storeName} handles your information.`, gradient: 'from-gray-50 to-gray-100', header: 'bg-white', border: 'border-gray-200' },
    deletion: { title: 'Account Deletion', desc: `Request ${storeName} to delete your data.`, gradient: 'from-gray-50 to-red-50', header: 'bg-red-50', border: 'border-red-200' },
  }[docType];

  return (
    <div className={`min-h-screen bg-gradient-to-br ${config.gradient} py-12 px-6`}>
      <div className="max-w-4xl mx-auto">
        <Link to={`/WebMenu${search}`}>
          <BackButton storeName={storeName} />
        </Link>
        <Card className={`bg-white ${config.border} border`}>
          <CardHeader className={config.header}>
            <CardTitle className="text-3xl font-bold text-gray-900">{config.title}</CardTitle>
            <CardDescription className="text-gray-600">{config.desc}</CardDescription>
          </CardHeader>
          {docType === 'terms' && <TermsContent storeName={storeName} email={email} phone={phone} address={address} />}
          {docType === 'privacy' && <PrivacyContent storeName={storeName} email={email} phone={phone} address={address} />}
          {docType === 'deletion' && <DeletionContent storeName={storeName} email={email} phone={phone} address={address} whatsapp={whatsapp} search={search} />}
        </Card>
      </div>
    </div>
  );
}