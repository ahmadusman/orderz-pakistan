import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Sparkles, ArrowLeftRight } from 'lucide-react';

// Shown at the top of every Design Studio tab when the Foodgo layout is active.
// Foodgo is a fixed, app-style design that honours only brand colour, font and
// the products-per-line column count — every other control on the tab is hidden
// because Foodgo ignores it. The notice explains WHY the controls are absent and
// offers a one-tap switch back to the fully-customisable Classic layout, so a
// vendor reads this as a deliberate layout choice rather than a broken plan tier.
export default function FoodgoScopeNotice({ onSwitchToClassic }) {
  return (
    <Card className="border-amber-300 bg-amber-50/70">
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
          <div className="text-sm space-y-2">
            <p className="font-semibold text-amber-900">Foodgo layout is active</p>
            <p className="text-amber-800/90">
              The Foodgo layout is a fixed, app-style design — its own header, search, filter chips, notched bottom navigation and product cards. Only <strong>Brand colour</strong>, <strong>Font</strong> (in the Brand tab) and <strong>Products per line</strong> affect it. The other controls on this tab are hidden because Foodgo ignores them.
            </p>
            <p className="text-amber-800/90">
              Want full control over the header, cards, categories and navigation? Switch back to the Classic layout.
            </p>
            <div>
              <Button size="sm" variant="outline" onClick={onSwitchToClassic} className="border-amber-400 text-amber-800 hover:bg-amber-100">
                <ArrowLeftRight className="w-4 h-4 mr-1.5" /> Switch to Classic layout
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}