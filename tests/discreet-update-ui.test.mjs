import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const panel=await readFile(new URL('../src/components/pwa/DinerUpdatePanel.tsx',import.meta.url),'utf8');
const css=await readFile(new URL('../src/components/pwa/diner-update.css',import.meta.url),'utf8');
const header=await readFile(new URL('../src/components/layout/forge-header.css',import.meta.url),'utf8');
test('manual update menu defaults closed; status and guarded shortcut are independent',()=>{
 assert.match(panel,/<details className="df-update" aria-label="App updates">/);
 assert.match(panel,/const ready=forceReady\|\|active/);
 assert.match(panel,/<summary aria-label=\{"App updates, "\+chip\}/);
 assert.match(panel,/df-update-chip-state" aria-live="polite"/);
 assert.match(panel,/<button className="df-update-now"[^>]*>/);
 assert.match(panel,/active\?reload\(\):force\(\)/);
 assert.match(panel,/aria-label="Check for updates"/);
 assert.match(panel,/aria-label="Install update"/);
 assert.match(panel,/aria-label="Force update"/);
 assert.ok(panel.indexOf('</details>')<panel.indexOf('data-diner-force-dialog onCancel'));
 assert.match(css,/min-height:44px;min-width:44px/);assert.doesNotMatch(css,/position:fixed|position:absolute/);
});
test('original navbar emblem moves continuously, including gentle nonspatial reduced motion',()=>{
 assert.match(header,/animation:df-forge-orbit 6\.5s linear infinite/);
 assert.match(header,/animation:df-forge-flare 2\.6s ease-in-out infinite/);
 assert.match(header,/#root \.df-header :is\(\.df-mark-orbit,\.df-mark-flare\)[^{}]+\{animation:df-forge-gentle 4s ease-in-out infinite!important; transform:none!important;/);
});
