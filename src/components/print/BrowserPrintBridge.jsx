import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { encodeJob, drawerKickBytes } from '@/lib/escpos';
import { getBridgeSupport, sendBytes } from '@/lib/printBridge';
import { saveCachedPrinters } from '@/lib/posOfflineStore';
import { Bluetooth, Smartphone, AlertTriangle } from 'lucide-react';

const POLL_MS = 5000;

// Browser-side print bridge for the POS. Polls the EXISTING PrintJob queue via
// the terminal-token backend (the till has no vendor session), prints
// Bluetooth/USB jobs with Web Bluetooth / WebUSB, and writes every outcome
// back onto the job and printer records — so the queue UI, retry button and
// offline alerts keep working unchanged. Renders a small honest status pill;
// renders nothing when no Bluetooth/USB printer is configured.
export default function BrowserPrintBridge({ terminalToken }) {
  const [pill, setPill] = useState(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!terminalToken) return undefined;
    let cancelled = false;
    const support = getBridgeSupport();

    // Build the raw ESC/POS payload for a job. Drawer jobs carry pre-encoded
    // bytes; receipt jobs are encoded client-side from the frozen layout doc
    // (image mode rasterizes non-Latin text like Urdu).
    const encode = (job, printer) => {
      if (job.bytes_base64) {
        const bin = atob(job.bytes_base64);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }
      if (job.receipt_type === 'drawer') {
        const pin = printer.drawer_pin === 'pin5' ? 1 : 0;
        return drawerKickBytes(pin, printer.drawer_pulse_on ?? 25, printer.drawer_pulse_off ?? 250);
      }
      if (!job.layout) throw new Error('Job has no printable content');
      return encodeJob(job.layout, {
        imageMode: printer.char_mode === 'image',
        drawerOpts: printer.cash_drawer
          ? {
              pin: printer.drawer_pin === 'pin5' ? 1 : 0,
              pulseOn: printer.drawer_pulse_on,
              pulseOff: printer.drawer_pulse_off,
            }
          : undefined,
      });
    };

    const updateJob = (jobId, payload) =>
      base44.functions.invoke('managePOSTerminal', {
        action: 'bridge_update_job',
        terminal_token: terminalToken,
        job_id: jobId,
        ...payload,
      });

    const tick = async () => {
      if (busyRef.current || document.hidden) return;
      busyRef.current = true;
      try {
        const res = await base44.functions.invoke('managePOSTerminal', {
          action: 'bridge_get_jobs',
          terminal_token: terminalToken,
        });
        if (cancelled) return;
        if (!res.data.success) return;
        const printers = res.data.printers || [];
        // Cache the paired printers so an OFFLINE sale can still print a
        // provisional receipt straight to the paired device (no network).
        if (printers.length > 0) saveCachedPrinters(printers);
        if (printers.length === 0) { setPill(null); return; }

        const unpaired = printers.filter((p) => !p.device_id);
        if (unpaired.length) {
          setPill({
            tone: 'text-amber-400',
            label: 'Pair printer',
            title: 'A Bluetooth/USB printer is configured but not paired with this device. Open Printers in the dashboard (in Chrome) to pair it.',
            Icon: AlertTriangle,
          });
          return;
        }

        if (!support.bluetooth && !support.usb) {
          setPill({
            tone: 'text-amber-400',
            label: support.isIOS ? 'Printing needs Android + Chrome' : 'Open in Chrome to print',
            title: 'Bluetooth/USB printing is not available in this app container. Open this screen in Chrome on Android (or install it from Chrome → Add to Home screen) and the till will print.',
            Icon: Smartphone,
          });
          return;
        }

        const jobs = res.data.jobs || [];
        let failures = 0;
        for (const job of jobs) {
          const printer = printers.find((p) => p.id === job.printer_id);
          if (!printer || !printer.device_id) continue;
          if (printer.connection === 'usb' && !support.usb) continue;
          if (printer.connection === 'bluetooth' && !support.bluetooth) continue;
          try {
            await updateJob(job.id, { result: 'printing' });
            const payload = encode(job, printer);
            await sendBytes(printer, payload);
            await updateJob(job.id, { result: 'succeeded' });
          } catch (e) {
            failures++;
            try {
              await updateJob(job.id, { result: 'failed', error: e.message || 'Print failed' });
            } catch { /* status update is best-effort; next poll re-marks */ }
          }
        }
        if (cancelled) return;
        setPill(
          failures > 0
            ? {
                tone: 'text-red-400',
                label: 'Printer offline — retrying',
                title: 'The printer did not respond. Jobs stay in the queue, retry automatically, and can be reprinted from Printers.',
                Icon: AlertTriangle,
              }
            : {
                tone: 'text-green-400',
                label: 'Print bridge active',
                title: 'Bluetooth/USB printing is running. The printer is checked every few seconds.',
                Icon: Bluetooth,
              }
        );
      } catch {
        // Transient poll failure — keep the last pill state.
      } finally {
        busyRef.current = false;
      }
    };

    tick();
    const interval = setInterval(tick, POLL_MS);
    return () => { cancelled = true; clearInterval(interval); };
  }, [terminalToken]);

  if (!pill) return null;
  const Icon = pill.Icon || Bluetooth;
  return (
    <span className="flex items-center gap-1" title={pill.title}>
      <Icon className={`w-3 h-3 ${pill.tone}`} />
      <span className="hidden xl:inline">{pill.label}</span>
    </span>
  );
}