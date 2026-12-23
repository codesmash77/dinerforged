import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
async function load(path){const src=await build({entryPoints:[path],bundle:true,write:false,platform:'node',format:'esm'});return import('data:text/javascript,'+encodeURIComponent(src.outputFiles[0].text));}
const {readSessionDraft,writeSessionDraft,clearSessionDraft,isManualSession,draftSourceVersion,isImportSession}=await load('src/utils/recipeDraftSession.ts');
const {makeNamedTimer,pauseResumeNamed,timerRemaining,normalizeNamedTimers,readNamedTimers,saveNamedTimers}=await load('src/utils/namedKitchenTimers.ts');
const fake=()=>{const m=new Map();return {m,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
test('draft allows blanks, refuses media, validates bounds and supports explicit discard',()=>{
 const s=fake(),value={sourceVersion:draftSourceVersion(null),title:'draft',cuisine:'',prepTime:'',cookTime:0,baseServings:'',difficulty:'Easy',ingredients:[{id:'1',name:'Egg',amount:'',unit:'pcs',category:'Produce'}],instructions:[{id:'1',text:''}],coverChanged:true};
 assert.equal(isManualSession(value),true);assert.equal(writeSessionDraft('manual:new',value,s),true);assert.deepEqual(readSessionDraft('manual:new',isManualSession,s),value);
 assert.equal(writeSessionDraft('manual:new',{...value,cover:'data:image/jpeg;base64,abc'},s),false);
 assert.equal(writeSessionDraft('manual:new',{...value,title:'x'.repeat(250000)},s),false);
 assert.notEqual(draftSourceVersion({title:'old'}),draftSourceVersion({title:'new'}));
 clearSessionDraft('manual:new',s);assert.equal(readSessionDraft('manual:new',isManualSession,s),null);
 assert.equal(isImportSession({kind:'dish',rawText:'',dishHint:'tomato',draft:{title:'estimate'},reviewNote:'',expanded:true}),true);
});
test('independent named timers keep deadlines across refresh and normalize expired without restart',()=>{
 const s=fake(),oven=makeNamedTimer('a','Oven',10,1000),rice=makeNamedTimer('b','Rice',2,1000);
 assert.equal(timerRemaining(oven,61000),540);assert.equal(timerRemaining(rice,61000),60);
 const paused=pauseResumeNamed(rice,61000);assert.equal(timerRemaining(paused,100000),60);
 assert.equal(timerRemaining(pauseResumeNamed(paused,100000),130000),30);
 saveNamedTimers([oven,paused],s);
 assert.deepEqual(readNamedTimers(s,700000),[{...oven,deadline:null,left:0},paused]);
 assert.equal(makeNamedTimer('x','',5,0),null);assert.equal(makeNamedTimer('x','bad',Infinity,0),null);
 assert.equal(normalizeNamedTimers([oven],700000)[0].left,0);
});
