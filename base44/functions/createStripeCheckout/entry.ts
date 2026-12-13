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

    if (!['monthly', 'yearly'].includes(billing_cycle)) {
      return Response.json({ error: 'Invalid billing cycle' }, { status: 400 });
    }

    // The amount charged comes from the admin's Packages & Pricing config
    // (PlatformSettings.packages, setting_key 'main') — the same source the
    // pricing surfaces render from. A price edited there changes what is
    // charged here; a missing or zero price refuses checkout rather than
    // charging a wrong amount.
    const settings = await base44.asServiceRole.entities.PlatformSettings.filter({ setting_key: 'main' });
    const packages = settings?.[0]?.packages || [];

    // The caller sends a tier id ('starter' | 'standard' | 'all_in_one'); the
    // config stores its own package keys. Match the tier to its configured
    // package (legacy keys included).
    const KEYS_FOR_TIER = {
      starter: ['starter'],
      standard: ['standard_paid', 'standard', 'all_in_one_package'],
      all_in_one: ['all_in_one_package', 'all_in_one', 'allinone'],
    };
    const aliases = KEYS_FOR_TIER[package_type] || [package_type];
    const pkg = packages.find((p) => aliases.includes(p.key));

    if (!pkg || pkg.is_active === false) {
      return Response.json({ error: 'Invalid package type' }, { status: 400 });
    }

    const price = billing_cycle === 'yearly' ? pkg.price_yearly : pkg.price_monthly;
    if (!price || Number(price) <= 0) {
      return Response.json(
        { error: 'This package has no price configured for the selected billing cycle' },
        { status: 400 }
      );
    }

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY'));

    // Stripe uses the smallest currency unit; PKR is a 2-decimal currency, so
    // a config price of 5000 (Rs 5,000) becomes 500000.
    const amountCents = Math.round(Number(price) * 100);
    const currency = String(pkg.currency || 'PKR').toLowerCase();
    const packageLabel = pkg.name || package_type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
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
              currency,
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
            currency,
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