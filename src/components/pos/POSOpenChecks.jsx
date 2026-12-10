import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { X, RefreshCw, QrCode, Loader2, Printer, CreditCard } from 'lucide-react';
import { toast } from '@/lib/dialogs';
import PaymentDialog from './PaymentDialog';

// Group a check's live lines into rounds (fired_at). Voided lines stay
// visible, struck through — the cashier must see what was pulled.
function roundsOf(check) {
  const voided = Object.fromEntries((check.voided_lines || []).map((v) => [v.line_id, v]));
  const rounds = [];
  for (const line of check.items || []) {
    const key = line.fired_at || '—';
    let round = rounds[rounds.length - 1];
    if (!round || round.key !== key) {
      round = { key, lines: [], qr: false };
      rounds.push(round);
    }
    if (line.created_by === 'qr_tableside') round.qr = true;
    round.lines.push({ ...line, voidInfo: line.line_id ? voided[line.line_id] : null });
  }
  return rounds;
}

function CheckCard({ check, currency, onTakePayment, onPrintBill, onConfirm, busy, printing, confirming }) {
  const rounds = roundsOf(check);
  const hasQr = rounds.some((r) => r.qr);
  const openedAt = new Date(check.created_date).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
      {/* Persistent bill-requested banner — visible until the check is
          settled, so a waiting table can never fall off the cashier's radar. */}
      {check.needs_bill && (
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
          <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wide">
            Bill requested — table waiting to pay
          </p>
        </div>
      )}

      {/* Guest QR first order held for staff confirmation — the kitchen sees
          nothing until this is confirmed at the table. */}
      {check.awaiting_confirmation && (
        <div className="px-4 py-2 bg-orange-50 border-b border-orange-200 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse shrink-0" />
          <p className="text-[11px] font-bold text-orange-800 uppercase tracking-wide flex-1">
            Guest QR order — waiting for confirmation
          </p>
          <button
            onClick={() => onConfirm(check)}
            disabled={confirming || busy}
            className="px-2.5 py-1 rounded-md bg-orange-600 text-white text-[11px] font-bold hover:bg-orange-700 disabled:opacity-40 shrink-0"
          >
            {confirming ? 'Confirming…' : 'Confirm & send'}
          </button>
        </div>
      )}

      <div className="px-4 py-3 flex items-center gap-2 border-b border-gray-100">
        <div className="min-w-0">
          <p className="font-bold text-sm text-gray-900">
            {check.order_number} · Table {check.table_number}
          </p>
          <p className="text-[11px] text-gray-500">
            Opened {openedAt}
            {check.staff_name ? ` · ${check.staff_name}` : ' · no server assigned'}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          {hasQr && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded-full px-2 py-0.5">
              <QrCode className="w-3 h-3" /> QR
            </span>
          )}
          <span className="text-base font-bold text-blue-600">
            {currency} {(check.total_amount || 0).toFixed(2)}
          </span>
        </div>
      </div>

      <div className="px-4 py-2 space-y-2">
        {rounds.map((round, i) => (
          <div key={round.key}>
            <p className="text-[10px] font-semibold uppercase text-gray-400 flex items-center gap-1.5">
              Round {i + 1}
              {round.qr && (
                <span className="text-[9px] normal-case text-teal-600 font-bold">guest QR</span>
              )}
            </p>
            {round.lines.map((l) => (
              <div key={l.line_id} className="flex justify-between text-xs py-0.5">
                <span className={l.voidInfo ? 'text-red-500 line-through' : 'text-gray-800'}>
                  {l.quantity}× {l.name}
                  {l.variation ? ` (${l.variation})` : ''}
                  {l.voidInfo ? ` — voided${l.voidInfo.reason ? `: ${l.voidInfo.reason}` : ''}` : ''}
                </span>
                {!l.voidInfo && (
                  <span className="text-gray-600">{currency} {(l.subtotal || 0).toFixed(2)}</span>
                )}
              </div>
            ))}
          </div>
        ))}
        <div className="flex justify-between text-xs text-gray-500 pt-1 border-t border-gray-100">
          <span>Subtotal {currency} {(check.subtotal || 0).toFixed(2)}</span>
          <span>Tax {currency} {(check.tax_amount || 0).toFixed(2)}</span>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-gray-100 flex items-center gap-2">
        <button
          onClick={() => onTakePayment(check)}
          disabled={busy}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-40"
        >
          <CreditCard className="w-4 h-4" /> Take Payment
        </button>
        <button
          onClick={() => onPrintBill(check)}
          disabled={printing || busy}
          title="Print the guest's bill (not a paid receipt)"
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 text-gray-700 text-xs font-bold hover:bg-gray-50 disabled:opacity-40"
        >
          {printing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Printer className="w-4 h-4" />
          )}
          Print Bill
        </button>
      </div>
    </div>
  );
}

// POS "Table Checks" view: every open dine-in check — opened by a waiter
// tablet OR a guest's table QR — in one list, settled in place through the
// same payment dialog as a till ring-up (cash, card, split, gift card).
// Settling pays the existing Order (never a second ring-up), clears the
// table's bill flag and check pointer, and invalidates the guest session.
// A "Print Bill" action produces a pre-payment bill on the receipt printers.
export default function POSOpenChecks({
  terminalToken,
  currency,
  vendorId,
  offlineMode,
  isStandalone,
  focusTableId,
  onClose,
}) {
  const [checks, setChecks] = useState(null);
  const [busy, setBusy] = useState(false);
  const [payingCheck, setPayingCheck] = useState(null);
  const [printingId, setPrintingId] = useState(null);
  const [confirmingId, setConfirmingId] = useState(null);
  const [filterTableId, setFilterTableId] = useState(focusTableId || null);

  const load = useCallback(async () => {
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'get_open_checks',
        terminal_token: terminalToken,
      });
      if (res.data?.success) setChecks(res.data.checks || []);
    } catch {
      // Keep the last list on a transient failure; the interval retries.
    }
  }, [terminalToken]);

  useEffect(() => {
    load();
    const iv = setInterval(load, 15000);
    return () => clearInterval(iv);
  }, [load]);

  // Follow the focused table each time the modal is (re)opened for one.
  useEffect(() => {
    setFilterTableId(focusTableId || null);
  }, [focusTableId]);

  const visible = useMemo(
    () => (checks || []).filter((c) => !filterTableId || c.table_id === filterTableId),
    [checks, filterTableId]
  );
  const focusTableNumber = useMemo(
    () => (checks || []).find((c) => c.table_id === filterTableId)?.table_number,
    [checks, filterTableId]
  );

  const settle = async (check, method, splitData) => {
    if (offlineMode) {
      toast.error(
        'Table checks cannot be settled while the till is offline — reconnect first.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'settle_check',
        terminal_token: terminalToken,
        order_id: check.id,
        payment_method: method,
        split_payment: method === 'split' ? splitData : null,
        gift_card_code: method === 'gift_card' ? splitData?.code : null,
        // Optional phone captured at settlement — the server uses it to credit
        // this party's loyalty points when the check is paid.
        customer_phone: splitData?.phone || null,
      });
      if (res.data?.success) {
        const remaining = res.data.gift_card?.remaining_balance;
        toast.success(
          remaining != null
            ? `Check ${check.order_number} settled by gift card — ${currency} ${remaining.toFixed(2)} left on the card`
            : `Check ${check.order_number} settled (${method})`
        );
        setPayingCheck(null);
        await load();
      } else {
        toast.error(res.data?.error || 'Could not settle this check');
      }
    } catch (e) {
      toast.error(e?.message || 'Could not settle this check');
    } finally {
      setBusy(false);
    }
  };

  const printBill = async (check) => {
    if (offlineMode) {
      toast.error('Printing a bill needs a connection to reach the store printer.');
      return;
    }
    setPrintingId(check.id);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'queue_bill',
        terminal_token: terminalToken,
        order_id: check.id,
      });
      const data = res.data || {};
      if (!data.success) {
        toast.error(data.error || 'Could not queue the bill');
        return;
      }
      if (!data.printers || data.printers.length === 0) {
        toast.error('No printers are configured for this store yet.');
      } else if (!data.jobs || data.jobs.length === 0) {
        toast.error('No printer is assigned to receipts — assign one in Printer settings.');
      } else {
        toast.success(`Bill for ${check.order_number} sent to ${data.jobs[0].printer_name}`);
      }
    } catch (e) {
      toast.error(e?.message || 'Could not queue the bill');
    } finally {
      setPrintingId(null);
    }
  };

  // Confirm a held guest QR order: fires its lines to the kitchen. Staff-only
  // server-side (terminal token) — the guest surface has no path to this.
  const confirmCheck = async (check) => {
    if (offlineMode) {
      toast.error('Confirming a guest order needs a connection.');
      return;
    }
    setConfirmingId(check.id);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'confirm_check',
        terminal_token: terminalToken,
        order_id: check.id,
      });
      if (res.data?.success) {
        toast.success(`Guest order for Table ${check.table_number} confirmed — sent to the kitchen`);
        await load();
      } else {
        toast.error(res.data?.error || 'Could not confirm this order');
      }
    } catch (e) {
      toast.error(e?.message || 'Could not confirm this order');
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between shrink-0">
          <div>
            <h2 className="font-bold text-gray-900 text-sm">Open Table Checks</h2>
            <p className="text-[11px] text-gray-500">
              Waiter and guest-QR checks — settled here, refreshes every 15s
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={load}
              className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"
              title="Refresh now"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button onClick={onClose} className="p-2 rounded-lg text-gray-500 hover:bg-gray-100">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {filterTableId && (
          <div className="px-4 pt-3 flex items-center justify-between gap-2 shrink-0">
            <p className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-full px-3 py-1 truncate">
              Table {focusTableNumber ?? ''} — open check
            </p>
            <button
              onClick={() => setFilterTableId(null)}
              className="text-xs font-semibold text-gray-500 hover:text-gray-800 underline shrink-0"
            >
              Show all checks
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {checks === null ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />
            </div>
          ) : visible.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-sm text-gray-500">
                {filterTableId
                  ? `No open check for Table ${focusTableNumber ?? ''}`
                  : 'No open checks right now'}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Checks opened on the waiter tablet or by guests scanning a table QR appear here.
              </p>
            </div>
          ) : (
            visible.map((check) => (
              <CheckCard
                key={check.id}
                check={check}
                currency={currency}
                onTakePayment={setPayingCheck}
                onPrintBill={printBill}
                onConfirm={confirmCheck}
                busy={busy}
                printing={printingId === check.id}
                confirming={confirmingId === check.id}
              />
            ))
          )}
        </div>
      </div>

      {payingCheck && (
        <PaymentDialog
          total={payingCheck.total_amount || 0}
          currency={currency}
          loading={busy}
          onPay={(method, splitData) => settle(payingCheck, method, splitData)}
          onClose={() => setPayingCheck(null)}
          vendorId={vendorId}
          isStandalone={isStandalone}
          offlineMode={offlineMode}
          capturePhone
        />
      )}
    </div>
  );
}