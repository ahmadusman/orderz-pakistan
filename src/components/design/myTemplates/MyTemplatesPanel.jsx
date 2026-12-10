import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Layers, Loader2, Plus } from 'lucide-react';
import { toast, confirmDialog } from '@/lib/dialogs';
import MyTemplateCard from './MyTemplateCard';
import SaveTemplateDialog from './SaveTemplateDialog';
import RenameTemplateDialog from './RenameTemplateDialog';
import ScheduleTemplateDialog from './ScheduleTemplateDialog';
import ScheduleList from './ScheduleList';

export default function MyTemplatesPanel({
  templates = [],
  schedules = [],
  isLoading,
  isGrouped,
  vendorTimezone = 'UTC',
  call,
  onApplied,
  readOnly = false,
}) {
  const [saveOpen, setSaveOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [saving, setSaving] = useState(false);

  const fail = (e) => toast.error(e?.response?.data?.error || e?.message || 'Something went wrong');

  const run = async (payload, message) => {
    setSaving(true);
    try {
      await call(payload);
      toast.success(message);
      return true;
    } catch (e) {
      fail(e);
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Apply is ALWAYS group-wide — never a per-branch choice.
  const apply = async (t) => {
    const ok = await confirmDialog({
      title: `Apply “${t.name}”?`,
      body: isGrouped
        ? 'Goes live immediately on every store in your group.'
        : 'Goes live on your store immediately.',
      tone: 'warning',
      confirmLabel: 'Apply now',
      cancelLabel: 'Cancel',
    });
    if (!ok) return;
    setBusyId(t.id);
    try {
      const res = await base44.functions.invoke('applyVendorTemplate', { template_id: t.id });
      if (res.data?.error) { toast.error(res.data.error); return; }
      toast.success(res.data.applied_to > 1
        ? `Live on all ${res.data.applied_to} stores in your group`
        : 'Live on your store');
      onApplied?.(res.data.design_config);
      await call({ action: 'list' });
    } catch (e) {
      fail(e);
    }
    setBusyId(null);
  };

  const duplicate = async (t) => {
    setBusyId(t.id);
    try { await call({ action: 'duplicate', template_id: t.id }); toast.success('Template duplicated'); }
    catch (e) { fail(e); }
    setBusyId(null);
  };

  const remove = async (t) => {
    const ok = await confirmDialog({
      title: `Delete “${t.name}”?`,
      body: 'The template is removed for the whole group. Storefronts keep the design they are showing now.',
      tone: 'danger',
      confirmLabel: 'Delete',
      cancelLabel: 'Keep it',
    });
    if (!ok) return;
    setBusyId(t.id);
    try { await call({ action: 'delete', template_id: t.id }); toast.success('Template deleted'); }
    catch (e) { fail(e); }
    setBusyId(null);
  };

  const cancelSchedule = async (s) => {
    const name = templates.find((t) => t.id === s.template_id)?.name || 'This template';
    const ok = await confirmDialog({
      title: 'Cancel this scheduled change?',
      body: `“${name}” will no longer switch automatically. You can still apply it by hand any time.`,
      tone: 'danger',
      confirmLabel: 'Cancel schedule',
      cancelLabel: 'Keep it',
    });
    if (!ok) return;
    setBusyId(s.id);
    try { await call({ action: 'cancel_schedule', schedule_id: s.id }); toast.success('Schedule cancelled'); }
    catch (e) { fail(e); }
    setBusyId(null);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2"><Layers className="w-5 h-5 text-blue-600" />My Templates</CardTitle>
          <CardDescription>
            {isGrouped
              ? 'Saved designs for your whole group — applying one goes live on every store in it.'
              : 'Saved designs for this store.'}
          </CardDescription>
        </div>
        {!readOnly && (
          <Button size="sm" onClick={() => setSaveOpen(true)} className="shrink-0">
            <Plus className="w-4 h-4 mr-1" />Save current design
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {isLoading && <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>}
        {!isLoading && templates.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <p className="font-medium">No saved templates yet.</p>
            <p className="text-sm mt-1">Save your current design above, or fork one from the catalog below.</p>
          </div>
        )}
        {!isLoading && templates.length > 0 && (
          <div className="grid md:grid-cols-2 gap-4">
            {templates.map((t) => (
              <MyTemplateCard
                key={t.id}
                template={t}
                readOnly={readOnly}
                busy={busyId === t.id}
                onApply={() => apply(t)}
                onSchedule={() => setScheduleTarget(t)}
                onRename={() => setRenameTarget(t)}
                onDuplicate={() => duplicate(t)}
                onDelete={() => remove(t)}
              />
            ))}
          </div>
        )}

        <ScheduleList
          schedules={schedules}
          templates={templates}
          vendorTimezone={vendorTimezone}
          busyId={busyId}
          onCancel={cancelSchedule}
          readOnly={readOnly}
        />
      </CardContent>

      <SaveTemplateDialog
        open={saveOpen}
        onOpenChange={setSaveOpen}
        saving={saving}
        onSave={async (name) => { if (await run({ action: 'save_current', name }, 'Template saved')) setSaveOpen(false); }}
      />
      <RenameTemplateDialog
        open={!!renameTarget}
        template={renameTarget}
        onOpenChange={(o) => { if (!o) setRenameTarget(null); }}
        saving={saving}
        onSave={async (name) => {
          if (await run({ action: 'rename', template_id: renameTarget.id, name }, 'Template renamed')) setRenameTarget(null);
        }}
      />
      <ScheduleTemplateDialog
        open={!!scheduleTarget}
        template={scheduleTarget}
        templates={templates}
        vendorTimezone={vendorTimezone}
        onOpenChange={(o) => { if (!o) setScheduleTarget(null); }}
        saving={saving}
        onSchedule={async (payload) => {
          if (await run({ action: 'schedule', template_id: scheduleTarget.id, ...payload }, 'Template scheduled')) setScheduleTarget(null);
        }}
      />
    </Card>
  );
}