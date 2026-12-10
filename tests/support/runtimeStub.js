// Test double for the Deno `base44:runtime` module. Tests set
// globalThis.__testSecrets to control what secrets.get() returns.
export const secrets = {
  get: (name) => (globalThis.__testSecrets || {})[name] ?? '',
};