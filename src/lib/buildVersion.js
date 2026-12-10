// Build identifier injected by vite.config.js (define) at build time.
// `typeof` guard keeps this safe if define ever fails to apply — it returns
// 'undefined' instead of throwing a ReferenceError, so dev still works.
/* eslint-disable no-undef */
export const BUILD_VERSION =
  typeof __APP_BUILD_VERSION__ !== 'undefined' ? __APP_BUILD_VERSION__ : 'dev';
export const BUILD_ID =
  typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
/* eslint-enable no-undef */