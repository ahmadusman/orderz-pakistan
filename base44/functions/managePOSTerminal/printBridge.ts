// Browser print-bridge actions for managePOSTerminal, extracted from
// entry.ts to keep the main dispatcher under the file-size limit. Same
// behavior and same auth as when they lived inline: the POS polls the SAME
// PrintJob queue through these actions — there is no second print path — and
// prints Bluetooth/USB jobs via Web Bluetooth / WebUSB in the till's browser.
// Outcomes are written back onto the job and the Printer record so the queue
// UI and offline alerts are unchanged.
//
// Returns a Response for handled actions, null otherwise (the dispatcher
// continues to the next action). findTerminal and assertPOSEntitled are passed
// in from the dispatcher's closures — identical auth to every other action.
export async function handlePrintBridgeAction(
  base44: any,
  action: string,
  body: any,
  findTerminal: (token: string) => Promise<any>,
  assertPOSEntitled: (terminal: any) => Promise<any>,
): Promise<Response | null> {
  if (action === 'bridge_get_jobs') {
    const { terminal_token } = body;
    if (!terminal_token)
      return Response.json({ error: 'Token required' }, { status: 400 });

    const terminal = await findTerminal(terminal_token);
    if (!terminal || !terminal.is_activated || !terminal.is_active)
      return Response.json(
        { error: 'Invalid or inactive terminal' },
        { status: 404 }
      );

    const entitledBridge = await assertPOSEntitled(terminal);
    if (!entitledBridge.ok) return entitledBridge.response;

    const printers = (await base44.asServiceRole.entities.Printer.filter({
      vendor_id: terminal.vendor_id,
      is_active: true,
    })).filter((p: any) => p.connection === 'bluetooth' || p.connection === 'usb');

    if (printers.length === 0)
      return Response.json({ success: true, printers: [], jobs: [] });

    const printerById = new Map(printers.map((p: any) => [p.id, p]));
    const nowIso = new Date().toISOString();
    const pendingJobs = await base44.asServiceRole.entities.PrintJob.filter(
      { vendor_id: terminal.vendor_id, status: 'pending' },
      'created_date',
      30
    );
    const jobs = pendingJobs
      .filter((j: any) => printerById.has(j.printer_id))
      .filter((j: any) => !j.next_attempt_at || j.next_attempt_at <= nowIso)
      .filter((j: any) => !j.expires_at || j.expires_at > nowIso);

    return Response.json({
      success: true,
      printers: printers.map((p: any) => ({
        id: p.id,
        name: p.name,
        connection: p.connection,
        // The till caches this printer config (IndexedDB) so an OFFLINE
        // sale can still print a provisional receipt straight to the paired
        // Bluetooth/USB device — no network involved.
        paper_width: p.paper_width || '80mm',
        roles: p.roles || [],
        device_id: p.device_id || '',
        device_name: p.device_name || '',
        char_mode: p.char_mode || 'text',
        cash_drawer: !!p.cash_drawer,
        drawer_pin: p.drawer_pin || 'pin2',
        drawer_pulse_on: p.drawer_pulse_on ?? 25,
        drawer_pulse_off: p.drawer_pulse_off ?? 250,
      })),
      jobs: jobs.map((j: any) => ({
        id: j.id,
        printer_id: j.printer_id,
        receipt_type: j.receipt_type,
        attempts: j.attempts || 0,
        expires_at: j.expires_at || null,
        bytes_base64: j.bytes_base64 || '',
        layout: j.layout || null,
      })),
    });
  }

  if (action === 'bridge_update_job') {
    const { terminal_token, job_id, result, error } = body;
    if (!terminal_token || !job_id || !['printing', 'succeeded', 'failed'].includes(result))
      return Response.json({ error: 'Missing or invalid fields' }, { status: 400 });

    const terminal = await findTerminal(terminal_token);
    if (!terminal || !terminal.is_activated || !terminal.is_active)
      return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

    const entitledJob = await assertPOSEntitled(terminal);
    if (!entitledJob.ok) return entitledJob.response;

    const job = await base44.asServiceRole.entities.PrintJob.get(job_id);
    if (!job || job.vendor_id !== terminal.vendor_id)
      return Response.json({ error: 'Not found' }, { status: 404 });

    const note = String(error || 'Printer did not respond').slice(0, 300);
    const touchPrinter = async (fields: any) => {
      if (!job.printer_id) return;
      try {
        await base44.asServiceRole.entities.Printer.update(job.printer_id, fields);
      } catch { /* status bookkeeping is best-effort */ }
    };

    if (result === 'printing') {
      await base44.asServiceRole.entities.PrintJob.update(job_id, {
        status: 'printing',
        attempts: (job.attempts || 0) + 1,
      });
    } else if (result === 'succeeded') {
      await base44.asServiceRole.entities.PrintJob.update(job_id, {
        status: 'succeeded',
        completed_at: new Date().toISOString(),
        last_error: '',
      });
      await touchPrinter({ status: 'connected', last_seen: new Date().toISOString(), last_error: '' });
    } else {
      // Failed: retry with the queue's backoff schedule (5s/15s/45s). After
      // the 3rd attempt the job stays visible as failed + retryable — it
      // never silently disappears. Expired drawer kicks are never fired.
      const attempts = job.attempts || 0;
      if (job.receipt_type === 'drawer' && job.expires_at && new Date(job.expires_at).getTime() < Date.now()) {
        await base44.asServiceRole.entities.PrintJob.update(job_id, {
          status: 'expired',
          last_error: 'Drawer kick expired (>60s) — not fired to avoid an unattended open.',
        });
      } else if (attempts >= 3) {
        await base44.asServiceRole.entities.PrintJob.update(job_id, { status: 'failed', last_error: note });
      } else {
        const backoff = [5, 15, 45][Math.min(Math.max(attempts - 1, 0), 2)];
        await base44.asServiceRole.entities.PrintJob.update(job_id, {
          status: 'pending',
          last_error: note,
          next_attempt_at: new Date(Date.now() + backoff * 1000).toISOString(),
        });
      }
      await touchPrinter({ status: 'offline', last_error: note });
    }
    return Response.json({ success: true });
  }

  return null;
}