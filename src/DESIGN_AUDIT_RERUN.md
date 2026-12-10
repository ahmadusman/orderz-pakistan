# Design Studio — Audit Re-Run (Part 7)

Re-run of the control-by-control audit, traced against live read paths in code
(not the changelog). Every field in `base44/shared/designSettingsRegistry.ts`
(`SECTION_FIELDS`) was searched across the render tree and classified by which
customer-menu surface reads it.

## Method & surface model

- **Web menu** = `/WebMenu` (`src/pages/WebMenu.jsx`) → `WebMenuHeader`, `MenuHero`,
  the `*NavBar` webmenu components, `WebMenuCheckoutDialog`, and conditionally
  `FoodgoMenuLayout` when `layout_variant === 'foodgo'`.
- **Mobile menu** = `/AppMenu` (`src/pages/CustomerMenu.jsx`) → `CustomerMenu`,
  `CategoryTabBar`, `CustomerCheckoutDialog`, `PersonalizedRecommendations`,
  and conditionally `FoodgoMenuLayout`.
- **Shared (both)** = `FoodgoMenuLayout`/`FoodgoProductDetail` (mounted by BOTH
  surfaces), `ItemDetailDialog` (imported by both), `ScheduledOrderPicker`, the
  theme bridge (`mapDesignToTheme`/`buildWebMenuTokens`/`buildTokens`,
  applied via `WebMenuThemeProvider` on both), `resolveLayoutConfig`, `menuGrid`,
  and `useVendorHeadMeta`.
- Excluded from "read" counts: the registry itself, `designTemplateValidation`,
  the Design Studio editor (`src/components/design/**`, `src/pages/DesignStudio.jsx`),
  and template/preset *definitions* (`webMenuTemplates.js`, `designTemplatesPart*`).
  A field referenced only there is a definition/default, not a render read.
- Match: word-boundary `\b<id>\b` (catches `cfg.x`, `['x']`, destructuring `{ x }`).

Classification:
- **APPLIED** — read by render code consumed by both web and mobile.
- **PARTIAL** — read on one surface only. Split into *intentional* (the setting
  is genuinely surface-specific: `splash_*`/mobile, `web_*`/web, hero/web) and
- **PREVIEW-ONLY** — should be impossible now (preview mounts the real component).
- **DEAD** — no render code reads it; only the editor control + registry exist.

## Summary

| Class | Count |
|---|---:|
| APPLIED (both) | 55 |
| PARTIAL — web | 18 |
| PARTIAL — mobile | 35 |
| PREVIEW-ONLY | **0** |
| DEAD | **24** |

**Success bar (no PREVIEW-ONLY, no DEAD): NOT met.** PREVIEW-ONLY is clean; DEAD is not.

## APPLIED — both surfaces (55)

`primary_color, secondary_color, accent_color, background_color, theme,
page_padding, font_family, font_size, font_weight, show_logo, color_star,
color_success, color_danger, color_warning, color_info, header_bg,
header_text_color, header_text_size, header_bg_opacity, header_video_enabled,
header_video_url, header_video_height, header_video_overlay, header_video_muted,
logo_shape, logo_position, logo_size, web_nav_style, menu_layout, menu_columns,
show_prep_time, show_calories, show_allergens, card_bg_color, card_border_radius,
card_shadow, card_border_style, shadow_intensity, density, category_style,
category_card_size, web_columns, shape_border_width, footer_menu_style,
button_shape, layout_variant, layout_hero_style, layout_logo_style,
layout_action_bar_style, layout_card_style, layout_category_style,
layout_item_card_style, layout_cart_style, layout_mobile_nav_style,
section_header`

Read via the shared theme bridge / `FoodgoMenuLayout` / `ItemDetailDialog` /
`ScheduledOrderPicker`, all mounted on both surfaces. Verified statically.

## PARTIAL — web only (18)

| Field | Read in | Intentional? |
|---|---|---|
| hero_enabled, hero_headline, hero_subheadline, hero_text_color, hero_text_position, hero_text_align, hero_height | `WebMenuHeader` / `HeroEditor` | ✅ intentional — hero section is a web concept; mobile uses the Foodgo header |
| web_sticky_header, web_hero_height, web_header_bg_image | `WebMenuHeader` | ✅ intentional (`web_*`) |
| web_max_width, web_hover_effects, web_search_placement | `WebMenu` / `WebMenuHeader` | ✅ intentional (`web_*`) |
| sticky_header | `WebMenuHeader` | ⚠️ unintentional — `shared` surface, mobile ignores it |
| show_store_description | `WebMenuHeader` | ⚠️ unintentional — mobile/Foodgo header ignores the toggle |
| show_rating_in_header | `WebMenuHeader` | ⚠️ unintentional — mobile header ignores it |
| show_operating_hours | `WebMenuHeader` | ⚠️ unintentional — mobile header ignores it |
| image_shape | `WebMenu` | ⚠️ unintentional — mobile product cards ignore image shape |

## PARTIAL — mobile only (35)

| Field | Read in | Intentional? |
|---|---|---|
| splash_enabled, splash_bg_color, splash_bg_image, splash_logo_size, splash_show_store_name, splash_text_color, splash_tagline, splash_tagline_size, splash_duration, splash_animation | `CustomerMenu` | ✅ intentional — splash is a mobile/PWA surface |
| show_welcome_message, welcome_message, welcome_message_size, welcome_message_weight, welcome_bg_color, welcome_text_color, welcome_message_font | `CustomerMenu` | ✅ intentional — welcome message is the app-style greeting |
| show_search_bar | `CustomerMenu` | ✅ intentional — web uses `web_search_placement` instead (split by design) |
| custom_background_enabled, custom_background_url, custom_background_pattern | `CustomerMenu` | ⚠️ unintentional — `shared` surface, web menu ignores custom background |
| show_store_name | `CustomerMenu` | ⚠️ unintentional — web header always shows name, toggle ignored on web |
| image_overlay_opacity | `CustomerMenu` | ⚠️ unintentional — web cards ignore it |
| show_most_liked_badge, show_halal_badge, show_vege_badge, show_discount_badge | `CustomerMenu` | ⚠️ unintentional — web product cards don't honour these toggles |
| show_item_description | `CustomerMenu` | ⚠️ unintentional — web cards don't honour it |
| show_featured, featured_title, show_special_offers, special_offers_title | `CustomerMenu` | ⚠️ unintentional — web featured/offer sections ignore the toggles |
| sticky_categories, show_categories, show_banner_carousel | `CustomerMenu` | ⚠️ unintentional — web uses `web_nav_style`/its own carousel; toggles ignored on web |

**Unintentional one-sided total: 5 web + 17 mobile = 22 controls** that a vendor
can set but that silently do nothing on the other surface.

## DEAD — nothing reads them (24)

Each was searched across the full `src` + `base44` tree (excluding registry,
validation, tests, and the Design Studio editor). Confirmed unread.

| Field | Expected consumer | Actually read? | Referenced in templates/presets? |
|---|---|---|---|
| background_pattern | page background | no | yes (Part1/Part2) |
| web_logo_size | web header logo | no (web uses `logo_size`) | no |
| web_background_behaviour | web bg attach | no | no |
| web_seo_title | `useVendorHeadMeta` | no (hook uses vendor name/desc, not these) | no |
| web_seo_description | `useVendorHeadMeta` | no | no |
| web_seo_og_image | `useVendorHeadMeta` | no (uses `vendor_header_bg_image`) | no |
| web_favicon_url | `useVendorHeadMeta` / index | no | no |
| hero_overlay_opacity | `MenuHero` | no | yes (themePresets) |
| item_image_height | product card | no | no |
| add_btn_position | product card add btn | no | yes (webMenuTemplates) |
| add_btn_text | product card add btn | no | no |
| featured_style | featured section | no | yes (webMenuTemplates) |
| featured_max | featured section | no | no |
| card_gap | card grid | no (`menuGrid` only reads columns) | yes (themePresets/webMenuTemplates) |
| section_gap | section layout | no | yes (themePresets/webMenuTemplates) |
| card_padding | card padding | no | yes (themePresets) |
| footer_menu_items | bottom nav | no (bars read `footer_menu_style` only) | yes (Part1) |
| footer_active_color | bottom nav | no | no |
| footer_bg_color | bottom nav | no | no |
| footer_nav_style | footer nav | no | no |
| footer_nav_items | footer nav | no | no |
| search_style | search bar | no (mobile bar reads `show_search_bar` only) | yes (Part1/Part2) |
| button_style | buttons | no | yes (Part1/Part2/themePresets/webMenuTemplates) |
| icon_style | icons | no | yes (Part1/Part2) |

**13 of the 24 are still referenced in template/preset definitions**, so they
ship no-op values to any vendor who applies those templates.

## Confirmations

- **PREVIEW-ONLY: 0.** No control lives only in the preview path — `LiveMenuPreview`
  mounts the real `CustomerMenu`/`WebMenu`, so a preview-only read is impossible.
  Verified: no field's only read site is a `design/` preview component.
- **Orphaned registry keys: yes — the 24 DEAD above are orphans** (registry + editor
  control exist, nothing renders them). The bar requires these to be wired or removed.
- **Templates/presets referencing removed keys: 13 of the 24 DEAD keys are still
  set by seed templates/presets** (table above). Removing the keys from the registry
  without cleaning these would break the parity test (`every seed template config
  key is a recognised registry id`).
- **Tests:** `npx vitest run` → **421 passed, 0 failed (15 files)** after fixing the
  stale Part 7 colour assertion (the validator normalises malformed colours via
  `clampTemplateConfig` and never blocks, per the "never block saves" decision;
  the test was updated to match + assert the clamp warning).

## Verdict & next step

- PREVIEW-ONLY: clean ✅
- DEAD: 24 ❌ — bar not met.
- 22 unintentional one-sided PARTIAL controls (flagged above).

To meet the bar, each DEAD control must be either **wired** into a render path
(preferred for `card_gap`/`section_gap`/`card_padding`, `footer_active_color`/
`footer_bg_color`, `search_style`, `web_seo_*`, `hero_overlay_opacity`) or
**removed** from the registry + studio (and stripped from the 13 templates that
still set them). Awaiting your call on wire-vs-remove per group.