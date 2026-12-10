import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, Truck, ExternalLink, XCircle, Ban, CheckCircle2 } from 'lucide-react';

const STATUS_STYLE = {
  quote_received: 'bg-gray-400',
  dispatched: 'bg-blue-500',
  driver_assigned: 'bg-indigo-500',
  picked_up: 'bg-cyan-600',
  in_transit: 'bg-teal-600',
  delivered: 'bg-green-600',
  cancelled: 'bg-gray-500',
  failed: 'bg-red-500',
};

const ACTIVE = ['dispatched', 'driver_assigned', 'picked_up', 'in_transit'];

export default function UberDispatchList({ dispatches, currency = '', onDispatchCancel, onSync, pending }) {
  const active = dispatches.filter((d) => ACTIVE.includes(d.status));
  const done = dispatches.filter((d) => !ACTIVE.includes(d.status));

  const renderRow = (d, isActive) => (
    <div key={d.id} className="border rounded-lg p-3 flex flex-wrap items-start justify-between gap-3">
      <div className="flex-1 min-w-[220px]">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className="font-medium text-sm">Order #{d.order_number || '—'}</span>
          <Badge className={STATUS_STYLE[d.status] || 'bg-gray-400'}>{d.status.replace(/_/g, ' ')}</Badge>
          {d.resolution && d.resolution !== 'none' && (
            <Badge variant="outline" className="text-xs">
              {d.resolution === 'fee_refunded_pickup' ? 'Fee refunded → pickup' : 'Refunded & cancelled'}
            </Badge>
          )}
        </div>
        <p className="text-xs text-gray-500">{d.dropoff_address}</p>
        <div className="text-xs text-gray-600 mt-1 space-x-3 flex flex-wrap">
          {d.driver_info?.name && (
            <span><Truck className="w-3 h-3 inline mr-1" />{d.driver_info.name}{d.driver_info.vehicle_type ? ` · ${d.driver_info.vehicle_type}` : ''}</span>
          )}
          {Number(d.partner_fee) > 0 && (
            <span>Uber fee: {(d.fee_currency || currency).toUpperCase()} {Number(d.partner_fee).toFixed(2)}</span>
          )}
          {Number(d.partner_cancellation_fee) > 0 && (
            <span className="text-red-600">Cancellation billed: {(d.fee_currency || currency).toUpperCase()} {Number(d.partner_cancellation_fee).toFixed(2)}</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {d.tracking_url && (
          <a href={d.tracking_url} target="_blank" rel="noopener noreferrer">
            <Button size="sm" variant="outline"><ExternalLink className="w-3.5 h-3.5 mr-1.5" />Track</Button>
          </a>
        )}
        {isActive && (
          <>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => onSync(d)} title="Pull the latest status from Uber">
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => onDispatchCancel(d)} title="Cancel the Uber delivery">
              <Ban className="w-3.5 h-3.5 mr-1.5" />Cancel
            </Button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Uber Dispatches</CardTitle>
        <CardDescription>Live courier deliveries and their history, including what Uber bills you</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div>
          <h4 className="text-sm font-semibold text-gray-700 mb-2">Active</h4>
          {active.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">No active Uber deliveries right now.</p>
          ) : (
            <div className="space-y-3">{active.map((d) => renderRow(d, true))}</div>
          )}
        </div>
        <div>
          <h4 className="text-sm font-semibold text-gray-700 mb-2">Completed</h4>
          {done.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">No completed dispatches yet.</p>
          ) : (
            <div className="space-y-3">{done.map((d) => renderRow(d, false))}</div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}