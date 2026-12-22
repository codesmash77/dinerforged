// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Leave an update waiting while this kitchen session is open. It
      // activates after the old app is closed, not halfway through cooking.
      registerType: 'prompt',
      workbox: { skipWaiting: false, clientsClaim: true },
      injectRegister: null,
      includeAssets: ['forge-icon.svg', 'recipe-cover-fallback.svg', 'diner-theme.js', 'diner-ink-field.svg', 'fonts/diner-display.woff', 'pwa-192x192.png', 'pwa-512x512.png'],
      manifest: {
        name: 'DinerForged',
        short_name: 'DinerForged',
        description: 'A local-first kitchen companion for planning, shopping, and cooking.',
        theme_color: '#181222',
        background_color: '#181222',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          },
          { src: 'forge-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
        ],
      }
    })
  ]
});