import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { MapPin, CheckCircle, AlertCircle, Loader2, ExternalLink, ChevronRight, RefreshCw, Upload } from 'lucide-react';

const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/business.manage'
].join(' ');

const OAUTH_CLIENT_ID = ''; // Will be fetched from user-provided config

export default function GoogleMapsMenuPush({ vendorId, categories, menuItems, currency }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('connect'); // connect | accounts | locations | confirm | pushing | done | error
  const [accessToken, setAccessToken] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [locations, setLocations] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');
  const [eligibility, setEligibility] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [clientId, setClientId] = useState('');

  useEffect(() => {
    // Try to load saved client ID
    const saved = localStorage.getItem('google_oauth_client_id');
    if (saved) setClientId(saved);
  }, []);

  const handleGoogleOAuth = () => {
    if (!clientId) {
      setError('Please enter your Google OAuth Client ID first.');
      return;
    }
    localStorage.setItem('google_oauth_client_id', clientId);
    
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: window.location.origin + '/google-oauth-callback',
      response_type: 'token',
      scope: GOOGLE_OAUTH_SCOPES,
      prompt: 'consent'
    });

    const popup = window.open(
      `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
      'google_oauth',
      'width=600,height=700,left=200,top=100'
    );

    // Listen for token from popup
    const handleMessage = (event) => {
      if (event.data?.type === 'google_oauth_token') {
        setAccessToken(event.data.token);
        window.removeEventListener('message', handleMessage);
        loadAccounts(event.data.token);
      }
    };
    window.addEventListener('message', handleMessage);

    // Poll popup for hash
    const timer = setInterval(() => {
      if (!popup || popup.closed) {
        clearInterval(timer);
        window.removeEventListener('message', handleMessage);
        return;
      }
      try {
        const hash = popup.location.hash;
        if (hash && hash.includes('access_token')) {
          const params = new URLSearchParams(hash.substring(1));
          const token = params.get('access_token');
          if (token) {
            popup.close();
            clearInterval(timer);
            window.removeEventListener('message', handleMessage);
            setAccessToken(token);
            loadAccounts(token);
          }
        }
      } catch (e) {
        // Cross-origin, skip
      }
    }, 500);
  };

  const loadAccounts = async (token) => {
    setLoading(true);
    setError('');
    setStep('accounts');
    try {
      const res = await base44.functions.invoke('pushMenuToGoogleMaps', {
        action: 'list_accounts',
        access_token: token
      });
      setAccounts(res.data.accounts || []);
      if ((res.data.accounts || []).length === 0) {
        setError('No Google Business Profile accounts found. Make sure you have a verified business listing.');
      }
    } catch (e) {
      setError(e.response?.data?.error || e.message || 'Failed to load accounts');
      setStep('connect');
    }
    setLoading(false);
  };

  const loadLocations = async (accountName) => {
    setLoading(true);
    setError('');
    try {
      const res = await base44.functions.invoke('pushMenuToGoogleMaps', {
        action: 'list_locations',
        access_token: accessToken,
        account_name: accountName
      });
      setLocations(res.data.locations || []);
      setStep('locations');
    } catch (e) {
      setError(e.response?.data?.error || e.message || 'Failed to load locations');
    }
    setLoading(false);
  };

  const checkEligibility = async (locationId) => {
    setLoading(true);
    setError('');
    try {
      const locationIdShort = locationId.split('/').pop();
      const res = await base44.functions.invoke('pushMenuToGoogleMaps', {
        action: 'check_eligibility',
        access_token: accessToken,
        account_name: selectedAccount,
        location_id: locationIdShort
      });
      setEligibility(res.data.eligible);
      setStep('confirm');
    } catch (e) {
      setError(e.response?.data?.error || e.message || 'Failed to check eligibility');
    }
    setLoading(false);
  };

  const pushMenu = async () => {
    setLoading(true);
    setError('');
    setStep('pushing');
    try {
      const locationIdShort = selectedLocation.split('/').pop();
      const currencyCode = currency || 'USD';
      
      const res = await base44.functions.invoke('pushMenuToGoogleMaps', {
        action: 'push_menu',
        access_token: accessToken,
        account_name: selectedAccount,
        location_id: locationIdShort,
        currency_code: currencyCode,
        categories: categories || [],
        menu_items: menuItems || []
      });
      setResult(res.data);
      setStep('done');
    } catch (e) {
      const errMsg = e.response?.data?.error || e.message || 'Failed to push menu';
      setError(errMsg);
      setStep('error');
    }
    setLoading(false);
  };

  const reset = () => {
    setStep('connect');
    setAccessToken(null);
    setAccounts([]);
    setLocations([]);
    setSelectedAccount('');
    setSelectedLocation('');
    setEligibility(null);
    setError('');
    setResult(null);
  };

  const activeItems = (menuItems || []).filter(i => i.is_available !== false);
  const activeCategories = (categories || []).filter(c => c.is_active !== false);
  const pushableItems = activeItems.filter(i => activeCategories.some(c => c.id === i.category_id));

  return (
    <>
      <button
        onClick={() => { setOpen(true); reset(); }}
        className="w-full vd-card p-5 flex items-center justify-between hover:border-vd-accent transition text-left group"
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-vd-control bg-vd-accentSoft flex items-center justify-center">
            <MapPin className="w-6 h-6 text-vd-accentText" />
          </div>
          <div>
            <p className="font-bold text-vd-text">Push Menu to Google Maps</p>
            <p className="text-xs text-vd-meta">{pushableItems.length} items ready · Update your Google Business listing</p>
          </div>
        </div>
        <span className="text-xs text-vd-accentText font-medium bg-vd-accentSoft px-3 py-1.5 rounded-vd-control group-hover:opacity-80 transition flex items-center gap-1">
          Sync <ChevronRight className="w-3 h-3" />
        </span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-vd-accent" />
              Push Menu to Google Maps
            </DialogTitle>
            <DialogDescription>
              Sync your menu directly to your Google Business Profile so customers can see it on Google Maps.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">

            {/* Step: Connect */}
            {step === 'connect' && (
              <div className="space-y-4">
                <div className="bg-vd-infoChip border border-vd-divider rounded-vd-control p-4">
                  <p className="text-sm font-semibold text-vd-infoChipText mb-2">Before you start:</p>
                  <ul className="text-xs text-vd-infoChipText space-y-1.5">
                    <li className="flex items-start gap-2"><CheckCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> You must have a verified Google Business Profile</li>
                    <li className="flex items-start gap-2"><CheckCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> Your business must be a restaurant/food establishment</li>
                    <li className="flex items-start gap-2"><CheckCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> You need a Google Cloud project with Business Profile API enabled</li>
                  </ul>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-vd-body">Google OAuth Client ID</label>
                  <input
                    type="text"
                    className="w-full border border-vd-border rounded-vd-control px-3 py-2 text-sm bg-vd-card focus:outline-none focus:ring-2 focus:ring-vd-accentSoft"
                    placeholder="xxx.apps.googleusercontent.com"
                    value={clientId}
                    onChange={e => setClientId(e.target.value)}
                  />
                  <p className="text-xs text-vd-meta">
                    Get this from{' '}
                    <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer" className="text-vd-accent underline">
                      Google Cloud Console
                    </a>
                    {' '}→ APIs & Services → Credentials. Enable "Business Profile API" in the API Library.
                  </p>
                </div>

                <div className="bg-vd-muted rounded-vd-control p-4 border border-vd-divider">
                  <p className="text-sm font-semibold text-vd-body mb-2">Menu Summary</p>
                  <div className="flex gap-4 text-sm">
                    <div><span className="font-bold text-vd-accent">{activeCategories.length}</span> <span className="text-vd-meta">categories</span></div>
                    <div><span className="font-bold text-vd-accent">{pushableItems.length}</span> <span className="text-vd-meta">items</span></div>
                  </div>
                  {pushableItems.length === 0 && (
                    <p className="text-xs text-vd-dangerChipText mt-2">⚠️ No active menu items found. Add items first.</p>
                  )}
                </div>

                {error && <p className="text-sm text-vd-dangerChipText bg-vd-dangerChip border border-vd-divider rounded-vd-control px-3 py-2">{error}</p>}

                <Button
                  onClick={handleGoogleOAuth}
                  disabled={!clientId || pushableItems.length === 0}
                  className="w-full bg-vd-accent hover:opacity-90"
                >
                  <img src="https://www.google.com/favicon.ico" className="w-4 h-4 mr-2" alt="Google" />
                  Connect Google Business Profile
                </Button>
                <p className="text-xs text-center text-vd-meta">A Google sign-in window will open</p>
              </div>
            )}

            {/* Step: Accounts */}
            {step === 'accounts' && (
              <div className="space-y-4">
                {loading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-8 h-8 animate-spin text-vd-accent" />
                    <span className="ml-3 text-vd-body">Loading your Google Business accounts...</span>
                  </div>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-vd-body">Select your Google Business Account:</p>
                    {error && <p className="text-sm text-vd-dangerChipText bg-vd-dangerChip border border-vd-divider rounded-vd-control px-3 py-2">{error}</p>}
                    <div className="space-y-2">
                      {accounts.map(account => (
                        <button
                          key={account.name}
                          onClick={() => { setSelectedAccount(account.name); loadLocations(account.name); }}
                          className="w-full text-left bg-vd-muted hover:bg-vd-accentSoft border border-vd-border hover:border-vd-accent rounded-vd-control p-4 transition flex items-center justify-between"
                        >
                          <div>
                            <p className="font-semibold text-vd-text">{account.accountName || account.name}</p>
                            <p className="text-xs text-vd-meta">{account.type}</p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-vd-meta" />
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Step: Locations */}
            {step === 'locations' && (
              <div className="space-y-4">
                {loading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-8 h-8 animate-spin text-vd-accent" />
                    <span className="ml-3 text-vd-body">Loading locations...</span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <button onClick={() => setStep('accounts')} className="text-xs text-vd-accent hover:underline">← Back</button>
                      <p className="text-sm font-semibold text-vd-body">Select your restaurant location:</p>
                    </div>
                    {error && <p className="text-sm text-vd-dangerChipText bg-vd-dangerChip border border-vd-divider rounded-vd-control px-3 py-2">{error}</p>}
                    {locations.length === 0 && !error && (
                      <p className="text-sm text-vd-meta text-center py-4">No locations found for this account.</p>
                    )}
                    <div className="space-y-2">
                      {locations.map(location => (
                        <button
                          key={location.name}
                          onClick={() => { setSelectedLocation(location.name); checkEligibility(location.name); }}
                          className="w-full text-left bg-vd-muted hover:bg-vd-accentSoft border border-vd-border hover:border-vd-accent rounded-vd-control p-4 transition flex items-center justify-between"
                        >
                          <div>
                            <p className="font-semibold text-vd-text">{location.title}</p>
                            {location.storefrontAddress?.addressLines && (
                              <p className="text-xs text-vd-meta">{location.storefrontAddress.addressLines.join(', ')}</p>
                            )}
                          </div>
                          <ChevronRight className="w-4 h-4 text-vd-meta" />
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Step: Confirm */}
            {step === 'confirm' && (
              <div className="space-y-4">
                {loading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-8 h-8 animate-spin text-vd-accent" />
                    <span className="ml-3 text-vd-body">Checking eligibility...</span>
                  </div>
                ) : (
                  <>
                    {eligibility === false && (
                      <div className="bg-vd-dangerChip border border-vd-divider rounded-vd-control p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <AlertCircle className="w-5 h-5 text-vd-dangerChipText" />
                          <p className="font-semibold text-vd-dangerChipText">Not Eligible for Food Menus</p>
                        </div>
                        <p className="text-sm text-vd-dangerChipText">This location is not eligible to display food menus on Google Maps. This feature is only available for restaurant/food business categories.</p>
                        <Button variant="outline" className="mt-3 w-full" onClick={() => setStep('locations')}>← Choose Different Location</Button>
                      </div>
                    )}

                    {eligibility === true && (
                      <>
                        <div className="bg-vd-accentSoft border border-vd-divider rounded-vd-control p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <CheckCircle className="w-5 h-5 text-vd-accentText" />
                            <p className="font-semibold text-vd-accentText">Location Eligible!</p>
                          </div>
                          <p className="text-sm text-vd-accentText">This location can display food menus on Google Maps.</p>
                        </div>

                        <div className="bg-vd-muted rounded-vd-control p-4 border border-vd-divider space-y-2">
                          <p className="text-sm font-semibold text-vd-body">What will be pushed:</p>
                          {activeCategories.map(cat => {
                            const catItems = pushableItems.filter(i => i.category_id === cat.id);
                            if (catItems.length === 0) return null;
                            return (
                              <div key={cat.id} className="flex items-center justify-between text-sm">
                                <span className="text-vd-body">{cat.name}</span>
                                <Badge variant="outline">{catItems.length} items</Badge>
                              </div>
                              );
                              })}
                              <div className="border-t border-vd-divider pt-2 flex justify-between text-sm font-bold">
                              <span>Total</span>
                              <span className="text-vd-accent">{pushableItems.length} items</span>
                              </div>
                              </div>

                              <div className="bg-vd-warnBg border border-vd-warnBorder rounded-vd-control p-3">
                              <p className="text-xs text-vd-warnText">⚠️ This will replace your existing Google Maps food menu. Changes may take a few hours to appear on Google Maps.</p>
                              </div>

                              <Button onClick={pushMenu} className="w-full bg-vd-accent hover:opacity-90">
                              <Upload className="w-4 h-4 mr-2" />
                              Push {pushableItems.length} Items to Google Maps
                              </Button>
                              <button onClick={() => setStep('locations')} className="w-full text-xs text-vd-meta hover:underline">← Choose Different Location</button>
                      </>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Step: Pushing */}
            {step === 'pushing' && (
              <div className="flex flex-col items-center justify-center py-10 space-y-4">
                <Loader2 className="w-12 h-12 animate-spin text-vd-accent" />
                <p className="font-semibold text-vd-body">Pushing menu to Google Maps...</p>
                <p className="text-sm text-vd-meta">This may take a moment</p>
              </div>
            )}

            {/* Step: Done */}
            {step === 'done' && (
              <div className="space-y-4">
                <div className="flex flex-col items-center py-6 space-y-3">
                  <div className="w-16 h-16 bg-vd-accentSoft rounded-vd-pill flex items-center justify-center">
                    <CheckCircle className="w-9 h-9 text-vd-accentText" />
                  </div>
                  <p className="text-lg font-bold text-vd-text">Menu Pushed!</p>
                  <p className="text-sm text-vd-meta text-center">{result?.message}</p>
                </div>
                <div className="bg-vd-infoChip border border-vd-divider rounded-vd-control p-4">
                  <p className="text-sm text-vd-infoChipText">
                    <strong>Note:</strong> Changes typically appear on Google Maps within a few hours. You can verify by searching your business on Google Maps.
                  </p>
                </div>
                <div className="flex gap-3">
                  <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>Close</Button>
                  <Button className="flex-1 bg-vd-accent hover:opacity-90" onClick={reset}>
                    <RefreshCw className="w-4 h-4 mr-2" /> Push Again
                  </Button>
                </div>
              </div>
            )}

            {/* Step: Error */}
            {step === 'error' && (
              <div className="space-y-4">
                <div className="flex flex-col items-center py-6 space-y-3">
                  <div className="w-16 h-16 bg-vd-dangerChip rounded-vd-pill flex items-center justify-center">
                    <AlertCircle className="w-9 h-9 text-vd-dangerChipText" />
                  </div>
                  <p className="text-lg font-bold text-vd-text">Push Failed</p>
                  <p className="text-sm text-vd-dangerChipText text-center">{error}</p>
                </div>
                <div className="bg-vd-warnBg border border-vd-warnBorder rounded-vd-control p-4">
                  <p className="text-sm text-vd-warnText font-semibold mb-2">Common causes:</p>
                  <ul className="text-xs text-vd-warnText space-y-1">
                    <li>• Business Profile API not enabled in Google Cloud</li>
                    <li>• OAuth redirect URI not configured correctly</li>
                    <li>• Location not eligible for food menus</li>
                    <li>• Insufficient permissions on the account</li>
                  </ul>
                  <a href="https://console.cloud.google.com/apis/library/mybusiness.googleapis.com" target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center gap-1 text-xs text-vd-accent hover:underline">
                    <ExternalLink className="w-3 h-3" /> Enable Business Profile API
                  </a>
                </div>
                <Button className="w-full" onClick={reset}>Try Again</Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}