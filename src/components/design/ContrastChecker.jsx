import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Check } from 'lucide-react';
import { contrastRatio } from '@/lib/designTemplateValidation';
import { readableOn } from '@/components/theme/themeUtils';

// Live WCAG AA contrast check for the Brand section. Reuses the SAME pairs the
// template validator warns on (single source of truth). Warns inline when any
// text/background pair is below 4.5:1 — never blocks. "Fix contrast" snaps the
// text colour to the nearest passing shade (black/white) for that background.
const PAIRS = [
  { fg: 'header_text_color', bg: 'header_bg', label: 'Header text on header background' },
  { fg: 'welcome_text_color', bg: 'welcome_bg_color', label: 'Welcome message text' },
  { fg: 'primary_color', bg: 'background_color', label: 'Primary colour on background' },
  { fg: 'primary_color', bg: 'card_bg_color', label: 'Primary colour on cards' },
];

export default function ContrastChecker({ config, setConfig }) {
  const issues = PAIRS.map((p) => {
    const fg = config[p.fg];
    const bg = config[p.bg];
    const ratio = typeof fg === 'string' && typeof bg === 'string' ? contrastRatio(fg, bg) : null;
    return { ...p, fg, bg, ratio, fail: ratio != null && ratio < 4.5 };
  }).filter((i) => i.fail);

  const fix = (p) => setConfig({ ...config, [p.fg]: readableOn(config[p.bg]) });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><AlertTriangle className="w-5 h-5" />Contrast Check</CardTitle>
        <CardDescription>WCAG AA needs 4.5:1 for text. This warns only — it never blocks saving.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {issues.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-green-700"><Check className="w-4 h-4" />All text/background pairs pass 4.5:1.</div>
        ) : issues.map((i) => (
          <div key={i.fg + i.bg} className="flex items-center justify-between gap-3 p-3 border border-amber-300 bg-amber-50 rounded-lg">
            <div className="text-sm">
              <p className="font-medium text-amber-900">{i.label}</p>
              <p className="text-xs text-amber-700">Ratio {i.ratio.toFixed(2)}:1 — below 4.5:1.</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2 py-1 rounded text-xs font-bold" style={{ background: i.bg, color: i.fg, border: '1px solid #e5e7eb' }}>Aa</span>
              <Button size="sm" onClick={() => fix(i)}>Fix contrast</Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}