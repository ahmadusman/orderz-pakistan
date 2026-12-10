import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import Stripe from 'npm:stripe@14.11.0';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);

    // Idempotency: Stripe redelivers an event until it sees a 2xx, so the same
    // payment/session/invoice can arrive more than once. Revenue is keyed by the
    // Stripe object id (transaction_id) — skip recording if a record already
    // exists for it. This makes redelivery a no-op instead of double revenue.
    async function recordRevenueOnce(record: any) {
      try {
        const existing = await base44.asServiceRole.entities.AdminRevenue.filter(
          { transaction_id: record.transaction_id }
        );
        if (existing && existing.length > 0) {
          console.log(`↩️ Skipping duplicate revenue for ${record.transaction_id}`);
          return;
        }
        await base44.asServiceRole.entities.AdminRevenue.create(record);
      } catch (e) {
        console.warn('Could not record revenue:', e.message);
      }
    }

    const body = await req.text();
    const signature = req.headers.get('stripe-signature');
    const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY'));

    let event;
    try {
      event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
    } catch (err) {
      console.error('Webhook signature verification failed:', err.message);
      return Response.json({ error: 'Invalid signature' }, { status: 400 });
    }

    // ---------- Subscription checkout completed (trial starts) ----------
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const isSubscription = session.mode === 'subscription' || session.metadata?.is_subscription === 'true';
      const { vendor_id, vendor_email, package_type, billing_cycle, amount_cad, trial_days } = session.metadata || {};

      if (!vendor_id || !package_type) {
        console.error('Missing metadata in session:', session.id);
        return Response.json({ received: true });
      }

      let expiryDate;
      let userUpdate = {
        subscription_package: package_type,
      };

      if (isSubscription) {
        // Free trial — length comes from metadata (30 days for a new signup,
        // or the remaining days from the previous package on an upgrade).
        const trialLenDays = parseInt(trial_days || '30', 10) || 30;
        const now = new Date();
        const trialEnd = new Date(now.getTime() + trialLenDays * 24 * 60 * 60 * 1000);
        expiryDate = trialEnd;
        userUpdate.subscription_expires = trialEnd.toISOString();
        userUpdate.is_trial_active = true;
        // Keep the original trial_start_date if it already exists (so the
        // 30-day window stays anchored to the first signup); only set it on
        // a brand-new subscription.
        try {
          const existing = await base44.asServiceRole.entities.User.get(vendor_id);
          if (!existing?.trial_start_date) {
            userUpdate.trial_start_date = now.toISOString();
          }
        } catch (e) {
          userUpdate.trial_start_date = now.toISOString();
        }
        userUpdate.trial_end_date = trialEnd.toISOString();
        userUpdate.is_yearly_subscriber = billing_cycle === 'yearly';
        if (session.subscription) userUpdate.stripe_subscription_id = session.subscription;
        if (session.customer) userUpdate.stripe_customer_id = session.customer;
      } else {
        // One-time payment (legacy): bill the full cycle immediately.
        expiryDate = new Date();
        if (billing_cycle === 'monthly') {
          expiryDate.setMonth(expiryDate.getMonth() + 1);
        } else {
          expiryDate.setFullYear(expiryDate.getFullYear() + 1);
        }
        userUpdate.subscription_expires = expiryDate.toISOString();
        userUpdate.is_trial_active = false;
        userUpdate.is_yearly_subscriber = billing_cycle === 'yearly';
      }

      await base44.asServiceRole.entities.User.update(vendor_id, userUpdate);

      // Mirror subscription state on the public profile
      try {
        const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id });
        if (profiles.length > 0) {
          await base44.asServiceRole.entities.PublicVendorProfile.update(profiles[0].id, {
            subscription_package: package_type,
            subscription_expires: expiryDate.toISOString(),
          });
        }
      } catch (e) {
        console.warn('Could not update PublicVendorProfile:', e.message);
      }

      // Record revenue (trial signup records CA$0). Idempotent on session.id.
      await recordRevenueOnce({
        vendor_id,
        vendor_email,
        package_type,
        billing_cycle,
        amount: parseFloat(amount_cad || 0),
        currency: 'CAD',
        payment_method: 'stripe',
        payment_status: isSubscription ? 'trial' : 'completed',
        transaction_id: session.id,
        transaction_date: new Date().toISOString(),
      });

      console.log(`✅ ${isSubscription ? 'Subscription trial started' : 'Payment completed'}: vendor=${vendor_id} package=${package_type} expires=${expiryDate.toISOString()}`);
    }

    // ---------- Recurring renewal paid (after trial, then each cycle) ----------
    if (event.type === 'invoice.paid') {
      const invoice = event.data.object;
      // Only handle real recurring renewals — skip the initial $0 trial invoice.
      if (invoice.billing_reason === 'subscription_cycle' && invoice.subscription) {
        try {
          const subscription = await stripe.subscriptions.retrieve(invoice.subscription);
          const meta = subscription.metadata || {};
          const vendor_id = meta.vendor_id;
          if (vendor_id) {
            const periodEnd = new Date(invoice.period_end * 1000);
            await base44.asServiceRole.entities.User.update(vendor_id, {
              subscription_package: meta.package_type || undefined,
              subscription_expires: periodEnd.toISOString(),
              is_trial_active: false,
              is_yearly_subscriber: meta.billing_cycle === 'yearly',
              stripe_subscription_id: subscription.id,
              stripe_customer_id: subscription.customer || undefined,
            });

            try {
              const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id });
              if (profiles.length > 0) {
                await base44.asServiceRole.entities.PublicVendorProfile.update(profiles[0].id, {
                  subscription_package: meta.package_type || undefined,
                  subscription_expires: periodEnd.toISOString(),
                });
              }
            } catch (e) {
              console.warn('Could not update PublicVendorProfile on renewal:', e.message);
            }

            // Idempotent on invoice.id — a redelivered invoice.paid is a no-op.
            await recordRevenueOnce({
              vendor_id,
              vendor_email: meta.vendor_email || '',
              package_type: meta.package_type || '',
              billing_cycle: meta.billing_cycle || '',
              amount: invoice.amount_paid != null ? invoice.amount_paid / 100 : 0,
              currency: (invoice.currency || 'cad').toUpperCase(),
              payment_method: 'stripe',
              payment_status: 'completed',
              transaction_id: invoice.id,
              transaction_date: new Date().toISOString(),
            });

            console.log(`🔁 Subscription renewed: vendor=${vendor_id} until=${periodEnd.toISOString()}`);
          }
        } catch (e) {
          console.warn('Could not process invoice.paid:', e.message);
        }
      }
    }

    // ---------- Subscription cancelled ----------
    if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object;
      const meta = subscription.metadata || {};
      const vendor_id = meta.vendor_id;
      if (vendor_id) {
        try {
          await base44.asServiceRole.entities.User.update(vendor_id, {
            subscription_expires: new Date().toISOString(),
            is_trial_active: false,
            is_yearly_subscriber: false,
          });
          console.log(`🛑 Subscription cancelled: vendor=${vendor_id}`);
        } catch (e) {
          console.warn('Could not mark subscription cancelled:', e.message);
        }
      }
    }

    return Response.json({ received: true });
  } catch (error) {
    console.error('Webhook error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}