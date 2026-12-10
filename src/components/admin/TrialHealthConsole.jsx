import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Phone, MessageCircle, Mail, ExternalLink, Download, PhoneCall, Star, BarChart3, Filter } from 'lucide-react';
import { toast } from 'sonner';
import { createPageUrl } from '@/utils';
import TrialAccountDialog from './TrialAccountDialog';
import TrialLogContactDialog from './TrialLogContactDialog';

const STEP_LABELS = ['Signed up', 'Menu added', 'Zones set', 'Payments', 'Design', 'Link shared', 'First order', 'Fifth order'];

function rowTone(a) {
  if (!a.converted && a.trial_days_left != null && a.trial_days_left <= 3) return 'danger';
  if (a.stalled) return 'warning';
  return 'neutral';
}
const TONE_BORDER = { danger: 'border-red-300 bg-red-50/40', warning: 'border-amber-300 bg-amber-50/40', neutral: 'border-gray-200 bg-white' };
const TONE_DOT = { danger: 'bg-red-500', warning: 'bg-amber-500', neutral: 'bg-gray-300' };

export default function TrialHealthConsole({ user }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState('list'); // list | funnel | cohorts
  const [search, setSearch] = useState('');
  const [fCountry, setFCountry] = useState('all');
  const [fStep, setFStep] = useState('all');
  const [fDays, setFDays] = useState('all');
  const [fPlan, setFPlan] = useState('all');
  const [fContacted, setFContacted] = useState('all');
  const [fSource, setFSource] = useState('all');
  const [selected, setSelected] = useState(null);
  const [logging, setLogging] = useState(null);

  const { data: listData, isLoading } = useQuery({
    queryKey: ['trial-health-list'], queryFn: () => base44.functions.invoke('trialHealth', { action: 'callList' }),
    staleTime: 60 * 1000,
  });
  const accounts = listData?.data?.accounts || [];

  const countries = useMemo(() => {
    const set = new Set(accounts.map((a) => a.country).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [accounts]);

  const filtered = useMemo(() => accounts.filter((a) => {
    if (search) {
      const q = search.toLowerCase();
      if (!(`${a.store_name} ${a.email} ${a.city || ''}`.toLowerCase().includes(q))) return false;
    }
    if (fCountry !== 'all' && a.country !== fCountry) return false;
    if (fStep !== 'all' && String(a.completed) !== fStep) return false;
    if (fDays !== 'all') {
      const d = a.trial_days_left;
      if (fDays === '0' && !(d != null && d <= 0)) return false;
      if (fDays === '3' && !(d != null && d > 0 && d <= 3)) return false;
      if (fDays === '7' && !(d != null && d > 3 && d <= 7)) return false;
      if (fDays === '14' && !(d != null && d > 7)) return false;
    }
    if (fPlan !== 'all' && a.subscription_package !== fPlan) return false;
    if (fSource !== 'all' && a.source !== fSource) return false;
    if (fContacted === 'contacted' && !a.last_contact) return false;
    if (fContacted === 'not_contacted' && a.last_contact) return false;
    if (fContacted === 'due' && !(a.state?.next_follow_up_date && new Date(a.state.next_follow_up_date).getTime() <= Date.now() + 86400000)) return false;
    return true;
  }), [accounts, search, fCountry, fStep, fDays, fPlan, fSource, fContacted]);

  const handleExport = () => {
    const rows = [['Store', 'Country', 'City', 'Signup', 'Days left', 'Steps done', 'Stalled', 'Orders', 'Source', 'Phone', 'WhatsApp', 'Email', 'Pattern', 'Last contact', 'Notes']];
    filtered.forEach((a) => rows.push([a.store_name, a.country, a.city, a.signup_date, a.trial_days_left, a.completed, a.stalled ? 'yes' : 'no', a.order_count, a.source, a.phone, a.whatsapp, a.email, a.pattern?.label || '', a.last_contact?.at || '', a.state?.notes || '']));
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const link = document.createElement('a'); link.href = url; link.download = 'trial-call-list.csv'; link.click(); URL.revokeObjectURL(url);
  };

  const impersonate = (a) => {
    localStorage.setItem('admin_viewing_as', a.vendor_id);
    localStorage.setItem('admin_viewing_as_name', a.store_name);
    window.location.href = createPageUrl('VendorDashboard');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
          {[['list', 'Call List'], ['funnel', 'Funnel'], ['cohorts', 'Cohorts']].map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${tab === id ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>{label}</button>
          ))}
        </div>
        {tab === 'list' && (
          <Button variant="outline" size="sm" onClick={handleExport}><Download className="w-4 h-4 mr-2" />Export CSV</Button>
        )}
      </div>

      {tab === 'list' && (
        <>
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            <div className="lg:col-span-2 relative">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input placeholder="Search name, email, city…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={fCountry} onValueChange={setFCountry}><SelectTrigger className="w-full"><SelectValue placeholder="Country" /></SelectTrigger><SelectContent>{countries.map((c) => <SelectItem key={c} value={c}>{c === 'all' ? 'All countries' : c}</SelectItem>)}</SelectContent></Select>
            <Select value={fStep} onValueChange={setFStep}><SelectTrigger className="w-full"><SelectValue placeholder="Step" /></SelectTrigger><SelectContent><SelectItem value="all">All steps</SelectItem>{STEP_LABELS.map((l, i) => <SelectItem key={i} value={String(i)}>{i}. {l}</SelectItem>)}</SelectContent></Select>
            <Select value={fDays} onValueChange={setFDays}><SelectTrigger className="w-full"><SelectValue placeholder="Days left" /></SelectTrigger><SelectContent><SelectItem value="all">Any days</SelectItem><SelectItem value="0">Expired</SelectItem><SelectItem value="3">1–3 days</SelectItem><SelectItem value="7">4–7 days</SelectItem><SelectItem value="14">8+ days</SelectItem></SelectContent></Select>
            <Select value={fPlan} onValueChange={setFPlan}><SelectTrigger className="w-full"><SelectValue placeholder="Plan" /></SelectTrigger><SelectContent><SelectItem value="all">All plans</SelectItem><SelectItem value="starter">Starter</SelectItem><SelectItem value="standard">Standard</SelectItem><SelectItem value="all_in_one">All-in-One</SelectItem></SelectContent></Select>
            <Select value={fSource} onValueChange={setFSource}><SelectTrigger className="w-full"><SelectValue placeholder="Source" /></SelectTrigger><SelectContent><SelectItem value="all">All sources</SelectItem><SelectItem value="organic">Organic</SelectItem><SelectItem value="admin_created">Admin-created</SelectItem><SelectItem value="website">Website</SelectItem><SelectItem value="referral">Referral</SelectItem><SelectItem value="social_media">Social media</SelectItem></SelectContent></Select>
            <Select value={fContacted} onValueChange={setFContacted}><SelectTrigger className="w-full"><SelectValue placeholder="Contacted" /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem><SelectItem value="contacted">Contacted</SelectItem><SelectItem value="not_contacted">Not contacted</SelectItem><SelectItem value="due">Follow-up due</SelectItem></SelectContent></Select>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-gray-100"><PhoneCall className="w-12 h-12 mx-auto mb-3 text-gray-300" /><p className="text-gray-500">No accounts match these filters.</p></div>
          ) : (
            <div className="space-y-2">
              {filtered.map((a) => {
                const tone = rowTone(a);
                const due = a.state?.next_follow_up_date && new Date(a.state.next_follow_up_date).getTime() <= Date.now() + 86400000;
                return (
                  <div key={a.vendor_id} className={`rounded-2xl border p-4 shadow-sm ${TONE_BORDER[tone]}`}>
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className={`w-2.5 h-2.5 rounded-full mt-1.5 ${TONE_DOT[tone]}`} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button onClick={() => setSelected(a.vendor_id)} className="font-semibold text-gray-900 hover:underline truncate">{a.store_name}</button>
                            {due && <Badge className="bg-blue-500">Follow-up due</Badge>}
                            {a.stalled && <Badge className="bg-amber-500">Stalled {a.stall_hours}h</Badge>}
                            {!a.converted && a.trial_days_left != null && a.trial_days_left <= 3 && <Badge className="bg-red-500">{a.trial_days_left}d left</Badge>}
                            {a.converted && <Badge className="bg-green-500">Converted</Badge>}
                            {a.restaurant_disabled && <Badge className="bg-red-600">Disabled</Badge>}
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {a.city || '—'}, {a.country || '—'} · signed up {a.signup_date ? new Date(a.signup_date).toLocaleDateString() : '—'} · {a.trial_days_left != null ? `${a.trial_days_left}d left` : 'no trial'}
                          </p>
                          <p className="text-xs text-gray-500">
                            {a.completed}/5 steps · stuck at {STEP_LABELS[a.reached_step] || 'done'} · last active {a.last_activity_at ? new Date(a.last_activity_at).toLocaleDateString() : '—'} · {a.order_count} orders
                          </p>
                          {a.pattern && <p className="text-xs text-amber-700 mt-1"><span className="font-medium">{a.pattern.label}:</span> {a.pattern.talkingPoint}</p>}
                          {a.last_contact && <p className="text-xs text-gray-400 mt-1">Last contact: {a.last_contact.channel} — {a.last_contact.outcome} · {new Date(a.last_contact.at).toLocaleDateString()}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {a.whatsapp && <a href={`https://wa.me/${a.whatsapp.replace(/[^0-9]/g, '')}`} target="_blank" rel="noopener noreferrer" className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center text-green-600 hover:bg-green-100"><MessageCircle className="w-4 h-4" /></a>}
                        {a.phone && <a href={`tel:${a.phone}`} className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 hover:bg-blue-100"><Phone className="w-4 h-4" /></a>}
                        {a.email && <a href={`mailto:${a.email}`} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-600 hover:bg-gray-200"><Mail className="w-4 h-4" /></a>}
                        <Button size="sm" variant="outline" onClick={() => setLogging(a)}><PhoneCall className="w-4 h-4 mr-1" />Log call</Button>
                        <Button size="sm" variant="outline" onClick={() => impersonate(a)} title="Open this vendor's account"><ExternalLink className="w-4 h-4" /></Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'funnel' && <FunnelTab />}
      {tab === 'cohorts' && <CohortsTab />}

      {selected && <TrialAccountDialog vendorId={selected} user={user} onClose={() => setSelected(null)} onLog={(a) => { setSelected(null); setLogging(a); }} />}
      {logging && <TrialLogContactDialog account={logging} user={user} onClose={() => setLogging(null)} onSaved={() => { setLogging(null); qc.invalidateQueries({ queryKey: ['trial-health-list'] }); }} />}
    </div>
  );
}

function FunnelTab() {
  const { data, isLoading } = useQuery({ queryKey: ['trial-health-funnel'], queryFn: () => base44.functions.invoke('trialHealth', { action: 'funnel' }), staleTime: 60 * 1000 });
  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>;
  const f = data?.data;
  if (!f) return null;
  const max = Math.max(...f.funnel, 1);
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
      <h3 className="font-semibold text-gray-900 mb-1">Onboarding funnel — current trials</h3>
      <p className="text-sm text-gray-500 mb-5">Where trials stall. The biggest drop-off is a product problem to fix, not a list of people to call.</p>
      <div className="space-y-3">
        {f.step_labels.map((label, i) => {
          const count = f.funnel[i] || 0;
          return (
            <div key={i} className="flex items-center gap-3">
              <div className="w-40 text-sm text-gray-600 shrink-0">{i}. {label}</div>
              <div className="flex-1 bg-gray-100 rounded-full h-7 overflow-hidden relative">
                <div className="h-7 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all" style={{ width: `${(count / max) * 100}%` }} />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-700">{count}</span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-gray-400 mt-5">Total current trials: {f.total_trials}</p>
    </div>
  );
}

function CohortsTab() {
  const { data, isLoading } = useQuery({ queryKey: ['trial-health-cohorts'], queryFn: () => base44.functions.invoke('trialHealth', { action: 'cohorts' }), staleTime: 60 * 1000 });
  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>;
  const c = data?.data;
  if (!c) return null;
  const table = (title, obj) => (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
      <h4 className="font-semibold text-gray-900 mb-3">{title}</h4>
      <div className="space-y-1">
        {Object.entries(obj).map(([k, v]) => (
          <div key={k} className="flex items-center justify-between text-sm py-1.5 border-b border-gray-50">
            <span className="text-gray-600">{k}</span>
            <span className="text-gray-900 font-medium">{v.converted}/{v.total} <span className="text-green-600 ml-2">{v.rate}%</span></span>
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        {table('Conversion by month', c.by_month)}
        {table('Conversion by country', c.by_country)}
        {table('Conversion by source', c.by_source)}
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <h4 className="font-semibold text-gray-900 mb-2">Median time to first order</h4>
          <p className="text-3xl font-bold text-gray-900">{c.median_days_to_first_order != null ? `${c.median_days_to_first_order} days` : '—'}</p>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <h4 className="font-semibold text-gray-900 mb-2">Contacted vs not contacted</h4>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-gray-600">Contacted</span><span className="font-medium">{c.contacted_vs_not.contacted.converted}/{c.contacted_vs_not.contacted.total} ({c.contacted_vs_not.contacted.rate}%)</span></div>
            <div className="flex justify-between"><span className="text-gray-600">Not contacted</span><span className="font-medium">{c.contacted_vs_not.not_contacted.converted}/{c.contacted_vs_not.not_contacted.total} ({c.contacted_vs_not.not_contacted.rate}%)</span></div>
            <p className="text-xs text-gray-400 mt-2">This is what proves whether the calling is worth the hours.</p>
          </div>
        </div>
      </div>
    </div>
  );
}