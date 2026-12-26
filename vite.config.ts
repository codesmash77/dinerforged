// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Public release manifest is network-only; Workbox must never precache it.
// Deterministic fingerprint includes app source, public assets and build config.
const hash = createHash('sha256');
function hashFolder(dir: string) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a,b)=>a.name.localeCompare(b.name,'en'))) {
    const file=join(dir,entry.name);
    if(entry.isDirectory())hashFolder(file);
    else if(entry.isFile()){hash.update(file+'\0');hash.update(readFileSync(file));hash.update('\0');}
  }
}
for(const dir of ['src','public','shared','netlify','scripts'])hashFolder(dir);
for(const file of ['vite.config.ts','index.html','package.json','package-lock.json','netlify.toml']){
 hash.update(file+'\0');hash.update(readFileSync(file));hash.update('\0');
}
const previous=JSON.parse(readFileSync('scripts/update-base.json','utf8'));if(!/^[a-f0-9]{16}$/.test(previous.previous)||previous.schema!==5)throw Error('Invalid exact updater predecessor');
const release=hash.digest('hex').slice(0,16);

export default defineConfig({
  define: { __DINER_BUILD__: JSON.stringify(release) },
  plugins: [
    react(),
    { name:'diner-release-manifest', transformIndexHtml(){return [{tag:'meta',attrs:{name:'diner-build',content:release},injectTo:'head'}];}, generateBundle(){this.emitFile({type:'asset',fileName:'version.json',source:JSON.stringify({build:release,schema:previous.schema,previous:previous.previous})+'\n'});} },
    VitePWA({
      // Leave an update waiting while this kitchen session is open. It
      // activates after the old app is closed, not halfway through cooking.
      registerType: 'prompt',
      workbox: { skipWaiting: false, clientsClaim: true, globIgnores: ['**/version.json'] },
      injectRegister: null,
      includeAssets: ['forge-icon.svg', 'recipe-cover-fallback.svg', 'diner-theme.js', 'diner-ink-field.svg', 'fonts/diner-display.woff', 'fonts/bricolage-regular.woff', 'fonts/bricolage-bold.woff', 'fonts/fraunces-bold.woff', 'fonts/bricolage-OFL.txt', 'fonts/fraunces-OFL.txt', 'pwa-192x192.png', 'pwa-512x512.png'],
      manifest: {
        name: 'DinerForged',
        short_name: 'DinerForged',
        description: 'A local-first kitchen companion for planning, shopping, and cooking.',
        theme_color: '#12100f',
        background_color: '#12100f',
        display: 'standalone',
        id: '/',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-brand/pwa-192x192-7752078ea154fcd6.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/pwa-brand/pwa-512x512-1cbe9ed7c17f789b.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          },
          { src: '/pwa-brand/forge-icon-692e9e4ed43e4fa5.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
        ],
      }
    })
  ]
});