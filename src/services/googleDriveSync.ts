import { boundedJson, JsonSizeError } from '../../shared/boundedJson';

// src/services/googleDriveSync.ts
const SCOPES = 'https://www.googleapis.com/auth/drive.file';
const BACKUP_FILENAME = 'dinerforged-backup.json';

let identityLoad: Promise<void> | undefined;

export function loadGoogleIdentity(): Promise<void> {
  if (typeof window.google?.accounts?.oauth2?.initTokenClient==='function') return Promise.resolve();
  if (identityLoad) return identityLoad;
  identityLoad = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    // GIS can register its API after the network response and load event.
    // Poll only during this explicit optional load, with a fixed timeout.
    let settled=false;
    const ready=()=>{
      if(settled||typeof window.google?.accounts?.oauth2?.initTokenClient!=='function')return false;
      settled=true;window.clearTimeout(timeout);window.clearInterval(poll);resolve();return true;
    };
    const timeout = window.setTimeout(unavailable, 30_000);
    const poll=window.setInterval(ready,250);
    function unavailable() {
      if(settled||ready())return;
      settled=true;window.clearTimeout(timeout);window.clearInterval(poll);
      script.remove();
      reject(new Error('Google Identity Services is unavailable.'));
    }
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.addEventListener('load', ready, { once: true });
    script.addEventListener('error', unavailable, { once: true });
    document.head.append(script);
  }).catch(error => {
    identityLoad = undefined;
    throw error;
  });
  return identityLoad;
}

const requestSignal = (signal?: AbortSignal) => {
  if(typeof AbortSignal.timeout==='function'&&(!signal||typeof AbortSignal.any==='function')){
    return signal?AbortSignal.any([signal,AbortSignal.timeout(60_000)]):AbortSignal.timeout(60_000);
  }
  const controller=new AbortController();
  if(signal?.aborted){controller.abort();return controller.signal;}
  const timer=setTimeout(()=>controller.abort(),60_000);
  signal?.addEventListener('abort',()=>{clearTimeout(timer);controller.abort();},{once:true});
  return controller.signal;
};

export type DriveGrant = { token: string; expiresAt: number };
export type DriveAuthFailure = 'denied' | 'popup' | 'scope' | 'invalid';
export type DriveTokenClient = { requestAccessToken: (options?: { prompt?: string }) => void };

// Google Identity is loaded only after the user opens the optional Drive UI.
// Tokens are memory-only, scope-checked and given an explicit expiry.
export function initGoogleTokenClient(
  clientId: string,
  onGrant: (grant: DriveGrant) => void,
  onFailure: (failure: DriveAuthFailure) => void,
): DriveTokenClient {
  if (!window.google?.accounts?.oauth2) throw new Error('Google Identity Services script not loaded.');
  return window.google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: SCOPES,
    include_granted_scopes: false,
    callback: response => {
      if(response.error){onFailure('denied');return;}
      if(typeof response.access_token !== 'string'||!response.access_token.trim()){onFailure('invalid');return;}
      if(typeof response.scope!=='string'||!response.scope.split(/\s+/).includes(SCOPES)){onFailure('scope');return;}
      const seconds=Number(response.expires_in);
      if(!Number.isFinite(seconds)||seconds<=0){onFailure('invalid');return;}
      const expiresAt=Date.now()+Math.max(1,Math.min(seconds,86400))*1000;
      onGrant({token:response.access_token,expiresAt});
    },
    error_callback: ()=>onFailure('popup'),
  });
}

export function driveGrantIsFresh(grant:DriveGrant|null, now=Date.now()){
  return Boolean(grant&&grant.token&&Number.isFinite(grant.expiresAt)&&grant.expiresAt>now+5000);
}

export type DriveFailure='authorization'|'permission'|'quota'|'rate'|'configuration'|'network'|'timeout'|'invalid-response'|'size'|'local'|'service';
export class DriveRequestError extends Error {
  constructor(readonly status:number,message:string,readonly kind:DriveFailure='service',readonly reconnect=false){
    super(message);this.name='DriveRequestError';
  }
}
const safeErrorReason=(value:unknown)=>{
  if(!value||typeof value!=='object')return '';
  const data=(value as {error?:{errors?:{reason?:unknown}[];status?:unknown}}).error;
  const reason=data?.errors?.find(v=>typeof v?.reason==='string')?.reason;
  return typeof reason==='string'?reason:'';
};
async function requireDriveSuccess(response:Response,operation:'find'|'upload'|'download'){
 if(response.ok)return;
 let reason='';try{reason=safeErrorReason(await boundedJson(response,32_000));}catch{/* Never expose raw provider error text, identifiers or bodies. */}
 const status=response.status;
 if(status===401||['authError','invalidCredentials'].includes(reason))throw new DriveRequestError(status,'Google Drive session expired or was revoked. Reconnect to continue.','authorization',true);
 if(['storageQuotaExceeded','teamDriveFileLimitExceeded','activeItemCreationLimitExceeded'].includes(reason))throw new DriveRequestError(status,'Google Drive storage or file limit is full. Free some space in Drive or download a local backup instead.','quota');
 if(status===429||['rateLimitExceeded','userRateLimitExceeded','dailyLimitExceeded','sharingRateLimitExceeded','quotaExceeded'].includes(reason))throw new DriveRequestError(status,'Google Drive is temporarily limiting requests. Wait before trying again, or download a local backup now.','rate');
 if(['accessNotConfigured','serviceDisabled','apiNotActivated','dailyLimitExceededUnreg'].includes(reason))throw new DriveRequestError(status,'Google Drive API is not enabled or configured for this app. Local backup still works; the app owner must check the Google Cloud project.','configuration');
 if(['domainPolicy','appNotAuthorizedToFile','insufficientFilePermissions','cannotModifyInheritedTeamDrivePermission','downloadRestrictedForRevision'].includes(reason))throw new DriveRequestError(status,'Google Drive account or file permissions blocked this operation. Use an authorized account or a local backup; this app did not change the file.','permission');
 if(status===403)throw new DriveRequestError(status,'Google Drive denied this request (HTTP 403). Reconnect with the requested file permission, or use a local backup.','permission',true);
 if(status===404)throw new DriveRequestError(status,'The existing Drive backup is unavailable or was moved. Check Drive before retrying; no replacement file was created automatically.','permission');
 if(status===400)throw new DriveRequestError(status,'Google Drive rejected the backup request (HTTP 400). Use a local backup and report this error to the app owner.','invalid-response');
 if(status===413)throw new DriveRequestError(status,'Google Drive rejected this backup because it is too large. Download a local copy instead.','size');
 if(status>=500)throw new DriveRequestError(status,'Google Drive is temporarily unavailable. Wait before retrying; use a local backup in the meantime.','service');
 throw new DriveRequestError(status,'Google Drive could not '+(operation==='find'?'list':operation==='upload'?'save':'read')+' the backup (HTTP '+status+'). Use a local backup if this persists.','service');
}
async function driveFetch(url:URL|string,settings:RequestInit,operation:'find'|'upload'|'download'){
 try{return await fetch(url,settings);}
 catch{
   const ending=operation==='upload'?' Drive may have received the upload; check the backup file before trying again.':' No backup was changed by this request.';
   if(settings.signal?.aborted)throw new DriveRequestError(0,'Google Drive request timed out or was canceled.'+ending,'timeout');
   throw new DriveRequestError(0,'Could not reach Google Drive. Check your internet connection, network restrictions or browser privacy settings.'+ending,'network');
 }
}
async function readDriveJson(response:Response,max:number,operation:'list'|'upload'){
 try{return await boundedJson(response,max);}
 catch{throw new DriveRequestError(response.status,operation==='upload'?'Drive did not return a valid upload confirmation. Check the backup in Drive before retrying.':'Drive returned an unreadable backup list. No new file was created.','invalid-response');}
}

const maxSize = 5 * 1024 * 1024;

const authHeaders = (token: string) => ({ Authorization: 'Bearer ' + token });

async function findBackup(token: string, signal?: AbortSignal): Promise<string | null> {
  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.search = new URLSearchParams({
    q: `name='${BACKUP_FILENAME}' and mimeType='application/json' and trashed=false`,
    spaces: 'drive',
    fields: 'files(id),nextPageToken,incompleteSearch',
    orderBy: 'modifiedTime desc',
    pageSize: '1',
  }).toString();
  // Drive may return an empty page while nextPageToken is populated.
  // Never create a new file from an incomplete or ambiguous list.
  const seen=new Set<string>();
  for(let page=0;page<5;page++){
    const response=await driveFetch(url,{headers:authHeaders(token),signal},'find');
    await requireDriveSuccess(response,'find');
    const data=await readDriveJson(response,32_000,'list') as {files?:{id?:unknown}[];nextPageToken?:unknown;incompleteSearch?:unknown};
    if(data?.incompleteSearch===true||!Array.isArray(data?.files))throw new DriveRequestError(response.status,'Drive could not complete the backup search. No new file was created.','invalid-response');
    const id=data.files[0]?.id;
    if(data.files.length){if(typeof id!=='string'||!id||id.length>512)throw new DriveRequestError(response.status,'Drive returned an unusable backup reference. No new file was created.','invalid-response');return id;}
    const next=data.nextPageToken;
    if(next===undefined||next===null||next==='')return null;
    if(typeof next!=='string'||next.length>4000||seen.has(next))break;
    seen.add(next);url.searchParams.set('pageToken',next);
  }
  throw new DriveRequestError(0,'Drive backup search did not finish. No new file was created; retry later or use a local backup.','invalid-response');
}

export async function uploadBackupToDrive(appStateData: object, accessToken: string, signal?: AbortSignal) {
  const content = new Blob([JSON.stringify(appStateData)], { type: 'application/json' });
  if (content.size > maxSize) throw new DriveRequestError(0,'This workspace exceeds the 5 MB Drive backup limit. Download a local backup and reduce large recipe cover images before retrying.','size');

  signal = requestSignal(signal);
  const fileId = await findBackup(accessToken, signal);
  const boundary = 'df-' + crypto.randomUUID();
  const meta = JSON.stringify({ name: BACKUP_FILENAME, mimeType: 'application/json' });
  // Drive API v3 uploadType=multipart expects multipart/related, metadata first.
  const body = new Blob([
    '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n',
    '--' + boundary + '\r\nContent-Type: application/json\r\n\r\n',
    content,
    '\r\n--' + boundary + '--\r\n',
  ]);
  const endpoint = 'https://www.googleapis.com/upload/drive/v3/files' +
    (fileId ? '/' + encodeURIComponent(fileId) : '') + '?uploadType=multipart&fields=id';
  const response = await driveFetch(endpoint, {
    method: fileId ? 'PATCH' : 'POST',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'multipart/related; boundary=' + boundary },
    body,
    signal,
  },'upload');
  await requireDriveSuccess(response,'upload');
  const result=await readDriveJson(response,32_000,'upload') as {id?:unknown};
  if(typeof result?.id!=='string'||!result.id||(fileId&&result.id!==fileId))throw new DriveRequestError(response.status,'Google Drive did not confirm the backup file. Check Drive before retrying.','invalid-response');
}

export async function downloadBackupFromDrive(accessToken: string, signal?: AbortSignal): Promise<unknown> {
  signal = requestSignal(signal);
  const fileId = await findBackup(accessToken, signal);
  if (!fileId) return null;
  const response = await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media', {
    headers: authHeaders(accessToken),
    signal,
  },'download');
  await requireDriveSuccess(response,'download');
  try { return await boundedJson(response, maxSize); }
  catch (error) {
    if (error instanceof JsonSizeError) throw new DriveRequestError(0,'This Drive backup is too large to restore safely.','size');
    if (error instanceof SyntaxError || error instanceof TypeError) throw new DriveRequestError(0,'The DinerForged backup is not valid JSON. No local data was changed.','invalid-response');
    throw error;
  }
}
