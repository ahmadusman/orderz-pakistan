import React, { useState, useEffect } from 'react';
import { toast } from '@/lib/dialogs';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { User, ArrowLeft } from 'lucide-react';

// Two-layer tablet sign-in.
//   1. Device: the vendor's waiter-terminal token (XXXX-XXXX-XXXX), stored
//      locally so the tablet only needs it entered once.
//   2. Person: the waiter's 4-digit staff PIN, validated server-side on every
//      login. Nothing about the vendor or its data is revealed before both
//      layers pass — all entitlement and auth live in managePOSTerminal.
export default function WaiterTerminalLogin({ onSuccess }) {
  const [token, setToken] = useState(() => localStorage.getItem('waiter_terminal_token') || '');
  const [stage, setStage] = useState('token');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);

  const tokenValidated = () => {
    localStorage.setItem('waiter_terminal_token', token.trim().toUpperCase());
    setToken(token.trim().toUpperCase());
    setStage('pin');
  };

  const handleTokenSubmit = async (e) => {
    e.preventDefault();
    const clean = token.trim().toUpperCase();
    if (!clean) return;
    setBusy(true);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'check_token',
        terminal_token: clean,
      });
      if (!res.data?.exists) {
        toast.error('Terminal not found. Check the token with your manager.');
        return;
      }
      // Waiter tablets have no activation step — the token is the device
      // credential. POS tills still require the manager's first-run
      // device-PIN activation.
      if (!res.data.is_activated && res.data.terminal_type !== 'waiter') {
        toast.error('This tablet has not been activated yet. Ask your manager.');
        return;
      }
      tokenValidated();
    } catch (error) {
      toast.error(error.message || 'Could not verify the terminal token.');
    } finally {
      setBusy(false);
    }
  };

  const handlePinSubmit = async (e) => {
    e.preventDefault();
    if (pin.length !== 4 || busy) return;
    setBusy(true);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'waiter_login',
        terminal_token: token,
        staff_pin: pin,
      });
      if (!res.data?.success) {
        toast.error(res.data?.error || 'Invalid PIN. Please try again.');
        setPin('');
        return;
      }
      onSuccess({ ...res.data, staffPin: pin });
    } catch (error) {
      toast.error(error.message || 'Login failed. Please try again.');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const changeTerminal = () => {
    localStorage.removeItem('waiter_terminal_token');
    setToken('');
    setStage('token');
    setPin('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl text-center flex items-center justify-center gap-2">
            <User className="w-6 h-6" />
            Waiter Tablet
          </CardTitle>
        </CardHeader>
        <CardContent>
          {stage === 'token' ? (
            <form onSubmit={handleTokenSubmit} className="space-y-4">
              <p className="text-sm text-gray-600 text-center">
                Enter this tablet's terminal token (from your manager).
              </p>
              <Input
                value={token}
                onChange={(e) => setToken(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX-XXXX"
                className="text-center text-lg tracking-widest font-mono"
                autoFocus
              />
              <Button type="submit" className="w-full" size="lg" disabled={busy || !token.trim()}>
                {busy ? 'Checking...' : 'Continue'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handlePinSubmit} className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">Enter your 4-digit staff PIN</label>
                <Input
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  maxLength={4}
                  placeholder="••••"
                  className="text-center text-2xl tracking-widest"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                  <Button
                    key={num}
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => pin.length < 4 && setPin(pin + num)}
                    className="text-xl h-16"
                  >
                    {num}
                  </Button>
                ))}
                <Button type="button" variant="outline" size="lg" onClick={() => setPin('')} className="text-lg h-16">
                  Clear
                </Button>
                <Button type="button" variant="outline" size="lg" onClick={() => pin.length < 4 && setPin(pin + '0')} className="text-xl h-16">
                  0
                </Button>
                <Button type="button" variant="outline" size="lg" onClick={() => setPin(pin.slice(0, -1))} className="text-lg h-16">
                  ⌫
                </Button>
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={pin.length !== 4 || busy}>
                {busy ? 'Logging in...' : 'Login'}
              </Button>

              <Button type="button" variant="ghost" className="w-full" onClick={changeTerminal}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Use a different terminal
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}