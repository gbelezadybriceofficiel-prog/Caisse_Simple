import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, Auth } from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  Firestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAnnsbosxvmdBb-r9YRg1gpDIIcePXeCHY',
  authDomain: 'caissesimple.firebaseapp.com',
  projectId: 'caissesimple',
  storageBucket: 'caissesimple.firebasestorage.app',
  messagingSenderId: '802590129714',
  appId: '1:802590129714:web:af8428efaf4642b19e462b',
};

const firebaseConfig = {
  apiKey:
    (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined) ||
    DEFAULT_FIREBASE_CONFIG.apiKey,
  authDomain:
    (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) ||
    DEFAULT_FIREBASE_CONFIG.authDomain,
  projectId:
    (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined) ||
    DEFAULT_FIREBASE_CONFIG.projectId,
  storageBucket:
    (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) ||
    DEFAULT_FIREBASE_CONFIG.storageBucket,
  messagingSenderId:
    (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) ||
    DEFAULT_FIREBASE_CONFIG.messagingSenderId,
  appId:
    (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined) ||
    DEFAULT_FIREBASE_CONFIG.appId,
};

export const missingFirebaseEnvVars: string[] = [];

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;
let isFirestoreOfflinePersistenceEnabled = false;

function initFirestoreWithOfflineCache(firebaseApp: FirebaseApp): Firestore {
  // 1. Preferred: IndexedDB persistence with multi-tab synchronization
  try {
    const instance = initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
      experimentalAutoDetectLongPolling: true,
    });
    isFirestoreOfflinePersistenceEnabled = true;
    return instance;
  } catch {
    // Fallback to single-tab persistent cache
  }

  // 2. Single-tab IndexedDB persistence fallback
  try {
    const instance = initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache(),
      experimentalAutoDetectLongPolling: true,
    });
    isFirestoreOfflinePersistenceEnabled = true;
    return instance;
  } catch {
    // Fallback when IndexedDB is restricted (e.g., private browsing)
  }

  // 3. Memory cache / existing instance fallback
  try {
    return initializeFirestore(firebaseApp, {
      localCache: memoryLocalCache(),
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    return getFirestore(firebaseApp);
  }
}

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = initFirestoreWithOfflineCache(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
}

export async function testFirestoreConnection(): Promise<void> {
  if (!db) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Cloud Firestore est actuellement hors ligne — mode local actif.');
    }
  }
}

export {
  app,
  auth,
  db,
  googleProvider,
  isFirestoreOfflinePersistenceEnabled,
};
