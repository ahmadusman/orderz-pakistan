import { describe, it, expect } from 'vitest';
import { transform } from 'esbuild';
import fs from 'fs';
import path from 'path';

// Why this test exists: a broken JSX file (an unclosed conditional) failed
// `vite build` while the vitest suite stayed green — no test imported the
// broken file, so its syntax error was invisible to `vitest run`. And a
// verification pipeline of `npm run build | tail -N` masks the exit code,
// because the shell reports the LAST command in the pipe (tail), not the
// build — so "exit 0" appeared on a broken compile.
//
// This test closes the suite-side hole: every source file must survive an
// esbuild parse, so `vitest run` fails on any syntax error even when nothing
// imports the file. (When checking exit codes of piped commands, use
// `set -o pipefail` or `${PIPESTATUS[0]}`.)
const ROOT = path.resolve(__dirname, '..');
const LOADERS = { '.js': 'jsx', '.jsx': 'jsx', '.ts': 'ts', '.tsx': 'tsx' };
const SKIP = [/node_modules/, /\.jsonc$/, /\/archive\//];

function walk(dir, files = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    const rel = path.relative(ROOT, p);
    if (SKIP.some((re) => re.test(rel))) continue;
    if (fs.statSync(p).isDirectory()) walk(p, files);
    else if (LOADERS[path.extname(p)]) files.push(p);
  }
  return files;
}

describe('every source file compiles (esbuild syntax check)', () => {
  it('no syntax errors anywhere in src/ or base44/', async () => {
    const files = [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'base44'))];
    expect(files.length).toBeGreaterThan(100);
    const broken = [];
    for (const file of files) {
      try {
        await transform(fs.readFileSync(file, 'utf8'), { loader: LOADERS[path.extname(file)] });
      } catch (e) {
        broken.push(`${path.relative(ROOT, file)}: ${e?.errors?.[0]?.text || e?.message}`);
      }
    }
    expect(broken, `Syntax errors (these break vite build even when tests import nothing from them):\n${broken.join('\n')}`).toEqual([]);
  }, 120000);
});