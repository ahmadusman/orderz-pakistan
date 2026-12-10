import { confirmDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Gift, Plus, Search, Ticket, BarChart3, Copy, Check, Ban, Eye } from 'lucide-react';
import GiftCardRevealDialog from '@/components/giftcard/GiftCardRevealDialog';
import GiftCardCreateDialog from '@/components/giftcard/GiftCardCreateDialog';
import GiftCardRedeemDialog from '@/components/giftcard/GiftCardRedeemDialog';
import GiftCardDisplay from '@/components/giftcard/GiftCardDisplay';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';

export default function GiftCardManagement() {
  const [showCreate, setShowCreate] = useState(false);
  const [showRedeem, setShowRedeem] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [copiedCode, setCopiedCode] = useState(null);
  // Codes are masked by default; revealing is a manager-authorized, audit-logged
  // backend action (revealGiftCardCode). `revealedCodes` holds cards revealed
  // this session; `revealCard` is the card currently asking for authorization.
  const [revealedCodes, setRevealedCodes] = useState(() => new Set());
  const [revealCard, setRevealCard] = useState(null);
  const queryClient = useQueryClient();

  // Effective vendor (session vendor, or impersonated vendor under admin view)
  // — never base44.auth.me(), which would load the admin's gift cards.
  const { effectiveUser: user, isLoading: resolvingVendor } = useEffectiveVendor();

  const { data: giftCards = [], isLoading } = useQuery({
    queryKey: ['gift-cards', user?.id],
    queryFn: () => base44.entities.GiftCard.filter({ vendor_id: user.id }, '-created_date', 200),
    enabled: !!user?.id,
    staleTime: 1 * 60 * 1000,
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['gift-card-transactions', user?.id],
    queryFn: () => base44.entities.GiftCardTransaction.filter({ vendor_id: user.id }, '-created_date', 100),
    enabled: !!user?.id,
    staleTime: 1 * 60 * 1000,
  });

  const cancelMutation = useMutation({
    mutationFn: (cardId) => base44.entities.GiftCard.update(cardId, { status: 'cancelled' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['gift-cards'] })
  });

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-10 h-10 border-4 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const currency = user.vendor_currency || 'USD';

  const filteredCards = giftCards.filter(card => {
    const matchSearch = !searchQuery ||
      card.code?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      card.customer_name?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus = statusFilter === 'all' || card.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const stats = {
    total: giftCards.length,
    active: giftCards.filter(c => c.status === 'active').length,
    totalOutstanding: giftCards.filter(c => c.status === 'active').reduce((s, c) => s + (c.current_balance || 0), 0),
    totalIssued: giftCards.reduce((s, c) => s + (c.initial_balance || 0), 0),
    totalRedeemed: transactions.filter(t => t.transaction_type === 'redemption').reduce((s, t) => s + (t.amount || 0), 0),
  };

  const handleCopyCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Gift className="w-7 h-7 text-purple-600" />
              Gift Cards
            </h1>
            <p className="text-sm text-gray-500 mt-1">Generate and manage gift cards for your customers</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => setShowRedeem(true)} variant="outline" className="border-green-600 text-green-600 hover:bg-green-50">
              <Ticket className="w-4 h-4 mr-2" />
              Redeem Card
            </Button>
            <Button onClick={() => setShowCreate(true)} className="bg-purple-600 hover:bg-purple-700">
              <Plus className="w-4 h-4 mr-2" />
              Generate Gift Card
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-purple-600 mb-1"><Gift className="w-4 h-4" /><span className="text-xs font-medium text-gray-500">Total Cards</span></div>
              <p className="text-2xl font-bold">{stats.total}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-green-600 mb-1"><Check className="w-4 h-4" /><span className="text-xs font-medium text-gray-500">Active Cards</span></div>
              <p className="text-2xl font-bold">{stats.active}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-blue-600 mb-1"><BarChart3 className="w-4 h-4" /><span className="text-xs font-medium text-gray-500">Outstanding</span></div>
              <p className="text-2xl font-bold">{currency} {stats.totalOutstanding.toFixed(2)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-amber-600 mb-1"><Ticket className="w-4 h-4" /><span className="text-xs font-medium text-gray-500">Total Redeemed</span></div>
              <p className="text-2xl font-bold">{currency} {stats.totalRedeemed.toFixed(2)}</p>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="cards">
          <TabsList className="mb-4">
            <TabsTrigger value="cards">Gift Cards</TabsTrigger>
            <TabsTrigger value="transactions">Transactions</TabsTrigger>
          </TabsList>

          <TabsContent value="cards">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  placeholder="Search by code or customer name..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              <div className="flex gap-1">
                {['all', 'active', 'used', 'expired', 'cancelled'].map(s => (
                  <Button
                    key={s}
                    variant={statusFilter === s ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setStatusFilter(s)}
                    className={statusFilter === s ? 'bg-purple-600 hover:bg-purple-700' : ''}
                  >
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </Button>
                ))}
              </div>
            </div>

            {/* Card Grid */}
            {isLoading ? (
              <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin" /></div>
            ) : filteredCards.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Gift className="w-12 h-12 mx-auto text-gray-300 mb-3" />
                  <p className="text-gray-500 mb-3">No gift cards found</p>
                  <Button onClick={() => setShowCreate(true)} className="bg-purple-600 hover:bg-purple-700">
                    <Plus className="w-4 h-4 mr-2" /> Generate Your First Gift Card
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredCards.map(card => (
                  <div key={card.id} className="space-y-2">
                    <GiftCardDisplay card={card} currency={currency} revealed={revealedCodes.has(card.id)} />
                    <div className="flex gap-2">
                      {revealedCodes.has(card.id) ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => handleCopyCode(card.code)}
                        >
                          {copiedCode === card.code ? <><Check className="w-3 h-3 mr-1" /> Copied</> : <><Copy className="w-3 h-3 mr-1" /> Copy Code</>}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => setRevealCard(card)}
                        >
                          <Eye className="w-3 h-3 mr-1" /> Reveal Code
                        </Button>
                      )}
                      {card.status === 'active' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600 hover:bg-red-50"
                          onClick={async () => {
                            if (await confirmDialog({ title: 'Delete?', body: 'Cancel this gift card? The remaining balance will be voided.', tone: 'danger', confirmLabel: 'Cancel card', cancelLabel: 'Cancel' })) {
                              cancelMutation.mutate(card.id);
                            }
                          }}
                        >
                          <Ban className="w-3 h-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="transactions">
            <Card>
              <CardContent className="p-0">
                {transactions.length === 0 ? (
                  <div className="py-12 text-center">
                    <Ticket className="w-12 h-12 mx-auto text-gray-300 mb-3" />
                    <p className="text-gray-500">No transactions yet</p>
                  </div>
                ) : (
                  <div className="divide-y">
                    {transactions.map(tx => (
                      <div key={tx.id} className="flex items-center justify-between p-4 hover:bg-gray-50">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                            tx.transaction_type === 'issuance' ? 'bg-purple-100 text-purple-600' :
                            tx.transaction_type === 'redemption' ? 'bg-green-100 text-green-600' :
                            tx.transaction_type === 'refund' ? 'bg-blue-100 text-blue-600' :
                            'bg-gray-100 text-gray-600'
                          }`}>
                            {tx.transaction_type === 'issuance' ? <Plus className="w-5 h-5" /> :
                             tx.transaction_type === 'redemption' ? <Ticket className="w-5 h-5" /> :
                             <BarChart3 className="w-5 h-5" />}
                          </div>
                          <div>
                            <p className="font-medium text-sm">
                              <span className="font-mono">•••••••• {tx.gift_card_code?.slice(-4)}</span>
                              <Badge className="ml-2 text-xs" variant="outline">{tx.transaction_type}</Badge>
                            </p>
                            <p className="text-xs text-gray-500">
                              {tx.customer_name || '—'} {tx.order_number ? `• Order: ${tx.order_number}` : ''}
                            </p>
                            <p className="text-xs text-gray-400">
                              {new Date(tx.created_date).toLocaleString()} • By {tx.processed_by || '—'}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`font-semibold ${tx.transaction_type === 'refund' ? 'text-blue-600' : tx.transaction_type === 'issuance' ? 'text-purple-600' : 'text-green-600'}`}>
                            {tx.transaction_type === 'refund' ? '+' : tx.transaction_type === 'issuance' ? '+' : '-'}{currency} {tx.amount?.toFixed(2)}
                          </p>
                          <p className="text-xs text-gray-500">Bal: {currency} {tx.balance_after?.toFixed(2)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <GiftCardRevealDialog
        card={revealCard}
        open={!!revealCard}
        onClose={() => setRevealCard(null)}
        onRevealed={(cardId) => {
          setRevealedCodes((prev) => new Set(prev).add(cardId));
        }}
      />
      <GiftCardCreateDialog open={showCreate} onClose={() => setShowCreate(false)} currency={currency} />
      <GiftCardRedeemDialog
        open={showRedeem}
        onClose={() => setShowRedeem(false)}
        currency={currency}
        onRedeemed={() => {
          queryClient.invalidateQueries({ queryKey: ['gift-cards'] });
          queryClient.invalidateQueries({ queryKey: ['gift-card-transactions'] });
        }}
      />
    </div>
  );
}