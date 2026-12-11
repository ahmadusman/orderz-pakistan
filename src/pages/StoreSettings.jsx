import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import BillingSection from '@/components/dashboard/BillingSection';
import BuildVersion from '@/components/dashboard/BuildVersion';
import SoundSettings from '@/components/dashboard/SoundSettings';
import { sanitizePaymentMethods } from '@/lib/sanitizePaymentMethods';
import { isGatewayAvailable, marketForCurrency, gatewayById } from '@/lib/paymentGateways';
import BasicInfoSection from '@/components/settings/BasicInfoSection';
import OperatingHoursSection from '@/components/settings/OperatingHoursSection';
import LocationDeliverySection from '@/components/settings/LocationDeliverySection';
import FeesTaxesSection from '@/components/settings/FeesTaxesSection';
import PaymentMethodsSection from '@/components/settings/PaymentMethodsSection';
import FbrCard from '@/components/settings/FbrCard';
import TaxAuthorityCard from '@/components/settings/TaxAuthorityCard';
import PraCard from '@/components/settings/PraCard';
import SrbCard from '@/components/settings/SrbCard';
import KpraCard from '@/components/settings/KpraCard';
import BraCard from '@/components/settings/BraCard';
import FeaturesSection from '@/components/settings/FeaturesSection';
import { DAYS } from '@/lib/storeSettingsConstants';
import { missingPaymentFields } from '@/lib/paymentMethodRequirements';
import { squareConnectionStatus } from '@/lib/squareConnectionStatus';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Store as StoreIcon, MapPin, Receipt, Clock, CreditCard, Crown, ArrowLeft, Bell, Landmark } from 'lucide-react';

export default function StoreSettings() {
  const [user, setUser] = useState(null);
  const [formData, setFormData] = useState({
    vendor_store_name: '',
    vendor_slug: '',
    vendor_whatsapp: '',
    vendor_phone: '',
    vendor_email: '',
    vendor_description: '',
    vendor_currency: 'USD',
    vendor_timezone: 'Asia/Karachi',
    vendor_location: { lat: 24.8607, lng: 67.0011, address: '' },
    vendor_delivery_radius: 5,
    vendor_order_types: ['pickup', 'delivery'],
    scheduled_orders_enabled: true,
    scheduled_orders_min_lead_time: 30,
    scheduled_orders_max_days_ahead: 7,
    scheduled_orders_slot_interval: 30,
    scheduled_orders_max_per_slot: 0,
    reviews_enabled: true,
    customer_messaging_enabled: true,
    online_table_booking_enabled: false,
    tableside_first_order_confirmation: true,
    whatsapp_ordering_enabled: true,
    order_status_notifications_enabled: true,
    vendor_delivery_config: {
      type: 'none',
      fixed_amount: 0,
      per_km_rate: 0,
      minimum_order: 0
    },
    vendor_operating_hours: {
      monday: { open: '09:00', close: '22:00', is_closed: false },
      tuesday: { open: '09:00', close: '22:00', is_closed: false },
      wednesday: { open: '09:00', close: '22:00', is_closed: false },
      thursday: { open: '09:00', close: '22:00', is_closed: false },
      friday: { open: '09:00', close: '22:00', is_closed: false },
      saturday: { open: '09:00', close: '22:00', is_closed: false },
      sunday: { open: '09:00', close: '22:00', is_closed: false }
    },
    vendor_tax: { name: '', percentage: 0 },
    tax_id: '',
    tax_id_label: '',
    vendor_packaging_fee: 0,
    vendor_other_fees: [],
    vendor_payment_methods: {
      cash_on_delivery: { enabled: true, instructions: '' },
      card_on_delivery: { enabled: false, instructions: '' },
      bank_transfer: { enabled: false, bank_name: '', account_title: '', account_number: '', iban: '', email_or_phone: '', instructions: '' },
      raast: { enabled: false, account_title: '', raast_id: '', instructions: '' },
      jazzcash: { enabled: false, account_title: '', mobile_number: '', instructions: '' },
      easypaisa: { enabled: false, account_title: '', mobile_number: '', instructions: '' },
      moneris: { enabled: false, api_key: '', store_id: '', instructions: '' },
      google_pay: { enabled: false, merchant_id: '', instructions: '' },
      apple_pay: { enabled: false, merchant_id: '', instructions: '' }
    },
    third_party_delivery: {
      bykea: {
        enabled: false,
        api_key: '',
        merchant_id: '',
        pickup_address: ''
      },
      pandago: {
        enabled: false,
        api_key: '',
        merchant_id: '',
        pickup_address: ''
      }
    },
    // FBR Digital Invoicing (tax reporting) — saved to the private credentials
    // entity; only `enabled` is mirrored to PublicVendorProfile.fbr.
    fbr: {
      enabled: false,
      mode: '',
      passed_scenarios: [],
      seller_ntncnic: '',
      seller_strn: '',
      seller_business_name: '',
      seller_province: '',
      seller_address: '',
      pos_id: '',
      default_scenario_id: '',
      token_sandbox: '',
      token_production: ''
    },
    // Tax authority (FBR / PRA / SRB / KPRA / BRA) — saved to the private
    // credentials entity. The province decides the default authority.
    tax: {
      province: '',
      authority: ''
    },
    // PRA (Punjab e-IMS) — credentials entity only; only `enabled` is mirrored
    // to PublicVendorProfile.pra.
    pra: {
      enabled: false,
      mode: '',
      pos_id: '',
      access_token: '',
      pntn: '',
      business_name: '',
      address: ''
    },
    // SRB (Sindh Revenue Board cloud POS) — credentials entity only; only
    // `enabled` is mirrored to PublicVendorProfile.srb. The POS username and
    // password are secrets and are never pre-filled.
    srb: {
      enabled: false,
      mode: '',
      pos_id: '',
      pos_user: '',
      pos_pass: '',
      ntn: '',
      business_name: '',
      rate_override: 'digital_8'
    },
    // KPRA (Khyber Pakhtunkhwa Revenue Authority, RIMS) — credentials entity
    // only; only `enabled` is mirrored to PublicVendorProfile.kpra. The key is a
    // secret and is never pre-filled.
    kpra: {
      enabled: false,
      ntn: '',
      pos_id: '',
      key: ''
    },
    // BRA (Balochistan Revenue Authority) — credentials entity only; only
    // `enabled` is mirrored to PublicVendorProfile.bra. The access token is a
    // secret and is never pre-filled.
    bra: {
      enabled: false,
      mode: '',
      pos_id: '',
      access_token: '',
      ntn: '',
      business_name: '',
      address: ''
    }
  });

  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'basic');
  const onTabChange = (tab) => {
    setActiveTab(tab);
    if (tab === 'basic') setSearchParams({}, { replace: true });
    else setSearchParams({ tab }, { replace: true });
  };

  // Resolve the effective vendor (own account, admin-viewing-as a claimed vendor,
  // or admin-viewing an unclaimed listing) so settings target the right restaurant.
  const { effectiveUser: currentUser, isLoading: isLoadingUser, isAdminViewing, isUnclaimedListing } = useEffectiveVendor();

  // Admin-controlled platform availability of customer payment gateways
  // (PlatformSettings.payment_gateway_availability — public data, no secrets).
  // A gateway turned off for this vendor's market is hidden from checkout and
  // rejected server-side; here it shows a notice instead of silently vanishing.
  // The vendor's stored configuration is never touched, so re-enabling restores it.
  const { data: platformSettings } = useQuery({
    queryKey: ['platform-settings-main'],
    queryFn: async () => (await base44.entities.PlatformSettings.filter({ setting_key: 'main' }))[0] || null,
    staleTime: 5 * 60 * 1000,
  });
  const vendorMarket = marketForCurrency(currentUser?.vendor_currency);
  const gatewayAvailable = (gatewayId) => isGatewayAvailable(platformSettings?.payment_gateway_availability, gatewayId, vendorMarket);
  // Gateways with no real integration code are hidden entirely — not just
  // disabled — so vendors can't enter credentials into something that does
  // nothing. Stored configuration is kept; the cards reappear automatically
  // the day the registry's implemented flag flips.
  const gatewayImplemented = (gatewayId) => !!gatewayById(gatewayId)?.implemented;

  // Square connection truth for the payment-method guard — read from the live
  // connection (manageSquareIntegration 'status', sanitized, no secrets), never
  // from the toggle. Admin-viewing-as reads the vendor's row directly (the
  // status action resolves the signed-in caller's own integration). While
  // loading, the toggle is not restricted; the save guard still applies.
  const [squareConn, setSquareConn] = useState({ loading: true, status: null });
  useEffect(() => {
    if (!currentUser) return;
    let live = true;
    (async () => {
      let status = null;
      try {
        if (isAdminViewing) {
          const row = (await base44.entities.ThirdPartyIntegration.filter({ vendor_id: currentUser.id, integration_type: 'square_pos' }))[0] || null;
          status = squareConnectionStatus(row, row?.credentials?.sandbox_mode ? 'sandbox' : (row?.credentials?.access_token ? 'production' : null));
        } else {
          const res = await base44.functions.invoke('manageSquareIntegration', { action: 'status' });
          status = squareConnectionStatus(res.data?.integration ?? null, res.data?.environment ?? null);
        }
      } catch (_) {
        status = squareConnectionStatus(null, null);
      }
      if (live) setSquareConn({ loading: false, status });
    })();
    return () => { live = false; };
  }, [currentUser?.id, isAdminViewing]);

  // Payment SECRETS live in the restricted VendorPaymentCredentials entity and are shown
  // masked (••••last4) — never rendered back. This holds the masked indicator state.
  const [credMask, setCredMask] = useState({
    moneris_api_key_configured: false, moneris_api_key_masked: '',
    moneris_store_id_configured: false, moneris_store_id_masked: '',
    foodhub_api_key_configured: false, foodhub_api_key_masked: '',
  });
  useEffect(() => {
    if (!currentUser || isUnclaimedListing) return;
    base44.functions.invoke('getVendorCredentials', { target_vendor_id: currentUser.id })
      .then(r => { if (r.data) setCredMask(r.data); })
      .catch(() => {});
  }, [currentUser, isUnclaimedListing]);

  // FBR registration details live in the private credentials entity: fill the form
  // once they load. Tokens are never pre-filled — the card shows "•••• saved".
  useEffect(() => {
    if (!credMask?.fbr_mode) return;
    setFormData(prev => ({
      ...prev,
      fbr: {
        ...prev.fbr,
        seller_ntncnic: prev.fbr?.seller_ntncnic || credMask.fbr_seller_ntncnic || '',
        seller_strn: prev.fbr?.seller_strn || credMask.fbr_seller_strn || '',
        seller_business_name: prev.fbr?.seller_business_name || credMask.fbr_seller_business_name || '',
        seller_province: prev.fbr?.seller_province || credMask.fbr_seller_province || '',
        seller_address: prev.fbr?.seller_address || credMask.fbr_seller_address || '',
        pos_id: prev.fbr?.pos_id || credMask.fbr_pos_id || '',
        default_scenario_id: prev.fbr?.default_scenario_id || credMask.fbr_default_scenario_id || '',
        passed_scenarios: (prev.fbr?.passed_scenarios?.length ? prev.fbr.passed_scenarios : credMask.fbr_passed_scenarios) || []
      }
    }));
  }, [credMask, currentUser]);

  // Tax authority: the province and the chosen authority come back from the
  // private credentials entity (already the province default unless overridden).
  useEffect(() => {
    if (!credMask || credMask.tax_authority === undefined) return;
    setFormData(prev => ({
      ...prev,
      tax: {
        province: prev.tax?.province || credMask.province || '',
        authority: prev.tax?.authority || credMask.tax_authority || ''
      }
    }));
  }, [credMask, currentUser]);

  // PRA registration details live in the private credentials entity. The token is
  // never pre-filled — the card shows "•••• saved" instead.
  useEffect(() => {
    if (!credMask || credMask.pra_mode === undefined) return;
    setFormData(prev => ({
      ...prev,
      pra: {
        enabled: credMask.pra_enabled === true,
        mode: prev.pra?.mode || credMask.pra_mode || 'sandbox',
        pos_id: prev.pra?.pos_id || credMask.pra_pos_id || '',
        access_token: '',
        pntn: prev.pra?.pntn || credMask.pra_pntn || '',
        business_name: prev.pra?.business_name || credMask.pra_business_name || '',
        address: prev.pra?.address || credMask.pra_address || ''
      }
    }));
  }, [credMask, currentUser]);

  // SRB registration details live in the private credentials entity. The POS
  // username and password are never pre-filled — the card shows "•••• saved".
  useEffect(() => {
    if (!credMask || credMask.srb_mode === undefined) return;
    setFormData(prev => ({
      ...prev,
      srb: {
        enabled: credMask.srb_enabled === true,
        mode: prev.srb?.mode || credMask.srb_mode || 'sandbox',
        pos_id: prev.srb?.pos_id || (credMask.srb_pos_id ?? '') || '',
        pos_user: '',
        pos_pass: '',
        ntn: prev.srb?.ntn || credMask.srb_ntn || '',
        business_name: prev.srb?.business_name || credMask.srb_business_name || '',
        rate_override: prev.srb?.rate_override || credMask.srb_rate_override || 'digital_8'
      }
    }));
  }, [credMask, currentUser]);

  // KPRA credentials live in the private credentials entity. The key is never
  // pre-filled — the card shows "•••• saved".
  useEffect(() => {
    if (!credMask || credMask.kpra_enabled === undefined) return;
    setFormData(prev => ({
      ...prev,
      kpra: {
        enabled: credMask.kpra_enabled === true,
        ntn: prev.kpra?.ntn || credMask.kpra_ntn || '',
        pos_id: prev.kpra?.pos_id || credMask.kpra_pos_id || '',
        key: ''
      }
    }));
  }, [credMask, currentUser]);

  // BRA registration details live in the private credentials entity. The access
  // token is never pre-filled — the card shows "•••• saved".
  useEffect(() => {
    if (!credMask || credMask.bra_mode === undefined) return;
    setFormData(prev => ({
      ...prev,
      bra: {
        enabled: credMask.bra_enabled === true,
        mode: prev.bra?.mode || credMask.bra_mode || 'sandbox',
        pos_id: prev.bra?.pos_id || credMask.bra_pos_id || '',
        access_token: '',
        ntn: prev.bra?.ntn || credMask.bra_ntn || '',
        business_name: prev.bra?.business_name || credMask.bra_business_name || '',
        address: prev.bra?.address || credMask.bra_address || ''
      }
    }));
  }, [credMask, currentUser]);

  useEffect(() => {
    if (isLoadingUser) return;
    if (!currentUser) {
      base44.auth.redirectToLogin();
      return;
    }
    setUser(currentUser);
    setFormData({
      vendor_store_name: currentUser.vendor_store_name || '',
      vendor_slug: currentUser.vendor_slug || '',
      vendor_whatsapp: currentUser.vendor_whatsapp || '',
      vendor_phone: currentUser.vendor_phone || '',
      vendor_email: currentUser.vendor_email || '',
      vendor_description: currentUser.vendor_description || '',
      vendor_currency: currentUser.vendor_currency || 'PKR',
      vendor_timezone: currentUser.vendor_timezone || 'Asia/Karachi',
      vendor_location: currentUser.vendor_location || { lat: 24.8607, lng: 67.0011, address: '' },
      vendor_delivery_radius: currentUser.vendor_delivery_radius || 5,
      vendor_order_types: currentUser.vendor_order_types || ['pickup', 'delivery'],
      scheduled_orders_enabled: currentUser.scheduled_orders_enabled ?? true,
      scheduled_orders_min_lead_time: currentUser.scheduled_orders_min_lead_time ?? 30,
      scheduled_orders_max_days_ahead: currentUser.scheduled_orders_max_days_ahead ?? 7,
      scheduled_orders_slot_interval: currentUser.scheduled_orders_slot_interval ?? 30,
      scheduled_orders_max_per_slot: currentUser.scheduled_orders_max_per_slot ?? 0,
      reviews_enabled: currentUser.reviews_enabled ?? true,
      customer_messaging_enabled: currentUser.customer_messaging_enabled ?? true,
      online_table_booking_enabled: currentUser.online_table_booking_enabled ?? false,
      tableside_first_order_confirmation: currentUser.tableside_first_order_confirmation ?? true,
      whatsapp_ordering_enabled: currentUser.whatsapp_ordering_enabled ?? true,
      order_status_notifications_enabled: currentUser.order_status_notifications_enabled ?? true,
      vendor_delivery_config: currentUser.vendor_delivery_config || {
        type: 'none',
        fixed_amount: 0,
        per_km_rate: 0,
        minimum_order: 0,
        dynamic_config: {
          base_fee: 0,
          per_km_rate: 0,
          peak_hours_enabled: false,
          peak_hours: [],
          min_fee: 0,
          max_fee: undefined,
          free_delivery_over: undefined
        }
      },
      vendor_operating_hours: currentUser.vendor_operating_hours || {
        monday: { open: '09:00', close: '22:00', is_closed: false },
        tuesday: { open: '09:00', close: '22:00', is_closed: false },
        wednesday: { open: '09:00', close: '22:00', is_closed: false },
        thursday: { open: '09:00', close: '22:00', is_closed: false },
        friday: { open: '09:00', close: '22:00', is_closed: false },
        saturday: { open: '09:00', close: '22:00', is_closed: false },
        sunday: { open: '09:00', close: '22:00', is_closed: false }
      },
      vendor_tax: currentUser.vendor_tax || { name: '', percentage: 0 },
      tax_id: currentUser.tax_id || '',
      tax_id_label: currentUser.tax_id_label || '',
      vendor_packaging_fee: currentUser.vendor_packaging_fee || 0,
      vendor_other_fees: currentUser.vendor_other_fees || [],
      vendor_payment_methods: {
        cash_on_delivery: { enabled: true, instructions: '', ...(currentUser.vendor_payment_methods?.cash_on_delivery || {}) },
        card_on_delivery: { enabled: false, instructions: '', ...(currentUser.vendor_payment_methods?.card_on_delivery || {}) },
        bank_transfer: { enabled: false, bank_name: '', account_title: '', account_number: '', iban: '', email_or_phone: '', instructions: '', ...(currentUser.vendor_payment_methods?.bank_transfer || {}) },
        raast: { enabled: false, account_title: '', raast_id: '', instructions: '', ...(currentUser.vendor_payment_methods?.raast || {}) },
        jazzcash: { enabled: false, account_title: '', mobile_number: '', instructions: '', ...(currentUser.vendor_payment_methods?.jazzcash || {}) },
        easypaisa: { enabled: false, account_title: '', mobile_number: '', instructions: '', ...(currentUser.vendor_payment_methods?.easypaisa || {}) },
        // Credential fields start empty — they are never read back from the
        // public profile; credMask shows what is already saved server-side.
        payfast: { enabled: false, merchant_id: '', secured_key: '', merchant_name: '', mode: '', ...(currentUser.vendor_payment_methods?.payfast || {}) },
        square: { enabled: false, instructions: '', ...(currentUser.vendor_payment_methods?.square || {}) },
        moneris: { enabled: false, instructions: '', ...(currentUser.vendor_payment_methods?.moneris || {}), api_key: '', store_id: '' },
        google_pay: { enabled: false, merchant_id: '', instructions: '', ...(currentUser.vendor_payment_methods?.google_pay || {}) },
        apple_pay: { enabled: false, merchant_id: '', instructions: '', ...(currentUser.vendor_payment_methods?.apple_pay || {}) }
      },
      third_party_delivery: currentUser.third_party_delivery || {
        bykea: {
          enabled: false,
          api_key: '',
          merchant_id: '',
          pickup_address: ''
        },
        pandago: {
          enabled: false,
          api_key: '',
          merchant_id: '',
          pickup_address: ''
        }
      },
      fbr: {
        enabled: currentUser.fbr?.enabled === true,
        mode: '',
        passed_scenarios: [],
        seller_ntncnic: '',
        seller_strn: '',
        seller_business_name: '',
        seller_province: '',
        seller_address: '',
        pos_id: '',
        default_scenario_id: '',
        token_sandbox: '',
        token_production: ''
      },
      tax: {
        province: '',
        authority: ''
      }
    });
  }, [currentUser, isLoadingUser]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      console.log('💾 Saving store settings and creating/updating PublicVendorProfile...');

      // Payment SECRETS go to the restricted VendorPaymentCredentials entity, NOT the
      // User/PublicVendorProfile records. Only a non-empty input replaces the stored secret;
      // an empty value means "leave the existing secret untouched".
      const monerisKey = data.vendor_payment_methods?.moneris?.api_key || '';
      const monerisStore = data.vendor_payment_methods?.moneris?.store_id || '';
      if (data.vendor_payment_methods?.moneris) { data.vendor_payment_methods.moneris.api_key = ''; data.vendor_payment_methods.moneris.store_id = ''; }

      // PayFast credentials are secrets too: they go ONLY to VendorPaymentCredentials.
      // Only the enable flag is left on the payment methods object, so nothing
      // credential-shaped can ever reach the public profile.
      const pf = data.vendor_payment_methods?.payfast || {};
      const pfMerchantId = String(pf.merchant_id || '').trim();
      const pfSecuredKey = String(pf.secured_key || '').trim();
      const pfMerchantName = String(pf.merchant_name || '').trim();
      const pfMode = pf.mode || credMask.payfast_mode || 'sandbox';
      const pfEnabled = pf.enabled === true;
      if (data.vendor_payment_methods?.payfast) {
        data.vendor_payment_methods.payfast = { enabled: pfEnabled };
      }

      // FBR Digital Invoicing is TAX REPORTING, not a payment method: the
      // registration details and bearer tokens go only to VendorPaymentCredentials,
      // and only the enable flag is mirrored to PublicVendorProfile.fbr.
      const fbr = data.fbr || {};
      delete data.fbr; // never written to the User record
      const fbrEnabled = fbr.enabled === true;
      const fbrMode = fbr.mode || credMask.fbr_mode || 'sandbox';
      const fbrScenarios = Array.isArray(fbr.passed_scenarios) ? fbr.passed_scenarios : [];
      const fbrPayload = {
        fbr_enabled: fbrEnabled,
        fbr_mode: fbrMode,
        fbr_seller_ntncnic: fbr.seller_ntncnic || '',
        fbr_seller_strn: fbr.seller_strn || '',
        fbr_seller_business_name: fbr.seller_business_name || '',
        fbr_seller_province: fbr.seller_province || '',
        fbr_seller_address: fbr.seller_address || '',
        fbr_pos_id: fbr.pos_id || '',
        fbr_default_scenario_id: fbr.default_scenario_id || '',
        fbr_passed_scenarios: fbrScenarios,
        fbr_token_sandbox: fbr.token_sandbox || '',
        fbr_token_production: fbr.token_production || ''
      };
      // Tax authority — also credentials-entity only, never the User record.
      const tax = data.tax || {};
      delete data.tax;
      const taxProvince = tax.province || credMask.province || '';
      const taxAuthority = tax.authority || credMask.tax_authority || '';
      const taxTouched = taxProvince !== (credMask.province || '')
        || taxAuthority !== (credMask.tax_authority || '');

      // PRA (Punjab e-IMS) — credentials entity only; only `enabled` is mirrored.
      const pra = data.pra || {};
      delete data.pra;
      const praEnabled = pra.enabled === true;
      const praMode = pra.mode || credMask.pra_mode || 'sandbox';
      const praPayload = {
        pra_enabled: praEnabled,
        pra_mode: praMode,
        pra_pos_id: pra.pos_id || '',
        pra_pntn: pra.pntn || '',
        pra_business_name: pra.business_name || '',
        pra_address: pra.address || '',
        pra_access_token: pra.access_token || ''
      };
      const praTouched = praEnabled !== (credMask.pra_enabled === true)
        || praMode !== (credMask.pra_mode || 'sandbox')
        || Object.values(praPayload).some(v => typeof v === 'string' && v.trim() !== '');

      // SRB (Sindh Revenue Board cloud POS) — credentials entity only; only
      // `enabled` is mirrored.
      const srb = data.srb || {};
      delete data.srb;
      const srbEnabled = srb.enabled === true;
      const srbMode = srb.mode || credMask.srb_mode || 'sandbox';
      const srbRateOverride = srb.rate_override || credMask.srb_rate_override || 'digital_8';
      const srbPayload = {
        srb_enabled: srbEnabled,
        srb_mode: srbMode,
        srb_pos_id: srb.pos_id === '' || srb.pos_id === undefined ? '' : Number(srb.pos_id) || '',
        srb_ntn: srb.ntn || '',
        srb_business_name: srb.business_name || '',
        srb_rate_override: srbRateOverride,
        srb_pos_user: srb.pos_user || '',
        srb_pos_pass: srb.pos_pass || ''
      };
      const srbTouched = srbEnabled !== (credMask.srb_enabled === true)
        || srbMode !== (credMask.srb_mode || 'sandbox')
        || srbRateOverride !== (credMask.srb_rate_override || 'digital_8')
        || Object.values(srbPayload).some(v => typeof v === 'string' && v.trim() !== '');

      // KPRA (Khyber Pakhtunkhwa Revenue Authority) — credentials entity only;
      // only `enabled` is mirrored.
      const kpra = data.kpra || {};
      delete data.kpra;
      const kpraEnabled = kpra.enabled === true;
      const kpraPayload = {
        kpra_enabled: kpraEnabled,
        kpra_ntn: kpra.ntn || '',
        kpra_pos_id: kpra.pos_id || '',
        kpra_key: kpra.key || ''
      };
      const kpraTouched = kpraEnabled !== (credMask.kpra_enabled === true)
        || Object.values(kpraPayload).some(v => typeof v === 'string' && v.trim() !== '');

      // BRA (Balochistan Revenue Authority) — credentials entity only; only
      // `enabled` is mirrored.
      const bra = data.bra || {};
      delete data.bra;
      const braEnabled = bra.enabled === true;
      const braMode = bra.mode || credMask.bra_mode || 'sandbox';
      const braPayload = {
        bra_enabled: braEnabled,
        bra_mode: braMode,
        bra_pos_id: bra.pos_id || '',
        bra_ntn: bra.ntn || '',
        bra_business_name: bra.business_name || '',
        bra_address: bra.address || '',
        bra_access_token: bra.access_token || ''
      };
      const braTouched = braEnabled !== (credMask.bra_enabled === true)
        || braMode !== (credMask.bra_mode || 'sandbox')
        || Object.values(braPayload).some(v => typeof v === 'string' && v.trim() !== '');

      const scenarioIds = (list) => (Array.isArray(list) ? list : []).map(s => String(s?.scenario_id || ''));
      const fbrTouched = fbrEnabled !== (credMask.fbr_enabled === true)
        || fbrMode !== (credMask.fbr_mode || 'sandbox')
        || Object.values(fbrPayload).some(v => typeof v === 'string' && v.trim() !== '')
        || JSON.stringify(scenarioIds(fbrScenarios)) !== JSON.stringify(scenarioIds(credMask.fbr_passed_scenarios));

      // Save to User entity — only when editing your own account.
      // When an admin is viewing another vendor (claimed or unclaimed listing),
      // we must NOT call updateMe (that would overwrite the admin's own account).
      if (!isUnclaimedListing && !isAdminViewing) {
        await base44.auth.updateMe(data);
        console.log('✅ User entity updated');
      } else if (isAdminViewing && !isUnclaimedListing) {
        // Admin viewing a real (claimed) vendor — update that vendor's User record.
        await base44.entities.User.update(user.id, data);
        console.log('✅ Vendor User entity updated (admin viewing as)');
      } else {
        // Unclaimed listing has no User record yet; the PublicVendorProfile below is the source of truth.
        console.log('ℹ️ Unclaimed listing — skipping User entity update, saving to PublicVendorProfile only');
      }

      // Persist any newly-entered payment secrets to the restricted
      // credentials entity.
      const hasCredentialUpdate = !!(monerisKey || monerisStore || pfMerchantId || pfSecuredKey || pfMerchantName || pfMode || fbrTouched) || taxTouched || praTouched || srbTouched || kpraTouched || braTouched;
      if (!isUnclaimedListing && hasCredentialUpdate) {
        try {
          const credRes = await base44.functions.invoke('saveVendorCredentials', {
            target_vendor_id: isAdminViewing ? user.id : undefined,
            moneris_api_key: monerisKey,
            moneris_store_id: monerisStore,
            payfast_enabled: pfEnabled,
            payfast_mode: pfMode,
            payfast_merchant_id: pfMerchantId,
            payfast_secured_key: pfSecuredKey,
            payfast_merchant_name: pfMerchantName,
            ...fbrPayload,
            province: taxProvince,
            tax_authority: taxAuthority,
            ...praPayload,
            ...srbPayload,
            ...kpraPayload,
            ...braPayload,
          });
          if (credRes.data) setCredMask(credRes.data);
        } catch (e) { console.error('Credential save failed', e); }
      }

      // CRITICAL: ALWAYS create/update PublicVendorProfile
      try {
        const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });

        // For impersonation (unclaimed listing / admin-viewing-as), use the already-resolved
        // effective user so logo/header/design come from the right restaurant. For normal users,
        // re-fetch fresh to include any newly uploaded logo/header.
        const currentUser = (!isUnclaimedListing && !isAdminViewing) ? await base44.auth.me() : user;

        // Prepare COMPLETE public profile data - INCLUDING vendor_logo_bg_color and vendor_header_bg_image
        const publicData = {
          vendor_id: user.id,
          vendor_store_name: data.vendor_store_name,
          vendor_slug: data.vendor_slug ? data.vendor_slug.toLowerCase().replace(/[^a-z0-9-]/g, '') : null,
          vendor_logo_url: currentUser.vendor_logo_url || '',
          vendor_logo_bg_color: currentUser.vendor_logo_bg_color || '#FFFFFF', // CRITICAL: Include logo bg color
          vendor_header_bg_image: currentUser.vendor_header_bg_image || '', // CRITICAL: Include header bg image
          vendor_description: data.vendor_description,
          vendor_currency: data.vendor_currency,
          vendor_timezone: data.vendor_timezone,
          vendor_whatsapp: data.vendor_whatsapp,
          vendor_phone: data.vendor_phone,
          vendor_email: data.vendor_email,
          vendor_location: data.vendor_location,
          vendor_order_types: data.vendor_order_types || ["pickup", "delivery"],
          vendor_delivery_config: data.vendor_delivery_config,
          vendor_delivery_radius: data.vendor_delivery_radius,
          scheduled_orders_enabled: data.scheduled_orders_enabled ?? true,
          scheduled_orders_min_lead_time: data.scheduled_orders_min_lead_time ?? 30,
          scheduled_orders_max_days_ahead: data.scheduled_orders_max_days_ahead ?? 7,
          scheduled_orders_slot_interval: data.scheduled_orders_slot_interval ?? 30,
          scheduled_orders_max_per_slot: data.scheduled_orders_max_per_slot ?? 0,
          reviews_enabled: data.reviews_enabled ?? true,
          customer_messaging_enabled: data.customer_messaging_enabled ?? true,
          online_table_booking_enabled: data.online_table_booking_enabled ?? false,
          whatsapp_ordering_enabled: data.whatsapp_ordering_enabled ?? true,
          order_status_notifications_enabled: data.order_status_notifications_enabled ?? true,
          vendor_delivery_zone_type: currentUser.vendor_delivery_zone_type || 'radius',

          vendor_delivery_zone_polygon: currentUser.vendor_delivery_zone_polygon || [],
          vendor_operating_hours: data.vendor_operating_hours,
          vendor_tax: data.vendor_tax,
          vendor_packaging_fee: data.vendor_packaging_fee,
          vendor_other_fees: data.vendor_other_fees,
          vendor_banners: currentUser.vendor_banners || [],
          vendor_payment_methods: sanitizePaymentMethods(data.vendor_payment_methods),
          fbr: { enabled: fbrEnabled },
          pra: { enabled: praEnabled },
          // The rate election is public-safe and is what the customer's bill
          // reads to show the same rate the order is charged at.
          srb: { enabled: srbEnabled, rate_override: srbRateOverride },
          kpra: { enabled: kpraEnabled },
          bra: { enabled: braEnabled },
          design_config: currentUser.design_config || {},
          pwa_config: currentUser.pwa_config || {}
        };

        console.log('📋 PublicVendorProfile data to save:', {
          vendor_id: publicData.vendor_id,
          has_store_name: !!publicData.vendor_store_name,
          has_header_bg_image: !!publicData.vendor_header_bg_image,
          header_bg_url: publicData.vendor_header_bg_image,
          has_logo_bg_color: !!publicData.vendor_logo_bg_color,
          logo_bg_color: publicData.vendor_logo_bg_color,
          delivery_zone_type: publicData.vendor_delivery_zone_type
        });

        if (profiles.length > 0) {
          await base44.entities.PublicVendorProfile.update(profiles[0].id, publicData);
          console.log('✅ PublicVendorProfile UPDATED successfully with ID:', profiles[0].id);
        } else {
          const newProfile = await base44.entities.PublicVendorProfile.create(publicData);
          console.log('✅ PublicVendorProfile CREATED successfully with ID:', newProfile.id);
        }

        // Verify it was created/updated
        const verifyProfiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
        if (verifyProfiles.length === 0) {
          throw new Error('Failed to verify PublicVendorProfile creation');
        }
        console.log('✅ Verified: PublicVendorProfile exists for vendor:', user.id);
        console.log('✅ Verified header background in profile:', verifyProfiles[0].vendor_header_bg_image);

      } catch (error) {
        console.error('❌ CRITICAL ERROR: Failed to sync PublicVendorProfile:', error);
        console.error('Error details:', error.message, error);
        throw new Error(`Failed to create public menu profile. This is required for customers to access your menu. Error: ${error.message}`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast.success('Settings saved successfully! Your menu is now publicly accessible to customers.');
    },
    onError: (error) => {
      console.error('❌ Save failed:', error);
      toast.error(`Failed to save settings: ${error.message}\n\nPlease try again. If the problem persists, contact support.`);
    }
  });

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!formData.vendor_store_name) {
      toast.error('Please enter your store name');
      return;
    }
    if (!formData.vendor_whatsapp) {
      toast.error('Please enter your WhatsApp number');
      return;
    }
    // Every method: enabled means it must have what it needs to
    // take money (destination / credentials). Checked only for methods the
    // vendor can actually use here (implemented + available in their market).
    const missing = missingPaymentFields(
      formData.vendor_payment_methods, credMask,
      (id) => gatewayImplemented(id) && gatewayAvailable(id)
    );
    if (missing.length) {
      const { method, label } = missing[0];
      const name = gatewayById(method)?.name || method;
      toast.error(`${name} is enabled but "${label}" is missing — enter it in the Payments tab, or turn ${name} off.`);
      return;
    }
    // Square is enableable only with an ACTIVE connection (status + token +
    // location) — same class of guard as the destination checks above.
    // Without it customers would hit a dead card option at checkout.
    if (
      formData.vendor_payment_methods?.square?.enabled &&
      squareConn.status && !squareConn.status.canEnable
    ) {
      toast.error(
        squareConn.status.reason === 'no_location'
          ? 'Square is enabled but no Square location is selected — choose one on the Square page, or turn Square off.'
          : 'Square is enabled but no active Square connection was found — connect your Square account first, or turn Square off.'
      );
      return;
    }
    if (!formData.vendor_location.lat || !formData.vendor_location.lng) {
      toast.info('Please select your store location on the map');
      return;
    }

    saveMutation.mutate(formData);
  };

  const addOtherFee = () => {
    setFormData(prev => ({
      ...prev,
      vendor_other_fees: [...prev.vendor_other_fees, { name: '', amount: 0 }]
    }));
  };

  const removeOtherFee = (index) => {
    setFormData(prev => ({
      ...prev,
      vendor_other_fees: prev.vendor_other_fees.filter((_, i) => i !== index)
    }));
  };

  const updateOtherFee = (index, field, value) => {
    setFormData(prev => ({
      ...prev,
      vendor_other_fees: prev.vendor_other_fees.map((fee, i) =>
        i === index ? { ...fee, [field]: field === 'amount' ? parseFloat(value) || 0 : value } : fee
      )
    }));
  };

  const updateOperatingHours = (day, field, value) => {
    setFormData(prev => {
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
    const hours = formData.vendor_operating_hours[day];
    const newHours = {};
    DAYS.forEach(d => {
      newHours[d] = { ...hours };
    });
    setFormData(prev => ({
      ...prev,
      vendor_operating_hours: newHours
    }));
  };

  // Auto-geocode the address so the map updates as the vendor types.
  useEffect(() => {
    const address = formData.vendor_location?.address?.trim();
    if (!address || address.length < 5) return;
    const handle = setTimeout(async () => {
      try {
        const geoRes = await base44.functions.invoke('geocodeAddress', { address });
        const geo = geoRes.data || geoRes;
        if (geo.success && geo.lat) {
          setFormData(prev => ({
            ...prev,
            vendor_location: {
              ...prev.vendor_location,
              lat: geo.lat,
              lng: geo.lng,
            },
          }));
        }
      } catch (e) {
        // ignore — vendor can still click the map manually
      }
    }, 900);
    return () => clearTimeout(handle);
  }, [formData.vendor_location?.address]);

  const updateFbr = (field, value) => {
    setFormData(prev => ({
      ...prev,
      fbr: { ...prev.fbr, [field]: value }
    }));
  };

  const updateTax = (field, value) => {
    setFormData(prev => ({
      ...prev,
      tax: { ...prev.tax, [field]: value }
    }));
  };

  const updatePra = (field, value) => {
    setFormData(prev => ({
      ...prev,
      pra: { ...prev.pra, [field]: value }
    }));
  };

  const updateSrb = (field, value) => {
    setFormData(prev => ({
      ...prev,
      srb: { ...prev.srb, [field]: value }
    }));
  };

  const updateKpra = (field, value) => {
    setFormData(prev => ({
      ...prev,
      kpra: { ...prev.kpra, [field]: value }
    }));
  };

  const updateBra = (field, value) => {
    setFormData(prev => ({
      ...prev,
      bra: { ...prev.bra, [field]: value }
    }));
  };

  const updatePaymentMethod = (method, field, value) => {
    setFormData(prev => ({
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

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(createPageUrl('VendorDashboard'))}
          className="flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Button>
        <div>
          <h1 className="text-3xl font-bold">Store Settings</h1>
          <p className="text-gray-600">Configure your store information and preferences</p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Tabs value={activeTab} onValueChange={onTabChange} className="space-y-6">
          <TabsList className="flex flex-wrap h-auto justify-start gap-1">
            <TabsTrigger value="basic">
              <StoreIcon className="w-4 h-4 mr-2" />
              Basic Info
            </TabsTrigger>
            <TabsTrigger value="hours">
              <Clock className="w-4 h-4 mr-2" />
              Operating Hours
            </TabsTrigger>
            <TabsTrigger value="location">
              <MapPin className="w-4 h-4 mr-2" />
              Location & Delivery
            </TabsTrigger>
            <TabsTrigger value="fees">
              <Receipt className="w-4 h-4 mr-2" />
              Fees & Taxes
            </TabsTrigger>
            <TabsTrigger value="payments">
              <CreditCard className="w-4 h-4 mr-2" />
              Payment Methods
            </TabsTrigger>
            <TabsTrigger value="tax">
              <Landmark className="w-4 h-4 mr-2" />
              Tax & Compliance
            </TabsTrigger>
            <TabsTrigger value="features">
              <Clock className="w-4 h-4 mr-2" />
              Features
            </TabsTrigger>
            <TabsTrigger value="billing">
              <Crown className="w-4 h-4 mr-2" />
              Billing
            </TabsTrigger>
            <TabsTrigger value="alerts">
              <Bell className="w-4 h-4 mr-2" />
              Order Alerts
            </TabsTrigger>
          </TabsList>

          <TabsContent value="basic">
            <BasicInfoSection formData={formData} setFormData={setFormData} />
          </TabsContent>

          <TabsContent value="hours">
            <OperatingHoursSection formData={formData} updateOperatingHours={updateOperatingHours} copyHoursToAll={copyHoursToAll} />
          </TabsContent>

          <TabsContent value="location">
            <LocationDeliverySection formData={formData} setFormData={setFormData} />
          </TabsContent>

          <TabsContent value="fees">
            <FeesTaxesSection formData={formData} setFormData={setFormData} addOtherFee={addOtherFee} removeOtherFee={removeOtherFee} updateOtherFee={updateOtherFee} />
          </TabsContent>

          <TabsContent value="payments">
            <PaymentMethodsSection formData={formData} updatePaymentMethod={updatePaymentMethod} gatewayAvailable={gatewayAvailable} gatewayImplemented={gatewayImplemented} credMask={credMask} squareConn={squareConn} />
          </TabsContent>

          {/* TAX & COMPLIANCE — its own tab so the sales-tax authority and the
              credentials each authority issued are findable on their own, not
              buried under Payment Methods (they never affect how customers pay). */}
          <TabsContent value="tax">
            <div className="space-y-6">
              {/* Tax authority — which authority this store invoices under and the
                  rate checkout charges. FBR is one of them; its own registration
                  details stay on the FBR card below. */}
              <TaxAuthorityCard tax={formData.tax} updateTax={updateTax} credMask={credMask} />
              <FbrCard fbr={formData.fbr} updateFbr={updateFbr} credMask={credMask} targetVendorId={isAdminViewing ? user?.id : undefined} />
              {/* PRA (Punjab e-IMS) — tax reporting for Punjab, separate from FBR. */}
              <PraCard pra={formData.pra} updatePra={updatePra} credMask={credMask} targetVendorId={isAdminViewing ? user?.id : undefined} />

              {/* SRB (Sindh Revenue Board cloud POS) — tax reporting for Sindh, separate from FBR/PRA. */}
              <SrbCard srb={formData.srb} updateSrb={updateSrb} credMask={credMask} targetVendorId={isAdminViewing ? user?.id : undefined} />
              <KpraCard kpra={formData.kpra} updateKpra={updateKpra} credMask={credMask} targetVendorId={isAdminViewing ? user?.id : undefined} />

              {/* BRA (Balochistan Revenue Authority) — tax reporting for Balochistan. */}
              <BraCard bra={formData.bra} updateBra={updateBra} credMask={credMask} targetVendorId={isAdminViewing ? user?.id : undefined} />
            </div>
          </TabsContent>

          <TabsContent value="features">
            <FeaturesSection formData={formData} setFormData={setFormData} user={user} />
          </TabsContent>

          <TabsContent value="billing">
            <BillingSection user={user} />
            <BuildVersion variant="inline" />
          </TabsContent>

          <TabsContent value="alerts">
            <SoundSettings />
          </TabsContent>

        </Tabs>

        <div className="flex justify-end gap-4 mt-6">
          <Button type="submit" disabled={saveMutation.isPending} size="lg">
            {saveMutation.isPending ? 'Saving...' : 'Save All Settings'}
          </Button>
        </div>
      </form>
    </div>
  );
}