import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { XCircle, RefreshCw, CreditCard, Banknote, Landmark, ChevronDown, ChevronUp, X } from 'lucide-react';
import BankTransferDetails from './BankTransferDetails';

// Persistent, full takeover of the checkout after a failed Square card
// charge — replaces the auto-dismissing failure toast. Actions on the SAME
// order (no new order is ever created here):
//   Try Again        — re-tokenises the card and re-charges; the server-side
//                      idempotency guard makes a double-charge impossible
//   Pay another way  — switches the SAME order to a method the vendor enables
//                      (cash / card-on-delivery / Interac), server-gated
//   Cancel order     — one-click server-side cancel through the
//                      'customer_cancel' gate
// The panel never shows an order number or success styling — an order whose
// payment failed must be unambiguous here.

const COPY = {
  declined: {
    title: 'Your card was declined',
    body: 'Your bank did not approve this payment. No money has left your account.',
  },
  unreachable: {
    title: 'We could not reach the payment service',
    body: 'Your card was not charged. Please try again in a moment.',
  },
  unclear: {
    title: 'We could not confirm your payment',
    body: 'Please do not try to pay again right now. Contact the restaurant about this order.',
  },
};

const METHOD_ICONS = { cash: Banknote, card_on_delivery: CreditCard, bank_transfer: Landmark };

export default function FailedPaymentPanel({
  kind = 'declined',
  detail,
  total, currency,
  methods = [],
  bankTransfer,
  canManage,
  busy = { retry: false, switch: false, cancel: false },
  onTryAgain, onSwitch, onCancel, onBack,
}) {
  const [showMethods, setShowMethods] = useState(false);
  const [pickedBank, setPickedBank] = useState(false);
  const copy = COPY[kind] || COPY.declined;
  const anyBusy = busy.retry || busy.switch || busy.cancel;

  return (
    <div className="flex flex-col items-center text-center px-6 py-10">
      <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mb-4">
        <XCircle className="w-9 h-9 text-red-600" />
      </div>
      <h2 className="text-xl font-bold text-gray-900">{copy.title}</h2>
      <p className="text-sm text-gray-600 mt-2 max-w-sm">{copy.body}</p>
      {detail && kind === 'declined' && (
        <p className="text-xs text-gray-500 mt-1 max-w-sm">{detail}</p>
      )}

      {total != null && (
        <div className="mt-5 px-4 py-2 rounded-lg bg-gray-50 border border-gray-200 text-sm">
          <span className="text-gray-500">Order total</span>{' '}
          <span className="font-bold text-gray-900">{currency} {Number(total).toFixed(2)}</span>
        </div>
      )}

      {kind !== 'unclear' && (
        <Button
          onClick={onTryAgain}
          disabled={anyBusy}
          className="w-full max-w-xs h-12 mt-6 bg-red-600 hover:bg-red-700 text-white"
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${busy.retry ? 'animate-spin' : ''}`} />
          {busy.retry ? 'Trying again…' : 'Try Again'}
        </Button>
      )}

      {kind !== 'unclear' && canManage && methods.length > 0 && (
        <div className="w-full max-w-xs mt-3">
          {pickedBank ? (
            <div className="text-left rounded-lg border border-gray-200 p-3 space-y-3 bg-white">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-900">Pay by Interac e-Transfer</span>
                <button
                  onClick={() => setPickedBank(false)}
                  disabled={anyBusy}
                  className="text-gray-400 hover:text-gray-600 disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <BankTransferDetails bank={bankTransfer} />
              <Button
                className="w-full"
                disabled={anyBusy}
                onClick={() => onSwitch('bank_transfer')}
              >
                {busy.switch ? 'Switching…' : 'I sent the transfer — place the order'}
              </Button>
            </div>
          ) : showMethods ? (
            <div className="rounded-lg border border-gray-200 divide-y divide-gray-100 bg-white">
              {methods.map((m) => {
                const Icon = METHOD_ICONS[m.value] || CreditCard;
                return (
                  <button
                    key={m.value}
                    disabled={anyBusy}
                    onClick={() => (m.value === 'bank_transfer' ? setPickedBank(true) : onSwitch(m.value))}
                    className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <Icon className="w-4 h-4 text-gray-500" />
                    <span className="flex-1 text-left">{m.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <Button variant="outline" disabled={anyBusy} onClick={() => setShowMethods(true)} className="w-full h-11">
              <CreditCard className="w-4 h-4 mr-2" />
              Pay another way
            </Button>
          )}
        </div>
      )}

      {canManage && (
        <button
          onClick={onCancel}
          disabled={anyBusy}
          className="mt-5 text-sm text-gray-500 hover:text-red-600 underline underline-offset-2 disabled:opacity-50"
        >
          {busy.cancel ? 'Cancelling…' : 'Cancel this order'}
        </button>
      )}

      {!canManage && (
        <p className="mt-6 text-xs text-gray-400 max-w-xs">
          You are checking out as a guest. Try the payment again, or go back and choose a different payment method.
        </p>
      )}

      {onBack && (
        <button
          onClick={onBack}
          disabled={anyBusy}
          className="mt-4 text-xs text-gray-400 hover:text-gray-600 underline underline-offset-2 disabled:opacity-50"
        >
          Back to checkout
        </button>
      )}
    </div>
  );
}