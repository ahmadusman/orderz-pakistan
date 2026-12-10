import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, CheckCircle2, Sparkles } from 'lucide-react';
import { base44 } from '@/api/base44Client';

// "Paste your GloriaFood link" demo hook. Single URL field + email + submit.
// Captures the lead server-side (submitGloriaFoodLead) and fires a distinct
// analytics event. `context` distinguishes the mid-page vs bottom instances.
export default function MigrationDemoForm({ context = 'mid', restaurant }) {
  const [url, setUrl] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle'); // idle | submitting | done | error
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!url.trim() || !email.trim()) {
      setErrorMsg('Please paste your GloriaFood link and enter your email.');
      setStatus('error');
      return;
    }

    // Pull persisted campaign params (UTM/ref) captured on page load.
    let utm = null;
    let ref = null;
    try {
      const raw = localStorage.getItem('of_utm');
      if (raw) utm = JSON.parse(raw);
      ref = localStorage.getItem('of_ref');
    } catch {}

    setStatus('submitting');
    setErrorMsg('');
    try {
      await base44.functions.invoke('submitGloriaFoodLead', {
        gloriafood_url: url.trim(),
        email: email.trim(),
        restaurant: restaurant || null,
        utm,
        ref,
      });
      try {
        base44.analytics.track({
          eventName: 'gloriafood_demo_submitted',
          properties: { context, has_url: true, ref: ref || null },
        });
      } catch {}
      setStatus('done');
    } catch (err) {
      setErrorMsg('Something went wrong. Please try again or email us.');
      setStatus('error');
    }
  };

  if (status === 'done') {
    return (
      <div className="rounded-2xl border border-blue-200 bg-blue-50 p-8 text-center">
        <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-blue-600 flex items-center justify-center">
          <CheckCircle2 className="w-8 h-8 text-white" />
        </div>
        <h3 className="text-xl font-bold text-slate-900 mb-2">Your menu is on its way.</h3>
        <p className="text-slate-600">We&rsquo;ll send your live menu link within 24 hours.</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8 shadow-lg"
    >
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="w-5 h-5 text-blue-600" />
        <h3 className="text-lg md:text-xl font-bold text-slate-900">
          Paste your GloriaFood link and we&rsquo;ll build your OrderFlow menu free.
        </h3>
      </div>
      <p className="text-sm text-slate-500 mb-5">
        No commitment. We rebuild your menu, categories, sizes, add-ons and prices — then send you a live preview.
      </p>

      <div className="space-y-3">
        <Input
          type="url"
          inputMode="url"
          placeholder="https://www.gloriafood.com/your-restaurant"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-label="Your GloriaFood menu link"
          className="h-12 text-base"
        />
        <Input
          type="email"
          inputMode="email"
          placeholder="you@yourrestaurant.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Your email"
          className="h-12 text-base"
        />
      </div>

      {status === 'error' && (
        <p className="text-sm text-red-600 mt-3" role="alert">{errorMsg}</p>
      )}

      <Button
        type="submit"
        size="lg"
        disabled={status === 'submitting'}
        className="w-full mt-5 bg-blue-600 hover:bg-blue-700 text-white text-base font-semibold rounded-full">
        {status === 'submitting' ? (
          <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Building your menu…</>
        ) : (
          <>Build My Menu</>
        )}
      </Button>
      <p className="text-xs text-slate-400 mt-3 text-center">
        We&rsquo;ll send your live menu link within 24 hours.
      </p>
    </form>
  );
}