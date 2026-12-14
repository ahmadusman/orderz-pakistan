// GUARD: the UI must never write a field an entity schema does not declare —
// an undeclared key is silently DROPPED on write (twice-bit us: the PayPal
// `mode` selection and the bank_transfer `email_or_phone` were lost this way,
// the first one causing a live payment outage). This test statically scans
// src/ for entity write calls (create / update / updateMany / bulkCreate /
// bulkUpdate) and verifies every statically-visible literal key is declared
// in the entity's schema, recursing one level into declared settings objects.
//
// Known non-issues live in ALLOWLIST with a reason each.

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..');

// ── Entity schemas ────────────────────────────────────────────────────────
function stripJsonComments(text) {
  return text.replace(/^\uFEFF/, '').replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

const SCHEMAS = (() => {
  const dir = path.join(ROOT, 'base44', 'entities');
  const out = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonc'))) {
    try {
      const json = JSON.parse(stripJsonComments(fs.readFileSync(path.join(dir, f), 'utf8')));
      if (json?.name && json?.properties) out[json.name] = json;
    } catch { /* unreadable schema — skipped */ }
  }
  return out;
})();

const BUILT_INS = new Set(['id', 'created_date', 'updated_date', 'created_by_id']);
const SET_OPS = new Set(['$set', '$push', '$pull', '$addToSet', '$inc', '$min', '$max', '$unset', '$rename']);

// ── Literal key extraction (textual brace-matching; no eval) ──────────────
function matchBraces(text, openIdx) {
  let depth = 0, i = openIdx;
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

// Top-level keys of an object literal, with the span of each value.
function literalKeys(literal) {
  const keys = [];
  let depth = 0, i = 0;
  let keyStart = -1;
  for (; i < literal.length; i++) {
    const c = literal[i];
    if (depth === 0 && keyStart === -1 && /[A-Za-z_$'"\d]/.test(c)) keyStart = i;
    if (c === '{' || c === '(' || c === '[') { if (depth > 0 || keyStart !== -1) depth++; }
    else if (c === '}' || c === ')' || c === ']') depth = Math.max(0, depth - 1);
    else if (depth === 0 && c === ':') {
      let key = literal.slice(keyStart, i).trim();
      if ((key.startsWith('"') || key.startsWith("'")) && key.length > 1) key = key.slice(1, -1);
      // `end` must outlive the block below: it is read after it to skip the
      // value. Declaring it inside the `if` made literalKeys throw
      // "end is not defined" on the first key of every literal.
      let end = i;
      if (key && /^[A-Za-z_$][\w$]*$|^\$/.test(key)) {
        // find value start (skip spaces/comma-free), then value span to next top-level comma or end
        let j = i + 1;
        while (j < literal.length && /\s/.test(literal[j])) j++;
        end = findValueEnd(literal, j);
        keys.push({ key, valueStart: j, valueEnd: end });
      }
      keyStart = -1;
      i = end > i ? end : i;
    }
  }
  return keys;
}

function findValueEnd(text, start) {
  let depth = 0, inStr = null;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (c === inStr && text[i - 1] !== '\\') inStr = null; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') { if (depth === 0) return i; depth--; }
    else if (c === ',' && depth === 0) return i;
  }
  return text.length;
}

function isObjectLiteral(text, start, end) {
  const s = text.slice(start, end).trim();
  return s.startsWith('{') && s.endsWith('}');
}

// ── Scan sources ──────────────────────────────────────────────────────────
function walk(dir, files = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, files);
    else if (/\.(js|jsx)$/.test(e.name)) files.push(p);
  }
  return files;
}

const WRITE_CALL = /base44\.entities\.([A-Za-z_$][\w$]*)\.(create|update|updateMany|bulkCreate|bulkUpdate)\s*\(/g;

function auditFile(file, findings) {
  const text = fs.readFileSync(file, 'utf8');
  let m;
  WRITE_CALL.lastIndex = 0;
  while ((m = WRITE_CALL.exec(text))) {
    const entity = m[1], op = m[2];
    const schema = SCHEMAS[entity];
    if (!schema) continue; // not a known entity (dynamic name / non-entity module)
    const openParen = m.index + m[0].length - 1;
    // Walk the argument list; check every object literal argument.
    let args = [], depth = 0, argStart = -1, inStr = null;
    let i = openParen;
    for (; i < text.length; i++) {
      const c = text[i];
      if (inStr) { if (c === inStr && text[i - 1] !== '\\') inStr = null; continue; }
      if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
      if (c === '(' || c === '[' || c === '{') { depth++; if (c === '{' && depth === 1 && argStart === -1) argStart = i; }
      else if (c === ')' || c === ']' || c === '}') { depth--; if (depth === 0 && c === ')' && argStart !== -1) { args.push([argStart, i]); argStart = -1; break; } if (depth === 0 && c === ')' && argStart === -1) break; }
      else if (c === ',' && depth === 1 && argStart !== -1) { args.push([argStart, i]); argStart = -1; }
    }
    for (const [s, e] of args) {
      const lit = text.slice(s, e + 1);
      checkLiteral(entity, op, lit, s, file, text, findings, []);
    }
  }
}

function checkLiteral(entity, op, lit, offset, file, text, findings, trail) {
  const schemaProps = SCHEMAS[entity].properties;
  for (const { key, valueStart, valueEnd } of literalKeys(lit)) {
    const where = [...trail, key].join('.');
    const ctx = `${file.replace(ROOT + '/', '')} → base44.entities.${entity}.${op} → ${where}`;
    if (SET_OPS.has(key)) {
      // updateMany operator object: check the payload inside $set etc.
      const inner = lit.slice(valueStart, valueEnd);
      if (key === '$set' || key === '$push' || key === '$pull' || key === '$addToSet') {
        checkLiteral(entity, op, inner, offset + valueStart, file, text, findings, trail);
      }
      continue;
    }
    if (BUILT_INS.has(key)) continue;
    const declared = schemaProps[key];
    if (!declared) {
      findings.push({ context: ctx, problem: `field not declared in ${entity} schema — silently dropped on write` });
      continue;
    }
    // Recurse ONE level into declared object settings blocks.
    if (isObjectLiteral(lit, valueStart, valueEnd) && declared.type === 'object' && declared.properties) {
      const inner = lit.slice(valueStart, valueEnd);
      checkLiteral(entity, op, inner, offset + valueStart, file, text, findings, [...trail, key]);
    }
  }
}

const ALLOWLIST = [
  // reason: why this (file, path) is a false positive — keep commented entries out
];

describe('settings schema guard — no UI write of undeclared (silently dropped) fields', () => {
  // The scanner must prove it can SEE the code it audits — a silently blind
  // guard is worthless. Hard floor: the scan must register a real number of
  // write calls across a real number of known entities.
  it('sanity: the scanner actually sees entity write calls', () => {
    let calls = 0, entities = new Set();
    for (const file of walk(path.join(ROOT, 'src'))) {
      if (file.includes(`${path.sep}tests${path.sep}`)) continue;
      const text = fs.readFileSync(file, 'utf8');
      let m;
      WRITE_CALL.lastIndex = 0;
      while ((m = WRITE_CALL.exec(text))) {
        if (SCHEMAS[m[1]]) { calls++; entities.add(m[1]); }
      }
    }
    expect(calls).toBeGreaterThanOrEqual(50);
    expect(entities.size).toBeGreaterThanOrEqual(10);
  });

  it('every literal field written to an entity is declared in its schema', () => {
    const findings = [];
    for (const file of walk(path.join(ROOT, 'src'))) {
      if (file.includes(`${path.sep}tests${path.sep}`)) continue;
      auditFile(file, findings);
    }
    const actionable = findings.filter((f) => !ALLOWLIST.some((a) => f.context.startsWith(a)));
    if (actionable.length > 0) {
      console.log('\n=== UNDECLARED ENTITY WRITES (silently dropped by schema) ===');
      for (const f of actionable) console.log(`- ${f.context}\n    ${f.problem}`);
    }
    expect(actionable).toEqual([]);
  });

  // The two feature maps are FREE-FORM by design: one boolean per module, keys
  // come from src/lib/featureRegistry.js. Declaring a property list on them made
  // the DB silently drop every new flag, so this locks in the opposite — both
  // maps exist, declare no fixed key list, and any boolean key is accepted.
  it('feature_flags and vendor_feature_overrides accept arbitrary boolean keys', () => {
    const props = SCHEMAS.PlatformSettings.properties;

    // feature_flags: open map of booleans, no declared key list.
    expect(props.feature_flags?.type).toBe('object');
    expect(props.feature_flags?.properties).toBeUndefined();
    expect(props.feature_flags?.additionalProperties).toEqual({ type: 'boolean' });

    // vendor_feature_overrides: open map keyed by vendor id, each value an open
    // map of booleans — no declared key list at either level.
    expect(props.vendor_feature_overrides?.type).toBe('object');
    expect(props.vendor_feature_overrides?.properties).toBeUndefined();
    expect(props.vendor_feature_overrides?.additionalProperties?.type).toBe('object');
    expect(props.vendor_feature_overrides?.additionalProperties?.properties).toBeUndefined();
    expect(props.vendor_feature_overrides?.additionalProperties?.additionalProperties).toEqual({ type: 'boolean' });

    // Behavioural proof through the guard's own machinery: a write carrying a
    // brand-new module key produces no finding.
    const findings = [];
    checkLiteral(
      'PlatformSettings',
      'update',
      '{ feature_flags: { kiosk_enabled: true }, vendor_feature_overrides: { v1: { kiosk_enabled: false } } }',
      0,
      'synthetic',
      '',
      findings,
      [],
    );
    expect(findings).toEqual([]);
  });
});