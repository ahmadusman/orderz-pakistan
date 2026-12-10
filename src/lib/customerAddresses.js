import { base44 } from '@/api/base44Client';

// The ONE rule for the customer's saved delivery addresses
// (User.customer_delivery_addresses): newest first, at most five, de-duplicated
// by address text, with exactly one entry flagged as default.
//
// Both writers go through here — the profile page and the checkout's save path —
// so the cap can never be enforced in one place and forgotten in the other.

export const MAX_SAVED_ADDRESSES = 5;

const newAddressId = () => `addr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The de-dupe key: same street typed twice is one address. */
export function addressKey(address) {
  return String(address?.address || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function withSingleDefault(list) {
  const defaultId = list.find((a) => a.is_default)?.id || null;
  return list.map((a) => ({ ...a, is_default: a.id === defaultId }));
}

/**
 * mergeAddressList — prepend `entry`, replacing any earlier entry with the same
 * address text, preserving the previous is_default flag (a new address only
 * starts out as default when it is the customer's first), then trim to five.
 */
export function mergeAddressList(existing, entry) {
  const list = (Array.isArray(existing) ? existing : []).filter((a) => addressKey(a));
  const key = addressKey(entry);
  if (!key) return withSingleDefault(list);

  const previous = list.find((a) => addressKey(a) === key);
  const merged = {
    ...(previous || {}),
    id: previous?.id || newAddressId(),
    label: String(entry.label ?? previous?.label ?? 'Home').trim() || 'Home',
    address: String(entry.address || '').trim(),
    lat: Number.isFinite(entry.lat) ? entry.lat : (previous?.lat ?? null),
    lng: Number.isFinite(entry.lng) ? entry.lng : (previous?.lng ?? null),
    is_default: entry.is_default ?? previous?.is_default ?? list.length === 0,
  };

  const next = [merged, ...list.filter((a) => addressKey(a) !== key)].slice(0, MAX_SAVED_ADDRESSES);
  return withSingleDefault(next);
}

export function removeAddressFromList(existing, id) {
  return withSingleDefault((Array.isArray(existing) ? existing : []).filter((a) => a.id !== id));
}

export function setDefaultInList(existing, id) {
  return withSingleDefault((Array.isArray(existing) ? existing : []).map((a) => ({ ...a, is_default: a.id === id })));
}

/** Persist the list on the signed-in customer's OWN record. */
export async function saveSavedAddresses(addresses) {
  const clean = (Array.isArray(addresses) ? addresses : []).slice(0, MAX_SAVED_ADDRESSES);
  await base44.auth.updateMe({ customer_delivery_addresses: clean });
  return clean;
}

/** The customer's saved addresses, at most five, in their stored order. */
export function savedAddressList(user) {
  return (Array.isArray(user?.customer_delivery_addresses) ? user.customer_delivery_addresses : [])
    .filter((a) => addressKey(a))
    .slice(0, MAX_SAVED_ADDRESSES);
}

/** The address checkout should start from: the default, else the newest one. */
export function defaultSavedAddress(user) {
  const list = savedAddressList(user);
  return list.find((a) => a.is_default) || list[0] || null;
}

/**
 * rememberAddress — the checkout's save path: a confirmed delivery address is
 * prepended to the customer's own list. Returns the new list, or null when the
 * customer has no address to remember.
 */
export async function rememberAddress({ address, lat, lng, label } = {}) {
  if (!addressKey({ address })) return null;
  const me = await base44.auth.me().catch(() => null);
  if (!me) return null;
  const next = mergeAddressList(me.customer_delivery_addresses, { address, lat, lng, label });
  await saveSavedAddresses(next);
  return next;
}

/**
 * rememberCheckoutCustomer — after a placed order, keep the signed-in
 * customer's own record current: name and phone when they changed, plus the
 * delivery address they actually used (prepended, de-duped, max five).
 * Best-effort: a failure here must never surface as a failed order.
 */
export async function rememberCheckoutCustomer({ name, phone, address, lat, lng } = {}) {
  const me = await base44.auth.me().catch(() => null);
  if (!me) return null;

  const patch = {};
  const cleanName = String(name || '').trim();
  if (cleanName && cleanName !== (me.full_name || '')) patch.full_name = cleanName;

  const cleanPhone = String(phone || '').trim();
  if (cleanPhone && cleanPhone !== (me.customer_phone || '') && cleanPhone !== (me.customer_whatsapp || '')) {
    patch.customer_phone = cleanPhone;
  }

  if (addressKey({ address })) {
    patch.customer_delivery_addresses = mergeAddressList(me.customer_delivery_addresses, { address, lat, lng });
  }

  if (!Object.keys(patch).length) return me;
  await base44.auth.updateMe(patch);
  return { ...me, ...patch };
}