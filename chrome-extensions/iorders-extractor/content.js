// content.js — runs on every page. Detects the iOrders.ca platform signature
// and extracts restaurant lead data (name, address, phone, ordering URL).
//
// iOrders-powered restaurant sites (e.g. milu.ca) embed their ordering links
// on the `orders.iorders.online` subdomain, usually inside location cards:
//   <div class="single-card" data-url="https://orders.iorders.online/<slug>/">
//     <h3>Restaurant Name</h3>
//     <p class="address"><a href="https://maps.app.goo.gl/...">123 Main St</a></p>
//     <p class="phone"><a href="tel:+1...">+1 555-555-5555</a></p>
//   </div>
// We also fall back to scanning ALL anchors/scripts for the iOrders footprint
// so sites that don't use the card layout are still detected.

const IORDERS_HOST_RE = /(^|\.)iorders\.(online|ca)$/i;

function isIordersUrl(url) {
  try {
    const u = new URL(url, location.href);
    return IORDORS_HOST_RE.test(u.hostname);
  } catch {
    return false;
  }
}

// Collect every ordering URL on the page (deduped).
function collectOrderingUrls() {
  const urls = new Set();

  // 1. data-url attributes (the canonical iOrders card pattern).
  document.querySelectorAll('[data-url]').forEach((el) => {
    const v = el.getAttribute('data-url');
    if (v && isIordersUrl(v)) urls.add(new URL(v, location.href).href);
  });

  // 2. Anchor hrefs.
  document.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href');
    if (href && isIordersUrl(href)) urls.add(new URL(href, location.href).href);
  });

  // 3. Any attribute on any element referencing orders.iorders.online
  //    (covers <button data-href>, <form action>, iframes, etc.).
  document.querySelectorAll('*').forEach((el) => {
    for (const attr of ['href', 'data-url', 'data-href', 'src', 'action']) {
      const v = el.getAttribute(attr);
      if (v && isIordersUrl(v)) urls.add(new URL(v, location.href).href);
    }
  });

  return [...urls];
}

// Extract a single location card's data. Returns null if no name found.
function extractFromCard(card, orderingUrl) {
  const nameEl = card.querySelector('h3, h2, h4, .name, [class*="title"]');
  const name = nameEl ? nameEl.textContent.trim() : '';
  if (!name) return null;

  const addressEl = card.querySelector('.address, [class*="address"]');
  let address = '';
  if (addressEl) {
    address = addressEl.textContent.trim().replace(/\s+/g, ' ');
  }

  const phoneEl = card.querySelector('a[href^="tel:"], .phone');
  let phone = '';
  if (phoneEl) {
    const href = phoneEl.getAttribute && phoneEl.getAttribute('href');
    phone = href ? href.replace(/^tel:/i, '') : phoneEl.textContent.trim();
  }

  const mapsLink =
    (addressEl && addressEl.querySelector && addressEl.querySelector('a[href*="maps.app.goo.gl"], a[href*="google.com/maps"]')) || null;

  return {
    name,
    address,
    phone,
    ordering_url: orderingUrl,
    maps_url: mapsLink ? mapsLink.href : '',
    source_url: location.href,
    detected_at: new Date().toISOString(),
  };
}

// Page-level fallback when no card structure exists but the iOrders footprint
// is present (e.g. a single-location site with a bare ordering link).
function extractFromPage(orderingUrls) {
  const name =
    (document.querySelector('meta[property="og:site_name"]') &&
      document.querySelector('meta[property="og:site_name"]').content) ||
    document.title ||
    location.hostname;

  const phoneEl = document.querySelector('a[href^="tel:"]');
  const phone = phoneEl ? phoneEl.getAttribute('href').replace(/^tel:/i, '') : '';

  return orderingUrls.map((url) => ({
    name: name.trim(),
    address: '',
    phone,
    ordering_url: url,
    maps_url: '',
    source_url: location.href,
    detected_at: new Date().toISOString(),
  }));
}

function scan() {
  const orderingUrls = collectOrderingUrls();
  if (orderingUrls.length === 0) return null; // not an iOrders site

  // Try the card structure first.
  const cards = document.querySelectorAll('[data-url]');
  const leads = [];
  if (cards.length > 0) {
    cards.forEach((card) => {
      const url = card.getAttribute('data-url');
      if (url && isIordersUrl(url)) {
        const lead = extractFromCard(card, new URL(url, location.href).href);
        if (lead) leads.push(lead);
      }
    });
  }

  // Fallback: one lead per ordering URL using page-level data.
  if (leads.length === 0) {
    leads.push(...extractFromPage(orderingUrls));
  }

  return {
    site: location.hostname,
    source_url: location.href,
    leads,
  };
}

// Run once on idle, and again after a short delay (SPAs / lazy-loaded cards).
function run() {
  const result = scan();
  if (result && result.leads.length > 0) {
    chrome.runtime.sendMessage({ type: 'IORDERS_DETECTED', payload: result }).catch(() => {});
    chrome.runtime.sendMessage({ type: 'IORDERS_BADGE', count: result.leads.length }).catch(() => {});
  } else {
    chrome.runtime.sendMessage({ type: 'IORDERS_BADGE', count: 0 }).catch(() => {});
  }
}

run();
setTimeout(run, 2500);