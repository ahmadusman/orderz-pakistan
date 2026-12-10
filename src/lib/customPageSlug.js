// URL-safe slug helpers for admin-uploaded Custom Pages.
// The slug is the page's public path (e.g. "promo-eid" → /p/promo-eid).

// Words a custom page may never take, because they belong to the app itself.
export const RESERVED_SLUGS = ['admin', 'api', 'login', 'dashboard', 'p'];

export function isReservedSlug(slug = '') {
  return RESERVED_SLUGS.includes(String(slug).toLowerCase());
}

export function slugify(value = '') {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/['"’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** The public path a custom page renders at. */
export function customPagePath(slug = '') {
  return `/p/${slugify(slug)}`;
}