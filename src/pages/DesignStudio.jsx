import React, { useState, useEffect, useRef, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Crown, Undo2, Redo2, RotateCcw, History, Lock } from 'lucide-react';
import { toast, confirmDialog } from '@/lib/dialogs';
import DesignStudioNav from '../components/design/DesignStudioNav';
import LiveMenuPreview from '../components/design/LiveMenuPreview';
import PreviewBar from '../components/design/PreviewBar';
import DesignHistoryDialog from '../components/design/DesignHistoryDialog';
import TemplatesSection from '../components/design/sections/TemplatesSection';
import BrandSection from '../components/design/sections/BrandSection';
import HeaderSection from '../components/design/sections/HeaderSection';
import MenuSection from '../components/design/sections/MenuSection';
import AppSection from '../components/design/sections/AppSection';
import LayoutSection from '../components/design/sections/LayoutSection';
import HomePageSection from '../components/design/sections/HomePageSection';
import DealsSection from '../components/design/sections/DealsSection';
import BannersSection from '../components/design/sections/BannersSection';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { persistVendorData } from '@/lib/vendorPersist';
import { useUndoableConfig } from '@/hooks/useUndoableConfig';
import { pushDesignHistory, buildHistoryEntry } from '@/lib/designHistory';
import DeviceToggle from '../components/design/DeviceToggle';
import { normalizeTemplateConfig } from '@/lib/designTemplates';
import { defaultFooterItems } from '@/lib/footerNavItems';
import { matchOccasionFromTemplateName } from '@/lib/occasionHeaders';
import OccasionHeaderOffer from '../components/design/OccasionHeaderOffer';
import { SECTION_FIELDS } from '@/lib/designSettingsRegistry';
import { usesLayoutVariant, resolveLayoutVariant } from '@/lib/layoutResolver';
import { computePopularItemIds } from '@/lib/drillinHomeBlocks';

// Premade pattern backgrounds (kept here so both Brand section and preview share them)
const generatePatternBackground = (primaryColor, secondaryColor) => {
  const hexToRgba = (hex, alpha) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='800' viewBox='0 0 400 800'%3E%3Cdefs%3E%3ClinearGradient id='grad' x1='0%25' y1='0%25' x2='0%25' y2='100%25'%3E%3Cstop offset='0%25' style='stop-color:${encodeURIComponent(primaryColor)};stop-opacity:1' /%3E%3Cstop offset='100%25' style='stop-color:${encodeURIComponent(secondaryColor)};stop-opacity:1' /%3E%3C/linearGradient%3E%3C/defs%3E%3Crect fill='url(%23grad)' width='400' height='800'/%3E%3Ccircle cx='350' cy='80' r='60' fill='${encodeURIComponent(hexToRgba(primaryColor, 0.2))}'/%3E%3Ccircle cx='50' cy='200' r='40' fill='${encodeURIComponent(hexToRgba(secondaryColor, 0.15))}'/%3E%3Ccircle cx='100' cy='350' r='70' fill='${encodeURIComponent(hexToRgba(primaryColor, 0.12))}'/%3E%3Ccircle cx='320' cy='300' r='35' fill='${encodeURIComponent(hexToRgba(secondaryColor, 0.18))}'/%3E%3Ccircle cx='380' cy='500' r='50' fill='${encodeURIComponent(hexToRgba(primaryColor, 0.15))}'/%3E%3Ccircle cx='60' cy='550' r='45' fill='${encodeURIComponent(hexToRgba(secondaryColor, 0.1))}'/%3E%3Ccircle cx='200' cy='650' r='55' fill='${encodeURIComponent(hexToRgba(primaryColor, 0.12))}'/%3E%3Ccircle cx='350' cy='720' r='65' fill='${encodeURIComponent(hexToRgba(secondaryColor, 0.2))}'/%3E%3C/svg%3E")`;
};
const PATTERN_BACKGROUNDS = {
  foodpanda: generatePatternBackground('#D70F64', '#FF1493'),
  'uber-eats': generatePatternBackground('#06C167', '#00AA55'),
  doordash: generatePatternBackground('#FF3008', '#FF6B4A'),
  'modern-minimal': generatePatternBackground('#4299E1', '#667EEA'),
  'elegant-luxury': generatePatternBackground('#D4AF37', '#B8860B'),
  'vibrant-colorful': generatePatternBackground('#FF6B6B', '#4ECDC4'),
  'classic-restaurant': generatePatternBackground('#8B0000', '#A52A2A'),
  'dark-mode': generatePatternBackground('#BB86FC', '#7C4DFF'),
  'fresh-organic': generatePatternBackground('#2E7D32', '#66BB6A'),
  'new-year': generatePatternBackground('#FFD700', '#FF6B00'),
  'valentines-day': generatePatternBackground('#FF1744', '#FF4081'),
  ramadan: generatePatternBackground('#006B3F', '#00A651'),
  'eid-fitr': generatePatternBackground('#00A651', '#FFD700'),
  'pakistan-day': generatePatternBackground('#01411C', '#006B3F'),
  'eid-adha': generatePatternBackground('#8B4513', '#D2691E'),
  'fathers-day': generatePatternBackground('#1E3A8A', '#3B82F6'),
  'mothers-day': generatePatternBackground('#EC4899', '#F472B6'),
  'canada-day': generatePatternBackground('#FF0000', '#DC143C'),
  'defence-day': generatePatternBackground('#01411C', '#FFD700'),
  'independence-day': generatePatternBackground('#01411C', '#FFFFFF'),
  halloween: generatePatternBackground('#FF6B00', '#8B008B'),
  christmas: generatePatternBackground('#C41E3A', '#165B33'),
  'eid-milad': generatePatternBackground('#1B5E20', '#FFD700'),
  'muharram-ashura': generatePatternBackground('#1A1A1A', '#8B0000'),
  'shab-e-miraj': generatePatternBackground('#1A237E', '#FFD700'),
  'shab-e-barat': generatePatternBackground('#4A148C', '#E1BEE7'),
  'lailatul-qadr': generatePatternBackground('#004D40', '#FFD700'),
  'ocean-breeze': generatePatternBackground('#006994', '#4FC3F7'),
  'sunset-cafe': generatePatternBackground('#FF6F00', '#FF9E40'),
  'neon-nights': generatePatternBackground('#E91E63', '#9C27B0'),
  'farm-fresh': generatePatternBackground('#827717', '#AFB42B'),
  'ice-cream-parlor': generatePatternBackground('#F06292', '#64B5F6'),
  'steakhouse-elite': generatePatternBackground('#3E2723', '#8D6E63'),
  'bubble-tea': generatePatternBackground('#E91E63', '#BA68C8'),
  'mediterranean': generatePatternBackground('#0277BD', '#00ACC1'),
  'korean-bbq': generatePatternBackground('#C62828', '#000000'),
  'pizza-perfection': generatePatternBackground('#D32F2F', '#4CAF50'),
};

// Which design_config fields belong to which section (for unsaved-change dots).
// Sourced from the single design-settings registry so the studio and the
// template editor can never drift.
const pick = (obj, keys) => keys.reduce((o, k) => { o[k] = obj?.[k]; return o; }, {});
const snapshot = (config, user, banners) => ({
  brand: JSON.stringify({ ...pick(config, SECTION_FIELDS.brand), logo_url: user?.vendor_logo_url, logo_bg: user?.vendor_logo_bg_color }),
  header: JSON.stringify({ ...pick(config, SECTION_FIELDS.header), header_bg_image: user?.vendor_header_bg_image }),
  menu: JSON.stringify({ ...pick(config, SECTION_FIELDS.menu), banners: (banners || []).map(b => ({ id: b.id, type: b.banner_type, active: b.is_active, order: b.order })) }),
  app: JSON.stringify(pick(config, SECTION_FIELDS.app)),
  layout: JSON.stringify(pick(config, SECTION_FIELDS.layout)),
});

export default function DesignStudio() {
  const [user, setUser] = useState(null);
  const [uploading, setUploading] = useState({ logo: false, banner: false, headerBg: false });
  const [banners, setBanners] = useState([]);
  const [activeSection, setActiveSection] = useState('templates');
  const [dirty, setDirty] = useState(new Set());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [occasionOffer, setOccasionOffer] = useState(null);
  const [device, setDevice] = useState('mobile');
  const savedRef = useRef(null);        // per-section snapshot at last save (for dots)
  const savedStateRef = useRef(null);    // full { config, user, banners } at last save (for revert)
  const latestRef = useRef({});

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const {
    config, setConfig, commit, resetTo, clearHistory,
    undo, redo, canUndo, canRedo, undoLabel, redoLabel,
    previewing, startPreview, applyPreview, cancelPreview, applyTemplate,
  } = useUndoableConfig({
    theme: 'light', primary_color: '#3B82F6', secondary_color: '#8B5CF6', accent_color: '#F59E0B',
    background_color: '#FFFFFF', page_padding: 16, font_family: 'Inter',
    font_size: 16, font_weight: 400, icon_style: 'outline', button_style: 'filled', button_shape: 'rounded',
    show_featured: true, featured_title: 'Featured Items', show_logo: true,
    show_store_name: true, logo_shape: 'circle', logo_position: 'center', header_bg: '#FFFFFF',
    header_bg_opacity: 100, header_text_size: 18, header_text_color: '#000000', image_overlay_opacity: 0,
    card_bg_color: '#FFFFFF', card_border_radius: 12, menu_layout: 'grid',
    image_shape: 'rounded', card_shadow: true,
    footer_menu_style: 'curved',
    footer_menu_items: defaultFooterItems(),
    show_banner_carousel: true, carousel_interval: 5, show_categories: true,
    category_style: 'circular', category_card_size: 'medium', search_style: 'rounded',
    show_search_bar: true, show_welcome_message: false, welcome_message: '', welcome_message_size: 20,
    welcome_message_weight: 600, welcome_bg_color: '#3B82F6', welcome_text_color: '#FFFFFF', welcome_message_font: 'Inter',
    splash_enabled: false, splash_bg_color: '#3B82F6', splash_bg_image: '', splash_logo_size: 120,
    splash_show_store_name: true, splash_text_color: '#FFFFFF', splash_tagline: '', splash_tagline_size: 16,
    splash_duration: 2, splash_animation: 'fade',
    custom_background_enabled: false, custom_background_url: '', custom_background_pattern: '',
    hero_enabled: false, hero_headline: '', hero_subheadline: '', hero_text_color: '#FFFFFF',
    hero_text_position: 'center', hero_text_align: 'center', hero_height: 220, hero_overlay_opacity: 20,
    web_columns: 2, web_max_width: 'standard', web_nav_style: 'top-bar',
    web_sticky_header: false, web_hero_height: null, web_hover_effects: true, web_header_bg_image: '',
    web_search_placement: 'above-menu',
    web_seo_title: '', web_seo_description: '', web_seo_og_image: '', web_favicon_url: '',
    layout_hero_style: 'classic', layout_logo_style: 'classic', layout_action_bar_style: 'classic',
    layout_card_style: 'classic', layout_category_style: 'classic', layout_item_card_style: 'classic',
    layout_cart_style: 'classic', layout_mobile_nav_style: 'classic',
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['preview-categories', user?.id],
    queryFn: () => base44.entities.Category.filter({ vendor_id: user?.id, is_active: true }, 'sort_order', 10),
    enabled: !!user?.id,
  });
  const { data: menuItems = [] } = useQuery({
    queryKey: ['preview-menu-items', user?.id],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: user?.id, is_available: true }, 'sort_order', 20),
    enabled: !!user?.id,
  });
  // Recent vendor orders → Popular Items ids for the Drill-In home preview.
  // The vendor's own orders (RLS-scoped); the live menu uses the server-side
  // aggregation from getPublicMenu instead.
  const { data: recentOrders = [] } = useQuery({
    queryKey: ['preview-popular-orders', user?.id],
    queryFn: () => base44.entities.Order.filter({}, '-created_date', 200),
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });
  const popularItemIds = useMemo(() => computePopularItemIds(recentOrders), [recentOrders]);

  // A cloned branch's design is managed by the group's main store: its profile
  // carries design_locked = true, which makes this whole studio read-only. The
  // backend refuses the writes too — this only mirrors that state in the UI.
  const { data: designLocked = false } = useQuery({
    queryKey: ['design-lock', user?.id],
    queryFn: async () => {
      const rows = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
      return rows?.[0]?.design_locked === true;
    },
    enabled: !!user?.id,
    staleTime: 60 * 1000,
  });

  const { effectiveUser } = useEffectiveVendor();

  useEffect(() => {
    if (!effectiveUser) return;
    const currentUser = effectiveUser;
    const updatedUser = { ...currentUser, vendor_logo_bg_color: currentUser.vendor_logo_bg_color || '#FFFFFF', vendor_header_bg_image: currentUser.vendor_header_bg_image || '' };
    setUser(updatedUser);
    // Build the merged config once so the "saved" baseline matches what setConfig produces.
    const dc = currentUser.design_config || {};
    const mergedConfig = {
      ...config, ...dc,
      show_categories: dc.show_categories ?? true,
      category_style: dc.category_style ?? 'circular',
      category_card_size: dc.category_card_size ?? 'medium',
      search_style: dc.search_style ?? 'rounded',
      show_search_bar: dc.show_search_bar ?? true,
      show_welcome_message: dc.show_welcome_message ?? false,
      welcome_message: dc.welcome_message ?? '',
      welcome_message_size: dc.welcome_message_size ?? 20,
      welcome_message_weight: dc.welcome_message_weight ?? 600,
      welcome_bg_color: dc.welcome_bg_color ?? dc.primary_color ?? '#3B82F6',
      welcome_text_color: dc.welcome_text_color ?? '#FFFFFF',
      welcome_message_font: dc.welcome_message_font ?? dc.font_family ?? 'Inter',
      footer_menu_style: dc.footer_menu_style ?? 'curved',
      footer_menu_items: dc.footer_menu_items ?? defaultFooterItems(),
      splash_enabled: dc.splash_enabled ?? false,
      splash_bg_color: dc.splash_bg_color ?? '#3B82F6',
      splash_bg_image: dc.splash_bg_image ?? '',
      splash_logo_size: dc.splash_logo_size ?? 120,
      splash_show_store_name: dc.splash_show_store_name ?? true,
      splash_text_color: dc.splash_text_color ?? '#FFFFFF',
      splash_tagline: dc.splash_tagline ?? '',
      splash_tagline_size: dc.splash_tagline_size ?? 16,
      splash_duration: dc.splash_duration ?? 2,
      splash_animation: dc.splash_animation ?? 'fade',
      custom_background_enabled: dc.custom_background_enabled ?? false,
      custom_background_url: dc.custom_background_url ?? '',
      custom_background_pattern: dc.custom_background_pattern ?? '',
      hero_enabled: dc.hero_enabled ?? false,
      hero_headline: dc.hero_headline ?? '',
      hero_subheadline: dc.hero_subheadline ?? '',
      hero_text_color: dc.hero_text_color ?? '#FFFFFF',
      hero_text_position: dc.hero_text_position ?? 'center',
      hero_text_align: dc.hero_text_align ?? 'center',
      hero_height: dc.hero_height ?? 220,
      hero_overlay_opacity: dc.hero_overlay_opacity ?? 20,
      web_columns: dc.web_columns ?? dc.menu_columns ?? 2,
      web_max_width: dc.web_max_width ?? 'standard',
      web_nav_style: dc.web_nav_style ?? 'top-bar',
      web_sticky_header: dc.web_sticky_header ?? false,
      web_hero_height: dc.web_hero_height ?? null,
      web_hover_effects: dc.web_hover_effects ?? true,
      web_header_bg_image: dc.web_header_bg_image ?? '',
      web_search_placement: dc.web_search_placement ?? 'above-menu',
      web_seo_title: dc.web_seo_title ?? '',
      web_seo_description: dc.web_seo_description ?? '',
      web_seo_og_image: dc.web_seo_og_image ?? '',
      web_favicon_url: dc.web_favicon_url ?? '',
      layout_hero_style: dc.layout_hero_style ?? 'classic',
      layout_logo_style: dc.layout_logo_style ?? 'classic',
      layout_action_bar_style: dc.layout_action_bar_style ?? 'classic',
      layout_card_style: dc.layout_card_style ?? 'classic',
      layout_category_style: dc.layout_category_style ?? 'classic',
      layout_item_card_style: dc.layout_item_card_style ?? 'classic',
      layout_cart_style: dc.layout_cart_style ?? 'classic',
      layout_mobile_nav_style: dc.layout_mobile_nav_style ?? 'classic',
    };
    resetTo(mergedConfig);
    if (currentUser.vendor_banners) setBanners(currentUser.vendor_banners);
    // Capture the "saved" baseline so we can detect unsaved edits per section
    savedRef.current = snapshot(mergedConfig, updatedUser, currentUser.vendor_banners || []);
    savedStateRef.current = { config: mergedConfig, user: updatedUser, banners: currentUser.vendor_banners || [] };
  }, [effectiveUser]);

  // Track latest state for the save onSuccess handler
  latestRef.current = { config, user, banners };

  // Remember the last selected preview device per vendor (localStorage, not a
  // design change — so it never triggers unsaved dots).
  useEffect(() => {
    if (!user?.id) return;
    try { const saved = localStorage.getItem(`ds:device:${user.id}`); if (saved) setDevice(saved); } catch {}
  }, [user?.id]);
  useEffect(() => {
    try { if (user?.id) localStorage.setItem(`ds:device:${user.id}`, device); } catch {}
  }, [device, user?.id]);
  // Editing a web-only control jumps the preview to the desktop device.
  const onWebEdit = () => setDevice('desktop');

  // Recompute per-section unsaved dots whenever the draft changes
  useEffect(() => {
    if (!savedRef.current) return;
    const cur = snapshot(config, user, banners);
    const d = new Set();
    Object.keys(cur).forEach((s) => { if (cur[s] !== savedRef.current[s]) d.add(s); });
    setDirty(d);
  }, [config, user, banners]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      await persistVendorData(user, { design_config: data.design_config, vendor_logo_url: data.vendor_logo_url, vendor_logo_bg_color: data.vendor_logo_bg_color, vendor_header_bg_image: data.vendor_header_bg_image, vendor_banners: data.vendor_banners });
      try {
        const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
        const publicData = {
          vendor_id: user.id, vendor_store_name: user.vendor_store_name, vendor_logo_url: data.vendor_logo_url || user.vendor_logo_url,
          vendor_logo_bg_color: data.vendor_logo_bg_color || user.vendor_logo_bg_color, vendor_header_bg_image: data.vendor_header_bg_image || user.vendor_header_bg_image || '',
          vendor_description: user.vendor_description, vendor_currency: user.vendor_currency, vendor_whatsapp: user.vendor_whatsapp,
          vendor_phone: user.vendor_phone, vendor_email: user.vendor_email, vendor_location: user.vendor_location,
          vendor_delivery_config: user.vendor_delivery_config, vendor_delivery_radius: user.vendor_delivery_radius,
          vendor_delivery_zone_type: user.vendor_delivery_zone_type, vendor_delivery_zone_polygon: user.vendor_delivery_zone_polygon,
          vendor_operating_hours: user.vendor_operating_hours, vendor_tax: user.vendor_tax, vendor_packaging_fee: user.vendor_packaging_fee,
          vendor_other_fees: user.vendor_other_fees, vendor_banners: data.vendor_banners, vendor_payment_methods: user.vendor_payment_methods,
          design_config: data.design_config, pwa_config: user.pwa_config,
        };
        if (profiles.length > 0) await base44.entities.PublicVendorProfile.update(profiles[0].id, publicData);
        else await base44.entities.PublicVendorProfile.create(publicData);
        // If this store is the DESIGN MASTER of a multi-branch group, fan the
        // just-published look (plus logo + header image) out to every branch
        // right away. The server keeps each branch's own name & linked-branches,
        // refuses a design-locked caller, and this only runs for a store that has
        // branches (a group_id). Fan-out must never fail the master's own publish,
        // so its errors are swallowed.
        const me = profiles[0];
        if (me?.design_role === 'master' && String(me?.group_id || '').trim()) {
          try {
            const res = await base44.functions.invoke('manageVendorTemplate', {
              action: 'apply_group_design',
              design_config: data.design_config,
              vendor_logo_url: publicData.vendor_logo_url,
              vendor_logo_bg_color: publicData.vendor_logo_bg_color,
              vendor_header_bg_image: publicData.vendor_header_bg_image,
            });
            const n = (res?.data?.applied_to || 0) - 1; // exclude the master itself
            if (n > 0) toast.success(`Also updated ${n} branch${n === 1 ? '' : 'es'}`);
          } catch (e) { console.error('Branch design fan-out failed:', e); }
        }
      } catch (error) { console.error('❌ Failed to sync PublicVendorProfile:', error); throw error; }
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries();
      const saved = snapshot(latestRef.current.config, latestRef.current.user, latestRef.current.banners);
      savedRef.current = saved;
      savedStateRef.current = { config: latestRef.current.config, user: latestRef.current.user, banners: latestRef.current.banners };
      // Record this published version (keep last 5) and clear undo history.
      try { pushDesignHistory(latestRef.current.user?.id, buildHistoryEntry(latestRef.current)); } catch { /* ignore */ }
      clearHistory();
      setDirty(new Set());
      toast.success(variables?.scope === 'web' ? 'Published — your live web menu is updating now' : variables?.scope === 'mobile' ? 'Published — your live mobile menu is updating now' : 'Published — your live menu is updating now');
    },
    onError: () => toast.error('Failed to save design settings. Please try again.'),
  });

  // Publish is gated through the server-side sanitizer first: it rejects
  // unknown/invalid keys (blocking) and clamps radius 0–28 / base_size 14–18
  // and nudges the card background off the page when they sit within 3%
  // luminance (non-blocking warnings). The sanitized config is applied to the
  // draft so the controls reflect what was actually saved. Reuses the existing
  // preview / undo / revert / publish flow — no second draft state.
  const handleSave = async (scope = 'both') => {
    if (designLocked) {
      toast.error("This branch's design is managed by the main store.");
      return;
    }
    try {
      const res = await base44.functions.invoke('sanitizeDesignConfig', { config });
      const result = res?.data || {};
      if (!result.ok) {
        const errs = Array.isArray(result.errors) ? result.errors : [];
        toast.error(errs.length ? errs.map((e) => e.message).join(' • ') : 'Your design has invalid settings. Please fix them before publishing.');
        return;
      }
      const sanitized = result.config && typeof result.config === 'object' ? result.config : config;
      if (JSON.stringify(sanitized) !== JSON.stringify(config)) {
        commit(() => sanitized, 'Server design guardrails');
      }
      if (Array.isArray(result.warnings) && result.warnings.length) {
        toast.info(result.warnings.map((w) => w.message).join(' • '));
      }
      saveMutation.mutate({ design_config: sanitized, vendor_logo_url: user.vendor_logo_url, vendor_logo_bg_color: user.vendor_logo_bg_color || '#FFFFFF', vendor_header_bg_image: user.vendor_header_bg_image || '', vendor_banners: banners, scope });
    } catch (e) {
      toast.error('Could not validate your design. Please try again.');
    }
  };

  // Revert draft to the last saved/published design.
  const handleRevert = async () => {
    const ok = await confirmDialog({
      title: 'Discard unsaved changes?',
      body: 'Your design will go back to how it was when you last published. This cannot be undone.',
      tone: 'danger', confirmLabel: 'Discard changes', cancelLabel: 'Keep editing',
    });
    if (!ok) return;
    const s = savedStateRef.current;
    resetTo(s.config);
    if (s.user) setUser(s.user);
    if (s.banners) setBanners(s.banners);
    toast.success('Reverted to your last published design');
  };

  // Restore a historical published version into draft (not published).
  const handleRestoreHistory = (entry) => {
    commit(() => entry.config, `Restore ${new Date(entry.ts).toLocaleString()}`);
    if (entry.vendor_logo_url || entry.vendor_logo_bg_color || entry.vendor_header_bg_image) {
      setUser((u) => ({ ...u, vendor_logo_url: entry.vendor_logo_url || u.vendor_logo_url, vendor_logo_bg_color: entry.vendor_logo_bg_color || u.vendor_logo_bg_color, vendor_header_bg_image: entry.vendor_header_bg_image || u.vendor_header_bg_image }));
    }
    if (entry.vendor_banners) setBanners(entry.vendor_banners);
    setHistoryOpen(false);
    toast.success('Restored version to draft — review and publish to make it live');
  };

  // Template preview (non-destructive) + apply.
  // A template styles colours/typography/shape — but the vendor's chosen menu
  // STRUCTURE (layout_variant, e.g. Drill-In) is a template-independent choice.
  // Templates that don't ship their own layout_variant keep the vendor's current
  // one, so Drill-In (and Foodgo) stay available with every template and colors
  // can be swapped freely without losing the layout.
  const withVendorLayout = (templateConfig) => {
    const normalized = normalizeTemplateConfig(templateConfig);
    const merged = {
      ...normalized,
      layout_variant: normalized.layout_variant || config.layout_variant || 'classic',
    };
    // Per-surface layout overrides are a template-independent vendor choice
    // exactly like the shared layout — templates never ship them, so the
    // vendor's current overrides survive a template apply.
    for (const key of ['web_layout_variant', 'mobile_layout_variant']) {
      if (normalized[key] || config[key]) merged[key] = normalized[key] || config[key];
    }
    return merged;
  };
  const handlePreviewTemplate = (t) => startPreview(withVendorLayout(t.config), t.name);
  const handleApplyTemplate = (t) => {
    const applied = withVendorLayout(t.config);
    applyTemplate({ ...applied, logo_position: config.logo_position || 'center', show_welcome_message: false }, t.name);
    // Seasonal / occasion templates (Islamic occasions, national days, holidays):
    // offer an optional AI-generated Drill-In header. Only on the Drill-In
    // layout — that's the surface these headers were built for. Applying the
    // template itself is complete and never blocked by the offer.
    const occ = matchOccasionFromTemplateName(t.name);
    if (!occ) return;
    if (usesLayoutVariant(applied, 'drillin')) {
      setOccasionOffer({ templateName: t.name, occasion: occ });
    } else {
      toast.info('Seasonal AI header imagery is available in the Drill-In layout — switch your layout in Layout settings to use it.');
    }
  };

  const hasUnsaved = dirty.size > 0;

  // Undo/redo keyboard shortcuts.
  useEffect(() => {
    const onKey = (e) => {
      const meta = e.metaKey || e.ctrlKey;
      if (!meta) return;
      const z = e.key.toLowerCase() === 'z';
      const y = e.key.toLowerCase() === 'y';
      if (z && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((z && e.shiftKey) || y) { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  // Warn when closing the tab with unsaved changes.
  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (dirty.size > 0) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const goBack = async () => {
    if (hasUnsaved) {
      const ok = await confirmDialog({ title: 'Leave Design Studio?', body: 'You have unsaved changes that will be lost.', tone: 'warning', confirmLabel: 'Leave without saving', cancelLabel: 'Stay' });
      if (!ok) return;
    }
    navigate(createPageUrl('VendorDashboard'));
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if ((user?.subscription_package || 'starter') === 'starter') {
    return (
      <div className="p-6">
        <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl('VendorDashboard'))} className="flex items-center gap-2 mb-4"><ArrowLeft className="w-4 h-4" />Back to Dashboard</Button>
        <div className="max-w-2xl mx-auto mt-20 border rounded-lg p-6">
          <h2 className="text-2xl font-bold">Design Studio — Standard Feature</h2>
          <p className="text-gray-600 mt-2">Upgrade to the Standard or All-in-One package to access the design studio and customize your menu appearance.</p>
          <Button className="bg-gradient-to-r from-blue-600 to-purple-600 mt-4" onClick={() => navigate(createPageUrl('VendorPayment'))}><Crown className="w-4 h-4 mr-2" />Upgrade to Standard</Button>
        </div>
      </div>
    );
  }

  const activeBanners = banners.filter(b => b.is_active);
  const currency = user.vendor_currency || 'PKR';

  const todayName = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][new Date().getDay()];
  const todayHours = user?.vendor_operating_hours?.[todayName];

  // Brand colour / palette controls (Layout → Classic design) write the app's
  // ONE primary brand colour. A candidate palette colour is previewed on the
  // live phone first (same draft-preview machinery as templates), so tapping a
  // swatch is non-destructive until Apply.
  const previewBrandColour = (hex, name) => {
    setDevice('mobile');
    startPreview({ ...config, primary_color: hex }, name || 'brand colour');
  };
  const applyBrandColour = (hex, name) => {
    if (previewing) { applyPreview(); return; }
    commit({ ...config, primary_color: hex }, `Apply ${name || 'brand'} colour`);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={goBack} className="flex items-center gap-2"><ArrowLeft className="w-4 h-4" />Back to Dashboard</Button>
          <div>
            <h1 className="text-3xl font-bold">Design Studio</h1>
            <p className="text-gray-600">Customize your menu's appearance</p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {!designLocked && (
            <>
              <div className="flex items-center gap-1 border rounded-lg p-1 bg-background">
                <Button variant="ghost" size="icon" onClick={undo} disabled={!canUndo} title={canUndo ? `Undo: ${undoLabel}` : 'Nothing to undo'}><Undo2 className="w-4 h-4" /></Button>
                <Button variant="ghost" size="icon" onClick={redo} disabled={!canRedo} title={canRedo ? `Redo: ${redoLabel}` : 'Nothing to redo'}><Redo2 className="w-4 h-4" /></Button>
              </div>
              <Button variant="outline" size="sm" onClick={handleRevert} disabled={!hasUnsaved} className="flex items-center gap-2" title={hasUnsaved ? 'Revert to last saved design' : 'No unsaved changes'}><RotateCcw className="w-4 h-4" />Revert</Button>
            </>
          )}
          <Button variant="ghost" size="sm" onClick={() => setHistoryOpen(true)} className="flex items-center gap-2 text-muted-foreground"><History className="w-4 h-4" />History</Button>
          <div className="flex items-center gap-2 text-sm bg-muted/50 border rounded-lg px-3 py-2">
            <span>🕐</span>
            <span className="font-medium">{todayName.charAt(0).toUpperCase() + todayName.slice(1)} Hours:</span>
            <span className="text-muted-foreground">{!todayHours ? 'Not set' : todayHours.is_closed ? 'Closed today' : `${todayHours.open || '—'} – ${todayHours.close || '—'}`}</span>
          </div>
          {designLocked ? (
            <div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
              <Lock className="w-4 h-4" />Read-only
            </div>
          ) : (
            <div className="flex flex-col items-end gap-1">
              <Button onClick={() => handleSave('both')} disabled={saveMutation.isPending} className="bg-gradient-to-r from-emerald-600 to-green-600 text-white hover:from-emerald-700 hover:to-green-700">{saveMutation.isPending ? 'Publishing...' : 'Publish'}</Button>
              {hasUnsaved && <span className="text-xs text-amber-600 font-medium">You have unsaved changes</span>}
              <span className="text-xs text-muted-foreground">Changes are only visible to customers after you publish.</span>
            </div>
          )}
        </div>
      </div>

      {designLocked && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3">
          <Lock className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
          <div className="text-sm">
            <p className="font-semibold text-amber-900">Design is managed by your main branch.</p>
            <p className="text-amber-800">Any changes made there apply to all branches automatically.</p>
          </div>
        </div>
      )}

      <DesignHistoryDialog open={historyOpen} vendorId={user?.id} onClose={() => setHistoryOpen(false)} onRestore={handleRestoreHistory} />


      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 flex flex-col lg:flex-row gap-4">
          <DesignStudioNav
            active={activeSection}
            onSelect={setActiveSection}
            dirty={dirty}
            showHomePage={resolveLayoutVariant(config, device === 'mobile' ? 'mobile' : 'web') === 'drillin'}
          />
          <div className="flex-1 min-w-0 space-y-6">
            {occasionOffer && !designLocked && (
              <OccasionHeaderOffer
                offer={occasionOffer}
                config={config}
                commit={commit}
                vendor={user}
                onGoToUpload={() => {
                  setOccasionOffer(null);
                  setActiveSection('header');
                  toast.info('The Drill-In home card upload is in Header → Advanced options.');
                }}
                onClose={() => setOccasionOffer(null)}
              />
            )}
            {activeSection === 'templates' && (
              <TemplatesSection
                config={config}
                setConfig={setConfig}
                commit={commit}
                onPreviewTemplate={handlePreviewTemplate}
                onApplyTemplate={handleApplyTemplate}
                vendorTimezone={user?.vendor_timezone}
                vendorMarket={user?.vendor_market || 'both'}
                vendorId={user?.id}
                readOnly={designLocked}
                onApplied={(applied) => {
                  // A group template went live on the storefronts — the studio
                  // draft follows it, so the next publish can't undo it by accident.
                  if (!applied) return;
                  resetTo(applied);
                  savedRef.current = snapshot(applied, user, banners);
                  savedStateRef.current = { config: applied, user, banners };
                  setDirty(new Set());
                }}
              />
            )}
            {/* Editing sections. A design-locked branch sees them dimmed and inert:
                it can look at everything, but cannot change anything. */}
            <div className={designLocked ? 'pointer-events-none select-none opacity-60 space-y-6' : 'space-y-6'}>
              {activeSection === 'brand' && <BrandSection config={config} setConfig={setConfig} user={user} setUser={setUser} uploading={uploading} setUploading={setUploading} PATTERN_BACKGROUNDS={PATTERN_BACKGROUNDS} onWebEdit={onWebEdit} />}
              {activeSection === 'header' && <HeaderSection config={config} setConfig={setConfig} user={user} setUser={setUser} uploading={uploading} setUploading={setUploading} menuItems={menuItems} onWebEdit={onWebEdit} />}
              {activeSection === 'menu' && <MenuSection config={config} setConfig={setConfig} categories={categories} menuItems={menuItems} banners={banners} setBanners={setBanners} uploading={uploading} setUploading={setUploading} navigate={(p) => navigate(createPageUrl(p))} onWebEdit={onWebEdit} />}
              {activeSection === 'app' && <AppSection config={config} setConfig={setConfig} user={user} onWebEdit={onWebEdit} />}
              {activeSection === 'layout' && (
                <LayoutSection
                  config={config}
                  setConfig={setConfig}
                  vendor={user}
                  menuItems={menuItems}
                  onPreviewBrand={previewBrandColour}
                  onApplyBrand={applyBrandColour}
                />
              )}
              {activeSection === 'deals' && <DealsSection vendorId={user?.id} menuItems={menuItems} />}
              {activeSection === 'banners' && (
                <BannersSection
                  vendorId={user?.id}
                  menuItems={menuItems}
                  orientation={config?.banner_orientation === 'vertical' ? 'vertical' : 'horizontal'}
                />
              )}
              {activeSection === 'homepage' && <HomePageSection config={config} setConfig={setConfig} surface={device === 'mobile' ? 'mobile' : 'web'} />}
            </div>
          </div>
        </div>
        <div className="lg:col-span-2 space-y-3 lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-6.5rem)] lg:overflow-auto pb-2">
          <div className="flex items-center justify-between gap-2">
            <DeviceToggle device={device} onChange={setDevice} />
            <span className="text-xs text-muted-foreground">{device === 'mobile' ? 'Phone frame' : device === 'tablet' ? 'Tablet frame' : 'Desktop browser frame'}</span>
          </div>
          <PreviewBar previewing={previewing} onApply={applyPreview} onCancel={cancelPreview} />
          <LiveMenuPreview device={device} config={config} user={user} categories={categories} menuItems={menuItems} banners={activeBanners} popularItemIds={popularItemIds} currency={currency} />
        </div>
      </div>
    </div>
  );
}