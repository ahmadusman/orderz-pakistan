import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

// Guard: no test file may exist anywhere the vitest `include` doesn't cover.
// A test written outside the configured glob never runs — the suite goes
// green while its assertions are invisible. This test fails the suite the
// moment such a file appears, naming every orphan.

const ROOT = path.resolve(__dirname, '..');

// Read the include globs from the config the suite actually runs with, so
// the guard stays honest if the config itself changes.
const configText = fs.readFileSync(path.join(ROOT, 'vitest.config.js'), 'utf8');
const includeMatch = configText.match(/include:\s*\[(.*?)\]/s);
const includeGlobs = includeMatch
  ? [...includeMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1])
  : [];

const globToRegex = (glob) =>
  new RegExp(
    '^' +
      glob
        .replace(/[.+^${}()|[\]\\]/g, '\\$&') // escape literal chars
        .replace(/\*\*\//g, '\u0000')         // **/ = zero or more directories
        .replace(/\*\*/g, '.*')               // bare trailing ** = anything
        .replace(/\*/g, '[^/]*')              // *   = one path segment
        .replace(/\u0000/g, '(?:.*/)?') +
      '$'
  );

const INCLUDES = includeGlobs.map(globToRegex);

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist']);
const TEST_FILE_RE = /\.(test|spec)\.[cm]?[jt]sx?$/i;

// Everything that vitest would treat as a test if it were included:
// *.test.* / *.spec.* files, plus any file inside a __tests__ directory
// (vitest's own default convention treats those directories as test suites).
const findTestFiles = (dir) => {
  const found = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === '__tests__') {
        for (const f of fs.readdirSync(full)) {
          if (/\.[cm]?[jt]sx?$/i.test(f)) found.push(path.join(full, f));
        }
        continue;
      }
      found.push(...findTestFiles(full));
    } else if (TEST_FILE_RE.test(e.name)) {
      found.push(full);
    }
  }
  return found;
};

describe('test discovery guard', () => {
  it('the suite config declares include globs the guard can read', () => {
    expect(includeGlobs.length).toBeGreaterThan(0);
  });

  it('every test file in the repo is covered by the vitest include', () => {
    const orphans = findTestFiles(ROOT)
      .map((f) => path.relative(ROOT, f))
      .filter((rel) => !INCLUDES.some((re) => re.test(rel)));

    expect(
      orphans,
      'These test files are OUTSIDE vitest\'s `include`, so they NEVER run — ' +
        'the suite passes while their assertions are invisible. Move them into tests/ ' +
        '(or extend the include globs in vitest.config.js): ' +
        orphans.join(', ')
    ).toEqual([]);
  });
});