import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { HeaderBasicCard, HeaderAdvancedCard } from '../AdvancedDesignTabs';
import Disclosure from '../Disclosure';
import { SurfaceControl, SurfaceNote } from '../SurfaceControl';
import { WebHeaderCard } from './WebSurfaceCards';
import FoodgoScopeNotice from '../FoodgoScopeNotice';
import DrillInScopeNotice from '../DrillInScopeNotice';
import { usesLayoutVariant, resolveLayoutVariant } from '@/lib/layoutResolver';
import ShowcaseCard from './ShowcaseCard';

// Merges the old "Hero Section" and "Header" panels into one. Shared header
// settings sit unsegmented; the surface card below switches between web and
// mobile surface-specific options.
export default function HeaderSection({ config, setConfig, user, setUser, uploading, setUploading, menuItems, onWebEdit }) {
  const [surface, setSurface] = useState('web');
  // Surface-aware: the variant may come from a per-surface override rather
  // than the shared key (usesLayoutVariant covers both).
  const isFoodgo = usesLayoutVariant(config, 'foodgo');
  const isDrillin = usesLayoutVariant(config, 'drillin');
  // Showcase replaces only the WEB storefront, so the shared header settings
  // stay visible (they still drive the phone menu); its own fields live in a
  // dedicated card below them.
  const isShowcaseWeb = resolveLayoutVariant(config, 'web') === 'showcase';
  // Opting out must clear every surface, or a surviving override keeps the
  // variant alive on one surface after the vendor switched away.
  const switchToClassic = () => setConfig({ ...config, layout_variant: 'classic', web_layout_variant: 'classic', mobile_layout_variant: 'classic' });
  return (
    <div className="space-y-6">
      {isFoodgo && <FoodgoScopeNotice onSwitchToClassic={switchToClassic} />}
      {isDrillin && <DrillInScopeNotice onSwitchToClassic={switchToClassic} />}
      {!isFoodgo && (
        <>
      <HeaderBasicCard config={config} setConfig={setConfig} user={user} setUser={setUser} uploading={uploading} setUploading={setUploading} />
      <Disclosure id="advanced" section="header" label="Advanced options">
        <HeaderAdvancedCard config={config} setConfig={setConfig} user={user} setUser={setUser} uploading={uploading} setUploading={setUploading} menuItems={menuItems} />
      </Disclosure>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <SurfaceControl value={surface} onChange={setSurface} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <SurfaceNote>Settings above apply to both web and mobile</SurfaceNote>
          {surface === 'web'
            ? <WebHeaderCard config={config} setConfig={setConfig} user={user} setUser={setUser} onWebEdit={onWebEdit} />
            : <p className="text-sm text-muted-foreground">Mobile header options (video header, header height, logo size) are in <span className="font-medium">Advanced options</span> above.</p>}
        </CardContent>
      </Card>
        </>
      )}

      {isShowcaseWeb && (
        <ShowcaseCard config={config} setConfig={setConfig} uploading={uploading} setUploading={setUploading} />
      )}
    </div>
  );
}