import React from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, Phone, MessageCircle, Mail, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { createPageUrl } from '@/utils';
import { useQueryClient } from '@tanstack/react-query';
import AdminVendorActions from './AdminVendorActions';

const STEP_LABELS = ['Signed up', 'Menu added', 'Zones set', 'Payments', 'Design', 'Link shared', 'First order', 'Fifth order'];

export default function TrialAccountDialog({ vendorId, user, onClose, onLog }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['trial-health-account', vendorId],
    queryFn: () => base44.functions.invoke('trialHealth', { action: 'account', vendor_id: vendorId }),
    enabled: !!vendorId, staleTime: 30 * 1000,
  });
  const d = data?.data;
  const s = d?.summary;

  const impersonate = () => {
    if (!s) return;
    localStorage.setItem('admin_viewing_as', s.vendor_id);
    localStorage.setItem('admin_viewing_as_name', s.store_name);
    window.location.href = createPageUrl('VendorDashboard');
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2">
            <span>{s?.store_name || 'Loading…'}</span>
            {s && <Button size="sm" onClick={impersonate}><ExternalLink className="w-4 h-4 mr-1" />Open vendor account</Button>}
          </DialogTitle>
        </DialogHeader>
        {isLoading || !s ? (
          <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>
        ) : (
          <div className="space-y-5 py-2">
            <div className="flex flex-wrap gap-2">
              {s.stalled && <Badge className="bg-amber-500">Stalled {s.stall_hours}h</Badge>}
              {!s.converted && s.trial_days_left != null && s.trial_days_left <= 3 && <Badge className="bg-red-500">{s.trial_days_left}d left</Badge>}
              {s.converted && <Badge className="bg-green-500">Converted</Badge>}
              {s.restaurant_disabled && <Badge className="bg-red-600">Restaurant disabled</Badge>}
              <Badge variant="outline">{s.subscription_package}</Badge>
              <Badge variant="outline">{s.source}</Badge>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              <div><p className="text-gray-400 text-xs">City, Country</p><p className="font-medium">{s.city || '—'}, {s.country || '—'}</p></div>
              <div><p className="text-gray-400 text-xs">Signup</p><p className="font-medium">{s.signup_date ? new Date(s.signup_date).toLocaleDateString() : '—'}</p></div>
              <div><p className="text-gray-400 text-xs">Days left</p><p className="font-medium">{s.trial_days_left != null ? s.trial_days_left : '—'}</p></div>
              <div><p className="text-gray-400 text-xs">Orders</p><p className="font-medium">{s.order_count}</p></div>
              <div><p className="text-gray-400 text-xs">Menu items</p><p className="font-medium">{d.menu_count} ({d.menu_with_photos} with photos)</p></div>
              <div><p className="text-gray-400 text-xs">Last active</p><p className="font-medium">{s.last_activity_at ? new Date(s.last_activity_at).toLocaleDateString() : '—'}</p></div>
              <div><p className="text-gray-400 text-xs">Reached step</p><p className="font-medium">{STEP_LABELS[s.reached_step]} ({s.reached_step}/5)</p></div>
              <div><p className="text-gray-400 text-xs">Last contacted</p><p className="font-medium">{s.last_contact ? new Date(s.last_contact.at).toLocaleDateString() : '—'}</p></div>
            </div>

            <div className="flex gap-2">
              {s.whatsapp && <a href={`https://wa.me/${s.whatsapp.replace(/[^0-9]/g, '')}`} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="outline"><MessageCircle className="w-4 h-4 mr-1" />WhatsApp</Button></a>}
              {s.phone && <a href={`tel:${s.phone}`}><Button size="sm" variant="outline"><Phone className="w-4 h-4 mr-1" />Call</Button></a>}
              {s.email && <a href={`mailto:${s.email}`}><Button size="sm" variant="outline"><Mail className="w-4 h-4 mr-1" />Email</Button></a>}
              <Button size="sm" onClick={() => onLog(s)}>Log contact</Button>
            </div>

            {s.pattern && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm">
                <p className="font-medium text-amber-800">{s.pattern.label}</p>
                <p className="text-amber-700 mt-0.5">{s.pattern.talkingPoint}</p>
              </div>
            )}

            {d.features.length > 0 && (
              <div><p className="text-xs font-semibold text-gray-500 uppercase mb-1">Features touched</p><div className="flex flex-wrap gap-1">{d.features.map((f) => <Badge key={f} variant="outline">{f}</Badge>)}</div></div>
            )}

            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Setup steps</p>
              <div className="space-y-1">
                {s.setup_steps.map((st) => (
                  <div key={st.id} className="flex items-center gap-2 text-sm">
                    <span className={`w-2 h-2 rounded-full ${st.done ? 'bg-green-500' : 'bg-gray-300'}`} />
                    <span className={st.done ? 'text-gray-700' : 'text-gray-400'}>{st.title}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Activity timeline</p>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {d.timeline.map((t, i) => (
                  <div key={i} className="flex justify-between text-sm border-b border-gray-50 py-1">
                    <span className="text-gray-600">{t.label}</span>
                    <span className="text-gray-400 text-xs">{t.at ? new Date(t.at).toLocaleString() : '—'}</span>
                  </div>
                ))}
              </div>
            </div>

            <AdminVendorActions summary={s} onChanged={() => {
              qc.invalidateQueries({ queryKey: ['trial-health-account', vendorId] });
              qc.invalidateQueries({ queryKey: ['trial-health-list'] });
            }} />

            {d.contacts.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Contact history</p>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {d.contacts.map((c, i) => (
                    <div key={i} className="text-sm border-b border-gray-50 py-1">
                      <div className="flex justify-between"><span className="font-medium text-gray-700">{c.channel} — {c.outcome}</span><span className="text-gray-400 text-xs">{new Date(c.created_date).toLocaleDateString()}</span></div>
                      {c.note && <p className="text-gray-500 text-xs">{c.note}</p>}
                      {c.follow_up_date && <p className="text-blue-500 text-xs">Follow-up: {c.follow_up_date}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}