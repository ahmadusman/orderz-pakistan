import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Grants the selected plan with a 30-day free trial WITHOUT collecting any
// payment details. The trial window is anchored to the vendor's original
// subscription start date so plan changes share the same 30-day clock. Once the
// window elapses, the vendor must pay (see createStripeCheckout / onboarding).
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { package_type, billing_cycle } = await req.json();

    if (!['starter', 'standard', 'all_in_one'].includes(package_type)) {
      return Response.json({ error: 'Invalid package type' }, { status: 400 });
    }
    if (!['monthly', 'yearly'].includes(billing_cycle)) {
      return Response.json({ error: 'Invalid billing cycle' }, { status: 400 });
    }

    const now = new Date();
    const trialStart = user.trial_start_date ? new Date(user.trial_start_date) : now;
    const trialEnd = new Date(trialStart.getTime() + 30 * 24 * 60 * 60 * 1000);
    const remainingDays = Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / 86400000));

    // 30-day window already used up — payment is required instead.
    if (remainingDays <= 0) {
      return Response.json({ error: 'Trial expired', requires_payment: true }, { status: 402 });
    }

    const userUpdate = {
      subscription_package: package_type,
      is_trial_active: true,
      trial_start_date: user.trial_start_date || trialStart.toISOString(),
      trial_end_date: trialEnd.toISOString(),
      subscription_expires: trialEnd.toISOString(),
      is_yearly_subscriber: billing_cycle === 'yearly',
      subscription_billing_cycle: billing_cycle,
    };

    await base44.asServiceRole.entities.User.update(user.id, userUpdate);

    // Mirror the plan on the public profile so the customer-facing menu reflects it.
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

    // Record a $0 trial entry for reporting.
    try {
      await base44.asServiceRole.entities.AdminRevenue.create({
        vendor_id: user.id,
        vendor_email: user.email,
        package_type,
        billing_cycle,
        amount: 0,
        currency: 'CAD',
        payment_method: 'trial',
        payment_status: 'trial',
        transaction_id: `trial_${user.id}_${Date.now()}`,
        transaction_date: now.toISOString(),
      });
    } catch (e) {
      console.warn('Could not record trial revenue:', e.message);
    }

    return Response.json({
      success: true,
      remaining_days: remainingDays,
      trial_end_date: trialEnd.toISOString(),
    });
  } catch (error) {
    console.error('startFreeTrial error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}