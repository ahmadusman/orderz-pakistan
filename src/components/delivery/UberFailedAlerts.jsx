import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, RotateCcw, XCircle } from 'lucide-react';

// One-tap failure resolution for Uber dispatches that failed. Each alert offers
// the two agreed paths; both run through the canonical refund path in the
// backend, so they appear in reports and reconcile at Day End.
export default function UberFailedAlerts({ failures, currency = '', onResolve, pending }) {
  if (!failures.length) return null;
  return (
    <Card className="border-red-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-red-700">
          <AlertTriangle className="w-5 h-5" />
          Uber Dispatch Failures ({failures.length})
        </CardTitle>
        <CardDescription>
          A courier delivery failed. Choose how to make it right — every option refunds through the standard refund flow and notifies the customer.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {failures.map((d) => {
          const cancelledFee = Number(d.partner_cancellation_fee) || 0;
          return (
            <div key={d.id} className="border border-red-200 rounded-lg p-4 bg-red-50/50">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-[220px]">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold">Order #{d.order_number || d.order_id?.slice(0, 8)}</span>
                    <Badge className="bg-red-500">Dispatch failed</Badge>
                  </div>
                  <p className="text-sm text-gray-700">{d.error_message || 'The Uber delivery was cancelled.'}</p>
                  {cancelledFee > 0 && (
                    <p className="text-xs text-red-700 mt-1 font-medium">
                      Uber billed you {(d.fee_currency || currency).toUpperCase()} {cancelledFee.toFixed(2)} for the cancelled dispatch.
                    </p>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Button
                    size="sm"
                    disabled={pending}
                    onClick={() => onResolve(d, 'fee_refund_pickup')}
                    title="Refund the delivery fee and switch the order to pickup"
                  >
                    <RotateCcw className="w-4 h-4 mr-1.5" />
                    Refund delivery fee → Pickup
                  </Button>
                  <Button
                    size="sm" variant="destructive"
                    disabled={pending}
                    onClick={() => onResolve(d, 'refund_cancel')}
                    title="Refund the whole order and cancel it"
                  >
                    <XCircle className="w-4 h-4 mr-1.5" />
                    Refund &amp; cancel
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}