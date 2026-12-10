// Published-design history (last 5 versions) stored per vendor in localStorage.
// Stored as settings JSON only — file URLs (logo, header bg, banner images) are
// kept as references, never duplicated. No database fields are changed.

const key = (vendorId) => `ds_design_history_${vendorId}`;

export function loadDesignHistory(vendorId) {
  if (!vendorId) return [];
  try { return JSON.parse(localStorage.getItem(key(vendorId)) || '[]'); } catch { return []; }
}

export function pushDesignHistory(vendorId, entry) {
  if (!vendorId) return loadDesignHistory(vendorId);
  const next = [...loadDesignHistory(vendorId), entry].slice(-5);
  try { localStorage.setItem(key(vendorId), JSON.stringify(next)); } catch { /* ignore quota */ }
  return next;
}

export function clearDesignHistory(vendorId) {
  if (!vendorId) return;
  try { localStorage.removeItem(key(vendorId)); } catch { /* ignore */ }
}

// Colour swatches shown for each historical version.
export function swatchesFromConfig(c = {}) {
  return [c.primary_color, c.secondary_color, c.accent_color, c.background_color, c.card_bg_color, c.header_bg].filter(Boolean);
}

// Build a history entry from the current saved state. Config and banners are
// cloned so later in-place edits can't mutate the stored snapshot.
const clone = (v) => { try { return JSON.parse(JSON.stringify(v)); } catch { return v; } };

export function buildHistoryEntry(state) {
  const { config, user, banners } = state;
  return {
    ts: Date.now(),
    config: clone(config),
    vendor_logo_url: user?.vendor_logo_url || '',
    vendor_logo_bg_color: user?.vendor_logo_bg_color || '#FFFFFF',
    vendor_header_bg_image: user?.vendor_header_bg_image || '',
    vendor_banners: clone(banners || []),
    swatches: swatchesFromConfig(config),
  };
}