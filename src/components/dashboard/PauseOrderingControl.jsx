import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { visibilityPollOptions } from '@/hooks/useVisibilityPoll';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';
import { useNavigate } from 'react-router-dom';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { ChevronDown } from 'lucide-react';
import { toast } from '@/lib/dialogs';

const DURATIONS = [
  { id: '15m', label: '15 minutes', ms: 15 * 60 * 1000 },
  { id: '30m', label: '30 minutes', ms: 30 * 60 * 1000 },
  { id: '1h', label: '1 hour', ms: 60 * 60 * 1000 },
  { id: 'until_resume', label: 'Until I resume', ms: 365 * 24 * 60 * 60 * 1000 },
];

// Store-status pill for the consolidated top bar. Open → green pill with a
// "Pause" text button opening the duration menu; paused → amber pill with the
// resume time and a "Resume now" button. Pause durations and resume behaviour
// are unchanged from the original control (reuses orders_paused_until).
export default function PauseOrderingControl({ vendorId, compact }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState('15m');
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(Date.now());

  const { data: profile } = useQuery({
    queryKey: ['vendor-profile', vendorId],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId }).then(r => r[0] || null),
    enabled: !!vendorId, staleTime: 30 * 1000, ...visibilityPollOptions(60 * 1000),
  });

  const pauseEndMs = profile?.orders_paused_until ? new Date(profile.orders_paused_until).getTime() : 0;
  const isPaused = pauseEndMs > now;
  const remainingMs = isPaused ? pauseEndMs - now : 0;
  const over24h = remainingMs > 24 * 60 * 60 * 1000;

  // Tick every second for the countdown
  useEffect(() => {
    if (!isPaused) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [isPaused]);

  const handlePause = async () => {
    const dur = DURATIONS.find(d => d.id === selected);
    if (!dur || !profile) return;
    setSaving(true);
    try {
      const until = new Date(Date.now() + dur.ms).toISOString();
      await base44.entities.PublicVendorProfile.update(profile.id, { orders_paused_until: until });
      await queryClient.invalidateQueries({ queryKey: ['vendor-profile', vendorId] });
      setOpen(false);
      toast.success('Ordering paused');
    } catch {
      toast.error('Failed to pause ordering');
    }
    setSaving(false);
  };

  const handleResume = async () => {
    if (!profile) return;
    try {
      await base44.entities.PublicVendorProfile.update(profile.id, { orders_paused_until: null });
      await queryClient.invalidateQueries({ queryKey: ['vendor-profile', vendorId] });
      toast.success('Ordering resumed');
    } catch {
      toast.error('Failed to resume ordering');
    }
  };

  if (isPaused) {
    // compact (mobile header ≤820px): dot + Resume only. Full bar: the pill
    // is shrinkable (min-w-0 + truncate) so the 821–999px band degrades to
    // an ellipsis instead of pushing the page sideways.
    return (
      <div className="inline-flex min-w-0 items-center gap-2 rounded-vd-pill bg-vd-warnChip py-1 pl-3 pr-1.5 text-[13px]">
        <span className="w-[7px] h-[7px] rounded-full bg-vd-pausedDot shrink-0" />
        {!compact && (
          <span className="min-w-0 truncate font-medium text-vd-warnChipText">
            Ordering paused · {over24h ? formatClock(pauseEndMs) : formatMs(remainingMs)}
          </span>
        )}
        <button
          onClick={handleResume}
          className="shrink-0 whitespace-nowrap px-2 py-0.5 rounded-vd-pill font-semibold text-vd-warnChipText hover:bg-vd-card transition"
        >
          {compact ? 'Resume' : 'Resume now'}
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex min-w-0 items-center gap-2 rounded-vd-pill bg-vd-accentSoft py-1 pl-3 pr-1.5 text-[13px]">
      <span className="w-[7px] h-[7px] rounded-full bg-vd-accent shrink-0" />
      {!compact && <span className="min-w-0 truncate font-medium text-vd-accentText">Open · taking orders</span>}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button className="flex items-center gap-1 px-2 py-0.5 rounded-vd-pill font-semibold text-vd-accentText hover:bg-vd-card transition whitespace-nowrap">
            Pause
            <ChevronDown className="w-3 h-3" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-64" align="start">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-vd-text">Pause incoming orders</p>
            <div className="grid grid-cols-2 gap-2">
              {DURATIONS.map(d => (
                <button
                  key={d.id}
                  onClick={() => setSelected(d.id)}
                  className={`text-xs font-medium px-3 py-2 rounded-vd-control border transition ${
                    selected === d.id ? 'vd-seg-active border-vd-accent' : 'bg-vd-card text-vd-body border-vd-border hover:border-vd-accent'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <Button onClick={handlePause} disabled={saving} className="w-full bg-vd-accent hover:opacity-90 text-white">
              {saving ? 'Pausing…' : 'Pause Ordering'}
            </Button>
            <button
              onClick={() => { setOpen(false); navigate(createPageUrl('OrderManagement')); }}
              className="w-full text-xs text-vd-meta hover:text-vd-body"
            >
              Manage orders →
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function formatClock(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatMs(ms) {
  if (ms <= 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}