import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Zap, ArrowLeftRight } from 'lucide-react';

// Same pattern as FoodgoScopeNotice: shown on the Design Studio tabs while the
// Drill-In layout variant is active. The drill-in flow restructures the MOBILE
// menu only (Home → Categories → Items); the web menu keeps the fully classic
// single-page layout — so the controls on this tab are NOT hidden (they still
// style the web menu). The notice explains which tokens the mobile flow
// honours, which it ignores, and offers a one-tap switch back to the
// fully-customisable Classic layout.
export default function DrillInScopeNotice({ onSwitchToClassic }) {
  return (
    <Card className="border-blue-300 bg-blue-50/70">
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <Zap className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
          <div className="text-sm space-y-2">
            <p className="font-semibold text-blue-900">Drill-In layout is active</p>
            <p className="text-blue-800/90">
              The mobile menu now follows the three-screen quick-serve flow — <strong>Home</strong> (promotional landing), <strong>Menu</strong> (categories only) and <strong>Category</strong> (items). It honours your <strong>brand colours and fonts</strong>, the <strong>item card style</strong>, <strong>footer navigation</strong>, the <strong>splash screen</strong> and the <strong>“Start order”</strong> button label (Header tab → Hero CTA text).
            </p>
            <p className="text-blue-800/90">
              On mobile the flow ignores category chips, sticky categories, search, welcome message, banner carousel and header layout. Those controls stay visible because the <strong>web menu</strong> keeps its fully classic single-page layout and still uses them.
            </p>
            <p className="text-blue-800/90">
              <strong>Drill-In applies on phones.</strong> Desktop and tablet visitors see the standard layout — so the Desktop and Tablet previews show the standard menu, and the drill-in flow appears on the Mobile preview.
            </p>
            <div>
              <Button size="sm" variant="outline" onClick={onSwitchToClassic} className="border-blue-400 text-blue-800 hover:bg-blue-100">
                <ArrowLeftRight className="w-4 h-4 mr-1.5" /> Switch to Classic layout
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}