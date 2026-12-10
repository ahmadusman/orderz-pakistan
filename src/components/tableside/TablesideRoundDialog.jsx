import React, { useState, useRef } from 'react';
import { X, Send, Loader2, Minus, Plus, Trash2 } from 'lucide-react';
import { toast } from '@/lib/dialogs';

// Cart → round review for the table-QR guest. Nothing here charges money:
// the round goes straight to the kitchen and lands on the table's check;
// payment happens at the counter with a server. Totals shown are
// display-only — the server prices the round authoritatively.
export default function TablesideRoundDialog({
  open,
  onOpenChange,
  cart,
  updateQuantity,
  removeFromCart,
  tableId,
  tableside,
  currency,
  isStoreOpen,
  onSent,
}) {
  const [sending, setSending] = useState(false);
  const roundKeyRef = useRef(null);

  if (!open) return null;

  const taxPct = tableside?.session?.tax?.percentage || 0;
  const subtotal = cart.reduce((s, c) => s + (c.total || 0), 0);
  const tax = Math.round(subtotal * (taxPct / 100) * 100) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;
  const muted = 'rgba(0,0,0,0.55)';
  const hairline = 'rgba(0,0,0,0.08)';
  const sessionReady = tableside?.status === 'ready';

  const buildItems = () =>
    cart.map((c) => ({
      menu_item_id: c.item_id,
      quantity: c.quantity,
      variation: c.variation?.name || '',
      addons: (c.addons || []).map((a) => a.name),
      customizations: (c.customizations || []).map((cu) => ({
        group: cu.group,
        option: cu.name,
        price_adjustment: cu.price_adjustment || 0,
      })),
    }));

  const sendRound = async () => {
    if (cart.length === 0) return;
    if (!sessionReady) {
      toast.error(tableside?.error || 'Please scan the table QR code again to order.');
      return;
    }
    setSending(true);
    // One idempotency key per cart: a retried send (timeout) returns the
    // round that already went in instead of double-firing to the kitchen.
    if (!roundKeyRef.current)
      roundKeyRef.current = `qr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const items = buildItems();
    try {
      // Freshest check + freshly-signed token right before the write.
      const fresh = await tableside.refresh({ silent: true });
      if (!fresh)
        throw new Error(
          tableside?.error || 'Your session has expired. Please scan the table QR code again.'
        );

      // A paid check is staff-managed from here on: hold the round, tell the
      // guest plainly, and never silently start a second check on the table.
      if (fresh.check && fresh.check.payment_status !== 'pending') {
        throw new Error('This table’s check has been paid — please ask your server to start a new one.');
      }

      let data;
      if (fresh.check) {
        data = await tableside.invokeWithSession('append_check_items', {
          order_id: fresh.check.id,
          items,
        });
      } else {
        try {
          data = await tableside.invokeWithSession('create_table_check', {
            table_id: tableId,
            items,
            client_order_id: roundKeyRef.current,
          });
        } catch (e) {
          // A server opened this table's check between our refresh and the
          // create — bind to it and append instead of failing the guest.
          if (/already has an open check/i.test(e?.message || '')) {
            const re = await tableside.refresh({ silent: true });
            if (!re?.check) throw e;
            data = await tableside.invokeWithSession('append_check_items', {
              order_id: re.check.id,
              items,
            });
          } else {
            throw e;
          }
        }
      }
      if (data?.session_token) tableside.adoptToken(data.session_token);
      if (data?.order) tableside.setCheck(data.order);
      roundKeyRef.current = null;
      toast.success(
        data?.order?.awaiting_confirmation
          ? 'Waiting for your server to confirm your order — it’s on your check.'
          : 'Sent to the kitchen — it’s on your check.'
      );
      onOpenChange(false);
      onSent?.();
    } catch (e) {
      toast.error(e?.message || 'The order could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  // z-[60]: the customer menu's fixed bottom nav is z-50 and renders later in
  // the DOM — at equal z it paints over this bottom sheet, hiding the round
  // total and the Send button. The sheet must sit above it.
  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-[60] p-0 sm:p-4">
      <div
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl max-h-[85vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--of-color-card, #fff)' }}
      >
        <div className="sticky top-0 flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: hairline, backgroundColor: 'var(--of-color-card, #fff)' }}>
          <div>
            <h2 className="font-bold" style={{ color: 'var(--of-color-text, #111)' }}>Your round</h2>
            <p className="text-xs" style={{ color: muted }}>
              Sent straight to the kitchen and added to your table's check
            </p>
          </div>
          <button onClick={() => onOpenChange(false)} className="p-1" style={{ color: muted }}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {!sessionReady && (
          <div className="mx-5 mt-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {tableside?.error || 'Please scan the table QR code again to order.'}
          </div>
        )}
        {!isStoreOpen && (
          <div className="mx-5 mt-4 rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-800">
            The kitchen is currently closed — you can browse the menu but not order right now.
          </div>
        )}

        <div className="px-5 py-4 space-y-2">
          {cart.length === 0 ? (
            <p className="text-sm py-6 text-center" style={{ color: muted }}>
              Nothing in your round yet — add items from the menu.
            </p>
          ) : (
            cart.map((item) => (
              <div key={item.id} className="flex items-center gap-2 py-1.5" style={{ borderBottom: `1px solid ${hairline}` }}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: 'var(--of-color-text, #111)' }}>
                    {item.name}
                    {item.variation ? ` (${item.variation.name})` : ''}
                  </p>
                  <p className="text-[11px]" style={{ color: muted }}>
                    {currency} {(item.total / item.quantity).toFixed(2)} each
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => updateQuantity(item.id, -1)}
                    className="w-7 h-7 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: 'rgba(0,0,0,0.06)', color: 'var(--of-color-text, #111)' }}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-sm font-semibold w-5 text-center" style={{ color: 'var(--of-color-text, #111)' }}>
                    {item.quantity}
                  </span>
                  <button
                    onClick={() => updateQuantity(item.id, 1)}
                    className="w-7 h-7 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: 'rgba(0,0,0,0.06)', color: 'var(--of-color-text, #111)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => removeFromCart(item.id)} className="p-1 ml-1" style={{ color: 'rgba(220,38,38,0.7)' }}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="px-5 pb-5 space-y-1.5">
            <div className="flex justify-between text-sm" style={{ color: muted }}>
              <span>Subtotal</span>
              <span>{currency} {subtotal.toFixed(2)}</span>
            </div>
            {taxPct > 0 && (
              <div className="flex justify-between text-sm" style={{ color: muted }}>
                <span>{tableside?.session?.tax?.name || 'Tax'} ({taxPct}%)</span>
                <span>{currency} {tax.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold pt-1" style={{ color: 'var(--of-color-text, #111)' }}>
              <span>Round total</span>
              <span>{currency} {total.toFixed(2)}</span>
            </div>
            <p className="text-[11px] pt-1" style={{ color: muted }}>
              Added to your table's check — pay at the counter when you're done.
            </p>
            <button
              onClick={sendRound}
              disabled={sending || !sessionReady || !isStoreOpen}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-white font-bold text-sm disabled:opacity-40"
              style={{ backgroundColor: 'var(--of-color-primary, #3B82F6)' }}
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Send to Kitchen
            </button>
          </div>
        )}
      </div>
    </div>
  );
}