import { CategoryItem, Transaction, TransactionType } from '../types';

export const PENDING_QUEUE_STORAGE_KEY = 'cahier_de_caisse_pending_queue';

export type PendingSyncAction = 'create' | 'update' | 'delete';
export type PendingSyncEntity = 'transaction' | 'category';

export interface TransactionSyncPayload {
  description: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string;
}

export interface CategorySyncPayload {
  name: string;
  type: TransactionType;
  oldName?: string;
}

export interface PendingSyncItem {
  id: string;
  entity: PendingSyncEntity;
  action: PendingSyncAction;
  payload: TransactionSyncPayload | CategorySyncPayload | null;
  updatedAt: string;
}

function isValidQueueItem(raw: unknown): raw is PendingSyncItem {
  if (!raw || typeof raw !== 'object') return false;
  const item = raw as Record<string, unknown>;
  const validEntity =
    item.entity === 'transaction' || item.entity === 'category';
  const validAction =
    item.action === 'create' ||
    item.action === 'update' ||
    item.action === 'delete';
  return (
    typeof item.id === 'string' &&
    item.id.trim().length > 0 &&
    validEntity &&
    validAction &&
    typeof item.updatedAt === 'string'
  );
}

export function loadPendingQueue(): PendingSyncItem[] {
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidQueueItem);
  } catch {
    return [];
  }
}

export function savePendingQueue(queue: PendingSyncItem[]): boolean {
  try {
    localStorage.setItem(PENDING_QUEUE_STORAGE_KEY, JSON.stringify(queue));
    return true;
  } catch {
    return false;
  }
}

export function enqueuePendingOperation(
  currentQueue: PendingSyncItem[],
  incoming: Omit<PendingSyncItem, 'updatedAt'> & { updatedAt?: string }
): PendingSyncItem[] {
  const updatedAt = incoming.updatedAt || new Date().toISOString();
  const nextItem: PendingSyncItem = {
    id: incoming.id,
    entity: incoming.entity,
    action: incoming.action,
    payload: incoming.payload,
    updatedAt,
  };

  const existingIndex = currentQueue.findIndex(
    (entry) => entry.entity === incoming.entity && entry.id === incoming.id
  );

  if (existingIndex === -1) {
    return [...currentQueue, nextItem];
  }

  const existing = currentQueue[existingIndex];
  const nextQueue = [...currentQueue];

  // If record was created locally and then deleted before syncing, drop it entirely
  if (existing.action === 'create' && nextItem.action === 'delete') {
    nextQueue.splice(existingIndex, 1);
    return nextQueue;
  }

  // If record was created locally and then updated before syncing, keep 'create' with latest payload
  if (existing.action === 'create' && nextItem.action === 'update') {
    nextQueue[existingIndex] = {
      ...nextItem,
      action: 'create',
    };
    return nextQueue;
  }

  // Preserve original oldName across consecutive category renames before sync
  if (
    existing.entity === 'category' &&
    existing.action === 'update' &&
    nextItem.action === 'update' &&
    existing.payload &&
    nextItem.payload &&
    'oldName' in existing.payload &&
    existing.payload.oldName
  ) {
    nextQueue[existingIndex] = {
      ...nextItem,
      payload: {
        ...(nextItem.payload as CategorySyncPayload),
        oldName: existing.payload.oldName,
      },
    };
    return nextQueue;
  }

  nextQueue[existingIndex] = nextItem;
  return nextQueue;
}

export function removePendingOperation(
  currentQueue: PendingSyncItem[],
  entity: PendingSyncEntity,
  id: string
): PendingSyncItem[] {
  return currentQueue.filter(
    (item) => !(item.entity === entity && item.id === id)
  );
}

/**
 * Merges pending local mutations on top of a remote Firestore snapshot so
 * offline edits are never reverted before they finish syncing.
 */
export function applyPendingTransactions(
  remoteItems: Transaction[],
  queue: PendingSyncItem[]
): Transaction[] {
  const txOps = queue.filter((item) => item.entity === 'transaction');
  const catRenames = queue.filter(
    (item) =>
      item.entity === 'category' &&
      item.action === 'update' &&
      item.payload &&
      'oldName' in item.payload &&
      Boolean(item.payload.oldName)
  );

  if (txOps.length === 0 && catRenames.length === 0) {
    return remoteItems;
  }

  const map = new Map<string, Transaction>(
    remoteItems.map((item) => [item.id, { ...item }])
  );

  for (const renameOp of catRenames) {
    const payload = renameOp.payload as CategorySyncPayload;
    if (!payload.oldName || payload.oldName === payload.name) continue;
    for (const [id, tx] of map.entries()) {
      if (tx.category === payload.oldName && tx.type === payload.type) {
        map.set(id, { ...tx, category: payload.name });
      }
    }
  }

  for (const op of txOps) {
    if (op.action === 'delete') {
      map.delete(op.id);
    } else if (op.payload) {
      const payload = op.payload as TransactionSyncPayload;
      map.set(op.id, {
        id: op.id,
        description: payload.description,
        amount: payload.amount,
        type: payload.type,
        category: payload.category,
        date: payload.date,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}

export function applyPendingCategories(
  remoteItems: CategoryItem[],
  queue: PendingSyncItem[]
): CategoryItem[] {
  const catOps = queue.filter((item) => item.entity === 'category');
  if (catOps.length === 0) {
    return remoteItems;
  }

  const map = new Map<string, CategoryItem>(
    remoteItems.map((item) => [item.id, { ...item }])
  );

  for (const op of catOps) {
    if (op.action === 'delete') {
      map.delete(op.id);
    } else if (op.payload) {
      const payload = op.payload as CategorySyncPayload;
      map.set(op.id, {
        id: op.id,
        name: payload.name,
        type: payload.type,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.name.localeCompare(b.name, 'fr')
  );
}
