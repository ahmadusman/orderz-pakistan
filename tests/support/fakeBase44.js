// In-memory Base44 client for running real function handlers in vitest.
// Shape mirrors the real SDK: `asServiceRole` exposes `entities` only — it has
// NO nested `asServiceRole`, so code that wrongly passes the service client
// where a full client is expected fails here exactly as it does in production.
import { vi } from 'vitest';

export function makeDb(seed = {}) {
  const tables = {};
  let n = 0;
  for (const [name, rows] of Object.entries(seed)) {
    tables[name] = rows.map((r) => ({ created_date: new Date().toISOString(), ...r }));
  }
  const rowsOf = (name) => (tables[name] ||= []);
  // Match supports the operators real entity filters use ($ne/$in/$nin/$lt/
  // $lte/$gt/$gte/$exists/$regex and top-level $or) on top of plain equality,
  // so functions that query with operator clauses run against the fake exactly
  // as they query the real database.
  const matchVal = (r, k, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.entries(v).every(([op, ov]) => {
        const val = r[k];
        // Mongo semantics: a comparison operator matches any ARRAY ELEMENT, so
        // `{field: {$ne: 'x'}}` excludes a field whose array contains 'x' —
        // this is what makes an array-backed atomic claim ($ne → $push) work.
        if (op === '$ne') return Array.isArray(val) ? !val.includes(ov) : val !== ov;
        if (op === '$in') return Array.isArray(ov) && ov.includes(val);
        if (op === '$nin') return Array.isArray(ov) && !ov.includes(val);
        if (op === '$lt') return val != null && val < ov;
        if (op === '$lte') return val != null && val <= ov;
        if (op === '$gt') return val != null && val > ov;
        if (op === '$gte') return val != null && val >= ov;
        if (op === '$exists') return ov ? val != null : val == null;
        if (op === '$regex') return new RegExp(ov).test(String(val ?? ''));
        return val === ov;
      });
    }
    return r[k] === v;
  };
  const match = (r, q) => Object.entries(q || {}).every(([k, v]) =>
    k === '$or' ? v.some((sub) => match(r, sub)) : matchVal(r, k, v)
  );
  const entity = (name) => ({
    filter: async (q) => rowsOf(name).filter((r) => match(r, q)).map((r) => ({ ...r })),
    list: async () => rowsOf(name).map((r) => ({ ...r })),
    get: async (id) => {
      const r = rowsOf(name).find((x) => x.id === id);
      if (!r) throw new Error(`${name} ${id} not found`);
      return { ...r };
    },
    create: async (d) => {
      const r = { id: `${name}-${++n}`, created_date: new Date().toISOString(), ...d };
      rowsOf(name).push(r);
      return { ...r };
    },
    update: async (id, d) => {
      const r = rowsOf(name).find((x) => x.id === id);
      if (!r) throw new Error(`${name} ${id} not found`);
      Object.assign(r, d);
      return { ...r };
    },
    bulkCreate: async (rows) => {
      const created = [];
      for (const d of rows || []) {
        const r = { id: `${name}-${++n}`, created_date: new Date().toISOString(), ...d };
        rowsOf(name).push(r);
        created.push({ ...r });
      }
      return created;
    },
    bulkUpdate: async (updates) => {
      let updated = 0;
      for (const u of updates || []) {
        const r = rowsOf(name).find((x) => x.id === u.id);
        if (!r) continue;
        const { id, ...rest } = u;
        Object.assign(r, rest);
        updated += 1;
      }
      return { success: true, updated };
    },
    delete: async (id) => {
      const list = rowsOf(name);
      const i = list.findIndex((x) => x.id === id);
      if (i === -1) throw new Error(`${name} ${id} not found`);
      list.splice(i, 1);
      return { success: true };
    },
    deleteMany: async (q) => {
      const list = rowsOf(name);
      const doomed = list.filter((r) => match(r, q));
      tables[name] = list.filter((r) => !match(r, q));
      return { success: true, deleted: doomed.length };
    },
    // Mirrors the real updateMany contract: the query is matched once, then
    // $set and $inc are applied, and the result reports how many rows it
    // actually changed (`updated`). Functions that use a guarded atomic
    // decrement (e.g. `{ $inc: ... }` behind a `$gte` guard) therefore see the
    // same "0 rows matched" signal here as they do in production.
    updateMany: async (q, u) => {
      const hits = rowsOf(name).filter((r) => match(r, q));
      hits.forEach((r) => {
        Object.assign(r, u?.$set || {});
        for (const [k, by] of Object.entries(u?.$inc || {})) {
          r[k] = (Number(r[k]) || 0) + Number(by);
        }
        for (const [k, v] of Object.entries(u?.$push || {})) {
          r[k] = [...(Array.isArray(r[k]) ? r[k] : []), v];
        }
        for (const [k, v] of Object.entries(u?.$addToSet || {})) {
          const arr = Array.isArray(r[k]) ? r[k] : [];
          r[k] = arr.includes(v) ? arr : [...arr, v];
        }
        for (const [k, v] of Object.entries(u?.$pull || {})) {
          if (Array.isArray(r[k])) r[k] = r[k].filter((x) => x !== v);
        }
      });
      return { success: true, updated: hits.length, has_more: false };
    },
  });
  const entities = new Proxy({}, { get: (_, name) => entity(String(name)) });
  return { tables, entities };
}

export function makeClient(db, user = null) {
  return {
    auth: {
      me: async () => {
        if (!user) throw new Error('Not authenticated');
        return user;
      },
    },
    entities: db.entities,
    asServiceRole: { entities: db.entities },
  };
}

let ipCounter = 0;
export function post(body) {
  return new Request('https://fn.test/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++ipCounter % 250}` },
    body: JSON.stringify(body),
  });
}

// fetch double: `routes` maps a URL substring to a handler returning
// [status, json]. Every call is recorded for assertions.
export function stubFetch(routes) {
  const calls = [];
  const fn = vi.fn(async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), body });
    const key = Object.keys(routes).find((k) => String(url).includes(k));
    if (!key) throw new Error(`unexpected fetch ${url}`);
    const [status, json] = routes[key](body);
    return new Response(JSON.stringify(json), { status });
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}