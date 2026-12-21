import React, { useCallback, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/lib/dialogs';
import { Loader2, Search, UserPlus, Wallet } from 'lucide-react';
import CreditAgingCards from '@/components/credit/CreditAgingCards';
import CreditCustomerRow from '@/components/credit/CreditCustomerRow';
import CreditStatementDialog from '@/components/credit/CreditStatementDialog';
import NewCreditCustomerDialog from '@/components/credit/NewCreditCustomerDialog';

// UDHAAR / CUSTOMER CREDIT — the store's receivables desk.
//
// Everything on this screen is read from manageVendorCredit, which runs the one
// shared ledger module the POS uses: the balance, the statement and the aging
// buckets are computed from CustomerCreditLedger rows, never from a stored
// number, so a sale taken on credit at the till shows up here immediately.
export default function CustomerCredit() {
  const { effectiveUser, isAdminViewing, isLoading: resolvingVendor } = useEffectiveVendor();
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const currency = user?.vendor_currency || 'PKR';
  // Only an admin impersonating a store may name it; a vendor is always scoped
  // to their own session server-side.
  const vendorId = isAdminViewing ? user?.id : undefined;

  const load = useCallback(async (search) => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke('manageVendorCredit', {
        action: 'summary',
        query: search || '',
        vendor_id: vendorId,
      });
      if (res.data?.error) { toast.error(res.data.error); return false; }
      setData(res.data);
      return true;
    } catch (e) {
      toast.error(e?.response?.data?.error || 'Could not load receivables.');
      return false;
    } finally {
      setLoading(false);
    }
  }, [vendorId]);

  useEffect(() => {
    if (!user) return;
    const id = setTimeout(() => load(query), 250);
    return () => clearTimeout(id);
  }, [user, query, load]);

  if (resolvingVendor || !user) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-vd-meta" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-4 lg:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-vd-text flex items-center gap-2">
            <Wallet className="w-5 h-5 text-amber-600" /> Udhaar / Customer Credit
          </h1>
          <p className="text-sm text-vd-meta mt-1">
            Who owes you money, what they have paid, and how old the debt is.
          </p>
        </div>
        <Button onClick={() => setShowNew(true)} className="gap-1.5 shrink-0">
          <UserPlus className="w-4 h-4" /> Add customer
        </Button>
      </div>

      <CreditAgingCards
        aging={data?.aging}
        totalCents={data?.total_cents}
        customersOwing={data?.customers_owing}
        currency={currency}
      />

      <div className="relative">
        <Search className="w-4 h-4 text-vd-meta absolute left-3 top-1/2 -translate-y-1/2" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or phone"
          className="pl-9"
        />
      </div>

      {loading && !data ? (
        <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-vd-meta" /></div>
      ) : (data?.customers || []).length === 0 ? (
        <div className="rounded-vd-card border border-dashed border-vd-border p-10 text-center">
          <p className="text-sm font-semibold text-vd-text">No credit customers yet</p>
          <p className="text-xs text-vd-meta mt-1">
            Add a customer here, or choose “Udhaar / Credit” on the till’s payment screen — the balance appears in both places.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {(data?.customers || []).map((customer) => (
            <CreditCustomerRow
              key={customer.id}
              customer={customer}
              currency={currency}
              onOpen={setSelected}
            />
          ))}
        </div>
      )}

      {selected && (
        <CreditStatementDialog
          customer={selected}
          currency={currency}
          vendorId={vendorId}
          vendorName={user.vendor_store_name || ''}
          onClose={() => setSelected(null)}
          onChanged={() => load(query)}
        />
      )}

      {showNew && (
        <NewCreditCustomerDialog
          vendorId={vendorId}
          onClose={() => setShowNew(false)}
          onCreated={() => load(query)}
        />
      )}
    </div>
  );
}