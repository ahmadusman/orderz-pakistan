import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

// ─────────────────────────────────────────────────────────────────────────────
// PERMANENT RLS GUARD
// Enumerates EVERY entity file in base44/entities/ and asserts each has an rls
// block whose read rule is not open (anonymous-readable), unless the entity is
// on the explicit documented allowlist below. A new entity added without an rls
// block FAILS this suite — so this sweep never has to be run manually again.
// ─────────────────────────────────────────────────────────────────────────────

// Entities whose read rule is intentionally open (public-read), with the reason.
// Adding a name here requires a documented justification; reviewers should
// challenge any new entry. None of these may hold customer PII or secrets — the
// PublicVendorProfile secret-field test below enforces that for that entity.
const OPEN_READ_ALLOWLIST = {
  PublicVendorProfile:
    'Public customer menu, kiosk, and token gates read this unauthenticated. No gateway secrets (verified separately).',
  PlatformSettings:
    'Public landing pages (FAQ/Features/Home/Pricing) and vendor feature gates read this. Marketing + feature-flag config only; no secrets.',
  IntegrationItem:
    'Public landing-page integration marquee (brand logos only). Pre-existing open read.',
  PrebuiltProduct:
    'Shared product catalog browsed by vendors in the menu-import dialog. No PII; no vendor_id (platform-wide catalog).',
  VendorDeal:
    'The customer menu deals band is read by anonymous diners (web and mobile menus), which is the whole point of a promotion. Holds a product link, marketing copy and an image — no PII or secrets; writes stay vendor-or-admin only.',
  Banner:
    'The Classic Design 1 customer menu banner band is read by anonymous diners. Holds an image URL, an optional linked product id and its order — no PII or secrets; writes stay vendor-or-admin only.',
  LandingContent:
    'The public landing page renders its published blocks for anonymous visitors, which is the whole point of the page. Marketing copy and media URLs only — no PII or secrets; every write (and draft_blocks) stays admin-only.',
};

const ENT_DIR = path.join(process.cwd(), 'base44', 'entities');

function readSchema(name) {
  const raw = fs
    .readFileSync(path.join(ENT_DIR, `${name}.jsonc`), 'utf8')
    .replace(/\/\/.*$/gm, ''); // strip line comments so JSON.parse works on .jsonc
  return JSON.parse(raw);
}

function readRls(name) {
  return readSchema(name).rls;
}

function isOpenRule(rule) {
  if (rule === undefined || rule === true) return true;
  if (typeof rule === 'object' && rule !== null && Object.keys(rule).length === 0) return true;
  return false;
}

function ruleRequiresUser(rule) {
  if (!rule) return false;
  const json = JSON.stringify(rule);
  return json.includes('"role":"admin"') || json.includes('{{user.id}}');
}

describe('Every entity has a restrictive RLS read rule (or is on the documented allowlist)', () => {
  const files = fs.readdirSync(ENT_DIR).filter((f) => f.endsWith('.jsonc'));

  it('the entity directory is non-empty (sanity — path is correct)', () => {
    expect(files.length, 'no entity files found — wrong directory?').toBeGreaterThan(0);
  });

  for (const file of files) {
    const name = file.replace('.jsonc', '');
    const schema = readSchema(name);
    const entityName = schema.name || name;

    it(`${entityName} has an rls block`, () => {
      expect(
        schema.rls,
        `${entityName} has no rls block — a new entity was added without RLS. Add a restrictive rls block (or, only if public-read is truly intended and it holds no PII/secrets, add it to OPEN_READ_ALLOWLIST with a reason).`,
      ).toBeDefined();
    });

    if (OPEN_READ_ALLOWLIST[entityName]) {
      it(`${entityName} is allowlisted for open read — rls still present`, () => {
        // Allowlisted entities still need an rls block documenting the intent;
        // we just do not assert the read rule is closed.
        expect(schema.rls, `${entityName} is allowlisted but has no rls block`).toBeDefined();
      });
      continue;
    }

    it(`${entityName}.rls.read is not open (anonymous cannot read all records)`, () => {
      const rls = schema.rls;
      expect(rls, `${entityName} has no rls block`).toBeDefined();
      const read = rls.read;
      expect(read, `${entityName}.rls.read is missing (absent = open)`).toBeDefined();
      expect(
        isOpenRule(read),
        `${entityName}.rls.read is open — anonymous users can read all records. If public read is truly intended and the entity holds no PII/secrets, add it to OPEN_READ_ALLOWLIST with a reason.`,
      ).toBe(false);
      expect(
        ruleRequiresUser(read),
        `${entityName}.rls.read does not require an authenticated user (admin or ownership)`,
      ).toBe(true);
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// P1 entities — the scanner's original high-value targets. Kept as an explicit
// named suite so a regression on any of these is obvious in CI output.
// ─────────────────────────────────────────────────────────────────────────────
const P1_ENTITIES = [
  'BankAccount',
  'PayrollRecord',
  'RiderCashCollection',
  'Expense',
  'Customer',
  'SalesLead',
];

describe('Priority 1 entities — unauthenticated reads are blocked', () => {
  for (const name of P1_ENTITIES) {
    it(`${name} must not allow public/anonymous read`, () => {
      const rls = readRls(name);
      expect(rls, `${name} has no rls block`).toBeDefined();
      const read = rls.read;
      expect(read, `${name}.rls.read is missing`).toBeDefined();
      expect(isOpenRule(read), `${name}.rls.read is open`).toBe(false);
      expect(ruleRequiresUser(read), `${name}.rls.read does not require a user`).toBe(true);
    });
  }
});

describe('VendorPaymentCredentials — restricted credential entity', () => {
  it('must not allow public/anonymous read (payment secrets live here)', () => {
    const rls = readRls('VendorPaymentCredentials');
    expect(rls, 'VendorPaymentCredentials has no rls block').toBeDefined();
    expect(isOpenRule(rls.read), 'VendorPaymentCredentials.rls.read is open — secrets would leak').toBe(false);
    expect(ruleRequiresUser(rls.read), 'VendorPaymentCredentials.rls.read does not require a user').toBe(true);
  });

  it('must not allow public/anonymous create or update', () => {
    const rls = readRls('VendorPaymentCredentials');
    for (const op of ['create', 'update']) {
      const rule = rls[op];
      expect(rule, `VendorPaymentCredentials.rls.${op} is missing`).toBeDefined();
      expect(isOpenRule(rule), `VendorPaymentCredentials.rls.${op} is open`).toBe(false);
    }
  });
});

describe('PublicVendorProfile — secret fields removed from the public entity', () => {
  const SECRET_PATHS = [
    ['claim_token'],
    ['foodhub_api_key'],
    ['vendor_payment_methods', 'stripe', 'secret_key'],
    ['vendor_payment_methods', 'moneris', 'api_key'],
    ['vendor_payment_methods', 'moneris', 'store_id'],
  ];
  const KEEP_PATHS = [
    ['vendor_payment_methods', 'stripe', 'publishable_key'],
    ['vendor_payment_methods', 'bank_transfer', 'account_number'],
    ['vendor_payment_methods', 'moneris', 'enabled'],
    ['foodhub_auto_sync'],
    ['claim_status'],
  ];
  it('does not declare any gateway secret / claim token (and keeps public-safe fields)', () => {
    const schema = readSchema('PublicVendorProfile');
    const has = (p) => {
      let node = schema.properties;
      for (let i = 0; i < p.length; i++) {
        if (!node || typeof node !== 'object') return false;
        node = node[p[i]];
        if (!node) return false;
        if (i < p.length - 1 && node.properties) node = node.properties;
      }
      return !!node;
    };
    for (const p of SECRET_PATHS) {
      expect(has(p), `PublicVendorProfile still declares secret field ${p.join('.')}`).toBe(false);
    }
    for (const p of KEEP_PATHS) {
      expect(has(p), `PublicVendorProfile lost public-safe field ${p.join('.')}`).toBe(true);
    }
  });
});