import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Store, Loader2, CheckCircle, Rocket, AlertCircle, ArrowRight } from 'lucide-react';
import { createPageUrl } from '@/utils';

export default function ClaimRestaurant() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Check if user is logged in
  useEffect(() => {
    base44.auth.me()
      .then(u => { setUser(u); setAuthChecked(true); })
      .catch(() => { setUser(null); setAuthChecked(true); });
  }, []);

  // Fetch the restaurant profile using the claim token (via getPublicMenu won't work for unclaimed,
  // so we fetch the profile directly)
  const { data: profile, isLoading, error } = useQuery({
    queryKey: ['claim-profile', token],
    queryFn: async () => {
      // claim_token is validated server-side via getClaimPreview — the token lives in the
      // restricted VendorPaymentCredentials entity and is never exposed via public reads.
      const res = await base44.functions.invoke('getClaimPreview', { claim_token: token });
      if (!res.data || res.data.error) throw new Error((res.data && res.data.error) || 'Invalid claim token');
      return res.data;
    },
    enabled: !!token,
  });

  const claimMutation = useMutation({
    mutationFn: async () => {
      const res = await base44.functions.invoke('claimRestaurant', { claim_token: token });
      return res.data;
    },
    onSuccess: (data) => {
      // Reload to get the updated user context
      window.location.href = createPageUrl('VendorDashboard');
    },
  });

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
            <h1 className="text-xl font-bold mb-2">No Claim Token</h1>
            <p className="text-gray-500 text-sm mb-4">This link is missing a claim token. Please use the link provided by the platform admin.</p>
            <Button onClick={() => navigate(createPageUrl('Home'))}>Go Home</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading || !authChecked) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50"><Loader2 className="w-8 h-8 animate-spin text-indigo-500" /></div>;
  }

  if (error || (profile && profile.claim_status !== 'unclaimed')) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h1 className="text-xl font-bold mb-2">Listing Not Available</h1>
            <p className="text-gray-500 text-sm mb-4">{error?.message || 'This restaurant listing has already been claimed or is no longer available.'}</p>
            <Button onClick={() => navigate(createPageUrl('Home'))}>Go Home</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Not logged in → redirect to login with return URL
  if (authChecked && !user) {
    const returnUrl = window.location.pathname + window.location.search;
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <div className="w-16 h-16 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Store className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-xl font-bold mb-2">Claim {profile?.vendor_store_name || 'Your Restaurant'}</h1>
            <p className="text-gray-500 text-sm mb-6">You need to sign up or log in to claim this restaurant listing. After logging in, you'll be redirected back here to complete the claim.</p>
            <Button onClick={() => base44.auth.redirectToLogin(returnUrl)} className="w-full bg-gradient-to-r from-indigo-600 to-purple-600">
              Sign Up / Log In to Claim <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Logged in → show claim confirmation
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-8">
      <Card className="max-w-lg w-full">
        <CardHeader className="text-center">
          <div className="w-16 h-16 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <Rocket className="w-8 h-8 text-white" />
          </div>
          <CardTitle className="text-2xl">Claim Your Restaurant</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-gray-50 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-3">
              {profile?.vendor_logo_url ? <img src={profile.vendor_logo_url} alt="" className="w-12 h-12 rounded-xl object-cover" /> : <div className="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center"><Store className="w-6 h-6 text-indigo-600" /></div>}
              <div>
                <p className="font-bold text-lg">{profile?.vendor_store_name}</p>
                {profile?.vendor_location?.address && <p className="text-sm text-gray-500">{profile.vendor_location.address}</p>}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm pt-2">
              {profile?.vendor_whatsapp && <div><span className="text-gray-400">WhatsApp:</span> {profile.vendor_whatsapp}</div>}
              {profile?.vendor_phone && <div><span className="text-gray-400">Phone:</span> {profile.vendor_phone}</div>}
              {profile?.vendor_currency && <div><span className="text-gray-400">Currency:</span> {profile.vendor_currency}</div>}
              {profile?.subscription_package && <div><span className="text-gray-400">Plan:</span> {profile.subscription_package}</div>}
            </div>
          </div>

          <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 text-sm text-indigo-900">
            <p className="font-semibold mb-1">By claiming this listing, you will:</p>
            <ul className="list-disc list-inside space-y-0.5 text-indigo-700">
              <li>Take full ownership of this restaurant profile</li>
              <li>Access the vendor dashboard to manage orders & menu</li>
              <li>Go live immediately — customers can start ordering</li>
            </ul>
          </div>

          {claimMutation.isError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" /> {claimMutation.error?.response?.data?.error || claimMutation.error?.message || 'Failed to claim'}
            </div>
          )}

          <Button onClick={() => claimMutation.mutate()} disabled={claimMutation.isPending} className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 h-12 text-base font-semibold">
            {claimMutation.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Claiming...</> : <><CheckCircle className="w-5 h-5 mr-2" />Claim This Restaurant</>}
          </Button>
          <p className="text-xs text-gray-400 text-center">Logged in as {user?.email}</p>
        </CardContent>
      </Card>
    </div>
  );
}