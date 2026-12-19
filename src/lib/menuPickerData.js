// Complete menu data for pickers that must offer EVERY product a vendor has.
//
// The SDK caps a single filter at one page, so a picker built on a plain
// filter({...}, sort, 20) silently shows only the first 20 rows — a vendor with
// 138 dishes could feature 20 of them. These helpers page through with the
// positional (sort, limit, skip) signature used elsewhere in the app until a
// batch comes back short, so the caller receives the whole set.
//
// No filters are applied on purpose: unavailable dishes and inactive categories
// are still real products a vendor may want to feature in a deal.
import { base44 } from '@/api/base44Client';

const PAGE = 500;

async function fetchAllRows(entityApi, query, sort) {
  const all = [];
  for (let page = 0; page < 10; page++) {
    const batch = await entityApi.filter(query, sort, PAGE, page * PAGE);
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < PAGE) break;
  }
  return all;
}

export function fetchVendorMenuItems(vendorId) {
  if (!vendorId) return Promise.resolve([]);
  return fetchAllRows(base44.entities.MenuItem, { vendor_id: vendorId }, 'sort_order');
}

export function fetchVendorCategories(vendorId) {
  if (!vendorId) return Promise.resolve([]);
  return fetchAllRows(base44.entities.Category, { vendor_id: vendorId }, 'sort_order');
}