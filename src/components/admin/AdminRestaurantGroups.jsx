import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast, confirmDialog } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Plus, Users, Trash2, Store, Layers, RefreshCw } from 'lucide-react';
import GroupDesignControl from '@/components/admin/GroupDesignControl';

// RESTAURANT GROUPS — admin-only screen.
//
// A group links two or more SEPARATE vendors (each its own store, menu, orders
// and money) so they pool the customer-owned things: loyalty points, gift
// cards and customer profiles. Membership is written only by the
// manageRestaurantGroup function, which verifies the admin role server-side —
// this screen is the form, never the authority.
export default function AdminRestaurantGroups() {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState([]);
  const [search, setSearch] = useState('');
  const [addTarget, setAddTarget] = useState({});
  const [busy, setBusy] = useState('');

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ['admin-vendor-profiles'],
    queryFn: () => base44.entities.PublicVendorProfile.filter({}),
  });

  const { data: groupData, isLoading: groupsLoading } = useQuery({
    queryKey: ['admin-restaurant-groups'],
    queryFn: async () => {
      const res = await base44.functions.invoke('manageRestaurantGroup', { action: 'list' });
      return res?.data || { groups: [] };
    },
  });

  const groups = groupData?.groups || [];
  const groupedIds = useMemo(
    () => new Set(groups.flatMap((g) => g.members.map((m) => m.vendor_id))),
    [groups]
  );

  const stores = useMemo(
    () =>
      (profiles || [])
        .filter((p) => p?.vendor_id)
        .map((p) => ({
          vendor_id: p.vendor_id,
          name: p.vendor_store_name || p.vendor_id,
          group_id: String(p.group_id || '').trim(),
          logo_url: p.vendor_logo_url || '',
        }))
        .filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [profiles, search]
  );

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-restaurant-groups'] });
    queryClient.invalidateQueries({ queryKey: ['admin-vendor-profiles'] });
  };

  const call = async (payload, successMsg) => {
    setBusy(JSON.stringify(payload));
    try {
      const res = await base44.functions.invoke('manageRestaurantGroup', payload);
      if (res?.data?.error) {
        toast.error(res.data.error);
        return null;
      }
      if (successMsg) toast.success(successMsg);
      refresh();
      return res?.data || null;
    } catch (err) {
      toast.error(err?.message || 'That action could not be completed.');
      return null;
    } finally {
      setBusy('');
    }
  };

  const togglePick = (vendorId) => {
    setPicked((prev) =>
      prev.includes(vendorId) ? prev.filter((v) => v !== vendorId) : [...prev, vendorId]
    );
  };

  const createGroup = async () => {
    if (picked.length < 2) {
      toast.info('Pick at least two stores.');
      return;
    }
    const ok = await confirmDialog({
      title: 'Create restaurant group?',
      body: `These ${picked.length} stores will share loyalty points, gift cards and customer profiles. Each keeps its own menu, orders and money.`,
      confirmLabel: 'Create group',
      cancelLabel: 'Cancel',
    });
    if (!ok) return;
    const result = await call(
      { action: 'create', vendor_ids: picked },
      'Restaurant group created.'
    );
    if (result?.group_id) setPicked([]);
  };

  const removeVendor = async (vendor) => {
    const ok = await confirmDialog({
      title: 'Remove store from group?',
      body: `${vendor.store_name} returns to standalone. Its customers' points stop pooling with the group.`,
      confirmLabel: 'Remove',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    await call({ action: 'remove_vendor', vendor_id: vendor.vendor_id }, 'Store removed.');
  };

  const addVendor = async (groupId) => {
    const vendorId = addTarget[groupId];
    if (!vendorId) {
      toast.info('Choose a store to add.');
      return;
    }
    await call({ action: 'add_vendor', group_id: groupId, vendor_id: vendorId }, 'Store added to the group.');
    setAddTarget((prev) => ({ ...prev, [groupId]: '' }));
  };

  const mergeLoyalty = async (group) => {
    const ok = await confirmDialog({
      title: 'Merge existing loyalty balances?',
      body: "Each customer's points from every member store are summed onto ONE account, and the duplicate accounts are retired. This cannot be undone.",
      confirmLabel: 'Merge balances',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    const res = await call(
      { action: 'merge_loyalty', group_id: group.group_id },
      'Loyalty balances merged.'
    );
    if (res?.customers_merged != null) {
      toast.info(`${res.customers_merged} customer(s) pooled, ${res.wallets_retired} duplicate account(s) retired.`);
    }
  };

  const setDesignMaster = (group, member) =>
    call(
      { action: 'set_design_master', group_id: group.group_id, vendor_id: member.vendor_id },
      `${member.store_name || member.vendor_id} now controls the group's design.`
    );

  const setDesignLock = (group, member, locked) =>
    call(
      { action: 'set_design_lock', group_id: group.group_id, vendor_id: member.vendor_id, locked },
      locked ? 'Store design locked.' : 'Store design unlocked.'
    );

  const ungrouped = stores.filter((s) => !s.group_id);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="w-4 h-4" /> Restaurant groups
          </CardTitle>
          <CardDescription>
            Link separate stores so they pool loyalty points, gift cards and customer profiles. Each store keeps
            its own menu, orders, staff and payouts. A store can be in one group at a time.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search stores to group…"
              className="sm:max-w-xs"
            />
            <Button onClick={createGroup} disabled={picked.length < 2 || !!busy} className="sm:ml-auto">
              {busy.includes('create') ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
              Create group from {picked.length || 0} selected
            </Button>
          </div>

          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500 py-6">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading stores…
            </div>
          ) : (
            <div className="grid gap-1.5 max-h-64 overflow-y-auto rounded-lg border border-slate-200 p-2">
              {stores.length === 0 && (
                <p className="text-sm text-slate-500 px-1 py-2">No stores match that search.</p>
              )}
              {stores.map((store) => {
                const disabled = !!store.group_id;
                return (
                  <label
                    key={store.vendor_id}
                    className={`flex items-center gap-3 rounded-md px-2 py-1.5 text-sm ${
                      disabled ? 'opacity-60' : 'hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="accent-slate-900"
                      disabled={disabled}
                      checked={picked.includes(store.vendor_id)}
                      onChange={() => togglePick(store.vendor_id)}
                    />
                    <Store className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{store.name}</span>
                    {disabled && <Badge variant="outline" className="ml-auto text-[10px]">in a group</Badge>}
                  </label>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {groupsLoading && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading groups…
        </div>
      )}

      {!groupsLoading && groups.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            No restaurant groups yet. Select two or more stores above to create the first one.
          </CardContent>
        </Card>
      )}

      {groups.map((group) => (
        <Card key={group.group_id}>
          <CardHeader>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="w-4 h-4" /> {group.members[0]?.store_name || 'Group'}
                  <Badge variant="secondary" className="font-mono text-[10px]">{group.group_id}</Badge>
                </CardTitle>
                <CardDescription>{group.members.length} member store(s)</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => mergeLoyalty(group)} disabled={!!busy}>
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Merge existing points
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              {group.members.map((member) => (
                <div
                  key={member.vendor_id}
                  className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <Store className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate">{member.store_name || member.vendor_id}</span>
                  {String(member.vendor_id) === String(group.group_id) && (
                    <Badge variant="outline" className="shrink-0 text-[10px]">Primary</Badge>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto text-slate-400 hover:text-red-600"
                    onClick={() => removeVendor(member)}
                    disabled={!!busy}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <GroupDesignControl
              group={group}
              busy={busy}
              onSetMaster={(member) => setDesignMaster(group, member)}
              onToggleLock={(member, locked) => setDesignLock(group, member, locked)}
            />

            <div className="flex flex-col sm:flex-row gap-2">
              <Select
                value={addTarget[group.group_id] || ''}
                onValueChange={(v) => setAddTarget((prev) => ({ ...prev, [group.group_id]: v }))}
              >
                <SelectTrigger className="sm:max-w-xs">
                  <SelectValue placeholder="Add a store to this group…" />
                </SelectTrigger>
                <SelectContent>
                  {ungrouped.length === 0 ? (
                    <div className="px-2 py-1.5 text-xs text-slate-500">Every store is already grouped.</div>
                  ) : (
                    ungrouped.map((store) => (
                      <SelectItem key={store.vendor_id} value={store.vendor_id}>
                        {store.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                onClick={() => addVendor(group.group_id)}
                disabled={!addTarget[group.group_id] || !!busy}
              >
                <Plus className="w-4 h-4 mr-1.5" /> Add store
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}