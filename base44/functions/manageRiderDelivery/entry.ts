import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { riderFloat } from '../../shared/cashCompute.ts';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action } = body;

    // Helper: update rider cash fields
    const updateRiderCash = async (riderId, updates) => {
      return await base44.asServiceRole.entities.DeliveryRider.update(riderId, updates);
    };

    // ============================================================
    // ASSIGN RIDER to an order
    // ============================================================
    if (action === 'assign_rider') {
      const { order_id, rider_id } = body;
      if (!order_id || !rider_id) return Response.json({ error: 'order_id and rider_id required' }, { status: 400 });

      // Verify the rider belongs to this vendor and is available
      const riders = await base44.entities.DeliveryRider.filter({ id: rider_id, vendor_id: user.id });
      if (riders.length === 0) return Response.json({ error: 'Rider not found' }, { status: 404 });
      const rider = riders[0];
      if (!rider.is_active) return Response.json({ error: 'Rider is not active' }, { status: 400 });
      if (rider.current_status === 'on_delivery') return Response.json({ error: 'Rider is already on a delivery' }, { status: 400 });

      // Fetch the order
      const orders = await base44.entities.Order.filter({ id: order_id, vendor_id: user.id });
      if (orders.length === 0) return Response.json({ error: 'Order not found' }, { status: 404 });
      const order = orders[0];
      if (!['confirmed', 'preparing', 'ready'].includes(order.status)) {
        return Response.json({ error: `Order must be confirmed/preparing/ready to assign. Current: ${order.status}` }, { status: 400 });
      }

      // Create or update dispatch record
      const existingDispatches = await base44.entities.DeliveryDispatch.filter({ order_id: order.id, vendor_id: user.id });
      let dispatch;
      const dispatchData = {
        vendor_id: user.id,
        rider_id: rider.id,
        rider_name: rider.name,
        order_id: order.id,
        order_number: order.order_number,
        partner: 'in_house',
        status: 'driver_assigned',
        pickup_address: order.customer_address || '',
        dropoff_address: order.customer_address || '',
        customer_name: order.customer_name || '',
        customer_phone: order.customer_phone || '',
        estimated_pickup_time: new Date(Date.now() + 15 * 60000).toISOString(),
        estimated_delivery_time: new Date(Date.now() + 45 * 60000).toISOString(),
      };
      if (existingDispatches.length > 0) {
        dispatch = await base44.entities.DeliveryDispatch.update(existingDispatches[0].id, dispatchData);
      } else {
        dispatch = await base44.entities.DeliveryDispatch.create(dispatchData);
      }

      // Update order: assign rider, set status to out_for_delivery.
      // Rider identity is stamped in FULL (id + name + phone), matching what
      // RiderGateDialog and Order Management's assign already write — display
      // surfaces and receipts read delivery_rider_name, and
      // tests/riderFieldConsistency.test.js fails any id-only write.
      await setOrderStatus({
        base44,
        order,
        toStatus: 'out_for_delivery',
        patch: {
          delivery_rider_id: rider.id,
          delivery_rider_name: rider.name,
          delivery_rider_phone: rider.phone,
        },
        actor: { id: user.id, name: user.full_name || user.vendor_store_name || 'Staff', type: 'vendor' },
        reason: 'rider assigned',
        force: true,
      });

      // Update rider status
      await updateRiderCash(rider.id, { current_status: 'on_delivery' });

      return Response.json({ success: true, dispatch });
    }

    // ============================================================
    // MARK PICKED UP
    // ============================================================
    if (action === 'mark_picked_up') {
      const { dispatch_id } = body;
      if (!dispatch_id) return Response.json({ error: 'dispatch_id required' }, { status: 400 });

      const dispatches = await base44.entities.DeliveryDispatch.filter({ id: dispatch_id, vendor_id: user.id });
      if (dispatches.length === 0) return Response.json({ error: 'Dispatch not found' }, { status: 404 });
      const dispatch = dispatches[0];
      if (dispatch.status !== 'driver_assigned' && dispatch.status !== 'dispatched') {
        return Response.json({ error: `Cannot pick up from status: ${dispatch.status}` }, { status: 400 });
      }

      const updated = await base44.entities.DeliveryDispatch.update(dispatch_id, {
        status: 'picked_up',
        actual_pickup_time: new Date().toISOString()
      });

      return Response.json({ success: true, dispatch: updated });
    }

    // ============================================================
    // MARK DELIVERED (with optional cash collection)
    // ============================================================
    if (action === 'mark_delivered') {
      const { dispatch_id, cash_collected, cash_amount } = body;
      if (!dispatch_id) return Response.json({ error: 'dispatch_id required' }, { status: 400 });

      const dispatches = await base44.entities.DeliveryDispatch.filter({ id: dispatch_id, vendor_id: user.id });
      if (dispatches.length === 0) return Response.json({ error: 'Dispatch not found' }, { status: 404 });
      const dispatch = dispatches[0];
      if (dispatch.status !== 'picked_up' && dispatch.status !== 'in_transit' && dispatch.status !== 'driver_assigned') {
        return Response.json({ error: `Cannot deliver from status: ${dispatch.status}` }, { status: 400 });
      }

      // Backstop at delivered: an in-house dispatch with no rider on record
      // cannot complete delivery — the same rider gate updateOrderStatus
      // enforces at out_for_delivery / delivered for every other writer.
      if (!dispatch.rider_id) {
        return Response.json({ error: 'This delivery has no rider on record — assign a rider before completing it.', code: 'rider_required' }, { status: 409 });
      }

      const now = new Date().toISOString();

      // The order is the money record: its method and total decide what the
      // collection means. The payment state is derived from the AMOUNT
      // COLLECTED, never from a boolean flag.
      const orderRows = await base44.entities.Order.filter({ id: dispatch.order_id, vendor_id: user.id });
      const order = orderRows[0] || null;
      const total = Math.max(0, Number(order?.total_amount) || 0);
      const pm = String(order?.payment_method || 'cash').toLowerCase();
      const isCod = pm === 'cash' || pm === 'cod' || pm === 'cash_on_delivery' || pm === '';

      // amount_paid = the truth of what changed hands at the door.
      let amountPaid = 0;
      if (isCod) {
        amountPaid = cash_collected ? Math.min(Math.max(0, Number(cash_amount) || 0), total) : 0;
      } else if (cash_collected) {
        // A rider recorded cash on a non-COD order (e.g. a bank transfer
        // settled at the door) — record that truth too.
        amountPaid = Math.min(Math.max(0, Number(cash_amount) || 0), total);
      } // else: non-cash order, nothing collected → leave its payment state untouched.

      // payment_status derives from amount_paid: 0 → pending, short → partial,
      // ≥ total → paid. A short collection is the CUSTOMER's shortfall — it is
      // recorded on the ORDER (cod_shortfall) and never against the rider's
      // float: the rider owes what they collected, nothing more. A zero
      // collection (refused cash) keeps the order honestly unpaid — it stays
      // visible as an unpaid delivered order in Orders and Money.
      const orderUpdate: any = {};
      if (amountPaid > 0 || isCod) {
        orderUpdate.amount_paid = Math.round(amountPaid * 100) / 100;
        orderUpdate.payment_status = amountPaid <= 0 ? 'pending'
          : (amountPaid < total - 0.005 ? 'partial' : 'paid');
      }

      const shortfall = isCod && amountPaid > 0 && amountPaid < total - 0.005
        ? Math.round((total - amountPaid) * 100) / 100
        : 0;
      if (shortfall > 0) {
        const shortfallReason = String(body.shortfall_reason || '').trim();
        if (!shortfallReason) {
          return Response.json({
            error: 'A reason is required when less than the order total was collected (short cash collection).',
            code: 'shortfall_reason_required',
          }, { status: 400 });
        }
        orderUpdate.cod_shortfall = {
          amount: shortfall,
          reason: shortfallReason,
          note: String(body.shortfall_note || '').trim(),
          recorded_by_id: user.id,
          recorded_by_name: user.full_name || user.vendor_store_name || 'Staff',
          recorded_at: now,
        };
      }

      // Update dispatch
      const updatedDispatch = await base44.entities.DeliveryDispatch.update(dispatch_id, {
        status: 'delivered',
        actual_delivery_time: now,
        cash_collected: !!cash_collected,
        cash_on_delivery_amount: cash_collected ? (cash_amount || 0) : 0
      });

      // Update order: status + derived payment state + shortfall record — ONE
      // write through the canonical writer, exactly as atomic as before.
      await setOrderStatus({
        base44,
        order,
        orderId: dispatch.order_id,
        toStatus: 'delivered',
        patch: orderUpdate,
        actor: { id: user.id, name: user.full_name || user.vendor_store_name || 'Staff', type: 'rider' },
        reason: 'delivery completed',
        force: true,
      });

      // A short collection must not surface later as a phantom drawer variance:
      // a session's expected cash counts the order GROSS (sessionExpected's
      // auto cash sales), so post the shortfall as an explicit session payout —
      // the same pattern cash refund payouts use. Only when exactly one open
      // session window contains the order's creation (the attribution rule
      // sessionExpected itself uses); otherwise the shortfall stays visible on
      // the order and in Money audits, which is the source of truth anyway.
      if (shortfall > 0 && order?.created_date) {
        try {
          const openSessions = await base44.entities.CashSession.filter({ vendor_id: user.id, status: 'open' });
          const t = new Date(order.created_date).getTime();
          const owners = openSessions.filter((s) =>
            t >= new Date(s.opened_at).getTime() &&
            (!s.closed_at || t <= new Date(s.closed_at).getTime()));
          if (owners.length === 1) {
            await base44.entities.CashMovement.create({
              vendor_id: user.id,
              session_id: owners[0].id,
              till_id: owners[0].till_id,
              till_name: owners[0].till_name,
              type: 'payout',
              direction: 'out',
              amount: shortfall,
              order_id: dispatch.order_id,
              category: 'cod_shortfall',
              note: `COD short collection — ${orderUpdate.cod_shortfall.reason}`,
              actor_id: user.id,
              actor_name: user.full_name || user.email,
              business_day_start: now,
            });
          }
        } catch { /* ledger movement is best-effort; the order record is the truth */ }
      }

      // If cash was collected, record it and update rider's cash_in_hand
      if (cash_collected && cash_amount > 0 && dispatch.rider_id) {
        const riders = await base44.entities.DeliveryRider.filter({ id: dispatch.rider_id, vendor_id: user.id });
        if (riders.length > 0) {
          const rider = riders[0];
          await base44.entities.RiderCashCollection.create({
            vendor_id: user.id,
            rider_id: rider.id,
            rider_name: rider.name,
            order_id: dispatch.order_id,
            order_number: dispatch.order_number,
            collection_type: 'cash_collected',
            amount: cash_amount,
            payment_method: 'cash',
            collection_date: now,
            status: 'pending',
            notes: 'Cash collected at delivery'
          });
          // Update rider's cash tracking
          await updateRiderCash(rider.id, {
            cash_in_hand: (rider.cash_in_hand || 0) + cash_amount,
            total_cash_collected: (rider.total_cash_collected || 0) + cash_amount,
            total_deliveries: (rider.total_deliveries || 0) + 1,
            current_status: 'available',
            last_collection_date: now
          });
        }
      } else if (dispatch.rider_id) {
        // Non-cash delivery, just update rider stats
        const riders = await base44.entities.DeliveryRider.filter({ id: dispatch.rider_id, vendor_id: user.id });
        if (riders.length > 0) {
          const rider = riders[0];
          await updateRiderCash(rider.id, {
            total_deliveries: (rider.total_deliveries || 0) + 1,
            current_status: 'available'
          });
        }
      }

      return Response.json({ success: true, dispatch: updatedDispatch });
    }

    // ============================================================
    // DEPOSIT CASH (rider deposits cash back to restaurant)
    // Resets cash_in_hand to 0
    // ============================================================
    if (action === 'deposit_cash') {
      const { rider_id, amount, notes } = body;
      if (!rider_id || !amount || amount <= 0) return Response.json({ error: 'rider_id and positive amount required' }, { status: 400 });

      const riders = await base44.entities.DeliveryRider.filter({ id: rider_id, vendor_id: user.id });
      if (riders.length === 0) return Response.json({ error: 'Rider not found' }, { status: 404 });
      const rider = riders[0];

      const now = new Date().toISOString();
      const depositAmount = Math.min(amount, rider.cash_in_hand || 0);

      // Create deposit record
      await base44.entities.RiderCashCollection.create({
        vendor_id: user.id,
        rider_id: rider.id,
        rider_name: rider.name,
        collection_type: 'deposited',
        amount: depositAmount,
        payment_method: 'cash',
        deposited_date: now,
        status: 'deposited',
        verified_by: user.id,
        notes: notes || 'Cash deposited to restaurant'
      });

      // Mirror the deposit into the CashMovement ledger as a rider_settlement —
      // the derived rider float (orders − settlements − write-offs) is the single
      // source of truth, so every deposit path must post here.
      await base44.entities.CashMovement.create({
        vendor_id: user.id,
        type: 'rider_settlement',
        direction: 'in',
        amount: depositAmount,
        rider_id: rider.id,
        rider_name: rider.name,
        note: notes || 'Rider deposit (rider flow)',
        actor_id: user.id,
        actor_name: user.full_name || user.email,
      });

      // Reset cash_in_hand to 0, increment total_cash_deposited
      await updateRiderCash(rider.id, {
        cash_in_hand: 0,
        total_cash_deposited: (rider.total_cash_deposited || 0) + depositAmount,
        last_deposit_date: now
      });

      return Response.json({ success: true, deposited_amount: depositAmount, rider_id: rider.id });
    }

    // ============================================================
    // GET RIDER CASH SUMMARY (all-time, daily, weekly)
    // ============================================================
    if (action === 'get_cash_summary') {
      const { rider_id } = body;
      if (!rider_id) return Response.json({ error: 'rider_id required' }, { status: 400 });

      const collections = await base44.asServiceRole.entities.RiderCashCollection.filter({ rider_id, vendor_id: user.id }, '-created_date', 1000);
      // Derived ledger: outstanding = COD orders − settlements − write-offs.
      // The legacy cash_in_hand counter is no longer the source of truth.
      const floatOrders = await base44.entities.Order.filter({ vendor_id: user.id }, '-created_date', 2000);
      const floatMovements = await base44.asServiceRole.entities.CashMovement.filter({ vendor_id: user.id }, '-created_date', 5000);
      const float = riderFloat(rider_id, floatOrders, floatMovements);
      let rider = {};
      try {
        const riderResult = await base44.entities.DeliveryRider.filter({ id: rider_id, vendor_id: user.id });
        rider = riderResult[0] || {};
      } catch { rider = {}; }

      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekStart = new Date(todayStart);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());

      const cashCollected = collections.filter(c => c.collection_type === 'cash_collected');
      const deposits = collections.filter(c => c.collection_type === 'deposited');

      const todayCollected = cashCollected
        .filter(c => new Date(c.collection_date || c.created_date) >= todayStart)
        .reduce((sum, c) => sum + (c.amount || 0), 0);
      const weekCollected = cashCollected
        .filter(c => new Date(c.collection_date || c.created_date) >= weekStart)
        .reduce((sum, c) => sum + (c.amount || 0), 0);

      const todayDeposited = deposits
        .filter(c => new Date(c.deposited_date || c.created_date) >= todayStart)
        .reduce((sum, c) => sum + (c.amount || 0), 0);
      const weekDeposited = deposits
        .filter(c => new Date(c.deposited_date || c.created_date) >= weekStart)
        .reduce((sum, c) => sum + (c.amount || 0), 0);

      return Response.json({
        rider: {
          name: rider.name,
          cash_in_hand: float.outstanding, // derived — orders − settlements − write-offs
          total_cash_collected: rider.total_cash_collected || 0,
          total_cash_deposited: rider.total_cash_deposited || 0,
          total_deliveries: rider.total_deliveries || 0
        },
        all_time: {
          collected: (rider.total_cash_collected || 0),
          deposited: (rider.total_cash_deposited || 0),
          transactions: collections.length
        },
        daily: {
          collected: todayCollected,
          deposited: todayDeposited,
          transactions: cashCollected.filter(c => new Date(c.collection_date || c.created_date) >= todayStart).length +
            deposits.filter(c => new Date(c.deposited_date || c.created_date) >= todayStart).length
        },
        weekly: {
          collected: weekCollected,
          deposited: weekDeposited,
          transactions: cashCollected.filter(c => new Date(c.collection_date || c.created_date) >= weekStart).length +
            deposits.filter(c => new Date(c.deposited_date || c.created_date) >= weekStart).length
        },
        recent_transactions: collections.slice(0, 20)
      });
    }

    // ============================================================
    // CANCEL DISPATCH
    // ============================================================
    if (action === 'cancel_dispatch') {
      const { dispatch_id, reason } = body;
      if (!dispatch_id) return Response.json({ error: 'dispatch_id required' }, { status: 400 });

      const dispatches = await base44.entities.DeliveryDispatch.filter({ id: dispatch_id, vendor_id: user.id });
      if (dispatches.length === 0) return Response.json({ error: 'Dispatch not found' }, { status: 404 });
      const dispatch = dispatches[0];

      if (dispatch.status === 'delivered') return Response.json({ error: 'Cannot cancel a delivered dispatch' }, { status: 400 });

      const updated = await base44.entities.DeliveryDispatch.update(dispatch_id, {
        status: 'cancelled',
        notes: reason || 'Cancelled by vendor'
      });

      // Reset rider status to available
      if (dispatch.rider_id) {
        await updateRiderCash(dispatch.rider_id, { current_status: 'available' });
      }

      // Reset order status
      if (dispatch.order_id) {
        // The dispatch went back to the vendor: the order returns to confirmed.
        await setOrderStatus({
          base44,
          orderId: dispatch.order_id,
          toStatus: 'confirmed',
          actor: { id: user.id, name: user.full_name || user.vendor_store_name || 'Staff', type: 'vendor' },
          reason: 'dispatch cancelled',
          force: true,
        });
      }

      return Response.json({ success: true, dispatch: updated });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});