// ONE source for the "value overridden" figure: the append-only POSPriceOverride
// log. Day End and the POS Overrides report both sum it through here, so the
// two surfaces cannot drift. (Day End previously re-derived the figure from
// order lines — a second store that could disagree with the audit log.)
// Mirrored at src/lib/overrideAudit.js — keep the two in sync.

export function sumOverrideValue(records: any[]): number {
  let sum = 0;
  for (const r of records || []) {
    // override_value is canonical (absolute delta); |delta| is the fallback for
    // legacy records written before override_value existed.
    sum += Math.abs(Number(r?.override_value ?? r?.delta) || 0);
  }
  return sum;
}