import React, { useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import StoreHoursFooter from '@/components/webmenu/StoreHoursFooter';
import PoweredByOrderFlow from '@/components/webmenu/PoweredByOrderFlow';
import ContactFormCard from '@/components/vendorlanding/ContactFormCard';
import { useVendorRobotsMeta } from '@/hooks/useVendorRobotsMeta';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { PRESETS } from '@/components/theme/presets';
import {
  MapPin, Clock, Phone, Mail, MessageCircle, Truck, UtensilsCrossed,
  Smartphone, Globe, Loader2, Store, Navigation, AlertCircle
} from 'lucide-react';

const MIDNIGHT = PRESETS.Midnight;

// Info-card chrome — replaces shadcn <Card><CardContent p-5>. Midnight token
// values equal shadcn Card's computed style (white bg, #e5e5e5 border, 8px
// radius, shadow-sm, 20px padding) so the output is pixel-identical.
const cardStyle = {
  background: 'var(--of-color-card)',
  border: '1px solid var(--of-color-card-border)',
  borderRadius: 'var(--of-radius-card)',
  boxShadow: 'var(--of-shadow-card)',
  padding: '20px',
};

const headingStyle = {
  color: 'var(--of-color-heading)',
  fontSize: 'var(--of-fs-card-title)',
};

const bodyStyle = {
  color: 'var(--of-color-body)',
  fontSize: 'var(--of-fs-body)',
};

const mutedStyle = {
  color: 'var(--of-color-text-muted)',
  fontSize: 'var(--of-fs-body)',
};

const iconCircle = (card) => ({
  width: '40px',
  height: '40px',
  borderRadius: 'var(--of-radius-icon)',
  background: `var(--of-color-icon-${card}-bg)`,
  color: `var(--of-color-icon-${card}-fg)`,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
});

const chipStyle = {
  background: 'var(--of-color-chip-bg)',
  color: 'var(--of-color-chip-fg)',
  borderRadius: 'var(--of-radius-chip)',
  fontSize: 'var(--of-fs-chip)',
  fontWeight: 600,
  padding: '6px 12px',
  display: 'inline-flex',
  alignItems: 'center',
};

const badge = (bg) => ({
  background: bg,
  color: 'var(--of-color-badge-fg)',
  borderRadius: 'var(--of-radius-chip)',
  fontSize: 'var(--of-fs-badge)',
  fontWeight: 600,
  padding: '2px 10px',
  display: 'inline-flex',
  alignItems: 'center',
});

export default function VendorLandingPage() {
  const { slug } = useParams();

  const { data: menuData, isLoading, error } = useQuery({
    queryKey: ['landing-public-menu', slug],
    queryFn: async () => {
      const res = await base44.functions.invoke('getPublicMenu', { vendor_slug: slug });
      return res.data;
    },
    enabled: !!slug,
    staleTime: 2 * 60 * 1000,
  });

  const profile = menuData?.profile || null;
  const categories = menuData?.categories || [];
  const vendorId = profile?.vendor_id || null;

  useVendorRobotsMeta({ profile, vendorId });

  // Track this landing-page visit (best-effort, fire-and-forget)
  useEffect(() => {
    if (!vendorId) return;
    base44.functions.invoke('trackListingView', {
      vendor_id: vendorId,
      vendor_name: profile?.vendor_store_name || '',
      profile_id: profile?.id || '',
      source: 'landing_page',
      referrer: document.referrer || '',
    }).catch(() => {});
  }, [vendorId]);

  // Cuisine = derived from active category names
  const cuisines = useMemo(() => {
    return categories
      .map((c) => c.name?.trim())
      .filter(Boolean)
      .slice(0, 8);
  }, [categories]);

  const hasDelivery = profile?.vendor_order_types?.includes('delivery');
  const hasPickup = profile?.vendor_order_types?.includes('pickup');
  const deliveryRadius = profile?.vendor_delivery_radius;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
            <h1 className="text-xl font-bold mb-2">Restaurant Not Found</h1>
            <p className="text-gray-500 text-sm mb-4">We couldn't find a restaurant with that link. Please check the URL and try again.</p>
            <Link to="/"><Button>Go Home</Button></Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const storeName = profile.vendor_store_name || 'Restaurant';
  const logo = profile.vendor_logo_url;
  const headerBg = profile.vendor_header_bg_image;
  const description = profile.vendor_description;
  const address = profile.vendor_location?.address;
  const phone = profile.vendor_phone;
  const email = profile.vendor_email;
  const whatsapp = profile.vendor_whatsapp;

  const webMenuUrl = `/WebMenu?slug=${encodeURIComponent(profile.vendor_slug || slug)}`;
  const mobileMenuUrl = `/AppMenu?slug=${encodeURIComponent(profile.vendor_slug || slug)}`;

  return (
    <ThemeProvider config={MIDNIGHT} className="min-h-screen pb-16">
      {/* Hero */}
      <div
        className="relative h-56 sm:h-72 overflow-hidden"
        style={{ background: 'var(--of-color-header-bg)' }}
      >
        {headerBg && (
          <img src={headerBg} alt={storeName} className="absolute inset-0 w-full h-full object-cover" />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, var(--of-hero-overlay-strong), var(--of-hero-overlay-medium), var(--of-hero-overlay-light))',
          }}
        />
        <div className="absolute inset-0 flex items-end">
          <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 pb-6 flex items-end gap-4">
            {logo && (
              <img
                src={logo}
                alt={storeName}
                className="w-20 h-20 sm:w-24 sm:h-24 object-cover flex-shrink-0"
                style={{
                  borderRadius: 'var(--of-radius-logo)',
                  border: '4px solid var(--of-color-logo-border)',
                  background: 'var(--of-color-logo-bg)',
                  boxShadow: 'var(--of-shadow-logo)',
                }}
              />
            )}
            <div className="pb-1" style={{ color: 'var(--of-color-header-fg)' }}>
              <h1
                className="font-bold drop-shadow-lg"
                style={{ fontSize: 'var(--of-fs-hero-title)' }}
              >
                {storeName}
              </h1>
              {description && (
                <p
                  className="mt-1 max-w-2xl line-clamp-2 drop-shadow"
                  style={{
                    fontSize: 'var(--of-fs-hero-desc)',
                    color: 'var(--of-color-header-fg-soft)',
                  }}
                >
                  {description}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 -mt-6 relative">
        {/* Action Buttons — kept as shadcn <Button> (complex variants + WhatsApp brand green) */}
        <div className="flex flex-wrap gap-3 mb-8">
          <Link to={webMenuUrl}>
            <Button size="lg" className="gap-2">
              <Globe className="w-5 h-5" />
              View Web Menu
            </Button>
          </Link>
          <Link to={mobileMenuUrl}>
            <Button size="lg" variant="outline" className="gap-2 bg-white">
              <Smartphone className="w-5 h-5" />
              Mobile Menu
            </Button>
          </Link>
          {whatsapp && (
            <a href={`https://wa.me/${whatsapp.replace(/[^0-9]/g, '')}`} target="_blank" rel="noopener noreferrer">
              <Button size="lg" variant="outline" className="gap-2 bg-white text-green-700 border-green-200 hover:bg-green-50">
                <MessageCircle className="w-5 h-5" />
                WhatsApp
              </Button>
            </a>
          )}
          {phone && (
            <a href={`tel:${phone}`}>
              <Button size="lg" variant="outline" className="gap-2 bg-white">
                <Phone className="w-5 h-5" />
                Call
              </Button>
            </a>
          )}
        </div>

        {/* Cuisine Tags */}
        {cuisines.length > 0 && (
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-2">
              <UtensilsCrossed className="w-4 h-4" style={{ color: 'var(--of-color-body)' }} />
              <span
                className="font-semibold"
                style={{ color: 'var(--of-color-heading)', fontSize: 'var(--of-fs-body)' }}
              >
                Cuisine
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {cuisines.map((c) => (
                <span key={c} style={chipStyle}>{c}</span>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Info cards */}
          <div className="lg:col-span-2 space-y-6">
            {/* Address + Map */}
            <div style={cardStyle}>
              <div className="flex items-start gap-3 mb-3">
                <div style={iconCircle('location')}>
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold" style={headingStyle}>Location</h3>
                  {address ? (
                    <p className="mt-0.5" style={bodyStyle}>{address}</p>
                  ) : (
                    <p className="italic" style={mutedStyle}>Address not provided</p>
                  )}
                  {address && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                      target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 mt-1 hover:underline"
                      style={{ color: 'var(--of-color-link)', fontSize: 'var(--of-fs-link)' }}
                    >
                      <Navigation className="w-3.5 h-3.5" /> Get directions
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Store Hours */}
            {profile.vendor_operating_hours && Object.keys(profile.vendor_operating_hours).length > 0 && (
              <div style={cardStyle}>
                <div className="flex items-center gap-2 mb-4">
                  <div style={iconCircle('hours')}>
                    <Clock className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold" style={headingStyle}>Opening Hours</h3>
                </div>
                <StoreHoursFooter operatingHours={profile.vendor_operating_hours} />
              </div>
            )}

            {/* Delivery Area */}
            <div style={cardStyle}>
              <div className="flex items-start gap-3">
                <div style={iconCircle('delivery')}>
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold" style={headingStyle}>Delivery & Pickup</h3>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {hasPickup && <span style={badge('var(--of-color-badge-pickup-bg)')}>Pickup available</span>}
                    {hasDelivery && <span style={badge('var(--of-color-badge-delivery-bg)')}>Delivery available</span>}
                    {!hasPickup && !hasDelivery && <span className="italic" style={mutedStyle}>Not specified</span>}
                  </div>
                  {hasDelivery && deliveryRadius > 0 && (
                    <p className="mt-2" style={bodyStyle}>
                      Delivery radius: <span className="font-medium">{deliveryRadius} km</span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Contact info */}
            {(phone || email || whatsapp) && (
              <div style={cardStyle}>
                <div className="flex items-center gap-2 mb-4">
                  <div style={iconCircle('contact')}>
                    <Store className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold" style={headingStyle}>Contact Information</h3>
                </div>
                <div className="space-y-2" style={{ fontSize: 'var(--of-fs-body)' }}>
                  {phone && (
                    <a href={`tel:${phone}`} className="flex items-center gap-2 hover:text-blue-600" style={{ color: 'var(--of-color-contact)' }}>
                      <Phone className="w-4 h-4" style={{ color: 'var(--of-color-text-muted)' }} /> {phone}
                    </a>
                  )}
                  {email && (
                    <a href={`mailto:${email}`} className="flex items-center gap-2 hover:text-blue-600" style={{ color: 'var(--of-color-contact)' }}>
                      <Mail className="w-4 h-4" style={{ color: 'var(--of-color-text-muted)' }} /> {email}
                    </a>
                  )}
                  {whatsapp && (
                    <a href={`https://wa.me/${whatsapp.replace(/[^0-9]/g, '')}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-green-600" style={{ color: 'var(--of-color-contact)' }}>
                      <MessageCircle className="w-4 h-4" style={{ color: 'var(--of-color-text-muted)' }} /> {whatsapp}
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right: Contact form */}
          <div className="lg:col-span-1">
            <ContactFormCard vendorId={vendorId} vendorName={storeName} />
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer
        className="mt-12 py-6"
        style={{
          borderTop: '1px solid var(--of-color-footer-border)',
          background: 'var(--of-color-footer-bg)',
        }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col items-center gap-3">
          <PoweredByOrderFlow />
        </div>
      </footer>
    </ThemeProvider>
  );
}