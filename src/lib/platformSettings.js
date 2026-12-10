// Frontend twin of resolvePlatformSettings in base44/shared/planGating.ts —
// keep the two in lockstep.
//
// PlatformSettings is a singleton keyed 'main', but four admin surfaces
// (Feature Control, payment gateways, payment methods, content) create it
// lazily, so more than one 'main' record exists. Every reader used to take an
// arbitrary records[0], which made the admin's Feature Control switch and the
// actual enforcement disagree (admin sees POS enabled, the POS gate reads a
// stale copy and blocks the till). Resolve all records into one effective
// object, newest write winning.
export function resolvePlatformSettings(records) {
  const list = (records || []).filter(Boolean);
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];

  // Newest first.
  const sorted = [...list].sort((a, b) =>
    String(b?.updated_date || b?.created_date || '').localeCompare(
      String(a?.updated_date || a?.created_date || '')
    )
  );

  // Plain fields: the newest record that defines a value wins.
  const base = {};
  for (let i = sorted.length - 1; i >= 0; i--) {
    for (const [key, value] of Object.entries(sorted[i] || {})) {
      if (value === undefined || value === null) continue;
      base[key] = value;
    }
  }

  // feature_flags: per flag, the newest record that defines it wins.
  const featureFlags = {};
  for (let i = sorted.length - 1; i >= 0; i--) {
    Object.assign(featureFlags, sorted[i]?.feature_flags || {});
  }
  base.feature_flags = featureFlags;

  // vendor_feature_overrides: taken WHOLE from the newest record that has the
  // key — never merged key-by-key across records. Feature Control always writes
  // the complete override map, so a vendor missing from that map means "no
  // override". Merging older records back in resurrected overrides the admin had
  // cleared, which left a vendor's POS switched off forever while the panel
  // showed it on.
  let overrides;
  for (const rec of sorted) {
    const o = rec?.vendor_feature_overrides;
    if (o && typeof o === 'object') {
      overrides = { ...o };
      break;
    }
  }
  base.vendor_feature_overrides = overrides || {};
  return base;
}