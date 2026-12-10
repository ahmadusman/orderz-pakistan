// Paged entity reads, server-side.
//
// Both the reconciliation audit and the loyalty admin API walk whole
// collections (members, ledger). Doing that in one request, or in a browser,
// does not scale — so every walk goes through these helpers, which follow the
// SDK's cursor contract page by page.
//
// A client that returns a plain array (older SDK, or the in-memory test client)
// is treated as one complete page, so the same code runs under test.

export const DEFAULT_PAGE_SIZE = 200;

function clampLimit(limit: any, fallback: number): number {
  const n = Number(limit);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), 500);
}

export type Page<T = any> = {
  items: T[];
  /** Cursor for the following page, or null when this was the last one. */
  next: string | null;
  has_more: boolean;
};

export async function readPage(
  List: any,
  query: any,
  opts: { cursor?: string | null; limit?: number; sort?: string } = {},
): Promise<Page> {
  const limit = clampLimit(opts.limit, DEFAULT_PAGE_SIZE);
  const options: any = { limit };
  if (opts.sort) options.sort = opts.sort;
  if (opts.cursor) options.cursor = opts.cursor;

  const res: any = await List.filter(query, options);
  if (Array.isArray(res)) return { items: res, next: null, has_more: false };

  const items = res?.items || [];
  const next =
    res?.has_more && res?.next_cursor && res.next_cursor !== opts.cursor
      ? res.next_cursor
      : null;
  return { items, next, has_more: !!next };
}

/**
 * Every row matching `query`, bounded by `max`. Used only by server-side jobs
 * (stats, CSV export) where the caller genuinely needs the whole set.
 */
export async function readAll(
  List: any,
  query: any,
  opts: { limit?: number; max?: number; sort?: string } = {},
): Promise<{ items: any[]; truncated: boolean }> {
  const pageSize = clampLimit(opts.limit, DEFAULT_PAGE_SIZE);
  const max = Number(opts.max) > 0 ? Number(opts.max) : 5000;

  const items: any[] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;

  for (;;) {
    const page = await readPage(List, query, { cursor, limit: pageSize, sort: opts.sort });
    items.push(...page.items);
    if (items.length >= max) return { items: items.slice(0, max), truncated: true };
    if (!page.next || seen.has(page.next)) return { items, truncated: false };
    seen.add(page.next);
    cursor = page.next;
  }
}