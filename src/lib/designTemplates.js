/**
 * Design Studio templates index.
 *
 * Re-exports the combined DESIGN_TEMPLATES array (split across two part files
 * to stay within file-size limits). Imported by DesignStudio.jsx.
 */

import { DESIGN_TEMPLATES_PART1 } from '@/lib/designTemplatesPart1';
import { DESIGN_TEMPLATES_PART2 } from '@/lib/designTemplatesPart2';
import { DESIGN_TEMPLATES_REGIONAL } from '@/lib/designTemplatesRegional';

// Optional per-template footer icon set: templates that declare `footerIcon`
// carry a themed silhouette on the Menu button of the (themeable) bottom bar.
// Applied like every other setting — a snapshot value stored in the vendor's
// draft, never a live reference. Vendors can replace it with their own upload
// afterwards.
const withFooterIcon = (t) => {
  if (!t.footerIcon) return t;
  const { footerIcon, config = {} } = t;
  return {
    ...t,
    config: {
      ...config,
      footer_menu_items: {
        ...(config.footer_menu_items || {}),
        left1: { label: 'Menu', enabled: true, icon_url: `/footer-icons/${footerIcon}.svg` },
      },
    },
  };
};

export const DESIGN_TEMPLATES = [
  ...DESIGN_TEMPLATES_PART1,
  ...DESIGN_TEMPLATES_PART2,
  ...DESIGN_TEMPLATES_REGIONAL,
].map(withFooterIcon);

// Templates historically only defined mobile/shared tokens. This normalizer
// fills in sensible web-surface values so applying a template updates both
// surfaces. Existing templates get web defaults that match the current live
// web menu, so applying a template never regresses the web view.
export function normalizeTemplateConfig(cfg = {}) {
  return {
    ...cfg,
    web_columns: cfg.web_columns ?? cfg.menu_columns ?? 2,
    web_max_width: cfg.web_max_width ?? 'standard',
    web_nav_style: cfg.web_nav_style ?? 'top-bar',
    web_sticky_header: cfg.web_sticky_header ?? false,
    web_hero_height: cfg.web_hero_height ?? null,
    web_hover_effects: cfg.web_hover_effects ?? true,
  };
}