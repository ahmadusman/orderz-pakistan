import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import UdhaarPinStatus from '@/components/credit/UdhaarPinStatus';
import { confirmDialog, toast } from '@/lib/dialogs';
import { formatMoney } from '@/lib/businessDay';
import {
  CREDIT_METHODS,
  buildStatementMessage,
  formatLedgerDate,
  ledgerTypeLabel,
  statementWhatsAppLink,
} from '@/lib/creditStatement';
import { Loader2, MessageCircle, Wallet, Save, Trash2 } from 'lucide-react';

// ONE CUSTOMER'S UDHAAR — statement, money received and credit terms.
//
// Every figure shown comes from the server (manageVendorCredit → the shared
// ledger module); this dialog never sums money itself. Recording a payment
// writes a 'payment' row and clears the oldest charges first, so the balance
// and the aging report both move together.
export default function CreditStatementDialog({ customer, currency, vendorId, vendorName, onClose, onChanged }) {
  const [statement, setStatement] = useState(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [limit, setLimit] = useState('');
  const [savingTerms, setSavingTerms] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const money = (cents) => formatMoney(currency, (Number(cents) || 0) / 100);

  const load = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke('manageVendorCredit', {
        action: 'statement',
        customer_id: customer.id,
        vendor_id: vendorId || undefined,
      });
      if (res.data?.error) { toast.error(res.data.error); return; }
      setStatement(res.data);
      setLimit(res.data.limit_cents ? String(res.data.limit_cents / 100) : '');
    } catch (e) {
      toast.error(e?.response?.data?.error || 'Could not load the statement.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [customer.id]);

  const receivePayment = async () => {
    const value = Number(amount);
    if (!value || value <= 0) { toast.error('Enter the amount received.'); return; }
    setSaving(true);
    try {
      const res = await base44.functions.invoke('manageVendorCredit', {
        action: 'receive_payment',
        customer_id: customer.id,
        amount: value,
        method,
        note: note.trim(),
        vendor_id: vendorId || undefined,
      });
      if (res.data?.error) { toast.error(res.data.error); return; }
      toast.success(`Payment recorded — balance is now ${money(res.data.balance_cents)}`);
      setAmount('');
      setNote('');
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e?.response?.data?.error || 'The payment could not be recorded.');
    } finally {
      setSaving(false);
    }
  };

  const saveTerms = async () => {
    setSavingTerms(true);
    try {
      const res = await base44.functions.invoke('manageVendorCredit', {
        action: 'set_terms',
        customer_id: customer.id,
        is_credit_customer: true,
        credit_limit: Number(limit) || 0,
        vendor_id: vendorId || undefined,
      });
      if (res.data?.error) { toast.error(res.data.error); return; }
      toast.success('Credit limit saved');
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(e?.response?.data?.error || 'Could not save the credit limit.');
    } finally {
      setSavingTerms(false);
    }
  };

  // Deleting is only offered once the customer has paid back 100%; the server
  // re-checks the ledger balance and refuses otherwise, so this cannot be
  // bypassed from the browser.
  const deleteCustomer = async () => {
    const ok = await confirmDialog({
      title: `Delete ${customer.customer_name || 'this customer'}?`,
      body: 'They have paid back everything they owed. Removing them also removes their credit statement history. This cannot be undone.',
      confirmLabel: 'Delete customer',
      tone: 'danger',
    });
    if (!ok) return;
    setDeleting(true);
    try {
      const res = await base44.functions.invoke('manageVendorCredit', {
        action: 'delete_customer',
        customer_id: customer.id,
        vendor_id: vendorId || undefined,
      });
      if (res.data?.error) { toast.error(res.data.error); return; }
      toast.success('Credit customer deleted');
      onChanged?.();
      onClose?.();
    } catch (e) {
      toast.error(e?.response?.data?.error || 'The customer could not be deleted.');
    } finally {
      setDeleting(false);
    }
  };

  const shareStatement = () => {
    if (!statement) return;
    const message = buildStatementMessage({
      customer: statement.customer,
      rows: statement.rows,
      balanceCents: statement.balance_cents,
      currency,
      vendorName,
    });
    const link = statementWhatsAppLink({
      phone: statement.customer?.customer_phone,
      message,
      currency,
    });
    if (!link) { toast.error('This customer has no usable WhatsApp number.'); return; }
    window.open(link, '_blank', 'noopener');
  };

  const balance = statement?.balance_cents || 0;
  const rows = [...(statement?.rows || [])].reverse();

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-amber-600" />
            {customer.customer_name || 'Customer'}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-amber-800 uppercase tracking-wide">Balance due</p>
                <p className="text-2xl font-bold text-amber-900 mt-0.5">{money(balance)}</p>
              </div>
              <Button variant="outline" size="sm" onClick={shareStatement} className="gap-1.5">
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </Button>
            </div>

            {/* The customer sets (or resets) their PIN on their own screen —
                this dialog only asks for it and shows the status. */}
            <UdhaarPinStatus
              customer={customer}
              payload={{ vendor_id: vendorId || undefined }}
              onChanged={() => { load(); onChanged?.(); }}
            />

            <div className="space-y-2 rounded-xl border border-vd-border p-3">
              <p className="text-sm font-semibold text-vd-text">Receive a payment</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs text-vd-meta">Amount</Label>
                  <Input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div>
                  <Label className="text-xs text-vd-meta">Received by</Label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {CREDIT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note (optional) — e.g. transfer reference"
              />
              <Button onClick={receivePayment} disabled={saving} className="w-full">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Record payment'}
              </Button>
            </div>

            <div className="space-y-2 rounded-xl border border-vd-border p-3">
              <p className="text-sm font-semibold text-vd-text">Credit limit</p>
              <div className="flex gap-2">
                <Input
                  type="number"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  placeholder="No limit"
                />
                <Button variant="outline" onClick={saveTerms} disabled={savingTerms} className="gap-1.5 shrink-0">
                  {savingTerms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Save
                </Button>
              </div>
              <p className="text-[11px] text-vd-meta">
                A sale that would take the balance past this needs a manager PIN at the till.
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold text-vd-text mb-2">Statement</p>
              {rows.length === 0 ? (
                <p className="text-xs text-vd-meta">No entries yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {rows.map((row) => {
                    const isPayment = row.type === 'payment';
                    const signed = isPayment ? -Math.abs(row.amount) : row.amount;
                    return (
                      <div key={row.id} className="flex items-start justify-between gap-2 py-1.5 border-b border-vd-border last:border-0">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-vd-text">
                            {ledgerTypeLabel(row)}
                            {row.order_number ? ` · ${row.order_number}` : ''}
                          </p>
                          <p className="text-[11px] text-vd-meta">
                            {formatLedgerDate(row.created_date)}
                            {row.note ? ` · ${row.note}` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`text-xs font-bold ${signed < 0 ? 'text-green-700' : 'text-amber-800'}`}>
                            {signed < 0 ? '−' : '+'}{money(Math.abs(row.amount))}
                          </p>
                          <p className="text-[10px] text-vd-meta">{money(row.resulting_balance)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-vd-border p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-vd-text">Delete customer</p>
                <p className="text-[11px] text-vd-meta">
                  {balance === 0
                    ? 'Fully paid back — removing them deletes this customer and their statement.'
                    : 'Only a customer who has paid back 100% can be deleted.'}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={deleteCustomer}
                disabled={deleting || balance !== 0}
                className="gap-1.5 shrink-0 text-red-700 border-red-200 hover:bg-red-50 hover:text-red-800"
              >
                {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Delete
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}