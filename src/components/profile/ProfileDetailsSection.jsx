import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pencil, Lock, Check, X } from 'lucide-react';

const cardStyle = {
  background: 'var(--of-color-card)',
  border: '1px solid var(--of-color-card-border)',
  borderRadius: 18,
};
const fieldStyle = { background: 'var(--of-color-card)', color: 'var(--of-color-text)' };

// "My details" — read-only rows. The customer taps Edit on a field to change it.
// Name saves to customer_display_name (full_name is locked by the auth provider);
// email is shown but never editable; phone has its own edit.
export default function ProfileDetailsSection({ user, onSaved }) {
  const [editing, setEditing] = useState(null); // 'name' | 'phone' | null
  const [nameVal, setNameVal] = useState('');
  const [phoneVal, setPhoneVal] = useState('');
  const [waVal, setWaVal] = useState('');
  const [saving, setSaving] = useState(false);

  const displayName =
    user?.customer_display_name || user?.full_name || (user?.email || '').split('@')[0] || 'Not set';
  const phone = user?.customer_phone || '';

  const openName = () => { setNameVal(user?.customer_display_name || user?.full_name || ''); setEditing('name'); };
  const openPhone = () => { setPhoneVal(user?.customer_phone || ''); setWaVal(user?.customer_whatsapp || ''); setEditing('phone'); };
  const cancel = () => setEditing(null);

  const persist = async (payload) => {
    setSaving(true);
    try {
      await base44.entities.User.update(user.id, payload);
      onSaved?.({ ...(user || {}), ...payload });
      setEditing(null);
      toast.success('Saved');
    } catch (e) {
      toast.error(e?.message || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const saveName = () => {
    const v = nameVal.trim();
    if (!v) { toast.error('Enter a name.'); return; }
    persist({ customer_display_name: v });
  };
  const savePhone = () => persist({ customer_phone: phoneVal.trim(), customer_whatsapp: waVal.trim() });

  return (
    <section className="p-4 sm:p-5" style={cardStyle}>
      <h2 className="text-base font-bold" style={{ color: 'var(--of-color-text)' }}>My details</h2>

      <div className="mt-2">
        {/* NAME */}
        <div className="py-3 flex items-center justify-between gap-3 border-b" style={{ borderColor: 'var(--of-color-card-border)' }}>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: 'var(--of-color-text-muted)' }}>Name</p>
            {editing === 'name' ? (
              <div className="mt-1.5 flex items-center gap-2">
                <Input value={nameVal} onChange={(e) => setNameVal(e.target.value)} placeholder="Your name" autoFocus style={fieldStyle} />
                <Button size="icon" onClick={saveName} disabled={saving} className="shrink-0" style={{ background: 'var(--of-color-primary)', color: 'var(--of-color-on-primary)' }}>
                  <Check className="w-4 h-4" />
                </Button>
                <Button size="icon" variant="ghost" onClick={cancel} disabled={saving} className="shrink-0"><X className="w-4 h-4" /></Button>
              </div>
            ) : (
              <p className="text-sm font-semibold truncate mt-0.5" style={{ color: 'var(--of-color-text)' }}>{displayName}</p>
            )}
          </div>
          {editing !== 'name' && (
            <Button size="sm" variant="ghost" onClick={openName} className="h-8 px-2 text-xs shrink-0">
              <Pencil className="w-3.5 h-3.5 mr-1" />Edit
            </Button>
          )}
        </div>

        {/* EMAIL — read only */}
        <div className="py-3 flex items-center justify-between gap-3 border-b" style={{ borderColor: 'var(--of-color-card-border)' }}>
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: 'var(--of-color-text-muted)' }}>Email</p>
            <p className="text-sm truncate mt-0.5" style={{ color: 'var(--of-color-text)' }}>{user?.email || '—'}</p>
          </div>
          <span className="flex items-center gap-1 text-[11px] shrink-0" style={{ color: 'var(--of-color-text-muted)' }}>
            <Lock className="w-3.5 h-3.5" />
          </span>
        </div>

        {/* PHONE */}
        <div className="py-3 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: 'var(--of-color-text-muted)' }}>Phone</p>
            {editing === 'phone' ? (
              <div className="mt-1.5 space-y-2">
                <div className="flex items-center gap-2">
                  <Input value={phoneVal} onChange={(e) => setPhoneVal(e.target.value)} placeholder="+92 300 1234567" inputMode="tel" autoFocus style={fieldStyle} />
                  <Button size="icon" onClick={savePhone} disabled={saving} className="shrink-0" style={{ background: 'var(--of-color-primary)', color: 'var(--of-color-on-primary)' }}>
                    <Check className="w-4 h-4" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={cancel} disabled={saving} className="shrink-0"><X className="w-4 h-4" /></Button>
                </div>
                <Input value={waVal} onChange={(e) => setWaVal(e.target.value)} placeholder="WhatsApp (optional)" inputMode="tel" style={fieldStyle} />
              </div>
            ) : (
              <p className="text-sm mt-0.5" style={{ color: phone ? 'var(--of-color-text)' : 'var(--of-color-text-muted)' }}>{phone || 'Not added'}</p>
            )}
          </div>
          {editing !== 'phone' && (
            <Button size="sm" variant="ghost" onClick={openPhone} className="h-8 px-2 text-xs shrink-0">
              <Pencil className="w-3.5 h-3.5 mr-1" />Edit
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}