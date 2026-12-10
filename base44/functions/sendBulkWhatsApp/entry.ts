import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { message, customer_segment, custom_customer_ids, marketing_message_id } = await req.json();

    if (!message) {
      return Response.json({ error: 'Message is required' }, { status: 400 });
    }

    let customers = [];

    // Fetch customers based on segment or custom list
    if (custom_customer_ids && custom_customer_ids.length > 0) {
      // Fetch specific customers by IDs
      for (const id of custom_customer_ids) {
        const result = await base44.entities.Customer.filter({ id, vendor_id: user.id });
        customers.push(...result);
      }
    } else if (customer_segment === 'all') {
      customers = await base44.entities.Customer.filter({ vendor_id: user.id });
    } else if (customer_segment === 'active') {
      // Customers with orders in last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const allCustomers = await base44.entities.Customer.filter({ vendor_id: user.id });
      customers = allCustomers.filter(c => c.last_order_date && new Date(c.last_order_date) >= thirtyDaysAgo);
    } else if (customer_segment === 'inactive') {
      // Customers with no orders in last 60 days
      const sixtyDaysAgo = new Date();
      sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);
      const allCustomers = await base44.entities.Customer.filter({ vendor_id: user.id });
      customers = allCustomers.filter(c => !c.last_order_date || new Date(c.last_order_date) < sixtyDaysAgo);
    } else if (customer_segment === 'high_value') {
      // Customers with total spent > 5000
      const allCustomers = await base44.entities.Customer.filter({ vendor_id: user.id });
      customers = allCustomers.filter(c => (c.total_spent || 0) > 5000);
    } else {
      customers = await base44.entities.Customer.filter({ vendor_id: user.id });
    }

    // Filter customers with valid phone numbers
    const validCustomers = customers.filter(c => c.phone && c.phone.trim() !== '');

    // Personalize message for each customer
    const messagesToSend = validCustomers.map(customer => {
      let personalizedMessage = message
        .replace(/{name}/g, customer.name || 'Valued Customer')
        .replace(/{store}/g, user.vendor_store_name || 'our restaurant')
        .replace(/{total_spent}/g, (customer.total_spent || 0).toString())
        .replace(/{total_orders}/g, (customer.total_orders || 0).toString());

      return {
        customer_id: customer.id,
        customer_name: customer.name,
        phone: customer.phone,
        message: personalizedMessage,
        whatsapp_link: `https://wa.me/${customer.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(personalizedMessage)}`
      };
    });

    // Update marketing message record if provided
    if (marketing_message_id) {
      await base44.entities.MarketingMessage.update(marketing_message_id, {
        status: 'sent',
        recipients_count: validCustomers.length,
        sent_count: validCustomers.length,
        sent_date: new Date().toISOString()
      });
    }

    return Response.json({
      success: true,
      total_customers: validCustomers.length,
      messages: messagesToSend,
      note: 'WhatsApp links generated. Open each link to send messages individually, or use WhatsApp Business API for automated sending.'
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});