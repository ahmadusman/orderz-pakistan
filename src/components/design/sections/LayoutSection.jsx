import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { OPTION_SETS, DESIGN_SETTINGS_BY_ID } from '@/lib/designSettingsRegistry';
import { resolveLayoutVariant, usesLayoutVariant } from '@/lib/layoutResolver';
import { CLASSIC_DESIGNS } from '@/lib/classicDesigns';
import ClassicDesignThumb from '../ClassicDesignThumb';
import Wireframe from '../Wireframe';
import FoodgoScopeNotice from '../FoodgoScopeNotice';
import DrillInScopeNotice from '../DrillInScopeNotice';
import BrandColorControl from './BrandColorControl';
import AiPaletteGenerator from './AiPaletteGenerator';
import WelcomeStripSection from './WelcomeStripSection';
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

const VARIANT_LABEL = { classic: 'Classic', drillin: 'Drill-In', foodgo: 'Foodgo', showcase: 'Showcase' };

// `vendor`, `menuItems`, `onPreviewBrand` and `onApplyBrand` power the brand
// colour + palette controls in the Classic area. They all write the EXISTING
// `primary_color` (one source of truth for every layout); the preview handlers
// reuse the Design Studio's own phone preview, so nothing new renders a menu.
export default function LayoutSection({ config, setConfig, vendor, menuItems = [], onPreviewBrand, onApplyBrand }) {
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
      {isFoodgo && <FoodgoScopeNotice onSwitchToClassic={switchToClassic} />}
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
              { v: 'foodgo', t: 'Foodgo', d: 'App-style dashboard' },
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

      {/* Classic design picker — always shown so it can be found; when the
          selected surface resolves to a different template the card explains
          why the choices have no effect yet instead of disappearing.
          Extensible: options come from lib/classicDesigns so design2,
          design3… are one entry (plus their component) each. */}
      <Card>
        <CardHeader>
          <CardTitle>Classic design</CardTitle>
          <CardDescription>
            Which version of the Classic template the mobile app shows. The web menu is unaffected.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {activeVariant !== 'classic' && (
            <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {surface === 'web' ? 'Web' : surface === 'mobile' ? 'Mobile' : 'Your menu'} is set to{' '}
              <strong>{VARIANT_LABEL[activeVariant]}</strong> above, not Classic — these designs only apply to the
              Classic template.
            </p>
          )}
          {/* Ten designs: 2 · 3 · 5 columns so the last row is always full. */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {CLASSIC_DESIGNS.map((d) => {
              const selected = (config.classic_design || 'original') === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => sc({ classic_design: d.id })}
                  className={`p-2 border-2 rounded-lg text-left transition ${selected ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
                >
                  <ClassicDesignThumb design={d.id} color={config.primary_color} />
                  <p className="mt-1.5 text-xs font-semibold">{d.label}</p>
                  <p className="text-[11px] text-gray-500 leading-snug">{d.description}</p>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            <strong>Original</strong> keeps your current classic menu. Designs apply to the mobile/customer app only.
          </p>

          {/* Banner layout — shown whenever the selected surface resolves to
              Classic. The banners themselves are managed in the Banners
              section; this only decides how Classic Design 1's band lays them
              out, and the phone preview follows immediately. */}
          {activeVariant === 'classic' && (
            <div className="mt-4 space-y-2 border-t pt-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">Banner layout</p>
                <span className="text-[11px] text-muted-foreground">Phone menu</span>
              </div>
              <div
                role="group"
                aria-label="Banner layout"
                className="inline-flex rounded-lg border bg-muted/40 p-0.5"
              >
                {[
                  { id: 'horizontal', label: 'Horizontal', w: 20, h: 9 },
                  { id: 'vertical', label: 'Vertical', w: 10, h: 15 },
                ].map((option) => {
                  const active = (config.banner_orientation || 'horizontal') === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => sc({ banner_orientation: option.id })}
                      className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`block rounded-[2px] ${active ? 'bg-blue-600' : 'bg-gray-300'}`}
                        style={{ width: option.w, height: option.h }}
                      />
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {(config.banner_orientation || 'horizontal') === 'vertical'
                  ? 'Banners scroll sideways as portrait cards, about two at a time, and never advance on their own.'
                  : 'Banners are full-width wide slides that advance on their own, with dots underneath.'}
                {' '}Add or reorder banners in Banners.
              </p>
            </div>
          )}

          {/* Brand colour + palette. Surfaced here because this is where a
              vendor is looking at how the menu looks — but the colour written
              is the app's primary brand colour, so Classic, Foodgo and the web
              menu all reskin from it. */}
          <div className="mt-4 space-y-3 border-t pt-4">
            <BrandColorControl
              value={config.primary_color}
              onChange={(hex) => sc({ primary_color: hex })}
            />
            <AiPaletteGenerator
              vendor={vendor}
              menuItems={menuItems}
              config={config}
              onPreview={onPreviewBrand}
              onApply={onApplyBrand}
            />
          </div>

          {/* Vendor welcome strip — Classic Design 1 only. Sits in the brand
              header between the customer address and the search bar; the phone
              preview renders the real strip, so every control lands live. */}
          {activeVariant === 'classic' && (
            <div className="mt-4 border-t pt-4">
              <WelcomeStripSection config={config} sc={sc} />
            </div>
          )}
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