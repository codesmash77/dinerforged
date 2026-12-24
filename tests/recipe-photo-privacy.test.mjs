import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { recipePhotoDimensions, recipePhotoOutputPlan, prepareRecipePhoto } from '../src/utils/recipePhoto.ts';
import { recipeCover } from '../src/utils/recipeCover.ts';
const metadata=await readFile(new URL('./recipe-photo-synthetic-metadata.png',import.meta.url));
const marker='SYNTHETIC-ONLY-METADATA-NO-PERSONAL-DATA';
test('actual bounded synthetic PNG with metadata marker is valid still image, huge/invalid/animated rejected',()=>{
 assert.ok(metadata.includes(Buffer.from(marker)));
 const dims=recipePhotoDimensions(metadata,'image/png');assert.ok(dims.width>0&&dims.height>0);
 const huge=Buffer.from(metadata);huge.writeUInt32BE(200_000,16);huge.writeUInt32BE(200_000,20);
 assert.throws(()=>recipePhotoDimensions(huge,'image/png'),/large/);
 assert.throws(()=>recipePhotoDimensions(metadata,'image/jpeg'),/valid/);
 assert.throws(()=>recipePhotoDimensions(metadata.subarray(0,20),'image/png'),/valid/);
 const animated=Buffer.from(metadata);const first=animated.indexOf(Buffer.from('tEXt'));assert.ok(first>0);animated.write('acTL',first);
 assert.throws(()=>recipePhotoDimensions(animated,'image/png'),/still/);
});
test('photo pixel output plan retains actual written OCR resolution and aspect; dish bounded separately',()=>{
 assert.deepEqual(recipePhotoOutputPlan(1600,1200,false),{width:1600,height:1200});
 assert.deepEqual(recipePhotoOutputPlan(4000,3000,false),{width:2400,height:1800});
 assert.deepEqual(recipePhotoOutputPlan(4000,3000,true),{width:1280,height:960});
 assert.throws(()=>recipePhotoOutputPlan(100_000,100_000,false),/large/);
});
test('written input uses bounded canvas pixel encoder, not raw file bytes; dish still uses jpeg',async()=>{
 const calls=[];let closed=0,draws=0;const priorBitmap=globalThis.createImageBitmap,priorDocument=globalThis.document;
 const output='data:image/png;base64,AAECAw==';
 globalThis.createImageBitmap=async file=>{assert.ok((await file.arrayBuffer()).byteLength===metadata.length);return {width:8,height:8,close(){closed++;}};};
 globalThis.document={createElement(tag){assert.equal(tag,'canvas');return {width:0,height:0,getContext(){return {fillRect(){},drawImage(){draws++;}};},toDataURL(mime,quality){calls.push([mime,quality]);return mime==='image/png'?output:'data:image/jpeg;base64,AAECAw==';}};}};
 try{const f=new File([metadata],'synthetic-metadata.png',{type:'image/png'});assert.equal(await prepareRecipePhoto(f,false),output);assert.equal(await prepareRecipePhoto(f,true),'data:image/jpeg;base64,AAECAw==');assert.deepEqual(calls,[['image/png',undefined],['image/jpeg',.85]]);assert.equal(closed,2);assert.equal(draws,2);}
 finally{if(priorBitmap===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=priorBitmap;if(priorDocument===undefined)delete globalThis.document;else globalThis.document=priorDocument;}
});
test('prepared image encoding failures fail closed (no original fallback)',async()=>{
 const prev=globalThis.createImageBitmap,prevDoc=globalThis.document;let closed=false;
 globalThis.createImageBitmap=async()=>({width:8,height:8,close(){closed=true;}});
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:,'})};
 try{await assert.rejects(prepareRecipePhoto(new File([metadata],'x.png',{type:'image/png'})),/too large/);assert.equal(closed,true);}
 finally{if(prev===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=prev;if(prevDoc===undefined)delete globalThis.document;else globalThis.document=prevDoc;}
});
test('legacy untrusted remote covers become local fallback without altering stored model',()=>{
 const fallback='/recipe-cover-fallback.svg';
 for(const s of ['https://audit.invalid/marker.png','//audit.invalid/marker.png','https://images.unsplash.com.evil.test/photo-abc','https://images.unsplash.com@evil.test/photo-x','http://images.unsplash.com/photo-x','https://www.themealdb.com/api/json/v1/1/search.php?s=private','/arbitrary/path.png','javascript:alert(1)','data:image/svg+xml;base64,AAAA'])assert.equal(recipeCover(s),fallback);
 assert.equal(recipeCover('https://images.unsplash.com/photo-abc?private=marker'),'https://images.unsplash.com/photo-abc?auto=format&fit=crop&w=800&q=80');
 assert.equal(recipeCover('https://www.themealdb.com/images/media/meals/abc.jpg?private=marker'),'https://www.themealdb.com/images/media/meals/abc.jpg');
 assert.equal(recipeCover('/reference-covers/reference-caprese.svg'),'/reference-covers/reference-caprese.svg');assert.equal(recipeCover('data:image/png;base64,AAAA'),'data:image/png;base64,AAAA');
});

test('independently generated JPEG EXIF and WebP EXIF fixtures validate precise decoded size',async()=>{
 for(const [file,mime] of [['recipe-photo-synthetic-exif.jpg','image/jpeg'],['recipe-photo-synthetic-exif.webp','image/webp']]){
  const b=await readFile(new URL('./'+file,import.meta.url));assert(b.includes(Buffer.from(marker)));assert.deepEqual(recipePhotoDimensions(b,mime),{width:800,height:600});
 }
});
