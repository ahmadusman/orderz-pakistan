import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { CheckCircle2, XCircle, Loader2, PlugZap } from 'lucide-react';

// "Validate / Test connection" for PRA — asks the server to reach PRA's e-IMS
// gateway with the SAVED token. It never posts a bill: it proves the gateway is
// reachable, reports whether PRA rejected the token, and shows the IP this app's
// backend reports from (the IP PRA has to whitelist). The token itself never
// comes back to the browser, so an unsaved token must be saved before testing.
export default function PraConnectionTest({ mode, targetVendorId }) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  const run = async () => {
    setRunning(true);
    setResult(null);
    try {
      const res = await base44.functions.invoke('testPraConnection', {
        mode,
        target_vendor_id: targetVendorId,
      });
      setResult(res.data || {});
    } catch (e) {
      setResult({ ok: false, message: e?.response?.data?.error || 'The connection test could not run.' });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="rounded-lg border bg-gray-50 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" onClick={run} disabled={running}>
          {running
            ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            : <PlugZap className="w-4 h-4 mr-2" />}
          Validate / Test connection
        </Button>
        <span className="text-xs text-gray-500">
          Tests your saved {mode} token — save first if you just entered a new one.
        </span>
      </div>

      {result && (
        <div className="space-y-1">
          <p className={`flex items-start gap-2 text-sm ${result.ok ? 'text-green-700' : 'text-red-700'}`}>
            {result.ok
              ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              : <XCircle className="w-4 h-4 mt-0.5 shrink-0" />}
            <span>{result.message || (result.ok ? 'PRA accepted the connection.' : 'PRA did not accept the connection.')}</span>
          </p>
          {Array.isArray(result.errors) && result.errors.length > 0 && (
            <p className="text-xs text-red-700 pl-6 break-words">{result.errors.join(' · ')}</p>
          )}
          {result.egress_ip && (
            <p className="text-xs text-gray-600 pl-6">
              Reporting IP: <span className="font-mono font-medium text-gray-900">{result.egress_ip}</span> —
              give this to PRA for whitelisting
              {result.egress_ip.includes(':') ? ' (an IPv6 address; PRA may ask for the IPv4 one too).' : '.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}