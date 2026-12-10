import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ExternalLink, Loader2 } from 'lucide-react';

// The customer's receipt lives in PRIVATE storage: the stored value is a
// file_uri, not a URL. A short-lived signed URL is minted only when the vendor
// opens it, so a screenshot of someone's bank app is never world-readable.
export default function PaymentProofDialog({ open, onClose, proof, orderNumber }) {
  const [url, setUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const fileUri = proof?.file_uri || '';
  const fileName = proof?.file_name || '';
  const isPdf = /\.pdf$/i.test(fileName);

  useEffect(() => {
    if (!open || !fileUri) return;
    let cancelled = false;
    setLoading(true);
    setUrl(null);
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: fileUri })
      .then((res) => { if (!cancelled) setUrl(res?.signed_url || null); })
      .catch(() => { if (!cancelled) setUrl(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, fileUri]);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose?.(); }}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Payment receipt — #{orderNumber}</DialogTitle>
        <DialogDescription className="text-xs">
          The customer's screenshot. Verify the amount and reference against your bank or wallet.
        </DialogDescription>
        <div className="mt-3 space-y-3">
          {loading && (
            <div className="flex items-center justify-center py-10 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin mr-2" /> Opening receipt…
            </div>
          )}
          {!loading && !url && (
            <p className="text-sm text-gray-600">The receipt could not be opened. Please try again.</p>
          )}
          {!loading && url && !isPdf && (
            <img src={url} alt="Payment receipt" className="w-full rounded-lg border border-gray-200" />
          )}
          {!loading && url && (
            <Button asChild variant="outline" className="w-full">
              <a href={url} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
                {isPdf ? 'Open receipt (PDF)' : 'Open full size'}
              </a>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}