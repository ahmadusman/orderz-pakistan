// THE VENDOR'S UDHAAR DESK — receivables, statements and money received.
//
// The vendor dashboard has a real session, but the credit maths still runs
// HERE rather than in the browser: every figure comes from the one shared
// module (shared/customerCredit.ts) the POS uses, so the till, the statement
// and the aging report can never disagree about what a customer owes.
//
// TENANCY: the vendor id is taken from the SESSION, never from the body —
// except for an admin impersonating a store from the admin panel. Every read
// and write below is filtered by it, and CustomerCreditLedger's RLS enforces
// the same boundary in the database.
//
// Actions:
//   summary        → total receivables + aging buckets + every customer balance
//   statement      → one customer's full ledger, running balance and aging
//   receive_payment→ record money received (a 'payment' row, FIFO allocation)
//   create_customer→ add a customer to the credit book (or flag an existing one)
//   set_terms      → turn udhaar on/off for a customer and set their ceiling
//   adjustment     → a signed correction (write-off, rounding, mistake)
//   delete_customer→ remove a customer from the book, ONLY once fully paid

// SDK 0.8.54: the paged read (filter/list with {limit, sort}) that every credit
// listing uses returns HTTP 400 on 0.8.38, which is what made a created
// customer never show up in the book. Do not downgrade this import.
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  CREDIT_METHODS,
  balanceFromRows,
  customerStatement,
  findCreditCustomer,
  fromCents,
  loadLedger,
  mergeDuplicateCustomers,
  readAllCustomers,
  receivables,
  recordAdjustment,
  recordPayment,
  toCents,
} from '../../shared/customerCredit.ts';
import { normalizePhone } from '../../shared/customerIdentity.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const me = await base44.auth.me();
    if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action } = body;

    // Admin impersonation is the only case where the body may name a vendor.
    const requested = String(body.vendor_id || '').trim();
    const vendorId = me.role === 'admin' && requested ? requested : me.id;
    const actor = {
      id: me.id,
      name: me.full_name || me.email || 'Vendor',
      role: me.role === 'admin' && requested ? 'admin' : 'vendor',
    };

    const loadCustomer = async (customerId: string) => {
      const customer = await findCreditCustomer(base44, vendorId, { customer_id: customerId });
      if (!customer) return null;
      return customer;
    };

    // ── Receivables + aging for the whole store ──
    if (action === 'summary') {
      // ONE CUSTOMER PER PERSON. A phone typed differently over time must not
      // split a person into two books, so duplicates are folded into the oldest
      // record before the list is read (ledger + orders repointed, merge
      // logged). Idempotent, and a no-op once the book is clean.
      await mergeDuplicateCustomers(base44, vendorId, { actor });
      const data = await receivables(base44, vendorId);
      const query = String(body.query || '').trim().toLowerCase();
      const customers = query
        ? data.customers.filter(
            (c: any) =>
              String(c.customer_name || '').toLowerCase().includes(query) ||
              String(c.customer_phone || '').replace(/\s/g, '').includes(query.replace(/\s/g, ''))
          )
        : data.customers;
      return Response.json({
        success: true,
        aging: data.aging,
        total_cents: data.total_cents,
        customers_owing: data.customers_owing,
        customers,
      });
    }

    // ── One customer's statement ──
    if (action === 'statement') {
      const customer = await loadCustomer(body.customer_id);
      if (!customer) return Response.json({ error: 'Customer not found' }, { status: 404 });
      const statement = await customerStatement(base44, vendorId, customer);
      return Response.json({ success: true, ...statement });
    }

    // ── Money received against the balance ──
    if (action === 'receive_payment') {
      const customer = await loadCustomer(body.customer_id);
      if (!customer) return Response.json({ error: 'Customer not found' }, { status: 404 });

      const method = String(body.method || 'cash').toLowerCase();
      if (!CREDIT_METHODS.includes(method)) {
        return Response.json({ error: 'Choose how the payment was received.' }, { status: 400 });
      }
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return Response.json({ error: 'Enter the amount received.' }, { status: 400 });
      }

      const written = await recordPayment(base44, {
        vendor_id: vendorId,
        customer,
        amount,
        method,
        note: String(body.note || '').trim(),
        actor,
      });
      return Response.json({
        success: true,
        balance_cents: written.balance_cents,
        row: written.row,
      });
    }

    // ── Add a customer to the credit book ──
    if (action === 'create_customer') {
      const name = String(body.customer_name || '').trim();
      const phone = String(body.customer_phone || '').trim();
      if (!name) return Response.json({ error: 'Enter the customer’s name.' }, { status: 400 });
      if (!phone) return Response.json({ error: 'Enter the customer’s phone number.' }, { status: 400 });

      const limitCents = Math.max(0, Math.trunc(toCents(body.credit_limit || 0)));
      const existing = await findCreditCustomer(base44, vendorId, { phone });
      if (existing) {
        const updated = await base44.asServiceRole.entities.Customer.update(existing.id, {
          is_credit_customer: true,
          customer_name: existing.customer_name || name,
          // Terms are normalised to integers, never null — a null ceiling is 0.
          credit_limit: limitCents > 0 ? limitCents : Math.trunc(Number(existing.credit_limit) || 0),
          ...(existing.current_balance == null ? { current_balance: 0 } : {}),
        });
        return Response.json({ success: true, existing: true, customer: updated });
      }

      const created = await base44.asServiceRole.entities.Customer.create({
        vendor_id: vendorId,
        customer_name: name,
        // The comparable form, so this person is matched — not duplicated — the
        // next time the phone is typed differently.
        customer_phone: normalizePhone(phone) || phone,
        is_credit_customer: true,
        credit_limit: limitCents,
        current_balance: 0,
      });
      return Response.json({ success: true, existing: false, customer: created });
    }

    // ── Credit terms for one customer ──
    if (action === 'set_terms') {
      const customer = await loadCustomer(body.customer_id);
      if (!customer) return Response.json({ error: 'Customer not found' }, { status: 404 });
      const limitCents = Math.max(0, Math.trunc(toCents(body.credit_limit || 0)));
      const updated = await base44.asServiceRole.entities.Customer.update(customer.id, {
        is_credit_customer: body.is_credit_customer !== false,
        credit_limit: limitCents,
      });
      return Response.json({ success: true, customer: updated });
    }

    // ── A signed correction ──
    if (action === 'adjustment') {
      const customer = await loadCustomer(body.customer_id);
      if (!customer) return Response.json({ error: 'Customer not found' }, { status: 404 });
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount === 0) {
        return Response.json({ error: 'Enter an amount to adjust.' }, { status: 400 });
      }
      const note = String(body.note || '').trim();
      if (!note) return Response.json({ error: 'Say why this adjustment is being made.' }, { status: 400 });

      const written = await recordAdjustment(base44, {
        vendor_id: vendorId,
        customer,
        amount,
        note,
        actor,
      });
      return Response.json({
        success: true,
        balance_cents: written.balance_cents,
        balance: fromCents(written.balance_cents),
        row: written.row,
      });
    }

    // ── Remove a customer from the credit book ──
    // Only a customer who has paid back 100% (a zero ledger balance) may be
    // removed. The balance is recomputed from the rows here, never taken from
    // the cached Customer figure or from the browser, so a customer who still
    // owes anything can never be deleted — by this screen or any other caller.
    if (action === 'delete_customer') {
      const customer = await loadCustomer(body.customer_id);
      if (!customer) return Response.json({ error: 'Customer not found' }, { status: 404 });

      const rows = await loadLedger(base44, vendorId, customer.id);
      const balanceCents = balanceFromRows(rows);
      if (balanceCents !== 0) {
        return Response.json(
          {
            error:
              balanceCents > 0
                ? 'This customer still owes money — the balance must be cleared before deleting.'
                : 'This customer is in credit — settle it before deleting.',
            balance_cents: balanceCents,
          },
          { status: 400 }
        );
      }

      // Fully settled: the rows carry no outstanding money, so the statement
      // goes with the customer rather than being left orphaned.
      await base44.asServiceRole.entities.CustomerCreditLedger.deleteMany({
        vendor_id: vendorId,
        customer_id: customer.id,
      });
      await base44.asServiceRole.entities.Customer.delete(customer.id);
      return Response.json({ success: true, deleted_rows: rows.length });
    }

    // ── Fold duplicate records for the same phone into one customer ──
    // The same cleanup the summary runs on load; exposed so it can be applied
    // deliberately (and re-run safely) from the book.
    if (action === 'merge_duplicates') {
      const result = await mergeDuplicateCustomers(base44, vendorId, { actor });
      return Response.json({ success: true, ...result });
    }

    // ── The credit book (customers + balances, no report maths) ──
    if (action === 'customers') {
      const data = await receivables(base44, vendorId);
      return Response.json({ success: true, customers: data.customers });
    }

    return Response.json({ error: 'Unknown credit action' }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Credit request failed' }, { status: 500 });
  }
});