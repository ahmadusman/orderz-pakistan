import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { Plus, Printer, Settings2, ListOrdered, Palette, Wifi, Globe, Trash2, RefreshCw } from 'lucide-react';
import PrinterDialog from '@/components/print/PrinterDialog';
import PrintQueue from '@/components/print/PrintQueue';
import TemplatesTab from '@/components/print/TemplatesTab';
import { printTestPage, heartbeatPrinter } from '@/lib/thermalPrint';

const STATUS_TONE = { connected: 'bg-green-100 text-green-700', offline: 'bg-red-100 text-red-700', unknown: 'bg-gray-100 text-gray-500', error: 'bg-red-100 text-red-700' };
const ROLE_LABEL = { kitchen: 'Kitchen', receipt: 'Receipt', rider: 'Rider' };

export default function Printers() {
  const qc = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const { effectiveUser: user } = useEffectiveVendor();
  const { data: profile } = useQuery({
    queryKey: ['print-profile', user?.id],
    queryFn: async () => { const l = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id }); return Array.isArray(l) ? l[0] : l; },
    enabled: !!user?.id,
  });
  const { data: printers = [], isLoading } = useQuery({
    queryKey: ['printers', user?.id],
    queryFn: () => base44.entities.Printer.filter({ vendor_id: user.id }),
    enabled: !!user?.id, staleTime: 30 * 1000, ...visibilityPollOptions(60 * 1000),
  });

  const openAdd = () => { setEditing(null); setDialogOpen(true); };
  const openEdit = (p) => { setEditing(p); setDialogOpen(true); };
  const remove = async (p) => { if (!confirm(`Delete printer "${p.name}"?`)) return; try { await base44.entities.Printer.delete(p.id); toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['printers'] }); } catch (e) { toast.error(e.message); } };
  const testPage = async () => { const w = (profile && profile.design_config && profile.design_config.paper_width) || '80mm'; printTestPage(profile || { vendor_store_name: user?.vendor_store_name, vendor_currency: user?.vendor_currency }, w); };
  const probe = async (p) => { try { const r = await heartbeatPrinter(p.id); r.reachable ? toast.success('Reachable') : toast.error(r.error || 'Unreachable'); qc.invalidateQueries({ queryKey: ['printers'] }); } catch (e) { toast.error(e.message); } };

  const profileLite = profile || { vendor_store_name: user?.vendor_store_name, vendor_currency: user?.vendor_currency || 'PKR', vendor_timezone: user?.vendor_timezone };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Printer className="w-6 h-6 text-blue-600" />Printers</h1>
          <p className="text-sm text-gray-500">Thermal printers, kitchen tickets, receipts and rider slips.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={testPage}><Printer className="w-4 h-4 mr-2" />Test page</Button>
          <Button onClick={openAdd}><Plus className="w-4 h-4 mr-2" />Add printer</Button>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">
        <p className="font-medium mb-1">Phase 1 — browser print is always available</p>
        <p className="text-xs">Network (IP) printers can be configured now, but automatic printing from the cloud is not available — the server cannot reach printers behind your router. A local bridge app (Phase 2) will enable silent network printing. Until then, every receipt can be printed via your browser (USB, Bluetooth, or network printer shared to the device).</p>
      </div>

      <Tabs defaultValue="printers">
        <TabsList>
          <TabsTrigger value="printers"><Settings2 className="w-4 h-4 mr-1.5" />Printers</TabsTrigger>
          <TabsTrigger value="queue"><ListOrdered className="w-4 h-4 mr-1.5" />Queue</TabsTrigger>
          <TabsTrigger value="templates"><Palette className="w-4 h-4 mr-1.5" />Templates</TabsTrigger>
        </TabsList>

        <TabsContent value="printers" className="mt-4 space-y-3">
          {isLoading && <p className="text-sm text-gray-500">Loading…</p>}
          {!isLoading && printers.length === 0 && (
            <div className="border border-dashed rounded-lg p-10 text-center text-gray-500">
              <Printer className="w-8 h-8 mx-auto mb-2 text-gray-400" />
              No printers yet. Add one to start printing tickets and receipts.
            </div>
          )}
          {printers.map((p) => (
            <div key={p.id} className="border rounded-lg p-4 flex items-center gap-4">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${p.connection === 'network' ? 'bg-blue-100' : 'bg-gray-100'}`}>
                {p.connection === 'network' ? <Wifi className="w-5 h-5 text-blue-600" /> : <Globe className="w-5 h-5 text-gray-600" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold">{p.name}</span>
                  <Badge className={STATUS_TONE[p.status] || STATUS_TONE.unknown} variant="outline">{p.status}</Badge>
                  <span className="text-xs text-gray-500">{p.paper_width} · {p.char_mode === 'image' ? 'image mode' : 'text mode'}</span>
                  {p.cash_drawer && <Badge variant="outline" className="text-amber-700 border-amber-300">Cash drawer</Badge>}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {p.connection === 'network' ? `${p.ip}:${p.port}` : 'Browser (USB / Bluetooth)'} ·
                  {' '}{(p.roles || []).map((r) => ROLE_LABEL[r]).join(', ') || 'no roles'} ·
                  {' '}copies {p.copies || 1}
                </p>
                {p.last_error && <p className="text-xs text-red-600 mt-0.5 truncate">{p.last_error}</p>}
              </div>
              <div className="flex items-center gap-1">
                {p.connection === 'network' && (
                  <Button size="sm" variant="outline" onClick={() => probe(p)} title="Test connection"><RefreshCw className="w-3.5 h-3.5" /></Button>
                )}
                <Button size="sm" variant="outline" onClick={() => openEdit(p)}>Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => remove(p)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
              </div>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="queue" className="mt-4"><PrintQueue user={user} /></TabsContent>
        <TabsContent value="templates" className="mt-4"><TemplatesTab user={user} /></TabsContent>
      </Tabs>

      <PrinterDialog open={dialogOpen} onOpenChange={setDialogOpen} user={user} printer={editing} onSaved={() => qc.invalidateQueries({ queryKey: ['printers'] })} />
    </div>
  );
}