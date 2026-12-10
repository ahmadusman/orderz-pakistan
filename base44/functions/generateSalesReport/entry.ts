import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';
import { jsPDF } from 'npm:jspdf@2.5.1';
import { businessDayWindow, parseRollover } from '../../shared/businessDay.ts';
import { computeRevenue } from '../../shared/revenue.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const reportType = searchParams.get('type') || 'daily'; // daily, weekly, monthly
    const reportFormat = searchParams.get('format') || 'pdf'; // pdf, json

    const vendorId = user.id;
    const now = new Date();
    const tz = user.vendor_timezone || 'UTC';
    const rollover = parseRollover(user.day_end_settings?.day_rollover_time || '04:00');
    const bday = businessDayWindow(now, tz, rollover);
    let startDate, endDate, reportTitle;

    // Date ranges use the vendor's business-day boundary (rollover + tz), not
    // calendar midnight, so the report matches Day End / Dashboard for the same day.
    if (reportType === 'daily') {
      startDate = bday.start; endDate = bday.end;
      reportTitle = `Daily Sales Report - ${startDate.toLocaleDateString()}`;
    } else if (reportType === 'weekly') {
      endDate = bday.end;
      startDate = new Date(endDate.getTime() - 7 * 86400000);
      reportTitle = `Weekly Sales Report - ${startDate.toLocaleDateString()} to ${endDate.toLocaleDateString()}`;
    } else if (reportType === 'monthly') {
      endDate = bday.end;
      startDate = new Date(endDate.getTime() - 30 * 86400000);
      reportTitle = `Monthly Sales Report - ${startDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`;
    }

    // Fetch orders paginated — a single filter caps at 500 and would silently
    // understate revenue for vendors with more orders in the window.
    const allOrders = [];
    let skip = 0;
    while (skip < 5000) {
      const batch = await base44.entities.Order.filter({ vendor_id: vendorId }, '-created_date', 500, skip);
      allOrders.push(...batch);
      if (!batch || batch.length < 500) break;
      skip += 500;
    }
    const orders = allOrders.filter(o => {
      const orderDate = new Date(o.created_date);
      return orderDate >= startDate && orderDate < endDate;
    });

    // Fetch customers
    const allCustomers = await base44.entities.Customer.filter({ vendor_id: vendorId });
    const newCustomers = allCustomers.filter(c => {
      const joinDate = new Date(c.created_date);
      return joinDate >= startDate && joinDate < endDate;
    });

    // Canonical net revenue (excludes cancelled, deducts refund_total full+partial).
    const totalRevenue = computeRevenue(orders).net;
    const totalOrders = orders.length;
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const completedOrders = orders.filter(o => o.status === 'delivered' || o.status === 'completed').length;
    const cancelledOrders = orders.filter(o => o.status === 'cancelled').length;

    // Popular items
    const itemCounts = {};
    orders.forEach(order => {
      order.items?.forEach(item => {
        if (!itemCounts[item.name]) {
          itemCounts[item.name] = { count: 0, revenue: 0 };
        }
        itemCounts[item.name].count += item.quantity || 1;
        itemCounts[item.name].revenue += item.subtotal || 0;
      });
    });

    const popularItems = Object.entries(itemCounts)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 10)
      .map(([name, data]) => ({ name, count: data.count, revenue: data.revenue }));

    // Order types breakdown
    const ordersByType = {
      delivery: orders.filter(o => o.delivery_type === 'delivery').length,
      pickup: orders.filter(o => o.delivery_type === 'pickup').length,
      dine_in: orders.filter(o => o.order_type === 'dine_in' || o.table_id).length
    };

    const reportData = {
      period: reportType,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      totalRevenue,
      // Tips are NOT revenue — surfaced as their own line in the report/PDF.
      tipsCollected: computeRevenue(orders).tipsCollected,
      totalOrders,
      avgOrderValue,
      completedOrders,
      cancelledOrders,
      newCustomers: newCustomers.length,
      popularItems,
      ordersByType
    };

    // Return JSON if requested
    if (reportFormat === 'json') {
      return Response.json(reportData);
    }

    // Generate PDF
    const doc = new jsPDF();
    const currency = user.vendor_currency || 'PKR';

    // Header
    doc.setFontSize(20);
    doc.setTextColor(59, 130, 246);
    doc.text(user.vendor_store_name || 'Sales Report', 20, 20);
    
    doc.setFontSize(14);
    doc.setTextColor(0, 0, 0);
    doc.text(reportTitle, 20, 30);
    
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 20, 38);

    // Key Metrics
    let y = 50;
    doc.setFontSize(14);
    doc.setTextColor(0, 0, 0);
    doc.text('Key Metrics', 20, y);
    
    y += 10;
    doc.setFontSize(11);
    doc.text(`Total Revenue: ${currency} ${totalRevenue.toFixed(2)} (tips excluded)`, 30, y);
    y += 7;
    doc.text(`Tips Collected (staff payout, not revenue): ${currency} ${(reportData.tipsCollected || 0).toFixed(2)}`, 30, y);
    y += 7;
    doc.text(`Total Orders: ${totalOrders}`, 30, y);
    y += 7;
    doc.text(`Avg Order Value: ${currency} ${avgOrderValue.toFixed(2)}`, 30, y);
    y += 7;
    doc.text(`Completed: ${completedOrders} | Cancelled: ${cancelledOrders}`, 30, y);
    y += 7;
    doc.text(`New Customers: ${newCustomers.length}`, 30, y);

    // Order Types
    y += 15;
    doc.setFontSize(14);
    doc.text('Order Breakdown', 20, y);
    y += 10;
    doc.setFontSize(11);
    doc.text(`Delivery: ${ordersByType.delivery} orders`, 30, y);
    y += 7;
    doc.text(`Pickup: ${ordersByType.pickup} orders`, 30, y);
    y += 7;
    doc.text(`Dine-in: ${ordersByType.dine_in} orders`, 30, y);

    // Popular Items
    y += 15;
    doc.setFontSize(14);
    doc.text('Top 10 Popular Items', 20, y);
    y += 10;
    doc.setFontSize(10);
    
    popularItems.forEach((item, index) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      doc.text(`${index + 1}. ${item.name}`, 30, y);
      doc.text(`${item.count} orders`, 120, y);
      doc.text(`${currency} ${item.revenue.toFixed(2)}`, 160, y);
      y += 7;
    });

    // Footer
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text('Powered by OrderFlow', 20, 285);

    const pdfBytes = doc.output('arraybuffer');

    return new Response(pdfBytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${reportType}_sales_report_${Date.now()}.pdf"`
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});