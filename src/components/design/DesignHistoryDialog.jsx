import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { History, RotateCcw } from 'lucide-react';
import { loadDesignHistory } from '@/lib/designHistory';

// Shows the last 5 published design versions for this vendor. Restoring loads
// a version into the draft (NOT published) so the vendor reviews it first.
export default function DesignHistoryDialog({ open, vendorId, onClose, onRestore }) {
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (open) setHistory(loadDesignHistory(vendorId));
  }, [open, vendorId]);

  const formatDate = (ts) => {
    try { return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch { return ''; }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><History className="w-5 h-5" />Design History</DialogTitle>
          <DialogDescription>Your last 5 published designs. Restoring loads one into the preview to review — publish to make it live.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto space-y-3 py-2">
          {history.length === 0 && (
            <div className="text-center text-sm text-muted-foreground py-8">No published versions yet.</div>
          )}
          {[...history].reverse().map((entry) => (
            <div key={entry.ts} className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{formatDate(entry.ts)}</p>
                <div className="mt-1.5 flex gap-1.5">
                  {(entry.swatches || []).slice(0, 6).map((c, i) => (
                    <span key={i} className="w-5 h-5 rounded border border-gray-200" style={{ backgroundColor: c }} />
                  ))}
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => onRestore(entry)}>
                <RotateCcw className="w-4 h-4 mr-1" />Restore
              </Button>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}