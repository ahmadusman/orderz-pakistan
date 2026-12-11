import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { CheckCircle2, XCircle, Loader2, PlugZap } from 'lucide-react';

// "Validate / Test connection" for SRB — asks the server to reach SRB's cloud POS
// service with the SAVED credentials. It posts a test invoice (transType "Test"),
// so it proves the POS id, NTN and POS username/password without recording a
// sale. The username and password never come back to the browser, so unsaved
// credentials must be saved before testing.
export default function SrbConnectionTest({ mode, targetVendorId }) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  const run = async () => {
    setRunning(true);
    setResult(null);
    try {
      const res = await base44.functions.invoke('testSrbConnection', {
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
          Tests your saved credentials — save first if you just entered new ones.
        </span>
      </div>

      {result && (
        <div className="space-y-1">
          <p className={`flex items-start gap-2 text-sm ${result.ok ? 'text-green-700' : 'text-red-700'}`}>
            {result.ok
              ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              : <XCircle className="w-4 h-4 mt-0.5 shrink-0" />}
            <span>{result.message || (result.ok ? 'SRB accepted the connection.' : 'SRB did not accept the connection.')}</span>
          </p>
          {Array.isArray(result.errors) && result.errors.length > 0 && (
            <p className="text-xs text-red-700 pl-6 break-words">{result.errors.join(' · ')}</p>
          )}
        </div>
      )}
    </div>
  );
}