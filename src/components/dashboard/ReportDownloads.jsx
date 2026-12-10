import React from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';

// Performance band, card 7 — Report downloads: one flex row, three outline
// buttons right. Same generateSalesReport backend function as before.
export default function ReportDownloads({ className }) {
  const [busy, setBusy] = React.useState(null);

  const handleDownload = async (reportType) => {
    setBusy(reportType);
    try {
      const response = await base44.functions.invoke('generateSalesReport', { type: reportType });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportType}_sales_report.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
    } catch (error) {
      toast.error('Failed to download report: ' + (error.message || ''));
    }
    setBusy(null);
  };

  const btn = 'inline-flex h-9 items-center rounded-vd-control border border-vd-border bg-vd-card px-3.5 text-[13px] font-semibold text-vd-body transition hover:border-vd-accent disabled:opacity-50';

  return (
    <div className={`vd-card flex flex-wrap items-center justify-between gap-3 px-5 py-[18px] ${className || ''}`}>
      <div>
        <h3 className="vd-h3">Report downloads</h3>
        <p className="mt-0.5 text-[13px] text-vd-meta">Sales, orders and payments as a file</p>
      </div>
      <div className="flex gap-2">
        <button type="button" className={btn} onClick={() => handleDownload('daily')} disabled={busy === 'daily'}>Daily</button>
        <button type="button" className={btn} onClick={() => handleDownload('weekly')} disabled={busy === 'weekly'}>Weekly</button>
        <button type="button" className={btn} onClick={() => handleDownload('monthly')} disabled={busy === 'monthly'}>Monthly</button>
      </div>
    </div>
  );
}