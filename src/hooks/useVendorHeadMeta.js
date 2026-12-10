import { useEffect } from 'react';

// Sets vendor-specific head metadata on customer-facing menu routes so each
// restaurant's menu carries its own name, description and social image instead
// of the platform's generic "<RouteName> | ORDERFLOW ONLINE" defaults.
//
// Base44's crawler prerendering captures these client-set tags, so they reach
// search engines — UNLESS a saved per-page override in Marketing → SEO & GEO →
// Meta tags supersedes them. Clear any such override for /WebMenu, /CustomerMenu,
// /AppMenu and vendor custom-domain URLs so the vendor's own tags win.
//
// Applied on /WebMenu, /CustomerMenu and /AppMenu (AppMenu renders CustomerMenu).
// Vendor subdomains and custom domains redirect "/" to /WebMenu, so this covers
// every menu surface.

function upsertMeta(selector, attr, key, content) {
  if (content == null || content === '') return;
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel, href) {
  if (!href) return;
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
}

export function useVendorHeadMeta({ profile, vendorId, enabled = true }) {
  useEffect(() => {
    if (!enabled || !profile) return;
    const name = profile.vendor_store_name || 'Restaurant';
    const address = profile.vendor_location?.address || '';
    const city = address.split(',').map((s) => s.trim()).filter(Boolean).pop() || '';
    const dc = profile.design_config || {};
    const description =
      (dc.web_seo_description && dc.web_seo_description.trim()) ||
      (profile.vendor_description && profile.vendor_description.trim()) ||
      `Order online from ${name}${city ? ` in ${city}` : ''}. Pickup & delivery available.`;
    const title = (dc.web_seo_title && dc.web_seo_title.trim()) || `${name} — Order Online`;
    const image = dc.web_seo_og_image || profile.vendor_header_bg_image || profile.vendor_logo_url || '';
    // The vendor's own menu URL = the URL the customer/crawler is on. On a
    // custom domain this is the restaurant's domain; on /WebMenu?vendor=… it is
    // that menu link.
    const canonical = window.location.href.split('#')[0];

    document.title = title;
    upsertMeta('meta[name="description"]', 'name', 'description', description);
    upsertMeta('meta[property="og:title"]', 'property', 'og:title', title);
    upsertMeta('meta[property="og:description"]', 'property', 'og:description', description);
    upsertMeta('meta[property="og:type"]', 'property', 'og:type', 'website');
    upsertMeta('meta[property="og:url"]', 'property', 'og:url', canonical);
    upsertMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
    upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);
    upsertMeta('meta[name="apple-mobile-web-app-title"]', 'name', 'apple-mobile-web-app-title', name);
    if (image) {
      upsertMeta('meta[property="og:image"]', 'property', 'og:image', image);
      upsertMeta('meta[name="twitter:image"]', 'name', 'twitter:image', image);
    }
    upsertLink('canonical', canonical);
    if (dc.web_favicon_url) {
      // Replace the platform's hardcoded <link rel="icon" type="image/png">
      // rather than reusing it: leaving the stale type attribute makes the
      // browser reject a non-PNG favicon (.svg/.avif/.ico) on type mismatch.
      // Remove every existing icon variant, then append clean vendor links.
      ['icon', 'shortcut icon', 'apple-touch-icon'].forEach((rel) => {
        document.head.querySelectorAll(`link[rel="${rel}"]`).forEach((el) => el.remove());
      });
      const icon = document.createElement('link');
      icon.rel = 'icon';
      icon.href = dc.web_favicon_url;
      document.head.appendChild(icon);
      const apple = document.createElement('link');
      apple.rel = 'apple-touch-icon';
      apple.href = dc.web_favicon_url;
      document.head.appendChild(apple);
    }
  }, [profile, vendorId]);
}