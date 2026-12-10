import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Gift, Calendar, User, Phone, Mail } from 'lucide-react';

const DESIGNS = {
  classic: 'from-purple-600 via-purple-700 to-indigo-800',
  gold: 'from-amber-500 via-yellow-600 to-amber-700',
  festive: 'from-red-500 via-rose-600 to-red-800',
  minimal: 'from-gray-800 via-gray-900 to-black'
};

// `revealed` — gift card codes are masked by default; the full code is only
// shown after a manager-authorized, audit-logged reveal.
export default function GiftCardDisplay({ card, currency, revealed = false }) {
  const design = DESIGNS[card.design_template] || DESIGNS.classic;
  const balancePercent = card.initial_balance > 0
    ? Math.round((card.current_balance / card.initial_balance) * 100)
    : 0;
  const displayCode = revealed ? card.code : `•••••••• ${card.code?.slice(-4)}`;

  return (
    <div className={`relative rounded-2xl overflow-hidden bg-gradient-to-br ${design} p-5 shadow-lg text-white min-h-[180px] flex flex-col justify-between`}>
      {/* Decorative circles */}
      <div className="absolute -right-8 -top-8 w-32 h-32 bg-white/10 rounded-full" />
      <div className="absolute -right-4 -bottom-4 w-20 h-20 bg-white/5 rounded-full" />

      {/* Top row */}
      <div className="relative flex items-start justify-between">
        <div>
          <div className="flex items-center gap-1.5">
            <Gift className="w-5 h-5" />
            <p className="text-sm font-medium opacity-90">{card.vendor_name || 'Gift Card'}</p>
          </div>
          {card.is_multi_branch && (
            <Badge className="mt-1 bg-white/20 text-white border-0 text-xs">Multi-Branch</Badge>
          )}
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold">{currency} {card.current_balance?.toFixed(2)}</p>
          <p className="text-xs opacity-75">Balance</p>
        </div>
      </div>

      {/* Code */}
      <div className="relative">
        <p className="text-xs opacity-75 mb-0.5">Card Code</p>
        <p className="font-mono text-lg font-bold tracking-wider">{displayCode}</p>
      </div>

      {/* Bottom row */}
      <div className="relative flex items-end justify-between text-xs">
        <div className="space-y-0.5 opacity-90">
          {card.customer_name && (
            <div className="flex items-center gap-1"><User className="w-3 h-3" /> {card.customer_name}</div>
          )}
          {card.expiry_date && (
            <div className="flex items-center gap-1"><Calendar className="w-3 h-3" /> Exp: {card.expiry_date}</div>
          )}
        </div>
        <Badge className={`${card.status === 'active' ? 'bg-green-400/90 text-green-900' : 'bg-gray-400/90 text-gray-900'} border-0`}>
          {card.status}
        </Badge>
      </div>

      {/* Balance bar */}
      <div className="relative">
        <div className="h-1 bg-white/20 rounded-full overflow-hidden">
          <div className="h-full bg-white/70 rounded-full" style={{ width: `${balancePercent}%` }} />
        </div>
      </div>
    </div>
  );
}