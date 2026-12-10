import React, { useEffect, useState, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/dashboard/EmptyState';
import { useDayEnd, loadProgress, saveProgress, clearProgress } from './useDayEnd';
import DayEndSummary from './DayEndSummary';
import DayEndCashRecon from './DayEndCashRecon';
import DayEndConfirm from './DayEndConfirm';
import { toast } from '@/lib/dialogs';
import { formatDayLabel } from '@/lib/businessDay';
import { Download, Mail, MessageCircle, AlertCircle } from 'lucide-react';

const STEPS = ['Review the day', 'Cash reconciliation', 'Confirm and close'];

export default function DayEndDialog({ open, onClose, vendor }) {
  const vendorId = vendor?.id;
  const { data, loading, error, compute, close, downloadPdf } = useDayEnd(vendorId);
  const [step, setStep] = useState(1);
  const [closing, setClosing] = useState(false);
  const [closedRecordId, setClosedRecordId] = useState(null);
  const [justClosed, setJustClosed] = useState(null);
  // '' = today's trading day (the default). A picked date re-computes the
  // business day that started on that calendar date, so a missed close-out
  // can be finished retroactively without waiting for the clock.
  const [selectedDate, setSelectedDate] = useState('');
  const [values, setValues] = useState({ opening_float: '', counted_cash: '', closing_float: '', variance_notes: '' });

  // Load on open
  useEffect(() => {
    if (open && vendorId) {
      compute();
      (async () => {
        try {
          const prev = await base44.entities.DayEndRecord.filter({ vendor_id: vendorId, status: 'closed' }, '-business_day_start', 1);
          if (prev.length > 0 && prev[0].cash_reconciliation?.closing_float) {
            setValues((v) => ({ ...v, opening_float: String(prev[0].cash_reconciliation.closing_float) }));
          }
        } catch {}
      })();
      setStep(1); setJustClosed(null); setClosedRecordId(null); setSelectedDate('');
    }
  }, [open, vendorId]);

  const selectDay = (d) => {
    setSelectedDate(d || '');
    setStep(1); setJustClosed(null); setClosedRecordId(null);
    compute(d || undefined);
  };
  const handleDateChange = (e) => selectDay(e.target.value || '');

  // Restore progress + detect already-closed day
  useEffect(() => {
    if (data?.businessDayStart) {
      const saved = loadProgress(vendorId, data.businessDayStart);
      if (saved) setValues((v) => ({ ...v, ...saved }));
      if (data.alreadyClosedId) setClosedRecordId(data.alreadyClosedId);
    }
  }, [data?.businessDayStart]);

  useEffect(() => {
    if (data?.businessDayStart) saveProgress(vendorId, data.businessDayStart, values);
  }, [values, data?.businessDayStart]);

  const handleCloseDay = useCallback(async () => {
    setClosing(true);
    try {
      const res = await close({
        businessDayStart: data.businessDayStart,
        counted_cash: Number(values.counted_cash) || 0,
        opening_float: Number(values.opening_float) || 0,
        closing_float: Number(values.closing_float) || 0,
        variance_notes: values.variance_notes,
      });
      if (res.error) { toast.error(res.error); setClosing(false); return; }
      const rec = res.record;
      setClosedRecordId(rec.id);
      setJustClosed(rec);
      clearProgress(vendorId, data.businessDayStart);
      toast.success(`Day closed — ${formatDayLabel(rec.business_day_start, rec.timezone)}`);
    } catch (e) {
      toast.error(e.message || 'Failed to close the day');
    } finally {
      setClosing(false);
    }
  }, [data, values, close, vendorId]);

  const expected = data?.cash?.expectedCash || 0;
  const opening = Number(values.opening_float) || 0;
  const counted = Number(values.counted_cash) || 0;
  const variance = counted - (expected + opening);
  const tolerance = data ? Math.min(Math.abs(expected + opening) * (data.settings.cash_tolerance_pct / 100), data.settings.cash_tolerance_flat) : 0;
  const withinTolerance = Math.abs(variance) <= tolerance;
  const noteMissing = !withinTolerance && !(values.variance_notes && values.variance_notes.trim());
  const canClose = data && !closedRecordId && !noteMissing;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Day End close-out</DialogTitle>
          <DialogDescription>
            {data ? formatDayLabel(data.businessDayStart, data.timezone) : 'Loading the business day…'}
          </DialogDescription>
        </DialogHeader>

        {/* Trading-day picker — retroactive close-outs for missed days. The
            backend anchors the picked calendar date to the store's rollover
            time in the store's own timezone. */}
        <div className="flex items-center gap-2">
          <label htmlFor="day-end-date" className="text-xs text-gray-500">Trading day</label>
          <input
            id="day-end-date"
            type="date"
            className="h-8 rounded-md border border-gray-200 px-2 text-xs"
            value={selectedDate}
            max={new Date().toISOString().slice(0, 10)}
            onChange={handleDateChange}
            disabled={loading}
          />
          {selectedDate && (
            <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => selectDay('')} disabled={loading}>
              Today
            </Button>
          )}
        </div>

        {closedRecordId && (
          <div className="flex items-start gap-2 bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-800">
            <AlertCircle className="w-4 h-4 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">This day is closed and frozen.</p>
              {justClosed && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => downloadPdf(closedRecordId)}><Download className="w-4 h-4 mr-1" /> Download PDF</Button>
                  <Button size="sm" variant="outline" onClick={() => shareEmail(vendor, justClosed)}><Mail className="w-4 h-4 mr-1" /> Email summary</Button>
                  <Button size="sm" variant="outline" onClick={() => shareWhatsapp(vendor, justClosed)}><MessageCircle className="w-4 h-4 mr-1" /> WhatsApp</Button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Stepper */}
        <div className="flex items-center gap-2">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const active = step === n;
            return (
              <div key={n} className={`flex items-center gap-2 text-xs ${active ? 'text-gray-900' : 'text-gray-400'}`}>
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${active ? 'bg-gray-900 text-white' : 'bg-gray-200'}`}>{n}</span>
                <span className="hidden sm:inline">{label}</span>
                {i < 2 && <span className="text-gray-300">→</span>}
              </div>
            );
          })}
        </div>

        {/* Body */}
        {loading ? (
          <div className="space-y-2"><Skeleton className="h-8 w-full" /><Skeleton className="h-32 w-full" /><Skeleton className="h-32 w-full" /></div>
        ) : error ? (
          <EmptyState icon={AlertCircle} title="Couldn't load the day" description={error} action={{ label: 'Retry', onClick: () => compute() }} />
        ) : data ? (
          <>
            {step === 1 && <DayEndSummary data={data} />}
            {step === 2 && <DayEndCashRecon data={data} values={values} onChange={setValues} />}
            {step === 3 && <DayEndConfirm data={data} values={values} />}
          </>
        ) : null}

        {/* Footer */}
        {!closedRecordId && data && (
          <div className="flex items-center justify-between pt-2 border-t border-gray-100">
            <Button variant="ghost" onClick={onClose}>Save &amp; exit</Button>
            <div className="flex gap-2">
              {step > 1 && <Button variant="outline" onClick={() => setStep(step - 1)}>Back</Button>}
              {step < 3 && <Button onClick={() => setStep(step + 1)} disabled={step === 2 && noteMissing}>{step === 2 && noteMissing ? 'Note required' : 'Continue'}</Button>}
              {step === 3 && <Button onClick={handleCloseDay} disabled={!canClose || closing}>{closing ? 'Closing…' : 'Close the day'}</Button>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function shareEmail(vendor, rec) {
  const s = rec.summary;
  const body = `Day End — ${formatDayLabel(rec.business_day_start, rec.timezone)}\nRevenue: ${rec.currency} ${s.headline.totalRevenue.toFixed(2)}\nOrders: ${s.headline.totalOrders}\nCounted cash: ${rec.currency} ${rec.cash_reconciliation.counted_cash}\nVariance: ${rec.currency} ${rec.cash_reconciliation.variance} (${rec.cash_reconciliation.over_short})`;
  base44.integrations.Core.SendEmail({ to: vendor.vendor_email || '', subject: `Day End Report — ${formatDayLabel(rec.business_day_start, rec.timezone)}`, body })
    .then(() => toast.success('Summary emailed'))
    .catch(() => toast.error('Email failed — is your address registered?'));
}

function shareWhatsapp(vendor, rec) {
  const s = rec.summary;
  const text = `*Day End — ${formatDayLabel(rec.business_day_start, rec.timezone)}*\nRevenue: ${rec.currency} ${s.headline.totalRevenue.toFixed(2)}\nOrders: ${s.headline.totalOrders}\nCounted cash: ${rec.currency} ${rec.cash_reconciliation.counted_cash}\nVariance: ${rec.currency} ${rec.cash_reconciliation.variance} (${rec.cash_reconciliation.over_short})`;
  const num = (vendor.vendor_whatsapp || vendor.vendor_phone || '').replace(/[^0-9]/g, '');
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(text)}`, '_blank');
}