import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useSearchParams } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { packageDisplayName } from '@/lib/planOptions';
import { Button } from '@/components/ui/button';
import { CheckCircle, Crown, ArrowRight, Loader2, Sparkles, LayoutDashboard } from 'lucide-react';

export default function PaymentSuccess() {
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    // Give webhook a moment to process, then reload user
    const timer = setTimeout(async () => {
      try {
        const currentUser = await base44.auth.me();
        setUser(currentUser);
      } catch (e) {
        // ignore
      }
      setLoading(false);
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  const packageName = user?.subscription_package
    ? packageDisplayName(user.subscription_package)
    : 'Your Plan';

  const expiryDate = user?.subscription_expires 
    ? new Date(user.subscription_expires).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center">
        {loading ? (
          <div className="space-y-4">
            <Loader2 className="w-12 h-12 animate-spin text-purple-400 mx-auto" />
            <p className="text-gray-400">Activating your subscription...</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Success Icon */}
            <div className="relative inline-block">
              <div className="w-24 h-24 bg-green-500 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle className="w-14 h-14 text-white" />
              </div>
              <Sparkles className="w-8 h-8 text-yellow-400 absolute -top-2 -right-2 animate-pulse" />
            </div>

            <div>
              <h1 className="text-3xl font-bold text-white mb-2">Payment Successful!</h1>
              <p className="text-gray-400">Your subscription is now active</p>
            </div>

            {/* Subscription Details */}
            <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 text-left space-y-3">
              <div className="flex items-center gap-3 pb-3 border-b border-gray-700">
                <div className="w-10 h-10 bg-gradient-to-r from-purple-500 to-pink-500 rounded-lg flex items-center justify-center">
                  <Crown className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="font-bold text-white text-lg">{packageName}</p>
                  <p className="text-green-400 text-sm">Active</p>
                </div>
              </div>

              {expiryDate && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Valid until</span>
                  <span className="text-white font-medium">{expiryDate}</span>
                </div>
              )}

              <div className="flex justify-between text-sm">
                <span className="text-gray-400">Email</span>
                <span className="text-white">{user?.email}</span>
              </div>
            </div>

            {/* What's next */}
            <div className="bg-purple-900/30 border border-purple-700/50 rounded-xl p-4 text-left">
              <p className="text-purple-300 font-semibold text-sm mb-2">🎉 What's unlocked:</p>
              <ul className="text-gray-300 text-sm space-y-1">
                <li>✓ All premium features are now active</li>
                <li>✓ Dashboard updated with new capabilities</li>
                <li>✓ Confirmation sent to your email</li>
              </ul>
            </div>

            <Button
              onClick={() => window.location.href = createPageUrl('VendorDashboard')}
              className="w-full py-6 text-lg font-semibold bg-gradient-to-r from-purple-600 to-pink-600 hover:opacity-90 rounded-xl border-0"
            >
              <LayoutDashboard className="w-5 h-5 mr-2" />
              Go to Dashboard
              <ArrowRight className="w-5 h-5 ml-2" />
            </Button>

            <p className="text-xs text-gray-600">
              A receipt has been sent to your email address by Stripe.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}