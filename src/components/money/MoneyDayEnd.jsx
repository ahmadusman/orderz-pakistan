import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import DayEndDialog from '@/components/dayend/DayEndDialog';
import DayEndHistory from '@/pages/DayEndHistory';
import { CalendarCheck } from 'lucide-react';

// Day End — the close-out flow (previously reachable only from the dashboard)
// plus the frozen close-out history, merged into one tab.
export default function MoneyDayEnd({ user }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-2">
      <div className="px-4 sm:px-6 pt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Day End</h1>
          <p className="text-sm text-gray-500">Close out the trading day, then review the frozen history below.</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <CalendarCheck className="w-4 h-4 mr-2" /> Run Day End
        </Button>
      </div>
      <DayEndHistory />
      <DayEndDialog open={open} onClose={() => setOpen(false)} vendor={user} />
    </div>
  );
}