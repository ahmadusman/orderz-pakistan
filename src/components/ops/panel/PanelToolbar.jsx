import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { CancelSection, IssueSection, HistoryTimeline, PrintSection } from '@/components/orders/OrderActionsDialog';
import WhatsAppManualAction from '@/components/ops/WhatsAppManualAction';
import { History as HistoryIcon, Printer, MoreHorizontal, XCircle, AlertTriangle } from 'lucide-react';

// The panel's ONE toolbar row, spanning the full panel width: Send update on
// WhatsApp · Cancel order (a visible outline button, only when cancellable —
// never buried in a menu) · History · Print · overflow (⋯) holding Report an
// issue (opens a small dialog — never an inline form expanded on every order).
// History/Print content toggles below the row.
export default function PanelToolbar({
  order, vendor, standalone = false,
  whatsappConfig, trackingUrl, onWhatsAppOpened,
  onIssueAction, issuePending = false,
  refunds = [], issues = [],
  cancelAvailable,
}) {
  const [showHistory, setShowHistory] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [dialog, setDialog] = useState(null); // 'cancel' | 'issue' | null

  const doAction = (payload) => {
    onIssueAction(payload);
    setDialog(null);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-t border-vd-divider pt-3">
        <WhatsAppManualAction
          order={order}
          vendor={vendor}
          config={whatsappConfig}
          trackingUrl={trackingUrl}
          onOpened={onWhatsAppOpened}
        />
        {/* Cancel order — a visible action, never buried in the overflow menu.
            An unpaid order (including one awaiting a failed online payment) is
            exactly the thing a vendor needs one click to kill. */}
        {cancelAvailable && (
          <Button size="sm" variant="outline" onClick={() => setDialog('cancel')} className="rounded-vd-control text-vd-danger hover:text-vd-danger">
            <XCircle className="mr-1.5 h-3.5 w-3.5" />Cancel order
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => { setShowHistory((v) => !v); setShowPrint(false); }} className="rounded-vd-control">
          <HistoryIcon className="mr-1.5 h-3.5 w-3.5" />History
        </Button>
        <Button size="sm" variant="outline" onClick={() => { setShowPrint((v) => !v); setShowHistory(false); }} className="rounded-vd-control">
          <Printer className="mr-1.5 h-3.5 w-3.5" />Print
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" aria-label="More actions" className="rounded-vd-control">
              <MoreHorizontal className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setDialog('issue')}>
              <AlertTriangle className="mr-2 h-4 w-4" />Report an issue
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {showHistory && (
        <div className="vd-card mt-3 p-4"><HistoryTimeline order={order} refunds={refunds} issues={issues} /></div>
      )}
      {showPrint && (
        <div className="vd-card mt-3 p-4"><PrintSection order={order} vendor={vendor} standalone={standalone} /></div>
      )}

      {/* Cancel — only reachable when the order is cancellable */}
      <Dialog open={dialog === 'cancel'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel order #{order?.order_number}</DialogTitle>
            <DialogDescription>A reason is required. Inventory is restored and the customer is notified.</DialogDescription>
          </DialogHeader>
          <CancelSection order={order} onAction={doAction} pending={issuePending} />
        </DialogContent>
      </Dialog>

      {/* Report an issue — a small dialog, never an inline form */}
      <Dialog open={dialog === 'issue'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Report an issue on #{order?.order_number}</DialogTitle>
            <DialogDescription>Record a problem that did not result in a refund. Feeds the Issues report.</DialogDescription>
          </DialogHeader>
          <IssueSection order={order} onAction={doAction} pending={issuePending} />
        </DialogContent>
      </Dialog>
    </>
  );
}