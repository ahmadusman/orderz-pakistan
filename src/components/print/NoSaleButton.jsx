import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Lock } from 'lucide-react';
import { kickAutoDrawer } from '@/lib/thermalPrint';

// Manual "No Sale" drawer-open for making change or correcting a mistake.
// Only renders when the vendor has a network printer with a cash drawer.
// Every No Sale is recorded in Cash Management as a loss-prevention signal.
export default function NoSaleButton({ user, variant = 'ghost', size = 'sm' }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);

  const { data: printers = [] } = useQuery({
    queryKey: ['nosale-printers', user?.id],
    queryFn: () => base44.entities.Printer.filter({ vendor_id: user.id, is_active: true }),
    enabled: !!user?.id, staleTime: 60 * 1000,
  });
  const { data: settingsList = [] } = useQuery({
    queryKey: ['nosale-settings', user?.id],
    queryFn: () => base44.entities.PrintSettings.filter({ vendor_id: user.id }),
    enabled: !!user?.id, staleTime: 60 * 1000,
  });

  const hasDrawer = printers.some((p) => p.cash_drawer && p.connection === 'network');
  if (!hasDrawer) return null;

  const settings = settingsList[0] || {};
  const allowed = settings.nosale_allowed_roles && settings.nosale_allowed_roles.length ? settings.nosale_allowed_roles : ['admin'];
  const permitted = allowed.includes(user.role) || user.role === 'admin';
  const requirePin = settings.drawer_require_pin_nosale === true;

  const handleKick = async () => {
    if (!permitted) return toast.error('Not permitted — ask an owner/manager.');
    if (requirePin && !pin.trim()) return toast.error('PIN required');
    setBusy(true);
    try {
      const res = await kickAutoDrawer('nosale', reason.trim(), null);
      const anySent = (res?.results || []).some((r) => r.sent);
      if (res?.error) toast.error(res.error);
      else if (anySent) toast.success('Drawer command sent');
      else toast.error('Drawer offline — could not send');
      setOpen(false); setReason(''); setPin('');
    } catch (e) { toast.error(e.message || 'Drawer command failed'); }
    finally { setBusy(false); }
  };

  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)} className="gap-2">
        <Lock className="w-4 h-4" /> No Sale
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Lock className="w-4 h-4" /> No Sale — open drawer</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-xs text-gray-500">Opens the cash drawer for making change or correcting a mistake. This is recorded with your name and timestamp in Cash Management.</p>
            {requirePin && (
              <div className="space-y-1">
                <Label>Staff PIN</Label>
                <Input type="password" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Enter PIN" />
              </div>
            )}
            <div className="space-y-1">
              <Label>Reason (optional)</Label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Making change / correction…" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleKick} disabled={busy}>{busy ? 'Sending…' : 'Open drawer'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}