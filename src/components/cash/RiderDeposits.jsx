import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  CheckCircle, XCircle, Clock, Bike, TrendingUp, AlertCircle, Calendar
} from 'lucide-react';


// Rider deposit verification — merged from the former Rider Cash
// Reconciliation page into the Money → Cash tab. Vendors verify cash riders
// deposit back to the restaurant; balances here complement the derived
// rider ledger shown in the Rider Cash sub-tab.
export default function RiderDeposits() {
  const [user, setUser] = useState(null);
  const [selectedRider, setSelectedRider] = useState(null);
  const [showVerifyDialog, setShowVerifyDialog] = useState(false);
  const [selectedDeposit, setSelectedDeposit] = useState(null);
  const [verificationNotes, setVerificationNotes] = useState('');
  const queryClient = useQueryClient();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  // Fetch all riders
  const { data: riders = [] } = useQuery({
    queryKey: ['reconciliation-riders', user?.id],
    queryFn: () => base44.entities.DeliveryRider.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
    staleTime: 2 * 60 * 1000
  });

  // Fetch all cash collections
  const { data: allCollections = [] } = useQuery({
    queryKey: ['all-cash-collections', user?.id],
    queryFn: () => base44.entities.RiderCashCollection.filter({ vendor_id: user?.id }, '-created_date', 500),
    enabled: !!user?.id,
    ...visibilityPollOptions(30000)
  });

  // Verify deposit mutation
  const verifyDepositMutation = useMutation({
    mutationFn: async ({ depositId, verified }) => {
      await base44.entities.RiderCashCollection.update(depositId, {
        status: verified ? 'verified' : 'pending',
        verified_by: verified ? user.id : null,
        notes: verificationNotes
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-cash-collections'] });
      setShowVerifyDialog(false);
      setSelectedDeposit(null);
      setVerificationNotes('');
      toast.success('Deposit verified successfully!');
    }
  });

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  // Calculate rider summaries
  const riderSummaries = riders.map(rider => {
    const riderCollections = allCollections.filter(c => c.rider_id === rider.id);

    const totalCollected = riderCollections
      .filter(c => c.collection_type === 'cash_collected')
      .reduce((sum, c) => sum + (c.amount || 0), 0);

    const totalDeposited = riderCollections
      .filter(c => c.collection_type === 'deposited' && c.status === 'verified')
      .reduce((sum, c) => sum + (c.amount || 0), 0);

    const pendingDeposits = riderCollections
      .filter(c => c.collection_type === 'deposited' && c.status === 'pending')
      .reduce((sum, c) => sum + (c.amount || 0), 0);

    const cashInHand = totalCollected - totalDeposited - pendingDeposits;

    return {
      ...rider,
      totalCollected,
      totalDeposited,
      pendingDeposits,
      cashInHand,
      collections: riderCollections
    };
  });

  // Get pending deposits
  const pendingDeposits = allCollections.filter(c =>
    c.collection_type === 'deposited' && c.status === 'pending'
  );

  const currency = user.vendor_currency || 'PKR';

  return (
    <div className="space-y-6">
      {/* Pending Deposits Alert */}
      {pendingDeposits.length > 0 && (
        <Card className="border-2 border-orange-300 bg-orange-50">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AlertCircle className="w-6 h-6 text-orange-600" />
                <div>
                  <p className="font-bold text-orange-900">
                    {pendingDeposits.length} Pending Deposit{pendingDeposits.length > 1 ? 's' : ''}
                  </p>
                  <p className="text-sm text-orange-800">
                    Verify cash deposits to update rider balances
                  </p>
                </div>
              </div>
              <Badge className="bg-orange-500 text-white">
                {currency} {pendingDeposits.reduce((sum, d) => sum + (d.amount || 0), 0).toFixed(2)}
              </Badge>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList>
          <TabsTrigger value="overview">
            <TrendingUp className="w-4 h-4 mr-2" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="pending">
            <Clock className="w-4 h-4 mr-2" />
            Pending Deposits ({pendingDeposits.length})
          </TabsTrigger>
          <TabsTrigger value="history">
            <Calendar className="w-4 h-4 mr-2" />
            History
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          {riderSummaries.length === 0 ? (
            <Card>
              <CardContent className="text-center py-12">
                <Bike className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                <h3 className="text-xl font-bold mb-2">No Riders Found</h3>
                <p className="text-gray-600">Add delivery riders to start tracking cash</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {riderSummaries.map(rider => (
                <Card
                  key={rider.id}
                  className={`cursor-pointer hover:shadow-lg transition ${
                    rider.cashInHand > 0 ? 'border-2 border-green-300' : ''
                  }`}
                  onClick={() => setSelectedRider(rider)}
                >
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center">
                          <Bike className="w-6 h-6 text-white" />
                        </div>
                        <div>
                          <CardTitle className="text-lg">{rider.name}</CardTitle>
                          <p className="text-sm text-gray-600">{rider.phone}</p>
                        </div>
                      </div>
                      <Badge className={rider.is_active ? 'bg-green-500' : 'bg-gray-500'}>
                        {rider.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {/* Cash in Hand - Highlighted */}
                    <div className={`rounded-lg p-4 ${
                      rider.cashInHand > 0
                        ? 'bg-gradient-to-br from-green-100 to-teal-100 border-2 border-green-300'
                        : 'bg-gray-50 border border-gray-200'
                    }`}>
                      <p className="text-sm text-gray-600 mb-1">Cash in Hand</p>
                      <p className={`text-3xl font-bold ${
                        rider.cashInHand > 0 ? 'text-green-600' : 'text-gray-500'
                      }`}>
                        {currency} {rider.cashInHand.toFixed(2)}
                      </p>
                    </div>

                    {/* Summary Stats */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                        <p className="text-xs text-gray-600 mb-1">Total Collected</p>
                        <p className="text-lg font-bold text-blue-600">
                          {currency} {rider.totalCollected.toFixed(2)}
                        </p>
                      </div>
                      <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                        <p className="text-xs text-gray-600 mb-1">Verified Deposits</p>
                        <p className="text-lg font-bold text-purple-600">
                          {currency} {rider.totalDeposited.toFixed(2)}
                        </p>
                      </div>
                    </div>

                    {rider.pendingDeposits > 0 && (
                      <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
                        <p className="text-sm font-semibold text-orange-900">
                          ⏳ Pending Verification: {currency} {rider.pendingDeposits.toFixed(2)}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Pending Deposits Tab */}
        <TabsContent value="pending" className="space-y-4">
          {pendingDeposits.length === 0 ? (
            <Card>
              <CardContent className="text-center py-12">
                <CheckCircle className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                <h3 className="text-xl font-bold mb-2">All Caught Up!</h3>
                <p className="text-gray-600">No pending deposits to verify</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {pendingDeposits.map(deposit => (
                <Card key={deposit.id} className="border-2 border-orange-300 bg-orange-50">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Bike className="w-5 h-5 text-orange-600" />
                          <h3 className="font-bold text-lg">{deposit.rider_name}</h3>
                        </div>
                        <p className="text-sm text-gray-600 mb-2">
                          Deposited: {new Date(deposit.deposited_date || deposit.created_date).toLocaleString()}
                        </p>
                        {deposit.notes && (
                          <div className="bg-white border border-orange-200 rounded-lg p-2 mb-3">
                            <p className="text-xs text-gray-600 mb-1">Notes:</p>
                            <p className="text-sm">{deposit.notes}</p>
                          </div>
                        )}
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700"
                            onClick={() => {
                              setSelectedDeposit(deposit);
                              setShowVerifyDialog(true);
                            }}
                          >
                            <CheckCircle className="w-4 h-4 mr-2" />
                            Verify & Confirm
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              if (await confirmDialog({ title: 'Please confirm', body: 'Mark this deposit as unverified/pending?', tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) {
                                verifyDepositMutation.mutate({ depositId: deposit.id, verified: false });
                              }
                            }}
                          >
                            <XCircle className="w-4 h-4 mr-2" />
                            Reject
                          </Button>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-3xl font-bold text-green-600">
                          {currency} {deposit.amount?.toFixed(2)}
                        </p>
                        <Badge className="bg-orange-500 mt-2">Pending</Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="space-y-4">
          <div className="space-y-4">
            {allCollections.filter(c => c.status === 'verified').map(txn => (
              <Card key={txn.id}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-semibold">{txn.rider_name}</p>
                        <Badge className={
                          txn.collection_type === 'deposited' ? 'bg-blue-500' : 'bg-green-500'
                        }>
                          {txn.collection_type === 'deposited' ? 'Deposit' : 'Collection'}
                        </Badge>
                      </div>
                      <p className="text-sm text-gray-600">
                        {txn.order_number || 'No order reference'}
                      </p>
                      <p className="text-xs text-gray-500">
                        {new Date(txn.deposited_date || txn.collection_date || txn.created_date).toLocaleString()}
                      </p>
                      {txn.notes && (
                        <p className="text-xs text-gray-600 mt-1 italic">Note: {txn.notes}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className={`text-xl font-bold ${
                        txn.collection_type === 'deposited' ? 'text-blue-600' : 'text-green-600'
                      }`}>
                        {txn.collection_type === 'deposited' ? '-' : '+'}{currency} {txn.amount?.toFixed(2)}
                      </p>
                      <Badge className="bg-green-500 mt-1">Verified</Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Verify Deposit Dialog */}
      <Dialog open={showVerifyDialog} onOpenChange={setShowVerifyDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-green-600" />
              Verify Cash Deposit
            </DialogTitle>
            <DialogDescription>Confirm you received cash from the rider</DialogDescription>
          </DialogHeader>

          {selectedDeposit && (
            <div className="space-y-4">
              <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm text-gray-600">Rider</p>
                  <p className="font-bold">{selectedDeposit.rider_name}</p>
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-600">Deposit Amount</p>
                  <p className="text-2xl font-bold text-green-600">
                    {currency} {selectedDeposit.amount?.toFixed(2)}
                  </p>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  Deposited: {new Date(selectedDeposit.deposited_date || selectedDeposit.created_date).toLocaleString()}
                </p>
              </div>

              {selectedDeposit.notes && (
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Rider's Notes:</p>
                  <p className="text-sm">{selectedDeposit.notes}</p>
                </div>
              )}

              <div className="space-y-2">
                <Label>Verification Notes (Optional)</Label>
                <Textarea
                  value={verificationNotes}
                  onChange={(e) => setVerificationNotes(e.target.value)}
                  placeholder="Any discrepancies or notes..."
                  rows={2}
                />
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setShowVerifyDialog(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => verifyDepositMutation.mutate({ depositId: selectedDeposit.id, verified: true })}
                  disabled={verifyDepositMutation.isPending}
                  className="flex-1 bg-green-600 hover:bg-green-700"
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  {verifyDepositMutation.isPending ? 'Verifying...' : 'Verify & Confirm'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Rider Detail Dialog */}
      {selectedRider && (
        <Dialog open={!!selectedRider} onOpenChange={() => setSelectedRider(null)}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Bike className="w-5 h-5" />
                {selectedRider.name} - Cash Transactions
              </DialogTitle>
              <DialogDescription>Complete transaction history</DialogDescription>
            </DialogHeader>

            <div className="space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 gap-4">
                <Card className="bg-gradient-to-br from-green-50 to-teal-50 border-2 border-green-200">
                  <CardContent className="p-4">
                    <p className="text-sm text-gray-600 mb-1">Cash in Hand</p>
                    <p className="text-3xl font-bold text-green-600">
                      {currency} {selectedRider.cashInHand.toFixed(2)}
                    </p>
                  </CardContent>
                </Card>

                <Card className="bg-blue-50 border border-blue-200">
                  <CardContent className="p-4">
                    <p className="text-sm text-gray-600 mb-1">Total Collected</p>
                    <p className="text-2xl font-bold text-blue-600">
                      {currency} {selectedRider.totalCollected.toFixed(2)}
                    </p>
                  </CardContent>
                </Card>

                <Card className="bg-purple-50 border border-purple-200">
                  <CardContent className="p-4">
                    <p className="text-sm text-gray-600 mb-1">Verified Deposits</p>
                    <p className="text-2xl font-bold text-purple-600">
                      {currency} {selectedRider.totalDeposited.toFixed(2)}
                    </p>
                  </CardContent>
                </Card>

                <Card className="bg-orange-50 border border-orange-200">
                  <CardContent className="p-4">
                    <p className="text-sm text-gray-600 mb-1">Pending Deposits</p>
                    <p className="text-2xl font-bold text-orange-600">
                      {currency} {selectedRider.pendingDeposits.toFixed(2)}
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Transaction List */}
              <div className="space-y-2">
                <h3 className="font-semibold">All Transactions</h3>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {selectedRider.collections.map(txn => (
                    <div key={txn.id} className={`p-3 rounded-lg border ${
                      txn.collection_type === 'deposited'
                        ? txn.status === 'verified' ? 'bg-blue-50 border-blue-200' : 'bg-orange-50 border-orange-200'
                        : 'bg-green-50 border-green-200'
                    }`}>
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <p className="font-semibold text-sm">
                            {txn.collection_type === 'deposited' ? '📤 Deposit' : '💵 Cash Collected'}
                          </p>
                          <p className="text-xs text-gray-600">
                            {txn.order_number || new Date(txn.created_date).toLocaleString()}
                          </p>
                          {txn.notes && (
                            <p className="text-xs text-gray-500 mt-1">{txn.notes}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className={`text-lg font-bold ${
                            txn.collection_type === 'deposited' ? 'text-blue-600' : 'text-green-600'
                          }`}>
                            {txn.collection_type === 'deposited' ? '-' : '+'}{currency} {txn.amount?.toFixed(2)}
                          </p>
                          <Badge className={`text-xs ${
                            txn.status === 'verified' ? 'bg-green-500' :
                            txn.status === 'pending' ? 'bg-orange-500' : 'bg-gray-500'
                          }`}>
                            {txn.status}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}