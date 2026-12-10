import React from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Download, Lock } from 'lucide-react';
import DayEndSummary from './DayEndSummary';
import { formatMoney, formatWindow, formatDayLabel } from '@/lib/businessDay';
import { formatClosedAt } from '@/lib/dayEndHistory';

function CashRow({ label, value, tone }) {
  const cls = tone === 'danger' ? 'text-red-600' : tone === 'warning' ? 'text-amber-600' : 'text-gray-900';
  return (
    <div className="flex items-baseline justify-between py-1.5 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-600">{label}</span>
      <span className={`text-sm font-semibold ${cls}`}>{value}</span>
    </div>
  );
}

// The frozen record exactly as closed. Every figure is read from what was stored
// at close — never recomputed. Fields the stored record lacks render as
// unavailable rather than derived.
export default function DayEndHistoryDetail({ record, onBack, downloadingPdf, onDownloadPdf }) {
  const s = record.summary;
  const cash = record.cash_reconciliation || {};
  const hasSummary = !!s?.headline;

  const Unavailable = ({ label }) => (
    <div className="flex items-baseline justify-between py-1.5 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-600">{label}</span>
      <span className="text-sm text-gray-400 italic">Unavailable in this record</span>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="w-4 h-4 mr-1" /> Back to history</Button>
        <Button variant="outline" size="sm" onClick={onDownloadPdf} disabled={downloadingPdf}>
          <Download className="w-4 h-4 mr-1" /> {downloadingPdf ? 'Preparing…' : 'Re-download PDF'}
        </Button>
      </div>

      <div className="flex items-start gap-2 bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">
        <Lock className="w-4 h-4 mt-0.5" />
        <div>
          <p className="font-semibold">Frozen record — closed {formatDayLabel(record.business_day_start, record.timezone)}</p>
          <p className="text-xs mt-0.5">This is the exact figure set recorded at close. It is read-only and never recomputed from current order data.</p>
        </div>
      </div>

      <div className="bg-gray-50 rounded-lg p-4 space-y-1 text-sm">
        <div className="flex justify-between"><span className="text-gray-500">Business day window</span><span className="font-medium text-gray-800">{formatWindow(record.business_day_start, record.business_day_end, record.timezone)}</span></div>
        <div className="flex justify-between"><span className="text-gray-500">Closed by</span><span className="font-medium text-gray-800">{record.closed_by_name || '—'}</span></div>
        <div className="flex justify-between"><span className="text-gray-500">Closed at</span><span className="font-medium text-gray-800">{formatClosedAt(record)}</span></div>
      </div>

      {hasSummary ? (
        <DayEndSummary data={{ summary: s, currency: record.currency, timezone: record.timezone, businessDayStart: record.business_day_start, businessDayEnd: record.business_day_end }} />
      ) : (
        <div className="border border-gray-200 rounded-lg p-4 text-sm text-gray-500">
          This record predates the current report format — the detailed summary is unavailable. Re-download the original PDF for the full snapshot.
        </div>
      )}

      <div className="border border-gray-200 rounded-lg p-4">
        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Cash reconciliation (as closed)</h4>
        <CashRow label="Expected cash" value={formatMoney(record.currency, cash.expectedCash)} />
        <CashRow label="Opening float" value={formatMoney(record.currency, cash.opening_float)} />
        <CashRow label="Counted cash" value={formatMoney(record.currency, cash.counted_cash)} />
        <CashRow label="Closing float" value={formatMoney(record.currency, cash.closing_float)} />
        <CashRow
          label="Variance"
          value={`${formatMoney(record.currency, cash.variance)}${cash.over_short && cash.over_short !== 'none' ? ` (${cash.over_short})` : ''}`}
          tone={cash.withinTolerance ? 'neutral' : 'warning'}
        />
        <CashRow label="Tolerance (±)" value={formatMoney(record.currency, cash.tolerance)} />
        <CashRow label="Within tolerance" value={cash.withinTolerance ? 'Yes' : 'No'} tone={cash.withinTolerance ? 'neutral' : 'danger'} />
        {cash.unreturnedRiderCash === undefined ? (
          <Unavailable label="Unreturned rider cash" />
        ) : (
          <CashRow label="Unreturned rider cash" value={formatMoney(record.currency, cash.unreturnedRiderCash)} />
        )}
        {cash.notes && <div className="mt-3 text-sm text-gray-600"><span className="font-semibold">Note: </span>{cash.notes}</div>}
      </div>

      {cash.riders?.length > 0 && (
        <div className="border border-gray-200 rounded-lg p-4">
          <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Rider cash (as closed)</h4>
          {cash.riders.map((r) => (
            <div key={r.id} className="flex justify-between py-1.5 text-sm border-b border-gray-100 last:border-0">
              <span className="text-gray-600">{r.name}</span>
              <span className={r.returned ? 'text-gray-900' : 'text-amber-600 font-medium'}>
                {formatMoney(record.currency, r.holds)} {r.returned ? '· returned' : '· NOT returned'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}