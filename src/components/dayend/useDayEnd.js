import { useState, useCallback } from 'react';
import { base44 } from '@/api/base44Client';

// Day End data + actions. Progress (counted cash, floats, notes) is persisted
// to localStorage keyed by vendor + business day so re-entering resumes.
export function useDayEnd(vendorId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const compute = useCallback(async (date) => {
    setLoading(true); setError(null);
    try {
      const res = await base44.functions.invoke('dayEndReport', { action: 'compute', date: date || undefined });
      setData(res.data);
      return res.data;
    } catch (e) {
      setError(e.message || 'Failed to load day-end data');
      return null;
    } finally {
      setLoading(false);
    }
  }, [vendorId]);

  const close = useCallback(async (payload) => {
    const res = await base44.functions.invoke('dayEndReport', { action: 'close', ...payload });
    return res.data;
  }, []);

  const downloadPdf = useCallback(async (recordId) => {
    const res = await base44.functions.invoke('dayEndReport', { action: 'pdf', recordId });
    const blob = new Blob([res.data], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `day_end_report.pdf`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    a.remove();
  }, []);

  return { data, loading, error, compute, close, downloadPdf, setData };
}

export function loadProgress(vendorId, businessDayStart) {
  try {
    const raw = localStorage.getItem(`dayEndProgress_${vendorId}_${businessDayStart}`);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function saveProgress(vendorId, businessDayStart, progress) {
  try {
    localStorage.setItem(`dayEndProgress_${vendorId}_${businessDayStart}`, JSON.stringify(progress));
  } catch { /* ignore */ }
}

export function clearProgress(vendorId, businessDayStart) {
  try { localStorage.removeItem(`dayEndProgress_${vendorId}_${businessDayStart}`); } catch { /* ignore */ }
}