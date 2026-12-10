import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { GitBranch, Check, X, Loader2, Store, Mail, Clock, Plus } from 'lucide-react';
import CreateBranchDialog from './CreateBranchDialog';
import ClonedStoreFamilies from './ClonedStoreFamilies';

export default function AdminBranchManagement() {
  const [showCreateBranch, setShowCreateBranch] = useState(false);
  const [respondingTo, setRespondingTo] = useState(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [approvedLimit, setApprovedLimit] = useState(10);
  const queryClient = useQueryClient();

  const { data: pendingRequests = [], isLoading } = useQuery({
    queryKey: ['admin-branch-limit-requests'],
    queryFn: () => base44.entities.BranchLimitRequest.filter({ status: 'pending' }, '-created_date'),
    staleTime: 30 * 1000,
  });

  const { data: allRequests = [] } = useQuery({
    queryKey: ['admin-branch-limit-requests-all'],
    queryFn: () => base44.entities.BranchLimitRequest.list('-created_date', 50),
    staleTime: 60 * 1000,
  });

  const { data: allBranches = [] } = useQuery({
    queryKey: ['admin-all-branches'],
    queryFn: () => base44.entities.Branch.list('-created_date', 200),
    staleTime: 60 * 1000,
  });

  const approveMutation = useMutation({
    mutationFn: async ({ request, limit, notes }) => {
      // Set the branch_limit_override on the vendor
      await base44.functions.invoke('manageBranch', {
        action: 'admin_set_limit',
        vendor_id: request.vendor_id,
        branch_limit_override: limit
      });
      // Update the request status
      return base44.entities.BranchLimitRequest.update(request.id, {
        status: 'approved',
        admin_notes: notes,
        approved_limit: limit,
        responded_date: new Date().toISOString()
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-branch-limit-requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-branch-limit-requests-all'] });
      setRespondingTo(null);
      setAdminNotes('');
      toast.success('Branch limit approved! The vendor can now create more branches.');
    },
    onError: (err) => toast.error(`${err.message}`),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ request, notes }) => base44.entities.BranchLimitRequest.update(request.id, {
      status: 'rejected',
      admin_notes: notes,
      responded_date: new Date().toISOString()
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-branch-limit-requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-branch-limit-requests-all'] });
      setRespondingTo(null);
      setAdminNotes('');
      toast.info('Request rejected.');
    },
  });

  const totalBranches = allBranches.length;
  const activeBranches = allBranches.filter(b => b.is_active).length;
  const recentRequests = allRequests.filter(r => r.status !== 'pending').slice(0, 10);

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-teal-100 flex items-center justify-center">
          <GitBranch className="w-5 h-5 text-teal-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900">Branch Management</h2>
          <p className="text-sm text-gray-500">Approve branch limit requests & monitor franchise branches</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-xl p-4 border border-gray-100">
          <p className="text-2xl font-bold text-teal-600">{totalBranches}</p>
          <p className="text-xs text-gray-500">Total Branches</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-gray-100">
          <p className="text-2xl font-bold text-green-600">{activeBranches}</p>
          <p className="text-xs text-gray-500">Active Branches</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-gray-100">
          <p className="text-2xl font-bold text-orange-500">{pendingRequests.length}</p>
          <p className="text-xs text-gray-500">Pending Requests</p>
        </div>
      </div>

      {/* Pending requests */}
      <div className="space-y-3">
        <h3 className="font-bold text-gray-800">Pending Branch Limit Requests</h3>
        {isLoading ? (
          <div className="flex items-center justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : pendingRequests.length === 0 ? (
          <div className="bg-white rounded-xl p-6 border border-gray-100 text-center text-gray-400 text-sm">
            No pending branch limit requests.
          </div>
        ) : (
          <div className="space-y-3">
            {pendingRequests.map(req => (
              <div key={req.id} className="bg-white rounded-xl p-4 border border-gray-100">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <p className="font-bold text-gray-800">{req.vendor_name}</p>
                    <div className="flex items-center gap-3 text-xs text-gray-400">
                      <span className="flex items-center gap-1"><Mail className="w-3 h-3" />{req.vendor_email || 'No email'}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{new Date(req.created_date).toLocaleDateString()}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-gray-600">Current: {req.current_branch_count}/{req.current_limit}</p>
                    <p className="text-sm font-bold text-teal-600">Requesting: {req.requested_limit}</p>
                  </div>
                </div>
                {req.reason && (
                  <p className="text-sm text-gray-600 mt-2 bg-gray-50 rounded-lg p-2">{req.reason}</p>
                )}
                <div className="flex gap-2 mt-3">
                  <Button size="sm" className="bg-green-500 hover:bg-green-600" onClick={() => { setRespondingTo(req); setApprovedLimit(req.requested_limit); setAdminNotes(''); }}>
                    <Check className="w-4 h-4" /> Approve
                  </Button>
                  <Button size="sm" variant="outline" className="text-red-500 border-red-200 hover:bg-red-50" onClick={() => { setRespondingTo(req); setApprovedLimit(req.requested_limit); setAdminNotes(''); }}>
                    <X className="w-4 h-4" /> Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent activity */}
      {recentRequests.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-bold text-gray-800">Recent Decisions</h3>
          <ScrollArea className="h-[200px] rounded-xl">
            <div className="space-y-2">
              {recentRequests.map(req => (
                <div key={req.id} className="flex items-center justify-between bg-white rounded-lg p-3 border border-gray-100 text-sm">
                  <div>
                    <span className="font-medium text-gray-700">{req.vendor_name}</span>
                    <span className="text-gray-400 ml-2">requested {req.requested_limit}</span>
                  </div>
                  <Badge className={req.status === 'approved' ? 'bg-green-500 text-white' : 'bg-red-500 text-white'}>
                    {req.status}
                  </Badge>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}

      {/* Create a branch on behalf of any vendor */}
      <div className="flex items-center justify-between gap-4 bg-white rounded-xl p-4 border border-gray-100">
        <div>
          <h3 className="font-bold text-gray-800">Create Branch</h3>
          <p className="text-sm text-gray-500">
            Add a franchise branch under any vendor. It inherits that vendor’s menu, design, loyalty and gift cards.
          </p>
        </div>
        <Button className="bg-teal-600 hover:bg-teal-700 shrink-0" onClick={() => setShowCreateBranch(true)}>
          <Plus className="w-4 h-4" /> New Branch
        </Button>
      </div>

      {/* Cloned stores, auto-grouped by family (no merge — each keeps its menu) */}
      <ClonedStoreFamilies />

      {/* All branches overview */}
      {allBranches.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-bold text-gray-800">All Branches</h3>
          <ScrollArea className="h-[250px] rounded-xl">
            <div className="space-y-2">
              {allBranches.map(branch => (
                <div key={branch.id} className="flex items-center justify-between bg-white rounded-lg p-3 border border-gray-100 text-sm">
                  <div className="flex items-center gap-2">
                    <Store className="w-4 h-4 text-gray-400" />
                    <div>
                      <p className="font-medium text-gray-700">{branch.branch_name}</p>
                      <p className="text-xs text-gray-400">{branch.parent_vendor_name}</p>
                    </div>
                  </div>
                  <Badge className={branch.is_active ? 'bg-green-500 text-white' : 'bg-gray-400 text-white'}>
                    {branch.is_active ? 'Active' : 'Suspended'}
                  </Badge>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}

      <CreateBranchDialog open={showCreateBranch} onOpenChange={setShowCreateBranch} />

      {/* Approve/Reject dialog */}
      {respondingTo && (
        <Dialog open={!!respondingTo} onOpenChange={(v) => !v && setRespondingTo(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Respond to Branch Limit Request</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="font-medium text-gray-800">{respondingTo.vendor_name}</p>
                <p className="text-sm text-gray-500">Current: {respondingTo.current_branch_count}/{respondingTo.current_limit} → Requested: {respondingTo.requested_limit}</p>
                {respondingTo.reason && <p className="text-sm text-gray-600 mt-1">"{respondingTo.reason}"</p>}
              </div>
              <div>
                <Label className="text-xs">Approved Branch Limit</Label>
                <Input type="number" min={1} value={approvedLimit} onChange={(e) => setApprovedLimit(parseInt(e.target.value) || 0)} />
              </div>
              <div>
                <Label className="text-xs">Admin Notes (optional)</Label>
                <Textarea rows={2} value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} placeholder="Notes for the vendor..." />
              </div>
              <div className="flex gap-2">
                <Button className="flex-1 bg-green-500 hover:bg-green-600" onClick={() => approveMutation.mutate({ request: respondingTo, limit: approvedLimit, notes: adminNotes })} disabled={approveMutation.isPending}>
                  {approveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Approve ({approvedLimit} branches)
                </Button>
                <Button variant="outline" className="text-red-500 border-red-200 hover:bg-red-50" onClick={() => rejectMutation.mutate({ request: respondingTo, notes: adminNotes })} disabled={rejectMutation.isPending}>
                  <X className="w-4 h-4" /> Reject
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}