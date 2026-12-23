// UDHAAR AT THE TILL (terminal-token auth).
//
// The till has no vendor session, so Customer records (vendor-private) are not
// readable from the browser — every credit read and write runs here, on the
// service role, after the terminal token is proved and scoped to that
// terminal's vendor. The money maths lives once, in
// shared/customerCredit.ts, and is shared with the vendor dashboard's
// manageVendorCredit function: the till and the dashboard can never disagree
// about what a customer owes.
//
// Actions:
//   credit_lookup    → search this store's customers (name or phone), with the
//                      balance and credit ceiling the tender screen needs.
//   credit_create    → create (or return) a credit customer in one tap, so a
//                      cashier never leaves the payment screen to add one.
//   credit_statement → one customer's full ledger + running balance.
//   credit_payment   → record money received against the balance.

import {
  CREDIT_METHODS,
  balanceFromRows,
  creditLimitState,
  customerStatement,
  findCreditCustomer,
  loadLedger,
  readAllCustomers,
  recordPayment,
  toCents,
  fromCents,
} from '../../shared/customerCredit.ts';
import { requireManagerPin } from '../../shared/managerPin.ts';
import { commitUdhaarCharge, peekAuthorization } from '../../shared/udhaarAuth.ts';
import { derivePaymentStatus } from '../../shared/cashCompute.ts';
import { normalizePhone } from '../../shared/customerIdentity.ts';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export const CREDIT_ACTIONS = new Set([
  'credit_lookup',
  'credit_create',
  'credit_statement',
  'credit_payment',
]);

function customerView(customer: any, balanceCents: number) {
  const limit = Math.trunc(Number(customer.credit_limit) || 0);
  return {
    id: customer.id,
    customer_name: customer.customer_name || '',
    customer_phone: customer.customer_phone || '',
    is_credit_customer: customer.is_credit_customer === true,
    credit_limit: limit,
    balance_cents: balanceCents,
    // Whether the customer has a PIN (never the PIN or its hash), and whether
    // their PIN is currently locked after too many wrong tries.
    udhaar_pin_set: customer.udhaar_pin_set === true,
    udhaar_pin_locked_until: customer.udhaar_pin_locked_until || '',
    udhaar_pin_locked:
      !!customer.udhaar_pin_locked_until &&
      new Date(customer.udhaar_pin_locked_until).getTime() > Date.now(),
    credit: creditLimitState(balanceCents, limit, 0),
  };
}

export async function handleCreditAction({ base44, action, body, findTerminal, assertPOSEntitled }: any) {
  const terminal = await findTerminal(body?.terminal_token);
  if (!terminal || !terminal.is_activated || !terminal.is_active) {
    return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });
  }

  const entitled = await assertPOSEntitled(terminal);
  if (!entitled.ok) return entitled.response;
  const vendorId = terminal.vendor_id;
  const actor = {
    id: terminal.id,
    name: terminal.terminal_name || 'POS Terminal',
    role: 'pos',
  };

  // ── Search the store's customers ──
  if (action === 'credit_lookup') {
    const query = String(body.query || '').trim().toLowerCase();
    const customers = await readAllCustomers(base44, vendorId);
    const ledgerRows = await Promise.all(
      customers.map((c: any) => loadLedger(base44, vendorId, c.id))
    );
    const withBalance = customers.map((c: any, i: number) =>
      customerView(c, balanceFromRows(ledgerRows[i]))
    );
    const matched = query
      ? withBalance.filter(
          (c: any) =>
            String(c.customer_name || '').toLowerCase().includes(query) ||
            String(c.customer_phone || '').replace(/\s/g, '').includes(query.replace(/\s/g, ''))
        )
      : withBalance;
    // Credit customers who owe money surface first — that is who a cashier is
    // usually settling with.
    matched.sort(
      (a: any, b: any) =>
        Number(b.is_credit_customer) - Number(a.is_credit_customer) ||
        b.balance_cents - a.balance_cents
    );
    return Response.json({ success: true, customers: matched.slice(0, 40) });
  }

  // ── Create (or reuse) a credit customer in one tap ──
  if (action === 'credit_create') {
    const name = String(body.customer_name || '').trim();
    const phone = String(body.customer_phone || '').trim();
    if (!name) return Response.json({ error: 'Enter the customer’s name.' }, { status: 400 });
    if (!phone) return Response.json({ error: 'Enter the customer’s phone number.' }, { status: 400 });

    const existing = await findCreditCustomer(base44, vendorId, { phone });
    if (existing) {
      if (existing.is_credit_customer !== true) {
        await base44.asServiceRole.entities.Customer.update(existing.id, {
          is_credit_customer: true,
        });
      }
      const rows = await loadLedger(base44, vendorId, existing.id);
      return Response.json({
        success: true,
        existing: true,
        customer: customerView({ ...existing, is_credit_customer: true }, balanceFromRows(rows)),
      });
    }

    const created = await base44.asServiceRole.entities.Customer.create({
      vendor_id: vendorId,
      customer_name: name,
      // The comparable form, so this person is matched — not duplicated — the
      // next time the phone is typed differently.
      customer_phone: normalizePhone(phone) || phone,
      is_credit_customer: true,
      current_balance: 0,
    });
    return Response.json({
      success: true,
      existing: false,
      customer: customerView(created, 0),
    });
  }

  // ── One customer's statement ──
  if (action === 'credit_statement') {
    const customer = await findCreditCustomer(base44, vendorId, {
      customer_id: body.customer_id,
    });
    if (!customer) return Response.json({ error: 'Customer not found' }, { status: 404 });
    const statement = await customerStatement(base44, vendorId, customer);
    return Response.json({ success: true, ...statement });
  }

  // ── Money received against the balance ──
  if (action === 'credit_payment') {
    const customer = await findCreditCustomer(base44, vendorId, {
      customer_id: body.customer_id,
    });
    if (!customer) return Response.json({ error: 'Customer not found' }, { status: 404 });

    const method = String(body.method || 'cash').toLowerCase();
    if (!CREDIT_METHODS.includes(method)) {
      return Response.json({ error: 'Choose how the payment was received.' }, { status: 400 });
    }
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return Response.json({ error: 'Enter the amount received.' }, { status: 400 });
    }

    try {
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
    } catch (e: any) {
      return Response.json({ error: e?.message || 'The payment could not be recorded.' }, { status: 400 });
    }
  }

  return Response.json({ error: 'Unknown credit action' }, { status: 400 });
}

// ── THE UDHAAR TENDER ON A SALE ────────────────────────────────────────────
//
// Called by create_pos_order BEFORE the order is written, so nothing is
// created when the credit cannot be granted (unknown customer, or over their
// ceiling without a manager PIN). The sale itself stays a normal, fully-priced
// order: totals, tax and FBR reporting are untouched — only the split between
// money collected (amount_paid) and money owed (the ledger charge) changes.
//
// Returns { ok: true, credit: null } for an ordinary sale.
export async function resolveCreditTender({ base44, terminal, order_data, total, appendCheck }: any) {
  const requested = Number(order_data?.credit_amount) || 0;
  if (!(requested > 0)) return { ok: true, credit: null };

  if (appendCheck) {
    return {
      ok: false,
      response: Response.json(
        { error: 'Udhaar can’t be added to a table check — settle the check, then record the credit.' },
        { status: 400 }
      ),
    };
  }

  const vendorId = terminal.vendor_id;
  const customer = await findCreditCustomer(base44, vendorId, {
    customer_id: order_data.credit_customer_id,
    phone: order_data.credit_customer_phone,
    name: order_data.credit_customer_name,
  });
  if (!customer) {
    return {
      ok: false,
      response: Response.json(
        {
          error:
            'Attach the credit customer first — udhaar has to be owed by someone. Search or add the customer on the Udhaar / Credit tender, then charge it.',
          needs_customer: true,
        },
        { status: 400 }
      ),
    };
  }

  // The credit portion can never exceed the sale.
  const creditCents = Math.min(toCents(requested), toCents(total));
  const paidNow = round2(Math.max(0, total - fromCents(creditCents)));

  const rows = await loadLedger(base44, vendorId, customer.id);
  const limit = creditLimitState(balanceFromRows(rows), customer.credit_limit, creditCents);

  let override: any = null;
  if (limit.over_limit) {
    const pin = String(order_data.credit_override_pin || '').trim();
    if (!pin) {
      return {
        ok: false,
        response: Response.json(
          {
            error: `This sale takes ${customer.customer_name || 'this customer'} over their credit limit by ${fromCents(
              limit.over_by_cents
            )}. A manager PIN is required.`,
            over_limit: true,
            limit_cents: limit.limit_cents,
            balance_cents: limit.balance_cents,
            after_cents: limit.after_cents,
          },
          { status: 403 }
        ),
      };
    }
    const gate = await requireManagerPin({
      client: base44.asServiceRole,
      vendorId,
      pin,
      terminalId: terminal.id,
      action: 'credit-limit override',
    });
    if (!gate.ok) return { ok: false, response: Response.json({ error: gate.error }, { status: gate.status }) };
    override = gate.manager;
  }

  // ── CUSTOMER APPROVAL ──
  // Required on EVERY udhaar charge: the customer (or a manager) must have
  // approved this exact customer + amount on the display, and that approval
  // must still be open. Checked here so the order is never even created
  // against an approval that could not be committed.
  const authorizationId = String(order_data?.credit_authorization_id || '').trim();
  const approval = await peekAuthorization({
    base44,
    vendor_id: vendorId,
    authorization_id: authorizationId,
    customer_id: customer.id,
    amount: fromCents(creditCents),
  });
  if (!approval.ok) {
    return {
      ok: false,
      response: Response.json(
        { error: approval.error, needs_authorization: true },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    credit: {
      customer,
      authorization_id: authorizationId,
      credit_cents: creditCents,
      credit_major: fromCents(creditCents),
      paid_major: paidNow,
      payment_status: derivePaymentStatus(paidNow, total),
      payment_method: paidNow > 0 ? 'split' : 'credit',
      over_limit: limit.over_limit,
      override,
      limit,
    },
  };
}

/**
 * Write the 'charge' row once the order exists, and log a manager's
 * credit-limit override to the staff activity trail. A failure here never
 * unwinds the sale (the food is already rung up) — it is reported back so the
 * cashier knows the udhaar entry still needs recording.
 */
export async function commitCreditCharge({ base44, credit, order, terminal }: any) {
  if (!credit) return { ok: true, charged: false };

  // THE ENFORCEMENT POINT (shared/udhaarAuth.ts commitUdhaarCharge): the ledger
  // debit and the balance update are written ONLY against the customer's (or a
  // manager's) approval for this exact customer and amount, and that approval
  // is flipped to 'consumed' in the same operation — so it can never debit
  // twice, and no debit can exist without one.
  const committed = await commitUdhaarCharge({
    base44,
    authorization_id: credit.authorization_id,
    vendor_id: terminal.vendor_id,
    customer_id: credit.customer.id,
    amount: credit.credit_major,
    order_id: order.id,
    order_number: order.order_number,
    cashier_id: terminal.id,
  });
  if (!committed.ok) {
    return { ok: false, charged: false, error: committed.error || 'The udhaar entry could not be recorded.' };
  }

  // The person's book stays in step with their orders — how many they have
  // placed, what they have spent and when they last bought. Best-effort: the
  // ledger row above is the money record, and a failed mirror never unwinds
  // the sale.
  try {
    const now = new Date().toISOString();
    const spent = round2(Number(order?.total_amount) || 0);
    await base44.asServiceRole.entities.Customer.update(credit.customer.id, {
      is_credit_customer: true,
      total_orders: (Number(credit.customer.total_orders) || 0) + 1,
      total_spent: round2((Number(credit.customer.total_spent) || 0) + spent),
      last_order_date: now,
      ...(credit.customer.first_order_date ? {} : { first_order_date: now }),
    });
  } catch {
    // Nothing to unwind: the order and the ledger row already stand.
  }

  if (credit.override) {
    try {
      await base44.asServiceRole.entities.StaffActivityLog.create({
        vendor_id: terminal.vendor_id,
        staff_id: credit.override.id,
        staff_name: credit.override.name,
        action_type: 'payment_processed',
        action_description: `Approved udhaar of ${credit.credit_major} for ${
          credit.customer.customer_name || 'a customer'
        } over their credit limit (order ${order.order_number})`,
        related_entity_type: 'Order',
        related_entity_id: order.id,
        metadata: {
          order_number: order.order_number,
          amount: credit.credit_major,
          terminal_id: terminal.id,
          terminal_name: terminal.terminal_name || '',
        },
      });
    } catch {
      // The trail is best-effort; the ledger row above is the money record.
    }
  }

  return { ok: true, charged: true };
}