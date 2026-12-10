import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Printer, Wifi, Globe, Bluetooth, Usb, CheckCircle } from 'lucide-react';
import { testConnection, kickDrawer } from '@/lib/thermalPrint';
import { getBridgeSupport, pairDevice, sendTestPrint } from '@/lib/printBridge';

const ROLES = [
  { key: 'kitchen', label: 'Kitchen ticket' },
  { key: 'receipt', label: 'Customer receipt' },
  { key: 'rider', label: 'Rider slip' },
];

export default function PrinterDialog({ open, onOpenChange, user, printer, onSaved }) {
  const [form, setForm] = useState(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [drawerBusy, setDrawerBusy] = useState(false);
  const [showPulse, setShowPulse] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [testingDevice, setTestingDevice] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTestResult(null);
    setForm(printer ? { ...printer } : {
      name: '', connection: 'browser', ip: '', port: 9100, paper_width: '80mm',
      char_mode: 'text', roles: ['kitchen', 'receipt'], copies: 1,
      cash_drawer: false, drawer_pin: 'pin2', drawer_pulse_on: 25, drawer_pulse_off: 250,
      cash_drawer_on_cash_only: true, is_active: true,
    });
  }, [open, printer]);

  if (!form) return null;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggleRole = (k) => set('roles', form.roles.includes(k) ? form.roles.filter((r) => r !== k) : [...form.roles, k]);

  const handleTest = async () => {
    setTesting(true); setTestResult(null);
    try {
      const res = await testConnection(form.ip, form.port);
      setTestResult(res);
      if (res.reachable) toast.success('Printer reachable');
      else toast.error(res.error || 'Unreachable');
    } finally { setTesting(false); }
  };

  const handleTestDrawer = async () => {
    if (!form.id) return toast.error('Save the printer first');
    setDrawerBusy(true);
    try {
      const res = await kickDrawer(form.id, 'test');
      if (res?.sent) toast.success('Drawer command sent');
      else toast.error(res?.error || 'Drawer command failed');
    } catch (e) { toast.error(e.message || 'Drawer command failed'); }
    finally { setDrawerBusy(false); }
  };

  // Pair a Bluetooth/USB printer with this device. The browser remembers the
  // grant across reloads and restarts; we also store the device id on the
  // printer record so the POS can match it without asking again.
  const handlePair = async () => {
    setPairing(true);
    try {
      const dev = await pairDevice(form.connection);
      setForm((f) => ({ ...f, device_id: dev.deviceId, device_name: dev.name }));
      toast.success(`Paired with ${dev.name}`);
    } catch (e) {
      if (e?.name === 'NotFoundError') return; // vendor cancelled the chooser
      toast.error(e.message || 'Pairing failed');
    } finally {
      setPairing(false);
    }
  };

  const handleDeviceTest = async () => {
    if (!form.device_id) return toast.error('Pair the printer first');
    setTestingDevice(true);
    try {
      await sendTestPrint({ ...form });
      toast.success('Test print sent');
    } catch (e) {
      toast.error(e.message || 'Test print failed');
    } finally {
      setTestingDevice(false);
    }
  };

  const handleSave = async () => {
    if (!form.name.trim()) return toast.error('Name required');
    if (form.connection === 'network' && !form.ip.trim()) return toast.error('IP required for network printers');
    if (!form.roles.length) return toast.error('Select at least one role');
    setSaving(true);
    try {
      if (form.id) {
        await base44.entities.Printer.update(form.id, { ...form });
      } else {
        await base44.entities.Printer.create({ ...form, vendor_id: user.id });
      }
      toast.success('Printer saved');
      onSaved?.();
      onOpenChange(false);
    } catch (e) { toast.error(e.message || 'Save failed'); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-blue-600" />
            {form.id ? 'Edit printer' : 'Add printer'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-1 max-h-[60vh] overflow-y-auto pr-1">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Kitchen, Counter, Bar…" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Connection</Label>
              <Select value={form.connection} onValueChange={(v) => set('connection', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bluetooth"><span className="flex items-center gap-2"><Bluetooth className="w-3.5 h-3.5" /> Bluetooth</span></SelectItem>
                  <SelectItem value="usb"><span className="flex items-center gap-2"><Usb className="w-3.5 h-3.5" /> USB</span></SelectItem>
                  <SelectItem value="browser"><span className="flex items-center gap-2"><Globe className="w-3.5 h-3.5" /> Browser (print dialog)</span></SelectItem>
                  <SelectItem value="network"><span className="flex items-center gap-2"><Wifi className="w-3.5 h-3.5" /> Network (IP)</span></SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Paper width</Label>
              <Select value={form.paper_width} onValueChange={(v) => set('paper_width', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="80mm">80mm</SelectItem>
                  <SelectItem value="58mm">58mm</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {form.connection === 'network' && (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1.5">
                <Label>IP address</Label>
                <Input value={form.ip} onChange={(e) => set('ip', e.target.value)} placeholder="192.168.1.50" />
              </div>
              <div className="space-y-1.5">
                <Label>Port</Label>
                <Input type="number" value={form.port} onChange={(e) => set('port', Number(e.target.value))} />
              </div>
              <div className="col-span-3 flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleTest} disabled={testing || !form.ip}>
                  {testing ? 'Testing…' : 'Test connection'}
                </Button>
                {testResult && (
                  <Badge className={testResult.reachable ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}>
                    {testResult.reachable ? <><CheckCircle className="w-3 h-3 mr-1" />Reachable</> : 'Unreachable'}
                  </Badge>
                )}
                {testResult && !testResult.reachable && (
                  <span className="text-xs text-amber-700">{testResult.error}</span>
                )}
              </div>
              <p className="col-span-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                Network auto-printing requires the local bridge (Phase 2). The cloud server cannot reach printers behind your router — you can still print this printer via the browser.
              </p>
            </div>
          )}

          {['bluetooth', 'usb'].includes(form.connection) && (
            <div className="space-y-2 border rounded-lg p-3">
              <Label>{form.connection === 'bluetooth' ? 'Bluetooth device' : 'USB device'}</Label>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handlePair} disabled={pairing}>
                  {pairing ? 'Waiting…' : form.device_id ? 'Pair a different device' : 'Pair printer'}
                </Button>
                {form.device_id && (
                  <Badge className="bg-green-100 text-green-700">
                    <CheckCircle className="w-3 h-3 mr-1" />
                    {form.device_name || 'Paired'}
                  </Badge>
                )}
                {form.device_id && (
                  <Button type="button" variant="outline" size="sm" onClick={handleDeviceTest} disabled={testingDevice}>
                    {testingDevice ? 'Printing…' : 'Test print'}
                  </Button>
                )}
              </div>
              <p className="text-xs text-gray-500">
                {form.connection === 'bluetooth'
                  ? 'Turn the printer on, tap Pair, and choose it from the list.'
                  : 'Plug the printer in, tap Pair, and choose it from the list.'}{' '}
                Pairing is remembered by this device — even after restarting it.
              </p>
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                {getBridgeSupport().bluetooth || getBridgeSupport().usb
                  ? 'The POS prints automatically while it is open in Chrome on this device.'
                  : 'Bluetooth/USB pairing works in Chrome. If you are in the installed app, open the dashboard in Chrome to pair.'}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Character set</Label>
            <Select value={form.char_mode} onValueChange={(v) => set('char_mode', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="text">Text mode (fast, Latin only)</SelectItem>
                <SelectItem value="image">Image mode (slower, any script incl. Urdu)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-gray-500">Use image mode when item names contain Arabic/Urdu or other non-Latin scripts.</p>
          </div>

          <div className="space-y-1.5">
            <Label>Roles</Label>
            <div className="flex flex-wrap gap-2">
              {ROLES.map((r) => (
                <button key={r.key} type="button" onClick={() => toggleRole(r.key)}
                  className={`px-3 py-1.5 rounded-full text-sm border ${form.roles.includes(r.key) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-300'}`}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Copies</Label>
              <Input type="number" min={1} max={3} value={form.copies} onChange={(e) => set('copies', Math.max(1, Math.min(3, Number(e.target.value))))} />
            </div>
          </div>

          {/* Cash drawer — the drawer connects to the printer via RJ11. Only
              the OS-dialog (browser) connection cannot drive one; network,
              bluetooth and usb printers all carry the kick in their data stream. */}
          {form.connection === 'browser' ? (
            <div className="space-y-1 border rounded-lg p-3 bg-gray-50">
              <Label>Cash drawer</Label>
              <p className="text-xs text-gray-500">
                Browser (USB/Bluetooth) printers cannot drive a cash drawer — the drawer connects to the printer's RJ11 port, not to your computer. Add a network printer to enable drawer control.
              </p>
            </div>
          ) : (
            <div className="space-y-3 border rounded-lg p-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="drawer">Cash drawer connected</Label>
                  <p className="text-xs text-gray-500">One drawer per printer. The drawer opens when this printer receives the kick command.</p>
                </div>
                <Switch id="drawer" checked={form.cash_drawer} onCheckedChange={(v) => set('cash_drawer', v)} />
              </div>
              {form.cash_drawer && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Drawer pin</Label>
                      <Select value={form.drawer_pin || 'pin2'} onValueChange={(v) => set('drawer_pin', v)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pin2">Pin 2 (default)</SelectItem>
                          <SelectItem value="pin5">Pin 5</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 self-end">
                      <Button type="button" variant="outline" size="sm" onClick={handleTestDrawer} disabled={drawerBusy || !form.id} className="w-full">
                        {drawerBusy ? 'Kicking…' : 'Test drawer'}
                      </Button>
                    </div>
                  </div>
                  <button type="button" onClick={() => setShowPulse((v) => !v)} className="text-xs text-blue-600 hover:underline">
                    {showPulse ? 'Hide' : 'Advanced'} pulse timing
                  </button>
                  {showPulse && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Pulse on (ms)</Label>
                        <Input type="number" value={form.drawer_pulse_on ?? 25} onChange={(e) => set('drawer_pulse_on', Number(e.target.value))} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Pulse off (ms)</Label>
                        <Input type="number" value={form.drawer_pulse_off ?? 250} onChange={(e) => set('drawer_pulse_off', Number(e.target.value))} />
                      </div>
                    </div>
                  )}
                  {!form.id && <p className="text-xs text-amber-700">Save the printer first, then test the drawer.</p>}
                </>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save printer'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}