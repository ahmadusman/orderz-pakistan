import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Monitor, ExternalLink, Copy, QrCode, Tv2 } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import ChannelSwitch from '@/components/dashboard/ChannelSwitch';
import { createPageUrl } from '@/utils';

// Self-ordering kiosk row (inside the Ordering channels card). The enable
// switch stays inline; the full configuration (kiosk URL, token queue
// display, QR download, design, preview) opens from the row via the
// Configure link — same save/toggle logic as before.
export default function KioskSettings({ user, onUserUpdate }) {
  const kioskConfig = user.kiosk_config || {};
  const [config, setConfig] = useState({
    enabled: kioskConfig.enabled || false,
    primary_color: kioskConfig.primary_color || '#3B82F6',
    accent_color: kioskConfig.accent_color || '#F59E0B',
    welcome_text: kioskConfig.welcome_text || 'Order fresh, fast & easy!',
    bg_gradient: kioskConfig.bg_gradient || '',
  });
  const [saving, setSaving] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);

  const kioskUrl = `${window.location.origin}${createPageUrl('KioskView')}?vendor=${user.id}`;

  const save = async (updated) => {
    setSaving(true);
    await base44.auth.updateMe({ kiosk_config: updated });
    onUserUpdate({ kiosk_config: updated });
    setSaving(false);
  };

  const toggle = async () => {
    const updated = { ...config, enabled: !config.enabled };
    setConfig(updated);
    await save(updated);
  };

  const saveDesign = async () => {
    await save(config);
  };

  return (
    <div className="flex items-center gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-vd-control bg-vd-muted">
        <Monitor className="h-4 w-4 text-vd-meta" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-vd-text">Self-ordering kiosk</p>
        <p className="truncate text-xs text-vd-meta">Full-screen touchscreen ordering in-store</p>
      </div>
      <button
        type="button"
        onClick={() => setConfigOpen(true)}
        className="shrink-0 text-xs font-semibold text-vd-accent hover:underline"
      >
        Configure
      </button>
      <ChannelSwitch checked={config.enabled} onChange={toggle} disabled={saving} />

      {/* Full kiosk configuration — every control from the old card, unchanged */}
      <Dialog open={configOpen} onOpenChange={setConfigOpen}>
        <DialogContent className="max-w-lg">
          <DialogTitle className="vd-h2">Self-ordering kiosk</DialogTitle>
          <div className="space-y-5">
            {/* Kiosk URL */}
            <div className="bg-vd-muted rounded-vd-card p-4 space-y-3">
              <p className="text-sm font-semibold text-vd-text">Kiosk URL</p>
              <div className="flex gap-2">
                <Input value={kioskUrl} readOnly className="text-xs bg-vd-card flex-1" />
                <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(kioskUrl); toast.success('Copied!'); }}>
                  <Copy className="w-4 h-4" />
                </Button>
                <Button size="sm" className="bg-vd-accent hover:opacity-90" onClick={() => window.open(kioskUrl, '_blank')}>
                  <ExternalLink className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-xs text-vd-meta">Open this URL on your kiosk tablet and use browser fullscreen mode (F11).</p>
            </div>

            {/* Queue Display link */}
            <div className="bg-vd-muted rounded-vd-card p-4 space-y-2">
              <p className="text-sm font-semibold text-vd-text flex items-center gap-2"><Tv2 className="w-4 h-4" /> Token Queue Display</p>
              <p className="text-xs text-vd-meta">Open on a TV/monitor in your kitchen or counter area to show live order queue.</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="flex-1" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/TokenQueueDisplay?vendor=${user.id}`); toast.success('Queue URL copied!'); }}>
                  <Copy className="w-4 h-4 mr-1" /> Copy URL
                </Button>
                <Button size="sm" className="flex-1 bg-vd-accent hover:opacity-90" onClick={() => window.open(`/TokenQueueDisplay?vendor=${user.id}`, '_blank')}>
                  <ExternalLink className="w-4 h-4 mr-1" /> Open Queue
                </Button>
              </div>
            </div>

            {/* QR Code */}
            <button
              onClick={() => window.open(`https://api.qrserver.com/v1/create-qr-code/?size=600x600&data=${encodeURIComponent(kioskUrl)}`, '_blank')}
              className="w-full flex items-center gap-3 p-4 rounded-vd-card border-2 border-dashed border-vd-border hover:border-vd-accent hover:bg-vd-muted transition"
            >
              <QrCode className="w-8 h-8 text-vd-accent" />
              <div className="text-left">
                <p className="font-semibold text-vd-body">Download QR Code</p>
                <p className="text-xs text-vd-meta">Print and place at kiosk station</p>
              </div>
            </button>

            {/* Design */}
            <div className="space-y-3">
              <p className="font-semibold text-vd-body text-sm">Kiosk Design</p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-vd-meta mb-1">Primary Color</p>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.primary_color}
                      onChange={e => setConfig(c => ({ ...c, primary_color: e.target.value }))}
                      className="w-10 h-10 rounded-lg cursor-pointer border border-vd-divider bg-vd-card"
                    />
                    <Input
                      value={config.primary_color}
                      onChange={e => setConfig(c => ({ ...c, primary_color: e.target.value }))}
                      className="flex-1 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-vd-meta mb-1">Accent Color</p>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.accent_color}
                      onChange={e => setConfig(c => ({ ...c, accent_color: e.target.value }))}
                      className="w-10 h-10 rounded-lg cursor-pointer border border-vd-divider bg-vd-card"
                    />
                    <Input
                      value={config.accent_color}
                      onChange={e => setConfig(c => ({ ...c, accent_color: e.target.value }))}
                      className="flex-1 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs text-vd-meta mb-1">Welcome Message (shown on idle screen)</p>
                <Input
                  value={config.welcome_text}
                  onChange={e => setConfig(c => ({ ...c, welcome_text: e.target.value }))}
                  placeholder="Order fresh, fast & easy!"
                />
              </div>

              <Button onClick={saveDesign} disabled={saving} className="w-full bg-vd-accent hover:opacity-90">
                {saving ? 'Saving...' : '💾 Save Kiosk Settings'}
              </Button>
            </div>

            {/* Preview */}
            <div
              className="rounded-2xl overflow-hidden"
              style={{ background: config.bg_gradient || `linear-gradient(135deg, ${config.primary_color} 0%, ${config.accent_color} 100%)`, height: '120px' }}
            >
              <div className="w-full h-full flex flex-col items-center justify-center text-white gap-2 select-none">
                <p className="font-black text-xl">{user.vendor_store_name || 'My Store'}</p>
                <p className="text-white/80 text-sm">{config.welcome_text}</p>
                <div className="px-6 py-1.5 rounded-full bg-white/20 text-sm font-semibold border border-white/40">Touch to Order 👆</div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}