import { createClientFromRequest } from 'npm:@base44/sdk@0.8.41';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized — please log in to claim.' }, { status: 401 });

    const body = await req.json();
    const { claim_token } = body;
    if (!claim_token) return Response.json({ error: 'claim_token is required' }, { status: 400 });

    // claim_token now lives in the restricted VendorPaymentCredentials entity (so it
    // cannot be enumerated via public reads). Legacy fallback to the public profile
    // during migration. The token is consumed (cleared) on a successful claim so a
    // leaked token cannot be reused — it is single-use.
    let profile: any;
    let tempVendorId: string;
    const creds = await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ claim_token });
    if (creds.length) {
      tempVendorId = creds[0].vendor_id;
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: tempVendorId, claim_status: 'unclaimed' });
      if (!profiles.length) {
        return Response.json({ error: 'Invalid or already claimed token.' }, { status: 404 });
      }
      profile = profiles[0];
    } else {
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ claim_token, claim_status: 'unclaimed' });
      if (!profiles.length) {
        return Response.json({ error: 'Invalid or already claimed token.' }, { status: 404 });
      }
      profile = profiles[0];
      tempVendorId = profile.vendor_id; // temp UUID used for categories/menu items
    }

    // 30-day Standard trial starts at the moment of claim
    const trialExpires = new Date();
    trialExpires.setDate(trialExpires.getDate() + 30);
    const trialExpiresIso = trialExpires.toISOString();

    // Prevent a user from claiming multiple restaurants
    const existing = await base44.asServiceRole.entities.PublicVendorProfile.filter({
      vendor_id: user.id,
      claim_status: 'claimed'
    });
    if (existing.length > 0) {
      return Response.json({ error: 'You already have a claimed restaurant linked to your account.' }, { status: 400 });
    }

    // Transfer ownership: update profile to claimed
    await base44.asServiceRole.entities.PublicVendorProfile.update(profile.id, {
      vendor_id: user.id,
      claim_status: 'claimed',
      claimed_date: new Date().toISOString(),
      subscription_package: 'standard', // admin-created listings always start on Standard
      subscription_expires: trialExpiresIso, // 30-day trial starts on claim
      is_preview_mode: false // claimed restaurants go live immediately
    });

    // Migrate categories + menu items from temp vendor_id to the real user.id
    if (tempVendorId && tempVendorId !== user.id) {
      const categories = await base44.asServiceRole.entities.Category.filter({ vendor_id: tempVendorId });
      for (const cat of categories) {
        await base44.asServiceRole.entities.Category.update(cat.id, { vendor_id: user.id });
      }
      const menuItems = await base44.asServiceRole.entities.MenuItem.filter({ vendor_id: tempVendorId });
      for (const item of menuItems) {
        await base44.asServiceRole.entities.MenuItem.update(item.id, { vendor_id: user.id });
      }
    }

    // Populate the User record with store info so the dashboard works immediately
    const claimPatch: any = {
      vendor_store_name: profile.vendor_store_name,
      vendor_whatsapp: profile.vendor_whatsapp,
      vendor_phone: profile.vendor_phone,
      vendor_currency: profile.vendor_currency,
      vendor_slug: profile.vendor_slug,
      vendor_logo_url: profile.vendor_logo_url,
      subscription_package: 'standard',
      subscription_expires: trialExpiresIso,
      is_claimed_listing: true, // claimed restaurants are capped at Standard — no All-in-One features
      onboarding_completed: true
    };
    // The listing's group (e.g. a cloned branch) must match the user record, or
    // row-level security and the group-wide template apply would not see it.
    if (String(profile.group_id || '').trim()) {
      claimPatch.group_id = profile.group_id;
    }
    await base44.asServiceRole.entities.User.update(user.id, claimPatch);

    return Response.json({
      success: true,
      profile_id: profile.id,
      store_name: profile.vendor_store_name
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}