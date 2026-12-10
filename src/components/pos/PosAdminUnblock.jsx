import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Wrench } from 'lucide-react';

// Shown on the till's PIN screen when the POS was refused by the admin feature
// gate. Only an admin sees it. The write goes through a backend function, i.e.
// the same live data the gate reads, so it always matches what the till sees
// (the editor's admin screens can be looking at test data).
export default function PosAdminUnblock({ terminalToken, onDone }) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    base44.auth.me()
      .then((u) => setIsAdmin(u?.role === 'admin'))
      .catch(() => setIsAdmin(false));
  }, []);

  if (!isAdmin) return null;

  const handleClick = async () => {
    setBusy(true);
    setMessage('');
    try {
      await base44.functions.invoke('manageVendorAdmin', {
        action: 'enable_pos',
        terminal_token: terminalToken,
      });
      setMessage('POS is on now — enter your PIN again.');
      onDone?.();
    } catch (e) {
      setMessage(e?.response?.data?.error || 'Could not switch the POS on');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-center">
      <p className="text-xs text-amber-300 mb-2">
        You are signed in as an administrator — you can switch the POS back on here.
      </p>
      <button
        onClick={handleClick}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-amber-400 disabled:opacity-50 transition"
      >
        <Wrench className="w-4 h-4" />
        {busy ? 'Switching on…' : 'Turn POS on for this restaurant'}
      </button>
      {message && <p className="text-xs text-amber-200 mt-2">{message}</p>}
    </div>
  );
}