// THE POS ENTITLEMENT GATE — cached.
//
// A client route guard is bypassable by calling the function directly, so every
// terminal action re-checks the vendor's plan and the admin's POS switch
// server-side. That check costs up to three list() reads (User, then
// PublicVendorProfile, then PlatformSettings) — and the till calls it on every
// action, including the 3s customer-display sync. Alongside the udhaar approval
// wait that is what pushed the app into the platform's entity_list cap
// ("Rate limit exceeded: entity_list 140/60s").
//
// The DECISION is therefore cached per vendor for a short window. Only the
// decision and the vendor snapshot are kept — never a Response, whose body can
// only be read once. A plan change or an admin switching POS off takes effect
// within TTL_MS; a cache miss (a new vendor) is always a real read.

import { getVendor } from './posTerminalAdmin.ts';
import { isEntitled, isAdminDisabled, resolvePlatformSettings } from './planGating.ts';

const TTL_MS = 30_000;
const MAX_ENTRIES = 200;

type Decision = {
  at: number;
  ok: boolean;
  status: number;
  error: string;
  vendor: any;
};

const cache = new Map<string, Decision>();

export async function posEntitlement(
  base44: any,
  vendorId: string
): Promise<{ ok: boolean; status?: number; error?: string; vendor?: any }> {
  const key = String(vendorId || '');
  if (!key) return { ok: false, status: 404, error: 'Vendor not found' };

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return hit.ok
      ? { ok: true, vendor: hit.vendor }
      : { ok: false, status: hit.status, error: hit.error };
  }

  const vendor = await getVendor(base44, key);
  let decision: Decision;

  if (!vendor) {
    decision = { at: Date.now(), ok: false, status: 404, error: 'Vendor not found', vendor: null };
  } else {
    const all = await base44.asServiceRole.entities.PlatformSettings.filter({
      setting_key: 'main',
    });
    const ps = resolvePlatformSettings(all);
    if (!isEntitled(vendor.subscription_package, 'pos', ps)) {
      decision = {
        at: Date.now(),
        ok: false,
        status: 403,
        error:
          'Your plan does not include the POS system. Upgrade to All-in-One to use it.',
        vendor,
      };
    } else if (isAdminDisabled(ps, key, 'pos')) {
      decision = {
        at: Date.now(),
        ok: false,
        status: 403,
        error:
          'The POS system is switched off for this restaurant by your platform administrator. Ask your admin to turn it back on under Admin → Feature Control.',
        vendor,
      };
    } else {
      decision = { at: Date.now(), ok: true, status: 200, error: '', vendor };
    }
  }

  if (cache.size >= MAX_ENTRIES) cache.clear();
  cache.set(key, decision);

  return decision.ok
    ? { ok: true, vendor: decision.vendor }
    : { ok: false, status: decision.status, error: decision.error };
}