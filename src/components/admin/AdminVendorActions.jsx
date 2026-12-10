import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';

// Admin account controls for one vendor, rendered inside TrialAccountDialog.
// Every action goes through the manageVendorAdmin backend function, which
// verifies the caller is an admin server-side before touching any record.
export default function AdminVendorActions({ summary, onChanged }) {
  const [extendDays, setExtendDays] = useState('7');
  const [pauseDays, setPauseDays] = useState('7');
  const [grantPackage, setGrantPackage] = useState('standard');
  const [grantMonths, setGrantMonths] = useState('1');

  const run = useMutation({
    mutationFn: (payload) => base44.functions.invoke('manageVendorAdmin', payload),
    onSuccess: (res) => {
      toast.success(res?.data?.summary || 'Done');
      onChanged?.();
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || 'Action failed'),
  });

  const act = (payload) => run.mutate({ vendor_id: summary.vendor_id, ...payload });
  const busy = run.isPending;

  return (
    <div className="border border-gray-200 rounded-xl p-4 space-y-3">
      <p className="text-xs font-semibold text-gray-500 uppercase">Admin actions</p>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={busy} onClick={() => act({ action: 'extend_trial', days: Number(extendDays) })}>
          {busy && <Loader2 className="w-4 h-4 mr-1 animate-spin" /> }Extend trial
        </Button>
        <Select value={extendDays} onValueChange={setExtendDays}>
          <SelectTrigger className="w-24 h-8"><SelectValue /></SelectTrigger>
          <SelectContent>{['7', '14', '30'].map((d) => <SelectItem key={d} value={d}>{d} days</SelectItem>)}</SelectContent>
        </Select>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => act({ action: 'end_trial_now' })}>End trial now</Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {summary.restaurant_disabled ? (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => act({ action: 'enable_restaurant' })}>Re-enable restaurant</Button>
        ) : (
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => act({ action: 'disable_restaurant' })}>Disable restaurant</Button>
        )}
        <span className="text-xs text-gray-400">Customers see "Preview Only" and cannot order</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => act({ action: 'pause_orders', days: Number(pauseDays) })}>Pause orders</Button>
        <Select value={pauseDays} onValueChange={setPauseDays}>
          <SelectTrigger className="w-24 h-8"><SelectValue /></SelectTrigger>
          <SelectContent>{['1', '3', '7', '14'].map((d) => <SelectItem key={d} value={d}>{d} days</SelectItem>)}</SelectContent>
        </Select>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => act({ action: 'resume_orders' })}>Resume</Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={busy} onClick={() => act({ action: 'grant_subscription', package_type: grantPackage, months: Number(grantMonths) })}>
          Grant subscription
        </Button>
        <Select value={grantPackage} onValueChange={setGrantPackage}>
          <SelectTrigger className="w-36 h-8"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="starter">Starter</SelectItem>
            <SelectItem value="standard">Standard</SelectItem>
            {!summary.is_claimed_listing && <SelectItem value="all_in_one">All-in-One</SelectItem>}
          </SelectContent>
        </Select>
        <Select value={grantMonths} onValueChange={setGrantMonths}>
          <SelectTrigger className="w-28 h-8"><SelectValue /></SelectTrigger>
          <SelectContent>{['1', '3', '6', '12'].map((m) => <SelectItem key={m} value={m}>{m} month{m === '1' ? '' : 's'}</SelectItem>)}</SelectContent>
        </Select>
      </div>
    </div>
  );
}