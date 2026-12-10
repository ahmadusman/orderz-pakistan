import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Authenticate and verify admin
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized - Admin access required' }, { status: 403 });
    }

    const { payment_id, action, admin_notes } = await req.json();

    if (!payment_id || !action) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (!['approve', 'reject'].includes(action)) {
      return Response.json({ error: 'Invalid action. Must be "approve" or "reject"' }, { status: 400 });
    }

    // Fetch the pending payment
    const payments = await base44.asServiceRole.entities.PendingManualPayment.filter({ id: payment_id });
    if (payments.length === 0) {
      return Response.json({ error: 'Payment not found' }, { status: 404 });
    }

    const payment = payments[0];

    if (payment.status !== 'pending') {
      return Response.json({ error: 'Payment has already been processed' }, { status: 400 });
    }

    const processedDate = new Date().toISOString();

    if (action === 'approve') {
      // Calculate subscription expiry
      const expiryDate = new Date();
      if (payment.billing_cycle === 'yearly') {
        expiryDate.setFullYear(expiryDate.getFullYear() + 1);
      } else {
        expiryDate.setMonth(expiryDate.getMonth() + 1);
      }

      // Map payment method to valid enum values
      let paymentMethod = payment.payment_method || 'bank_transfer';
      if (!['bank_transfer', 'sadapay', 'nayapay', 'cash', 'other'].includes(paymentMethod)) {
        paymentMethod = 'other';
      }

      // Update vendor's subscription and payment verification status
      await base44.asServiceRole.entities.User.update(payment.vendor_id, {
        subscription_package: payment.package_type,
        subscription_expires: expiryDate.toISOString(),
        payment_status: 'verified',
        payment_method: paymentMethod,
        payment_amount: payment.amount,
        payment_verified_date: new Date().toISOString()
      });

      // Create AdminRevenue record
      await base44.asServiceRole.entities.AdminRevenue.create({
        vendor_id: payment.vendor_id,
        vendor_name: payment.vendor_name || 'Unknown',
        revenue_type: 'subscription',
        package: payment.package_type,
        amount: payment.amount,
        currency: 'PKR',
        payment_method: paymentMethod,
        payment_date: new Date().toISOString(),
        subscription_period_start: new Date().toISOString(),
        subscription_period_end: expiryDate.toISOString(),
        notes: `Manual payment approved - ${payment.payment_method} - Billing: ${payment.billing_cycle}`
      });

      // Update payment status
      await base44.asServiceRole.entities.PendingManualPayment.update(payment_id, {
        status: 'approved',
        processed_date: processedDate,
        admin_notes: admin_notes || 'Payment approved',
        processed_by_admin_id: user.id
      });

      // Optional: Send email to vendor
      try {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: payment.vendor_email,
          subject: '✅ Payment Approved - Subscription Activated',
          body: `
            Hello ${payment.vendor_name || 'Vendor'},

            Great news! Your payment has been approved and your subscription is now active.

            Package: ${payment.package_type.toUpperCase().replace('_', ' ')}
            Billing Cycle: ${payment.billing_cycle}
            Amount: PKR ${payment.amount}
            Valid Until: ${expiryDate.toLocaleDateString()}

            You can now access all premium features in your dashboard.

            Thank you for your business!
          `
        });
      } catch (emailError) {
        console.error('Failed to send approval email:', emailError);
      }

      return Response.json({
        success: true,
        message: 'Payment approved successfully',
        subscription_expires: expiryDate.toISOString()
      });

    } else {
      // Reject payment
      await base44.asServiceRole.entities.PendingManualPayment.update(payment_id, {
        status: 'rejected',
        processed_date: processedDate,
        admin_notes: admin_notes || 'Payment rejected',
        processed_by_admin_id: user.id
      });

      // Optional: Send email to vendor
      try {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: payment.vendor_email,
          subject: '❌ Payment Verification Required',
          body: `
            Hello ${payment.vendor_name || 'Vendor'},

            We were unable to verify your payment at this time.

            ${admin_notes ? `Reason: ${admin_notes}` : ''}

            Please contact our support team or try again with a different payment method.

            Package: ${payment.package_type.toUpperCase().replace('_', ' ')}
            Amount: PKR ${payment.amount}
          `
        });
      } catch (emailError) {
        console.error('Failed to send rejection email:', emailError);
      }

      return Response.json({
        success: true,
        message: 'Payment rejected'
      });
    }

  } catch (error) {
    console.error('Payment processing error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});