import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Pencil, Lock, Unlock, Download, Coins } from 'lucide-react';
import { formatMoney } from '@/lib/cashCompute';
import { toast } from '@/lib/dialogs';
import EmptyState from '@/components/dashboard/EmptyState';
import SessionOpenDialog from './SessionOpenDialog';
import MovementDialog from './MovementDialog';
import SessionCloseDialog from './SessionCloseDialog';

// Tills + sessions panel: manage drawers, open/close sessions, record mid-shift
// movements. Closed sessions show variance in Pass C colours (warning/danger) and
// never get edited in place.
export default function TillsAndSessions({ overview, currency, mutations, user, dropThresholdDefault = 0 }) {
  const [tillDialog, setTillDialog] = useState(null); // { till? } when editing
  const [openDialog, setOpenDialog] = useState(null); // till
  const [moveDialog, setMoveDialog] = useState(null); // session
  const [closeDialog, setCloseDialog] = useState(null); // { session, expected, tolerance }

  const tills = overview?.tills || [];
  const sessions = overview?.sessions || [];
  const movements = overview?.movements || [];
  const orders = []; // expected is precomputed in overview.openSessions; for closed we use stored expected_balance

  const openSessions = overview?.openSessions || [];
  const closedSessions = sessions.filter((s) => s.status === 'closed');

  const lastClosingFloat = (tillId) => {
    const prev = closedSessions.filter((s) => s.till_id === tillId).sort((a, b) => new Date(b.closed_at) - new Date(a.closed_at))[0];
    return prev ? Number(prev.closing_float) || 0 : 0;
  };

  const handleOpen = async (payload) => {
    try {
      await mutations.openSession.mutateAsync({ till_id: openDialog.id, ...payload });
      toast.success('Session opened');
      setOpenDialog(null);
    } catch (e) { toast.error(e?.response?.data?.error || 'Could not open session'); }
  };

  const handleMove = async (payload) => {
    try {
      await mutations.recordMovement.mutateAsync({ session_id: moveDialog.id, ...payload });
      toast.success('Movement recorded');
      setMoveDialog(null);
    } catch (e) { toast.error(e?.response?.data?.error || 'Could not record movement'); }
  };

  const handleClose = async (payload) => {
    try {
      const res = await mutations.closeSession.mutateAsync({ session_id: closeDialog.session.id, ...payload });
      if (res.overTolerance) toast.info('Session closed with a variance note.');
      else toast.success('Session closed');
      setCloseDialog(null);
    } catch (e) { toast.error(e?.response?.data?.error || 'Could not close session'); }
  };

  const saveTill = async (data) => {
    try {
      await mutations.saveTill.mutateAsync({ ...(tillDialog.till || {}), ...data, id: tillDialog.till?.id });
      toast.success('Till saved');
      setTillDialog(null);
    } catch (e) { toast.error(e?.response?.data?.error || 'Could not save till'); }
  };

  return (
    <div className="space-y-6">
      {/* Tills */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wide">Tills</h3>
          <Button size="sm" variant="outline" onClick={() => setTillDialog({})}><Plus className="w-4 h-4 mr-1" /> Add till</Button>
        </div>
        {tills.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-4">
            <EmptyState icon={Coins} title="No tills yet" description="Add a till (Counter, Delivery Desk…) to start tracking cash." action={{ label: 'Add till', onClick: () => setTillDialog({}) }} />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tills.map((t) => {
              const open = openSessions.find((s) => s.till_id === t.id);
              return (
                <div key={t.id} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-semibold text-gray-900">{t.name}</p>
                      <p className="text-xs text-gray-500">{open ? 'Open' : 'Closed'} · drop threshold {t.drop_threshold > 0 ? formatMoney(currency, t.drop_threshold) : 'off'}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="icon" variant="ghost" onClick={() => setTillDialog({ till: t })}><Pencil className="w-4 h-4 text-gray-500" /></Button>
                    </div>
                  </div>
                  {open ? (
                    <div className="mt-3 space-y-1.5 text-sm">
                      <Row label="Expected" value={formatMoney(currency, open.expected)} />
                      <Row label="Opened by" value={open.opened_by_name} />
                      <div className="flex gap-2 pt-2">
                        <Button size="sm" onClick={() => setMoveDialog(open)}><Coins className="w-3.5 h-3.5 mr-1" /> Movement</Button>
                        <Button size="sm" variant="outline" onClick={() => setCloseDialog({ session: open, expected: open.expected, tolerance: 0 })}>Close</Button>
                      </div>
                    </div>
                  ) : (
                    <Button size="sm" variant="outline" className="mt-3" disabled={t.is_active === false} onClick={() => setOpenDialog(t)}>
                      <Unlock className="w-3.5 h-3.5 mr-1" /> Open session
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Open sessions overview */}
      {openSessions.length > 0 && (
        <section>
          <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wide mb-2">Open sessions</h3>
          <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
            {openSessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-medium text-gray-900">{s.till_name}</p>
                  <p className="text-xs text-gray-500">Expected {formatMoney(currency, s.expected)} · opened {fmtTime(s.opened_at)}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setMoveDialog(s)}>Movement</Button>
                  <Button size="sm" onClick={() => setCloseDialog({ session: s, expected: s.expected, tolerance: toleranceFor(s.expected, user) })}>Close</Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Closed sessions history */}
      <section>
        <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wide mb-2">Closed sessions</h3>
        {closedSessions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-4 text-sm text-gray-500">No closed sessions yet.</div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-2">Till</th><th className="text-right px-4 py-2">Expected</th>
                  <th className="text-right px-4 py-2">Counted</th><th className="text-right px-4 py-2">Variance</th>
                  <th className="text-left px-4 py-2">Closed by</th><th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {closedSessions.slice(0, 25).map((s) => {
                  const v = Number(s.variance) || 0;
                  const tone = Math.abs(v) < 0.01 ? 'text-gray-700' : Math.abs(v) > toleranceFor(s.expected_balance, user) ? 'text-red-600 font-semibold' : 'text-amber-600';
                  return (
                    <tr key={s.id}>
                      <td className="px-4 py-2">{s.till_name}<div className="text-xs text-gray-400">{fmtTime(s.closed_at)}</div></td>
                      <td className="text-right px-4 py-2">{formatMoney(currency, s.expected_balance)}</td>
                      <td className="text-right px-4 py-2">{formatMoney(currency, s.counted_cash)}</td>
                      <td className={`text-right px-4 py-2 ${tone}`}>{formatMoney(currency, v)}</td>
                      <td className="px-4 py-2 text-gray-500">{s.closed_by_name}</td>
                      <td className="px-4 py-2 text-right">
                        <a href={`#session-pdf`} onClick={(e) => downloadSessionPdf(s.id)} className="text-blue-600 hover:underline text-xs">PDF</a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {tillDialog && <TillDialog initial={tillDialog.till} onClose={() => setTillDialog(null)} onSave={saveTill} />}
      {openDialog && <SessionOpenDialog open till={openDialog} prevClosingFloat={lastClosingFloat(openDialog.id)} currency={currency} onConfirm={handleOpen} onClose={() => setOpenDialog(null)} />}
      {moveDialog && <MovementDialog open session={moveDialog} currency={currency} onConfirm={handleMove} onClose={() => setMoveDialog(null)} />}
      {closeDialog && <SessionCloseDialog open session={closeDialog.session} expected={closeDialog.expected} tolerance={closeDialog.tolerance} currency={currency} onConfirm={handleClose} onClose={() => setCloseDialog(null)} />}
    </div>
  );
}

function Row({ label, value }) {
  return <div className="flex justify-between"><span className="text-gray-500">{label}</span><span className="font-medium">{value}</span></div>;
}

function fmtTime(iso) {
  try { return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return '—'; }
}

function toleranceFor(expected, user) {
  const pct = user?.day_end_settings?.cash_tolerance_pct ?? 1;
  const flat = user?.day_end_settings?.cash_tolerance_flat ?? 200;
  return Math.min(Math.abs(Number(expected) || 0) * (pct / 100), flat);
}

async function downloadSessionPdf(sessionId) {
  try {
    const { base44 } = await import('@/api/base44Client');
    const res = await base44.functions.invoke('cashManagement', { action: 'sessionPdf', session_id: sessionId });
    const blob = new Blob([res.data], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'till_session.pdf'; a.click();
    URL.revokeObjectURL(url);
  } catch {
    toast.error('Could not generate PDF');
  }
}

function TillDialog({ initial, onClose, onSave }) {
  const [name, setName] = useState(initial?.name || '');
  const [drop, setDrop] = useState(initial?.drop_threshold || 0);
  const [active, setActive] = useState(initial?.is_active !== false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>{initial ? 'Edit till' : 'Add till'}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1.5"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Counter" /></div>
          <div className="space-y-1.5"><Label>Drop threshold (0 = off)</Label><Input type="number" value={drop} onChange={(e) => setDrop(e.target.value)} /></div>
          <div className="flex items-center justify-between"><Label>Active</Label><Switch checked={active} onCheckedChange={setActive} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave({ name, drop_threshold: Number(drop) || 0, is_active: active })} disabled={!name.trim()}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}