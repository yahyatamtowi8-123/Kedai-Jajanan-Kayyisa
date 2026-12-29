import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId =
  'firestoreDatabaseId' in firebaseConfig &&
  typeof (firebaseConfig as { firestoreDatabaseId?: unknown }).firestoreDatabaseId === 'string' &&
  (firebaseConfig as { firestoreDatabaseId: string }).firestoreDatabaseId.trim() !== ''
    ? (firebaseConfig as { firestoreDatabaseId: string }).firestoreDatabaseId
    : undefined;

const firestoreSettings = {
  // Stabilkan koneksi realtime di jaringan HP, proxy, dan iframe preview agar tidak memicu
  // peringatan "WebChannelConnection RPC 'Listen' stream transport errored".
  experimentalForceLongPolling: true,
  experimentalLongPollingOptions: {
    timeoutSeconds: 20,
  },
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
};

let firestoreInstance: Firestore;
try {
  firestoreInstance = firestoreDatabaseId
    ? initializeFirestore(app, firestoreSettings, firestoreDatabaseId)
    : initializeFirestore(app, firestoreSettings);
} catch {
  firestoreInstance = firestoreDatabaseId
    ? getFirestore(app, firestoreDatabaseId)
    : getFirestore(app);
}

export const db = firestoreInstance;
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Abaikan jika browser membatasi storage persistence
});

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const workspaceGoogleProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  workspaceGoogleProvider.addScope(scope);
}
workspaceGoogleProvider.setCustomParameters({
  prompt: 'consent select_account',
  include_granted_scopes: 'true',
});

// Token akses Google Workspace disimpan strictly di memori JS (tidak pernah di localStorage/sessionStorage).
let cachedWorkspaceAccessToken: string | null = null;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedWorkspaceAccessToken = null;
  }
});

export const BOOTSTRAPPED_ADMIN_EMAIL = 'tamtowiy556@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Dokumen /test/connection bisa saja belum ada namun server Firestore tetap terjangkau
    return true;
  }
}

export async function signInWithGoogleFirebase(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedWorkspaceAccessToken = credential.accessToken;
  }
  return result.user;
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  const result = await signInWithPopup(auth, workspaceGoogleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error(
      'Token akses Google Sheets & Drive tidak diperoleh. Pastikan izin Google Sheets & Drive disetujui saat masuk.'
    );
  }
  cachedWorkspaceAccessToken = credential.accessToken;
  return { user: result.user, accessToken: credential.accessToken };
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
}

export async function signOutFirebase(): Promise<void> {
  cachedWorkspaceAccessToken = null;
  await signOut(auth);
}

void testFirestoreConnection();
