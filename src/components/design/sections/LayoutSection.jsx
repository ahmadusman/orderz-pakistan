import React from 'react';
import { usesLayoutVariant } from '@/lib/layoutResolver';
import DrillInScopeNotice from '../DrillInScopeNotice';
import BranchesSection from './BranchesSection';

// The Layout step now holds Branches only. The overall layout choice (Classic /
// Drill-In / Storefront) and the Classic design live in the Start step, brand
// colour lives in Brand, and each area's look is set by the Menu / Brand / App
// controls. The old "Style presets" that silently overrode those controls were
// retired, so there is now one source of truth per setting. (resolveLayoutConfig
// still applies any presets a vendor saved before, so existing looks are kept.)
export default function LayoutSection({ config, setConfig }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  const isFoodgo = usesLayoutVariant(config, 'foodgo');
  const isDrillin = usesLayoutVariant(config, 'drillin');
  // "Switch to Classic" clears every surface — otherwise a surviving override
  // would keep the variant alive on one surface after the vendor opted out.
  const switchToClassic = () => sc({ layout_variant: 'classic', web_layout_variant: 'classic', mobile_layout_variant: 'classic' });

  return (
    <div className="space-y-6">
      {isDrillin && <DrillInScopeNotice onSwitchToClassic={switchToClassic} />}
      {/* Linked branches — links this store to other locations' menus. */}
      {!isFoodgo && <BranchesSection config={config} sc={sc} />}
    </div>
  );
}
