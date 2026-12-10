import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Truck, Wallet, Banknote } from 'lucide-react';

export default function RiderFlowStats({ riders, activeDeliveries, totalCashInHand, totalDepositedToday, currency }) {
  const onDeliveryRiders = riders.filter(r => r.current_status === 'on_delivery').length;

  const stats = [
    { label: 'Total Riders', value: riders.length, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'On Delivery', value: onDeliveryRiders, icon: Truck, color: 'text-green-600', bg: 'bg-green-50' },
    { label: 'Active Deliveries', value: activeDeliveries, icon: Truck, color: 'text-amber-600', bg: 'bg-amber-50' },
    { label: 'Cash In Hand (All)', value: `${currency} ${totalCashInHand.toFixed(2)}`, icon: Wallet, color: 'text-purple-600', bg: 'bg-purple-50' },
    { label: 'Deposited Today', value: `${currency} ${totalDepositedToday.toFixed(2)}`, icon: Banknote, color: 'text-teal-600', bg: 'bg-teal-50' },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
      {stats.map((stat) => (
        <Card key={stat.label}>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-gray-500">{stat.label}</CardTitle>
            <div className={`p-2 rounded-lg ${stat.bg}`}>
              <stat.icon className={`w-4 h-4 ${stat.color}`} />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">{stat.value}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}