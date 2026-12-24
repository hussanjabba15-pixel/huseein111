import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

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

const isConfigured =
  Boolean(firebaseConfig?.projectId) &&
  firebaseConfig.projectId !== 'remixed-project-id' &&
  Boolean(firebaseConfig?.firestoreDatabaseId);

const app = isConfigured
  ? getApps().length
    ? getApp()
    : initializeApp(firebaseConfig)
  : null;

export const db =
  app && firebaseConfig.firestoreDatabaseId
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : null;

export const auth = app ? getAuth(app) : null;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const isFirebaseEnabled = Boolean(db && auth);

export function isStandaloneBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

export const CLOUD_REDIRECT_FLAG_KEY = 'fadfad_cloud_redirect_pending';

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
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

let connectionTested = false;
export async function testFirestoreConnection(): Promise<boolean> {
  if (!db || connectionTested) return Boolean(db);
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

let redirectResultError: unknown = null;
let redirectResultChecked = false;
const redirectListeners = new Set<(err: unknown) => void>();

export function subscribeRedirectAuthError(cb: (err: unknown) => void): () => void {
  redirectListeners.add(cb);
  if (redirectResultChecked && redirectResultError) {
    cb(redirectResultError);
  }
  return () => {
    redirectListeners.delete(cb);
  };
}

if (typeof window !== 'undefined' && isFirebaseEnabled) {
  void testFirestoreConnection();
  if (auth && isStandaloneBrowser()) {
    void getRedirectResult(auth)
      .then(() => {
        redirectResultChecked = true;
        try {
          window.sessionStorage.removeItem(CLOUD_REDIRECT_FLAG_KEY);
        } catch {}
      })
      .catch((err) => {
        redirectResultChecked = true;
        redirectResultError = err;
        try {
          window.sessionStorage.removeItem(CLOUD_REDIRECT_FLAG_KEY);
        } catch {}
        redirectListeners.forEach((fn) => fn(err));
      });
  }
}

export async function signInCloudAdmin(): Promise<User | null> {
  if (!auth) return null;
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    if (
      isStandaloneBrowser() &&
      (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
    ) {
      try {
        window.sessionStorage.setItem(CLOUD_REDIRECT_FLAG_KEY, '1');
      } catch {}
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signInCloudAdminRedirect(): Promise<void> {
  if (!auth || !isStandaloneBrowser()) return;
  try {
    window.sessionStorage.setItem(CLOUD_REDIRECT_FLAG_KEY, '1');
  } catch {}
  await signInWithRedirect(auth, googleProvider);
}

export async function signOutCloudAdmin(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export function subscribeCloudAuth(cb: (user: User | null) => void): () => void {
  if (!auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, cb);
}
