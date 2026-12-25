import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Lock } from 'lucide-react';

const cardStyle = {
  background: 'var(--of-color-card)',
  border: '1px solid var(--of-color-card-border)',
  borderRadius: 18,
};

const fieldStyle = { background: 'var(--of-color-card)', color: 'var(--of-color-text)' };

// "My details" — the customer edits their OWN User record through updateMe.
// Email is shown read-only because the auth provider owns it.
export default function ProfileDetailsSection({ user, onSaved }) {
  const [form, setForm] = useState({ full_name: '', customer_phone: '', customer_whatsapp: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setForm({
      full_name: user?.full_name || '',
      customer_phone: user?.customer_phone || '',
      customer_whatsapp: user?.customer_whatsapp || '',
    });
  }, [user?.id, user?.full_name, user?.customer_phone, user?.customer_whatsapp]);

  const dirty = form.full_name !== (user?.full_name || '')
    || form.customer_phone !== (user?.customer_phone || '')
    || form.customer_whatsapp !== (user?.customer_whatsapp || '');

  const save = async () => {
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        customer_phone: form.customer_phone.trim(),
        customer_whatsapp: form.customer_whatsapp.trim(),
      };
      // Update our OWN User record directly. auth.updateMe silently drops
      // full_name (it "saves" then reverts); a scoped self-update persists it.
      await base44.entities.User.update(user.id, payload);
      // Hand the parent the saved values directly (no stale auth.me() re-read).
      onSaved?.({ ...(user || {}), ...payload });
      toast.success('Details saved');
    } catch (e) {
      setError(e?.message || 'Could not save your details. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="p-4 sm:p-5" style={cardStyle}>
      <h2 className="text-base font-bold" style={{ color: 'var(--of-color-text)' }}>My details</h2>
      <p className="text-xs mt-0.5" style={{ color: 'var(--of-color-text-muted)' }}>
        Used on your orders so we can reach you about a delivery.
      </p>

      <div className="mt-4 space-y-3">
        <div>
          <Label htmlFor="profile-name" className="text-xs">Name</Label>
          <Input
            id="profile-name"
            value={form.full_name}
            onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
            placeholder="Your name"
            style={fieldStyle}
          />
        </div>

        <div>
          <Label htmlFor="profile-email" className="text-xs">Email</Label>
          <div className="relative">
            <Input id="profile-email" value={user?.email || ''} readOnly disabled className="pr-9" style={fieldStyle} />
            <Lock className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--of-color-text-muted)' }} />
          </div>
          <p className="text-[11px] mt-1" style={{ color: 'var(--of-color-text-muted)' }}>
            Your sign-in email can’t be changed here.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="profile-phone" className="text-xs">Phone</Label>
            <Input
              id="profile-phone"
              value={form.customer_phone}
              onChange={(e) => setForm((f) => ({ ...f, customer_phone: e.target.value }))}
              placeholder="+1 555 010 2030"
              inputMode="tel"
              style={fieldStyle}
            />
          </div>
          <div>
            <Label htmlFor="profile-whatsapp" className="text-xs">WhatsApp</Label>
            <Input
              id="profile-whatsapp"
              value={form.customer_whatsapp}
              onChange={(e) => setForm((f) => ({ ...f, customer_whatsapp: e.target.value }))}
              placeholder="+1 555 010 2030"
              inputMode="tel"
              style={fieldStyle}
            />
          </div>
        </div>
      </div>

      {error && <p className="text-xs mt-3" style={{ color: 'var(--of-color-danger, #dc2626)' }}>{error}</p>}

      <Button
        onClick={save}
        disabled={!dirty || saving}
        className="mt-4 w-full sm:w-auto sm:min-w-[140px]"
        style={{ background: 'var(--of-color-primary)', color: 'var(--of-color-on-primary)' }}
      >
        {saving ? 'Saving…' : 'Save'}
      </Button>
    </section>
  );
}