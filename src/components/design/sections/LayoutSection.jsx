import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { OPTION_SETS, DESIGN_SETTINGS_BY_ID } from '@/lib/designSettingsRegistry';
import { usesLayoutVariant } from '@/lib/layoutResolver';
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

// The Layout step now holds the style presets and Branches only. The overall
// layout choice (Classic / Drill-In / Storefront) lives in the Start step, and
// brand colour / AI palette live in the Brand step — both single-sourced there.
export default function LayoutSection({ config, setConfig }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  // Any-surface detection: variant-specific editors/notices must appear even
  // when the variant comes from a surface override, not the shared key.
  const isFoodgo = usesLayoutVariant(config, 'foodgo');
  const isDrillin = usesLayoutVariant(config, 'drillin');
  // "Switch to Classic" clears every surface — otherwise a surviving override
  // would keep the variant alive on one surface after the vendor opted out.
  const switchToClassic = () => sc({ layout_variant: 'classic', web_layout_variant: 'classic', mobile_layout_variant: 'classic' });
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
        <CardHeader><CardTitle>Style presets</CardTitle><CardDescription>Fine-tune the look of each area. <strong>Default</strong> keeps your current menu. Choose your overall layout (Classic / Drill-In / Storefront) in the Start step.</CardDescription></CardHeader>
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