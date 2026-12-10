import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// One-time admin-only migration. Copies payment credentials from their current
// locations (User.vendor_payment_methods + the public PublicVendorProfile copy) into
// the restricted VendorPaymentCredentials entity, then NULLS the secrets on both
// source entities so they are no longer readable. Reports counts of what moved.
// Idempotent: re-running only fills fields that are still present on the sources.
export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin only' }, { status: 403 });
    }

    const stats = {
      vendors_total: 0,
      vendors_with_any_credential: 0,
      by_type: { stripe_secret_key: 0, moneris_api_key: 0, moneris_store_id: 0, foodhub_api_key: 0, paypal_client_secret: 0, claim_token: 0 },
      vendors_migrated: 0,
      profiles_nulled: 0,
      users_nulled: 0,
      affected: [] as any[],
    };

    // 1. Walk every PublicVendorProfile (the public entity that leaked secrets).
    let skip = 0;
    let hasMore = true;
    while (hasMore) {
      const page = await base44.asServiceRole.entities.PublicVendorProfile.list('-created_date', 200, skip);
      stats.vendors_total += (page as any[]).length;
      for (const p of (page as any[])) {
        const vid = p.vendor_id;
        const pStripe = p.vendor_payment_methods?.stripe || {};
        const pMoneris = p.vendor_payment_methods?.moneris || {};
        const fromProfile = {
          stripe_secret_key: pStripe.secret_key || '',
          moneris_api_key: pMoneris.api_key || '',
          moneris_store_id: pMoneris.store_id || '',
          foodhub_api_key: p.foodhub_api_key || '',
          paypal_client_secret: p.vendor_payment_methods?.paypal?.client_secret || '',
          claim_token: p.claim_token || '',
        };

        // The live Stripe/Moneris secrets live on the User record; prefer those.
        let fromUser: any = {};
        try {
          if (vid) {
            const users = await base44.asServiceRole.entities.User.filter({ id: vid });
            const u = users[0];
            if (u?.vendor_payment_methods) {
              fromUser = {
                stripe_secret_key: u.vendor_payment_methods.stripe?.secret_key || '',
                moneris_api_key: u.vendor_payment_methods.moneris?.api_key || '',
                moneris_store_id: u.vendor_payment_methods.moneris?.store_id || '',
                paypal_client_secret: u.vendor_payment_methods.paypal?.client_secret || '',
              };
            }
          }
        } catch { /* unclaimed listing has no User record — profile is the only source */ }

        const merged = {
          stripe_secret_key: fromUser.stripe_secret_key || fromProfile.stripe_secret_key,
          moneris_api_key: fromUser.moneris_api_key || fromProfile.moneris_api_key,
          moneris_store_id: fromUser.moneris_store_id || fromProfile.moneris_store_id,
          foodhub_api_key: fromProfile.foodhub_api_key,
          paypal_client_secret: fromUser.paypal_client_secret || fromProfile.paypal_client_secret,
          claim_token: fromProfile.claim_token,
        };

        const hasAny = Object.values(merged).some((v) => v);
        if (!hasAny) { skip_mark(stats, merged); continue; }
        stats.vendors_with_any_credential++;

        // Upsert into VendorPaymentCredentials (don't overwrite an existing secret with empty).
        const existing = await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: vid });
        const upsert: any = { vendor_id: vid };
        for (const [k, v] of Object.entries(merged)) {
          if (v) { upsert[k] = v; stats.by_type[k]++; }
        }
        let rec;
        if (existing.length) {
          rec = await base44.asServiceRole.entities.VendorPaymentCredentials.update(existing[0].id, upsert);
        } else {
          rec = await base44.asServiceRole.entities.VendorPaymentCredentials.create(upsert);
        }
        void rec;
        stats.vendors_migrated++;
        stats.affected.push({
          vendor_id: vid,
          store_name: p.vendor_store_name,
          had: Object.fromEntries(Object.entries(merged).filter(([, v]) => v)),
        });

        // Null the secrets on the PUBLIC profile so they stop being readable.
        const nullProfile: any = {};
        if (fromProfile.stripe_secret_key || fromProfile.moneris_api_key || fromProfile.moneris_store_id || fromProfile.paypal_client_secret || pStripe.secret_key !== undefined) {
          nullProfile.vendor_payment_methods = {
            ...(p.vendor_payment_methods || {}),
            stripe: { ...pStripe, secret_key: '' },
            moneris: { ...pMoneris, api_key: '', store_id: '' },
            paypal: { ...(p.vendor_payment_methods?.paypal || {}), client_secret: '' },
          };
        }
        if (fromProfile.foodhub_api_key) nullProfile.foodhub_api_key = '';
        if (fromProfile.claim_token) nullProfile.claim_token = '';
        if (Object.keys(nullProfile).length) {
          try { await base44.asServiceRole.entities.PublicVendorProfile.update(p.id, nullProfile); stats.profiles_nulled++; } catch {}
        }

        // Null the secrets on the User record (the live source) so they only live in the restricted entity.
        if (fromUser.stripe_secret_key || fromUser.moneris_api_key || fromUser.moneris_store_id || fromUser.paypal_client_secret) {
          try {
            const users = await base44.asServiceRole.entities.User.filter({ id: vid });
            const u = users[0];
            if (u?.vendor_payment_methods) {
              const pm = {
                ...u.vendor_payment_methods,
                stripe: { ...u.vendor_payment_methods.stripe, secret_key: '' },
                moneris: { ...u.vendor_payment_methods.moneris, api_key: '', store_id: '' },
                paypal: { ...(u.vendor_payment_methods.paypal || {}), client_secret: '' },
              };
              await base44.asServiceRole.entities.User.update(vid, { vendor_payment_methods: pm });
              stats.users_nulled++;
            }
          } catch {}
        }
      }
      hasMore = (page as any[]).length === 200;
      skip += 200;
    }

    return Response.json(stats);
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}

function skip_mark(stats: any, merged: any) {
  for (const [k, v] of Object.entries(merged)) if (v) stats.by_type[k]++;
}