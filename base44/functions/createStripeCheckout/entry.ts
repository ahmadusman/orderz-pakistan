import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import Stripe from 'npm:stripe@14.11.0';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { package_type, billing_cycle } = await req.json();

    // Package pricing in PKR (Stripe uses the smallest currency unit; PKR is a
    // 2-decimal currency, so 1500000 = Rs 15,000). Must match the advertised
    // prices on the Pricing page (src/lib/plans.js). Orderz Light is yearly
    // only, so its monthly entry is the yearly charge (never offered monthly).
    const pricing = {
      starter:    { monthly: 1500000, yearly: 1500000 }, // Rs 15,000/yr
      standard:   { monthly: 500000,  yearly: 3600000 }, // legacy key → All-in-One pricing
      all_in_one: { monthly: 500000,  yearly: 3600000 }, // Rs 5,000/mo, Rs 36,000/yr
    };

    if (!pricing[package_type]) {
      return Response.json({ error: 'Invalid package type' }, { status: 400 });
    }
    if (!['monthly', 'yearly'].includes(billing_cycle)) {
      return Response.json({ error: 'Invalid billing cycle' }, { status: 400 });
    }

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY'));

    const amountCents = pricing[package_type][billing_cycle];
    const packageLabel = package_type.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
    const cycleLabel = billing_cycle === 'yearly' ? 'Annual' : 'Monthly';
    const origin = req.headers.get('origin') || 'https://app.orderz.ca';
    const interval = billing_cycle === 'yearly' ? 'year' : 'month';
    const productImage = 'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png';

    // Every upgrade starts on a 30-day free trial window counted from the
    // vendor's original subscription start. Days already used on the
    // previous package are deducted, so a vendor who signed up 3 days ago
    // gets 27 free days on the new plan. If the 30-day window has already
    // elapsed, charge immediately via a one-time payment.
    const subscriptionStart = user.trial_start_date || user.created_date;
    let remainingTrialDays = 0;
    if (subscriptionStart) {
      const daysUsed = Math.floor((Date.now() - new Date(subscriptionStart).getTime()) / 86400000);
      remainingTrialDays = Math.max(0, 30 - daysUsed);
    }

    if (remainingTrialDays > 0) {
      if (user.stripe_subscription_id) {
        try {
          await stripe.subscriptions.del(user.stripe_subscription_id);
          await base44.asServiceRole.entities.User.update(user.id, {
            stripe_subscription_id: null,
            is_trial_active: false,
          });
        } catch (e) {
          console.warn('Could not cancel previous subscription:', e.message);
        }
      }

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'subscription',
        line_items: [
          {
            price_data: {
              currency: 'pkr',
              recurring: { interval },
              product_data: {
                name: `OrderFlow ${packageLabel} — ${cycleLabel} Plan`,
                description: `Subscription for ${user.vendor_store_name || user.full_name || user.email}`,
                images: [productImage],
              },
              unit_amount: amountCents,
            },
            quantity: 1,
          },
        ],
        subscription_data: {
          trial_period_days: remainingTrialDays,
          metadata: {
            vendor_id: user.id,
            vendor_email: user.email,
            vendor_name: user.vendor_store_name || user.full_name || '',
            package_type,
            billing_cycle,
            amount_cad: (amountCents / 100).toFixed(2),
          },
        },
        success_url: `${origin}/PaymentSuccess?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/PaymentCancelled`,
        customer_email: user.email,
        billing_address_collection: 'auto',
        metadata: {
          vendor_id: user.id,
          vendor_email: user.email,
          vendor_name: user.vendor_store_name || user.full_name || '',
          package_type,
          billing_cycle,
          is_subscription: 'true',
          trial_days: String(remainingTrialDays),
        },
      });

      return Response.json({ sessionId: session.id, url: session.url, trial_days: remainingTrialDays });
    }

    // 30-day window already used up: one-time payment (bills the full cycle now).
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'pkr',
            product_data: {
              name: `OrderFlow ${packageLabel} — ${cycleLabel} Plan`,
              description: `Subscription for ${user.vendor_store_name || user.full_name || user.email}`,
              images: [productImage],
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: `${origin}/PaymentSuccess?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/PaymentCancelled`,
      customer_email: user.email,
      billing_address_collection: 'auto',
      metadata: {
        vendor_id: user.id,
        vendor_email: user.email,
        vendor_name: user.vendor_store_name || user.full_name || '',
        package_type,
        billing_cycle,
        amount_cad: (amountCents / 100).toFixed(2),
      },
    });

    return Response.json({ sessionId: session.id, url: session.url });
  } catch (error) {
    console.error('Stripe checkout error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});