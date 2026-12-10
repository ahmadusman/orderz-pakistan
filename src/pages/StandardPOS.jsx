import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import PinPad from '@/components/pos/PinPad';
import StandardPOSInterface from '@/components/pos/StandardPOSInterface';
import PosAdminUnblock from '@/components/pos/PosAdminUnblock';
import useStandalone from '@/hooks/useStandalone';
import StandaloneManifest from '@/components/standalone/StandaloneManifest';
import NeedsTabletScreen from '@/components/standalone/NeedsTabletScreen';
import { ArrowRight } from 'lucide-react';

const STORAGE_KEY = 'pos_terminal_token';
// Offline unlock: after one successful ONLINE login the till caches a local
// PIN hash + terminal data so it can still open with no connection at all
// (orders queue locally). The local hash only gates the same device the real
// PIN already gates; the server validates the PIN whenever it is reachable.
const LOCAL_PIN_KEY = 'pos_local_pin';
const TERMINAL_DATA_KEY = 'pos_terminal_data';

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default function StandardPOS() {
  const [screen, setScreen] = useState('loading');
  const [tokenInput, setTokenInput] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [terminalToken, setTerminalToken] = useState('');
  const [terminalData, setTerminalData] = useState(null);
  const [offlineUnlock, setOfflineUnlock] = useState(false);

  // Standalone mode (?app=1): the till as a wrapped WebView / installed PWA.
  // Additive only — without the param the dashboard till is unchanged.
  const isStandalone = useStandalone();
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);

  useEffect(() => {
    if (!isStandalone) return undefined;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isStandalone]);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      verifyStoredToken(stored);
    } else {
      setScreen('token');
    }
  }, []);

  // Keyboard support for PIN entry
  useEffect(() => {
    if (screen !== 'pin_login' && screen !== 'pin_setup') return;
    const handler = (e) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleDelete();
      } else if (e.key === 'Enter') {
        if (screen === 'pin_login' && pin.length === 4) handlePinLogin();
        if (screen === 'pin_setup' && confirmPin.length === 4) handlePinSetup();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [screen, pin, confirmPin]);

  const verifyStoredToken = async (token) => {
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'check_token',
        terminal_token: token,
      });
      if (res.data.exists && res.data.is_activated) {
        setTerminalToken(token);
        setScreen('pin_login');
      } else {
        localStorage.removeItem(STORAGE_KEY);
        setScreen('token');
      }
    } catch {
      // No connection: if this till has logged in online before, allow an
      // offline unlock from the cached PIN hash — the POS must open and take
      // orders with no connection at all, from cache.
      if (!navigator.onLine && localStorage.getItem(LOCAL_PIN_KEY) && localStorage.getItem(TERMINAL_DATA_KEY)) {
        setOfflineUnlock(true);
        setScreen('pin_login');
      } else {
        localStorage.removeItem(STORAGE_KEY);
        setScreen('token');
      }
    }
  };

  const formatToken = (val) => {
    const cleaned = val.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
    const parts = [];
    for (let i = 0; i < cleaned.length; i += 4) {
      parts.push(cleaned.slice(i, i + 4));
    }
    return parts.join('-');
  };

  const handleTokenSubmit = async () => {
    if (tokenInput.length !== 14) return;
    setError('');
    setLoading(true);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'check_token',
        terminal_token: tokenInput,
      });
      if (!res.data.exists) {
        setError('Invalid token. Please check and try again.');
        return;
      }
      setTerminalToken(tokenInput);
      setScreen(res.data.is_activated ? 'pin_login' : 'pin_setup');
    } catch (e) {
      setError(e.response?.data?.error || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleDigit = (d) => {
    setError('');
    if (screen === 'pin_setup') {
      if (pin.length < 4) setPin(pin + d);
      else if (confirmPin.length < 4) setConfirmPin(confirmPin + d);
    } else if (screen === 'pin_login') {
      if (pin.length < 4) setPin(pin + d);
    }
  };

  const handleDelete = () => {
    setError('');
    if (screen === 'pin_setup') {
      if (confirmPin.length > 0) setConfirmPin(confirmPin.slice(0, -1));
      else if (pin.length > 0) setPin(pin.slice(0, -1));
    } else if (screen === 'pin_login') {
      setPin(pin.slice(0, -1));
    }
  };

  const handlePinSetup = async () => {
    if (pin.length !== 4 || confirmPin.length !== 4) return;
    setError('');
    if (pin !== confirmPin) {
      setError('PINs do not match. Try again.');
      setConfirmPin('');
      return;
    }
    setLoading(true);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'activate',
        terminal_token: terminalToken,
        pin,
      });
      if (res.data.success) {
        setPin('');
        setConfirmPin('');
        setScreen('pin_login');
      }
    } catch (e) {
      setError(e.response?.data?.error || 'Activation failed');
    } finally {
      setLoading(false);
    }
  };

  const handlePinLogin = async () => {
    if (pin.length !== 4) return;
    setError('');
    setLoading(true);

    // Offline unlock: verify against the locally cached PIN hash.
    if (offlineUnlock) {
      try {
        const digest = await sha256Hex('ofpos:' + pin);
        if (digest === localStorage.getItem(LOCAL_PIN_KEY)) {
          const cached = JSON.parse(localStorage.getItem(TERMINAL_DATA_KEY) || 'null');
          if (cached) {
            setTerminalData(cached);
            setPin('');
            setScreen('pos');
            return;
          }
          setError('This till has no cached store data yet — connect once online.');
        } else {
          setError('Invalid PIN');
          setPin('');
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'login',
        terminal_token: terminalToken,
        pin,
      });
      if (res.data.success) {
        localStorage.setItem(STORAGE_KEY, terminalToken);
        setOfflineUnlock(false);
        // Cache the PIN hash + terminal data so this till can unlock offline.
        try {
          localStorage.setItem(LOCAL_PIN_KEY, await sha256Hex('ofpos:' + pin));
          localStorage.setItem(TERMINAL_DATA_KEY, JSON.stringify(res.data));
        } catch { /* offline-unlock cache is best-effort */ }
        setTerminalData(res.data);
        setPin('');
        setScreen('pos');
      }
    } catch (e) {
      setError(e.response?.data?.error || 'Login failed');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const handleLock = () => {
    setScreen('pin_login');
    setPin('');
    setTerminalData(null);
  };

  // ── Render ──

  if (screen === 'loading') {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-gray-700 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  // Tablet-minimum: below 768px the fixed check rail crowds out the item grid
  // and a cramped till mis-rings orders — say so instead of rendering it.
  if (isStandalone && viewportWidth < 768) {
    return (
      <>
        <StandaloneManifest appKey="pos" />
        <NeedsTabletScreen
          title="POS needs a tablet"
          description="This till is built for a tablet or larger — a phone screen is too cramped to ring orders reliably. Open it on a device at least 768px wide."
        />
      </>
    );
  }

  if (screen === 'pos' && terminalData) {
    return (
      <>
        {isStandalone && <StandaloneManifest appKey="pos" />}
        <StandardPOSInterface
          terminalToken={terminalToken}
          terminalData={terminalData}
          onLock={handleLock}
          isStandalone={isStandalone}
        />
      </>
    );
  }

  // Auth screens
  const title =
    screen === 'token'
      ? 'POS Terminal Setup'
      : screen === 'pin_setup'
      ? 'Create Your PIN'
      : 'Enter PIN';

  const subtitle =
    screen === 'token'
      ? 'Enter your 12-digit terminal token'
      : screen === 'pin_setup'
      ? pin.length < 4
        ? 'Choose a 4-digit PIN'
        : 'Confirm your PIN'
      : `Terminal: ${terminalToken}`;

  return (
    <>
      {isStandalone && <StandaloneManifest appKey="pos" />}
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <img
            src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png"
            alt="OrderFlow"
            className="h-12 mx-auto mb-3"
          />
          <h1 className="text-white text-xl font-bold">{title}</h1>
          <p className="text-gray-400 text-sm mt-1">{subtitle}</p>
        </div>

        {error && (
          <div className="bg-red-500/10 text-red-400 text-sm text-center py-2.5 rounded-lg mb-4 border border-red-500/20">
            {error}
          </div>
        )}

        {/* Refused by the admin feature gate: an admin can clear it right here,
            in the same live data the gate reads. */}
        {error && /switched off/i.test(error) && (
          <PosAdminUnblock terminalToken={terminalToken} onDone={() => setError('')} />
        )}

        {screen === 'token' && (
          <div className="space-y-4">
            <input
              value={tokenInput}
              onChange={(e) => setTokenInput(formatToken(e.target.value))}
              onKeyDown={(e) =>
                e.key === 'Enter' &&
                tokenInput.length === 14 &&
                handleTokenSubmit()
              }
              placeholder="XXXX-XXXX-XXXX"
              className="w-full bg-gray-800 text-white text-center text-2xl font-mono tracking-wider rounded-xl px-4 py-4 border border-gray-700 focus:border-blue-500 outline-none transition"
              maxLength={14}
              autoFocus
            />
            <button
              onClick={handleTokenSubmit}
              disabled={loading || tokenInput.length !== 14}
              className="w-full bg-blue-600 text-white font-semibold py-4 rounded-xl hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
            >
              {loading ? 'Verifying...' : 'Continue'}
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {screen === 'pin_setup' && (
          <div className="space-y-6">
            {/* PIN dots */}
            <div className="flex justify-center gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`w-4 h-4 rounded-full transition ${
                    pin.length > i ? 'bg-blue-500' : 'bg-gray-700'
                  }`}
                />
              ))}
            </div>
            {pin.length === 4 && (
              <div className="flex justify-center gap-3">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className={`w-4 h-4 rounded-full transition ${
                      confirmPin.length > i ? 'bg-green-500' : 'bg-gray-700'
                    }`}
                  />
                ))}
              </div>
            )}
            <PinPad
              onDigit={handleDigit}
              onDelete={handleDelete}
              onSubmit={handlePinSetup}
              submitDisabled={confirmPin.length !== 4 || loading}
            />
          </div>
        )}

        {screen === 'pin_login' && (
          <div className="space-y-6">
            <div className="flex justify-center gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`w-4 h-4 rounded-full transition ${
                    pin.length > i ? 'bg-blue-500' : 'bg-gray-700'
                  }`}
                />
              ))}
            </div>
            <PinPad
              onDigit={handleDigit}
              onDelete={handleDelete}
              onSubmit={handlePinLogin}
              submitDisabled={pin.length !== 4 || loading}
            />
          </div>
        )}
      </div>
    </div>
    </>
  );
}