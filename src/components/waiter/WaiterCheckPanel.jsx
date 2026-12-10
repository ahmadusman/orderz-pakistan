import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ShoppingCart, Send, Trash2, Minus, Plus, X, Grid, Receipt, AlertCircle, WifiOff,
} from 'lucide-react';

// The check view for one table: the fired rounds grouped by send time (so a
// waiter always sees what is with the kitchen vs. still in their hand), void
// buttons per line, and the new-round cart at the bottom.
export default function WaiterCheckPanel({
  table,
  check,
  cart,
  cartTotal,
  currency,
  note,
  onNoteChange,
  onSend,
  sending,
  onVoid,
  onQtyChange,
  onRemoveLine,
  onClearCart,
  onConfirm,
  confirming,
  isOnline,
  queuedCount,
}) {
  const [voidLine, setVoidLine] = useState(null);
  const [reason, setReason] = useState('');

  const money = (v) => `${currency} ${(Number(v) || 0).toFixed(2)}`;

  // Group fired lines into rounds by their fired_at timestamp.
  const rounds = [];
  const voidedById = {};
  (check?.voided_lines || []).forEach((v) => { voidedById[v.line_id] = v; });
  (check?.items || []).forEach((line) => {
    const key = line.fired_at || 'sent';
    let round = rounds.find((r) => r.key === key);
    if (!round) {
      round = { key, at: line.fired_at, lines: [] };
      rounds.push(round);
    }
    round.lines.push(line);
  });

  const confirmVoid = () => {
    onVoid(voidLine.line_id, reason.trim());
    setVoidLine(null);
    setReason('');
  };

  return (
    <Card className="sticky top-6">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5" />
            {table ? `Table ${table.table_number}` : 'Current Order'}
          </span>
          {table && (
            <Badge className="bg-blue-600">
              T{table.table_number}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!table && (
          <div className="text-center py-8 text-gray-500">
            <Grid className="w-12 h-12 mx-auto mb-2 text-gray-300" />
            <p className="text-sm">Select a table to start</p>
          </div>
        )}

        {table && (
          <>
            {/* Open check — fired rounds */}
            {check && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b pb-2">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-gray-500" />
                    <span className="font-semibold text-sm">
                      Check {check.order_number}
                    </span>
                    <Badge variant="secondary" className="text-xs">
                      {check.status}
                    </Badge>
                  </div>
                  <span className="font-bold text-sm">{money(check.total_amount)}</span>
                </div>

                {/* Held guest QR first order: nothing has fired to the kitchen
                    until a waiter confirms it at the table. */}
                {check.awaiting_confirmation && (
                  <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                    <span className="flex-1 font-semibold">
                      Guest QR order — waiting for your confirmation before the kitchen starts.
                    </span>
                    <Button
                      size="sm"
                      className="h-7 bg-amber-600 hover:bg-amber-700 text-white shrink-0"
                      onClick={onConfirm}
                      disabled={confirming || !isOnline}
                    >
                      {confirming ? 'Confirming…' : 'Confirm'}
                    </Button>
                  </div>
                )}

                {rounds.map((round, idx) => (
                  <div key={round.key} className="space-y-2">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                      Round {idx + 1}
                      {round.at && ` · sent ${new Date(round.at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`}
                      {!round.at && check.awaiting_confirmation && ' · held — not sent yet'}
                    </p>
                    {round.lines.map((line) => {
                      const voidInfo = voidedById[line.line_id];
                      return (
                        <div key={line.line_id || line.name} className={`p-2 rounded-lg ${voidInfo ? 'bg-red-50' : 'bg-gray-50'}`}>
                          <div className="flex items-start justify-between gap-2">
                            <div className={`flex-1 ${voidInfo ? 'line-through text-red-600' : ''}`}>
                              <div className="font-medium text-sm">
                                <span className="font-bold mr-1">{line.quantity}×</span>
                                {line.name}
                              </div>
                              {line.variation && <div className="text-xs text-gray-600">Size: {line.variation}</div>}
                              {(line.addons || []).length > 0 && (
                                <div className="text-xs text-gray-600">{line.addons.join(', ')}</div>
                              )}
                              {(line.customizations || []).length > 0 && (
                                <div className="text-xs text-gray-600">
                                  {line.customizations.map((c) => `${c.group}: ${c.option}`).join(', ')}
                                </div>
                              )}
                              {voidInfo && (
                                <div className="text-xs font-bold text-red-600 uppercase mt-1">
                                  ⚠ Voided{voidInfo.reason ? ` — ${voidInfo.reason}` : ''}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span className={`font-bold text-sm ${voidInfo ? 'text-red-600 line-through' : ''}`}>
                                {money(line.subtotal)}
                              </span>
                              {!voidInfo && isOnline && (
                                <button
                                  className="text-[11px] font-semibold text-red-600 hover:underline"
                                  onClick={() => setVoidLine(line)}
                                >
                                  Void
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}

                {check.notes && (
                  <div className="text-xs bg-yellow-50 text-yellow-800 rounded-lg p-2 border border-yellow-200">
                    <strong>Note:</strong> {check.notes}
                  </div>
                )}
              </div>
            )}

            {/* New round — in the waiter's hand, not sent yet */}
            <div className="space-y-2 border-t pt-3">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                New round (not sent yet)
              </p>
              {cart.length === 0 ? (
                <div className="text-center py-4 text-gray-500">
                  <ShoppingCart className="w-8 h-8 mx-auto mb-1 text-gray-300" />
                  <p className="text-xs">Add items from the menu</p>
                </div>
              ) : (
                <>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {cart.map((item) => (
                      <div key={item.id} className="p-2 bg-blue-50 rounded-lg flex items-start justify-between gap-2">
                        <div className="flex-1">
                          <div className="font-medium text-sm">{item.name}</div>
                          {item.variation && <div className="text-xs text-gray-600">Size: {item.variation.name}</div>}
                          {item.selections?.length > 0 && (
                            <div className="text-xs text-gray-600 mt-0.5">
                              {item.selections.map((s) => (s.group ? `${s.group}: ${s.name}` : s.name)).join(', ')}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button variant="outline" size="sm" className="h-7 w-7 p-0" onClick={() => (item.quantity === 1 ? onRemoveLine(item.id) : onQtyChange(item.id, -1))}>
                            {item.quantity === 1 ? <Trash2 className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                          </Button>
                          <span className="font-bold w-6 text-center">{item.quantity}</span>
                          <Button variant="outline" size="sm" className="h-7 w-7 p-0" onClick={() => onQtyChange(item.id, 1)}>
                            <Plus className="w-3 h-3" />
                          </Button>
                          <span className="font-bold text-blue-600 w-16 text-right text-sm">
                            {money(item.total)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <Input
                    value={note}
                    onChange={(e) => onNoteChange(e.target.value)}
                    placeholder="Note for the kitchen (optional)"
                    className="text-sm"
                  />

                  <div className="flex justify-between text-sm border-t pt-2">
                    <span>Round total</span>
                    <span className="font-semibold">{money(cartTotal)}</span>
                  </div>
                  {check && (
                    <div className="flex justify-between text-sm">
                      <span>Check total</span>
                      <span className="font-bold text-blue-600">{money(check.total_amount)}</span>
                    </div>
                  )}

                  <Button
                    onClick={onSend}
                    disabled={sending || cart.length === 0}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                    size="lg"
                  >
                    {sending ? 'Sending...' : (
                      <>
                        <Send className="w-4 h-4 mr-2" />
                        {check ? 'Send round to kitchen' : 'Open check & send'}
                        {!isOnline && ' (queued offline)'}
                      </>
                    )}
                  </Button>
                  <Button onClick={onClearCart} variant="outline" className="w-full">
                    <X className="w-4 h-4 mr-2" />
                    Clear
                  </Button>
                </>
              )}
            </div>

            {!isOnline && (
              <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                <WifiOff className="w-4 h-4" />
                Offline. {queuedCount > 0 ? `${queuedCount} round(s) queued — they send when connection returns. ` : ''}Voids need a connection.
              </div>
            )}
            {!isOnline && queuedCount === 0 && cart.length === 0 && check && (
              <p className="text-xs text-gray-400 text-center">Voids are disabled while offline.</p>
            )}
          </>
        )}
      </CardContent>

      {/* Void reason dialog — the reason is what the kitchen and the log see */}
      <Dialog open={!!voidLine} onOpenChange={(o) => !o && setVoidLine(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-600" />
              Void line
            </DialogTitle>
            <DialogDescription>
              {voidLine && (
                <span>
                  {voidLine.quantity}× {voidLine.name} — {money(voidLine.subtotal)}
                </span>
              )}
              . The kitchen will be shown this void.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (e.g. guest changed mind)"
            autoFocus
          />
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setVoidLine(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmVoid}>Void</Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}