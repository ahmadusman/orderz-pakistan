// Validation + sanitisation for LandingContent blocks.
//
// Every write to LandingContent goes through manageLandingContent, which calls
// this before saving: block shapes are normalised, unknown block types are
// dropped, HTML is stripped of scripts/handlers, and every URL is restricted to
// http(s) / mailto / tel / site-relative. The public page then only ever
// renders content that passed through here.

export const BLOCK_TYPES = [
  'hero',
  'logo_marquee',
  'feature_grid',
  'products',
  'stats',
  'richtext',
  'image',
  'video',
  'pricing',
  'testimonials',
  'faq',
  'cta_banner',
  'spacer',
];

const MAX_BLOCKS = 100;
const MAX_STRING = 20000;
const MAX_ITEMS = 200;

function asString(value) {
  if (typeof value === 'string') return value.slice(0, MAX_STRING);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

/** Strip anything executable from admin-authored HTML. */
export function sanitizeHtml(html) {
  let out = asString(html);
  if (!out) return '';
  out = out.replace(/<\s*(script|style|iframe|object|embed|form|input|button|link|meta)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
  out = out.replace(/<\s*(script|style|iframe|object|embed|form|input|button|link|meta)\b[^>]*\/?>/gi, '');
  out = out.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '');
  out = out.replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '');
  out = out.replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '');
  out = out.replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
  return out;
}

/** Only http(s), mailto, tel and site-relative targets survive. */
export function sanitizeUrl(url) {
  const value = asString(url).trim();
  if (!value) return '';
  const lower = value.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) return '';
  if (lower.startsWith('http://') || lower.startsWith('https://')) return value;
  if (lower.startsWith('mailto:') || lower.startsWith('tel:')) return value;
  if (value.startsWith('/') || value.startsWith('#') || value.startsWith('?')) return value;
  return '';
}

function isUrlKey(key) {
  return /(_url|_href|^href|^url|^link)$/i.test(key) || key === 'href' || key === 'src';
}

/** Recursively sanitise a block's `data` payload. */
export function sanitizeData(value, key = '', depth = 0) {
  if (depth > 8) return null;

  if (Array.isArray(value)) {
    return value.slice(0, MAX_ITEMS).map((entry) => sanitizeData(entry, key, depth + 1)).filter((entry) => entry !== null);
  }

  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(value).forEach(([childKey, childValue]) => {
      if (childKey === '__proto__' || childKey === 'constructor') return;
      const cleaned = sanitizeData(childValue, childKey, depth + 1);
      if (cleaned !== null) out[childKey] = cleaned;
    });
    return out;
  }

  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined) return null;

  const text = asString(value);
  if (key === 'html') return sanitizeHtml(text);
  if (isUrlKey(key)) return sanitizeUrl(text);
  return text;
}

/**
 * Normalise a list of blocks: drop unknown/broken ones, guarantee an id, a
 * boolean `visible` and an object `data`.
 */
export function sanitizeBlocks(blocks) {
  if (!Array.isArray(blocks)) return [];
  const seen = new Set();

  return blocks.slice(0, MAX_BLOCKS).reduce((acc, raw, index) => {
    if (!raw || typeof raw !== 'object') return acc;
    const type = asString(raw.type);
    if (!BLOCK_TYPES.includes(type)) return acc;

    let id = asString(raw.id).trim() || `${type}-${index + 1}`;
    id = id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
    while (seen.has(id)) id = `${id}-${acc.length + 1}`;
    seen.add(id);

    const data = sanitizeData(raw.data && typeof raw.data === 'object' ? raw.data : {});

    acc.push({ id, type, visible: raw.visible !== false, data: data || {} });
    return acc;
  }, [] as Array<{ id: string; type: string; visible: boolean; data: Record<string, unknown> }>);
}