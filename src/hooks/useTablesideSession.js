import { useState, useEffect, useCallback, useRef } from 'react';
import { base44 } from '@/api/base44Client';

// Table-QR guest session. The signed token is minted server-side on scan
// (qr_session_open) and kept in sessionStorage keyed by table — a page
// refresh keeps the session, closing the tab ends it. Every open() doubles
// as the heartbeat: it re-signs the token (4h TTL), refreshes the 30-minute
// abandoned-table timer, and returns the live check, so the guest surface
// never goes stale while it is open.
const storageKey = (tableId) => `tableside_session_${tableId}`;

export default function useTablesideSession({ tableId, qrToken, enabled }) {
  const [session, setSession] = useState(null);
  const [check, setCheck] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | opening | ready | invalid
  const [error, setError] = useState(null);
  const tokenRef = useRef(null);
  // Sticky end: once the server has definitively ended this party's session
  // (check paid, table cleared by staff), this page never silently mints a
  // new one — otherwise the heartbeat resurrects the dead tab as a "new
  // party" the moment staff clear the table. The party re-scans the table
  // QR (a fresh page load) to order again. Transient failures never set it.
  const endedRef = useRef(false);

  // Display-only identity: the session id inside the token marks which check
  // lines this device's guest added ("you" chips). It is not a credential —
  // the HMAC signature is what the server verifies.
  const sessionId = tokenRef.current ? tokenRef.current.split('.')[1] : null;

  const open = useCallback(
    async ({ silent } = {}) => {
      if (!tableId || !qrToken) {
        setStatus('invalid');
        setError('This QR code is out of date — please order with your server.');
        return null;
      }
      // This party's session is over — keep showing why; never re-mint.
      if (endedRef.current) return null;
      if (!silent) setStatus((s) => (s === 'ready' ? s : 'opening'));
      try {
        const stored = (() => {
          try { return sessionStorage.getItem(storageKey(tableId)); } catch { return null; }
        })();
        const existing = tokenRef.current || stored;
        const res = await base44.functions.invoke('managePOSTerminal', {
          action: 'qr_session_open',
          table_id: tableId,
          qr_token: qrToken,
          ...(existing ? { session_token: existing } : {}),
        });
        const d = res.data;
        if (!d?.success) {
          const err = new Error(d?.error || 'Session could not be opened');
          err.session_ended = !!d?.session_ended;
          throw err;
        }
        tokenRef.current = d.session_token;
        try { sessionStorage.setItem(storageKey(tableId), d.session_token); } catch {}
        const next = {
          token: d.session_token,
          expires_at: d.expires_at,
          table_number: d.table_number,
          currency: d.currency,
          tax: d.tax,
        };
        setSession(next);
        setCheck(d.check || null);
        setStatus('ready');
        setError(null);
        return { session: next, check: d.check || null };
      } catch (e) {
        // The server marks refusals that END this party's session (paid
        // check, table cleared by staff) with session_ended. Those are final
        // for this page: end it and keep the server's message on screen.
        // Everything else (network blip, expired token) keeps the old
        // behavior — a retry can still recover.
        const ended = e?.session_ended || !!e?.response?.data?.session_ended;
        const message =
          e?.response?.data?.error || e?.message || 'Please scan the table QR code again.';
        if (ended) endedRef.current = true;
        tokenRef.current = null;
        try { sessionStorage.removeItem(storageKey(tableId)); } catch {}
        setStatus('invalid');
        setError(message);
        return null;
      }
    },
    [tableId, qrToken]
  );

  // Adopt a server-returned bound token (create_table_check returns one
  // pinned to the new check) so later writes carry the pinned binding.
  const adoptToken = useCallback(
    (token) => {
      if (!token) return;
      tokenRef.current = token;
      try { sessionStorage.setItem(storageKey(tableId), token); } catch {}
    },
    [tableId]
  );

  // One guest check action with the current session token. No silent retry —
  // the caller decides what a business error (expired session, settled check)
  // means for its flow. Money fields are never sent; the server prices.
  const invokeWithSession = useCallback(async (action, payload = {}) => {
    if (!tokenRef.current)
      throw new Error('Your session has expired. Please scan the table QR code again.');
    const res = await base44.functions.invoke('managePOSTerminal', {
      action,
      session_token: tokenRef.current,
      ...payload,
    });
    if (res.data && res.data.success === false)
      throw new Error(res.data.error || 'The order could not be sent.');
    return res.data;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    open();
    // Heartbeat + check refresh while the menu page stays open.
    const iv = setInterval(() => open({ silent: true }), 2 * 60 * 1000);
    return () => clearInterval(iv);
  }, [enabled, open]);

  return { session, sessionId, check, setCheck, status, error, refresh: open, adoptToken, invokeWithSession };
}