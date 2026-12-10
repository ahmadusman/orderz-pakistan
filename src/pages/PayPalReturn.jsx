import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useSearchParams } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Loader2 } from 'lucide-react';

export default function PayPalReturn() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    const subscriptionId = searchParams.get('subscription_id');
    if (!subscriptionId) { setStatus('error'); return; }
    (async () => {
      try {
        await base44.functions.invoke('activatePayPalSubscription', { subscription_id: subscriptionId });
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
          <Loader2 className="w-12 h-12 animate-spin text-blue-400 mx-auto" />
          <p className="text-gray-400">Confirming your PayPal subscription...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
      <div className="text-center space-y-4 max-w-md">
        <p className="text-red-400 font-semibold text-lg">We couldn't confirm your PayPal payment.</p>
        <p className="text-gray-400 text-sm">
          If you were charged, please contact support. You can also complete billing from your dashboard.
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