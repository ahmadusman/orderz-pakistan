import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { OPTION_SETS, DESIGN_SETTINGS_BY_ID } from '@/lib/designSettingsRegistry';
import { resolveLayoutVariant, usesLayoutVariant } from '@/lib/layoutResolver';
import Wireframe from '../Wireframe';
import DrillInScopeNotice from '../DrillInScopeNotice';
import BranchesSection from './BranchesSection';

// New "Layout" section in the Design Studio left nav. Exposes the layout-
// variant tokens (layout_*) as visual radio groups with wireframe thumbnails —
// a vendor sees the variant instead of reading "circle_overlap".
//
// Writes straight into the shared draft `config` via setConfig (auto-tracked by
// useUndoableConfig), so undo / revert / preview / publish all work unchanged.
// No second draft/published state. "Classic" is the inert default = today's menu.

const TOKENS = [
  'layout_hero_style', 'layout_logo_style', 'layout_action_bar_style',
  'layout_card_style', 'layout_category_style', 'layout_item_card_style',
  'layout_cart_style', 'layout_mobile_nav_style',
];

// Short captions; the wireframe is the primary signal.
const OPTION_LABELS = {
  layout_hero_style: { classic: 'Classic', photo: 'Photo', solid_band: 'Solid band', gradient: 'Gradient', split: 'Split', minimal: 'Minimal' },
  layout_logo_style: { classic: 'Default', square_tile: 'Square tile', circle_overlap: 'Circle overlap', inline_small: 'Inline', none: 'None' },
  layout_action_bar_style: { classic: 'Default', segmented: 'Segmented', pills: 'Pills' },
  layout_card_style: { classic: 'Default', elevated: 'Elevated', outlined: 'Outlined', flat: 'Flat', tinted: 'Tinted' },
  layout_category_style: { classic: 'Default', circle_thumbs: 'Circle thumbs', text_tabs: 'Text tabs', sidebar_list: 'Sidebar list', list_rows: 'List rows', grid_cards: 'Grid cards' },
  layout_item_card_style: { classic: 'Default', image_top: 'Image top', image_left: 'Image left', text_compact: 'Text only', large_photo: 'Large photo' },
  layout_cart_style: { classic: 'Header button', right_rail: 'Right rail', floating_fab: 'Floating FAB', bottom_bar: 'Bottom bar' },
  layout_mobile_nav_style: { classic: 'Default', floating_pill: 'Floating pill', bottom_bar: 'Bottom bar', none: 'None' },
};

const VARIANT_LABEL = { classic: 'Classic', drillin: 'Drill-In', showcase: 'Showcase' };

// Brand colour + AI palette now live only in the Brand step (single source of
// truth for `primary_color`), so they are no longer duplicated here.
export default function LayoutSection({ config, setConfig }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  // Surface selector for the Layout Template picker. 'both' writes the shared
  // layout_variant; 'web'/'mobile' write the matching override (resolution:
  // override → shared → 'classic', see resolveLayoutVariant).
  const [surface, setSurface] = React.useState('both');
  // Any-surface detection: variant-specific editors/notices must appear even
  // when the variant comes from a surface override, not the shared key.
  const isFoodgo = usesLayoutVariant(config, 'foodgo');
  const isDrillin = usesLayoutVariant(config, 'drillin');
  // "Switch to Classic" clears every surface — otherwise a surviving override
  // would keep the variant alive on one surface after the vendor opted out.
  const switchToClassic = () => sc({ layout_variant: 'classic', web_layout_variant: 'classic', mobile_layout_variant: 'classic' });
  // Picker value for the selected surface. Web/Mobile show the inherited
  // shared variant when no override is set, so the current state is visible.
  const activeVariant = surface === 'web'
    ? (config.web_layout_variant || config.layout_variant || 'classic')
    : surface === 'mobile'
      ? (config.mobile_layout_variant || config.layout_variant || 'classic')
      : (config.layout_variant || 'classic');
  const colors = {
    primary: config.primary_color, accent: config.accent_color, background: config.background_color,
    card: config.card_bg_color, header_bg: config.header_bg, header_text: config.header_text_color,
  };

  return (
    <div className="space-y-6">
      {isDrillin && <DrillInScopeNotice onSwitchToClassic={switchToClassic} />}
      {!isFoodgo && (
        <>
      <Card>
        <CardHeader><CardTitle>Menu Layout Variants</CardTitle><CardDescription>Pick a layout for each area. Preview updates live; publish to make it visible to customers.</CardDescription></CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          Variants are opt-in — <strong>Classic</strong> keeps your current menu. Undo, revert and publish work as usual.
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Layout Template</CardTitle><CardDescription>The overall menu structure your customers navigate, per surface</CardDescription></CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="text-sm font-medium">Layout for</span>
            {['both', 'web', 'mobile'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSurface(s)}
                className={`px-3 py-1.5 rounded-md border text-sm font-medium transition ${surface === s ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-200 hover:border-gray-300'}`}
              >
                {s === 'both' ? 'Both' : s === 'web' ? 'Web' : 'Mobile'}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { v: 'classic', t: 'Classic', d: 'Single-page menu' },
              { v: 'drillin', t: 'Drill-In', d: 'Home → Categories → Items' },
              // Showcase has no mobile renderer, so it is offered for Web only —
              // choosing it on "Both" sets the web override and leaves the phone
              // menu on its own layout.
              ...(surface === 'mobile' ? [] : [{ v: 'showcase', t: 'Showcase', d: 'Full-width storefront (web)' }]),
            ].map(o => (
              <button
                key={o.v}
                type="button"
                onClick={() => (o.v === 'showcase' || surface === 'web')
                  ? sc({ web_layout_variant: o.v })
                  : surface === 'mobile' ? sc({ mobile_layout_variant: o.v }) : sc({ layout_variant: o.v })}
                className={`p-3 border-2 rounded-lg text-center transition ${activeVariant === o.v ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
              >
                <p className="text-sm font-bold">{o.t}</p>
                <p className="text-xs text-gray-500 mt-0.5">{o.d}</p>
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-0.5 text-xs text-muted-foreground">
            <p>
              <strong>Web:</strong> {VARIANT_LABEL[resolveLayoutVariant(config, 'web')]}
              {config.web_layout_variant ? ' — set for Web' : ' — from shared layout'}
            </p>
            <p>
              <strong>Mobile:</strong> {VARIANT_LABEL[resolveLayoutVariant(config, 'mobile')]}
              {config.mobile_layout_variant ? ' — set for Mobile' : ' — from shared layout'}
            </p>
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            <strong>Drill-In applies on phones</strong> unless you explicitly set it for Web above — an explicit Web Drill-In is honoured at any screen width.
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            <strong>Showcase is web only</strong> — selecting it sets the Web layout and leaves your phone menu on its own layout.
          </p>
        </CardContent>
      </Card>

      {/* Linked branches — links this store to other locations' menus. Its own
          card, independent of the layout variant (it gates the menu, not a
          variant-specific band). */}
      <BranchesSection config={config} sc={sc} />

      {TOKENS.map((token) => {
        const field = DESIGN_SETTINGS_BY_ID[token];
        const options = OPTION_SETS[token];
        const labels = OPTION_LABELS[token] || {};
        const value = config[token] || 'classic';
        return (
          <Card key={token}>
            <CardHeader><CardTitle>{field?.label || token}</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => sc({ [token]: opt })}
                    className={`p-2 border-2 rounded-lg text-left transition ${value === opt ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
                  >
                    <Wireframe token={token} option={opt} colors={colors} />
                    <p className="mt-1.5 text-xs font-medium text-center">{labels[opt] || opt}</p>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      })}
      </>
      )}
    </div>
  );
}