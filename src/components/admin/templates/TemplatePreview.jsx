import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Smartphone, Tablet, Monitor } from 'lucide-react';
import LiveMenuPreview from '@/components/design/LiveMenuPreview';
import { SAMPLE_CATEGORIES, SAMPLE_ITEMS, SAMPLE_VENDOR } from './sampleMenu';

// Renders the template against a sample menu at mobile / tablet / desktop widths
// using the REAL customer-menu components (via LiveMenuPreview) — never a mock.
// previewMode suppresses every side effect so a template preview can never
// write data or affect a live menu.
export default function TemplatePreview({ config }) {
  const [device, setDevice] = useState('mobile');
  const currency = SAMPLE_VENDOR.vendor_currency;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1 border rounded-lg p-1 bg-background w-fit">
        <Button variant={device === 'mobile' ? 'default' : 'ghost'} size="sm" onClick={() => setDevice('mobile')}><Smartphone className="w-4 h-4 mr-1" />Mobile</Button>
        <Button variant={device === 'tablet' ? 'default' : 'ghost'} size="sm" onClick={() => setDevice('tablet')}><Tablet className="w-4 h-4 mr-1" />Tablet</Button>
        <Button variant={device === 'desktop' ? 'default' : 'ghost'} size="sm" onClick={() => setDevice('desktop')}><Monitor className="w-4 h-4 mr-1" />Desktop</Button>
      </div>
      <div className="border rounded-lg p-2 bg-gray-50 overflow-hidden">
        <LiveMenuPreview device={device} config={config} user={SAMPLE_VENDOR} categories={SAMPLE_CATEGORIES} menuItems={SAMPLE_ITEMS} banners={[]} currency={currency} />
      </div>
    </div>
  );
}