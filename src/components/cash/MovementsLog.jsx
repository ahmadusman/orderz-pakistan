import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatMoney } from '@/lib/cashCompute';
import { toast } from '@/lib/dialogs';
import EmptyState from '@/components/dashboard/EmptyState';
import { Download, ListOrdered, Undo2 } from 'lucide-react';

// Append-only cash movement log with filters and CSV export. Every row shows
// the acting user and timestamp. A movement can be reversed (never deleted) —
// the correction is a new entry that references the original.
const TYPE_LABELS = {
  paid_in: 'Paid in', payout: 'Paid out', drop: 'Drop', rider_settlement: 'Rider settlement',
  rider_shortfall: 'Rider shortfall', correction: 'Correction',
};

export default function MovementsLog({ overview, currency, mutations, vendorId }) {
  const [till, setTill] = useState('all');
  const [type, setType] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const movements = overview?.movements || [];
  const tills = overview?.tills || [];

  const filtered = useMemo(() => {
    return movements.filter((m) => {
      if (till !== 'all' && m.till_id !== till) return false;
      if (type !== 'all' && m.type !== type) return false;
      if (from && new Date(m.created_date).getTime() < new Date(from).getTime()) return false;
      if (to && new Date(m.created_date).getTime() > new Date(to).getTime() + 86400000) return false;
      return true;
    });
  }, [movements, till, type, from, to]);

  const reverse = async (m) => {
    const reason = window.prompt('Reason for reversing this movement (required):');
    if (!reason || !reason.trim()) return;
    try {
      await mutations.reverseMovement.mutateAsync({ movement_id: m.id, reason });
      toast.success('Movement reversed');
    } catch (e) { toast.error(e?.response?.data?.error || 'Could not reverse'); }
  };

  const exportCsv = () => {
    const rows = [['Date', 'Till', 'Type', 'Direction', 'Amount', 'Rider', 'Category', 'Note', 'Actor', 'Reversal of']];
    filtered.forEach((m) => rows.push([
      new Date(m.created_date).toISOString(), m.till_name || '', TYPE_LABELS[m.type] || m.type,
      m.direction, m.amount, m.rider_name || '', m.category || '', (m.note || '').replace(/,/g, ';'),
      m.actor_name || '', m.reversal_of ? `reverses ${m.reversal_of}` : '',
    ]));
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'cash_movements.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="text-xs text-gray-500">Till</label>
          <Select value={till} onValueChange={setTill}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tills</SelectItem>
              {tills.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-gray-500">Type</label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {Object.entries(TYPE_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1"><label className="text-xs text-gray-500">From</label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" /></div>
        <div className="space-y-1"><label className="text-xs text-gray-500">To</label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" /></div>
        <Button variant="outline" size="sm" onClick={exportCsv}><Download className="w-4 h-4 mr-1" /> Export CSV</Button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-4">
          <EmptyState icon={ListOrdered} title="No movements" description="Record a paid in / paid out / drop or settle a rider to see the audit trail here." />
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2">Time</th><th className="text-left px-4 py-2">Till</th>
                <th className="text-left px-4 py-2">Type</th><th className="text-right px-4 py-2">Amount</th>
                <th className="text-left px-4 py-2">Rider</th><th className="text-left px-4 py-2">Note</th>
                <th className="text-left px-4 py-2">Actor</th><th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.slice(0, 100).map((m) => {
                const isReversal = !!m.reversal_of;
                const dir = m.direction === 'in' ? '+' : '-';
                return (
                  <tr key={m.id} className={isReversal ? 'bg-gray-50/60' : ''}>
                    <td className="px-4 py-2 text-gray-500 whitespace-nowrap">{fmt(m.created_date)}</td>
                    <td className="px-4 py-2">{m.till_name || '—'}</td>
                    <td className="px-4 py-2">{TYPE_LABELS[m.type] || m.type}{isReversal && <span className="ml-1 text-[11px] text-gray-400">(reversal)</span>}</td>
                    <td className={`text-right px-4 py-2 ${m.direction === 'in' ? 'text-gray-900' : 'text-red-700'}`}>{dir}{formatMoney(currency, m.amount)}</td>
                    <td className="px-4 py-2 text-gray-600">{m.rider_name || '—'}</td>
                    <td className="px-4 py-2 text-gray-500 max-w-[220px] truncate" title={m.note}>{m.note || '—'}</td>
                    <td className="px-4 py-2 text-gray-600">{m.actor_name || '—'}</td>
                    <td className="px-4 py-2 text-right">
                      {!isReversal && <button onClick={() => reverse(m)} className="text-gray-400 hover:text-red-600" title="Reverse (correction)"><Undo2 className="w-4 h-4" /></button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function fmt(iso) {
  try { return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return '—'; }
}