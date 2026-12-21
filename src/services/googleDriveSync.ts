import { boundedJson, JsonSizeError } from '../../shared/boundedJson';

// src/services/googleDriveSync.ts
const SCOPES = 'https://www.googleapis.com/auth/drive.file';
const BACKUP_FILENAME = 'dinerforged-backup.json';

let identityLoad: Promise<void> | undefined;

export function loadGoogleIdentity(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (identityLoad) return identityLoad;
  identityLoad = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = window.setTimeout(unavailable, 12_000);
    function unavailable() {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error('Google Identity Services is unavailable.'));
    }
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.addEventListener('load', () => {
      window.clearTimeout(timeout);
      if (window.google?.accounts?.oauth2) resolve();
      else unavailable();
    }, { once: true });
    script.addEventListener('error', unavailable, { once: true });
    document.head.append(script);
  }).catch(error => {
    identityLoad = undefined;
    throw error;
  });
  return identityLoad;
}

const requestSignal = (signal?: AbortSignal) => signal
  ? AbortSignal.any([signal, AbortSignal.timeout(20_000)])
  : AbortSignal.timeout(20_000);

// Initialize Google Token Client for OAuth 2.0 Popup Flow
export function initGoogleTokenClient(clientId: string, callback: (token: string) => void) {
  if (!(window as any).google?.accounts?.oauth2) {
    throw new Error('Google Identity Services script not loaded.');
  }

  return (window as any).google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: SCOPES,
    callback: (response: any) => {
      if (response && response.access_token) {
        callback(response.access_token);
      }
    },
  });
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
  if (!response.ok) throw new Error('Unable to find your DinerForged backup in Drive.');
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
  if (!response.ok) throw new Error('Unable to save the DinerForged backup to Drive.');
}

export async function downloadBackupFromDrive(accessToken: string, signal?: AbortSignal): Promise<unknown> {
  signal = requestSignal(signal);
  const fileId = await findBackup(accessToken, signal);
  if (!fileId) return null;
  const response = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media', {
    headers: authHeaders(accessToken),
    signal,
  });
  if (!response.ok) throw new Error('Unable to download the DinerForged backup.');
  try { return await boundedJson(response, maxSize); }
  catch (error) {
    if (error instanceof JsonSizeError) throw new Error('This backup is too large to restore.');
    if (error instanceof SyntaxError || error instanceof TypeError) throw new Error('The DinerForged backup is not valid JSON.');
    throw error;
  }
}
