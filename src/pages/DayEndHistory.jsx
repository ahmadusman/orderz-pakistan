import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { vendorScope } from '@/lib/vendorScope';
import { CalendarCheck } from 'lucide-react';
import EmptyState from '@/components/dashboard/EmptyState';
import { Skeleton } from '@/components/ui/skeleton';
import DayEndHistoryFilters from '@/components/dayend/DayEndHistoryFilters';
import DayEndHistoryList from '@/components/dayend/DayEndHistoryList';
import DayEndHistoryDetail from '@/components/dayend/DayEndHistoryDetail';
import { filterRecords, downloadCsv, downloadXls, downloadDayEndPdf } from '@/lib/dayEndHistory';

// Read-only history of frozen Day End close-outs. Resolves the effective vendor
// (admin impersonation) and scopes every query with vendorScope() so a missing
// vendor id fails loudly instead of leaking every vendor's records.
export default function DayEndHistory() {
  const navigate = useNavigate();
  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  const vendorId = effectiveUser?.id;

  const [filters, setFilters] = useState({ from: '', to: '', aboveToleranceOnly: false });
  const [selectedId, setSelectedId] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const { data: records, isLoading } = useQuery({
    queryKey: ['day-end-history', vendorId],
    queryFn: () => base44.entities.DayEndRecord.filter(
      vendorScope(vendorId, { status: 'closed' }),
      '-business_day_start',
      500
    ),
    enabled: !!vendorId,
  });

  const filtered = useMemo(() => filterRecords(records, filters), [records, filters]);

  const selected = useMemo(
    () => (records || []).find((r) => r.id === selectedId) || null,
    [records, selectedId]
  );

  const handleDownloadPdf = async () => {
    if (!selected) return;
    setDownloadingPdf(true);
    try {
      await downloadDayEndPdf(selected.id);
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (resolvingVendor || isLoading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (selected) {
    return (
      <div className="p-4 sm:p-6 max-w-4xl mx-auto">
        <DayEndHistoryDetail
          record={selected}
          onBack={() => setSelectedId(null)}
          downloadingPdf={downloadingPdf}
          onDownloadPdf={handleDownloadPdf}
        />
      </div>
    );
  }

  const hasRecords = records && records.length > 0;

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Day End History</h1>
        <p className="text-sm text-gray-500">Frozen end-of-day close-outs — revenue, cash variance and who closed each day.</p>
      </div>

      <DayEndHistoryFilters
        filters={filters}
        onChange={setFilters}
        onExportCsv={() => downloadCsv(filtered)}
        onExportXls={() => downloadXls(filtered)}
        disabled={filtered.length === 0}
      />

      {filtered.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg min-h-[320px] flex items-center justify-center">
          <EmptyState
            icon={CalendarCheck}
            title={hasRecords ? 'No records match these filters' : 'No closed days yet'}
            description={hasRecords
              ? 'Try widening the date range or clearing the variance filter.'
              : 'Your day-end records will appear here once you close your first day.'}
            action={hasRecords
              ? { label: 'Clear filters', onClick: () => setFilters({ from: '', to: '', aboveToleranceOnly: false }) }
              : { label: 'Close today →', onClick: () => navigate('/VendorDashboard') }}
          />
        </div>
      ) : (
        <DayEndHistoryList records={filtered} onOpen={(r) => setSelectedId(r.id)} />
      )}

      {filtered.some((r) => !r.cash_reconciliation?.withinTolerance) && (
        <p className="text-xs text-amber-700 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
          Days tinted amber/red have cash variance above tolerance — a repeated shortfall on the same shift is the pattern this screen exists to surface.
        </p>
      )}
    </div>
  );
}