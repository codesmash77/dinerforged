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
    return signal?AbortSignal.any([signal,AbortSignal.timeout(20_000)]):AbortSignal.timeout(20_000);
  }
  const controller=new AbortController();
  if(signal?.aborted){controller.abort();return controller.signal;}
  const timer=setTimeout(()=>controller.abort(),20_000);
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

export class DriveRequestError extends Error {
  constructor(readonly status:number,message:string){
    super(message);this.name='DriveRequestError';
  }
}

function requireDriveSuccess(response:Response,message:string){
 if(response.ok)return;
 if(response.status===401)throw new DriveRequestError(401,'Google Drive session expired or was revoked. Reconnect to continue.');
 if(response.status===403)throw new DriveRequestError(403,'Google Drive denied this request. Verify Drive permission and reconnect, or use the local backup file.');
 throw new DriveRequestError(response.status,message);
}

const maxSize = 5 * 1024 * 1024;

const authHeaders = (token: string) => ({ Authorization: 'Bearer ' + token });

async function findBackup(token: string, signal?: AbortSignal): Promise<string | null> {
  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.search = new URLSearchParams({
    q: `name='${BACKUP_FILENAME}' and mimeType='application/json' and trashed=false`,
    spaces: 'drive',
    fields: 'files(id),nextPageToken',
    orderBy: 'modifiedTime desc',
    pageSize: '1',
  }).toString();
  const response = await fetch(url, { headers: authHeaders(token), signal });
  requireDriveSuccess(response,'Unable to find your DinerForged backup in Drive.');
  const data = await boundedJson(response, 32_000) as { files?: { id?: unknown }[] };
  if (!Array.isArray(data?.files)) throw new Error('Drive did not return a valid backup list.');
  const id = data.files[0]?.id;
  if (data.files.length > 0 && (typeof id !== 'string' || !id)) {
    throw new Error('Drive did not return a usable backup reference.');
  }
  return typeof id === 'string' ? id : null;
}

export async function uploadBackupToDrive(appStateData: object, accessToken: string, signal?: AbortSignal) {
  const content = new Blob([JSON.stringify(appStateData)], { type: 'application/json' });
  if (content.size > maxSize) throw new Error('This backup is too large for Drive upload.');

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
  const response = await fetch(endpoint, {
    method: fileId ? 'PATCH' : 'POST',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'multipart/related; boundary=' + boundary },
    body,
    signal,
  });
  requireDriveSuccess(response,'Unable to save the DinerForged backup to Drive.');
  const result=await boundedJson(response,32_000) as {id?:unknown};
  if(typeof result?.id!=='string'||!result.id||(fileId&&result.id!==fileId))throw new Error('Google Drive did not confirm the backup file. Check Drive before retrying.');
}

export async function downloadBackupFromDrive(accessToken: string, signal?: AbortSignal): Promise<unknown> {
  signal = requestSignal(signal);
  const fileId = await findBackup(accessToken, signal);
  if (!fileId) return null;
  const response = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media', {
    headers: authHeaders(accessToken),
    signal,
  });
  requireDriveSuccess(response,'Unable to download the DinerForged backup.');
  try { return await boundedJson(response, maxSize); }
  catch (error) {
    if (error instanceof JsonSizeError) throw new Error('This backup is too large to restore.');
    if (error instanceof SyntaxError || error instanceof TypeError) throw new Error('The DinerForged backup is not valid JSON.');
    throw error;
  }
}
