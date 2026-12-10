import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('./src', import.meta.url));
// Backend entry files import the Deno-only SDK and runtime modules. These
// aliases swap them for in-memory test doubles (tests/support/) so a test can
// call a REAL function handler — the actual call site — instead of a helper.
const sdkStub = fileURLToPath(new URL('./tests/support/sdkStub.js', import.meta.url));
const runtimeStub = fileURLToPath(new URL('./tests/support/runtimeStub.js', import.meta.url));

export default defineConfig({
  // Match the app build's automatic JSX runtime — without this vitest compiles
  // .jsx with the classic transform and every component that doesn't
  // `import React` (e.g. ui/skeleton.jsx) throws "React is not defined".
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${src}/` },
      { find: /^npm:@base44\/sdk@.*$/, replacement: sdkStub },
      { find: /^base44:runtime$/, replacement: runtimeStub },
    ],
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js', 'tests/**/*.test.jsx'],
  },
});