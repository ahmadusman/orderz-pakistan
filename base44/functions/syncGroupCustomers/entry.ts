import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { scopeIdForVendor, aggregateGroupCustomers } from '../../shared/restaurantGroup.ts';
import { normalizeWalletPhone } from '../../shared/loyaltyWallet.ts';

// CUSTOMER CRM POOLING — one customer profile per person across a Restaurant
// Group.
//
// The CRM list used to be built in the browser from the vendor's own orders and
// written back to Customer rows keyed by the vendor id. That cannot pool: a
// member store may not read a sibling's orders or customers (row level security
// ties every record to data.vendor_id === the caller), so the aggregation has to
// happen server-side, where the scope can be resolved from the caller's OWN
// profile.
//
// Scope rules (base44/shared/restaurantGroup.ts):
//   - a standalone vendor's scope is its own vendor id → the same aggregation it
//     always had;
//   - a member of a group resolves to the group id, so orders from EVERY member
//     are folded into ONE Customer record per phone, keyed by the scope.
// A legacy row still keyed to one member, for the same person, is RE-KEYED to
// the scope instead of duplicated — grouping never forks existing profiles.
//
// The caller can only ever reach their own scope: the vendor id comes from the
// session and group_id is never accepted from the request body.

function rowsOf(res: any): any[] {
  return Array.isArray(res) ? res : (res?.items || []);
}

const ORDER_WINDOW = 1000;

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.id) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const entities = base44.asServiceRole.entities;

    // The scope comes from the CALLER's own profile — never from the request.
    const scopeId = await scopeIdForVendor(base44, user.id);
    if (!scopeId) return Response.json({ error: 'No store found for this account.' }, { status: 404 });

    const isGrouped = scopeId.startsWith('grp_');
    const memberProfiles = rowsOf(
      isGrouped
        ? await entities.PublicVendorProfile.filter({ group_id: scopeId })
        : await entities.PublicVendorProfile.filter({ vendor_id: scopeId })
    );
    const memberIds = [...new Set(memberProfiles.map((p: any) => String(p.vendor_id || '')).filter(Boolean))];
    if (!memberIds.length) memberIds.push(user.id);

    const orders = rowsOf(
      await entities.Order.filter(
        { vendor_id: memberIds.length === 1 ? memberIds[0] : { $in: memberIds } },
        '-created_date',
        ORDER_WINDOW
      )
    );

    // Existing rows for this scope AND any still keyed to one member, so a
    // profile created before the group existed is re-keyed, not duplicated.
    const existing = rowsOf(
      await entities.Customer.filter({ vendor_id: { $in: [scopeId, ...memberIds] } })
    );

    const { upserts, untouched } = aggregateGroupCustomers({ orders, existing, scope_id: scopeId });

    const customers: any[] = [];
    for (const { id, payload } of upserts) {
      const saved = id
        ? await entities.Customer.update(id, payload)
        : await entities.Customer.create(payload);
      customers.push(saved);
    }
    // Rows with no order in the window (e.g. notes only) stay in the list.
    customers.push(...untouched);

    // LOYALTY-ONLY CUSTOMERS — someone who joined the loyalty program but has
    // not ordered yet has no order to aggregate, so the CRM list used to miss
    // them until their first order. Their wallet is folded in as a zero-order
    // profile, matched by phone, so a new signup shows up the moment they join
    // and is never duplicated once they order.
    const wallets = rowsOf(
      await entities.CustomerLoyalty.filter({ vendor_id: { $in: [scopeId, ...memberIds] } })
    );
    const knownPhones = new Set(customers.map((c: any) => normalizeWalletPhone(c.customer_phone)).filter(Boolean));
    for (const wallet of wallets) {
      const phone = normalizeWalletPhone(wallet.customer_phone);
      if (!phone || knownPhones.has(phone)) continue;
      knownPhones.add(phone);
      const created = await entities.Customer.create({
        vendor_id: scopeId,
        customer_name: wallet.customer_name || 'Unknown',
        customer_phone: wallet.customer_phone,
        customer_email: wallet.customer_email || '',
        total_orders: 0,
        total_spent: 0,
        average_order_value: 0,
      });
      customers.push(created);
    }

    customers.sort((a, b) => String(b.last_order_date || '').localeCompare(String(a.last_order_date || '')));

    return Response.json({
      customers,
      scope: {
        scope_id: scopeId,
        is_grouped: isGrouped,
        member_vendor_ids: memberIds,
      },
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
}