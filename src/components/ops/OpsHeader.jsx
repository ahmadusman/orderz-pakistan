import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import SegmentedControl from '@/components/dashboard/SegmentedControl';
import { Search, Bike, Calendar, SortDesc, SortAsc } from 'lucide-react';
import { OPS_STATUS_TABS, OPS_CHANNELS } from '@/lib/opsFilters';

// The ONE filter row shared by both views (List + Delivery board) — two rows:
//   Row 1: view switch · status tabs with counts · Riders
//   Row 2: search, channel, date range, sort — one line, wrapping only below 1100px.
// Every control here scopes the single filtered order set the page hands to
// both views — there are no per-view filters anywhere on the screen.
export default function OpsHeader({
  view, onViewChange,
  statusTab, onStatusTabChange, statusCounts = {},
  channel, onChannelChange,
  search, onSearchChange,
  dateFrom, onDateFromChange,
  dateTo, onDateToDateChange,
  sortBy, onSortByChange, sortDesc, onToggleSortDesc,
  unpaidOnly, onToggleUnpaid,
  onOpenRiders,
}) {
  return (
    <div className="space-y-2.5">
      {/* Row 1 — view switch, status tabs, riders */}
      <div className="flex items-center gap-3">
        <div className="shrink-0">
          <SegmentedControl
            value={view}
            onChange={onViewChange}
            ariaLabel="Orders view"
            options={[{ value: 'list', label: 'List' }, { value: 'board', label: 'Delivery board' }]}
          />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar">
          {OPS_STATUS_TABS.map((t) => {
            const active = statusTab === t.value;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => onStatusTabChange(t.value)}
                aria-pressed={active}
                className={`shrink-0 whitespace-nowrap rounded-vd-pill px-3 py-1.5 text-[13px] font-semibold transition ${
                  active ? 'vd-seg-on' : 'bg-vd-muted text-vd-meta hover:text-vd-body'
                }`}
              >
                {t.label}
                <span className={`ml-1.5 text-xs font-medium ${active ? 'text-vd-meta' : 'text-vd-meta opacity-80'}`}>{statusCounts[t.value] ?? 0}</span>
              </button>
            );
          })}
        </div>
        {/* Payment filter, NOT a status tab: it narrows the same list to the
            money still owed on udhaar. Off by default. */}
        <button
          type="button"
          onClick={onToggleUnpaid}
          aria-pressed={!!unpaidOnly}
          title="Show only orders with money still owed on udhaar"
          className={`shrink-0 whitespace-nowrap rounded-vd-pill px-3 py-1.5 text-[13px] font-semibold transition ${
            unpaidOnly ? 'bg-vd-warnChip text-vd-warnChipText' : 'bg-vd-muted text-vd-meta hover:text-vd-body'
          }`}
        >
          Unpaid / Udhaar
        </button>
        <Button size="sm" variant="outline" onClick={onOpenRiders} className="flex shrink-0 items-center gap-1.5 rounded-vd-control">
          <Bike className="h-4 w-4" /> Riders
        </Button>
      </div>

      {/* Row 2 — search, channel, date range, sort. One line at ≥1100px. */}
      <div className="flex flex-wrap items-center gap-2 min-[1100px]:flex-nowrap">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vd-meta" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search order, customer, phone"
            className="rounded-vd-control pl-10"
          />
        </div>
        <div className="min-w-[140px] min-[1100px]:w-44">
          <Select value={channel} onValueChange={onChannelChange}>
            <SelectTrigger className="w-full rounded-vd-control"><SelectValue /></SelectTrigger>
            <SelectContent>
              {OPS_CHANNELS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-vd-control border border-vd-divider bg-vd-card px-2 min-[1100px]:w-72 min-[1100px]:flex-none">
          <Calendar className="h-4 w-4 shrink-0 text-vd-meta" />
          <input
            type="date" value={dateFrom} onChange={(e) => onDateFromChange(e.target.value)}
            aria-label="From date"
            className="min-w-0 flex-1 bg-transparent py-2 text-sm text-vd-body outline-none"
          />
          <span className="text-xs text-vd-meta">→</span>
          <input
            type="date" value={dateTo} onChange={(e) => onDateToDateChange(e.target.value)}
            aria-label="To date"
            className="min-w-0 flex-1 bg-transparent py-2 text-sm text-vd-body outline-none"
          />
        </div>
        <div className="min-w-[130px] min-[1100px]:w-40">
          <Select value={sortBy} onValueChange={onSortByChange}>
            <SelectTrigger className="w-full rounded-vd-control"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="date">Sort by date</SelectItem>
              <SelectItem value="total">Sort by total</SelectItem>
              <SelectItem value="customer">Sort by customer</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button variant="outline" onClick={onToggleSortDesc} className="flex items-center gap-1.5 rounded-vd-control">
          {sortDesc ? <SortDesc className="h-4 w-4" /> : <SortAsc className="h-4 w-4" />}
          {sortDesc ? 'Newest first' : 'Oldest first'}
        </Button>
      </div>
    </div>
  );
}