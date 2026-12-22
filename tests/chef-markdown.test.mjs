import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const compiled=await build({
 stdin:{contents:`import React from 'react'; import {renderToStaticMarkup} from 'react-dom/server'; import {ChefMarkdown,normalizeChefMarkdown} from './src/components/chef/ChefMarkdown.tsx'; export const render = text => renderToStaticMarkup(React.createElement(ChefMarkdown,{text})); export {normalizeChefMarkdown};`, resolveDir:process.cwd(),sourcefile:'chef-fixture.tsx'},
 bundle:true, write:false,format:'esm',platform:'node',loader:{'.css':'empty'},define:{'process.env.NODE_ENV':'"production"'},
 banner:{js:'import {createRequire} from "node:module"; const require=createRequire(process.cwd()+"/package.json");'}
});
const {render,normalizeChefMarkdown}=await import('data:text/javascript,'+encodeURIComponent(compiled.outputFiles[0].text));
test('GFM tables, headings, lists and bold render semantic markup',()=>{
 const html=render('## Guide\n\n**Use**\n\n- One\n- Two\n\n| Method | Limit |\n| --- | --- |\n| Sauce | Not whipping |');
 assert.match(html,/<h2>Guide<\/h2>/);
 assert.match(html,/<strong>Use<\/strong>/);
 assert.match(html,/<ul>/);
 assert.match(html,/<table>/);
 assert.match(html,/<th scope="col">Method<\/th>/);
 assert.match(html,/role="region"[^>]*tabindex="0"/i);
});
test('model output cannot activate URLs, HTML, scripts or externally loaded images',()=>{
 const html=render('<script>alert(1)</script>\n\n<img src="https://invalid.example" onerror="x()">\n\n[Click](javascript:alert(1)) [Remote](https://invalid.example) ![Tracker](https://invalid.example/secret)');
 assert.doesNotMatch(html,/<(?:script|img|a|iframe)(?:\s|>)/i);
 assert.doesNotMatch(html,/(?:src|href|onerror)=|invalid\.example/);
 assert.match(html,/(?:Click|Remote)/);
});
test('bounded plain pipe groups repaired only outside code fences',()=>{
 const malformed='### Compare\n| Use | Note |\n| Sauce | Creamy |\n| Whip | No |';
 assert.match(render(malformed),/<table>/);
 assert.match(render('```markdown\n'+malformed+'\n```'),/<table>/);
 assert.doesNotMatch(render('```text\n'+malformed+'\n```'),/<table>/);
 assert.equal(normalizeChefMarkdown('x'.repeat(13_000)).length,12_000);
});
