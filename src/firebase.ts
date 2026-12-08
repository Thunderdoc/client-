import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  documentId,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  getMessaging,
  isSupported as isMessagingSupported,
  onMessage,
  type MessagePayload,
} from 'firebase/messaging';
import firebaseConfig from '../firebase-applet-config.json';
import type { OfflineQueueItem, UserProfile } from './types/fieldForce';

const app = initializeApp(firebaseConfig);
const databaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;
export const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
export const auth = getAuth(app);

// Optional Firebase App Check (enabled cleanly when VITE_RECAPTCHA_SITE_KEY is provided)
let appCheckActive = false;
try {
  const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY as string | undefined;
  if (typeof window !== 'undefined' && recaptchaSiteKey && recaptchaSiteKey.length > 8) {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
    appCheckActive = true;
  }
} catch {
  appCheckActive = false;
}

export function isAppCheckConfigured(): boolean {
  return appCheckActive;
}

// Workspace Drive scope (least-privilege drive.file for VaidyaForce backups)
export const DRIVE_BACKUP_SCOPES = ['https://www.googleapis.com/auth/drive.file'];

// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let isDriveSigningIn = false;

export function initDriveAuthListener(
  onReady?: (user: User, token: string) => void,
  onCleared?: () => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedDriveAccessToken) {
      onReady?.(user, cachedDriveAccessToken);
    } else if (!isDriveSigningIn) {
      cachedDriveAccessToken = null;
      onCleared?.();
    }
  });
}

export async function connectGoogleDriveWithConsent(): Promise<{
  user: User;
  accessToken: string;
}> {
  const provider = new GoogleAuthProvider();
  for (const scope of DRIVE_BACKUP_SCOPES) {
    provider.addScope(scope);
  }
  isDriveSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Unable to acquire Google Drive permission token.');
    }
    cachedDriveAccessToken = credential.accessToken;
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isDriveSigningIn = false;
  }
}

export function getCachedDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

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
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerIds?: string[];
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
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerIds:
        auth.currentUser?.providerData?.map((provider) => provider.providerId) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', errInfo.operationType, errInfo.path);
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore client is offline; operating from local cache.');
    }
    return false;
  }
}

export async function signInWithGoogleAccount() {
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

export function createPhoneRecaptcha(containerId: string): RecaptchaVerifier {
  return new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
}

export async function requestFirebasePhoneOtp(
  phoneNumber: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  return signInWithPhoneNumber(auth, phoneNumber, verifier);
}

export async function signOutFirebase() {
  cachedDriveAccessToken = null;
  return signOut(auth);
}

export async function syncQueueToFirestore(
  items: OfflineQueueItem[]
): Promise<{ syncedIds: string[]; failedCount: number }> {
  if (!auth.currentUser) {
    return { syncedIds: [], failedCount: 0 };
  }
  const syncedIds: string[] = [];
  let failedCount = 0;

  for (const item of items) {
    const docRef = doc(db, item.collection, item.docId);
    try {
      const raw = { ...item.payload };
      delete raw.syncPending;
      const payload: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(raw)) {
        if (v !== undefined) {
          payload[k] = v;
        }
      }
      if (item.operation === 'CREATE') {
        if (
          item.collection === 'leaveTypes' ||
          item.collection === 'appConfig' ||
          item.collection === 'holidays' ||
          item.collection === 'products' ||
          item.collection === 'targets' ||
          item.collection === 'sampleBalances' ||
          item.collection === 'documents'
        ) {
          payload.updatedAt = serverTimestamp();
        } else if (
          item.collection === 'notifications' ||
          item.collection === 'auditLogs' ||
          item.collection === 'sampleLedger' ||
          item.collection === 'notices'
        ) {
          payload.createdAt = serverTimestamp();
        } else {
          payload.createdAt = serverTimestamp();
          payload.updatedAt = serverTimestamp();
        }
        await setDoc(docRef, payload, { merge: true });
      } else {
        delete payload.createdAt;
        if (item.collection !== 'notices' && item.collection !== 'notifications') {
          payload.updatedAt = serverTimestamp();
        }
        await updateDoc(docRef, payload);
      }
      syncedIds.push(item.id);
    } catch {
      failedCount += 1;
    }
  }

  return { syncedIds, failedCount };
}

export async function fetchPaginatedCollectionFromFirestore<T>(
  collectionName: string,
  viewer: UserProfile,
  pageSize = 25,
  cursor?: QueryDocumentSnapshot
): Promise<{ items: T[]; lastDoc: QueryDocumentSnapshot | null }> {
  if (!auth.currentUser) return { items: [], lastDoc: null };
  try {
    const constraints = [];
    if (viewer.role !== 'ADMIN') {
      if (collectionName === 'notifications') {
        constraints.push(where('recipientId', '==', viewer.uid));
      } else {
        constraints.push(where('teamId', '==', viewer.teamId));
      }
    }
    constraints.push(orderBy('createdAt', 'desc'), orderBy(documentId()));
    if (cursor) {
      constraints.push(startAfter(cursor));
    }
    constraints.push(limit(pageSize));
    const snap = await getDocs(query(collection(db, collectionName), ...constraints));
    return {
      items: snap.docs.map((d) => d.data() as T),
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export async function registerForegroundFcmListener(
  onIncoming: (payload: MessagePayload) => void
): Promise<() => void> {
  try {
    const supported = await isMessagingSupported();
    if (!supported) return () => {};
    const messaging = getMessaging(app);
    return onMessage(messaging, onIncoming);
  } catch {
    return () => {};
  }
}

export async function requestNotificationPermissionSafe(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}
