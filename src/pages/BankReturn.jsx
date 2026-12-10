import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useSearchParams } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Loader2 } from 'lucide-react';

export default function BankReturn() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    if (!sessionId) { setStatus('error'); return; }
    (async () => {
      try {
        await base44.functions.invoke('finalizeBankSubscription', { session_id: sessionId });
        window.location.href = createPageUrl('PaymentSuccess');
      } catch (e) {
        setStatus('error');
      }
    })();
  }, []);

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
        <div className="text-center space-y-4">
          <Loader2 className="w-12 h-12 animate-spin text-emerald-400 mx-auto" />
          <p className="text-gray-400">Setting up your bank-debit subscription...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
      <div className="text-center space-y-4 max-w-md">
        <p className="text-red-400 font-semibold text-lg">We couldn't finalize your bank-debit subscription.</p>
        <p className="text-gray-400 text-sm">
          Your bank account may still be linked. Please contact support, or complete billing from your dashboard.
        </p>
        <button
          onClick={() => window.location.href = createPageUrl('VendorDashboard')}
          className="text-blue-400 underline"
        >
          Go to Dashboard
        </button>
      </div>
    </div>
  );
}