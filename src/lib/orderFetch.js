// Paginated vendor-order fetch. The Order SDK caps a single filter at 500 rows;
// fetching with a hard 500 silently understates revenue for vendors with more
// orders in the window. This pages through (sort, limit=500, skip) until a batch
// returns fewer than the page size, capping at maxPages to bound cost.
//
// Returns { orders, truncated }. Surfaces surface a visible warning when
// truncated === true rather than showing a wrong figure silently.
//
// All vendor-scoped reads use vendorScope() for the vendor_id filter; this
// helper takes an already-resolved vendorId (from useEffectiveVendor).

import { base44 } from '@/api/base44Client';

const PAGE = 500;

export async function fetchAllVendorOrders(vendorId, maxPages = 10) {
  if (!vendorId) return { orders: [], truncated: false };
  const all = [];
  let truncated = false;
  for (let p = 0; p < maxPages; p++) {
    const batch = await base44.entities.Order.filter(
      { vendor_id: vendorId }, "-created_date", PAGE, p * PAGE
    );
    all.push(...batch);
    if (!batch || batch.length < PAGE) { truncated = false; break; }
    if (p === maxPages - 1 && batch.length === PAGE) truncated = true;
  }
  return { orders: all, truncated };
}