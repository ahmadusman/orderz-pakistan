import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';

/**
 * Resolves the "effective vendor" the current viewer is operating as.
 *
 * - For a normal vendor: returns their own user (base44.auth.me()).
 * - For an admin viewing a claimed vendor (localStorage `admin_viewing_as`):
 *   returns that vendor's User record.
 * - For an admin viewing an unclaimed listing (localStorage
 *   `admin_viewing_unclaimed_profile`): returns a pseudo-user built from the
 *   PublicVendorProfile (there is no User record yet), tagged with
 *   `_is_unclaimed_listing: true` and `_profile_id`.
 *
 * Dashboard sub-pages should use this instead of base44.auth.me() directly so
 * that admin impersonation / unclaimed-listing management targets the right
 * restaurant instead of the admin's own account.
 */
export function useEffectiveVendor() {
  const [effectiveUser, setEffectiveUser] = useState(null);
  const [isAdminViewing, setIsAdminViewing] = useState(false);
  const [isUnclaimedListing, setIsUnclaimedListing] = useState(false);
  const [resolving, setResolving] = useState(true);

  const { data: currentUser, isLoading } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me(),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    // Wait for the auth query to finish before deciding there is no user.
    // Without this, a cold cache (direct nav / refresh) makes `resolving`
    // flip to false while the query is still fetching, so consumers see
    // effectiveUser=null + isLoading=false and wrongly redirect to login.
    if (isLoading) return;
    if (!currentUser) { setResolving(false); return; }

    const resolve = async () => {
      let userToDisplay = currentUser;
      let adminViewing = false;
      let unclaimed = false;

      const viewingAsVendorId = localStorage.getItem('admin_viewing_as');
      const unclaimedProfileId = localStorage.getItem('admin_viewing_unclaimed_profile');

      if (currentUser.role === 'admin' && unclaimedProfileId) {
        // Admin viewing an unclaimed listing — no User record; build a pseudo-user
        // from the PublicVendorProfile so dashboard pages target the right listing.
        const profiles = await base44.entities.PublicVendorProfile.filter({
          id: unclaimedProfileId,
          claim_status: 'unclaimed',
        });
        if (profiles.length > 0) {
          const p = profiles[0];
          userToDisplay = {
            id: p.vendor_id,
            role: 'user',
            onboarding_completed: true,
            full_name: p.vendor_store_name,
            email: p.vendor_email || '',
            vendor_store_name: p.vendor_store_name,
            vendor_logo_url: p.vendor_logo_url,
            vendor_header_bg_image: p.vendor_header_bg_image,
            vendor_description: p.vendor_description,
            vendor_currency: p.vendor_currency,
            vendor_timezone: p.vendor_timezone,
            vendor_whatsapp: p.vendor_whatsapp,
            vendor_phone: p.vendor_phone,
            vendor_email: p.vendor_email,
            vendor_slug: p.vendor_slug,
            vendor_location: p.vendor_location,
            vendor_order_types: p.vendor_order_types,
            vendor_delivery_radius: p.vendor_delivery_radius,
            vendor_delivery_config: p.vendor_delivery_config,
            vendor_delivery_zone_type: p.vendor_delivery_zone_type,
            vendor_delivery_zone_polygon: p.vendor_delivery_zone_polygon,
            vendor_operating_hours: p.vendor_operating_hours,
            vendor_tax: p.vendor_tax,
            vendor_packaging_fee: p.vendor_packaging_fee,
            vendor_other_fees: p.vendor_other_fees,
            vendor_payment_methods: p.vendor_payment_methods,
            vendor_banners: p.vendor_banners,
            design_config: p.design_config,
            pwa_config: p.pwa_config,
            subscription_package: p.subscription_package,
            is_preview_mode: p.is_preview_mode,
            scheduled_orders_enabled: p.scheduled_orders_enabled,
            reviews_enabled: p.reviews_enabled,
            customer_messaging_enabled: p.customer_messaging_enabled,
            online_table_booking_enabled: p.online_table_booking_enabled,
            whatsapp_ordering_enabled: p.whatsapp_ordering_enabled,
            order_status_notifications_enabled: p.order_status_notifications_enabled,
            _is_unclaimed_listing: true,
            _profile_id: p.id,
          };
          adminViewing = true;
          unclaimed = true;
        } else {
          localStorage.removeItem('admin_viewing_as');
          localStorage.removeItem('admin_viewing_as_name');
          localStorage.removeItem('admin_viewing_unclaimed_profile');
        }
      } else if (currentUser.role === 'admin' && viewingAsVendorId) {
        const vendorUsers = await base44.entities.User.filter({ id: viewingAsVendorId });
        if (vendorUsers.length > 0) {
          userToDisplay = vendorUsers[0];
          adminViewing = true;
        } else {
          localStorage.removeItem('admin_viewing_as');
          localStorage.removeItem('admin_viewing_as_name');
        }
      }

      setEffectiveUser(userToDisplay);
      setIsAdminViewing(adminViewing);
      setIsUnclaimedListing(unclaimed);
    };

    setResolving(true);
    resolve().finally(() => setResolving(false));
  }, [currentUser, isLoading]);

  return {
    effectiveUser,
    isLoading: isLoading || resolving,
    isAdminViewing,
    isUnclaimedListing,
  };
}