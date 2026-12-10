// Frontend mirror of the font list from the design-settings registry.
// The server .ts file is 403 from the browser, so this re-exports the local
// mirror copy. Keep in sync with base44/shared/designSettingsRegistry.ts.
export { FONTS as GOOGLE_FONTS } from './designSettingsRegistry';