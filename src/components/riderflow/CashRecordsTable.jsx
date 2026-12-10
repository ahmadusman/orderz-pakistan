import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Wallet, TrendingUp, Banknote, Calendar } from 'lucide-react';

export default function CashRecordsTable({ summary, rider, currency }) {
  if (!summary) {
    return (
      <div className="text-center py-12 text-gray-400">
        <Wallet className="w-12 h-12 mx-auto mb-4 opacity-20" />
        <p>Select a rider to view cash records</p>
      </div>
    );
  }

  const periods = [
    { key: 'all_time', label: 'All-Time', icon: TrendingUp, color: 'text-blue-600', bg: 'bg-blue-50' },
    { key: 'daily', label: 'Today', icon: Calendar, color: 'text-green-600', bg: 'bg-green-50' },
    { key: 'weekly', label: 'This Week', icon: Calendar, color: 'text-purple-600', bg: 'bg-purple-50' },
  ];

  const recent = summary.recent_transactions || [];

  return (
    <div className="space-y-4">
      {/* Rider header */}
      <Card className="bg-gradient-to-r from-amber-50 to-teal-50">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold">{rider?.name}</h3>
              <p className="text-sm text-gray-500">Cash flow breakdown</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500">Cash In Hand</p>
              <p className="text-2xl font-bold text-amber-600">{currency} {(summary.rider?.cash_in_hand || 0).toFixed(2)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Period summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {periods.map(period => {
          const data = summary[period.key] || {};
          const Icon = period.icon;
          return (
            <Card key={period.key}>
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium">{period.label}</CardTitle>
                <div className={`p-2 rounded-lg ${period.bg}`}>
                  <Icon className={`w-4 h-4 ${period.color}`} />
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Collected:</span>
                  <span className="font-semibold text-green-600">{currency} {(data.collected || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Deposited:</span>
                  <span className="font-semibold text-teal-600">{currency} {(data.deposited || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xs text-gray-400 pt-1 border-t">
                  <span>Transactions:</span>
                  <span>{data.transactions || 0}</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Recent transactions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Transactions</CardTitle>
          <CardDescription>Last 20 cash movements</CardDescription>
        </CardHeader>
        <CardContent>
          {recent.length === 0 ? (
            <p className="text-center py-8 text-gray-400">No transactions yet</p>
          ) : (
            <div className="space-y-2">
              {recent.map((tx) => {
                const isCollected = tx.collection_type === 'cash_collected';
                const isDeposited = tx.collection_type === 'deposited';
                return (
                  <div key={tx.id} className="flex items-center justify-between border-b last:border-0 pb-2 last:pb-0">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${isCollected ? 'bg-green-50' : 'bg-teal-50'}`}>
                        {isCollected ? <TrendingUp className="w-4 h-4 text-green-600" /> : <Banknote className="w-4 h-4 text-teal-600" />}
                      </div>
                      <div>
                        <p className="text-sm font-medium">
                          {isCollected ? 'Cash Collected' : isDeposited ? 'Cash Deposited' : 'Adjustment'}
                        </p>
                        <p className="text-xs text-gray-400">
                          {tx.order_number ? `Order #${tx.order_number}` : 'Deposit'} · {new Date(tx.collection_date || tx.deposited_date || tx.created_date).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`text-sm font-bold ${isCollected ? 'text-green-600' : 'text-teal-600'}`}>
                        {isCollected ? '+' : '−'} {currency} {(tx.amount || 0).toFixed(2)}
                      </p>
                      <Badge variant="outline" className="text-xs">{tx.status}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}