import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  writeBatch,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { CategoryItem, Transaction, TransactionType } from '../types';
import {
  CategorySyncPayload,
  PendingSyncItem,
  TransactionSyncPayload,
} from './syncQueue';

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

const FIRESTORE_WRITE_TIMEOUT_MS = 12000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error(
          `Délai dépassé lors de ${label}. Vérifiez votre connexion ou les règles Firestore.`
        )
      );
    }, ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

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

export function formatFirestoreUserMessage(error: unknown): {
  message: string;
  isPermissionError: boolean;
} {
  const raw = error instanceof Error ? error.message : String(error);
  let extracted = raw;

  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed && typeof parsed.error === 'string') {
      extracted = parsed.error;
    }
  } catch {
    // Raw message is already plain text
  }

  const lower = extracted.toLowerCase();
  if (
    lower.includes('permission') ||
    lower.includes('insufficient permissions') ||
    lower.includes('permission-denied')
  ) {
    return {
      isPermissionError: true,
      message:
        'Enregistrement refusé par les règles de sécurité Firestore. Vérifiez que votre e-mail est vérifié et que les règles Firestore (transactions + categories) sont publiées dans votre console Firebase, ou basculez en Mode Démo local.',
    };
  }

  if (
    lower.includes('offline') ||
    lower.includes('unavailable') ||
    lower.includes('délai dépassé') ||
    lower.includes('network')
  ) {
    return {
      isPermissionError: false,
      message:
        'Impossible de joindre Cloud Firestore pour le moment. Vérifiez votre connexion internet ou basculez en Mode Démo local.',
    };
  }

  return {
    isPermissionError: false,
    message: extracted || 'Erreur lors de la synchronisation avec Firestore.',
  };
}

function sanitizeDescription(val: string): string {
  return val.trim().slice(0, 200);
}

function sanitizeCategoryName(val: string): string {
  return val.trim().slice(0, 80);
}

function sanitizeAmount(val: number): number {
  if (!Number.isFinite(val) || val <= 0) {
    throw new Error('Le montant doit être supérieur à 0.');
  }
  if (val > 1000000000) {
    throw new Error('Le montant dépasse la limite autorisée.');
  }
  return val;
}

function sanitizeDate(val: string): string {
  const trimmed = val.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error('Format de date invalide (AAAA-MM-JJ requis).');
  }
  return trimmed;
}

function isValidFirestoreDocId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function subscribeToTransactions(
  userId: string,
  onData: (items: Transaction[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!db) {
    return () => {};
  }
  const path = `users/${userId}/transactions`;
  const q = query(collection(db, path), where('userId', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: Transaction[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const type: TransactionType = data.type === 'expense' ? 'expense' : 'income';
        return {
          id: docSnap.id,
          description: String(data.description ?? ''),
          amount: Number(data.amount ?? 0),
          type,
          category:
            typeof data.category === 'string' && data.category.trim().length > 0
              ? data.category.trim()
              : type === 'income'
                ? 'Autres recettes'
                : 'Autres dépenses',
          date: String(data.date ?? ''),
        };
      });
      items.sort((a, b) => b.date.localeCompare(a.date));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createFirestoreTransaction(
  userId: string,
  payload: Omit<Transaction, 'id'>,
  explicitId?: string
): Promise<string> {
  if (!db) throw new Error('Firestore non initialisé.');
  const txCol = collection(db, `users/${userId}/transactions`);
  const txRef =
    explicitId && isValidFirestoreDocId(explicitId)
      ? doc(txCol, explicitId)
      : doc(txCol);
  const txId = txRef.id;
  const path = `users/${userId}/transactions/${txId}`;

  const cleanDescription = sanitizeDescription(payload.description);
  const cleanCategory = sanitizeCategoryName(payload.category);
  const cleanAmount = sanitizeAmount(payload.amount);
  const cleanDate = sanitizeDate(payload.date);

  if (!cleanDescription) {
    throw new Error('Description requise.');
  }
  if (!cleanCategory) {
    throw new Error('Catégorie requise.');
  }

  try {
    await withTimeout(
      setDoc(txRef, {
        userId,
        description: cleanDescription,
        amount: cleanAmount,
        type: payload.type,
        category: cleanCategory,
        date: cleanDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      FIRESTORE_WRITE_TIMEOUT_MS,
      'l’enregistrement de la transaction'
    );
    return txId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFirestoreTransaction(
  userId: string,
  transactionId: string,
  payload: Omit<Transaction, 'id'>
): Promise<void> {
  if (!db) throw new Error('Firestore non initialisé.');
  const path = `users/${userId}/transactions/${transactionId}`;

  const cleanDescription = sanitizeDescription(payload.description);
  const cleanCategory = sanitizeCategoryName(payload.category);
  const cleanAmount = sanitizeAmount(payload.amount);
  const cleanDate = sanitizeDate(payload.date);

  if (!cleanDescription) {
    throw new Error('Description requise.');
  }
  if (!cleanCategory) {
    throw new Error('Catégorie requise.');
  }

  try {
    await withTimeout(
      updateDoc(doc(db, path), {
        description: cleanDescription,
        amount: cleanAmount,
        type: payload.type,
        category: cleanCategory,
        date: cleanDate,
        updatedAt: serverTimestamp(),
      }),
      FIRESTORE_WRITE_TIMEOUT_MS,
      'la mise à jour de la transaction'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreTransaction(
  userId: string,
  transactionId: string
): Promise<void> {
  if (!db) throw new Error('Firestore non initialisé.');
  const path = `users/${userId}/transactions/${transactionId}`;
  try {
    await withTimeout(
      deleteDoc(doc(db, path)),
      FIRESTORE_WRITE_TIMEOUT_MS,
      'la suppression de la transaction'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToCategories(
  userId: string,
  onData: (items: CategoryItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!db) {
    return () => {};
  }
  const path = `users/${userId}/categories`;
  const q = query(collection(db, path), where('userId', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CategoryItem[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          name: String(data.name ?? '').trim(),
          type: data.type === 'expense' ? 'expense' : 'income',
        };
      });
      items.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createFirestoreCategory(
  userId: string,
  payload: Omit<CategoryItem, 'id'>,
  explicitId?: string
): Promise<string> {
  if (!db) throw new Error('Firestore non initialisé.');
  const catCol = collection(db, `users/${userId}/categories`);
  const catRef =
    explicitId && isValidFirestoreDocId(explicitId)
      ? doc(catCol, explicitId)
      : doc(catCol);
  const catId = catRef.id;
  const path = `users/${userId}/categories/${catId}`;

  const cleanName = sanitizeCategoryName(payload.name);
  if (!cleanName) {
    throw new Error('Nom de catégorie requis.');
  }

  try {
    await withTimeout(
      setDoc(catRef, {
        userId,
        name: cleanName,
        type: payload.type,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      FIRESTORE_WRITE_TIMEOUT_MS,
      'la création de la catégorie'
    );
    return catId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameFirestoreCategory(
  userId: string,
  categoryId: string,
  oldName: string,
  newName: string,
  type: TransactionType
): Promise<void> {
  if (!db) throw new Error('Firestore non initialisé.');
  const cleanName = sanitizeCategoryName(newName);
  if (!cleanName) {
    throw new Error('Nom de catégorie requis.');
  }

  const catPath = `users/${userId}/categories/${categoryId}`;
  const catRef = doc(db, catPath);
  try {
    const existingSnap = await withTimeout(
      getDoc(catRef),
      FIRESTORE_WRITE_TIMEOUT_MS,
      'la lecture de la catégorie'
    );

    if (existingSnap.exists()) {
      await withTimeout(
        updateDoc(catRef, {
          name: cleanName,
          type,
          updatedAt: serverTimestamp(),
        }),
        FIRESTORE_WRITE_TIMEOUT_MS,
        'le renommage de la catégorie'
      );
    } else {
      await withTimeout(
        setDoc(catRef, {
          userId,
          name: cleanName,
          type,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        FIRESTORE_WRITE_TIMEOUT_MS,
        'la création de la catégorie renommée'
      );
    }

    if (oldName !== cleanName) {
      const txCol = collection(db, `users/${userId}/transactions`);
      const q = query(
        txCol,
        where('userId', '==', userId),
        where('category', '==', oldName)
      );
      const snap = await getDocs(q);
      const matchingDocs = snap.docs.filter((docSnap) => docSnap.data().type === type);
      const BATCH_LIMIT = 450;
      for (let i = 0; i < matchingDocs.length; i += BATCH_LIMIT) {
        const chunk = matchingDocs.slice(i, i + BATCH_LIMIT);
        const batch = writeBatch(db);
        chunk.forEach((docSnap) => {
          batch.update(docSnap.ref, {
            category: cleanName,
            updatedAt: serverTimestamp(),
          });
        });
        await withTimeout(
          batch.commit(),
          FIRESTORE_WRITE_TIMEOUT_MS,
          'la mise à jour des transactions liées'
        );
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, catPath);
  }
}

export async function deleteFirestoreCategory(
  userId: string,
  categoryId: string
): Promise<void> {
  if (!db) throw new Error('Firestore non initialisé.');
  const path = `users/${userId}/categories/${categoryId}`;
  try {
    await withTimeout(
      deleteDoc(doc(db, path)),
      FIRESTORE_WRITE_TIMEOUT_MS,
      'la suppression de la catégorie'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface SyncQueueResult {
  syncedCount: number;
  remainingQueue: PendingSyncItem[];
  permissionError: string | null;
  networkError: string | null;
}

export async function syncPendingQueueToFirestore(
  userId: string,
  queue: PendingSyncItem[]
): Promise<SyncQueueResult> {
  if (!db || queue.length === 0) {
    return {
      syncedCount: 0,
      remainingQueue: queue,
      permissionError: null,
      networkError: null,
    };
  }

  const remaining: PendingSyncItem[] = [];
  let syncedCount = 0;
  let permissionError: string | null = null;
  let networkError: string | null = null;

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    try {
      if (item.entity === 'transaction') {
        if (item.action === 'delete') {
          await deleteFirestoreTransaction(userId, item.id);
        } else if (item.payload) {
          const payload = item.payload as TransactionSyncPayload;
          const txRef = doc(db, `users/${userId}/transactions/${item.id}`);
          if (item.action === 'create') {
            const snap = await getDoc(txRef);
            if (snap.exists()) {
              await updateFirestoreTransaction(userId, item.id, payload);
            } else {
              await createFirestoreTransaction(userId, payload, item.id);
            }
          } else {
            const snap = await getDoc(txRef);
            if (snap.exists()) {
              await updateFirestoreTransaction(userId, item.id, payload);
            } else {
              await createFirestoreTransaction(userId, payload, item.id);
            }
          }
        }
      } else if (item.entity === 'category') {
        if (item.action === 'delete') {
          await deleteFirestoreCategory(userId, item.id);
        } else if (item.payload) {
          const payload = item.payload as CategorySyncPayload;
          if (item.action === 'create') {
            const catRef = doc(db, `users/${userId}/categories/${item.id}`);
            const snap = await getDoc(catRef);
            if (snap.exists()) {
              await renameFirestoreCategory(
                userId,
                item.id,
                payload.oldName || payload.name,
                payload.name,
                payload.type
              );
            } else {
              await createFirestoreCategory(
                userId,
                { name: payload.name, type: payload.type },
                item.id
              );
            }
          } else {
            await renameFirestoreCategory(
              userId,
              item.id,
              payload.oldName || payload.name,
              payload.name,
              payload.type
            );
          }
        }
      }
      syncedCount += 1;
    } catch (err) {
      const formatted = formatFirestoreUserMessage(err);
      remaining.push(item);
      if (formatted.isPermissionError) {
        permissionError = formatted.message;
        remaining.push(...queue.slice(i + 1));
        break;
      }
      networkError = formatted.message;
      // Stop on network outage and preserve remaining queue order
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        remaining.push(...queue.slice(i + 1));
        break;
      }
    }
  }

  return {
    syncedCount,
    remainingQueue: remaining,
    permissionError,
    networkError,
  };
}
