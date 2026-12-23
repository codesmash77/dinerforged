import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const path=fileURLToPath(new URL('../src/services/googleDriveSync.ts',import.meta.url));
const source=await build({ entryPoints:[path],bundle:true,write:false,platform:'node',format:'esm' });
const { uploadBackupToDrive, downloadBackupFromDrive, initGoogleTokenClient, driveGrantIsFresh, DriveRequestError, loadGoogleIdentity }=await import('data:text/javascript,'+encodeURIComponent(source.outputFiles[0].text));

test('Drive uses multipart/related with the metadata followed by the JSON backup', async t => {
  const fetch=t.mock.method(globalThis,'fetch',async (input,settings) => {
    const url=new URL(input);
    assert.equal(settings.headers.Authorization,'Bearer fixture');
    if(url.pathname==='/drive/v3/files'){
      assert.match(url.searchParams.get('q'),/name='dinerforged-backup.json'/);
      assert.equal(url.searchParams.get('fields'),'files(id),nextPageToken,incompleteSearch');
      return Response.json({files:[{id:'existing'}]});
    }
    assert.equal(settings.method,'PATCH');
    assert.equal(url.pathname,'/upload/drive/v3/files/existing');
    assert.equal(url.searchParams.get('uploadType'),'multipart');
    const boundary=settings.headers['Content-Type'].match(/^multipart\/related; boundary=(df-.+)$/)?.[1];
    assert.ok(boundary);
    const body=await settings.body.text();
    assert.equal(body.split('--'+boundary).length,4);
    assert.ok(body.indexOf('dinerforged-backup.json')<body.indexOf('fictional recipe'));
    return Response.json({id:'existing'});
  });
  await uploadBackupToDrive({ title:'fictional recipe' },'fixture');
  assert.equal(fetch.mock.callCount(),2);
});

test('Drive list failure never creates a duplicate backup; invalid JSON is not restored',async t=>{
  const fail=t.mock.method(globalThis,'fetch',async ()=>new Response('',{status:403}));
  await assert.rejects(uploadBackupToDrive({ test:true },'fixture'),/Google Drive denied/);
  assert.equal(fail.mock.callCount(),1);

  fail.mock.mockImplementation(async (url)=> new URL(url).pathname==='/drive/v3/files'
    ? Response.json({files:[{id:'lookup'}]}) : new Response('not-json'));
  await assert.rejects(downloadBackupFromDrive('fixture'),/not valid JSON/);
});

test('Drive stops reading a backup stream over the size limit even without Content-Length',async t=>{
  let canceled=false;
  t.mock.method(globalThis,'fetch',async (url)=> new URL(url).pathname==='/drive/v3/files'
    ? Response.json({files:[{id:'lookup'}]}) : new Response(new ReadableStream({
      pull(controller){controller.enqueue(new Uint8Array(1024 * 1024));},
      cancel(){canceled=true;},
    })));
  await assert.rejects(downloadBackupFromDrive('fixture'),/too large/);
  assert.equal(canceled,true);
});

test('OAuth callback reports denied, blocked popup, missing scope and invalid expiry without granting',t=>{
  let config;
  globalThis.window={google:{accounts:{oauth2:{initTokenClient(value){config=value;return {requestAccessToken(){}};}}}}};
  try{
    const grants=[],errors=[];
    initGoogleTokenClient('fixture',grant=>grants.push(grant),failure=>errors.push(failure));
    assert.equal(config.include_granted_scopes,false);
    assert.equal(config.scope,'https://www.googleapis.com/auth/drive.file');
    config.callback({error:'access_denied'});
    config.error_callback({type:'popup_closed'});
    config.callback({access_token:'fictional',scope:'unknown',expires_in:'3600'});
    config.callback({access_token:'fictional',scope:config.scope,expires_in:'bad'});
    assert.deepEqual(errors,['denied','popup','scope','invalid']);
    assert.deepEqual(grants,[]);
    config.callback({access_token:'fictional',scope:config.scope,expires_in:'3600'});
    assert.equal(grants.length,1);
    assert.equal(driveGrantIsFresh(grants[0]),true);
    assert.equal(driveGrantIsFresh(grants[0],grants[0].expiresAt-5000),false);
  }finally{delete globalThis.window;}
});
test('expired authorization and wrong upload identity cannot claim success',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response('',{status:401}));
  await assert.rejects(uploadBackupToDrive({test:true},'fictional'),error=>error instanceof DriveRequestError&&error.status===401);
  assert.equal(fetch.mock.callCount(),1);
  fetch.mock.mockImplementation(async url=>new URL(url).pathname==='/drive/v3/files'?Response.json({files:[{id:'existing'}]}):Response.json({id:'wrong'}));
  await assert.rejects(uploadBackupToDrive({test:true},'fictional'),/did not confirm/);
});

test('late GIS API registration resolves without requiring a retry click',async t=>{
  t.mock.timers.enable({apis:['setTimeout','setInterval']});
  const listeners={};let removed=false;
  globalThis.window={setTimeout,clearTimeout,setInterval,clearInterval};
  globalThis.document={createElement(){return {addEventListener(event,fn){listeners[event]=fn;},remove(){removed=true;}};},head:{append(){}}};
  try{
    const promise=loadGoogleIdentity();
    listeners.load(); // load event precedes GIS global registration
    t.mock.timers.tick(15_000);
    window.google={accounts:{oauth2:{initTokenClient(){}}}};
    t.mock.timers.tick(250);
    await promise;
    assert.equal(removed,false);
  }finally{delete globalThis.document;delete globalThis.window;t.mock.timers.reset();}
});

test('Drive quota and configuration failures are actionable and do not discard a valid token',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({error:{errors:[{reason:'storageQuotaExceeded'}],message:'private id hidden'}},{status:403}));
 await assert.rejects(uploadBackupToDrive({fictional:true},'fixture'),e=>e instanceof DriveRequestError&&e.kind==='quota'&&!e.reconnect&&/storage or file limit/.test(e.message)&&!e.message.includes('private id'));
 fetch.mock.mockImplementation(async()=>Response.json({error:{errors:[{reason:'accessNotConfigured'}]}},{status:403}));
 await assert.rejects(uploadBackupToDrive({fictional:true},'fixture'),e=>e.kind==='configuration'&&!e.reconnect);
 fetch.mock.mockImplementation(async()=>Response.json({error:{errors:[{reason:'userRateLimitExceeded'}]}},{status:403}));
 await assert.rejects(uploadBackupToDrive({fictional:true},'fixture'),e=>e.kind==='rate'&&!e.reconnect);
});
test('incomplete or paginated Drive listing never creates a duplicate backup',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async(input,settings)=>{
   const url=new URL(input);
   if(url.pathname==='/drive/v3/files')return url.searchParams.get('pageToken')==='next'?Response.json({files:[{id:'found'}]}):Response.json({files:[],nextPageToken:'next'});
   assert.equal(settings.method,'PATCH');assert.match(url.pathname,/found$/);return Response.json({id:'found'});
 });
 await uploadBackupToDrive({fictional:true},'fixture');
 assert.equal(fetch.mock.callCount(),3);
 fetch.mock.mockImplementation(async()=>Response.json({files:[],incompleteSearch:true}));
 await assert.rejects(uploadBackupToDrive({fictional:true},'fixture'),/No new file was created/);
});
test('network/size/bad confirmation expose bounded recovery messages, not raw provider text',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>{throw new TypeError('private browser trace')});
 await assert.rejects(uploadBackupToDrive({fictional:true},'fixture'),e=>e.kind==='network'&&!e.message.includes('private'));
 await assert.rejects(uploadBackupToDrive({text:'x'.repeat(6*1024*1024)},'fixture'),e=>e.kind==='size'&&/5 MB/.test(e.message));
 fetch.mock.mockImplementation(async url=>new URL(url).pathname==='/drive/v3/files'?Response.json({files:[]}):new Response('not-json',{status:200}));
 await assert.rejects(uploadBackupToDrive({fictional:true},'fixture'),e=>e.kind==='invalid-response'&&/confirmation/.test(e.message));
});
