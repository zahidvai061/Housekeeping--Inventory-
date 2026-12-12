import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

const HOTEL_BACKUP_FOLDER_NAME = 'The Venue Al Harithia - Housekeeping Backups';
const PREFERRED_DRIVE_EMAIL = 'mr.soliman.sheikh@gmail.com';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  login_hint: PREFERRED_DRIVE_EMAIL,
});

// Cache OAuth access token strictly in memory (never localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface DriveBackupFile {
  id: string;
  name: string;
  createdTime: string;
  size?: string;
  webViewLink?: string;
}

export function initGoogleDriveAuth(
  onConnected: (user: User, accessToken: string) => void,
  onDisconnected: () => void,
) {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onConnected(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onDisconnected();
    }
  });
}

export async function connectGoogleDrive(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google Drive permission was not granted. Please try again and allow Drive access.',
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function disconnectGoogleDrive(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export function getGoogleDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export function getCurrentGoogleUser(): User | null {
  return auth.currentUser;
}

async function driveFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    let message = `Google Drive request failed (${res.status})`;
    const payload = (await res.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    if (payload?.error?.message) {
      message = payload.error.message;
    }
    if (res.status === 401) {
      cachedAccessToken = null;
    }
    throw new Error(message);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

async function getOrCreateBackupFolder(accessToken: string): Promise<string> {
  const query = encodeURIComponent(
    `name = '${HOTEL_BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const search = await driveFetch<{ files?: Array<{ id: string }> }>(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`,
    accessToken,
  );
  if (search.files && search.files.length > 0) {
    return search.files[0].id;
  }

  const created = await driveFetch<{ id: string }>(
    'https://www.googleapis.com/drive/v3/files',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: HOTEL_BACKUP_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    },
  );
  return created.id;
}

export async function listDriveBackups(
  accessToken: string,
): Promise<DriveBackupFile[]> {
  const folderId = await getOrCreateBackupFolder(accessToken);
  const query = encodeURIComponent(
    `'${folderId}' in parents and trashed = false`,
  );
  const data = await driveFetch<{ files?: DriveBackupFile[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=createdTime desc&fields=files(id,name,createdTime,size,webViewLink)&pageSize=25`,
    accessToken,
  );
  return data.files ?? [];
}

export async function uploadFileToDrive(input: {
  accessToken: string;
  filename: string;
  mimeType: string;
  content: string;
}): Promise<DriveBackupFile> {
  const folderId = await getOrCreateBackupFolder(input.accessToken);
  const metadata = {
    name: input.filename,
    parents: [folderId],
  };

  const boundary = `venue_alharithia_${Date.now()}`;
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${input.mimeType}; charset=UTF-8\r\n\r\n` +
    `${input.content}\r\n` +
    `--${boundary}--`;

  return driveFetch<DriveBackupFile>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime,size,webViewLink',
    input.accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );
}

export async function downloadDriveBackupJson(
  accessToken: string,
  fileId: string,
): Promise<unknown> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!res.ok) {
    if (res.status === 401) {
      cachedAccessToken = null;
    }
    throw new Error(`Could not download backup file from Google Drive (${res.status}).`);
  }
  return res.json();
}

export async function deleteDriveBackupFile(
  accessToken: string,
  fileId: string,
): Promise<void> {
  await driveFetch<void>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' },
  );
}
