// Main domain for subdomain routing (e.g., pizzapalace.orderz.online)
export const MAIN_DOMAIN = 'orderz.online';

// Hostnames that should NOT trigger vendor resolution
const SKIP_DOMAINS = ['localhost', '127.0.0.1', 'base44.app'];

/**
 * Extracts the subdomain from the current hostname.
 * ONLY returns a subdomain for *.orderz.online — returns null for everything else
 * (including custom vendor domains like order.pizzapalace.com).
 *
 * Examples:
 *   pizzapalace.orderz.online  → "pizzapalace"
 *   www.orderz.online           → null
 *   orderz.online              → null
 *   order.pizzapalace.com       → null  (use getCustomDomain instead)
 *   localhost                   → null
 */
export function getSubdomainFromHostname(hostname = window.location.hostname) {
  if (SKIP_DOMAINS.some(d => hostname.includes(d))) return null;
  if (!hostname.endsWith(MAIN_DOMAIN)) return null;

  const parts = hostname.split('.');
  // Need at least 3 parts for a subdomain (sub.orderz.online)
  if (parts.length < 3) return null;

  const sub = parts[0];
  if (sub === 'www') return null;

  return sub.toLowerCase();
}

/**
 * Returns the full hostname if it is a custom vendor domain — i.e., NOT a
 * subdomain of MAIN_DOMAIN and NOT a skip domain.
 *
 * Examples:
 *   pizzapalace.orderz.online  → null  (subdomain, handled elsewhere)
 *   order.pizzapalace.com      → "order.pizzapalace.com"
 *   www.pizzapalace.com        → null  (skip www)
 *   localhost                  → null
 */
export function getCustomDomain(hostname = window.location.hostname) {
  if (SKIP_DOMAINS.some(d => hostname.includes(d))) return null;
  if (hostname.endsWith(MAIN_DOMAIN)) return null;

  const parts = hostname.split('.');
  // Need at least 2 parts (domain.tld)
  if (parts.length < 2) return null;

  const sub = parts[0];
  if (sub === 'www') return parts.slice(1).join('.'); // strip www, keep root domain

  return hostname.toLowerCase();
}

/**
 * Builds the full subdomain URL for a given slug.
 * e.g., "pizzapalace" → "https://pizzapalace.orderz.online"
 */
export function buildSubdomainUrl(slug) {
  return `https://${slug.toLowerCase()}.${MAIN_DOMAIN}`;
}