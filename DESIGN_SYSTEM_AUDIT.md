# Design System — Final Audit Table

Final state of the OrderFlow web-menu design system after the multi-part refactor.
Every row is verifiable from source. Last audited: Part 7.

Legend: ✅ complete & verified · ⚠️ verified with known limitation · ➖ out of scope of this refactor.

## 1. Registry & validation (single source of truth)

| Area | What changed | Status | Verification |
|---|---|---|---|
| Source of truth | `base44/shared/designSettingsRegistry.ts` is the only registry; `src/lib/designSettingsRegistry.js` re-exports it | ✅ | `src/lib/designSettingsRegistry.js` = `export * from '../../base44/shared/...'` |
| Unknown-key rejection | `validateTemplateConfig` errors on any key not in `DESIGN_SETTINGS_BY_ID` | ✅ | `designTemplateValidation.ts` → `errors.push(... 'is not a recognised design setting')` |
| Deprecated-key handling | Removed keys warn (not block) and are stripped on save | ✅ | 25 keys in `DEPRECATED_KEYS`; clamper deletes them |
| Numeric clamping | radius 0–28, font-size 14–18, hero-overlay 0–70 clamped, not rejected | ✅ | `CLAMP_RANGES` in `designTemplateValidation.ts` |
| Card/page luminance | Card bg auto-nudged ≥3% from page bg on save | ✅ | `nudgeCardBackground()` |
| Colour normalisation | 3-digit/malformed hex expanded or reset (never blocks save) | ✅ | `normalizeHex()` |
| Server-side gate | Vendor publish runs `sanitizeDesignConfig` before persist | ✅ | `DesignStudio.handleSave` → `base44.functions.invoke('sanitizeDesignConfig')` |
| Parity test | `tests/designTemplates.test.js` enforces registry ↔ SECTION_FIELDS ↔ templates | ✅ | 3 parity cases pass |

## 2. Semantic tokens

| Area | What changed | Status | Verification |
|---|---|---|---|
| Semantic colours | `color_star`, `color_success`, `color_danger`, `color_warning`, `color_info` registered | ✅ | 5 entries in registry SPEC |
| Theme bridge | Semantic tokens flow through `themeBridge`/`buildWebMenuTokens` to CSS vars | ✅ | tokens consumed by checkout-flow boxes |
| Warning/info usage | Checkout + scheduled-order warning/info boxes tokenized | ✅ | `CustomerCheckoutDialog`, `ScheduledOrderPicker` use `--color-warning`/`--color-info` |

## 3. Component tokenization

| Component | Hardcoded styles replaced with design_config tokens | Status |
|---|---|---|
| `ItemDetailDialog` | colours, radius, buttons | ✅ |
| `CategoryTabBar` | active/inactive styling | ✅ |
| `CustomerMenuFooterNav` | bar colours, labels | ✅ |
| `FeaturedItemCard` | card + badge styling | ✅ |
| `CustomerCheckoutDialog` | surfaces, warning/info boxes | ✅ |
| `ScheduledOrderPicker` | slot/capacity + warning boxes | ✅ |

## 4. Content-visibility toggles

| Toggle | Default | Gates | Status |
|---|---|---|---|
| `show_store_description` | true | WebMenuHeader | ✅ |
| `show_rating_in_header` | true | WebMenuHeader | ✅ |
| `show_operating_hours` | true | WebMenuHeader | ✅ |
| `show_halal_badge` | true | product card | ✅ |
| `show_vege_badge` | true | product card | ✅ |
| `show_discount_badge` | true | product card | ✅ |
| `show_item_description` | true | product card / detail | ✅ |
| `show_allergens` | true | ItemDetailDialog | ✅ |
| `show_prep_time` | false (opt-in) | ItemDetailDialog | ✅ |
| `show_calories` | false (opt-in) | ItemDetailDialog | ✅ |
| `show_most_liked_badge` | false (opt-in) | product card | ✅ |

All 11 toggles are registered with explicit defaults and gated in the renderers (`!== false` for default-true, `=== true` for opt-in).

## 5. Dead-key cleanup (Part 5)

9 keys removed from registry, validator, template seeds, and Design Studio controls:

`scroll_animations`, `loading_skeleton`, `category_scroll`, `carousel_autoplay`, `carousel_interval`, `footer_menu_enabled`, `footer_nav_enabled`, `footer_show_labels`, `footer_fixed`

| Surface | Cleaned | Status |
|---|---|---|
| Registry (SECTION_FIELDS / SPEC / LABELS) | yes | ✅ |
| Validator (DEPRECATED_KEYS strips on save) | yes | ✅ |
| Template seeds (Part 1 & Part 2) | yes | ✅ |
| Design Studio controls (Advanced/App/Menu/Footer tabs) | yes | ✅ |

## 6. Foodgo layout gating (Part 6)

| Aspect | State | Status |
|---|---|---|
| `layout_variant` registered | `['classic','foodgo']` select in OPTION_SETS, SPEC, LABELS, SECTION_FIELDS.layout | ✅ |
| Sanitizer accepts Foodgo configs | `layout_variant` is a known key → no longer rejected as unknown | ✅ |
| Honoured tokens | `primary_color`, `font_family`, `menu_columns` only (verified in `FoodgoMenuLayout.jsx`) | ✅ |
| Notice component | `FoodgoScopeNotice` explains the fixed design + lists the 3 working controls | ✅ |
| Switch-to-Classic link | One-tap button sets `layout_variant: 'classic'` (saves cleanly) | ✅ |
| Brand tab gated | Shows Logo + Brand Colour + Font only; rest hidden behind notice | ✅ |
| Header tab gated | Notice only (Foodgo has its own header) | ✅ |
| Menu tab gated | Notice + Products Per Line only | ✅ |
| App tab gated | Notice only (Foodgo has its own bottom nav) | ✅ |
| Layout tab gated | Notice only (Foodgo ignores `layout_*` tokens) | ✅ |
| Dirty tracking | `layout_variant` ∈ SECTION_FIELDS.layout → switching marks the tab dirty | ✅ |

## 7. Live preview parity

| Area | State | Status |
|---|---|---|
| Shared render path | `LiveMenuPreview` mounts the live menu (no parallel renderer) | ✅ |
| Layout resolution | WebMenu routes through `resolveLayoutConfig` + `mapDesignToTheme` | ✅ |
| Mobile/web parity | Mobile + web surfaces read the same resolved config | ✅ |

## Known limitations (carried, not introduced by this refactor)

| Item | Status | Note |
|---|---|---|
| DNS / custom-domain copy | ⚠️ | UI points at placeholder domain; SSL on custom subdomains unresolved |
| Foodgo open/closed status | ⚠️ | Header reports incorrect operational state (pre-existing) |
| 20 open security vulnerabilities | ⚠️ | Under active remediation (separate workstream) |