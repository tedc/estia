/**
 * «Entra con Google»: the files of the tool in the teacher's own Drive, as the old composer did.
 * The permission is `drive.file` only: the tool sees the files it made or the teacher opened with
 * it, nothing else of the Drive. No server and no database of ours: the browser talks to Google
 * with a token of the tab (Google Identity Services, token model). The client id is a setting of
 * each deployment (`NEXT_PUBLIC_GOOGLE_CLIENT_ID`, config.ts), never in the code.
 */

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SCRIPT = 'https://accounts.google.com/gsi/client';
const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveToken {
  accessToken: string;
  /** Milliseconds since the epoch. */
  expiresAt: number;
}

export interface DriveFile {
  id: string;
  name: string;
  modifiedTime: string;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface GoogleOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback?: (error: { type: string }) => void;
  }): { requestAccessToken(options?: { prompt?: string }): void };
  revoke(token: string, done?: () => void): void;
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } };
  }
}

let loading: Promise<GoogleOAuth2> | null = null;

/** Loads Google Identity Services once, only when the teacher asks for Drive. */
function loadIdentity(): Promise<GoogleOAuth2> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SCRIPT;
    script.async = true;
    script.onload = () => {
      const oauth2 = window.google?.accounts?.oauth2;
      if (oauth2) resolve(oauth2);
      else reject(new Error('Google non ha risposto: riprova.'));
    };
    script.onerror = () => {
      loading = null;
      reject(new Error('Google non si raggiunge: controlla la rete o salva su file.'));
    };
    document.head.append(script);
  });
  return loading;
}

/** Asks Google for a token of the tab with `drive.file`; the teacher chooses the account. */
export async function signInToDrive(clientId: string, now = () => Date.now()): Promise<DriveToken> {
  const oauth2 = await loadIdentity();
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (!response.access_token || response.error)
          reject(new Error('Accesso a Google non dato: i file restano nel browser e su file.'));
        else
          resolve({
            accessToken: response.access_token,
            expiresAt: now() + (response.expires_in ?? 3600) * 1000,
          });
      },
      error_callback: () => reject(new Error('Finestra di Google chiusa: nessun accesso dato.')),
    });
    client.requestAccessToken();
  });
}

/** «Esci da Google»: the token is revoked at Google and forgotten. */
export async function signOutOfDrive(token: DriveToken): Promise<void> {
  const oauth2 = await loadIdentity().catch(() => null);
  oauth2?.revoke(token.accessToken);
}

async function drive<T>(
  token: DriveToken,
  url: string,
  init: RequestInit,
  fetcher: typeof fetch,
): Promise<T> {
  const response = await fetcher(url, {
    ...init,
    headers: { authorization: `Bearer ${token.accessToken}`, ...init.headers },
  });
  if (response.status === 401)
    throw new Error('Accesso a Google scaduto: entra di nuovo con Google.');
  if (!response.ok) throw new Error('Google Drive non ha salvato né aperto il file: riprova.');
  return (await response.json()) as T;
}

/**
 * Saves the work: a new file in the Drive, or the same file again (`fileId`). The file is tagged
 * with the tool (`appProperties`), so the list shows only the tool's own files.
 */
export function saveToDrive(
  token: DriveToken,
  input: { tool: string; name: string; content: string; fileId?: string | null },
  fetcher: typeof fetch = fetch,
): Promise<DriveFile> {
  const boundary = `estia-${Math.random().toString(36).slice(2)}`;
  const metadata = input.fileId
    ? { name: input.name }
    : { name: input.name, mimeType: 'application/json', appProperties: { estiaTool: input.tool } };
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    input.content,
    `--${boundary}--`,
    '',
  ].join('\r\n');
  const url = input.fileId
    ? `${UPLOAD}/${encodeURIComponent(input.fileId)}?uploadType=multipart&fields=id,name,modifiedTime`
    : `${UPLOAD}?uploadType=multipart&fields=id,name,modifiedTime`;
  return drive<DriveFile>(
    token,
    url,
    {
      method: input.fileId ? 'PATCH' : 'POST',
      headers: { 'content-type': `multipart/related; boundary=${boundary}` },
      body,
    },
    fetcher,
  );
}

/** The tool's files in the Drive, the last changed first. */
export async function listDriveFiles(
  token: DriveToken,
  tool: string,
  fetcher: typeof fetch = fetch,
): Promise<DriveFile[]> {
  const q = `appProperties has { key='estiaTool' and value='${tool.replace(/'/g, '')}' } and trashed = false`;
  const url = `${FILES}?q=${encodeURIComponent(q)}&orderBy=modifiedTime desc&pageSize=50&fields=files(id,name,modifiedTime)`;
  const { files } = await drive<{ files: DriveFile[] }>(token, url, { method: 'GET' }, fetcher);
  return files;
}

/** The text of one file, to read with `readDocument`. */
export async function openDriveFile(
  token: DriveToken,
  fileId: string,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const response = await fetcher(`${FILES}/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { authorization: `Bearer ${token.accessToken}` },
  });
  if (response.status === 401)
    throw new Error('Accesso a Google scaduto: entra di nuovo con Google.');
  if (!response.ok) throw new Error('Google Drive non ha aperto il file: riprova.');
  return response.text();
}
