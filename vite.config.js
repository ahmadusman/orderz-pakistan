import base44 from "@base44/vite-plugin"
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import crypto from 'crypto'

// Build identifier injected at build time so the deployed bundle can be
// compared against the source tree (consumed via src/lib/buildVersion.js).
const BUILD_VERSION = new Date().toISOString();
const BUILD_ID = crypto.createHash('sha1').update(BUILD_VERSION).digest('hex').slice(0, 8);

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_BUILD_VERSION__: JSON.stringify(BUILD_VERSION),
    __APP_BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [
    base44({
      // Support for legacy code that imports the base44 SDK with @/integrations, @/entities, etc.
      // can be removed if the code has been updated to use the new SDK imports from @base44/sdk
      legacySDKImports: process.env.BASE44_LEGACY_SDK_IMPORTS === 'true'
    }),
    react(),
  ],
  // 👇 ADDED THIS SECTION TO FIX THE BLOCKED HOST ERROR
  preview: {
    allowedHosts: ['seahorse-app-sjrqy.ondigitalocean.app'],
  },
});