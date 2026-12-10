import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import MoneyToday from '@/components/money/MoneyToday';
import CashManagement from '@/pages/CashManagement';
import MoneyDayEnd from '@/components/money/MoneyDayEnd';
import MoneyInsights from '@/components/money/MoneyInsights';
import MoneyAudits from '@/components/money/MoneyAudits';
import { CalendarClock, Wallet, CalendarCheck, BarChart3, ShieldAlert } from 'lucide-react';

const TABS = ['today', 'cash', 'day_end', 'insights', 'audits'];

// The Money section — one surface for every financial window: today's numbers,
// tills & rider cash, day end, insights and audits. Legacy routes
// (/CashManagement, /DayEndHistory, /OrderSources, …) redirect here with a
// ?tab= deep link so old bookmarks keep landing on the right screen.
export default function Money() {
  const { effectiveUser: user, isLoading: resolvingVendor } = useEffectiveVendor();
  const [params, setParams] = useSearchParams();

  const tabParam = params.get('tab');
  const tab = TABS.includes(tabParam) ? tabParam : 'today';

  const setTab = (t) => {
    const next = new URLSearchParams(params);
    next.set('tab', t);
    next.delete('view');
    next.delete('sub');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if (!resolvingVendor && !user) base44.auth.redirectToLogin();
  }, [user, resolvingVendor]);

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      <Tabs value={tab} onValueChange={setTab}>
        <div className="px-4 md:px-6 pt-4">
          <TabsList className="w-full sm:w-auto flex-wrap h-auto sm:h-10 gap-1">
            <TabsTrigger value="today" className="gap-1.5"><CalendarClock className="w-4 h-4" /> Today</TabsTrigger>
            <TabsTrigger value="cash" className="gap-1.5"><Wallet className="w-4 h-4" /> Cash</TabsTrigger>
            <TabsTrigger value="day_end" className="gap-1.5"><CalendarCheck className="w-4 h-4" /> Day End</TabsTrigger>
            <TabsTrigger value="insights" className="gap-1.5"><BarChart3 className="w-4 h-4" /> Insights</TabsTrigger>
            <TabsTrigger value="audits" className="gap-1.5"><ShieldAlert className="w-4 h-4" /> Audits</TabsTrigger>
          </TabsList>
        </div>
        {tab === 'today' && <MoneyToday user={user} onGoTab={setTab} />}
        {tab === 'cash' && <CashManagement />}
        {tab === 'day_end' && <MoneyDayEnd user={user} />}
        {tab === 'insights' && <MoneyInsights />}
        {tab === 'audits' && <MoneyAudits />}
      </Tabs>
    </div>
  );
}