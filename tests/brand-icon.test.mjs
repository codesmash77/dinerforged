import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const asset=name=>readFileSync(new URL('../public/'+name,import.meta.url));
const contentPath=name=>{const dot=name.lastIndexOf('.'),hash=createHash('sha256').update(asset(name)).digest('hex').slice(0,16),path='pwa-brand/'+name.slice(0,dot)+'-'+hash+name.slice(dot);assert.deepEqual(asset(path),asset(name));return path;};
const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('all packaged raster icon sizes and the browser title are consistent',()=>{
 for(const [name,size] of [['android-chrome-192x192.png',192],['android-chrome-512x512.png',512],['apple-touch-icon.png',180],['favicon-16x16.png',16],['favicon-32x32.png',32],['pwa-192x192.png',192],['pwa-512x512.png',512]]){
  const data=asset(name);assert.equal(data.subarray(1,4).toString(),'PNG');assert.equal(data.readUInt32BE(16),size);assert.equal(data.readUInt32BE(20),size);
 }
 const ico=asset('favicon.ico');assert.equal(ico.readUInt16LE(4),3);
 assert.deepEqual(Array.from({length:3},(_,i)=>ico[6+i*16]).sort((a,b)=>a-b),[16,32,48]);
 const html=source('index.html');assert.match(html,/<title>DinerForged<\/title>/);for(const old of ['forge-icon.svg','favicon.ico','apple-touch-icon.png'])assert(html.includes('/'+contentPath(old)));
});
test('SVG artwork is the actual ForgeMark chef sigil, in the current warm palette',()=>{
 const svg=asset('forge-icon.svg').toString(),mark=source('src/components/layout/ForgeMark.tsx');
 for(const d of ['M24 2.5 42 10v23L24 45.5 6 33V10z','M10 29c7-13 12-19 25-22M14 38c11-4 17-12 24-23','M26 16l-5 10h5l-2 5 7-9h-5l2-6z']){
  assert(svg.includes(d));assert(mark.includes(d));
 }
 for(const color of ['#211916','#ffae82','#fff3de','#ff8162'])assert(svg.includes(color));
 for(const size of [192,512])assert.equal(asset(`pwa-${size}x${size}.svg`).toString(),svg.replace('viewBox="0 0 64 64"',`width="${size}" height="${size}" viewBox="0 0 64 64"`));
 const manifest=JSON.parse(asset('site.webmanifest').toString());assert.equal(manifest.theme_color,'#12100f');assert.equal(manifest.background_color,'#12100f');assert.equal(manifest.id,'/');assert.equal(manifest.scope,'/');assert.equal(manifest.start_url,'/');assert.deepEqual(manifest.icons.map(icon=>icon.src),['pwa-192x192.png','pwa-512x512.png','forge-icon.svg'].map(old=>'/'+contentPath(old)));
});

test('manifest identity and immutable content paths preserve installed app identity and old bytes',()=>{const config=source('vite.config.ts'),manifest=JSON.parse(asset('site.webmanifest'));for(const old of ['pwa-192x192.png','pwa-512x512.png','forge-icon.svg'])assert(config.includes('/'+contentPath(old)));assert(config.includes("id: '/'")&&config.includes("scope: '/'")&&config.includes("start_url: '/'"));assert.equal(new URL(manifest.id,'https://app.example/manifest.webmanifest').href,'https://app.example/');assert.match(source('netlify.toml'),/for = "\/pwa-brand\/\*"[\s\S]*?Cache-Control = "public, max-age=31536000, immutable"/);});
