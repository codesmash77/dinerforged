import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appendSpeechTranscript, readSpeechTranscript, speechErrorMessage } from '../src/utils/recipeVoiceTranscript.ts';
const final = transcript => ({ isFinal:true,0:{transcript} });
const interim = transcript => ({ isFinal:false,0:{transcript} });

test('recognizer interim changes never commit; each finalized result commits once',()=>{
 let batch=readSpeechTranscript([interim('two eggs')],new Set());
 assert.deepEqual(batch.finalized,[]);assert.equal(batch.interim,'two eggs');
 batch=readSpeechTranscript([interim('three eggs')],batch.seenFinals);
 assert.deepEqual(batch.finalized,[]);assert.equal(batch.interim,'three eggs');
 batch=readSpeechTranscript([final('Three eggs.'),interim('mix')],batch.seenFinals);
 assert.deepEqual(batch.finalized,['Three eggs.']);assert.equal(batch.interim,'mix');
 batch=readSpeechTranscript([final('Three eggs.'),final('Mix gently.')],batch.seenFinals);
 assert.deepEqual(batch.finalized,['Mix gently.']);assert.equal(batch.interim,'');
});
test('new recognition session may use index zero again without dropping new words',()=>{
 const session1=readSpeechTranscript([final('One egg.')],new Set());
 const session2=readSpeechTranscript([final('Add salt.')],new Set());
 assert.equal(appendSpeechTranscript('',session1.finalized.concat(session2.finalized),12000).value,'One egg. Add salt.');
});
test('append preserves an editable prior text, exact words, casing and punctuation',()=>{
 const r=appendSpeechTranscript('My pasta:\n',['  Add 2 tsp olive oil.  ','Stir for 30 seconds.'],12000);
 assert.equal(r.value,'My pasta:\nAdd 2 tsp olive oil. Stir for 30 seconds.');
 assert.equal(r.truncated,false);
 assert.equal(appendSpeechTranscript('salt',[', pepper'],12000).value,'salt, pepper');
});
test('max length bounded and truncation explicit',()=>{
 assert.deepEqual(appendSpeechTranscript('123',['456'],5),{value:'123 4',truncated:true,full:true});
 assert.deepEqual(appendSpeechTranscript('123',['4'],5),{value:'123 4',truncated:false,full:true});
 assert.deepEqual(appendSpeechTranscript('12345',['6'],5),{value:'12345',truncated:true,full:true});
});
test('speech permission denial and network failure preserve manual fallback wording',()=>{
 assert.match(speechErrorMessage('not-allowed'),/denied.*type or paste/i);
 assert.match(speechErrorMessage('network'),/speech service.*type/i);
 assert.match(speechErrorMessage('custom provider error'),/Finalized text is kept/);
});
