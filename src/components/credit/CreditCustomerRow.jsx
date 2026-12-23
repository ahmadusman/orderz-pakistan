import React from 'react';
import moment from 'moment';
import { formatMoney } from '@/lib/businessDay';
import { ChevronRight, Phone } from 'lucide-react';

// One line of the udhaar book: who owes what, and how long it has been owed.
// The balance and the age both come from the server (the ledger), never from a
// number this row computes.
export default function CreditCustomerRow({ customer, currency, onOpen }) {
  const balance = (Number(customer.balance_cents) || 0) / 100;
  const limit = (Number(customer.credit_limit) || 0) / 100;
  const owing = balance > 0;
  const overLimit = limit > 0 && balance > limit;
  const lockedUntil = customer.udhaar_pin_locked_until || '';
  const locked = !!lockedUntil && moment(lockedUntil).isAfter(moment());

  return (
    <button
      onClick={() => onOpen?.(customer)}
      className="w-full flex items-center gap-3 px-4 py-3 rounded-vd-card border border-vd-border bg-vd-surface hover:border-amber-300 transition text-left"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-vd-text truncate">{customer.customer_name || 'Unnamed customer'}</p>
          {customer.is_credit_customer && (
            <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
              Udhaar
            </span>
          )}
          {overLimit && (
            <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-red-100 text-red-700">
              Over limit
            </span>
          )}
        </div>
        <p className="text-xs text-vd-meta flex items-center gap-1 mt-0.5">
          <Phone className="w-3 h-3" /> {customer.customer_phone || '—'}
          {owing && customer.oldest_days > 30 && (
            <span className="text-amber-700 font-semibold">· {customer.oldest_days} days old</span>
          )}
        </p>
        <p className="text-[10px] mt-0.5">
          {locked ? (
            <span className="text-red-700 font-semibold">
              Udhaar PIN: Locked until {moment(lockedUntil).format('D MMM, h:mm A')}
            </span>
          ) : customer.udhaar_pin_set ? (
            <span className="text-vd-meta">Udhaar PIN: Set</span>
          ) : (
            <span className="text-amber-700 font-semibold">Udhaar PIN: Not set</span>
          )}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className={`text-sm font-bold ${owing ? 'text-amber-800' : 'text-vd-meta'}`}>
          {formatMoney(currency, balance)}
        </p>
        <p className="text-[10px] text-vd-meta">{limit > 0 ? `Limit ${formatMoney(currency, limit)}` : 'No limit'}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-vd-meta shrink-0" />
    </button>
  );
}