import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Trash2 } from 'lucide-react';

// Review-request settings + saved reply templates. Requests are transactional
// follow-ups (CASL): clean of marketing, with an opt-out path. Vendors can
// disable entirely or per channel.
export default function ReviewsSettings({ user }) {
  const qc = useQueryClient();
  const { data: settings } = useQuery({
    queryKey: ['review-settings', user.id],
    queryFn: async () => { const r = await base44.entities.ReviewSettings.filter({ vendor_id: user.id }); return r[0] || null; },
    enabled: !!user?.id,
  });
  const { data: templates = [], refetch } = useQuery({
    queryKey: ['reply-templates', user.id],
    queryFn: () => base44.entities.ReplyTemplate.filter({ vendor_id: user.id }),
    enabled: !!user?.id,
  });

  const save = (patch) => {
    (settings ? base44.entities.ReviewSettings.update(settings.id, patch) : base44.entities.ReviewSettings.create({ vendor_id: user.id, ...patch }))
      .then(() => { qc.invalidateQueries({ queryKey: ['review-settings', user.id] }); toast.success('Saved'); })
      .catch(() => toast.error('Could not save'));
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold">Review requests</h3>
          <p className="text-xs text-gray-400">After an order completes, customers are invited to review once. Requests are transactional follow-ups and include an opt-out path (CASL-compliant).</p>
        </div>
        <Row label="Enable review requests"><Switch checked={settings?.enabled !== false} onCheckedChange={(v) => save({ enabled: v })} /></Row>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><Label className="mb-1.5 block text-sm">Delivery delay (minutes)</Label><Input type="number" defaultValue={settings?.delivery_delay_minutes ?? 120} onBlur={(e) => save({ delivery_delay_minutes: Number(e.target.value) || 0 })} /></div>
          <div><Label className="mb-1.5 block text-sm">Pickup / dine-in delay (minutes)</Label><Input type="number" defaultValue={settings?.pickup_dinein_delay_minutes ?? 30} onBlur={(e) => save({ pickup_dinein_delay_minutes: Number(e.target.value) || 0 })} /></div>
        </div>
        <div className="flex flex-wrap gap-6">
          <Row label="WhatsApp requests"><Switch checked={settings?.whatsapp_enabled !== false} onCheckedChange={(v) => save({ whatsapp_enabled: v })} /></Row>
          <Row label="Email requests"><Switch checked={settings?.email_enabled !== false} onCheckedChange={(v) => save({ email_enabled: v })} /></Row>
        </div>
      </div>
      <TemplatesSection user={user} templates={templates} refetch={refetch} />
    </div>
  );
}

function Row({ label, children }) {
  return <label className="flex items-center justify-between gap-3"><span className="text-sm text-gray-700">{label}</span>{children}</label>;
}

function TemplatesSection({ user, templates, refetch }) {
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const add = async () => {
    if (!name.trim() || !body.trim()) return;
    try { await base44.entities.ReplyTemplate.create({ vendor_id: user.id, name: name.trim(), body: body.trim() }); setName(''); setBody(''); refetch(); toast.success('Template saved.'); }
    catch { toast.error('Could not save template.'); }
  };
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
      <div>
        <h3 className="text-sm font-semibold">Reply templates</h3>
        <p className="text-xs text-gray-400">Use <code className="bg-gray-100 px-1 rounded">{'{{customer_name}}'}</code> and <code className="bg-gray-100 px-1 rounded">{'{{item}}'}</code> as placeholders.</p>
      </div>
      {templates.map((t) => (
        <div key={t.id} className="flex items-start justify-between gap-3 border border-gray-100 rounded-lg p-3">
          <div className="min-w-0"><p className="text-sm font-medium text-gray-800">{t.name}</p><p className="text-xs text-gray-500 line-clamp-2">{t.body}</p></div>
          <button onClick={() => base44.entities.ReplyTemplate.delete(t.id).then(refetch)} className="text-gray-400 hover:text-red-500 shrink-0"><Trash2 className="w-4 h-4" /></button>
        </div>
      ))}
      <div className="space-y-2 border-t border-gray-100 pt-3">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Template name" />
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} placeholder="Hi {{customer_name}}, thanks for your feedback on {{item}} — we're sorry…" />
        <Button size="sm" onClick={add}><Plus className="w-4 h-4 mr-1" /> Save template</Button>
      </div>
    </div>
  );
}