import { toast as appToast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  Check, ChevronRight, ChevronLeft, Rocket, Store, MapPin,
  Clock, DollarSign, CreditCard, Menu as MenuIcon, Package,
  Phone, Mail, Upload, AlertCircle, Sparkles, ArrowRight, CheckCircle, Receipt, Search, Loader2
} from 'lucide-react';
import PlatformImportCard from '@/components/onboarding/PlatformImportCard';
import MenuCsvImportStep from '@/components/onboarding/MenuCsvImportStep';
import DeliveryZonePicker from '@/components/onboarding/DeliveryZonePicker';
import { sanitizePaymentMethods } from '@/lib/sanitizePaymentMethods';
import { gatewayById, isGatewayAvailable, marketForCurrency } from '@/lib/paymentGateways';
import GatewayOffBanner from '@/components/settings/GatewayOffBanner';
import { useToast } from '@/components/ui/use-toast';
import CheckoutStep from '@/components/onboarding/CheckoutStep';

// Fix Leaflet default marker icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const CURRENCIES = [
  // Americas
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$' },
  { code: 'ARS', name: 'Argentine Peso', symbol: 'AR$' },
  { code: 'CLP', name: 'Chilean Peso', symbol: 'CL$' },
  { code: 'COP', name: 'Colombian Peso', symbol: 'CO$' },
  
  // Europe
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr' },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr' },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr' },
  { code: 'PLN', name: 'Polish Zloty', symbol: 'zł' },
  { code: 'CZK', name: 'Czech Koruna', symbol: 'Kč' },
  { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft' },
  { code: 'RON', name: 'Romanian Leu', symbol: 'lei' },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺' },
  { code: 'RUB', name: 'Russian Ruble', symbol: '₽' },
  { code: 'UAH', name: 'Ukrainian Hryvnia', symbol: '₴' },
  
  // Asia-Pacific
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩' },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'TWD', name: 'Taiwan Dollar', symbol: 'NT$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$' },
  
  // South Asia
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨' },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳' },
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs' },
  { code: 'NPR', name: 'Nepalese Rupee', symbol: 'रू' },
  
  // Middle East
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼' },
  { code: 'QAR', name: 'Qatari Riyal', symbol: 'ر.ق' },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'د.ك' },
  { code: 'BHD', name: 'Bahraini Dinar', symbol: 'ب.د' },
  { code: 'OMR', name: 'Omani Rial', symbol: 'ر.ع.' },
  { code: 'ILS', name: 'Israeli Shekel', symbol: '₪' },
  
  // Southeast Asia
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM' },
  { code: 'THB', name: 'Thai Baht', symbol: '฿' },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp' },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫' },
  
  // Africa
  { code: 'ZAR', name: 'South African Rand', symbol: 'R' },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£' },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦' },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh' }
];

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function LocationPicker({ position, setPosition, setAddress }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const MapClickHandler = () => {
    useMapEvents({
      click: (e) => {
        setPosition({ lat: e.latlng.lat, lng: e.latlng.lng });
      },
    });
    return null;
  };

  // Auto-recenter the map when position changes externally (e.g. from geocoding)
  const MapRecenter = ({ pos }) => {
    const map = useMap();
    useEffect(() => {
      if (pos && pos.lat != null && pos.lng != null) {
        map.flyTo([pos.lat, pos.lng], 15, { duration: 1.2 });
      }
    }, [pos?.lat, pos?.lng]);
    return null;
  };

  const handleSearch = async (e) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setSearchError('');
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
        { headers: { 'Accept-Language': 'en' } }
      );
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lng = parseFloat(data[0].lon);
        setPosition({ lat, lng });
        if (setAddress) setAddress(data[0].display_name || q);
      } else {
        setSearchError('No location found. Try a different search.');
      }
    } catch (err) {
      setSearchError('Search failed. Please check your connection and try again.');
    } finally {
      setSearching(false);
    }
  };

  const hasValidPos = position && position.lat != null && position.lng != null;

  return (
    <div className="space-y-3">
      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search address or place (e.g. 123 Main St, Toronto)"
            className="pl-9"
          />
        </div>
        <Button type="submit" disabled={searching} size="sm">
          {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span className="ml-1">Search</span>
        </Button>
      </form>
      {searchError && <p className="text-xs text-red-500">{searchError}</p>}
      <MapContainer
        center={hasValidPos ? [position.lat, position.lng] : [24.8607, 67.0011]}
        zoom={hasValidPos ? 14 : 3}
        style={{ height: '350px', width: '100%', borderRadius: '12px' }}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {hasValidPos && <Marker position={[position.lat, position.lng]} />}
        <MapClickHandler />
        <MapRecenter pos={position} />
      </MapContainer>
    </div>
  );
}

const ONBOARDING_STEPS = [
  {
    id: 'welcome',
    title: 'Welcome to OrderFlow',
    description: 'Let\'s set up your restaurant in a few easy steps',
    icon: Rocket
  },
  {
    id: 'store_info',
    title: 'Store Information',
    description: 'Tell us about your business',
    icon: Store
  },
  {
    id: 'subscription',
    title: 'Choose Your Plan',
    description: 'Select the package that fits your needs',
    icon: Package
  },
  {
    id: 'branding',
    title: 'Branding (Optional)',
    description: 'Set your logo and brand colors — skip and do later',
    icon: Upload
  },
  {
    id: 'location',
    title: 'Location & Hours (Optional)',
    description: 'Set your location and operating hours — skip and do later',
    icon: MapPin
  },
  {
    id: 'menu',
    title: 'Create Your Menu (Optional)',
    description: 'Add categories and menu items — skip and do later',
    icon: MenuIcon
  },
  {
    id: 'delivery',
    title: 'Delivery Settings (Optional)',
    description: 'Configure delivery zones and fees — skip and do later',
    icon: DollarSign
  },
  {
    id: 'payment',
    title: 'Payment Methods (Optional)',
    description: 'Set up how customers will pay — skip and do later',
    icon: CreditCard
  },
  {
    id: 'billing',
    title: 'Checkout',
    description: 'Set up your subscription — first month free',
    icon: Receipt
  }
];

const FALLBACK_PACKAGES = [
  {
    name: "Starter",
    key: "starter",
    price_monthly: 19.99,
    price_yearly: 191.88,
    description: "Perfect for getting started",
    badge: "",
    is_popular: false,
    features: [
      { text: "30 Days Free Trial", included: true },
      { text: "Digital Menu with QR Code", included: true },
      { text: "Unlimited Menu Items", included: true },
      { text: "Unlimited Orders", included: true },
      { text: "WhatsApp Integration", included: true },
      { text: "Free Menu Migration from GloriaFood to OrderFlow", included: true }
    ]
  },
  {
    name: "Standard",
    key: "standard",
    price_monthly: 59.99,
    price_yearly: 479.88,
    description: "For restaurants ready to accept online orders",
    badge: "",
    is_popular: false,
    features: [
      { text: "Everything in Starter", included: true },
      { text: "Customer CRM", included: true },
      { text: "Design Studio", included: true },
      { text: "Branded Ordering Website", included: true },
      { text: "PWA Mobile App", included: true },
      { text: "Order Management System", included: true },
      { text: "Online Payments", included: true },
      { text: "Delivery zone management", included: true }
    ]
  },
  {
    name: "All in One Package",
    key: "all_in_one",
    price_monthly: 99.99,
    price_yearly: 959.88,
    description: "For growing businesses",
    badge: "",
    is_popular: false,
    features: [
      { text: "Everything in Starter and Standard", included: true },
      { text: "POS System", included: true },
      { text: "Kitchen Display System", included: true },
      { text: "Staff Management & Roles", included: true },
      { text: "Loyalty Program", included: true },
      { text: "Delivery Management", included: true }
    ]
  }
];

export default function VendorOnboarding() {
  const [user, setUser] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [aiGeneratingColors, setAiGeneratingColors] = useState(false);
  
  // Form data for each step
  const [storeData, setStoreData] = useState({
    vendor_store_name: '',
    vendor_description: '',
    vendor_whatsapp: '',
    vendor_phone: '',
    vendor_email: '',
    vendor_currency: 'USD'
  });

  const [subscriptionData, setSubscriptionData] = useState({
    subscription_package: 'starter'
  });
  const [billingCycle, setBillingCycle] = useState('yearly');
  const [paymentMethod, setPaymentMethod] = useState('card');

  const { data: platformSettings } = useQuery({
    queryKey: ['onboarding-platform-settings'],
    queryFn: async () => {
      const results = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return results[0] || null;
    },
    staleTime: 60 * 60 * 1000
  });

  const enabledPaymentMethods = React.useMemo(() => {
    const m = platformSettings?.admin_payment_methods;
    if (!m) return ['card', 'paypal', 'bank'];
    return ['card', 'paypal', 'bank'].filter(k => m[k]?.enabled !== false);
  }, [platformSettings]);

  // Admin availability registry (PlatformSettings.payment_gateway_availability):
  // a gateway the platform turned off for this vendor's market cannot be
  // enabled here either — the toggle is disabled and a notice says why. The
  // vendor's stored configuration is kept, so re-enabling restores it.
  const gatewayAvailable = (gatewayId) =>
    isGatewayAvailable(
      platformSettings?.payment_gateway_availability,
      gatewayId,
      marketForCurrency(storeData.vendor_currency || user?.vendor_currency)
    );

  useEffect(() => {
    if (enabledPaymentMethods.length && !enabledPaymentMethods.includes(paymentMethod)) {
      setPaymentMethod(enabledPaymentMethods[0]);
    }
  }, [enabledPaymentMethods, paymentMethod]);

  const [brandingData, setBrandingData] = useState({
    vendor_logo_url: '',
    design_config: {
      primary_color: '#3B82F6',
      secondary_color: '#8B5CF6',
      accent_color: '#10B981'
    }
  });

  const [locationData, setLocationData] = useState({
    vendor_location: { lat: 24.8607, lng: 67.0011, address: '' },
    vendor_operating_hours: {
      monday: { open: '09:00', close: '22:00', is_closed: false },
      tuesday: { open: '09:00', close: '22:00', is_closed: false },
      wednesday: { open: '09:00', close: '22:00', is_closed: false },
      thursday: { open: '09:00', close: '22:00', is_closed: false },
      friday: { open: '09:00', close: '22:00', is_closed: false },
      saturday: { open: '09:00', close: '22:00', is_closed: false },
      sunday: { open: '09:00', close: '22:00', is_closed: false }
    }
  });

  const [deliveryData, setDeliveryData] = useState({
    vendor_delivery_radius: 5,
    vendor_delivery_config: {
      type: 'fixed',
      fixed_amount: 100,
      per_km_rate: 0,
      minimum_order: 0
    },
    vendor_delivery_zone_type: 'radius',
    vendor_delivery_zone_polygon: [],
    vendor_order_types: ['pickup', 'delivery']
  });

  const [paymentData, setPaymentData] = useState({
    vendor_payment_methods: {
      cash_on_delivery: { enabled: true, instructions: '' },
      card_on_delivery: { enabled: false, instructions: '' },
      bank_transfer: { enabled: false, email_or_phone: '', instructions: '' },
      moneris: { enabled: false, api_key: '', store_id: '', instructions: '' }
    },
    vendor_tax: { name: 'GST', percentage: 0 },
    vendor_packaging_fee: 0
  });

  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Auto-geocode the address into map coordinates as the vendor types
  useEffect(() => {
    const address = locationData.vendor_location?.address?.trim();
    if (!address || address.length < 5) return;
    const handle = setTimeout(async () => {
      try {
        const geoRes = await base44.functions.invoke('geocodeAddress', { address });
        const geo = geoRes.data || geoRes;
        if (geo.success && geo.lat) {
          setLocationData(prev => ({
            ...prev,
            vendor_location: { ...prev.vendor_location, lat: geo.lat, lng: geo.lng },
          }));
        }
      } catch (e) {
        // ignore — vendor can still click the map manually
      }
    }, 900);
    return () => clearTimeout(handle);
  }, [locationData.vendor_location?.address]);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const currentUser = await base44.auth.me();

        // An admin impersonating a vendor must not run onboarding: every save
        // here calls auth.updateMe(), which would write the vendor's setup
        // data onto the admin's own account. Send them back to the dashboard
        // they were viewing (VendorDashboard lets impersonating admins in).
        if (currentUser.role === 'admin' &&
            (localStorage.getItem('admin_viewing_as') || localStorage.getItem('admin_viewing_unclaimed_profile'))) {
          navigate(createPageUrl('VendorDashboard'));
          return;
        }

        // If onboarding is already completed, redirect to dashboard
        if (currentUser.onboarding_completed) {
          navigate(createPageUrl('VendorDashboard'));
          return;
        }

        setUser(currentUser);
        
        // Resume from last step if available
        if (currentUser.onboarding_step) {
          setCurrentStep(currentUser.onboarding_step);
        }

        // Pre-fill form if data exists
        if (currentUser.vendor_store_name) {
          setStoreData({
            vendor_store_name: currentUser.vendor_store_name || '',
            vendor_description: currentUser.vendor_description || '',
            vendor_whatsapp: currentUser.vendor_whatsapp || '',
            vendor_phone: currentUser.vendor_phone || '',
            vendor_email: currentUser.vendor_email || '',
            vendor_currency: currentUser.vendor_currency || 'PKR'
          });
        }

        if (currentUser.subscription_package) {
          setSubscriptionData({
            subscription_package: currentUser.subscription_package
          });
        } else {
          // Check for pre-selected package from Home page pricing section
          const preSelectedPackage = localStorage.getItem('selected_package');
          if (preSelectedPackage) {
            setSubscriptionData({ subscription_package: preSelectedPackage });
            localStorage.removeItem('selected_package');
          }
        }

        if (currentUser.vendor_logo_url || currentUser.design_config) {
          setBrandingData({
            vendor_logo_url: currentUser.vendor_logo_url || '',
            design_config: currentUser.design_config || {
              primary_color: '#3B82F6',
              secondary_color: '#8B5CF6',
              accent_color: '#10B981'
            }
          });
        }

        if (currentUser.vendor_location) {
          setLocationData({
            vendor_location: currentUser.vendor_location,
            vendor_operating_hours: currentUser.vendor_operating_hours || locationData.vendor_operating_hours
          });
        }

        if (currentUser.vendor_delivery_config) {
          setDeliveryData({
            vendor_delivery_radius: currentUser.vendor_delivery_radius || 5,
            vendor_delivery_config: currentUser.vendor_delivery_config,
            vendor_delivery_zone_type: currentUser.vendor_delivery_zone_type || 'radius',
            vendor_delivery_zone_polygon: currentUser.vendor_delivery_zone_polygon || [],
            vendor_order_types: currentUser.vendor_order_types || ['pickup', 'delivery']
          });
        }

        if (currentUser.vendor_payment_methods) {
          setPaymentData({
            vendor_payment_methods: currentUser.vendor_payment_methods,
            vendor_tax: currentUser.vendor_tax || { name: 'GST', percentage: 0 },
            vendor_packaging_fee: currentUser.vendor_packaging_fee || 0
          });
        }
        
      } catch (error) {
        base44.auth.redirectToLogin();
      }
    };
    loadUser();
  }, [navigate]);

  const { data: categories = [] } = useQuery({
    queryKey: ['onboarding-categories', user?.id],
    queryFn: () => base44.entities.Category.filter({ vendor_id: user?.id }),
    enabled: !!user?.id
  });

  const subscriptionPackages = (platformSettings?.packages || FALLBACK_PACKAGES)
    .filter(p => !(p.is_enterprise || p.name === 'Enterprise'))
    .map(p => ({
      ...p,
      is_popular: p.is_popular ?? false,
      badge: p.badge || ''
    }));

  const { data: menuItems = [] } = useQuery({
    queryKey: ['onboarding-menu-items', user?.id],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: user?.id }),
    enabled: !!user?.id
  });

  const saveProgressMutation = useMutation({
    mutationFn: async (data) => {
      await base44.auth.updateMe({
        ...data,
        onboarding_step: currentStep,
        onboarding_progress: {
          ...user.onboarding_progress,
          [ONBOARDING_STEPS[currentStep].id]: true
        }
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
    }
  });

  const completeOnboardingMutation = useMutation({
    mutationFn: async () => {
      // Calculate trial period for Starter (30-day free trial)
      const isStarter = subscriptionData.subscription_package === 'starter';
      const trialData = isStarter ? {
        is_trial_active: true,
        trial_start_date: new Date().toISOString(),
        trial_end_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      } : {};

      // Save all data and mark onboarding as complete
      await base44.auth.updateMe({
        ...storeData,
        ...subscriptionData,
        ...brandingData,
        ...locationData,
        ...deliveryData,
        ...paymentData,
        ...trialData,
        onboarding_completed: true,
        onboarding_step: ONBOARDING_STEPS.length,
        onboarding_progress: {
          welcome: true,
          store_info: true,
          subscription: true,
          branding: true,
          location: true,
          menu: true,
          delivery: true,
          payment: true
        }
      });

      // Create PublicVendorProfile
      const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
      const publicData = {
        vendor_id: user.id,
        ...storeData,
        ...brandingData,
        ...locationData,
        ...deliveryData,
        // Only store which payment methods are enabled on the public profile.
        // Sensitive gateway credentials stay on the vendor's private User record.
        vendor_payment_methods: sanitizePaymentMethods(paymentData.vendor_payment_methods),
        subscription_package: subscriptionData.subscription_package,
        vendor_delivery_zone_type: 'radius',
        vendor_delivery_zone_polygon: [],
        vendor_banners: [],
        pwa_config: {}
      };

      if (profiles.length > 0) {
        await base44.entities.PublicVendorProfile.update(profiles[0].id, publicData);
      } else {
        await base44.entities.PublicVendorProfile.create(publicData);
      }

      // Send WhatsApp notification to admin about new vendor signup
      try {
        // Admin contact is fetched server-side: User RLS now hides admin records
        // from non-admin users, so we can no longer list admins client-side.
        const { whatsapp: adminWhatsappRaw } = await base44.functions.invoke('getAdminContact');
        if (adminWhatsappRaw) {
          const adminWhatsApp = adminWhatsappRaw.replace(/[^0-9]/g, '');
          const packageName = subscriptionData.subscription_package?.replace('_', ' ').toUpperCase() || 'STARTER';
          const isStarterTrial = subscriptionData.subscription_package === 'starter';
          
          const message = `🎉 *New Vendor Signup!*

📍 *Store Name:* ${storeData.vendor_store_name}
📧 *Email:* ${user.email}
📞 *WhatsApp:* ${storeData.vendor_whatsapp}
📦 *Package:* ${packageName}${isStarterTrial ? ' (30-Day Trial)' : ''}
🗓️ *Date:* ${new Date().toLocaleString()}

${locationData.vendor_location?.address ? `📌 *Address:* ${locationData.vendor_location.address}\n\n` : ''}${isStarterTrial ? `⏰ *Trial Period:* 30 Days (Ends ${new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString()})` : ''}`;

          // Open WhatsApp Web with pre-filled message (from vendor to admin)
          const whatsappUrl = `https://web.whatsapp.com/send?phone=${adminWhatsApp}&text=${encodeURIComponent(message)}`;
          window.open(whatsappUrl, 'WhatsAppNotification', 'width=1200,height=800');
        }
      } catch (error) {
        console.error('Failed to send admin notification:', error);
        // Don't block onboarding completion if notification fails
      }

    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      // Marketing KPI: "Weekly vendor signups" — emitted once, after onboarding
      // completed and the vendor record was saved.
      try {
        base44.analytics.track({
          eventName: 'vendor_signup_completed',
          properties: { package: subscriptionData.subscription_package || null },
        });
      } catch { /* analytics best-effort */ }
    }
  });

  const handlePlatformImport = ({ storeData: store, locationData: loc, deliveryData: del }) => {
    if (store && Object.keys(store).length > 0) {
      setStoreData(prev => ({ ...prev, ...store }));
    }
    if (loc && Object.keys(loc).length > 0) {
      setLocationData(prev => ({
        ...prev,
        vendor_location: loc.vendor_location
          ? { ...prev.vendor_location, ...loc.vendor_location }
          : prev.vendor_location,
      }));
    }
    if (del && Object.keys(del).length > 0) {
      setDeliveryData(prev => ({ ...prev, ...del }));
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setBrandingData(prev => ({ ...prev, vendor_logo_url: file_url }));
    } catch (error) {
      appToast.error('Failed to upload logo');
    }
    setUploading(false);
  };

  const generateAIColorPalette = async () => {
    if (!brandingData.vendor_logo_url) return;
    setAiGeneratingColors(true);
    try {
      const result = await base44.integrations.Core.InvokeLLM({
        prompt: "Analyze this restaurant logo image and extract a cohesive brand color palette. Return 3 colors that best represent the brand: a primary color (dominant brand color), a secondary color (complementary), and an accent color (contrasting highlight). Return only valid hex color codes.",
        file_urls: [brandingData.vendor_logo_url],
        response_json_schema: {
          type: "object",
          properties: {
            primary_color: { type: "string", description: "Hex color code like #3B82F6" },
            secondary_color: { type: "string", description: "Hex color code like #8B5CF6" },
            accent_color: { type: "string", description: "Hex color code like #10B981" }
          }
        }
      });
      setBrandingData(prev => ({
        ...prev,
        design_config: {
          ...prev.design_config,
          primary_color: result.primary_color || prev.design_config?.primary_color || '#3B82F6',
          secondary_color: result.secondary_color || prev.design_config?.secondary_color || '#8B5CF6',
          accent_color: result.accent_color || prev.design_config?.accent_color || '#10B981'
        }
      }));
    } catch (error) {
      appToast.error('Failed to generate color palette. Please try again or choose colors manually.');
    }
    setAiGeneratingColors(false);
  };

  const validateStep = () => {
    if (currentStep === 0) return true; // Welcome screen

    if (currentStep === 1) {
      // Store Info - only store name and WhatsApp are required
      if (!storeData.vendor_store_name) {
        appToast.error('Please enter your store name');
        return false;
      }
      if (!storeData.vendor_whatsapp) {
        appToast.error('Please enter your WhatsApp number');
        return false;
      }
      return true;
    }

    // All other steps (subscription, branding, location, menu, delivery, payment) are optional
    // Users can fill them in now or skip and complete later from the dashboard
    return true;
  };

  const handleNext = async () => {
    if (!validateStep()) return;

    // Save progress
    let dataToSave = {};
    if (currentStep === 1) dataToSave = storeData;
    if (currentStep === 2) dataToSave = subscriptionData;
    if (currentStep === 3) dataToSave = brandingData;
    if (currentStep === 4) dataToSave = locationData;
    if (currentStep === 6) dataToSave = deliveryData;
    if (currentStep === 7) dataToSave = paymentData;

    if (Object.keys(dataToSave).length > 0) {
      await saveProgressMutation.mutateAsync(dataToSave);
    }

    if (currentStep === ONBOARDING_STEPS.length - 1) {
      // Final step: save onboarding data, then activate the 30-day free trial.
      // No credit card or payment details are collected during the trial — the
      // vendor pays only after the trial ends, from the dashboard.
      await completeOnboardingMutation.mutateAsync();
      try {
        await base44.functions.invoke('startFreeTrial', {
          package_type: subscriptionData.subscription_package,
          billing_cycle: billingCycle
        });
        await queryClient.invalidateQueries({ queryKey: ['current-user'] });
        navigate(createPageUrl('VendorDashboard'));
      } catch (e) {
        toast({
          title: 'Trial activation failed',
          description: e?.message || 'Could not start your trial. You can finish billing from your dashboard later.',
          variant: 'destructive',
        });
        navigate(createPageUrl('VendorDashboard'));
      }
    } else {
      setCurrentStep(prev => prev + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1);
    }
  };

  const handleFinishEarly = async () => {
    if (!validateStep()) return;
    // Save current step data before completing
    let dataToSave = {};
    if (currentStep === 1) dataToSave = storeData;
    if (currentStep === 2) dataToSave = subscriptionData;
    if (currentStep === 3) dataToSave = brandingData;
    if (currentStep === 4) dataToSave = locationData;
    if (currentStep === 6) dataToSave = deliveryData;
    if (currentStep === 7) dataToSave = paymentData;
    if (Object.keys(dataToSave).length > 0) {
      await saveProgressMutation.mutateAsync(dataToSave);
    }
    await completeOnboardingMutation.mutateAsync();
    navigate(createPageUrl('VendorDashboard'));
  };

  const handleSkip = async () => {
    if (await confirmDialog({ title: 'Please confirm', body: '⚠️ Skip onboarding? You can complete setup later from Store Settings.', tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) {
      await base44.auth.updateMe({ onboarding_completed: true });
      await queryClient.invalidateQueries({ queryKey: ['current-user'] });
      await queryClient.refetchQueries({ queryKey: ['current-user'] });
      navigate(createPageUrl('VendorDashboard'));
    }
  };

  const updateOperatingHours = (day, field, value) => {
    setLocationData(prev => {
      const existing = prev.vendor_operating_hours[day] || {};
      const next = { ...existing, [field]: value };
      // Keep the first block of a multi-block day in step with open/close.
      if (Array.isArray(existing.windows) && existing.windows.length && (field === 'open' || field === 'close')) {
        next.windows = [{ ...existing.windows[0], [field]: value }, ...existing.windows.slice(1)];
      }
      return {
        ...prev,
        vendor_operating_hours: { ...prev.vendor_operating_hours, [day]: next }
      };
    });
  };

  const copyHoursToAll = (day) => {
    const hours = locationData.vendor_operating_hours[day];
    const newHours = {};
    DAYS.forEach(d => {
      newHours[d] = { ...hours };
    });
    setLocationData(prev => ({
      ...prev,
      vendor_operating_hours: newHours
    }));
  };

  const updatePaymentMethod = (method, field, value) => {
    setPaymentData(prev => ({
      ...prev,
      vendor_payment_methods: {
        ...prev.vendor_payment_methods,
        [method]: {
          ...prev.vendor_payment_methods[method],
          [field]: value
        }
      }
    }));
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const progress = ((currentStep) / (ONBOARDING_STEPS.length - 1)) * 100;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 p-4">
      <div className="max-w-4xl mx-auto py-8">
        {/* Progress Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                Getting Started
              </h1>
              <p className="text-gray-600">
                Step {currentStep + 1} of {ONBOARDING_STEPS.length}
              </p>
            </div>
            {currentStep > 0 && (
              <Button variant="ghost" size="sm" onClick={handleSkip}>
                Skip for now
              </Button>
            )}
          </div>

          {/* Progress Bar */}
          <div className="relative">
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-600 to-purple-600 transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Step Indicators */}
          <div className="flex justify-between mt-4">
            {ONBOARDING_STEPS.map((step, index) => {
              const StepIcon = step.icon;
              const isCompleted = index < currentStep;
              const isCurrent = index === currentStep;
              
              return (
                <div key={step.id} className="flex flex-col items-center">
                  <div className={`
                    w-10 h-10 rounded-full flex items-center justify-center mb-2 transition-all
                    ${isCompleted ? 'bg-green-500 text-white' :
                      isCurrent ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white' :
                      'bg-gray-200 text-gray-400'}
                  `}>
                    {isCompleted ? <Check className="w-5 h-5" /> : <StepIcon className="w-5 h-5" />}
                  </div>
                  <p className={`text-xs text-center max-w-[80px] ${isCurrent ? 'font-semibold text-blue-600' : 'text-gray-500'}`}>
                    {step.title.split(' ')[0]}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step Content */}
        <Card className="border-2 border-blue-200 shadow-2xl">
          <CardHeader className="bg-gradient-to-r from-blue-50 to-purple-50">
            <div className="flex items-start gap-4">
              {React.createElement(ONBOARDING_STEPS[currentStep].icon, { 
                className: "w-12 h-12 text-blue-600" 
              })}
              <div>
                <CardTitle className="text-2xl">{ONBOARDING_STEPS[currentStep].title}</CardTitle>
                <CardDescription className="text-base">
                  {ONBOARDING_STEPS[currentStep].description}
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-6">
            {/* Step 0: Welcome */}
            {currentStep === 0 && (
              <div className="space-y-6 py-8">
                <div className="text-center">
                  <div className="w-24 h-24 bg-gradient-to-r from-blue-600 to-purple-600 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Rocket className="w-12 h-12 text-white" />
                  </div>
                  <h2 className="text-3xl font-bold mb-4">Welcome to OrderFlow! 🎉</h2>
                  <p className="text-lg text-gray-600 mb-8">
                    Let's get your restaurant online in just 5 minutes
                  </p>
                </div>

                <div className="grid md:grid-cols-3 gap-4">
                  <Card className="border-2 border-blue-200">
                    <CardContent className="p-4 text-center">
                      <Store className="w-8 h-8 mx-auto mb-3 text-blue-600" />
                      <h3 className="font-semibold mb-1">Store Profile</h3>
                      <p className="text-sm text-gray-600">Add your business details</p>
                    </CardContent>
                  </Card>
                  <Card className="border-2 border-purple-200">
                    <CardContent className="p-4 text-center">
                      <MenuIcon className="w-8 h-8 mx-auto mb-3 text-purple-600" />
                      <h3 className="font-semibold mb-1">Create Menu</h3>
                      <p className="text-sm text-gray-600">Add items & categories</p>
                    </CardContent>
                  </Card>
                  <Card className="border-2 border-green-200">
                    <CardContent className="p-4 text-center">
                      <CreditCard className="w-8 h-8 mx-auto mb-3 text-green-600" />
                      <h3 className="font-semibold mb-1">Go Live</h3>
                      <p className="text-sm text-gray-600">Start receiving orders</p>
                    </CardContent>
                  </Card>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
                  <h3 className="font-semibold text-blue-900 mb-3">What you'll need:</h3>
                  <ul className="space-y-2 text-sm text-blue-800">
                    <li className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-blue-600" />
                      Your store name and description
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-blue-600" />
                      WhatsApp number for receiving orders
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-blue-600" />
                      Store location (we'll help you set it on a map)
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-blue-600" />
                      Menu items with prices (add at least 1-2 to start)
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-blue-600" />
                      Payment method details (bank account, etc.)
                    </li>
                  </ul>
                </div>
              </div>
            )}

            {/* Step 1: Store Information */}
            {currentStep === 1 && (
              <div className="space-y-6">
                <PlatformImportCard onImported={handlePlatformImport} />

                <div className="space-y-2">
                  <Label htmlFor="store_name" className="text-base">
                    Store Name * <span className="text-sm text-gray-500 font-normal">(This appears on your menu)</span>
                  </Label>
                  <Input
                    id="store_name"
                    value={storeData.vendor_store_name}
                    onChange={(e) => setStoreData({ ...storeData, vendor_store_name: e.target.value })}
                    placeholder="e.g., Spice Garden Restaurant"
                    className="text-lg"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description" className="text-base">
                    Store Description
                  </Label>
                  <Textarea
                    id="description"
                    value={storeData.vendor_description}
                    onChange={(e) => setStoreData({ ...storeData, vendor_description: e.target.value })}
                    placeholder="Tell customers what makes your food special..."
                    rows={4}
                  />
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="whatsapp" className="text-base">
                      <Phone className="w-4 h-4 inline mr-2" />
                      WhatsApp Number *
                    </Label>
                    <Input
                      id="whatsapp"
                      value={storeData.vendor_whatsapp}
                      onChange={(e) => setStoreData({ ...storeData, vendor_whatsapp: e.target.value })}
                      placeholder="+92 300 1234567"
                    />
                    <p className="text-xs text-gray-500">Orders will be sent here</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone" className="text-base">
                      <Phone className="w-4 h-4 inline mr-2" />
                      Store Phone
                    </Label>
                    <Input
                      id="phone"
                      value={storeData.vendor_phone}
                      onChange={(e) => setStoreData({ ...storeData, vendor_phone: e.target.value })}
                      placeholder="+92 21 1234567"
                    />
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-base">
                      <Mail className="w-4 h-4 inline mr-2" />
                      Store Email
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      value={storeData.vendor_email}
                      onChange={(e) => setStoreData({ ...storeData, vendor_email: e.target.value })}
                      placeholder="store@example.com"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="currency" className="text-base">Currency</Label>
                    <Select
                      value={storeData.vendor_currency}
                      onValueChange={(value) => setStoreData({ ...storeData, vendor_currency: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        {CURRENCIES.map((curr) => (
                          <SelectItem key={curr.code} value={curr.code}>
                            {curr.symbol} {curr.name} ({curr.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Subscription Selection */}
            {currentStep === 2 && (
              <div className="space-y-6">
                {/* Billing Cycle Toggle */}
                <div className="flex items-center justify-center gap-3">
                  <span className={`text-sm font-medium ${billingCycle === 'monthly' ? 'text-blue-600' : 'text-gray-500'}`}>Monthly</span>
                  <button
                    type="button"
                    onClick={() => setBillingCycle(billingCycle === 'monthly' ? 'yearly' : 'monthly')}
                    className={`relative w-14 h-7 rounded-full transition-colors ${billingCycle === 'yearly' ? 'bg-blue-600' : 'bg-gray-300'}`}
                  >
                    <span className={`absolute top-1 left-1 w-5 h-5 bg-white rounded-full transition-transform ${billingCycle === 'yearly' ? 'translate-x-7' : 'translate-x-0'}`} />
                  </button>
                  <span className={`text-sm font-medium ${billingCycle === 'yearly' ? 'text-blue-600' : 'text-gray-500'}`}>Yearly</span>
                  <Badge className="bg-green-100 text-green-700 border border-green-200 text-xs">Save ~17%</Badge>
                </div>

                <div className="grid md:grid-cols-3 gap-4">
                  {subscriptionPackages.map((pkg) => {
                    const isSelected = subscriptionData.subscription_package === pkg.key;
                    const displayPrice = billingCycle === 'yearly' ? pkg.price_yearly : pkg.price_monthly;
                    return (
                      <Card
                        key={pkg.key}
                        className={`relative cursor-pointer transition-all hover:shadow-lg ${
                          isSelected
                            ? 'ring-2 ring-offset-2 ring-blue-500 border-blue-400'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                        onClick={() => setSubscriptionData({ subscription_package: pkg.key })}
                      >
                        {pkg.badge && (
                          <Badge className="absolute -top-2 right-2 bg-blue-500">
                            {pkg.badge}
                          </Badge>
                        )}
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <h3 className="font-bold text-lg">{pkg.name}</h3>
                              <p className="text-xs text-gray-500 mb-1">{pkg.description}</p>
                              <div className="flex items-baseline gap-1">
                                <span className="text-2xl font-bold">
                                  ${displayPrice.toLocaleString()}
                                </span>
                                <span className="text-sm text-gray-500">
                                  {billingCycle === 'yearly' ? '/year' : '/month'}
                                </span>
                              </div>
                              {billingCycle === 'yearly' && (
                                <p className="text-xs text-gray-400 mt-0.5">
                                  ${(pkg.price_monthly * 12 - pkg.price_yearly).toLocaleString()} saved vs monthly
                                </p>
                              )}
                              {billingCycle === 'monthly' && (
                                <p className="text-xs text-gray-400 mt-0.5">
                                  ${pkg.price_yearly.toLocaleString()}/year if billed annually
                                </p>
                              )}
                            </div>
                            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                              isSelected ? 'bg-blue-600 border-blue-600' : 'border-gray-300'
                            }`}>
                              {isSelected && <Check className="w-4 h-4 text-white" />}
                            </div>
                          </div>
                          <div className="space-y-1">
                            {pkg.features.filter(f => f.included).slice(0, 6).map((feature, i) => (
                              <div key={i} className="flex items-center gap-2 text-sm">
                                <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
                                <span>{feature.text}</span>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 p-2 bg-green-50 border border-green-200 rounded flex items-center justify-center gap-1">
                            <CheckCircle className="w-4 h-4 text-green-600" />
                            <span className="text-xs font-bold text-green-700">No Order Cap · No Per Order Charges</span>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm text-blue-900">
                    <strong>💡 Tip:</strong> Start with the Starter plan (30-day free trial) and upgrade anytime as your business grows!
                  </p>
                </div>

                {subscriptionData.subscription_package === 'starter' && (
                  <div className="bg-green-50 border-2 border-green-300 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-green-900">30-Day Free Trial Included!</p>
                        <p className="text-sm text-green-800 mt-1">
                          Enjoy full Starter features for 30 days. No payment required during trial. Cancel anytime.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {subscriptionData.subscription_package === 'all_in_one' && (
                  <div className="bg-indigo-50 border-2 border-indigo-300 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <CheckCircle className="w-5 h-5 text-indigo-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-indigo-900">All-in-One Package — Complete Solution</p>
                        <p className="text-sm text-indigo-800 mt-1">
                          Includes POS System, Kitchen Display, Staff Management, Loyalty Program, Delivery Management, and everything from Starter and Standard. The complete restaurant operations platform.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Branding */}
            {currentStep === 3 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <Label className="text-base">Store Logo</Label>
                  {brandingData.vendor_logo_url ? (
                    <div className="flex items-center gap-4">
                      <img src={brandingData.vendor_logo_url} alt="Logo" className="w-24 h-24 object-cover rounded-xl border-2 shadow" />
                      <div className="space-y-2">
                        <p className="text-sm text-green-600">✓ Logo uploaded</p>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setBrandingData({ ...brandingData, vendor_logo_url: '' })}
                        >
                          Remove & Upload New
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="border-2 border-dashed rounded-lg p-8 text-center bg-gray-50">
                      <Upload className="w-10 h-10 mx-auto mb-3 text-gray-400" />
                      <p className="text-sm text-gray-600 mb-3">Upload your restaurant logo</p>
                      <Input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        disabled={uploading}
                        className="max-w-xs mx-auto cursor-pointer"
                      />
                      {uploading && <p className="text-sm text-blue-600 mt-2">Uploading...</p>}
                      <p className="text-xs text-gray-500 mt-2">Recommended: 200x200px PNG or JPG</p>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label className="text-base">Brand Colors</Label>
                    {brandingData.vendor_logo_url && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={generateAIColorPalette}
                        disabled={aiGeneratingColors}
                        className="border-purple-300 text-purple-600 hover:bg-purple-50"
                      >
                        {aiGeneratingColors ? (
                          <>
                            <div className="w-4 h-4 border-2 border-purple-300 border-t-purple-600 rounded-full animate-spin mr-1" />
                            Generating...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4 mr-1" />
                            Generate AI Color Palette
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                  <p className="text-sm text-gray-600">Choose colors that represent your brand — or let AI match your logo</p>
                  
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label className="text-sm">Primary Color</Label>
                      <div className="flex gap-2">
                        <Input
                          type="color"
                          value={brandingData.design_config?.primary_color || '#3B82F6'}
                          onChange={(e) => setBrandingData({
                            ...brandingData,
                            design_config: { ...brandingData.design_config, primary_color: e.target.value }
                          })}
                          className="w-16 h-10 p-1 cursor-pointer"
                        />
                        <Input
                          value={brandingData.design_config?.primary_color || '#3B82F6'}
                          onChange={(e) => setBrandingData({
                            ...brandingData,
                            design_config: { ...brandingData.design_config, primary_color: e.target.value }
                          })}
                          className="flex-1"
                        />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label className="text-sm">Secondary Color</Label>
                      <div className="flex gap-2">
                        <Input
                          type="color"
                          value={brandingData.design_config?.secondary_color || '#8B5CF6'}
                          onChange={(e) => setBrandingData({
                            ...brandingData,
                            design_config: { ...brandingData.design_config, secondary_color: e.target.value }
                          })}
                          className="w-16 h-10 p-1 cursor-pointer"
                        />
                        <Input
                          value={brandingData.design_config?.secondary_color || '#8B5CF6'}
                          onChange={(e) => setBrandingData({
                            ...brandingData,
                            design_config: { ...brandingData.design_config, secondary_color: e.target.value }
                          })}
                          className="flex-1"
                        />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label className="text-sm">Accent Color</Label>
                      <div className="flex gap-2">
                        <Input
                          type="color"
                          value={brandingData.design_config?.accent_color || '#10B981'}
                          onChange={(e) => setBrandingData({
                            ...brandingData,
                            design_config: { ...brandingData.design_config, accent_color: e.target.value }
                          })}
                          className="w-16 h-10 p-1 cursor-pointer"
                        />
                        <Input
                          value={brandingData.design_config?.accent_color || '#10B981'}
                          onChange={(e) => setBrandingData({
                            ...brandingData,
                            design_config: { ...brandingData.design_config, accent_color: e.target.value }
                          })}
                          className="flex-1"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Preview */}
                <div className="space-y-2">
                  <Label className="text-base">Preview</Label>
                  <Card className="overflow-hidden">
                    <div 
                      className="h-20 flex items-center justify-center"
                      style={{ background: `linear-gradient(135deg, ${brandingData.design_config?.primary_color || '#3B82F6'}, ${brandingData.design_config?.secondary_color || '#8B5CF6'})` }}
                    >
                      {brandingData.vendor_logo_url ? (
                        <img src={brandingData.vendor_logo_url} alt="Logo" className="w-16 h-16 rounded-lg bg-white p-1" />
                      ) : (
                        <div className="w-16 h-16 bg-white/20 rounded-lg flex items-center justify-center">
                          <Store className="w-8 h-8 text-white" />
                        </div>
                      )}
                    </div>
                    <CardContent className="p-4 text-center">
                      <h3 className="font-bold text-lg">{storeData.vendor_store_name || 'Your Store Name'}</h3>
                      <Button 
                        size="sm" 
                        className="mt-3"
                        style={{ backgroundColor: brandingData.design_config?.accent_color || '#10B981' }}
                      >
                        Order Now
                      </Button>
                    </CardContent>
                  </Card>
                </div>

                <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                  <p className="text-sm text-purple-900">
                    <strong>✨ Pro Tip:</strong> You can customize more design options later from the Design Studio (Standard Plus and above)
                  </p>
                </div>
              </div>
            )}

            {/* Step 4: Location & Hours */}
            {currentStep === 4 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <Label className="text-base">Store Location *</Label>
                  <p className="text-sm text-gray-500">Enter your complete address below — the pin drops automatically. You can also fine-tune by dragging or clicking the map.</p>
                  <Input
                    placeholder="Enter your complete address (e.g. 123 Main St, Toronto, ON)"
                    value={locationData.vendor_location.address}
                    onChange={(e) => setLocationData({
                      ...locationData,
                      vendor_location: { ...locationData.vendor_location, address: e.target.value }
                    })}
                  />
                  <LocationPicker
                    position={locationData.vendor_location}
                    setPosition={(pos) => setLocationData({
                      ...locationData,
                      vendor_location: { ...pos, address: locationData.vendor_location.address }
                    })}
                    setAddress={(addr) => setLocationData({
                      ...locationData,
                      vendor_location: { ...locationData.vendor_location, address: addr }
                    })}
                  />
                  {locationData.vendor_location.lat && (
                    <p className="text-xs text-green-600">
                      ✓ Location set: {locationData.vendor_location.lat.toFixed(4)}, {locationData.vendor_location.lng.toFixed(4)}
                    </p>
                  )}
                </div>

                <div className="space-y-4">
                  <Label className="text-base">Operating Hours</Label>
                  <div className="space-y-3">
                    {DAYS.map((day) => (
                      <div key={day} className="border rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-3">
                            <Label className="capitalize font-semibold">{day}</Label>
                            <Switch
                              checked={!locationData.vendor_operating_hours[day]?.is_closed}
                              onCheckedChange={(checked) => updateOperatingHours(day, 'is_closed', !checked)}
                            />
                            <span className="text-sm text-gray-500">
                              {locationData.vendor_operating_hours[day]?.is_closed ? 'Closed' : 'Open'}
                            </span>
                          </div>
                          {!locationData.vendor_operating_hours[day]?.is_closed && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => copyHoursToAll(day)}
                            >
                              Copy to all
                            </Button>
                          )}
                        </div>
                        
                        {!locationData.vendor_operating_hours[day]?.is_closed && (
                          <div className="grid grid-cols-2 gap-3">
                            <Input
                              type="time"
                              value={locationData.vendor_operating_hours[day]?.open || '09:00'}
                              onChange={(e) => updateOperatingHours(day, 'open', e.target.value)}
                            />
                            <Input
                              type="time"
                              value={locationData.vendor_operating_hours[day]?.close || '22:00'}
                              onChange={(e) => updateOperatingHours(day, 'close', e.target.value)}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Step 5: Menu Creation */}
            {currentStep === 5 && (
              <div className="space-y-6">
                <MenuCsvImportStep vendorId={user?.id} categories={categories} menuItems={menuItems} />
                <div className="grid md:grid-cols-2 gap-6">
                  <Card className="border-2 border-blue-200">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Package className="w-5 h-5 text-blue-600" />
                        Categories
                      </CardTitle>
                      <CardDescription>Organize your menu into categories</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="text-center py-6">
                        <div className="text-4xl font-bold text-blue-600 mb-2">{categories.length}</div>
                        <p className="text-sm text-gray-600 mb-4">
                          {categories.length === 0 ? 'No categories yet' : 'Categories created'}
                        </p>
                        <Button
                          onClick={() => navigate(createPageUrl('MenuManagement'))}
                          variant="outline"
                          className="w-full"
                        >
                          {categories.length === 0 ? 'Create First Category' : 'Manage Categories'}
                        </Button>
                      </div>
                      {categories.length > 0 && (
                        <div className="mt-4 space-y-2">
                          {categories.slice(0, 3).map(cat => (
                            <div key={cat.id} className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                              <Check className="w-4 h-4 text-green-600" />
                              <span className="text-sm">{cat.name}</span>
                            </div>
                          ))}
                          {categories.length > 3 && (
                            <p className="text-xs text-gray-500 text-center">
                              +{categories.length - 3} more
                            </p>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="border-2 border-green-200">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <MenuIcon className="w-5 h-5 text-green-600" />
                        Menu Items
                      </CardTitle>
                      <CardDescription>Add products to your menu</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="text-center py-6">
                        <div className="text-4xl font-bold text-green-600 mb-2">{menuItems.length}</div>
                        <p className="text-sm text-gray-600 mb-4">
                          {menuItems.length === 0 ? 'No items yet' : 'Items added'}
                        </p>
                        <Button
                          onClick={() => navigate(createPageUrl('MenuManagement'))}
                          variant="outline"
                          className="w-full"
                          disabled={categories.length === 0}
                        >
                          {menuItems.length === 0 ? 'Add First Item' : 'Manage Items'}
                        </Button>
                      </div>
                      {menuItems.length > 0 && (
                        <div className="mt-4 space-y-2">
                          {menuItems.slice(0, 3).map(item => (
                            <div key={item.id} className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                              <Check className="w-4 h-4 text-green-600" />
                              <span className="text-sm">{item.name}</span>
                            </div>
                          ))}
                          {menuItems.length > 3 && (
                            <p className="text-xs text-gray-500 text-center">
                              +{menuItems.length - 3} more
                            </p>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>

                {categories.length === 0 && (
                  <div className="bg-orange-50 border-2 border-orange-300 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-orange-900">Create at least one category first</p>
                        <p className="text-sm text-orange-800 mt-1">
                          Categories help organize your menu (e.g., Pizza, Burgers, Drinks)
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {categories.length > 0 && menuItems.length === 0 && (
                  <div className="bg-blue-50 border-2 border-blue-300 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <Sparkles className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-blue-900">Great! Now add menu items</p>
                        <p className="text-sm text-blue-800 mt-1">
                          Add at least one item to each category to complete this step
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step 6: Delivery Settings */}
            {currentStep === 6 && (
              <div className="space-y-6">
                {/* Fulfillment Options */}
                <div className="space-y-3">
                  <Label className="text-base">Fulfillment Options</Label>
                  <p className="text-sm text-gray-500">Choose what customers can select at checkout</p>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { value: ['pickup', 'delivery'], label: 'Pickup & Delivery', desc: 'Both options', icon: '🍽️' },
                      { value: ['pickup'], label: 'Pickup Only', desc: 'Customer picks up', icon: '🛍️' },
                      { value: ['delivery'], label: 'Delivery Only', desc: 'No pickup', icon: '🚚' },
                    ].map((option) => {
                      const current = [...(deliveryData.vendor_order_types || [])].sort();
                      const target = [...option.value].sort();
                      const isSelected = JSON.stringify(current) === JSON.stringify(target);
                      return (
                        <Card
                          key={option.label}
                          className={`cursor-pointer transition-all hover:shadow-md ${isSelected ? 'ring-2 ring-blue-500 border-blue-400' : 'border-gray-200 hover:border-gray-300'}`}
                          onClick={() => setDeliveryData({ ...deliveryData, vendor_order_types: option.value })}
                        >
                          <CardContent className="p-4 text-center">
                            <div className="text-2xl mb-2">{option.icon}</div>
                            <p className="font-semibold text-sm">{option.label}</p>
                            <p className="text-xs text-gray-500 mt-1">{option.desc}</p>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </div>

                {deliveryData.vendor_order_types?.includes('delivery') ? (
                  <>
                    <DeliveryZonePicker
                      storeLocation={locationData.vendor_location}
                      radius={deliveryData.vendor_delivery_radius}
                      setRadius={(v) => setDeliveryData({ ...deliveryData, vendor_delivery_radius: v })}
                      zoneType={deliveryData.vendor_delivery_zone_type}
                      setZoneType={(v) => setDeliveryData({ ...deliveryData, vendor_delivery_zone_type: v })}
                      polygon={deliveryData.vendor_delivery_zone_polygon}
                      setPolygon={(v) => setDeliveryData({ ...deliveryData, vendor_delivery_zone_polygon: v })}
                    />

                    <div className="space-y-4">
                      <Label className="text-base">Delivery Fee Configuration</Label>
                      <Select
                        value={deliveryData.vendor_delivery_config.type}
                        onValueChange={(value) => setDeliveryData({
                          ...deliveryData,
                          vendor_delivery_config: { ...deliveryData.vendor_delivery_config, type: value }
                        })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No Delivery Fee (Free)</SelectItem>
                          <SelectItem value="fixed">Fixed Amount</SelectItem>
                          <SelectItem value="distance">Distance-wise (per km)</SelectItem>
                          <SelectItem value="free_on_minimum">Free on Minimum Order</SelectItem>
                        </SelectContent>
                      </Select>

                      {deliveryData.vendor_delivery_config.type === 'fixed' && (
                        <div className="space-y-2">
                          <Label>Fixed Delivery Fee</Label>
                          <Input
                            type="number"
                            placeholder="e.g., 100"
                            value={deliveryData.vendor_delivery_config.fixed_amount}
                            onChange={(e) => setDeliveryData({
                              ...deliveryData,
                              vendor_delivery_config: {
                                ...deliveryData.vendor_delivery_config,
                                fixed_amount: parseFloat(e.target.value) || 0
                              }
                            })}
                          />
                        </div>
                      )}

                      {deliveryData.vendor_delivery_config.type === 'distance' && (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-2">
                            <Label>Base Delivery Fee</Label>
                            <Input
                              type="number"
                              placeholder="e.g., 50"
                              value={deliveryData.vendor_delivery_config.base_fee ?? 0}
                              onChange={(e) => setDeliveryData({
                                ...deliveryData,
                                vendor_delivery_config: {
                                  ...deliveryData.vendor_delivery_config,
                                  base_fee: parseFloat(e.target.value) || 0
                                }
                              })}
                            />
                            <p className="text-xs text-gray-500">Fixed starting fee added to every delivery.</p>
                          </div>
                          <div className="space-y-2">
                            <Label>Fee Per Kilometer</Label>
                            <Input
                              type="number"
                              placeholder="e.g., 20"
                              value={deliveryData.vendor_delivery_config.per_km_rate}
                              onChange={(e) => setDeliveryData({
                                ...deliveryData,
                                vendor_delivery_config: {
                                  ...deliveryData.vendor_delivery_config,
                                  per_km_rate: parseFloat(e.target.value) || 0
                                }
                              })}
                            />
                            <p className="text-xs text-gray-500">Added for each km from store to customer.</p>
                          </div>
                        </div>
                      )}

                      {deliveryData.vendor_delivery_config.type === 'free_on_minimum' && (
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label>Minimum Order</Label>
                            <Input
                              type="number"
                              placeholder="e.g., 500"
                              value={deliveryData.vendor_delivery_config.minimum_order}
                              onChange={(e) => setDeliveryData({
                                ...deliveryData,
                                vendor_delivery_config: {
                                  ...deliveryData.vendor_delivery_config,
                                  minimum_order: parseFloat(e.target.value) || 0
                                }
                              })}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Otherwise Charge</Label>
                            <Input
                              type="number"
                              placeholder="e.g., 100"
                              value={deliveryData.vendor_delivery_config.fixed_amount}
                              onChange={(e) => setDeliveryData({
                                ...deliveryData,
                                vendor_delivery_config: {
                                  ...deliveryData.vendor_delivery_config,
                                  fixed_amount: parseFloat(e.target.value) || 0
                                }
                              })}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <p className="text-sm text-blue-900">
                        <strong>💡 Tip:</strong> You can configure advanced delivery zones later from Settings
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 text-center">
                    <p className="text-sm text-gray-600">
                      ✅ Delivery settings are hidden since you chose Pickup Only. You can enable delivery anytime from Settings.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Step 7: Payment Methods */}
            {currentStep === 7 && (
              <div className="space-y-6">
                {/* Cash on Delivery */}
                <Card className="border-2">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-semibold">💵 Cash on Delivery</h3>
                        <p className="text-sm text-gray-600">Accept cash payments</p>
                      </div>
                      <Switch
                        checked={paymentData.vendor_payment_methods.cash_on_delivery.enabled}
                        onCheckedChange={(checked) => updatePaymentMethod('cash_on_delivery', 'enabled', checked)}
                        disabled={!gatewayAvailable('cash_on_delivery')}
                      />
                    </div>
                    {!gatewayAvailable('cash_on_delivery') && <GatewayOffBanner />}
                  </CardContent>
                </Card>

                {/* Interac e-Transfer */}
                <Card className="border-2">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-semibold">🏦 Interac e-Transfer</h3>
                        <p className="text-sm text-gray-600">Receive payments by Interac e-Transfer</p>
                      </div>
                      <Switch
                        checked={paymentData.vendor_payment_methods.bank_transfer.enabled}
                        onCheckedChange={(checked) => updatePaymentMethod('bank_transfer', 'enabled', checked)}
                        disabled={!gatewayAvailable('bank_transfer')}
                      />
                    </div>
                    {!gatewayAvailable('bank_transfer') && <GatewayOffBanner />}
                    {paymentData.vendor_payment_methods.bank_transfer.enabled && (
                      <div className="space-y-3 mt-4">
                        <Input
                          placeholder="Interac e-Transfer email or phone number"
                          value={paymentData.vendor_payment_methods.bank_transfer.email_or_phone}
                          onChange={(e) => updatePaymentMethod('bank_transfer', 'email_or_phone', e.target.value)}
                        />
                        <Input
                          placeholder="Instructions (optional) — e.g., include your order number in the message"
                          value={paymentData.vendor_payment_methods.bank_transfer.instructions || ''}
                          onChange={(e) => updatePaymentMethod('bank_transfer', 'instructions', e.target.value)}
                        />
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Card on Delivery */}
                <Card className="border-2">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-semibold">💳 Card on Delivery</h3>
                        <p className="text-sm text-gray-600">Accept card payments on delivery or pickup</p>
                      </div>
                      <Switch
                        checked={paymentData.vendor_payment_methods.card_on_delivery?.enabled}
                        onCheckedChange={(checked) => updatePaymentMethod('card_on_delivery', 'enabled', checked)}
                        disabled={!gatewayAvailable('card_on_delivery')}
                      />
                    </div>
                    {!gatewayAvailable('card_on_delivery') && <GatewayOffBanner />}
                    {paymentData.vendor_payment_methods.card_on_delivery?.enabled && (
                      <div className="space-y-2 mt-4">
                        <Input
                          placeholder="Instructions (optional) — e.g., Card payments accepted on arrival"
                          value={paymentData.vendor_payment_methods.card_on_delivery.instructions || ''}
                          onChange={(e) => updatePaymentMethod('card_on_delivery', 'instructions', e.target.value)}
                        />
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Moneris — hidden until a real integration exists (registry
                    'implemented' flag); stored configuration is kept. */}
                {gatewayById('moneris')?.implemented && (
                <Card className="border-2">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-semibold">🏦 Moneris</h3>
                        <p className="text-sm text-gray-600">Canadian payment processing</p>
                      </div>
                      <Switch
                        checked={paymentData.vendor_payment_methods.moneris?.enabled}
                        onCheckedChange={(checked) => updatePaymentMethod('moneris', 'enabled', checked)}
                      />
                    </div>
                    {paymentData.vendor_payment_methods.moneris?.enabled && (
                      <div className="grid grid-cols-2 gap-3 mt-4">
                        <Input
                          placeholder="API Key"
                          value={paymentData.vendor_payment_methods.moneris?.api_key || ''}
                          onChange={(e) => updatePaymentMethod('moneris', 'api_key', e.target.value)}
                        />
                        <Input
                          placeholder="Store ID"
                          value={paymentData.vendor_payment_methods.moneris?.store_id || ''}
                          onChange={(e) => updatePaymentMethod('moneris', 'store_id', e.target.value)}
                        />
                      </div>
                    )}
                  </CardContent>
                </Card>
                )}

                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <p className="text-sm text-green-900">
                    <strong>✓ Recommended:</strong> Enable at least Cash on Delivery to get started
                  </p>
                </div>
              </div>
            )}

            {/* Step 9: Checkout */}
            {currentStep === 8 && (
              <CheckoutStep
                pkg={subscriptionPackages.find(p => p.key === subscriptionData.subscription_package)}
                billingCycle={billingCycle}
                setBillingCycle={setBillingCycle}
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
                enabledMethods={enabledPaymentMethods}
              />
            )}
          </CardContent>

          {/* Navigation Buttons */}
          <div className="border-t bg-gray-50 p-6">
            <div className="flex justify-between">
              <Button
                variant="outline"
                onClick={handleBack}
                disabled={currentStep === 0 || saveProgressMutation.isPending}
              >
                <ChevronLeft className="w-4 h-4 mr-2" />
                Back
              </Button>

              <div className="flex gap-2">
                {currentStep >= 2 && currentStep < ONBOARDING_STEPS.length - 1 && (
                  <Button
                    variant="outline"
                    onClick={handleFinishEarly}
                    disabled={completeOnboardingMutation.isPending || saveProgressMutation.isPending}
                    className="border-green-500 text-green-600 hover:bg-green-50"
                  >
                    {completeOnboardingMutation.isPending ? 'Completing...' : 'Finish & Go to Dashboard'}
                    <Rocket className="w-4 h-4 ml-2" />
                  </Button>
                )}
                {currentStep < ONBOARDING_STEPS.length - 1 ? (
                  <Button
                    onClick={handleNext}
                    disabled={saveProgressMutation.isPending}
                    className="bg-gradient-to-r from-blue-600 to-purple-600"
                  >
                    {saveProgressMutation.isPending ? 'Saving...' : 'Next Step'}
                    <ChevronRight className="w-4 h-4 ml-2" />
                  </Button>
                ) : (
                  <Button
                    onClick={handleNext}
                    disabled={completeOnboardingMutation.isPending}
                    className="bg-gradient-to-r from-green-600 to-teal-600"
                  >
                    {completeOnboardingMutation.isPending ? 'Activating trial...' : 'Finish & Activate Free Trial'}
                    <Rocket className="w-4 h-4 ml-2" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* Progress Checklist */}
        {currentStep > 0 && (
          <Card className="mt-6 border-2 border-green-200 bg-gradient-to-br from-green-50 to-teal-50">
            <CardContent className="p-6">
              <h3 className="font-semibold text-green-900 mb-4 flex items-center gap-2">
                <CheckCircle className="w-5 h-5" />
                Setup Checklist
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {ONBOARDING_STEPS.slice(1).map((step, index) => {
                  const stepIndex = index + 1;
                  const isCompleted = stepIndex < currentStep;
                  const isCurrent = stepIndex === currentStep;
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center gap-2 p-2 rounded-lg text-sm ${
                        isCompleted ? 'bg-green-100 text-green-800' :
                        isCurrent ? 'bg-blue-100 text-blue-800 font-medium' :
                        'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {isCompleted ? (
                        <Check className="w-4 h-4 text-green-600" />
                      ) : isCurrent ? (
                        <ArrowRight className="w-4 h-4 text-blue-600" />
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-gray-300" />
                      )}
                      <span>{step.title.split(' ')[0]}</span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Help Section */}
        {currentStep > 0 && (
          <Card className="mt-4 border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-pink-50">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-purple-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-purple-900 mb-1">Need Help?</h3>
                  <p className="text-sm text-purple-800">
                    {currentStep === 1 && 'Your store name is the first thing customers see. Make it memorable!'}
                    {currentStep === 2 && 'Choose Starter (30-day free trial), Standard, or All-in-One. You can finish setup right after this step — remaining steps are optional!'}
                    {currentStep === 3 && 'Optional! Choose colors that match your brand. You can customize more in Design Studio later.'}
                    {currentStep === 4 && 'Optional! Setting accurate location helps customers find you and enables delivery zone calculations.'}
                    {currentStep === 5 && 'Optional! Start with your bestsellers — you can always add more items later from Menu Management.'}
                    {currentStep === 6 && 'Optional! Choose delivery settings that work for your business. You can update these anytime.'}
                    {currentStep === 7 && 'Optional! Enable payment methods you\'re comfortable with. Cash on Delivery is always a safe start.'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}