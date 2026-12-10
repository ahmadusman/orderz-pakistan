import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import Stripe from 'npm:stripe@14.11.0';

// Called after the vendor returns from the acss_debit setup-mode Checkout.
// Retrieves the session's SetupIntent, then creates a 30-day-trial recurring
// subscription billed to the saved bank account, mirroring state onto the User
// and PublicVendorProfile.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { session_id } = await req.json();
    if (!session_id) return Response.json({ error: 'Missing session id' }, { status: 400 });

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY'));
    const session = await stripe.checkout.sessions.retrieve(session_id);
    if (!session.setup_intent) return Response.json({ error: 'No setup intent on session' }, { status: 400 });

    const setupIntentId = typeof session.setup_intent === 'string' ? session.setup_intent : session.setup_intent.id;
    const setupIntent = await stripe.setupIntents.retrieve(setupIntentId);
    if (setupIntent.status !== 'succeeded') return Response.json({ error: 'Bank setup was not completed' }, { status: 400 });

    const { package_type, billing_cycle } = session.metadata || {};
    const pricing = {
      starter:    { monthly: 1999, yearly: 19188 },
      standard:   { monthly: 5999, yearly: 47988 },
      all_in_one: { monthly: 9999, yearly: 95988 },
    };
    if (!pricing[package_type] || !['monthly', 'yearly'].includes(billing_cycle)) {
      return Response.json({ error: 'Invalid package in session metadata' }, { status: 400 });
    }

    const amountCents = pricing[package_type][billing_cycle];
    const interval = billing_cycle === 'yearly' ? 'year' : 'month';
    const packageLabel = package_type === 'all_in_one' ? 'All-in-One' : package_type.charAt(0).toUpperCase() + package_type.slice(1);
    const cycleLabel = billing_cycle === 'yearly' ? 'Annual' : 'Monthly';

    const paymentMethodId = setupIntent.payment_method;
    const customerId = setupIntent.customer;
    if (!customerId || !paymentMethodId) return Response.json({ error: 'Missing customer or payment method' }, { status: 400 });

    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      default_payment_method: paymentMethodId,
      items: [
        {
          price_data: {
            currency: 'cad',
            recurring: { interval },
            product_data: {
              name: `OrderFlow ${packageLabel} — ${cycleLabel} Plan`,
              description: `Subscription for ${user.vendor_store_name || user.full_name || user.email}`,
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      trial_period_days: 30,
      collection_method: 'charge_automatically',
      metadata: {
        vendor_id: user.id,
        vendor_email: user.email,
        vendor_name: user.vendor_store_name || user.full_name || '',
        package_type,
        billing_cycle,
        amount_cad: (amountCents / 100).toFixed(2),
      },
    });

    const trialEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    await base44.asServiceRole.entities.User.update(user.id, {
      subscription_package: package_type,
      stripe_subscription_id: subscription.id,
      stripe_customer_id: customerId,
      is_trial_active: true,
      trial_start_date: new Date().toISOString(),
      trial_end_date: trialEnd.toISOString(),
      subscription_expires: trialEnd.toISOString(),
      is_yearly_subscriber: billing_cycle === 'yearly',
      payment_status: 'verified',
      payment_method: 'bank_debit',
    });

    try {
      const profiles = await base44.asServiceRole.entities.PublicVendorProfile.filter({ vendor_id: user.id });
      if (profiles.length > 0) {
        await base44.asServiceRole.entities.PublicVendorProfile.update(profiles[0].id, {
          subscription_package: package_type,
          subscription_expires: trialEnd.toISOString(),
        });
      }
    } catch (e) {
      console.warn('Could not update PublicVendorProfile:', e.message);
    }

    return Response.json({ ok: true, subscription_id: subscription.id, status: subscription.status });
  } catch (error) {
    console.error('finalizeBankSubscription error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}